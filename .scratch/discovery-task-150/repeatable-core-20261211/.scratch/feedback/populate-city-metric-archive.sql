with latest_snapshot as (
  select distinct on (jurisdiction_key)
    id, jurisdiction_key, payload, rule_scope, primary_source_url, reviewed_at, published_at
  from app.sign_code_reference_snapshots
  where published_at <= now()
  order by jurisdiction_key, published_at desc, id desc
),
registry as (
  select distinct on (jurisdiction_key)
    jurisdiction_key, city_name, state_code
  from app.sign_code_municipal_jurisdictions
  order by jurisdiction_key, id
),
variant_snapshot as (
  select
    snapshot.jurisdiction_key,
    initcap(replace(split_part(snapshot.jurisdiction_key, ':', 4), '_', ' ')) as city_name,
    split_part(snapshot.jurisdiction_key, ':', 2) as state_code
  from latest_snapshot as snapshot
  where snapshot.rule_scope = 'MUNICIPAL'
    and snapshot.payload->>'scope' = 'MUNICIPAL_CONDITIONAL'
    and not exists (
      select 1 from registry as registered
      where registered.jurisdiction_key = snapshot.jurisdiction_key
    )
),
all_keys as (
  select jurisdiction_key, city_name, state_code from registry
  union
  select jurisdiction_key, city_name, state_code from variant_snapshot
)
insert into app.sign_code_city_metric_archive (
  jurisdiction_key, city_name, state_code, metric_origin,
  max_area, height, permit, area_condition, height_condition, permit_condition,
  source_scope, source_url, snapshot_id, reviewed_at, updated_at
)
select
  key.jurisdiction_key,
  key.city_name,
  key.state_code,
  case
    when snapshot.rule_scope = 'MUNICIPAL'
      and snapshot.payload->>'scope' = 'MUNICIPAL_CONDITIONAL' then 'CITY_VERIFIED'
    when snapshot.id is not null then 'STATE_FALLBACK'
    else 'NONE'
  end as metric_origin,
  snapshot.payload->'summary'->'maxArea'->>'value' as max_area,
  snapshot.payload->'summary'->'height'->>'value' as height,
  snapshot.payload->'summary'->'permit'->>'value' as permit,
  snapshot.payload->'summary'->'maxArea'->>'condition' as area_condition,
  snapshot.payload->'summary'->'height'->>'condition' as height_condition,
  snapshot.payload->'summary'->'permit'->>'condition' as permit_condition,
  snapshot.payload->>'scope' as source_scope,
  snapshot.primary_source_url,
  snapshot.id,
  snapshot.reviewed_at,
  now()
from all_keys as key
left join latest_snapshot as snapshot
  on snapshot.jurisdiction_key = key.jurisdiction_key
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = now();
