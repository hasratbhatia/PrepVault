from typing import Optional
from pydantic import BaseModel, Field


class GenerateStudyPlanRequest(BaseModel):
    weekly_hours: float = Field(default=8.0, ge=1.0, le=60.0)
    total_weeks: int = Field(default=4, ge=1, le=12)
    target_job_role: Optional[str] = Field(default=None, max_length=120)


class ToggleStudyTaskRequest(BaseModel):
    week_number: int = Field(ge=1, le=12)
    task_id: str
    completed: bool
