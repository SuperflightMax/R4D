"""Named v006 delivery. Default mode validates locally; --activate is for CTO GO.

Uses the existing Review lock, inventory and atomic-switch helpers on the host.
The v005 publisher and all frozen animation inputs remain unchanged.
"""
from pathlib import Path
import argparse
import datetime
import hashlib
import html
import importlib.util
import json
import os
import re
import shutil
import tarfile
import time
import urllib.error

VERSION = 'v006'
SOURCE_COMMIT = '929d3ab732f6ef93f52dc96a9156c907f8a191cb'
MP4_SHA256 = 'f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5'
CTO_CONTINUE = 'LIVE-DISCO-V006-PUBLISH-BOUNDED-REVIEW-ONCE'
ROOT = Path('/srv/superflight-review/releases/r4d-live-disco-01-v006-f07ed832')
LEAF = Path('review/r4d/live-disco-01/v006')
CONF = Path('/etc/nginx/snippets/review.locations.conf')
LOCK = Path('/run/lock/superflight-domain-split.lock')
HELPER = '/opt/superflight-studio/backups/review-millionko-editor-catalog-01-r03-e1f99233-20261208T125058Z/delivery.py'
FILES = {'index.html', 'live-disco-v006.mp4', 'poster.png'}
OWN_CARD = re.compile(r'<article\b(?=[^>]*\bdata-result="live-disco-01")[^>]*>.*?</article>', re.S)
OWN_NAV = re.compile(r'(<a\b[^>]*href="#live-disco"[^>]*>)[^<]*(</a>)')


def digest(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def record_for(date):
    date = datetime.date.fromisoformat(date)
    return {
        'version': VERSION, 'date': date.strftime('%d.%m.%Y'), 'iso_date': date.isoformat(),
        'title': 'Millionko · Live Disco',
        'description': 'Исходная дискотека целиком: пять персонажей, бас и усиленное световое шоу.',
        'work': 'Коррекция света v006 — кандидат для просмотра. Приёмка Макса не заявляется.',
        'publication': 'MP4 · 16 секунд · без звука. QA PASS для наблюдаемых изменений элементов и сохранности сцены. Человеческое восприятие ритма/атмосферы не проверено; v005 сохранена.',
        'owner': 'R4D Live Disco CTO.', 'url': '/review/r4d/live-disco-01/v006/',
        'history_url': '/review/r4d/live-disco-01/v005/',
    }


def card(css, record):
    r = {k: html.escape(v, quote=True) for k, v in record.items()}
    return f'''<article class="{html.escape(css, quote=True)}" data-result="live-disco-01" data-current="true" data-version="v006">
      <span class="stage-meta" data-field="version">{r['version']} · опубликовано {r['date']}</span>
      <h3 class="catalog-title">{r['title']}</h3>
      <p data-field="description">{r['description']}</p>
      <p data-field="work">Работа: {r['work']}</p>
      <p data-field="publication">Публикация: {r['publication']}</p>
      <p class="catalog-owner" data-field="owner">Владелец работы: {r['owner']}</p>
      <p class="catalog-checked" data-field="checked">Сверено: <time datetime="{r['iso_date']}">{r['date']}</time>.</p>
      <div class="artifact-actions"><a data-action="current" href="{r['url']}">Открыть дискотеку →</a><a class="secondary" href="{r['url']}live-disco-v006.mp4" download>Скачать MP4</a><a class="secondary" data-action="history" href="{r['history_url']}">Предыдущая v005 →</a></div>
    </article>'''


def update_catalog(data, kind, record):
    """Replace the existing owned cards; preserve every other catalog byte."""
    text = data.decode('utf-8')
    expected = 2 if kind == 'home' else 1
    matches = list(OWN_CARD.finditer(text))
    assert len(matches) == expected, f'{kind}: expected {expected} existing Live Disco cards'
    for match in matches:
        assert 'data-version="v005"' in match.group(), 'Do not overwrite a newer catalog version'
    def replace(match):
        css = re.search(r'\bclass="([^"]+)"', match.group()).group(1)
        return card(css, record)
    result = OWN_CARD.sub(replace, text)
    if kind == 'r4d':
        assert len(OWN_NAV.findall(text)) == 1
        result = OWN_NAV.sub(lambda m: m[1]+'Live Disco · v006'+m[2], result, count=1)
    # Only the owned article content and its existing nav label may differ.
    normalize = lambda s: OWN_NAV.sub(lambda m: m[1]+'Live Disco'+m[2], OWN_CARD.sub('<OWNED-CARD>', s))
    assert normalize(text) == normalize(result)
    assert len(OWN_CARD.findall(result)) == expected
    return result.encode('utf-8')


def validate_package(spec, archive):
    assert spec['version'] == VERSION and spec['source_commit'] == SOURCE_COMMIT
    assert spec['mp4_sha256'] == MP4_SHA256 and spec['mp4_bytes'] == 4698234
    assert spec['release_root'] == ROOT.as_posix() and spec['public_leaf'] == LEAF.as_posix()
    assert set(spec['files']) == FILES and digest(archive) == spec['archive_sha256']
    with tarfile.open(archive, 'r:gz') as tar:
        members = tar.getmembers()
        assert len(members) == 3 and {m.name for m in members} == FILES
        assert all(m.isfile() and not m.issym() and not m.islnk() for m in members)
        for name, receipt in spec['files'].items():
            body = tar.extractfile(name).read()
            assert len(body) == receipt['bytes'] and hashlib.sha256(body).hexdigest() == receipt['sha256']
        assert spec['files']['live-disco-v006.mp4']['sha256'] == MP4_SHA256
        page = tar.extractfile('index.html').read().decode('utf-8')
        assert 'live-disco-v005.mp4' not in page
        assert 'src="live-disco-v006.mp4"' in page and 'href="live-disco-v006.mp4"' in page
        assert 'poster="poster.png"' in page and '<video controls loop muted playsinline' in page


def activate(spec, archive, script):
    assert spec['status'] == 'CTO_AUTHORIZED_REVIEW_CANDIDATE'
    assert spec['qa_reference'] and spec['qa_verdict'] == 'PASS'
    assert spec['qa_reference']['commit'] == 'f401934de8915bea3439f00d2d13a4d6ae541cb2'
    assert spec['cto_technical_continue_reference'] == CTO_CONTINUE
    assert spec['publication_date']
    assert os.geteuid() == 0 and ROOT.parent.resolve() == Path('/srv/superflight-review/releases').resolve()
    old = Path(spec['previous_root'])
    assert old.is_absolute() and old.parent.resolve() == ROOT.parent.resolve() and old != ROOT
    assert old.is_dir() and not old.is_symlink() and not ROOT.exists() and not (old/LEAF).exists()
    module = importlib.util.spec_from_file_location('existing_review_delivery', HELPER)
    d = importlib.util.module_from_spec(module)
    module.loader.exec_module(d)
    with LOCK.open() as handle:
        import fcntl
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        assert not ROOT.exists() and not (old/LEAF).exists()
        assert digest(CONF) == spec['previous_snippet_sha256'], 'Take a fresh Review baseline after another release'
        assert digest(old/'RELEASE_MANIFEST.json') == spec['previous_manifest_sha256']
        before = d.review_inventory(old)
        assert before == d.manifest_inventory(old)
        protected = json.loads((old/'RELEASE_MANIFEST.json').read_bytes())['protected']
        assert {p:digest(p) for p in protected} == protected
        snippet, meta = CONF.read_bytes(), d.metadata(CONF)
        oldline, newline = f'    root {old};'.encode(), f'    root {ROOT};'.encode()
        assert snippet.count(oldline) == 1
        candidate = snippet.replace(oldline, newline, 1)
        assert candidate.replace(newline, oldline, 1) == snippet
        record = record_for(spec['publication_date'])
        # Prepare both catalog deltas before creating or activating a release.
        catalogs = {'review/index.html':update_catalog((old/'review/index.html').read_bytes(),'home',record),
                    'review/r4d/index.html':update_catalog((old/'review/r4d/index.html').read_bytes(),'r4d',record)}
        assert shutil.disk_usage(ROOT.parent).free > 2*1024**3
        d.run('nginx','-t')
        d.run('cp','-a','--reflink=auto',str(old),str(ROOT))
        destination = ROOT/LEAF
        destination.mkdir(parents=True,mode=0o755)
        with tarfile.open(archive,'r:gz') as tar:
            for name in FILES:
                target = destination/name
                target.write_bytes(tar.extractfile(name).read());target.chmod(0o644)
                assert digest(target) == spec['files'][name]['sha256']
                d.run('runuser','-u','www-data','--','test','-r',str(target))
        for name,body in catalogs.items(): (ROOT/name).write_bytes(body)
        after = d.review_inventory(ROOT)
        assert set(after['files']) == set(before['files']) | {f'{LEAF}/{n}' for n in FILES}
        assert all(after['files'][p] == row for p,row in before['files'].items() if p not in catalogs)
        assert all(after['dirs'][p] == row for p,row in before['dirs'].items())
        assert {p:digest(p) for p in protected} == protected
        manifest = {'release':ROOT.name,'package':{'order':'LIVE-DISCO-01','revision':VERSION,'source_commit':SOURCE_COMMIT,'public_leaf':str(LEAF),'files':spec['files'],'qa_reference':spec['qa_reference'],'qa_verdict':spec['qa_verdict'],'cto_technical_continue_reference':spec['cto_technical_continue_reference']},
                    'previous_root':str(old),'previous_manifest_sha256':spec['previous_manifest_sha256'],
                    'published_files':list(after['files'].values()),'published_dirs':after['dirs'],'changed_existing':sorted(catalogs),'protected':protected}
        d.save_json(ROOT/'RELEASE_MANIFEST.json',manifest)
        stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        backup = Path('/opt/superflight-studio/backups')/f'review-live-disco-01-v006-{stamp}'
        backup.mkdir(mode=0o700)
        (backup/'review.locations.conf').write_bytes(snippet)
        (backup/'candidate.locations.conf').write_bytes(candidate)
        shutil.copy2(script,backup/'delivery.py');shutil.copy2(archive,backup/archive.name)
        d.save_json(backup/'spec.json',spec);d.save_json(backup/'catalog-record.json',record)
        live_sha = hashlib.sha256(candidate).hexdigest()
        d.save_json(backup/'STATE.json',{'status':'STAGED','root':str(ROOT),'previous_root':str(old),'live_snippet_sha256':live_sha,'snippet_meta':meta})
        (backup/'rollback.py').write_text("from pathlib import Path\nimport hashlib,fcntl,os,subprocess,json,stat\nb=Path(__file__).parent\np=Path('/etc/nginx/snippets/review.locations.conf')\nwith open('/run/lock/superflight-domain-split.lock') as lock:\n fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)\n s=json.loads((b/'STATE.json').read_bytes());m=s['snippet_meta'];i=p.stat()\n assert {'uid':i.st_uid,'gid':i.st_gid,'mode':stat.S_IMODE(i.st_mode)}==m\n assert hashlib.sha256(p.read_bytes()).hexdigest()==s['live_snippet_sha256']\n q=p.with_name('.live-disco-v006-rollback.conf');q.write_bytes((b/'review.locations.conf').read_bytes());os.chown(q,m['uid'],m['gid']);q.chmod(m['mode']);os.replace(q,p)\n subprocess.run(['nginx','-t'],check=True)\n subprocess.run(['systemctl','reload','nginx'],check=True)\n",encoding='utf-8')
        assert CONF.read_bytes() == snippet and d.metadata(CONF) == meta
        switched = False
        try:
            d.atomic_replace(CONF,candidate,meta);switched=True
            d.run('nginx','-t');d.run('systemctl','reload','nginx');d.run('systemctl','is-active','--quiet','nginx')
            public=[];deadline=time.monotonic()+5
            for name in sorted(FILES):
                while True:
                    try:
                        public.append(d.verify_public(f'https://superflight.space/{LEAF}/{name}',spec['files'][name]['sha256']));break
                    except urllib.error.HTTPError as error:
                        if error.code != 404 or time.monotonic() >= deadline: raise
                        time.sleep(.5)
            for name in catalogs: public.append(d.verify_public(f'https://superflight.space/{name}',digest(ROOT/name)))
            assert d.review_inventory(old) == before and {p:digest(p) for p in protected} == protected
            result={'status':'REVIEW_CANDIDATE_PUBLISHED_QA_PASS_OBSERVED_SCOPE','qa_verdict':spec['qa_verdict'],'qa_reference':spec['qa_reference'],'cto_technical_continue_reference':spec['cto_technical_continue_reference'],'version':VERSION,'source_commit':SOURCE_COMMIT,'url':f'https://superflight.space/{LEAF}/','root':str(ROOT),'previous_root':str(old),'backup':str(backup),'manifest_sha256':digest(ROOT/'RELEASE_MANIFEST.json'),'snippet_sha256':live_sha,'public_files':public,'preserved_files':len(before['files'])-2}
            d.save_json(backup/'PUBLISHED.json',result)
            print(json.dumps(result,ensure_ascii=False,indent=2))
        except BaseException:
            if switched and digest(CONF) == live_sha:
                d.atomic_replace(CONF,snippet,meta);d.run('nginx','-t');d.run('systemctl','reload','nginx')
            raise


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('spec',type=Path);parser.add_argument('archive',type=Path)
    parser.add_argument('--catalog-dir',type=Path,help='Local read-only baseline for catalog previews')
    parser.add_argument('--preview-date',default='2026-12-08',help='Client date for local preview only')
    parser.add_argument('--activate',action='store_true',help='Only for the bounded v006 continuation, with final narrow-scope QA reference f401934d')
    args=parser.parse_args();spec=json.loads(args.spec.read_bytes())
    validate_package(spec,args.archive)
    if args.activate:
        activate(spec,args.archive,Path(__file__).resolve());return
    checked={'status':'LOCAL_PREPARATION_ONLY','package_files':3,'mp4_sha256':MP4_SHA256,'remote_actions':0}
    if args.catalog_dir:
        record=record_for(args.preview_date)
        for kind,filename in [('home','review.index.html'),('r4d','r4d.index.html')]:
            updated=update_catalog((args.catalog_dir/filename).read_bytes(),kind,record)
            (args.catalog_dir/(kind+'-v006.preview.html')).write_bytes(updated)
        checked['catalog_cards_updated']=3;checked['other_catalog_content_unchanged']=True
    print(json.dumps(checked,indent=2))


if __name__ == '__main__':
    main()
