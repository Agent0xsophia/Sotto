import { units, maxVolume } from "./money.ts";

// The issuer's wallet attests to this net amount. Line items never leave the browser.
export function statement(
  source: string,
  context: { contract: string; buyer: string; programId: string },
) {
  const data = JSON.parse(source);
  if (
    data?.chainId !== 97 ||
    data.currency !== "USD" ||
    data.programId !== context.programId ||
    typeof data.contract !== "string" ||
    data.contract.toLowerCase() !== context.contract.toLowerCase() ||
    typeof data.buyer !== "string" ||
    data.buyer.toLowerCase() !== context.buyer.toLowerCase()
  )
    throw new Error(
      "Statement belongs to a different programme, buyer, contract or currency.",
    );
  if (
    typeof data.reference !== "string" ||
    !/^0x[0-9a-fA-F]{64}$/.test(data.reference) ||
    /^0x0+$/.test(data.reference)
  )
    throw new Error("Missing opaque 32-byte source reference.");
  if (
    !Array.isArray(data.entries) ||
    data.entries.length < 1 ||
    data.entries.length > 10000
  )
    throw new Error("Expected 1 to 10,000 statement entries.");
  const seen = new Set<string>();
  let net = 0n;
  for (const line of data.entries) {
    if (
      !line ||
      typeof line.id !== "string" ||
      !line.id.trim() ||
      seen.has(line.id.trim())
    )
      throw new Error("Missing or duplicate transaction reference.");
    seen.add(line.id.trim());
    if (!["sale", "return"].includes(line.kind) || typeof line.usd !== "string")
      throw new Error("Expected sale or return with an exact USD string.");
    const cents = units(line.usd);
    net += line.kind === "sale" ? cents : -cents;
  }
  if (net < 0n || net > maxVolume)
    throw new Error("Net sales must be between $0 and $100B.");
  return {
    reference: data.reference as string,
    amount: String(net / 100n) + "." + String(net % 100n).padStart(2, "0"),
    count: seen.size,
  };
}
