import Link from "next/link";
import { buildSeed } from "../lib/seed";
import { DemoBanner } from "../components/common";

/**
 * Hero / landing page — the front door of Care Handover (W6 pattern:
 * sticky nav, hero + dual CTA, proof, 3-column features, how it works
 * in 3 steps, free note, closing CTA, minimal footer).
 *
 * The app itself lives at /app, one click away via "Launch app".
 * Nothing here touches the app's screens, data, seed or entry flow:
 * the figures below are computed from the same seed the app loads.
 */
export default function Hero() {
  const seed = buildSeed();
  const residents = seed.residents.length;
  const staff = seed.staff.length;
  const openTasks = seed.tasks.filter((t) => t.status !== "done").length;

  const steps = [
    {
      n: 1,
      img: "/steps/step1.jpg",
      title: "Start shift",
      text: "Pick your name and your shift. You're in.",
    },
    {
      n: 2,
      img: "/steps/step2.jpg",
      title: "Record",
      text: "Notes and tasks as the shift goes — type or speak.",
    },
    {
      n: 3,
      img: "/steps/step3.jpg",
      title: "Hand over",
      text: "One tap compiles it. The next shift reviews and acknowledges.",
    },
  ];

  const features = [
    { title: "Speak or type", text: "Voice notes and speak-to-text, right on the Record screen." },
    { title: "Dementia care", text: "Wandering, sundowning, confusion and more — flagged first, in plain words." },
    { title: "Tasks carry forward", text: "An open task is never lost between shifts. It follows the next caregiver." },
    { title: "One-tap handover", text: "Notes and open tasks compile into a summary the next shift can trust." },
    { title: "Incoming, acknowledged", text: "The next shift reviews, acknowledges, and accepts their tasks." },
    { title: "Supervisor view", text: "Pending handovers, overdue tasks and escalations, all in one place." },
  ];

  return (
    <div data-testid="hero-page">
      <header className="bg-white border-bottom sticky-top">
        <div className="container d-flex justify-content-between align-items-center py-2" style={{ maxWidth: 720 }}>
          <Link href="/" className="text-decoration-none text-dark">
            <strong>Care Handover</strong>
          </Link>
          <nav className="d-flex align-items-center gap-3" aria-label="Hero">
            <a href="#how-it-works" className="text-muted small text-decoration-none d-none d-sm-inline">
              How it works
            </a>
            <a href="#features" className="text-muted small text-decoration-none d-none d-sm-inline">
              Features
            </a>
            <Link href="/app" data-testid="hero-launch-app-nav" className="btn btn-sm btn-success">
              Launch app
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="container py-3" style={{ maxWidth: 720 }}>
        <DemoBanner />

        {/* Hero */}
        <section data-testid="hero" className="text-center py-4 hero-enter">
          <p className="mb-2">
            <span className="badge text-bg-success">Free demo · For care homes</span>
          </p>
          <h1 className="display-6 fw-bold mb-2">Handovers that don&rsquo;t lose a thing.</h1>
          <p className="lead text-muted mb-3">
            Digital shift handover for care homes — notes, tasks and handovers, in one place.
          </p>
          <div className="d-flex flex-column flex-sm-row gap-2 justify-content-center">
            <Link href="/app" data-testid="hero-launch-app" className="btn btn-success btn-lg">
              Launch app →
            </Link>
            <a href="#how-it-works" className="btn btn-outline-secondary btn-lg">
              See how it works
            </a>
          </div>
          <p className="text-muted small mt-3 mb-0">
            No account. No server. No cost. Demo data stays in your browser.
          </p>
        </section>

        {/* Proof — figures computed from the live seed, never hard-coded */}
        <section data-testid="hero-proof" className="card mb-4 hero-enter" style={{ animationDelay: "0.1s" }}>
          <div className="card-body">
            <div className="row text-center g-2">
              <div className="col-4">
                <div className="h4 fw-bold mb-0">{residents}</div>
                <div className="small text-muted">residents</div>
              </div>
              <div className="col-4">
                <div className="h4 fw-bold mb-0">{staff}</div>
                <div className="small text-muted">demo staff</div>
              </div>
              <div className="col-4">
                <div className="h4 fw-bold mb-0">{openTasks}</div>
                <div className="small text-muted">open tasks</div>
              </div>
            </div>
            <p className="text-muted small text-center mb-0 mt-2">
              Maple Grove demo · one unit · {residents} synthetic residents, Rooms 101–118
            </p>
          </div>
        </section>

        {/* How it works — 3 steps */}
        <section id="how-it-works" data-testid="hero-how-it-works" className="mb-4 hero-enter" style={{ animationDelay: "0.15s" }}>
          <h2 className="h4 fw-bold mb-1">How it works</h2>
          <p className="text-muted mb-3">Three steps, every shift.</p>
          <div className="row g-3">
            {steps.map((s) => (
              <div key={s.n} className="col-12 col-sm-4">
                <div className="card h-100 overflow-hidden">
                  <img src={s.img} alt="" className="card-img-top" style={{ height: 120, objectFit: "cover" }} />
                  <div className="card-body">
                    <span className="step-num">{s.n}</span>
                    <h3 className="h6 fw-bold mt-2 mb-1">{s.title}</h3>
                    <p className="small text-muted mb-0">{s.text}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Features — short cards, visuals over paragraphs */}
        <section id="features" data-testid="hero-features" className="mb-4 hero-enter" style={{ animationDelay: "0.2s" }}>
          <h2 className="h4 fw-bold mb-1">What it does</h2>
          <p className="text-muted mb-3">Built for the shift, not the office.</p>
          <div className="row g-3">
            {features.map((f) => (
              <div key={f.title} className="col-6">
                <div className="card h-100">
                  <div className="card-body p-3">
                    <h3 className="h6 fw-bold mb-1">{f.title}</h3>
                    <p className="small text-muted mb-0">{f.text}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Free note */}
        <section data-testid="hero-free" className="card mb-4 hero-enter" style={{ animationDelay: "0.25s" }}>
          <div className="card-body text-center">
            <h2 className="h5 fw-bold mb-1">Free — $0, always</h2>
            <p className="text-muted mb-0">
              No paywall, no billing, no paid service. Free hosting, browser
              storage, browser voice typing, rule-based summaries.
            </p>
          </div>
        </section>

        {/* Closing CTA */}
        <section data-testid="hero-closing-cta" className="text-center py-4 mb-2 hero-enter" style={{ animationDelay: "0.3s" }}>
          <h2 className="h4 fw-bold mb-2">Start your next shift the clear way.</h2>
          <p className="text-muted mb-3">Pick a caregiver, pick a shift, and go.</p>
          <Link href="/app" data-testid="hero-launch-app-closing" className="btn btn-success btn-lg">
            Launch app →
          </Link>
        </section>
      </main>

      <footer className="border-top py-3">
        <div className="container small text-muted text-center" style={{ maxWidth: 720 }}>
          Care Handover — demo with synthetic data only. Real resident information
          requires facility approval, a privacy/security review, and PHIPA
          arrangements before it may be entered.
        </div>
      </footer>
    </div>
  );
}
