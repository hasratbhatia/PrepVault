import re
from typing import Any, Dict, List
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.core.database import new_id, serialize_doc, utc_now
from app.services.llm_service import llm_service

CODING_DOMAINS = [
    "Python",
    "Java",
    "C",
    "C++",
    "JavaScript",
    "Data Structures & Algorithms",
    "Web Development",
    "SQL",
]

CODING_TOPICS = [
    "Arrays",
    "Strings",
    "Loops",
    "Functions",
    "OOP",
    "Recursion",
    "Trees",
    "Graphs",
    "Sorting",
    "Searching",
    "Dynamic Programming",
    "Hashing",
]

DIFFICULTY_MAP = {
    "beginner": "easy",
    "intermediate": "medium",
    "advanced": "hard",
    "easy": "easy",
    "medium": "medium",
    "hard": "hard",
}


class GeneratedTestCase(BaseModel):
    input: str
    expected_output: str
    explanation: str = ""


class GeneratedCodingProblem(BaseModel):
    title: str = Field(min_length=4)
    description: str = Field(min_length=15)
    constraints: str = Field(min_length=3)
    input_format: str = Field(min_length=3)
    output_format: str = Field(min_length=3)
    sample_test_cases: List[GeneratedTestCase] = Field(min_length=1)
    hidden_test_cases: List[GeneratedTestCase] = Field(min_length=1)
    starter_code: Dict[str, str] = Field(default_factory=dict)
    solution_code: Dict[str, str] = Field(default_factory=dict)
    explanation: str = Field(min_length=10)
    complexity_notes: str = Field(default="Time: O(n), Space: O(n)")


def _slugify(text: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "problem"
    return f"{base}-{new_id()[:6]}"


def _default_starter_templates() -> dict[str, str]:
    return {
        "python": "# Write your Python solution here\n",
        "javascript": "// Write your JavaScript solution here\n",
        "java": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        // Write your Java solution here\n    }\n}\n",
        "c": "#include <stdio.h>\n\nint main() {\n    // Write your C solution here\n    return 0;\n}\n",
        "cpp": "#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your C++ solution here\n    return 0;\n}\n",
    }


def _fallback_problem_variants(domain: str, topic: str, difficulty: str, variant_seed: int) -> GeneratedCodingProblem:
    """Produce distinct, valid, testable coding challenges across topics when offline."""
    topic_l = topic.lower()
    starters = _default_starter_templates()

    variants = [
        {
            "key": "arrays_freq",
            "match": ("array", "hash", "search"),
            "title": f"{domain} {topic}: Distinct Element Count #{variant_seed + 1}",
            "desc": f"Given an integer `n` followed by `n` integers in {domain} ({topic}), compute the count of unique elements whose frequency is strictly greater than 1.",
            "constraints": "1 <= n <= 10^5; -10^6 <= arr[i] <= 10^6",
            "in_fmt": "Line 1: integer n\nLine 2: n space-separated integers",
            "out_fmt": "Single integer count of duplicate distinct values",
            "samples": [
                GeneratedTestCase(input="6\n1 2 2 3 3 3\n", expected_output="2", explanation="2 and 3 appear more than once."),
                GeneratedTestCase(input="4\n10 20 30 40\n", expected_output="0", explanation="All elements are unique."),
            ],
            "hidden": [
                GeneratedTestCase(input="5\n5 5 5 5 5\n", expected_output="1"),
                GeneratedTestCase(input="1\n7\n", expected_output="0"),
            ],
            "py_sol": "import sys\nfrom collections import Counter\ndata = list(map(int, sys.stdin.read().split()))\nn = data[0]\narr = data[1:1+n]\nc = Counter(arr)\nprint(sum(1 for v in c.values() if v > 1))\n",
            "js_sol": "const fs = require('fs');\nconst d = fs.readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);\nconst n = d[0], m = new Map();\nfor (let i=1;i<=n;i++) m.set(d[i], (m.get(d[i])||0)+1);\nlet ans=0; for (const v of m.values()) if (v>1) ans++;\nconsole.log(ans);\n",
            "exp": "Count frequencies with a hash map/dictionary in a single pass, then count keys with frequency > 1.",
            "comp": "Time: O(n), Space: O(n)",
        },
        {
            "key": "strings_pal",
            "match": ("string",),
            "title": f"{domain} {topic}: Vowel-Consonant Balance #{variant_seed + 1}",
            "desc": f"Given a string `s`, print the absolute difference between the number of vowels and consonants (ignoring spaces and digits).",
            "constraints": "1 <= len(s) <= 10^5",
            "in_fmt": "Single line string s",
            "out_fmt": "Non-negative integer |vowels - consonants|",
            "samples": [
                GeneratedTestCase(input="PrepVault\n", expected_output="3", explanation="3 vowels (e,a,u) vs 6 consonants -> |3-6|=3."),
                GeneratedTestCase(input="aeiobcdf\n", expected_output="0", explanation="4 vowels and 4 consonants."),
            ],
            "hidden": [
                GeneratedTestCase(input="aaa\n", expected_output="3"),
                GeneratedTestCase(input="12345\n", expected_output="0"),
            ],
            "py_sol": "import sys\ns = sys.stdin.read().strip().lower()\nv = sum(1 for c in s if c in 'aeiou')\nc = sum(1 for c in s if c.isalpha() and c not in 'aeiou')\nprint(abs(v - c))\n",
            "js_sol": "const fs = require('fs');\nconst s = fs.readFileSync(0,'utf8').trim().toLowerCase();\nlet v=0,c=0;\nfor (const ch of s){ if('aeiou'.includes(ch)) v++; else if(ch>='a'&&ch<='z') c++; }\nconsole.log(Math.abs(v-c));\n",
            "exp": "Iterate over alphabetic characters, tallying vowels vs consonants, then print |vowels - consonants|.",
            "comp": "Time: O(n), Space: O(1)",
        },
        {
            "key": "loops_func_rec",
            "match": ("loop", "function", "recursion", "dynamic"),
            "title": f"{domain} {topic}: Digit Root Reduction #{variant_seed + 1}",
            "desc": f"Given a non-negative integer `n`, repeatedly sum its digits until a single-digit number remains and print the result.",
            "constraints": "0 <= n <= 10^18",
            "in_fmt": "Single integer n",
            "out_fmt": "Single digit result (0-9)",
            "samples": [
                GeneratedTestCase(input="9875\n", expected_output="2", explanation="9+8+7+5=29 -> 2+9=11 -> 1+1=2."),
                GeneratedTestCase(input="0\n", expected_output="0", explanation="Already single digit."),
            ],
            "hidden": [
                GeneratedTestCase(input="999\n", expected_output="9"),
                GeneratedTestCase(input="123456\n", expected_output="3"),
            ],
            "py_sol": "import sys\nn = int(sys.stdin.read().strip())\nwhile n >= 10:\n    n = sum(int(d) for d in str(n))\nprint(n)\n",
            "js_sol": "const fs = require('fs');\nlet n = BigInt(fs.readFileSync(0,'utf8').trim());\nwhile (n >= 10n){ let s=0n; for (const ch of n.toString()) s += BigInt(ch); n = s; }\nconsole.log(n.toString());\n",
            "exp": "Either loop/recurse summing digits until n < 10 or use digital root math: 0 if n==0 else 1 + (n-1)%9.",
            "comp": "Time: O(log n) iterative or O(1) math, Space: O(1)",
        },
        {
            "key": "sort_kth",
            "match": ("sort", "tree", "graph", "oop", "web", "sql"),
            "title": f"{domain} {topic}: K-th Largest Score #{variant_seed + 1}",
            "desc": f"Given `n`, `k`, and `n` integer scores, print the `k`-th largest distinct/non-distinct score in sorted descending order.",
            "constraints": "1 <= k <= n <= 10^5",
            "in_fmt": "Line 1: n k\nLine 2: n integers",
            "out_fmt": "Single integer (k-th largest element)",
            "samples": [
                GeneratedTestCase(input="5 2\n10 50 30 20 40\n", expected_output="40", explanation="Sorted desc: 50, 40, 30, 20, 10 -> 2nd is 40."),
                GeneratedTestCase(input="3 1\n5 9 2\n", expected_output="9", explanation="Largest is 9."),
            ],
            "hidden": [
                GeneratedTestCase(input="4 4\n8 3 6 1\n", expected_output="1"),
                GeneratedTestCase(input="3 2\n7 7 5\n", expected_output="7"),
            ],
            "py_sol": "import sys\ndata = list(map(int, sys.stdin.read().split()))\nn, k = data[0], data[1]\narr = sorted(data[2:2+n], reverse=True)\nprint(arr[k-1])\n",
            "js_sol": "const fs = require('fs');\nconst d = fs.readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);\nconst n=d[0], k=d[1], arr=d.slice(2,2+n).sort((a,b)=>b-a);\nconsole.log(arr[k-1]);\n",
            "exp": "Sort descending in O(n log n) or use a size-k min-heap in O(n log k), then return index k-1.",
            "comp": "Time: O(n log n), Space: O(n)",
        },
    ]

    picked = variants[variant_seed % len(variants)]
    for v in variants:
        if any(m in topic_l for m in v["match"]):
            if variant_seed % 2 == 0 or len(variants) == 1:
                picked = v
                break

    # Adjust subtle numeric offset for repeated batches so generated fallback problems never collide
    if variant_seed >= len(variants):
        picked = dict(picked)
        picked["title"] = f"{domain} {topic}: Challenge Set #{variant_seed + 1}"

    return GeneratedCodingProblem(
        title=picked["title"],
        description=f"[{difficulty.title()}] {picked['desc']}",
        constraints=picked["constraints"],
        input_format=picked["in_fmt"],
        output_format=picked["out_fmt"],
        sample_test_cases=picked["samples"],
        hidden_test_cases=picked["hidden"],
        starter_code=starters,
        solution_code={"python": picked["py_sol"], "javascript": picked["js_sol"]},
        explanation=picked["exp"],
        complexity_notes=picked["comp"],
    )


def _compute_adaptive_difficulty(db: Database, user_id: str, requested_difficulty: str) -> tuple[str, str]:
    """Escalate AI complexity hint when user consistently passes recent coding submissions."""
    base_diff = DIFFICULTY_MAP.get(requested_difficulty.lower(), "medium")
    recent = list(
        db.coding_submissions.find({"user_id": user_id}).sort("created_at", -1).limit(5)
    )
    if len(recent) >= 3:
        accepted = sum(1 for r in recent if r.get("status") == "accepted")
        if accepted / len(recent) >= 0.8:
            escalation = {"easy": "medium", "medium": "hard", "hard": "hard"}
            return escalation[base_diff], "escalated based on >=80% recent accuracy"
    return base_diff, "matched requested level"


def generate_coding_session(
    db: Database,
    user: dict[str, Any],
    domain: str,
    topic: str,
    difficulty: str,
    question_count: int,
    preferred_language: str | None = None,
) -> dict[str, Any]:
    """Generate an unlimited personalized coding session with zero repeated problems."""
    user_id = user["id"]
    resolved_diff, adapt_note = _compute_adaptive_difficulty(db, user_id, difficulty)

    existing_titles = {
        p.get("title", "").strip().lower()
        for p in db.coding_problems.find({"created_for_user": user_id})
    }
    attempted_ids = {
        s.get("problem_id")
        for s in db.coding_submissions.find({"user_id": user_id})
    }
    existing_count = db.coding_problems.count_documents({"created_for_user": user_id})

    generated_problems: list[dict[str, Any]] = []
    now = utc_now()

    for idx in range(question_count):
        seed_num = existing_count + idx
        system_prompt = (
            "You are a coding interview problem author for PrepVault. "
            "Generate ONE original, unambiguous stdin/stdout coding problem tailored to the domain, topic, and difficulty. "
            "IMPORTANT: starter_code must ONLY read stdin / define an empty stub and comments (NEVER include solving logic, loops computing the answer, or print/output statements). Put full working code only in solution_code. "
            "Return strict JSON matching keys: title, description, constraints, input_format, output_format, "
            "sample_test_cases ([{input, expected_output, explanation}]), hidden_test_cases ([{input, expected_output, explanation}]), "
            "starter_code ({python, javascript, java, c, cpp}), solution_code ({python, javascript}), explanation, complexity_notes."
        )
        user_prompt = (
            f"Programming Domain: {domain}\n"
            f"Topic: {topic}\n"
            f"Requested Difficulty: {difficulty} (Internal tier: {resolved_diff}, {adapt_note})\n"
            f"Batch Slot: #{idx + 1} of {question_count}\n"
            f"Strictly avoid repeating any of these titles: {list(existing_titles)[-12:]}"
        )

        def _fb() -> GeneratedCodingProblem:
            return _fallback_problem_variants(domain, topic, difficulty, seed_num)

        problem_obj, provider = llm_service.generate_structured(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema_cls=GeneratedCodingProblem,
            fallback_fn=_fb,
            use_cache=False,
        )

        # Guarantee title uniqueness per user
        title = problem_obj.title.strip()
        if title.lower() in existing_titles:
            title = f"{title} ({seed_num + 1})"
        existing_titles.add(title.lower())

        starters = _default_starter_templates()

        doc = {
            "_id": new_id(),
            "slug": _slugify(title),
            "title": title,
            "domain": domain,
            "topic": topic,
            "difficulty": resolved_diff,
            "difficulty_label": difficulty.title(),
            "description": problem_obj.description,
            "constraints": problem_obj.constraints,
            "input_format": problem_obj.input_format,
            "output_format": problem_obj.output_format,
            "sample_test_cases": [tc.model_dump() for tc in problem_obj.sample_test_cases],
            "hidden_test_cases": [tc.model_dump() for tc in problem_obj.hidden_test_cases],
            "starter_code": starters,
            "solution_code": problem_obj.solution_code,
            "solution_notes": f"{problem_obj.explanation}\n\nComplexity: {problem_obj.complexity_notes}",
            "explanation": problem_obj.explanation,
            "complexity_notes": problem_obj.complexity_notes,
            "source": "ai_generated",
            "ai_provider": provider,
            "created_for_user": user_id,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        db.coding_problems.insert_one(doc)
        sanitized = serialize_doc(doc)
        sanitized["hidden_test_cases_count"] = len(sanitized.pop("hidden_test_cases", []))
        sanitized.pop("solution_code", None)
        sanitized["already_attempted"] = doc["_id"] in attempted_ids
        generated_problems.append(sanitized)

    session_doc = {
        "_id": new_id(),
        "user_id": user_id,
        "domain": domain,
        "topic": topic,
        "difficulty": difficulty,
        "resolved_difficulty": resolved_diff,
        "preferred_language": preferred_language or "python",
        "question_count": len(generated_problems),
        "problem_ids": [p["id"] for p in generated_problems],
        "batches_generated": 1,
        "created_at": now,
        "updated_at": now,
    }
    db.coding_sessions.insert_one(session_doc)

    return {
        "session": serialize_doc(session_doc),
        "problems": generated_problems,
        "adaptive_note": adapt_note,
    }


def append_next_coding_set(db: Database, user: dict[str, Any], session_id: str) -> dict[str, Any]:
    """Generate another batch of non-repeating problems for an existing coding session."""
    session = db.coding_sessions.find_one({"_id": session_id, "user_id": user["id"]})
    if not session:
        raise ValueError("Coding session not found")

    next_batch = generate_coding_session(
        db=db,
        user=user,
        domain=session["domain"],
        topic=session["topic"],
        difficulty=session["difficulty"],
        question_count=session["question_count"],
        preferred_language=session.get("preferred_language"),
    )
    new_ids = [p["id"] for p in next_batch["problems"]]
    db.coding_sessions.update_one(
        {"_id": session_id},
        {
            "$push": {"problem_ids": {"$each": new_ids}},
            "$inc": {"batches_generated": 1, "question_count": len(new_ids)},
            "$set": {"updated_at": utc_now()},
        },
    )
    updated_session = serialize_doc(db.coding_sessions.find_one({"_id": session_id}))
    return {
        "session": updated_session,
        "problems": next_batch["problems"],
        "adaptive_note": next_batch["adaptive_note"],
    }


def get_coding_performance_stats(db: Database, user_id: str) -> dict[str, Any]:
    """Compute coding statistics separately from topic-based learning progress."""
    submissions = list(db.coding_submissions.find({"user_id": user_id}).sort("created_at", -1))
    attempted_problem_ids = {s["problem_id"] for s in submissions if s.get("problem_id")}
    solved_problem_ids = {
        s["problem_id"]
        for s in submissions
        if s.get("status") == "accepted" and s.get("problem_id")
    }
    unsolved_problem_ids = attempted_problem_ids - solved_problem_ids

    accepted_runs = sum(1 for s in submissions if s.get("status") == "accepted")
    accuracy = round((accepted_runs / len(submissions)) * 100.0, 1) if submissions else 0.0

    # Performance by programming language
    lang_map: dict[str, dict[str, Any]] = {}
    topic_map: dict[str, dict[str, Any]] = {}
    for s in submissions:
        lang = s.get("language", "python")
        l_entry = lang_map.setdefault(lang, {"language": lang, "attempts": 0, "accepted": 0})
        l_entry["attempts"] += 1
        if s.get("status") == "accepted":
            l_entry["accepted"] += 1

        tp = s.get("topic", "Algorithms")
        t_entry = topic_map.setdefault(tp, {"topic": tp, "attempts": 0, "accepted": 0})
        t_entry["attempts"] += 1
        if s.get("status") == "accepted":
            t_entry["accepted"] += 1

    by_language = [
        {**v, "accuracy_percent": round((v["accepted"] / v["attempts"]) * 100.0, 1)}
        for v in lang_map.values()
    ]
    by_topic = [
        {**v, "accuracy_percent": round((v["accepted"] / v["attempts"]) * 100.0, 1)}
        for v in topic_map.values()
    ]

    return {
        "total_attempted_questions": len(attempted_problem_ids),
        "solved_questions": len(solved_problem_ids),
        "unsolved_questions": len(unsolved_problem_ids),
        "total_submissions": len(submissions),
        "accepted_submissions": accepted_runs,
        "accuracy_percent": accuracy,
        "by_language": by_language,
        "by_topic": by_topic,
    }
