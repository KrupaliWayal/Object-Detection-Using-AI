import { Badge } from "./ui";

export default function LabelChips({ labelCounts, emptyMessage = "No objects detected." }) {
  const entries = Object.entries(labelCounts || {});
  if (entries.length === 0) {
    return (
      <p className="text-[14px] text-[var(--text-muted)]">{emptyMessage}</p>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {entries.map(([label, count]) => (
        <Badge key={label} variant="neutral">
          <span className="font-medium text-[var(--text-primary)]">{label}</span>
          <span className="text-[var(--text-muted)]">x{count}</span>
        </Badge>
      ))}
    </div>
  );
}
