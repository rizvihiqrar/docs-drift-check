#!/usr/bin/env node
// Usage:
//   node src/cli.mjs fetch                 read the pages listed in pages.json into cache/
//   node src/cli.mjs check [YYYY-MM-DD]    run the checks on cache/ and write facts/ and reports/

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse, publishable } from './compare.mjs';
import { fetchPages } from './fetch.mjs';
import { renderReport } from './report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (path, fallback) => {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
};

const [command, dateArg] = process.argv.slice(2);

if (command === 'fetch') {
  const { site, pages } = await readJson(join(root, 'pages.json'), { pages: [] });
  const index = await fetchPages(pages, { outDir: join(root, 'cache') });
  const failed = index.filter((entry) => entry.status !== 200);
  console.log(`Read ${index.length - failed.length} of ${index.length} pages of ${site}.`);
  for (const entry of failed) {
    console.log(`  not read: ${entry.url} (status ${entry.status})`);
  }
  process.exitCode = failed.length > 0 ? 1 : 0;
} else if (command === 'check') {
  const runDate = dateArg ?? new Date().toISOString().slice(0, 10);
  const { site } = await readJson(join(root, 'pages.json'), { site: 'the site' });
  const index = await readJson(join(root, 'cache', 'index.json'), []);
  const pages = [];
  for (const entry of index.filter((item) => item.file)) {
    pages.push({ url: entry.url, text: await readFile(join(root, 'cache', entry.file), 'utf8') });
  }
  if (pages.length === 0) {
    console.error('Nothing in cache/. Run the fetch command first.');
    process.exit(1);
  }
  const result = publishable(analyse(pages, runDate));
  const verified = await readJson(join(root, 'reports', 'verified.json'), {});
  await mkdir(join(root, 'facts'), { recursive: true });
  await mkdir(join(root, 'reports'), { recursive: true });
  await writeFile(join(root, 'facts', `${runDate}.json`), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(join(root, 'reports', `${runDate}.md`), renderReport(result, verified, { site }));
  console.log(`${result.findings.length} findings, ${result.watchList.length} on the watch list. See reports/${runDate}.md`);
} else {
  console.error('Use: fetch, or check [YYYY-MM-DD]');
  process.exit(2);
}
