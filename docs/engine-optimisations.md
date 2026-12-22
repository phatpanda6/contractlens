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
