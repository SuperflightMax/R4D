"""One named Review delivery, using the existing host lock/inventory/switch helpers.

Run on the Review host as root with the prepared three-file archive and spec.
No game, portal, authentication, or other application configuration is changed.
"""
from pathlib import Path
import collections
import datetime
import fcntl
import hashlib
import html
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.error

helper_path = '/opt/superflight-studio/backups/review-millionko-editor-catalog-01-r03-e1f99233-20261208T125058Z/delivery.py'
module = importlib.util.spec_from_file_location('existing_review_delivery', helper_path)
d = importlib.util.module_from_spec(module)
module.loader.exec_module(d)

spec_path, archive_path = map(Path, sys.argv[1:3])
resume = '--resume' in sys.argv
spec = json.loads(spec_path.read_bytes())
old = Path(spec['previous_root'])
root = Path('/srv/superflight-review/releases/r4d-live-disco-01-v005-956d2e05')
leaf = Path('review/r4d/live-disco-01/v005')
conf = Path('/etc/nginx/snippets/review.locations.conf')
lock = Path('/run/lock/superflight-domain-split.lock')

record = {
    'version': 'v005', 'date': '08.12.2026', 'title': 'Millionko · Live Disco',
    'description': 'Оживлённая исходная дискотека целиком: пять персонажей, бас и свет.',
    'work': 'Кандидат готов; редактируемый проект сохранён. Приёмка Макса впереди.',
    'publication': 'MP4 · 16 секунд · без звука. Короткая независимая проверка ожидается.',
    'owner': 'R4D Live Disco CTO.',
    'url': '/review/r4d/live-disco-01/v005/',
}

def card(css):
    r = {k: html.escape(v, quote=True) for k, v in record.items()}
    return f'''<article class="{css} catalog-entry" data-result="live-disco-01" data-current="true" data-version="v005">
      <span class="stage-meta" data-field="version">{r['version']} · опубликовано {r['date']}</span>
      <h3 class="catalog-title">{r['title']}</h3>
      <p data-field="description">{r['description']}</p>
      <p data-field="work">Работа: {r['work']}</p>
      <p data-field="publication">Публикация: {r['publication']}</p>
      <p class="catalog-owner" data-field="owner">Владелец работы: {r['owner']}</p>
      <p class="catalog-checked" data-field="checked">Сверено: <time datetime="2026-12-08">{r['date']}</time>.</p>
      <div class="artifact-actions"><a data-action="current" href="{r['url']}">Открыть дискотеку →</a><a class="secondary" href="{r['url']}live-disco-v005.mp4" download>Скачать MP4</a></div>
    </article>'''

def insert_in_grid(text, section_id, fragment):
    marker = f'id="{section_id}"'
    assert text.count(marker) == 1
    section = text.index(marker)
    point = text.index('<div class="project-grid">', section) + len('<div class="project-grid">')
    assert point < text.index('</section>', section)
    return text[:point] + fragment + text[point:]

def patch_catalogs():
    home = root / 'review/index.html'
    before = home.read_bytes().decode('utf-8')
    assert 'data-result="live-disco-01"' not in before
    after = insert_in_grid(before, 'latest', card('project-card'))
    after = insert_in_grid(after, 'r4d', card('project-card'))
    home.write_bytes(after.encode('utf-8'))
    index = root / 'review/r4d/index.html'
    before = index.read_bytes().decode('utf-8')
    assert 'id="live-disco"' not in before
    nav = '<nav class="anchor-nav" aria-label="Этапы R4D">'
    assert before.count(nav) == 1
    after = before.replace(nav, nav+'\n      <a href="#live-disco">Live Disco · v005</a>', 1)
    marker = '<section class="stage" id="tail-evolution"'
    assert after.count(marker) == 1
    section = '<section class="stage" id="live-disco" aria-labelledby="live-disco-title"><div class="section-head"><h2 id="live-disco-title">Live Disco</h2><span>Оживлённая дискотека</span></div><div class="artifact-grid">'+card('artifact-card')+'</div></section>\n\n    '
    after = after.replace(marker, section+marker, 1)
    index.write_bytes(after.encode('utf-8'))

def run():
    assert os.geteuid() == 0
    assert root.parent.resolve() == Path('/srv/superflight-review/releases').resolve()
    assert (root.is_dir() and not root.is_symlink()) if resume else not root.exists()
    assert old.is_dir() and not old.is_symlink()
    assert d.sha256(conf) == spec['previous_snippet_sha256'], 'A newer Review release exists; take a fresh baseline.'
    assert d.sha256(old/'RELEASE_MANIFEST.json') == spec['previous_manifest_sha256']
    assert d.sha256(archive_path) == spec['archive_sha256']
    with tarfile.open(archive_path, 'r:gz') as a:
        members = a.getmembers()
        assert {m.name for m in members} == set(spec['files'])
        assert all(m.isfile() and not m.issym() and not m.islnk() for m in members)
    before = d.review_inventory(old)
    assert before == d.manifest_inventory(old)
    protected = json.loads((old/'RELEASE_MANIFEST.json').read_bytes())['protected']
    assert {p:d.sha256(Path(p)) for p in protected} == protected
    snippet, meta = conf.read_bytes(), d.metadata(conf)
    oldline = f'    root {old};'.encode()
    newline = f'    root {root};'.encode()
    assert snippet.count(oldline) == 1
    candidate = snippet.replace(oldline, newline, 1)
    assert candidate.replace(newline, oldline, 1) == snippet
    d.run('nginx', '-t')
    if not resume:
        d.run('cp', '-a', '--reflink=auto', str(old), str(root))
        destination = root/leaf
        destination.mkdir(parents=True, mode=0o755)
        with tarfile.open(archive_path, 'r:gz') as a:
            for name, receipt in spec['files'].items():
                target = destination/name
                target.write_bytes(a.extractfile(name).read())
                target.chmod(0o644)
        patch_catalogs()
    for name, receipt in spec['files'].items():
        target = root/leaf/name
        assert d.sha256(target) == receipt['sha256'] and target.stat().st_size == receipt['bytes']
        d.run('runuser','-u','www-data','--','test','-r',str(target))
    after = d.review_inventory(root)
    changed = {'review/index.html','review/r4d/index.html'}
    assert set(after['files']) == set(before['files']) | {f'{leaf}/{n}' for n in spec['files']}
    assert all(after['files'][p] == row for p,row in before['files'].items() if p not in changed)
    assert all(after['dirs'][p] == row for p,row in before['dirs'].items())
    assert {p:d.sha256(Path(p)) for p in protected} == protected
    manifest = {
        'release':root.name, 'package':{'order':'LIVE-DISCO-01','revision':'v005','source_commit':spec['source_commit'],'public_leaf':str(leaf),'files':spec['files']},
        'previous_root':str(old),'previous_manifest_sha256':spec['previous_manifest_sha256'],
        'published_files':list(after['files'].values()),'published_dirs':after['dirs'],
        'changed_existing':sorted(changed),'protected':protected,
    }
    if resume:
        assert json.loads((root/'RELEASE_MANIFEST.json').read_bytes()) == manifest
    else:
        d.save_json(root/'RELEASE_MANIFEST.json', manifest)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    backup = Path('/opt/superflight-studio/backups')/f'review-live-disco-01-v005-{stamp}'
    backup.mkdir(mode=0o700)
    (backup/'review.locations.conf').write_bytes(snippet)
    (backup/'candidate.locations.conf').write_bytes(candidate)
    shutil.copy2(__file__,backup/'delivery.py')
    shutil.copy2(spec_path,backup/'spec.json')
    shutil.copy2(archive_path,backup/archive_path.name)
    d.save_json(backup/'catalog-record.json',record)
    live_sha = hashlib.sha256(candidate).hexdigest()
    (backup/'rollback.py').write_text("from pathlib import Path\nimport hashlib,fcntl,os,subprocess\nb=Path(__file__).parent\np=Path('/etc/nginx/snippets/review.locations.conf')\nwith open('/run/lock/superflight-domain-split.lock') as lock:\n fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)\n assert hashlib.sha256(p.read_bytes()).hexdigest()=="+repr(live_sha)+"\n q=p.with_name('.live-disco-rollback.conf');q.write_bytes((b/'review.locations.conf').read_bytes());q.chmod(0o644);os.replace(q,p)\n subprocess.run(['nginx','-t'],check=True)\n subprocess.run(['systemctl','reload','nginx'],check=True)\n",encoding='utf-8')
    d.save_json(backup/'STATE.json',{'status':'STAGED','root':str(root),'previous_root':str(old),'live_snippet_sha256':live_sha})
    assert conf.read_bytes() == snippet and d.metadata(conf) == meta
    switched = False
    try:
        d.atomic_replace(conf,candidate,meta);switched=True
        d.run('nginx','-t');d.run('systemctl','reload','nginx');d.run('systemctl','is-active','--quiet','nginx')
        public=[]
        # A graceful reload returns before every old worker stops accepting.
        # Give only a transient 404 a short readiness window, with identical bytes.
        deadline=time.monotonic()+5
        for name,receipt in spec['files'].items():
            while True:
                try:
                    public.append(d.verify_public(f'https://superflight.space/{leaf}/{name}',receipt['sha256']))
                    break
                except urllib.error.HTTPError as error:
                    if error.code != 404 or time.monotonic() >= deadline: raise
                    time.sleep(.5)
        for name in sorted(changed):public.append(d.verify_public(f'https://superflight.space/{name}',d.sha256(root/name)))
        assert d.review_inventory(old) == before
        assert {p:d.sha256(Path(p)) for p in protected} == protected
        result={'status':'PUBLISHED_AWAITING_INDEPENDENT_VISUAL_QA','source_commit':spec['source_commit'],'version':'v005','url':f'https://superflight.space/{leaf}/','root':str(root),'previous_root':str(old),'backup':str(backup),'manifest_sha256':d.sha256(root/'RELEASE_MANIFEST.json'),'snippet_sha256':live_sha,'public_files':public,'preserved_files':len(before['files'])-2,'changed_existing':sorted(changed),'added_files':3}
        d.save_json(backup/'PUBLISHED.json',result)
        print(json.dumps(result,ensure_ascii=False,indent=2))
    except BaseException:
        if switched and d.sha256(conf) == live_sha:
            d.atomic_replace(conf,snippet,meta);d.run('nginx','-t');d.run('systemctl','reload','nginx')
        raise

with lock.open() as handle:
    fcntl.flock(handle,fcntl.LOCK_EX|fcntl.LOCK_NB)
    run()
