import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { MODEL_UNITS, MODEL_VERSION, STRESS_EXAMPLE } from "../src/data/presets.ts";
import { evaluateScenario, optimizeScenario } from "../src/model/index.ts";
import { comparePolicies } from "../src/pipeline/compare.ts";

test("the reference command prints reproducible JSON with the inputs and policies", () => {
  const command = fileURLToPath(new URL("../src/cli/reproduce.ts", import.meta.url));
  const run = () => execFileSync(process.execPath, [command], { encoding: "utf8" });
  const output = run();
  assert.equal(run(), output);

  const base = optimizeScenario(STRESS_EXAMPLE, "base");
  const stress = optimizeScenario(STRESS_EXAMPLE, "stress");
  assert.deepEqual(JSON.parse(output), {
    modelVersion: MODEL_VERSION,
    units: MODEL_UNITS,
    input: STRESS_EXAMPLE,
    gridSize: 17061,
    withoutOverbooking: base.withoutOverbooking,
    base: base.best,
    stress: stress.best,
  });
});

test("comparison uses the caller's assumptions and preserves the input snapshot", () => {
  const input = { ...STRESS_EXAMPLE, capacity: 75, stressShowUpRate: 0.97 };
  const report = comparePolicies(input);
  input.capacity = 30;
  assert.equal(report.input.capacity, 75);
  assert.equal(report.gridSize, 141 * 91);
  for (const result of [report.base, report.stress, report.withoutOverbooking]) {
    assert.deepEqual(evaluateScenario(report.input, result), result);
  }
  assert.ok(report.withoutOverbooking.quota <= 75);
  assert.ok(report.stress.stressFeasible);
});
