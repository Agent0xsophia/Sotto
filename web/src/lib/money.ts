export function units(value: string): bigint {
  if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(value.trim()))
    throw new Error("Use a positive decimal with at most two fractional digits, or zero.");
  const [whole, frac = ""] = value.trim().split(".");
  return BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
}
export const maxVolume = 10000000000000n;
export function ladder(tiers: { min: string; rate: string }[]) {
  const parsed = tiers.map((t) => ({ min: units(t.min), rate: units(t.rate) }));
  if (
    !tiers.length ||
    tiers.length > 8 ||
    parsed.some((t, i) => t.min > maxVolume || t.rate > 10000n || (i > 0 && t.min <= parsed[i - 1].min))
  )
    throw new Error("Use 1–8 ascending thresholds up to $100B and rates up to 100%.");
  return parsed;
}
export function calculate(volume: bigint, tiers: ReturnType<typeof ladder>) {
  const rate = tiers.findLast((t) => volume >= t.min)?.rate ?? 0n;
  return volume > maxVolume ? 0n : (volume * rate) / 10000n;
}
