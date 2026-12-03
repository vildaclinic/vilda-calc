"""Accept only PNG data from the reviewed visual run, using the workflow on audyt."""
import base64
import hashlib
import io
import json
import os
import re
import stat
import subprocess
import zipfile
from pathlib import Path


REPO = 'vildaclinic/vilda-calc'
API = 'repos/' + REPO
PREFIX = 'tests/visual/wzorce/'
PRODUCER = '.github/workflows/wyglad.yml'
BASES = {'audyt', 'agent/nowa-strona-glowna'}
PNG_PATH = re.compile(r'(desktop-chromium|mobile-chromium)/[a-z0-9][a-z0-9-]{0,80}--[a-z0-9][a-z0-9-]{0,40}\.png')
MAX_FILE = 8 * 1024 * 1024
MAX_TOTAL = 40 * 1024 * 1024


def require(ok, message):
    if not ok:
        raise ValueError(message)


def gh(path, data=None):
    args = ['gh', 'api', path]
    if data is not None:
        args += ['--input', '-']
    return subprocess.check_output(args, input=json.dumps(data).encode() if data is not None else None)


def read(path):
    return json.loads(gh(path))


def validate_pr(pr, number, sha):
    head, base = pr['head'], pr['base']
    require(pr['number'] == number and pr['state'] == 'open' and base['repo']['full_name'] == REPO
            and base['ref'] in BASES and head['sha'] == sha and head['repo'],
            'Sprawdź numer, gałąź docelową i pełny, aktualny SHA otwartego PR-a.')
    if head['repo']['id'] == base['repo']['id']:
        require(head['repo']['full_name'] == REPO and head['ref'] not in BASES, 'Chroniona gałąź źródłowa.')


def matching_run(run, pr):
    head, base = pr['head'], pr['base']
    return (run['path'] == PRODUCER and run['event'] == 'pull_request'
            and run['status'] == 'completed' and run['conclusion'] in ('success', 'failure')
            and run['repository']['id'] == base['repo']['id'] and (run.get('head_repository') or {}).get('id') == head['repo']['id']
            and run['head_branch'] == head['ref'] and run['head_sha'] == head['sha']
            and any(p['number'] == pr['number'] and p['base']['repo']['id'] == base['repo']['id']
                    and p['base']['ref'] == base['ref'] and p['head']['ref'] == head['ref']
                    and p['head']['repo']['id'] == head['repo']['id'] and p['head']['sha'] == head['sha']
                    for p in run['pull_requests']))


def read_images(archive, expected):
    images, size = {}, 0
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        for entry in bundle.infolist():
            name = entry.filename
            if entry.is_dir() and name in ('desktop-chromium/', 'mobile-chromium/'):
                continue
            size += entry.file_size
            require(PNG_PATH.fullmatch(name) and name not in images and len(images) < 512
                    and stat.S_IFMT(entry.external_attr >> 16) in (0, stat.S_IFREG)
                    and 0 < entry.file_size <= MAX_FILE and size <= MAX_TOTAL, 'Nieoczekiwany plik lub rozmiar archiwum.')
            content = bundle.read(entry)
            # Files are never extracted or executed. Playwright produces PNGs with an IHDR and a terminal IEND.
            require(len(content) >= 45 and content.startswith(b'\x89PNG\r\n\x1a\n\0\0\0\rIHDR')
                    and content.endswith(b'\0\0\0\0IEND\xaeB\x60\x82'), 'Brak prawidłowych danych PNG.')
            images[name] = content
    require(images and expected <= images.keys(), 'Brak wymaganych wzorców w archiwum.')
    return images


def git_blob(content):
    return hashlib.sha1(b'blob ' + str(len(content)).encode() + b'\0' + content).hexdigest()


def additions(images, tree):
    require(not tree['truncated'], 'Niepełne drzewo plików Git.')
    paths = {item['path']: item for item in tree['tree']}
    producer = paths.get(PRODUCER, {})
    require(producer.get('mode') == '100644' and producer.get('sha') == git_blob(Path(PRODUCER).read_bytes()),
            'Workflow Wygląd na gałęzi PR-a różni się od zaufanej wersji. Pobierz wzorce do ręcznej akceptacji.')
    result = []
    for name, content in sorted(images.items()):
        path = Path(PREFIX + name)
        for parent in path.parents:
            existing = paths.get(str(parent))
            require(not existing or existing['type'] == 'tree', 'Katalog wzorców ma nieoczekiwany typ.')
        existing = paths.get(str(path))
        require(not existing or existing['mode'] == '100644', 'Wzorzec musi być zwykłym plikiem PNG.')
        if not existing or existing['sha'] != git_blob(content):
            result.append({'path': str(path), 'contents': base64.b64encode(content).decode('ascii')})
    return result


def main():
    env = os.environ
    require(env['GITHUB_REPOSITORY'] == REPO and env['GITHUB_EVENT_NAME'] == 'workflow_dispatch'
            and env['GITHUB_REF'] == 'refs/heads/audyt', 'Wybierz ręczne uruchomienie na gałęzi audyt.')
    sha = env['REVIEWED_SHA']
    require(re.fullmatch(r'[1-9][0-9]{0,9}', env['PR_NUMBER']) and re.fullmatch(r'[0-9a-f]{40}', sha),
            'Podaj numer PR-a oraz pełny SHA źródłowy.')
    number = int(env['PR_NUMBER'])
    pr_path = f'{API}/pulls/{number}'
    pr = read(pr_path)
    validate_pr(pr, number, sha)
    if pr['head']['repo']['id'] != pr['base']['repo']['id']:
        print('PR pochodzi z forka. Autor może pobrać artefakt wzorce z kontroli Wygląd i zapisać obrazy w swoim PR-ze.')
        return
    runs = read(f'{API}/actions/workflows/wyglad.yml/runs?event=pull_request&head_sha={sha}&per_page=100')['workflow_runs']
    run = next((r for r in runs if matching_run(r, pr)), None)
    require(run, 'Nie znaleziono ukończonego przebiegu Wygląd dla podanego PR-a i SHA.')
    run_id = run['id']
    name = f'wzorce-{run_id}-{run["run_attempt"]}-{sha}'
    artifacts = read(f'{API}/actions/runs/{run_id}/artifacts?name={name}')['artifacts']
    require(len(artifacts) == 1, 'Nie znaleziono jednego kompletu wzorców dla tej próby.')
    artifact = artifacts[0]
    source = artifact['workflow_run']
    require(artifact['name'] == name and not artifact['expired'] and 0 < artifact['size_in_bytes'] <= MAX_TOTAL
            and source['id'] == run_id and source['repository_id'] == pr['base']['repo']['id']
            and source['head_repository_id'] == pr['head']['repo']['id'] and source['head_sha'] == sha,
            'Archiwum nie odpowiada sprawdzonemu przebiegowi.')
    archive = gh(f'{API}/actions/artifacts/{artifact["id"]}/zip')
    require('sha256:' + hashlib.sha256(archive).hexdigest() == artifact['digest'], 'Niezgodny skrót archiwum.')
    baseline = Path(PREFIX)
    expected = {p.relative_to(baseline).as_posix() for p in baseline.glob('*/*.png')}
    files = additions(read_images(archive, expected), read(f'{API}/git/trees/{sha}?recursive=1'))
    if not files:
        print('Wzorce są aktualne.')
        return
    current = read(pr_path)
    validate_pr(current, number, sha)
    require(current['head']['repo']['id'] == pr['head']['repo']['id'] and current['head']['ref'] == pr['head']['ref'],
            'Zmieniono źródło PR-a od chwili odczytu archiwum.')
    query = '''mutation($input: CreateCommitOnBranchInput!) {
      createCommitOnBranch(input: $input) { commit { oid } }
    }'''
    request = {'branch': {'repositoryNameWithOwner': REPO, 'branchName': current['head']['ref']}, 'expectedHeadOid': sha,
               'message': {'headline': 'Odśwież wzorce wyglądu'}, 'fileChanges': {'additions': files}}
    result = json.loads(gh('graphql', {'query': query, 'variables': {'input': request}}))
    print('Zapisano wzorce w commicie', result['data']['createCommitOnBranch']['commit']['oid'])


if __name__ == '__main__':
    main()
