# Sotto V2 on BSC testnet

30 December 2026 UTC · Chain 97 · Real Zama infrastructure · Synthetic sales and mock cUSD

The original supplier deployed a new contract because the old contract has no upgrade path. Its state remains separate. A new test issuer received [0.0005 tBNB for gas](https://testnet.bscscan.com/tx/0x7a852278dcc72cd91d669232fa8d19cebb31fe2574c46034a648e74371a08b85). Keep all signer files private.

- Deployer [`0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A`](https://testnet.bscscan.com/address/0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A)
- Sotto [`0x65F06b6e5d92FeA0Ea0DfBCC69c3c7040B7A7898`](https://testnet.bscscan.com/address/0x65F06b6e5d92FeA0Ea0DfBCC69c3c7040B7A7898)
- Mock cUSD [`0x0aED3ca34c57ca9fC0F2F89df6087AA291a2f26d`](https://testnet.bscscan.com/address/0x0aED3ca34c57ca9fC0F2F89df6087AA291a2f26d)

## Public release

[Open Sotto](https://sottolabs.vercel.app/) · [Evidence](https://sottolabs.vercel.app/evidence) · [Sandbox](https://sottolabs.vercel.app/sandbox) · [API](https://sotto-api-ten.vercel.app/api)

| Public ledger | Expected result | Reports |
|---|---|---|
| [Programme 0](https://sottolabs.vercel.app/programs/0) | Three acceptances and $410,000 revealed | [JSON](https://sotto-api-ten.vercel.app/api/programmes/0/report.json) · [CSV](https://sotto-api-ten.vercel.app/api/programmes/0/report.csv) |
| [Programme 1](https://sottolabs.vercel.app/programs/1) | One acceptance and total withheld | [JSON](https://sotto-api-ten.vercel.app/api/programmes/1/report.json) · [CSV](https://sotto-api-ten.vercel.app/api/programmes/1/report.csv) |

The original Vercel team deployed both projects from isolated local source. The web deployment is dpl_5bFMqNcP9czxRfMVSbUVytfarPgC and the API deployment is dpl_HdzmoFa4MoktefZd4fV8RFThBbec. Both production aliases served V2 without authentication. The secondary web alias served the same entry bundle.

## What the checks establish

**Programme 0.** Three buyers accepted distinct issuer-certified records. The supplier enabled disclosure. Zama returned a signed aggregate of $410,000 that the contract accepted on-chain. Buyer A could not decrypt B’s rebate. Buyer B could not decrypt the volume handle. A simulated supplier grant reverted. Buyer C granted access and the auditor decrypted C’s $300,000 rebate. Removing a listing cannot undo a ciphertext permission.

| Test wallet | Decrypted rebate | Mock balance increase | Final debt |
|---|---:|---:|---:|
| A | $10,000 | $10,000 | $0 |
| B | $100,000 | $100,000 | $0 |
| C | $300,000 | $300,000 | $0 |

The first attempt with one cent in reserve moved zero and left A's entire claim due. A further $409,999.99 funded the three payments. Retrying A after payment added zero. The five attempt receipts identify public calls. The balance deltas and debts above come from private wallet decryptions during this run. The public cannot independently reconstruct them from receipts.

**Programme 1.** The first registration encountered an RPC error. We resumed the same programme on another endpoint. Two buyers registered, one accepted. A duplicate record simulation reverted. Despite supplier opt-in, finalization emitted a zero public handle and the reveal simulation reverted. No payout was attempted in this separate threshold test.

**App and API.** The public evidence page, programme list and both live ledgers rendered. At 390 px the tested pages fit the viewport. The sandbox showed $10,000 due after a shortfall, zero after exact funding and a withheld total with one buyer. The in-app browser displayed the expected missing-wallet dialog. [Desktop Rabby checks](rabby.md) covered connection, disconnect, refresh and auditor access. JSON and CSV endpoints responded for both programmes. The saved JSON reports use blocks 151401589 and 151401596 respectively. The live transactions used scripted signers. A subsequent [playground test](playground.md) exercised desktop Rabby signatures and a cancelled claim. Physical mobile wallet handoffs remain untested. Local checks passed across 26 contract, 10 API and 12 web tests. The production build passed with bundler warnings including large chunks.

## Reproduce public verification

From the source package on Node 24, run the following commands. No wallet is required. Compile with the production profile immediately before running the verifier.

~~~sh
cd contracts
npm ci
npx hardhat compile --build-profile production
node scripts/verify-v2.mjs
~~~

The verifier checks the creation input, asset event, controller and asset getters, and both optimized runtimes with the immutable addresses inserted. It checks signers, destinations, methods, programme IDs, funding, recipients, finalization handles and the revealed total. The 27 successful transactions below consumed 13,818,337 gas excluding the issuer gas transfer. BscScan confirmed matching bytecode and ABI for [Sotto V2](https://testnet.bscscan.com/address/0x65F06b6e5d92FeA0Ea0DfBCC69c3c7040B7A7898#code) and [ConfidentialUSDMock](https://testnet.bscscan.com/address/0x0aED3ca34c57ca9fC0F2F89df6087AA291a2f26d#code). Both submissions used the original standard JSON inputs, Solidity v0.8.27+commit.40a35a09, Cancun and 200 optimizer runs.

For fresh network writes see docs/verification.md. Wallets and ignored deployment state are excluded from the source archive. The deployed code assumes a trusted issuer. Three addresses do not establish independence. These test credits have no monetary value. No independent audit or production funding is claimed.

## HTTP checks

Run `node tools/check-v2.mjs <frontend-origin> <api-origin>` with the two origins and no trailing slash. All 12 checks passed locally and against the production API, including CORS, grant queries, both report formats and expected 400 and 404 responses.

~~~sh
node tools/check-v2.mjs https://sottolabs.vercel.app https://sotto-api-ten.vercel.app
~~~

After publication, a fresh read-only Zama check matched the production report’s three buyer handles, the total of the mock balances and zero amounts due. The auditor decrypted C’s rebate. Cross-buyer and raw-volume reads were denied. This reused existing testnet state without new payment transactions. The default RPC missed an older deployment receipt during the recheck. All 27 receipts verified through the alternate endpoint with BSC_TESTNET_RPC_URL set to https://data-seed-prebsc-1-s1.bnbchain.org:8545.

## Receipts grouped by programme

| Programme | Sender | Action | Explorer |
|---|---|---|---|
| Deployment | supplier | deploy | [0x0b9cb77986…154bb3](https://testnet.bscscan.com/tx/0x0b9cb7798675049df9922145e6b8140503693dc195df0fd490acbab6f9154bb3) |
| 0 | supplier | createProgram | [0xcdbd572fe6…44b8a5](https://testnet.bscscan.com/tx/0xcdbd572fe6678d9d146d454aa3adabdb697b6ad82499aa58c5d9fc8a3944b8a5) |
| 0 | supplier | addBuyer | [0x8a9253da67…b77c50](https://testnet.bscscan.com/tx/0x8a9253da670b8a2026a5147b7ed697fec49103cab4bf56db9616908588b77c50) |
| 0 | supplier | addBuyer | [0x116ee53ace…e6f0b0](https://testnet.bscscan.com/tx/0x116ee53ace73fb1ee999e47855e99d896f96945231d3b035e4b8c60560e6f0b0) |
| 0 | supplier | addBuyer | [0xf21e08d7bb…177aa8](https://testnet.bscscan.com/tx/0xf21e08d7bbdffbdf5b1fde4f1709260c35f47e8a94a546d90551710fc3177aa8) |
| 0 | issuer | certify | [0x8bf3eef9c6…d750d9](https://testnet.bscscan.com/tx/0x8bf3eef9c64a620010a2b368584524fdf472d8c77b99d8f5294d21c55ad750d9) |
| 0 | buyer-a | acceptRecord | [0x52de8f8852…0391da](https://testnet.bscscan.com/tx/0x52de8f8852acb8a94da4132b545d8236fa9284e12489abac722c650ebf0391da) |
| 0 | issuer | certify | [0xe70e593640…8afb88](https://testnet.bscscan.com/tx/0xe70e59364034eb0c53dd6b04a5f71d6bd956b9f442fb5aaccc472dd3008afb88) |
| 0 | buyer-b | acceptRecord | [0x536d619380…4551f1](https://testnet.bscscan.com/tx/0x536d61938024b2b4142b685aaa023c229316ed1137ea493fbe931109ab4551f1) |
| 0 | issuer | certify | [0x6dbbabb183…843b97](https://testnet.bscscan.com/tx/0x6dbbabb1835dd1532d29d45b6eb757a1f5f157ecd2f97b7f369fc5b523843b97) |
| 0 | buyer-c | acceptRecord | [0x67ff6b58f0…6225f1](https://testnet.bscscan.com/tx/0x67ff6b58f06b68abe6d37dae4aa83d97bd940997d5c05aa3f7f1c680786225f1) |
| 0 | buyer-c | grantAuditor | [0xc4dda09c19…d55e62](https://testnet.bscscan.com/tx/0xc4dda09c197c6fdd336d6876d166922ba7a102b011509b442f7b115cfbd55e62) |
| 0 | supplier | finalize | [0xd93b326498…73b7ff](https://testnet.bscscan.com/tx/0xd93b3264982fa15a549a419c3bc80488ae0aa3321e5b6f3116f9cf4af473b7ff) |
| 0 | supplier | revealTotal | [0x14ff8e2404…de52e3](https://testnet.bscscan.com/tx/0x14ff8e2404f9cf736f24f00146bfb22c2e677ecb2a6cfc533f88003e14de52e3) |
| 0 | supplier | fund | [0x971d352cc4…cce64c](https://testnet.bscscan.com/tx/0x971d352cc4740d471fed560cb0161905384d56fa66f1ef6639705b0ee1cce64c) |
| 0 | supplier | payRebate | [0x7a816548f7…09d0f0](https://testnet.bscscan.com/tx/0x7a816548f7810b7ceaa304425cece51545bf3fc34468a4bb3e3d57560c09d0f0) |
| 0 | supplier | fund | [0x14329e1b5f…fa860c](https://testnet.bscscan.com/tx/0x14329e1b5f82bd71a48fd2a3eb17bf41734a75929d41bf0c4fac33c708fa860c) |
| 0 | supplier | payRebate | [0xf15f205ab6…0c3175](https://testnet.bscscan.com/tx/0xf15f205ab61bb3634b70e22f0c34b5797ab247e84b7a08cfb6e6bc53a40c3175) |
| 0 | supplier | payRebate | [0x081b954539…75cf0a](https://testnet.bscscan.com/tx/0x081b954539b71f7a872231fe7932fce5b3f36deb50173ecc00c7163b2c75cf0a) |
| 0 | supplier | payRebate | [0x2cedb7bcc8…baf946](https://testnet.bscscan.com/tx/0x2cedb7bcc8ba5f49411d165c01b7d1ddd7397eccdfee9b2ffc27898546baf946) |
| 0 | supplier | payRebate | [0x71aaa85e86…96c7db](https://testnet.bscscan.com/tx/0x71aaa85e865a3bb6e444711bbe88d29cfd2a2696ee17d606b7c5dfc1c096c7db) |
| 1 | supplier | createProgram | [0x85651976fa…fbe7b7](https://testnet.bscscan.com/tx/0x85651976fa9530ffbb6cee6ab97f23f67f06e69594f60ef5df260ea149fbe7b7) |
| 1 | supplier | addBuyer | [0x90bef4f87a…4e0773](https://testnet.bscscan.com/tx/0x90bef4f87a5c30201643af52efcbf07ac08caf0394884dd3e10e4e27a64e0773) |
| 1 | supplier | addBuyer | [0x13fee983fa…244f14](https://testnet.bscscan.com/tx/0x13fee983fa38a6d526c93a52e81c40cc619767e4c40b087e53499595e4244f14) |
| 1 | issuer | certify | [0x2a44ce9309…20b412](https://testnet.bscscan.com/tx/0x2a44ce9309abb9856e1c793dea258049f424eecb27b7f68d67369dd02320b412) |
| 1 | buyer-a | acceptRecord | [0x251961e2da…db1fce](https://testnet.bscscan.com/tx/0x251961e2da9ae51db46358c26cbc836f98bd5e03a3ce3aa8918469aa5cdb1fce) |
| 1 | supplier | finalize | [0xe697512a56…5c5a53](https://testnet.bscscan.com/tx/0xe697512a569aba3f8f3e4953279b051f5b47346d0463eeeb4bc0dfc6525c5a53) |
