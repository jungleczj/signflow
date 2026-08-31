const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const evidenceRoot = path.join(__dirname, 'evidence');
const observedAt = '2026-08-31T03:29:44Z';

const sources = {
  signs: {
    key: 'austin.sign_banner_permits',
    endpoint: 'https://data.austintexas.gov/resource/8wgz-z8nv.json',
    schemaHash: 'sha256:60d7b264c600f6eb0a3399a3c1ec3a30f797972f8822d3f722689abb9022aff0',
  },
  construction: {
    key: 'austin.construction_permits.commercial',
    endpoint: 'https://data.austintexas.gov/resource/3syk-w9eu.json',
    schemaHash: 'sha256:1dc3ffdb42abf42ab786874a195342391a2221a2ac082b669dd4094447938033',
  },
  occupancy: {
    key: 'austin.certificates_of_occupancy',
    endpoint: 'https://data.austintexas.gov/resource/f9mz-m6dy.json',
    schemaHash: 'sha256:a9c4058c97094d40f6ac978567ff148678d5e70a9a2e63e6b8f95a5e7c1bd0ae',
  },
};

function buildUrl(endpoint, query) {
  const url = new URL(endpoint);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  return url.toString();
}

async function fetchRows(source, query) {
  const url = buildUrl(source.endpoint, query);
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${source.key} returned HTTP ${response.status}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error(`${source.key} did not return an array`);
  return rows;
}

function sourceEvidence(source, sourceRecordId) {
  return {
    sourceKey: source.key,
    sourceRecordId,
    url: source.endpoint,
    observedAt,
    schemaHash: source.schemaHash,
    license: 'PUBLIC_DOMAIN_US_GOVERNMENT',
  };
}

function stableText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function writeDataset(fixture, value) {
  const bytes = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
  fs.writeFileSync(path.join(evidenceRoot, fixture), bytes);
  return `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
}

function projectView(row) {
  return {
    projectId: row.project_id,
    permitNumber: row.permit_number || null,
    description: stableText(row.description),
    permitClass: row.permit_class || null,
    workClass: row.work_class || null,
    address: row.original_address1 || row.permit_location || null,
    city: row.original_city || null,
    zip: row.original_zip || null,
    issueDate: row.issue_date || null,
  };
}

async function main() {
  fs.mkdirSync(evidenceRoot, { recursive: true });

  const signRows = await fetchRows(sources.signs, {
    '$select': 'permit_id,permit_number,permit_in_date,permit_status,permit_work_type,zip_code,permit_description',
    '$where': "permit_id is not null AND permit_description is not null",
    '$order': 'permit_in_date DESC,permit_id DESC',
    '$limit': '120',
  });
  if (signRows.length < 100) throw new Error(`Only ${signRows.length} sign candidates returned`);

  const constructionRows = await fetchRows(sources.construction, {
    '$select': 'project_id,permit_number,description,permit_class,work_class,status_current,original_city,original_zip,issue_date',
    '$where': "project_id is not null AND description is not null AND permit_class_mapped='Commercial'",
    '$order': 'issue_date DESC,project_id DESC',
    '$limit': '120',
  });
  if (constructionRows.length < 100) throw new Error(`Only ${constructionRows.length} construction candidates returned`);

  const normalizeCandidates = constructionRows.slice(0, 100).map((row, index) => ({
    sampleId: `normalize-${String(index + 1).padStart(3, '0')}`,
    taskKey: 'lead.normalize_description',
    input: {
      description: stableText(row.description),
      permitClass: row.permit_class || null,
      workClass: row.work_class || null,
      city: row.original_city || null,
      zip: row.original_zip || null,
    },
    proposedLabel: null,
    labelStatus: 'REQUIRES_HUMAN_CONFIRMATION',
    source: sourceEvidence(sources.construction, row.project_id),
  }));

  const classifyCandidates = signRows.slice(0, 100).map((row, index) => ({
    sampleId: `classify-${String(index + 1).padStart(3, '0')}`,
    taskKey: 'lead.classify_signal',
    input: {
      description: stableText(row.permit_description),
      permitNumber: row.permit_number || null,
      workType: row.permit_work_type || null,
      status: row.permit_status || null,
      zip: row.zip_code || null,
    },
    proposedLabel: 'SIGN_PERMIT',
    labelStatus: 'REQUIRES_HUMAN_CONFIRMATION',
    source: sourceEvidence(sources.signs, row.permit_id),
  }));

  const occupancyRows = await fetchRows(sources.occupancy, {
    '$select': 'project_id,permit_number,description,permit_class,work_class,original_address1,original_city,original_zip,issue_date',
    '$where': "project_id is not null AND permit_class_mapped='Commercial'",
    '$order': 'issue_date DESC,project_id DESC',
    '$limit': '220',
  });
  const uniqueOccupancy = [...new Map(occupancyRows.map(row => [row.project_id, row])).values()];
  if (uniqueOccupancy.length < 151) throw new Error(`Only ${uniqueOccupancy.length} unique occupancy records returned`);

  const chosenOccupancy = uniqueOccupancy.slice(0, 150);
  const constructionById = new Map();
  for (let offset = 0; offset < chosenOccupancy.length; offset += 40) {
    const ids = chosenOccupancy.slice(offset, offset + 40).map(row => `'${row.project_id.replaceAll("'", "''")}'`).join(',');
    const matchingRows = await fetchRows(sources.construction, {
      '$select': 'project_id,permit_number,description,permit_class,work_class,original_address1,original_city,original_zip,issue_date',
      '$where': `project_id in(${ids})`,
      '$limit': '100',
    });
    for (const row of matchingRows) constructionById.set(row.project_id, row);
  }
  const matchedOccupancy = chosenOccupancy.filter(row => constructionById.has(row.project_id));
  if (matchedOccupancy.length < 150) throw new Error(`Only ${matchedOccupancy.length} cross-source matches returned`);

  const matchPairs = matchedOccupancy.slice(0, 150).map((right, index) => ({
    pairId: `entity-match-${String(index + 1).padStart(3, '0')}`,
    taskKey: 'entity.review_candidate',
    left: projectView(constructionById.get(right.project_id)),
    right: projectView(right),
    proposedLabel: 'MATCH',
    autoEvidence: ['SAME_PROJECT_ID'],
    labelStatus: 'REQUIRES_HUMAN_CONFIRMATION',
    sources: [
      sourceEvidence(sources.construction, right.project_id),
      sourceEvidence(sources.occupancy, right.project_id),
    ],
  }));

  const noMatchPairs = matchedOccupancy.slice(0, 150).map((leftSource, index, rows) => {
    const right = rows[(index + 1) % rows.length];
    return {
      pairId: `entity-no-match-${String(index + 1).padStart(3, '0')}`,
      taskKey: 'entity.review_candidate',
      left: projectView(constructionById.get(leftSource.project_id)),
      right: projectView(right),
      proposedLabel: 'NO_MATCH',
      autoEvidence: ['DIFFERENT_PROJECT_ID'],
      labelStatus: 'REQUIRES_HUMAN_CONFIRMATION',
      sources: [
        sourceEvidence(sources.construction, leftSource.project_id),
        sourceEvidence(sources.occupancy, right.project_id),
      ],
    };
  });

  const datasets = [
    {
      taskKey: 'lead.normalize_description',
      fixture: 'lead-normalize-description.candidates.json',
      samples: normalizeCandidates,
    },
    {
      taskKey: 'lead.classify_signal',
      fixture: 'lead-classify-signal.candidates.json',
      samples: classifyCandidates,
    },
    {
      taskKey: 'entity.review_candidate',
      fixture: 'entity-review-candidates.json',
      samples: [...matchPairs, ...noMatchPairs],
    },
  ].map(dataset => ({
    taskKey: dataset.taskKey,
    fixture: dataset.fixture,
    sampleCount: dataset.samples.length,
    labelStatus: 'REQUIRES_HUMAN_CONFIRMATION',
    sha256: writeDataset(dataset.fixture, dataset.samples),
  }));

  const manifest = {
    version: '1.0.0',
    status: 'CANDIDATE_ONLY',
    observedAt,
    generatedFrom: 'Approved Public Domain Austin Socrata datasets; minimized fields only.',
    warning: 'Proposed labels are deterministic review aids, not human labels and not production evaluation evidence.',
    datasets,
  };
  writeDataset('model-eval-candidate-manifest.json', manifest);
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
