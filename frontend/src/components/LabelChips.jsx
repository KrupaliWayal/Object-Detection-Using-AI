// Renders aggregated label counts (for example: person: 12, car: 5) as chips.
export default function LabelChips({ labelCounts, emptyMessage = "No objects detected." }) {
  const entries = Object.entries(labelCounts || {});
  if (entries.length === 0) {
    return <p className="empty">{emptyMessage}</p>;
  }

  return (
    <div className="chips">
      {entries.map(([label, count]) => (
        <span key={label} className="chip">
          <strong>{label}</strong>: {count}
        </span>
      ))}
    </div>
  );
}
