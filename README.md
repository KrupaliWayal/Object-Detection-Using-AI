# Object Detection System

Full-stack web app for detecting objects in images, short videos, and live webcam streams using YOLOv8n.

![Demo](docs/screenshots/demo.gif)

## Features

- Image detection with annotated bounding boxes, confidence threshold slider, and detection table.
- Video detection (MP4, MOV, AVI, MKV up to 30 MB and 30s) processed in the background and re-encoded to H.264.
- Live webcam detection over WebSocket with real-time box overlay and manual snapshot saving to History.
- Per-user detection history stored in SQLite with detail modals and file cleanup on delete.
- User registration and login with bcrypt password hashing, JWT auth, and light/dark mode.

## Screenshots

| Detect | Video | Live |
| --- | --- | --- |
| ![Detect](docs/screenshots/detect.png) | ![Video](docs/screenshots/video.png) | ![Live](docs/screenshots/live.png) |

| History | Login | |
| --- | --- | --- |
| ![History](docs/screenshots/history.png) | ![Login](docs/screenshots/login.png) | |

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 6, React Router 7, Tailwind CSS 4, Lucide Icons |
| Backend | FastAPI, Uvicorn, OpenCV, Pillow, imageio-ffmpeg |
| AI Model | Ultralytics YOLOv8n (`yolov8n.pt`) |
| Database | SQLite with SQLAlchemy |
| Auth | bcrypt, PyJWT, python-dotenv |
| Real-time | FastAPI WebSockets + browser `getUserMedia` |

## How It Works

```mermaid
flowchart LR
  U[React Frontend] -->|JWT + Image/Video/WS Frame| A[FastAPI Backend]
  A -->|Predict| Y[YOLOv8n Model]
  Y -->|Boxes & Labels| A
  A -->|Save Image/Video Jobs| D[(SQLite + storage/)]
  A -->|JSON / Streamed Boxes| U
```

1. Log in or register to receive a JWT access token stored in the browser.
2. Upload an image or short video on Detect, or stream webcam frames on Live.
3. FastAPI runs YOLOv8n and returns bounding boxes, confidence scores, and annotated media.
4. Image and video runs are saved to SQLite and `backend/storage/` under your account; live frames are not saved unless you click Save snapshot.

## Getting Started (Windows)

Tested with Python 3.12 and Node.js 22.

### 1. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\uvicorn.exe main:app --reload
```

Update `JWT_SECRET_KEY` in `backend/.env` with a strong secret before production use. The backend runs on `http://127.0.0.1:8000`.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`.

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create an account and return a JWT |
| POST | `/auth/login` | Verify credentials and return a JWT |
| GET | `/auth/me` | Return the current logged-in user |
| POST | `/detect` | Run image detection and save to history |
| POST | `/detect-video` | Start background video detection job |
| GET | `/jobs/{id}` | Poll job status and results |
| GET | `/history` | List current user's past jobs |
| GET | `/history/{id}` | Get one job with detections or label counts |
| DELETE | `/history/{id}` | Delete a job and its stored media files |
| WS | `/ws/webcam` | Stream webcam frames for live detection |

## Project Structure

```text
object_detection_system/
├── backend/
│   ├── auth.py
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   ├── requirements.txt
│   ├── .env.example
│   └── yolov8n.pt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── api.js
│   ├── DESIGN.md
│   └── package.json
├── ObjectDetection.ipynb  # Original Colab prototype
└── README.md
```

## Limitations

- Videos are limited to 30 MB and 30 seconds, and detection runs on every 2nd frame.
- SQLite and local `backend/storage/` are designed for single-machine development, not multi-server scaling.
- Detection speed depends on local CPU performance unless a CUDA-capable GPU is available.

## Future Improvements

- Migrate SQLite and local disk storage to PostgreSQL and cloud object storage.
- Add Dockerfiles and Docker Compose for one-command deployment.
- Add automated backend and frontend test suites in CI.

## Author

Krupali Wayal — [GitHub](https://github.com/KrupaliWayal) · [LinkedIn](https://www.linkedin.com/in/krupali-wayal-0860b5357)
