> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Testnet end-to-end run (real Zama FHE, BSC testnet)

Contract: `0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb` ([BscScan](https://testnet.bscscan.com/address/0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb))
Payout token (cUSD): `0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5` ([BscScan](https://testnet.bscscan.com/address/0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5))
Run: 18 December 2026, programme #0 on deployment #4.

This is a REAL run: the output below was produced by `contracts/scripts/e2e-testnet.mjs` against BNB Smart Chain testnet (chain 97) with the Zama testnet relayer and KMS. Every transaction hash below was re-checked with `eth_getTransactionReceipt`: status success, addressed to the contract or token shown.

```text
1. supplier creates program (encrypted tiers)
  supplier: createProgram -> 0xbb9fa59e1d056fb4deafc86fa226b079f4125b4c33da43fae5d5cc788451f822
   programId 0
2. register buyers
  supplier: addBuyer -> 0xdbda95f92471035dc07b68df51b7eee194c133bdc41f34a53804e88942b8aa64
  supplier: addBuyer -> 0xc2526c927c910ce1a89797f0fef6a6c7548dbb543059ea730b6637f2b59505ba
  supplier: addBuyer -> 0x947190d78c9dcbe83b8e2665b22a1cf849a84562ca19611bb4171f40ff8511cb
3. buyers submit encrypted volumes
  buyer-a: submitVolume -> 0xe8bbbf691e9ac8bb9345b9a4b448862e4f61095783ac26839d4ccbff2d24659a
  buyer-b: submitVolume -> 0x7a14010206bbd3ab903d7e9a2f05529f0f8d84b6e1777612c9e65fb817e95a42
  buyer-c: submitVolume -> 0xc8d5b31aba1dd05ae18dc805db9de8f55124c9ef7af1e9892ada8e0d4185c623
4. buyers decrypt own rebate (permit + user decryption)
   buyer-a: rebate $10,000 (expected $10,000) OK
   buyer-b: rebate $100,000 (expected $100,000) OK
   buyer-c: rebate $300,000 (expected $300,000) OK
5. privacy checks
   buyer-a reading buyer-b rebate: BLOCKED (Account 0xb5c997d576d3db0633AF268D4b5B48649096622e is not entitled to decrypt)
   raw volume read: BLOCKED (Account 0x34d4E8e9D905209460230D8aEdE308c8cFf117fE is not entitled to decrypt)
6. auditor view (granted by buyer-c)
   supplier grant attempt: BLOCKED (only the buyer)
  buyer-c: grantAuditor -> 0x477f5de45137d8948a1916d12c95ef94c9cc58850ed126751263822b3a07d011
   isGrantActive true
   auditor sees buyer-c rebate $300,000
7. waiting for deadline...
   supplier: finalize -> 0x2e13e27a9cf40e4a018d003a74c33e4823783cc4a1073486f820ae29fd8a806e
   public total $410,000 (expected $410,000)
  supplier: revealTotal -> 0x6d232414a92abc4cbc3deddc163b462c6079340d3dbe847c574ed4da823868a6
   on-chain revealedTotal $410,000
8. confidential payout in cUSDmock (encrypted transfer)
  supplier: mint 500,000.00 to Sotto -> 0x1a5624ad5accbcf5adba6b742c4d9d56cbd198e8d29967d15578b46c9df0a712
  supplier: payRebate buyer-b -> 0x9866b57733d635516f949ee75f18912b4e05034cf87ff22b8a290182a9ce4ead
   buyer-b decrypted token balance $100,000 (expected $100,000)
SOTTO END-TO-END ON BSC TESTNET: PASS
```

## What the run proves

- Tiers 2% / 4% / 6% at $0 / $1M / $4M were encrypted client side; the supplier's browser sent only ciphertexts and input proofs.
- Buyers with $500k, $2.5M and $5M were each placed in the right tier on ciphertext: $10,000, $100,000 and $300,000.
- Each buyer could decrypt only its own rebate; another buyer's rebate and any raw volume handle were refused by the protocol (not by the app).
- The supplier cannot grant an auditor access to a buyer's rebate; only the buyer can.
- After the deadline the total ($410,000) was decrypted by the relayer, verified with the KMS signature on-chain, and stored by `revealTotal`.
- The supplier paid buyer-b's rebate in cUSD. The amount moved as an encrypted ciphertext; the buyer's own wallet decrypted a balance of exactly $100,000.00. Nobody else, including the supplier, could read it.

## Contract tests behind this

`cd contracts && npm test` runs 12 tests on the FHE mock coprocessor: tier maths, per-buyer privacy, total-only reveal, submit rules, out-of-range volumes, auditor grants and revocation, empty programme, confidential payout, supplier-only payout, transfer clamping, and ciphertext access control.

Earlier deployments (`0x49ba2068A7176F309DD2DABc66CF763c75A9006c`, `0x529d7447f2881666A854A896982db1Cc8F816Ac4`, `0x8E5133F15f7D6f20619890790499c9ec40a8Df1A`) are superseded; see `deployments/bscTestnet.md`.
