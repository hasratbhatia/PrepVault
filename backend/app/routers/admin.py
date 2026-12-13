import re
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.database import Database

from app.core.database import get_db, new_id, serialize_doc, utc_now
from app.core.security import require_admin
from app.schemas.admin import (
    AdminCodingProblemCreate,
    AdminCodingProblemUpdate,
    AdminQuestionCreate,
    AdminQuestionUpdate,
    UserStatusUpdate,
)

router = APIRouter(prefix="/admin", tags=["Administrator Panel"])


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or new_id()[:8]


@router.get("/analytics")
def get_platform_analytics(
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    """Aggregate platform-wide statistics directly from MongoDB collections."""
    total_users = db.users.count_documents({})
    total_students = db.users.count_documents({"role": "student"})
    total_professionals = db.users.count_documents({"role": "working_professional"})
    active_users = db.users.count_documents({"is_active": True})

    all_sessions = list(db.interview_sessions.find({}))
    completed_sessions = [s for s in all_sessions if s.get("status") == "completed"]
    scored = [float(s["overall_score"]) for s in completed_sessions if s.get("overall_score") is not None]
    avg_platform_score = round(sum(scored) / len(scored), 2) if scored else 0.0

    mode_counts: dict[str, int] = {}
    for s in all_sessions:
        m = s.get("mode", "unknown")
        mode_counts[m] = mode_counts.get(m, 0) + 1
    popular_categories = sorted(
        [{"category": k.replace("_", " ").title(), "mode": k, "count": v} for k, v in mode_counts.items()],
        key=lambda x: x["count"],
        reverse=True,
    )

    total_questions = db.questions.count_documents({})
    total_coding_problems = db.coding_problems.count_documents({})
    total_coding_submissions = db.coding_submissions.count_documents({})
    total_resumes = db.resume_records.count_documents({})

    return {
        "total_users": total_users,
        "total_students": total_students,
        "total_working_professionals": total_professionals,
        "active_users": active_users,
        "total_interviews": len(all_sessions),
        "completed_interviews": len(completed_sessions),
        "average_platform_score": avg_platform_score,
        "popular_categories": popular_categories,
        "engagement": {
            "total_questions_in_bank": total_questions,
            "total_coding_problems": total_coding_problems,
            "total_coding_submissions": total_coding_submissions,
            "total_resumes_analyzed": total_resumes,
        },
    }


@router.get("/users")
def list_users(
    role: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    query: dict[str, Any] = {}
    if role in {"student", "working_professional"}:
        query["role"] = role
    if search:
        query["$or"] = [
            {"full_name": {"$regex": search, "$options": "i"}},
            {"email": {"$regex": search, "$options": "i"}},
        ]

    users_out = []
    for doc in db.users.find(query).sort("created_at", -1):
        u = serialize_doc(doc)
        u.pop("password_hash", None)
        coll = db.student_profiles if u["role"] == "student" else db.professional_profiles
        u["profile"] = serialize_doc(coll.find_one({"user_id": u["id"]}))
        u["interviews_count"] = db.interview_sessions.count_documents({"user_id": u["id"]})
        u["submissions_count"] = db.coding_submissions.count_documents({"user_id": u["id"]})
        users_out.append(u)
    return {"users": users_out}


@router.get("/users/{user_id}")
def get_user_detail(
    user_id: str,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    doc = db.users.find_one({"_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    u = serialize_doc(doc)
    u.pop("password_hash", None)
    coll = db.student_profiles if u["role"] == "student" else db.professional_profiles
    u["profile"] = serialize_doc(coll.find_one({"user_id": user_id}))
    u["recent_sessions"] = [
        serialize_doc(s)
        for s in db.interview_sessions.find({"user_id": user_id}).sort("created_at", -1).limit(10)
    ]
    return {"user": u}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: UserStatusUpdate,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    res = db.users.update_one(
        {"_id": user_id},
        {"$set": {"is_active": payload.is_active, "updated_at": utc_now()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User status updated", "is_active": payload.is_active}


@router.get("/questions")
def admin_list_questions(
    mode: Optional[str] = Query(default=None),
    difficulty: Optional[str] = Query(default=None),
    domain: Optional[str] = Query(default=None),
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    query: dict[str, Any] = {}
    if mode:
        query["mode"] = mode
    if difficulty:
        query["difficulty"] = difficulty
    if domain:
        query["domain"] = {"$regex": domain, "$options": "i"}
    questions = [serialize_doc(q) for q in db.questions.find(query).sort("created_at", -1)]
    return {"questions": questions}


@router.post("/questions", status_code=status.HTTP_201_CREATED)
def admin_create_question(
    payload: AdminQuestionCreate,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    now = utc_now()
    doc = {
        "_id": new_id(),
        **payload.model_dump(),
        "source": "admin",
        "is_active": True,
        "created_by": admin["id"],
        "created_at": now,
        "updated_at": now,
    }
    db.questions.insert_one(doc)
    return {"question": serialize_doc(doc)}


@router.put("/questions/{question_id}")
def admin_update_question(
    question_id: str,
    payload: AdminQuestionUpdate,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied for update")
    updates["updated_at"] = utc_now()
    res = db.questions.update_one({"_id": question_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Question not found")
    return {"question": serialize_doc(db.questions.find_one({"_id": question_id}))}


@router.delete("/questions/{question_id}")
def admin_delete_question(
    question_id: str,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    res = db.questions.delete_one({"_id": question_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Question not found")
    return {"message": "Question deleted"}


@router.get("/coding-problems")
def admin_list_coding_problems(
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    items = [serialize_doc(p) for p in db.coding_problems.find({}).sort("created_at", -1)]
    return {"problems": items}


@router.post("/coding-problems", status_code=status.HTTP_201_CREATED)
def admin_create_coding_problem(
    payload: AdminCodingProblemCreate,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    now = utc_now()
    slug = _slugify(payload.title)
    if db.coding_problems.find_one({"slug": slug}):
        slug = f"{slug}-{new_id()[:6]}"
    doc = {
        "_id": new_id(),
        "slug": slug,
        **payload.model_dump(),
        "is_active": True,
        "created_by": admin["id"],
        "created_at": now,
        "updated_at": now,
    }
    db.coding_problems.insert_one(doc)
    return {"problem": serialize_doc(doc)}


@router.put("/coding-problems/{problem_id}")
def admin_update_coding_problem(
    problem_id: str,
    payload: AdminCodingProblemUpdate,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied for update")
    updates["updated_at"] = utc_now()
    res = db.coding_problems.update_one({"_id": problem_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Coding problem not found")
    return {"problem": serialize_doc(db.coding_problems.find_one({"_id": problem_id}))}


@router.delete("/coding-problems/{problem_id}")
def admin_delete_coding_problem(
    problem_id: str,
    admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
):
    res = db.coding_problems.delete_one({"_id": problem_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Coding problem not found")
    return {"message": "Coding problem deleted"}


@router.get("/profile")
def admin_profile(admin: dict[str, Any] = Depends(require_admin)):
    return {"admin": admin}
