export default function Skeleton({ className = "" }) {
  return (
    <div
      className={`animate-pulse rounded-[8px] bg-[var(--bg-subtle)] ${className}`}
    />
  );
}
