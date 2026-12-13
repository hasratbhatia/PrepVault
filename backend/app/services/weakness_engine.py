from typing import Any
from pymongo.database import Database

from app.core.database import new_id, serialize_doc, utc_now


def classify_weakness(avg_score: float) -> tuple[str, bool]:
    """Return `(weakness_level, is_weak_flagged)` from 0-10 topic average."""
    if avg_score < 6.0:
        return "weak", True
    if avg_score < 8.0:
        return "moderate", False
    return "strong", False


def record_topic_performance(
    db: Database,
    user_id: str,
    topic: str,
    domain: str,
    score_out_of_10: float,
    communication_score: float | None = None,
) -> dict[str, Any]:
    """Update per-user per-topic progress and sync weakness recommendations."""
    now = utc_now()
    existing = db.progress.find_one({"user_id": user_id, "topic": topic})
    if existing:
        attempts = existing.get("attempts_count", 0) + 1
        prev_avg = float(existing.get("average_score", 0.0))
        new_avg = round(((prev_avg * (attempts - 1)) + score_out_of_10) / attempts, 2)
        best_score = round(max(float(existing.get("best_score", 0.0)), score_out_of_10), 2)
        prev_comm = existing.get("avg_communication_score")
        if communication_score is not None:
            if prev_comm is None:
                avg_comm = round(communication_score, 2)
            else:
                avg_comm = round(((float(prev_comm) * (attempts - 1)) + communication_score) / attempts, 2)
        else:
            avg_comm = prev_comm
    else:
        attempts = 1
        new_avg = round(score_out_of_10, 2)
        best_score = round(score_out_of_10, 2)
        avg_comm = round(communication_score, 2) if communication_score is not None else None

    weakness_level, is_weak = classify_weakness(new_avg)

    doc = {
        "user_id": user_id,
        "topic": topic,
        "domain": domain,
        "attempts_count": attempts,
        "average_score": new_avg,
        "best_score": best_score,
        "last_score": round(score_out_of_10, 2),
        "avg_communication_score": avg_comm,
        "weakness_level": weakness_level,
        "is_weak_flagged": is_weak,
        "last_practiced_at": now,
        "updated_at": now,
    }

    if existing:
        db.progress.update_one({"_id": existing["_id"]}, {"$set": doc})
        doc["_id"] = existing["_id"]
    else:
        doc["_id"] = new_id()
        doc["created_at"] = now
        db.progress.insert_one(doc)

    # Sync recommendation when topic is weak, or mark completed if strengthened
    existing_rec = db.recommendations.find_one(
        {"user_id": user_id, "topic": topic, "type": "topic_review"}
    )
    if is_weak:
        reason = (
            f"Average score in {topic} is {new_avg}/10 across {attempts} attempt(s). "
            "Focus on core concepts and structured explanations."
        )
        if existing_rec:
            db.recommendations.update_one(
                {"_id": existing_rec["_id"]},
                {"$set": {"status": "pending", "reason": reason, "priority": 1, "updated_at": now}},
            )
        else:
            db.recommendations.insert_one(
                {
                    "_id": new_id(),
                    "user_id": user_id,
                    "topic": topic,
                    "domain": domain,
                    "type": "topic_review",
                    "priority": 1,
                    "title": f"Strengthen {topic}",
                    "reason": reason,
                    "action_url": "/interviews/setup",
                    "status": "pending",
                    "created_at": now,
                    "updated_at": now,
                }
            )
    elif existing_rec and existing_rec.get("status") == "pending":
        db.recommendations.update_one(
            {"_id": existing_rec["_id"]},
            {"$set": {"status": "completed", "updated_at": now}},
        )

    return serialize_doc(doc)


def get_weakness_summary(db: Database, user_id: str) -> dict[str, Any]:
    """Compute weak subjects, communication weakness alert, and improvement trends."""
    records = [
        serialize_doc(doc)
        for doc in db.progress.find({"user_id": user_id}).sort("average_score", 1)
    ]
    weak_topics = [r for r in records if r.get("is_weak_flagged")]
    moderate_topics = [r for r in records if r.get("weakness_level") == "moderate"]
    strong_topics = [r for r in records if r.get("weakness_level") == "strong"]

    comm_scores = [
        r["avg_communication_score"]
        for r in records
        if r.get("avg_communication_score") is not None
    ]
    avg_comm = round(sum(comm_scores) / len(comm_scores), 2) if comm_scores else None
    communication_weakness = avg_comm is not None and avg_comm < 6.5

    # Coding accuracy check
    submissions = list(db.coding_submissions.find({"user_id": user_id}))
    accepted = sum(1 for s in submissions if s.get("status") == "accepted")
    coding_accuracy = round((accepted / len(submissions)) * 100, 1) if submissions else None

    recommendations = [
        serialize_doc(r)
        for r in db.recommendations.find({"user_id": user_id, "status": "pending"}).sort("priority", 1)
    ]

    return {
        "weak_topics": weak_topics,
        "moderate_topics": moderate_topics,
        "strong_topics": strong_topics,
        "all_topics": records,
        "average_communication_score": avg_comm,
        "communication_weakness_detected": communication_weakness,
        "coding_accuracy_percent": coding_accuracy,
        "recommendations": recommendations,
    }
