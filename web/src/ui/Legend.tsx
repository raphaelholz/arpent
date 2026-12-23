import { number } from "../lib/format";
import { BREAKS, RAMP } from "../map/layers";

export function Legend({ period, hatched }: { period: string; hatched: boolean }) {
  return (
    <div className="legend">
      <b>Prix médian au m²</b>, {period}
      <div className="scale" aria-hidden="true">{RAMP.map(c => <i key={c} style={{ background: c }} />)}</div>
      <div className="ticks num">{BREAKS.map(b => <span key={b}>{number(b)}</span>)}</div>
      {hatched && <div className="missing"><i aria-hidden="true" />Pas assez de ventes</div>}
    </div>
  );
}
