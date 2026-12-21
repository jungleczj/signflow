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

export function buildDemoCsv({ kind, leads, market }) {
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

export function downloadDemoCsv(options) {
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
