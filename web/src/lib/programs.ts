import { useQuery } from "@tanstack/react-query";
import { publicClient, SOTTO_ADDRESS, sottoAbi } from "./chain";

export type Program = {
  id: bigint;
  supplier: `0x${string}`;
  deadline: bigint;
  tierCount: number;
  finalized: boolean;
  revealed: boolean;
  revealedTotal: bigint;
  buyerCount: bigint;
  totalHandle: `0x${string}`;
};

async function readProgram(id: bigint): Promise<Program> {
  const r = (await publicClient.readContract({
    address: SOTTO_ADDRESS,
    abi: sottoAbi,
    functionName: "getProgram",
    args: [id],
  })) as readonly [
    `0x${string}`,
    bigint,
    number,
    boolean,
    boolean,
    bigint,
    bigint,
    `0x${string}`,
  ];
  return {
    id,
    supplier: r[0],
    deadline: r[1],
    tierCount: r[2],
    finalized: r[3],
    revealed: r[4],
    revealedTotal: r[5],
    buyerCount: r[6],
    totalHandle: r[7],
  };
}

export function useProgramCount() {
  return useQuery({
    queryKey: ["programCount"],
    queryFn: async () =>
      Number(
        await publicClient.readContract({
          address: SOTTO_ADDRESS,
          abi: sottoAbi,
          functionName: "programCount",
        }),
      ),
  });
}

export function useProgram(id?: bigint) {
  return useQuery({
    queryKey: ["program", id?.toString()],
    refetchInterval: 12000,
    enabled: id !== undefined,
    queryFn: () => readProgram(id!),
  });
}

export function useAllPrograms(page = 0) {
  const count = useProgramCount();
  const n = count.data ?? 0;
  return useQuery({
    queryKey: ["programs", n, page],
    enabled: count.isSuccess || count.isError,
    queryFn: async () => {
      if (count.isError) throw count.error;
      const end = Math.max(0, n - page * 10);
      return Promise.all(
        Array.from({ length: Math.min(end, 10) }, (_, i) =>
          readProgram(BigInt(end - 1 - i)).catch(() => ({
            unavailable: BigInt(end - 1 - i),
          })),
        ),
      );
    },
  });
}

export function useBuyers(id?: bigint) {
  return useQuery({
    queryKey: ["buyers", id?.toString()],
    refetchInterval: 12000,
    enabled: id !== undefined,
    queryFn: async () =>
      (await publicClient.readContract({
        address: SOTTO_ADDRESS,
        abi: sottoAbi,
        functionName: "getBuyers",
        args: [id!],
      })) as `0x${string}`[],
  });
}

export function useBuyer(id?: bigint, buyer?: `0x${string}`) {
  return useQuery({
    queryKey: ["buyer", id?.toString(), buyer],
    refetchInterval: 15000,
    enabled: id !== undefined && !!buyer,
    queryFn: async () => {
      const r = (await publicClient.readContract({
        address: SOTTO_ADDRESS,
        abi: sottoAbi,
        functionName: "getBuyer",
        args: [id!, buyer!],
      })) as readonly [
        boolean,
        boolean,
        `0x${string}`,
        `0x${string}`,
        boolean,
        `0x${string}`,
      ];
      return {
        joined: r[0],
        computed: r[1],
        volumeHandle: r[2],
        rebateHandle: r[3],
        paid: r[4],
        paidToken: r[5],
      };
    },
  });
}

export function useGrantActive(
  id?: bigint,
  buyer?: `0x${string}`,
  auditor?: `0x${string}`,
) {
  return useQuery({
    queryKey: ["grant", id?.toString(), buyer, auditor],
    enabled: id !== undefined && !!buyer && !!auditor,
    refetchInterval: 5000,
    queryFn: () =>
      publicClient.readContract({
        address: SOTTO_ADDRESS,
        abi: sottoAbi,
        functionName: "isGrantActive",
        args: [id!, buyer!, auditor!],
      }) as Promise<boolean>,
  });
}

export const programState = (
  p: Program,
): { label: string; tone: "open" | "closed" | "done" } => {
  const now = BigInt(Math.floor(Date.now() / 1000));
  if (p.revealed) return { label: "Total revealed", tone: "done" };
  if (p.finalized) return { label: "Finalized", tone: "closed" };
  if (now > p.deadline)
    return { label: "Closed, ready to finalize", tone: "closed" };
  return { label: "Accepting volumes", tone: "open" };
};

export const timeLeft = (deadline: bigint) => {
  const s = Number(deadline) - Math.floor(Date.now() / 1000);
  if (s <= 0) return "closed";
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
};
