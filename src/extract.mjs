// Pulls small, checkable facts out of one docs page written in Markdown.
// Everything here is a pure function of the page text, so it is easy to test.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Words that name the thing a size belongs to. The last one before "weighs" wins.
const SUBJECTS = ['loader', 'script', 'bundle'];

const QUOTE_MAX = 120;

export function shorten(text, max = QUOTE_MAX) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

// The lines of a page that are prose: fenced code blocks and their fence lines are left out, because code and
// sample output are not claims the docs make. Line numbers count from 1 on the whole page.
export function proseLines(text) {
  const out = [];
  let inFence = false;
  text.split('\n').forEach((line, index) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (!inFence) {
      out.push({ line: index + 1, text: line });
    }
  });
  return out;
}

// Splits a page into sentences and keeps the line each one came from (counted from 1).
export function sentences(text) {
  const out = [];
  for (const { line, text: content } of proseLines(text)) {
    if (!content.trim()) {
      continue;
    }
    for (const part of content.split(/(?<=[.!?])\s+(?=[A-Z`*[(])/)) {
      out.push({ line, text: part });
    }
  }
  return out;
}

// "the script of version 0.1.20 weighs 937 KB" gives { subject: 'script', version: '0.1.20', kb: 937 }.
export function extractSizes(text) {
  const facts = [];
  for (const sentence of sentences(text)) {
    const weighs = /weighs\s+(\d[\d,]*(?:\.\d+)?)\s*KB/i.exec(sentence.text);
    if (!weighs) {
      continue;
    }
    const before = sentence.text.slice(0, weighs.index);
    const versions = [...before.matchAll(/\b(\d+\.\d+\.\d+)\b/g)];
    const version = versions.length > 0 ? versions[versions.length - 1][1] : null;
    // Whole words only, so "JavaScript" and "description" do not count as "script".
    const named = [...before.matchAll(new RegExp(`\\b(${SUBJECTS.join('|')})s?\\b`, 'gi'))];
    const subject = named.length > 0 ? named[named.length - 1][1].toLowerCase() : null;
    if (!version || !subject) {
      continue;
    }
    facts.push({
      line: sentence.line,
      subject,
      version,
      kb: Number.parseFloat(weighs[1].replace(/,/g, '')),
      quote: shorten(sentence.text.slice(Math.max(0, weighs.index - 70))),
    });
  }
  return facts;
}

// "20 December 2026" gives { iso: '2026-12-20' }.
export function extractDates(text) {
  const facts = [];
  const pattern = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})\\b`, 'g');
  for (const sentence of sentences(text)) {
    for (const match of sentence.text.matchAll(pattern)) {
      const month = String(MONTHS.indexOf(match[2]) + 1).padStart(2, '0');
      const day = match[1].padStart(2, '0');
      facts.push({
        line: sentence.line,
        iso: `${match[3]}-${month}-${day}`,
        quote: shorten(sentence.text.slice(Math.max(0, match.index - 50))),
      });
    }
  }
  return facts;
}

// Statements that end in "yet", as in "The app is not on the store yet." They go on a watch list, not in the
// findings. A sentence with "yet" in the middle, as in "not yet connected", describes a state, so it is skipped.
export function extractNotYet(text) {
  const pattern = /\b(?:not|no longer)\b[^.]*\byet[.!)`*_]*\s*$|\bcoming soon\b/i;
  return sentences(text)
    .filter((sentence) => pattern.test(sentence.text))
    .map((sentence) => ({ line: sentence.line, quote: shorten(sentence.text) }));
}

// Headings that carry an explicit anchor, written as "## Title [#the-anchor]".
export function extractAnchors(text) {
  const ids = new Set();
  for (const { text: line } of proseLines(text)) {
    const match = /^#{1,6}\s+.*\[#([A-Za-z0-9_-]+)\]\s*$/.exec(line);
    if (match) {
      ids.add(match[1]);
    }
  }
  return ids;
}

// Links that point at an anchor, on this page or on another page of the same site.
export function extractLinks(text, pagePath, origin) {
  const links = [];
  for (const { line: lineNumber, text: line } of proseLines(text)) {
    for (const match of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      let path;
      let anchor;
      if (target.startsWith('#')) {
        path = pagePath;
        anchor = target.slice(1);
      } else {
        let url;
        try {
          url = new URL(target, origin);
        } catch {
          continue;
        }
        if (url.origin !== origin) {
          continue;
        }
        path = url.pathname.replace(/\/$/, '') || '/';
        anchor = url.hash.slice(1);
      }
      if (anchor) {
        links.push({ line: lineNumber, path, anchor, quote: shorten(line.slice(Math.max(0, match.index - 40))) });
      }
    }
  }
  return links;
}

// File names written on code blocks, as in: ```tsx title="src/app/layout.tsx"
export function extractTitles(text) {
  const titles = [];
  text.split('\n').forEach((line, index) => {
    const match = /^```\S*\s+title="([^"]+)"/.exec(line);
    if (match) {
      titles.push({ line: index + 1, path: match[1] });
    }
  });
  return titles;
}

export function extractFacts(text, pagePath, origin) {
  return {
    sizes: extractSizes(text),
    dates: extractDates(text),
    notYet: extractNotYet(text),
    anchors: extractAnchors(text),
    links: extractLinks(text, pagePath, origin),
    titles: extractTitles(text),
  };
}
