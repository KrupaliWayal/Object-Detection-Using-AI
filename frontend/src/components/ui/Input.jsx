export default function Input({
  label,
  error,
  rightElement,
  className = "",
  id,
  ...props
}) {
  return (
    <label htmlFor={id} className="grid gap-1.5 text-[14px] font-medium text-[var(--text-primary)]">
      {label && <span>{label}</span>}
      <div className="relative flex items-center">
        <input
          id={id}
          className={`w-full rounded-[8px] border bg-[var(--bg-surface)] px-3 py-2 text-[15px] font-normal text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 ${
            error
              ? "border-[var(--danger)]"
              : "border-[var(--border-strong)] hover:border-[var(--text-muted)]"
          } ${rightElement ? "pr-10" : ""} ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2 flex items-center">{rightElement}</div>
        )}
      </div>
      {error && <span className="text-[13px] font-normal text-[var(--danger)]">{error}</span>}
    </label>
  );
}
