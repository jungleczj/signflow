// Browser-memory media only. Attachment cards never represent uploaded files.
const imageUrl = './assets/email-storefront.svg';
const maxBytes = 8 * 1024 * 1024;
const maxItems = 10;
const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
let sequence = 0;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function ensureDraftMedia(d) {
  if (!Array.isArray(d.media)) d.media = [];
  return d.media;
}

export function addDemoMedia(d, kind) {
  if (!['image', 'attachment'].includes(kind) || ensureDraftMedia(d).length >= maxItems) return null;
  const number = ++sequence;
  const item = kind === 'image'
    ? { id: `demo-media-${number}`, kind, name: `storefront-reference-${number}.svg`, caption: 'Fictional storefront reference · demo illustration', size: 'Local SVG', url: imageUrl }
    : { id: `demo-media-${number}`, kind, name: 'fictionalplanning.pdf', caption: 'Demo file card only · No PDF uploaded or available for download', size: 'No file uploaded' };
  ensureDraftMedia(d).push(item);
  return item;
}

export function safeImageUrl(item) {
  const url = typeof item?.url === 'string' ? item.url : '';
  if (url === imageUrl) return url;
  return url.length <= Math.ceil(maxBytes / 3) * 4 + 40 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(url) ? url : '';
}

export const addLocalMedia = async (d, file, kind) => {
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

export function renderDraftMedia(d) {
  const items = ensureDraftMedia(d);
  const images = items.filter(item => item.kind === 'image');
  const attachments = items.filter(item => item.kind === 'attachment');
  const disabled = items.length >= maxItems ? 'disabled' : '';
  return `<section class="draft-media" aria-label="Images and attachments"><div class="inline-image-area"><div class="media-area-heading"><strong>Inline images</strong><button type="button" class="small-button" id="addImage" ${disabled}>Add image</button><button type="button" class="text-button" id="addDemoImage" ${disabled}>Add demo image</button></div><input id="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Choose a local image" hidden ${disabled}>${images.length ? images.map(item => imageCard(item, true)).join('') : '<p class="media-empty">Inline image previews will appear here.</p>'}</div><div class="attachment-area"><div class="media-area-heading"><strong>Attachments</strong><button type="button" class="small-button" id="attachFile" ${disabled}>Attach file</button><button type="button" class="text-button" id="addDemoAttachment" ${disabled}>Add demo attachment</button></div><input id="attachmentFile" type="file" aria-label="Choose a local attachment" hidden ${disabled}>${attachments.length ? attachments.map(item => attachmentCard(item, true)).join('') : '<p class="media-empty">Attachment cards will appear here.</p>'}</div><small class="muted">Browser only · No upload · Up to 8 MB each, 10 items per draft.</small></section>`;
}

export function renderMessageMedia(m) {
  const items = Array.isArray(m.media) ? m.media : [];
  const images = items.filter(item => item.kind === 'image');
  const attachments = items.filter(item => item.kind === 'attachment');
  if (!images.length && !attachments.length) return '';
  return `<section class="history-media" aria-label="Message images and attachments">${images.length ? `<div class="inline-image-area">${images.map(item => imageCard(item, false)).join('')}</div>` : ''}${attachments.length ? `<div class="attachment-area">${attachments.map(item => attachmentCard(item, false)).join('')}</div>` : ''}</section>`;
}

export function snapshotMedia(d) {
  return Object.freeze(ensureDraftMedia(d).map(item => Object.freeze({ ...item })));
}

export function seedMessageMedia(c, direction) {
  if (c.id !== 'a2' || direction !== 'in' || c.messages.filter(item => item.direction === 'in').length) return [];
  return [
    { id: `${c.marketKey}:a2:storefront-image`, kind: 'image', name: 'storefront-reference.svg', caption: 'Fictional storefront reference · demo illustration', size: 'Local SVG', url: imageUrl },
    { id: `${c.marketKey}:a2:planning-file`, kind: 'attachment', name: 'fictionalplanning.pdf', caption: 'Demo file card only · No PDF uploaded or available for download', size: 'No file uploaded' },
  ];
}
