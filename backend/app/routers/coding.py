from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo.database import Database

from app.core.database import get_db, new_id, serialize_doc, utc_now
from app.core.security import require_learner
from app.schemas.coding import CodeExecuteRequest, StartCodingSessionRequest
from app.services.coding_generator import (
    CODING_DOMAINS,
    CODING_TOPICS,
    append_next_coding_set,
    generate_coding_session,
    get_coding_performance_stats,
)
from app.services.coding_sandbox import SandboxExecutionError, coding_sandbox_service
from app.services.gamification import award_practice_activity, unlock_badge

router = APIRouter(prefix="/coding", tags=["Coding Practice"])


def _sanitize_problem_for_learner(doc: dict[str, Any]) -> dict[str, Any]:
    item = serialize_doc(doc)
    item["hidden_test_cases_count"] = len(item.pop("hidden_test_cases", []))
    item.pop("solution_code", None)
    item["starter_code"] = {
        "python": "# Write your Python solution here\n",
        "javascript": "// Write your JavaScript solution here\n",
        "java": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        // Write your Java solution here\n    }\n}\n",
        "c": "#include <stdio.h>\n\nint main() {\n    // Write your C solution here\n    return 0;\n}\n",
        "cpp": "#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your C++ solution here\n    return 0;\n}\n",
    }
    return item


@router.get("/catalog")
def get_coding_catalog(principal: dict[str, Any] = Depends(require_learner)):
    return {
        "domains": CODING_DOMAINS,
        "topics": CODING_TOPICS,
        "difficulties": ["beginner", "intermediate", "advanced"],
    }


@router.post("/session/start")
def start_personalized_coding_session(
    payload: StartCodingSessionRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    return generate_coding_session(
        db=db,
        user=principal,
        domain=payload.domain,
        topic=payload.topic,
        difficulty=payload.difficulty,
        question_count=payload.question_count,
        preferred_language=payload.language,
    )


@router.post("/session/{session_id}/next-set")
def generate_next_coding_batch(
    session_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return append_next_coding_set(db=db, user=principal, session_id=session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/stats")
def get_my_coding_stats(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    return get_coding_performance_stats(db, principal["id"])


@router.get("/problems")
def list_coding_problems(
    difficulty: Optional[str] = Query(default=None),
    topic: Optional[str] = Query(default=None),
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    query: dict[str, Any] = {
        "is_active": True,
        "$or": [
            {"created_for_user": {"$exists": False}},
            {"created_for_user": None},
            {"created_for_user": principal["id"]},
        ],
    }
    if difficulty:
        query["difficulty"] = difficulty
    if topic:
        query["topic"] = {"$regex": topic, "$options": "i"}
    problems = [
        _sanitize_problem_for_learner(doc)
        for doc in db.coding_problems.find(query).sort("created_at", -1)
    ]
    return {"problems": problems}


@router.get("/problems/{problem_id}")
def get_coding_problem(
    problem_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    doc = db.coding_problems.find_one({"_id": problem_id, "is_active": True})
    if not doc:
        raise HTTPException(status_code=404, detail="Coding problem not found")
    return {"problem": _sanitize_problem_for_learner(doc)}


@router.get("/problems/{problem_id}/solution")
def get_coding_solution(
    problem_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    doc = db.coding_problems.find_one({"_id": problem_id, "is_active": True})
    if not doc:
        raise HTTPException(status_code=404, detail="Coding problem not found")
    return {
        "problem_id": problem_id,
        "title": doc.get("title"),
        "solution_code": doc.get("solution_code", {}),
        "explanation": doc.get("explanation") or doc.get("solution_notes", ""),
        "complexity_notes": doc.get("complexity_notes", ""),
    }


@router.post("/execute")
def execute_code(
    payload: CodeExecuteRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    problem = db.coding_problems.find_one({"_id": payload.problem_id, "is_active": True})
    if not problem:
        raise HTTPException(status_code=404, detail="Coding problem not found")

    sample_cases = [dict(tc, is_hidden=False) for tc in problem.get("sample_test_cases", [])]
    test_cases = list(sample_cases)
    if payload.run_hidden_tests:
        hidden_cases = [dict(tc, is_hidden=True) for tc in problem.get("hidden_test_cases", [])]
        test_cases.extend(hidden_cases)

    try:
        outcome = coding_sandbox_service.execute_against_test_cases(
            language=payload.language,
            source_code=payload.source_code,
            test_cases=test_cases,
        )
    except SandboxExecutionError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    now = utc_now()
    submission_doc = {
        "_id": new_id(),
        "user_id": principal["id"],
        "problem_id": problem["_id"],
        "problem_title": problem["title"],
        "domain": problem.get("domain", payload.language.title()),
        "topic": problem.get("topic", "Algorithms"),
        "difficulty": problem.get("difficulty", "medium"),
        "interview_session_id": payload.interview_session_id,
        "coding_session_id": payload.coding_session_id,
        "language": payload.language,
        "source_code": payload.source_code,
        "is_official_submission": payload.run_hidden_tests,
        "status": outcome["status"],
        "passed_test_cases": outcome["passed_test_cases"],
        "total_test_cases": outcome["total_test_cases"],
        "execution_time_ms": outcome["execution_time_ms"],
        "memory_used_kb": outcome["memory_used_kb"],
        "test_results": outcome["test_results"],
        "stderr": outcome["stderr"],
        "created_at": now,
    }

    if payload.run_hidden_tests:
        # Coding practice is tracked separately from topic-based learning progress
        db.coding_submissions.insert_one(submission_doc)
        xp = 60 if outcome["status"] == "accepted" else 15
        award_practice_activity(db, principal["id"], principal["role"], xp_earned=xp)
        if outcome["status"] == "accepted":
            unlock_badge(db, principal["id"], principal["role"], "coding_solver")

    return {"submission": serialize_doc(submission_doc)}


@router.get("/submissions")
def list_my_submissions(
    problem_id: Optional[str] = Query(default=None),
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    query: dict[str, Any] = {"user_id": principal["id"]}
    if problem_id:
        query["problem_id"] = problem_id
    submissions = [
        serialize_doc(doc)
        for doc in db.coding_submissions.find(query).sort("created_at", -1).limit(50)
    ]
    return {"submissions": submissions}
