> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# DECISIONS

Record of significant decisions, with the reason.

## D1. One platform contract, many suppliers (Option B)
**Decision:** a single deployed `Sotto` serves every supplier; any address can `createProgram`.
**Why:** it is reusable infrastructure, not a one-off demo. Every supplier, buyer and auditor uses its own wallet against the same contract, which is also the most honest multi-party demo.
**Cost:** a slightly richer contract than a per-supplier deployment.

## D2. Volume unit and guard rail
**Decision:** volumes are integer cents (`uint64`), rates are basis points (`uint64`), rebate = `volume * rate / 10_000`, computed as multiply then divide on ciphertext. Volumes above `1e15` earn 0 instead of reverting.
**Why:** a contract cannot `require` on encrypted comparisons; `FHE.select` keeps the transaction from reverting. No 64-bit overflow for realistic values.

## D3. Each encrypted input carries its own proof
**Decision:** `createProgram` takes separate proof arrays for rates and minimums.
**Why:** an FHE input proof is bound to exactly one encrypted value, the user and the contract. Reusing a proof fails with `InvalidInputHandle`.

## D4. Authenticity of buyer volumes
**Decision:** rely on the FHE input proof, which binds the ciphertext to `msg.sender` and this contract, so a volume cannot be submitted for someone else or replayed into another contract.
**Known limit:** this proves who created the ciphertext, not that the purchase figures are true. Documented for judges.

## D5. Auditor grants and expiry
**Decision:** `grantAuditor` / `revokeAuditor` record an expiry on-chain and call `FHE.allow` on the buyer's rebate handle. The API layer refuses to serve decryptions outside the recorded window.
**Why:** FHEVM's ACL permission on a handle is permanent, so expiry cannot be enforced by the chain. This is stated honestly in the README rather than implied.
**Future:** session keys with `FHE.allowTransient` for a truly expiring grant.

## D6. Wallets
**Decision:** five separate test wallets, one per actor.
**Why:** the product is about parties who must not see each other's data. A single wallet would make the privacy claims meaningless.

## D7. Test tokens
**Decision:** start with tBNB for gas only; use cUSDCMock only if it can be obtained, otherwise deploy our own test stablecoin wrapped by a confidential wrapper.
**Why:** Zama's docs do not say whether USDCMock has a public mint.

## D8. Only the buyer can grant auditor access
**Decision:** `grantAuditor` and `revokeAuditor` require `msg.sender == buyer`. The supplier cannot open a buyer's rebate to anyone.
**Why:** the earlier version let the supplier grant access to any buyer's rebate, which would break the privacy promise (a supplier could hand a buyer's rebate to itself or a third party).
**Evidence:** contract test "supports auditor grants with an expiry and revocation" and the testnet E2E run both show the supplier attempt being refused.
