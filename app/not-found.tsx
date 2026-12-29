// Branded 404 (Dec 28, 2026): Next default loses Beta/synthetic labels.
export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="container py-5">
      <div className="card p-4 p-md-5 text-center mx-auto" style={{ maxWidth: 560 }}>
        <p className="mb-2"><span className="badge text-bg-warning">Beta Demo</span></p>
        <h1 className="h3 mb-3">That page isn&rsquo;t here</h1>
        <p className="text-muted mb-4">The link may be old or mistyped. Synthetic demo data only — nothing was lost.</p>
        <div className="d-flex flex-column flex-sm-row gap-2 justify-content-center">
          <a href="/app" className="btn btn-primary">Open Care Handover</a>
          <a href="/" className="btn btn-outline-secondary">Back to home</a>
        </div>
      </div>
    </main>
  );
}
