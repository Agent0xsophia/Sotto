# Sotto · One-wallet live playground

[Try a live rebate](https://sottolabs.vercel.app/playground) · [Business programmes](https://sottolabs.vercel.app/programs) · [Gas-free sandbox](https://sottolabs.vercel.app/sandbox)

## Why two workflows

In a business programme the supplier owns the incentive schedule, an issuer certifies a specific buyer’s sales, and the buyer accepts that reference. That separation is part of the product. The live playground teaches the buyer experience with synthetic inputs and immediate payout. No judge privileges are required.

The original supplier and a separate issuer sealed a fixed two-rate schedule and three example records with the Zama SDK. Those roles cannot overwrite the inputs. Visitors use one wallet to accept one of these examples. They do not control the issuer or the supplier. The playground has no business deadline, public total, shared business reserve, auditor listing or claim on real assets.

## Try it

1. Use an EVM browser wallet with test BNB on BSC testnet, chain 97. Keep your recovery phrase private. No deposit or token allowance is required.
2. Choose one sample. **Accept & calculate** sends a transaction. An address can accept once. The address and sample number become public.
3. **Decrypt rebate** requests a Zama permit. Check the chain and contract before signing.
4. **Claim mock cUSD** sends the second transaction. Then **Verify payment** decrypts the credited amount and the current token balance. It can require another permit for the token. A prior balance or another transfer can make the balance differ from the amount just credited.
5. Use **Hide amounts** or disconnect. Reloading reads the existing trial. If the relayer is still processing, retry the read after confirmation.

## Mobile and recovery check

Production build dpl_5q8enyaKBGkRAzzZGdvaa6ymaudg. The wallet help dialog opened and closed at 320 and 390 CSS pixels. A real desktop Rabby trial on the preceding release confirmed Record 02 earned, transferred and credited 400 mock cUSD. No physical phone signing was tested. Only public transaction hashes for this account, contract and chain are kept for trial recovery in tab storage. Wallet activity remains the fallback after closing the tab or blocking storage. Check a pending transaction before sending another.

## Results on BSC testnet

30 December 2026 · Vercel deployment dpl_Bp6We38ymvL8ZWj1ivML9xdy761W

| Synthetic sales | Applied rate | Rebate and new wallet credit |
|---|---:|---:|
| $2,500 | 2% | $50 |
| $10,000 | 4% | $400 |
| $25,000 | 4% | $1,000 |

Three dedicated test wallets each submitted acceptance and claim transactions. Real Zama decryption confirmed each rebate, transfer and fresh balance. Repeated claim simulations reverted for each wallet. The issuer was denied decryption of the first buyer’s rebate. Each acceptance used 251,145 gas and each claim used 582,086 gas in these runs. Gas prices vary.

The website was checked through the homepage, sample selection and reload, a 390 px viewport, wallet-free guidance, and Rabby connection through the enabled acceptance button. The signing and decryption runs used scripted test wallets. No transaction was submitted from the personal Rabby wallet.

## Interpretation and limitations

Sales and rates are synthetic and documented. Although the contract computes with ciphertexts, observers can infer these results from the selected sample. Real confidentiality depends on keeping business inputs private. This example demonstrates computation and wallet permissions. It does not prove that sales occurred or prevent a person from using more than one wallet.

The [playground](https://testnet.bscscan.com/address/0x8b4cf140c12a4d6bb83c7800c240752ef01fe6c2) controls its own [mock token](https://testnet.bscscan.com/address/0xf99f6ABb5c38e12C7b3763E4bB2ddb9d402c9950). Each address gets a separate, fixed mock reserve. The token also allows test minting and transfers, so use the credited amount for payment reconciliation. No server signing keys or faucets are required for visitors beyond a source of test gas.

Both runtime bytecodes matched the optimized local compilation with immutable addresses inserted. [SottoPlayground on BscScan](https://testnet.bscscan.com/address/0x8b4cf140c12a4d6bb83c7800c240752ef01fe6c2#code) shows Source Code Verified and Exact Match. The [mock token](https://testnet.bscscan.com/address/0xf99f6ABb5c38e12C7b3763E4bB2ddb9d402c9950#code) has matching published source. The two previously verified business contracts are unchanged.

## Reproduce the public checks

From the source directory with Node 24, run the following without any private keys.

~~~sh
cd contracts
npm ci
npx hardhat compile --build-profile production
node scripts/verify-playground.mjs
~~~

The separate scripts/playground.mjs is an operator tool. It requires LIVE_PLAYGROUND=97 and SOTTO_WALLET_DIR pointing to private test identities in the project’s wallet format. PLAY_MODE=deploy creates a new deployment, setup resumes provisioning with PLAY_ADDRESS and test uses three dedicated test accounts on that address. These modes send transactions. Never put signer credentials in the frontend.

## Transaction receipts

| Action | Block | BscScan |
|---|---:|---|
| deploy | 151414748 | [0x8d189fb2b0…e48d50](https://testnet.bscscan.com/tx/0x8d189fb2b03c5ecf297f4019862238b6ca6388eb0e4f125b73cdee0209e48d50) |
| priced | 151414813 | [0xdd2b65d7e1…a07803](https://testnet.bscscan.com/tx/0xdd2b65d7e1dee8d3262e68e380b30e3997b6cd5a9ec48eccf6233c54c1a07803) |
| certified | 151414857 | [0x8227ba88f3…0c0d2c](https://testnet.bscscan.com/tx/0x8227ba88f3ef768cdbdd41b3ec82b70430c45a543d8e1c20a083adee930c0d2c) |
| buyer-a accept | 151414928 | [0x55c5642762…90ef12](https://testnet.bscscan.com/tx/0x55c56427622b06a8d1aff9707153c18abd50aa6a5ded4419ca0f52c3a390ef12) |
| buyer-a claim | 151414965 | [0xd7112eadc9…143bb4](https://testnet.bscscan.com/tx/0xd7112eadc9aea052488dd909db44a7ca46640eaed9b8b84543ad0c3040143bb4) |
| buyer-b accept | 151415010 | [0xf63ebfce72…133313](https://testnet.bscscan.com/tx/0xf63ebfce72903d8798ecca7d338dd4f926852f5c97c07ed508982eb596133313) |
| buyer-b claim | 151415047 | [0x3e63de5320…9dbfe2](https://testnet.bscscan.com/tx/0x3e63de53202d9214ebfd1a5df5754224873e2eaebe5ee7e7756df71bf39dbfe2) |
| buyer-c accept | 151415096 | [0x2b03601e9c…b81a0a](https://testnet.bscscan.com/tx/0x2b03601e9c54a2f78210708bdba6c9c70d92e379e09e251116e839bbf3b81a0a) |
| buyer-c claim | 151415136 | [0xeba4198633…8b4f1b](https://testnet.bscscan.com/tx/0xeba4198633cec59ad3b48a407ed756a383e00d240e1b31703bfc70d5088b4f1b) |
