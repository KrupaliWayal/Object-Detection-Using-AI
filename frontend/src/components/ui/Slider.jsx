import Badge from "./Badge.jsx";

export default function Slider({
  label,
  value,
  displayValue,
  helperText,
  min = 0,
  max = 1,
  step = 0.01,
  onChange,
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-medium text-[var(--text-primary)]">{label}</span>
        <Badge variant="accent">{displayValue}</Badge>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
        className="w-full accent-[var(--accent)] cursor-pointer"
      />
      {helperText && (
        <span className="text-[13px] text-[var(--text-muted)]">{helperText}</span>
      )}
    </div>
  );
}
