# Sotto V2 technical specification

## Programme lifecycle

The deployer creates Sotto, which creates a single immutable ConfidentialUSDMock asset. The AssetCreated event and asset() getter identify it. New programmes receive monotonically increasing IDs starting at zero. Read the ID from ProgramCreated in the creation receipt.

A programme fixes its supplier, issuer, deadline, aggregate opt-in and one to eight encrypted rate/minimum pairs. The supplier can register up to 128 unique nonzero wallet addresses through the deadline. Issuer and supplier cannot register themselves. A buyer has one immutable record per programme. A distinct wallet is not evidence of a distinct organization.

The designated issuer sends certify(id,buyer,record,volume,proof). A source reference is a random, nonzero 32-byte identifier. Never use customer data as a reference. The signed transaction identifies the contract, chain, buyer, programme and encrypted input. The programme fixes the window and USD units. A reference and an encrypted input can each be consumed once per issuer on this deployment. An issuer could misreport or recertify a sale under a new ID and ciphertext. The buyer accepts a matching reference via acceptRecord. No unsigned buyer amount enters the calculation.

## Computation

All money uses integer USD cents. Rates use basis points. On ciphertext the contract checks strict threshold order, rates up to 10,000 and thresholds up to 10,000,000,000,000 cents. Invalid schedules and out-of-range sales yield zero. A positive first minimum is honored. The highest qualifying threshold supplies the rate. Below every threshold the rebate is zero.

Rebate = floor(eligible cents × basis points / 10,000). Maximum intermediate product is 10^17. The maximum programme liability is 128 × 10^13 cents. Both fit unsigned 64-bit arithmetic. Frontend decimal parsing rejects scientific notation, trailing junk and fractions beyond cents.

## Release and settlement

Anyone may finalize an existing programme strictly after its deadline. A qualifying total becomes publicly decryptable at finalization. The subsequent revealTotal call checks the signed decryption and stores it once. A private or small cohort closes without publishing a handle for public decryption. A zero Finalized event handle signals withholding. The encrypted running handle remains visible in getProgram.

The public funding value is cumulative credits issued. It does not expose the remaining reserve. The fixed mock token keeps encrypted reserves per ID. The supplier calls payRebate after finalization. The token selects the full outstanding amount or zero according to available funding and destination capacity. Sotto subtracts the actual encrypted amount sent from outstanding. Repeat payments on zero debt move zero. Attempts are visible, settlement is checked by the buyer through recordOf and confidentialBalanceOf. No funds can be redeemed. Neither the faucet nor ordinary mock wallet transfers represent real payments.

## Read model

GET /api/programmes supports offset and limit (1–25), newest first. GET /api/programmes/:id and /report.json or /report.csv read at one block. The exports separate attempts, computed liability, private payment amounts and mock credits. Missing programmes return 404. GET /api/programmes/:id/grants describes a rolling partial history. GET /api/programmes/:id/grant/:buyer/:auditor reads current app listing status directly. The app checks chain state itself before auditor decryption.

The API defaults to historical BSC deployment #4. Set SOTTO_ADDRESS for V2 and VITE_SOTTO_ADDRESS in the web environment to the same address. The legacy reader treats the old paid flag as an attempt only.
