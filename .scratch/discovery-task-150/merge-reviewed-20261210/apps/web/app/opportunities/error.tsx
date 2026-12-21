"use client";

export default function ErrorPage({ reset }: Readonly<{ reset: () => void }>) {
  return (
    <main className="state-page">
      <span className="state-icon" aria-hidden="true">
        !
      </span>
      <h1>Opportunities couldn’t load</h1>
      <p>
        The request stopped safely. Try again or share the trace ID with
        support.
      </p>
      <code>trace_opp_load_failed</code>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
