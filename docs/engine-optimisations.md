# Engine optimisation case studies

## 1. Skip redundant primitive merges

**Problem.** In a product list, nearly every price is a number. The engine
still split two `"number"` labels, combined them, removed duplicates, sorted
and joined them to produce… `"number"`. A [CPU profile](engine-benchmark.md#opportunities-identified-at-baseline)
pointed to merging, not comparing the finished schemas.

**Decision.** In [`mergeShapes`](../lib/contractlens/infer-schema.ts), return
immediately for two identical single type names. For example, prices 10 and
20 have different **values** but the same **type**. A later `"20"` still goes
through the full merge and produces `number|string`. Even identical unions
still need normalising: `string|number` must become `number|string`.

Sampling fewer rows could miss the only change. Rewriting the array loop at
the same time would make it hard to tell which change helped. This keeps the
full scan and reduces work per field without changing the algorithm's complexity.

| Local engine operation | Before | After | Time saved |
| --- | ---: | ---: | ---: |
| Compare two 1,000-product lists | 1.307 ms | 0.504 ms | 61.5% |
| Compare two 10,000-product lists | 12.975 ms | 5.279 ms | 59.3% |
| Recheck 10,000 products against a saved schema | 6.482 ms | 2.574 ms | 60.3% |
| Compare two mixed 1,000-product lists | 2.514 ms | 1.350 ms | 46.3% |

**Evidence.** [Three alternating before/after pairs](engine-primitive-merge.csv)
on the [same machine and runner](engine-benchmark.md), using fresh processes
and the median of run medians. The before column remeasures commit `0ccc14d`
rather than reusing the earlier session. All 241 tests passed, including a
new union-order regression test. The list benchmark changes only the final row.

**Scope.** This is engine time on synthetic lists, not website latency. The
single-product demo was effectively unchanged (0.685 vs 0.688 µs). Neither
it nor the flat object exercises list merging, so don't credit timing
variation there to this change.

## 2. Merge each item as it arrives

**Before:** `map` built an array of 10,000 item schemas, then `reduce`
merged them. **After:** [`inferSchema`](../lib/contractlens/infer-schema.ts)
starts with the first item's schema and merges each subsequent item immediately.
Starting with an empty object would incorrectly mark first-row fields as optional.
Empty lists still return `[]`.

This removes the intermediate array without changing the merge order or
sampling rows. The input is still in memory. We did not measure peak memory.

| 10,000 products | Original | Skip equal types | Plus single pass |
| --- | ---: | ---: | ---: |
| Compare both lists | 12.816 ms | 5.233 ms | 5.104 ms |
| Recheck against saved schema | 6.623 ms | 2.578 ms | 2.614 ms |

**Decision.** Keep the loop, but attribute most of the 60.2% overall reduction
to the first change. The loop alone cut comparison time by 2.5% in this
trial; rechecks took 1.4% longer and mixed-list comparisons took 0.6% longer.
In [eight extra pairs](engine-single-pass-repeat.csv) limited to the 10,000-row
case, the loop won seven times on each path. Median comparison time went
from 5.212 to 5.066 ms, and rechecks from 2.556 to 2.491 ms. A small gain,
not a consistent improvement across workloads.

**Method.** [Three full rounds](engine-single-pass.csv) rotated the starting
version: original (`0ccc14d`), before (`e81979c`) and after (single pass).
The focused repeat alternated which version went first. Same [runner and
machine](engine-benchmark.md); fresh Node processes, median of run medians.
The README compares the original and final versions in the same trial.
An additional check matched 3,375 combinations of three items against the
previous engine for both inferred schema and comparison output.
