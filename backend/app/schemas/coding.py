from typing import Literal, Optional
from pydantic import BaseModel, Field

ProgrammingLanguage = Literal["python", "java", "c", "cpp", "javascript"]
CodingDifficulty = Literal["beginner", "intermediate", "advanced", "easy", "medium", "hard"]


class CodeExecuteRequest(BaseModel):
    problem_id: str
    language: ProgrammingLanguage
    source_code: str = Field(min_length=1, max_length=30000)
    run_hidden_tests: bool = False
    interview_session_id: Optional[str] = None
    coding_session_id: Optional[str] = None


class StartCodingSessionRequest(BaseModel):
    domain: str = Field(default="Python", min_length=1, max_length=100)
    topic: str = Field(default="Arrays", min_length=1, max_length=100)
    difficulty: CodingDifficulty = "beginner"
    question_count: int = Field(default=3, ge=1, le=20)
    language: Optional[ProgrammingLanguage] = None
