from pathlib import Path
import importlib.util
s=importlib.util.spec_from_file_location('nyc',Path('.scratch/discovery-task-150/fetch-nyc-v2.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
m.fetch('open-data-terms-firstparty','https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje')
