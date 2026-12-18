# Sotto progress

Name: **Sotto** (S-O-T-T-O). Sponsor: Zama Protocol on BNB Smart Chain testnet. Event: BNB Privacy Hackathon (Zama track), deadline 15 Jan 2027 23:59 UTC.

## Done

- Wallet set: 5 test wallets (supplier, buyer A/B/C, auditor) on BSC testnet, all funded with tBNB for gas.
  Keys live in `secrets/wallets.testnet.json` (git-ignored, testnet only).
- Tooling: `tools/gen-wallets.mjs` (wallet generator), `tools/wallets/send.mjs` (tBNB transfers).
- Contract `contracts/contracts/Sotto.sol`: encrypted tier programmes, buyer registration, encrypted volume submission,
  per-buyer rebate computation on ciphertext, public reveal of the programme total only, buyer-only auditor grants with expiry.
- 8 contract tests pass locally (FHE mock environment).
- Deployed twice to BSC testnet. Current: `0x529d7447f2881666A854A896982db1Cc8F816Ac4` (see `deployments/bscTestnet.md`).
- Real Zama FHE end-to-end run on testnet passed (programme #0, see `docs/e2e-bsc-testnet.md`): encrypted tiers,
  3 encrypted volumes, per-buyer decrypt $10,000 / $100,000 / $300,000, cross-buyer decrypt blocked, raw volume read blocked,
  supplier grant blocked, buyer-granted auditor sees only that rebate, public total $410,000 revealed on-chain.
- Frontend `web/`: Vite 8 + React 19 + Tailwind v4 + viem + Zama SDK. Pages: Landing, Programs, Create, ProgramDetail,
  Auditor, Evidence. Wallet connect via injected EIP-1193. Build, typecheck and Hallmark lint clean.

## Next

1. Backend (Hono, free tier): indexer for programmes, grant registry enforced at the API layer, public REST API + typed SDK.
2. Confidential payout: confidential stablecoin (ERC-7984) rebate payment from the supplier.
3. Scenario Sandbox and adversarial scenario page in the frontend.
4. Vercel deploy of `web/`, backend deploy, end-to-end test from the deployed site.
5. Push to GitHub (needs `gh` login as Agent0xsophia), video script, README polish, final QA against the rubric.

## Blockers / risks

- USDCMock public mint on BSC testnet: unverified. Fallback: deploy our own test token plus confidential wrapper.
- FHEVM ACL grants cannot expire on-chain; expiry is recorded and enforced by our API layer (DECISIONS.md D5).
- Push to GitHub: needs authentication from this PC (no `gh` CLI installed yet).

## Environment notes (Windows)

- Git needs `safe.directory` for the repo when run from the sandbox user (set via `GIT_CONFIG_*` env vars).
- Never edit source files with PowerShell `Set-Content` / `.Replace` on text with non-ASCII characters: use Node scripts in `tools/`.
- PowerShell 5 `Invoke-WebRequest` TLS is broken; use Node `fetch` in `.mjs` scripts.
