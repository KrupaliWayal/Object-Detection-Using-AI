import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api.js";
import DetectionTable from "../components/DetectionTable.jsx";
import LabelChips from "../components/LabelChips.jsx";

function formatDate(isoString) {
  return new Date(isoString).toLocaleString();
}

function formatJobSummary(job) {
  if (job.status === "processing") {
    return "Processing...";
  }
  if (job.status === "failed") {
    return "Failed";
  }
  return `${job.total_objects} ${job.total_objects === 1 ? "object" : "objects"}`;
}

export default function HistoryPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  async function loadHistory() {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/history");
      if (!response.ok) {
        throw new Error("Could not load history.");
      }
      const data = await response.json();
      setJobs(data);
    } catch {
      setError(
        "Could not reach the backend. Make sure the Python server is still running on port 8000."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    if (!selectedJob) {
      return;
    }
    function onKeyDown(event) {
      if (event.key === "Escape") {
        setSelectedJob(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedJob]);

  async function openJobDetail(jobId) {
    setDetailLoading(true);
    setError("");
    try {
      const response = await apiFetch(`/history/${jobId}`);
      if (!response.ok) {
        throw new Error("Could not load detection details.");
      }
      const data = await response.json();
      setSelectedJob(data);
    } catch {
      setError("Could not load the details for that saved detection.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDelete(event, job) {
    // Stop the card click from also opening the detail popup.
    event.stopPropagation();

    const confirmed = window.confirm(
      `Delete "${job.original_filename}" from history? This will also delete its saved files.`
    );
    if (!confirmed) {
      return;
    }

    try {
      const response = await apiFetch(`/history/${job.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Delete failed.");
      }
      setJobs((prev) => prev.filter((item) => item.id !== job.id));
      if (selectedJob?.id === job.id) {
        setSelectedJob(null);
      }
    } catch {
      setError("Could not delete that history item.");
    }
  }

  return (
    <>
      <h1>Detection history</h1>
      <p className="intro">
        Every photo and video you scan is saved here. Click any card to inspect the full
        result.
      </p>

      {error && <p className="error">{error}</p>}
      {loading && <p className="status">Loading saved detections...</p>}
      {detailLoading && <p className="status">Opening saved detection...</p>}

      {!loading && !error && jobs.length === 0 && (
        <div className="empty-state">
          <p>No detection history yet.</p>
          <p className="empty-subtext">
            Upload a photo or video on the Detect page and your saved results will appear here.
          </p>
          <Link className="primary-link" to="/detect">
            Go to Detect
          </Link>
        </div>
      )}

      {!loading && jobs.length > 0 && (
        <section className="history-grid">
          {jobs.map((job) => (
            <article
              key={job.id}
              className="history-card"
              onClick={() => openJobDetail(job.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openJobDetail(job.id);
                }
              }}
            >
              <div className="history-thumb-wrap">
                {job.thumbnail_url ? (
                  <img
                    className="history-thumb"
                    src={job.thumbnail_url}
                    alt={`Thumbnail for ${job.original_filename}`}
                  />
                ) : (
                  <div className="history-thumb history-thumb-placeholder">No preview</div>
                )}
                {job.type === "video" && <span className="video-badge">Video</span>}
              </div>

              <div className="history-card-body">
                <div className="history-filename" title={job.original_filename}>
                  {job.original_filename}
                </div>
                <div className="history-meta">{formatDate(job.created_at)}</div>
                <div className="history-footer">
                  <span
                    className={
                      job.status === "failed" ? "object-badge failed-badge" : "object-badge"
                    }
                  >
                    {formatJobSummary(job)}
                  </span>
                  <button
                    type="button"
                    className="delete-btn"
                    onClick={(event) => handleDelete(event, job)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {selectedJob && (
        <div className="modal-backdrop" onClick={() => setSelectedJob(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{selectedJob.original_filename}</h2>
                <p className="history-meta">
                  {selectedJob.type === "video" ? "Video" : "Image"} ·{" "}
                  {formatDate(selectedJob.created_at)} · Confidence{" "}
                  {Math.round(selectedJob.confidence * 100)}% · {formatJobSummary(selectedJob)}
                </p>
              </div>
              <button
                type="button"
                className="close-btn"
                onClick={() => setSelectedJob(null)}
              >
                Close
              </button>
            </div>

            {selectedJob.type === "video" ? (
              <div className="results">
                <div>
                  <h3>Annotated video</h3>
                  {selectedJob.status === "done" && selectedJob.output_video_url ? (
                    <video controls src={selectedJob.output_video_url} />
                  ) : selectedJob.status === "processing" ? (
                    <p className="empty">Video is still processing. Check back in a moment.</p>
                  ) : (
                    <p className="error">{selectedJob.error || "Video processing failed."}</p>
                  )}
                </div>
                <div>
                  <h3>Summary</h3>
                  {selectedJob.status === "done" ? (
                    <>
                      <p className="history-meta" style={{ marginBottom: "12px" }}>
                        Processed {selectedJob.total_frames} frames
                      </p>
                      <LabelChips
                        labelCounts={selectedJob.label_counts}
                        emptyMessage="No objects were detected in this video."
                      />
                    </>
                  ) : selectedJob.status === "processing" ? (
                    <p className="empty">Summary will appear once processing finishes.</p>
                  ) : (
                    <p className="empty">No summary available.</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="results">
                <div>
                  <h3>Annotated photo</h3>
                  <img
                    src={selectedJob.annotated_image_url}
                    alt={`Annotated ${selectedJob.original_filename}`}
                  />
                </div>
                <div>
                  <h3>Detections</h3>
                  <DetectionTable
                    detections={selectedJob.detections}
                    emptyMessage="No objects were detected in this photo."
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
