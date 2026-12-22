import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cacheName, fetchPages } from '../src/fetch.mjs';

async function withServer(handler, run) {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url, headers: request.headers });
    handler(request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`, requests);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('pages are read with a plain GET, a named client and no cookies, and saved to the cache', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'drift-'));
  try {
    await withServer(
      (request, response) => {
        response.setHeader('content-type', 'text/markdown');
        response.end(`# Page ${request.url}`);
      },
      async (base, requests) => {
        const index = await fetchPages([`${base}/docs/a`, `${base}/docs/b`], { outDir, delayMs: 0 });
        assert.deepEqual(index.map((entry) => entry.status), [200, 200]);
        assert.equal(await readFile(join(outDir, index[0].file), 'utf8'), '# Page /docs/a');
        for (const request of requests) {
          assert.match(request.headers['user-agent'], /^docs-drift-check\/\d/);
          assert.equal(request.headers.cookie, undefined);
          assert.equal(request.headers.authorization, undefined);
        }
      },
    );
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('a page that answers 404 is recorded and not saved', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'drift-'));
  try {
    await withServer(
      (request, response) => {
        response.statusCode = 404;
        response.end('missing');
      },
      async (base) => {
        const [entry] = await fetchPages([`${base}/gone`], { outDir, delayMs: 0 });
        assert.equal(entry.status, 404);
        assert.equal(entry.file, null);
      },
    );
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('the wait between pages is kept', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'drift-'));
  try {
    await withServer(
      (request, response) => response.end('x'),
      async (base) => {
        const started = Date.now();
        await fetchPages([`${base}/a`, `${base}/b`, `${base}/c`], { outDir, delayMs: 120 });
        // Two waits of 120 ms. A timer can fire a little early, so the bound leaves some room.
        assert.ok(Date.now() - started >= 200);
      },
    );
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test('a list longer than 25 pages is refused before any request is made', async () => {
  const urls = Array.from({ length: 26 }, (_, index) => `http://127.0.0.1:1/p${index}`);
  await assert.rejects(fetchPages(urls, { outDir: tmpdir(), delayMs: 0 }), /limit is 25/);
});

test('a cache file name is built from the host and the path', () => {
  assert.equal(cacheName('https://docs.example.test/docs/quickstart/react'), 'docs_example_test_docs_quickstart_react.md');
});
