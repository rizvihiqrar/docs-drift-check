import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyse, publishable } from '../src/compare.mjs';

const ORIGIN = 'https://docs.example.test';
const page = (path, text) => ({ url: `${ORIGIN}${path}`, text });
const findingIds = (result) => result.findings.map((finding) => finding.id).sort();

test('two pages that quote the same script at different versions are a finding', () => {
  const result = analyse(
    [
      page('/a', 'The widget script of version 1.0.0 weighs 900 KB.'),
      page('/b', 'Version 1.1.0 of the script weighs 1,000 KB.'),
    ],
    '2026-12-22',
  );
  assert.deepEqual(findingIds(result), ['size-script']);
  assert.equal(result.findings[0].evidence.length, 2);
});

test('two pages that quote the same version are not a finding', () => {
  const result = analyse(
    [
      page('/a', 'The script of version 1.0.0 weighs 900 KB.'),
      page('/b', 'Version 1.0.0 of the script weighs 900 KB.'),
    ],
    '2026-12-22',
  );
  assert.deepEqual(findingIds(result), []);
});

test('a script and a loader at different versions are different things', () => {
  const result = analyse(
    [page('/a', 'The script of version 1.0.0 weighs 900 KB.'), page('/b', 'In version 1.1.0 the loader weighs 9 KB.')],
    '2026-12-22',
  );
  assert.deepEqual(findingIds(result), []);
});

test('a date after the run date is a finding, the run date itself is not', () => {
  const result = analyse([page('/a', 'Shipped on 22 December 2026.\n\nPlanned for 23 December 2026.')], '2026-12-22');
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].evidence[0].note, '2026-12-23');
});

test('two future dates on one line are two findings with different ids', () => {
  const result = analyse([page('/a', 'Released 23 December 2026, updated 30 December 2026.')], '2026-12-22');
  // The date is part of the id, so an id does not change if the findings come in a different order.
  assert.deepEqual(
    result.findings.map((finding) => finding.id),
    ['future-date-a-1-2026-12-23', 'future-date-a-1-2026-12-30'],
  );
});

test('two findings whose ids would match still get different ids', () => {
  const result = analyse(
    [
      page('/x', '[a](/a/b#gone) [b](/a-b#gone)'),
      page('/a/b', '## Here [#here]'),
      page('/a-b', '## There [#there]'),
    ],
    '2026-12-22',
  );
  assert.equal(result.findings.length, 2);
  assert.equal(new Set(result.findings.map((finding) => finding.id)).size, 2);
});

test('a link to a heading that does not exist is a finding, one that exists is not', () => {
  const result = analyse(
    [
      page('/a', 'See [ok](/b#setup) and [bad](/b#missing).'),
      page('/b', '## Setup [#setup]\n\n## Other [#other]'),
    ],
    '2026-12-22',
  );
  assert.deepEqual(findingIds(result), ['anchor-b-missing']);
});

test('the same missing anchor linked twice is one finding with two places', () => {
  const result = analyse(
    [page('/a', '[x](/b#missing)'), page('/c', '[y](/b#missing)'), page('/b', '## Setup [#setup]')],
    '2026-12-22',
  );
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].evidence.length, 2);
});

test('a page with no explicit anchors is not checked at all', () => {
  const result = analyse([page('/a', '[x](/b#anything)'), page('/b', '## Plain heading')], '2026-12-22');
  assert.deepEqual(findingIds(result), []);
  assert.equal(result.checks.find((check) => check.name === 'anchor that does not exist').examined, 0);
});

test('a page that uses both app/ and src/app/ is a finding', () => {
  const text = '```tsx title="src/app/layout.tsx"\nx\n```\n```tsx title="app/callback/page.tsx"\ny\n```';
  const result = analyse([page('/next', text)], '2026-12-22');
  assert.deepEqual(findingIds(result), ['roots-next-app']);
});

test('a page that uses only one root is not a finding', () => {
  const onlySrc = '```tsx title="src/app/layout.tsx"\nx\n```\n```tsx title="src/app/callback/page.tsx"\ny\n```';
  const onlyPlain = '```tsx title="app/layout.tsx"\nx\n```';
  assert.deepEqual(findingIds(analyse([page('/one', onlySrc), page('/two', onlyPlain)], '2026-12-22')), []);
});

test('each check reports how many items it examined, so a clean run shows its work', () => {
  const result = analyse([page('/a', 'Shipped on 1 December 2026. The app is not out yet.')], '2026-12-22');
  assert.equal(result.checks.find((check) => check.name === 'date after the run date').examined, 1);
  assert.equal(result.watchList.length, 1);
});

test('what is published holds short quotes and no page text', () => {
  const long = `${'word '.repeat(60)}weighs 900 KB`;
  const result = publishable(
    analyse([page('/a', `The script of version 1.0.0 weighs 900 KB. ${long}`), page('/b', 'Version 2.0.0 of the script weighs 9 KB.')], '2026-12-22'),
  );
  for (const finding of result.findings) {
    for (const item of finding.evidence) {
      assert.ok(item.quote.length <= 120);
    }
  }
  assert.equal(Object.hasOwn(result, 'text'), false);
});
