// Writes public/data/history.json for the static (GitHub Pages) build.
// Yahoo Finance sends no CORS header, so the browser cannot fetch it directly.
// The price conversion mirrors artifacts/api-server/src/routes/gold.ts.
import { mkdir, writeFile } from "node:fs/promises";

const toBahtGoldTHB = (xauUsd, usdThb) =>
  Math.round((xauUsd / 31.1035) * 15.244 * 0.965 * usdThb);

const RANGES = {
  "1m": ["1mo", "1d"],
  "3m": ["3mo", "1d"],
  "6m": ["6mo", "1d"],
  "1y": ["1y", "1wk"],
  "5y": ["5y", "1wk"],
};

async function yahoo(symbol, range, interval) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Yahoo Finance failed for ${symbol}: ${res.status}`);
  const result = (await res.json()).chart.result?.[0];
  if (!result?.timestamp) throw new Error(`No data from Yahoo Finance for ${symbol}`);
  const q = result.indicators.quote[0];
  return result.timestamp.map((t, i) => ({
    date: new Date(t * 1000).toISOString().split("T")[0],
    open: q.open[i],
    high: q.high[i],
    low: q.low[i],
    close: q.close[i],
  }));
}

async function snapshot() {
  const ranges = {};
  for (const [name, [range, interval]] of Object.entries(RANGES)) {
    const [gold, fx] = await Promise.all([
      yahoo("GC=F", range, interval),
      yahoo("THB=X", range, interval),
    ]);
    const fxMap = Object.fromEntries(fx.filter((r) => r.close != null).map((r) => [r.date, r.close]));
    let lastFx = fx.find((r) => r.close != null)?.close;
    if (lastFx == null) throw new Error("No USD/THB data");

    const data = [];
    for (const row of gold) {
      if (row.close == null) continue;
      lastFx = fxMap[row.date] ?? lastFx;
      const close = toBahtGoldTHB(row.close, lastFx);
      const conv = (v) => (v != null ? toBahtGoldTHB(v, lastFx) : close);
      data.push({ date: row.date, price: close, open: conv(row.open), high: conv(row.high), low: conv(row.low), close });
    }
    if (data.length === 0) throw new Error(`No data for range ${name}`);

    const prices = data.map((d) => d.price);
    const startPrice = prices[0];
    const endPrice = prices[prices.length - 1];
    ranges[name] = {
      range: name,
      currency: "THB",
      unit: "baht",
      data,
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
      startPrice,
      endPrice,
      changePercent: Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100,
    };
  }

  // Previous close (USD per troy ounce) for the "change" figure.
  const daily = (await yahoo("GC=F", "5d", "1d")).filter((r) => r.close != null);
  const previousCloseUsd = daily.length >= 2 ? daily[daily.length - 2].close : null;

  return { generatedAt: new Date().toISOString(), previousCloseUsd, ranges };
}

// If Yahoo refuses the request, reuse the snapshot already published (its date
// is shown on the page). With neither, deploy without history.
async function published() {
  const url = process.env.PUBLISHED_HISTORY_URL;
  if (!url) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  return res?.ok ? res.json() : null;
}

let result;
try {
  result = await snapshot();
} catch (error) {
  console.log(`::warning::Price history not refreshed: ${error.message}`);
  result = await published();
}

if (result) {
  const out = new URL("../public/data/", import.meta.url);
  await mkdir(out, { recursive: true });
  await writeFile(new URL("history.json", out), JSON.stringify(result));
  console.log(`Wrote public/data/history.json (${result.generatedAt})`);
} else {
  console.log("::warning::No price history available; deploying current price only");
}
