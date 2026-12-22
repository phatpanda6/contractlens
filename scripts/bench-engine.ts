import assert from "node:assert/strict";
import { cpus } from "node:os";
import { performance } from "node:perf_hooks";
import {
  compareResponses,
  compareSchemas,
  inferSchema,
  type SchemaDiff,
} from "../lib/contractlens";
import { demoProductV1, demoProductV2 } from "../lib/contractlens/demo-data";

// Make drift appear only in the last row. Sampling the first few items would
// look fast but miss a real breaking change.
function products(size: number, changed: boolean, mixed = false) {
  return Array.from({ length: size }, (_, i) => ({
    ...demoProductV1,
    id: `p_${i}`,
    price: changed && i === size - 1 ? "89.99" : 89.99,
    ...(mixed && { seller: i % 2 ? { name: "Store" } : null }),
    ...(mixed && i % 3 === 0 && { tags: ["sale", "new"] }),
  }));
}

const priceChange: SchemaDiff[] = [
  {
    type: "TYPE_CHANGED",
    path: "$[].price",
    severity: "breaking",
    from: "number",
    to: "number|string",
  },
];

const wide = Object.fromEntries(
  Array.from({ length: 1000 }, (_, i) => [`field${i}`, i]),
);

const cases = [
  {
    name: "demo v1-v2",
    baseline: demoProductV1,
    latest: demoProductV2,
    expected: [
      { type: "MISSING_FIELD", path: "title", severity: "breaking" },
      {
        type: "TYPE_CHANGED",
        path: "price",
        severity: "breaking",
        from: "number",
        to: "string",
      },
      { type: "NEW_FIELD", path: "name", severity: "info" },
    ],
  },
  ...[100, 1000, 10000].map((size) => ({
    name: `list ${size}`,
    baseline: products(size, false),
    latest: products(size, true),
    expected: priceChange,
  })),
  {
    name: "unchanged 1000",
    baseline: products(1000, false),
    latest: products(1000, false),
    expected: [],
  },
  {
    name: "mixed 1000",
    baseline: products(1000, false, true),
    latest: products(1000, true, true),
    expected: priceChange,
  },
  {
    name: "wide 1000",
    baseline: wide,
    latest: { ...wide, extra: true },
    expected: [{ type: "NEW_FIELD", path: "extra", severity: "info" }],
  },
];

// Retain the last result so the work is observable. Time batches to avoid
// measuring the clock on every microsecond-scale operation.
let lastResult: unknown;
function measure(work: () => unknown) {
  function batch(count: number) {
    const start = performance.now();
    for (let i = 0; i < count; i++) lastResult = work();
    return performance.now() - start;
  }

  let count = 1;
  const warmupEnd = performance.now() + 150;
  do {
    const elapsed = batch(count);
    if (elapsed < 5) count *= 2;
    else if (elapsed > 15 && count > 1) count /= 2;
  } while (performance.now() < warmupEnd);

  const samples = Array.from(
    { length: 31 },
    () => (batch(count) * 1000) / count,
  );
  samples.sort((a, b) => a - b);
  assert.notEqual(lastResult, undefined);
  return { batch: count, medianUs: samples[15], p95Us: samples[29] };
}

// Match the objects produced by JSON.parse in the app and CLI. Do not time parsing.
const rows = cases.flatMap(
  ({ name, baseline: before, latest: after, expected }) => {
    const baseline: unknown = JSON.parse(JSON.stringify(before));
    const latest: unknown = JSON.parse(JSON.stringify(after));
    const saved = inferSchema(baseline);
    const current = inferSchema(latest);
    const breaking = expected.filter((d) => d.severity === "breaking").length;
    const pair = () => compareResponses(baseline, latest);
    const infer = () => inferSchema(latest);
    const diff = () => compareSchemas(saved, current);
    const recheck = () => compareSchemas(saved, inferSchema(latest));

    // Check exact paths, severities, counts and verdict outside the timed loop.
    assert.deepEqual(
      pair(),
      {
        verdict: breaking ? "breaking" : "no_breaking_changes",
        counts: {
          breaking,
          info: expected.length - breaking,
          total: expected.length,
        },
        diffs: expected,
      },
      name,
    );
    assert.deepEqual(diff(), expected, name);
    assert.deepEqual(recheck(), expected, name);

    const latestBytes = Buffer.byteLength(JSON.stringify(latest));
    return Object.entries({ pair, recheck, infer, diff }).map(
      ([stage, work]) => ({
        name,
        latestBytes,
        stage,
        ...measure(work),
      }),
    );
  },
);

const environment = {
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  cpu: cpus()[0]?.model,
};
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ environment, rows }));
} else {
  console.log(environment);
  console.log("Microseconds per operation across 31 batches. Lower is better.");
  console.table(
    rows.map(({ medianUs, p95Us, ...row }) => ({
      ...row,
      medianUs: medianUs.toFixed(2),
      p95Us: p95Us.toFixed(2),
    })),
  );
}
