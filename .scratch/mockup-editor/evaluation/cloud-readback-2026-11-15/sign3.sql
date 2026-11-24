select id::text as job_id, status, error_code,
 cleanup_version_id is null as original_photo_source,
 day_result is not null as has_day, night_result is not null as has_night,
 manifest ? 'cardUpdate' as is_card_job,
 manifest#>'{spec,composition}' is not null as has_text_composition
from signage.mockup_generation_jobs
where trace_id = '1440c5cc-4690-4f46-9990-a2ae0ab83ad4';
