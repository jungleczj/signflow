begin;

select extensions.plan(59);

select extensions.has_table('signage', 'survey_photo_states', 'PHOTO_STATE_EXISTS');
select extensions.has_table('signage', 'photo_processing_versions', 'PHOTO_PROCESSING_HISTORY_EXISTS');
select extensions.has_table('signage', 'survey_photo_measurement_events', 'MEASUREMENT_HISTORY_EXISTS');
select extensions.has_function('api', 'read_project_survey_photos', array['bigint'], 'PHOTO_READ_RPC_EXISTS');
select extensions.has_function('api', 'save_survey_photo_state', array['bigint','bigint','bigint','jsonb','text','text'], 'PHOTO_STATE_RPC_EXISTS');
select extensions.has_function('api', 'apply_survey_photo_processing', array['bigint','bigint','bigint','jsonb','text','text'], 'PHOTO_PROCESSING_RPC_EXISTS');
select extensions.has_function('api', 'save_survey_photo_measurement', array['bigint','bigint','uuid','jsonb','text','text'], 'PHOTO_MEASUREMENT_RPC_EXISTS');
select extensions.has_function('api', 'read_survey_photo_enhancement_comparison', array['bigint','bigint'], 'ENHANCEMENT_COMPARISON_RPC_EXISTS');
select extensions.has_function('api', 'restore_survey_photo_enhancement', array['bigint','bigint','bigint','text','text'], 'ENHANCEMENT_RESTORE_RPC_EXISTS');
select extensions.has_function('api', 'project_asset_readable', array['bigint','text'], 'HISTORICAL_ASSET_READ_RPC_EXISTS');
select extensions.is((select relrowsecurity from pg_catalog.pg_class where oid = 'signage.survey_photo_states'::regclass), true, 'PHOTO_STATE_RLS_ENABLED');
select extensions.is((select relforcerowsecurity from pg_catalog.pg_class where oid = 'signage.photo_processing_versions'::regclass), true, 'PROCESSING_RLS_FORCED');
select extensions.is((select relforcerowsecurity from pg_catalog.pg_class where oid = 'signage.survey_photo_measurement_events'::regclass), true, 'MEASUREMENT_RLS_FORCED');

insert into auth.users (
  id,instance_id,aud,role,email,encrypted_password,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at
) values (
  '57000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated','authenticated','survey-photo-state@example.test','',
  '{}'::jsonb,'{}'::jsonb,now(),now()
);
insert into app.organizations (name,slug)
values ('Survey Photo Contract','pgtap-survey-photo-state');
insert into app.organization_members (organization_id,user_id,role,status)
select id,'57000000-0000-0000-0000-000000000001','owner','active'
from app.organizations where slug = 'pgtap-survey-photo-state';
select set_config('request.jwt.claim.sub','57000000-0000-0000-0000-000000000001',true);

select api.create_project(jsonb_build_object(
  'organizationId',(select id::text from app.organizations where slug = 'pgtap-survey-photo-state'),
  'actorUserId','57000000-0000-0000-0000-000000000001',
  'idempotencyKey','survey-photo-create','commandHash','sha256:survey-photo-create',
  'traceId','trace-survey-photo-create','verticalKey','SIGNAGE','origin','MANUAL',
  'originOpportunityId',null,'externalImportRef',null,
  'client',jsonb_build_object('name','Survey Photo Client'),
  'project',jsonb_build_object('name','Survey Photo Project','notes',''),
  'site',jsonb_build_object('addressLine1','100 Congress Avenue','city','Austin',
    'region','TX','postalCode','78701','countryCode','US','latitude',null,'longitude',null),
  'contacts','[]'::jsonb,
  'maps',jsonb_build_array(jsonb_build_object('clientMapId','satellite','type','SATELLITE','label','Satellite','assetHash',null)),
  'verticalPayload',jsonb_build_object('surveyorUserIds','[]'::jsonb,'surveyorRosterIds','[]'::jsonb,'signs','[]'::jsonb)
));
insert into signage.signs (organization_id,project_id,client_sign_id,name,color,pin_shape,border,pin_label)
select organization_id,id,'photo-first','First Sign','#DC2626','WALL',true,'S1'
from app.projects where name = 'Survey Photo Project';
insert into signage.signs (organization_id,project_id,client_sign_id,name,color,pin_shape,border,pin_label)
select organization_id,id,'photo-second','Second Sign','#DC2626','WALL',true,'S2'
from app.projects where name = 'Survey Photo Project';
insert into signage.photo_versions (
  organization_id,project_id,sign_id,storage_object_name,content_hash,
  mime_type,width_pixels,height_pixels,created_by_user_id,idempotency_key,command_hash
) select sign.organization_id,sign.project_id,sign.id,
  sign.organization_id::text || '/project-assets/' || repeat('a',64),
  repeat('a',64),'image/png',1200,800,
  '57000000-0000-0000-0000-000000000001','survey-photo-original',repeat('b',64)
from signage.signs as sign where sign.client_sign_id = 'photo-first';

-- Simulate a pre-migration FIELD_CALIBRATED record. The new insert trigger
-- intentionally prevents callers from asserting independent calibration.
alter table signage.measurement_versions disable trigger measurement_versions_independent_review;
insert into signage.measurement_versions (
  organization_id,project_id,sign_id,photo_version_id,
  start_x,start_y,end_x,end_y,image_width_pixels,image_height_pixels,
  real_length_inches,pixels_per_inch,verification_error_percent,accuracy,
  created_by_user_id,idempotency_key,command_hash
) select photo.organization_id,photo.project_id,photo.sign_id,photo.id,
  0.1,0.2,0.8,0.2,1200,800,84,10,1,'FIELD_CALIBRATED',
  '57000000-0000-0000-0000-000000000001','legacy-field-calibrated',repeat('d',64)
from signage.photo_versions as photo where photo.idempotency_key = 'survey-photo-original';
alter table signage.measurement_versions enable trigger measurement_versions_independent_review;

select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,activePhotos}')::integer,
  1,'ORIGINAL_PHOTO_VISIBLE');
select extensions.is((select measurement.value->>'accuracy'
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  cross join lateral jsonb_array_elements(sign.value->'measurements') as measurement(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-first')
  limit 1),'FIELD_CALIBRATED','UNCHANGED_ORIGINAL_RETAINS_LEGACY_CALIBRATION');
select extensions.is((api.save_survey_photo_measurement(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  null,jsonb_build_object('action','SAVE','expectedStateVersion',0,
    'startX',0.2,'startY',0.3,'endX',0.7,'endY',0.3,
    'imageWidthPixels',1200,'imageHeightPixels',800,'realLengthInches',60,
    'dimensionKind','WIDTH','note','Supplemental','coreMeasurement',false),
  'original-photo-new-event','trace-original-photo-new-event')->>'accuracy'),
  'CALIBRATION_REVIEW_REQUIRED','NEW_SURVEY_EVENT_REQUIRES_REVIEW');
select extensions.is((select jsonb_array_length(sign.value->'measurements')
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-first')),
  2,'CURRENT_LEGACY_AND_NEW_EVENTS_ARE_MERGED');
select extensions.is((select sign.value #>> '{measurements,0,accuracy}'
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-first')),
  'FIELD_CALIBRATED','VALID_LEGACY_CALIBRATION_REMAINS_FIRST');
select extensions.is((select sign.value #>> '{measurements,1,id}'
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-first'))
  like '9223372036854775808%',true,'NEW_EVENT_ID_CANNOT_COLLIDE_WITH_LEGACY_ID');
select extensions.is((api.save_survey_photo_state(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  0,jsonb_build_object('signId',(select id::text from signage.signs where client_sign_id = 'photo-second'),
    'facadeDirection','E','note','Field note'),
  'photo-reassign','trace-photo-reassign')->>'stateVersion')::integer,1,'REASSIGN_WRITES_STATE');
select extensions.is((api.save_survey_photo_state(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  0,jsonb_build_object('signId',(select id::text from signage.signs where client_sign_id = 'photo-second'),
    'facadeDirection','E','note','Field note'),
  'photo-reassign','trace-photo-reassign')->>'replayed')::boolean,true,'REASSIGN_REPLAYED');
select extensions.is(jsonb_array_length((select entry.value->'photos' from jsonb_array_elements(
  api.read_project_survey_photos((select id from app.projects where name = 'Survey Photo Project'))->'signs'
) as entry(value) where entry.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-second'))),
1,'REASSIGNED_PHOTO_GROUPED_UNDER_NEW_SIGN');
select extensions.is((select state.current_photo_version_id <> state.original_photo_version_id
  from signage.survey_photo_states as state
  join signage.photo_versions as root on root.id = state.original_photo_version_id
  where root.idempotency_key = 'survey-photo-original'),true,
  'REASSIGN_MATERIALIZES_CURRENT_PHOTO_VERSION');
select extensions.is((select current.sign_id = state.current_sign_id
  from signage.survey_photo_states as state
  join signage.photo_versions as root on root.id = state.original_photo_version_id
  join signage.photo_versions as current on current.id = state.current_photo_version_id
  where root.idempotency_key = 'survey-photo-original'),true,
  'CURRENT_PHOTO_VERSION_BELONGS_TO_ASSIGNED_SIGN');
select extensions.is((select count(*)::integer from signage.photo_versions
  where idempotency_key = 'survey-photo-original' and source_survey_photo_version_id is null),1,
  'ORIGINAL_UPLOAD_REMAINS_ROOT');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,activePhotos}')::integer,
  1,'DERIVED_VERSION_NOT_DOUBLE_COUNTED');
select extensions.is((select jsonb_array_length(sign.value->'measurements')
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-first')),
  0,'REASSIGNMENT_HIDES_STALE_LEGACY_AND_NEW_MEASUREMENTS');
select extensions.is((api.save_survey_photo_measurement(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  null,jsonb_build_object('action','SAVE','expectedStateVersion',1,
    'startX',0.1,'startY',0.2,'endX',0.8,'endY',0.2,
    'imageWidthPixels',1200,'imageHeightPixels',800,'realLengthInches',84,
    'dimensionKind','WIDTH','note','Storefront','coreMeasurement',true),
  'photo-measure','trace-photo-measure')->>'accuracy'),
  'CALIBRATION_REVIEW_REQUIRED','MEASUREMENT_PENDING_INDEPENDENT_VERIFICATION');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,coreMeasuredPhotos}')::integer,
  1,'CORE_MEASUREMENT_COUNTED');
insert into storage.buckets (id,name,public)
values ('project-assets','project-assets',false) on conflict (id) do nothing;
insert into storage.objects (bucket_id,name)
select 'project-assets',org.id::text || '/project-assets/' || repeat('c',64)
from app.organizations as org where org.slug = 'pgtap-survey-photo-state';
select extensions.is((api.apply_survey_photo_processing(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  1,jsonb_build_object('kind','SQUARE_UP','assetHash',repeat('c',64),
    'objectPath',(select id::text from app.organizations where slug = 'pgtap-survey-photo-state') || '/project-assets/' || repeat('c',64),
    'contentType','image/png','widthPixels',1000,'heightPixels',700,
    'parameters','{}'::jsonb,'algorithmVersion','v1'),
  'photo-process','trace-photo-process')->>'stateVersion')::integer,2,
  'PROCESSING_ADVANCES_CURRENT_VERSION');
select extensions.is((select current.content_hash from signage.survey_photo_states as state
  join signage.photo_versions as root on root.id = state.original_photo_version_id
  join signage.photo_versions as current on current.id = state.current_photo_version_id
  where root.idempotency_key = 'survey-photo-original'),repeat('c',64),
  'PROCESSED_PHOTO_IS_REAL_MOCKUP_VERSION');
select extensions.is((select photo.value->>'id'
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  cross join lateral jsonb_array_elements(sign.value->'photos') as photo(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-second')
  limit 1),
  (select state.current_photo_version_id::text from signage.survey_photo_states as state
   join signage.photo_versions as root on root.id = state.original_photo_version_id
   where root.idempotency_key = 'survey-photo-original'),
  'MOCKUP_WORKSPACE_EXPOSES_CURRENT_PHOTO_VERSION');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,activePhotos}')::integer,
  1,'PROCESSED_VERSION_NOT_DOUBLE_COUNTED');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,coreMeasuredPhotos}')::integer,
  0,'PRE_PROCESS_MEASUREMENT_NO_LONGER_CURRENT');
select extensions.is((select jsonb_array_length(sign.value->'measurements')
  from jsonb_array_elements(api.project_mockup_workspace(
    '57000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Survey Photo Project'))->'signs') as sign(value)
  where sign.value->>'id' = (select id::text from signage.signs where client_sign_id = 'photo-second')),
  0,'PROCESSING_HIDES_STALE_MEASUREMENT_EVENTS');
select extensions.is((select count(*)::integer from signage.photo_versions as version
  join signage.photo_versions as root on root.id = version.source_survey_photo_version_id
  where root.idempotency_key = 'survey-photo-original'),2,
  'REASSIGN_AND_PROCESS_VERSIONS_REMAIN_IN_HISTORY');
select extensions.is((api.project_asset_readable(
  (select id from app.projects where name = 'Survey Photo Project'),repeat('a',64))),true,
  'ORIGINAL_HASH_REMAINS_AUTHORIZED');
select extensions.is((api.save_survey_photo_measurement(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  null,jsonb_build_object('action','SAVE','expectedStateVersion',2,
    'startX',0.1,'startY',0.2,'endX',0.8,'endY',0.2,
    'imageWidthPixels',1000,'imageHeightPixels',700,'realLengthInches',84,
    'dimensionKind','WIDTH','note','Square Up baseline','coreMeasurement',true),
  'square-up-measure','trace-square-up-measure')->>'accuracy'),
  'CALIBRATION_REVIEW_REQUIRED','SQUARE_UP_MEASUREMENT_REQUIRES_REVIEW');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,coreMeasuredPhotos}')::integer,
  1,'SQUARE_UP_MEASUREMENT_CURRENT_BEFORE_ENHANCE');
insert into storage.objects (bucket_id,name)
select 'project-assets',org.id::text || '/project-assets/' || repeat('d',64)
from app.organizations as org where org.slug = 'pgtap-survey-photo-state';
select extensions.is((api.apply_survey_photo_processing(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  2,jsonb_build_object('kind','ENHANCE','assetHash',repeat('d',64),
    'objectPath',(select id::text from app.organizations where slug = 'pgtap-survey-photo-state') || '/project-assets/' || repeat('d',64),
    'contentType','image/png','widthPixels',1000,'heightPixels',700,
    'parameters','{}'::jsonb,'algorithmVersion','v1'),
  'photo-enhance','trace-photo-enhance')->>'stateVersion')::integer,3,
  'ENHANCEMENT_ADVANCES_CURRENT_VERSION');
select extensions.is((api.read_survey_photo_enhancement_comparison(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'))->>'beforeContentHash'),
  repeat('c',64),'COMPARISON_USES_IMMEDIATE_SQUARE_UP_SOURCE');
select extensions.is((api.read_survey_photo_enhancement_comparison(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'))->>'afterContentHash'),
  repeat('d',64),'COMPARISON_USES_CURRENT_ENHANCED_BYTES');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,coreMeasuredPhotos}')::integer,
  0,'ENHANCEMENT_INVALIDATES_SQUARE_UP_MEASUREMENT');
select extensions.throws_ok($$
  select api.restore_survey_photo_enhancement(
    (select id from app.projects where name = 'Survey Photo Project'),
    (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
    2,'stale-restore','trace-stale-restore')
$$,'40001','VERSION_CONFLICT','STALE_RESTORE_REJECTED');
select extensions.is((api.restore_survey_photo_enhancement(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  3,'restore-enhancement','trace-restore-enhancement')->>'stateVersion')::integer,4,
  'RESTORE_ADVANCES_STATE_VERSION');
select extensions.is((api.restore_survey_photo_enhancement(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  3,'restore-enhancement','trace-restore-enhancement')->>'replayed')::boolean,true,
  'RESTORE_IDEMPOTENCY_REPLAY');
select extensions.is((select processing.content_hash from signage.survey_photo_states as state
  join signage.photo_versions as root on root.id = state.original_photo_version_id
  join signage.photo_processing_versions as processing on processing.id = state.current_processing_version_id
  where root.idempotency_key = 'survey-photo-original'),repeat('c',64),
  'RESTORE_RETAINS_SQUARE_UP');
select extensions.is((select state.current_sign_id = sign.id from signage.survey_photo_states as state
  join signage.photo_versions as root on root.id = state.original_photo_version_id
  join signage.signs as sign on sign.id = state.current_sign_id
  where root.idempotency_key = 'survey-photo-original' and sign.client_sign_id = 'photo-second'),true,
  'RESTORE_PRESERVES_ASSIGNED_SIGN');
select extensions.is(api.read_survey_photo_enhancement_comparison(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original')),
  null::jsonb,'RESTORED_SQUARE_UP_HAS_NO_ENHANCEMENT_COMPARISON');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,coreMeasuredPhotos}')::integer,
  1,'RESTORE_REACTIVATES_ONLY_MATCHING_SQUARE_UP_MEASUREMENT');
select extensions.is((select count(*)::integer from signage.photo_processing_versions as processing
  join signage.photo_versions as root on root.id = processing.original_photo_version_id
  where root.idempotency_key = 'survey-photo-original'),2,
  'RESTORE_PRESERVES_IMMUTABLE_PROCESSING_HISTORY');
select extensions.is((select count(*)::integer from signage.photo_versions as version
  join signage.photo_versions as root on root.id = version.source_survey_photo_version_id
  where root.idempotency_key = 'survey-photo-original'),3,
  'RESTORE_REUSES_ORIGINAL_SQUARE_UP_DERIVED_VERSION');
select extensions.throws_ok($$
  select api.restore_survey_photo_enhancement(
    (select id from app.projects where name = 'Survey Photo Project'),
    (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
    4,'restore-again','trace-restore-again')
$$,'55000','SURVEY_PHOTO_NOT_ENHANCED','RESTORE_ONLY_LATEST_ENHANCEMENT');
select set_config('request.jwt.claim.sub','57000000-0000-0000-0000-000000000099',true);
select extensions.throws_ok($$
  select api.restore_survey_photo_enhancement(
    (select id from app.projects where name = 'Survey Photo Project'),
    (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
    4,'foreign-restore','trace-foreign-restore')
$$,'42501','PROJECT_ACCESS_DENIED','NONMEMBER_RESTORE_REJECTED');
select set_config('request.jwt.claim.sub','57000000-0000-0000-0000-000000000001',true);
select extensions.is((api.save_survey_photo_state(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-original'),
  4,'{"removed":true}'::jsonb,'photo-remove','trace-photo-remove')->>'removed')::boolean,
  true,'BUSINESS_REMOVE_SAVED');
select extensions.is((api.read_project_survey_photos(
  (select id from app.projects where name = 'Survey Photo Project')) #>> '{counts,activePhotos}')::integer,
  0,'REMOVED_PHOTO_NOT_ACTIVE');
select extensions.is((select count(*)::integer from signage.photo_versions
  where idempotency_key = 'survey-photo-original'),1,'ORIGINAL_HISTORY_RETAINED');
insert into signage.photo_versions (
  organization_id,project_id,sign_id,storage_object_name,content_hash,
  mime_type,width_pixels,height_pixels,created_by_user_id,idempotency_key,command_hash
) select sign.organization_id,sign.project_id,sign.id,
  sign.organization_id::text || '/project-assets/' || repeat('e',64),
  repeat('e',64),'image/png',1200,800,
  '57000000-0000-0000-0000-000000000001','survey-photo-second-root',repeat('f',64)
from signage.signs as sign where sign.client_sign_id = 'photo-second';
select extensions.is((api.apply_survey_photo_processing(
  (select id from app.projects where name = 'Survey Photo Project'),
  (select id from signage.photo_versions where idempotency_key = 'survey-photo-second-root'),
  0,jsonb_build_object('kind','SQUARE_UP','assetHash',repeat('c',64),
    'objectPath',(select id::text from app.organizations where slug = 'pgtap-survey-photo-state') || '/project-assets/' || repeat('c',64),
    'contentType','image/png','widthPixels',1000,'heightPixels',700,
    'parameters','{}'::jsonb,'algorithmVersion','v1'),
  'second-root-square-up','trace-second-root-square-up')->>'stateVersion')::integer,1,
  'IDENTICAL_BYTES_FROM_SECOND_ROOT_CAN_MATERIALIZE');
select extensions.is((select count(distinct source_survey_photo_version_id)::integer
  from signage.photo_versions where sign_id = (select id from signage.signs where client_sign_id = 'photo-second')
    and content_hash = repeat('c',64)),2,
  'DERIVED_VERSIONS_NEVER_ADOPT_ANOTHER_ROOT');

select * from extensions.finish();
rollback;
