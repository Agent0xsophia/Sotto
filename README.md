# Sotto

Confidential volume rebates. Buyers prove their volume without revealing it, and only the programme total goes public. Sotto is built on the Zama Protocol's fully homomorphic encryption (FHE) on BNB Smart Chain testnet, submitted to the BNB Privacy Hackathon (Zama track).

A supplier publishes a rebate ladder. Today that leaks both ways: buyers see the supplier's pricing floor, and the supplier sees every buyer's spend. On Sotto the tier rates and thresholds are encrypted in the browser before they reach the chain. Each buyer encrypts its own volume. The contract finds the tier, multiplies and adds on ciphertext, and keeps every per-buyer rebate encrypted. Only the buyer can decrypt its own number. After the deadline anyone can reveal the programme total, with a KMS-signed decryption proof.

Tagline: rebates without the reveal.

## Live on BSC testnet

| Item | Value |
|---|---|
| Contract `Sotto` | [`0x529d7447f2881666A854A896982db1Cc8F816Ac4`](https://testnet.bscscan.com/address/0x529d7447f2881666A854A896982db1Cc8F816Ac4) |
| Chain | BNB Smart Chain testnet, chain id 97 |
| Real FHE run | programme #1, tiers 2/4/6%, buyers $500k/$2.5M/$5M, public total **$410,000**, each buyer decrypts only its own rebate |
| Evidence | [docs/e2e-bsc-testnet.md](docs/e2e-bsc-testnet.md), and the in-app Evidence page |
| Deploy record | [deployments/bscTestnet.md](deployments/bscTestnet.md) |

Every transaction hash in the app and in the evidence document is a real testnet transaction. There is no mock data in the evidence trail. Values in the landing-page illustration are labelled as coming from that same run.

## How it works

1. **Supplier seals the ladder.** Rates (bps) and thresholds (cents) are encrypted with Zama's browser SDK (`@zama-fhe/sdk`), each value bound to the contract address and the supplier's address, and sent with an input proof.
2. **Buyers seal their volumes.** Each buyer encrypts one `euint64` and submits it with an input proof. The contract accepts volumes only from registered buyers and before the deadline, once per buyer.
3. **The contract computes on ciphertexts.** Per buyer it selects the highest tier reached (`FHE.select`, `FHE.ge`) and multiplies by the encrypted rate. The rebate and the running total are encrypted `euint64` handles.
4. **Access is explicit.** Each buyer's rebate is `FHE.allow`ed to that buyer and to the contract. Nothing is allowed to the supplier or to other buyers.
5. **Reveal only the total.** After the deadline anyone calls `finalize`, then `revealTotal` with the KMS decryption proof; the contract checks the signatures and stores the public total.
6. **Selective disclosure.** A buyer may grant an auditor time-boxed read access to its own rebate, and revoke it. The expiry is recorded on-chain; because FHE permissions are permanent, the app enforces the window when it serves decryption.

## Repository layout

| Path | What |
|---|---|
| `contracts/contracts/Sotto.sol` | The contract: programmes, encrypted tiers, buyers, volumes, rebates, finalisation, total reveal, auditor grants |
| `contracts/test/Sotto.test.ts` | Hardhat tests (8 passing) on the FHE mock coprocessor |
| `contracts/ignition/modules/Sotto.ts` | Deployment module (`bscTestnet`) |
| `contracts/scripts/e2e-testnet.mjs` | Real end-to-end run against BSC testnet, prints every hash |
| `web/` | React 19 + Vite + Tailwind v4 + viem frontend |
| `docs/`, `deployments/` | Evidence, deployment record |
| `PRODUCT_PLAN.md`, `SPEC.md`, `DECISIONS.md`, `PROGRESS.md`, `AGENTS.md` | Plan, specification, decision log, status, agent notes |

## Run it locally

Requirements: Node.js 22.23.4 or newer, a browser wallet (MetaMask) on BSC testnet.

```bash
cd contracts && npm install && npm test
cd ../web && npm install
npm run dev
```

The frontend reads the contract address from `VITE_SOTTO_ADDRESS` (see `.env.example`); it defaults to the deployment above.

Deploy your own copy:

```bash
cd contracts
$env:BSC_TESTNET_PRIVATE_KEY = "0x..."   # PowerShell; never commit it
npx hardhat ignition deploy ignition/modules/Sotto.ts --network bscTestnet
```

Run the full encrypted flow against the testnet:

```bash
node contracts/scripts/e2e-testnet.mjs
```

## Security and privacy notes

- No private keys, seeds or relayer secrets are in this repository. Local scripts read keys from `secrets/`, which is git-ignored.
- Volumes and tiers are encrypted in the browser. The chain stores handles and ciphertexts only; the evidence page shows the calldata that proves no plaintext volume was posted.
- The contract owner cannot read buyer volumes; ownership only gates upgrades of the deployment process, not the data.
- What still leaks by design: wallet addresses, timing, the number of buyers, and the final total. These are stated in the app rather than hidden.
- The volume an encrypted submission represents is attested by the buyer's wallet. Sotto does not yet verify off-chain invoices. See `SPEC.md` for the limits list.

## Licence

Not yet chosen; the repository is public for the hackathon.

Built with the Zama Protocol on BNB Smart Chain.
