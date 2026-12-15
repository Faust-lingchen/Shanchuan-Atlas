"""Bundle sources and verify a clean offline build before publishing."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import subprocess

root = Path(__file__).resolve().parent
app = 'dist/Shanchuan-Atlas-v4.9.0.html'
out = root / 'dist/Shanchuan-Atlas-v4.9.0-Source.zip'
subprocess.run(['node', 'build.mjs'], cwd=root, check=True)
names = ['build.mjs', 'test-all.mjs', 'README.html', 'README.md', 'README.en.md', 'GUIDE.md', 'GUIDE.en.md', 'CHANGELOG.md', '.gitattributes', '.gitignore', 'pack.py', 'package.json', app, 'assets/route-brush.png', 'assets/route-segments.png', 'assets/route-style.png', 'assets/route-planner.png', 'assets/route-network.png', 'assets/route-path.png', 'assets/route-growth.png', 'assets/route-loop.png', 'assets/route-review.png', 'assets/sample.png', 'assets/create-sample.mjs', 'assets/preview.png', 'assets/transport.png', 'assets/transport.svg']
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
        z.extractall(dest, [n for n in names if n != app])
        subprocess.run(['node', 'build.mjs'], cwd=dest, check=True)
        for path in (app,):
            if not z.read(path) == (root / path).read_bytes() == (dest / path).read_bytes():
                raise ValueError('Clean build differs for '+path)
            print('Verified',len(names),'files,',path,'SHA256',sha256(z.read(path)).hexdigest())
    out.write_bytes(archive.read_bytes())
