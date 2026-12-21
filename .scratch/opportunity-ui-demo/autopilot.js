import { simulateReply, runNextAction, advanceSilence } from './conversations.js';

// Bounded fictional mailbox events plus a memory-only worker. No real sending,
// AI, network, storage, or automatic advancement of the general virtual clock.
const TICK_MS = 1500;
const blocked = c => c.control==='human'||c.activeChannel==='whatsapp'||['paused', 'stopped', 'needs_human'].includes(c.status);

export function createDemoAutopilot({ getConversations, onChange = () => {} } = {}) {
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
