/** Grey placeholder block. The pulse is disabled for users who prefer reduced motion. */
export default function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" data-testid="skeleton" className={`rounded-btn bg-slate-200 motion-safe:animate-pulse ${className}`} />;
}
