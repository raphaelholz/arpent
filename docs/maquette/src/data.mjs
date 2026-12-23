// Extrait les vrais chiffres affichés dans la maquette. Lancer depuis web/ : node ../docs/maquette/src/data.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(process.cwd() + "/");
const { createServer } = await import(pathToFileURL(require.resolve("vite")).href);
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const market = await server.ssrLoadModule("/src/lib/market.ts");
const est = await server.ssrLoadModule("/src/lib/estimate.ts");
const read = n => JSON.parse(readFileSync(`public/data/${n}`, "utf-8"));
const meta = read("meta.json"), quartiers = read("quartiers.geojson");
const sales = market.prepareSales(read("sales.json"), quartiers);
const ctx = est.createContext({ meta, model: read("model.json"), sales, quartiers, stations: read("stations.json") });
const all = { from: 0, to: 59, surface: [9, 300], rooms: [] };
const paris = market.marketStats(sales, { ...all, from: 48 });
const series = market.marketStats(sales, all).series;
const W = 1000, lon0 = 2.2241, lon1 = 2.4698, lat1 = 48.9022, k = W / ((lon1 - lon0) * 73000);
const px = ([x, y]) => [((x - lon0) * 73000 * k).toFixed(1), ((lat1 - y) * 111200 * k).toFixed(1)];
const zones = quartiers.features.map(f => {
  const rings = f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat();
  return { ...f.properties, d: rings.map(r => "M" + r.map(p => px(p).join(" ")).join("L") + "Z").join("") };
});
const at = { lon: 2.33985, lat: 48.87905 }, zone = quartiers.features[ctx.zoneOf(at.lon, at.lat)].properties;
const near = read(`buildings/${zone.code}.json`).map(b => ({ b, d: Math.hypot((b[0] - at.lon) * 73000, (b[1] - at.lat) * 111200) })).sort((a, b) => a.d - b.d)[0];
const [, , year, dpe, height, levels] = near.b;
const input = { ...at, surface: 42.5, rooms: 2, year, dpe, height, levels };
const e = est.estimate(input, ctx);
const place = p => px([p.lon, p.lat]);
writeFileSync("../docs/maquette/src/data.json", JSON.stringify({
  meta: { lastSale: meta.lastSale, nSales: meta.nSales, metrics: meta.metrics }, paris, series, zones,
  example: { zone: zone.name, arr: zone.arr, input, at: place(at), e: { ...e, comparables: e.comparables.map(c => ({ ...c, at: place(c) })) } },
}));
console.log(paris.n, paris.ppm2, paris.change1y); console.log(zone, near.d, input); console.log(JSON.stringify(e, null, 1).slice(0, 1500));
const p = zones.map(z => z.ppm2).filter(Boolean).sort((a, b) => a - b); console.log(p.length, [0, .1, .2, .35, .5, .65, .8, .9, 1].map(q => p[Math.round(q * (p.length - 1))]));
console.log(series.map(s => Math.round(s.ppm2)).join(" "));
await server.close();
