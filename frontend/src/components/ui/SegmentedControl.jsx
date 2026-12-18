export default function SegmentedControl({ options, value, onChange }) {
  return (
    <div
      role="group"
      className="inline-flex rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3.5 py-1.5 text-[14px] font-medium transition-all duration-150 cursor-pointer ${
              active
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {Icon && <Icon size={15} />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
