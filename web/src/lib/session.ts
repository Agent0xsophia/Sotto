import { isAddress, zeroAddress, type Address } from "viem";
export type Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: () => void) => void;
  removeListener?: (event: string, listener: () => void) => void;
};
export type State = { address?: Address; connecting: boolean; error?: string };
const key = "sotto:connected:97";
const idle = { connecting: false };
export function walletSession(
  provider: Provider,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  update: (s: State) => void,
) {
  let active = false,
    busy = false,
    disposed = false,
    revision = 0;
  try {
    active = storage.getItem(key) === "yes";
  } catch {
    /* memory only */
  }
  function remember(value: boolean) {
    active = value;
    try {
      if (value) storage.setItem(key, "yes");
      else storage.removeItem(key);
    } catch {
      /* memory only */
    }
  }
  async function current() {
    const [accounts, chain] = await Promise.all([
      provider.request({ method: "eth_accounts" }),
      provider.request({ method: "eth_chainId" }),
    ]);
    if (Number(chain) !== 97) throw Error("Switch to BSC testnet.");
    const address = Array.isArray(accounts) ? accounts[0] : null;
    if (typeof address !== "string" || !isAddress(address, { strict: false }) || address === zeroAddress)
      throw Error("Unlock your wallet and choose an account.");
    return address;
  }
  function fail(e: unknown) {
    const code = (e as { code?: number })?.code;
    const msg = (e as Error)?.message;
    remember(false);
    update({
      ...idle,
      error:
        code === 4001
          ? "Request cancelled in your wallet. Connect again when ready."
          : code === -32002
            ? "Open your wallet to finish the pending request."
            : msg === "Switch to BSC testnet." || msg === "Unlock your wallet and choose an account."
              ? msg
              : "Wallet unavailable. Reconnect to BSC testnet.",
    });
  }
  async function sync() {
    if (!active || busy || disposed) return;
    const id = ++revision;
    update(idle);
    try {
      const address = await current();
      if (id === revision) update({ ...idle, address });
    } catch (e) {
      if (id === revision) fail(e);
    }
  }
  function disconnect() {
    if (disposed) return;
    revision++;
    busy = false;
    remember(false);
    update(idle);
  }
  async function connect() {
    if (disposed || busy) return;
    const id = ++revision;
    busy = true;
    update({ connecting: true });
    const network = { chainId: "0x61" };
    const switchChain = () => provider.request({ method: "wallet_switchEthereumChain", params: [network] });
    try {
      const chain = await provider.request({ method: "eth_chainId" });
      if (id !== revision) return;
      if (Number(chain) !== 97) {
        try {
          await switchChain();
        } catch (e) {
          if (id !== revision) return;
          if ((e as { code?: number })?.code !== 4902) throw e;
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                ...network,
                chainName: "BNB Smart Chain Testnet",
                nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
                rpcUrls: ["https://bsc-testnet-rpc.publicnode.com"],
                blockExplorerUrls: ["https://testnet.bscscan.com"],
              },
            ],
          });
          if (id !== revision) return;
          if (Number(await provider.request({ method: "eth_chainId" })) !== 97 && id === revision)
            await switchChain();
        }
      }
      if (id !== revision) return;
      await provider.request({ method: "eth_requestAccounts" });
      if (id !== revision) return;
      const address = await current();
      if (id !== revision) return;
      remember(true);
      update({ ...idle, address });
    } catch (e) {
      if (id === revision) fail(e);
    } finally {
      if (id === revision) busy = false;
    }
  }
  const events = [
    ["accountsChanged", sync],
    ["chainChanged", sync],
    ["disconnect", disconnect],
  ] as const;
  for (const [name, fn] of events) provider.on?.(name, fn);
  queueMicrotask(() => {
    if (!revision) void sync();
  });
  return {
    connect,
    disconnect,
    dispose() {
      disposed = true;
      revision++;
      for (const [name, fn] of events) provider.removeListener?.(name, fn);
    },
    guard(address: Address) {
      const id = revision;
      return {
        request: async (args: Parameters<Provider["request"]>[0]) => {
          if (disposed || !active || id !== revision)
            throw Error("Wallet changed. Reconnect before continuing.");
          if (/sign|sendTransaction|sendCalls/i.test(args.method)) {
            const selected = await current();
            if (id !== revision || selected.toLowerCase() !== address.toLowerCase())
              throw Error("Wallet changed. Reconnect before continuing.");
          }
          return provider.request(args);
        },
      };
    },
  };
}
