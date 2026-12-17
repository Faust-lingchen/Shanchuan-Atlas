"""Bundle sources and verify a clean offline build before publishing."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import subprocess

root = Path(__file__).resolve().parent
app = 'dist/Shanchuan-Atlas-v4.12.0.html'
english = app.replace(".html",".en.html")
out = root / 'dist/Shanchuan-Atlas-v4.12.0-Source.zip'
subprocess.run(['node', 'build.mjs'], cwd=root, check=True)
names = ['build.mjs', 'test-all.mjs', 'README.html', 'README.md', 'README.en.md', 'GUIDE.md', 'GUIDE.en.md', 'CHANGELOG.md', 'Shanchuan-Atlas-v4.12.0-Release.html', '.gitattributes', '.gitignore', 'pack.py', 'package.json', app, english, 'src/locales/en.json', 'assets/terrain-compare.png', 'assets/terrain-compare-en.png', 'assets/terrain-help.png', 'assets/split-areas.png', 'assets/split-example.png', 'assets/country-matches.png', 'assets/country-match-example.png', 'assets/province-inheritance.png', 'assets/border-review.png', 'assets/border-example.png', 'assets/coast-match.png', 'assets/district-alignment.png', 'assets/registration-example.png', 'assets/registration-white.png', 'assets/import-autofill.png', 'assets/import-changes.png', 'assets/region-tools.png', 'assets/river-preview.png', 'assets/virtual-seal.png', 'assets/local-box.png', 'assets/boundary-gaps.png', 'assets/river-fill.png', 'assets/district-bucket.png', 'assets/district-layouts.png', 'assets/district-check.png', 'assets/district-lettering.png', 'assets/district-layers.png', 'assets/district-focus.png', 'assets/route-brush.png', 'assets/route-segments.png', 'assets/route-style.png', 'assets/route-planner.png', 'assets/route-network.png', 'assets/route-path.png', 'assets/route-growth.png', 'assets/route-loop.png', 'assets/route-rail.png', 'assets/route-rail-en.png', 'assets/route-review.png', 'assets/sample.png', 'assets/create-sample.mjs', 'assets/preview.png', 'assets/transport.png', 'assets/transport.svg']
for directory, patterns in [('assets', ('gallery/*.webp', 'gallery/isotherms-*.png')),
                            ('src', ('*/*.js', '*/*.css', '*/*.html')),
                            ('tests', ('*.mjs', 'helpers/*.mjs')), ('vendor/FMG', ('*.ts', 'LICENSE')),
                            ('vendor/delaunator', ('index.js', 'package.json', 'LICENSE'))]:
    for pattern in patterns:
        names.extend(p.relative_to(root).as_posix() for p in sorted((root / directory).glob(pattern)))
with TemporaryDirectory(dir=root) as temp:
    dest = Path(temp)
    archive = dest / out.name
    with ZipFile(archive, 'w', compression=ZIP_DEFLATED, compresslevel=9) as z:
        for name in names:
            z.write(root / name, name)
    with ZipFile(archive) as z:
        if z.testzip() is not None:
            raise ValueError('ZIP integrity check failed')
        z.extractall(dest, [n for n in names if n not in (app, english)])
        subprocess.run(['node', 'build.mjs'], cwd=dest, check=True)
        for path in (app, english):
            if not z.read(path) == (root / path).read_bytes() == (dest / path).read_bytes():
                raise ValueError('Clean build differs for '+path)
            print('Verified',len(names),'files,',path,'SHA256',sha256(z.read(path)).hexdigest())
    out.write_bytes(archive.read_bytes())
