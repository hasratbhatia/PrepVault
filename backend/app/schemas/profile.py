from typing import List, Optional
from pydantic import BaseModel, Field


class StudentProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    college_university: Optional[str] = Field(default=None, min_length=2, max_length=200)
    degree: Optional[str] = Field(default=None, min_length=2, max_length=100)
    branch: Optional[str] = Field(default=None, min_length=2, max_length=100)
    current_semester_year: Optional[str] = Field(default=None, min_length=1, max_length=60)
    technical_skills: Optional[List[str]] = None
    target_job_role: Optional[str] = Field(default=None, min_length=2, max_length=120)
    preferred_languages: Optional[List[str]] = None
    preferred_difficulty: Optional[str] = Field(default=None, max_length=30)


class ProfessionalProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    current_company: Optional[str] = Field(default=None, min_length=2, max_length=150)
    current_job_role: Optional[str] = Field(default=None, min_length=2, max_length=120)
    years_of_experience: Optional[float] = Field(default=None, ge=0, le=50)
    technical_skills: Optional[List[str]] = None
    target_job_role: Optional[str] = Field(default=None, min_length=2, max_length=120)
    career_goals: Optional[str] = Field(default=None, min_length=5, max_length=500)
    desired_career_transition: Optional[str] = Field(default=None, min_length=2, max_length=250)
    preferred_languages: Optional[List[str]] = None
    preferred_difficulty: Optional[str] = Field(default=None, max_length=30)
