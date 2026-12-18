import { useEffect, useRef, useState } from "react";
import { Camera, Play, RefreshCw, Square, Video, VideoOff } from "lucide-react";
import { API_BASE, apiFetch, getToken } from "../api.js";
import LabelChips from "../components/LabelChips.jsx";
import { Badge, Button, Card, EmptyState, Slider, Toast } from "../components/ui";

function summarizeDetections(detections) {
  const counts = {};
  for (const item of detections || []) {
    counts[item.label] = (counts[item.label] || 0) + 1;
  }
  return counts;
}

function formatSnapshotFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `webcam-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(
    d.getHours()
  )}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.jpg`;
}

export default function LivePage() {
  const [cameraState, setCameraState] = useState("idle"); // "idle" | "active" | "denied" | "not_found"
  const [wsStatus, setWsStatus] = useState("disconnected"); // "connecting" | "live" | "disconnected"
  const [confidence, setConfidence] = useState(0.25);
  const [fps, setFps] = useState(0);
  const [latencyMs, setLatencyMs] = useState(null);
  const [labelCounts, setLabelCounts] = useState({});
  const [hasResult, setHasResult] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [toast, setToast] = useState(null);

  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const hiddenCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const wsRef = useRef(null);
  const sendIntervalRef = useRef(null);
  const isEncodingRef = useRef(false);
  const frameTimestampsRef = useRef([]);
  const confidenceRef = useRef(confidence);
  const manualStopRef = useRef(false);

  function showToast(type, message, action = null) {
    setToast({ type, message, action });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 4500);
  }

  function clearOverlay() {
    const canvas = overlayCanvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function drawOverlay(detections, frameWidth, frameHeight) {
    const video = videoRef.current;
    const canvas = overlayCanvasRef.current;
    if (!video || !canvas || !frameWidth || !frameHeight) {
      return;
    }

    const displayW = video.clientWidth;
    const displayH = video.clientHeight;
    if (!displayW || !displayH) {
      return;
    }

    if (canvas.width !== displayW || canvas.height !== displayH) {
      canvas.width = displayW;
      canvas.height = displayH;
    }

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, displayW, displayH);

    const scaleX = displayW / frameWidth;
    const scaleY = displayH / frameHeight;
    const accentColor =
      getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() ||
      "#4f46e5";

    ctx.lineWidth = 2;
    ctx.font = '500 13px "Inter", system-ui, sans-serif';

    for (const det of detections || []) {
      const [x1, y1, x2, y2] = det.box;
      const sx = x1 * scaleX;
      const sy = y1 * scaleY;
      const sw = (x2 - x1) * scaleX;
      const sh = (y2 - y1) * scaleY;

      ctx.strokeStyle = accentColor;
      ctx.strokeRect(sx, sy, sw, sh);

      const labelText = `${det.label} ${Math.round(det.confidence * 100)}%`;
      const textWidth = ctx.measureText(labelText).width;
      const pillW = textWidth + 12;
      const pillH = 22;
      const pillY = Math.max(0, sy - pillH);

      ctx.fillStyle = accentColor;
      ctx.fillRect(sx, pillY, pillW, pillH);

      ctx.fillStyle = "#ffffff";
      ctx.fillText(labelText, sx + 6, pillY + 15);
    }
  }

  function closeSocket() {
    if (sendIntervalRef.current) {
      clearInterval(sendIntervalRef.current);
      sendIntervalRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      if (
        wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING
      ) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
    setWsStatus("disconnected");
  }

  function stopAll() {
    manualStopRef.current = true;
    closeSocket();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    clearOverlay();
    frameTimestampsRef.current = [];
    setFps(0);
    setLatencyMs(null);
    setLabelCounts({});
    setHasResult(false);
    setCameraState("idle");
  }

  function connectWebSocket() {
    const token = getToken();
    if (!token) {
      showToast("error", "Not authenticated. Please log in again.");
      return;
    }

    closeSocket();
    manualStopRef.current = false;
    setWsStatus("connecting");

    const baseHttp = import.meta.env.VITE_API_URL || API_BASE;
    const baseWs = baseHttp.replace(/^http/, "ws");
    const wsUrl = `${baseWs}/ws/webcam?token=${encodeURIComponent(token)}&conf=${confidenceRef.current}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsStatus("live");
      sendIntervalRef.current = setInterval(() => {
        const video = videoRef.current;
        if (
          !video ||
          video.readyState < 2 ||
          video.videoWidth === 0 ||
          ws.readyState !== WebSocket.OPEN ||
          isEncodingRef.current
        ) {
          return;
        }

        if (!hiddenCanvasRef.current) {
          hiddenCanvasRef.current = document.createElement("canvas");
        }
        const hiddenCanvas = hiddenCanvasRef.current;
        const targetWidth = 480;
        const targetHeight = Math.max(
          1,
          Math.round((video.videoHeight / video.videoWidth) * targetWidth)
        );
        hiddenCanvas.width = targetWidth;
        hiddenCanvas.height = targetHeight;

        const ctx = hiddenCanvas.getContext("2d");
        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

        isEncodingRef.current = true;
        hiddenCanvas.toBlob(
          (blob) => {
            isEncodingRef.current = false;
            if (blob && ws.readyState === WebSocket.OPEN) {
              ws.send(blob);
            }
          },
          "image/jpeg",
          0.6
        );
      }, 250);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        drawOverlay(data.detections, data.frame_width, data.frame_height);
        setLabelCounts(summarizeDetections(data.detections));
        setLatencyMs(data.inference_ms);
        setHasResult(true);

        const now = performance.now();
        frameTimestampsRef.current = [
          ...frameTimestampsRef.current.filter((t) => now - t < 2000),
          now,
        ];
        setFps(Number((frameTimestampsRef.current.length / 2).toFixed(1)));
      } catch {
        // Ignore malformed messages.
      }
    };

    ws.onerror = () => {
      showToast("error", "WebSocket connection error.");
    };

    ws.onclose = (event) => {
      if (sendIntervalRef.current) {
        clearInterval(sendIntervalRef.current);
        sendIntervalRef.current = null;
      }
      setWsStatus("disconnected");
      if (!manualStopRef.current && event.code === 1008) {
        showToast("error", "Session expired or invalid token. Please log in again.");
      } else if (!manualStopRef.current && streamRef.current) {
        showToast("error", "Live detection connection lost. Click Reconnect to resume.");
      }
    };
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("not_found");
      showToast("error", "Your browser does not support webcam access.");
      return;
    }

    stopAll();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState("active");
      connectWebSocket();
    } catch (err) {
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setCameraState("denied");
        showToast("error", "Camera permission was denied.");
      } else if (err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError") {
        setCameraState("not_found");
        showToast("error", "No camera found on this device.");
      } else {
        setCameraState("idle");
        showToast("error", err?.message || "Could not start the camera.");
      }
    }
  }

  function handleConfidenceChange(event) {
    const nextConf = Number(event.target.value);
    setConfidence(nextConf);
    confidenceRef.current = nextConf;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ conf: nextConf }));
    }
  }

  async function handleSaveSnapshot() {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      showToast("error", "Camera frame is not ready yet.");
      return;
    }

    setSavingSnapshot(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.92)
      );
      if (!blob) {
        throw new Error("Could not capture snapshot.");
      }

      const filename = formatSnapshotFilename();
      const body = new FormData();
      body.append("file", blob, filename);
      body.append("confidence", String(confidenceRef.current));

      const response = await apiFetch("/detect", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Could not save snapshot.");
      }

      showToast("success", "Saved to History", {
        label: "Open History",
        to: "/history",
      });
    } catch (err) {
      showToast("error", err?.message || "Could not save snapshot.");
    } finally {
      setSavingSnapshot(false);
    }
  }

  // Always stop camera tracks and close the WebSocket when leaving /live.
  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      closeSocket();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const totalObjects = Object.values(labelCounts).reduce((sum, n) => sum + n, 0);
  const statusBadgeVariant =
    wsStatus === "live" ? "success" : wsStatus === "connecting" ? "warning" : "neutral";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[var(--text-primary)]">
          Live webcam detection
        </h1>
        <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
          Stream frames from your camera to YOLOv8n in real time without saving anything to disk.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-8">
          <div className={cameraState === "active" ? "relative w-full overflow-hidden rounded-[8px] bg-slate-950" : "hidden"}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="block w-full rounded-[8px]"
            />
            <canvas
              ref={overlayCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full rounded-[8px]"
            />
          </div>

          {cameraState === "idle" && (
            <EmptyState
              icon={Video}
              title="Camera is off"
              description="Click Start camera to allow webcam access and begin live object detection."
              action={
                <Button variant="primary" onClick={startCamera}>
                  <Play size={15} />
                  Start camera
                </Button>
              }
            />
          )}

          {cameraState === "denied" && (
            <EmptyState
              icon={VideoOff}
              title="Camera permission denied"
              description="Allow camera access in your browser's address bar site settings, then click Retry."
              action={
                <Button variant="primary" onClick={startCamera}>
                  <RefreshCw size={15} />
                  Retry
                </Button>
              }
            />
          )}

          {cameraState === "not_found" && (
            <EmptyState
              icon={Camera}
              title="No camera found"
              description="Connect a webcam to this device and click Retry to scan again."
              action={
                <Button variant="primary" onClick={startCamera}>
                  <RefreshCw size={15} />
                  Retry
                </Button>
              }
            />
          )}
        </Card>

        <div className="space-y-6 lg:col-span-4">
          <Card className="space-y-5 p-6">
            <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
              Controls
            </h2>

            <div className="flex flex-wrap gap-2">
              {cameraState === "active" ? (
                <Button variant="danger" onClick={stopAll} className="flex-1">
                  <Square size={15} />
                  Stop camera
                </Button>
              ) : (
                <Button variant="primary" onClick={startCamera} className="flex-1">
                  <Play size={15} />
                  Start camera
                </Button>
              )}

              <Button
                variant="secondary"
                loading={savingSnapshot}
                disabled={
                  cameraState !== "active" ||
                  wsStatus !== "live" ||
                  !hasResult ||
                  savingSnapshot
                }
                onClick={handleSaveSnapshot}
              >
                <Camera size={15} />
                {savingSnapshot ? "Saving..." : "Save snapshot"}
              </Button>

              {cameraState === "active" && wsStatus === "disconnected" && (
                <Button variant="secondary" onClick={connectWebSocket}>
                  <RefreshCw size={15} />
                  Reconnect
                </Button>
              )}
            </div>

            <Slider
              label="Confidence threshold"
              value={confidence}
              displayValue={`${Math.round(confidence * 100)}%`}
              helperText="Adjusts live detection sensitivity immediately."
              onChange={handleConfidenceChange}
            />

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Badge variant={statusBadgeVariant}>{wsStatus}</Badge>
              <Badge variant="neutral">{fps.toFixed(1)} FPS</Badge>
              <Badge variant="neutral">
                {latencyMs !== null ? `${latencyMs} ms` : "— ms"}
              </Badge>
            </div>
          </Card>

          <Card className="space-y-4 p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Live summary
              </h2>
              <Badge variant="accent">
                {totalObjects} {totalObjects === 1 ? "object" : "objects"}
              </Badge>
            </div>

            <LabelChips
              labelCounts={labelCounts}
              emptyMessage={
                cameraState === "active"
                  ? "No objects detected in current frame."
                  : "Start the camera to see live object counts."
              }
            />
          </Card>
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
