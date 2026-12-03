import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="shell page">
      <div className="eyebrow">404</div>
      <h1>Page not found</h1>
      <p className="page-lead">This address doesn’t match a CodeArena page.</p>
      <Link className="button primary" href="/">
        Back to home
      </Link>
    </main>
  );
}
