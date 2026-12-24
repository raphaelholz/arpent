import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { loadModel, type Core } from "../lib/data";
import { askingGap, createContext, estimate, type Comparable } from "../lib/estimate";
import { MAX_FLOOR } from "../lib/features";
import { euros, monthName, ordinal, percent, thousands } from "../lib/format";
import { parsePrice, parseRooms, parseSurface, validate } from "../lib/input";
import type { Model, Sales, Station } from "../lib/types";
import { Comparables } from "../ui/Comparables";
import { Contributions } from "../ui/Contributions";
import { RangeBar } from "../ui/RangeBar";
import type { Site } from "./useBuilding";

export interface Place { lon: number; lat: number; label: string | null; zone: number }
export interface Form { surface: string; rooms: string; year: string; dpe: string; floor: string; asking: string }
export const EMPTY_FORM: Form = { surface: "", rooms: "", year: "", dpe: "", floor: "", asking: "" };

const LETTERS = ["A", "B", "C", "D", "E", "F", "G"];
const FLOORS = ["Rez-de-chaussée", ...Array.from({ length: MAX_FLOOR }, (_, i) => ordinal(i + 1) + (i + 1 === MAX_FLOOR ? " et plus" : ""))];
const YEAR_MIN = 1200;

interface FieldProps { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; focus?: boolean; onBlur?: () => void; placeholder?: string; decimal?: boolean }

function Field({ label, value, onChange, error, focus, onBlur, placeholder, decimal }: FieldProps) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus) input.current?.focus({ preventScroll: true }); }, [focus]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={input} value={value} placeholder={placeholder} inputMode={decimal ? "decimal" : "numeric"} autoComplete="off"
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
        onChange={e => onChange(e.target.value)} onBlur={onBlur} />
      {error && <p id={`${id}-error`} className="error" role="alert">{error}</p>}
    </div>
  );
}

interface Props {
  core: Core; sales: Sales | null; place: Place | null; site: Site | null; outside: boolean;
  form: Form; onForm: (change: Partial<Form>) => void; onComparables: (list: Comparable[]) => void; onForget: () => void;
}

export function Estimate({ core: { meta, quartiers }, sales, place, site, outside, form, onForm, onComparables, onForget }: Props) {
  const [parts, setParts] = useState<{ model: Model; stations: Station[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [left, setLeft] = useState<{ surface?: boolean; rooms?: boolean; year?: boolean; asking?: boolean }>({});
  const [answered, setAnswered] = useState(false);
  const yearLimit = Number(meta.lastSale.slice(0, 4)) + 1;
  const hasBuilding = (meta.groups.immeuble ?? []).length > 0;

  useEffect(() => {
    let live = true;
    setFailed(false);
    loadModel().then(p => live && setParts(p), () => live && setFailed(true));
    return () => { live = false; };
  }, [attempt]);

  const lon = place?.lon, lat = place?.lat, zone = place ? quartiers.features[place.zone].properties : null;
  const surface = parseSurface(form.surface), rooms = parseRooms(form.rooms), year = parseRooms(form.year);
  const errors: { surface?: string; rooms?: string; year?: string } = validate(surface, rooms);
  if (form.year.trim() && (year === null || year < YEAR_MIN || year > yearLimit)) errors.year = `Indiquez une année, par exemple 1900, ou laissez vide.`;
  const valid = !errors.surface && !errors.rooms && !errors.year;

  const context = useMemo(() => (parts && sales ? createContext({ meta, quartiers, sales, ...parts }) : null), [parts, sales, meta, quartiers]);
  const result = useMemo(() => {
    if (!context || lon === undefined || lat === undefined || !valid || !site?.built) return null;
    return estimate({
      lon, lat, surface: surface!, rooms: rooms!, year, dpe: form.dpe ? Number(form.dpe) : null,
      height: site.building?.height ?? null, levels: site.building?.levels ?? null,
      floor: form.floor === "" ? null : Number(form.floor),
    }, context);
  }, [context, lon, lat, valid, site, surface, rooms, year, form.dpe, form.floor]);
  const found = result && !("error" in result) ? result : null;

  useEffect(() => { if (found) setAnswered(true); }, [found]);
  useEffect(() => {
    onComparables(found?.comparables ?? []);
    return () => onComparables([]);
  }, [found, onComparables]);

  const warning = outside && <p className="warning" role="alert">Ce point est hors de Paris. Arpent ne couvre que les 20 arrondissements.</p>;
  if (!place || !zone) {
    return (
      <>
        <h1>Où se trouve le bien ?</h1>
        <p className="lead">Cherchez son adresse, ou cliquez sur son immeuble dans la carte. Il faudra ensuite sa surface et son nombre de pièces.</p>
        {warning}
      </>
    );
  }

  const asking = parsePrice(form.asking), gap = found && asking && asking > 0 ? askingGap(asking, found) : null;
  const askingError = left.asking && form.asking.trim() && !(asking && asking > 0) ? "Indiquez un montant en euros, par exemple 480 000." : undefined;
  // Un champ vide n'est signalé que s'il est devenu le seul obstacle au prix.
  const missing = answered || (form.surface.trim() !== "") !== (form.rooms.trim() !== "");
  const field = (name: "surface" | "rooms" | "year") => ({
    value: form[name], onChange: (v: string) => onForm({ [name]: v }), onBlur: () => setLeft(l => ({ ...l, [name]: true })),
    error: left[name] && (form[name].trim() || missing) ? errors[name] : undefined,
  });
  let status: ReactNode = null;
  if (failed) status = <p className="warning" role="alert">Le modèle n'a pas pu être chargé. <button className="link" onClick={() => setAttempt(attempt + 1)}>Réessayer</button></p>;
  else if (result && "error" in result) {
    status = <p className="warning" role="alert">{result.error === "trop-isole"
      ? "Trop peu de ventes autour de ce point pour l'estimer. Placez le repère sur l'immeuble."
      : "Ce point est hors de Paris. Arpent ne couvre que les 20 arrondissements."}</p>;
  } else if (site && !site.built) status = <p className="warning" role="alert">Aucun immeuble d'habitation à cet endroit. Placez le repère sur un immeuble.</p>;
  else if (valid && !found) status = <p className="lead" role="status">Calcul en cours</p>;

  return (
    <>
      <div className="place">
        <div>
          <h1>{place.label?.replace(/ 75\d{3} Paris$/, "") ?? "Point choisi sur la carte"}</h1>
          <span className="soft small">Quartier {zone.name}, {ordinal(zone.arr)}</span>
        </div>
        <button className="link" onClick={onForget}>Changer</button>
      </div>
      {warning}
      <div className="row">
        <Field label="Surface en m²" decimal focus key={`${lon},${lat}`} {...field("surface")} />
        <Field label="Pièces" {...field("rooms")} />
        <div className="field wide">
          <label htmlFor="floor">Étage</label>
          <select id="floor" value={form.floor} onChange={e => onForm({ floor: e.target.value })}>
            <option value="">Inconnu</option>
            {FLOORS.map((label, i) => <option key={label} value={i}>{label}</option>)}
          </select>
        </div>
        {hasBuilding && <Field label="Immeuble construit en" placeholder="Inconnu" {...field("year")} />}
        {hasBuilding && (
          <div className="field">
            <label htmlFor="dpe">DPE</label>
            <select id="dpe" value={form.dpe} onChange={e => onForm({ dpe: e.target.value })}>
              <option value="">Inconnu</option>
              {LETTERS.map((l, i) => <option key={l} value={i + 1}>{l}</option>)}
            </select>
          </div>
        )}
      </div>
      {hasBuilding && site?.building && (site.building.year || site.building.dpe) && (
        <p className="soft small after">Année et DPE de l'immeuble le plus proche, d'après la base nationale des bâtiments. Corrigez-les si besoin.</p>
      )}
      {status}
      <p className="unseen" role="status">{found && `Prix estimé : ${thousands(found.price)}, entre ${thousands(found.low)} et ${thousands(found.high)}.`}</p>
      {found && (
        <div className="result">
          <h2>Prix estimé</h2>
          <p className="big num" data-testid="estimate">{thousands(found.price)}</p>
          <p className="lead num">soit <b>{euros(found.ppm2)}/m²</b>, aux prix de {monthName(meta.lastMonth)}</p>
          <RangeBar low={found.low} price={found.price} high={found.high} asking={asking && asking > 0 ? asking : null} />
          <p className="small soft">Sur les ventes de test, {percent(meta.metrics.coverage)} des prix réels tombaient dans la fourchette.</p>

          <div className="field asking-field">
            <Field label="Prix demandé, si vous en avez un" placeholder="Par exemple 480 000 €" value={form.asking} onChange={v => onForm({ asking: v })}
              error={askingError} onBlur={() => setLeft(l => ({ ...l, asking: true }))} />
          </div>
          {gap && (
            <p className="gap num" data-testid="gap" role="status">
              <b>{percent(Math.abs(gap.pct))} {gap.pct < 0 ? "de moins" : "de plus"}</b> que l'estimation,{" "}
              {{ sous: "au-dessous de la fourchette", dans: "dans la fourchette", "au-dessus": "au-dessus de la fourchette" }[gap.position]}.
            </p>
          )}

          <h2>Ce qui fait le prix</h2>
          <p className="small soft">On part de {euros(found.reference)}/m², le prix d'un appartement parisien typique.</p>
          <Contributions values={form.floor === "" ? { ...found.contributions, etage: undefined } : found.contributions} />

          <h2>Vendus à côté</h2>
          <Comparables list={found.comparables} />
          <p className="note">Estimation statistique indicative, pas une expertise. L'ascenseur, l'état et la vue ne figurent pas dans les données officielles. <a href="#methode">Voir la méthode</a></p>
        </div>
      )}
    </>
  );
}
