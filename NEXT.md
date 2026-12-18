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

1. Deploy `web/` and `api/` to Vercel (needs the owner's Vercel login; ask only for that). Set `VITE_API_URL`. Check API response time on Vercel for many buyers.
2. Drive the real browser wallet flow end to end: connect, create, submit, decrypt, grant, pay, reveal. Needs a browser wallet; ask the owner.
3. Confirm the Attack lab checks report "Blocked" against the live contract.
4. Visual polish of Programme detail and the other pages (less table look, more story), mobile check, dark mode, contrast.
5. Demo video script and Hackathon (HackQuest) submission.
6. Delete the old `C:\Users\user\Downloads\Rebaterail` folder once the workspace is Sotto.

## Known weaknesses (be honest, do not hide)

- Grant expiry is enforced by the app and API, not by the chain (FHE permissions cannot expire).
- The payout token is a minimal custom test token, not an audited ERC-7984 stablecoin.
- The API scans recent blocks only (public RPCs prune history, about the last 40k blocks).
- No audit, no CI, no frontend tests.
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
