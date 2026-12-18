import { createPublicClient, http, parseAbi } from "viem";
import { bscTestnet } from "viem/chains";
import { bscTestnet as fheBsc } from "@zama-fhe/sdk/chains";

export const RPC_URL = "https://bsc-testnet-rpc.publicnode.com";

/** Deployed Sotto contract on BNB Smart Chain testnet (chain 97). */
export const SOTTO_ADDRESS = (import.meta.env.VITE_SOTTO_ADDRESS ??
  "0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb") as `0x${string}`;

/** Testnet confidential stablecoin (ConfidentialUSDMock), balances and transfers encrypted. */
export const CUSD_ADDRESS = (import.meta.env.VITE_CUSD_ADDRESS ??
  "0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5") as `0x${string}`;

export const cusdAbi = parseAbi([
  "function mint(address to, externalEuint64 amount, bytes inputProof)",
  "function confidentialTransfer(address to, externalEuint64 amount, bytes inputProof)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function lastPayer(address account) view returns (address)",
]);

export const FHE_CHAIN = fheBsc;

export const chainForWallet = {
  ...bscTestnet,
  rpcUrls: { default: { http: [RPC_URL] } },
};

export const publicClient = createPublicClient({ chain: chainForWallet, transport: http(RPC_URL) });

/** Minimal ABI for the Sotto contract (generated from contracts/contracts/Sotto.sol). */
export const sottoAbi = parseAbi([
  "function programCount() view returns (uint256)",
  "function createProgram(uint64 deadline, externalEuint64[] rates, externalEuint64[] mins, bytes[] rateProofs, bytes[] minProofs) returns (uint256)",
  "function addBuyer(uint256 programId, address buyer)",
  "function submitVolume(uint256 programId, externalEuint64 volume, bytes proof)",
  "function grantAuditor(uint256 programId, address buyer, address auditor, uint64 validUntil)",
  "function revokeAuditor(uint256 programId, address buyer, address auditor)",
  "function payRebate(uint256 programId, address buyer, address token)",
  "function finalize(uint256 programId)",
  "function revealTotal(uint256 programId, uint64 total, bytes decryptionProof)",
  "function getProgram(uint256 programId) view returns (address supplier, uint64 deadline, uint8 tierCount, bool finalized, bool revealed, uint64 revealedTotal, uint256 buyerCount, bytes32 totalHandle)",
  "function getBuyer(uint256 programId, address buyer) view returns (bool joined, bool computed, bytes32 volumeHandle, bytes32 rebateHandle, bool paid, address paidToken)",
  "function getBuyers(uint256 programId) view returns (address[])",
  "function isGrantActive(uint256 programId, address buyer, address auditor) view returns (bool)",
  "event ProgramCreated(uint256 indexed programId, address indexed supplier, uint64 deadline, uint8 tierCount)",
  "event BuyerAdded(uint256 indexed programId, address indexed buyer)",
  "event VolumeSubmitted(uint256 indexed programId, address indexed buyer, bytes32 volumeHandle, bytes32 rebateHandle)",
  "event Finalized(uint256 indexed programId, bytes32 totalHandle)",
  "event TotalRevealed(uint256 indexed programId, uint64 total)",
  "event AuditorGranted(uint256 indexed programId, address indexed buyer, address indexed auditor, uint64 validUntil)",
  "event AuditorRevoked(uint256 indexed programId, address indexed buyer, address indexed auditor)",
]);

export const EXPLORER = "https://testnet.bscscan.com";

export const usd = (cents: bigint | number) =>
  "$" + (Number(cents) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** cUSD has 2 decimals (cents), same unit as Sotto rebates. */
export const token = (cents: bigint | number) =>
  (Number(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " cUSD";

/** Loose writer: keeps viem chain-typing out of page code. */
export async function write(
  client: { writeContract: (...a: any[]) => Promise<`0x${string}`> },
  params: { functionName: string; args: readonly unknown[] },
): Promise<`0x${string}`> {
  return client.writeContract({ address: SOTTO_ADDRESS, abi: sottoAbi, ...params });
}

/** Same as write(), for any contract. */
export async function writeTo(
  client: { writeContract: (...a: any[]) => Promise<`0x${string}`> },
  address: `0x${string}`,
  abi: readonly unknown[],
  params: { functionName: string; args: readonly unknown[] },
): Promise<`0x${string}`> {
  return client.writeContract({ address, abi, ...params });
}
