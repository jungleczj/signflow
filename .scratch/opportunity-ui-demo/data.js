// OUR DESIGN: standalone, entirely fictional demo fixtures. No source records,
// real contacts, production imports, external calls, or persistent state.
const asOf = Date.UTC(2026, 11, 2);
const day = 24 * 60 * 60 * 1000;
const daysTo = (date) => Math.round((Date.parse(`${date}T00:00:00Z`) - asOf) / day);

export const signalTypes = [
  'New opening',
  'Relocation',
  'Rebrand',
  'Storefront renovation',
];

export const industries = [
  'Food & beverage',
  'Retail',
  'Health & wellness',
  'Personal services',
];

export const markets = [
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

export const leads = fixtures.map((lead) => ({
  ...lead,
  city: 'Austin, TX',
  daysUntilOpening: daysTo(lead.openingDate),
}));

export function makeDraft(lead, variant = 0) {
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
