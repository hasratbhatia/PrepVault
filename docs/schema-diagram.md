# PrepVault - MongoDB Collection Schema Diagram

All 23 collections in `prepvault_db` use UUID string `_id` identifiers and indexed foreign-key references for per-user isolation.

```mermaid
erDiagram
    USERS ||--o| STUDENT_PROFILES : "student role"
    USERS ||--o| PROFESSIONAL_PROFILES : "working_professional role"
    USERS ||--o{ INTERVIEW_SESSIONS : "conducts"
    USERS ||--o{ INTERVIEW_QUESTIONS : "receives"
    USERS ||--o{ INTERVIEW_QUESTION_HISTORY : "tracks asked"
    USERS ||--o{ ANSWERS : "submits"
    USERS ||--o{ EVALUATIONS : "receives"
    USERS ||--o{ CODING_SESSIONS : "starts sets"
    USERS ||--o{ CODING_SUBMISSIONS : "submits"
    USERS ||--o{ RESUME_RECORDS : "uploads PDF or DOCX"
    USERS ||--o{ TOPIC_PROGRESS : "tracks status"
    USERS ||--o{ TOPIC_ASSESSMENTS : "takes assessments"
    USERS ||--o{ STUDY_PLANS : "follows roadmap"
    USERS ||--o{ RECOMMENDATIONS : "receives"
    USERS ||--o{ PROGRESS : "tracks per topic"
    USERS ||--o{ ACHIEVEMENTS : "unlocks"
    USERS ||--o{ NOTIFICATIONS : "receives"

    ADMINS ||--o{ QUESTIONS : "manages"
    ADMINS ||--o{ CODING_PROBLEMS : "manages"

    JOB_ROLES ||--o{ SKILLS : "maps skills"
    QUESTIONS ||--o{ INTERVIEW_QUESTIONS : "sourced into"
    CODING_SESSIONS ||--o{ CODING_PROBLEMS : "generates"
    CODING_PROBLEMS ||--o{ CODING_SUBMISSIONS : "evaluated by"
    INTERVIEW_SESSIONS ||--o{ INTERVIEW_QUESTIONS : "contains"
    INTERVIEW_QUESTIONS ||--o| ANSWERS : "answered by"
    ANSWERS ||--o| EVALUATIONS : "scored by"
    RESUME_RECORDS ||--o{ INTERVIEW_SESSIONS : "used in resume_based"
    TOPIC_PROGRESS ||--o{ TOPIC_ASSESSMENTS : "updated by"
```
