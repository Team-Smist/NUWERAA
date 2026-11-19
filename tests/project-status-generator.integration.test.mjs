import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile, stat, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const scriptPath = join(projectRoot, 'scripts/generate-project-status.mjs');
const gateConfigPath = join(projectRoot, 'docs/project-control/RELEASE_GATE_EVIDENCE.json');

function json(res, value, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(value));
}

function sampleIssue(number) {
  const state = number === 30 ? 'closed' : 'open';
  return {
    number,
    title: `Sample issue ${number}`,
    state,
    html_url: `https://github.com/Team-Smist/NUWERAA/issues/${number}`,
    updated_at: '2026-11-19T07:00:00Z',
    assignees: [],
    labels: [],
    comments: 0,
    milestone: null,
  };
}

function samplePr(number) {
  return {
    number,
    title: `Sample PR ${number}`,
    state: 'closed',
    merged_at: '2026-11-19T07:00:00Z',
    updated_at: '2026-11-19T07:00:00Z',
    html_url: `https://github.com/Team-Smist/NUWERAA/pull/${number}`,
    merge_commit_sha: `merge-${number}`,
    head: { ref: `feature-${number}`, sha: `head-${number}` },
    draft: false,
  };
}

function sampleRun(id, runNumber) {
  return {
    id,
    run_number: runNumber,
    name: 'CI',
    status: 'completed',
    conclusion: 'success',
    head_branch: 'main',
    head_sha: 'source-sha',
    updated_at: '2026-11-19T07:05:00Z',
    html_url: `https://github.com/Team-Smist/NUWERAA/actions/runs/${id}`,
  };
}

function runGenerator(script, apiUrl) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], {
      env: {
        ...process.env,
        GITHUB_REPOSITORY: 'Team-Smist/NUWERAA',
        GITHUB_TOKEN: 'test-token-not-a-real-secret',
        GITHUB_API_URL: apiUrl,
        GITHUB_SERVER_URL: 'https://github.com',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`generator exited ${code}: ${stderr}`));
    });
  });
}

test('integration: renders status from GitHub API, preserves unchanged timestamp, fails without erasing reports', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'nuweraa-status-'));
  const projectDir = join(temp, 'project');
  const docsDir = join(projectDir, 'docs/project-control');
  const scriptsDir = join(projectDir, 'scripts');
  await mkdir(docsDir, { recursive: true });
  await mkdir(scriptsDir, { recursive: true });
  await copyFile(scriptPath, join(scriptsDir, 'generate-project-status.mjs'));
  await copyFile(gateConfigPath, join(docsDir, 'RELEASE_GATE_EVIDENCE.json'));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(temp, { recursive: true, force: true });
  });

  let failIssues = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname.replace('/repos/Team-Smist/NUWERAA/', '');
    if (route === 'commits/main') {
      return json(res, {
        sha: 'source-sha',
        author: { login: 'project-owner' },
        commit: { message: 'feature merge', committer: { date: '2026-11-19T07:00:00Z' } },
        parents: [],
      });
    }
    if (route === 'commits/source-sha') {
      return json(res, { sha: 'source-sha', commit: { committer: { date: '2026-11-19T07:00:00Z' } } });
    }
    if (/^issues\/\d+$/.test(route)) {
      if (failIssues) return json(res, { message: 'temporary API failure' }, 503);
      return json(res, sampleIssue(Number(route.split('/')[1])));
    }
    if (/^issues\/\d+\/comments$/.test(url.pathname.split('/repos/Team-Smist/NUWERAA/')[1] ?? '')) return json(res, []);
    if (route.startsWith('issues/') && route.includes('/comments')) return json(res, []);
    if (route === 'pulls') return json(res, [samplePr(34), samplePr(33), samplePr(32)]);
    if (/^pulls\/\d+$/.test(route)) return json(res, samplePr(Number(route.split('/')[1])));
    if (route === 'actions/runs') return json(res, { workflow_runs: [sampleRun(999, 10)] });
    if (/^actions\/runs\/\d+$/.test(route)) {
      const id = Number(route.split('/')[2]);
      return json(res, sampleRun(id, id === 44469527129 ? 3 : 6));
    }
    return json(res, { message: `not found: ${route}` }, 404);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const apiUrl = `http://127.0.0.1:${address.port}`;
  const script = join(scriptsDir, 'generate-project-status.mjs');

  await runGenerator(script, apiUrl);
  const names = ['CURRENT_PROJECT_STATE.md', 'MEMBER_PROGRESS.md', 'MILESTONE_STATUS.md', 'STATUS_UPDATE_RULES.md'];
  const initial = new Map();
  for (const name of names) {
    const content = await readFile(join(docsDir, name), 'utf8');
    assert.ok(content.length > 100, `${name} should be populated`);
    initial.set(name, content);
  }
  assert.match(initial.get('CURRENT_PROJECT_STATE.md'), /source-sha/);
  assert.match(initial.get('MEMBER_PROGRESS.md'), /OPEN — progress is not inferred/);
  assert.match(initial.get('MILESTONE_STATUS.md'), /COMPLETED \/ VERIFIED/);

  const statePath = join(docsDir, 'CURRENT_PROJECT_STATE.md');
  const firstStat = await stat(statePath);
  await new Promise(resolve => setTimeout(resolve, 1100));
  await runGenerator(script, apiUrl);
  const secondStat = await stat(statePath);
  assert.equal(await readFile(statePath, 'utf8'), initial.get('CURRENT_PROJECT_STATE.md'));
  assert.equal(secondStat.mtimeMs, firstStat.mtimeMs, 'unchanged inputs must not rewrite the file');

  failIssues = true;
  await assert.rejects(runGenerator(script, apiUrl), /GitHub API 503/);
  assert.equal(await readFile(statePath, 'utf8'), initial.get('CURRENT_PROJECT_STATE.md'), 'API failure must preserve prior report');
});
