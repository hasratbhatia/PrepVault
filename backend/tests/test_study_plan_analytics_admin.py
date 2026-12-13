from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
import pytest

from app.core.security import get_current_principal
from app.routers import admin, analytics, auth, learning, study_plan
from app.routers.learning import AssessmentAnswerIn, SubmitTopicAssessmentRequest
from app.schemas.admin import AdminQuestionCreate, AdminQuestionUpdate, UserStatusUpdate
from app.schemas.auth import LoginRequest
from app.routers.study_plan import RegenerateRoadmapRequest


def test_automatic_topic_progress_weak_retest_and_admin_crud(mock_db, dummy_request):
    stu_login = auth.login_user(
        request=dummy_request,
        payload=LoginRequest(email="student@prepvault.dev", password="Student@123456"),
        db=mock_db,
    )
    stu_principal = get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=stu_login.access_token),
        db=mock_db,
    )

    # 1. Manual task completion must be rejected
    with pytest.raises(HTTPException) as manual_exc:
        study_plan.reject_manual_completion(principal=stu_principal)
    assert manual_exc.value.status_code == 403

    # 2. Topic Learning Flow: Not Started -> In Progress -> Pending Assessment -> Weak Topic -> Retest Completed
    roadmap = learning.get_learning_roadmap(domain="Python", principal=stu_principal, db=mock_db)
    topic = roadmap["topics"][0]
    assert topic["status"] == "Not Started"
    topic_id = topic["topic_id"]

    studied = learning.study_topic(topic_id=topic_id, principal=stu_principal, db=mock_db)
    assert studied["progress"]["status"] == "In Progress"

    started_quiz = learning.complete_topic_study_and_start_assessment(
        topic_id=topic_id, principal=stu_principal, db=mock_db
    )
    assert started_quiz["progress"]["status"] == "Pending Assessment"
    assessment_id = started_quiz["assessment"]["id"]

    # Fail assessment intentionally -> moves to Weak Topic
    bad_answers = [
        AssessmentAnswerIn(question_id=q["question_id"], answer_text="12345")
        for q in started_quiz["assessment"]["questions"]
    ]
    fail_res = learning.submit_assessment(
        assessment_id=assessment_id,
        payload=SubmitTopicAssessmentRequest(answers=bad_answers),
        principal=stu_principal,
        db=mock_db,
    )
    assert fail_res["passed"] is False
    assert fail_res["progress"]["status"] == "Weak Topic"

    weak_list = learning.list_weak_topics(principal=stu_principal, db=mock_db)
    assert any(w["topic_id"] == topic_id for w in weak_list["weak_topics"])

    # Retest and pass -> removed from Weak Topics & marked Completed
    retest = learning.retest_weak_topic(topic_id=topic_id, principal=stu_principal, db=mock_db)
    full_doc = mock_db.topic_assessments.find_one({"_id": retest["assessment"]["id"]})
    passing_answers = []
    for q in full_doc["questions"]:
        ans = q["correct_option"] if q["question_type"] == "mcq" and q.get("correct_option") else q["ideal_answer"]
        passing_answers.append(AssessmentAnswerIn(question_id=q["question_id"], answer_text=ans))

    pass_res = learning.submit_assessment(
        assessment_id=retest["assessment"]["id"],
        payload=SubmitTopicAssessmentRequest(answers=passing_answers),
        principal=stu_principal,
        db=mock_db,
    )
    assert pass_res["passed"] is True
    assert pass_res["progress"]["status"] == "Completed"
    weak_after = learning.list_weak_topics(principal=stu_principal, db=mock_db)
    assert not any(w["topic_id"] == topic_id for w in weak_after["weak_topics"])

    # 3. Roadmap & Dashboard Automatic Analytics (zero time-based fields)
    plan_res = study_plan.regenerate_study_plan(
        payload=RegenerateRoadmapRequest(total_phases=3),
        principal=stu_principal,
        db=mock_db,
    )
    assert plan_res["study_plan"]["total_phases"] == 3

    dash = analytics.get_dashboard_analytics(principal=stu_principal, db=mock_db)
    assert dash["learning_stats"]["completed_count"] >= 1
    assert dash["learning_stats"]["weak_topics_count"] == 0
    assert "coding_stats" in dash and "interview_stats" in dash and "resume_stats" in dash

    # 4. Admin login & CRUD
    adm_login = auth.login_admin(
        request=dummy_request,
        payload=LoginRequest(email="admin@prepvault.dev", password="Admin@123456"),
        db=mock_db,
    )
    adm_principal = get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=adm_login.access_token),
        db=mock_db,
    )
    plat = admin.get_platform_analytics(admin=adm_principal, db=mock_db)
    assert plat["engagement"]["total_questions_in_bank"] == 50

    created = admin.admin_create_question(
        payload=AdminQuestionCreate(
            mode="technical",
            domain="Cloud",
            topic="Kubernetes",
            difficulty="medium",
            audience="working_professional",
            question_type="open_ended",
            prompt="Explain Kubernetes readiness vs liveness probes.",
            ideal_answer="Readiness gates traffic routing; liveness restarts stuck containers.",
        ),
        admin=adm_principal,
        db=mock_db,
    )
    qid = created["question"]["id"]
    updated = admin.admin_update_question(
        question_id=qid,
        payload=AdminQuestionUpdate(difficulty="hard"),
        admin=adm_principal,
        db=mock_db,
    )
    assert updated["question"]["difficulty"] == "hard"
    admin.admin_delete_question(question_id=qid, admin=adm_principal, db=mock_db)

    users_res = admin.list_users(role="student", search=None, admin=adm_principal, db=mock_db)
    target_id = users_res["users"][0]["id"]
    admin.update_user_status(
        user_id=target_id,
        payload=UserStatusUpdate(is_active=False),
        admin=adm_principal,
        db=mock_db,
    )
    assert mock_db.users.find_one({"_id": target_id})["is_active"] is False


def test_dashboard_resets_legacy_welcome_xp_when_user_has_no_activity(mock_db, dummy_request):
    from app.schemas.auth import StudentRegisterRequest

    reg = auth.register_student(
        request=dummy_request,
        payload=StudentRegisterRequest(
            full_name="Fresh User",
            email="fresh@college.edu",
            password="Password@123",
            college_university="State University",
            degree="B.Tech",
            branch="CSE",
            current_semester_year="7th Semester",
            technical_skills=["Python"],
            target_job_role="Backend Developer",
        ),
        db=mock_db,
    )
    # Simulate an older account created before welcome-bonus removal
    mock_db.student_profiles.update_one(
        {"user_id": reg.user["id"]},
        {"$set": {"xp_points": 50, "current_streak": 1, "longest_streak": 1}},
    )
    principal = get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=reg.access_token),
        db=mock_db,
    )
    dash = analytics.get_dashboard_analytics(principal=principal, db=mock_db)
    assert dash["gamification"]["xp_points"] == 0
    assert dash["gamification"]["current_streak"] == 0
