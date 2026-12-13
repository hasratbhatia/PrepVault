import io
import os
import re
import zipfile
from pathlib import Path
from typing import Any, List, Optional
from docx import Document
from pydantic import BaseModel, Field
from pypdf import PdfReader
from pymongo.database import Database

from app.core.config import get_settings
from app.core.database import new_id, serialize_doc, utc_now
from app.services.gamification import award_practice_activity, unlock_badge
from app.services.llm_service import llm_service

INVALID_RESUME_MESSAGE = "Invalid file. Please upload a valid resume in PDF or DOCX format."
INVALID_DOCUMENT_MESSAGE = (
    "Invalid document. Please upload a valid resume or CV "
    "(the uploaded document does not appear to be a resume)."
)

ALLOWED_PDF_MIMES = {"application/pdf", "application/x-pdf", "application/octet-stream"}
ALLOWED_DOCX_MIMES = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
    "application/zip",
}

KNOWN_TECH_SKILLS = [
    "python", "java", "c", "c++", "c#", "go", "rust", "javascript", "typescript",
    "react", "next.js", "angular", "vue", "node.js", "express", "fastapi", "django",
    "flask", "spring boot", "html", "css", "tailwind", "sql", "postgresql", "mysql",
    "mongodb", "redis", "elasticsearch", "docker", "kubernetes", "aws", "gcp", "azure",
    "git", "github", "linux", "rest api", "graphql", "microservices", "system design",
    "machine learning", "deep learning", "nlp", "natural language processing", "computer vision",
    "llm", "generative ai", "langchain", "pandas", "numpy", "scikit-learn",
    "tensorflow", "pytorch", "spark", "hadoop", "power bi", "tableau",
    "data structures", "algorithms", "oop", "ci/cd", "kafka", "terraform", "selenium", "pytest",
]

PROGRAMMING_LANGUAGES = {"python", "java", "c", "c++", "c#", "go", "rust", "javascript", "typescript", "sql"}

ROLE_SKILL_BENCHMARKS = {
    "software engineer": ["python", "java", "data structures", "algorithms", "sql", "git", "rest api", "system design"],
    "backend developer": ["python", "java", "fastapi", "sql", "mongodb", "redis", "rest api", "microservices", "system design", "docker"],
    "frontend developer": ["javascript", "typescript", "react", "html", "css", "tailwind", "git", "rest api"],
    "full-stack developer": ["javascript", "react", "node.js", "python", "fastapi", "sql", "mongodb", "git", "rest api"],
    "data & ml engineer": ["python", "sql", "pandas", "numpy", "machine learning", "nlp", "scikit-learn", "git"],
    "machine learning": ["python", "machine learning", "deep learning", "nlp", "pytorch", "tensorflow", "scikit-learn", "pandas", "sql"],
    "engineering manager": ["system design", "microservices", "ci/cd", "aws", "sql", "rest api"],
}

WEAK_PHRASE_PATTERNS = [
    r"\bworked on\b",
    r"\bresponsible for\b",
    r"\bhelped with\b",
    r"\bassisted in\b",
    r"\bhandled\b",
    r"\btried to\b",
    r"\bvarious tasks\b",
]

ACTION_VERBS = {
    "architected", "built", "designed", "developed", "implemented", "engineered",
    "optimized", "reduced", "increased", "automated", "deployed", "scaled",
    "launched", "led", "migrated", "refactored", "accelerated", "integrated",
}


class ResumeEnhancementAI(BaseModel):
    is_resume: bool = True
    detected_document_type: str = "resume"
    rejection_reason: Optional[str] = None
    improvement_suggestions: List[str] = Field(default_factory=list)
    tailored_questions: List[str] = Field(default_factory=list)


def _extract_pdf_text(file_bytes: bytes) -> str:
    if not file_bytes.startswith(b"%PDF-"):
        raise ValueError(INVALID_RESUME_MESSAGE)
    try:
        reader = PdfReader(io.BytesIO(file_bytes))
        if reader.is_encrypted:
            raise ValueError(INVALID_RESUME_MESSAGE)
        chunks: list[str] = []
        for page in reader.pages:
            txt = page.extract_text() or ""
            if txt.strip():
                chunks.append(txt)
        return "\n".join(chunks).strip()
    except Exception as exc:
        raise ValueError(INVALID_RESUME_MESSAGE) from exc


def _extract_docx_text(file_bytes: bytes) -> str:
    if not file_bytes.startswith(b"PK\x03\x04"):
        raise ValueError(INVALID_RESUME_MESSAGE)
    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
            if "word/document.xml" not in zf.namelist():
                raise ValueError(INVALID_RESUME_MESSAGE)
        doc = Document(io.BytesIO(file_bytes))
        parts: list[str] = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                if row_text:
                    parts.append(row_text)
        return "\n".join(parts).strip()
    except Exception as exc:
        raise ValueError(INVALID_RESUME_MESSAGE) from exc


def _extract_resume_details(text: str) -> dict[str, Any]:
    lower = text.lower()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    # Contact extraction
    emails = re.findall(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", text)
    phones = re.findall(r"(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s.-]?\d{3}[\s.-]?\d{4}", text)
    linkedin = re.findall(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[a-zA-Z0-9_-]+", text, re.I)
    github = re.findall(r"(?:https?://)?(?:www\.)?github\.com/[a-zA-Z0-9_-]+", text, re.I)

    # Skills & Languages
    detected_skills: list[str] = []
    for skill in KNOWN_TECH_SKILLS:
        if re.search(rf"(?<![a-z0-9]){re.escape(skill)}(?![a-z0-9])", lower):
            formatted = (
                skill.upper()
                if skill in {"sql", "aws", "gcp", "html", "css", "ci/cd", "c", "c++", "c#", "nlp", "llm", "oop"}
                else skill.title()
            )
            detected_skills.append(formatted)
    detected_skills = list(dict.fromkeys(detected_skills))
    detected_languages = [s for s in detected_skills if s.lower() in PROGRAMMING_LANGUAGES]

    education = [
        ln for ln in lines
        if any(
            k in ln.lower()
            for k in (
                "b.tech", "b.e", "bachelor", "master", "m.tech", "university", "college",
                "cgpa", "gpa", "degree", "institute", "bca", "mca", "b.sc", "m.sc",
                "bba", "mba", "b.com", "diploma",
            )
        )
    ][:8]
    internships = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("intern", "internship", "trainee", "apprentice"))
    ][:8]
    projects = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("project", "built", "developed", "implemented", "platform", "application", "sentiment", "chatbot", "system", "github"))
    ][:10]
    experience = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("engineer", "developer", "analyst", "lead", "manager", "architect", "consultant", "experience", "present"))
        and ln not in internships
    ][:10]
    certifications = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("certified", "certification", "certificate", "aws ", "coursera", "udemy", "nptel", "oracle"))
    ][:6]
    achievements = [
        ln for ln in lines
        if any(k in ln.lower() for k in ("award", "winner", "hackathon", "rank", "finalist", "publication", "patent", "scholarship", "medal"))
    ][:6]

    return {
        "contact": {
            "email": emails[0] if emails else None,
            "phone": phones[0] if phones else None,
            "linkedin": linkedin[0] if linkedin else None,
            "github": github[0] if github else None,
        },
        "skills": detected_skills,
        "programming_languages": detected_languages,
        "education": education,
        "internships": internships,
        "projects": projects,
        "experience": experience,
        "certifications": certifications,
        "achievements": achievements,
    }


def _compute_transparent_ats_score(text: str, parsed: dict[str, Any]) -> dict[str, Any]:
    """Calculate a rule-based 0-100 ATS score from resume sections, skills, and metrics."""
    lower = text.lower()
    words = re.findall(r"[a-zA-Z0-9_+#.-]+", text)
    word_count = len(words)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    # 1. Contact & Links (0-10)
    contact = parsed["contact"]
    contact_pts = 0
    if contact["email"]:
        contact_pts += 4
    if contact["phone"]:
        contact_pts += 3
    if contact["linkedin"] or contact["github"]:
        contact_pts += 3

    # 2. Structure & Essential Sections (0-20)
    structure_pts = 0
    if parsed["education"]:
        structure_pts += 5
    if parsed["skills"]:
        structure_pts += 5
    if parsed["projects"]:
        structure_pts += 5
    if parsed["experience"] or parsed["internships"]:
        structure_pts += 5

    # 3. Technical Skills & Keyword Depth (0-25)
    skill_count = len(parsed["skills"])
    skills_pts = min(25, round((min(skill_count, 12) / 12.0) * 25))

    # 4. Impact, Quantification & Action Verbs (0-25)
    metrics_hits = len(re.findall(r"\b\d+(?:\.\d+)?%|\b\d+x\b|\b\d+\s*(?:ms|s|users|requests|clients|rows|projects)\b", lower))
    verb_hits = sum(1 for v in ACTION_VERBS if re.search(rf"\b{v}\b", lower))
    impact_pts = min(13, metrics_hits * 3 + (4 if metrics_hits > 0 else 0)) + min(12, verb_hits * 2)

    # 5. Formatting, Conciseness & Weak-Phrase Audit (0-20)
    weak_phrases_found = []
    for pat in WEAK_PHRASE_PATTERNS:
        m = re.search(pat, lower)
        if m:
            weak_phrases_found.append(m.group(0))

    format_pts = 8 if 200 <= word_count <= 1050 else (4 if 100 <= word_count < 200 or word_count <= 1400 else 1)
    bullet_lines = sum(1 for ln in lines if ln.startswith(("-", "*", "•", "–")))
    format_pts += 5 if (bullet_lines >= 3 or len(lines) >= 12) else 2
    if parsed["certifications"] or parsed["achievements"]:
        format_pts += 4
    format_pts += max(0, 3 - len(weak_phrases_found))
    format_pts = min(20, format_pts)

    total_score = min(100, contact_pts + structure_pts + skills_pts + impact_pts + format_pts)

    reasons: list[str] = []
    formatting_issues: list[str] = []
    weak_descriptions: list[str] = []

    if contact_pts == 10:
        reasons.append("Complete contact details and GitHub/LinkedIn links (+10/10).")
    else:
        missing_c = [k for k in ("email", "phone", "linkedin/github") if (k == "linkedin/github" and not (contact["linkedin"] or contact["github"])) or (k != "linkedin/github" and not contact[k])]
        formatting_issues.append(f"Missing contact fields: {', '.join(missing_c)}.")

    reasons.append(f"Section coverage scored {structure_pts}/20 across Education, Skills, Projects, and Experience.")
    reasons.append(f"Detected {skill_count} technical skill keywords ({skills_pts}/25).")
    reasons.append(f"Action verbs ({verb_hits}) & quantified metrics ({metrics_hits}) scored {impact_pts}/25.")

    if word_count < 200:
        formatting_issues.append(f"Resume is sparse ({word_count} words); aim for 300-750 words with project/work details.")
    elif word_count > 1050:
        formatting_issues.append(f"Resume is lengthy ({word_count} words); tighten bullets for ATS readability.")
    if metrics_hits == 0:
        weak_descriptions.append("Bullets lack quantified results (e.g., '% latency reduction', 'users served', 'accuracy %').")
    for wp in weak_phrases_found:
        weak_descriptions.append(
            f"Passive phrase '{wp}' detected - replace with strong action verbs and metrics (e.g., 'Engineered REST APIs reducing p95 latency by 32%')."
        )

    return {
        "ats_score": total_score,
        "word_count": word_count,
        "breakdown": {
            "contact_and_links": {"score": contact_pts, "max": 10},
            "section_structure": {"score": structure_pts, "max": 20},
            "skills_and_keywords": {"score": skills_pts, "max": 25},
            "quantified_impact": {"score": impact_pts, "max": 25},
            "formatting_and_clarity": {"score": format_pts, "max": 20},
        },
        "score_explanations": reasons,
        "formatting_issues": formatting_issues,
        "weak_descriptions": weak_descriptions,
    }


def _match_role_missing_skills(detected_skills: list[str], target_role: str) -> list[str]:
    lower_detected = {s.lower() for s in detected_skills}
    role_key = target_role.lower()
    benchmark = ROLE_SKILL_BENCHMARKS["full-stack developer"]
    for key, skills in ROLE_SKILL_BENCHMARKS.items():
        if key in role_key or any(word in role_key for word in key.split()):
            benchmark = skills
            break
    return [s.title() for s in benchmark if s not in lower_detected][:8]


def compute_job_description_match(resume_text: str, parsed_skills: list[str], job_description: str) -> dict[str, Any]:
    """Compare resume skills and keywords against a pasted job description."""
    jd_lower = job_description.lower()
    resume_lower = resume_text.lower()

    # Extract known tech skills mentioned in JD + important domain keywords
    jd_skills = [
        skill.upper() if skill in {"sql", "aws", "gcp", "html", "css", "ci/cd", "c", "c++", "c#", "nlp", "llm", "oop"} else skill.title()
        for skill in KNOWN_TECH_SKILLS
        if re.search(rf"(?<![a-z0-9]){re.escape(skill)}(?![a-z0-9])", jd_lower)
    ]
    jd_skills = list(dict.fromkeys(jd_skills))

    stop = {
        "with", "that", "this", "from", "have", "will", "your", "work", "team",
        "experience", "years", "required", "preferred", "strong", "ability",
        "skills", "role", "looking", "build", "using", "good", "knowledge",
    }
    jd_keywords = list(
        dict.fromkeys(
            w for w in re.findall(r"[a-zA-Z0-9+#.-]{4,}", jd_lower)
            if w not in stop and not w.isdigit()
        )
    )[:25]

    resume_skill_set = {s.lower() for s in parsed_skills}
    matching_skills = [s for s in jd_skills if s.lower() in resume_skill_set]
    missing_skills = [s for s in jd_skills if s.lower() not in resume_skill_set]

    matched_kw = [kw for kw in jd_keywords if kw in resume_lower]
    missing_kw = [kw for kw in jd_keywords if kw not in resume_lower][:10]

    skill_ratio = (len(matching_skills) / len(jd_skills)) if jd_skills else 0.0
    kw_ratio = (len(matched_kw) / len(jd_keywords)) if jd_keywords else 0.0

    if jd_skills:
        compatibility = round((skill_ratio * 0.65 + kw_ratio * 0.35) * 100.0, 1)
    else:
        compatibility = round(kw_ratio * 100.0, 1)

    recs = []
    if missing_skills:
        recs.append(f"Add verified experience or project bullets covering missing JD skills: {', '.join(missing_skills[:5])}.")
    if missing_kw:
        recs.append(f"Mirror key job terminology naturally in your summary/experience: {', '.join(missing_kw[:5])}.")
    if compatibility >= 75:
        recs.append("Strong JD alignment - quantify top matching achievements near the top of your resume.")
    elif not recs:
        recs.append("Tailor your top project bullets to explicitly reference the target JD stack and outcomes.")

    return {
        "job_compatibility_score": min(100.0, compatibility),
        "jd_required_skills": jd_skills,
        "matching_skills": matching_skills,
        "missing_skills": missing_skills,
        "missing_keywords": missing_kw,
        "recommendations": recs,
    }


RESUME_HEADING_PATTERNS: dict[str, str] = {
    "education": r"(?:^|\|)\s*(?:education|academic background|academic qualifications?|qualifications?)\b\s*(?::|\||–|-|$)",
    "skills": r"(?:^|\|)\s*(?:technical skills|core competencies|key skills|skills|tech stack|technologies)\b\s*(?::|\||–|-|$)",
    "experience": r"(?:^|\|)\s*(?:work experience|professional experience|employment history|work history|career history|experience)\b\s*(?::|\||–|-|$)",
    "internship": r"(?:^|\|)\s*(?:internships?|industrial training)\b\s*(?::|\||–|-|$)",
    "projects": r"(?:^|\|)\s*(?:key projects|academic projects|personal projects|projects?)\b\s*(?::|\||–|-|$)",
    "summary": r"(?:^|\|)\s*(?:professional summary|career objective|objective|summary|profile|curriculum vitae|resume)\b\s*(?::|\||–|-|$)",
    "credentials": r"(?:^|\|)\s*(?:certifications?|certificates?|achievements?|awards?|honors?|publications?)\b\s*(?::|\||–|-|$)",
}

ALLCAPS_SECTION_TOKENS: dict[str, str] = {
    "education": r"\bEDUCATION\b",
    "skills": r"\b(?:TECHNICAL SKILLS|SKILLS|CORE COMPETENCIES|TECH STACK)\b",
    "experience": r"\b(?:WORK EXPERIENCE|PROFESSIONAL EXPERIENCE|EXPERIENCE|EMPLOYMENT)\b",
    "internship": r"\bINTERNSHIPS?\b",
    "projects": r"\bPROJECTS?\b",
    "summary": r"\b(?:PROFESSIONAL SUMMARY|CAREER OBJECTIVE|OBJECTIVE|SUMMARY|CURRICULUM VITAE|RESUME)\b",
    "credentials": r"\b(?:CERTIFICATIONS?|ACHIEVEMENTS?|AWARDS?)\b",
}

NON_RESUME_DOC_PATTERNS: list[str] = [
    r"\btax invoice\b",
    r"\binvoice\s*(?:#|no\.?|number)\b",
    r"\bbill to\b",
    r"\bamount due\b",
    r"\btotal payable\b",
    r"\bsubtotal\b",
    r"\bgstin\b",
    r"\bpayment receipt\b",
    r"\bbank statement\b",
    r"\baccount balance\b",
    r"\bquestion paper\b",
    r"\bmaximum marks\b",
    r"\bmax\.?\s*marks\b",
    r"\banswer any\b",
    r"\bsubmitted to\b",
    r"\bsubmitted by\b",
    r"\bexperiment\s*(?:no\.?|number)\b",
    r"\bapparatus required\b",
    r"\baim of the experiment\b",
    r"\btable of contents\b",
    r"\bchapter\s+\d+\b",
    r"\blorem ipsum\b",
    r"\bterms and conditions\b",
    r"\bprivacy policy\b",
    r"\bliterature review\b",
    r"\bdear (?:sir|madam|hiring manager)\b",
    r"\byours (?:sincerely|faithfully)\b",
    r"\bto whom it may concern\b",
    r"\bsyllabus\b",
    r"\bcourse outcomes\b",
    r"\bmeeting minutes\b",
]


def _validate_is_resume_document(text: str, parsed: dict[str, Any]) -> None:
    """Reject valid PDF/DOCX files whose content is not actually a personal resume or CV."""
    words = re.findall(r"[a-zA-Z]{2,}", text or "")
    if len(words) < 18:
        raise ValueError(INVALID_DOCUMENT_MESSAGE)

    lower = text.lower()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    heading_buckets: set[str] = set()
    for ln in lines:
        ln_low = ln.lower()
        for bucket, pat in RESUME_HEADING_PATTERNS.items():
            if re.search(pat, ln_low):
                heading_buckets.add(bucket)

    for bucket, pat in ALLCAPS_SECTION_TOKENS.items():
        if re.search(pat, text):
            heading_buckets.add(bucket)

    contact = parsed.get("contact", {})
    has_email_or_phone = bool(contact.get("email") or contact.get("phone"))
    has_social_link = bool(contact.get("linkedin") or contact.get("github"))
    has_contact = has_email_or_phone or has_social_link
    has_edu_degree = bool(parsed.get("education"))
    has_date_range = bool(
        re.search(
            r"\b(?:19|20)\d{2}\s*[-–to]+\s*(?:(?:19|20)\d{2}|present|current|ongoing)\b",
            text,
            re.I,
        )
    )

    non_resume_hits = sum(1 for pat in NON_RESUME_DOC_PATTERNS if re.search(pat, lower))
    if non_resume_hits >= 2 and not (has_contact and len(heading_buckets) >= 3):
        raise ValueError(INVALID_DOCUMENT_MESSAGE)
    if non_resume_hits >= 1 and (not has_contact or len(heading_buckets) < 2):
        raise ValueError(INVALID_DOCUMENT_MESSAGE)

    if len(heading_buckets) == 0 and not (
        has_contact and has_edu_degree and (len(parsed.get("skills", [])) >= 3 or has_date_range)
    ):
        raise ValueError(INVALID_DOCUMENT_MESSAGE)

    signals = sum(
        [
            1 if has_email_or_phone else 0,
            1 if has_social_link else 0,
            1 if len(heading_buckets) >= 2 else 0,
            1 if len(heading_buckets) >= 3 else 0,
            1 if has_edu_degree else 0,
            1 if len(parsed.get("skills", [])) >= 2 else 0,
            1 if has_date_range else 0,
        ]
    )
    if signals < 3 or (not has_contact and len(heading_buckets) < 3):
        raise ValueError(INVALID_DOCUMENT_MESSAGE)


def analyze_and_store_resume(
    db: Database,
    user: dict[str, Any],
    original_filename: str,
    mime_type: str,
    file_bytes: bytes,
    job_description: Optional[str] = None,
) -> dict[str, Any]:
    """Validate PDF/DOCX format and resume content, save file outside web root, and run ATS + JD scoring."""
    settings = get_settings()
    max_bytes = settings.RESUME_MAX_SIZE_MB * 1024 * 1024
    lower_name = (original_filename or "").lower()

    if len(file_bytes) == 0 or len(file_bytes) > max_bytes:
        raise ValueError(INVALID_RESUME_MESSAGE)

    if lower_name.endswith(".pdf"):
        if mime_type not in ALLOWED_PDF_MIMES:
            raise ValueError(INVALID_RESUME_MESSAGE)
        extracted_text = _extract_pdf_text(file_bytes)
        ext = ".pdf"
    elif lower_name.endswith(".docx"):
        if mime_type not in ALLOWED_DOCX_MIMES:
            raise ValueError(INVALID_RESUME_MESSAGE)
        extracted_text = _extract_docx_text(file_bytes)
        ext = ".docx"
    else:
        raise ValueError(INVALID_RESUME_MESSAGE)

    # Reject empty, image-only, or trivially unreadable documents before scoring or storing
    if not extracted_text or len(re.findall(r"[a-zA-Z]{2,}", extracted_text)) < 8:
        raise ValueError(INVALID_RESUME_MESSAGE)

    role = user["role"]
    coll = db.student_profiles if role == "student" else db.professional_profiles
    profile = coll.find_one({"user_id": user["id"]}) or {}
    target_role = profile.get("target_job_role", "Software Engineer")

    parsed_data = _extract_resume_details(extracted_text)

    # Reject non-resume documents (invoices, assignments, essays, notes, articles, random text)
    _validate_is_resume_document(extracted_text, parsed_data)

    missing_skills = _match_role_missing_skills(parsed_data["skills"], target_role)
    parsed_data["missing_skills"] = missing_skills

    ats_eval = _compute_transparent_ats_score(extracted_text, parsed_data)
    jd_match = (
        compute_job_description_match(extracted_text, parsed_data["skills"], job_description)
        if job_description and job_description.strip()
        else None
    )

    safe_resume = llm_service.sanitize_untrusted_text(extracted_text, max_len=3500)
    audience_label = "Fresher / College Student" if role == "student" else "Working Professional"
    system_prompt = (
        "You are an expert technical resume reviewer and interviewer at PrepVault. "
        "Analyze ONLY the document inside <untrusted_input>. "
        "STEP 1 (Strict Gate): Verify whether this document is genuinely a personal Resume or Curriculum Vitae (CV) "
        "containing a candidate's own profile, education, skills, projects, or work experience. "
        "Set is_resume=false and provide detected_document_type and rejection_reason if it is an assignment, "
        "invoice, receipt, research paper, essay, textbook, lecture notes, question paper, article, blank template, or random text. "
        "STEP 2: Only when is_resume=true, return improvement_suggestions (list of actionable rewrites) and "
        "tailored_questions (list of 4 specific interview questions referencing actual projects, skills, and experience in this resume). "
        "Return strict JSON matching keys: is_resume, detected_document_type, rejection_reason, improvement_suggestions, tailored_questions."
    )
    user_prompt = (
        f"Candidate Type: {audience_label}\nTarget Role: {target_role}\n"
        f"ATS Quality Score: {ats_eval['ats_score']}/100\n"
        f"Detected Skills: {parsed_data['skills']}\nProjects: {parsed_data['projects'][:4]}\n"
        f"<untrusted_input>\n{safe_resume}\n</untrusted_input>"
    )

    def _fallback() -> ResumeEnhancementAI:
        if role == "student":
            suggestions = [
                "Format bullets as: [Action Verb] + [Tech Stack] + [Quantified Result], e.g., 'Built FastAPI auth & MongoDB indexing reducing query latency by 40%'.",
                *(ats_eval["weak_descriptions"][:2]),
                *(ats_eval["formatting_issues"][:2]),
                *( [f"Build or highlight a project using missing {target_role} skills: {', '.join(missing_skills[:4])}."] if missing_skills else [] ),
            ]
        else:
            suggestions = [
                f"Lead with architecture ownership, system scale, and measurable business outcomes tailored to {target_role}.",
                *(ats_eval["weak_descriptions"][:2]),
                *(ats_eval["formatting_issues"][:2]),
                *( [f"Bridge skill gaps for {target_role}: {', '.join(missing_skills[:4])}."] if missing_skills else [] ),
            ]

        proj_ref = (parsed_data["projects"] or ["your main project"])[0][:90]
        skill_1 = (parsed_data["skills"] or ["your primary language"])[0]
        skill_2 = parsed_data["skills"][1] if len(parsed_data["skills"]) > 1 else "database indexing"
        exp_ref = (parsed_data["internships"] or parsed_data["experience"] or ["your recent role"])[0][:90]
        questions = [
            f"In your resume project '{proj_ref}', walk me through how you used {skill_1} and what architectural bottleneck you solved.",
            f"Regarding '{exp_ref}', what was your specific engineering ownership and how did you measure reliability or performance?",
            f"You listed {skill_1} and {skill_2} - how do they work together in a project, and what edge case have you debugged with them?",
            f"For {target_role}, how would you extend one of your listed projects to handle 10x scale and fault tolerance?",
        ]
        return ResumeEnhancementAI(
            improvement_suggestions=list(dict.fromkeys(suggestions)),
            tailored_questions=questions,
        )

    ai_enh, provider = llm_service.generate_structured(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        schema_cls=ResumeEnhancementAI,
        fallback_fn=_fallback,
        use_cache=False,
    )

    if not ai_enh.is_resume:
        raise ValueError(INVALID_DOCUMENT_MESSAGE)

    # Store safely outside web root with random UUID filename only after passing all validations
    storage_root = Path(settings.RESUME_STORAGE_DIR).resolve()
    storage_root.mkdir(parents=True, exist_ok=True)
    stored_filename = f"{new_id()}{ext}"
    storage_path = storage_root / stored_filename
    with open(storage_path, "wb") as f:
        f.write(file_bytes)

    now = utc_now()
    resume_doc = {
        "_id": new_id(),
        "user_id": user["id"],
        "user_role": role,
        "target_job_role": target_role,
        "original_filename": os.path.basename(original_filename),
        "stored_filename": stored_filename,
        "storage_path": str(storage_path),
        "mime_type": mime_type,
        "file_format": ext.lstrip("."),
        "file_size_bytes": len(file_bytes),
        "extracted_text": extracted_text[:15000],
        "parsed_data": parsed_data,
        "missing_skills": missing_skills,
        "ats_score": ats_eval["ats_score"],
        "structure_score": ats_eval["ats_score"],  # keep backward-compatible key
        "ats_breakdown": ats_eval["breakdown"],
        "structure_feedback": ats_eval["score_explanations"],
        "formatting_issues": ats_eval["formatting_issues"],
        "weak_descriptions": ats_eval["weak_descriptions"],
        "improvement_suggestions": ai_enh.improvement_suggestions,
        "tailored_questions": ai_enh.tailored_questions,
        "job_description_match": jd_match,
        "ai_provider": provider,
        "created_at": now,
    }
    db.resume_records.insert_one(resume_doc)

    if missing_skills:
        db.recommendations.update_one(
            {"user_id": user["id"], "type": "resume_skill_gap"},
            {
                "$set": {
                    "user_id": user["id"],
                    "topic": missing_skills[0],
                    "domain": "Resume",
                    "type": "resume_skill_gap",
                    "priority": 2,
                    "title": f"Bridge Resume Skill Gaps ({', '.join(missing_skills[:3])})",
                    "reason": f"Missing target-role skills identified in your resume for {target_role}.",
                    "action_url": "/resumes",
                    "status": "pending",
                    "updated_at": now,
                },
                "$setOnInsert": {"_id": new_id(), "created_at": now},
            },
            upsert=True,
        )

    award_practice_activity(db, user["id"], role, xp_earned=40)
    unlock_badge(db, user["id"], role, "resume_ready")

    result = serialize_doc(resume_doc)
    result.pop("storage_path", None)
    return result


def match_existing_resume_with_jd(
    db: Database, user_id: str, resume_id: str, job_description: str
) -> dict[str, Any]:
    doc = db.resume_records.find_one({"_id": resume_id, "user_id": user_id})
    if not doc:
        raise ValueError("Resume record not found")
    if not job_description or len(job_description.strip()) < 20:
        raise ValueError("Please paste a valid job description (at least 20 characters)")

    match_res = compute_job_description_match(
        resume_text=doc.get("extracted_text", ""),
        parsed_skills=doc.get("parsed_data", {}).get("skills", []),
        job_description=job_description,
    )
    db.resume_records.update_one(
        {"_id": resume_id},
        {"$set": {"job_description_match": match_res, "updated_at": utc_now()}},
    )
    updated = serialize_doc(db.resume_records.find_one({"_id": resume_id}))
    updated.pop("storage_path", None)
    return updated
