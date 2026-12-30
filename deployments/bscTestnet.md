## Sotto V2 · 30 December 2026

[Contract](https://testnet.bscscan.com/address/0x65F06b6e5d92FeA0Ea0DfBCC69c3c7040B7A7898) · [Mock cUSD](https://testnet.bscscan.com/address/0x0aED3ca34c57ca9fC0F2F89df6087AA291a2f26d) · [Evidence](../docs/live-v2.md)

> Historical deployment #4 notes. For V2 see the root README and SPEC.md. Old transaction drivers and commands are historical only.

# Sotto deployments

Network: BNB Smart Chain testnet (chain 97), explorer https://testnet.bscscan.com

| # | Contract | Status | Notes |
|---|---|---|---|
| 4 | [0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb](https://testnet.bscscan.com/address/0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb) | **Current** | Adds `payRebate`: only the supplier of a programme can trigger a payout, once per buyer. Payout token cUSD [0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5](https://testnet.bscscan.com/address/0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5). Real FHE end-to-end run passed, see docs/e2e-bsc-testnet.md. |
| 3 | [0x8E5133F15f7D6f20619890790499c9ec40a8Df1A](https://testnet.bscscan.com/address/0x8E5133F15f7D6f20619890790499c9ec40a8Df1A) | Superseded | First payout build; `payRebate` had no supplier check. Found by review, fixed in #4. |
| 2 | [0x529d7447f2881666A854A896982db1Cc8F816Ac4](https://testnet.bscscan.com/address/0x529d7447f2881666A854A896982db1Cc8F816Ac4) | Superseded | Auditor grants are buyer-only (D8). |
| 1 | [0x49ba2068A7176F309DD2DABc66CF763c75A9006c](https://testnet.bscscan.com/address/0x49ba2068A7176F309DD2DABc66CF763c75A9006c) | Superseded | First deployment. |

Verified after each deploy: runtime bytecode present, `programCount()` readable.

Deployer: the supplier test wallet (see secrets, git-ignored). Ignition module: `contracts/ignition/modules/Sotto.ts`, deployment id `Sotto`.
