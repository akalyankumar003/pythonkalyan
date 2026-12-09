"""Assemble a portable Windows ZIP from official Python and Windows wheels."""
import argparse
import hashlib
from pathlib import Path
import shutil
import zipfile


def assemble(source, build, destination):
    source, build, destination = map(lambda p: Path(p).resolve(), (source, build, destination))
    if destination.exists():
        raise SystemExit('Destination already exists; choose an empty output folder.')
    destination.mkdir(parents=True)
    shutil.copy2(build/'ShopIntel.exe', destination/'ShopIntel.exe')
    app = destination/'app'
    shutil.copytree(source/'backend'/'app', app/'backend'/'app', ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
    shutil.copytree(source/'frontend'/'dist', app/'frontend'/'dist')
    (app/'desktop').mkdir()
    shutil.copy2(source/'desktop'/'server.py', app/'desktop'/'server.py')
    runtime = destination/'runtime'
    with zipfile.ZipFile(build/'python-embed.zip') as z:
        z.extractall(runtime)
    site = runtime/'Lib'/'site-packages'
    site.mkdir(parents=True)
    for wheel in sorted((build/'pinned-wheels').glob('*.whl')):
        with zipfile.ZipFile(wheel) as z:
            for entry in z.infolist():
                if entry.is_dir():
                    continue
                pieces = Path(entry.filename).parts
                if any(p in ('..', '') for p in pieces) or Path(entry.filename).is_absolute():
                    raise ValueError('Unsafe wheel member')
                if pieces[0].endswith('.data'):
                    if len(pieces) > 2 and pieces[1] in ('purelib','platlib'):
                        target = site.joinpath(*pieces[2:])
                    else:
                        continue  # Bundled app does not use package console entry points.
                else:
                    target = site.joinpath(*pieces)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(z.read(entry))
    (runtime/'python312._pth').write_text('python312.zip\n.\nLib/site-packages\nimport site\n', encoding='utf-8')
    # Python embeddable mode ignores external PYTHONPATH; application imports are explicit.
    shutil.copy2(build/'requirements-windows.lock', destination/'DEPENDENCIES.txt')
    shutil.copy2(source/'desktop'/'README_WINDOWS.txt', destination/'READ_ME_FIRST.txt')
    shutil.copy2(source/'IMAGE_SOURCES.md', destination/'IMAGE_SOURCES.md')
    for document in ('VERIFICATION.md', 'CHANGELOG.md'):
        if (source/document).exists():
            shutil.copy2(source/document, destination/document)
    dev = destination/'developer'
    shutil.copytree(source/'desktop', dev, ignore=shutil.ignore_patterns('__pycache__','*.pyc','*.exe'))
    (destination/'Run diagnostics.cmd').write_text('@echo off\r\ncd /d "%~dp0"\r\necho Checking the bundled backend. Please wait...\r\nstart /wait "" "%~dp0ShopIntel.exe" --self-test\r\nif errorlevel 1 (echo Diagnostics failed.) else (echo Diagnostics passed.)\r\npause\r\n')
    records=[]
    for file in sorted(destination.rglob('*')):
        if file.is_file():
            records.append(hashlib.sha256(file.read_bytes()).hexdigest()+'  '+file.relative_to(destination).as_posix())
    (destination/'SHA256SUMS.txt').write_text('\n'.join(records)+'\n')
    archive=Path(str(destination) + '.zip')
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for file in sorted(destination.rglob('*')):
            if file.is_file():
                z.write(file, file.relative_to(destination.parent))
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert any(name.endswith('/ShopIntel.exe') for name in z.namelist())
    print(f'{archive}: {archive.stat().st_size:,} bytes; ZIP CRC verified')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',required=True)
    parser.add_argument('--build',required=True)
    parser.add_argument('--destination',required=True)
    args=parser.parse_args()
    assemble(args.source,args.build,args.destination)
