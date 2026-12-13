from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pymongo.database import Database

from app.core.database import get_db, serialize_doc, utc_now
from app.core.security import require_learner
from app.services.coding_generator import get_coding_performance_stats
from app.services.gamification import BADGE_CATALOG, compute_readiness_score
from app.services.learning_engine import (
    compute_learning_progress_summary,
    get_weak_topics_detail,
)
from app.services.study_plan_engine import get_or_create_active_plan
from app.services.weakness_engine import get_weakness_summary

router = APIRouter(prefix="/analytics", tags=["Analytics, Gamification & Notifications"])


@router.get("/dashboard")
def get_dashboard_analytics(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    """Return real per-user analytics across Learning, Coding, Interviews, and Resumes (no time tracking)."""
    user_id = principal["id"]
    role = principal["role"]
    coll = db.student_profiles if role == "student" else db.professional_profiles
    profile = serialize_doc(coll.find_one({"user_id": user_id})) or {}

    # Clear legacy 50 XP / 1d welcome defaults if the user has zero real activity yet
    if profile and (profile.get("xp_points", 0) > 0 or profile.get("current_streak", 0) > 0):
        has_activity = any(
            db[name].count_documents({"user_id": user_id}) > 0
            for name in (
                "interview_sessions",
                "answers",
                "coding_submissions",
                "resume_records",
                "topic_progress",
                "topic_assessments",
                "achievements",
            )
        )
        if not has_activity:
            coll.update_one(
                {"user_id": user_id},
                {
                    "$set": {
                        "xp_points": 0,
                        "current_streak": 0,
                        "longest_streak": 0,
                        "last_practice_date": None,
                    }
                },
            )
            profile["xp_points"] = 0
            profile["current_streak"] = 0
            profile["longest_streak"] = 0
            profile["last_practice_date"] = None

    readiness = compute_readiness_score(db, user_id)
    weakness_summary = get_weakness_summary(db, user_id)
    learning_stats = compute_learning_progress_summary(db, user_id)
    weak_topics_detail = get_weak_topics_detail(db, user_id)
    coding_stats = get_coding_performance_stats(db, user_id)
    study_plan = get_or_create_active_plan(db, principal)

    recent_sessions = [
        serialize_doc(s)
        for s in db.interview_sessions.find({"user_id": user_id}).sort("created_at", -1).limit(10)
    ]
    completed_sessions = [
        s for s in recent_sessions if s.get("status") == "completed" and s.get("overall_score") is not None
    ]
    score_trend = [
        {
            "label": f"#{idx + 1} {s.get('mode', '').replace('_', ' ').title()}",
            "score": s["overall_score"],
            "mode": s.get("mode"),
            "date": s["created_at"].isoformat() if hasattr(s.get("created_at"), "isoformat") else str(s.get("created_at", "")),
        }
        for idx, s in enumerate(reversed(completed_sessions))
    ]

    evals = list(db.evaluations.find({"user_id": user_id}))
    if evals:
        n = len(evals)
        acc_avg = round(sum(e["accuracy_score"] for e in evals) / n, 2)
        rel_avg = round(sum(e["relevance_score"] for e in evals) / n, 2)
        comp_avg = round(sum(e["completeness_score"] for e in evals) / n, 2)
        cla_avg = round(sum(e["clarity_score"] for e in evals) / n, 2)
        comm_avg = round(sum(e["communication_score"] for e in evals) / n, 2)
        category_breakdown = [
            {"metric": "Accuracy", "score": acc_avg},
            {"metric": "Relevance", "score": rel_avg},
            {"metric": "Completeness", "score": comp_avg},
            {"metric": "Clarity", "score": cla_avg},
            {"metric": "Communication", "score": comm_avg},
        ]
        tech_evals = [e for e in evals if e.get("mode") in {"technical", "full_mock", "resume_based"}]
        tech_perf = round(sum(e["overall_score"] for e in tech_evals) / len(tech_evals), 2) if tech_evals else acc_avg
    else:
        comm_avg = 0.0
        tech_perf = 0.0
        category_breakdown = [
            {"metric": m, "score": 0.0}
            for m in ("Accuracy", "Relevance", "Completeness", "Clarity", "Communication")
        ]

    interview_stats = {
        "total_completed": readiness["total_interviews_completed"],
        "average_score": readiness["average_interview_score"],
        "technical_performance": tech_perf,
        "communication_performance": comm_avg,
        "strong_areas": [t["topic"] for t in weakness_summary["strong_topics"][:5]],
        "weak_areas": [t["topic"] for t in weakness_summary["weak_topics"][:5]],
    }

    latest_resume = serialize_doc(
        db.resume_records.find_one({"user_id": user_id}, sort=[("created_at", -1)])
    )
    if latest_resume:
        latest_resume.pop("storage_path", None)

    resume_stats = {
        "has_resume": latest_resume is not None,
        "latest_ats_score": latest_resume.get("ats_score") if latest_resume else None,
        "latest_jd_compatibility": (
            latest_resume.get("job_description_match", {}).get("job_compatibility_score")
            if latest_resume and latest_resume.get("job_description_match")
            else None
        ),
        "missing_skills": latest_resume.get("missing_skills", []) if latest_resume else [],
        "improvement_suggestions": latest_resume.get("improvement_suggestions", [])[:4] if latest_resume else [],
    }

    unlocked_docs = {
        a["badge_code"]: serialize_doc(a)
        for a in db.achievements.find({"user_id": user_id})
    }
    achievements = []
    for code, meta in BADGE_CATALOG.items():
        unlocked = unlocked_docs.get(code)
        achievements.append(
            {
                "badge_code": code,
                "title": meta["title"],
                "description": meta["description"],
                "category": meta["category"],
                "xp_reward": meta["xp_reward"],
                "icon": meta["icon"],
                "unlocked": unlocked is not None,
                "unlocked_at": unlocked["unlocked_at"] if unlocked else None,
            }
        )

    unread_notifications = db.notifications.count_documents(
        {"user_id": user_id, "is_read": False}
    )

    return {
        "user": principal,
        "profile": profile,
        "readiness": readiness,
        "learning_stats": learning_stats,
        "coding_stats": coding_stats,
        "interview_stats": interview_stats,
        "resume_stats": resume_stats,
        "gamification": {
            "xp_points": profile.get("xp_points", 0),
            "current_streak": profile.get("current_streak", 0),
            "longest_streak": profile.get("longest_streak", 0),
            "achievements": achievements,
            "unlocked_count": len(unlocked_docs),
            "total_badges": len(BADGE_CATALOG),
        },
        "score_trend": score_trend,
        "category_breakdown": category_breakdown,
        "topic_progress": weakness_summary["all_topics"],
        "weak_topics": weakness_summary["weak_topics"],
        "assessment_weak_topics": weak_topics_detail["weak_topics"],
        "recommendations": weakness_summary["recommendations"],
        "recent_sessions": recent_sessions,
        "study_plan": study_plan,
        "latest_resume": latest_resume,
        "unread_notifications": unread_notifications,
    }


@router.get("/notifications")
def list_notifications(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    items = [
        serialize_doc(doc)
        for doc in db.notifications.find({"user_id": principal["id"]}).sort("created_at", -1).limit(30)
    ]
    return {"notifications": items}


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    res = db.notifications.update_one(
        {"_id": notification_id, "user_id": principal["id"]},
        {"$set": {"is_read": True, "read_at": utc_now()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"message": "Marked as read"}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    db.notifications.update_many(
        {"user_id": principal["id"], "is_read": False},
        {"$set": {"is_read": True, "read_at": utc_now()}},
    )
    return {"message": "All notifications marked as read"}
