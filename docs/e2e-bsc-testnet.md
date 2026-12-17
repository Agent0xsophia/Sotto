# Testnet end-to-end run (real Zama FHE, BSC testnet)

Contract: 0x49ba2068A7176F309DD2DABc66CF763c75A9006c

This is a REAL run: the output below was produced by scripts/e2e-testnet.mjs.

``nsupplier: createProgram -> 0xb29c4e80573be9aa184aba116e26bfb2b379d80cd1ca5b55a6e714719ecfdf7f
programId 1
supplier: addBuyer -> 0x8dde531e24d52557ac8a80687e84e96c4c378d353dab65ee18be719966d9d690
supplier: addBuyer -> 0x56777d97d5dba5f13c8ce0bf376aeb92da23dc5cd1cf88ab6d41d2680690c129
supplier: addBuyer -> 0xe9cc47b9f1781b16315f5f89418002e5aee78ed94f272b9ebe9b8f000403b061
buyer-a: submitVolume -> 0xf285c17872d9dd0ba138a3e22e300f0097e5e5bf82429c291ace8730b56a8608
buyer-b: submitVolume -> 0xa10e7b91fd1bf6cce48080cb0cac85e357ff04215817c3938bca4d25bd1e6197
buyer-c: submitVolume -> 0xbe1fd820908cd8bac29fafa2fd34b064822b80c0330773de8c59a1a8d821bb80
buyer-a: rebate $10,000 (expected $10,000) OK
buyer-b: rebate $100,000 (expected $100,000) OK
buyer-c: rebate $300,000 (expected $300,000) OK
buyer-a reading buyer-b rebate: BLOCKED (Account 0xb5c997d576d3db0633AF268D4b5B48649096622e is not entitled to decrypt en)
raw volume read: BLOCKED (Account 0x34d4E8e9D905209460230D8aEdE308c8cFf117fE is not entitled to decrypt en)
supplier: grantAuditor -> 0x13051277ce383c775a64dc190a0159f8b99288971f7f22549dfaffac88b1a46f
isGrantActive true
auditor sees buyer-c rebate $300,000
0s left     supplier: finalize -> 0x5aa21a21389a4201e1c612a2aac4661ca75cecfc903a6c391498103c5a6e894c
public total $410,000 (expected $410,000)
supplier: revealTotal -> 0x0ad51bcfe3e898162c01555fc325fa5a0219f0f93a95eeca3a288a0e38b1530d
on-chain revealedTotal $410,000
SOTTO END-TO-END ON BSC TESTNET: PASS
``n
