# Sotto V2 · Rabby regression check

30 December 2026 · [Production site](https://sottolabs.vercel.app/programs/0) · BSC testnet 97

Web deployment `dpl_5bFMqNcP9czxRfMVSbUVytfarPgC` on the original Sotto Vercel project.

## What changed

Refreshing after an explicit disconnect used to reattach the extension account. Sotto now remembers an explicit connection for the current tab using a yes/no session flag. Disconnect clears that flag and resets wallet-specific views. It does not revoke the wallet's site permission or any previous on-chain ciphertext grants. To revoke site access, use Rabby's connected sites settings.

The app checks the selected address and network before forwarding signing and transaction requests. A wallet change invalidates the old client. A rejected request and a pending wallet prompt now produce separate recovery messages.

## Observed in desktop Chrome with Rabby

| Test | Result |
|---|---|
| Open the live ledger and request connection | Rabby opened and switched to BSC testnet |
| Reload an active session on the new build | Connected account restored |
| Disconnect and reload | Stayed disconnected, $410,000 public aggregate still visible |
| Connect again | Account restored and no supplier or buyer controls for an unrelated wallet |
| Enter programme 0 and Buyer C on the auditor page | No active grant, no private amount shown |
| Disconnect while on the auditor page | Both fields cleared and Connect wallet returned |

## Automated coverage

All 12 frontend tests passed. Six new wallet tests exercise a simulated provider, covering rejected and pending requests, changes to the selected account, stale clients, network addition and switching, missing accounts, late responses, reload and disconnect. The production build and lint passed.

All 12 public API checks passed. Using the existing test identities, the Zama SDK decrypted three balances totalling $410,000 in mock cUSD and confirmed zero debt for every buyer. The permitted auditor read Buyer C’s rebate. Cross-buyer and raw-volume decryptions were denied. These checks reused prior testnet state.

## Scope

The interactive Rabby account had no role in either existing programme. It was not registered, funded or asked to sign a transaction. Real test-wallet checks use the separate Sotto test identities. A complete Rabby buyer run still needs a test account with a certified record, gas and approval of the acceptance transaction and Zama permits. No mainnet assets are involved.
