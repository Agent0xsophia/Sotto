# Validation and release checklist

## Local checks

Run the README suite on Node 24. Hardhat runs two suites against Zama's simulated coprocessor. In the three-recipient settlement test a three-tier sample produces $410,000 and reconciles the three private balance changes to the signed total. The same run checks a mismatched total is refused before the correct proof is recorded. The shortfall case funds a different programme first, then one cent in the target reserve, verifies unchanged debt, tops up and retries twice. Compare the recorded V1 figures only to deployment #4.

The CI workflow installs a separate browser test dependency. Its read-only checks require no secrets. Browser rehearsals cover a 390 px viewport and desktop. Never paste a private key into the UI or a screenshot.

## Repeating the [V2 BSC testnet checks](live-v2.md)

This section describes network writes. Run only when a testnet release is intended. Use disposable BSC testnet identities. From a clean development copy with dependencies installed, node tools/gen-wallets.mjs generates six wallets in the ignored secrets directory. It refuses to overwrite a file. Use separate secure provisioning for existing identities. Supply test gas to the supplier, issuer and buyers. The issuer is a simulated source operator.

1. Compile in contracts and use the SottoV2 Ignition module with a fresh deployment ID on chain 97. Preserve historical deployment records. Verify the deployed source and compare asset() with AssetCreated.
2. Set SOTTO_ADDRESS and VITE_SOTTO_ADDRESS to the new Sotto address in the appropriate processes. Use the asset emitted by this deployment. Start the API and frontend locally. Confirm the selected chain in a real wallet.
3. For the scripted testnet check set RUN_SOTTO_V2=yes, SOTTO_ADDRESS and EXPECTED_ASSET and run node contracts/scripts/e2e-testnet.mjs from the repo root. The script sends transactions and waits for a 15-minute deadline by default. To repeat the small cohort test use SOTTO_SCENARIO=threshold in a separate run. Capture transaction hashes, contract version, elapsed time, each before/after delta and the actual total. Never log secrets.
4. In separate browser profiles run supplier, issuer, buyer and auditor screens. Test cancellation, network switching, stale permits, grant listing removal and rejected duplicates. Confirm the screen clears private results on account changes. Verify a small cohort stays private and an underfunded claim remains payable. Inspect both reports against the same block.
5. Publish evidence for that exact version only after independently checking all receipts. Keep old records labelled. The prior wallet and attack lab drivers are archived. See the V2 run report for current evidence.

## Issuer statement format

See [the sample statement](sample-statement.json). It uses demonstration addresses and a demonstration reference. Export the actual deployment address, programme ID as a string, buyer wallet, chain 97 and currency USD. Use a fresh opaque 32-byte source reference and supply that reference to the buyer off-chain. Entries use distinct IDs, kind sale or return and decimal USD strings with up to two fractional digits. The issuer panel validates context, rejects duplicate line items and negative net sales, and computes net cents locally. Only the encrypted net and public record reference enter the transaction alongside the buyer and programme identifiers. This importer does not verify third-party signatures. The issuer remains trusted for source authenticity and deduplication across exports.
