# Sotto

Confidential rebates for distributors, built for the BNB Privacy Hackathon. Sponsor and track — Zama, Confidential Onchain Finance.

A manufacturer wants to reward downstream sales without collecting retailers’ customer files. A distributor wants its rebate without sharing its full sales book. Sotto uses Zama FHE to compare encrypted sales with an encrypted pricing schedule and calculate each entitlement on BNB Smart Chain.

**[Sotto V2](https://testnet.bscscan.com/address/0x65F06b6e5d92FeA0Ea0DfBCC69c3c7040B7A7898) is deployed on BSC testnet.** [Open Sotto](https://sottolabs.vercel.app/) · [Try the sandbox](https://sottolabs.vercel.app/sandbox) · [Inspect evidence](https://sottolabs.vercel.app/evidence) · [Public API](https://sotto-api-ten.vercel.app/api). [Read the live checks and reproduce the receipt verification](docs/live-v2.md).

## Pilot and release evidence

[Production gates and reconciliation](docs/production.md) | [Market evidence and pilot questions](docs/demand.md) | [Introduction draft](docs/article.md)

## Try it with one wallet

[Live playground](https://sottolabs.vercel.app/playground) · [Test results and receipts](docs/playground.md). Choose one synthetic record and use two BSC testnet transactions to calculate and claim a mock rebate. The separate supplier and issuer have already sealed the examples. The business contracts and their permissions are unchanged.

## Try the offline sandbox

Use Node 24 and run these commands from the repository root.

~~~sh
npm ci --prefix web
npm run dev --prefix web -- --port 5199
~~~

Open [the sandbox](http://localhost:5199/sandbox). Switch from Public to Issuer, then Buyer A. Choose **Try a shortfall** and **Replay with exact funding**. Buyer A's sample outstanding amount falls from $10,000 to zero. Choose **Try one buyer** to see release withheld. Sandbox inputs and role switches are an educational model. No keys, RPC or wallet are needed for this path.

## What changed

1. The supplier chooses an issuer and an immutable disclosure policy. The issuer must be a different wallet. The issuer knows the sales data.
2. The issuer imports [sales and returns](docs/sample-statement.json) locally and certifies an encrypted total for a registered buyer by signing a transaction with an opaque, unique source reference. The buyer checks the reference and accepts the exact record before the deadline. The issuer is trusted for accuracy. Sotto does not authenticate invoices independently.
3. The contract computes eligibility and rebate in encrypted integer cents. Only opted-in totals with at least three accepted buyer addresses may be published. This threshold cannot guarantee independence.
4. A supplier can issue public mock credits to a programme-specific reserve. After closure, payments consume only the amount actually transferred. Buyers can check what remains due and request a retry from the supplier.
5. An auditor disclosure permanently authorizes that ciphertext. A listing can expire or be removed from the app. Previously granted decryption access remains.

[Technical specification](SPEC.md) · [Trust model](docs/privacy.md) · [Deployment and verification](docs/verification.md) · [Historical BSC transactions](docs/e2e-bsc-testnet.md)

## Reproduce the local checks

~~~sh
npm ci --prefix contracts
npm ci --prefix api
npm test --prefix contracts
npm run build:ts --prefix contracts
npm run typecheck --prefix api
npm test --prefix api
npm test --prefix web
npm run lint --prefix web
npm run build --prefix web
~~~

Compile before the contract typecheck so Hardhat can generate declarations. The mock suite runs on a simulated chain. It exercises the full issuer-to-buyer lifecycle, aggregate verification, three balance deltas, an underfunding retry and replay rejection. The optional read-only API starts with **npm run dev --prefix api**. The CI workflow contains desktop and narrow-screen smoke checks.

## Historical evidence

[Deployment #4](https://testnet.bscscan.com/address/0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb) recorded $410,000 in computed liability across three buyer declarations. The team documented a single $100,000 mock payment. The 12 receipts used 4,315,144 gas. Check them without keys with **node tools/verify-receipts.mjs**. Transaction inclusion alone cannot verify privately decrypted amounts. The embedded JSON snapshot records its own block and contract.

## Release status

The public prototype uses mock cUSD with two decimal places. There is no claim of ERC-7984 compliance. The reserve faucet has no monetary value. Production requires an audited token, actual funding, issuer onboarding, a dispute process, independent security review and operational monitoring. No repository-wide licence has been chosen.
