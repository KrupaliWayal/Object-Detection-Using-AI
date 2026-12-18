import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../api.js";
import DetectionTable from "../components/DetectionTable.jsx";
import LabelChips from "../components/LabelChips.jsx";

const MAX_VIDEO_BYTES = 30 * 1024 * 1024;

export default function DetectPage() {
  const [mode, setMode] = useState("image"); // "image" | "video"
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [confidence, setConfidence] = useState(0.25);
  const [imageResult, setImageResult] = useState(null);
  const [videoResult, setVideoResult] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const pollTimerRef = useRef(null);

  function stopPolling() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }

  useEffect(() => {
    return () => stopPolling();
  }, []);

  function switchMode(nextMode) {
    if (nextMode === mode) {
      return;
    }
    stopPolling();
    setMode(nextMode);
    setFile(null);
    setPreviewUrl("");
    setImageResult(null);
    setVideoResult(null);
    setStatus("");
    setError("");
  }

  function onFileChange(event) {
    const nextFile = event.target.files?.[0];
    if (!nextFile) {
      return;
    }
    stopPolling();
    setImageResult(null);
    setVideoResult(null);
    setStatus("");
    setError("");

    if (mode === "video" && nextFile.size > MAX_VIDEO_BYTES) {
      setFile(null);
      setPreviewUrl("");
      setError("Video is larger than 30 MB. Please choose a smaller or shorter video.");
      return;
    }

    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
  }

  async function onDetectImage() {
    setStatus("Looking for objects... the first photo can take a minute.");

    const body = new FormData();
    body.append("file", file);
    body.append("confidence", String(confidence));

    try {
      const response = await apiFetch("/detect", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setStatus("");
        setError(data.detail || "Detection failed.");
        return;
      }
      setImageResult(data);
      setStatus("");
    } catch {
      setStatus("");
      setError(
        "Could not reach the backend. In the other terminal, the Python server must still be running on port 8000."
      );
    }
  }

  async function pollVideoJob(jobId) {
    try {
      const response = await apiFetch(`/jobs/${jobId}`);
      const data = await response.json();
      if (!response.ok) {
        stopPolling();
        setStatus("");
        setError(data.detail || "Could not check video status.");
        return;
      }

      if (data.status === "done") {
        stopPolling();
        setStatus("");
        setVideoResult(data);
      } else if (data.status === "failed") {
        stopPolling();
        setStatus("");
        setError(data.error || "Video processing failed.");
      }
    } catch {
      stopPolling();
      setStatus("");
      setError("Lost connection to the backend while checking video progress.");
    }
  }

  async function onDetectVideo() {
    setStatus("Uploading video...");

    const body = new FormData();
    body.append("file", file);
    body.append("confidence", String(confidence));

    try {
      const response = await apiFetch("/detect-video", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setStatus("");
        setError(data.detail || "Video upload failed.");
        return;
      }

      setStatus("Processing... checking every 2 seconds.");
      pollTimerRef.current = setInterval(() => {
        pollVideoJob(data.job_id);
      }, 2000);
    } catch {
      setStatus("");
      setError(
        "Could not reach the backend. In the other terminal, the Python server must still be running on port 8000."
      );
    }
  }

  async function onDetect(event) {
    event.preventDefault();
    if (!file) {
      setError(mode === "image" ? "Choose a photo first." : "Choose a video first.");
      return;
    }

    stopPolling();
    setError("");
    setImageResult(null);
    setVideoResult(null);

    if (mode === "image") {
      await onDetectImage();
    } else {
      await onDetectVideo();
    }
  }

  const detections = imageResult?.detections ?? [];

  return (
    <>
      <h1>Object detection</h1>
      <p className="intro">
        Upload a photo or a short video (max 30 MB, 30 seconds). YOLOv8n detects objects,
        draws boxes, and saves the result to History.
      </p>

      <form className="panel" onSubmit={onDetect}>
        <div className="mode-toggle" role="group" aria-label="Detection mode">
          <button
            type="button"
            className={mode === "image" ? "toggle-btn active" : "toggle-btn"}
            onClick={() => switchMode("image")}
          >
            Image
          </button>
          <button
            type="button"
            className={mode === "video" ? "toggle-btn active" : "toggle-btn"}
            onClick={() => switchMode("video")}
          >
            Video
          </button>
        </div>

        <label className="upload">
          {mode === "image" ? "Choose a photo" : "Choose a video (MP4, MOV, AVI, MKV · max 30 MB / 30s)"}
          <input
            key={mode}
            type="file"
            accept={mode === "image" ? "image/*" : ".mp4,.mov,.avi,.mkv,video/*"}
            onChange={onFileChange}
          />
        </label>

        <label className="slider">
          <span>Confidence: {Math.round(confidence * 100)}%</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={confidence}
            onChange={(event) => setConfidence(Number(event.target.value))}
          />
          <small>Higher means fewer boxes, only the ones the model is more sure about.</small>
        </label>

        <button type="submit" disabled={!file || status !== ""}>
          {status ? (mode === "video" ? "Processing..." : "Detecting...") : "Detect"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}
      {status && <p className="status">{status}</p>}

      {mode === "image" ? (
        <section className="results">
          <div>
            <h2>Photo</h2>
            {imageResult?.annotated_image ? (
              <img src={imageResult.annotated_image} alt="Photo with detected objects" />
            ) : previewUrl ? (
              <img src={previewUrl} alt="Photo you selected" />
            ) : (
              <p className="empty">No photo yet.</p>
            )}
          </div>

          <div>
            <h2>Detections</h2>
            {!imageResult ? (
              <p className="empty">Results show up here after you click Detect.</p>
            ) : (
              <DetectionTable
                detections={detections}
                emptyMessage="No objects at this confidence. Try moving the slider down."
              />
            )}
          </div>
        </section>
      ) : (
        <section className="results">
          <div>
            <h2>Video</h2>
            {videoResult?.output_video_url ? (
              <video controls src={videoResult.output_video_url} />
            ) : previewUrl ? (
              <video controls src={previewUrl} />
            ) : (
              <p className="empty">No video yet.</p>
            )}
          </div>

          <div>
            <h2>Summary</h2>
            {!videoResult ? (
              <p className="empty">
                {status
                  ? "Processing frames and encoding video..."
                  : "Object counts show up here after you click Detect."}
              </p>
            ) : (
              <>
                <p className="history-meta" style={{ marginBottom: "12px" }}>
                  Processed {videoResult.total_frames} frames
                </p>
                <LabelChips
                  labelCounts={videoResult.label_counts}
                  emptyMessage="No objects at this confidence. Try moving the slider down."
                />
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}
