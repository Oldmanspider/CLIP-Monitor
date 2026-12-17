"""Stage a source-installable DSH root. Never copy the workspace or account data."""
import hashlib, json, re, tarfile, zipfile
from pathlib import Path
from shutil import copyfile
from urllib.parse import urlencode, quote

here = Path(__file__).resolve().parent
base = here.parent
bundle = base / 'dsh'
upload = here / 'GitHub-root'
upload.mkdir(exist_ok=True)
files = ['package.json', 'cordis.patch.yml', 'index.js', 'client.js', 'monitor.mjs', 'core.mjs',
         'locale/en.json', 'locale/zh.json', 'icon.svg']
manifest = json.loads((bundle / 'package.json').read_text('utf8'))
assert manifest['dsh']['bundle']['patch'] == './cordis.patch.yml'
assert manifest['dsh']['client']['platform'] == 'web'
assert not manifest.get('scripts') and not manifest.get('dependencies')
assert manifest['name'] in (bundle / 'cordis.patch.yml').read_text('utf8')
assert set(files + ['README.md']) == {p.relative_to(bundle).as_posix() for p in bundle.rglob('*') if p.is_file()}
for rel in files:
    src = bundle / rel
    assert src.is_file() and not src.is_symlink() and src.resolve().is_relative_to(bundle)
    dest = upload / rel
    dest.parent.mkdir(exist_ok=True)
    assert dest.resolve().is_relative_to(upload)
    copyfile(src,dest)
assert set(files) == {p.relative_to(upload).as_posix() for p in upload.rglob('*') if p.is_file()}
with zipfile.ZipFile(base / 'CLIP-Monitor-DSH-1.0.0.zip') as z:
    for rel in files:
        assert (upload / rel).read_bytes() == z.read('CLIP-Monitor-DSH-1.0.0/' + rel)
tar = here / 'clip-monitor-dsh-1.0.0.tgz'
with tarfile.open(tar, 'w:gz', format=tarfile.USTAR_FORMAT) as out:
    for rel in files + ['README.md']:
        src = bundle / rel
        info = tarfile.TarInfo('package/' + rel)
        info.size = src.stat().st_size
        with src.open('rb') as f: out.addfile(info, f)
with tarfile.open(tar) as t:
    assert len(t.getmembers()) == 10
    for f in t:
        assert f.isfile() and t.extractfile(f).read() == (bundle / f.name[8:]).read_bytes()
print('DSH tarball SHA256:', hashlib.sha256(tar.read_bytes()).hexdigest())
listing = 'data/plugins/Oldmanspider__CLIP-Monitor.yml'
entry = (here / listing).read_text('utf8')
assert re.fullmatch(r"url: https://github.com/Oldmanspider/CLIP-Monitor\nname: Oldmanspider/CLIP-Monitor\ncategory: usage\ndescription:\n  en: '[^'\n]+\.'\n  zh: '[^'\n]+。'\n?",entry)
url = 'https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/new/main?' + urlencode({'filename':listing,'value':entry},quote_via=quote)
(here / 'submit.url').write_text('[InternetShortcut]\nURL='+url+'\n', encoding='ascii')
print('Validated root files:', len(files), 'Listing:',listing)
