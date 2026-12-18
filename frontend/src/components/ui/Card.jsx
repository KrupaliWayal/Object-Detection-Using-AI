export default function Card({ children, className = "", ...props }) {
  return (
    <div
      className={`rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] transition-all duration-150 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
