<p align="center"><img src="docs/assets/banner.svg" alt="docs-drift-check: where do a product's own docs pages disagree with each other?" width="100%"></p>

# docs-drift-check

A read-only tool that compares a product's public docs pages with each other and lists where they contradict, for support and documentation people who want a checked list of what to fix.

**First run (22 December 2026, tensorpass.app): 12 pages · 4 checks · 2 verified findings.** One page gives 937 KB at version 0.1.20 while another gives 1,036 KB at 0.1.26, and one page mixes `app/` and `src/app/` file paths.

[Technical guide](TECHNICAL.md) · [Sample report](reports/2026-12-22.md)

## What a run looks like

| Check | Items examined | Findings |
|---|---:|---:|
| version drift | 3 | 1 |
| date after the run date | 11 | 0 |
| anchor that does not exist | 12 | 0 |
| two roots on one page | 3 | 1 |

*From [reports/2026-12-22.md](reports/2026-12-22.md). A zero means the check looked and found nothing, not that it was skipped. A person re-read each finding on the live page before it was marked verified.*

## Quick start

You need Node.js 22 or later. There are no dependencies to install.

```bash
git clone https://github.com/rizvihiqrar/docs-drift-check.git
cd docs-drift-check
# put the site name and up to 25 page addresses in pages.json
node src/cli.mjs fetch
node src/cli.mjs check
```

## At a glance

- **Scope and safety:** plain GET requests with no cookies or sign-in, one request a second, at most 25 pages. A page that cannot be reached is skipped and the run goes on. The page cache is never committed, only short quotes.
- **Checks:** a size quoted at different versions, a date after the day of the run, a link to a heading that does not exist, and a page that mixes two folder roots. A watch list holds sentences that end in "not ... yet".
- **Proof:** each check reports how many items it examined. Each finding is marked verified, dismissed or not checked. 45 tests on invented pages, and each of 17 deliberate bugs was caught.

## Limits

Not affiliated with or endorsed by the owners of any site it reads. The tool does not read a site's robots.txt itself, so check the robots.txt and terms first (I did for the first run). Treat a finding as a lead to check on the live page, not a verdict.

## Licence

Apache License 2.0. See [LICENSE](LICENSE).
