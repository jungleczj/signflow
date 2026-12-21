begin;
set local statement_timeout='15s';
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official city records guidance identifies Park City Portal for permits, plans, inspections, code cases and licenses since 2021. Record-level application reads remain unverified.', configuration||'{"officialGuideVerification": {"state": "CT", "sourceKey": "us-ct-bridgeport-park-city-search", "evidenceUrl": "https://www.bridgeportct.gov/government/departments/city-attorney/records-request", "finding": "Official city records guidance identifies Park City Portal for permits, plans, inspections, code cases and licenses since 2021. Record-level application reads remain unverified.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='us-ct-bridgeport-park-city-search' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official L&I FAQ confirms eCLIPSE permits/applications and search. Dashboard association can require account linkage; no anonymous application feed has been verified in this sample.', configuration||'{"officialGuideVerification": {"state": "PA", "sourceKey": "PA-PHILADELPHIA-ECLIPSE", "evidenceUrl": "https://www.phila.gov/departments/department-of-licenses-and-inspections/eclipse-faqs/", "finding": "Official L&I FAQ confirms eCLIPSE permits/applications and search. Dashboard association can require account linkage; no anonymous application feed has been verified in this sample.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='PA-PHILADELPHIA-ECLIPSE' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official city e-Permitting instructions identify the registered ViewPoint Cloud portal and state-account reuse. Applying requires registration; anonymous record-level access remains unverified.', configuration||'{"officialGuideVerification": {"state": "RI", "sourceKey": "RI-PROVIDENCE-OPENGOV", "evidenceUrl": "https://www.providenceri.gov/inspection/online-permitting/", "finding": "Official city e-Permitting instructions identify the registered ViewPoint Cloud portal and state-account reuse. Applying requires registration; anonymous record-level access remains unverified.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='RI-PROVIDENCE-OPENGOV' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official city permit center lists commercial alterations and signs through CSS. Certain application types remain email-based; do not claim a complete application stream.', configuration||'{"officialGuideVerification": {"state": "SC", "sourceKey": "SC-CHARLESTON-CSS", "evidenceUrl": "https://www.charleston-sc.gov/856/Permit-Center", "finding": "Official city permit center lists commercial alterations and signs through CSS. Certain application types remain email-based; do not claim a complete application stream.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='SC-CHARLESTON-CSS' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official city guidance describes CSS permits/plans, commercial plan types and up to 1000 exported search records. Registration approval applies to account functions; current application rows are not yet read.', configuration||'{"officialGuideVerification": {"state": "SD", "sourceKey": "SD-SIOUXFALLS-CSS", "evidenceUrl": "https://www.siouxfalls.gov/business-permits/permits-licenses-inspections/inspections/building-inspections", "finding": "Official city guidance describes CSS permits/plans, commercial plan types and up to 1000 exported search records. Registration approval applies to account functions; current application rows are not yet read.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='SD-SIOUXFALLS-CSS' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official department identifies OpenGov as its permit/inspection records system and project portals for permit applications. No current public application API sample verified.', configuration||'{"officialGuideVerification": {"state": "VT", "sourceKey": "VT-BURLINGTON-OPENGOV", "evidenceUrl": "https://www.burlingtonvt.gov/276/Permitting-Inspections", "finding": "Official department identifies OpenGov as its permit/inspection records system and project portals for permit applications. No current public application API sample verified.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='VT-BURLINGTON-OPENGOV' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official city OPP guidance covers commercial/residential building, plans and status; some property searches work without login. Applying needs registration. Linked portal may show maintenance; do not claim current record availability.', configuration||'{"officialGuideVerification": {"state": "VA", "sourceKey": "VA-RICHMOND-CSS", "evidenceUrl": "https://rva.gov/planning-development-review/online-permit-portal", "finding": "Official city OPP guidance covers commercial/residential building, plans and status; some property searches work without login. Applying needs registration. Linked portal may show maintenance; do not claim current record availability.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='VA-RICHMOND-CSS' and source_version=1
on conflict(source_key,source_version) do nothing;
insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'Official city page confirms OpenGov and address/parcel searches. Its explicit historical coverage statement concerns residential records after 2009; commercial pending-application completeness remains unverified.', configuration||'{"officialGuideVerification": {"state": "WY", "sourceKey": "WY-CHEYENNE-OPENGOV", "evidenceUrl": "https://www.cheyennecity.org/Your-Government/Departments/Compliance-Department/Building-Permitting-Licensing", "finding": "Official city page confirms OpenGov and address/parcel searches. Its explicit historical coverage statement concerns residential records after 2009; commercial pending-application completeness remains unverified.", "observedAt": "2026-12-06T01:31:37.465461+00:00", "verificationMethod": "Official government guide content read via web tool; no record stream test", "apiReadValidated": false}}'::jsonb,
'2026-12-06T01:31:37.465461+00:00','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='WY-CHEYENNE-OPENGOV' and source_version=1
on conflict(source_key,source_version) do nothing;
commit;
