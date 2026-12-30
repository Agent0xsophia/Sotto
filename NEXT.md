> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Sotto: handoff notes (read me first)

Read `AGENTS.md`, then this file. Owner: Aje oluwasun Isaac. Sponsor: Zama Protocol (FHE) on BNB Smart Chain testnet. Goal: win the BNB Privacy Hackathon (Zama track), quality 95 to 98 out of 100. Build only on this PC. Never commit secrets (`secrets/` is git-ignored). Never say the old project name anywhere.

## Where things stand

- Contract `contracts/contracts/Sotto.sol` and testnet token `contracts/contracts/ConfidentialUSDMock.sol` (cUSD, a minimal labelled test double). 12 contract tests pass (`cd contracts && npm.cmd test`).
- Live on BSC testnet (deployment #4): Sotto `0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb`, cUSD `0x14C4e4C1B2bc7f969311BB7Da9728A700541B5`. Record: `deployments/bscTestnet.md`.
- Real end-to-end run passed on deployment #4 (9 hashes verified on-chain): `docs/e2e-bsc-testnet.md`, in-app Evidence page. Includes the confidential payout: buyer-b read exactly $100,000.
- Frontend `web/` (Vite, React 19, viem, Zama SDK): Landing, Programs, Create, Programme detail (ledger, buyer and supplier panels, payout, cUSD balance decrypt, CSV export), Auditor, Scenario Sandbox, Attack lab, Evidence. All 9 routes render in headless Edge with no console errors.
- API `api/` (Hono, read-only, Vercel functions): 4 tests pass.
- GitHub: https://github.com/Agent0xsophia/Sotto (public, branch `master`). Push with `powershell -ExecutionPolicy Bypass -File tools/push.ps1`.
- Local dev: web on http://localhost:5200, API on http://localhost:8787. Start detached with WMI (see below).

## Next steps in priority order

1. Hosted on Vercel (done). Web https://sottolabs.vercel.app (alias of the sotto-web project, follows production; sotto.vercel.app was already taken by another account), also https://sotto-web-eight.vercel.app, API https://sotto-api-ten.vercel.app (Vercel account wealthheritageenterprise-1736, projects sotto-web and sotto-api, deployment protection off for these two projects only). Vercel env `VITE_API_URL` is set for production. Redeploy with `web/../.vercel-cli/node_modules/.bin/vercel.cmd deploy --prod --yes` from `web/` or `api/`, then run `node tools/vercel-open.mjs` (turns protection off again for new deployments if Vercel re-applies it). Smoke test: `node tools/check-deploy.mjs https://sotto-web-eight.vercel.app https://sotto-api-ten.vercel.app`.
2. Browser wallet flow on the deployed site: done, PASS (18 Dec 2026, programme #9). `node tools/wallet-flow.mjs` drives headless Chrome with an injected EIP-1193 wallet that signs with the test wallets. It creates a programme, a buyer seals $2M, decrypts the $80,000 rebate, waits for the deadline, supplier closes, reveals, pays, and the buyer decrypts +80,000.00 cUSD. Evidence: `docs/wallet-flow.md`. Not covered: a real MetaMask extension (none on this PC). Fixed along the way: the page did not refresh after Reveal total or Pay rebate (ProgramDetail now refetches after every action).
3. Attack lab against the live contract: done, 7 of 7 blocked (18 Dec 2026, attack programme with Buyer B unsubmitted and Buyer C submitted $500,000). `node tools/attack-lab.mjs` recreates the target and drives every check through the UI; evidence in `docs/attack-lab.md`. Open the lab for any programme with `/attack?programme=N`.
4. Visual polish of Programme detail and the other pages (less table look, more story), mobile check, dark mode, contrast.
5. Demo video script and Hackathon (HackQuest) submission.
6. Delete the old `C:\Users\user\Downloads\Rebaterail` folder once the workspace is Sotto.

- `vercel deploy --prod` from `web/` uploads the local `dist/`. Always run `npm run build` first; a deploy right after `tsc` only ships the old bundle (check the bundle hash changes).
- The web alias `sottolabs.vercel.app` follows the production deployment. SPA routes return 200 for any path, so a smoke test cannot detect a wrong route; check the rendered page.

## Known weaknesses (be honest, do not hide)

- Grant expiry is enforced by the app and API, not by the chain (FHE permissions cannot expire).
- The payout token is a minimal custom test token, not an audited ERC-7984 stablecoin.
- The API scans recent blocks only (public RPCs prune history, about the last 40k blocks).
- No audit, no CI, no frontend tests.
- Wallet flow is tested with an injected wallet shim, not a real MetaMask extension.
- Earlier self-rating: 61 out of 100, main gaps: not hosted, wallet flow never tested in a real browser, no video.

## Gotchas on this PC

- Use `npm.cmd` / `npx.cmd` (npm.ps1 and npx.ps1 are blocked by execution policy).
- Never edit source with PowerShell string replace or inline `node -e` with quotes; write a `.mjs` script in `tools/` instead.
- Dev servers started from a sandboxed shell die when it exits. Start them detached via WMI:
  `Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '"C:\Program Files\nodejs\node.exe" "node_modules\vite\bin\vite.js" --port 5200 --strictPort'; CurrentDirectory = "C:\Users\user\Downloads\Sotto\web" }` (requires escalated run).
- The Manus sandbox user cannot write outside its workspace; if this folder is not the workspace, every write needs an escalated one-off script.
- Ignition deploy needs `HARDHAT_IGNITION_CONFIRM_DEPLOYMENT=true` and `HARDHAT_IGNITION_CONFIRM_RESET=true`.
- viem's parseAbi rejects the custom FHE types: the frontend ABI uses `bytes32` for FHE handles. Do not change that back.
- The Zama SDK version is 3.9.2 with `@fhevm/solidity` 0.14.9; the official confidential stablecoin package needs a newer one, so the token is custom.

## Hosted state (18 Dec 2026)
- Web https://sotto-web-eight.vercel.app, API https://sotto-api-ten.vercel.app. API health, programmes, report.json and report.csv return 200 in 0.3 to 0.9 s.
- Git identity fixed: all commits authored and committed by Agent0xsophia <370451651+Agent0xsophia@users.noreply.github.com> (repo recreated under Agent0xsophia after the old one was deleted). No Manus co-author trailers.
- The in-app browser has no wallet extension, so it shows the new "No wallet found" dialog. The real wallet flow must be tested in the owner's browser with MetaMask.
- The old C:\Users\user\Downloads\Rebaterail folder is gone (an empty locked 'contracts' subfolder may remain until restart).
