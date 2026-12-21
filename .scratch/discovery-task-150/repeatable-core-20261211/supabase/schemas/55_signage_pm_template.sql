-- OUR DESIGN: approved product defaults; configuration only, no tenant responses.
insert into private.survey_checklist_registry (vertical_key, template_key, version, items)
values ('SIGNAGE', 'signage.pm.default', 1, '[
  {"key":"facade_type","label":"Check facade type","answerType":"CHECK"},
  {"key":"power_source","label":"Power Source","answerType":"CHECK"},
  {"key":"width","label":"Width","answerType":"CHECK"}
]'::jsonb);
