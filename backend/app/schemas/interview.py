from typing import List, Literal, Optional
from pydantic import BaseModel, Field


InterviewMode = Literal[
    "technical", "hr", "aptitude", "coding", "full_mock", "resume_based"
]
DifficultyLevel = Literal[
    "beginner", "intermediate", "advanced", "expert", "easy", "medium", "hard"
]
AnswerInputMode = Literal["text", "voice", "mcq", "code"]


class StartInterviewRequest(BaseModel):
    mode: InterviewMode
    job_role: Optional[str] = Field(default=None, max_length=120)
    difficulty: Optional[DifficultyLevel] = None
    question_count: int = Field(default=5, ge=1, le=10)
    focus_topic: Optional[str] = Field(default=None, max_length=120)
    resume_id: Optional[str] = None
    track_focus: Optional[str] = Field(
        default=None,
        max_length=120,
        description="Optional focus e.g. system_design, managerial, salary_negotiation",
    )


class SubmitAnswerRequest(BaseModel):
    interview_question_id: str
    input_mode: AnswerInputMode = "text"
    answer_text: Optional[str] = Field(default=None, max_length=8000)
    selected_option: Optional[str] = Field(default=None, max_length=500)
    audio_transcript_raw: Optional[str] = Field(default=None, max_length=8000)
    time_taken_seconds: Optional[int] = Field(default=None, ge=0, le=3600)


class EvaluationPayload(BaseModel):
    accuracy_score: float = Field(ge=0, le=10)
    relevance_score: float = Field(ge=0, le=10)
    completeness_score: float = Field(ge=0, le=10)
    clarity_score: float = Field(ge=0, le=10)
    communication_score: float = Field(ge=0, le=10)
    overall_score: float = Field(ge=0, le=10)
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    missing_concepts: List[str] = Field(default_factory=list)
    improved_answer: str
    suggestions: List[str] = Field(default_factory=list)
    needs_follow_up: bool = False
    follow_up_question: Optional[str] = None
