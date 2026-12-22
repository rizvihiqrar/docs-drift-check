<p align="center"><img src="docs/assets/banner.svg" alt="docs-drift-check: where do a product's own docs pages disagree with each other?" width="100%"></p>

# docs-drift-check

A small, read-only tool that reads a product's public docs pages and lists the places where they disagree with each other: one page says the script weighs 937 KB at version 0.1.20, another says 1,036 KB at version 0.1.26. It is for support and documentation people who want a checked list of what to fix, and for anyone who wants to see how a docs set slowly drifts. Every finding in the report was read again on the live page by a person before it was marked verified.

**[Technical guide →](TECHNICAL.md)**

## What a run looks like

The first run was on the public docs of tensorpass.app, on 22 December 2026: 12 pages, 4 checks, 2 findings that held up.

```text
| Check                      | Items examined | Findings |
|----------------------------|---------------:|---------:|
| version drift              |              3 |        1 |
| date after the run date    |             11 |        0 |
| anchor that does not exist |             12 |        0 |
| two roots on one page      |              3 |        1 |
```

*The checks table from [reports/2026-12-22.md](reports/2026-12-22.md). A clean check still shows how many items it looked at, so a zero means "looked and found nothing", not "did not look".*

## Installation

You need Node.js 22 or later. There is nothing to install: the tool has no dependencies.

```bash
git clone https://github.com/rizvihiqrar/docs-drift-check.git
cd docs-drift-check
```

## Quick start

List the pages to read in `pages.json`, then:

```bash
node src/cli.mjs fetch      # reads each page once, one per second
node src/cli.mjs check      # writes facts/<date>.json and reports/<date>.md
```

## At a glance

- Reads at most 25 public pages, one request a second, with plain GET requests, no cookies and no sign-in.
- Four checks: a size quoted at different versions, a date after the day of the run, a link to a heading that does not exist, and a page that mixes two folder roots.
- A watch list of sentences that end in "not ... yet", to look at again later.
- Each check reports how many items it examined, so an empty result still shows its work.
- Each finding carries a status: verified by hand, dismissed after checking, or not checked yet.
- Keeps only short quotes, never a copy of a page. The page cache is not committed.
- 45 tests on invented pages. Each of 17 deliberate bugs was put back once to prove the tests fail.
- One page that cannot be reached is recorded and skipped, and the run goes on.
- No dependencies and no network in CI.

## Good manners and limits

This tool is not affiliated with, or endorsed by, the owners of any site it reads. It reads only pages anyone can open, and it stops at 25 pages. It does not read a site's robots.txt itself, so check the robots.txt and the terms of a site before you point the tool at it. For the first run, I did: the site allowed these pages. A finding is a claim a person should check, not a verdict: read it on the live page before you report it to anyone.

## Licence

Apache License 2.0. See [LICENSE](LICENSE).
