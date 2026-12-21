const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const views=new Map();
const group=c=>c.status==='stopped'?'done':c.control==='human'||c.status==='needs_human'||(c.nextAction?.draft&&(c.nextAction.draft.editing||c.mode==='review'&&!c.nextAction.draft.reviewed))?'attention':'upcoming';
const action=c=>c.control==='human'?'You’re handling this':c.status==='paused'?'Follow-up paused':c.status==='stopped'?'No further contact':c.status==='needs_human'?'Review pricing request':c.nextAction?.draft?.editing?'Approve edited email':({initial:'Send introduction',reply:'Reply to customer',check_in:'Send a check-in',wake_up:'Check back as requested',reassess:'Follow up if no reply'}[c.nextAction?.kind]||'Waiting for reply');
const when=c=>!c.nextAction?.date?'—':`${new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(c.nextAction.date+'T12:00:00Z'))} · ${c.nextAction.time}`;
const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const monday=d=>plus(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
export function renderSchedule(container,{leads,marketKey,getConversation,onOpenDraft,autopilot}){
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
