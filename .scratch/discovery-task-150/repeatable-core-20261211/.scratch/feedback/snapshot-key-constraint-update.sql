alter table app.sign_code_reference_snapshots drop constraint if exists sign_code_snapshot_jurisdiction_check;

alter table app.sign_code_reference_snapshots add constraint sign_code_snapshot_jurisdiction_check check (
  jurisdiction_key ~ '^US:[A-Z]{2}:STATE$'
  or jurisdiction_key ~ '^US:[A-Z]{2}:CITY:[A-Z][A-Z_]{1,79}:[A-Z][A-Z_]{1,39}$'
);
