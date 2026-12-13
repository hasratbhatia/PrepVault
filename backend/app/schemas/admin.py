from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class UserStatusUpdate(BaseModel):
    is_active: bool


class AdminQuestionCreate(BaseModel):
    mode: Literal["technical", "hr", "aptitude", "resume_based"]
    domain: str = Field(min_length=2, max_length=120)
    topic: str = Field(min_length=2, max_length=120)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    audience: Literal["student", "working_professional", "all"] = "all"
    question_type: Literal["open_ended", "mcq", "scenario"] = "open_ended"
    prompt: str = Field(min_length=5, max_length=3000)
    options: Optional[List[str]] = None
    correct_option: Optional[str] = None
    ideal_answer: str = Field(min_length=5, max_length=5000)
    evaluation_rubric: List[str] = Field(default_factory=list)
    hints: List[str] = Field(default_factory=list)


class AdminQuestionUpdate(BaseModel):
    mode: Optional[Literal["technical", "hr", "aptitude", "resume_based"]] = None
    domain: Optional[str] = Field(default=None, min_length=2, max_length=120)
    topic: Optional[str] = Field(default=None, min_length=2, max_length=120)
    difficulty: Optional[Literal["easy", "medium", "hard"]] = None
    audience: Optional[Literal["student", "working_professional", "all"]] = None
    question_type: Optional[Literal["open_ended", "mcq", "scenario"]] = None
    prompt: Optional[str] = Field(default=None, min_length=5, max_length=3000)
    options: Optional[List[str]] = None
    correct_option: Optional[str] = None
    ideal_answer: Optional[str] = Field(default=None, min_length=5, max_length=5000)
    evaluation_rubric: Optional[List[str]] = None
    hints: Optional[List[str]] = None
    is_active: Optional[bool] = None


class CodingTestCaseSchema(BaseModel):
    input: str
    expected_output: str
    explanation: Optional[str] = None


class AdminCodingProblemCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    topic: str = Field(min_length=2, max_length=120)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    description: str = Field(min_length=10, max_length=6000)
    constraints: str = Field(min_length=2, max_length=1500)
    input_format: str = Field(min_length=2, max_length=1500)
    output_format: str = Field(min_length=2, max_length=1500)
    sample_test_cases: List[CodingTestCaseSchema] = Field(min_length=1)
    hidden_test_cases: List[CodingTestCaseSchema] = Field(default_factory=list)
    starter_code: dict = Field(default_factory=dict)


class AdminCodingProblemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    topic: Optional[str] = Field(default=None, min_length=2, max_length=120)
    difficulty: Optional[Literal["easy", "medium", "hard"]] = None
    description: Optional[str] = Field(default=None, min_length=10, max_length=6000)
    constraints: Optional[str] = None
    input_format: Optional[str] = None
    output_format: Optional[str] = None
    sample_test_cases: Optional[List[CodingTestCaseSchema]] = None
    hidden_test_cases: Optional[List[CodingTestCaseSchema]] = None
    starter_code: Optional[dict] = None
    is_active: Optional[bool] = None
