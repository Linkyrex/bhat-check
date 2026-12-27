// Data hooks for the dashboard. By default they call the Express API.
// With VITE_STATIC_DATA=true (GitHub Pages) there is no server: the current
// price is fetched in the browser and the history comes from a JSON snapshot
// written at build time by scripts/snapshot-history.mjs.
import { useQuery } from "@tanstack/react-query";
import {
  useGetCurrentGoldPrice,
  useGetGoldPrices,
  type GetGoldPricesRange,
  type GoldPricePoint,
} from "@workspace/api-client-react";

export const isStatic = import.meta.env.VITE_STATIC_DATA === "true";

interface Series {
  data: GoldPricePoint[];
  minPrice: number;
  maxPrice: number;
  changePercent: number;
}

interface Snapshot {
  generatedAt: string;
  previousCloseUsd: number | null;
  ranges: Record<string, Series>;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} failed: ${res.status}`);
  return (await res.json()) as T;
}

const getSnapshot = () =>
  getJson<Snapshot>(`${import.meta.env.BASE_URL}data/history.json`);

const toBahtGoldTHB = (xauUsd: number, usdThb: number) =>
  Math.round((xauUsd / 31.1035) * 15.244 * 0.965 * usdThb);

function useStaticCurrent() {
  return useQuery({
    queryKey: ["static-current"],
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const [spot, fx, snapshot] = await Promise.all([
        getJson<{ price: number }>("https://api.gold-api.com/price/XAU"),
        getJson<{ rates: Record<string, number> }>("https://open.er-api.com/v6/latest/USD"),
        getSnapshot().catch(() => null),
      ]);
      const usdThb = fx.rates.THB;
      const price = toBahtGoldTHB(spot.price, usdThb);
      // NaN when there is no snapshot: the dashboard then hides the change.
      const previous = snapshot?.previousCloseUsd
        ? toBahtGoldTHB(snapshot.previousCloseUsd, usdThb)
        : NaN;
      return {
        price,
        change: price - previous,
        changePercent: Math.round(((price - previous) / previous) * 10000) / 100,
      };
    },
  });
}

function useStaticPrices({ range }: { range: GetGoldPricesRange }) {
  return useQuery({
    queryKey: ["static-history", range],
    queryFn: async () => (await getSnapshot()).ranges[range],
  });
}

export function useSnapshotDate() {
  return useQuery({
    queryKey: ["static-date"],
    enabled: isStatic,
    queryFn: async () => (await getSnapshot()).generatedAt.slice(0, 16).replace("T", " ") + " UTC",
  }).data;
}

export const useCurrentPrice = isStatic
  ? useStaticCurrent
  : () => useGetCurrentGoldPrice({ query: { refetchInterval: 60000 } as never });

export const usePriceHistory = isStatic
  ? useStaticPrices
  : ({ range }: { range: GetGoldPricesRange }) => useGetGoldPrices({ range });
