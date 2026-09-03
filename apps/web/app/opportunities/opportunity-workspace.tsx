"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import {
  filterAndSortOpportunities,
  opportunities,
  type OpportunityRecord,
} from "./opportunity-data";
import {
  opportunityUrl,
  readOpportunityUrlState,
  type OpportunityUrlState,
} from "./url-state";

export function OpportunityWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlState = readOpportunityUrlState(searchParams);
  const stateRef = useRef(urlState);
  const pendingUrlRef = useRef<string | null>(null);
  const [state, setState] = useState(urlState);
  useEffect(() => {
    const latestUrlState = readOpportunityUrlState(searchParams);
    const latestUrl = opportunityUrl(latestUrlState);
    if (pendingUrlRef.current && latestUrl !== pendingUrlRef.current) return;
    if (latestUrl === pendingUrlRef.current) pendingUrlRef.current = null;
    if (latestUrl !== opportunityUrl(stateRef.current)) {
      stateRef.current = latestUrlState;
      setState(latestUrlState);
    }
  }, [searchParams]);
  const results = useMemo(
    () =>
      filterAndSortOpportunities(opportunities, {
        query: state.query,
        bucket: state.bucket,
        sort: state.sort,
      }),
    [state.query, state.bucket, state.sort],
  );
  const selected = opportunities.find(({ id }) => id === state.selected);

  function update(patch: Partial<OpportunityUrlState>) {
    const next = { ...stateRef.current, ...patch };
    const nextUrl = opportunityUrl(next);
    stateRef.current = next;
    pendingUrlRef.current = nextUrl;
    setState(next);
    router.replace(nextUrl, { scroll: false });
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-column">
        <Topbar />
        <main className="opportunity-page" data-testid="opportunity-workspace">
          <header className="page-header">
            <div>
              <div className="eyebrow-row">
                <span className="eyebrow-dot" />
                Opportunity intelligence
              </div>
              <h1>Opportunities</h1>
              <p>Review nearby business signals before the window closes.</p>
            </div>
            <button className="button primary">Review next hot lead</button>
          </header>

          <section className="source-health" aria-label="Source health">
            <span className="status-dot" />
            <strong>4 sources healthy</strong>
            <span>Last checked 4 min ago</span>
            <span className="source-health-spacer" />
            <button className="text-button">Source details</button>
          </section>

          <div className="toolbar" aria-label="Opportunity controls">
            <label className="search-control">
              <SearchIcon />
              <span className="sr-only">Search opportunities</span>
              <input
                type="search"
                aria-label="Search opportunities"
                value={state.query}
                placeholder="Search business, address, signal…"
                onChange={(event) => update({ query: event.target.value })}
              />
            </label>
            <label className="select-control">
              <span className="sr-only">Filter by score</span>
              <select
                aria-label="Filter by score"
                value={state.bucket}
                onChange={(event) =>
                  update({
                    bucket: event.target.value as OpportunityUrlState["bucket"],
                  })
                }
              >
                <option value="ALL">All scores</option>
                <option value="HOT">Hot · 75+</option>
                <option value="REVIEW">Review · 55–74</option>
                <option value="NURTURE">Nurture · 35–54</option>
              </select>
            </label>
            <label className="select-control">
              <span className="sr-only">Sort opportunities</span>
              <select
                aria-label="Sort opportunities"
                value={state.sort}
                onChange={(event) =>
                  update({
                    sort: event.target.value as OpportunityUrlState["sort"],
                  })
                }
              >
                <option value="score-desc">Highest score</option>
                <option value="newest">Newest signal</option>
                <option value="distance">Nearest first</option>
              </select>
            </label>
            <div className="view-switcher" role="group" aria-label="View">
              <button
                aria-label="Map view"
                aria-pressed={state.view === "map"}
                onClick={() => update({ view: "map" })}
              >
                <MapIcon /> Map
              </button>
              <button
                aria-label="List view"
                aria-pressed={state.view === "list"}
                onClick={() => update({ view: "list" })}
              >
                <ListIcon /> List
              </button>
            </div>
          </div>

          <section
            className={`workspace-grid ${state.view === "list" ? "list-view" : ""}`}
          >
            <OpportunityList
              records={results}
              selectedId={selected?.id}
              onSelect={(id) => update({ selected: id })}
            />
            {state.view === "map" ? (
              <OpportunityMap
                records={results}
                selectedId={selected?.id}
                onSelect={(id) => update({ selected: id })}
              />
            ) : null}
            {selected ? (
              <OpportunityDetail
                record={selected}
                onClose={() => update({ selected: undefined })}
              />
            ) : null}
          </section>
        </main>
      </div>
      <MobileNav />
      <button className="feedback-pill">Feedback</button>
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="brand">
        <BrandMark />
        <span>signflow</span>
      </div>
      <button className="org-switcher">
        <span className="avatar">NS</span>
        <span>
          <strong>Northstar Signs</strong>
          <small>Austin</small>
        </span>
        <span>⌄</span>
      </button>
      <nav>
        <a href="#">
          <HomeIcon />
          Home
        </a>
        <Link className="active" href="/opportunities" aria-current="page">
          <SignalIcon />
          Opportunities <span className="nav-count">12</span>
        </Link>
        <a href="#">
          <FolderIcon />
          Projects
        </a>
        <a href="#">
          <ArtworkIcon />
          Artwork
        </a>
        <a href="#">
          <TemplateIcon />
          Templates
        </a>
      </nav>
      <div className="sidebar-bottom">
        <a href="#">
          <HelpIcon />
          Help center
        </a>
        <a href="#">
          <SettingsIcon />
          Settings
        </a>
        <div className="user-row">
          <span className="avatar dark">MC</span>
          <span>
            <strong>Maya Chen</strong>
            <small>Owner</small>
          </span>
          <button aria-label="User menu">•••</button>
        </div>
      </div>
    </aside>
  );
}

function Topbar() {
  return (
    <header className="topbar">
      <button className="icon-button" aria-label="Open navigation">
        <MenuIcon />
      </button>
      <div className="breadcrumb">
        <span>Northstar Signs</span>
        <span>/</span>
        <strong>Opportunities</strong>
      </div>
      <div className="topbar-actions">
        <button className="icon-button" aria-label="Search">
          <SearchIcon />
        </button>
        <button className="icon-button" aria-label="Notifications">
          <BellIcon />
          <span className="notification-dot" />
        </button>
      </div>
    </header>
  );
}

function OpportunityList({
  records,
  selectedId,
  onSelect,
}: Readonly<{
  records: readonly OpportunityRecord[];
  selectedId?: string;
  onSelect: (id: string) => void;
}>) {
  return (
    <section className="opportunity-list" aria-label="Opportunity results">
      <div className="list-heading">
        <span>
          <strong>{records.length} opportunities</strong>
          <small>Within 10 miles</small>
        </span>
        <button className="icon-button" aria-label="More list options">
          •••
        </button>
      </div>
      {records.length ? (
        <div className="list-scroll">
          {records.map((record) => (
            <button
              key={record.id}
              className={`opportunity-row ${selectedId === record.id ? "selected" : ""}`}
              aria-label={`${record.businessName} opportunity`}
              aria-pressed={selectedId === record.id}
              onClick={() => onSelect(record.id)}
            >
              <span className={`score-badge ${record.bucket.toLowerCase()}`}>
                <strong>{record.score}</strong>
                <small>{record.bucket}</small>
              </span>
              <span className="row-copy">
                <span className="row-title">
                  <strong>{record.businessName}</strong>
                  <span>{record.distance}</span>
                </span>
                <span className="row-address">{record.address}</span>
                <span className="row-meta">
                  <span className="signal-chip">{record.signal}</span>
                  <span>{record.signalDate}</span>
                  <span>
                    {record.sourceCount}{" "}
                    {record.sourceCount === 1 ? "source" : "sources"}
                  </span>
                </span>
              </span>
              <ChevronIcon />
            </button>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <SearchIcon />
          <h2>No matching opportunities</h2>
          <p>Clear a filter or search a different business name.</p>
        </div>
      )}
    </section>
  );
}

function OpportunityMap({
  records,
  selectedId,
  onSelect,
}: Readonly<{
  records: readonly OpportunityRecord[];
  selectedId?: string;
  onSelect: (id: string) => void;
}>) {
  return (
    <section className="map-panel" role="region" aria-label="Opportunity map">
      <div className="map-canvas" aria-hidden="true">
        <span className="river" />
        <span className="road road-one" />
        <span className="road road-two" />
        <span className="road road-three" />
        <span className="district downtown">DOWNTOWN</span>
        <span className="district zilker">ZILKER</span>
        <span className="district mueller">MUELLER</span>
      </div>
      <div className="map-tools">
        <button aria-label="Locate me">⌖</button>
        <button aria-label="Zoom in">+</button>
        <button aria-label="Zoom out">−</button>
      </div>
      {records.map((record) => (
        <button
          key={record.id}
          className={`map-pin ${record.bucket.toLowerCase()} ${selectedId === record.id ? "selected" : ""}`}
          style={{
            left: `${record.coordinates.x}%`,
            top: `${record.coordinates.y}%`,
          }}
          aria-label={`Select ${record.businessName}, score ${record.score}`}
          onClick={() => onSelect(record.id)}
        >
          {record.score}
        </button>
      ))}
      <div className="map-legend">
        <span>
          <i className="legend-dot hot" />
          Hot 75+
        </span>
        <span>
          <i className="legend-dot review" />
          Review 55–74
        </span>
        <span>
          <i className="legend-dot nurture" />
          Nurture
        </span>
      </div>
    </section>
  );
}

function OpportunityDetail({
  record,
  onClose,
}: Readonly<{ record: OpportunityRecord; onClose: () => void }>) {
  const [scoreOpen, setScoreOpen] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const evidenceDialog = useRef<HTMLDialogElement>(null);
  const evidenceTrigger = useRef<HTMLButtonElement>(null);
  const evidenceClose = useRef<HTMLButtonElement>(null);

  function openEvidence() {
    evidenceDialog.current?.showModal();
    requestAnimationFrame(() => evidenceClose.current?.focus());
  }

  return (
    <aside className="detail-panel" aria-label="Opportunity detail">
      <div className="detail-header">
        <div>
          <span className={`bucket-label ${record.bucket.toLowerCase()}`}>
            {record.bucket} · {record.score}
          </span>
          <h2>{record.businessName}</h2>
          <p>{record.address}</p>
        </div>
        <button
          className="icon-button"
          aria-label="Close opportunity detail"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="detail-scroll">
        <section className="detail-section signal-summary">
          <div className="section-title">
            <h3>Why now</h3>
            <span>{record.signalDate}</span>
          </div>
          <div className="timeline-item">
            <span className="timeline-icon">
              <SignalIcon />
            </span>
            <div>
              <strong>{record.signal}</strong>
              <p>
                A recent public record suggests a signage decision within the
                next 45 days.
              </p>
            </div>
          </div>
          <button
            ref={evidenceTrigger}
            className="button secondary full"
            onClick={openEvidence}
          >
            View source evidence <span>{record.sourceCount}</span>
          </button>
        </section>
        <section className="detail-section">
          <div className="section-title">
            <h3>Score</h3>
            <span>Deterministic</span>
          </div>
          <button
            className="score-summary"
            aria-label="Show score breakdown"
            aria-expanded={scoreOpen}
            onClick={() => setScoreOpen(!scoreOpen)}
          >
            <span className={`score-ring ${record.bucket.toLowerCase()}`}>
              <strong>{record.score}</strong>
              <small>/100</small>
            </span>
            <span>
              <strong>
                {record.bucket === "HOT" ? "High intent" : "Needs review"}
              </strong>
              <small>Policy phase1-v1</small>
            </span>
            <ChevronIcon />
          </button>
          {scoreOpen ? (
            <div className="score-breakdown">
              <strong>40 + 20 + 15 + 6 + 10 − 3 = 88</strong>
              <ScoreLine label="Intent" value={40} max={40} />
              <ScoreLine label="Timing" value={20} max={20} />
              <ScoreLine label="Business fit" value={15} max={20} />
              <ScoreLine label="Reachability" value={6} max={10} />
              <ScoreLine label="Corroboration" value={10} max={10} />
              <ScoreLine label="Penalties" value={-3} max={10} />
            </div>
          ) : null}
        </section>
        <section className="detail-section">
          <div className="section-title">
            <h3>Owner & next step</h3>
            <button className="text-button">Edit</button>
          </div>
          <div className="detail-pair">
            <span>Assigned to</span>
            <strong>{record.assignee ?? "Unassigned"}</strong>
          </div>
          <div className="detail-pair">
            <span>Next action</span>
            <strong>Review storefront evidence</strong>
          </div>
        </section>
        <section className="detail-section">
          <div className="section-title">
            <h3>Human review</h3>
            <span>Required</span>
          </div>
          <div className="review-actions">
            <button
              aria-label="Confirm opportunity"
              className="button primary"
              onClick={() => setAction("Confirm")}
            >
              Confirm
            </button>
            <button
              aria-label="Reject opportunity"
              className="button secondary"
              onClick={() => setAction("Reject")}
            >
              Reject
            </button>
            <button
              aria-label="Merge opportunity"
              className="button secondary"
              onClick={() => setAction("Merge")}
            >
              Merge
            </button>
            <button
              aria-label="Assign opportunity"
              className="button secondary"
              onClick={() => setAction("Assign")}
            >
              Assign
            </button>
            <button
              aria-label="Set next action"
              className="button secondary"
              onClick={() => setAction("Next action")}
            >
              Next action
            </button>
            <button
              aria-label="Suppress opportunity"
              className="button danger-ghost"
              onClick={() => setAction("Suppress")}
            >
              Suppress
            </button>
          </div>
          <p className="review-note">
            No project or customer contact is created until a person confirms
            this opportunity.
          </p>
        </section>
        {action ? (
          <section className="action-draft" aria-live="polite">
            <strong>{action} command</strong>
            <p>
              Review fields are ready. Submission stays disabled until the
              authenticated database adapter is connected.
            </p>
            <button className="text-button" onClick={() => setAction(null)}>
              Dismiss
            </button>
          </section>
        ) : null}
      </div>
      <dialog
        ref={evidenceDialog}
        aria-label="Source evidence"
        className="evidence-dialog"
        onClose={() => evidenceTrigger.current?.focus()}
        onCancel={(event) => {
          event.preventDefault();
          evidenceDialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            evidenceDialog.current?.close();
          }
        }}
      >
        <div className="dialog-header">
          <div>
            <span className="eyebrow-row">
              <span className="eyebrow-dot" />
              Immutable evidence
            </span>
            <h2>Source evidence</h2>
          </div>
          <button
            ref={evidenceClose}
            className="icon-button"
            aria-label="Close evidence"
            onClick={() => evidenceDialog.current?.close()}
          >
            ×
          </button>
        </div>
        <div className="evidence-list">
          {record.evidence.length ? (
            record.evidence.map((item) => (
              <article key={item.recordId} className="evidence-card">
                <div>
                  <strong>{item.source}</strong>
                  <span className="verified-badge">Verified</span>
                </div>
                <dl>
                  <div>
                    <dt>Record ID</dt>
                    <dd>{item.recordId}</dd>
                  </div>
                  <div>
                    <dt>Observed</dt>
                    <dd>{item.observedAt}</dd>
                  </div>
                  <div>
                    <dt>Raw hash</dt>
                    <dd>
                      <code>{item.rawHash}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>License</dt>
                    <dd>{item.license}</dd>
                  </div>
                </dl>
                <a href={item.url} target="_blank" rel="noreferrer">
                  Open public source ↗
                </a>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <h3>No evidence attached</h3>
              <p>
                This opportunity cannot be confirmed until provenance is
                complete.
              </p>
            </div>
          )}
        </div>
      </dialog>
    </aside>
  );
}

function ScoreLine({
  label,
  value,
  max,
}: Readonly<{ label: string; value: number; max: number }>) {
  const width = Math.min(100, (Math.abs(value) / max) * 100);
  return (
    <div className="score-line">
      <span>
        {label}
        <strong>{value > 0 ? `+${value}` : value}</strong>
      </span>
      <i>
        <b style={{ width: `${width}%` }} />
      </i>
    </div>
  );
}

function MobileNav() {
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <a href="#">
        <HomeIcon />
        <span>Home</span>
      </a>
      <Link className="active" href="/opportunities">
        <SignalIcon />
        <span>Opportunities</span>
      </Link>
      <a href="#">
        <FolderIcon />
        <span>Projects</span>
      </a>
      <a href="#">
        <MenuIcon />
        <span>More</span>
      </a>
    </nav>
  );
}

function BrandMark() {
  return (
    <svg viewBox="0 0 32 24" aria-hidden="true">
      <path d="M2 5.5A3.5 3.5 0 0 1 5.5 2H19l-4 7H2V5.5Z" />
      <path d="M10 15h11l5-9h4l-8.5 16H7a4 4 0 0 1-4-4v-1h7Z" />
    </svg>
  );
}
function Icon({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
function SearchIcon() {
  return (
    <Icon>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </Icon>
  );
}
function MapIcon() {
  return (
    <Icon>
      <path d="m3 6 5-3 8 3 5-3v15l-5 3-8-3-5 3Z" />
      <path d="M8 3v15M16 6v15" />
    </Icon>
  );
}
function ListIcon() {
  return (
    <Icon>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3 6h.01M3 12h.01M3 18h.01" />
    </Icon>
  );
}
function HomeIcon() {
  return (
    <Icon>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10h14V10M9 20v-6h6v6" />
    </Icon>
  );
}
function SignalIcon() {
  return (
    <Icon>
      <path d="M12 18h.01M8.5 14.5a5 5 0 0 1 7 0M5 11a10 10 0 0 1 14 0" />
    </Icon>
  );
}
function FolderIcon() {
  return (
    <Icon>
      <path d="M3 6h7l2 2h9v11H3Z" />
    </Icon>
  );
}
function ArtworkIcon() {
  return (
    <Icon>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-5-5L5 21" />
    </Icon>
  );
}
function TemplateIcon() {
  return (
    <Icon>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M8 3v18M8 9h13" />
    </Icon>
  );
}
function HelpIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 3.2 2.4c-.7.3-.7.8-.7 1.6M12 17h.01" />
    </Icon>
  );
}
function SettingsIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="3" />
      <path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A8 8 0 0 0 15 6l-.4-2.6h-4L10 6a8 8 0 0 0-1.5 1L6.1 6 4 9.5 6.1 11A7 7 0 0 0 6 12c0 .3 0 .7.1 1L4 14.5 6.1 18l2.4-1A8 8 0 0 0 10 18l.5 2.6h4L15 18a8 8 0 0 0 1.5-1l2.4 1 2.1-3.5-2.1-1.5c.1-.3.1-.7.1-1Z" />
    </Icon>
  );
}
function MenuIcon() {
  return (
    <Icon>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  );
}
function BellIcon() {
  return (
    <Icon>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </Icon>
  );
}
function ChevronIcon() {
  return (
    <Icon>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  );
}
