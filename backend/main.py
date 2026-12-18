"""
The backend is the part of the app that does the real work.

The browser cannot run YOLOv8 by itself. It sends a photo or video to this
Python program. This program checks who is logged in, finds the objects,
saves the results to SQLite under that user, and sends the answer back.
"""

import asyncio
import base64
from collections import Counter
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import re
import shutil
import subprocess
import time
import uuid

import cv2
import imageio_ffmpeg
import numpy as np
from fastapi import (
    BackgroundTasks,
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel
from sqlalchemy.orm import Session
from ultralytics import YOLO

from auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
    verify_token_and_get_user,
)
from database import Base, SessionLocal, engine, get_db
from models import Detection, Job, User

BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / "storage"
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Create the SQLite tables ("users", "jobs", and "detections") if they do not exist yet.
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

# Serve saved images and videos from backend/storage at http://127.0.0.1:8000/storage/...
app.mount("/storage", StaticFiles(directory=str(STORAGE_DIR)), name="storage")

print("Loading YOLOv8n. The first time, a small model file is downloaded. Please wait...")
model = YOLO(str(BASE_DIR / "yolov8n.pt"))
print("Model is ready.")

# Limits for uploaded photos and videos.
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_VIDEO_BYTES = 30 * 1024 * 1024
MAX_VIDEO_SECONDS = 30
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv"}
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AuthRequest(BaseModel):
    email: str
    password: str


def format_timestamp(dt: datetime) -> str:
    """Return an ISO-8601 UTC timestamp so the browser converts it to local time."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def build_storage_url(request: Request, relative_path: str | None) -> str | None:
    """Turn a relative path inside storage/ into a full URL the browser can load."""
    if not relative_path:
        return None
    base = str(request.base_url).rstrip("/")
    clean_path = relative_path.replace("\\", "/").lstrip("/")
    return f"{base}/storage/{clean_path}"


def safe_extension(filename: str | None, allowed: set[str], fallback: str) -> str:
    """Keep a safe file extension for the saved original file."""
    if not filename:
        return fallback
    ext = Path(filename).suffix.lower()
    return ext if ext in allowed else fallback


def parse_label_counts(raw: str | None) -> dict[str, int] | None:
    """Parse stored JSON label counts back into a dictionary."""
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


def serialize_job(job: Job, request: Request, include_detections: bool = False) -> dict:
    """Format a Job row consistently for /jobs/{id}, /history, and /history/{id}."""
    thumbnail_url = build_storage_url(request, job.annotated_image_path)
    output_video_url = build_storage_url(request, job.output_video_path)

    payload = {
        "id": job.id,
        "type": job.type,
        "status": job.status,
        "error": job.error,
        "original_filename": job.original_filename,
        "confidence": job.confidence,
        "created_at": format_timestamp(job.created_at),
        "total_objects": job.total_objects,
        "total_frames": job.total_frames,
        "label_counts": parse_label_counts(job.label_counts),
        "thumbnail_url": thumbnail_url,
        "annotated_image_url": thumbnail_url if job.type == "image" else None,
        "output_video_url": output_video_url,
    }
    if include_detections:
        payload["detections"] = [
            {
                "id": det.id,
                "label": det.label,
                "confidence": det.confidence,
                "box": [det.x1, det.y1, det.x2, det.y2],
            }
            for det in job.detections
        ]
    return payload


def draw_boxes(frame: np.ndarray, boxes: list[tuple[int, int, int, int, str, float]]) -> np.ndarray:
    """Draw bounding boxes and labels onto a video frame."""
    annotated = frame.copy()
    for x1, y1, x2, y2, label, score in boxes:
        cv2.rectangle(annotated, (x1, y1), (x2, y2), (31, 111, 235), 2)
        text = f"{label} {int(round(score * 100))}%"
        (text_w, text_h), baseline = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
        top = max(y1 - text_h - baseline - 6, 0)
        cv2.rectangle(annotated, (x1, top), (x1 + text_w + 8, top + text_h + baseline + 6), (31, 111, 235), -1)
        cv2.putText(
            annotated,
            text,
            (x1 + 4, top + text_h + 2),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (255, 255, 255),
            2,
            cv2.LINE_AA,
        )
    return annotated


def process_video_job(
    job_id: int,
    original_path: Path,
    job_dir: Path,
    job_folder_name: str,
    thumbnail_filename: str,
    confidence: float,
) -> None:
    """
    Background worker for video detection:
    1. Reads frames with OpenCV (runs YOLO on every 2nd frame, reuses boxes on skipped frames).
    2. Writes a temporary annotated video, then re-encodes to H.264 so browsers can play it.
    3. Saves aggregated label counts and marks the job "done" (or "failed" on error).
    """
    db = SessionLocal()
    raw_output_path = job_dir / f"{uuid.uuid4().hex}_raw.mp4"
    final_video_filename = f"{uuid.uuid4().hex}.mp4"
    final_output_path = job_dir / final_video_filename
    thumbnail_path = job_dir / thumbnail_filename

    try:
        job = db.query(Job).filter(Job.id == job_id).first()
        if not job:
            return

        cap = cv2.VideoCapture(str(original_path))
        if not cap.isOpened():
            raise ValueError("Could not open the uploaded video file.")

        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
        if fps <= 0 or np.isnan(fps):
            fps = 24.0

        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        if width <= 0 or height <= 0:
            cap.release()
            raise ValueError("Video has invalid dimensions.")

        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(str(raw_output_path), fourcc, fps, (width, height))
        if not writer.isOpened():
            cap.release()
            raise RuntimeError("Could not create the output video writer.")

        label_counter: Counter[str] = Counter()
        last_boxes: list[tuple[int, int, int, int, str, float]] = []
        frame_index = 0

        try:
            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                if frame_index / fps > MAX_VIDEO_SECONDS + 0.5:
                    raise ValueError("Video is longer than 30 seconds. Please upload a shorter video.")

                if frame_index == 0 and not thumbnail_path.exists():
                    cv2.imwrite(str(thumbnail_path), frame)

                # Process every 2nd frame; reuse last boxes for skipped frames to save time.
                if frame_index % 2 == 0:
                    results = model.predict(source=frame, conf=confidence, verbose=False)
                    result = results[0]
                    current_boxes: list[tuple[int, int, int, int, str, float]] = []
                    boxes = result.boxes
                    if boxes is not None and len(boxes) > 0:
                        for class_id, score, xyxy in zip(
                            boxes.cls.cpu().numpy(),
                            boxes.conf.cpu().numpy(),
                            boxes.xyxy.cpu().numpy(),
                        ):
                            label = model.names[int(class_id)]
                            x1, y1, x2, y2 = [int(round(v)) for v in xyxy]
                            current_boxes.append((x1, y1, x2, y2, label, float(score)))
                            label_counter[label] += 1
                    last_boxes = current_boxes

                annotated_frame = draw_boxes(frame, last_boxes)
                writer.write(annotated_frame)
                frame_index += 1
        finally:
            cap.release()
            writer.release()

        if frame_index == 0:
            raise ValueError("No video frames could be read from that file.")

        # Re-encode OpenCV's mp4v output to browser-compatible H.264.
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        proc = subprocess.run(
            [
                ffmpeg_exe,
                "-y",
                "-i",
                str(raw_output_path),
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(final_output_path),
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg re-encoding failed: {proc.stderr[-300:]}")

        raw_output_path.unlink(missing_ok=True)

        counts_dict = dict(label_counter.most_common())
        job.status = "done"
        job.error = None
        job.annotated_image_path = f"{job_folder_name}/{thumbnail_filename}"
        job.output_video_path = f"{job_folder_name}/{final_video_filename}"
        job.total_frames = frame_index
        job.total_objects = sum(counts_dict.values())
        job.label_counts = json.dumps(counts_dict)
        db.commit()
    except Exception as exc:
        raw_output_path.unlink(missing_ok=True)
        job = db.query(Job).filter(Job.id == job_id).first()
        if job:
            job.status = "failed"
            job.error = str(exc) or "Video processing failed."
            db.commit()
    finally:
        db.close()


@app.post("/auth/register")
def register(body: AuthRequest, db: Session = Depends(get_db)):
    """Create a new user account and return a JWT access token."""
    email = body.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(body.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long.")
    if len(body.password.encode("utf-8")) > 72:
        raise HTTPException(status_code=400, detail="Password is too long (maximum 72 bytes).")

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    user = User(email=email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email},
    }


@app.post("/auth/login")
def login(body: AuthRequest, db: Session = Depends(get_db)):
    """Verify email + password and return a JWT access token."""
    email = body.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email},
    }


@app.get("/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    """Return the currently logged-in user's profile."""
    return {
        "id": current_user.id,
        "email": current_user.email,
        "created_at": format_timestamp(current_user.created_at),
    }


@app.post("/detect")
async def detect(
    request: Request,
    file: UploadFile = File(...),
    confidence: float = Form(0.25),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Receive one image, find objects, save images + results to SQLite for the
    logged-in user, and return JSON.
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
            detections.append(
                {
                    "label": model.names[int(class_id)],
                    "confidence": round(float(score), 4),
                    "box": [round(float(value), 1) for value in xyxy],
                }
            )

    annotated_bgr = result.plot()
    success, encoded = cv2.imencode(".jpg", annotated_bgr)
    if not success:
        raise HTTPException(status_code=500, detail="Could not create the annotated image.")

    annotated_bytes = encoded.tobytes()

    # Use random UUID folder and filenames so saved media URLs cannot be guessed.
    job_folder_name = uuid.uuid4().hex
    job_dir = STORAGE_DIR / job_folder_name
    job_dir.mkdir(parents=True, exist_ok=True)

    original_filename = f"{uuid.uuid4().hex}{safe_extension(file.filename, ALLOWED_IMAGE_EXTENSIONS, '.jpg')}"
    annotated_filename = f"{uuid.uuid4().hex}.jpg"
    (job_dir / original_filename).write_bytes(contents)
    (job_dir / annotated_filename).write_bytes(annotated_bytes)

    annotated_rel_path = f"{job_folder_name}/{annotated_filename}"

    job = Job(
        user_id=current_user.id,
        type="image",
        status="done",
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


@app.post("/detect-video")
async def detect_video(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    confidence: float = Form(0.25),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Validate a short video (max 30 MB and 30 seconds), create a "processing" job
    for the logged-in user, start background detection, and return {job_id, status}.
    """
    if confidence < 0 or confidence > 1:
        raise HTTPException(status_code=400, detail="Confidence must be between 0 and 1.")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported video format. Please upload an MP4, MOV, AVI, or MKV file.",
        )

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded video file is empty.")
    if len(contents) > MAX_VIDEO_BYTES:
        raise HTTPException(
            status_code=400,
            detail="Video is larger than 30 MB. Please upload a smaller or shorter video.",
        )

    job_folder_name = uuid.uuid4().hex
    job_dir = STORAGE_DIR / job_folder_name
    job_dir.mkdir(parents=True, exist_ok=True)

    original_path = job_dir / f"{uuid.uuid4().hex}{ext}"
    original_path.write_bytes(contents)

    cap = cv2.VideoCapture(str(original_path))
    if not cap.isOpened():
        cap.release()
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="Could not read that video file.")

    fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
    frame_count = float(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = (frame_count / fps) if (fps > 0 and frame_count > 0) else 0.0

    if duration > MAX_VIDEO_SECONDS:
        cap.release()
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(
            status_code=400,
            detail=f"Video is {duration:.1f} seconds long. Please upload a video that is 30 seconds or shorter.",
        )

    ret, first_frame = cap.read()
    cap.release()
    if not ret or first_frame is None:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="Could not read any frames from that video.")

    thumbnail_filename = f"{uuid.uuid4().hex}.jpg"
    cv2.imwrite(str(job_dir / thumbnail_filename), first_frame)

    job = Job(
        user_id=current_user.id,
        type="video",
        status="processing",
        original_filename=file.filename or f"upload{ext}",
        confidence=round(float(confidence), 4),
        annotated_image_path=f"{job_folder_name}/{thumbnail_filename}",
        total_objects=0,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    background_tasks.add_task(
        process_video_job,
        job.id,
        original_path,
        job_dir,
        job_folder_name,
        thumbnail_filename,
        round(float(confidence), 4),
    )

    return {"job_id": job.id, "status": job.status}


@app.get("/jobs/{job_id}")
def get_job_status(
    job_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return a job's current status and results (only if owned by the current user)."""
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == current_user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return serialize_job(job, request, include_detections=(job.type == "image"))


@app.get("/history")
def list_history(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all past image and video detection jobs for the current user, newest first."""
    jobs = (
        db.query(Job)
        .filter(Job.user_id == current_user.id)
        .order_by(Job.created_at.desc(), Job.id.desc())
        .all()
    )
    return [serialize_job(job, request, include_detections=False) for job in jobs]


@app.get("/history/{job_id}")
def get_history_item(
    job_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return one saved job for the current user (404 if missing or owned by someone else)."""
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == current_user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="History item not found.")
    return serialize_job(job, request, include_detections=True)


@app.delete("/history/{job_id}")
def delete_history_item(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete one saved job owned by the current user and remove its files from disk."""
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == current_user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="History item not found.")

    rel_path = job.annotated_image_path or job.output_video_path
    if rel_path:
        job_dir = (STORAGE_DIR / rel_path).resolve().parent
        storage_root = STORAGE_DIR.resolve()
        if job_dir != storage_root and storage_root in job_dir.parents:
            shutil.rmtree(job_dir, ignore_errors=True)

    db.delete(job)
    db.commit()

    return {"deleted": True, "id": job_id}


def run_webcam_inference(frame_bytes: bytes, confidence: float) -> dict | None:
    """Decode one JPEG frame and run YOLOv8n at imgsz=320 (runs in thread executor)."""
    np_buf = np.frombuffer(frame_bytes, dtype=np.uint8)
    frame = cv2.imdecode(np_buf, cv2.IMREAD_COLOR)
    if frame is None:
        return None

    frame_height, frame_width = frame.shape[:2]
    start = time.perf_counter()
    results = model.predict(source=frame, conf=confidence, imgsz=320, verbose=False)
    inference_ms = round((time.perf_counter() - start) * 1000, 1)

    detections = []
    boxes = results[0].boxes
    if boxes is not None and len(boxes) > 0:
        for class_id, score, xyxy in zip(
            boxes.cls.cpu().numpy(),
            boxes.conf.cpu().numpy(),
            boxes.xyxy.cpu().numpy(),
        ):
            detections.append(
                {
                    "label": model.names[int(class_id)],
                    "confidence": round(float(score), 4),
                    "box": [round(float(v), 1) for v in xyxy],
                }
            )

    return {
        "detections": detections,
        "frame_width": frame_width,
        "frame_height": frame_height,
        "inference_ms": inference_ms,
    }


@app.websocket("/ws/webcam")
async def webcam_ws(
    websocket: WebSocket,
    token: str | None = None,
    conf: float = 0.25,
):
    """
    Live webcam detection over WebSocket.
    Validates JWT from ?token=..., drops stale frames when busy, and never writes to DB/disk.
    """
    db = SessionLocal()
    try:
        user = verify_token_and_get_user(token, db)
    finally:
        db.close()

    if not user:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    current_conf = max(0.0, min(1.0, float(conf)))
    latest_frame: bytes | None = None
    frame_ready = asyncio.Event()
    closed = False
    loop = asyncio.get_running_loop()

    async def receive_loop():
        nonlocal latest_frame, current_conf, closed
        try:
            while True:
                msg = await websocket.receive()
                if msg.get("type") == "websocket.disconnect":
                    break
                if msg.get("bytes"):
                    # Keep only the newest frame so inference never lags behind.
                    latest_frame = msg["bytes"]
                    frame_ready.set()
                elif msg.get("text"):
                    try:
                        data = json.loads(msg["text"])
                        if "conf" in data:
                            current_conf = max(0.0, min(1.0, float(data["conf"])))
                    except (ValueError, TypeError):
                        pass
        except WebSocketDisconnect:
            pass
        finally:
            closed = True
            frame_ready.set()

    async def process_loop():
        nonlocal latest_frame
        while not closed:
            await frame_ready.wait()
            if closed:
                break
            frame_bytes = latest_frame
            latest_frame = None
            frame_ready.clear()
            if not frame_bytes:
                continue

            payload = await loop.run_in_executor(
                None, run_webcam_inference, frame_bytes, current_conf
            )
            if payload is not None and not closed:
                await websocket.send_json(payload)

    await asyncio.gather(receive_loop(), process_loop(), return_exceptions=True)
