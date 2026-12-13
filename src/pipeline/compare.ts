import { MODEL_UNITS, MODEL_VERSION } from "../data/presets.ts";
import { optimizeScenario, type ModelInput } from "../model/index.ts";

/** Keep the three policies and their assumptions together at full precision. */
export function comparePolicies(scenario: ModelInput & { stressShowUpRate: number }) {
  const input = { ...scenario };
  const base = optimizeScenario(input, "base");
  const stress = optimizeScenario(input, "stress");
  return {
    modelVersion: MODEL_VERSION,
    units: { ...MODEL_UNITS },
    input,
    gridSize: base.gridSize,
    withoutOverbooking: base.withoutOverbooking,
    base: base.best,
    stress: stress.best,
  };
}
