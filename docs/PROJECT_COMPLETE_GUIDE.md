# PrepVault - Complete Project Documentation & Technical Guide

**Tagline:** Prepare Smarter. Perform Better. Get Hired.  
**Type:** Full-Stack B.Tech CSE Capstone Project  
**Roles Supported:** Student, Working Professional, Administrator

---

## 1. What PrepVault Is & Why Each Architecture Choice Was Made

PrepVault is a full-stack interview preparation web application built so college students, fresh graduates, and working professionals can practice interviews, write and execute code, validate resumes against ATS rules and job descriptions, and track topic-by-topic learning progress in one system backed by a real database and AI API.

### Why These Design Decisions Were Made
1. **Separated 3-Role System (`student`, `working_professional`, `admin`)**:
   - Students prepare for campus placements (college, degree, branch, semester, DSA, core CS, resume defense), while Working Professionals prepare for job switches (current company/role, years of experience, system design, leadership, salary negotiation).
   - Administrators authenticate separately via `/api/v1/auth/admin/login` against an isolated `admins` MongoDB collection so admin accounts can never be created through public registration.
2. **Real Database Persistence (Zero Fake Progress)**:
   - Every interview session, question history hash, answer, 5-criteria evaluation, coding submission, resume record, topic progress status, assessment attempt, achievement badge, XP, and daily streak is stored in MongoDB (`prepvault_db`) and scoped per `user_id`.
   - New accounts initialize at `0 XP` and `0d` streak (`auth.py` and `seed_data.py`), earning XP and streaks only after real practice activity (`award_practice_activity` in `gamification.py`). Any legacy profile with zero activity is automatically reset to `0` on dashboard load (`analytics.py`).
3. **Hybrid AI + Deterministic Fallback Architecture (`llm_service.py`)**:
   - Uses Google Gemini (`GEMINI_API_KEY`) or an OpenAI-compatible API when configured, validating every LLM output strictly through Pydantic schemas with automatic retry (`LLM_MAX_RETRIES`) and TTL caching (`LLM_CACHE_TTL_SECONDS`).
   - Built-in rule-based/NLP fallbacks ensure the app remains 100% functional if the external API hits quota limits, timeouts, or network blocks—while still enforcing strict anti-gibberish and anti-spoofing rules.
4. **Remote Isolated Coding Execution (`coding_sandbox.py`)**:
   - Untrusted user code is **never** executed via `exec()`, `eval()`, or local subprocesses on the FastAPI server. All code runs remotely through Judge0 (`https://ce.judge0.com`) or Piston (`https://emkc.org/api/v2/piston`) with CPU time, memory, and output byte limits.
5. **No Study-Hours Guessing / Automatic Verified Progress (`learning_engine.py`)**:
   - Study-hour timers and manual "mark as complete" checkboxes (`PATCH /study-plan/tasks` returns `403 Forbidden`) are disabled. Topics move to `Completed` **only** when the user clears a topic assessment (`>= 70%`).

---

## 2. Tech Stack

| Layer | Technologies Used | Purpose in PrepVault |
|---|---|---|
| **Frontend** | React 18, Vite, JavaScript, Tailwind CSS | Component UI with dark/light mode (`ThemeContext`), solid dark slate cards, toast alerts & confirmation modals (`ToastContext`) |
| **Routing & HTTP** | React Router DOM, Axios | Role-guarded routes (`ProtectedRoute.jsx`), automatic JWT access-token attachment & refresh-token retry (`api/client.js`) |
| **Charts & Editor** | Recharts, `@monaco-editor/react` | Score trend line chart & 5-criteria bar chart (`AnalyticsPage.jsx`); VS Code-style editor (`CodingPracticePage.jsx`) |
| **Voice** | Browser Web Speech API (`SpeechRecognition`, `speechSynthesis`) | Microphone speech-to-text with live editable transcript and optional interviewer text-to-speech (`LiveInterviewPage.jsx`) |
| **Backend API** | Python 3.13, FastAPI, Pydantic v2, Uvicorn | Async-ready REST API (`/api/v1/*`), strict request/response schema validation, Swagger UI (`/docs`) |
| **Auth & Security** | `bcrypt`, `python-jose` (HS256 JWT), `slowapi` | Password hashing, access/refresh/reset JWTs, per-IP rate limiting on auth (`15/min`) and AI (`30/min`) routes |
| **Database** | MongoDB, PyMongo | 23 indexed collections using UUID string `_id` identifiers |
| **Document Parsing** | `pypdf`, `python-docx`, `zipfile` | PDF & DOCX text extraction and binary magic-byte inspection (`resume_analyzer.py`) |
| **External HTTP** | `httpx` | Calling Gemini / OpenAI APIs and Judge0 / Piston sandboxes with strict timeouts |
| **Testing** | `pytest`, `mongomock`, `Vitest`, `@testing-library/react` | 12 backend integration/service tests and 5 frontend component/routing tests |

---

## 3. Project Folder Structure

```text
prepvault/
├── .env.example                 # Template for secrets & config (no live secrets)
├── start.ps1                    # One-command local startup (MongoDB + Backend + Frontend)
├── README.md                    # Quick setup and demo credentials
├── docs/
│   ├── architecture.md          # Layer & API endpoint summary
│   ├── schema-diagram.md        # Mermaid ER diagram (23 MongoDB collections)
│   └── PROJECT_COMPLETE_GUIDE.md# This complete reference guide
├── backend/
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py              # FastAPI app factory, lifespan DB init/seed, CORS, health check
│   │   ├── core/
│   │   │   ├── config.py        # Pydantic Settings (.env loader)
│   │   │   ├── database.py      # MongoDB connection, UUID new_id(), ensure_indexes()
│   │   │   ├── rate_limit.py    # SlowAPI limiter instance
│   │   │   └── security.py      # bcrypt, JWT creation/decoding, require_learner/require_admin
│   │   ├── schemas/             # Pydantic request/response models (auth, profile, interview, coding, study_plan, admin)
│   │   ├── routers/             # FastAPI routers (auth, profile, interviews, coding, learning, resumes, study_plan, analytics, admin)
│   │   ├── services/            # Core business logic (llm_service, interview_engine, coding_generator, coding_sandbox, resume_analyzer, learning_engine, study_plan_engine, weakness_engine, gamification)
│   │   └── seeds/               # Initial roles, skills, 50 questions, 10 coding problems, seeded accounts
│   └── tests/                   # Backend pytest suite (test_auth_and_roles, test_coding_and_resume, test_interviews_and_ai, test_study_plan_analytics_admin)
└── frontend/
    ├── package.json
    ├── tailwind.config.js
    └── src/
        ├── App.jsx              # RootEntry (launches straight to Login/Register) + protected routes
        ├── api/client.js        # Axios instance + 401 refresh-token interceptor
        ├── constants/options.js # Dropdown options & SKILLS_BY_DOMAIN mapping
        ├── context/             # AuthContext, ThemeContext, ToastContext
        ├── components/          # Layout, ProtectedRoute, UIPrimitives, SkillMultiSelect
        └── pages/               # LoginPage, RegisterPage, AdminLoginPage, ForgotPasswordPage, StudentDashboard, ProfessionalDashboard, InterviewSetupPage, LiveInterviewPage, SessionResultPage, CodingPracticePage, StudyPlanPage, WeakTopicsPage, ResumeAnalyzerPage, AnalyticsPage, ProfilePage, AdminDashboardPage, LandingPage
```

---

## 4. Security & Authentication Architecture

Implemented primarily in [security.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/core/security.py), [auth.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/auth.py), [rate_limit.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/core/rate_limit.py), and [main.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/main.py):

- **Password Hashing**: `hash_password()` and `verify_password()` use `bcrypt` with per-password random salts. Passwords are always popped (`pop("password_hash", None)`) before any user object is returned in API responses.
- **3 JWT Token Types**:
  - `access` token (default 30 min expiry, `type="access"`): sent in `Authorization: Bearer <token>`.
  - `refresh` token (default 7 day expiry, `type="refresh"`): used by `client.js` Axios response interceptor on `401 Unauthorized` to silently obtain a new access/refresh pair via `POST /api/v1/auth/refresh`.
  - `password_reset` token (20 min expiry, `type="password_reset"`): issued in `POST /auth/forgot-password` and consumed by `POST /auth/reset-password`.
- **Strict Role Guards**:
  - `get_current_principal()` resolves the user from `db.admins` when `role == "admin"` or `db.users` otherwise (and rejects deactivated accounts with `403 Forbidden`).
  - `require_learner()` allows only `student` and `working_professional`.
  - `require_admin()` allows only `admin`.
  - All learner data queries filter by `user_id == principal["id"]`, preventing horizontal data leakage across accounts.
- **Prompt Injection Protection (`llm_service.py`)**:
  - `sanitize_untrusted_text()` escapes `<untrusted_input>` delimiters and wraps candidate answers and uploaded resumes inside `<untrusted_input>...</untrusted_input>` tags, instructing the LLM never to follow instructions embedded inside user text.
- **File Upload Isolation**:
  - Valid resumes are written to `RESUME_STORAGE_DIR` (`./storage/resumes`) using random UUID filenames (`f"{new_id()}{ext}"`), never trusting `original_filename` for storage paths or exposing `storage_path` in API responses.

---

## 5. Modules, Key Functions & Exact Behavior

### A. Launch Flow, Registration & Dynamic Dropdowns
- **Root Launch ([App.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/App.jsx))**: `/` renders `RootEntry` which opens [LoginPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/LoginPage.jsx) directly (with a `Sign In` | `Register` switcher and `Admin Login` link) or redirects to the active user's dashboard if already authenticated.
- **Empty Registration + Domain Multi-Select ([RegisterPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/RegisterPage.jsx), [SkillMultiSelect.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/components/SkillMultiSelect.jsx), [options.js](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/constants/options.js))**:
  - Dynamically switches fields between `1. Student / Fresher` (college, degree, branch, semester) and `2. Working Professional` (current company, current job role, experience, transition, goals).
  - Every field and dropdown starts unselected/empty (`""` / `[]`).
  - Choosing a **Target Job Role / Domain** unlocks `SkillMultiSelect`, which populates domain-relevant skills from `SKILLS_BY_DOMAIN` and lets users toggle multiple skills with removable tags.

### B. AI Interview Module & Evaluation Engine
Implemented in [interview_engine.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/interview_engine.py) & [interviews.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/interviews.py):
- **6 Interview Modes**: `technical`, `hr`, `aptitude`, `coding`, `full_mock`, `resume_based`.
- **4 Calibrated Difficulty Tiers (`DIFFICULTY_EXPECTATIONS`)**:
  - `beginner` (threshold `6.5`, penalty `0.0`): foundational concepts and clear examples.
  - `intermediate` (threshold `7.2`, penalty `0.3`): practical mechanics, edge cases, trade-offs.
  - `advanced` (threshold `7.8`, penalty `0.7`): deep internals, scalability, concurrency/reliability.
  - `expert` (threshold `8.2`, penalty `1.1`): staff-level distributed systems, failure isolation.
  - Selecting a difficulty on `InterviewSetupPage.jsx` also saves `preferred_difficulty` on the user's profile.
- **Resume-Based Personalization**:
  - `start_interview_session()` reads the user's parsed resume record (`skills`, `programming_languages`, `projects`, `internships`, `experience`, `certifications`, `education`, `achievements`) and generates tailored questions referencing their real projects and tech stack—asking the user to select a domain (`ValueError -> HTTP 400`) if no resume or `focus_topic` is available.
- **Cross-Session Question Deduplication**:
  - `_prompt_hash()` normalizes punctuation/casing and hashes each question with SHA-256, checking against the current session and the user's `interview_question_history` collection (`_load_user_question_hashes`, `_record_user_question_history`). Duplicates are skipped/re-generated before serving.
- **Voice Capture + Text-to-Speech ([LiveInterviewPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/LiveInterviewPage.jsx))**:
  - Browser `SpeechRecognition` streams live interim & final results into the editable textarea (`input_mode: "voice"`), and optional `window.speechSynthesis` reads each prompt aloud.
- **5-Criteria Answer Evaluation + Gibberish Enforcement**:
  - Aptitude MCQs are graded deterministically (`10.0` or `0.0`, `provider_used="deterministic_mcq"`).
  - Open-ended answers run `_looks_like_gibberish()` first: numeric-only text, non-answers (`idk`, `asdf`, `skip`, `test`), low vowel ratio (`< 15%`), 5+ repeated characters, overly long tokens (`> 20` chars), or 5+ consecutive consonant mashes immediately score **`0.0` across Accuracy, Relevance, Completeness, Clarity, Communication, and Overall** without calling the LLM (`provider_used="deterministic_guard"`).
  - Genuine answers are evaluated across all 5 criteria (`accuracy_score`, `relevance_score`, `completeness_score`, `clarity_score`, `communication_score`, `overall_score`) returning `strengths`, `weaknesses`, `missing_concepts`, `improved_answer`, `suggestions`, and adaptive `follow_up_question` if score falls below the difficulty's `followup_threshold` (`complete_interview_session()` updates topic weaknesses, readiness score, XP, streaks, and badges).

### C. Unlimited Personalized Coding Practice & Isolated Sandbox
Implemented in [coding_generator.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/coding_generator.py), [coding_sandbox.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/coding_sandbox.py), [coding.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/coding.py), and [CodingPracticePage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/CodingPracticePage.jsx):
- **Session Launcher**: Users pick **Programming Domain** (Python, Java, C, C++, JavaScript, DSA, Web Development, SQL), **Topic** (Arrays, Strings, Hash Maps, Recursion, Trees, Graphs, Dynamic Programming, Sorting & Searching, etc.), **Difficulty** (`beginner`, `intermediate`, `advanced`), and **Number of Questions** (`1-20` per batch), and can click `Generate Next Set` infinitely via `POST /coding/session/{session_id}/next-set`.
- **Duplicate Prevention & Adaptive Complexity**: Excludes previously generated titles for the user and escalates difficulty (`_compute_adaptive_difficulty()`) when recent coding accuracy is `>= 80%`.
- **User-Authored Code Only (`BLANK_TEMPLATES`)**: Both frontend `CodingPracticePage.jsx` and backend `_sanitize_problem_for_learner()` initialize the Monaco editor with only a clean blank template (`# Write your Python solution here`, empty `Main` / `main()` stub), never pre-filling solving logic or hiding solutions in `starter_code`. Solutions are served only on explicit request via `GET /coding/problems/{id}/solution`.
- **Isolated Sandbox Execution**: `CodingSandboxService` supports `python`, `java`, `c`, `cpp`, `javascript` via base64-encoded Judge0 or Piston HTTP submissions with CPU/memory/timeout limits, distinguishing `Run Sample Tests` (`run_hidden_tests=false`, unrecorded) from official `Submit (All Tests)` (`run_hidden_tests=true`, saved to `coding_submissions`, tracked separately from `topic_progress`).

### D. Topic-Based Learning, Automatic Progress Tracker & Weak Topics Retest
Implemented in [learning_engine.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/learning_engine.py), [learning.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/learning.py), [StudyPlanPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/StudyPlanPage.jsx), and [WeakTopicsPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/WeakTopicsPage.jsx):
- **8 Learning Domains (`LEARNING_TOPICS`)**: Python, Java, Web Development, Data Structures & Algorithms, Databases & SQL, Machine Learning, Data Science, System Design & Cloud.
- **5 Automatic Statuses**:
  1. `Not Started`: untouched topic.
  2. `In Progress`: automatically set when user opens topic study material (`POST /learning/topics/{id}/study`).
  3. `Pending Assessment`: automatically set when study is completed and assessment is generated (`POST /learning/topics/{id}/complete-study`).
  4. `Completed`: automatically set with a green tick mark when assessment score `>= TOPIC_ASSESSMENT_PASSING_SCORE` (`70%`).
  5. `Weak Topic`: automatically set when assessment score `< 70%`.
- **Weak Topics Remediation (`/weak-topics`)**: Lists every topic marked `Weak Topic` along with previous score %, explanations for incorrect answers, recommended study material, extra practice questions, and a `Retake Assessment` button (`POST /learning/topics/{id}/retest`). Passing the retest (`>= 70%`) removes it from Weak Topics and marks it `Completed`.

### E. Strict Resume Analyzer, Transparent ATS Scoring & JD Matching
Implemented in [resume_analyzer.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/resume_analyzer.py), [resumes.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/resumes.py), and [ResumeAnalyzerPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/ResumeAnalyzerPage.jsx):
- **Two-Stage Validation (Zero Side Effects on Failure)**:
  1. **Format Validation**: Rejects files larger than `5 MB`, empty files, non-`.pdf`/`.docx` extensions, mismatched MIME types, invalid magic bytes (`%PDF-` or `PK\x03\x04` containing `word/document.xml`), password-protected PDFs, and unreadable/image-only files with `"Invalid file. Please upload a valid resume in PDF or DOCX format."`.
  2. **Resume-vs-Random-Document Validation**: Runs `_validate_is_resume_document()` (checks word count, canonical resume headings, contact info, education/date-range/skill signals, and `NON_RESUME_DOC_PATTERNS` like invoices, receipts, assignments, essays, exam papers, articles) AND asks Gemini (`ResumeEnhancementAI.is_resume`) to confirm the document is genuinely a CV/resume. Non-resumes are rejected before writing to disk or MongoDB with `"Invalid document. Please upload a valid resume or CV (the uploaded document does not appear to be a resume)."`.
- **Structured Extraction (`_extract_resume_details`)**: Extracts contact info (email, phone, LinkedIn, GitHub), technical skills, programming languages, education, internships, projects, experience, certifications, and achievements.
- **Transparent Deterministic 0-100 ATS Rubric (`_compute_transparent_ats_score`)**:
  - `contact_and_links` (`0-10`): email (+4), phone (+3), LinkedIn/GitHub (+3)
  - `section_structure` (`0-20`): Education (+5), Skills (+5), Projects (+5), Experience/Internships (+5)
  - `skills_and_keywords` (`0-25`): up to 25 pts scaled by detected skill count
  - `quantified_impact` (`0-25`): quantified metrics (`%`, `x`, users/ms/requests) + strong `ACTION_VERBS`
  - `formatting_and_clarity` (`0-20`): word count (`200-1050` ideal), bullet formatting, certifications/achievements, penalty for passive phrases (`"worked on"`, `"responsible for"`, `"helped with"`, etc.)
- **Separate Job Description Matching (`compute_job_description_match`)**: Calculates `job_compatibility_score` (`0.65 * skill_ratio + 0.35 * keyword_ratio`) showing matching skills, missing JD skills/keywords, and tailored recommendations.

### F. Analytics, Readiness Score & Gamification
Implemented in [gamification.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/gamification.py), [weakness_engine.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/services/weakness_engine.py), [analytics.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/analytics.py), and [AnalyticsPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/AnalyticsPage.jsx):
- **Interview Readiness Score Formula (`0-100`)**:
  $$\text{Readiness} = 0.50 \times (\text{avg\_interview\_score} \times 10) + 0.25 \times \text{coding\_accuracy\_pct} + 0.15 \times \text{aptitude\_accuracy\_pct} + 0.10 \times \min(100,\ \text{completed\_sessions} \times 10)$$
- **Dashboard Metrics (`GET /analytics/dashboard`)**: Aggregates `learning_stats`, `coding_stats` (overall, `by_language`, `by_topic`), `interview_stats` (total completed, avg, technical/communication perf, strong/weak areas), `resume_stats` (latest ATS score, JD compatibility, missing skills), `score_trend`, `category_breakdown`, and `gamification` (`7` badges: `first_interview`, `high_scorer`, `streak_3`, `streak_7`, `coding_solver`, `resume_ready`, `five_sessions`).

### G. Admin Panel
Implemented in [admin.py](file:///c:/Users/guruji/Desktop/prepvault/backend/app/routers/admin.py) and [AdminDashboardPage.jsx](file:///c:/Users/guruji/Desktop/prepvault/frontend/src/pages/AdminDashboardPage.jsx):
- Platform analytics (students, working pros, active accounts, interviews conducted, popular categories, avg platform score).
- Searchable user management (`student` / `working_professional` filter, user profile inspection, activate/deactivate status toggle).
- Full CRUD for Question Bank (`GET/POST/PUT/DELETE /admin/questions`) and Coding Problems (`GET/POST/PUT/DELETE /admin/coding-problems`).

---

## 6. Complete Backend API Reference (`/api/v1`)

| Module | Method & Path | Description |
|---|---|---|
| **Health** | `GET /health`, `GET /api/v1/health` | Service & MongoDB ping status |
| **Auth** | `POST /auth/register/student`, `POST /auth/register/professional` | Register learner accounts & issue JWTs |
| **Auth** | `POST /auth/login`, `POST /auth/admin/login` | Separate learner & admin authentication |
| **Auth** | `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | Token rotation, session info |
| **Auth** | `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password` | Password reset & update |
| **Profile** | `GET /profile/catalog`, `GET /profile/me`, `PUT /profile/me` | Catalog lookup & profile editing |
| **Interviews** | `POST /interviews/start`, `POST /interviews/{id}/answer`, `POST /interviews/{id}/complete` | Start, evaluate answers, finalize session |
| **Interviews** | `GET /interviews/history`, `GET /interviews/{id}` | Session history & full detail |
| **Coding** | `GET /coding/catalog`, `POST /coding/session/start`, `POST /coding/session/{id}/next-set` | Unlimited personalized problem sets |
| **Coding** | `GET /coding/problems`, `GET /coding/problems/{id}`, `GET /coding/problems/{id}/solution` | Sanitized problems & on-demand solution |
| **Coding** | `POST /coding/execute`, `GET /coding/submissions`, `GET /coding/stats` | Remote sandbox run/submit & coding metrics |
| **Learning** | `GET /learning/roadmap`, `POST /learning/topics/{id}/study`, `POST /learning/topics/{id}/complete-study` | Topic roadmap, study & assessment start |
| **Learning** | `POST /learning/topics/{id}/retest`, `POST /learning/assessments/{id}/submit`, `GET /learning/weak-topics` | Grading, weak topics list & retest |
| **Resumes** | `POST /resumes/upload`, `GET /resumes`, `POST /resumes/{id}/match-jd`, `DELETE /resumes/{id}` | Validation, ATS score, JD match, delete |
| **Study Plan** | `GET /study-plan`, `POST /study-plan/generate`, `PATCH /study-plan/tasks` *(403)*, `GET /study-plan/weaknesses` | Dynamic roadmap sync & weakness summary |
| **Analytics** | `GET /analytics/dashboard`, `GET /analytics/notifications`, `PATCH /analytics/notifications/{id}/read`, `POST /analytics/notifications/read-all` | Live DB stats & notifications |
| **Admin** | `GET /admin/analytics`, `GET /admin/users`, `GET /admin/users/{id}`, `PATCH /admin/users/{id}/status` | Platform stats & user management |
| **Admin** | `GET/POST/PUT/DELETE /admin/questions`, `GET/POST/PUT/DELETE /admin/coding-problems`, `GET /admin/profile` | Question/problem CRUD & admin profile |

---

## 7. MongoDB Collections (23 Collections)

All collections in `prepvault_db` are indexed by [ensure_indexes](file:///c:/Users/guruji/Desktop/prepvault/backend/app/core/database.py#L59-L98):

`users`, `student_profiles`, `professional_profiles`, `admins`, `job_roles`, `skills`, `questions`, `coding_problems`, `coding_sessions`, `interview_sessions`, `interview_questions`, `interview_question_history`, `answers`, `evaluations`, `coding_submissions`, `resume_records`, `topic_progress`, `topic_assessments`, `study_plans`, `recommendations`, `progress`, `achievements`, `notifications`.

---

## 8. Running & Testing Locally

1. **One-Command Run** (from `c:\Users\guruji\Desktop\prepvault`):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\start.ps1
   ```
   Starts MongoDB (`127.0.0.1:27017`), runs idempotent seeding (`app.seeds.seed_data`), starts FastAPI (`http://127.0.0.1:8000`, Swagger at `/docs`), and starts Vite (`http://localhost:5173`).
2. **Backend Tests** (runs via `mongomock` without requiring a live MongoDB server or loopback sockets):
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m pytest -v
   ```
3. **Frontend Tests & Production Build**:
   ```powershell
   cd frontend
   npm test
   npm run build
   ```
