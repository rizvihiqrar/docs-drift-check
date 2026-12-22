import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderReport } from '../src/report.mjs';

const result = {
  runDate: '2026-12-22',
  pages: ['/a', '/b'],
  checks: [{ name: 'version drift', examined: 3, findings: 2 }],
  findings: [
    { id: 'one', check: 'version drift', summary: 'First problem', evidence: [{ page: '/a', line: 4, note: 'x', quote: 'a | b' }] },
    { id: 'two', check: 'version drift', summary: 'Second problem', evidence: [{ page: '/b', line: 9, note: 'y', quote: 'quote' }] },
  ],
  watchList: [{ page: '/a', line: 2, quote: 'Not out yet.' }],
};

test('a finding shows whether it was checked, and a dismissed one moves to its own section', () => {
  const report = renderReport(result, {
    one: { status: 'verified', note: 'Checked on the live page.' },
    two: { status: 'dismissed', note: 'Optional section.' },
  });
  const findings = report.split('## Findings')[1].split('## Dismissed')[0];
  assert.match(findings, /First problem/);
  assert.match(findings, /Verified by hand/);
  assert.doesNotMatch(findings, /Second problem/);
  assert.match(report, /## Dismissed after checking[\s\S]*two[\s\S]*Optional section\./);
});

test('a finding with no entry in verified.json says it was not checked', () => {
  assert.match(renderReport(result), /Not checked yet/);
});

test('a pipe inside a quote does not break the table', () => {
  assert.match(renderReport(result), /a \\\| b/);
});

test('a pipe or a line break in the page, the note or the quote does not break the table', () => {
  const odd = {
    ...result,
    findings: [
      { id: 'odd', check: 'x', summary: 'Odd', evidence: [{ page: '/a|b', line: 1, note: 'a|b.tsx', quote: 'one\ntwo | three' }] },
    ],
  };
  const row = renderReport(odd).split('\n').find((line) => line.startsWith('| /a'));
  assert.equal(row, '| /a\\|b | 1 | a\\|b.tsx | one two \\| three |');
});

test('a run with no findings says so and still lists the checks that ran', () => {
  const clean = { ...result, findings: [], watchList: [], checks: [{ name: 'version drift', examined: 5, findings: 0 }] };
  const report = renderReport(clean);
  assert.match(report, /None that survived checking\./);
  assert.match(report, /\| version drift \| 5 \| 0 \|/);
});
