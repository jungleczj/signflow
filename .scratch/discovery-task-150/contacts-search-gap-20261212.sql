-- Research-only aggregates. A logged attempt need not include detail or attachments.
begin read only;
set local time zone 'UTC';
set local statement_timeout='15s';
with recent as (
 select id, region_id, renovation_record_id, applied_on, business_name is not null as named
 from private.discovery_leads where applied_on between current_date - 29 and current_date
), flags as (
 select l.*, exists(select 1 from private.discovery_contact_searches s where s.lead_id=l.id and outcome<>'NOT_RUN') as logged,
   exists(select 1 from private.discovery_contact_searches s where s.lead_id=l.id and outcome in ('FOUND','NOT_FOUND')) as read_result,
   exists(select 1 from private.discovery_contact_candidates c where c.lead_id=l.id and channel='PHONE') as phone,
   exists(select 1 from private.discovery_contact_candidates c where c.lead_id=l.id and channel='PHONE' and verification_method='PRIMARY_APPLICATION_RECORD') as permit_phone
 from recent l
), territory as (
 select r.region_key, count(*) as leads, count(*) filter(where named) as named, count(*) filter(where logged) as any_receipt, count(*) filter(where read_result) as positive_or_negative_receipt, count(*) filter(where phone) as phone, count(*) filter(where permit_phone) as permit_phone
 from flags f join private.discovery_regions r on r.id=f.region_id group by r.region_key
), numbers as (
 select right(regexp_replace(c.contact_value,'[^0-9]','','g'),10) as normalized,
   bool_or(c.verification_method='PRIMARY_APPLICATION_RECORD') as original,
   bool_or(c.permission_status='REVIEW_REQUIRED') as pending_business,
   bool_or(c.suppression_status='UNASSESSED') as pending_suppression
 from private.discovery_contact_candidates c join recent on recent.id=c.lead_id
 where c.channel='PHONE' group by 1
)
select current_date as as_of,(select jsonb_agg(to_jsonb(t) order by region_key) from territory t) as by_area,
 (select count(*) from numbers) as distinct_phones,(select count(*) from numbers where original) as distinct_primary,
 (select count(*) from numbers where pending_business) as business_review,
 (select count(*) from numbers where original and pending_suppression and not pending_business) as original_suppression_review,
 (select count(*) from numbers where not original) as external_only,
 (select count(*) from private.discovery_contact_candidates c join recent on recent.id=c.lead_id where c.channel='PHONE' and c.buyer_authority='CONFIRMED') as confirmed_buyers;
commit;
