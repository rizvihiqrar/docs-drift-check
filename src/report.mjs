// Turns a run into a Markdown report. Each finding shows whether a person checked it by hand.

const STATUS_LABEL = {
  verified: 'Verified by hand',
  dismissed: 'Dismissed after checking',
};

// One cell of a Markdown table: no line break and no bare pipe.
const cell = (text) => String(text).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');

function evidenceTable(evidence) {
  const rows = evidence.map(
    (item) => `| ${cell(item.page)} | ${item.line} | ${cell(item.note)} | ${cell(item.quote)} |`,
  );
  return ['| Page | Line | What | Quote |', '|---|---:|---|---|', ...rows].join('\n');
}

export function renderReport(result, verified = {}, { site = 'the site' } = {}) {
  const lines = [`# Docs drift report, ${result.runDate}`, ''];
  lines.push(
    `Read ${result.pages.length} public pages of ${site} with plain GET requests, then ran ${result.checks.length} checks.`,
    'Quotes are short excerpts. The checks are described in TECHNICAL.md.',
    '',
    '## Checks run',
    '',
    '| Check | Items examined | Findings |',
    '|---|---:|---:|',
    ...result.checks.map((check) => `| ${check.name} | ${check.examined} | ${check.findings} |`),
    '',
  );

  const open = result.findings.filter((finding) => (verified[finding.id]?.status ?? 'unchecked') !== 'dismissed');
  const dismissed = result.findings.filter((finding) => verified[finding.id]?.status === 'dismissed');

  lines.push('## Findings', '');
  if (open.length === 0) {
    lines.push('None that survived checking.', '');
  }
  for (const finding of open) {
    const status = verified[finding.id]?.status ?? 'unchecked';
    lines.push(`### ${finding.summary}`, '', `Status: **${STATUS_LABEL[status] ?? 'Not checked yet'}**. Check: ${finding.check}. Id: \`${finding.id}\`.`, '');
    if (verified[finding.id]?.note) {
      lines.push(verified[finding.id].note, '');
    }
    lines.push(evidenceTable(finding.evidence), '');
  }

  if (dismissed.length > 0) {
    lines.push('## Dismissed after checking', '', 'Reported by a check, then found not to be a problem. Kept here so nobody has to check them again.', '');
    for (const finding of dismissed) {
      lines.push(`- \`${finding.id}\`: ${finding.summary}. ${verified[finding.id].note}`);
    }
    lines.push('');
  }

  lines.push('## Watch list', '', 'Sentences that end in "not ... yet". Not errors, and a few may describe a state of the page, not a missing product. Run the check again later to see which have changed.', '');
  if (result.watchList.length === 0) {
    lines.push('None.', '');
  } else {
    lines.push('| Page | Line | Quote |', '|---|---:|---|');
    for (const item of result.watchList) {
      lines.push(`| ${cell(item.page)} | ${item.line} | ${cell(item.quote)} |`);
    }
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}
