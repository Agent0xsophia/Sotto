> Historical deployment #4 notes. For local V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Browser wallet flow on the deployed site

Run 2026-12-18T13:24:35.920Z against https://sotto-web-eight.vercel.app. Headless Chrome, injected EIP-1193 wallet signing with the testnet test wallets (no MetaMask).

Result: **PASS**

Programme #9, revealed total $80,000. Buyer cUSD balance before payout 160,000.00 cUSD, after 240,000.00 cUSD (change 80,000.00 cUSD). cUSD is a custom confidential mock, so the balance was decrypted by the buyer’s own wallet in the browser, not read with a plain balanceOf.

## Transactions sent by the page

| Hash | From | Selector | Explorer |
|---|---|---|---|
| `0xe35e714e915b5c551c0ac35717d49b4de70e410e8bf7a98f7a84771e691a56e4` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0x86ba15b0` | [BscScan](https://testnet.bscscan.com/tx/0xe35e714e915b5c551c0ac35717d49b4de70e410e8bf7a98f7a84771e691a56e4) |
| `0xdd8ea5ffb1cd6ef12399f8de20ce05f92fc2462a65cd36ef140c8b4f7f0f9b87` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0xef2a1747` | [BscScan](https://testnet.bscscan.com/tx/0xdd8ea5ffb1cd6ef12399f8de20ce05f92fc2462a65cd36ef140c8b4f7f0f9b87) |
| `0x6a419a45bc0777fc945f91684f17e139f6e5ae1a2fb75e161c0f4566be032200` | 0xb5c997d576d3db0633AF268D4b5B48649096622e | `0x0ac171d3` | [BscScan](https://testnet.bscscan.com/tx/0x6a419a45bc0777fc945f91684f17e139f6e5ae1a2fb75e161c0f4566be032200) |
| `0x7e60be999140b73d5e5eaba3aefa0c1211390e8f39d40f79ee8ae62876c15614` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0x05261aea` | [BscScan](https://testnet.bscscan.com/tx/0x7e60be999140b73d5e5eaba3aefa0c1211390e8f39d40f79ee8ae62876c15614) |
| `0x038fb1c9b25adc30072cb933e3c601bfb4500a5e5ec12c6b9bcd43289af9995d` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0x4842b909` | [BscScan](https://testnet.bscscan.com/tx/0x038fb1c9b25adc30072cb933e3c601bfb4500a5e5ec12c6b9bcd43289af9995d) |
| `0x72ba4e790479ce33ad37b4293e30d27db62929622eab4b7247cadab3b82f1438` | 0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A | `0x34d99b1d` | [BscScan](https://testnet.bscscan.com/tx/0x72ba4e790479ce33ad37b4293e30d27db62929622eab4b7247cadab3b82f1438) |

## Steps

- 2026-12-18T13:24:42.872Z wallet detected as supplier (eth_accounts on load) {"address":"0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A"}
- 2026-12-18T13:24:44.348Z form filled {"deadlineDays":"0.003","buyer":"0xb5c997d576d3db0633AF268D4b5B48649096622e"}
- 2026-12-18T13:24:44.454Z browser encryption started (Zama SDK) {}
- 2026-12-18T13:25:42.009Z programme created {"id":9}
- 2026-12-18T13:25:45.637Z on-chain state after create {"supplier":"0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A","deadline":1797600543,"tierCount":3,"buyerCount":1}
- 2026-12-18T13:26:40.284Z buyer submitted sealed volume {"volume":"2000000"}
- 2026-12-18T13:26:50.821Z buyer decrypted own rebate {"rebate":"$80,000"}
- 2026-12-18T13:26:56.856Z buyer decrypted cUSD balance before payout {"balance":"160,000.00 cUSD"}
- 2026-12-18T13:26:56.856Z waiting 135s for the deadline {}
- 2026-12-18T13:29:18.317Z supplier closed programme {}
- 2026-12-18T13:29:30.482Z total revealed publicly {"total":"$80,000"}
- 2026-12-18T13:29:33.525Z supplier paid the rebate {}
- 2026-12-18T13:29:33.765Z on-chain revealed total {"cents":8000000,"revealed":true,"finalized":true}
- 2026-12-18T13:29:42.429Z buyer decrypted cUSD balance after payout {"balance":"240,000.00 cUSD","before":"160,000.00 cUSD"}
- 2026-12-18T13:29:47.159Z API report.csv for the new programme {"lines":3}
