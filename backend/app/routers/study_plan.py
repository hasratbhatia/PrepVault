from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import require_learner
from app.services.learning_engine import get_weak_topics_detail
from app.services.study_plan_engine import (
    generate_personalized_study_plan,
    get_or_create_active_plan,
)
from app.services.weakness_engine import get_weakness_summary

router = APIRouter(prefix="/study-plan", tags=["Study Plan & Automatic Progress"])


class RegenerateRoadmapRequest(BaseModel):
    total_phases: int = Field(default=4, ge=1, le=8)
    target_job_role: Optional[str] = Field(default=None, max_length=120)


@router.get("")
def get_active_study_plan(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    plan = get_or_create_active_plan(db, principal)
    weaknesses = get_weakness_summary(db, principal["id"])
    weak_detail = get_weak_topics_detail(db, principal["id"])
    return {
        "study_plan": plan,
        "weaknesses": weaknesses,
        "weak_topics_detail": weak_detail,
    }


@router.post("/generate")
def regenerate_study_plan(
    payload: RegenerateRoadmapRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    plan = generate_personalized_study_plan(
        db=db,
        user=principal,
        total_phases=payload.total_phases,
        target_job_role=payload.target_job_role,
    )
    return {"study_plan": plan}


@router.patch("/tasks")
def reject_manual_completion(principal: dict[str, Any] = Depends(require_learner)):
    """Manual topic completion is disabled; completion is automatically verified via assessments."""
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Manual topic completion is disabled. Complete the topic study and pass its assessment (>=70%) to mark it Completed.",
    )


@router.get("/weaknesses")
def get_my_weaknesses(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    return {
        **get_weakness_summary(db, principal["id"]),
        **get_weak_topics_detail(db, principal["id"]),
    }
