// Compares the facts of all pages and returns findings. A finding is a claim a person can check by hand.

import { extractFacts, shorten } from './extract.mjs';

const slug = (text) => text.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

export function pagePath(url) {
  return new URL(url).pathname.replace(/\/$/, '') || '/';
}

function versionDrift(pages) {
  const examined = pages.reduce((sum, page) => sum + page.facts.sizes.length, 0);
  const bySubject = new Map();
  for (const page of pages) {
    for (const fact of page.facts.sizes) {
      if (!bySubject.has(fact.subject)) {
        bySubject.set(fact.subject, []);
      }
      bySubject.get(fact.subject).push({ page: page.path, ...fact });
    }
  }
  const findings = [];
  for (const [subject, list] of bySubject) {
    if (new Set(list.map((fact) => fact.version)).size > 1) {
      findings.push({
        id: `size-${subject}`,
        check: 'version drift',
        summary: `Pages quote a size for the ${subject} at different versions`,
        evidence: list.map(({ page, line, version, kb, quote }) => ({ page, line, note: `version ${version}, ${kb} KB`, quote })),
      });
    }
  }
  return { examined, findings };
}

function futureDates(pages, runDate) {
  let examined = 0;
  const findings = [];
  for (const page of pages) {
    for (const fact of page.facts.dates) {
      examined += 1;
      if (fact.iso > runDate) {
        findings.push({
          id: `future-date-${slug(page.path)}-${fact.line}-${fact.iso}`,
          check: 'date after the run date',
          summary: `A date after ${runDate} is stated as past or present`,
          evidence: [{ page: page.path, line: fact.line, note: fact.iso, quote: fact.quote }],
        });
      }
    }
  }
  return { examined, findings };
}

function brokenAnchors(pages) {
  const ids = new Map(pages.map((page) => [page.path, page.facts.anchors]));
  let examined = 0;
  const found = new Map();
  for (const page of pages) {
    for (const link of page.facts.links) {
      const target = ids.get(link.path);
      // A page with no explicit anchors cannot be checked, so it is skipped.
      if (!target || target.size === 0) {
        continue;
      }
      examined += 1;
      if (!target.has(link.anchor)) {
        // Grouped by the real target, not by the id, since two different paths can give the same slug.
        const key = `${link.path}#${link.anchor}`;
        if (!found.has(key)) {
          found.set(key, {
            id: `anchor-${slug(link.path)}-${link.anchor}`,
            check: 'anchor that does not exist',
            summary: `A link points at #${link.anchor} on ${link.path}, which has no such heading`,
            evidence: [],
          });
        }
        found.get(key).evidence.push({ page: page.path, line: link.line, note: `#${link.anchor}`, quote: link.quote });
      }
    }
  }
  return { examined, findings: [...found.values()] };
}

function mixedRoots(pages) {
  let examined = 0;
  const findings = [];
  for (const page of pages) {
    for (const root of ['app', 'pages']) {
      const plain = page.facts.titles.filter((title) => title.path.startsWith(`${root}/`));
      const inSrc = page.facts.titles.filter((title) => title.path.startsWith(`src/${root}/`));
      examined += plain.length + inSrc.length;
      if (plain.length > 0 && inSrc.length > 0) {
        findings.push({
          id: `roots-${slug(page.path)}-${root}`,
          check: 'two roots on one page',
          summary: `One page puts files under ${root}/ and under src/${root}/`,
          evidence: [...inSrc, ...plain].map((title) => ({ page: page.path, line: title.line, note: title.path, quote: `code block titled ${title.path}` })),
        });
      }
    }
  }
  return { examined, findings };
}

function watchList(pages) {
  return pages.flatMap((page) => page.facts.notYet.map((fact) => ({ page: page.path, line: fact.line, quote: fact.quote })));
}

export function analyse(rawPages, runDate) {
  const pages = rawPages.map((raw) => {
    const path = pagePath(raw.url);
    return { path, facts: extractFacts(raw.text, path, new URL(raw.url).origin) };
  });
  const checks = [
    { name: 'version drift', ...versionDrift(pages) },
    { name: 'date after the run date', ...futureDates(pages, runDate) },
    { name: 'anchor that does not exist', ...brokenAnchors(pages) },
    { name: 'two roots on one page', ...mixedRoots(pages) },
  ];
  return {
    runDate,
    pages: pages.map((page) => page.path),
    checks: checks.map(({ name, examined, findings }) => ({ name, examined, findings: findings.length })),
    findings: uniqueIds(checks.flatMap((check) => check.findings)),
    watchList: watchList(pages),
  };
}

// An id is the key in verified.json, so two findings must never share one. A later duplicate gets -2, -3 and so on.
function uniqueIds(findings) {
  const seen = new Map();
  return findings.map((finding) => {
    const count = (seen.get(finding.id) ?? 0) + 1;
    seen.set(finding.id, count);
    return count === 1 ? finding : { ...finding, id: `${finding.id}-${count}` };
  });
}

// The part of a run that is safe to publish: short quotes only, never a copy of a page.
export function publishable(result) {
  return {
    runDate: result.runDate,
    pages: result.pages,
    checks: result.checks,
    findings: result.findings.map((finding) => ({
      ...finding,
      evidence: finding.evidence.map((item) => ({ ...item, quote: shorten(item.quote) })),
    })),
    watchList: result.watchList,
  };
}
