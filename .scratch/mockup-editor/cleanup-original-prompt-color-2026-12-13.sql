-- Limited Model Registry DATA correction, authorized by Owner's background-color request.
-- No DDL, model switch, schema migration/history write, job, image or credit write.
-- Base: exact schema79 original prompts; preserve provider/model/status/rates/limits/schema.
do $cleanup_original_color$
declare p record; r private.ai_model_registry%rowtype; v_target text; v_seen integer:=0;
 v_rule constant text := 'Edit only the sign footprint and its directly caused marks, shadows or sign-caused color and light spill. For a refinement, also repair visible contamination or seams caused by the previous Cleanup while keeping all unaffected background unchanged. The image model must automatically complete the background hidden by the removed sign in this same edit. Preserve every unaffected part of the photograph. Preserve the color, hue, darkness, brightness, ambient shading and material of unaffected background in the supplied photograph. For every removed sign type, including cabinets, banners, letters and logos, take color and texture only from unaffected exposed background on the same physical plane and under the same ambient light, then continue that surface through the removed pixels. For letters on an architectural fascia, use its exposed gaps beside and between letters, not another wall. Never use the letters, logo, sign face, sign paint, cast shadow, glow, trim or a different wall as the background color reference. Never blend or bleed any removed sign color into the reconstructed background. Do not whiten, tint, recolor, relight, smooth or replace the existing fascia or surrounding environment. Do not redraw the full photograph. Preserve its texture, perspective and lighting continuity and all unrelated light sources. For a refinement, infer repairs from unaffected background still visible in the supplied latest image; do not invent a different original image. Limit any appended user adjustment to sign removal and the affected background; retain these background-preservation constraints. Before returning, check that the sign and its traces are gone, that the reconstructed area matches the unaffected exposed background, and that no color contamination or visible patch remains. Correct these issues within the model before returning the final image. ';
 v_anchor constant text := 'Return exactly one edited full-frame image at the original dimensions, with no text or annotations.';
begin
 perform pg_advisory_xact_lock(hashtextextended('cleanup-original-prompt-color:2026-12-13',0));
 if exists(select 1 from signage.cleanup_session_jobs where status in ('QUEUED','RUNNING')) then
  raise exception 'CLEANUP_PROMPT_INFLIGHT'; end if;
 for p in select * from (values
('image.cleanup.generate','2a8cd799396f219c953c21dde7c56920','11cf5604cb567073675d6e1261c8778d','A sign assembly includes every visible face, cabinet, panel, channel letter, logo, vinyl graphic, banner, frame, trim, bracket, pole or dedicated support, fastener, mounting hole, paint ghost, discoloration, and the full shadow cast by that sign.','Remove only parts belonging to the business sign: its detachable face, cabinet, advertising panel, channel letters, logo, vinyl, banner, sign-specific frame, trim, bracket or dedicated support, together with its mounting traces and directly caused shadows. Do not remove the permanent architectural fascia, backing wall, border, rivets, seams or structural supports. If letters or a logo are mounted directly on an existing fascia, remove the letters or logo and their traces while keeping the fascia itself.'),
('image.cleanup.refine','ed1cbafd8f61d21b282fcce4ba02f4dd','25a9ab0be073d7a58c32d4389e400b16','REMOVE_RESIDUAL removes every surviving sign fragment, cabinet, panel, letter, logo, bracket, support, fastener, mounting hole, paint ghost, discoloration, and cast shadow.','REMOVE_RESIDUAL removes only remaining sign parts, their mounting traces and directly caused shadows. Preserve the permanent architectural fascia, backing wall, border, rivets, seams, structural supports and all unaffected exposed background.')
 ) as edits(route,old_hash,new_hash,old_sentence,new_sentence) order by route loop
  select * into r from private.ai_model_registry where route_key=p.route for update;
  if not found or r.provider<>'GOOGLE' or r.model_id<>'gemini-nano-banana-2.1'
   or r.status<>'PENDING_EVALUATION' or r.evaluated_at is not null
   or r.purpose is distinct from (case p.route when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end) then
   raise exception 'CLEANUP_PROMPT_BASELINE_MISMATCH'; end if;
  v_seen:=v_seen+1;
  if md5(r.prompt_template)=p.new_hash then continue; end if;
  if md5(r.prompt_template)<>p.old_hash
   or (length(r.prompt_template)-length(replace(r.prompt_template,p.old_sentence,'')))/length(p.old_sentence)<>1
   or (length(r.prompt_template)-length(replace(r.prompt_template,v_anchor,'')))/length(v_anchor)<>1 then
   raise exception 'CLEANUP_PROMPT_BASELINE_MISMATCH'; end if;
  v_target:=replace(replace(r.prompt_template,p.old_sentence,p.new_sentence),v_anchor,v_rule||v_anchor);
  if md5(v_target)<>p.new_hash or length(v_target)>10000 then raise exception 'CLEANUP_PROMPT_INVALID'; end if;
  update private.ai_model_registry set prompt_template=v_target,updated_at=now()
  where route_key=r.route_key and model_id=r.model_id and prompt_template=r.prompt_template;
  if not found then raise exception 'CLEANUP_PROMPT_STALE'; end if;
 end loop;
 if v_seen<>2 then raise exception 'CLEANUP_PROMPT_SCOPE_MISMATCH'; end if;
end;
$cleanup_original_color$;
