# Sotto deployments

Network: BNB Smart Chain testnet (chain 97), explorer https://testnet.bscscan.com

| # | Contract | Status | Notes |
|---|---|---|---|
| 2 | [0x8E5133F15f7D6f20619890790499c9ec40a8Df1A](https://testnet.bscscan.com/address/0x8E5133F15f7D6f20619890790499c9ec40a8Df1A) | **Current** | Auditor grants are buyer-only (D8). Real FHE end-to-end run passed on programme #0, see docs/e2e-bsc-testnet.md. |
| 1 | [0x49ba2068A7176F309DD2DABc66CF763c75A9006c](https://testnet.bscscan.com/address/0x49ba2068A7176F309DD2DABc66CF763c75A9006c) | Superseded | First deployment. Same contract except the grant rule. |

Verified after each deploy: runtime bytecode present, `programCount()` readable.

Deployer: the supplier test wallet (see secrets, git-ignored). Ignition module: `contracts/ignition/modules/Sotto.ts`, deployment id `Sotto`.
