import type { Hash } from "viem";
export type History = Partial<Record<"Acceptance" | "Claim" | "pending", Hash>>;
export function trialHistory(contract: string, address?: string, getStore = () => window.sessionStorage) {
  const key = ["sotto", 97, contract, address].join(":").toLowerCase();
  function read(): History {
    const result: History = {};
    if (!address) return result;
    try {
      const data = JSON.parse(getStore().getItem(key) || "{}");
      for (const field of ["Acceptance", "Claim"] as const) {
        const value = data?.[field];
        if (typeof value === "string" && /^0x[a-fA-F0-9]{64}$/.test(value)) {
          result[field] = value as Hash;
          if (data.pending === value) result.pending = value as Hash;
        }
      }
    } catch {
      /* Storage may be blocked. Chain state is authoritative. */
    }
    return result;
  }
  function save(data: History) {
    try {
      if (address)
        getStore().setItem(
          key,
          JSON.stringify({ Acceptance: data.Acceptance, Claim: data.Claim, pending: data.pending }),
        );
    } catch {
      /* The current view still holds the hashes. */
    }
    return data;
  }
  return { read, save };
}
export function pendingTrial(history: History, accepted: boolean, claimed: boolean) {
  if (claimed || (accepted && history.pending === history.Acceptance)) return undefined;
  return history.pending;
}
