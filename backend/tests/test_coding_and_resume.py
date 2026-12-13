from io import BytesIO
from docx import Document
from fastapi.security import HTTPAuthorizationCredentials
import pytest

from app.core.security import get_current_principal
from app.routers import auth, coding, resumes
from app.schemas.auth import LoginRequest
from app.schemas.coding import CodeExecuteRequest, StartCodingSessionRequest
from app.services.coding_sandbox import coding_sandbox_service
from app.services.llm_service import llm_service
from app.services.resume_analyzer import (
    INVALID_DOCUMENT_MESSAGE,
    INVALID_RESUME_MESSAGE,
    ResumeEnhancementAI,
    analyze_and_store_resume,
)


def _pro_principal(mock_db, dummy_request):
    login = auth.login_user(
        request=dummy_request,
        payload=LoginRequest(email="pro@prepvault.dev", password="Pro@123456"),
        db=mock_db,
    )
    return get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=login.access_token),
        db=mock_db,
    )


def _minimal_pdf_bytes(text: str) -> bytes:
    escaped = text.replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1")
    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream)} >> stream\n".encode("latin-1") + stream + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]
    buf = BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets = []
    for o in objs:
        offsets.append(buf.tell())
        buf.write(o)
    xref_pos = buf.tell()
    buf.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets:
        buf.write(f"{off:010d} 00000 n \n".encode("latin-1"))
    buf.write(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1"))
    return buf.getvalue()


def _minimal_docx_bytes(lines: list[str]) -> bytes:
    doc = Document()
    for ln in lines:
        doc.add_paragraph(ln)
    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_unlimited_personalized_coding_generation_and_stats(mock_db, dummy_request, monkeypatch):
    principal = _pro_principal(mock_db, dummy_request)

    batch1 = coding.start_personalized_coding_session(
        payload=StartCodingSessionRequest(
            domain="Python",
            topic="Arrays",
            difficulty="beginner",
            question_count=3,
            language="python",
        ),
        principal=principal,
        db=mock_db,
    )
    assert len(batch1["problems"]) == 3
    assert "solution_code" not in batch1["problems"][0]
    assert "print(" not in batch1["problems"][0]["starter_code"].get("python", "")
    bank = coding.list_coding_problems(difficulty=None, topic=None, principal=principal, db=mock_db)
    two_sum = next(p for p in bank["problems"] if p["slug"] == "two-sum-indices")
    assert "seen = {}" not in two_sum["starter_code"]["python"]
    session_id = batch1["session"]["id"]

    # Unlimited next-set generation without duplicates
    batch2 = coding.generate_next_coding_batch(session_id=session_id, principal=principal, db=mock_db)
    assert len(batch2["problems"]) == 3
    titles_1 = {p["title"] for p in batch1["problems"]}
    titles_2 = {p["title"] for p in batch2["problems"]}
    assert titles_1.isdisjoint(titles_2)

    # Execute against mocked isolated sandbox & verify coding stats stay separate from topic_progress
    target_prob = batch1["problems"][0]

    def fake_runner(language, source_code, stdin_data):
        db_p = mock_db.coding_problems.find_one({"_id": target_prob["id"]})
        expected_map = {
            tc["input"]: tc["expected_output"]
            for tc in db_p["sample_test_cases"] + db_p["hidden_test_cases"]
        }
        return {
            "stdout": expected_map.get(stdin_data, ""),
            "stderr": "",
            "compile_error": False,
            "timed_out": False,
            "status_desc": "Accepted",
            "time_ms": 12.0,
            "memory_kb": 10000,
        }

    monkeypatch.setattr(coding_sandbox_service, "_run_judge0_single", fake_runner)
    res = coding.execute_code(
        payload=CodeExecuteRequest(
            problem_id=target_prob["id"],
            language="python",
            source_code="print(1)",
            run_hidden_tests=True,
            coding_session_id=session_id,
        ),
        principal=principal,
        db=mock_db,
    )
    assert res["submission"]["status"] == "accepted"

    stats = coding.get_my_coding_stats(principal=principal, db=mock_db)
    assert stats["solved_questions"] == 1
    assert stats["accuracy_percent"] == 100.0
    assert stats["by_language"][0]["language"] == "python"
    assert mock_db.topic_progress.count_documents({"user_id": principal["id"]}) == 0


def test_pdf_and_docx_resume_validation_ats_and_jd_matching(mock_db, dummy_request, tmp_path, monkeypatch):
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "RESUME_STORAGE_DIR", str(tmp_path))
    principal = _pro_principal(mock_db, dummy_request)

    # Reject disguised PNG image as PDF
    with pytest.raises(ValueError, match=INVALID_RESUME_MESSAGE):
        analyze_and_store_resume(
            db=mock_db,
            user=principal,
            original_filename="fake.pdf",
            mime_type="application/pdf",
            file_bytes=b"\x89PNG\r\n\x1a\nfakepngbytes",
        )

    # Reject corrupted DOCX
    with pytest.raises(ValueError, match=INVALID_RESUME_MESSAGE):
        analyze_and_store_resume(
            db=mock_db,
            user=principal,
            original_filename="broken.docx",
            mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            file_bytes=b"not a zip file",
        )

    # Reject random non-resume DOCX (essay / lecture notes / article)
    random_notes = _minimal_docx_bytes([
        "Chapter 1: Introduction to Distributed Systems and Python Microservices",
        "Distributed systems coordinate state across network nodes using consensus algorithms.",
        "In this lecture note we review Docker containers, FastAPI endpoints, and databases.",
        "Please read pages 10 to 25 before the next seminar and summarize the key points.",
    ])
    with pytest.raises(ValueError, match="Invalid document"):
        analyze_and_store_resume(
            db=mock_db,
            user=principal,
            original_filename="lecture_notes.docx",
            mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            file_bytes=random_notes,
        )

    # Reject invoice PDF even when it contains an email & phone
    invoice_pdf = _minimal_pdf_bytes(
        "Tax Invoice #4021 Bill To: Acme Corp Email: billing@vendor.com Phone: 9876543210 "
        "Subtotal: 5000 GSTIN: 29ABCDE1234F1Z5 Amount Due: 5900 Payment Receipt"
    )
    with pytest.raises(ValueError, match="Invalid document"):
        analyze_and_store_resume(
            db=mock_db,
            user=principal,
            original_filename="invoice.pdf",
            mime_type="application/pdf",
            file_bytes=invoice_pdf,
        )

    # Ensure zero files or DB records were saved for rejected documents
    assert list(tmp_path.iterdir()) == []
    assert mock_db.resume_records.count_documents({"user_id": principal["id"]}) == 0

    # Valid DOCX with JD matching (verify exact text error if LLM explicitly flags is_resume=False too)
    docx_bytes = _minimal_docx_bytes([
        "Priya Nair | priya@example.com | +91 9876543210 | github.com/priya | linkedin.com/in/priya",
        "B.Tech Computer Science, NIT",
        "Skills: Python, Machine Learning, NLP, FastAPI, MongoDB, Docker",
        "Project: Built Sentiment Analysis NLP platform with 92% accuracy serving 5000 users.",
        "Experience: Engineered scalable REST APIs reducing latency by 35%.",
    ])

    def fake_reject_llm(*args, **kwargs):
        return (
            ResumeEnhancementAI(
                is_resume=False,
                detected_document_type="assignment",
                rejection_reason="Not a personal CV",
            ),
            "gemini",
        )

    with monkeypatch.context() as m:
        m.setattr(llm_service, "generate_structured", fake_reject_llm)
        with pytest.raises(ValueError, match="Invalid document"):
            analyze_and_store_resume(
                db=mock_db,
                user=principal,
                original_filename="disguised_assignment.docx",
                mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                file_bytes=docx_bytes,
            )

    record = analyze_and_store_resume(
        db=mock_db,
        user=principal,
        original_filename="priya_resume.docx",
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        file_bytes=docx_bytes,
        job_description="Looking for a Python Machine Learning Engineer with NLP, Docker, Kubernetes, and AWS experience.",
    )
    assert record["file_format"] == "docx"
    assert record["ats_score"] >= 70
    assert "ats_breakdown" in record
    assert record["job_description_match"] is not None
    assert "Python" in record["job_description_match"]["matching_skills"]
    assert any(s.lower() in {"aws", "kubernetes"} for s in record["job_description_match"]["missing_skills"])

    # Clean up
    resumes.delete_resume(resume_id=record["id"], principal=principal, db=mock_db)
    assert len(resumes.list_my_resumes(principal=principal, db=mock_db)["resumes"]) == 0
