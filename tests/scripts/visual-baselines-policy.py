"""Offline publication policy examples. Every GitHub response is synthetic."""
import base64
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch


source = Path(__file__).resolve().parents[2] / 'tools' / 'visual-baselines.py'
spec = importlib.util.spec_from_file_location('baselines', source)
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

SHA = 'a' * 40
PR = {'number': 23, 'state': 'open', 'head': {'ref': 'test-visual', 'repo': {'id': 42, 'full_name': b.REPO}, 'sha': SHA},
      'base': {'ref': 'audyt', 'repo': {'id': 42, 'full_name': b.REPO}}}
ARTIFACT = 'wzorce-456-2-' + SHA
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0BcAAAAASUVORK5CYII=')
FIRST = 'desktop-chromium/strona--dzien.png'
SECOND = 'mobile-chromium/strona--dzien.png'


def package(images):
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, 'w') as bundle:
        for name, image in images.items():
            bundle.writestr(name, image)
    return archive.getvalue()


class Publication(unittest.TestCase):
    def setUp(self):
        tree = tempfile.TemporaryDirectory()
        self.addCleanup(tree.cleanup)
        old_dir = os.getcwd()
        os.chdir(tree.name)
        self.addCleanup(os.chdir, old_dir)
        Path(b.PRODUCER).parent.mkdir(parents=True)
        Path(b.PRODUCER).write_bytes(b'trusted definition')
        for name in (FIRST, SECOND):
            p = Path(b.PREFIX + name)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(PNG)
        self.archive = package({FIRST: PNG, SECOND: PNG})
        self.pr = copy.deepcopy(PR)
        self.current = copy.deepcopy(PR)
        self.run = {'id': 456, 'path': b.PRODUCER, 'event': 'pull_request', 'status': 'completed', 'conclusion': 'failure',
                    'repository': {'id': 42}, 'head_repository': {'id': 42}, 'head_branch': 'test-visual', 'head_sha': SHA,
                    'pull_requests': [copy.deepcopy(PR)], 'run_attempt': 2}
        self.artifact = {'id': 789, 'name': ARTIFACT, 'expired': False, 'size_in_bytes': len(self.archive),
                         'digest': 'sha256:' + hashlib.sha256(self.archive).hexdigest(),
                         'workflow_run': {'id': 456, 'repository_id': 42, 'head_repository_id': 42, 'head_sha': SHA}}
        self.tree = {'truncated': False, 'tree': [
            {'path': b.PRODUCER, 'mode': '100644', 'sha': b.git_blob(b'trusted definition')},
            {'path': b.PREFIX + FIRST, 'mode': '100644', 'sha': b.git_blob(PNG)}]}
        self.pr_reads = 0
        self.commits = []
        self.remote = patch.object(b, 'gh', side_effect=self.api).start()
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, GITHUB_REPOSITORY=b.REPO, GITHUB_REF='refs/heads/audyt',
                   GITHUB_EVENT_NAME='workflow_dispatch', PR_NUMBER='23', REVIEWED_SHA=SHA).start()

    def api(self, path, data=None):
        if path == b.API + '/pulls/23':
            self.pr_reads += 1
            reply = self.pr if self.pr_reads == 1 else self.current
        elif path == f'{b.API}/actions/workflows/wyglad.yml/runs?event=pull_request&head_sha={SHA}&per_page=100':
            reply = {'workflow_runs': [self.run]}
        elif path == f'{b.API}/actions/runs/456/artifacts?name={ARTIFACT}':
            reply = {'artifacts': [self.artifact]}
        elif path == b.API + '/actions/artifacts/789/zip':
            return self.archive
        elif path == f'{b.API}/git/trees/{SHA}?recursive=1':
            reply = self.tree
        elif path == 'graphql':
            self.assertIn('createCommitOnBranch', data['query'])
            self.commits.append(data['variables']['input'])
            reply = {'data': {'createCommitOnBranch': {'commit': {'oid': 'b' * 40}}}}
        else:
            self.fail(f'Unexpected API endpoint: {path}')
        return json.dumps(reply).encode()

    def publish(self):
        with contextlib.redirect_stdout(io.StringIO()):
            b.main()

    def denied(self):
        with self.assertRaises(ValueError):
            self.publish()
        self.assertEqual(self.commits, [])

    def test_only_changed_png_is_committed_to_the_same_reviewed_head(self):
        self.publish()
        self.assertEqual(self.pr_reads, 2)
        self.assertEqual(len(self.commits), 1)
        commit = self.commits[0]
        self.assertEqual(commit['branch'], {'repositoryNameWithOwner': b.REPO, 'branchName': 'test-visual'})
        self.assertEqual(commit['expectedHeadOid'], SHA)
        self.assertEqual(commit['fileChanges'], {'additions': [
            {'path': b.PREFIX + SECOND, 'contents': base64.b64encode(PNG).decode()}]})

    def test_same_branch_name_on_fork_does_not_authorize_publication(self):
        self.pr['head']['repo'] = {'id': 43, 'full_name': 'example/visual-tests'}
        self.publish()
        self.assertEqual(self.remote.call_count, 1)
        self.assertEqual(self.commits, [])

    def test_expected_head_changed_before_commit(self):
        self.current['head']['sha'] = 'c' * 40
        self.denied()
        self.assertEqual(self.pr_reads, 2)

    def test_trust_is_derived_from_repository_run_pr_and_artifact(self):
        for obj, key, wrong_value in [
            (self.run, 'head_repository', {'id': 43}), (self.run, 'event', 'workflow_dispatch'),
            (self.run['pull_requests'][0], 'number', 24), (self.run, 'head_sha', 'd' * 40),
            (self.artifact['workflow_run'], 'id', 457), (self.artifact['workflow_run'], 'head_repository_id', 43),
            (self.artifact, 'expired', True), (self.artifact, 'digest', 'sha256:' + '0' * 64),
            (self.tree['tree'][0], 'sha', b.git_blob(b'other definition'))]:
            with self.subTest(key=key, wrong_value=wrong_value), patch.dict(obj, {key: wrong_value}):
                self.pr_reads = 0
                self.denied()

    def test_already_current_images_leave_history_untouched(self):
        self.tree['tree'].append({'path': b.PREFIX + SECOND, 'mode': '100644', 'sha': b.git_blob(PNG)})
        self.publish()
        self.assertEqual(self.commits, [])

    def test_archive_has_only_the_complete_regular_png_set(self):
        for images in [{FIRST: b'plain text', SECOND: PNG}, {FIRST: PNG}, {FIRST: PNG, SECOND: PNG, 'notes.txt': PNG}]:
            with self.subTest(names=images.keys()), self.assertRaises(ValueError):
                b.read_images(package(images), {FIRST, SECOND})
        with patch.object(b, 'MAX_FILE', len(PNG) - 1), self.assertRaises(ValueError):
            b.read_images(self.archive, {FIRST, SECOND})

    def test_only_manual_audyt_run_accepts_a_full_commit(self):
        for env in [{'GITHUB_REF': 'refs/heads/pr'}, {'GITHUB_EVENT_NAME': 'pull_request'}, {'REVIEWED_SHA': 'abc'}]:
            with self.subTest(env=env), patch.dict(os.environ, env):
                self.denied()
                self.remote.assert_not_called()


if __name__ == '__main__':
    unittest.main()
