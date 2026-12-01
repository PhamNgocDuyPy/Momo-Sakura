import { Link, useInRouterContext } from "react-router-dom";

const CLASS =
  "inline-flex min-h-tap min-w-tap items-center justify-center rounded-full text-xl text-ink-muted hover:bg-slate-200";

/** Icon link back to the dashboard. Falls back to a plain anchor when rendered outside a router. */
export default function BackLink() {
  const inRouter = useInRouterContext();
  const content = <span aria-hidden="true">←</span>;
  return inRouter ? (
    <Link to="/" aria-label="Về trang tổng quan" className={CLASS}>
      {content}
    </Link>
  ) : (
    <a href="/" aria-label="Về trang tổng quan" className={CLASS}>
      {content}
    </a>
  );
}
