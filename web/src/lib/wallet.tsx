import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createWalletClient, custom, type WalletClient } from "viem";
import { chainForWallet } from "./chain";

import { walletSession, type Provider, type State } from "./session";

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
  const getProvider = () => (window as unknown as { ethereum?: Provider }).ethereum;
  const [ethereum, setEthereum] = useState(getProvider);
  const session = useRef<ReturnType<typeof walletSession> | null>(null);
  const [state, setState] = useState<State & { walletClient?: WalletClient; provider?: Provider }>({
    connecting: false,
  });
  const { address, connecting, error, walletClient } =
    state.provider && state.provider !== ethereum
      ? { address: undefined, connecting: false, error: undefined, walletClient: undefined }
      : state;
  useEffect(() => {
    const detect = () => setEthereum(getProvider());
    window.addEventListener("ethereum#initialized", detect);
    const timer = setTimeout(detect, 1000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("ethereum#initialized", detect);
    };
  }, []);
  useEffect(() => {
    if (!ethereum) return;
    const controller = walletSession(
      ethereum,
      {
        getItem: (k) => sessionStorage.getItem(k),
        setItem: (k, v) => sessionStorage.setItem(k, v),
        removeItem: (k) => sessionStorage.removeItem(k),
      },
      (next: State) =>
        setState({
          ...next,
          provider: ethereum,
          walletClient: next.address
            ? (createWalletClient({
                account: next.address,
                chain: chainForWallet,
                transport: custom(controller.guard(next.address), { retryCount: 0 }),
              }) as unknown as WalletClient)
            : undefined,
        }),
    );
    session.current = controller;
    return () => {
      controller.dispose();
      session.current = null;
    };
  }, [ethereum]);
  const connect = useCallback(async () => {
    if (session.current) await session.current.connect();
    else setState({ connecting: false, error: "Open Sotto in a browser with an EVM wallet." });
  }, []);
  const disconnect = useCallback(() => session.current?.disconnect(), []);
  const clearError = useCallback(() => setState((old) => ({ ...old, error: undefined })), []);
  return (
    <Ctx.Provider
      value={{
        address,
        walletClient,
        connecting,
        error,
        connect,
        disconnect,
        hasProvider: !!ethereum,
        clearError,
      }}
    >
      <div key={address ?? "visitor"}>{children}</div>
    </Ctx.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components -- paired context accessor
export function useWallet() {
  const w = useContext(Ctx);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}
