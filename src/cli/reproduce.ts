import { STRESS_EXAMPLE } from "../data/presets.ts";
import { comparePolicies } from "../pipeline/compare.ts";

const report = comparePolicies(STRESS_EXAMPLE);
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
