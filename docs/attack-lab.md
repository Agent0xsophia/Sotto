> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Attack lab against the live contract

Run 2026-12-18T14:24:48.594Z against https://sottolabs.vercel.app. Headless Chrome with an injected EIP-1193 wallet signing with the testnet test wallets (no MetaMask). Each write is an on-chain dry run (`eth_call`) from the real attacker address; nothing is sent and no gas is spent. The contract's own revert reason is shown.

Attack programme #16 (Buyer B never submits, Buyer C submits a real sealed $500,000 volume). Revealed total $10,000.

Result: **PASS: 7 of 7 blocked**

| Attack | What the attacker does | Verdict | Contract response |
|---|---|---|---|
| Submit a forged encrypted volume | A registered buyer (Buyer B, who has not submitted) sends a random ciphertext handle with a made-up input proof. | Blocked | `The contract function "submitVolume" reverted with the following reason: Attempted to convert to an invalid type.` |
| Supplier opens a buyer | The supplier tries to grant an auditor access to Buyer C’s rebate. | Blocked | `Sotto: only the buyer` |
| Pay a rebate from a wallet that is not the supplier | A stranger tries to trigger the cUSD payout for Buyer C. | Blocked | `Sotto: only supplier` |
| Submit a volume after the deadline | The same buyer tries to submit after the deadline. | Blocked | `Sotto: closed` |
| Inflate the published total with a genuine proof | The genuine total and decryption proof from the Zama key management service are reused with a total 100 cents higher. | Blocked | `FHE decryption proof rejected: it does not sign this value` |
| Overwrite an already revealed total | Anyone tries to overwrite the already revealed total. | Blocked | `Sotto: not revealable` |
| Decrypt another buyer | The supplier’s wallet (not entitled) asks the Zama relayer to decrypt Buyer C’s rebate. | Blocked | `This encrypted value belongs to someone else. Only its owner can decrypt it.` |

## Transactions sent to set up the target

| Hash | From | Selector | Explorer |
|---|---|---|---|
| `0xa0a848bec47f696715c73d45448d40546835d9ebc4c774cfc69506af49f07af6` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0x86ba15b0` | [BscScan](https://testnet.bscscan.com/tx/0xa0a848bec47f696715c73d45448d40546835d9ebc4c774cfc69506af49f07af6) |
| `0xb383228988d1ed9dad2d4423a03905833420364875020223d947157fe053a71a` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0xef2a1747` | [BscScan](https://testnet.bscscan.com/tx/0xb383228988d1ed9dad2d4423a03905833420364875020223d947157fe053a71a) |
| `0x33b21c99e6b291d17a080dee405047e721f9e1ce644a12307ef0c0083af82989` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0xef2a1747` | [BscScan](https://testnet.bscscan.com/tx/0x33b21c99e6b291d17a080dee405047e721f9e1ce644a12307ef0c0083af82989) |
| `0x421a01c09de00f66d2a72df69eecd1abd33a5445a7869179a9d9a273b9afb468` | 0x1740763dC89da62E3229D2E63B4585608F6da73b | `0x0ac171d3` | [BscScan](https://testnet.bscscan.com/tx/0x421a01c09de00f66d2a72df69eecd1abd33a5445a7869179a9d9a273b9afb468) |
| `0xf0b53145aa9fa9e802a85f7a37a0b8e29cd35bb799204ce5b3461dbf1b646ac4` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `finalize` | [BscScan](https://testnet.bscscan.com/tx/0xf0b53145aa9fa9e802a85f7a37a0b8e29cd35bb799204ce5b3461dbf1b646ac4) |
| `0xb27ba0e4435cf1f132e3adc5bb88fb8254e49c65d406b4730953cd35f194654c` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0x4842b909` | [BscScan](https://testnet.bscscan.com/tx/0xb27ba0e4435cf1f132e3adc5bb88fb8254e49c65d406b4730953cd35f194654c) |

## Steps

- 2026-12-18T14:24:53.805Z wallet detected as supplier {"address":"0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A"}
- 2026-12-18T14:26:04.890Z attack programme created {"id":16,"buyers":["0x34d4E8e9D905209460230D8aEdE308c8cFf117fE","0x1740763dC89da62E3229D2E63B4585608F6da73b"]}
- 2026-12-18T14:27:02.079Z buyer C submitted a real sealed volume {"volume":"500000"}
- 2026-12-18T14:27:08.608Z Submit a forged encrypted volume: Blocked (The contract function "submitVolume" reverted with the following reason: Attempted to convert to an invalid type.) {}
- 2026-12-18T14:27:09.663Z Supplier opens a buyer: Blocked (Sotto: only the buyer) {}
- 2026-12-18T14:27:10.703Z Pay a rebate from a wallet that is not the supplier: Blocked (Sotto: only supplier) {}
- 2026-12-18T14:27:10.704Z waiting 177s for the deadline {}
- 2026-12-18T14:30:16.866Z Submit a volume after the deadline: Blocked (Sotto: closed) {}
- 2026-12-18T14:30:18.805Z supplier closed the programme (finalize) {"hash":"0xf0b53145aa9fa9e802a85f7a37a0b8e29cd35bb799204ce5b3461dbf1b646ac4"}
- 2026-12-18T14:30:34.852Z Inflate the published total with a genuine proof: Blocked (FHE decryption proof rejected: it does not sign this value) {}
- 2026-12-18T14:30:44.663Z total revealed publicly {"cents":1000000}
- 2026-12-18T14:30:50.475Z Overwrite an already revealed total: Blocked (Sotto: not revealable) {}
- 2026-12-18T14:30:54.512Z Decrypt another buyer: Blocked (This encrypted value belongs to someone else. Only its owner can decrypt it.) {}
