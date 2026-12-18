"""
Defines the database tables: "users", "jobs", and "detections".

- Each User has an email and a bcrypt-hashed password.
- Each Job belongs to one User (user_id is required).
- Image jobs store each detected box in "detections".
- Video jobs store aggregated label counts as JSON on the Job row.
"""

from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    jobs = relationship(
        "Job",
        back_populates="user",
        cascade="all, delete-orphan",
    )


class Job(Base):
    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String, nullable=False, default="image")  # "image" or "video"
    status = Column(String, nullable=False, default="done")  # "processing", "done", or "failed"
    error = Column(String, nullable=True)

    original_filename = Column(String, nullable=False)
    confidence = Column(Float, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Random UUID paths relative to storage/ so URLs cannot be guessed.
    annotated_image_path = Column(String, nullable=True)
    output_video_path = Column(String, nullable=True)

    total_objects = Column(Integer, nullable=False, default=0)
    total_frames = Column(Integer, nullable=True)
    # JSON string like '{"person": 12, "car": 5}' for video jobs.
    label_counts = Column(Text, nullable=True)

    user = relationship("User", back_populates="jobs")

    # Deleting a Job automatically deletes all of its Detection rows.
    detections = relationship(
        "Detection",
        back_populates="job",
        cascade="all, delete-orphan",
    )


class Detection(Base):
    __tablename__ = "detections"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String, nullable=False)
    confidence = Column(Float, nullable=False)
    # Box coordinates in pixels: [left, top, right, bottom].
    x1 = Column(Float, nullable=False)
    y1 = Column(Float, nullable=False)
    x2 = Column(Float, nullable=False)
    y2 = Column(Float, nullable=False)

    job = relationship("Job", back_populates="detections")
