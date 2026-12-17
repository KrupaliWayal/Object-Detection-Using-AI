"""
The backend is the part of the app that does the real work.

The browser cannot run YOLOv8 by itself. It sends the picture to this
Python program. This program finds the objects and sends the answer back.
"""

import base64
from io import BytesIO

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from ultralytics import YOLO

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

print("Loading YOLOv8n. The first time, a small model file is downloaded. Please wait...")
model = YOLO("yolov8n.pt")
print("Model is ready.")

# About 10 megabytes. Phone photos are usually smaller than this.
MAX_IMAGE_BYTES = 10 * 1024 * 1024


@app.post("/detect")
async def detect(
    file: UploadFile = File(...),
    confidence: float = Form(0.25),
):
    """
    Receive one image, find objects, and return JSON.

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

    annotated_image = "data:image/jpeg;base64," + base64.b64encode(encoded.tobytes()).decode("ascii")

    return {"detections": detections, "annotated_image": annotated_image}
