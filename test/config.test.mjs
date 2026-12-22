import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, parseRunDate } from '../src/config.mjs';

async function withConfig(content, run) {
  const dir = await mkdtemp(join(tmpdir(), 'drift-config-'));
  const path = join(dir, 'pages.json');
  try {
    if (content !== null) {
      await writeFile(path, content);
    }
    await run(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('a good pages.json is returned as it is', async () => {
  const content = JSON.stringify({ site: 'example.test', pages: ['https://example.test/docs'] });
  await withConfig(content, async (path) => {
    assert.deepEqual(await loadConfig(path), { site: 'example.test', pages: ['https://example.test/docs'] });
  });
});

test('a missing file, broken JSON, a missing site or an empty list each stop the run with a clear message', async () => {
  await withConfig(null, (path) => assert.rejects(loadConfig(path), /Cannot read/));
  await withConfig('{ "site": "x", }', (path) => assert.rejects(loadConfig(path), /not valid JSON/));
  await withConfig('{ "pages": ["https://example.test"] }', (path) => assert.rejects(loadConfig(path), /needs a "site"/));
  await withConfig('{ "site": "x", "pages": [] }', (path) => assert.rejects(loadConfig(path), /non-empty "pages"/));
});

test('a page that is not a web address, or not http or https, is refused', async () => {
  await withConfig('{ "site": "x", "pages": ["not a url"] }', (path) => assert.rejects(loadConfig(path), /not a web address/));
  await withConfig('{ "site": "x", "pages": ["file:///etc/passwd"] }', (path) => assert.rejects(loadConfig(path), /not http or https/));
});

test('a run date must be a real day written YYYY-MM-DD', () => {
  assert.equal(parseRunDate('2026-12-22'), '2026-12-22');
  for (const bad of ['2026-1-5', '2026-12-5', 'today', '../x', '2026-02-30', '2026-13-01', '']) {
    assert.throws(() => parseRunDate(bad), /real day/);
  }
});

test('with no argument the run date is the date on this machine', () => {
  assert.equal(parseRunDate(undefined, new Date(2026, 11, 5, 23, 59)), '2026-12-05');
});
