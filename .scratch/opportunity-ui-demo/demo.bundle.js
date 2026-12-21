'use strict';
(()=>{
const demoModules = Object.create(null);
demoModules["data.js"] = (()=>{
// OUR DESIGN: standalone, entirely fictional demo fixtures. No source records,
// real contacts, production imports, external calls, or persistent state.
const asOf = Date.UTC(2026, 11, 2);
const day = 24 * 60 * 60 * 1000;
const daysTo = (date) => Math.round((Date.parse(`${date}T00:00:00Z`) - asOf) / day);

const signalTypes = [
  'New opening',
  'Relocation',
  'Rebrand',
  'Storefront renovation',
];

const industries = [
  'Food & beverage',
  'Retail',
  'Health & wellness',
  'Personal services',
];

const markets = [
  {
    id: 'austin', name: 'Austin', state: 'Texas', code: 'TX',
    status: 'covered', label: 'Covered',
    description: 'Austin city area · illustrative demo coverage',
    center: [30.2672, -97.7431],
  },
  {
    id: 'seattle', name: 'Seattle', state: 'Washington', code: 'WA',
    status: 'partial', label: 'Partial coverage',
    description: 'Some neighborhoods only · illustrative demo state',
    center: [47.6062, -122.3321],
  },
  {
    id: 'sf', name: 'San Francisco', state: 'California', code: 'CA',
    status: 'delayed', label: 'Update delayed',
    description: 'Last demo update: Dec 1, 2026',
    center: [37.7749, -122.4194],
  },
  {
    id: 'miami', name: 'Miami', state: 'Florida', code: 'FL',
    status: 'unsupported', label: 'Not covered',
    description: 'This city is not available in this prototype',
    center: [25.7617, -80.1918],
  },
];

const fixtures = [
  {
    id: 'a1', business: 'Juniper & Rye', industry: 'Food & beverage',
    type: 'New opening', score: 92, lat: 30.2729, lng: -97.7488,
    address: '1208 Juniper Lane (fictional), Austin, TX',
    eventDate: '2026-11-27', openingDate: '2027-02-15',
    vendorStage: 'Early procurement', confidence: 'High',
    reason: 'A fictional opening announcement places storefront signage review before a February launch.',
    evidence: [
      { title: 'February opening plan', type: 'Demo business announcement', date: '2026-11-27', detail: 'Fictional owner announcement targets February 15 and lists exterior signage among planning items.' },
      { title: 'Storefront concept review', type: 'Demo planning note', date: '2026-11-29', detail: 'Illustrative planning note calls for reviewing the sign concept before finalizing the exterior scope.' },
    ],
    contact: { id: 'c1', name: 'Maya Bennett', role: 'Owner', company: 'Juniper & Rye', email: 'maya@juniperandrye.example.com', phone: '+1 (512) 555-0101', verified: true, kind: 'Decision-maker' },
    initialDraft: true,
  },
  {
    id: 'a2', business: 'Alder Coffee House', industry: 'Food & beverage',
    demoReplyCc: ['riley@aldercoffee.example.com'],
    type: 'Relocation', score: 89, lat: 30.2733, lng: -97.7482,
    address: '1224 Juniper Lane (fictional), Austin, TX',
    eventDate: '2026-11-28', openingDate: '2027-01-25',
    vendorStage: 'Early procurement', confidence: 'High',
    reason: 'A fictional relocation brief requests a storefront identity review ahead of a January move.',
    evidence: [
      { title: 'New location brief', type: 'Demo business announcement', date: '2026-11-28', detail: 'Fictional relocation plan targets January 25 and identifies storefront identity as a planning item.' },
      { title: 'Exterior review request', type: 'Demo planning note', date: '2026-11-30', detail: 'Illustrative owner note asks for exterior sign options; it does not identify a selected supplier.' },
    ],
    contact: { id: 'c2', name: 'Owen Brooks', role: 'Co-founder', company: 'Alder Coffee House', email: 'owen@aldercoffee.example.com', phone: '+1 (512) 555-0102', verified: true, kind: 'Decision-maker' },
    initialDraft: false,
  },
  {
    id: 'a3', business: 'Morrow Home Goods', industry: 'Retail',
    type: 'New opening', score: 86, lat: 30.2856, lng: -97.7371,
    address: '2240 Morrow Walk (fictional), Austin, TX',
    eventDate: '2026-11-25', openingDate: '2027-03-01',
    vendorStage: 'Early procurement', confidence: 'High',
    reason: 'A fictional shop launch plan includes facade lettering in its initial fit-out scope.',
    evidence: [
      { title: 'Spring shop opening', type: 'Demo business announcement', date: '2026-11-25', detail: 'Fictional retailer plans a March 1 opening for its first illustrative storefront.' },
      { title: 'Fit-out outline', type: 'Demo fit-out brief', date: '2026-11-27', detail: 'Illustrative fit-out scope includes facade lettering and a window identity review.' },
    ],
    contact: { id: 'c3', name: 'Leah Sutton', role: 'Founder', company: 'Morrow Home Goods', email: 'leah@morrowhome.example.com', phone: '+1 (512) 555-0103', verified: true, kind: 'Decision-maker' },
    initialDraft: false,
  },
  {
    id: 'a4', business: 'Goodwell Movement', industry: 'Health & wellness',
    type: 'New opening', score: 82, lat: 30.2609, lng: -97.7274,
    address: '860 Stillwater Row (fictional), Austin, TX',
    eventDate: '2026-11-30', openingDate: '2027-02-22',
    vendorStage: 'Early procurement', confidence: 'High',
    reason: 'A fictional studio fit-out brief includes exterior identification before its February opening.',
    evidence: [
      { title: 'Studio opening outline', type: 'Demo business announcement', date: '2026-11-30', detail: 'Fictional movement studio targets February 22 and is planning its storefront identity.' },
      { title: 'Exterior identification scope', type: 'Demo fit-out brief', date: '2026-12-01', detail: 'Illustrative fit-out brief lists exterior identification as an item for review with the owner.' },
    ],
    contact: { id: 'c4', name: 'Nina Ellis', role: 'Studio owner', company: 'Goodwell Movement', email: 'nina@goodwell.example.com', phone: '+1 (512) 555-0104', verified: true, kind: 'Decision-maker' },
    initialDraft: false,
  },
  {
    id: 'a5', business: 'Cedar & Thread', industry: 'Retail',
    type: 'Rebrand', score: 78, lat: 30.2931, lng: -97.7642,
    address: '318 Cedar Passage (fictional), Austin, TX',
    eventDate: '2026-11-26', openingDate: '2027-01-18',
    vendorStage: 'Early procurement', confidence: 'High',
    reason: 'A fictional brand update includes replacing the current storefront name in January.',
    evidence: [
      { title: 'New brand rollout', type: 'Demo brand announcement', date: '2026-11-26', detail: 'Fictional retailer plans a January 18 brand rollout; this date is a relaunch rather than a first opening.' },
      { title: 'Storefront name update', type: 'Demo planning note', date: '2026-11-28', detail: 'Illustrative owner note includes new storefront lettering in the brand rollout checklist.' },
    ],
    contact: { id: 'c5', name: 'Evan Mercer', role: 'Owner', company: 'Cedar & Thread', email: 'evan@cedarandthread.example.com', phone: '+1 (512) 555-0105', verified: true, kind: 'Decision-maker' },
    initialDraft: false,
  },
  {
    id: 'a6', business: 'Fieldwork Barber Studio', industry: 'Personal services',
    type: 'Relocation', score: 74, lat: 30.2478, lng: -97.7551,
    address: '527 Fieldwork Court (fictional), Austin, TX',
    eventDate: '2026-11-24', openingDate: '2027-02-08',
    vendorStage: 'Early procurement', confidence: 'Medium',
    reason: 'A fictional move announcement references a new street-facing shop and an exterior identity review.',
    evidence: [
      { title: 'Street-facing shop move', type: 'Demo business announcement', date: '2026-11-24', detail: 'Fictional barber studio plans to reopen at a new storefront on February 8.' },
      { title: 'Exterior identity review', type: 'Demo planning note', date: '2026-11-26', detail: 'Illustrative planning note requests an exterior identity review; dimensions and sign permissions remain unconfirmed.' },
    ],
    contact: { id: 'c6', name: 'Theo Lane', role: 'Owner', company: 'Fieldwork Barber Studio', email: 'theo@fieldworkbarber.example.com', phone: '+1 (512) 555-0106', verified: true, kind: 'Decision-maker' },
    initialDraft: false,
  },
  {
    id: 'a7', business: 'Marigold Table', industry: 'Food & beverage',
    type: 'Storefront renovation', score: 68, lat: 30.2794, lng: -97.7137,
    address: '930 Marigold Terrace (fictional), Austin, TX',
    eventDate: '2026-11-23', openingDate: '2027-03-15',
    vendorStage: 'Early procurement', confidence: 'Medium',
    reason: 'A fictional renovation outline includes a refreshed storefront identity with scope still being reviewed.',
    evidence: [
      { title: 'Storefront refresh outline', type: 'Demo renovation brief', date: '2026-11-23', detail: 'Fictional cafe plans a March 15 reopening after an illustrative storefront renovation.' },
      { title: 'Identity review item', type: 'Demo planning note', date: '2026-11-25', detail: 'Illustrative renovation checklist includes a storefront identity review; final sign scope is not confirmed.' },
    ],
    contact: { id: 'c7', name: 'Clara Reed', role: 'Project coordinator', company: 'Marigold Table', email: 'clara@marigoldtable.example.com', phone: '+1 (512) 555-0107', verified: true, kind: 'Introducer' },
    initialDraft: false,
  },
  {
    id: 'a8', business: 'Stillwater Skin Studio', industry: 'Health & wellness',
    type: 'New opening', score: 61, lat: 30.2546, lng: -97.7693,
    address: '416 Stillwater Row (fictional), Austin, TX',
    eventDate: '2026-11-29', openingDate: '2027-01-11',
    vendorStage: 'Supplier likely involved', confidence: 'Medium',
    reason: 'A fictional build-out update references a sign installer, so the purchasing window may already be advanced.',
    evidence: [
      { title: 'Studio build-out update', type: 'Demo fit-out brief', date: '2026-11-29', detail: 'Fictional studio targets January 11 and its illustrative build-out note references coordination with a sign installer.' },
    ],
    contact: { id: 'c8', name: 'Aria Nolan', role: 'Studio director', company: 'Stillwater Skin Studio', email: 'aria@stillwaterskin.example.com', phone: '+1 (512) 555-0108', verified: true, kind: 'Decision-maker' },
    initialDraft: false,
  },
  {
    id: 'a9', business: 'Petal & Paper Shop', industry: 'Retail',
    type: 'New opening', score: 51, lat: 30.2972, lng: -97.7226,
    address: '175 Petal Mews (fictional), Austin, TX',
    eventDate: '2026-11-21', openingDate: '2027-04-05',
    vendorStage: 'Needs more evidence', confidence: 'Medium',
    reason: 'A fictional opening teaser names a target month but does not confirm a sign scope or a contact route.',
    evidence: [
      { title: 'Spring opening teaser', type: 'Demo business announcement', date: '2026-11-21', detail: 'Fictional teaser mentions an April opening. April 5 is a demo planning assumption, not a confirmed opening date.' },
    ],
    contact: { id: 'c9', name: 'Mila Hart', role: 'Unconfirmed contact', company: 'Petal & Paper Shop', email: null, phone: '+1 (512) 555-0109', verified: false, kind: 'Unknown' },
    initialDraft: false,
  },
  {
    id: 'a10', business: 'Oakline Repair Studio', industry: 'Personal services',
    type: 'Relocation', score: 47, lat: 30.2429, lng: -97.7288,
    address: '204 Oakline Walk (fictional), Austin, TX',
    eventDate: '2026-11-20', openingDate: '2027-03-22',
    vendorStage: 'Needs more evidence', confidence: 'Medium',
    reason: 'A fictional move notice does not establish whether exterior signage will be part of the relocation.',
    evidence: [
      { title: 'Relocation notice', type: 'Demo business announcement', date: '2026-11-20', detail: 'Fictional repair studio targets March 22 at a new location; exterior sign requirements are not provided.' },
    ],
    contact: { id: 'c10', name: 'Jonah Vale', role: 'Unconfirmed contact', company: 'Oakline Repair Studio', email: null, phone: '+1 (512) 555-0110', verified: false, kind: 'Unknown' },
    initialDraft: false,
  },
  {
    id: 'a11', business: 'Solace Pilates Room', industry: 'Health & wellness',
    type: 'Rebrand', score: 43, lat: 30.2658, lng: -97.7771,
    address: '706 Solace Way (fictional), Austin, TX',
    eventDate: '2026-11-22', openingDate: '2027-01-08',
    vendorStage: 'Supplier likely involved', confidence: 'Medium',
    reason: 'A fictional brand rollout mentions sign fabrication in progress, reducing the apparent procurement window.',
    evidence: [
      { title: 'Brand rollout update', type: 'Demo brand announcement', date: '2026-11-22', detail: 'Fictional studio targets a January 8 brand relaunch and describes sign fabrication as already in progress.' },
    ],
    contact: { id: 'c11', name: 'Elise Rowan', role: 'Studio manager', company: 'Solace Pilates Room', email: 'elise@solacepilates.example.com', phone: '+1 (512) 555-0111', verified: true, kind: 'Introducer' },
    initialDraft: false,
  },
  {
    id: 'a12', business: 'Linden Lunch Counter', industry: 'Food & beverage',
    type: 'Storefront renovation', score: 36, lat: 30.2871, lng: -97.7039,
    address: '811 Linden Passage (fictional), Austin, TX',
    eventDate: '2026-11-19', openingDate: '2027-05-03',
    vendorStage: 'Needs more evidence', confidence: 'Medium',
    reason: 'A fictional refresh concept remains preliminary and does not identify a confirmed sign purchase.',
    evidence: [
      { title: 'Preliminary storefront concept', type: 'Demo renovation brief', date: '2026-11-19', detail: 'Fictional concept note discusses a possible spring refresh. May 3 is an illustrative planning date, not a confirmed reopening.' },
    ],
    contact: { id: 'c12', name: 'Caleb Wren', role: 'Unconfirmed contact', company: 'Linden Lunch Counter', email: null, phone: '+1 (512) 555-0112', verified: false, kind: 'Unknown' },
    initialDraft: false,
  },
];

const leads = fixtures.map((lead) => ({
  ...lead,
  city: 'Austin, TX',
  daysUntilOpening: daysTo(lead.openingDate),
}));

function makeDraft(lead, variant = 0) {
  const firstName = lead.contact?.name?.trim().split(/\s+/)[0] || 'there';
  const topic = ({'New opening':'upcoming opening','Relocation':'planned move','Rebrand':'brand refresh','Storefront renovation':'storefront refresh'})[lead.type] || 'storefront plans';
  if (variant % 2 !== 0) {
    return {
      subject: `A signage question for ${lead.business}`,
      body: `Hi ${firstName},\n\nI came across ${lead.business}’s ${topic} and wanted to introduce Northline Signs. We help local businesses plan exterior signs and window graphics.\n\nIf signage is still on your list, would a quick conversation about your location, design direction and timing be useful?\n\nAre you the right person to ask?\n\nThanks,\nAvery\nNorthline Signs`,
    };
  }
  return {
    subject: variant===2?`Following up on ${lead.business}’s storefront plans`:`${lead.business} — storefront signage planning`,
    body: `Hi ${firstName},\n\nI noticed ${lead.business}’s ${topic} and wanted to introduce myself. I’m Avery with Northline Signs. We help local businesses plan exterior signs and window graphics around their space and brand.\n\n${variant===2?'I understand a first review of signage options is coming up. If it would help, we could start with the location, any landlord requirements and your design direction.':'If you’re still exploring signage options, I’d be happy to learn about your location, available artwork and timing. We can start with a short conversation before getting into a scope or estimate.'}\n\nAre you the right person to speak with about signage for this location?\n\nBest,\nAvery\nNorthline Signs`,
  };
}

return {signalTypes,industries,markets,leads,makeDraft};
})();
demoModules["map.js"] = (()=>{
// Display-only Web Mercator basemap. Only visible viewport tiles are requested.
function createOpportunityMap(container, { leads, market, selectedId, onSelect, onDetails, onSearchArea, position, onViewportChange }) {
  const zoomStart = 14;
  let zoom = position?.zoom ?? zoomStart;
  let center = position?.center ? [...position.center] : [...market.center];
  let selected = selectedId;
  let currentLeads = leads;
  let expanded = position?.expanded ?? false;
  let drag = null;
  let moved = false;
  let dirtyArea = false;
  let stopped = false;
  const projected = (lat, lng, z) => {
    const scale = 256 * 2 ** z;
    const sine = Math.sin(lat * Math.PI / 180);
    return [(lng + 180) / 360 * scale, (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale];
  };
  const unproject = (x, y, z) => {
    const scale = 256 * 2 ** z;
    return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / scale))) * 180 / Math.PI, x / scale * 360 - 180];
  };
  container.innerHTML = `<div class="map-viewport" aria-label="Interactive opportunity map"><div class="map-stage"></div><div class="map-controls"><button class="icon-button zoom-in" aria-label="Zoom in">+</button><button class="icon-button zoom-out" aria-label="Zoom out">−</button><button class="icon-button recenter" aria-label="Reset map view">⌖</button></div><button class="button secondary search-area" hidden>Search this area</button><div class="map-popover" hidden></div><div class="basemap-error" hidden>Basemap unavailable. Demo opportunities are still available in the list.</div><div class="map-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors</div></div><div class="map-footer"><div class="map-legend"><span class="legend-dot small"></span><span class="legend-dot medium"></span><span class="legend-dot large"></span><span>Bigger dot = higher contact priority</span></div><span class="muted">Fictional opportunity locations</span></div>`;
  const viewport = container.querySelector('.map-viewport');
  const stage = container.querySelector('.map-stage');
  const popover = container.querySelector('.map-popover');
  const areaButton = container.querySelector('.search-area');
  const escape = value => String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
  let previousTiles = new Map();
  function render() {
    if (stopped) return;
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) return;
    const [cx, cy] = projected(...center, zoom);
    onViewportChange?.({center:[...center],zoom,expanded});
    const minX = Math.floor((cx - width / 2) / 256);
    const maxX = Math.floor((cx + width / 2) / 256);
    const minY = Math.floor((cy - height / 2) / 256);
    const maxY = Math.floor((cy + height / 2) / 256);
    stage.style.transform = '';
    const tileLayer = document.createElement('div');
    tileLayer.className = 'tile-layer';
    const nextTiles = new Map();
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
      if (y < 0 || y >= 2 ** zoom) continue;
      const tileX = (x % 2 ** zoom + 2 ** zoom) % 2 ** zoom;
      const key = `${zoom}/${tileX}/${y}`;
      const img = previousTiles.get(key) || new Image();
      img.className = 'map-tile'; img.alt = ''; img.draggable = false;
      img.style.left = `${x * 256 - cx + width / 2}px`; img.style.top = `${y * 256 - cy + height / 2}px`;
      if (!img.src) { img.src = `https://tile.openstreetmap.org/${key}.png`; img.addEventListener('error', () => { if (!stopped) container.querySelector('.basemap-error').hidden = false; }, { once:true }); }
      nextTiles.set(key, img); tileLayer.append(img);
    }
    previousTiles = nextTiles;
    stage.replaceChildren(tileLayer);
    const boundary = document.createElement('div'); boundary.className = 'coverage-boundary';
    const [west,north]=projected(market.center[0]+.017,market.center[1]-.023,zoom);
    const [east,south]=projected(market.center[0]-.017,market.center[1]+.023,zoom);
    boundary.style.cssText = `left:${west-cx+width/2}px;top:${north-cy+height/2}px;width:${east-west}px;height:${south-north}px`;
    boundary.setAttribute('aria-hidden', 'true');
    if (market.status === 'partial') stage.append(boundary);
    const points = currentLeads.map(lead => {
      const [x, y] = projected(lead.lat, lead.lng, zoom);
      return { lead, x:x - cx + width / 2, y:y - cy + height / 2 };
    });
    const used = new Set();
    for (const point of points) {
      if (used.has(point.lead.id)) continue;
      const neighbors = !expanded && zoom <= 14 ? points.filter(other => !used.has(other.lead.id) && Math.hypot(other.x - point.x, other.y - point.y) < 48) : [point];
      const group = neighbors.length > 1 ? neighbors : [point];
      group.forEach(item => used.add(item.lead.id));
      const button = document.createElement('button'); button.type = 'button';
      button.className = group.length > 1 ? 'map-marker cluster-marker' : `map-marker${point.lead.id === selected ? ' selected' : ''}`;
      const size = point.lead.score >= 75 ? 54 : point.lead.score >= 55 ? 40 : 28;
      button.style.cssText = `left:${point.x}px;top:${point.y}px;--marker-size:${group.length > 1 ? 48 : size}px`;
      if (group.length > 1) {
        button.setAttribute('aria-label', `Expand cluster of ${group.length} demo opportunities`);
        button.innerHTML = `<span class="marker-core"><span class="marker-count">${group.length}</span></span>`;
        button.addEventListener('click', event => { event.stopPropagation(); expanded = true; center = [point.lead.lat, point.lead.lng]; zoom = Math.min(15, zoom + 1); render(); });
      } else {
        button.setAttribute('aria-label', `${point.lead.business}, priority ${point.lead.score}`);
        button.innerHTML = `<span class="marker-core">${point.lead.score >= 55 ? point.lead.score : ''}</span>`;
        button.addEventListener('click', event => { event.stopPropagation(); if (!moved) { selected = point.lead.id; onSelect(point.lead.id); render(); } });
      }
      stage.append(button);
    }
    const lead = currentLeads.find(item => item.id === selected);
    if (lead) {
      popover.hidden = false;
      popover.innerHTML = `<div class="popover-top"><span class="badge">${escape(lead.type)}</span><button class="icon-button close-popover" aria-label="Close map summary">×</button></div><h3>${escape(lead.business)}</h3><p class="popover-meta">${escape(lead.address)}</p><p class="popover-reason">${escape(lead.reason)}</p><div class="popover-bottom"><span class="status-pill">${lead.score} · Contact priority</span><button class="small-button view-detail">View details →</button></div>`;
      popover.querySelector('.view-detail').onclick = () => onDetails(lead.id);
      popover.querySelector('.close-popover').onclick = () => { selected = null; onSelect(null); render(); };
    } else popover.hidden = true;
    areaButton.hidden = !dirtyArea;
  }
  function changeZoom(delta) { zoom = Math.max(11, Math.min(16, zoom + delta)); if (zoom > 13) expanded = true; render(); }
  container.querySelector('.zoom-in').onclick = () => changeZoom(1);
  container.querySelector('.zoom-out').onclick = () => { expanded = false; changeZoom(-1); };
  container.querySelector('.recenter').onclick = () => { center = [...market.center]; zoom = zoomStart; expanded = false; dirtyArea = false; render(); };
  areaButton.onclick = () => {
    const [cx, cy] = projected(...center, zoom); const w = viewport.clientWidth; const h = viewport.clientHeight;
    const ids = currentLeads.filter(lead => { const [x,y] = projected(lead.lat, lead.lng, zoom); return Math.abs(x-cx) <= w/2 && Math.abs(y-cy) <= h/2; }).map(lead => lead.id);
    dirtyArea = false; areaButton.hidden = true; onSearchArea(ids);
  };
  viewport.addEventListener('pointerdown', event => {
    if (event.target.closest('button,a,.map-popover')) return;
    drag = { x:event.clientX, y:event.clientY }; moved = false;
    viewport.setPointerCapture(event.pointerId); viewport.classList.add('is-dragging');
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX-drag.x; const dy = event.clientY-drag.y;
    if (Math.hypot(dx,dy)>4) moved = true;
    stage.style.transform = `translate(${dx}px,${dy}px)`;
  });
  viewport.addEventListener('pointerup', event => {
    if (!drag) return;
    const [cx,cy] = projected(...center,zoom);
    center = unproject(cx - (event.clientX-drag.x), cy - (event.clientY-drag.y), zoom);
    drag = null; viewport.classList.remove('is-dragging'); dirtyArea = moved; render();
    setTimeout(() => { moved = false; }, 0);
  });
  viewport.addEventListener('pointercancel', () => { drag=null; viewport.classList.remove('is-dragging'); render(); });
  const observer = new ResizeObserver(render); observer.observe(viewport);
  render();
  return {
    select(id) {
      selected=id;
      const target=currentLeads.find(lead=>lead.id===id);
      if(target) {
        const [x,y]=projected(target.lat,target.lng,zoom);
        const nearby=currentLeads.some(lead=>lead.id!==id&&Math.hypot(...projected(lead.lat,lead.lng,zoom).map((value,index)=>value-[x,y][index]))<48);
        if(nearby&&zoom<=14){expanded=true;zoom=15;center=[target.lat,target.lng];}
      }
      render();
    },
    update(items) { currentLeads=items; render(); },
    destroy() { stopped=true; observer.disconnect(); previousTiles.clear(); },
  };
}

return {createOpportunityMap};
})();
demoModules["mailbox.js"] = (()=>{
const companyMailbox = Object.freeze({
  organizationName: 'Northline Signs',
  senderName: 'Avery · Northline Signs',
  address: 'sales@northlinesigns.example.com',
  demo: true,
});

// Company-level demo identity and provider preference; refresh clears the choice.
let selectedProvider = '';
const instances = new WeakMap();
const providers = [
  ['google', 'Google Workspace', 'Business Gmail · OAuth'],
  ['microsoft', 'Microsoft 365', 'Outlook / Exchange Online · OAuth'],
  ['other', 'Other business email', 'Provider API or SMTP + inbound access'],
];
const explanations = {
  google: 'Sign in on Google’s official page → choose your business account → approve sending access. Reply monitoring needs separate read access. Your Workspace administrator may need to approve the app.',
  microsoft: 'Sign in on Microsoft’s official page → choose your work account → approve access. Your tenant administrator may need to approve the app. Shared mailboxes also require permission to send as that mailbox.',
  other: 'First check whether your provider offers OAuth or a sending API. Otherwise, use its approved SMTP settings and an app-specific credential; IMAP or another supported inbound connection is also needed to monitor replies. Compatibility depends on the provider.',
};

function createCompanyMailboxSettings() {
  const dialog = document.querySelector('#mailboxDialog');
  if (!dialog) throw new Error('Company mailbox settings require #mailboxDialog.');
  if (instances.has(dialog)) return instances.get(dialog);
  let opener = null;

  function render() {
    const focusedProvider = dialog.contains(document.activeElement) ? document.activeElement.dataset.provider : null;
    dialog.innerHTML = `<div class="dialog-header"><div><span class="section-label">Settings · Company-wide</span><h2 id="mailboxTitle">Company mailbox</h2></div><button type="button" class="icon-button" id="closeMailbox" aria-label="Close company mailbox settings">×</button></div>
      <p class="muted">This mailbox belongs to the Seller, ${companyMailbox.organizationName}. The same simulated sender is shared by all company conversations, across every contact and market.</p>
      <section class="company-mailbox-identity" aria-label="Read-only demo sender"><span class="section-label">Demo sender · Read-only</span><dl><div><dt>Seller</dt><dd>${companyMailbox.organizationName}</dd></div><div><dt>Sender name</dt><dd>${companyMailbox.senderName}</dd></div><div><dt>Company email</dt><dd>${companyMailbox.address}</dd></div><div><dt>Connection</dt><dd>Demo only · Not connected to a real mailbox</dd></div></dl></section>
      <p class="muted">Provider connection guide. Signing in to SignFlow does not authorize a mailbox. A custom company address may use Google, Microsoft, or another provider.</p>
      <div class="mailbox-provider-grid" role="group" aria-label="Preview provider authorization steps">${providers.map(([id, title, subtitle]) => `<button type="button" class="mailbox-provider ${selectedProvider === id ? 'active' : ''}" data-provider="${id}" aria-pressed="${selectedProvider === id}"><strong>${title}</strong><span>${subtitle}</span></button>`).join('')}</div>
      <div class="mailbox-note" role="status">${selectedProvider ? `Illustrative steps only · No sign-in starts here. ${explanations[selectedProvider]}` : 'Select a provider to preview its connection steps. This choice does not connect or change the demo sender.'}</div>
      <p class="muted">No real connection, authorization, or email sending occurs. No email address, password, or token is collected. Your provider selection stays in this demo’s memory until refresh.</p>`;
    if (focusedProvider) dialog.querySelector(`[data-provider="${focusedProvider}"]`)?.focus();
  }

  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !dialog.contains(button)) return;
    if (button.id === 'closeMailbox') { dialog.close(); return; }
    if (providers.some(([id]) => id === button.dataset.provider)) {
      selectedProvider = button.dataset.provider;
      render();
    }
  });
  dialog.addEventListener('close', () => {
    const target = opener?.isConnected ? opener : document.querySelector('[data-nav="Settings"]');
    target?.focus();
    opener = null;
  });

  const settings = {
    open() {
      if (!dialog.open) opener = document.activeElement;
      render();
      if (!dialog.open) dialog.showModal();
      dialog.querySelector('#closeMailbox').focus();
    },
  };
  instances.set(dialog, settings);
  return settings;
}

return {companyMailbox,createCompanyMailboxSettings};
})();
demoModules["email.js"] = (()=>{
const { companyMailbox } = demoModules["mailbox.js"];
// OUR DESIGN: in-memory demo email envelopes, never an email transport.
const addresses = value => [...new Map(String(value || '').split(/[,;]/).map(s => s.trim()).filter(Boolean).map(s => [s.toLowerCase(), s])).values()];
const own = address => address.toLowerCase() === companyMailbox.address.toLowerCase();
const replyChannel = draft => draft?.replyToMessage?.channel || draft?.channel || 'email';

function replyRecipients(c, mode = 'reply') {
  const incoming = c.messages.filter(m => m.direction === 'in').at(-1)?.envelope;
  const to = incoming?.replyTo || incoming?.from.address || c.lead.contact.email;
  const cc = mode === 'reply_all' && incoming
    ? addresses([...incoming.to, ...incoming.cc].filter(a => !own(a) && a.toLowerCase() !== to.toLowerCase()).join(', ')).join(', ')
    : '';
  return { to, cc, bcc: '', replyMode: mode };
}

function ensureEmailDraft(c, draft) {
  if (draft && typeof draft.to !== 'string') Object.assign(draft, replyRecipients(c));
  return draft;
}

function validateEmailDraft(c, draft) {
  ensureEmailDraft(c, draft);
  if(draft?.pendingMediaCount)return {ok:false,message:'Wait for the selected image to finish preparing.'};
  const to = addresses(draft?.to), cc = addresses(draft?.cc), bcc = addresses(draft?.bcc);
  if (!to.length) return { ok: false, message: 'Add at least one To address.' };
  if ([...to, ...cc, ...bcc].some(a => !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(a))) return { ok: false, message: 'Use email addresses separated by commas. Check To, Cc and Bcc.' };
  if ([...to, ...cc, ...bcc].some(own)) return { ok: false, message: 'The company sender cannot also be a recipient.' };
  if (!draft?.subject?.trim() || !draft?.body?.trim()) return { ok: false, message: 'Add a subject and a message before approving.' };
  return { ok: true, message: '', to, cc, bcc };
}

function messageEnvelope(c, direction, draft) {
  const outgoing = direction === 'out';
  ensureEmailDraft(c, draft);
  const envelope = outgoing
    ? { from: { name: companyMailbox.senderName, address: companyMailbox.address }, to: addresses(draft?.to || c.lead.contact.email), cc: addresses(draft?.cc), bcc: addresses(draft?.bcc) }
    : { from: { name: c.lead.contact.name, address: c.lead.contact.email }, to: [companyMailbox.address], cc: [...(c.lead.demoReplyCc || [])], bcc: [] };
  envelope.subject = draft?.subject || `Re: ${c.lead.business} — storefront signage planning`;
  // Sent history owns a snapshot; later draft edits never rewrite recipients.
  return Object.freeze({ ...envelope, from: Object.freeze(envelope.from), to: Object.freeze(envelope.to), cc: Object.freeze(envelope.cc), bcc: Object.freeze(envelope.bcc) });
}

return {replyChannel,replyRecipients,ensureEmailDraft,validateEmailDraft,messageEnvelope};
})();
demoModules["media.js"] = (()=>{
// Browser-memory media only. Attachment cards never represent uploaded files.
const imageUrl = './assets/email-storefront.svg';
const maxBytes = 8 * 1024 * 1024;
const maxItems = 10;
const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
let sequence = 0;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function ensureDraftMedia(d) {
  if (!Array.isArray(d.media)) d.media = [];
  return d.media;
}

function addDemoMedia(d, kind) {
  if (!['image', 'attachment'].includes(kind) || ensureDraftMedia(d).length >= maxItems) return null;
  const number = ++sequence;
  const item = kind === 'image'
    ? { id: `demo-media-${number}`, kind, name: `storefront-reference-${number}.svg`, caption: 'Fictional storefront reference · demo illustration', size: 'Local SVG', url: imageUrl }
    : { id: `demo-media-${number}`, kind, name: 'fictionalplanning.pdf', caption: 'Demo file card only · No PDF uploaded or available for download', size: 'No file uploaded' };
  ensureDraftMedia(d).push(item);
  return item;
}

function safeImageUrl(item) {
  const url = typeof item?.url === 'string' ? item.url : '';
  if (url === imageUrl) return url;
  return url.length <= Math.ceil(maxBytes / 3) * 4 + 40 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(url) ? url : '';
}

const addLocalMedia = async (d, file, kind) => {
  if (!['image', 'attachment'].includes(kind)) return { ok: false, message: 'Choose an image or attachment.' };
  if (!file || !Number.isSafeInteger(file.size) || file.size < 0) return { ok: false, message: 'Choose a local file first.' };
  if (file.size > maxBytes) return { ok: false, message: 'Choose a file no larger than 8 MB.' };
  if (ensureDraftMedia(d).length >= maxItems) return { ok: false, message: 'A draft can contain up to 10 images and attachments.' };
  const type = String(file.type || '').toLowerCase();
  if (kind === 'image' && !imageTypes.includes(type)) return { ok: false, message: 'Choose a PNG, JPEG, WEBP, or GIF image.' };
  let url;
  if (kind === 'image') {
    try {
      url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reader.onabort = () => reject(new Error('Local file read failed.'));
        reader.readAsDataURL(file);
      });
    } catch {
      return { ok: false, message: 'Could not read this image locally. Choose it again or try another file.' };
    }
    if (!safeImageUrl({ url })) return { ok: false, message: 'This local image could not be previewed safely.' };
  }
  // A second selection or draft edit may happen while FileReader is working.
  if (ensureDraftMedia(d).length >= maxItems) return { ok: false, message: 'A draft can contain up to 10 images and attachments.' };
  const size = file.size < 1024 ? `${file.size} B` : file.size < 1024 * 1024 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
  const item = { id: `local-media-${++sequence}`, kind, name: String(file.name || (kind === 'image' ? 'Local image' : 'Local attachment')), caption: kind === 'image' ? 'Browser-only image · Not uploaded' : 'Browser-only file metadata · Not uploaded; no download available', type: type || 'application/octet-stream', size, bytes: file.size, local: true, ...(url ? { url } : {}) };
  d.media.push(item);
  return { ok: true, message: kind === 'image' ? 'Image added in this browser only. Nothing uploaded.' : 'File metadata added in this browser only. Nothing uploaded.', item };
};

function imageCard(item, editable) {
  const url = safeImageUrl(item);
  return `<figure class="media-image">${url ? `<img src="${esc(url)}" alt="${esc(item.caption || item.name || 'Image preview')}" width="640" height="360">` : '<span class="media-empty">Image preview unavailable.</span>'}<figcaption class="media-image-fields">${editable
    ? `<label>Image filename<input data-media-name="${esc(item.id)}" value="${esc(item.name)}" autocomplete="off"></label><label>Caption<input data-media-caption="${esc(item.id)}" value="${esc(item.caption)}" autocomplete="off"></label><small>${esc(item.size)}</small><button type="button" class="small-button" data-media-remove="${esc(item.id)}" aria-label="Remove image ${esc(item.name)}">Remove</button>`
    : `<strong>${esc(item.name)}</strong>${item.caption ? `<span>${esc(item.caption)}</span>` : ''}<small>${esc(item.size)} · ${item.local ? 'Browser only · Not uploaded' : 'Demo illustration'}</small>`}</figcaption></figure>`;
}

function attachmentCard(item, editable) {
  return `<div class="media-file"><span class="media-file-icon" aria-hidden="true">${item.type === 'application/pdf' || !item.local ? 'PDF' : 'FILE'}</span><div class="media-file-fields">${editable
    ? `<label>Attachment filename<input data-media-name="${esc(item.id)}" value="${esc(item.name)}" autocomplete="off"></label>`
    : `<strong>${esc(item.name)}</strong>`}<small>${esc(item.size)}${item.type ? ` · ${esc(item.type)}` : ''}</small><span>${esc(item.caption || 'Demo file card only · No file available for download')}</span></div>${editable ? `<button type="button" class="small-button" data-media-remove="${esc(item.id)}" aria-label="Remove attachment ${esc(item.name)}">Remove</button>` : ''}</div>`;
}

function renderDraftMedia(d) {
  const items = ensureDraftMedia(d);
  const images = items.filter(item => item.kind === 'image');
  const attachments = items.filter(item => item.kind === 'attachment');
  const disabled = items.length >= maxItems ? 'disabled' : '';
  return `<section class="draft-media" aria-label="Images and attachments"><div class="inline-image-area"><div class="media-area-heading"><strong>Inline images</strong><button type="button" class="small-button" id="addImage" ${disabled}>Add image</button><button type="button" class="text-button" id="addDemoImage" ${disabled}>Add demo image</button></div><input id="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Choose a local image" hidden ${disabled}>${images.length ? images.map(item => imageCard(item, true)).join('') : '<p class="media-empty">Inline image previews will appear here.</p>'}</div><div class="attachment-area"><div class="media-area-heading"><strong>Attachments</strong><button type="button" class="small-button" id="attachFile" ${disabled}>Attach file</button><button type="button" class="text-button" id="addDemoAttachment" ${disabled}>Add demo attachment</button></div><input id="attachmentFile" type="file" aria-label="Choose a local attachment" hidden ${disabled}>${attachments.length ? attachments.map(item => attachmentCard(item, true)).join('') : '<p class="media-empty">Attachment cards will appear here.</p>'}</div><small class="muted">Browser only · No upload · Up to 8 MB each, 10 items per draft.</small></section>`;
}

function renderMessageMedia(m) {
  const items = Array.isArray(m.media) ? m.media : [];
  const images = items.filter(item => item.kind === 'image');
  const attachments = items.filter(item => item.kind === 'attachment');
  if (!images.length && !attachments.length) return '';
  return `<section class="history-media" aria-label="Message images and attachments">${images.length ? `<div class="inline-image-area">${images.map(item => imageCard(item, false)).join('')}</div>` : ''}${attachments.length ? `<div class="attachment-area">${attachments.map(item => attachmentCard(item, false)).join('')}</div>` : ''}</section>`;
}

function snapshotMedia(d) {
  return Object.freeze(ensureDraftMedia(d).map(item => Object.freeze({ ...item })));
}

function seedMessageMedia(c, direction) {
  if (c.id !== 'a2' || direction !== 'in' || c.messages.filter(item => item.direction === 'in').length) return [];
  return [
    { id: `${c.marketKey}:a2:storefront-image`, kind: 'image', name: 'storefront-reference.svg', caption: 'Fictional storefront reference · demo illustration', size: 'Local SVG', url: imageUrl },
    { id: `${c.marketKey}:a2:planning-file`, kind: 'attachment', name: 'fictionalplanning.pdf', caption: 'Demo file card only · No PDF uploaded or available for download', size: 'No file uploaded' },
  ];
}

return {ensureDraftMedia,addDemoMedia,safeImageUrl,addLocalMedia,renderDraftMedia,renderMessageMedia,snapshotMedia,seedMessageMedia};
})();
demoModules["recipients.js"] = (()=>{
// Fictional draft-only recipient tokens. No address lookup or network calls.
const fields=['to','cc','bcc'];
const ids={to:'assistantTo',cc:'assistantCc',bcc:'assistantBcc'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const recipientAddresses=value=>[...new Map(String(value||'').split(/[,;]/).map(a=>a.trim()).filter(Boolean).map(a=>[a.toLowerCase(),a])).values()];
function state(d){d.recipientInputs||={};return d;}
function flushRecipientInputs(d){
  state(d);
  for(const key of fields){
    const text=d.recipientInputs[key]||'';
    if(!text.trim()&&d.recipientEditing?.field!==key)continue;
    const list=recipientAddresses(d[key]),editing=d.recipientEditing;
    if(editing?.field===key){const index=list.findIndex(a=>a.toLowerCase()===editing.address.toLowerCase());if(index>=0)list.splice(index,1);d.recipientEditing=null;}
    const others=fields.filter(f=>f!==key).flatMap(f=>recipientAddresses(d[f])).map(a=>a.toLowerCase());
    d[key]=recipientAddresses([...list,...recipientAddresses(text).filter(a=>!others.includes(a.toLowerCase()))].join(', ')).join(', ');
    d.recipientInputs[key]='';
  }
}
function renderRecipientField(d,key){
  state(d);const id=ids[key],label=key==='bcc'?'Bcc · Hidden from other recipients':key==='cc'?'Cc':'To';
  return `<div class="email-recipient-field" ${key==='to'?'':`id="${key}Field" ${d[key+'Visible']||d[key]||d.recipientInputs[key]?'':'hidden'}`}><label for="${id}">${label}</label><div class="recipient-token-box" data-recipient-zone="${key}" aria-label="${key.toUpperCase()} recipients"><div class="recipient-chips">${recipientAddresses(d[key]).map(address=>`<span class="recipient-chip" draggable="true" data-recipient-address="${esc(address)}" data-recipient-field="${key}"><span class="recipient-drag-handle" aria-hidden="true">⋮⋮</span><button type="button" class="recipient-address" data-recipient-edit="${esc(address)}" title="Edit ${esc(address)}">${esc(address)}</button><select class="recipient-move" aria-label="Move ${esc(address)}"><option value="to" ${key==='to'?'selected':''}>To</option><option value="cc" ${key==='cc'?'selected':''}>Cc</option><option value="bcc" ${key==='bcc'?'selected':''}>Bcc</option></select><button type="button" class="recipient-remove" data-recipient-remove="${esc(address)}" aria-label="Remove ${esc(address)}">×</button></span>`).join('')}</div><input id="${id}" data-recipient-input="${key}" value="${esc(d.recipientInputs[key]||'')}" placeholder="${d.recipientEditing?.field===key?'Edit email address…':'Add email…'}" autocomplete="off" spellcheck="false" aria-describedby="recipientHint recipientError"></div></div>`;
}
function bindRecipientEditor(dialog,{getDraft,onChange,notify}){
  let dragging=null;
  function change(d,paint=true,focusId=''){d.edited=true;d.recipientEdited=true;d.reviewed=false;d.editing=true;d.replyMode='custom';onChange({paint,focusId});}
  function move(d,source,address,target){
    flushRecipientInputs(d);if(!fields.includes(source)||!fields.includes(target)||source===target)return;
    const list=recipientAddresses(d[source]);if(!list.some(a=>a.toLowerCase()===address.toLowerCase()))return;
    d[source]=list.filter(a=>a.toLowerCase()!==address.toLowerCase()).join(', ');
    d[target]=recipientAddresses([...recipientAddresses(d[target]),address].join(', ')).join(', ');d[target+'Visible']=true;
    change(d,true,ids[target]);notify(`Moved ${address} to ${target.toUpperCase()}. Review before sending.`);
  }
  dialog.addEventListener('input',event=>{const key=event.target.dataset.recipientInput;if(!fields.includes(key))return;const d=getDraft();if(!d)return;state(d);d.recipientInputs[key]=event.target.value;change(d,false);});
  dialog.addEventListener('keydown',event=>{const key=event.target.dataset.recipientInput;if(!fields.includes(key)||!['Enter','Tab',',',';'].includes(event.key))return;const d=getDraft();if(!d||!d.recipientInputs?.[key]?.trim())return;if(event.key!=='Tab')event.preventDefault();flushRecipientInputs(d);change(d,true,ids[key]);});
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('[data-recipient-edit],[data-recipient-remove]');if(!button)return;
    const d=getDraft(),chip=button.closest('.recipient-chip');if(!d||!chip)return;const key=chip.dataset.recipientField;
    flushRecipientInputs(d);
    if(button.dataset.recipientEdit){d.recipientInputs[key]=button.dataset.recipientEdit;d.recipientEditing={field:key,address:button.dataset.recipientEdit};}
    else d[key]=recipientAddresses(d[key]).filter(a=>a.toLowerCase()!==button.dataset.recipientRemove.toLowerCase()).join(', ');
    change(d,true,ids[key]);
  });
  dialog.addEventListener('change',event=>{if(!event.target.matches('.recipient-move'))return;const chip=event.target.closest('.recipient-chip'),d=getDraft();if(d)move(d,chip.dataset.recipientField,chip.dataset.recipientAddress,event.target.value);});
  dialog.addEventListener('dragstart',event=>{const chip=event.target.closest('.recipient-chip'),d=getDraft();if(!chip||!d)return;dragging={draft:d,field:chip.dataset.recipientField,address:chip.dataset.recipientAddress};event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',dragging.address);chip.classList.add('is-dragging');});
  dialog.addEventListener('dragover',event=>{const zone=event.target.closest('[data-recipient-zone]');if(!zone||dragging?.draft!==getDraft())return;event.preventDefault();event.dataTransfer.dropEffect='move';zone.classList.add('drag-over');});
  dialog.addEventListener('dragleave',event=>{const zone=event.target.closest('[data-recipient-zone]');if(zone&&!zone.contains(event.relatedTarget))zone.classList.remove('drag-over');});
  dialog.addEventListener('drop',event=>{const zone=event.target.closest('[data-recipient-zone]'),d=getDraft();if(!zone||dragging?.draft!==d)return;event.preventDefault();const item=dragging;dragging=null;move(d,item.field,item.address,zone.dataset.recipientZone);});
  dialog.addEventListener('dragend',()=>{dragging=null;dialog.querySelectorAll('.drag-over,.is-dragging').forEach(el=>el.classList.remove('drag-over','is-dragging'));});
}

return {recipientAddresses,flushRecipientInputs,renderRecipientField,bindRecipientEditor};
})();
demoModules["handoff.js"] = (()=>{
const { replyChannel } = demoModules["email.js"];
// Execution ownership is internal metadata. Customer-facing message content and
// the pending action's identity, schedule, and envelope are never rewritten.
function takeOverConversation(c) {
  if (c.status === 'stopped') return { ok: false, message: 'A closed conversation cannot be taken over or reactivated.' };
  if (c.control === 'human') return { ok: true, message: 'You already control this conversation.' };
  c.control = 'human';
  c.handoffAcknowledged = true;
  c._pausedBeforeTakeover = c.status === 'paused';
  if (c._pausedBeforeTakeover) {
    c.status = c._pausedStatus || 'awaiting_reply';
    c._pausedStatus = null;
  }
  const draft = c.nextAction?.draft;
  if (draft) { draft.manual = true; draft.editing = true; draft.reviewed = false; }
  return { ok: true, message: 'You control this conversation. AI follow-ups are held while you handle it.' };
}

function returnConversationToAI(c) {
  if (c.status === 'stopped') return { ok: false, message: 'A closed conversation cannot return to AI or reactivate.' };
  const channel=c.nextAction?.draft?replyChannel(c.nextAction.draft):c.activeChannel||'email';
  if(channel==='whatsapp')return {ok:false,message:'WhatsApp automation is not connected in this demo. Quote an email message to return email follow-ups to AI.'};
  c.activeChannel=channel;
  c.control = 'ai';
  if (c._pausedBeforeTakeover && c.status !== 'paused') {
    c._pausedStatus = c.status;
    c.status = 'paused';
  }
  c._pausedBeforeTakeover = false;
  c.handoffAcknowledged = false;
  return { ok: true, message: c.status === 'paused' ? 'Returned to AI with the previous pause preserved. Draft approval is unchanged.' : 'Returned to AI. Any draft still being edited remains held for review.' };
}

return {takeOverConversation,returnConversationToAI};
})();
demoModules["conversations.js"] = (()=>{
const { ensureEmailDraft, validateEmailDraft, messageEnvelope, replyChannel } = demoModules["email.js"];
const { ensureDraftMedia, snapshotMedia, seedMessageMedia } = demoModules["media.js"];
// OUR DESIGN: fictional, deterministic conversation simulator. No AI, mailbox,
// sending, timers, persistence, or production dependencies.
const stores = new Map();
const TODAY = '2026-12-02';
const DAY = 86400000;
const replyScenarios = [
  { id: 'interested', label: 'Interested in a conversation' },
  { id: 'question', label: 'Asks a signage question' },
  { id: 'later', label: 'Get back in touch later' },
  { id: 'quote', label: 'Requests a firm quote' },
  { id: 'optout', label: 'Asks not to be contacted' },
  { id: 'rejected', label: 'Declines the conversation' },
  { id: 'bounce', label: 'Email address bounces' },
  { id: 'out_of_office', label: 'Out of office' },
];
const replySummaries = {
  interested: 'Interested in discussing the storefront; asks for a next step.',
  question: 'Asks about site information and sign permission checks.',
  later: 'Requests another conversation on January 12, 2027.',
  quote: 'Requests a firm price and an opening-date commitment; needs human review.',
  optout: 'Requests removal from outreach and no further contact.',
  rejected: 'Declines further conversation.',
  bounce: 'Delivery failed; the fictional address cannot accept email.',
  out_of_office: 'Away for about two weeks; defer the next check-in.',
};
const iso = date => date.toISOString().slice(0, 10);
const dateValue = value => Date.parse(`${value}T12:00:00Z`);
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(dateValue(value)) && iso(new Date(dateValue(value))) === value;
const plusDays = (value, days) => iso(new Date(dateValue(value) + days * DAY));
const elapsed = (start, end) => Math.round((dateValue(end) - dateValue(start)) / DAY);
function workDays(value, days) {
  let result = value;
  for (let count = 0; count < days;) {
    result = plusDays(result, 1);
    if (![0, 6].includes(new Date(dateValue(result)).getUTCDay())) count++;
  }
  return result;
}
const workDate = value => [0, 6].includes(new Date(dateValue(value)).getUTCDay()) ? workDays(value, 1) : value;
const outcome = (ok, message) => ({ ok, message });
const nextId = (c, kind) => `${c.marketKey}:${c.id}:${kind}:${++c._serial}`;
const stamp = c => `${c.clockDate}T${c.clockTime || '10:00'}:00`;
function event(c, text) { c.events.push({ id: nextId(c, 'event'), text, at: stamp(c) }); }
function message(c, direction, body, draft = null) {
  const channel=replyChannel(draft);
  const item = { id: nextId(c, 'message'), direction, channel, body, at: stamp(c), envelope:channel==='email'?messageEnvelope(c, direction, draft):null, authoredBy:direction==='in'?'customer':draft?.manual||c.control==='human'?'human':'ai', media:snapshotMedia(draft||{media:seedMessageMedia(c,direction)}), replyTo:draft?.replyToMessage?Object.freeze({...draft.replyToMessage}):null };
  if(channel==='whatsapp'){item.address=c.lead.contact.phone;item.fromName='Avery · Northline Signs';}
  c.messages.push(item);
  if (direction === 'in') { c._lastInboundDate = c.clockDate; c._silenceAnchorDate = c.clockDate; }
  else { c._firstOutboundDate ||= c.clockDate; c._silenceAnchorDate ||= c.clockDate; c._lastOutboundDate = c.clockDate; }
  return item;
}
function archive(c, why) {
  const action = c.nextAction;
  if (action?.draft) c.archivedDrafts.push({ id: nextId(c, 'archive'), actionId: action.id, label: action.label, reason: why, at: stamp(c), basisMessageId: action.basisMessageId, draft: { ...action.draft, recipientInputs:{...action.draft.recipientInputs}, recipientEditing:action.draft.recipientEditing?{...action.draft.recipientEditing}:null, replyToMessage:action.draft.replyToMessage?{...action.draft.replyToMessage}:null, media:snapshotMedia(action.draft) } });
}
function draft(subject, body) { return { subject, body, edited: false, reviewed: false }; }
function makeAction(c, kind, label, reason, body = null, date = c.clockDate, basisMessageId = null) {
  ensureEmailDraft(c, body);
  if(body){ensureDraftMedia(body);if(c.control==='human'){body.manual=true;body.editing=true;}}
  const source = {
    initial: 'First-contact draft',
    reassess: 'Email sent · waiting-interval rule',
    reply: 'Reply received · response rule',
    wake_up: 'Reply received · requested-date rule',
    handoff: 'Reply received · human-review rule',
    check_in: 'Waiting period elapsed · no-reply rule',
    manual_reply: 'Human reply · draft review',
  }[kind];
  c.nextAction = { id: nextId(c, 'action'), kind, label, date, time: date === c.clockDate ? (c.clockTime || '10:00') : '10:00', reason, source, draft: body, basisMessageId };
  c.reason = reason;
  return c.nextAction;
}
function stop(c, reason, intent) {
  archive(c, reason);
  c.status = 'stopped'; c.reason = reason; c.intent = intent; c.nextAction = null;
  event(c, reason);
}
function initialFor(lead) {
  return draft(`${lead.business} — storefront signage planning`, `Hi ${lead.contact.name.split(' ')[0]},\n\nI’m Avery with Northline Signs, the fictional sign shop in this demo. If signage is part of your storefront plans, would a short conversation about timing and site requirements be useful?\n\nBest,\nAvery · fictional demo`);
}
function ensureDraft(value, lead) {
  const current = value && typeof value.subject === 'string' && typeof value.body === 'string' ? value : initialFor(lead);
  if (typeof current.edited !== 'boolean') current.edited = false;
  if (typeof current.reviewed !== 'boolean') current.reviewed = false;
  return current;
}

function getConversation({ marketKey = 'austin', lead, initialDraft } = {}) {
  if (!lead?.id || !lead.contact) throw new TypeError('A fictional lead with id and contact is required.');
  if (!stores.has(marketKey)) stores.set(marketKey, new Map());
  const market = stores.get(marketKey);
  if (market.has(lead.id)) {
    const existing = market.get(lead.id);
    existing.lead = lead;
    if (initialDraft && existing.nextAction?.kind === 'initial') existing.nextAction.draft = ensureDraft(initialDraft, lead);
    return existing;
  }
  const c = {
    id: lead.id, lead, marketKey, status: 'not_started', mode: 'autopilot',
    intent: 'No customer reply yet', reason: 'Review the fictional first-contact email before simulating it.', replySummary: '',
    zone: marketKey === 'seattle' || marketKey === 'sf' ? 'America/Los_Angeles' : marketKey === 'miami' ? 'America/New_York' : 'America/Chicago',
    clockDate: TODAY, clockTime: '10:00', messages: [], events: [], archivedDrafts: [],
    policy: { silenceGapDays: 5, inactivityDays: 30 }, nextAction: null,
    _serial: 0, _firstOutboundDate: null, _lastInboundDate: null, _lastOutboundDate: null, _silenceAnchorDate: null, _pausedStatus: null,
  };
  makeAction(c, 'initial', 'Review first-contact email', c.reason, ensureDraft(initialDraft, lead));
  market.set(lead.id, c);
  return c;
}

function listConversations(marketKey = 'austin') { return [...(stores.get(marketKey)?.values() || [])]; }

function simulateReply(c, scenarioId) {
  if (!replyScenarios.some(item => item.id === scenarioId)) return outcome(false, 'Choose a supported fictional reply scenario.');
  if (c.status === 'stopped') return outcome(false, 'This conversation has stopped and cannot be reactivated.');
  const wasPaused = c.status === 'paused';
  const humanDraft=c.control==='human'&&c.nextAction?.draft?.manual?c.nextAction.draft:null;
  const humanNotBefore=c.nextAction?.notBeforeDate;
  if (!c.messages.length) {
    const previous = c.nextAction?.draft || initialFor(c.lead);
    message(c, 'out', previous.body, previous);
    event(c, 'Simulated a prior first email to establish reply context. No email was sent.');
  }
  archive(c, 'Superseded by a newer simulated customer reply.');
  const incoming = {
    interested: 'Thanks for reaching out. We are interested in discussing the storefront. What would be a useful next step?',
    question: 'Could you explain what site information you would need and how sign permissions are checked?',
    later: 'We are not ready yet. Please get back in touch on January 12, 2027.',
    quote: 'Please send a firm price and confirm that you can meet our opening date.',
    optout: 'Please remove me from your outreach and do not contact me again.',
    rejected: 'Thanks, but we are not interested in continuing this conversation.',
    bounce: 'Demo delivery notice: this fictional email address could not accept the message.',
    out_of_office: 'I am away from the office. Please check in again after I return in about two weeks.',
  };
  const reply = message(c, 'in', incoming[scenarioId]);
  c.intent = replyScenarios.find(item => item.id === scenarioId).label;
  c.replySummary = replySummaries[scenarioId];
  event(c, `Received simulated reply: ${c.intent}. The previous next action was superseded.`);
  // The prior draft has already been archived, including any manual edits.
  c.nextAction = null;
  if (['optout', 'rejected', 'bounce'].includes(scenarioId)) {
    stop(c, scenarioId === 'optout' ? 'Customer requested no further contact. The demo conversation is permanently stopped.' : scenarioId === 'bounce' ? 'Delivery failed. The demo conversation is stopped; no further outreach is planned.' : 'Customer declined. The demo conversation is stopped.', c.intent);
    return outcome(true, c.reason);
  }
  const first = c.lead.contact.name.split(' ')[0];
  const subject = `Re: ${c.lead.business} — storefront signage planning`;
  if (scenarioId === 'quote') {
    c.status = 'needs_human';
    makeAction(c, 'handoff', 'Human review required', 'A firm price or opening-date commitment requires a person to verify scope, measurements, approvals, and capacity.', null, null, reply.id);
  } else if (scenarioId === 'later' || scenarioId === 'out_of_office') {
    c.status = 'snoozed';
    const date = scenarioId === 'later' ? (c.clockDate < '2027-01-12' ? '2027-01-12' : workDays(c.clockDate, 1)) : workDays(c.clockDate, 10);
    const reason = scenarioId === 'later' ? 'Respect the customer’s requested later contact date.' : 'Wait until after the illustrative absence before checking in.';
    makeAction(c, 'wake_up', 'Check in after requested pause', reason, draft(subject, `Hi ${first},\n\nYou asked us to get back in touch later, so this is a fictional check-in about the storefront plans for ${c.lead.business}. Is this a useful time to discuss your requirements, or would another time suit you better?\n\nBest,\nAvery · Northline Signs · fictional demo`), date, reply.id);
    c.nextAction.notBeforeDate = date;
  } else {
    c.status = 'active';
    const reason = scenarioId === 'interested' ? 'The customer is interested. Continue the conversation and ask for a convenient next step.' : 'Answer the customer’s question without assuming site facts or making approval guarantees.';
    const body = scenarioId === 'interested'
      ? `Hi ${first},\n\nThanks for your interest. A useful next step would be a short conversation about the storefront, your goals, and the timing you have in mind. Are there a couple of times that would suit you? We would confirm the site details before discussing any scope or estimate.\n\nBest,\nAvery · Northline Signs · fictional demo`
      : `Hi ${first},\n\nWe would start with the site address, storefront photos, any available measurements, your artwork, and the proposed sign type. Applicable permissions depend on the site and local requirements, so those would need to be checked before confirming a scope. We cannot assume an approval or quote from the information in this demo.\n\nIs there a particular part of the storefront you would like us to discuss?\n\nBest,\nAvery · Northline Signs · fictional demo`;
    makeAction(c, 'reply', 'Continue the conversation', reason, draft(subject, body), workDate(c.clockDate), reply.id);
  }
  if(humanDraft){
    const notBefore=[humanNotBefore,c.nextAction?.notBeforeDate].filter(Boolean).sort().at(-1);
    makeAction(c,'manual_reply','Review your reply','New customer message received. Your unsent reply is preserved.',humanDraft,notBefore||c.clockDate,reply.id);
    if(notBefore)c.nextAction.notBeforeDate=notBefore;
  }
  if (wasPaused) { c._pausedStatus = c.status; c.status = 'paused'; event(c, 'New reply was assessed, but the plan remains paused.'); }
  return outcome(true, c.reason);
}

function runNextAction(c, expectedActionId) {
  const action = c.nextAction;
  if (!action || action.id !== expectedActionId) return outcome(false, 'This action is stale. Review the current next action.');
  if (c.status === 'stopped' || c.status === 'paused') return outcome(false, 'A stopped or paused plan cannot simulate outreach.');
  if (action.kind === 'handoff') return outcome(false, 'Human review is required; the demo cannot make a price or delivery commitment.');
  if (action.kind === 'reassess') return outcome(false, 'Advance the demo clock to reassess silence. This action does not send an email.');
  if (!c.lead.contact?.verified || !c.lead.contact.email) return outcome(false, 'A verified fictional email is required before simulating outreach.');
  if (!action.draft) return outcome(false, 'There is no email draft for this action.');
  const channel=replyChannel(action.draft);
  if(!['email','whatsapp'].includes(channel))return outcome(false,'Choose a supported demo channel.');
  if(channel==='whatsapp'&&(!action.draft.manual||c.control!=='human'||!c.lead.contact.phone))return outcome(false,'WhatsApp is a manual layout preview and requires the fictional contact number.');
  const envelope = channel==='email'?validateEmailDraft(c, action.draft):{ok:Boolean(action.draft.body?.trim()),message:'Write a message before sending the demo.'};
  if (!envelope.ok) return outcome(false, envelope.message);
  if (action.draft.recipientEdited && !action.draft.reviewed) return outcome(false, 'Approve the changed recipients before simulating this email.');
  if ((action.kind === 'initial' || c.mode === 'review') && !action.draft.reviewed) return outcome(false, 'Review the current draft before simulating this email.');
  if (action.notBeforeDate && c.clockDate < action.notBeforeDate) return outcome(false, `Respect the customer’s requested date: ${action.notBeforeDate}.`);
  if (action.date && action.date > c.clockDate) return outcome(false, `This action is planned for ${action.date}. Advance the demo clock before simulating it.`);
  if (action.time && action.time > c.clockTime) c.clockTime = action.time;
  archive(c, 'Simulated outgoing email; preserved for conversation history.');
  const outgoing = message(c, 'out', action.draft.body, action.draft);
  c.activeChannel=channel;
  if (action.kind === 'wake_up') c._silenceAnchorDate = c.clockDate;
  c.status = 'awaiting_reply';
  makeAction(c, 'reassess', 'Reassess if no reply', `Wait ${c.policy.silenceGapDays} business days before considering a check-in.`, null, workDays(c.clockDate, c.policy.silenceGapDays), outgoing.id);
  event(c, `Simulated outgoing email: ${action.label}. No email was sent.`);
  return outcome(true, 'Demo email simulated. Waiting for a customer reply; nothing was sent.');
}

function advanceSilence(c, days = 7) {
  if (!Number.isInteger(days) || days < 0 || days > 3650) return outcome(false, 'Advance the demo clock by a whole number of days between 0 and 3650.');
  if (c.status === 'stopped' || c.status === 'paused') return outcome(false, 'The clock cannot advance a stopped or paused plan.');
  c.clockDate = plusDays(c.clockDate, days);
  if (days > 0) c.clockTime = '10:00';
  event(c, `Advanced the virtual demo clock by ${days} calendar days to ${c.clockDate}.`);
  if (!c._firstOutboundDate) return outcome(true, 'The first-contact draft still needs review and simulation.');
  if (c.status === 'needs_human') return outcome(true, 'This conversation still requires human review. No outreach was generated.');
  if (c.nextAction?.kind === 'wake_up') return outcome(true, c.clockDate < c.nextAction.date ? `Waiting until the requested date, ${c.nextAction.date}.` : 'The requested pause has ended. Review or simulate the current check-in.');
  const anchor = c._silenceAnchorDate || c._lastInboundDate || c._firstOutboundDate;
  if (elapsed(anchor, c.clockDate) > c.policy.inactivityDays) {
    stop(c, `Stopped after more than ${c.policy.inactivityDays} calendar days without a customer reply. Outgoing emails do not reset this limit.`, c.intent);
    return outcome(true, c.reason);
  }
  if (c.nextAction?.draft) return outcome(true, 'The current draft is still pending. No additional action was created.');
  if (c.nextAction?.date && c.clockDate < c.nextAction.date) return outcome(true, `Still waiting. The next silence assessment is ${c.nextAction.date}.`);
  const first = c.lead.contact.name.split(' ')[0];
  const reason = `No reply after the ${c.policy.silenceGapDays}-business-day interval. A brief check-in is appropriate within the inactivity limit.`;
  c.status = 'active';
  makeAction(c, 'check_in', 'Check in after silence', reason, draft(`Re: ${c.lead.business} — storefront signage planning`, `Hi ${first},\n\nA brief fictional check-in about the storefront plans for ${c.lead.business}. If signage is still on your planning list, would a short conversation be useful? If now is not a good time, you can let us know when to follow up or ask us to stop.\n\nBest,\nAvery · Northline Signs · fictional demo`), workDate(c.clockDate), c.messages.at(-1)?.id || null);
  event(c, 'Reassessed silence and created one new check-in draft. No email was sent.');
  return outcome(true, 'A single check-in draft is ready to inspect. No email was sent.');
}

function createManualReply(c) {
  if (['paused', 'stopped'].includes(c.status)) return outcome(false, 'Resume an active conversation before replying. Closed conversations cannot be contacted.');
  if (c.nextAction?.draft) {
    c.nextAction.draft.editing = true;
    c.nextAction.draft.reviewed = false;
    c.nextAction.draft.manual = true;
    return outcome(true, 'The current email is ready to edit.');
  }
  archive(c, 'A person is preparing a reply.');
  const body = draft(`Re: ${c.lead.business} — storefront signage planning`, '');
  body.editing = true;
  makeAction(c, 'manual_reply', 'Review your reply', 'A person is preparing this email. It will not send until approved.', body, c.clockDate, c.messages.at(-1)?.id);
  return outcome(true, 'Write your reply and check the recipients.');
}

function releaseEmptyManualReply(c) {
  const d=c.nextAction?.draft;
  if(!d?.manual||d.body.trim()||d.recipientEdited||d.media?.length||d.pendingMediaCount||c.status==='needs_human')return;
  const last=c.messages.at(-1);if(!last)return;
  if(last.direction==='out')makeAction(c,'reassess','Reassess if no reply',`Wait ${c.policy.silenceGapDays} business days before considering a check-in.`,null,workDays(c._lastOutboundDate||c.clockDate,c.policy.silenceGapDays),last.id);
  else {
    const notBefore=c.nextAction.notBeforeDate;
    makeAction(c,'reply','Continue the conversation','AI may prepare the next email after human control is returned.',draft(`Re: ${c.lead.business} — storefront signage planning`,`Hi ${c.lead.contact.name.split(' ')[0]},\n\nThanks for your message. Could you share the site details and the timing you have in mind so we can discuss a useful next step?\n\nBest,\nAvery · Northline Signs · fictional demo`),notBefore||c.clockDate,last.id);
    if(notBefore)c.nextAction.notBeforeDate=notBefore;
  }
}

function pauseConversation(c) {
  if (c.status === 'stopped') return outcome(false, 'A stopped conversation cannot be paused or reactivated.');
  if (c.status === 'paused') return outcome(false, 'This conversation is already paused.');
  c._pausedStatus = c.status; c.status = 'paused';
  event(c, 'Paused the demo conversation; its current action and draft were retained.');
  return outcome(true, 'Demo plan paused. Its pending action is preserved.');
}

function resumeConversation(c) {
  if (c.status !== 'paused') return outcome(false, 'Only a paused conversation can resume. Stopped conversations cannot reactivate.');
  c.status = c._pausedStatus || 'not_started'; c._pausedStatus = null;
  event(c, 'Resumed the paused demo conversation. Nothing is scheduled to send.');
  return outcome(true, 'Demo plan resumed with its previous pending action.');
}

function setConversationMode(c, mode) {
  if (!['autopilot', 'review'].includes(mode)) return outcome(false, 'Choose autopilot or review mode.');
  if (c.status === 'stopped') return outcome(false, 'A stopped conversation cannot reactivate.');
  c.mode = mode; event(c, `Changed demo mode to ${mode}. First contact always requires review.`);
  return outcome(true, `Demo ${mode} mode selected. No email is scheduled to send.`);
}

function rescheduleAction(c, date, time) {
  if (c.status === 'stopped' || !c.nextAction?.date) return outcome(false, 'There is no dated active action to reschedule.');
  if (!validDate(date) || date < c.clockDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) return outcome(false, 'Use a valid date on or after the demo clock and a valid local time.');
  if (date === c.clockDate && time < c.clockTime) return outcome(false, 'Choose a time at or after the current demo clock.');
  if (c.nextAction.notBeforeDate && date < c.nextAction.notBeforeDate) return outcome(false, `The customer asked for contact no earlier than ${c.nextAction.notBeforeDate}. Choose that date or later.`);
  c.nextAction.date = date; c.nextAction.time = time;
  event(c, `Changed the current demo action to ${date} at ${time} (${c.zone}).`);
  return outcome(true, 'Demo action time saved. Nothing is scheduled to send.');
}

function setConversationPolicy(c, { silenceGapDays, inactivityDays } = {}) {
  const gap = silenceGapDays ?? c.policy.silenceGapDays;
  const inactive = inactivityDays ?? c.policy.inactivityDays;
  if (![gap, inactive].every(value => Number.isInteger(value) && value >= 1 && value <= 3650)) return outcome(false, 'Silence interval and inactivity duration must be whole days from 1 to 3650.');
  if (c.status === 'stopped') return outcome(false, 'A stopped conversation cannot reactivate.');
  c.policy = { silenceGapDays: gap, inactivityDays: inactive };
  if (c.nextAction?.kind === 'reassess' && c._lastOutboundDate) c.nextAction.date = workDays(c._lastOutboundDate, gap);
  event(c, `Demo policy: reassess after ${gap} business days; stop after more than ${inactive} calendar days without a customer reply.`);
  return outcome(true, 'Demo silence policy updated; the pending email draft was preserved.');
}

return {replyScenarios,getConversation,listConversations,simulateReply,runNextAction,advanceSilence,createManualReply,releaseEmptyManualReply,pauseConversation,resumeConversation,setConversationMode,rescheduleAction,setConversationPolicy};
})();
demoModules["autopilot.js"] = (()=>{
const { simulateReply, runNextAction, advanceSilence } = demoModules["conversations.js"];
// Bounded fictional mailbox events plus a memory-only worker. No real sending,
// AI, network, storage, or automatic advancement of the general virtual clock.
const TICK_MS = 1500;
const blocked = c => c.control==='human'||c.activeChannel==='whatsapp'||['paused', 'stopped', 'needs_human'].includes(c.status);

function createDemoAutopilot({ getConversations, onChange = () => {} } = {}) {
  if (typeof getConversations !== 'function') throw new TypeError('getConversations(marketKey) is required.');
  const markets = new Map();
  let destroyed = false;
  const conversations = key => getConversations(key) || [];

  function seed(items) {
    if (!items.length || items.some(c => c.messages.length)) return;
    const scenarios = [null, 'interested', 'later', 'quote', null, 'optout'];
    items.slice(0, 6).forEach((c, index) => {
      // Preserve a user's pause, edited draft, or changed schedule/mode.
      if (c.status !== 'not_started' || c.nextAction?.kind !== 'initial' || c.nextAction.draft?.edited || c.nextAction.date > c.clockDate || c.mode !== 'autopilot') return;
      if (scenarios[index]) simulateReply(c, scenarios[index]);
      else {
        // These two examples represent explicitly fictional, previously approved
        // first emails. The recurring worker never approves a first contact.
        const previous = c.nextAction.draft.reviewed;
        c.nextAction.draft.reviewed = true;
        if (!runNextAction(c, c.nextAction.id).ok) c.nextAction.draft.reviewed = previous;
      }
    });
  }

  function queueNext(state) {
    if (destroyed || state.paused) return;
    const remaining = state.events.filter(e => !e.done && e.at > state.elapsed).map(e => e.at - state.elapsed);
    const delay = Math.min(TICK_MS, ...remaining);
    state.timer = setTimeout(() => tick(state), delay);
  }

  function tick(state) {
    state.timer = null;
    if (destroyed || state.paused) return;
    const now = Date.now();
    state.elapsed += Math.max(0, now - state.lastTick);
    state.lastTick = now;
    const items = conversations(state.key);
    const notices = [];
    for (const item of state.events) {
      if (item.done || state.elapsed < item.at) continue;
      const c = items.find(value => value.id === item.id);
      if (!c || !c.messages.length || c.status === 'paused') continue;
      if (c.status === 'stopped' || c.status === 'needs_human') { item.done = true; continue; }
      const result = item.kind === 'timeout' ? advanceSilence(c, 7) : simulateReply(c, item.kind);
      item.done = true;
      if (result.ok) notices.push(item.kind === 'later'
        ? `${c.lead.business} replied · next follow-up moved to ${c.nextAction?.date || 'the requested date'} · demo`
        : item.kind === 'question' ? `${c.lead.business} replied · response updated · demo`
        : `${c.lead.business} · waiting period elapsed in demo`);
    }
    for (const c of items) {
      const action = c.nextAction;
      const approvedMode = c.mode === 'autopilot' || (c.mode === 'review' && action?.draft?.reviewed === true);
      if (!c.messages.length || !approvedMode || blocked(c) || !action?.draft || (action.draft.editing === true || action.draft.pendingMediaCount > 0) || !action.date || action.date > c.clockDate || ['initial', 'handoff'].includes(action.kind)) continue;
      const result = runNextAction(c, action.id);
      if (result.ok) notices.push(`Follow-up sent in demo · ${c.lead.business} · next check-in scheduled`);
    }
    // Notify after mutations so a rendering callback cannot re-enter a half tick.
    if (notices.length) onChange({ marketKey: state.key, message: notices.join(' / ') });
    queueNext(state);
  }

  function start(marketKey) {
    if (destroyed || markets.has(marketKey)) return false;
    const items = conversations(marketKey);
    const state = { key: marketKey, paused: false, elapsed: 0, lastTick: Date.now(), timer: null, events: [
      { id: items[0]?.id, kind: 'later', at: 6000, done: !items[0] },
      { id: items[4]?.id, kind: 'timeout', at: 11000, done: !items[4] },
      { id: items[1]?.id, kind: 'question', at: 16000, done: !items[1] },
    ] };
    markets.set(marketKey, state);
    seed(items); // Synchronous examples; intentionally no onChange during start.
    queueNext(state);
    return true;
  }

  function toggle(marketKey) {
    if (destroyed) return false;
    if (!markets.has(marketKey)) start(marketKey);
    const state = markets.get(marketKey);
    if (state.paused) { state.paused = false; state.lastTick = Date.now(); queueNext(state); }
    else {
      state.elapsed += Math.max(0, Date.now() - state.lastTick);
      state.paused = true;
      clearTimeout(state.timer); state.timer = null;
    }
    onChange({ marketKey, message: state.paused ? 'Demo mailbox and follow-ups paused' : 'Demo mailbox and follow-ups resumed' });
    return state.paused;
  }

  return {
    start,
    isPaused: marketKey => markets.get(marketKey)?.paused || false,
    toggle,
    destroy() { destroyed = true; for (const state of markets.values()) clearTimeout(state.timer); markets.clear(); },
  };
}

return {createDemoAutopilot};
})();
demoModules["exports.js"] = (()=>{
const DEMO_LABEL = 'Fictional demo record';
const EXPORT_DATE = '2026-12-02';

const columns = {
  opportunities: [
    'Demo data', 'Opportunity ID', 'Business', 'Industry', 'Opportunity type',
    'Address', 'City', 'Priority score', 'Procurement stage', 'Assessment confidence',
    'Reason', 'Expected opening', 'Signal date', 'Contact name', 'Contact role',
    'Email', 'Phone', 'Email status', 'Market coverage',
  ],
  contacts: [
    'Contact ID', 'Name', 'Role', 'Company', 'Email', 'Phone', 'Email status',
    'Decision role', 'Opportunity ID', 'Opportunity type', 'Address', 'City',
    'Priority score', 'Procurement stage', 'Market coverage', 'Demo data',
  ],
};

function emailStatus(contact) {
  if (!contact.email) return 'unavailable';
  return contact.verified ? 'verified-demo' : 'unverified-demo';
}

function csvCell(value, column = '') {
  let text = String(value ?? '').replace(/\r\n|\r|\n/g, '\r\n');
  // CSV quoting alone does not prevent spreadsheet formulas or phone coercion.
  const formula = /^[\s\p{Cc}\p{Cf}]*[=+\-@]/u.test(text);
  const leadingControl = /^[\t\r\n]/.test(text);
  const phone = column === 'Phone';
  const numericId = (column === 'Contact ID' || column === 'Opportunity ID') && /^\s*\d/.test(text);
  if (text && (formula || leadingControl || phone || numericId)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function buildDemoCsv({ kind, leads, market }) {
  if (!Object.hasOwn(columns, kind)) throw new TypeError('CSV kind must be opportunities or contacts.');
  if (!Array.isArray(leads)) throw new TypeError('CSV leads must be an array.');
  const headers = columns[kind];
  const rows = leads.map(lead => {
    const contact = lead.contact ?? {};
    const values = {
      'Demo data': DEMO_LABEL,
      'Opportunity ID': lead.id,
      'Business': lead.business,
      'Industry': lead.industry,
      'Opportunity type': lead.type,
      'Address': lead.address,
      'City': lead.city,
      'Priority score': lead.score,
      'Procurement stage': lead.vendorStage,
      'Assessment confidence': lead.confidence,
      'Reason': lead.reason,
      'Expected opening': lead.openingDate,
      'Signal date': lead.eventDate,
      'Contact name': contact.name,
      'Contact role': contact.role,
      'Contact ID': contact.id,
      'Name': contact.name,
      'Role': contact.role,
      'Company': contact.company,
      'Email': contact.email,
      'Phone': contact.phone,
      'Email status': emailStatus(contact),
      'Decision role': contact.kind,
      'Market coverage': market.status,
    };
    return headers.map(header => csvCell(values[header], header)).join(',');
  });
  return {
    filename: `signflow-demo-${kind}-${market.id}-${EXPORT_DATE}.csv`,
    text: '\uFEFF' + [headers.map(header => csvCell(header)).join(','), ...rows].join('\r\n') + '\r\n',
    rowCount: leads.length,
  };
}

function downloadDemoCsv(options) {
  const result = buildDemoCsv(options);
  const url = URL.createObjectURL(new Blob([result.text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename;
  link.hidden = true;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
  return result;
}

return {buildDemoCsv,downloadDemoCsv};
})();
demoModules["social.js"] = (()=>{
const { companyMailbox } = demoModules["mailbox.js"];
// Fictional channel-marked history for the shared conversation view only.
// No channel selector, composer, account connection, sending, or scheduling.
const companyWhatsApp = '+1 (512) 555-0199';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function getSocialMessages(lead, marketKey) {
  if (lead.id !== 'a2') return [];
  return [
    { id: `${marketKey}:a2:whatsapp:incoming`, channel: 'whatsapp', direction: 'in', body: 'Hi Avery, could you share what site details you need?', at: '2026-12-02T09:40:00', fromName: lead.contact.name, address: lead.contact.phone, demo: true },
    { id: `${marketKey}:a2:whatsapp:outgoing`, channel: 'whatsapp', direction: 'out', authoredBy: 'human', body: 'We can start with the site address and storefront photos.', at: '2026-12-02T09:45:00', fromName: companyMailbox.senderName, address: lead.contact.phone, demo: true },
  ];
}

function renderSocialMessage(c, m, open = false) {
  const incoming = m.direction === 'in';
  const company = `${companyMailbox.senderName} · ${companyWhatsApp}`;
  const contact = `${c.lead.contact.name} · ${m.address || c.lead.contact.phone || 'Number not provided'}`;
  const fields = [
    ['From', `${incoming ? contact : company} · Fictional demo`],
    ['To', `${incoming ? company : contact} · Fictional demo`],
    ['Account', `${companyMailbox.organizationName} · ${companyWhatsApp} · Demo only; not connected`],
    ['Sent', `${String(m.at || '').slice(0, 16).replace('T', ' ')}${c.zone ? ` · ${c.zone}` : ''} · Demo history`],
  ];
  return `<article class="mail-message ${incoming ? 'incoming' : 'outgoing'}"><header><strong>${esc(m.fromName || (incoming ? c.lead.contact.name : companyMailbox.senderName))}</strong><span class="message-channel">WhatsApp · Demo</span><small>${esc(String(m.at).slice(0,16).replace('T',' '))}</small></header><details class="mail-envelope" data-message-envelope="${esc(m.id)}" ${open ? 'open' : ''}><summary>WhatsApp · Details</summary><dl class="message-addresses">${fields.map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join('')}</dl></details><p>${esc(m.body)}</p></article>`;
}

function renderContactChannels(lead) {
  return `<details class="conversation-contact-details"><summary>Contact details</summary><dl class="message-addresses"><dt>Email</dt><dd>${esc(lead.contact.email || 'Not provided in this demo')}</dd>${lead.id === 'a2' ? `<dt>WhatsApp</dt><dd>${esc(lead.contact.phone || 'Not provided in this demo')}</dd>` : ''}</dl><p class="muted">Fictional demo contacts; no account connected.</p></details>`;
}

return {getSocialMessages,renderSocialMessage,renderContactChannels};
})();
demoModules["assistant.js"] = (()=>{
const { runNextAction, pauseConversation, resumeConversation, rescheduleAction, setConversationMode, setConversationPolicy, createManualReply, releaseEmptyManualReply } = demoModules["conversations.js"];
const { companyMailbox } = demoModules["mailbox.js"];
const { ensureEmailDraft, replyRecipients, validateEmailDraft, replyChannel } = demoModules["email.js"];
const { getSocialMessages, renderSocialMessage, renderContactChannels } = demoModules["social.js"];
const { renderRecipientField, flushRecipientInputs, bindRecipientEditor } = demoModules["recipients.js"];
const { renderDraftMedia, renderMessageMedia, addDemoMedia, addLocalMedia } = demoModules["media.js"];
const { takeOverConversation, returnConversationToAI } = demoModules["handoff.js"];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const contactEligible=lead=>Boolean(lead.contact.email&&lead.contact.verified&&lead.vendorStage==='Early procurement'&&lead.score>=55);
function eligibilityReason(lead){return !lead.contact.email?'Email unavailable':!lead.contact.verified?'Email needs verification':lead.vendorStage!=='Early procurement'?'Supplier may already be engaged':lead.score<55?'Keep watching the signals':'Ready to contact';}
const action=c=>c.status==='stopped'?'Follow-up stopped':c.status==='paused'?'Follow-up paused':c.status==='needs_human'?'Review pricing request':({initial:'Send introduction',reply:'Reply to customer',manual_reply:'Review your reply',check_in:'Send a check-in',wake_up:'Check back as requested',reassess:'Follow up if no reply'}[c.nextAction?.kind]||'Waiting for reply');
function envelopeFields(c,d){
  ensureEmailDraft(c,d);
  return `<div class="email-envelope-fields"><div class="email-from-line"><strong>From · Company mailbox</strong><span>${esc(companyMailbox.senderName)} &lt;${esc(companyMailbox.address)}&gt;</span></div>
  <div class="email-recipient-heading">${c.messages.length?`<label for="replyMode">Recipients<select id="replyMode"><option value="reply" ${d.replyMode==='reply'?'selected':''}>Reply</option><option value="reply_all" ${d.replyMode==='reply_all'?'selected':''}>Reply all</option><option value="custom" ${d.replyMode==='custom'?'selected':''}>Custom recipients</option></select></label>`:''}<button class="text-button" id="toggleCc" aria-expanded="${Boolean(d.ccVisible||d.cc)}" aria-controls="ccField">Cc</button><button class="text-button" id="toggleBcc" aria-expanded="${Boolean(d.bccVisible||d.bcc)}" aria-controls="bccField">Bcc</button></div>
  ${['to','cc','bcc'].map(key=>renderRecipientField(d,key)).join('')}
  <p class="recipient-change-note" id="recipientHint">Drag email labels between To, Cc and Bcc, or use their Move control. Click an address to edit; press Enter to add.</p><p class="email-recipient-error" id="recipientError" role="alert" hidden></p></div>`;
}
function replyReference(reference,editable=false){
  if(!reference)return '';
  return `<div class="${editable?'quoted-reply':'reply-reference'}"><strong>Replying to ${esc(reference.fromName)} · ${reference.channel==='whatsapp'?'WhatsApp':'Email'}</strong><p class="quote-excerpt">${esc(reference.excerpt)}</p>${editable?'<button type="button" id="clearReplyQuote" class="icon-button" aria-label="Remove reply reference">×</button>':''}</div>`;
}
function renderComposer(c,d,started,open){
  const human=c.control==='human',channel=replyChannel(d);
  return `${started?`<details class="simple-draft-editor ${human?'manual-composer':''}" id="responseEditor" ${open||human?'open':''}><summary>${human?'Your reply':'Review next email'}</summary>`:'<div class="simple-draft-editor">'}
  <small class="reply-route" data-reply-channel="${channel}">${channel==='whatsapp'?'WhatsApp':'Email'}</small>
  ${replyReference(d.replyToMessage,true)}
  ${channel==='email'?`<details class="composer-email-details" ${d.emailDetailsOpen===false?'':'open'}><summary>To ${esc(d.to||'Add recipient')} · Email details</summary>${envelopeFields(c,d)}<div class="draft-field"><label for="assistantSubject">Subject</label><input id="assistantSubject" value="${esc(d.subject)}" autocomplete="off"></div></details>`:`<div class="composer-social-address"><strong>WhatsApp · Demo account</strong><span>From ${esc(companyMailbox.organizationName)} · +1 (512) 555-0199</span><span>To ${esc(c.lead.contact.name)} · ${esc(c.lead.contact.phone)}</span><small>No social account connected.</small></div><p class="email-recipient-error" id="recipientError" role="alert" hidden></p>`}
  <div class="draft-field"><label for="assistantBody">Message</label><textarea id="assistantBody" rows="6" placeholder="Write your reply…">${esc(d.body)}</textarea></div>${renderDraftMedia(d)}
  ${started?`${human?'':`<div class="simple-detail-actions"><button class="button primary" id="${d.manual||c.nextAction.kind==='manual_reply'?'sendManualReply':'saveResponse'}">${d.manual||c.nextAction.kind==='manual_reply'?'Send demo reply':'Save & approve'}</button></div>`}</details>`:'</div>'}`;
}
function mailMessage(c,m,open){
  const authorship=m.direction==='out'?`<span class="message-authorship ${m.authoredBy==='human'?'human':''}" data-authorship="${m.authoredBy==='human'?'human':'ai'}">${m.authoredBy==='human'?'Human · Avery':'AI'}</span>`:'';
  const reply=c.status==='stopped'?'':`<button type="button" class="message-reply-button" data-quote-message="${esc(m.id)}">Quote reply</button>`;
  if(m.channel==='whatsapp')return renderSocialMessage(c,m,open).replace('</header>',authorship+'</header>').replace('</article>',replyReference(m.replyTo)+renderMessageMedia(m)+reply+'</article>');
  const e=m.envelope;
  const fields=[['From',`${e.from.name} <${e.from.address}>`],['To',e.to.join(', ')],['Cc',e.cc.join(', ')||'None'],...(m.direction==='out'&&e.bcc.length?[['Bcc',e.bcc.join(', ')]]:[]),['Sent',`${m.at.slice(0,16).replace('T',' ')} · ${c.zone}`],['Subject',e.subject]];
  return `<article class="mail-message ${m.direction==='in'?'incoming':'outgoing'}"><header><strong>${esc(e.from.name)}</strong><span class="message-channel">Email</span>${authorship}<small>${esc(m.at.slice(0,16).replace('T',' '))}</small></header><details class="mail-envelope" data-message-envelope="${esc(m.id)}" ${open?'open':''}><summary>To ${esc(e.to.join(', '))}${e.cc.length?' · Cc '+esc(e.cc.join(', ')):''} · Details</summary><dl class="message-addresses">${fields.map(([label,value])=>`<dt>${label}</dt><dd>${esc(value)}</dd>`).join('')}</dl></details><p>${esc(m.body)}</p>${replyReference(m.replyTo)}${renderMessageMedia(m)}${reply}</article>`;
}
function createContactAssistant({getConversation,onClose,onSchedule,notify}){
  const dialog=document.querySelector('#aiAssistantDialog');
  dialog.className='assistant-modal simple-assistant';
  let items=[],selected=new Set(),current=null,single=false,opener=null,openerSelector='',navigate=false;
  const fullThreads=new Set();
  const chosen=()=>items.filter(c=>selected.has(c.id)&&contactEligible(c));
  const conversation=()=>{const lead=items.find(c=>c.id===current);return lead?getConversation(lead):null;};
  function paint(forceEditor=false){
    const c=conversation(),a=c?.nextAction,d=a?.draft,started=Boolean(c?.messages.length),locked=c?.status==='stopped';
    const messages=c?[...c.messages,...(started?getSocialMessages(c.lead,c.marketKey):[])].sort((x,y)=>x.at.localeCompare(y.at)):[];
    const focus=dialog.contains(document.activeElement)?document.activeElement:null,focusId=focus?.id;
    const settingsOpen=Boolean(dialog.querySelector('#conversationSettings')?.open),archiveOpen=Boolean(dialog.querySelector('#previousDrafts')?.open);
    const fullHistory=c&&fullThreads.has(c.marketKey+':'+c.id);
    const editorOpen=forceEditor||Boolean(dialog.querySelector('#responseEditor')?.open),moreOpen=Boolean(dialog.querySelector('#conversationMore')?.open);
    const openEnvelopes=new Set([...dialog.querySelectorAll('[data-message-envelope][open]')].map(el=>el.dataset.messageEnvelope));
    const contactDetailsOpen=Boolean(dialog.querySelector('.conversation-contact-details')?.open);
    dialog.innerHTML=`<div class="simple-assistant-header"><div><small>Demo conversation</small><h2 id="assistantTitle">${esc(c?.lead.business||'Start a conversation')}</h2><p>${esc(c?.lead.contact.name||'')} ${c?'· '+esc(c.lead.contact.role||'Contact'):''}</p></div><button class="icon-button" id="closeAssistant" aria-label="Close conversation">×</button></div><div class="simple-assistant-layout ${single?'single-conversation':''}">${single?'':`<aside class="simple-recipients" aria-label="Recipients">${items.filter(contactEligible).map(lead=>`<div><label><input type="checkbox" data-assistant-toggle="${lead.id}" aria-label="Include ${esc(lead.contact.name)}" ${selected.has(lead.id)?'checked':''}></label><button data-assistant-person="${lead.id}" class="${current===lead.id?'active':''}" aria-pressed="${current===lead.id}"><strong>${esc(lead.business)}</strong><small>${esc(lead.contact.name)}</small></button></div>`).join('')}</aside>`}<section class="simple-conversation-body">
    ${c?`${renderContactChannels(c.lead)}${started&&!locked?`<div class="conversation-control"><div><strong>${c.control==='human'?'You’re handling this':'AI is handling follow-ups'}</strong><small>${c.control==='human'?'Automatic sending is paused for this conversation.':'Take over to write a reply.'}</small></div><button type="button" class="small-button" id="${c.control==='human'?'returnToAI':'takeOverControl'}">${c.control==='human'?'Return to AI':'Take over'}</button></div>`:''}<div class="simple-next-action"><div><strong>${esc(action(c))}</strong><small>${a?.date?esc(a.date+' · '+a.time+' · '+c.zone):esc(c.status==='needs_human'?'Avery’s decision needed':c.reason)}</small></div>${started&&!locked&&c.control!=='human'?`<button class="small-button" id="pauseConversation">${c.status==='paused'?'Resume':'Pause'}</button>`:''}</div>
    ${started?`<div class="simple-mail-history" role="log" aria-label="Conversation history">${(fullHistory?messages:messages.slice(-3)).map(m=>mailMessage(c,m,openEnvelopes.has(m.id))).join('')}</div>${messages.length>3?`<button class="small-button" id="toggleFullHistory">${fullHistory?'Show recent messages':'Show full conversation ('+messages.length+')'}</button>`:''}${!locked?'<button class="small-button" id="composeReply">Reply</button>':''}`:''}
    ${d?renderComposer(c,d,started,editorOpen):''}
    ${c.status==='needs_human'?`<div class="simple-detail-actions"><button class="button primary" id="takeOverConversation" ${c.handoffAcknowledged?'disabled':''}>${c.handoffAcknowledged?'Assigned to you':'I’ll handle this'}</button></div>`:''}
    <details class="simple-more" id="conversationMore" ${moreOpen?'open':''}><summary>Details</summary><p><strong>Status:</strong> ${esc(({not_started:'Not contacted',awaiting_reply:'Waiting for reply',active:'Following up',snoozed:'Contact later',needs_human:'Needs you',paused:'Paused',stopped:'Closed'})[c.status])}</p><p>${esc(c.replySummary||c.intent)}</p><p>${esc(a?.reason||c.reason)}</p>${a?.date?`<details><summary>Change time</summary><div class="action-timing"><label>Date<input id="actionDate" type="date" min="${esc(a.notBeforeDate&&a.notBeforeDate>c.clockDate?a.notBeforeDate:c.clockDate)}" value="${esc(a.date)}"></label><label>Time<input id="actionTime" type="time" value="${esc(a.time)}"></label></div><button class="small-button" id="saveActionTime">Save time</button></details>`:''}<details id="conversationSettings" ${settingsOpen?'open':''}><summary>Follow-up settings</summary><div class="draft-field"><label for="conversationMode">Response handling</label><select id="conversationMode" ${locked?'disabled':''}><option value="autopilot" ${c.mode==='autopilot'?'selected':''}>Automatic replies</option><option value="review" ${c.mode==='review'?'selected':''}>Review before sending</option></select></div><div class="draft-field"><label for="silenceGap">No reply: wait before following up</label><select id="silenceGap" ${locked?'disabled':''}>${[3,5,7,10].map(n=>`<option value="${n}" ${c.policy.silenceGapDays===n?'selected':''}>${n} business days</option>`).join('')}</select></div><div class="draft-field"><label for="inactivityLimit">Stop after no response for</label><select id="inactivityLimit" ${locked?'disabled':''}>${[14,30,60].map(n=>`<option value="${n}" ${c.policy.inactivityDays===n?'selected':''}>${n} days</option>`).join('')}</select></div></details>${c.archivedDrafts.length?`<details id="previousDrafts" ${archiveOpen?'open':''}><summary>Previous drafts (${c.archivedDrafts.length})</summary>${c.archivedDrafts.map(item=>`<article class="mail-message"><strong>${esc(item.draft.subject)}</strong><small>To: ${esc(item.draft.to)}${item.draft.cc?' · Cc: '+esc(item.draft.cc):''}</small><p>${esc(item.draft.body)}</p></article>`).join('')}</details>`:''}</details>`:'<p>Select a contact to start.</p>'}</section></div><div class="simple-assistant-footer"><small>Simulated mailbox · No real emails sent</small><button class="button secondary" id="assistantSchedule">View follow-ups</button>${c?.control==='human'&&d?'<button class="button primary" id="sendManualReply">Send demo reply</button>':''}${started?'<button class="button primary" id="assistantDone">Done</button>':`<button class="button primary" id="startFollowup" ${chosen().length?'':'disabled'}>Start follow-up demo${chosen().length>1?' ('+chosen().length+')':''}</button>`}</div>`;
    const edit=()=>{d.subject=dialog.querySelector('#assistantSubject')?.value??d.subject;d.body=dialog.querySelector('#assistantBody').value;d.edited=true;d.reviewed=false;if(started)d.editing=true;};
    dialog.querySelector('#assistantSubject')?.addEventListener('input',edit);dialog.querySelector('#assistantBody')?.addEventListener('input',edit);
    dialog.querySelector('#replyMode')?.addEventListener('change',event=>{if(event.target.value==='custom')return;Object.assign(d,replyRecipients(c,event.target.value),{recipientInputs:{},recipientEditing:null,recipientEdited:true,ccVisible:event.target.value==='reply_all',bccVisible:false});edit();paint();});
    dialog.querySelector('.composer-email-details')?.addEventListener('toggle',event=>{d.emailDetailsOpen=event.target.open;});
    for(const input of dialog.querySelectorAll('[data-media-name],[data-media-caption]'))input.addEventListener('input',event=>{const key=event.target.dataset.mediaName?'name':'caption',id=event.target.dataset.mediaName||event.target.dataset.mediaCaption,item=d.media.find(item=>item.id===id);if(item){item[key]=event.target.value;edit();}});
    for(const [id,kind]of [['imageFile','image'],['attachmentFile','attachment']])dialog.querySelector('#'+id)?.addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;d.pendingMediaCount=(d.pendingMediaCount||0)+1;edit();for(const id of ['sendManualReply','saveResponse','startFollowup']){const button=dialog.querySelector('#'+id);if(button)button.disabled=true;}const result=await addLocalMedia(d,file,kind);d.pendingMediaCount--;if(result.ok){d.reviewed=false;d.edited=true;d.editing=true;}notify(result.message);if(conversation()?.nextAction?.draft===d)paint(true);});
    dialog.querySelector('#conversationMode')?.addEventListener('change',event=>{const result=setConversationMode(c,event.target.value);notify(result.message);paint();});
    for(const id of ['silenceGap','inactivityLimit'])dialog.querySelector('#'+id)?.addEventListener('change',()=>{const result=setConversationPolicy(c,{silenceGapDays:Number(dialog.querySelector('#silenceGap').value),inactivityDays:Number(dialog.querySelector('#inactivityLimit').value)});notify(result.message);paint();});
    if(d?.pendingMediaCount)for(const id of ['sendManualReply','saveResponse','startFollowup']){const button=dialog.querySelector('#'+id);if(button)button.disabled=true;}
    const contactDetails=dialog.querySelector('.conversation-contact-details');if(contactDetails)contactDetails.open=contactDetailsOpen;
    if(focusId)dialog.querySelector('#'+focusId)?.focus();
    const history=dialog.querySelector('.simple-mail-history');if(history)history.scrollTop=history.scrollHeight;
  }
  function approve(c){
    const d=c?.nextAction?.draft;if(!d)return false;if(d.pendingMediaCount){notify('Wait for the selected image to finish preparing before sending.');return false;}
    flushRecipientInputs(d);paint(true);const result=replyChannel(d)==='email'?validateEmailDraft(c,d):{ok:Boolean(d.body.trim()),message:'Write a message before sending the demo.'},error=dialog.querySelector('#recipientError');
    error.hidden=result.ok;error.textContent=result.message;
    for(const id of ['assistantTo','assistantCc','assistantBcc'])dialog.querySelector('#'+id)?.setAttribute('aria-invalid',String(!result.ok));
    if(!result.ok){const headers=dialog.querySelector('.composer-email-details');if(headers)headers.open=true;error.scrollIntoView({block:'nearest'});notify(result.message);return false;}
    d.reviewed=true;d.editing=false;return true;
  }
  const markDraft=({paint:shouldPaint=true,focusId=''}={})=>{const d=conversation()?.nextAction?.draft;if(!d)return;d.edited=true;d.reviewed=false;d.editing=true;if(shouldPaint)paint(true);if(focusId)dialog.querySelector('#'+focusId)?.focus();const mode=dialog.querySelector('#replyMode');if(mode)mode.value=d.replyMode;};
  bindRecipientEditor(dialog,{getDraft:()=>conversation()?.nextAction?.draft,onChange:markDraft,notify});
  function beginReply(c,reference=null){const takeover=takeOverConversation(c);if(!takeover.ok){notify(takeover.message);return;}const result=createManualReply(c);if(!result.ok){notify(result.message);return;}const d=c.nextAction.draft;d.manual=true;if(reference){d.channel=reference.channel||'email';d.replyToMessage={id:reference.id,channel:reference.channel||'email',fromName:reference.envelope?.from.name||reference.fromName||c.lead.contact.name,excerpt:reference.body.slice(0,220)};}else if(!d.replyToMessage){const last=c.messages.filter(m=>m.direction==='in').at(-1);if(last){d.channel=last.channel||'email';d.replyToMessage={id:last.id,channel:last.channel||'email',fromName:last.envelope?.from.name||c.lead.contact.name,excerpt:last.body.slice(0,220)};}}paint(true);dialog.querySelector('#assistantBody')?.focus();}
  function close(){dialog.close();}
  dialog.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;const c=conversation(),d=c?.nextAction?.draft;
    if(b.dataset.quoteMessage){const message=[...c.messages,...getSocialMessages(c.lead,c.marketKey)].find(m=>m.id===b.dataset.quoteMessage);if(message&&c.status!=='stopped')beginReply(c,message);return;}
    if(b.id==='clearReplyQuote'){d.replyToMessage=null;markDraft();return;}
    if(b.id==='addImage'||b.id==='attachFile'){dialog.querySelector(b.id==='addImage'?'#imageFile':'#attachmentFile').click();return;}
    if(b.id==='addDemoImage'||b.id==='addDemoAttachment'){addDemoMedia(d,b.id==='addDemoImage'?'image':'attachment');markDraft();return;}
    if(b.dataset.mediaRemove){d.media=d.media.filter(item=>item.id!==b.dataset.mediaRemove);markDraft();return;}
    if(b.id==='takeOverControl'){beginReply(c);return;}
    if(b.id==='returnToAI'){const result=returnConversationToAI(c);if(result.ok)releaseEmptyManualReply(c);notify(result.message);paint();return;}
    if(b.dataset.assistantPerson){current=b.dataset.assistantPerson;paint();return;}
    if(b.id==='closeAssistant'||b.id==='assistantDone')close();
    if(b.id==='assistantSchedule'){navigate=true;close();}
    if(['toggleCc','toggleBcc'].includes(b.id)){const cc=b.id==='toggleCc',field=cc?'cc':'bcc';d[field+'Visible']=!d[field+'Visible'];if(d[field])d[field+'Visible']=true;paint();dialog.querySelector(cc?'#assistantCc':'#assistantBcc')?.focus();}
    if(b.id==='startFollowup'){if(!approve(c))return;const ready=chosen().map(lead=>getConversation(lead)).filter(item=>!item.messages.length&&item.status==='not_started');for(const item of ready)flushRecipientInputs(item.nextAction.draft);const invalid=ready.find(item=>!validateEmailDraft(item,item.nextAction.draft).ok);if(invalid){notify('Check the email and recipients for '+invalid.lead.business+'.');return;}let count=0;for(const item of ready){item.nextAction.draft.reviewed=true;if(runNextAction(item,item.nextAction.id).ok)count++;}notify(`${count} first emails simulated. Follow-ups are scheduled automatically.`);navigate=true;close();}
    if(b.id==='toggleFullHistory'){const key=c.marketKey+':'+c.id;fullThreads.has(key)?fullThreads.delete(key):fullThreads.add(key);paint();}
    if(b.id==='pauseConversation'){const result=c.status==='paused'?resumeConversation(c):pauseConversation(c);notify(result.message);paint();}
    if(b.id==='saveResponse'){if(!approve(c))return;notify('Email and recipients approved for the demo.');paint();}
    if(b.id==='sendManualReply'){if(!approve(c))return;const result=runNextAction(c,c.nextAction.id);notify(result.message);if(result.ok&&c.control==='human'){createManualReply(c);c.nextAction.draft.channel=c.activeChannel||'email';}paint(true);}
    if(b.id==='composeReply'||b.id==='takeOverConversation'){beginReply(c);}
    if(b.id==='saveActionTime'){const result=rescheduleAction(c,dialog.querySelector('#actionDate').value,dialog.querySelector('#actionTime').value);notify(result.message);paint();}
  });
  dialog.addEventListener('change',event=>{const id=event.target.dataset.assistantToggle;if(!id)return;event.target.checked?selected.add(id):selected.delete(id);paint();});
  dialog.addEventListener('close',()=>{onClose(new Set(selected),{single});if(navigate){onSchedule();return;}const target=opener?.isConnected?opener:openerSelector?document.querySelector(openerSelector):null;(target?.getClientRects().length?target:document.querySelector('.followups-tabs button.active')||document.querySelector('#aiAssistantButton')).focus();});
  return {open({leads,ids=[],leadId}){items=leads;selected=leadId?new Set([leadId]):new Set(ids.filter(id=>items.some(lead=>lead.id===id&&contactEligible(lead))));if(!selected.size)items.filter(contactEligible).slice(0,3).forEach(lead=>selected.add(lead.id));single=Boolean(leadId);current=leadId||chosen()[0]?.id;opener=document.activeElement;openerSelector=opener?.id?`#${opener.id}`:opener?.dataset.scheduleTask?`[data-schedule-task="${opener.dataset.scheduleTask}"]`:'';navigate=false;dialog.innerHTML='';paint();dialog.showModal();dialog.querySelector('#closeAssistant').focus();},refresh(){if(dialog.open)paint();}};
}

return {contactEligible,eligibilityReason,createContactAssistant};
})();
demoModules["schedule.js"] = (()=>{
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const views=new Map();
const group=c=>c.status==='stopped'?'done':c.control==='human'||c.status==='needs_human'||(c.nextAction?.draft&&(c.nextAction.draft.editing||c.mode==='review'&&!c.nextAction.draft.reviewed))?'attention':'upcoming';
const action=c=>c.control==='human'?'You’re handling this':c.status==='paused'?'Follow-up paused':c.status==='stopped'?'No further contact':c.status==='needs_human'?'Review pricing request':c.nextAction?.draft?.editing?'Approve edited email':({initial:'Send introduction',reply:'Reply to customer',check_in:'Send a check-in',wake_up:'Check back as requested',reassess:'Follow up if no reply'}[c.nextAction?.kind]||'Waiting for reply');
const when=c=>!c.nextAction?.date?'—':`${new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(c.nextAction.date+'T12:00:00Z'))} · ${c.nextAction.time}`;
const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const monday=d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
function renderSchedule(container,{leads,marketKey,getConversation,onOpenDraft,autopilot}){
  if(!views.has(marketKey))views.set(marketKey,{group:'upcoming',calendar:false,week:null});
  const ui=views.get(marketKey),controller=new AbortController();let lastUpdate='';
  const all=()=>leads.map(getConversation).filter(c=>c.messages.length);
  function row(c,calendar=false){return `<button class="${calendar?'schedule-event':'followup-item'}" data-schedule-task="${c.id}" data-status="${c.status}"><span class="followup-person"><strong>${esc(c.lead.business)}</strong><small>${esc(c.lead.contact.name)}</small></span><span class="followup-action"><strong>${esc(action(c))}</strong></span><span class="followup-when">${esc(when(c))}</span></button>`;}
  function paint(){
    const focus=container.contains(document.activeElement)?document.activeElement:null;
    const selector=focus?.id?`#${focus.id}`:focus?.dataset.followupGroup?`[data-followup-group="${focus.dataset.followupGroup}"]`:focus?.dataset.scheduleWeek?`[data-schedule-week="${focus.dataset.scheduleWeek}"]`:'';
    const data=all(),items=data.filter(c=>group(c)===ui.group).sort((a,b)=>(a.nextAction?.date||'9999').localeCompare(b.nextAction?.date||'9999'));
    if(!ui.week)ui.week=monday(items.find(c=>c.nextAction?.date)?.nextAction.date||'2026-12-02');
    const paused=autopilot.isPaused(marketKey),days=Array.from({length:7},(_,i)=>plus(ui.week,i));
    container.innerHTML=`<section class="simple-followups" aria-labelledby="scheduleHeading"><div class="followups-heading"><div><h1 id="scheduleHeading">Follow-ups</h1><small>Live demo · simulated mailbox</small></div><div class="followups-controls"><span class="running-indicator ${paused?'paused':''}">${paused?'Paused':'Running automatically'}</span><button class="small-button" id="pauseAutomation">${paused?'Resume':'Pause'}</button><button class="icon-button" id="toggleFollowupCalendar" ${ui.group==='upcoming'?'':'hidden'} aria-label="${ui.calendar?'Show list':'Show calendar'}" aria-pressed="${ui.calendar}"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="${ui.calendar?'M4 6h16M4 12h16M4 18h16':'M3 5h18v16H3ZM7 2v6m10-6v6M3 10h18'}"/></svg></button></div></div><div class="followups-tabs" role="group" aria-label="Follow-up groups">${[['upcoming','Automatic'],['attention','Needs you'],['done','Finished']].map(([id,label])=>`<button class="${ui.group===id?'active':''}" data-followup-group="${id}" aria-pressed="${ui.group===id}">${label}<span>${data.filter(c=>group(c)===id).length}</span></button>`).join('')}</div><p class="followups-update" role="status">${esc(lastUpdate||'Next steps are already scheduled.')}</p>
    ${ui.calendar?`<div class="schedule-week-nav"><button class="small-button" data-schedule-week="-7" aria-label="Previous week">‹</button><strong>${ui.week} – ${days[6]}</strong><button class="small-button" data-schedule-week="7" aria-label="Next week">›</button></div><div class="schedule-calendar-scroll"><div class="schedule-grid">${days.map(day=>`<section class="schedule-day"><h3 class="schedule-day-header">${new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'))}</h3>${items.filter(c=>c.nextAction?.date===day).map(c=>row(c,true)).join('')}</section>`).join('')}</div></div>`:`<div class="followups-table"><div class="followups-table-header"><span>Business</span><span>Next step</span><span>When</span></div>${items.map(c=>row(c)).join('')||`<div class="schedule-empty">${ui.group==='attention'?'Nothing needs your attention.':ui.group==='done'?'No finished conversations.':'No upcoming follow-ups.'}</div>`}</div>`}</section>`;
    if(selector)container.querySelector(selector)?.focus();
  }
  container.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;
    if(b.dataset.scheduleTask)onOpenDraft(b.dataset.scheduleTask);
    if(b.dataset.followupGroup){ui.group=b.dataset.followupGroup;if(ui.group!=='upcoming')ui.calendar=false;paint();}
    if(b.id==='pauseAutomation'){autopilot.toggle(marketKey);paint();}
    if(b.id==='toggleFollowupCalendar'){ui.calendar=!ui.calendar;if(ui.calendar)ui.week=null;paint();}
    if(b.dataset.scheduleWeek){ui.week=plus(ui.week,Number(b.dataset.scheduleWeek));paint();}
  },{signal:controller.signal});
  paint();return{refresh(message){if(message)lastUpdate=message;paint();},destroy(){controller.abort();}};
}

return {renderSchedule};
})();
demoModules["app.js"] = (()=>{
const { markets, leads, industries, signalTypes, makeDraft } = demoModules["data.js"];
const { createOpportunityMap } = demoModules["map.js"];
const { createContactAssistant, contactEligible, eligibilityReason } = demoModules["assistant.js"];
const { renderSchedule } = demoModules["schedule.js"];
const { getConversation } = demoModules["conversations.js"];
const { createDemoAutopilot } = demoModules["autopilot.js"];
const { createCompanyMailboxSettings } = demoModules["mailbox.js"];
const { downloadDemoCsv } = demoModules["exports.js"];
const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const paths = {
  calendar:'M3 5h18v16H3ZM7 2v6m10-6v6M3 10h18M7 14h3m4 0h3',
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  signal:'M4 18v-4m5 4V9m5 9V5m5 13V2',folder:'M3 7h6l2 2h10v11H3ZM3 7V4h6l2 3',
  image:'M3 3h18v18H3ZM3 16l6-6 5 5 3-3 4 4M15 7h.01',layout:'M3 3h18v18H3ZM3 9h18M9 9v12',
  settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z',
  help:'M9 8a3 3 0 0 1 6 0c0 2-3 2-3 5m0 4h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20',
  panel:'M3 4h18v16H3ZM9 4v16',reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6',bookmark:'M6 3h12v18l-6-4-6 4Z',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  chevron:'m6 9 6 6 6-6',arrow:'M5 12h14m-5-5 5 5-5 5',users:'M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M17 4a4 4 0 0 1 0 7m3 10v-3a4 4 0 0 0-3-4',
  search:'M21 21l-5-5M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14',
  'filter-x':'M3 4h18l-7 8v8l-4-2v-6ZM17 15l5 5m0-5-5 5',map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',close:'m6 6 12 12M18 6 6 18',
  mail:'M3 5h18v14H3ZM3 5l9 7 9-7',check:'m5 12 4 4L19 6',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  globe:'M3 12h18M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18',
  sparkles:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM21 3v4m-2-2h4',
  copy:'M8 8h13v13H8ZM16 4V2H2v14h2',external:'M14 3h7v7m0-7L10 14M10 3H3v18h18v-7',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.signal}"/></svg>`;
function icons(root=document) { root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); }); }
const state = { market:'austin', tab:location.hash==='#follow-ups'?'schedule':'opportunities', quick:'priority', view:'map', mobileView:'list', query:'', industry:'all', type:'all', window:'all', emailOnly:false, sort:'quality', selected:null, saved:new Set(), searchSaved:false, areaIds:null, drawerLead:null, drawerTab:'overview', drafts:new Map(), map:null, mapPosition:null, trigger:null, batchSelected:new Set(), schedule:null };
let toastTimer;
function notify(message) { clearTimeout(toastTimer); $('#toast').textContent=message; $('#toast').hidden=false; toastTimer=setTimeout(() => { $('#toast').hidden=true; },3200); }
function market() { return markets.find(item => item.id === state.market); }
function listForMarket(marketId=state.market) {
  const active=markets.find(item=>item.id===marketId); if(active.status==='unsupported') return [];
  if(active.id==='austin') return leads;
  const street = active.id==='seattle' ? ['Pine St','Broadway','E Pike St','12th Ave'] : ['Market St','Valencia St','Hayes St','Divisadero St'];
  return leads.slice(0,active.status==='partial'?6:9).map((lead,index) => ({ ...lead, city:`${active.name}, ${active.code}`, address:`${120+index*17} ${street[index%street.length]} · Demo location`, lat:active.center[0]+(lead.lat-30.2672), lng:active.center[1]+(lead.lng+97.7431), reason:lead.reason.replaceAll('Austin',active.name) }));
}
function matching(ignoreArea=false) {
  return listForMarket().filter(lead => {
    const text=`${lead.business} ${lead.address} ${lead.contact.name} ${lead.type}`.toLowerCase();
    return (!state.query || text.includes(state.query.toLowerCase())) && (state.industry==='all'||lead.industry===state.industry) && (state.type==='all'||lead.type===state.type) && (state.window==='all'||(state.window==='45-120'&&lead.daysUntilOpening>=45&&lead.daysUntilOpening<=120)||(state.window==='0-44'&&lead.daysUntilOpening<45)||(state.window==='121-180'&&lead.daysUntilOpening>=121&&lead.daysUntilOpening<=180)) && (!state.emailOnly||Boolean(lead.contact.email&&lead.contact.verified)) && (state.quick==='all'||state.quick==='saved'&&state.saved.has(lead.id)||state.quick==='priority'&&lead.score>=55&&lead.vendorStage==='Early procurement') && (ignoreArea||!state.areaIds||state.areaIds.includes(lead.id));
  }).sort((a,b) => state.sort==='newest'?b.eventDate.localeCompare(a.eventDate)||b.score-a.score:b.score-a.score);
}
function findLead(id) { return listForMarket().find(lead=>lead.id===id)||leads.find(lead=>lead.id===id); }
function date(value) { return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'}).format(new Date(`${value}T12:00:00Z`)); }
function initials(name) { return name.split(' ').slice(0,2).map(part=>part[0]).join(''); }
function scoreClass(score) { return score>=75?'hot':score>=55?'review':'nurture'; }
function draftFor(lead,marketKey=state.market) {
  const key=`${marketKey}:${lead.id}`;
  if(!state.drafts.has(key)) state.drafts.set(key,{ versions:[{...makeDraft(lead,0),edited:false,reviewed:false}],active:0,needsUpdate:false });
  return state.drafts.get(key);
}
function contactStatus(lead) { return !lead.contact.email?'<span class="status-pill missing">Email unavailable</span>':lead.contact.verified?`<span class="status-pill verified">${icon('check')}Verified email</span>`:'<span class="status-pill">Email unverified</span>'; }
function savedButton(lead) { return `<button class="icon-button favorite ${state.saved.has(lead.id)?'is-saved':''}" data-save="${lead.id}" aria-label="${state.saved.has(lead.id)?'Unsave':'Save'} ${escape(lead.business)}" aria-pressed="${state.saved.has(lead.id)}">${icon('bookmark')}</button>`; }
function setSelected(id) {
  state.selected=id;
  document.querySelectorAll('.lead-card').forEach(card=>card.classList.toggle('selected',card.dataset.id===id));
  state.map?.select(id);
}
function toggleSaved(id) { if(state.saved.has(id)) state.saved.delete(id); else state.saved.add(id); render(); }
function render() {
  state.map?.destroy(); state.map=null; state.schedule?.destroy(); state.schedule=null;
  const active=market(); const items=matching();
  $('#marketName').textContent=`${active.name}, ${active.code}`;
  $('#coveragePill').textContent=active.label;
  $('#coveragePill').className=`coverage-pill ${active.status}`;
  $('#coverageCopy').textContent=active.id==='austin'?'City area · Demo coverage':'Demo coverage scenario';
  const alert=$('#coverageAlert'); alert.hidden=active.status==='covered'; alert.className=`coverage-alert ${active.status}`;
  if(active.status==='partial') alert.innerHTML=`${icon('globe')}<span><strong>Only part of this market is covered.</strong> The shaded boundary illustrates available neighborhoods. Outside it, no data does not mean no opportunity.</span>`;
  if(active.status==='delayed') alert.innerHTML=`${icon('clock')}<span><strong>Latest update is delayed.</strong> Showing the last demo snapshot from Dec 1. These records are not a live feed.</span><button class="small-button" id="tryRefresh">Try refresh</button>`;
  if(active.status==='unsupported') alert.innerHTML=`${icon('globe')}<span><strong>This market isn't covered.</strong> We won't report an uncovered city as zero opportunities.</span>`;
  $('#tryRefresh')?.addEventListener('click',()=>notify('Demo: update still delayed. Your last available snapshot is preserved.'));
  $('#navCount').textContent=items.length;
  $('#savedCount').textContent=state.saved.size;
  $('#resultCount').textContent=active.status==='unsupported'?'Market unavailable':`${items.length} demo ${items.length===1?'match':'matches'}`;
  $('#draftCount').textContent=items.filter(lead=>lead.contact.email).length;
  for(const tab of ['opportunities','contacts','schedule']) { const button=$(`#${tab}Tab`); button.classList.toggle('active',state.tab===tab); button.setAttribute('aria-selected',String(state.tab===tab)); }
  $('#workspaceContent').setAttribute('aria-labelledby',`${state.tab}Tab`);
  document.querySelectorAll('[data-quick]').forEach(button=>button.classList.toggle('active',state.quick===button.dataset.quick));
  $('#mapView').classList.toggle('active',state.view==='map'); $('#mapView').setAttribute('aria-pressed',String(state.view==='map'));
  $('#listView').classList.toggle('active',state.view==='list'); $('#listView').setAttribute('aria-pressed',String(state.view==='list'));
  $('.display-switch').hidden=state.tab!=='opportunities'; $('.mobile-view-switch').hidden=state.tab!=='opportunities';
  $('#filterForm').hidden=state.tab==='schedule'; $('.results-toolbar').hidden=state.tab==='schedule';
  $('#exportList').hidden=state.tab==='schedule';
  $('#exportList').disabled=active.status==='unsupported'||(!matching().length&&!state.batchSelected.size);
  $('#exportList').textContent=state.tab==='contacts'?(state.batchSelected.size?`Export selected (${state.batchSelected.size})`:'Export contacts CSV'):'Export opportunities CSV';
  $('#savedSearch').innerHTML=icon('bookmark')+(state.searchSaved?'Search saved':'Save this search');
  renderChips(); if(state.tab==='schedule') $('#activeFilters').hidden=true;
  const content=$('#workspaceContent'); content.dataset.mobileView=state.mobileView;
  if(active.status==='unsupported') {
    content.innerHTML=`<div class="empty-state uncovered-state"><span class="empty-icon">${icon('globe')}</span><span class="badge">Not covered</span><h2>${escape(active.name)} isn't available yet</h2><p>Your location isn't the problem. Opportunity discovery is currently available only in selected markets.</p><div class="empty-actions"><button class="button primary" id="chooseMarket">Explore covered markets</button></div><small class="muted">Prototype coverage scenario · No actual availability announcement</small></div>`;
    $('#chooseMarket').onclick=openCoverage; return;
  }
  $('.page-heading').hidden=state.tab==='schedule';
  $('.demo-footnote').hidden=state.tab==='schedule';
  if(state.tab==='schedule') {
    autopilot.start(state.market);
    state.schedule=renderSchedule(content,{leads:listForMarket().filter(contactEligible),marketKey:state.market,getConversation:conversationFor,autopilot,onOpenDraft:id=>{if(id)document.querySelector(`[data-schedule-task="${id}"]`)?.focus();openAssistant(id);}});return;
  }
  if(!items.length && (!state.areaIds || state.tab==='contacts')) {
    content.innerHTML=`<div class="empty-state"><span class="empty-icon">${icon(state.quick==='saved'?'bookmark':'search')}</span><h2>${state.quick==='saved'?'Your saved opportunities will appear here':'No opportunities match these filters'}</h2><p>${state.quick==='saved'?'Save a business from the map or list to build your shortlist.':'This market is covered. Try a wider opening window or clear a filter.'}</p><button class="button primary" id="resetEmpty">${state.quick==='saved'?'Discover opportunities':'Clear filters'}</button></div>`;
    $('#resetEmpty').onclick=clearFilters; return;
  }
  if(state.tab==='contacts') { renderContacts(items); return; }
  content.innerHTML=`<div class="opportunity-layout ${state.view==='list'?'list-only':''}" data-mobile-view="${state.mobileView}"><div class="opportunity-list" aria-label="Demo opportunity results">${items.map(lead=>`<article class="lead-card ${lead.id===state.selected?'selected':''}" data-id="${lead.id}"><div class="lead-top"><span class="badge">${escape(lead.type)}</span>${savedButton(lead)}</div><button class="lead-select" data-select="${lead.id}"><span class="lead-name">${escape(lead.business)}</span><span class="score-badge ${scoreClass(lead.score)}">${lead.score}</span></button><p class="lead-meta">${icon('pin')}${escape(lead.address)}</p><p class="lead-reason">${escape(lead.reason)}</p><div class="lead-timing"><span>${icon('clock')}Opening ${date(lead.openingDate)}</span><span>${escape(lead.vendorStage)}</span></div><div class="lead-bottom"><span class="contact-ready">${icon('users')}${lead.contact.email?'Contact available':'Contact needs research'}</span><button class="small-button" data-open="${lead.id}">View details ${icon('arrow')}</button></div></article>`).join('')}</div>${state.view==='map'?'<div class="map-panel" id="opportunityMap"></div>':''}</div>`;
  if(!items.length) $('.opportunity-list').innerHTML='<div class="empty-state"><h2>No matches in this area</h2><p>Pan the map and search another area, or clear the area filter.</p><button class="button secondary" data-remove="areaIds">Clear area filter</button></div>';
  if(state.view==='map') state.map=createOpportunityMap($('#opportunityMap'),{ leads:matching(true),market:active,position:state.mapPosition,onViewportChange:value=>{state.mapPosition=value;},selectedId:items.some(lead=>lead.id===state.selected)?state.selected:null,onSelect:id=>{state.selected=id;document.querySelectorAll('.lead-card').forEach(card=>card.classList.toggle('selected',card.dataset.id===id));},onDetails:id=>openDrawer(id,'overview'),onSearchArea:ids=>{state.areaIds=ids;render();notify(`Showing ${ids.length} demo opportunities within the selected map area.`);} });
}
function renderContacts(items) {
  $('#exportList').textContent=state.batchSelected.size?`Export selected (${state.batchSelected.size})`:'Export contacts CSV';
  $('#workspaceContent').innerHTML=`<div class="contacts-wrap"><div class="bulk-toolbar" id="bulkToolbar" ${state.batchSelected.size?'':'hidden'}><strong>${state.batchSelected.size} contacts selected</strong><button class="button primary" id="batchReview">Start follow-up</button><button class="small-button" id="batchClear">Clear selection</button></div><div class="contact-intro"><span>${icon('sparkles')}Prewritten first-contact emails, ready to review</span><span class="muted">Fictional people · example.com addresses</span></div><div class="table-scroll"><table class="contact-table"><thead><tr><th class="contact-select-cell"><input class="bulk-select" type="checkbox" id="contactSelectAll" aria-label="Select all eligible contacts in this view" ${items.filter(contactEligible).length&&items.filter(contactEligible).every(lead=>state.batchSelected.has(lead.id))?'checked':''}></th><th>Contact</th><th>Company & opportunity</th><th>Email</th><th>Contact role</th><th>Email & conversation</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${items.map(lead=>{const draft=state.drafts.get(`${state.market}:${lead.id}`);const current=draft?.versions[draft.active];return `<tr class="contact-row ${state.selected===lead.id?'selected':''}" data-id="${lead.id}"><td class="contact-select-cell"><input type="checkbox" class="bulk-select" data-batch-select="${lead.id}" aria-label="Select ${escape(lead.contact.name)}" title="${escape(eligibilityReason(lead))}" ${state.batchSelected.has(lead.id)?'checked':''} ${contactEligible(lead)?'':'disabled'}></td><td><button class="contact-name" data-contact="${lead.id}"><span class="contact-avatar">${initials(lead.contact.name)}</span><span><strong>${escape(lead.contact.name)}</strong><small>${escape(lead.contact.role)}</small></span></button></td><td><strong>${escape(lead.business)}</strong><small>${escape(lead.type)} · ${escape(lead.city)}</small></td><td>${lead.contact.email?`<span class="contact-email">${escape(lead.contact.email)}</span>`:'<span class="muted">Not found</span>'}${contactStatus(lead)}</td><td><span class="badge">${escape(lead.contact.kind)}</span></td><td><button class="small-button" data-contact="${lead.id}">${icon('mail')}${!lead.contact.email?'Preview only':current?.reviewed?'Reviewed':current?.edited?'Edited':'Ready to review'}</button>${contactEligible(lead)?`<button class="small-button" data-conversation="${lead.id}">View conversation</button>`:''}</td><td>${savedButton(lead)}</td></tr>`;}).join('')}</tbody></table></div></div>`;
  const eligible=items.filter(contactEligible);const count=eligible.filter(lead=>state.batchSelected.has(lead.id)).length;
  $('#contactSelectAll').indeterminate=count>0&&count<eligible.length;
  $('#contactSelectAll').disabled=!eligible.length;
  $('#contactSelectAll').onchange=event=>{eligible.forEach(lead=>event.target.checked?state.batchSelected.add(lead.id):state.batchSelected.delete(lead.id));renderContacts(items);$('#contactSelectAll').focus();};
  document.querySelectorAll('[data-batch-select]').forEach(input=>input.onchange=()=>{input.checked?state.batchSelected.add(input.dataset.batchSelect):state.batchSelected.delete(input.dataset.batchSelect);const id=input.dataset.batchSelect;renderContacts(items);document.querySelector(`[data-batch-select="${id}"]`).focus();});
  $('#batchReview').onclick=()=>openAssistant();$('#batchClear').onclick=()=>{state.batchSelected.clear();renderContacts(items);$('#contactSelectAll').focus();};
}
function renderChips() {
  const values=[];
  if(state.industry!=='all') values.push(['industry',state.industry]);
  if(state.type!=='all') values.push(['type',state.type]);
  if(state.window!=='all') values.push(['window',`Opening: ${state.window} days`]);
  if(state.emailOnly) values.push(['emailOnly','Verified email']);
  if(state.areaIds) values.push(['areaIds','Selected map area']);
  $('#activeFilters').innerHTML=values.map(([key,label])=>`<button class="filter-chip" data-remove="${key}" aria-label="Remove ${escape(label)} filter">${escape(label)} ×</button>`).join('');
  $('#activeFilters').hidden=!values.length;
}
function clearFilters() {
  Object.assign(state,{query:'',industry:'all',type:'all',window:'all',emailOnly:false,quick:'priority',areaIds:null});
  $('#searchInput').value=''; $('#industryFilter').value='all'; $('#typeFilter').value='all'; $('#windowFilter').value='all'; $('#emailFilter').checked=false; render();
}
function changeMarket(id) {
  state.market=id;state.batchSelected.clear();state.areaIds=null;state.selected=null;state.searchSaved=false;state.mapPosition=null;
  closeDrawer();$('#marketMenu').hidden=true;$('#marketButton').setAttribute('aria-expanded','false');
  if($('#coverageDialog').open) $('#coverageDialog').close();
  render();
}
function openCoverage() { $('#coverageDialog').showModal(); $('#closeCoverage').focus(); }
function openDrawer(id,tab='overview') {
  state.trigger=document.activeElement; state.drawerLead=id; state.drawerTab=tab; state.selected=id;
  state.map?.select(id); $('#detailDrawer').hidden=false; $('#drawerBackdrop').hidden=false;
  document.body.classList.add('drawer-open'); renderDrawer(); $('#detailDrawer .close-drawer').focus();
}
function closeDrawer() {
  const wasOpen=!$('#detailDrawer').hidden; const closedId=state.drawerLead;
  $('#detailDrawer').hidden=true; $('#drawerBackdrop').hidden=true; document.body.classList.remove('drawer-open'); state.drawerLead=null;
  if(wasOpen&&state.tab==='contacts')render();
  if(state.trigger?.isConnected) state.trigger.focus();
  else if(wasOpen&&closedId) document.querySelector(`[data-contact="${closedId}"]`)?.focus();
}
function renderDrawer() {
  const lead=findLead(state.drawerLead); if(!lead)return;
  const drawer=$('#detailDrawer');
  const focused=drawer.contains(document.activeElement)?document.activeElement:null;
  const focusedId=focused?.id;const focusedTab=focused?.dataset.detailTab;
  drawer.innerHTML=`<div class="drawer-header"><div><span class="section-label">${escape(lead.type)}</span><h2>${escape(lead.business)}</h2><p class="muted">${escape(lead.city)} · Fictional demo record</p></div><button class="icon-button close-drawer" aria-label="Close opportunity details">${icon('close')}</button></div><div class="detail-tabs" role="tablist" aria-label="Opportunity detail tabs"><button class="${state.drawerTab==='overview'?'active':''}" role="tab" aria-selected="${state.drawerTab==='overview'}" aria-controls="drawerBody" data-detail-tab="overview">Overview</button><button class="${state.drawerTab==='contact'?'active':''}" role="tab" aria-selected="${state.drawerTab==='contact'}" aria-controls="drawerBody" data-detail-tab="contact">Contact & email</button><button class="${state.drawerTab==='evidence'?'active':''}" role="tab" aria-selected="${state.drawerTab==='evidence'}" aria-controls="drawerBody" data-detail-tab="evidence">Evidence</button></div><div class="drawer-body" id="drawerBody" role="tabpanel"></div><div class="drawer-footer"><span class="muted">Local preview only. No emails are sent.</span><button class="small-button" id="drawerSave">${icon('bookmark')}${state.saved.has(lead.id)?'Saved':'Save opportunity'}</button></div>`;
  drawer.querySelector('.close-drawer').onclick=closeDrawer;
  drawer.querySelectorAll('[data-detail-tab]').forEach(button=>button.onclick=()=>{state.drawerTab=button.dataset.detailTab;renderDrawer();});
  $('#drawerSave').onclick=()=>{if(state.saved.has(lead.id))state.saved.delete(lead.id);else state.saved.add(lead.id);render();renderDrawer();};
  const body=$('#drawerBody');
  if(state.drawerTab==='overview') {
    body.innerHTML=`<section class="drawer-section"><div class="priority-summary"><span class="score-badge ${scoreClass(lead.score)}">${lead.score}</span><div><strong>${lead.score>=75?'Worth reaching out now':lead.score>=55?'A promising next conversation':'Keep watching this opportunity'}</strong><p class="muted">Contact priority · Demo assessment</p></div></div><p class="detail-reason">${escape(lead.reason)}</p></section><section class="drawer-section"><h3>Why now</h3><div class="facts-grid"><div class="fact"><span>Expected opening</span><strong>${date(lead.openingDate)}, ${lead.openingDate.slice(0,4)}</strong></div><div class="fact"><span>Procurement stage</span><strong>${escape(lead.vendorStage)}</strong></div><div class="fact"><span>Industry</span><strong>${escape(lead.industry)}</strong></div><div class="fact"><span>Assessment confidence</span><strong>${escape(lead.confidence)}</strong></div></div><p class="inference-note">Procurement stage is an estimate from the demo evidence, not confirmation that a supplier hasn't been selected.</p></section><section class="drawer-section"><h3>Recommended contact</h3><div class="contact-card"><span class="contact-avatar">${initials(lead.contact.name)}</span><div><strong>${escape(lead.contact.name)}</strong><p>${escape(lead.contact.role)} · ${escape(lead.contact.kind)}</p>${contactStatus(lead)}</div></div><button class="button primary full" id="reviewEmail">${icon('mail')}Review contact & email</button></section><section class="drawer-section"><h3>Latest signal</h3><div class="evidence-item"><span class="evidence-dot"></span><div><strong>${escape(lead.evidence[0].title)}</strong><p>${escape(lead.evidence[0].detail)}</p><small>${date(lead.evidence[0].date)} · Illustrative source</small></div></div></section>`;
    $('#reviewEmail').onclick=()=>{state.drawerTab='contact';renderDrawer();};
  } else if(state.drawerTab==='evidence') {
    body.innerHTML=`<section class="drawer-section"><h3>What supports this opportunity</h3><p class="muted">All records below are fictional examples for reviewing the interface.</p>${lead.evidence.map(item=>`<div class="evidence-item"><span class="evidence-dot"></span><div><span class="section-label">${escape(item.type)} · ${date(item.date)}</span><strong>${escape(item.title)}</strong><p>${escape(item.detail)}</p><span class="badge">Illustrative evidence</span></div></div>`).join('')}</section><section class="drawer-section"><h3>How we interpret it</h3><p>${escape(lead.vendorStage)} · ${escape(lead.confidence)} confidence</p><p class="inference-note">A general contractor or architect is not automatically a signage supplier. An absent sign permit is not proof of an open purchasing decision.</p></section>`;
  } else renderEmail(lead,body);
  const restore=focusedId?document.getElementById(focusedId):focusedTab?drawer.querySelector(`[data-detail-tab="${focusedTab}"]`):null;
  if(focused)(restore||drawer.querySelector('.close-drawer')).focus();
}
function renderEmail(lead,body) {
  const draft=draftFor(lead); const version=draft.versions[draft.active];
  body.innerHTML=`<section class="drawer-section"><div class="contact-card"><span class="contact-avatar">${initials(lead.contact.name)}</span><div><strong>${escape(lead.contact.name)}</strong><p>${escape(lead.contact.role)} · ${escape(lead.contact.kind)}</p></div></div><div class="contact-details"><span>${icon('mail')}${lead.contact.email?escape(lead.contact.email):'No email available'}</span><span>${escape(lead.contact.phone || 'Phone not provided')}</span>${contactStatus(lead)}</div><p class="contact-source">Demo source: business website contact page · Checked Dec 2</p></section><section class="drawer-section"><div class="draft-meta"><span class="draft-label">${icon('sparkles')}Email draft</span><span class="badge">Prewritten demo</span></div><p class="draft-basis">Based on ${escape(lead.business)}'s ${escape(lead.type.toLowerCase())} and ${escape(lead.contact.role.toLowerCase())} role.</p>${!lead.contact.email?'<div class="evidence-update">No verified recipient. You can preview and edit the message; no address is invented.</div>':''}${draft.needsUpdate?'<div class="evidence-update" id="evidenceUpdate"><strong>Contact evidence has changed.</strong><p>Your edits are safe. Prepare a separate suggested version to review.</p><button class="small-button" id="newSuggestedDraft">Prepare updated version</button></div>':''}<div class="draft-version-row"><label for="draftVersion">Version</label><select id="draftVersion">${draft.versions.map((item,index)=>`<option value="${index}" ${index===draft.active?'selected':''}>Version ${index+1}${item.edited?' · Edited':''}</option>`).join('')}</select><span class="draft-save-status" id="draftSaveStatus">${version.edited?'Edits kept in this demo':version.reviewed?'Reviewed in this demo':'Ready for your review'}</span></div><div class="draft-field"><label for="emailSubject">Subject</label><input id="emailSubject" value="${escape(version.subject)}" autocomplete="off"></div><div class="draft-field"><label for="emailBody">Message</label><textarea id="emailBody" rows="11">${escape(version.body)}</textarea></div><div class="draft-actions"><button class="button primary" id="copyEmail">${icon('copy')}Copy email</button><button class="button secondary" id="markReviewed">${icon('check')}${version.reviewed?'Reviewed':'Mark reviewed'}</button></div><div class="draft-alternatives"><button class="small-button" id="shorterDraft">Create shorter version</button><button class="small-button" id="simulateUpdate">Try evidence update</button></div></section>`;
  const trackEdit=()=>{version.subject=$('#emailSubject').value;version.body=$('#emailBody').value;version.edited=true;version.reviewed=false;$('#draftSaveStatus').textContent='Edits kept in this demo';$('#markReviewed').innerHTML=icon('check')+'Mark reviewed';};
  $('#emailSubject').oninput=trackEdit;$('#emailBody').oninput=trackEdit;
  $('#draftVersion').onchange=event=>{draft.active=Number(event.target.value);renderDrawer();};
  $('#copyEmail').onclick=async()=>{const text=`Subject: ${version.subject}\n\n${version.body}`;try{await navigator.clipboard.writeText(text);notify('Email copied. No message was sent.');}catch{$('#emailBody').focus();$('#emailBody').select();notify('Select and copy the email text. Clipboard access is unavailable.');}};
  $('#markReviewed').onclick=()=>{version.reviewed=true;$('#markReviewed').innerHTML=icon('check')+'Reviewed';$('#draftSaveStatus').textContent='Reviewed in this demo';notify('Draft marked reviewed in this preview.');};
  const addVersion=variant=>{draft.versions.push({...makeDraft(lead,variant),edited:false,reviewed:false});draft.active=draft.versions.length-1;draft.needsUpdate=false;renderDrawer();};
  $('#shorterDraft').onclick=()=>addVersion(1);
  $('#simulateUpdate').onclick=()=>{draft.needsUpdate=true;renderDrawer();};
  $('#newSuggestedDraft')?.addEventListener('click',()=>addVersion(2));
}


function initialDraftFor(lead,key=state.market) {const draft=draftFor(lead,key);return draft.versions[draft.active];}
function conversationForMarket(lead,key) {return getConversation({marketKey:key,lead,initialDraft:initialDraftFor(lead,key)});}
function conversationFor(lead) {return conversationForMarket(lead,state.market);}
const companyMailboxSettings=createCompanyMailboxSettings();
const autopilot=createDemoAutopilot({getConversations:key=>listForMarket(key).filter(contactEligible).map(lead=>conversationForMarket(lead,key)),onChange:({marketKey,message})=>{if(state.market!==marketKey)return;state.schedule?.refresh(message);assistant.refresh();}});
window.addEventListener('pagehide',()=>autopilot.destroy());
const assistant=createContactAssistant({getConversation:conversationFor,notify,onClose:(ids,{single=false}={})=>{if(!single)state.batchSelected=ids;if(state.tab==='contacts'||state.tab==='schedule')render();},onSchedule:()=>{state.tab='schedule';render();$('#scheduleTab').focus();}});
function openAssistant(leadId) {
  if(!$('#detailDrawer').hidden)closeDrawer();
  const selectedLead=leadId?findLead(leadId):null;
  const visibleIds=new Set(matching().map(lead=>lead.id));
  const items=selectedLead||state.tab==='schedule'?listForMarket():listForMarket().filter(lead=>visibleIds.has(lead.id)||state.batchSelected.has(lead.id));
  assistant.open({leads:items,ids:[...state.batchSelected],leadId});
}

icons();
for(const industry of industries) $('#industryFilter').insertAdjacentHTML('beforeend',`<option>${escape(industry)}</option>`);
for(const type of signalTypes) $('#typeFilter').insertAdjacentHTML('beforeend',`<option>${escape(type)}</option>`);
$('#marketMenu').innerHTML=`<div class="market-menu-title">Choose a demo market</div>${markets.map(item=>`<button class="market-option" data-market="${item.id}"><span class="market-option-main"><strong>${escape(item.name)}, ${item.code}</strong><span class="coverage-pill ${item.status}">${item.label}</span></span><span class="market-option-sub">${escape(item.description)}</span></button>`).join('')}<button class="coverage-link market-menu-footer" id="allCoverage">View all demo coverage →</button>`;
$('#coverageGrid').innerHTML=markets.map(item=>`<button class="coverage-city" data-market="${item.id}"><span class="coverage-pill ${item.status}">${item.label}</span><strong>${escape(item.name)}, ${item.code}</strong><span>${escape(item.description)}</span><span class="coverage-city-action">Explore scenario →</span></button>`).join('');
$('#marketButton').onclick=()=>{const next=$('#marketMenu').hidden;$('#marketMenu').hidden=!next;$('#marketButton').setAttribute('aria-expanded',String(next));};
$('#showCoverage').onclick=openCoverage;$('#allCoverage').onclick=()=>{$('#marketMenu').hidden=true;$('#marketButton').setAttribute('aria-expanded','false');openCoverage();};
$('#closeCoverage').onclick=()=>$('#coverageDialog').close();
$('#coverageDialog').addEventListener('click',event=>{if(event.target===$('#coverageDialog'))$('#coverageDialog').close();});
$('#filterForm').onsubmit=event=>event.preventDefault();
$('#searchInput').oninput=event=>{state.query=event.target.value;state.areaIds=null;render();};
for(const [id,key] of [['industryFilter','industry'],['typeFilter','type'],['windowFilter','window'],['sortFilter','sort']]) $(`#${id}`).onchange=event=>{state[key]=event.target.value;state.areaIds=null;render();};
$('#emailFilter').onchange=event=>{state.emailOnly=event.target.checked;render();};
$('#clearFilters').onclick=clearFilters;
$('#scheduleTab').onclick=()=>{state.tab='schedule';render();};
$('#aiAssistantButton').onclick=()=>openAssistant();
$('#opportunitiesTab').onclick=()=>{state.tab='opportunities';render();};$('#contactsTab').onclick=()=>{state.tab='contacts';render();};
$('#mapView').onclick=()=>{state.view='map';render();};$('#listView').onclick=()=>{state.view='list';render();};
$('#savedSearch').onclick=()=>{state.searchSaved=!state.searchSaved;render();notify(state.searchSaved?'Search conditions saved for this demo session.':'Demo saved search removed.');};
$('#exportList').onclick=()=>{
  const kind=state.tab==='contacts'?'contacts':'opportunities';
  const rows=kind==='contacts'&&state.batchSelected.size?listForMarket().filter(lead=>state.batchSelected.has(lead.id)):matching();
  if(!rows.length){notify('No demo records match the export scope.');return;}
  const result=downloadDemoCsv({kind,leads:rows,market:market()});notify(`Exported ${result.rowCount} fictional ${kind} as CSV.`);
};
$('#resetDemo').onclick=()=>location.reload();$('#drawerBackdrop').onclick=closeDrawer;
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(button?.dataset.market) { changeMarket(button.dataset.market);return; }
  if(button?.dataset.quick) {state.quick=button.dataset.quick;state.areaIds=null;render();return;}
  if(button?.dataset.save) {toggleSaved(button.dataset.save);return;}
  if(button?.dataset.select) {setSelected(button.dataset.select);return;}
  if(button?.dataset.open) {openDrawer(button.dataset.open,'overview');return;}
  if(button?.dataset.conversation) {openAssistant(button.dataset.conversation);return;}
  if(button?.dataset.contact) {openDrawer(button.dataset.contact,'contact');return;}
  if(button?.dataset.remove) {const key=button.dataset.remove;state[key]=key==='emailOnly'?false:key==='areaIds'?null:'all';if(key==='emailOnly')$('#emailFilter').checked=false;else if(key!=='areaIds')$(`#${key==='window'?'window':key}Filter`).value='all';render();return;}
  if(button?.dataset.mobileView) {state.mobileView=button.dataset.mobileView;if(state.mobileView==='map'&&state.view!=='map'){state.view='map';render();}document.querySelectorAll('[data-mobile-view]').forEach(item=>{if(item.tagName==='BUTTON')item.classList.toggle('active',item.dataset.mobileView===state.mobileView);else item.dataset.mobileView=state.mobileView;});return;}
  if(button?.dataset.nav) { if(button.dataset.nav==='Opportunities'){state.tab='opportunities';render();}else if(['Settings','More'].includes(button.dataset.nav)){companyMailboxSettings.open();}else notify('This standalone preview includes Opportunities only.');return; }
  const row=event.target.closest('.contact-row');if(row&&!event.target.closest('button,input,label')){openDrawer(row.dataset.id,'contact');return;}
  if(!event.target.closest('.market-select-wrap')) {$('#marketMenu').hidden=true;$('#marketButton').setAttribute('aria-expanded','false');}
});
document.addEventListener('keydown',event=>{
  const modal=[...document.querySelectorAll('dialog[open]')].at(-1);
  if(event.key==='Tab'&&modal) {
    const focusable=[...modal.querySelectorAll('button,input,textarea,select,a[href]')].filter(el=>!el.disabled&&el.getClientRects().length);
    const first=focusable[0],last=focusable.at(-1);
    if(!modal.contains(document.activeElement)){event.preventDefault();first?.focus();}
    else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    return;
  }
  if(event.key==='Escape') {if(!$('#detailDrawer').hidden)closeDrawer();else{$('#marketMenu').hidden=true;$('#marketButton').setAttribute('aria-expanded','false');} }
  if(event.key==='Tab'&&!$('#aiAssistantDialog').open&&!$('#detailDrawer').hidden) {const focusable=[...$('#detailDrawer').querySelectorAll('button,input,textarea,select,a[href]')].filter(el=>!el.disabled&&!el.hidden);const first=focusable[0],last=focusable.at(-1);if(!$('#detailDrawer').contains(document.activeElement)){event.preventDefault();first.focus();}else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
});
render();

return {};
})();
})();
