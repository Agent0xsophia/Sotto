> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Sotto — Product Plan (plain-English version)

Status: planning only. Nothing is built yet.
Track: Zama — Confidential Onchain Finance (BNB Privacy Hackathon, BSC testnet).
Deadline: 15 Jan 2027, 23:59 UTC (16 Jan 2027, 00:59 WAT).

---

## 1. The story in one paragraph

A distributor buys $4M of goods a year from a manufacturer. The contract says: at the end of the
year, you get a rebate of X% depending on how much you bought (for example 2% under $1M, 5% over
$4M). To get paid, the distributor has to send its sales figures to a rebate platform. That platform,
and the manufacturer's finance team, then see **every buyer's volume and the rebate formula**. The
buyer does not want competitors or other suppliers to see its volume. The manufacturer does not want
every buyer to see the exact tier ladder. But both sides need **one number everyone can trust**.

**Sotto computes rebates on encrypted data.** The manufacturer sets the tier ladder encrypted.
Each buyer submits its volume encrypted. The smart contract multiplies and adds on the encrypted
numbers and publishes **only the total rebate**. Nobody sees any individual volume. The numbers are
signed, so the result is verifiable, and it is paid out in a confidential stablecoin on BNB Chain.

Tagline: **"Rebates, quietly."** / **"Rebates without the reveal."**

## 2. Who uses it (three real people)

| Person | What they do on Sotto |
|---|---|
| Supplier finance manager (manufacturer) | Creates a rebate program, sets encrypted tiers, sees only the total owed |
| Buyer / distributor | Submits its signed, encrypted purchase volume, sees only its own rebate |
| Auditor / finance controller | Sees the published total, the transaction evidence, and can be granted time-limited read access |

## 3. How it works, step by step

1. **Create a program.** Supplier names it ("FY2027 Volume Rebate"), sets tiers (encrypted on the client, sent to the contract), picks currency (cUSDT on testnet) and a deadline.
2. **Invite buyers.** Each buyer has a wallet address and a signing key.
3. **Submit volumes.** Buyer types its volume in the browser; it is encrypted **in the browser** with Zama FHE, signed with the buyer's key, and sent onchain. Nobody onchain sees the number.
4. **Compute.** The contract, for each buyer: finds which tier applies, multiplies volume by rate, sums the rebates. All on ciphertext.
5. **Reveal only the total.** The contract makes the **total** publicly decryptable. A relayer decrypts it; anyone can read the total. Individual buyer rebates stay encrypted and can only be decrypted by that buyer.
6. **Pay.** Supplier pays the rebate in confidential cUSDT (ERC-7984). Amount hidden, addresses and timing visible.
7. **Audit.** Evidence page: every transaction hash, the HCU (compute) meter, a proof that no plaintext volume was ever posted, the signature on each volume, and an optional time-limited read grant for an auditor.

## 4. Why Zama FHE is needed (not decoration)

Without FHE there are only two ways: (a) a trusted server that sees everything, or (b) publish
the volumes. Rebate math is multiply-and-add over many records — exactly what FHE computes on
ciphertexts. Without Zama there is no product.

## 5. Full feature list (we build all of it, nothing hidden)

**Core**
- Program builder with encrypted tier editor
- Buyer invitation / registry with signing keys
- Encrypted, signed volume submission (client-side encryption)
- Onchain encrypted rebate computation per buyer + total
- Public decryption of total only; per-buyer decrypt for the buyer only
- Confidential cUSDT rebate payout (ERC-7984 shield / transfer)
- Selective disclosure: time-limited, revocable auditor read grant

**Trust and evidence**
- Evidence page: tx hashes, BscScan links, HCU meter, plaintext-absence proof
- Signature verification per volume (authenticity of data)
- Duplicate-submission and replay protection, deadline enforcement
- Tamper, over-limit, wrong-signer and unauthorized-decrypt test scenarios shown live

**Experience**
- Story-driven landing page with a live interactive demo (leak vs protected comparison)
- Scenario Sandbox: change buyers, tiers and volumes; watch rebates recompute and see what each party would leak
- Supplier dashboard, buyer portal, auditor view
- CSV / JSON rebate report export (a usable output, not just text)
- Wallet connect (MetaMask), BSC testnet
- Loading, empty, error and success states everywhere; light/dark; mobile + desktop; accessible

**For other builders**
- Public REST API + typed SDK so other rebate/commission programs can plug in

**Documentation**
- README, AGENTS.md, SPEC.md, PROGRESS.md, DECISIONS.md, architecture diagram

## 6. Frontend

Stack: React + TypeScript + Vite, Tailwind CSS, Framer Motion, Recharts, wagmi + viem,
`@zama-fhe/react-sdk` (hooks, `ZamaProvider`), `@zama-fhe/sdk` (core, viem adapter), TanStack Query.

Pages: Landing (story + live demo) -> Program list -> Program builder -> Buyer portal ->
Evidence/audit -> Scenario Sandbox -> Docs/API.

Design rules: no generic dashboard cards, purposeful motion that shows state changes
(encrypt -> submit -> compute -> reveal), a distinct visual identity, strong typography.

For look and feel we study Zama's own official demos and docs (our sponsor) and we build original work.

## 7. Backend and hosting (all free tier)

| Piece | Choice | Cost |
|---|---|---|
| Frontend hosting | Vercel (free hobby) | Free |
| API / relayer proxy | Small Node server (Hono) on Render free web service, **or** Vercel serverless functions | Free |
| Database (program metadata, buyer registry, signatures, audit grants) | Supabase free (Postgres) or Neon free | Free |
| Chain | BNB Smart Chain testnet, chain ID 97 | Testnet BNB from faucet |
| Contracts | Deployed to BSC testnet from your PC (Hardhat) | Gas in testnet BNB |
| RPC | Public BSC testnet RPC, or free key from Ankr / NodeReal / BNB QuickNode | Free |

Notes: Render free services sleep after inactivity (first request is slow) — we warm it or use Vercel
functions. The Zama relayer is a public service for decryption; the docs' React example puts it
behind an `/api/relayer/<chainId>` proxy in your app, so we may need one small proxy. No paid
services are required.

## 8. Smart contracts

- Solidity + the Zama FHEVM Solidity library (exact version pinned from the official Zama template), OpenZeppelin Confidential Contracts for tokens
- Tooling: Hardhat 3 + `@fhevm/hardhat-plugin-v3`, Node.js 22.23.4+, viem, Ignition
- Local testing: Hardhat in-process / `hardhat node` (plugin's encryption and decryption work on dev networks)
- Deploy: BSC testnet (97) using the Zama BSC testnet preset and protocol addresses
- Confidential token: `cUSDCMock` on BSC testnet (official Zama test token), found via the confidential token registry
- Limits: stay under ~20M HCU per transaction (Zama compute budget); benchmark to confirm

## 9. What the judges will see (Zama criteria)

| Criterion | How Sotto shows it |
|---|---|
| Use case | Real recurring business problem (supplier rebate programs) |
| Confidentiality design | What is encrypted, who can decrypt, what metadata leaks, what must be trusted — shown on the Evidence page |
| Functionality | Full flow on BSC testnet with real tx hashes |
| User experience | Live, guided, emotional journey; Scenario Sandbox |
| Mainnet readiness | Tested contracts, docs, no secrets in repo, upgrade path |

## 10. Honest risks

1. **Volume authenticity.** Encrypted numbers prove nothing unless signed. We sign and show it, and say so.
2. **FHE compute limits** on BSC testnet may cap buyers per transaction; we batch.
3. **Testnet faucet / gas** needs a funded wallet you control.
4. **The concept is abstract**; the Scenario Sandbox and the story are what make it tangible.
5. **Build pace**: we move as fast as the work allows; the goal is working and finished, not a schedule. Zama office hours on 22 Dec (10:00 UTC) can unblock FHE issues.

## 11. What you need to provide (accounts / keys — never committed)

- MetaMask wallet on BSC testnet with faucet BNB (I cannot create or fund wallets)
- Vercel, Render (or Supabase) free accounts connected to the repo
- Zama relayer API key, if the public relayer requires one for the hackathon
- HackQuest account (submission) and an X account (required X post)

## 12. Build order (no time estimates)

1. **Foundation:** Hardhat project, encrypted rebate contract, local tests, deploy to BSC testnet; one encrypted rebate calculation proven with a real tx.
2. **Experience:** brand, landing story, program builder, buyer portal, wallet.
3. **Trust:** private cUSDT payouts, evidence page, Scenario Sandbox, adversarial scenarios, audit grants, API/SDK.
4. **Finish:** end-to-end tests, docs, Vercel + backend deploy, video script, README polish, final QA against the 100-point rubric.

## 13. Sources

- Zama on BNB Chain testnet: https://www.zama.org/post/zama-is-now-multichain-bringing-confidentiality-to-the-bnb-chain-ecosystem
- Zama SDK overview: https://docs.zama.org/protocol/sdk
- Hardhat template: https://github.com/zama-ai/fhevm-hardhat-template
- OpenZeppelin Confidential Contracts: https://github.com/OpenZeppelin/openzeppelin-confidential-contracts
- Hackathon page: https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon



