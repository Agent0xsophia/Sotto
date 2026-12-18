# AGENTS.md

Instructions for any agent (human or AI) working in this repository. Read this before touching anything.

## Ground rules

1. The product name is **Sotto** (S-O-T-T-O) everywhere: code, files, docs, UI, commit messages, deploy labels. Never "Sotto rebate engine", never the old project names.
2. Never commit secrets. Keys live in `secrets/` which is git-ignored. No key, seed or relayer secret in code, docs, logs, screenshots or chat.
3. No fabricated data. Every hash, number and claim in docs or UI must come from a real transaction or run. Sample data must be labelled.
4. Everything must work end to end. A feature that only half works is not done.
5. Name Zama as the sponsor in README and UI. Do not name or copy any other reference project.
6. Quality over quantity. The goal is 95 to 98 out of 100 against the hackathon rubric.

## Layout

- `contracts/`: Hardhat 3 + fhevm plugin, contract, tests, Ignition module, scripts.
- `web/`: React 19 + Vite + Tailwind v4 frontend.
- `docs/`: evidence and reports. `deployments/`: address record.
- `tools/`: Node helper scripts. Never use PowerShell string replacement for source edits (it corrupts non-ASCII text and escapes backticks).

## Commands

```bash
cd contracts
npm test                                   # 12 FHE mock tests (Sotto + settlement)
$env:HARDHAT_IGNITION_CONFIRM_DEPLOYMENT="true"; npx hardhat ignition deploy ignition/modules/Sotto.ts --network bscTestnet --deployment-id Sotto --reset
node scripts/e2e-testnet.mjs               # real testnet E2E incl. payout, waits for the deadline (420 s)

cd ../web
npx tsc -b && npm run build                # must both be clean
npm run dev                                # http://localhost:5199
node C:/Users/user/.agents/skills/hallmark/scripts/sloplint.mjs src --scope app   # design lint, must be clean
```

## Known traps on this PC

- PowerShell 5 `Invoke-WebRequest` TLS fails; use Node `fetch` in `.mjs` files.
- `Set-Content -Encoding UTF8` writes a BOM that breaks esbuild and solc; write files with Node.
- Ignition asks "Confirm deploy to network bscTestnet (97)? (y/n)" and "Confirm reset ...?" and hangs silently in non-interactive shells; piping `y` does not work. Set `HARDHAT_IGNITION_CONFIRM_DEPLOYMENT=true` and `HARDHAT_IGNITION_CONFIRM_RESET=true` instead.
- New PowerShell shells may block `npm.ps1`/`npx.ps1` (execution policy). Use `npm.cmd` and `npx.cmd`.
- Git commands need `safe.directory` for the repo (the sandbox user differs from the repo owner); set `GIT_CONFIG_*` env vars.
- BSC testnet RPC that works: `https://bsc-testnet-rpc.publicnode.com`.

## FHE notes

- The Zama SDK: `sdk.encrypt({ values, contractAddress, userAddress })` returns one proof for all values in that call; pass the same proof per value.
- `FHE.allow` is permanent. Grant expiry is recorded on-chain and enforced by the app.
- Rebate maths runs in `euint64`; keep volumes under `1e15` cents.

## Definition of done for a feature

- Code, tests (where applicable), docs and UI state (loading, empty, error, success) all present.
- Typecheck, build and lint clean.
- If it touches the chain, a real testnet transaction recorded in `docs/`.
- Commit with a clear message; do not push without the owner's authentication.
