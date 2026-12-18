"""
The backend is the part of the app that does the real work.

The browser cannot run YOLOv8 by itself. It sends the picture to this
Python program. This program finds the objects, saves the images and
results to SQLite so you have a history, and sends the answer back.
"""

import base64
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
import shutil
import uuid

import cv2
import numpy as np
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session
from ultralytics import YOLO

from database import Base, engine, get_db
from models import Detection, Job

BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / "storage"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Create the SQLite tables ("jobs" and "detections") if they do not exist yet.
Base.metadata.create_all(bind=engine)

# FastAPI is the tool that turns this Python file into a web server.
app = FastAPI(title="Object Detection")

# The React page runs on a different address (port 5173) than this server
# (port 8000). Browsers block that unless we say it is allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve saved images from backend/storage at http://127.0.0.1:8000/storage/...
app.mount("/storage", StaticFiles(directory=str(STORAGE_DIR)), name="storage")

print("Loading YOLOv8n. The first time, a small model file is downloaded. Please wait...")
model = YOLO(str(BASE_DIR / "yolov8n.pt"))
print("Model is ready.")

# About 10 megabytes. Phone photos are usually smaller than this.
MAX_IMAGE_BYTES = 10 * 1024 * 1024
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def format_timestamp(dt: datetime) -> str:
    """Return an ISO-8601 UTC timestamp so the browser converts it to local time."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def build_storage_url(request: Request, relative_path: str) -> str:
    """Turn a relative path inside storage/ into a full URL the browser can load."""
    base = str(request.base_url).rstrip("/")
    clean_path = relative_path.replace("\\", "/").lstrip("/")
    return f"{base}/storage/{clean_path}"


def safe_extension(filename: str | None) -> str:
    """Keep a safe image extension for the saved original file."""
    if not filename:
        return ".jpg"
    ext = Path(filename).suffix.lower()
    return ext if ext in ALLOWED_EXTENSIONS else ".jpg"


@app.post("/detect")
async def detect(
    request: Request,
    file: UploadFile = File(...),
    confidence: float = Form(0.25),
    db: Session = Depends(get_db),
):
    """
    Receive one image, find objects, save images + results to SQLite, and return JSON.

    confidence is the slider value. 0.25 means "only keep objects the model
    is at least 25% sure about".
    """
    if confidence < 0 or confidence > 1:
        raise HTTPException(status_code=400, detail="Confidence must be between 0 and 1.")

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image is larger than 10 MB. Please use a smaller photo.")

    try:
        image = Image.open(BytesIO(contents)).convert("RGB")
    except UnidentifiedImageError:
        raise HTTPException(
            status_code=400,
            detail="That file is not a photo I can read. Use a JPG, PNG, or WEBP image.",
        )

    # YOLO expects a normal image array. verbose=False keeps the terminal quiet.
    results = model.predict(source=np.array(image), conf=confidence, verbose=False)
    result = results[0]

    detections = []
    boxes = result.boxes
    if boxes is not None and len(boxes) > 0:
        for class_id, score, xyxy in zip(
            boxes.cls.cpu().numpy(),
            boxes.conf.cpu().numpy(),
            boxes.xyxy.cpu().numpy(),
        ):
            # box is [left, top, right, bottom] in pixels.
            detections.append(
                {
                    "label": model.names[int(class_id)],
                    "confidence": round(float(score), 4),
                    "box": [round(float(value), 1) for value in xyxy],
                }
            )

    # plot() draws the boxes onto the photo. OpenCV stores colors as BGR.
    annotated_bgr = result.plot()
    success, encoded = cv2.imencode(".jpg", annotated_bgr)
    if not success:
        raise HTTPException(status_code=500, detail="Could not create the annotated image.")

    annotated_bytes = encoded.tobytes()

    # Save both the original upload and the annotated photo in a unique folder.
    timestamp_tag = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    job_folder_name = f"{timestamp_tag}_{uuid.uuid4().hex[:8]}"
    job_dir = STORAGE_DIR / job_folder_name
    job_dir.mkdir(parents=True, exist_ok=True)

    original_path = job_dir / f"original{safe_extension(file.filename)}"
    annotated_path = job_dir / "annotated.jpg"
    original_path.write_bytes(contents)
    annotated_path.write_bytes(annotated_bytes)

    annotated_rel_path = f"{job_folder_name}/annotated.jpg"

    # Save the job and all of its detections into SQLite.
    job = Job(
        original_filename=file.filename or "upload.jpg",
        confidence=round(float(confidence), 4),
        annotated_image_path=annotated_rel_path,
        total_objects=len(detections),
    )
    for item in detections:
        x1, y1, x2, y2 = item["box"]
        job.detections.append(
            Detection(
                label=item["label"],
                confidence=item["confidence"],
                x1=x1,
                y1=y1,
                x2=x2,
                y2=y2,
            )
        )

    db.add(job)
    db.commit()
    db.refresh(job)

    annotated_image = "data:image/jpeg;base64," + base64.b64encode(annotated_bytes).decode("ascii")

    return {
        "job_id": job.id,
        "detections": detections,
        "annotated_image": annotated_image,
        "annotated_image_url": build_storage_url(request, annotated_rel_path),
    }


@app.get("/history")
def list_history(request: Request, db: Session = Depends(get_db)):
    """Return all past detection jobs, newest first, with a thumbnail URL."""
    jobs = db.query(Job).order_by(Job.created_at.desc(), Job.id.desc()).all()
    return [
        {
            "id": job.id,
            "original_filename": job.original_filename,
            "confidence": job.confidence,
            "created_at": format_timestamp(job.created_at),
            "total_objects": job.total_objects,
            "thumbnail_url": build_storage_url(request, job.annotated_image_path),
        }
        for job in jobs
    ]


@app.get("/history/{job_id}")
def get_history_item(job_id: int, request: Request, db: Session = Depends(get_db)):
    """Return one saved job along with its full annotated image URL and detections."""
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="History item not found.")

    return {
        "id": job.id,
        "original_filename": job.original_filename,
        "confidence": job.confidence,
        "created_at": format_timestamp(job.created_at),
        "total_objects": job.total_objects,
        "annotated_image_url": build_storage_url(request, job.annotated_image_path),
        "detections": [
            {
                "id": det.id,
                "label": det.label,
                "confidence": det.confidence,
                "box": [det.x1, det.y1, det.x2, det.y2],
            }
            for det in job.detections
        ],
    }


@app.delete("/history/{job_id}")
def delete_history_item(job_id: int, db: Session = Depends(get_db)):
    """Delete one saved job from the database and remove its image files from disk."""
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="History item not found.")

    # Remove the job's folder (containing both original and annotated images).
    job_dir = (STORAGE_DIR / job.annotated_image_path).resolve().parent
    storage_root = STORAGE_DIR.resolve()
    if job_dir != storage_root and storage_root in job_dir.parents:
        shutil.rmtree(job_dir, ignore_errors=True)

    db.delete(job)
    db.commit()

    return {"deleted": True, "id": job_id}
