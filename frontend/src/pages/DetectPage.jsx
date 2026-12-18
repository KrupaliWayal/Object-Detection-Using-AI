import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileCheck2,
  Image as ImageIcon,
  ScanSearch,
  UploadCloud,
  Video as VideoIcon,
} from "lucide-react";
import { apiFetch } from "../api.js";
import DetectionTable from "../components/DetectionTable.jsx";
import LabelChips from "../components/LabelChips.jsx";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SegmentedControl,
  Skeleton,
  Slider,
  Spinner,
} from "../components/ui";

const MAX_VIDEO_BYTES = 30 * 1024 * 1024;

function summarizeDetections(detections) {
  const counts = {};
  for (const item of detections || []) {
    counts[item.label] = (counts[item.label] || 0) + 1;
  }
  return counts;
}

export default function DetectPage() {
  const [mode, setMode] = useState("image"); // "image" | "video"
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [confidence, setConfidence] = useState(0.25);
  const [imageResult, setImageResult] = useState(null);
  const [videoResult, setVideoResult] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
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
    setIsDragging(false);
  }

  function applySelectedFile(nextFile) {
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

  function onFileChange(event) {
    applySelectedFile(event.target.files?.[0]);
  }

  function onDragOver(event) {
    event.preventDefault();
    setIsDragging(true);
  }

  function onDragLeave(event) {
    event.preventDefault();
    setIsDragging(false);
  }

  function onDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    applySelectedFile(event.dataTransfer.files?.[0]);
  }

  async function onDetectImage() {
    setStatus("Detecting objects...");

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
        "Could not reach the backend. Make sure the Python server is still running on port 8000."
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

      setStatus("Processing video...");
      pollTimerRef.current = setInterval(() => {
        pollVideoJob(data.job_id);
      }, 2000);
    } catch {
      setStatus("");
      setError(
        "Could not reach the backend. Make sure the Python server is still running on port 8000."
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
  const imageLabelCounts = summarizeDetections(detections);
  const isRunning = status !== "";
  const activeResult = mode === "image" ? imageResult : videoResult;

  const downloadUrl =
    mode === "image"
      ? imageResult?.annotated_image_url || imageResult?.annotated_image
      : videoResult?.output_video_url;
  const downloadFilename =
    mode === "image"
      ? `detected_${file?.name || "image.jpg"}`
      : `detected_${file?.name || "video.mp4"}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[var(--text-primary)]">
            Object detection
          </h1>
          <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
            Upload an image or short video to detect objects with YOLOv8n and save results to History.
          </p>
        </div>

        <SegmentedControl
          value={mode}
          onChange={switchMode}
          options={[
            { value: "image", label: "Image", icon: ImageIcon },
            { value: "video", label: "Video", icon: VideoIcon },
          ]}
        />
      </div>

      <form onSubmit={onDetect} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-[12px] border-2 border-dashed p-6 text-center transition-all duration-150 ${
              isDragging
                ? "border-[var(--accent)] bg-[var(--accent-soft)]/50"
                : "border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-subtle)]/40"
            }`}
          >
            <input
              ref={fileInputRef}
              key={mode}
              type="file"
              accept={mode === "image" ? "image/*" : ".mp4,.mov,.avi,.mkv,video/*"}
              onChange={onFileChange}
              className="hidden"
            />

            {file ? (
              <div className="flex flex-col items-center gap-3">
                {mode === "image" && previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Selected preview"
                    className="max-h-36 rounded-[8px] border border-[var(--border-subtle)] object-contain"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    <FileCheck2 size={22} />
                  </div>
                )}
                <div>
                  <p className="text-[14px] font-medium text-[var(--text-primary)]">{file.name}</p>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB · Click or drop to replace
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <UploadCloud size={22} />
                </div>
                <p className="text-[15px] font-medium text-[var(--text-primary)]">
                  {mode === "image"
                    ? "Drop an image here, or click to browse"
                    : "Drop a video here, or click to browse"}
                </p>
                <p className="text-[13px] text-[var(--text-muted)]">
                  {mode === "image"
                    ? "Supports JPG, PNG, and WEBP up to 10 MB"
                    : "Supports MP4, MOV, AVI, MKV · max 30 MB and 30 seconds"}
                </p>
              </div>
            )}
          </div>
        </div>

        <Card className="flex flex-col justify-between gap-6 p-6 lg:col-span-5">
          <div className="space-y-4">
            <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
              Detection settings
            </h2>
            <Slider
              label="Confidence threshold"
              value={confidence}
              displayValue={`${Math.round(confidence * 100)}%`}
              helperText="Higher values show fewer boxes with higher certainty."
              onChange={(event) => setConfidence(Number(event.target.value))}
            />
          </div>

          <Button
            type="submit"
            loading={isRunning}
            disabled={!file || isRunning}
            className="w-full"
          >
            {isRunning ? status : "Detect objects"}
          </Button>
        </Card>
      </form>

      {error && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-[14px] text-[var(--danger)]">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isRunning && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="p-6 lg:col-span-7">
            <div className="mb-4 flex items-center gap-2 text-[14px] font-medium text-[var(--text-secondary)]">
              <Spinner size={16} />
              <span>{mode === "video" ? "Processing video..." : "Running detection..."}</span>
            </div>
            <Skeleton className="h-72 w-full" />
          </Card>
          <Card className="space-y-4 p-6 lg:col-span-5">
            <Skeleton className="h-6 w-32" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <Skeleton className="h-48 w-full" />
          </Card>
        </div>
      )}

      {!isRunning && !activeResult && !previewUrl && !error && (
        <EmptyState
          icon={ScanSearch}
          title="No media analyzed yet"
          description={
            mode === "image"
              ? "Choose an image above and click Detect objects to inspect bounding boxes and confidence scores."
              : "Choose a short video above and click Detect objects to generate an annotated H.264 clip."
          }
        />
      )}

      {!isRunning && (activeResult || previewUrl) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                {mode === "image" ? "Annotated image" : "Annotated video"}
              </h2>
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
                >
                  <Download size={14} />
                  Download
                </a>
              )}
            </div>

            {mode === "image" ? (
              imageResult?.annotated_image ? (
                <img
                  src={imageResult.annotated_image}
                  alt="Photo with detected objects"
                  className="w-full rounded-[8px] bg-[var(--bg-subtle)] object-contain"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt="Photo you selected"
                  className="w-full rounded-[8px] bg-[var(--bg-subtle)] object-contain"
                />
              )
            ) : videoResult?.output_video_url ? (
              <video
                controls
                src={videoResult.output_video_url}
                className="w-full rounded-[8px] bg-slate-950"
              />
            ) : (
              <video
                controls
                src={previewUrl}
                className="w-full rounded-[8px] bg-slate-950"
              />
            )}
          </Card>

          <Card className="flex flex-col gap-5 p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Detection summary
              </h2>
              {activeResult && (
                <Badge variant="accent">
                  {mode === "image"
                    ? `${detections.length} ${detections.length === 1 ? "object" : "objects"}`
                    : `${videoResult.total_frames} frames`}
                </Badge>
              )}
            </div>

            {mode === "image" ? (
              !imageResult ? (
                <p className="text-[14px] text-[var(--text-muted)]">
                  Click Detect objects to run YOLOv8n on this photo.
                </p>
              ) : (
                <>
                  <LabelChips
                    labelCounts={imageLabelCounts}
                    emptyMessage="No objects at this confidence. Try lowering the threshold."
                  />
                  <DetectionTable
                    detections={detections}
                    emptyMessage="No objects at this confidence. Try moving the slider down."
                  />
                </>
              )
            ) : !videoResult ? (
              <p className="text-[14px] text-[var(--text-muted)]">
                Click Detect objects to process frames and generate an annotated video.
              </p>
            ) : (
              <LabelChips
                labelCounts={videoResult.label_counts}
                emptyMessage="No objects at this confidence. Try moving the slider down."
              />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
