"""Restore the already-authorized ADR0013 fixed temporary analysis runtime.

No application, lockfile or environment changes; same pinned dependency and
official signed extension covered by the user's earlier installation approval.
"""
from pathlib import Path
import subprocess
BASE=Path('/private/tmp/signflow-contact-evaluation-20261207')
BASE.mkdir(mode=0o700,exist_ok=True);BASE.chmod(0o700)
python=BASE/'bin/python'
interpreter=Path('/opt/homebrew/bin/python3.12')
assert interpreter.exists()
if not python.exists():subprocess.run([str(interpreter),'-m','venv',str(BASE)],check=True)
subprocess.run([str(python),'-m','pip','--disable-pip-version-check','install','duckdb==1.4.3'],check=True)
ext=BASE/'extensions';ext.mkdir(mode=0o700,exist_ok=True)
code="""import duckdb,json,sys
c=duckdb.connect(':memory:',config={'extension_directory':sys.argv[1],'allow_unsigned_extensions':'false'})
c.execute("INSTALL httpfs FROM 'https://extensions.duckdb.org'")
c.execute('LOAD httpfs')
r=c.execute("select loaded,installed,install_mode from duckdb_extensions() where extension_name='httpfs'").fetchone()
assert r[0] and r[1]
print(json.dumps({'duckdbVersion':duckdb.__version__,'httpfsLoaded':r[0],'httpfsInstalled':r[1],'installMode':r[2],'unsignedExtensionsAllowed':False}))
c.close()
"""
subprocess.run([str(python),'-c',code,str(ext)],check=True)
