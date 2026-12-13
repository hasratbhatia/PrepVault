from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pymongo.database import Database

from app.core.database import get_db, serialize_doc, utc_now
from app.core.security import require_learner
from app.schemas.profile import ProfessionalProfileUpdate, StudentProfileUpdate

router = APIRouter(prefix="/profile", tags=["Profile & Catalog"])


@router.get("/catalog")
def get_catalog(db: Database = Depends(get_db)):
    """Return available target job roles and technical skills."""
    job_roles = [serialize_doc(doc) for doc in db.job_roles.find({"is_active": True}).sort("name", 1)]
    skills = [serialize_doc(doc) for doc in db.skills.find().sort("name", 1)]
    return {"job_roles": job_roles, "skills": skills}


@router.get("/me")
def get_my_profile(
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    role = principal["role"]
    collection = db.student_profiles if role == "student" else db.professional_profiles
    profile = serialize_doc(collection.find_one({"user_id": principal["id"]}))
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return {"user": principal, "profile": profile}


@router.put("/me")
def update_my_profile(
    payload: dict[str, Any],
    principal: dict[str, Any] = Depends(require_learner),
    db: Database = Depends(get_db),
):
    role = principal["role"]
    now = utc_now()

    if role == "student":
        validated = StudentProfileUpdate(**payload)
        updates = validated.model_dump(exclude_none=True)
        collection = db.student_profiles
    else:
        validated = ProfessionalProfileUpdate(**payload)
        updates = validated.model_dump(exclude_none=True)
        collection = db.professional_profiles

    if "full_name" in updates:
        full_name = updates.pop("full_name").strip()
        db.users.update_one(
            {"_id": principal["id"]},
            {"$set": {"full_name": full_name, "updated_at": now}},
        )

    if updates:
        updates["updated_at"] = now
        collection.update_one({"user_id": principal["id"]}, {"$set": updates})

    user_doc = serialize_doc(db.users.find_one({"_id": principal["id"]}))
    user_doc.pop("password_hash", None)
    profile_doc = serialize_doc(collection.find_one({"user_id": principal["id"]}))
    return {"user": user_doc, "profile": profile_doc}
