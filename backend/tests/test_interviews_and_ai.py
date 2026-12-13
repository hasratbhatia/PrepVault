from app.core.security import get_current_principal
from app.routers import auth, interviews
from app.schemas.auth import LoginRequest
from app.schemas.interview import StartInterviewRequest, SubmitAnswerRequest
from fastapi.security import HTTPAuthorizationCredentials


def _student_principal(mock_db, dummy_request):
    login = auth.login_user(
        request=dummy_request,
        payload=LoginRequest(email="student@prepvault.dev", password="Student@123456"),
        db=mock_db,
    )
    return get_current_principal(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=login.access_token),
        db=mock_db,
    )


def test_technical_interview_five_criteria_and_followup(mock_db, dummy_request):
    principal = _student_principal(mock_db, dummy_request)
    started = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(
            mode="technical",
            job_role="Backend Developer",
            difficulty="easy",
            question_count=3,
        ),
        principal=principal,
        db=mock_db,
    )
    session_id = started["session"]["id"]
    questions = started["questions"]
    assert len(questions) == 3

    # Short/weak answer triggers adaptive follow-up question
    eval_res = interviews.submit_answer(
        request=dummy_request,
        session_id=session_id,
        payload=SubmitAnswerRequest(
            interview_question_id=questions[0]["id"],
            input_mode="voice",
            answer_text="It is fast.",
            audio_transcript_raw="It is fast.",
            time_taken_seconds=12,
        ),
        principal=principal,
        db=mock_db,
    )
    ev = eval_res["evaluation"]
    for key in (
        "accuracy_score",
        "relevance_score",
        "completeness_score",
        "clarity_score",
        "communication_score",
        "overall_score",
        "improved_answer",
    ):
        assert key in ev
    assert ev["needs_follow_up"] is True
    assert eval_res["follow_up_question"] is not None

    # Complete session and verify summary & readiness update
    summary = interviews.complete_session(session_id=session_id, principal=principal, db=mock_db)
    assert summary["session"]["status"] == "completed"
    assert summary["session"]["overall_score"] is not None
    assert summary["readiness"]["total_interviews_completed"] == 1


def test_aptitude_mcq_deterministic_grading(mock_db, dummy_request):
    principal = _student_principal(mock_db, dummy_request)
    started = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(mode="aptitude", question_count=2),
        principal=principal,
        db=mock_db,
    )
    q = started["questions"][0]
    db_q = mock_db.interview_questions.find_one({"_id": q["id"]})
    correct_opt = db_q["correct_option"]

    res = interviews.submit_answer(
        request=dummy_request,
        session_id=started["session"]["id"],
        payload=SubmitAnswerRequest(
            interview_question_id=q["id"],
            input_mode="mcq",
            selected_option=correct_opt,
        ),
        principal=principal,
        db=mock_db,
    )
    assert res["evaluation"]["overall_score"] == 10.0
    assert res["evaluation"]["provider_used"] == "deterministic_mcq"


def test_fallback_evaluation_rejects_gibberish_and_off_topic(mock_db, dummy_request):
    from app.services.interview_engine import _fallback_evaluate_answer

    ideal = (
        "ACID stands for Atomicity (all-or-nothing execution), Consistency (invariants remain valid), "
        "Isolation (concurrent transactions do not interfere), and Durability (committed writes survive crashes)."
    )
    rubric = ["Defines Atomicity, Consistency, Isolation, Durability", "Provides concrete example"]

    numeric_eval = _fallback_evaluate_answer(
        question_text="Explain ACID properties.",
        ideal_answer=ideal,
        rubric=rubric,
        answer_text="1228489546",
        input_mode="text",
    )
    assert numeric_eval.overall_score == 0.0
    assert numeric_eval.strengths == []
    assert numeric_eval.needs_follow_up is True

    mash_eval = _fallback_evaluate_answer(
        question_text="Explain ACID properties.",
        ideal_answer=ideal,
        rubric=rubric,
        answer_text="bcdfghjkl qwrtyp zxcvbnm",
        input_mode="text",
    )
    assert mash_eval.overall_score == 0.0

    long_mash_eval = _fallback_evaluate_answer(
        question_text="How do you respond to critical feedback?",
        ideal_answer=ideal,
        rubric=rubric,
        answer_text="asfawefvzsgrdeghbdftjncghyjugtfhmjkihyk.nkmlo;/hkl.fgyhaedsvzsdhfrdykil;ip",
        input_mode="text",
    )
    assert long_mash_eval.overall_score == 0.0
    assert long_mash_eval.strengths == []

    off_topic = _fallback_evaluate_answer(
        question_text="Explain ACID properties.",
        ideal_answer=ideal,
        rubric=rubric,
        answer_text="I enjoy eating pizza and watching football with my friends on weekends.",
        input_mode="text",
    )
    assert off_topic.overall_score < 2.0
    assert off_topic.accuracy_score == 0.0
    assert off_topic.strengths == []

    # Verify live submit_and_evaluate_answer forces 0.0 for gibberish regardless of LLM
    principal = _student_principal(mock_db, dummy_request)
    started = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(mode="technical", question_count=1, difficulty="beginner"),
        principal=principal,
        db=mock_db,
    )
    q_id = started["questions"][0]["id"]
    gibberish_res = interviews.submit_answer(
        request=dummy_request,
        session_id=started["session"]["id"],
        payload=SubmitAnswerRequest(
            interview_question_id=q_id,
            input_mode="text",
            answer_text="jhzbsxwhyjxbmchadgweudyw",
        ),
        principal=principal,
        db=mock_db,
    )
    assert gibberish_res["evaluation"]["accuracy_score"] == 0.0
    assert gibberish_res["evaluation"]["overall_score"] == 0.0

    strong_eval = _fallback_evaluate_answer(
        question_text="Explain ACID properties.",
        ideal_answer=ideal,
        rubric=rubric,
        answer_text=(
            "ACID stands for Atomicity, Consistency, Isolation, and Durability in database transactions. "
            "Atomicity ensures all operations succeed or roll back together. Consistency preserves database invariants. "
            "Isolation prevents concurrent transactions from corrupting state, and Durability guarantees committed writes survive crashes. "
            "For example, in a bank transfer, debiting one account and crediting another happens atomically."
        ),
        input_mode="text",
    )
    assert strong_eval.overall_score >= 7.5
    assert strong_eval.needs_follow_up is False


def test_questions_match_requested_domain_and_job_role(mock_db, dummy_request):
    principal = _student_principal(mock_db, dummy_request)

    # 1. Explicit domain focus ("Machine Learning") should never return DBMS ACID questions
    ml_session = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(
            mode="technical",
            job_role="Data & ML Engineer",
            difficulty="medium",
            question_count=4,
            focus_topic="Machine Learning",
        ),
        principal=principal,
        db=mock_db,
    )
    ml_prompts = [q["question_text"] for q in ml_session["questions"]]
    assert len(ml_prompts) == 4
    assert len(set(ml_prompts)) == 4
    assert all("machine learning" in p.lower() for p in ml_prompts)
    assert all("acid" not in p.lower() for p in ml_prompts)

    # 2. Frontend Developer without explicit focus_topic should prioritize Frontend Web questions
    fe_session = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(
            mode="technical",
            job_role="Frontend Developer",
            difficulty="medium",
            question_count=3,
        ),
        principal=principal,
        db=mock_db,
    )
    fe_blob = " ".join(
        f"{q['domain']} {q['topic']} {q['question_text']}".lower()
        for q in fe_session["questions"]
    )
    assert "react" in fe_blob or "javascript" in fe_blob or "frontend" in fe_blob
    assert "acid" not in fe_blob


def test_resume_personalized_questions_difficulty_and_no_repeats(mock_db, dummy_request, tmp_path, monkeypatch):
    from io import BytesIO
    from docx import Document
    from app.core.config import get_settings
    from app.services.resume_analyzer import analyze_and_store_resume

    settings = get_settings()
    monkeypatch.setattr(settings, "RESUME_STORAGE_DIR", str(tmp_path))
    principal = _student_principal(mock_db, dummy_request)

    doc = Document()
    doc.add_paragraph("Aarav Sharma | aarav@dev.com | +91 9876543210 | github.com/aarav")
    doc.add_paragraph("Skills: Python, Machine Learning, NLP, TensorFlow")
    doc.add_paragraph("Project: Built Real-Time Sentiment Analysis Engine using NLP transformers.")
    buf = BytesIO()
    doc.save(buf)

    resume = analyze_and_store_resume(
        db=mock_db,
        user=principal,
        original_filename="aarav_ml.docx",
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        file_bytes=buf.getvalue(),
    )

    # Start expert-level resume-based interview
    s1 = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(
            mode="resume_based",
            job_role="Machine Learning Engineer",
            difficulty="expert",
            question_count=4,
            resume_id=resume["id"],
        ),
        principal=principal,
        db=mock_db,
    )
    assert s1["session"]["difficulty"] == "expert"
    q1_texts = [q["question_text"] for q in s1["questions"]]
    assert len(set(q1_texts)) == 4
    combined = " ".join(q1_texts).lower()
    assert "sentiment analysis" in combined or "nlp" in combined or "python" in combined

    # Start a second technical session and verify zero repeated questions across sessions
    t1 = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(
            mode="technical",
            job_role="Backend Developer",
            difficulty="advanced",
            question_count=3,
        ),
        principal=principal,
        db=mock_db,
    )
    t2 = interviews.start_interview(
        request=dummy_request,
        payload=StartInterviewRequest(
            mode="technical",
            job_role="Backend Developer",
            difficulty="advanced",
            question_count=3,
        ),
        principal=principal,
        db=mock_db,
    )
    p1 = {q["question_text"] for q in t1["questions"]}
    p2 = {q["question_text"] for q in t2["questions"]}
    assert p1.isdisjoint(p2)
