export default function Loading() {
  return (
    <main
      className="workspace-skeleton"
      aria-busy="true"
      aria-label="Loading opportunities"
    >
      <div className="skeleton-block skeleton-title" />
      <div className="skeleton-block skeleton-toolbar" />
      <div className="skeleton-block skeleton-content" />
    </main>
  );
}
