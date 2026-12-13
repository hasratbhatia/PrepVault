from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, model_validator


class StudentRegisterRequest(BaseModel):
    role: Literal["student"] = "student"
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    college_university: str = Field(min_length=2, max_length=200)
    degree: str = Field(min_length=2, max_length=100)
    branch: str = Field(min_length=2, max_length=100)
    current_semester_year: str = Field(min_length=1, max_length=60)
    technical_skills: List[str] = Field(min_length=1)
    target_job_role: str = Field(min_length=2, max_length=120)


class ProfessionalRegisterRequest(BaseModel):
    role: Literal["working_professional"] = "working_professional"
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    current_company: str = Field(min_length=2, max_length=150)
    current_job_role: str = Field(min_length=2, max_length=120)
    years_of_experience: float = Field(ge=0, le=50)
    technical_skills: List[str] = Field(min_length=1)
    target_job_role: str = Field(min_length=2, max_length=120)
    career_goals: str = Field(min_length=5, max_length=500)
    desired_career_transition: str = Field(min_length=2, max_length=250)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    reset_token: str = Field(min_length=10)
    new_password: str = Field(min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def validate_distinct(self):
        if self.current_password == self.new_password:
            raise ValueError("New password must differ from current password")
        return self


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    role: str
    redirect_to: str
    user: dict
