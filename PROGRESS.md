# PROGRESS

## Done
- Wallet set: 5 test wallets (supplier, buyer A/B/C, auditor) on BSC testnet, all funded with tBNB for gas.
  Keys live in `secrets/wallets.testnet.json` (git-ignored, testnet only).
- Tooling: `tools/gen-wallets.mjs` (wallet generator, verified against a known test vector), `tools/wallets/send.mjs` (tBNB transfers).
- Contracts package (Hardhat 3 + `@fhevm/hardhat-plugin-v3` 0.14.x) compiles with solc 0.8.27.
- `contracts/contracts/Sotto.sol`: encrypted tier programmes, buyer registration, encrypted volume submission,
  per-buyer rebate computation on ciphertext, public reveal of the programme total only, auditor grants with expiry record.
- 8 contract tests pass locally (FHE mock environment): correct tier maths, private decryption rules, total-only reveal,
  submit rules, out-of-range volumes, grants, empty program.

## Next
1. Deploy `Sotto` to BSC testnet and record the address.
2. Confirm how cUSDCMock/USDCMock test tokens are obtained (public mint or faucet); deploy our own ERC-20 + confidential wrapper if not.
3. Private rebate payout in a confidential token (ERC-7984), with the supplier as payer.
4. Frontend (React + Vite): landing story, program builder, buyer portal, auditor view, Scenario Sandbox, Evidence page.
5. Backend (Hono on free tier) + Vercel hosting, end-to-end tests, docs.

## Blockers / risks
- USDCMock public mint on BSC testnet: unverified (docs do not say). Fallback: deploy our own test token.
- FHEVM ACL grants cannot expire on-chain; expiry is recorded and enforced by our API layer (see DECISIONS.md).
- Push to GitHub: needs authentication from this PC (no `gh` CLI installed).

## Deployed

- **Sotto contract (BSC testnet, chain 97):** `0x49ba2068A7176F309DD2DABc66CF763c75A9006c` (verified: runtime code present, programCount() = 0)

## Proven on testnet

Real Zama FHE end-to-end run on BSC testnet passed (see docs/e2e-bsc-testnet.md): encrypted tiers, 3 encrypted volumes, per-buyer decrypt ,000 / ,000 / ,000, cross-buyer decrypt blocked, raw volume read blocked, auditor sees only the granted rebate, public total $410,000 revealed on-chain.
