import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extractAnchors,
  extractDates,
  extractLinks,
  extractNotYet,
  extractSizes,
  extractTitles,
  shorten,
} from '../src/extract.mjs';

test('a size is tied to its version and to the thing it measures', () => {
  const text = 'The widget script of version 1.2.3 weighs 937 KB, or 266 KB compressed. Other text.';
  const [fact] = extractSizes(text);
  assert.equal(fact.subject, 'script');
  assert.equal(fact.version, '1.2.3');
  assert.equal(fact.kb, 937);
  assert.equal(fact.line, 1);
});

test('a size with a thousands separator or a decimal is read as a number', () => {
  assert.equal(extractSizes('Version 2.0.0 of the script weighs 1,036 KB on a CDN.')[0].kb, 1036);
  assert.equal(extractSizes('The loader is small, and in version 2.0.0 it weighs 9.7 KB.')[0].kb, 9.7);
});

test('the version after the word weighs is not taken as the version of the size', () => {
  const [fact] = extractSizes('Version 1.0.0 of the script weighs 10 KB, and 2.0.0 is next.');
  assert.equal(fact.version, '1.0.0');
});

test('script inside another word is not the subject', () => {
  assert.deepEqual(extractSizes('The JavaScript snippet for 0.1.19 weighs 12 KB.'), []);
  assert.deepEqual(extractSizes('The description of 0.1.19 weighs 12 KB.'), []);
  assert.equal(extractSizes('The scripts of version 0.1.19 weigh and the script weighs 12 KB.')[0]?.subject, 'script');
});

test('dates, links, anchors and not-yet lines inside a fenced code block are ignored, but the block title is read', () => {
  const text = [
    '## Real [#real]',
    '```tsx title="src/app/page.tsx"',
    '// Released 31 December 2027',
    '## Fake [#fake]',
    'See [x](#nowhere) and it is not out yet.',
    '```',
    'After the block, 1 January 2026.',
  ].join('\n');
  assert.deepEqual(extractDates(text).map((fact) => fact.iso), ['2026-01-01']);
  assert.deepEqual([...extractAnchors(text)], ['real']);
  assert.deepEqual(extractLinks(text, '/p', 'https://example.test'), []);
  assert.deepEqual(extractNotYet(text), []);
  assert.deepEqual(extractTitles(text), [{ line: 2, path: 'src/app/page.tsx' }]);
});

test('a size with no version, or with no named subject, is left out', () => {
  assert.deepEqual(extractSizes('The script weighs 10 KB.'), []);
  assert.deepEqual(extractSizes('Version 1.0.0 of the thing weighs 10 KB.'), []);
});

test('a date is turned into the ISO form', () => {
  const [fact] = extractDates('It was measured on 5 December 2026 on a laptop.');
  assert.equal(fact.iso, '2026-12-05');
});

test('every date in a sentence is found', () => {
  assert.equal(extractDates('From 1 January 2026 to 31 March 2027.').length, 2);
});

test('a not-yet statement goes on the watch list, a plain negative does not', () => {
  const found = extractNotYet('The app is not in the store yet. The app is not free. Soon, coming soon.');
  assert.equal(found.length, 2);
  assert.match(found[0].quote, /not in the store yet/);
});

test('a state described with yet in the middle of a sentence is not a not-yet statement', () => {
  const found = extractNotYet('Your site is not yet connected to it, so the badge stays grey. The app is not out yet.');
  assert.equal(found.length, 1);
  assert.match(found[0].quote, /not out yet/);
});

test('a not-yet statement inside a table row or with markdown after it is still found', () => {
  assert.equal(extractNotYet('The [app](/docs/x) is not on the store yet.').length, 1);
  assert.equal(extractNotYet('It is not on the store (or the shop) yet)').length, 1);
});

test('only headings with an explicit anchor count as anchors', () => {
  const ids = extractAnchors('## Install [#install]\n## No anchor here\n### Run it [#run-it]\ntext [#not-a-heading]');
  assert.deepEqual([...ids].sort(), ['install', 'run-it']);
});

test('links with an anchor are found on the same page and on the same site only', () => {
  const text = [
    'See [a](#install), [b](/docs/other#setup), [c](https://example.test/docs/x#y)',
    'and [d](https://elsewhere.test/page#z), [e](/docs/plain).',
  ].join('\n');
  const links = extractLinks(text, '/docs/this', 'https://example.test');
  assert.deepEqual(
    links.map((link) => `${link.path}#${link.anchor}`),
    ['/docs/this#install', '/docs/other#setup', '/docs/x#y'],
  );
});

test('code block titles are read with their line numbers', () => {
  const titles = extractTitles('text\n```tsx title="src/app/layout.tsx"\ncode\n```\n```bash\nnpm i\n```');
  assert.deepEqual(titles, [{ line: 2, path: 'src/app/layout.tsx' }]);
});

test('a quote is cut to 120 characters with an ellipsis', () => {
  const long = 'word '.repeat(100);
  const out = shorten(long);
  assert.equal(out.length, 120);
  assert.ok(out.endsWith('…'));
  assert.equal(shorten('short  text'), 'short text');
});
