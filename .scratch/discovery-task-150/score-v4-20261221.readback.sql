begin read only;
set local time zone 'UTC';
set local statement_timeout='20s';
set local role anon;
with regions(key) as (
  values ('US:TX:CITY:AUSTIN'), ('US:CA:CITY:LOS_ANGELES'), ('US:NY:CITY:NEW_YORK_CITY'),
         ('US:LA:CITY:NEW_ORLEANS'), ('US:WA:CITY:SEATTLE'), ('US:ND:CITY:FARGO')
)
select key as "regionKey", api.read_public_discovery_snapshot(key,30,200) as snapshot
from regions;
commit;
