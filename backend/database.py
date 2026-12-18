"""
Sets up the SQLite database connection for the app.

SQLite stores the whole database in one file (detections.db) inside the
backend folder, so there is no database server to install or run.
"""

from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "detections.db"
DATABASE_URL = f"sqlite:///{DB_PATH}"

# check_same_thread=False is required for SQLite when used with FastAPI,
# because FastAPI may handle requests across different threads.
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Open a database session for one request, then always close it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
