"""
Defines the two database tables: "jobs" and "detections".

- One Job = one uploaded photo and detection run.
- Each Job can have zero, one, or many Detection rows linked to it.
"""

from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from database import Base


class Job(Base):
    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, index=True)
    original_filename = Column(String, nullable=False)
    confidence = Column(Float, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    # Path relative to the storage/ folder (for example: "20261218_011500_a1b2c3d4/annotated.jpg").
    annotated_image_path = Column(String, nullable=False)
    total_objects = Column(Integer, nullable=False, default=0)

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
