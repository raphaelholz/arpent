import { useCallback, useEffect, useMemo, useState } from "react";
import { loadCore, loadSales, type Core } from "./lib/data";
import type { Comparable } from "./lib/estimate";
import { longDate } from "./lib/format";
import { addressAt } from "./lib/geocode";
import type { Building } from "./lib/building";
import { quartierFinder } from "./lib/geo";
import { byQuartier, type Filters } from "./lib/market";
import type { Sales } from "./lib/types";
import { ParisMap } from "./map/ParisMap";
import { AddressSearch } from "./ui/AddressSearch";
import { ANY_SURFACE, PERIODS } from "./ui/Filters";
import { Legend } from "./ui/Legend";
import { EMPTY_FORM, Estimate, type Form, type Place } from "./views/Estimate";
import { Market } from "./views/Market";
import { Method } from "./views/Method";
import { useBuilding } from "./views/useBuilding";

const VIEWS = { "#marche": "Marché", "#estimer": "Estimer un bien", "#methode": "Méthode" } as const;
type View = keyof typeof VIEWS;
const viewOf = (hash: string): View => (hash in VIEWS ? (hash as View) : "#marche");

function useView(): View {
  const [view, setView] = useState(() => viewOf(location.hash));
  useEffect(() => {
    const read = () => { setView(viewOf(location.hash)); scrollTo(0, 0); };
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  useEffect(() => { document.title = view === "#marche" ? "Arpent, les prix des appartements à Paris" : `${VIEWS[view]} | Arpent`; }, [view]);
  return view;
}

export function App() {
  const view = useView();
  const [core, setCore] = useState<Core | null>(null);
  const [sales, setSales] = useState<Sales | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setFailed(false);
    const fail = () => { if (live) setFailed(true); };
    loadCore().then(c => { if (live) setCore(c); }, fail);
    loadSales().then(s => { if (live) setSales(s); }, fail);
    return () => { live = false; };
  }, [attempt]);

  return (
    <div className={`app ${view.slice(1)}`}>
      <div className="panel">
        <header className="head">
          <a className="brand" href="#marche">Arpent</a>
          <nav aria-label="Rubriques">
            {(Object.keys(VIEWS) as View[]).map(v => <a key={v} href={v} aria-current={v === view ? "page" : undefined}>{VIEWS[v]}</a>)}
          </nav>
        </header>
        {core ? <Views core={core} sales={sales} view={view} failed={failed} onRetry={() => setAttempt(attempt + 1)} /> : (
          <main className="body">
            {failed ? <Failure onRetry={() => setAttempt(attempt + 1)} /> : <p className="lead" role="status">Chargement des prix</p>}
          </main>
        )}
        <footer className="foot">
          {core && <>Ventes officielles jusqu'au {longDate(core.meta.lastSale)}.<br />Données préparées le {longDate(core.meta.checkedAt)}.<br /></>}
          Réalisé par Raphaël Holz.
        </footer>
      </div>
    </div>
  );
}

function Failure({ onRetry }: { onRetry: () => void }) {
  return <p className="warning" role="alert">Les ventes n'ont pas pu être chargées. Vérifiez votre connexion. <button className="link" onClick={onRetry}>Réessayer</button></p>;
}

function Views({ core, sales, view, failed, onRetry }: { core: Core; sales: Sales | null; view: View; failed: boolean; onRetry: () => void }) {
  const { meta, quartiers } = core;
  const [filters, setFilters] = useState<Filters>({ from: Math.max(0, meta.lastMonth - 11), to: meta.lastMonth, surface: ANY_SURFACE, rooms: [] });
  const [points, setPoints] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [outside, setOutside] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [comparables, setComparables] = useState<Comparable[]>([]);
  const zoneOf = useMemo(() => quartierFinder(quartiers), [quartiers]);
  const changeForm = useCallback((change: Partial<Form>) => setForm(f => ({ ...f, ...change })), []);

  const prefill = useCallback((b: Building | null) =>
    changeForm({ year: b?.year ? String(b.year) : "", dpe: b?.dpe ? String(b.dpe) : "" }), [changeForm]);
  // Gardé ici plutôt que dans Estimate : changer de rubrique ne doit pas effacer les corrections du visiteur.
  const site = useBuilding(place, quartiers, zoneOf, prefill);

  const shown = useMemo(() => {
    if (!sales) return quartiers;
    const stats = byQuartier(sales, filters);
    return { ...quartiers, features: quartiers.features.map(f => ({ ...f, properties: { ...f.properties, ...stats.get(f.properties.code) } })) };
  }, [quartiers, sales, filters]);

  const locate = (lon: number, lat: number, label: string | null): boolean => {
    const zone = zoneOf(lon, lat);
    setOutside(zone < 0);
    if (zone < 0) return false;
    setPlace({ lon, lat, label, zone });
    changeForm({ floor: "" });
    setChosen(quartiers.features[zone].properties.code);
    if (label === null) addressAt(lon, lat).then(found => {
      if (found) setPlace(p => (p && p.lon === lon && p.lat === lat ? { ...p, label: found } : p));
    });
    return true;
  };
  const pick = (lon: number, lat: number) => {
    if (view === "#estimer") return locate(lon, lat, null);
    const zone = zoneOf(lon, lat);
    if (zone >= 0) setChosen(quartiers.features[zone].properties.code);
    return zone >= 0;
  };

  const months = filters.to - filters.from + 1;
  const period = PERIODS.find(p => p.months === months)?.label ?? `${Math.round(months / 12)} ans`;
  const priced = view === "#marche" || !place;
  return (
    <>
      <main key={view} className="body" data-testid="ready">
        {failed && <Failure onRetry={onRetry} />}
        {view === "#marche" && <Market quartiers={shown} sales={sales} filters={filters} onFilters={setFilters} chosen={chosen} onChoose={setChosen} placed={place !== null} />}
        {view === "#estimer" && (
          <Estimate core={core} sales={sales} place={place} site={site} outside={outside} form={form} onForm={changeForm} onComparables={setComparables}
            onForget={() => { setPlace(null); setOutside(false); document.querySelector<HTMLInputElement>(".search input")?.focus(); }} />
        )}
        {view === "#methode" && <Method meta={meta} />}
      </main>
      <section className="stage" aria-label="Carte des prix" hidden={view === "#methode"}>
        <ParisMap mode={view === "#estimer" ? "estimate" : "market"} quartiers={shown} sales={sales} filters={filters} points={points}
          chosen={chosen} focus={place} comparables={comparables} onPick={pick} />
        <AddressSearch onChoose={a => locate(a.lon, a.lat, a.label)} />
        {priced && <Legend period={`sur ${period}`} hatched={shown.features.some(f => f.properties.ppm2 === null)} points={points} onPoints={setPoints} />}
      </section>
    </>
  );
}
