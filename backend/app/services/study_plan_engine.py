from typing import Any, List, Optional
from pydantic import BaseModel
from pymongo.database import Database

from app.core.database import new_id, serialize_doc, utc_now
from app.services.learning_engine import LEARNING_TOPICS, compute_learning_progress_summary
from app.services.llm_service import llm_service
from app.services.weakness_engine import get_weakness_summary


class StudyMilestoneSchema(BaseModel):
    milestone_id: str
    topic_id: Optional[str] = None
    title: str
    category: str
    status: str = "Not Started"


class StudyPhaseSchema(BaseModel):
    phase_number: int
    theme: str
    mock_interview_target: str
    coding_target: str
    milestones: List[StudyMilestoneSchema]


class GeneratedStudyPlanSchema(BaseModel):
    title: str
    summary: str
    phases: List[StudyPhaseSchema]


def generate_personalized_study_plan(
    db: Database,
    user: dict[str, Any],
    total_phases: int = 4,
    target_job_role: Optional[str] = None,
) -> dict[str, Any]:
    """Generate and persist a topic-based AI roadmap (no time-based tracking)."""
    role = user["role"]
    coll = db.student_profiles if role == "student" else db.professional_profiles
    profile = coll.find_one({"user_id": user["id"]}) or {}

    resolved_role = target_job_role or profile.get("target_job_role", "Software Engineer")
    skills = profile.get("technical_skills", [])
    weakness_data = get_weakness_summary(db, user["id"])
    weak_topics = [w["topic"] for w in weakness_data["weak_topics"]]
    yoe = float(profile.get("years_of_experience", 0))

    topic_status_map = {
        tp["topic_id"]: tp["status"]
        for tp in db.topic_progress.find({"user_id": user["id"]})
    }

    system_prompt = (
        "You are a senior career & interview coach at PrepVault. "
        "Generate a structured topic-based preparation roadmap (WITHOUT any hours or time estimates) as strict JSON: "
        "title, summary, phases (list of {phase_number, theme, mock_interview_target, coding_target, "
        "milestones: [{milestone_id, topic_id, title, category, status}]})."
    )
    user_prompt = (
        f"User Role: {role} (Experience: {yoe} yrs)\n"
        f"Target Job Role: {resolved_role}\n"
        f"Current Skills: {skills[:8]}\n"
        f"Weak Topics: {weak_topics[:5]}\n"
        f"Total Phases: {total_phases}\n"
        f"Career Goals: {profile.get('career_goals', 'Crack technical & behavioral interviews')}"
    )

    def _fallback() -> GeneratedStudyPlanSchema:
        phases: list[StudyPhaseSchema] = []
        pool = LEARNING_TOPICS
        chunk_size = max(2, len(pool) // max(1, total_phases))
        for ph in range(1, total_phases + 1):
            slice_topics = pool[(ph - 1) * chunk_size : ph * chunk_size] or pool[:2]
            theme = (
                f"Phase {ph}: {slice_topics[0]['domain']} & Core Mastery"
                if role == "student"
                else f"Phase {ph}: Architecture, {slice_topics[0]['domain']} & Transition"
            )
            milestones = [
                StudyMilestoneSchema(
                    milestone_id=f"p{ph}_{t['topic_id']}",
                    topic_id=t["topic_id"],
                    title=f"{t['domain']}: {t['title']}",
                    category="topic_assessment",
                    status=topic_status_map.get(t["topic_id"], "Not Started"),
                )
                for t in slice_topics[:4]
            ]
            phases.append(
                StudyPhaseSchema(
                    phase_number=ph,
                    theme=theme,
                    mock_interview_target=f"{resolved_role} Mock Round + Weak-Area Remediation",
                    coding_target="Personalized Unlimited Coding Drills",
                    milestones=milestones,
                )
            )

        return GeneratedStudyPlanSchema(
            title=f"{resolved_role} Automatic Mastery Roadmap",
            summary=(
                f"Topic-based progression for {'experienced transition' if role == 'working_professional' else 'campus placement'}"
                + (f", prioritizing weak areas: {', '.join(weak_topics[:3])}." if weak_topics else ".")
            ),
            phases=phases,
        )

    plan_obj, provider = llm_service.generate_structured(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        schema_cls=GeneratedStudyPlanSchema,
        fallback_fn=_fallback,
        use_cache=False,
    )

    # Sync live DB statuses onto generated milestones
    for phase in plan_obj.phases:
        for ms in phase.milestones:
            if ms.topic_id and ms.topic_id in topic_status_map:
                ms.status = topic_status_map[ms.topic_id]

    now = utc_now()
    db.study_plans.update_many(
        {"user_id": user["id"], "is_active": True},
        {"$set": {"is_active": False, "updated_at": now}},
    )

    plan_doc = {
        "_id": new_id(),
        "user_id": user["id"],
        "user_role": role,
        "target_job_role": resolved_role,
        "title": plan_obj.title,
        "summary": plan_obj.summary,
        "total_phases": total_phases,
        "phases": [p.model_dump() for p in plan_obj.phases],
        "weak_topics_snapshot": weak_topics,
        "ai_provider": provider,
        "is_active": True,
        "last_adapted_at": now,
        "created_at": now,
        "updated_at": now,
    }
    db.study_plans.insert_one(plan_doc)
    return serialize_doc(plan_doc)


def get_or_create_active_plan(db: Database, user: dict[str, Any]) -> dict[str, Any]:
    existing = db.study_plans.find_one(
        {"user_id": user["id"], "is_active": True}, sort=[("created_at", -1)]
    )
    if existing and "phases" in existing:
        # Refresh live topic statuses automatically from topic_progress
        topic_status_map = {
            tp["topic_id"]: tp["status"]
            for tp in db.topic_progress.find({"user_id": user["id"]})
        }
        for phase in existing.get("phases", []):
            for ms in phase.get("milestones", []):
                if ms.get("topic_id"):
                    ms["status"] = topic_status_map.get(ms["topic_id"], "Not Started")
        out = serialize_doc(existing)
        out["learning_summary"] = compute_learning_progress_summary(db, user["id"])
        return out
    created = generate_personalized_study_plan(db, user)
    created["learning_summary"] = compute_learning_progress_summary(db, user["id"])
    return created
