export function WantedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`pointer-events-none rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white ring-1 ring-white/20 backdrop-blur-sm ${className}`}
    >
      Wanted
    </span>
  );
}
