> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Sotto progress

Name: **Sotto** (S-O-T-T-O). Sponsor: Zama Protocol on BNB Smart Chain testnet. Event: BNB Privacy Hackathon (Zama track), deadline 15 Jan 2027 23:59 UTC.

## Done

- 18 Dec 2026: Attack lab run against the live contract: 7 of 7 attacks blocked, each with the contract's own revert reason (`docs/attack-lab.md`). Web is served at https://sottolabs.vercel.app.

- 18 Dec 2026: hosted on Vercel (web https://sotto-web-eight.vercel.app, API https://sotto-api-ten.vercel.app, smoke test clean). Browser wallet-flow E2E PASS on programme #9 (`docs/wallet-flow.md`). Fixed: no-wallet dialog, no-refresh after reveal and pay.

- Wallet set: 5 test wallets (supplier, buyer A/B/C, auditor) on BSC testnet, funded with tBNB for gas. Keys live in `secrets/wallets.testnet.json` (git-ignored, testnet only).
- Tooling: `tools/gen-wallets.mjs` (wallet generator), `tools/wallets/send.mjs` (tBNB transfers), `tools/gen-abi.mjs` (API ABI generator).
- Contract `contracts/contracts/Sotto.sol`: encrypted tier programmes (max 8 tiers), buyer registration, encrypted volume submission,
  per-buyer rebate computation on ciphertext, public reveal of the programme total only (KMS signature checked), buyer-only auditor
  grants with expiry, confidential rebate payout (`payRebate`, supplier only, once per buyer). No owner or admin function.
- Token `contracts/contracts/ConfidentialUSDMock.sol`: minimal testnet confidential token (cUSD, 2 decimals, encrypted balances and
  transfers, transfer amount clamped to the balance on ciphertext). Labelled as a test double, not a production stablecoin.
- 12 contract tests pass locally (FHE mock environment): 8 for the engine, 4 for the payout.
- Deployment #4 is current: Sotto `0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb`, cUSD `0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5`
  (see `deployments/bscTestnet.md`).
- Real Zama FHE end-to-end run on testnet, including payout (see `docs/e2e-bsc-testnet.md`).
- API `api/`: Hono on Vercel functions, read-only, no database: `/api/health`, `/api/programmes`, `/api/programmes/:id`,
  `/api/programmes/:id/grants`, `/api/programmes/:id/grant/:buyer/:auditor`, `/api/programmes/:id/report.json`,
  `/api/programmes/:id/report.csv`, `/api`. Tests in `api/src/report.test.ts`.
- Frontend `web/`: Vite + React 19 + Tailwind v4 + viem + Zama SDK. Pages: Landing, Programs, Create, Programme detail
  (ledger, buyer and supplier panels, rebate payout, cUSD balance decrypt, CSV export), Auditor, Scenario Sandbox, Attack lab,
  Evidence. Wallet connect via injected EIP-1193. Typecheck, build and Hallmark lint clean.
- Code pushed to https://github.com/Agent0xsophia/Sotto (public, branch `master`), every commit authored by Agent0xsophia.
- Hosted: web https://sotto-web-eight.vercel.app, API https://sotto-api-ten.vercel.app (Vercel). API is read-only and returns live BSC testnet data.

## Next

1. Demo video script, README polish, final QA against the hackathon rubric.
2. Optional: test with a real MetaMask extension (the flow is tested with an injected wallet).

## Blockers / risks

- FHEVM ACL grants cannot expire on-chain; expiry is recorded and enforced by the API and the app (DECISIONS.md D5).
- The testnet payout token is a minimal custom test token (the official confidential stablecoin package requires a newer
  `@fhevm/solidity` than the hackathon toolchain ships).
- Public testnet RPCs prune old blocks, so log scans are limited to the most recent ~40k blocks (deployment, submissions and
  grants for recent programmes are still covered).

## Environment notes (Windows)

- Git needs `safe.directory` for the repo when run from the sandbox user (set via `tools/git.ps1` with a private `HOME`).
- Never edit source files with PowerShell `Set-Content` / inline `node -e` with quotes: write a `.mjs` script in `tools/` instead.
- PowerShell 5 `Invoke-WebRequest` TLS is broken; use Node `fetch` in `.mjs` scripts.
- New PowerShell shells may block `npm.ps1` and `npx.ps1`; use `npm.cmd` and `npx.cmd`.
- Ignition confirmations: set `HARDHAT_IGNITION_CONFIRM_DEPLOYMENT=true` and `HARDHAT_IGNITION_CONFIRM_RESET=true`.
