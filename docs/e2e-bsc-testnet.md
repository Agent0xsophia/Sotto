# Testnet end-to-end run (real Zama FHE, BSC testnet)

Contract: `0x8E5133F15f7D6f20619890790499c9ec40a8Df1A` ([BscScan](https://testnet.bscscan.com/address/0x8E5133F15f7D6f20619890790499c9ec40a8Df1A))
Run: 18 December 2026, programme #0.

This is a REAL run: the output below was produced by `contracts/scripts/e2e-testnet.mjs` against BNB Smart Chain testnet (chain 97) with the Zama testnet relayer and KMS. It was produced after the auditor-grant rule was tightened so that only the buyer can open its own rebate to someone else (decision D8).

```text
1. supplier creates program (encrypted tiers)
  supplier: createProgram -> 0x4353c83f7283f0d2afbc2317f91ce3233f0fd91f67e2b6c0b373cb23e6c88acc
   programId 0
2. register buyers
  supplier: addBuyer -> 0xfc782c7cd194994be188875c560453aa0062032db7cb03976f612da36a7dec78
  supplier: addBuyer -> 0x87772e4c413e699ed1e8d0e419d9d8faaed0e54eecf3ef1218349061ff29cca1
  supplier: addBuyer -> 0xe44a8689cd975b99d999029faa43172f07296f432b13d66d1b732d038630dfa4
3. buyers submit encrypted volumes
  buyer-a: submitVolume -> 0x7ad4d28e7fccfda1d849421772c8865122c205a81d28234f26f4590bb7dccc62
  buyer-b: submitVolume -> 0xa642b95177d848f876412a5e6622b9eb74021934d1e6ade6188fbe8df9ae5358
  buyer-c: submitVolume -> 0x29acfcffe0eaa4f58d219a8d55613bad6a6cac396baefc61c11e8ab0c6e18905
4. buyers decrypt own rebate (permit + user decryption)
   buyer-a: rebate $10,000 (expected $10,000) OK
   buyer-b: rebate $100,000 (expected $100,000) OK
   buyer-c: rebate $300,000 (expected $300,000) OK
5. privacy checks
   buyer-a reading buyer-b rebate: BLOCKED (Account 0xb5c997d576d3db0633AF268D4b5B48649096622e is not entitled to decrypt)
   raw volume read: BLOCKED (Account 0x34d4E8e9D905209460230D8aEdE308c8cFf117fE is not entitled to decrypt)
6. auditor view (granted by buyer-c)
   supplier grant attempt: BLOCKED (only the buyer)
  buyer-c: grantAuditor -> 0x0f6ba0f5f6ef9ed85cd3e92cd5a79ec6da34045cfaf00520d853267b1861bbc5
   isGrantActive true
   auditor sees buyer-c rebate $300,000
7. waiting for deadline...
   supplier: finalize -> 0xfafa65beaae022014cafac9827b6590bef9c36d22105cced730bc9f0831f7efb
   public total $410,000 (expected $410,000)
  supplier: revealTotal -> 0x7959b33397f0ea6567c7478b6941a32aa5d64060781ed80f7ecec2375bdd4634
   on-chain revealedTotal $410,000
SOTTO END-TO-END ON BSC TESTNET: PASS
```

## What the run proves

- Tiers 2% / 4% / 6% at $0 / $1M / $4M were encrypted client side; the supplier's browser sent only ciphertexts and input proofs.
- Buyers with $500k, $2.5M and $5M were each placed in the right tier on ciphertext: $10,000, $100,000 and $300,000.
- Each buyer could decrypt only its own rebate; another buyer's rebate and any raw volume handle were refused by the protocol (not by the app).
- The supplier cannot grant an auditor access to a buyer's rebate; only the buyer can.
- After the deadline the total ($410,000) was decrypted by the relayer, verified with the KMS signature on-chain, and stored by `revealTotal`.

The first deployment (`0x49ba2068A7176F309DD2DABc66CF763c75A9006c`, see `deployments/bscTestnet.md`) was superseded by this one.
