import { useMemo, useRef, useState } from "react";
import { change, monthName, number, euros, ordinal } from "../lib/format";
import { marketStats, type Filters as Values } from "../lib/market";
import type { Quartiers, Sales } from "../lib/types";
import { Filters } from "../ui/Filters";
import { PriceChart } from "../ui/PriceChart";
import { QuartierTable } from "../ui/QuartierTable";

interface Props {
  quartiers: Quartiers; sales: Sales | null; filters: Values; onFilters: (f: Values) => void;
  chosen: string | null; onChoose: (code: string | null) => void;
  /** Une adresse a été cherchée : on propose de l'estimer. */
  placed: boolean;
}

export function Market({ quartiers, sales, filters, onFilters, chosen, onChoose, placed }: Props) {
  const [table, setTable] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const zone = quartiers.features.find(f => f.properties.code === chosen)?.properties;
  const stats = useMemo(() => {
    if (!sales) return null;
    const code = chosen ?? undefined;
    return { ...marketStats(sales, filters, code), series: marketStats(sales, { ...filters, from: sales.first }, code).series };
  }, [sales, filters, chosen]);

  return (
    <>
      <h1>{zone ? `${zone.name}, ${ordinal(zone.arr)}` : "Prix médian d'un appartement à Paris"}</h1>
      {zone && <button className="link" onClick={() => onChoose(null)}>Revenir à tout Paris</button>}
      <p className={`big num${stats && stats.ppm2 === null ? " none" : ""}`} data-testid="price">
        {!stats ? <span className="soft">…</span> : stats.ppm2 === null ? "Pas assez de ventes" : <>{euros(stats.ppm2)}<small>/m²</small></>}
      </p>
      <p className="lead num">
        {stats && stats.change1y !== null && <><b>{change(stats.change1y)}</b> en un an, </>}
        {stats ? <>sur <span data-testid="count">{number(stats.n)}</span> {stats.n > 1 ? "ventes" : "vente"}</> : "Lecture des ventes officielles"}
      </p>
      {placed && <p><a className="link" href="#estimer">Estimer un bien à cette adresse</a></p>}

      <h2>Prix au m²{sales && ` depuis ${monthName(sales.first)}`}</h2>
      {stats ? <PriceChart series={stats.series} /> : <div className="chart waiting" />}

      <h2>Affiner</h2>
      <Filters value={filters} onChange={onFilters} />

      <button ref={toggle} className="link table-toggle" aria-expanded={table} onClick={() => {
        setTable(!table);
        // Le tableau s'ouvre sous la ligne de flottaison : on l'amène à l'écran.
        if (!table) requestAnimationFrame(() => toggle.current?.scrollIntoView({ block: "start" }));
      }}>
        {table ? "Masquer le tableau" : "Voir les 80 quartiers en tableau"}
      </button>
      {table && <QuartierTable quartiers={quartiers} onChoose={code => {
        onChoose(code);
        document.querySelector("main")?.scrollTo({ top: 0 });
        document.querySelector("main")?.scrollIntoView({ block: "nearest" });
      }} />}
    </>
  );
}
