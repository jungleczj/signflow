import Link from "next/link";

import { ApplicationShell } from "../application-shell";
import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";

export default async function DashboardPage() {
  const session = await readServerWorkspaceSession();
  const member = session.access === "MEMBER";

  return (
    <ApplicationShell active="dashboard" organizationName="SignFlow" organizationRole={member ? "member" : "read only"} breadcrumb={["Home"]} access={session.access} accountIdentity={session.account} signInNext="/dashboard">
      <main className="product-page dashboard-page">
        <header className="product-heading">
          <div><span className="product-kicker">Workspace overview</span><h1>Welcome back{session.account?.name ? `, ${session.account.name.split(" ")[0]}` : ""}</h1><p>Keep projects moving from opportunity to production handoff.</p></div>
          <Link className="button primary" href={member ? "/projects/new" : "/login?next=%2Fprojects%2Fnew"}>{member ? "New Project" : "Sign in to create"}</Link>
        </header>

        {!member ? <section className="review-banner" aria-label="Workspace access"><span className="review-banner-icon">↗</span><div><strong>Connect your workspace to see live operating metrics.</strong><p>The structure is fully interactive; no sample tenant records are substituted.</p></div><Link className="button secondary" href="/login?next=%2Fdashboard">Sign in</Link></section> : null}

        <section className="metric-grid" aria-label="Key performance indicators">
          {[['Total Projects','—','Live after workspace access'],['Mockups Generated','—','Accepted render versions'],['Revenue Generated','—','Executed agreements'],['Win Rate','—','Won projects / decided']].map(([label,value,detail], index) => <article className="metric-card" key={label}><span className={`metric-icon metric-icon-${index + 1}`} aria-hidden="true">{['□','✦','$','↗'][index]}</span><div><small>{label}</small><strong>{value}</strong><p>{detail}</p></div></article>)}
        </section>

        <section className="quick-actions" aria-labelledby="quick-actions-title"><div className="section-heading"><div><h2 id="quick-actions-title">Quick actions</h2><p>Start from the work you need to complete.</p></div></div><div className="quick-action-grid"><Link href={member ? "/projects/new" : "/login?next=%2Fprojects%2Fnew"}><span className="action-glyph">＋</span><span><strong>New Project</strong><small>Create manually or link an Opportunity later</small></span><b>→</b></Link><Link href="/projects"><span className="action-glyph">⌁</span><span><strong>Start Survey</strong><small>Open a project and capture site evidence</small></span><b>→</b></Link><Link href="/projects"><span className="action-glyph">✦</span><span><strong>Generate Mockup</strong><small>Continue from a measured storefront photo</small></span><b>→</b></Link></div></section>

        <div className="dashboard-columns"><section className="product-panel recent-projects"><div className="section-heading"><div><h2>Recent Projects</h2><p>Your latest active work.</p></div><Link href="/projects">View all</Link></div><EmptyPanel title="No live projects available" detail={member ? "Create your first Project to begin the delivery workflow." : "Sign in to load Projects from your workspace."} actionHref={member ? "/projects/new" : "/login?next=%2Fdashboard"} actionLabel={member ? "Create Project" : "Sign in"} /></section><section className="product-panel pipeline-panel"><div className="section-heading"><div><h2>Pipeline</h2><p>Projects by current milestone.</p></div></div><div className="pipeline-bar" aria-label="No pipeline data"><span /><span /><span /><span /></div>{['Needs survey','In progress','Proposal','Executed'].map((label) => <div className="pipeline-row" key={label}><span className="pipeline-dot" /><span>{label}</span><strong>0</strong></div>)}</section><section className="product-panel activity-panel"><div className="section-heading"><div><h2>Recent Activity</h2><p>Versioned project events.</p></div></div><EmptyPanel title="No recent activity" detail="Project events will appear here as your team works." /></section></div>
      </main>
    </ApplicationShell>
  );
}

function EmptyPanel({ title, detail, actionHref, actionLabel }: Readonly<{title:string;detail:string;actionHref?:string;actionLabel?:string}>) {
  return <div className="inline-empty" role="status"><span aria-hidden="true">◇</span><strong>{title}</strong><p>{detail}</p>{actionHref && actionLabel ? <Link href={actionHref}>{actionLabel} →</Link> : null}</div>;
}
