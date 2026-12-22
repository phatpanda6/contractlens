# ContractLens

[![CI](https://github.com/phatpanda6/contractlens/actions/workflows/ci.yml/badge.svg)](https://github.com/phatpanda6/contractlens/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-brightgreen)](https://contractlens-iota.vercel.app/)

**Catch breaking API changes before your users do.**

ContractLens tells you whether an API response change breaks the code that uses it — and proves it, instead of guessing.

A backend can remove a field or turn a number into a string without warning. That can silently break rendering, sorting, formatting, or calculations in the frontend that consumes it. ContractLens compares a saved baseline response with the latest response, reports exactly what changed, and checks whether that change actually breaks your code.

> **Try it in 2 minutes:** [Open the live demo](https://contractlens-iota.vercel.app/). Choose the saved baseline version and select **Run check** for a Pass. Switch to the other version and run again for an expected Fail with 3 changes. The shared baseline can be v1 or v2.

![ContractLens dashboard with Version 1 as the baseline and Version 2 selected. The check found two breaking schema changes and one informational change.](docs/images/demo.png)

## What it does

ContractLens has three parts that share one deterministic checker:

- **A deterministic checker** — pure TypeScript that compares two JSON responses and reports missing fields, new fields, and type changes, with exit codes `0` (no breaking changes), `1` (breaking changes), and `2` (invalid input). No web app, database, or model key needed:
  ```bash
  npm run compare -- examples/products-consumer/fixtures/product-v1.json examples/products-consumer/fixtures/product-v2.json
  ```
- **A Claude Code skill** — `api-change-investigation` runs the checker, searches the code that uses the response, and, when given a test command, runs the test against each changed field on its own. Each field gets exactly one evidence-backed label: Confirmed broken, Used but test passes, May be affected, No usage found, or Observed change only.
- **A web app** — the same checker with a saved baseline, run history, and explicit baseline acceptance, backed by Next.js and PostgreSQL. The [live demo](https://contractlens-iota.vercel.app/) runs it against two built-in demo routes.

> Deterministic code decides pass or fail. AI never decides pass or fail — it investigates possible impact and shows its evidence.

## A concrete example

The included example changes a product response from v1 to v2. The checker finds 3 breaking changes and 1 informational change. The skill then proves which one actually breaks the consumer:

| Field | Change | Finding | Evidence |
| --- | --- | --- | --- |
| `price` | number -> string | Confirmed broken | Test fails with only this field changed: `product.price.toFixed is not a function` at `format-product.ts:12` |
| `title` | removed | Used, but test passes | Read at `format-product.ts:12`; the test passes with only this change, but it checks only the price |
| `inStock` | boolean -> string | No usage found | No reads in `examples/products-consumer` |
| `name` | added | Observed change only | None needed — informational only |

## Evidence, not hype

This project was built to be checked, not just claimed:

- **I tested the strongest criticism of this project.** A founder told me Claude could already do this. On real code, he was right: plain Claude matched the answer key in 3 of 3 runs, and my first skill in 0 of 3. I changed the skill to test each field on its own, and it then matched 3 of 3 on the same case. It adds proof, not a better answer.
- A separate experiment tested whether an automatic check could make Claude more token-efficient. It didn't: the hook used about 6% *more* tokens, against a target of 20% fewer. That result is published in full, with raw logs, in [docs/health-check-experiment](docs/health-check-experiment/README.md).
- Methods, prompts, results, and limits for both comparisons are in [docs/skill-comparison](docs/skill-comparison/README.md) and [docs/real-codebase-trial](docs/real-codebase-trial/README.md). Samples are small (three runs per side), and the README says so.

### Engine performance

Comparing two synthetic lists of 10,000 products took **60% less time** in a local Node benchmark. Only the last product changed, so the checker still had to inspect every row.

![Median engine time: original 12.816 ms, skipping equal primitive merges 5.233 ms, plus single-pass inference 5.104 ms. Lower is better.](docs/images/engine-performance.svg)

Run `npm run bench` to measure the current engine. [Case studies and raw results](docs/engine-optimisations.md) cover both changes and their limits. Timings exclude HTTP, storage and rendering.

## Tech stack

Next.js 16 · React 19 · TypeScript · Prisma / PostgreSQL · Vitest · Playwright · Vercel AI Gateway

Tested with Vitest unit and route tests and Playwright end-to-end tests (v1 Pass → v2 Fail → accept as baseline → v2 Pass), all run in GitHub Actions on every push and pull request.

## Quick start

```bash
npm install
npm run compare -- examples/products-consumer/fixtures/product-v1.json examples/products-consumer/fixtures/product-v2.json
npm test
```

The web app also needs PostgreSQL — see [docs/development.md](docs/development.md) for database setup, migrations, and browser tests. To try the skill in your own project, see [Investigate an API change in Claude Code](#investigate-an-api-change-in-claude-code) below.

## Investigate an API change in Claude Code

### Install it in your own project

The skill is a Claude Code plugin. Its checker is one JavaScript file bundled inside the skill, so the only requirement is Node. Run these once:

```bash
claude plugin marketplace add phatpanda6/contractlens
```

```bash
claude plugin install contractlens@contractlens
```

Then open your own project in Claude Code and ask it to use the api-change-investigation skill.

To get a newer version later, run these in order, then restart Claude Code:

```bash
claude plugin marketplace update contractlens
```

```bash
claude plugin update contractlens@contractlens
```

### What to give it

The skill lives in `plugin/skills/api-change-investigation/`. It also loads when you open this repository in Claude Code. Give it:

1. the old response file (the baseline);
2. the new response file;
3. the folder of code that uses the response; and
4. optionally, a test command with `{response}` where the response file path goes.

To try it on the included example, run `npm install`, then paste this prompt:

```text
Use the api-change-investigation skill. Baseline: examples/products-consumer/fixtures/product-v1.json. Latest: examples/products-consumer/fixtures/product-v2.json. Consumer folder: examples/products-consumer. Test command: PRODUCT_FIXTURE={response} npx vitest run examples/products-consumer
```

The report for that example:

| Field | Change | Could break code? | Finding | Evidence |
| --- | --- | --- | --- | --- |
| `price` | number -> string | Yes | Confirmed broken | the test fails with only this field changed: `product.price.toFixed is not a function` at `format-product.ts:12` |
| `title` | removed | Yes | Used, but test passes | read at `format-product.ts:12`; the test passes with only this change, but it checks only the price |
| `inStock` | boolean -> string | Yes | No usage found | no reads in `examples/products-consumer`; the test passes with only this change |
| `name` | added | No | Observed change only | none needed |

"Could break code?" is the checker's rule about the response shape: Yes means breaking, No means informational. The checker calls three of these changes breaking. Only one is proven to break this consumer. Each changed field gets exactly one label:

- **Confirmed broken:** a test passes with the old response and fails when only this field is changed. The test output is quoted.
- **Used, but test passes:** code reads the field, and the test passes when only this field is changed. This proves only what that test checks.
- **May be affected:** code reads the field, with file and line, but there is no test result for it.
- **No usage found:** the change is breaking by the schema rule, but no code in the folder reads the field.
- **Observed change only:** an informational change, such as a new field.

The skill is read-only. It never edits files in the repository, writes a test, changes a baseline, treats a removed field and a new field as a rename, or reports a test result it did not run. Without a test command it never says "confirmed broken" or "used, but test passes".

To test one field at a time, the skill uses its bundled checker (the same code as `npm run isolate`), which writes one response file per change: the old response with only that change applied. A test that stops at its first failure can then still show a second break behind it.

This example uses saved response files. It is not live monitoring. The skill has been run on this example and on one real codebase, described below.

## Compare two responses from the terminal

The checker also runs on its own. It needs no web app, database or model key.

```bash
npm run compare -- examples/products-consumer/fixtures/product-v1.json examples/products-consumer/fixtures/product-v2.json
```

```text
Breaking changes detected
3 breaking, 1 info
  [breaking] `title` is missing
  [breaking] `price` changed from number to string
  [breaking] `inStock` changed from boolean to string
  [info] `name` was added
```

Add `--json` for machine-readable output. Exit codes:

| Code | Meaning |
| --- | --- |
| `0` | no breaking changes, including identical responses |
| `1` | breaking changes |
| `2` | invalid input: a missing file, invalid JSON, or wrong arguments |

## With and without the skill

Claude can investigate this change without the skill, so the same example was run in fresh Claude Code sessions both ways, three times each. Without the skill, Claude already ran the test against both responses, cited file and line, and gave consistent answers. The difference in these runs was that the skill separated proven breaks from possible ones, did not describe `title` and `name` as a rename, and used the same report layout every time.

The same comparison was then run on real code, this project's own web app, with a made-up change to a real response. There, plain Claude gave the more useful answer: it read the validation code and correctly said which changes break it, while the skill's rules left a real break and a harmless change under the same "may be affected" label.

The skill was then changed to test each changed field on its own. Re-run on the same trial, it matched the answer key in 3 of 3 runs, with a test run behind each verdict. Plain Claude had reached the same conclusions by reading the code, so the change adds proof, not a different answer. It was also measured on the trial it was designed from, which is a check that the fix works, not an independent test.

Both are small samples, three runs per side, and neither is evidence about the skill in general. The methods, prompts, results and limits are in [docs/skill-comparison](docs/skill-comparison/README.md) and [docs/real-codebase-trial](docs/real-codebase-trial/README.md).

A founder suggested a different moat: an automatic check that prevents breaks and makes Claude more token efficient. That was tested too, with a hook that checks types and tests after every edit and before Claude finishes, on three refactoring tasks, nine runs per side. Claude was correct in every run either way, but the hook used about 6% more tokens, against a bar of 20% fewer set beforehand. Plain Claude already searched for every use before editing, and 97% of billed tokens in this project's own sessions came from re-reading the conversation, so a check that adds turns costs more. Details: [docs/health-check-experiment](docs/health-check-experiment/README.md).

## Live Demo

[Open the deployed ContractLens demo](https://contractlens-iota.vercel.app/)

The web app is the hosted demo and a place to inspect saved check history. It runs the same checker against two built-in demo routes. Live AI explanations are available only in local development.

To see a breaking change:

1. Choose the version marked **Baseline** and click **Run check**. The result should be `Pass` with `0 changes found`.
2. Choose the other version and click **Run check**. Expect a `Fail` with three changes. From v1 to v2, `price` changes from number to string, `title` is missing, and `name` is added. With a v2 baseline the changes are reversed.
3. Select `price` under **Detected changes** to highlight it in both JSON panels. Switch from **Response** to **Schema** to compare types instead of values.
4. Optionally, click **Accept as new baseline** after reviewing the changes. This changes the baseline for everyone, not the recorded result.
5. Click **Run check** again to verify the new baseline. The earlier failed check stays in history.

![Focused comparison of price: the Version 1 response contains the number 89.99 and Version 2 contains the string "89.99".](docs/images/inspect-price.png)

The full walkthrough and a description of the comparison screen are in [docs/web-app.md](docs/web-app.md).

## Video Walkthrough

[Watch the web app walkthrough](https://www.loom.com/share/789d89b95aa64d328a32f2c0d16136d5)

The recording demonstrates local development: comparing the built-in responses,
generating an AI explanation, reloading saved results, and accepting a new
baseline. Live AI generation is disabled in the public hosted demo.

A recording of the skill workflow is not linked yet.

## Why ContractLens?

Frontend developers often depend on API responses they do not fully control. A small backend response change, such as removing a field or changing a number into a string, can silently break UI rendering, sorting, formatting, or calculations.

ContractLens focuses on one narrow problem: detecting response-shape drift quickly from real API responses.

It matters most to people who consume an API owned by another team or company. They often never see the provider's diff, and may not know which of their own code depends on a changed field.

The MVP is intentionally lightweight:

- provide an endpoint
- capture the current response shape as a baseline
- run the endpoint again later
- detect missing fields, new fields, and type changes
- explain what changed in readable language

ContractLens is not trying to replace Postman or other API platforms. It is intentionally narrower: a quick response-shape check that needs no hand-written schema.

## How it works

The checker is pure TypeScript. It does not depend on React, Next.js, a database or AI.

```text
real API response
  -> inferSchema()
  -> JsonSchemaShape
  -> compareSchemas()
  -> SchemaDiff[]
  -> formatDiff()
  -> readable messages
```

Deterministic code decides what changed and whether a change is breaking. AI never decides pass or fail. In the web app it explains possible impact; in the skill it searches the consuming code and reports its evidence.

- [docs/engine.md](docs/engine.md): the engine functions, with examples, and how changes are classified.
- [docs/architecture.md](docs/architecture.md): request flows, trade-offs, test strategy and the AI design principle.

## Known Limitations

- A list is described by all of its items merged together, so the checker knows
  only what the saved response contained. If a field is first seen as `null` or
  missing in a later response, that is reported as breaking even if the API
  always allowed it. Empty lists have no known item shape.
- The current UI is centred on the seeded Demo Project and its first endpoint;
  project creation and endpoint selection are not part of this demo yet.
- The public hosted demo accepts only `/api/demo/products/v1` and
  `/api/demo/products/v2`. Local and self-hosted installations can use validated
  public HTTPS endpoints.
- Visitors to the public demo share its endpoint configuration, baseline, and
  check history, so another visitor can change what is currently displayed.
- The dashboard shows the five most recent checks rather than an unbounded
  history.
- Endpoint checks require JSON responses and use a five-second timeout and a
  1 MiB response limit.
- Production observability currently consists of structured per-run summaries;
  metrics and alerting are not implemented.
- Live AI explanations require local development and a configured Gateway key;
  the public hosted demo does not offer the Explain action.
- The compare command reads saved JSON files. It does not fetch URLs.
- The investigation skill has been run only on the included example consumer,
  on this project's own web app, and in a small separate project outside
  this repository, including once after installing it from GitHub
  ([docs/install-check](docs/install-check/README.md)). Nobody else has
  installed it yet. It searches only the folder it is given, and it
  can confirm a break only when it is given a test command.
- The skill's per-field results are only as good as the test it is given.
  "Used, but test passes" means that one test passed, not that the change is safe.
- The per-field step was designed from the web app trial and re-measured on
  that same trial, not on new code. Changes inside arrays cannot be tested
  one at a time yet. See
  [docs/real-codebase-trial](docs/real-codebase-trial/README.md).

## Getting started

The compare command, the example consumer and the skill need only Node.js and the dependencies:

```bash
npm install
```

```bash
npm run compare -- examples/products-consumer/fixtures/product-v1.json examples/products-consumer/fixtures/product-v2.json
```

```bash
npm test
```

The web app also needs PostgreSQL. Database setup, environment variables, migrations and the browser tests are in [docs/development.md](docs/development.md).

## Status and next steps

Working today:

- The schema engine, the compare command and the example consumer, covered by unit tests.
- The investigation skill, run on the example consumer and on this project's own web app.
- The database-backed web app: capture a baseline, run a check, review the changes, accept a new baseline, and keep the history.
- GitHub Actions runs the unit tests, lint, the production build and the browser tests on every push and pull request.

The detailed list is in [docs/architecture.md](docs/architecture.md#current-status).

Next:

- Complete a targeted keyboard, visible-focus, screen-reader announcement,
  narrow-viewport, long-JSON, and slow/failing-operation audit.
- Record the skill workflow and link it here.
- Try the improved skill on a codebase and change it was not designed from.

## How this was built

- I wrote the first version of the schema engine and the web app myself, using an AI assistant as a mentor for explanations and review.
- The later engine change that describes lists by all of their items was implemented with Claude Code. I chose how optional and mixed fields are recorded and what counts as breaking.
- The compare command, the example consumer, the investigation skill, the comparison and this documentation were implemented with Claude Code. Those commits are co-authored by Claude.
- For that work I made the design decisions and approved each plan before it was built: the four report labels, which demo field goes unused, leaving `title` untested, the rule that only a failing test confirms a break, and publishing the comparison as it came out.

## More documentation

- [docs/engine.md](docs/engine.md): engine functions and change classification
- [docs/architecture.md](docs/architecture.md): architecture, trade-offs, test strategy and detailed status
- [docs/web-app.md](docs/web-app.md): the full web app demo walkthrough
- [docs/development.md](docs/development.md): full local setup and tech stack
- [docs/skill-comparison](docs/skill-comparison/README.md): the skill compared with plain Claude on the example
- [docs/real-codebase-trial](docs/real-codebase-trial/README.md): the same comparison on this project's web app
- [docs/health-check-experiment](docs/health-check-experiment/README.md): whether an automatic check makes Claude more token efficient
