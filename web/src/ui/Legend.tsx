import { number } from "../lib/format";
import { BREAKS, RAMP } from "../map/layers";

interface Props { period: string; hatched: boolean; points: boolean; onPoints: (points: boolean) => void }

export function Legend({ period, hatched, points, onPoints }: Props) {
  return (
    <div className="legend">
      <div className="top">
        <p><b>{points ? "Prix au m² des ventes" : "Prix médian au m²"}</b>, {period}</p>
        <div className="seg" role="group" aria-label="Affichage de la carte">
          <button aria-pressed={!points} onClick={() => onPoints(false)}>Quartiers</button>
          <button aria-pressed={points} onClick={() => onPoints(true)}>Ventes</button>
        </div>
      </div>
      <div className="scale" aria-hidden="true">{RAMP.map(c => <i key={c} style={{ background: c }} />)}</div>
      <div className="ticks num">{BREAKS.map(b => <span key={b}>{number(b)}</span>)}</div>
      {hatched && !points && <div className="missing"><i aria-hidden="true" />Pas assez de ventes</div>}
    </div>
  );
}
