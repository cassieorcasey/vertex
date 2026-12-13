import type { ModelInput } from "./types.ts";

/** Convert a finite JS number's decimal representation to an integer and scale. */
export function decimal(value: number) {
  const [coefficient, exponent = "0"] = value.toString().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const places = fraction.length - Number(exponent);
  const units = BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, -places));
  return { units, scale: 10n ** BigInt(Math.max(0, places)) };
}

// Exact decimal arithmetic at the demand cutoff and integer boundaries.
export function decimalDemand(input: ModelInput, price: number) {
  const alpha = decimal(input.demandIntercept);
  const beta = decimal(input.priceSensitivity);
  const p = decimal(price);
  const denominator = beta.scale * p.scale;
  const numerator = alpha.units * denominator - beta.units * p.units * alpha.scale;
  return { numerator, denominator: alpha.scale * denominator };
}
