#!/usr/bin/env node
// Usage:
//   node src/cli.mjs fetch                 read the pages listed in pages.json into cache/
//   node src/cli.mjs check [YYYY-MM-DD]    run the checks on cache/ and write facts/ and reports/

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse, publishable } from './compare.mjs';
import { loadConfig, parseRunDate } from './config.mjs';
import { fetchPages } from './fetch.mjs';
import { renderReport } from './report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

const [command, dateArg] = process.argv.slice(2);

try {
  if (command === 'fetch') {
    const { site, pages } = await loadConfig(join(root, 'pages.json'));
    const index = await fetchPages(pages, { outDir: join(root, 'cache') });
    const failed = index.filter((entry) => entry.status !== 200);
    console.log(`Read ${index.length - failed.length} of ${index.length} pages of ${site}.`);
    for (const entry of failed) {
      console.log(`  not read: ${entry.url} (${entry.error ?? `status ${entry.status}`})`);
    }
    process.exitCode = failed.length > 0 ? 1 : 0;
  } else if (command === 'check') {
    const runDate = parseRunDate(dateArg);
    const { site } = await loadConfig(join(root, 'pages.json'));
    const index = await readJson(join(root, 'cache', 'index.json'), []);
    const pages = [];
    for (const entry of index.filter((item) => item.file)) {
      pages.push({ url: entry.url, text: await readFile(join(root, 'cache', entry.file), 'utf8') });
    }
    if (pages.length === 0) {
      fail('Nothing in cache/. Run the fetch command first.');
    }
    const result = publishable(analyse(pages, runDate));
    const verified = await readJson(join(root, 'reports', 'verified.json'), {});
    await mkdir(join(root, 'facts'), { recursive: true });
    await mkdir(join(root, 'reports'), { recursive: true });
    await writeFile(join(root, 'facts', `${runDate}.json`), `${JSON.stringify(result, null, 2)}\n`);
    await writeFile(join(root, 'reports', `${runDate}.md`), renderReport(result, verified, { site }));
    console.log(`${result.findings.length} findings, ${result.watchList.length} on the watch list. See reports/${runDate}.md`);
  } else {
    fail('Use: fetch, or check [YYYY-MM-DD]', 2);
  }
} catch (error) {
  fail(error.message);
}
