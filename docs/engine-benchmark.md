# ContractLens engine benchmark

Run `npm run bench` after installing dependencies. For machine-readable output,
use `npm run --silent bench -- --json`. No database, server or API key is needed.

See the [optimisation case studies](engine-optimisations.md) for before/after results.

## What one operation measures

- **Pair:** `compareResponses` on two parsed responses, including both schema
  inferences, the diff, counts and verdict. This is the core of the CLI.
- **Recheck:** infer the latest schema and compare it with a precomputed
  baseline, as in the web app. Excludes the route's final status check.
- **Infer:** infer only the latest response's schema.
- **Diff:** compare two precomputed schemas.

Inputs are generated and JSON-round-tripped before timing. These are warm
in-process timings, not CLI startup, JSON parsing, HTTP, database, AI or page
latency. Each column is measured independently; don't add or subtract them
to estimate overhead.

## Baseline

Engine at `0c765f4`, Node v24.13.1, Apple M5, macOS arm64.
[Three runs](engine-baseline.csv), each in a fresh Node process, run one at
a time. **Microseconds per operation** (1,000 µs = 1 ms). Each cell is the
median of the three run medians. Lower is better.

| Case | Latest bytes | Pair µs | Recheck µs | Infer µs | Diff µs |
| --- | ---: | ---: | ---: | ---: | ---: |
| demo v1-v2 | 66 | 0.686 | 0.712 | 0.051 | 0.650 |
| list 100 | 6,493 | 126.442 | 65.618 | 67.182 | 1.001 |
| list 1000 | 65,893 | 1360.708 | 664.880 | 626.839 | 0.933 |
| list 10000 | 668,893 | 13260.250 | 6582.709 | 6654.792 | 0.978 |
| unchanged 1000 | 65,891 | 1264.078 | 623.521 | 628.146 | 0.797 |
| mixed 1000 | 93,241 | 2398.833 | 1187.474 | 1238.620 | 1.921 |
| wide 1000 | 14,794 | 388.875 | 290.622 | 83.395 | 202.139 |

The demo uses the built-in product versions. Synthetic lists change only the
last item's price from number to string. The unchanged case is a control;
the mixed list adds nullable sellers and optional tag arrays. The wide case
adds one field to a flat object with 1,000 fields. These are repeatable
workloads, not a sample of production traffic.

The [runner](../scripts/bench-engine.ts) checks the exact expected differences,
counts and verdict before timing each case. It warms each stage for at least
150 ms, adjusts batch size, then takes 31 fixed-size batches. Each sample is
elapsed time divided by operations in that batch. The reported p95 is the
30th sorted sample, **not** the 95th percentile of individual request latencies.

## Opportunities identified at baseline

For 10,000 products, comparing the two already-inferred schemas takes about
1 µs. Inferring one list takes about 6.65 ms. A separate Node CPU profile of
400 inferences of the changed 10,000-item list attributed 630 of 2,202 samples
to `mergeObjects`, 439 to `joinShape`, 418 to `splitShape` and 327 to
`mergeShapes` (self samples, one local profile). This suggests where to look;
it does not predict the speedup.

1. First test a shortcut in `mergeShapes` for identical primitive type names.
   Repeated fields like two numeric prices need no splitting, deduplication
   or sorting. Keep the general path for different types and compound shapes.
2. Separately try inferring and merging each item in one pass instead of
   retaining an array of all item shapes. Still examine every item.
3. For wide objects only, consider skipping equal primitive comparisons in
   `compareSchemas`. Diffing costs more than inference here, unlike the lists.

## Comparing a candidate

Keep the runner, fixtures, Node version, hardware and power settings fixed.
Repeat the unchanged engine and candidate three times each, alternating them
on an otherwise idle machine. Run `npm test` separately. Preserve optional
fields, nulls, mixed types, diff ordering and last-row detection. If the engine
changes, rebuild its bundled skill checker before running its freshness test.

Compare the median of run medians for the same case and stage. Report
`100 × (before − after) / before` as **percent less time**, together with
both absolute timings. If the change is small relative to run-to-run variation,
repeat before drawing conclusions. Check every case for regressions. Keep
timing thresholds out of shared CI; these numbers are machine-dependent.
