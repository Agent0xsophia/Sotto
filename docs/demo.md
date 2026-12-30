# Sotto demo and submission draft

## Three-minute walkthrough

**0:00–0:20 — Problem**  
A distributor wants its quarterly rebate. A manufacturer needs evidence of downstream sales. Sending the retailer list to the manufacturer risks exposing the distributor's customers. Publishing the rebate schedule reveals the manufacturer's pricing strategy.

**0:20–0:45 — Why both inputs matter**  
Show the sandbox supplier and issuer views. The supplier seals a tier schedule. An approved accounting provider totals sales after returns and encrypts the result. The issuer sees the original sales. Sotto relies on its signed transaction for accuracy.

**0:45–1:20 — The claim**  
Show the example statement, the context checks and the buyer accepting its reference. Label the footage as a local simulation or a live testnet transaction according to its source. Show the duplicate-record test. Zama compares the encrypted total with each minimum, selects the qualifying rate and multiplies without publishing either input.

**1:20–1:50 — Privacy**  
Switch to the buyer, auditor and public views. Explain that a buyer may infer the effective rate. Show the one-buyer case withholding the total. Switch back to three buyers and explain the optional aggregate. Addresses, timing and funding remain visible.

**1:50–2:25 — Money owed versus money received**  
Choose the shortfall. Buyer A still has $10,000 outstanding. Replay with sufficient funding and show zero due. Show the local test that reconciles three buyer balance changes against $410,000 of calculated liability. The test uses mock cUSD. A second attempt cannot double the credit.

**2:25–2:55 — Evidence**  
Open Evidence. Compare the reveal receipt for programme #0 with the zero public handle for #1. Show the reconciled test balances and explain which checks require a buyer wallet. End with the read-only receipt verifier.

## Draft X thread

1. A manufacturer wants to reward downstream sales. Its distributors want to keep their customer books private. Sotto is our BNB Privacy Hackathon prototype for calculating confidential rebates with Zama FHE.
2. In V2, a supplier encrypts its pricing tiers. A designated issuer encrypts sales net of returns. A buyer accepts the issuer's record. The contract computes a private rebate. Source accuracy still depends on the issuer.
3. A payment attempt can move zero. Our BSC testnet checks confirm that a shortfall stays outstanding, a top-up works and a retry cannot pay twice. We use mock credits with no real value.
4. Public totals are optional and require three accepted records. Known contributions can still reveal information. We explain these trade-offs in the privacy notes and interactive demo.
5. Our V2 BSC testnet run reconciled $410,000 across three private mock balances. A separate one-acceptance programme withheld the total. Link the matching release, demo, code and recording before publishing.

## Before submitting

Recheck the version of each link while signed out. Add the public code, website, X thread and video links together. Collect a distributor's feedback on the issuer trust model, handling returns and disputes. Do not present samples as customers, revenue or audited settlement.
