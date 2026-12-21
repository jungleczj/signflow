export default function ProjectsLoading() {
  return (
    <main
      className="workspace-skeleton"
      aria-busy="true"
      aria-label="Loading project workspace"
    >
      <div className="skeleton-block skeleton-title" />
      <div className="skeleton-block skeleton-toolbar" />
      <div className="skeleton-block skeleton-content" />
    </main>
  );
}
