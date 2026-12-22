// Reads public pages, one at a time and slowly, with plain GET requests. It sends no cookies and no credentials.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_PAGES = 25;
const USER_AGENT = 'docs-drift-check/0.1 (read-only)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function cacheName(url) {
  const { hostname, pathname } = new URL(url);
  return `${hostname}${pathname}`.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') + '.md';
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
    const response = await fetch(url, {
      headers: { accept: 'text/markdown, text/plain;q=0.9', 'user-agent': USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = response.ok ? await response.text() : '';
    if (response.ok) {
      await writeFile(join(outDir, cacheName(url)), text);
    }
    index.push({ url, status: response.status, bytes: Buffer.byteLength(text), file: response.ok ? cacheName(url) : null });
  }
  await writeFile(join(outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  return index;
}
