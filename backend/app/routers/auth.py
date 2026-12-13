from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.database import Database

from app.core.config import get_settings
from app.core.database import get_db, new_id, serialize_doc, utc_now
from app.core.rate_limit import limiter
from app.core.security import (
    create_access_token,
    create_password_reset_token,
    create_refresh_token,
    decode_token,
    get_current_principal,
    hash_password,
    verify_password,
)
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ProfessionalRegisterRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    StudentRegisterRequest,
    TokenResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _dashboard_route(role: str) -> str:
    if role == "admin":
        return "/admin/dashboard"
    if role == "working_professional":
        return "/professional/dashboard"
    return "/student/dashboard"


def _build_user_bundle(db: Database, user_doc: dict[str, Any]) -> dict[str, Any]:
    user = serialize_doc(user_doc)
    user.pop("password_hash", None)
    role = user.get("role")
    if role == "student":
        profile = serialize_doc(db.student_profiles.find_one({"user_id": user["id"]}))
        user["profile"] = profile
    elif role == "working_professional":
        profile = serialize_doc(
            db.professional_profiles.find_one({"user_id": user["id"]})
        )
        user["profile"] = profile
    return user


@router.post(
    "/register/student",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("15/minute")
def register_student(
    request: Request,
    payload: StudentRegisterRequest,
    db: Database = Depends(get_db),
):
    email = payload.email.lower().strip()
    if db.users.find_one({"email": email}) or db.admins.find_one({"email": email}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    now = utc_now()
    user_id = new_id()
    user_doc = {
        "_id": user_id,
        "email": email,
        "password_hash": hash_password(payload.password),
        "full_name": payload.full_name.strip(),
        "role": "student",
        "is_active": True,
        "last_login_at": now,
        "created_at": now,
        "updated_at": now,
    }
    profile_doc = {
        "_id": new_id(),
        "user_id": user_id,
        "college_university": payload.college_university.strip(),
        "degree": payload.degree.strip(),
        "branch": payload.branch.strip(),
        "current_semester_year": payload.current_semester_year.strip(),
        "technical_skills": [s.strip() for s in payload.technical_skills if s.strip()],
        "target_job_role": payload.target_job_role.strip(),
        "daily_study_minutes": 60,
        "preferred_languages": ["python", "javascript"],
        "xp_points": 0,
        "current_streak": 0,
        "longest_streak": 0,
        "last_practice_date": None,
        "readiness_score": 0.0,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_one(user_doc)
    db.student_profiles.insert_one(profile_doc)
    db.notifications.insert_one(
        {
            "_id": new_id(),
            "user_id": user_id,
            "type": "welcome",
            "title": "Welcome to PrepVault Student Studio!",
            "message": f"Start your {payload.target_job_role} placement prep with an AI mock interview.",
            "action_url": "/interviews/setup",
            "is_read": False,
            "created_at": now,
        }
    )

    user_bundle = _build_user_bundle(db, user_doc)
    return TokenResponse(
        access_token=create_access_token(user_id, "student"),
        refresh_token=create_refresh_token(user_id, "student"),
        role="student",
        redirect_to=_dashboard_route("student"),
        user=user_bundle,
    )


@router.post(
    "/register/professional",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("15/minute")
def register_professional(
    request: Request,
    payload: ProfessionalRegisterRequest,
    db: Database = Depends(get_db),
):
    email = payload.email.lower().strip()
    if db.users.find_one({"email": email}) or db.admins.find_one({"email": email}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    now = utc_now()
    user_id = new_id()
    user_doc = {
        "_id": user_id,
        "email": email,
        "password_hash": hash_password(payload.password),
        "full_name": payload.full_name.strip(),
        "role": "working_professional",
        "is_active": True,
        "last_login_at": now,
        "created_at": now,
        "updated_at": now,
    }
    profile_doc = {
        "_id": new_id(),
        "user_id": user_id,
        "current_company": payload.current_company.strip(),
        "current_job_role": payload.current_job_role.strip(),
        "years_of_experience": payload.years_of_experience,
        "technical_skills": [s.strip() for s in payload.technical_skills if s.strip()],
        "target_job_role": payload.target_job_role.strip(),
        "career_goals": payload.career_goals.strip(),
        "desired_career_transition": payload.desired_career_transition.strip(),
        "daily_study_minutes": 60,
        "preferred_languages": ["python", "java"],
        "xp_points": 0,
        "current_streak": 0,
        "longest_streak": 0,
        "last_practice_date": None,
        "readiness_score": 0.0,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_one(user_doc)
    db.professional_profiles.insert_one(profile_doc)
    db.notifications.insert_one(
        {
            "_id": new_id(),
            "user_id": user_id,
            "type": "welcome",
            "title": "Welcome to PrepVault Pro Track!",
            "message": f"Your transition roadmap toward {payload.target_job_role} is ready.",
            "action_url": "/study-plan",
            "is_read": False,
            "created_at": now,
        }
    )

    user_bundle = _build_user_bundle(db, user_doc)
    return TokenResponse(
        access_token=create_access_token(user_id, "working_professional"),
        refresh_token=create_refresh_token(user_id, "working_professional"),
        role="working_professional",
        redirect_to=_dashboard_route("working_professional"),
        user=user_bundle,
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("15/minute")
def login_user(
    request: Request,
    payload: LoginRequest,
    db: Database = Depends(get_db),
):
    email = payload.email.lower().strip()
    user_doc = db.users.find_one({"email": email})
    if not user_doc or not verify_password(payload.password, user_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated. Contact administrator.",
        )

    now = utc_now()
    db.users.update_one({"_id": user_doc["_id"]}, {"$set": {"last_login_at": now, "updated_at": now}})
    user_doc["last_login_at"] = now

    role = user_doc["role"]
    user_bundle = _build_user_bundle(db, user_doc)
    return TokenResponse(
        access_token=create_access_token(user_doc["_id"], role),
        refresh_token=create_refresh_token(user_doc["_id"], role),
        role=role,
        redirect_to=_dashboard_route(role),
        user=user_bundle,
    )


@router.post("/admin/login", response_model=TokenResponse)
@limiter.limit("10/minute")
def login_admin(
    request: Request,
    payload: LoginRequest,
    db: Database = Depends(get_db),
):
    email = payload.email.lower().strip()
    admin_doc = db.admins.find_one({"email": email})
    if not admin_doc or not verify_password(payload.password, admin_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator credentials",
        )
    if not admin_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator account is disabled",
        )

    now = utc_now()
    db.admins.update_one(
        {"_id": admin_doc["_id"]},
        {"$set": {"last_login_at": now, "updated_at": now}},
    )
    admin = serialize_doc(admin_doc)
    admin.pop("password_hash", None)
    admin["role"] = "admin"
    admin["last_login_at"] = now

    return TokenResponse(
        access_token=create_access_token(admin_doc["_id"], "admin"),
        refresh_token=create_refresh_token(admin_doc["_id"], "admin"),
        role="admin",
        redirect_to=_dashboard_route("admin"),
        user=admin,
    )


@router.post("/refresh")
def refresh_tokens(payload: RefreshTokenRequest, db: Database = Depends(get_db)):
    decoded = decode_token(payload.refresh_token, expected_type="refresh")
    sub = decoded["sub"]
    role = decoded["role"]

    if role == "admin":
        account = db.admins.find_one({"_id": sub})
    else:
        account = db.users.find_one({"_id": sub})

    if not account or not account.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not active",
        )

    return {
        "access_token": create_access_token(sub, role),
        "refresh_token": create_refresh_token(sub, role),
        "token_type": "bearer",
        "role": role,
    }


@router.post("/logout")
def logout_user():
    """Stateless JWT logout endpoint; client clears stored tokens."""
    return {"message": "Logged out successfully"}


@router.post("/forgot-password")
@limiter.limit("10/minute")
def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    db: Database = Depends(get_db),
):
    settings = get_settings()
    email = payload.email.lower().strip()
    user_doc = db.users.find_one({"email": email})
    response: dict[str, Any] = {
        "message": "If an account exists for this email, a password reset link/token has been issued."
    }
    if user_doc:
        token = create_password_reset_token(
            user_doc["_id"], user_doc["role"], email
        )
        if settings.DEBUG:
            response["reset_token"] = token
    return response


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Database = Depends(get_db)):
    decoded = decode_token(payload.reset_token, expected_type="password_reset")
    user_id = decoded["sub"]
    user_doc = db.users.find_one({"_id": user_id})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    db.users.update_one(
        {"_id": user_id},
        {"$set": {"password_hash": hash_password(payload.new_password), "updated_at": utc_now()}},
    )
    return {"message": "Password reset successfully. You may now log in."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    principal: dict[str, Any] = Depends(get_current_principal),
    db: Database = Depends(get_db),
):
    collection = db.admins if principal["role"] == "admin" else db.users
    doc = collection.find_one({"_id": principal["id"]})
    if not doc or not verify_password(payload.current_password, doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    collection.update_one(
        {"_id": principal["id"]},
        {"$set": {"password_hash": hash_password(payload.new_password), "updated_at": utc_now()}},
    )
    return {"message": "Password updated successfully"}


@router.get("/me")
def get_me(
    principal: dict[str, Any] = Depends(get_current_principal),
    db: Database = Depends(get_db),
):
    if principal["role"] == "admin":
        return {"user": principal, "redirect_to": _dashboard_route("admin")}
    user_doc = db.users.find_one({"_id": principal["id"]})
    bundle = _build_user_bundle(db, user_doc)
    return {"user": bundle, "redirect_to": _dashboard_route(principal["role"])}
