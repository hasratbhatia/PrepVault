# PrepVault - Architecture & API Reference

## System Overview
1. **Frontend (React + Vite + Tailwind CSS + Recharts + Monaco Editor)**
   - Separate dashboards for Students, Working Professionals, and Administrators (`/admin/login`).
   - Dark and light theme toggle, form validation, toast notifications, and confirmation dialogs.
   - Browser Web Speech API (`SpeechRecognition`) for voice answers with editable transcripts and optional `speechSynthesis` audio.
   - Domain-wise topic roadmap with automatic assessment updates (no manual completion or time tracking) and a Weak Topics retest page.
   - Coding practice section supporting Programming Domain, Topic, Beginner/Intermediate/Advanced difficulty, and custom question counts.
2. **Backend (FastAPI + PyMongo + Pydantic)**
   - JWT access and refresh tokens, `bcrypt` password hashing, and role checks (`require_learner`, `require_admin`).
   - LLM wrapper (`llm_service.py`) supporting Gemini, OpenAI-compatible APIs, and offline fallback with JSON schema validation, retries, and caching.
   - Mock interviews with 4 difficulty levels (`beginner`, `intermediate`, `advanced`, `expert`), resume-based question generation, and per-user question history (`interview_question_history`) to avoid repeats.
   - Isolated code runner via Judge0 or Piston (`Python`, `Java`, `C`, `C++`, `JavaScript`).
   - PDF and DOCX Resume Checker validating file format, actual resume structure, ATS score breakdown, and Job Description matching (`job_compatibility_score`).
3. **Database (MongoDB)**
   - Collections: `users`, `student_profiles`, `professional_profiles`, `admins`, `job_roles`, `skills`, `questions`, `coding_problems`, `coding_sessions`, `interview_sessions`, `interview_questions`, `interview_question_history`, `answers`, `evaluations`, `coding_submissions`, `resume_records`, `topic_progress`, `topic_assessments`, `study_plans`, `recommendations`, `progress`, `achievements`, `notifications`.

## API Endpoints (`/api/v1`)
- **Auth**: `POST /auth/register/student`, `POST /auth/register/professional`, `POST /auth/login`, `POST /auth/admin/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`, `GET /auth/me`
- **Profile**: `GET /profile/catalog`, `GET /profile/me`, `PUT /profile/me`
- **Interviews**: `POST /interviews/start`, `POST /interviews/{id}/answer`, `POST /interviews/{id}/complete`, `GET /interviews/history`, `GET /interviews/{id}`
- **Coding**: `GET /coding/catalog`, `POST /coding/session/start`, `POST /coding/session/{session_id}/next-set`, `GET /coding/problems`, `GET /coding/problems/{id}`, `GET /coding/problems/{id}/solution`, `POST /coding/execute`, `GET /coding/submissions`, `GET /coding/stats`
- **Learning & Assessments**: `GET /learning/roadmap`, `POST /learning/topics/{topic_id}/study`, `POST /learning/topics/{topic_id}/complete-study`, `POST /learning/topics/{topic_id}/retest`, `POST /learning/assessments/{assessment_id}/submit`, `GET /learning/weak-topics`
- **Resumes**: `POST /resumes/upload`, `GET /resumes`, `POST /resumes/{resume_id}/match-jd`, `DELETE /resumes/{id}`
- **Study Plan & Weaknesses**: `GET /study-plan`, `POST /study-plan/generate`, `PATCH /study-plan/tasks`, `GET /study-plan/weaknesses`
- **Analytics & Notifications**: `GET /analytics/dashboard`, `GET /analytics/notifications`, `PATCH /analytics/notifications/{id}/read`, `POST /analytics/notifications/read-all`
- **Admin**: `GET /admin/analytics`, `GET /admin/users`, `GET /admin/users/{id}`, `PATCH /admin/users/{id}/status`, `GET/POST/PUT/DELETE /admin/questions`, `GET/POST/PUT/DELETE /admin/coding-problems`, `GET /admin/profile`
