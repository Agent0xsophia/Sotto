# Sotto | Settlement and security release plan

**Decision today — BSC testnet only.** Neither the freely minted mock credits nor the playground can secure commercial obligations. Keep both deployments on chain 97. A production design needs a new deployment, separate keys and an independently reviewed asset integration. No transition should turn demo credits into redeemable claims.

## Evidence already available

The [V2 run](live-v2.md) used synthetic sales and real Zama infrastructure. Programme 0 exhausted a one-cent reserve attempt without reducing the $10,000 claim. After funding, private balance changes of $10,000, $100,000 and $300,000 matched the signed $410,000 aggregate. A further retry transferred zero. Programme 1 withheld the aggregate for a single acceptance. Public receipts prove execution. Only authorized participants decrypted the private amounts.

## Conditions for a restricted pilot

| Order | Owner | Work and acceptance test | Stop condition |
|---|---|---|---|
| 1. Shadow close | Distributor controller and issuer | Recompute a closed period locally using pseudonymous buyers. Bind a unique reference to programme, chain, currency, period, source revision and net returns. Both parties review the statement before acceptance. Document a correction procedure for late returns. | Unresolved reference, identity or cent difference |
| 2. Asset selection | Treasury and protocol lead | Record network support, redemption rights, decimals, counterparty, freeze risk and failure semantics. Test a single approved confidential asset in isolation. Exclude rebasing, transfer fees and unsupported callbacks. Require review of custody and applicable legal obligations. | Unknown conversion, unrestricted mint, unsupported network or unreviewed dependency |
| 3. Funding | Treasury | Replace mock issuance with measured deposits. Isolate reserves per programme. Use a maximum contracted liability or a private coverage proof before opening. Define a funded claim window, dispute hold and surplus return only after all liabilities clear. | Shortfall without a funded remedy, public funding that exposes protected amounts or unauthorized withdrawal |
| 4. Settlement | Contracts and QA | Enforce a unique programme and buyer payout sequence. Debit only the verified transfer delta. Test duplicate submissions, replacement transactions, zero, partial, overpayment, reentrancy, wrong token, pause, reorg and relayer downtime. Require a buyer recovery route after supplier timeout. | Debt falls without matching credit or another programme covers the difference |
| 5. Access and disclosure | Security lead | Separate supplier, issuer and treasury signing devices. Test key rotation and recovery. Require two independent approvals for treasury changes. Default public release off. Assess collusion, subtraction and repeated overlapping cohorts. Obtain explicit consent for permanent ciphertext grants. | A different account decrypts a protected field or a cohort can isolate a buyer |
| 6. External review | Independent reviewer and release lead | Freeze compiler and dependencies, reproduce deployed bytecode, review FHE access permissions, run adverse tests, publish review scope and remediate findings. Rehearse a no-funds incident. | Critical or high findings remain, or the incident drill fails |
| 7. Capped rollout | Operations and pilot sponsor | Agree a written cap, short period, named owners and a fallback settlement process. Close one period before increasing exposure. Reconcile every payout independently. | Any mismatch, disclosure incident or missing sign-off |

These are proposed release gates. No audit, commercial pilot, production asset or emergency pause capability is claimed.

## Reconciliation procedure

For each programme, use one finalized block and the same asset units. A buyer checks opening debt minus confirmed credits against closing debt. Treasury checks opening reserve plus deposits minus credits and authorized refunds against the closing reserve. Match an approved aggregate only where disclosure is permitted. An unrelated wallet deposit changes the balance without satisfying a claim. A successful transaction can move zero.

Run `node tools/reconcile.mjs --self-test` with Node 24. For synthetic or explicitly authorized local figures, use `node tools/reconcile.mjs < docs/close-example.json` in a shell with stdin redirection. On Windows use `Get-Content -Raw docs/close-example.json | node tools/reconcile.mjs`. This offline arithmetic check accepts integer cents as strings and emits only pass or failure codes. It does not fetch or authenticate chain data. Never pool buyer plaintext for a private programme. Each buyer checks their own line locally, and treasury supplies only approved aggregate credits.

## Incident card

1. Stop new submissions in the affected interface and suspend the relevant operational signer. A UI shutdown cannot stop direct calls to V2. Preserve public transaction hashes, chain, block, deployment and timestamps. Never log amounts, permits, original files or contact lists.
2. Compare receipts across two providers. Resolve a replaced or pending transaction before trying another payout. If decryption is unavailable, leave the debt unresolved. Never interpret a timeout as zero.
3. For exposure, isolate the signer and rotate future credentials. Revoking a listing cannot retract an existing grant. Assess affected ciphertexts, notify responsible parties through the agreed incident process and review future grants.
4. Resume only after two reviewers reconcile all affected rows, retest the failing case and record the remediation. For immutable defects, preserve outstanding obligations and agree a migration with each party before switching the interface.
