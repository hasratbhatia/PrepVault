from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
import pytest

from app.core.security import get_current_principal, require_admin, require_learner
from app.routers import auth, profile
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    ProfessionalRegisterRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    StudentRegisterRequest,
)


def test_student_and_professional_registration_and_login(mock_db, dummy_request):
    # Register Student
    s_resp = auth.register_student(
        request=dummy_request,
        payload=StudentRegisterRequest(
            full_name="Riya Verma",
            email="riya@college.edu",
            password="Password@123",
            college_university="IIT Delhi",
            degree="B.Tech",
            branch="CSE",
            current_semester_year="7th Sem",
            technical_skills=["Python", "React", "SQL"],
            target_job_role="Backend Developer",
        ),
        db=mock_db,
    )
    assert s_resp.role == "student"
    assert s_resp.redirect_to == "/student/dashboard"
    assert s_resp.user["profile"]["college_university"] == "IIT Delhi"
    assert s_resp.user["profile"]["xp_points"] == 0
    assert s_resp.user["profile"]["current_streak"] == 0

    # Register Working Professional
    p_resp = auth.register_professional(
        request=dummy_request,
        payload=ProfessionalRegisterRequest(
            full_name="Karan Mehta",
            email="karan@corp.com",
            password="Password@123",
            current_company="FinTech Labs",
            current_job_role="Software Engineer",
            years_of_experience=4.0,
            technical_skills=["Java", "System Design", "Kafka"],
            target_job_role="Senior Software Engineer",
            career_goals="Move into distributed systems leadership",
            desired_career_transition="SDE -> Staff/Senior Architect",
        ),
        db=mock_db,
    )
    assert p_resp.role == "working_professional"
    assert p_resp.redirect_to == "/professional/dashboard"
    assert p_resp.user["profile"]["years_of_experience"] == 4.0

    # Login & Refresh
    login_resp = auth.login_user(
        request=dummy_request,
        payload=LoginRequest(email="karan@corp.com", password="Password@123"),
        db=mock_db,
    )
    assert login_resp.redirect_to == "/professional/dashboard"

    refreshed = auth.refresh_tokens(
        payload=RefreshTokenRequest(refresh_token=login_resp.refresh_token),
        db=mock_db,
    )
    assert "access_token" in refreshed

    # Profile update
    principal = get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=login_resp.access_token),
        db=mock_db,
    )
    updated = profile.update_my_profile(
        payload={"years_of_experience": 4.5, "full_name": "Karan M."},
        principal=principal,
        db=mock_db,
    )
    assert updated["user"]["full_name"] == "Karan M."
    assert updated["profile"]["years_of_experience"] == 4.5


def test_separate_admin_auth_and_rbac_isolation(mock_db, dummy_request):
    # Admin login works via separate /auth/admin/login
    admin_resp = auth.login_admin(
        request=dummy_request,
        payload=LoginRequest(email="admin@prepvault.dev", password="Admin@123456"),
        db=mock_db,
    )
    assert admin_resp.role == "admin"
    assert admin_resp.redirect_to == "/admin/dashboard"

    # Admin email cannot login via learner login
    with pytest.raises(HTTPException) as exc:
        auth.login_user(
            request=dummy_request,
            payload=LoginRequest(email="admin@prepvault.dev", password="Admin@123456"),
            db=mock_db,
        )
    assert exc.value.status_code == 401

    # Student token blocked from require_admin
    stu_login = auth.login_user(
        request=dummy_request,
        payload=LoginRequest(email="student@prepvault.dev", password="Student@123456"),
        db=mock_db,
    )
    stu_principal = get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=stu_login.access_token),
        db=mock_db,
    )
    with pytest.raises(HTTPException) as rbac_exc:
        require_admin(stu_principal)
    assert rbac_exc.value.status_code == 403

    # Admin token blocked from require_learner
    adm_principal = get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=admin_resp.access_token),
        db=mock_db,
    )
    with pytest.raises(HTTPException) as adm_exc:
        require_learner(adm_principal)
    assert adm_exc.value.status_code == 403


def test_forgot_and_reset_password_flow(mock_db, dummy_request):
    forgot = auth.forgot_password(
        request=dummy_request,
        payload=ForgotPasswordRequest(email="student@prepvault.dev"),
        db=mock_db,
    )
    assert "reset_token" in forgot
    auth.reset_password(
        payload=ResetPasswordRequest(
            reset_token=forgot["reset_token"],
            new_password="NewStudentPassword@99",
        ),
        db=mock_db,
    )
    login = auth.login_user(
        request=dummy_request,
        payload=LoginRequest(email="student@prepvault.dev", password="NewStudentPassword@99"),
        db=mock_db,
    )
    assert login.role == "student"
