"""Fetch unmodified v1.9 shareware for local use; never commercial game data."""
import hashlib
import io
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

URL = 'https://archive.org/download/DoomsharewareEpisode/DoomV1.9sw1995idSoftwareInc.action.zip'
with urlopen(URL, timeout=90) as response:
    archive = response.read()
assert hashlib.sha1(archive).hexdigest() == 'b8d52ae8aa1318aa996cc348de5a4ebe2a6eddde', 'Unexpected archive'
with ZipFile(io.BytesIO(archive)) as z:
    wad = z.read('DOOM1.WAD')
    assert hashlib.sha1(wad).hexdigest() == '5b2e249b9c5133ec987b3ea77596381dc0d6bc1d', 'Unexpected WAD'
    Path('dist').mkdir(exist_ok=True)
    Path('dist/doom1.wad').write_bytes(wad)
    Path('.cache/shareware-notices').mkdir(parents=True, exist_ok=True)
    for name in ['README.TXT', 'HELPME.TXT']:
        Path('.cache/shareware-notices', name).write_bytes(z.read(name))
print('Installed byte-identical Doom v1.9 shareware (4,196,020 bytes). Not GPL; see THIRD_PARTY_NOTICES.md.')
