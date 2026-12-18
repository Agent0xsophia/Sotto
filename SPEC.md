# Sotto specification

This document is the single description of what Sotto is, what is built, what is deliberately not built, and what the limits are. If code and this document disagree, the code is the bug report.

## 1. Product

Sotto is a confidential supplier rebate engine on BNB Smart Chain testnet. Suppliers publish a rebate ladder; buyers prove their purchase volume; the rebate is computed on encrypted data; only the programme total is ever made public.

### Actors

| Actor | Can do | Can see |
|---|---|---|
| Supplier | create a programme, register buyers, close it after the deadline, reveal the total | public state, the revealed total. Never a buyer's volume or rebate |
| Buyer | submit one encrypted volume, decrypt its own rebate, grant and revoke an auditor | public state, its own rebate |
| Auditor | decrypt a buyer's rebate while a grant is active | only the rebates granted, nothing else |
| Anyone | read public state, call `finalize`, call `revealTotal` | public state, the revealed total |

## 2. Contract API (`contracts/contracts/Sotto.sol`)

| Function | Who | Notes |
|---|---|---|
| `createProgram(deadline, rates[], mins[], rateProofs[], minProofs[])` | anyone | 1 to 8 tiers, ascending. Rates are encrypted bps (1% = 100), minimums are encrypted cents. Deadline must be in the future. Each value carries its own input proof bound to this contract and `msg.sender`. |
| `addBuyer(programId, buyer)` | supplier | a buyer can be registered once |
| `submitVolume(programId, externalEuint64, proof)` | registered buyer | before the deadline, once. The proof binds the ciphertext to `msg.sender` |
| `grantAuditor(programId, buyer, auditor, validUntil)` | the buyer only | buyer must have a computed rebate; window in the future |
| `revokeAuditor(programId, buyer, auditor)` | the buyer only | |
| `finalize(programId)` | anyone | after the deadline, once. Makes the total publicly decryptable |
| `revealTotal(programId, total, proof)` | anyone | verifies the KMS signature over the handle, stores the total |
| `getProgram`, `getBuyer`, `getBuyers`, `isGrantActive`, `programCount`, `MAX_TIERS`, `MAX_VOLUME` | anyone | views |

### Rebate maths (all on ciphertext)

For tiers `(rate_i, min_i)`, i = 0..n-1 with `min_0` implicitly the base tier:

```
rate  = rate_0
for i in 1..n-1:  rate = select(volume >= min_i, rate_i, rate)
rebate = volume * rate / 10_000          // uint64 arithmetic, safe for volume <= 1e15 and rate <= 1e4
rebate = select(volume <= 1e15, rebate, 0) // out-of-range volumes earn nothing instead of reverting
total  = sum of all rebates
```

Volume is in cents, so `$2,500,000` is `250_000_000`. `MAX_VOLUME` is `1e15` cents ($10 trillion, a guard rail well above real use).

### Events

`ProgramCreated`, `BuyerAdded`, `VolumeSubmitted(volumeHandle, rebateHandle)`, `Finalized(totalHandle)`, `TotalRevealed(total)`, `AuditorGranted`, `AuditorRevoked`.

## 3. Privacy design (what is encrypted, who can decrypt, what leaks)

| Item | On-chain form | Who can decrypt |
|---|---|---|
| Tier rates and minimums | `euint64` handles | nobody (used only inside the contract) |
| Buyer volume | `euint64` handle | nobody, not even its owner through the app (the handle is allowed to the contract only) |
| Buyer rebate | `euint64` handle | that buyer; an auditor with an active grant |
| Programme total | `euint64` handle, made publicly decryptable at `finalize` | everyone |

Leaks by design: wallet addresses, timing, number of buyers, number of tiers, the deadline, and the final total. Nothing else is revealed. The FHE input proofs mean the chain never sees plaintext volumes or tiers.

## 4. Frontend (`web/`)

| Route | Purpose |
|---|---|
| `/` | story landing page: the problem, how Sotto seals each step, what each party sees, a live-looking encrypted ledger built from the real testnet run |
| `/programs` | every programme, with status, buyer count and total |
| `/create` | programme builder: deadline, tier editor (rate % and minimum $), buyer list; values are encrypted in the browser before the transaction |
| `/programs/:id` | programme detail: encrypted ledger, buyer panel (seal a volume, decrypt own rebate, grant an auditor), supplier panel (add buyers, close), total reveal |
| `/auditor` | auditor view: check the grant, decrypt a granted rebate |
| `/evidence` | real testnet transactions with BscScan links, what was decrypted, what was refused |

Stack: React 19, Vite 8, TypeScript, Tailwind v4, viem, TanStack Query, framer-motion, `@zama-fhe/sdk`. State that matters lives in the URL where it is shareable.

## 5. Backend (planned, not built yet)

A small Node service (Hono) on a free host, with these jobs:

1. Index `ProgramCreated`, `VolumeSubmitted`, `AuditorGranted`, `TotalRevealed` into a free Postgres (Neon or Supabase free tier).
2. Serve a public REST API: programmes, buyers, grants, totals, and a typed SDK for other builders.
3. Enforce the auditor grant window at the API layer, because the FHE ACL permission is permanent (D5).
4. Export: CSV and JSON rebate reports.

## 6. What is not built yet (stated honestly)

- Confidential stablecoin payout (ERC-7984 `cUSDCMock`): the contract computes rebates but does not pay them yet.
- Off-chain invoice attestation: the volume is signed by the buyer's wallet, not verified against invoices (D4).
- Backend API and SDK.
- Mainnet deployment, audits, upgrade path.

## 7. Testing

| Layer | What |
|---|---|
| Unit and integration | `contracts/test/Sotto.test.ts` and `contracts/test/Settlement.test.ts`, 12 tests on the FHE mock coprocessor: tier maths, per-buyer privacy, total-only reveal, submit rules, out-of-range volumes, grants and revocation, empty programme |
| Real network | `contracts/scripts/e2e-testnet.mjs`, full flow against BSC testnet with real relayer and KMS, see `docs/e2e-bsc-testnet.md` |
| Build | `tsc -b`, `vite build`, Hallmark sloplint |
