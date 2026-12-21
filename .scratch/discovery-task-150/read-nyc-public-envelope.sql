begin read only; select api.read_public_discovery_snapshot('US:NY:CITY:NEW_YORK_CITY',30,200) as envelope; rollback;
