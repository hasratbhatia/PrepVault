from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import require_learner
from app.services.learning_engine import (
    get_domain_roadmap,
    get_weak_topics_detail,
    initiate_topic_assessment,
    open_topic_for_study,
    submit_topic_assessment,
)

router = APIRouter(prefix="/learning", tags=["Topic Learning & Assessments"])


class AssessmentAnswerIn(BaseModel):
    question_id: str
    answer_text: str = ""


class SubmitTopicAssessmentRequest(BaseModel):
    answers: List[AssessmentAnswerIn] = Field(min_length=1)


@router.get("/roadmap")
def get_learning_roadmap(
    domain: Optional[str] = Query(default=None),
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    return get_domain_roadmap(db, principal["id"], domain=domain)


@router.post("/topics/{topic_id}/study")
def study_topic(
    topic_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return open_topic_for_study(db, principal, topic_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/topics/{topic_id}/complete-study")
def complete_topic_study_and_start_assessment(
    topic_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return initiate_topic_assessment(db, principal, topic_id, is_retest=False)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/topics/{topic_id}/retest")
def retest_weak_topic(
    topic_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return initiate_topic_assessment(db, principal, topic_id, is_retest=True)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/assessments/{assessment_id}/submit")
def submit_assessment(
    assessment_id: str,
    payload: SubmitTopicAssessmentRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return submit_topic_assessment(
            db=db,
            user=principal,
            assessment_id=assessment_id,
            answers=[a.model_dump() for a in payload.answers],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/weak-topics")
def list_weak_topics(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    return get_weak_topics_detail(db, principal["id"])
