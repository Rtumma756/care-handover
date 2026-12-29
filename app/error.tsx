"use client";
// Branded error recovery (Dec 28, 2026): reset() retries the segment.
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" tabIndex={-1} className="container py-5">
      <div className="card p-4 p-md-5 text-center mx-auto" style={{ maxWidth: 560 }} role="alert">
        <p className="mb-2"><span className="badge text-bg-warning">Beta Demo</span></p>
        <h1 className="h3 mb-3">Something went wrong</h1>
        <p className="text-muted mb-4">This screen hit an error. Synthetic demo data only — try again, or head back home.</p>
        <div className="d-flex flex-column flex-sm-row gap-2 justify-content-center">
          <button type="button" className="btn btn-primary" onClick={() => reset()}>Try again</button>
          <a href="/" className="btn btn-outline-secondary">Back to home</a>
        </div>
      </div>
    </main>
  );
}
