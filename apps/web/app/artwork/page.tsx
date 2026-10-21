import Link from "next/link";

import { ApplicationShell } from "../application-shell";
import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";

export default async function ArtworkPage() {
  const session = await readServerWorkspaceSession();
  const member = session.access === "MEMBER";
  return (
    <ApplicationShell active="artwork" organizationName="SignFlow" organizationRole={member ? "member" : "read only"} breadcrumb={["Artwork"]} access={session.access} accountIdentity={session.account} signInNext="/artwork">
      <main className="product-page library-page">
        <header className="product-heading"><div><span className="product-kicker">Reusable assets</span><h1>Artwork</h1><p>Manage original files, vector versions, dimensions, tags, and project associations.</p></div><Link className="button primary" href={member ? "/projects" : "/login?next=%2Fartwork"}>{member ? "Upload artwork" : "Sign in to upload"}</Link></header>
        <section className="library-toolbar" aria-label="Artwork controls"><label className="library-search"><span aria-hidden="true">⌕</span><span className="sr-only">Search artwork</span><input type="search" placeholder="Search artwork, project, or tag…" /></label><label><span className="sr-only">Filter artwork type</span><select defaultValue="all"><option value="all">All file types</option><option>Vector</option><option>Raster</option></select></label><label><span className="sr-only">Filter project</span><select defaultValue="all"><option value="all">All projects</option></select></label><div className="segmented-control" aria-label="Artwork view"><button type="button" aria-pressed="true">Grid</button><button type="button" aria-pressed="false">List</button></div></section>
        <section className="library-surface" aria-label="Artwork library"><div className="library-empty"><div className="empty-illustration artwork-illustration"><span>◇</span><span>○</span><span>／</span></div><h2>{member ? "Your artwork library is empty" : "Sign in to view your artwork library"}</h2><p>{member ? "Upload a PNG, JPEG, PDF, SVG, or EPS. Original and generated vector versions stay separate and traceable." : "Tenant artwork is private. SignFlow never substitutes customer files with samples."}</p><Link className="button secondary" href={member ? "/projects" : "/login?next=%2Fartwork"}>{member ? "Choose a Project" : "Sign in"}</Link></div></section>
      </main>
    </ApplicationShell>
  );
}
