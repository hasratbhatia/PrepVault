from pathlib import Path
from typing import Any, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.core.database import get_db, serialize_doc
from app.core.security import require_learner
from app.services.resume_analyzer import (
    analyze_and_store_resume,
    match_existing_resume_with_jd,
)

router = APIRouter(prefix="/resumes", tags=["AI Resume Analyzer"])


class JobDescriptionMatchRequest(BaseModel):
    job_description: str = Field(min_length=20, max_length=15000)


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    job_description: Optional[str] = Form(default=None),
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    content = await file.read()
    try:
        record = analyze_and_store_resume(
            db=db,
            user=principal,
            original_filename=file.filename or "",
            mime_type=file.content_type or "",
            file_bytes=content,
            job_description=job_description,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"resume": record}


@router.post("/{resume_id}/match-jd")
def match_resume_against_jd(
    resume_id: str,
    payload: JobDescriptionMatchRequest,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    try:
        record = match_existing_resume_with_jd(
            db=db,
            user_id=principal["id"],
            resume_id=resume_id,
            job_description=payload.job_description,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"resume": record}


@router.get("")
def list_my_resumes(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    records = []
    for doc in db.resume_records.find({"user_id": principal["id"]}).sort("created_at", -1):
        item = serialize_doc(doc)
        item.pop("storage_path", None)
        records.append(item)
    return {"resumes": records}


@router.delete("/{resume_id}")
def delete_resume(
    resume_id: str,
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    doc = db.resume_records.find_one({"_id": resume_id, "user_id": principal["id"]})
    if not doc:
        raise HTTPException(status_code=404, detail="Resume not found")
    storage_path = doc.get("storage_path")
    if storage_path:
        try:
            Path(storage_path).unlink(missing_ok=True)
        except OSError:
            pass
    db.resume_records.delete_one({"_id": resume_id})
    return {"message": "Resume deleted successfully"}
