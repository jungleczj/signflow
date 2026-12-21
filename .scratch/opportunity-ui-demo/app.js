import { markets, leads, industries, signalTypes, makeDraft } from './data.js';
import { createOpportunityMap } from './map.js';
import { createContactAssistant, contactEligible, eligibilityReason } from './assistant.js';
import { renderSchedule } from './schedule.js';
import { getConversation } from './conversations.js';
import { createDemoAutopilot } from './autopilot.js';
import { createCompanyMailboxSettings } from './mailbox.js';
import { downloadDemoCsv } from './exports.js';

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
