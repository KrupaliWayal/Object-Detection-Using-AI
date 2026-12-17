import { useState } from "react";

// The backend is the Python program. It listens on this address.
const API_URL = "http://127.0.0.1:8000/detect";

export default function App() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [confidence, setConfidence] = useState(0.25);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  function onFileChange(event) {
    const nextFile = event.target.files?.[0];
    if (!nextFile) {
      return;
    }
    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    setResult(null);
    setError("");
    setStatus("");
  }

  async function onDetect(event) {
    event.preventDefault();
    if (!file) {
      setError("Choose a photo first.");
      return;
    }

    setError("");
    setResult(null);
    setStatus("Looking for objects... the first photo can take a minute.");

    const body = new FormData();
    body.append("file", file);
    body.append("confidence", String(confidence));

    try {
      const response = await fetch(API_URL, { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setStatus("");
        setError(data.detail || "Detection failed.");
        return;
      }
      setResult(data);
      setStatus("");
    } catch {
      setStatus("");
      setError(
        "Could not reach the backend. In the other terminal, the Python server must still be running on port 8000."
      );
    }
  }

  const detections = result?.detections ?? [];

  return (
    <main className="page">
      <h1>Object detection</h1>
      <p className="intro">
        Upload a photo. The app draws a box around each object YOLOv8n recognizes,
        and lists those objects in a table.
      </p>

      <form className="panel" onSubmit={onDetect}>
        <label className="upload">
          Choose a photo
          <input type="file" accept="image/*" onChange={onFileChange} />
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
          {status ? "Detecting..." : "Detect objects"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}
      {status && <p className="status">{status}</p>}

      <section className="results">
        <div>
          <h2>Photo</h2>
          {result?.annotated_image ? (
            <img src={result.annotated_image} alt="Photo with detected objects" />
          ) : previewUrl ? (
            <img src={previewUrl} alt="Photo you selected" />
          ) : (
            <p className="empty">No photo yet.</p>
          )}
        </div>

        <div>
          <h2>Detections</h2>
          {result && detections.length === 0 && (
            <p className="empty">No objects at this confidence. Try moving the slider down.</p>
          )}
          {detections.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Confidence</th>
                  <th>Box (left, top, right, bottom)</th>
                </tr>
              </thead>
              <tbody>
                {detections.map((item, index) => (
                  <tr key={`${item.label}-${index}`}>
                    <td>{item.label}</td>
                    <td>{Math.round(item.confidence * 100)}%</td>
                    <td>{item.box.join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!result && <p className="empty">Results show up here after you click Detect objects.</p>}
        </div>
      </section>
    </main>
  );
}
