// Reads public pages, one at a time and slowly, with plain GET requests. It sends no cookies and no credentials.

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_PAGES = 25;
const USER_AGENT = 'docs-drift-check/0.1 (read-only)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A readable name plus a short hash of the whole address, so two different addresses never share a file.
export function cacheName(url) {
  const { hostname, pathname, search } = new URL(url);
  const readable = `${hostname}${pathname}${search}`.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const hash = createHash('sha256').update(url).digest('hex').slice(0, 8);
  return `${readable}-${hash}.md`;
}

async function readOne(url, timeoutMs) {
  try {
    const response = await fetch(url, {
      headers: { accept: 'text/markdown, text/plain;q=0.9', 'user-agent': USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: response.status, text: response.ok ? await response.text() : '' };
  } catch (error) {
    // A timeout or a network error is recorded for this page, and the run goes on with the next one.
    return { status: 0, text: '', error: error.name === 'TimeoutError' ? 'timed out' : error.message };
  }
}

export async function fetchPages(urls, { outDir, delayMs = 1000, timeoutMs = 20000 } = {}) {
  if (urls.length > MAX_PAGES) {
    throw new Error(`Refusing to read ${urls.length} pages: the limit is ${MAX_PAGES}.`);
  }
  await mkdir(outDir, { recursive: true });
  const index = [];
  for (const [position, url] of urls.entries()) {
    if (position > 0) {
      await sleep(delayMs);
    }
    const { status, text, error } = await readOne(url, timeoutMs);
    const file = status === 200 ? cacheName(url) : null;
    if (file) {
      await writeFile(join(outDir, file), text);
    }
    index.push({ url, status, bytes: Buffer.byteLength(text), file, ...(error ? { error } : {}) });
  }
  // The index is written after every run, so it always matches what this run read.
  await writeFile(join(outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  return index;
}
