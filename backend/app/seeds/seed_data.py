import logging
from pymongo.database import Database

from app.core.config import get_settings
from app.core.database import get_db, new_id, utc_now
from app.core.security import hash_password
from app.seeds.catalog_data import CODING_PROBLEMS, JOB_ROLES, QUESTIONS, SKILLS

logger = logging.getLogger(__name__)


def seed_database(db: Database) -> dict[str, int]:
    """Idempotently seed Admin, Demo Student, Demo Working Pro, JobRoles, Skills, Questions, CodingProblems."""
    settings = get_settings()
    now = utc_now()

    # 1. Separate Admin account (admins collection only)
    admin_email = settings.SEED_ADMIN_EMAIL.lower().strip()
    admin_doc = db.admins.find_one({"email": admin_email})
    if not admin_doc:
        admin_id = new_id()
        db.admins.insert_one(
            {
                "_id": admin_id,
                "email": admin_email,
                "password_hash": hash_password(settings.SEED_ADMIN_PASSWORD),
                "full_name": "PrepVault Super Admin",
                "role": "admin",
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
        )
    else:
        admin_id = admin_doc["_id"]

    # 2. Demo Student
    student_email = settings.SEED_STUDENT_EMAIL.lower().strip()
    if not db.users.find_one({"email": student_email}):
        student_id = new_id()
        db.users.insert_one(
            {
                "_id": student_id,
                "email": student_email,
                "password_hash": hash_password(settings.SEED_STUDENT_PASSWORD),
                "full_name": "Aarav Sharma (Demo Student)",
                "role": "student",
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
        )
        db.student_profiles.insert_one(
            {
                "_id": new_id(),
                "user_id": student_id,
                "college_university": "National Institute of Technology",
                "degree": "B.Tech",
                "branch": "Computer Science & Engineering",
                "current_semester_year": "7th Semester / Final Year",
                "technical_skills": ["Python", "JavaScript", "React", "SQL", "Data Structures & Algorithms"],
                "target_job_role": "Software Development Engineer (SDE)",
                "daily_study_minutes": 90,
                "preferred_languages": ["python", "javascript"],
                "xp_points": 0,
                "current_streak": 0,
                "longest_streak": 0,
                "last_practice_date": None,
                "readiness_score": 0.0,
                "created_at": now,
                "updated_at": now,
            }
        )

    # 3. Demo Working Professional
    pro_email = settings.SEED_PRO_EMAIL.lower().strip()
    if not db.users.find_one({"email": pro_email}):
        pro_id = new_id()
        db.users.insert_one(
            {
                "_id": pro_id,
                "email": pro_email,
                "password_hash": hash_password(settings.SEED_PRO_PASSWORD),
                "full_name": "Priya Nair (Demo Pro)",
                "role": "working_professional",
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
        )
        db.professional_profiles.insert_one(
            {
                "_id": new_id(),
                "user_id": pro_id,
                "current_company": "CloudScale Systems",
                "current_job_role": "Backend Engineer",
                "years_of_experience": 3.5,
                "technical_skills": ["Python", "FastAPI", "MongoDB", "SQL", "System Design", "Docker"],
                "target_job_role": "Senior Software Engineer / Tech Lead",
                "career_goals": "Transition into high-scale distributed backend architecture and tech leadership.",
                "desired_career_transition": "Backend Engineer -> Senior Distributed Systems / Tech Lead",
                "daily_study_minutes": 60,
                "preferred_languages": ["python", "java"],
                "xp_points": 0,
                "current_streak": 0,
                "longest_streak": 0,
                "last_practice_date": None,
                "readiness_score": 0.0,
                "created_at": now,
                "updated_at": now,
            }
        )

    # 4. Job Roles
    roles_inserted = 0
    for role_item in JOB_ROLES:
        if not db.job_roles.find_one({"slug": role_item["slug"]}):
            db.job_roles.insert_one(
                {"_id": new_id(), **role_item, "is_active": True, "created_at": now}
            )
            roles_inserted += 1

    # 5. Skills
    skills_inserted = 0
    for skill_item in SKILLS:
        if not db.skills.find_one({"slug": skill_item["slug"]}):
            db.skills.insert_one({"_id": new_id(), **skill_item, "created_at": now})
            skills_inserted += 1

    # 6. Questions
    questions_inserted = 0
    for q in QUESTIONS:
        if not db.questions.find_one({"prompt": q["prompt"], "mode": q["mode"]}):
            db.questions.insert_one(
                {
                    "_id": new_id(),
                    **q,
                    "source": "seed",
                    "is_active": True,
                    "created_by": admin_id,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            questions_inserted += 1

    # 7. Coding Problems
    problems_inserted = 0
    for prob in CODING_PROBLEMS:
        existing_prob = db.coding_problems.find_one({"slug": prob["slug"]})
        if not existing_prob:
            db.coding_problems.insert_one(
                {
                    "_id": new_id(),
                    **prob,
                    "is_active": True,
                    "created_by": admin_id,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            problems_inserted += 1
        elif prob["slug"] == "two-sum-indices" and "seen = {}" in (
            existing_prob.get("starter_code", {}).get("python", "")
        ):
            db.coding_problems.update_one(
                {"_id": existing_prob["_id"]},
                {"$set": {"starter_code": prob["starter_code"], "updated_at": now}},
            )

    return {
        "job_roles_inserted": roles_inserted,
        "skills_inserted": skills_inserted,
        "questions_inserted": questions_inserted,
        "coding_problems_inserted": problems_inserted,
    }


def main() -> None:
    db = get_db()
    summary = seed_database(db)
    print("Seed completed:", summary)


if __name__ == "__main__":
    main()
