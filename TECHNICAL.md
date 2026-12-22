[← Back to overview](README.md)

# Technical guide

- [How a run works](#how-a-run-works)
- [The four checks](#the-four-checks)
- [Files and what is committed](#files-and-what-is-committed)
- [Configuration](#configuration)
- [Tests](#tests)
- [Continuous integration](#continuous-integration)
- [Limits](#limits)
- [Adding a check](#adding-a-check)

## How a run works

1. `fetch` reads each URL of `pages.json` with a plain GET, one every second, and saves the text in `cache/`. It stops before the first request if the list is longer than 25 pages. A page that does not answer 200, or that times out (20 seconds) or fails on the network, is recorded in `cache/index.json` with its status or error and is not saved. The run goes on with the next page, and the index is written at the end of every run. A cache file name is the readable address plus a short hash of the whole address, so two addresses never share a file.
2. `check` loads the cached pages, pulls small facts out of each one (`src/extract.mjs`), compares them across pages (`src/compare.mjs`), and writes two files: `facts/<date>.json` and `reports/<date>.md`.
3. A person reads each finding on the live page and records the outcome in `reports/verified.json`. The next `check` shows that status in the report.

The request headers are `accept: text/markdown, text/plain;q=0.9` and `user-agent: docs-drift-check/0.1 (read-only)`. No cookie or authorization header is ever sent, and a test asserts it.

## The four checks

| Check | What it looks for | Known ways to be wrong |
|---|---|---|
| Version drift | A sentence of the form "the script of version X weighs N KB". Two pages that give a size for the same thing (script, loader or bundle) at different versions. | A page may give an old version on purpose, for example in a changelog. Only sentences with the word "weighs" are read. |
| Date after the run date | A date written like "20 December 2026" that is later than the day of the run. | A planned date written in the future tense is also reported. |
| Anchor that does not exist | A link to `#heading` on this page or on another fetched page, where the target page has explicit anchors (written `## Title [#anchor]`) and none matches. | A page with no explicit anchors cannot be checked and is skipped. |
| Two roots on one page | Code block titles that start with `app/` and others that start with `src/app/` on the same page (the same for `pages/`). | A page that explains both layouts on purpose. |

All checks read prose only: fenced code blocks (and their fence lines) are skipped, because sample code and sample output are not claims the docs make. Only the "two roots" check reads the file names written on code blocks. A subject word such as `script` must be a whole word, so "JavaScript" does not count. Each finding has an id, which is the key in `verified.json`. The id of a date finding includes the date, and an id that would repeat gets `-2`, `-3` and so on.

There is also a watch list. It holds sentences that end in "not ... yet" or say "coming soon". It is a heuristic and not a check: a sentence such as "treat `checking` as a state that is not ready yet" describes a page state, not a missing product, and still appears on it.

## Files and what is committed

| Path | Committed | What it holds |
|---|---|---|
| `src/` | yes | The code. Built-in Node.js modules only. |
| `test/` | yes | 45 tests on invented pages and on a local test server. |
| `pages.json` | yes | The site name and the list of pages to read. |
| `cache/` | no | The text of each page as it was read. Ignored by git. |
| `facts/<date>.json` | yes | Findings, check counts and the watch list. Quotes are cut to 120 characters. |
| `reports/<date>.md` | yes | The report. |
| `reports/verified.json` | yes | The status of each finding by id: `verified` or `dismissed`, with a note. |

Nothing the tool publishes is a copy of a page. A test checks that no quote is longer than 120 characters.

## Configuration

`pages.json`:

```json
{
  "site": "tensorpass.app",
  "pages": ["https://tensorpass.app/docs", "https://tensorpass.app/help"]
}
```

| Option | Default | What it does |
|---|---|---|
| `site` | none | The name shown in the report. |
| `pages` | none | The URLs to read. At most 25. |
| `check [YYYY-MM-DD]` | today, on this machine | The run date that "date after the run date" compares with. It must be a real day written exactly like that, or the run stops with a message. The same goes for `pages.json`: a missing file, broken JSON, a missing site name, an empty list or an address that is not http or https stops the run. |

## Tests

```bash
node --test
```

The tests use no real site. The pages in them are invented, and the fetch tests talk to a server started on a free local port (or to a port where nothing listens, to test a failed request). The output of a run on 22 December 2026 is 45 passed, 0 failed.

I put 17 bugs back one at a time and ran the whole suite for each. All 17 were caught. The first attempt caught 16: a test for the id of a date finding passed with the date left out of the id, because the fallback for repeated ids hid it. The test now checks the exact ids.

| Bug put back | Caught by |
|---|---|
| A date on the run date counts as future | the date test |
| Drift needs three versions, not two | the drift test |
| The version after "weighs" is used | the version-position test |
| Pages with no anchors are checked | the no-anchors test |
| The client is not named | the fetch header test |
| The page limit is raised | the limit test |
| One root on its own is reported | the one-root test |
| Dismissed findings stay in the list | the report test |
| Quotes are not shortened | the quote tests |
| One failed page stops the whole run | the unreachable-page test |
| Cache names can collide | the cache-name test |
| `script` inside `JavaScript` counts | the whole-word test |
| Fenced code is read as prose | the fenced-code test |
| Duplicate finding ids are kept | the id test |
| Two dates on one line share an id | the exact-id test |
| A line break is kept inside a table cell | the table-cell test |
| An impossible date throws the wrong error | the run-date test |

The tests were run on Node.js 22 in a Docker container with only this folder mounted and no tokens, three times in a row after the last change, with the same result each time.

## Continuous integration

`.github/workflows/test.yml` runs `node --test` on pushes to `main` and on pull requests. It has `contents: read` permission, uses no secrets and makes no network request to any real site.

## Limits

- It reads Markdown. A site that does not serve Markdown for its pages would need a small conversion step first.
- It reads what the server returns, not what a browser draws.
- Four checks do not make a review. Many drifts, such as two pages that describe the same step in different words, need a person.
- A finding is a claim to check on the live page. Of the first run's 6 watch-list lines, at least one describes a page state and not a missing product.

## Adding a check

1. Add an extractor to `src/extract.mjs` that returns small facts with a line number and a short quote.
2. Add a function to `src/compare.mjs` that returns `{ examined, findings }` and add it to the list in `analyse`.
3. Write a test that passes on a clean invented page and one that fails on a page with the planted problem. Put the bug back once to see the test fail.
