"use client";

export default function ProjectsError({ reset }: Readonly<{ reset: () => void }>) {
  return (
    <main className="route-error" role="alert">
      <h1>Projects could not be opened</h1>
      <p>The page failed before project data could be shown.</p>
      <button className="button primary" type="button" onClick={reset}>Retry</button>
    </main>
  );
}
