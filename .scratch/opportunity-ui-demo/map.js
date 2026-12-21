// Display-only Web Mercator basemap. Only visible viewport tiles are requested.
export function createOpportunityMap(container, { leads, market, selectedId, onSelect, onDetails, onSearchArea, position, onViewportChange }) {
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
