// Fictional draft-only recipient tokens. No address lookup or network calls.
const fields=['to','cc','bcc'];
const ids={to:'assistantTo',cc:'assistantCc',bcc:'assistantBcc'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const recipientAddresses=value=>[...new Map(String(value||'').split(/[,;]/).map(a=>a.trim()).filter(Boolean).map(a=>[a.toLowerCase(),a])).values()];
function state(d){d.recipientInputs||={};return d;}
export function flushRecipientInputs(d){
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
export function renderRecipientField(d,key){
  state(d);const id=ids[key],label=key==='bcc'?'Bcc · Hidden from other recipients':key==='cc'?'Cc':'To';
  return `<div class="email-recipient-field" ${key==='to'?'':`id="${key}Field" ${d[key+'Visible']||d[key]||d.recipientInputs[key]?'':'hidden'}`}><label for="${id}">${label}</label><div class="recipient-token-box" data-recipient-zone="${key}" aria-label="${key.toUpperCase()} recipients"><div class="recipient-chips">${recipientAddresses(d[key]).map(address=>`<span class="recipient-chip" draggable="true" data-recipient-address="${esc(address)}" data-recipient-field="${key}"><span class="recipient-drag-handle" aria-hidden="true">⋮⋮</span><button type="button" class="recipient-address" data-recipient-edit="${esc(address)}" title="Edit ${esc(address)}">${esc(address)}</button><select class="recipient-move" aria-label="Move ${esc(address)}"><option value="to" ${key==='to'?'selected':''}>To</option><option value="cc" ${key==='cc'?'selected':''}>Cc</option><option value="bcc" ${key==='bcc'?'selected':''}>Bcc</option></select><button type="button" class="recipient-remove" data-recipient-remove="${esc(address)}" aria-label="Remove ${esc(address)}">×</button></span>`).join('')}</div><input id="${id}" data-recipient-input="${key}" value="${esc(d.recipientInputs[key]||'')}" placeholder="${d.recipientEditing?.field===key?'Edit email address…':'Add email…'}" autocomplete="off" spellcheck="false" aria-describedby="recipientHint recipientError"></div></div>`;
}
export function bindRecipientEditor(dialog,{getDraft,onChange,notify}){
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
