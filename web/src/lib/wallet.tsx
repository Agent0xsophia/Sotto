import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createWalletClient, custom, type WalletClient } from "viem";
import { chainForWallet } from "./chain";

type Eip1193 = { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };

type WalletState = {
  address?: `0x${string}`;
  walletClient?: WalletClient;
  connecting: boolean;
  error?: string;
  connect: () => Promise<void>;
  disconnect: () => void;
  hasProvider: boolean;
  clearError: () => void;
};

const Ctx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const ethereum = (window as unknown as { ethereum?: Eip1193 }).ethereum;
  const [address, setAddress] = useState<`0x${string}`>();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string>();

  const sync = useCallback(async () => {
    if (!ethereum) return;
    const accounts = (await ethereum.request({ method: "eth_accounts" })) as string[];
    if (accounts[0]) setAddress(accounts[0] as `0x${string}`);
  }, [ethereum]);

  useEffect(() => {
    void sync();
    if (!ethereum) return;
    const onAccounts = (accs: string[]) => setAddress((accs[0] as `0x${string}`) ?? undefined);
    const anyEth = ethereum as Eip1193 & { on?: (e: string, cb: (a: string[]) => void) => void };
    anyEth.on?.("accountsChanged", onAccounts);
  }, [ethereum, sync]);

  const connect = useCallback(async () => {
    if (!ethereum) {
      setError("No wallet found. Install MetaMask to continue.");
      return;
    }
    setConnecting(true);
    setError(undefined);
    try {
      const chainId = (await ethereum.request({ method: "eth_chainId" })) as string;
      if (Number(chainId) !== 97) {
        try {
          await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x61" }] });
        } catch {
          await ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: "0x61",
                chainName: "BNB Smart Chain Testnet",
                nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
                rpcUrls: ["https://bsc-testnet-rpc.publicnode.com"],
                blockExplorerUrls: ["https://testnet.bscscan.com"],
              },
            ],
          });
        }
      }
      const accounts = (await ethereum.request({ method: "eth_requestAccounts" })) as string[];
      setAddress(accounts[0] as `0x${string}`);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setConnecting(false);
    }
  }, [ethereum]);

  const walletClient = useMemo(
    () =>
      address && ethereum
        ? (createWalletClient({ account: address, chain: chainForWallet, transport: custom(ethereum) }) as unknown as WalletClient)
        : undefined,
    [address, ethereum],
  );

  const disconnect = useCallback(() => setAddress(undefined), []);
  const clearError = useCallback(() => setError(undefined), []);

  return (
    <Ctx.Provider value={{ address, walletClient, connecting, error, connect, disconnect, hasProvider: !!ethereum, clearError }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet() {
  const w = useContext(Ctx);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}
