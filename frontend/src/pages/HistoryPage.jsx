import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, History, Image as ImageIcon, Trash2, Video as VideoIcon } from "lucide-react";
import { apiFetch } from "../api.js";
import DetectionTable from "../components/DetectionTable.jsx";
import LabelChips from "../components/LabelChips.jsx";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Skeleton,
  Spinner,
  Toast,
} from "../components/ui";

function formatDate(isoString) {
  return new Date(isoString).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatJobSummary(job) {
  if (job.status === "processing") {
    return "Processing";
  }
  if (job.status === "failed") {
    return "Failed";
  }
  return `${job.total_objects} ${job.total_objects === 1 ? "object" : "objects"}`;
}

function summarizeDetections(detections) {
  const counts = {};
  for (const item of detections || []) {
    counts[item.label] = (counts[item.label] || 0) + 1;
  }
  return counts;
}

export default function HistoryPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [jobToDelete, setJobToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  function showToast(type, message) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3500);
  }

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
      showToast("error", "Could not load details for that item.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function confirmDelete() {
    if (!jobToDelete) {
      return;
    }
    setDeleting(true);
    try {
      const response = await apiFetch(`/history/${jobToDelete.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Delete failed.");
      }
      setJobs((prev) => prev.filter((item) => item.id !== jobToDelete.id));
      if (selectedJob?.id === jobToDelete.id) {
        setSelectedJob(null);
      }
      showToast("success", `Deleted "${jobToDelete.original_filename}".`);
      setJobToDelete(null);
    } catch {
      showToast("error", "Could not delete that history item.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[var(--text-primary)]">
              Detection history
            </h1>
            {!loading && (
              <Badge variant="neutral">
                {jobs.length} {jobs.length === 1 ? "item" : "items"}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
            Review past image and video detections or remove items you no longer need.
          </p>
        </div>

        {detailLoading && (
          <div className="flex items-center gap-2 text-[14px] text-[var(--text-secondary)]">
            <Spinner size={16} />
            <span>Opening item...</span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-[14px] text-[var(--danger)]">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="overflow-hidden">
              <Skeleton className="aspect-video w-full rounded-none" />
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <div className="flex justify-between pt-2">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!loading && !error && jobs.length === 0 && (
        <EmptyState
          icon={History}
          title="No detection history yet"
          description="Upload a photo or short video on the Detect page and your saved results will appear here."
          action={
            <Link to="/detect">
              <Button variant="primary">Go to Detect</Button>
            </Link>
          }
        />
      )}

      {!loading && jobs.length > 0 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {jobs.map((job) => (
            <Card
              key={job.id}
              onClick={() => openJobDetail(job.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openJobDetail(job.id);
                }
              }}
              className="group flex cursor-pointer flex-col overflow-hidden hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)]"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-[var(--bg-subtle)]">
                {job.thumbnail_url ? (
                  <img
                    src={job.thumbnail_url}
                    alt={`Thumbnail for ${job.original_filename}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[13px] text-[var(--text-muted)]">
                    No preview
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p
                      title={job.original_filename}
                      className="truncate text-[14px] font-semibold text-[var(--text-primary)]"
                    >
                      {job.original_filename}
                    </p>
                    <button
                      type="button"
                      aria-label={`Delete ${job.original_filename}`}
                      title="Delete"
                      onClick={(event) => {
                        event.stopPropagation();
                        setJobToDelete(job);
                      }}
                      className="shrink-0 rounded-[6px] p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                    {formatDate(job.created_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={job.type === "video" ? "accent" : "neutral"}>
                    {job.type === "video" ? <VideoIcon size={12} /> : <ImageIcon size={12} />}
                    {job.type === "video" ? "Video" : "Image"}
                  </Badge>
                  <Badge
                    variant={
                      job.status === "failed"
                        ? "danger"
                        : job.status === "processing"
                        ? "warning"
                        : "neutral"
                    }
                  >
                    {formatJobSummary(job)}
                  </Badge>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedJob)}
        onClose={() => setSelectedJob(null)}
        title={selectedJob?.original_filename}
        subtitle={
          selectedJob
            ? `${selectedJob.type === "video" ? "Video" : "Image"} · ${formatDate(
                selectedJob.created_at
              )} · Confidence ${Math.round(selectedJob.confidence * 100)}% · ${formatJobSummary(
                selectedJob
              )}`
            : ""
        }
      >
        {selectedJob && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              {selectedJob.type === "video" ? (
                selectedJob.status === "done" && selectedJob.output_video_url ? (
                  <video
                    controls
                    src={selectedJob.output_video_url}
                    className="w-full rounded-[8px] bg-slate-950"
                  />
                ) : selectedJob.status === "processing" ? (
                  <div className="flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-6 text-[14px] text-[var(--text-secondary)]">
                    <Spinner size={16} />
                    <span>Video is still processing. Check back in a moment.</span>
                  </div>
                ) : (
                  <div className="rounded-[8px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-4 text-[14px] text-[var(--danger)]">
                    {selectedJob.error || "Video processing failed."}
                  </div>
                )
              ) : (
                <img
                  src={selectedJob.annotated_image_url}
                  alt={`Annotated ${selectedJob.original_filename}`}
                  className="w-full rounded-[8px] bg-[var(--bg-subtle)] object-contain"
                />
              )}
            </div>

            <div className="space-y-4 lg:col-span-5">
              {selectedJob.type === "video" ? (
                selectedJob.status === "done" ? (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                        Summary
                      </h3>
                      <Badge variant="accent">{selectedJob.total_frames} frames</Badge>
                    </div>
                    <LabelChips
                      labelCounts={selectedJob.label_counts}
                      emptyMessage="No objects were detected in this video."
                    />
                  </>
                ) : (
                  <p className="text-[14px] text-[var(--text-muted)]">
                    {selectedJob.status === "processing"
                      ? "Summary will appear once processing finishes."
                      : "No summary available."}
                  </p>
                )
              ) : (
                <>
                  <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                    Detections
                  </h3>
                  <LabelChips
                    labelCounts={summarizeDetections(selectedJob.detections)}
                    emptyMessage="No objects were detected in this photo."
                  />
                  <DetectionTable
                    detections={selectedJob.detections}
                    emptyMessage="No objects were detected in this photo."
                  />
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(jobToDelete)}
        onClose={() => !deleting && setJobToDelete(null)}
        title="Delete detection?"
        maxWidth="max-w-md"
      >
        <p className="text-[14px] text-[var(--text-secondary)]">
          Are you sure you want to delete{" "}
          <span className="font-semibold text-[var(--text-primary)]">
            {jobToDelete?.original_filename}
          </span>
          ? This permanently removes the saved media files from storage.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="secondary"
            disabled={deleting}
            onClick={() => setJobToDelete(null)}
          >
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>
            {deleting ? "Deleting..." : "Delete"}
          </Button>
        </div>
      </Modal>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
