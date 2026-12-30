# A rebate without the customer list

A manufacturer wants to pay a distributor for downstream sales. The distributor wants to get paid without handing over its customer list. The manufacturer has a secret too — its pricing tiers.

[Try Sotto on BSC testnet](https://sottolabs.vercel.app/playground?sample=2). The one-wallet playground lets you take the buyer's seat. A supplier and a separate issuer have already prepared three synthetic records. In our Rabby test, selecting the $10,000 record returned 400 mock credits. The wallet decrypted the amount transferred and the balance. Both matched the rebate. The example choices are public, so someone can infer the result.

In a business programme, the issuer certifies sales after returns. The buyer accepts a specific statement reference. Sotto uses Zama FHE on BNB Smart Chain to compare encrypted sales with encrypted thresholds and compute the rebate. The issuer sees the underlying sales, and its accuracy matters. Public observers can see addresses and timing. An auditor can read a specific rebate only after permission, and that ciphertext grant is permanent.

The most revealing test involved one cent. We tried to settle a $10,000 mock claim from a nearly empty reserve. The transaction succeeded, but the buyer received zero. Sotto kept the debt due. After funding, the three private balance changes matched the $410,000 signed total. Retrying a paid claim added nothing.

[Inspect the evidence](https://sottolabs.vercel.app/evidence) or [replay the shortfall without a wallet](https://sottolabs.vercel.app/sandbox). Sotto is a BNB Privacy Hackathon project for the Zama track. It runs on testnet with synthetic data and mock credits. We want to learn from distributor finance teams about where rebate reconciliation breaks down. What information would you decline to share to collect a rebate?
