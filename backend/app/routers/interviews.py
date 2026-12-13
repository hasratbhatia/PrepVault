from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.database import Database

from app.core.database import get_db, serialize_doc
from app.core.rate_limit import limiter
from app.core.security import require_learner
from app.schemas.interview import StartInterviewRequest, SubmitAnswerRequest
from app.services.interview_engine import (
    complete_interview_session,
    get_session_details,
    start_interview_session,
    submit_and_evaluate_answer,
)

router = APIRouter(prefix="/interviews", tags=["Interviews & AI Evaluation"])


@router.post("/start", status_code=status.HTTP_201_CREATED)
@limiter.limit("30/minute")
def start_interview(
    request: Request,
    payload: StartInterviewRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return start_interview_session(
            db=db,
            user=principal,
            mode=payload.mode,
            job_role=payload.job_role,
            difficulty=payload.difficulty,
            question_count=payload.question_count,
            focus_topic=payload.focus_topic,
            resume_id=payload.resume_id,
            track_focus=payload.track_focus,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{session_id}/answer")
@limiter.limit("30/minute")
def submit_answer(
    request: Request,
    session_id: str,
    payload: SubmitAnswerRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return submit_and_evaluate_answer(
            db=db,
            user=principal,
            session_id=session_id,
            interview_question_id=payload.interview_question_id,
            input_mode=payload.input_mode,
            answer_text=payload.answer_text,
            selected_option=payload.selected_option,
            audio_transcript_raw=payload.audio_transcript_raw,
            time_taken_seconds=payload.time_taken_seconds,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{session_id}/complete")
def complete_session(
    session_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return complete_interview_session(db=db, user=principal, session_id=session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/history")
def list_interview_history(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    sessions = [
        serialize_doc(doc)
        for doc in db.interview_sessions.find({"user_id": principal["id"]}).sort("created_at", -1).limit(30)
    ]
    return {"sessions": sessions}


@router.get("/{session_id}")
def get_interview_session(
    session_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        return get_session_details(db=db, user=principal, session_id=session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
