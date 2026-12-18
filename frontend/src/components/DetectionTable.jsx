export default function DetectionTable({ detections, emptyMessage }) {
  if (!detections || detections.length === 0) {
    return (
      <p className="py-6 text-center text-[14px] text-[var(--text-muted)]">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="max-h-72 overflow-y-auto rounded-[8px] border border-[var(--border-subtle)]">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)] text-[12px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          <tr>
            <th className="px-3 py-2.5">Label</th>
            <th className="px-3 py-2.5">Confidence</th>
            <th className="px-3 py-2.5">Box (px)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {detections.map((item, index) => {
            const pct = Math.round(item.confidence * 100);
            return (
              <tr
                key={item.id ?? `${item.label}-${index}`}
                className="transition-colors duration-150 hover:bg-[var(--bg-subtle)]/50"
              >
                <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                  {item.label}
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="tabular-nums text-[13px] text-[var(--text-secondary)]">
                      {pct}%
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2 font-mono text-[12px] text-[var(--text-muted)]">
                  {item.box.join(", ")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
