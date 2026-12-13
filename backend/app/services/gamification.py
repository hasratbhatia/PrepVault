from datetime import timedelta
from typing import Any
from pymongo.database import Database

from app.core.database import new_id, serialize_doc, utc_now

BADGE_CATALOG = {
    "first_interview": {
        "title": "First Mock Completed",
        "description": "Completed your first AI interview session.",
        "category": "milestone",
        "xp_reward": 100,
        "icon": "rocket",
    },
    "high_scorer": {
        "title": "Top Performer",
        "description": "Achieved an interview score of 8.0/10 or higher.",
        "category": "score",
        "xp_reward": 150,
        "icon": "trophy",
    },
    "streak_3": {
        "title": "3-Day Momentum",
        "description": "Practiced for 3 consecutive days.",
        "category": "streak",
        "xp_reward": 120,
        "icon": "flame",
    },
    "streak_7": {
        "title": "Weekly Warrior",
        "description": "Maintained a 7-day daily practice streak.",
        "category": "streak",
        "xp_reward": 250,
        "icon": "award",
    },
    "coding_solver": {
        "title": "Code Craftsman",
        "description": "Passed all test cases on a coding challenge.",
        "category": "coding",
        "xp_reward": 120,
        "icon": "code",
    },
    "resume_ready": {
        "title": "Resume Verified",
        "description": "Analyzed your PDF resume with AI insights.",
        "category": "milestone",
        "xp_reward": 80,
        "icon": "file-check",
    },
    "five_sessions": {
        "title": "Interview Veteran",
        "description": "Completed 5 full practice interview sessions.",
        "category": "volume",
        "xp_reward": 200,
        "icon": "star",
    },
}


def _profile_collection(db: Database, role: str):
    return db.student_profiles if role == "student" else db.professional_profiles


def compute_readiness_score(db: Database, user_id: str) -> dict[str, Any]:
    """Calculate 0-100 readiness score from real user performance.

    Formula:
      Readiness = 0.50 * (avg_interview_score * 10)
                + 0.25 * coding_accuracy_pct
                + 0.15 * aptitude_accuracy_pct
                + 0.10 * min(100, completed_sessions * 10)
    """
    completed_sessions = list(
        db.interview_sessions.find({"user_id": user_id, "status": "completed"})
    )
    scores = [
        float(s["overall_score"])
        for s in completed_sessions
        if s.get("overall_score") is not None
    ]
    avg_interview_score = round(sum(scores) / len(scores), 2) if scores else 0.0

    submissions = list(db.coding_submissions.find({"user_id": user_id}))
    if submissions:
        accepted = sum(1 for s in submissions if s.get("status") == "accepted")
        coding_accuracy = round((accepted / len(submissions)) * 100.0, 1)
    else:
        coding_accuracy = 0.0

    aptitude_evals = list(
        db.evaluations.find({"user_id": user_id, "mode": "aptitude"})
    )
    if aptitude_evals:
        apt_avg = sum(float(e.get("overall_score", 0.0)) for e in aptitude_evals) / len(aptitude_evals)
        aptitude_accuracy = round(apt_avg * 10.0, 1)
    else:
        aptitude_accuracy = 0.0

    consistency_component = min(100.0, len(completed_sessions) * 10.0)
    readiness = round(
        0.50 * (avg_interview_score * 10.0)
        + 0.25 * coding_accuracy
        + 0.15 * aptitude_accuracy
        + 0.10 * consistency_component,
        1,
    )
    return {
        "readiness_score": min(100.0, max(0.0, readiness)),
        "average_interview_score": avg_interview_score,
        "total_interviews_completed": len(completed_sessions),
        "coding_accuracy_percent": coding_accuracy,
        "aptitude_accuracy_percent": aptitude_accuracy,
        "formula": "0.50*(interview_avg*10) + 0.25*coding_acc + 0.15*aptitude_acc + 0.10*min(100, sessions*10)",
    }


def unlock_badge(db: Database, user_id: str, role: str, badge_code: str) -> dict[str, Any] | None:
    """Idempotently unlock an achievement badge and grant XP + notification."""
    if badge_code not in BADGE_CATALOG:
        return None
    if db.achievements.find_one({"user_id": user_id, "badge_code": badge_code}):
        return None

    meta = BADGE_CATALOG[badge_code]
    now = utc_now()
    doc = {
        "_id": new_id(),
        "user_id": user_id,
        "badge_code": badge_code,
        "title": meta["title"],
        "description": meta["description"],
        "category": meta["category"],
        "xp_reward": meta["xp_reward"],
        "icon": meta["icon"],
        "unlocked_at": now,
    }
    db.achievements.insert_one(doc)

    coll = _profile_collection(db, role)
    coll.update_one({"user_id": user_id}, {"$inc": {"xp_points": meta["xp_reward"]}})
    db.notifications.insert_one(
        {
            "_id": new_id(),
            "user_id": user_id,
            "type": "milestone",
            "title": f"Badge Unlocked: {meta['title']}!",
            "message": f"{meta['description']} (+{meta['xp_reward']} XP)",
            "action_url": "/analytics",
            "is_read": False,
            "created_at": now,
        }
    )
    return serialize_doc(doc)


def award_practice_activity(
    db: Database,
    user_id: str,
    role: str,
    xp_earned: int,
) -> dict[str, Any]:
    """Increment XP, update daily streak, refresh readiness score, and check streak badges."""
    coll = _profile_collection(db, role)
    profile = coll.find_one({"user_id": user_id}) or {}
    today = utc_now().date()
    today_str = today.isoformat()
    yesterday_str = (today - timedelta(days=1)).isoformat()

    last_date = profile.get("last_practice_date")
    current_streak = int(profile.get("current_streak", 0))
    longest_streak = int(profile.get("longest_streak", 0))

    if last_date == today_str:
        new_streak = max(1, current_streak)
    elif last_date == yesterday_str:
        new_streak = current_streak + 1
    else:
        new_streak = 1

    longest_streak = max(longest_streak, new_streak)
    metrics = compute_readiness_score(db, user_id)

    coll.update_one(
        {"user_id": user_id},
        {
            "$inc": {"xp_points": xp_earned},
            "$set": {
                "current_streak": new_streak,
                "longest_streak": longest_streak,
                "last_practice_date": today_str,
                "readiness_score": metrics["readiness_score"],
                "updated_at": utc_now(),
            },
        },
    )

    if new_streak >= 3:
        unlock_badge(db, user_id, role, "streak_3")
    if new_streak >= 7:
        unlock_badge(db, user_id, role, "streak_7")

    return metrics
