-- Full proposal PDFs are captured from the rendered Letter pages and can
-- exceed the original 2 MiB signature-evidence limit. Keep enough headroom for
-- the multi-page document while retaining the same allowed MIME types.
update storage.buckets
set file_size_limit = 26214400
where id = 'signature-evidence';
