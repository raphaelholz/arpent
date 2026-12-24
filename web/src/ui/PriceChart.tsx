import { useState, type PointerEvent } from "react";
import { change, euros, isJanuary, monthName, yearOf } from "../lib/format";
import type { Point } from "../lib/market";

const WIDTH = 344, RIGHT = 286, TOP = 12, BOTTOM = 122;

function ticks(low: number, high: number, steps: number[]): number[] {
  const step = steps.find(s => (high - low) / s <= 3) ?? steps[steps.length - 1] * 2;
  // L'arrondi évite de perdre une graduation à cause de 0,1 / 0,05.
  const first = Math.floor(low / step + 1e-9), last = Math.max(first + 1, Math.ceil(high / step - 1e-9));
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

interface Props {
  name: string; series: Point[];
  /** Courbe de Paris, pour situer un quartier. */
  paris: Point[] | null;
  /** Les valeurs sont des évolutions (0,05 pour + 5 %) et non des prix. */
  evolution: boolean;
}

export function PriceChart({ name, series, paris, evolution }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const known = series.flatMap(p => (p.ppm2 === null ? [] : [{ ...p, ppm2: p.ppm2 }]));
  if (known.length < 2) return <div className="chart"><p className="soft small">Pas assez de ventes pour tracer une courbe.</p></div>;

  const show = evolution ? change : euros, unit = evolution ? "" : "/m²";
  const values = [...known, ...(paris ?? [])].flatMap(p => (p.ppm2 === null ? [] : [p.ppm2]));
  const marks = ticks(Math.min(...values), Math.max(...values), evolution ? [0.02, 0.05, 0.1, 0.2, 0.5, 1] : [250, 500, 1000, 2000, 5000, 10_000]);
  const low = marks[0], high = marks[marks.length - 1], start = series[0].month, end = series[series.length - 1].month;
  const x = (month: number) => ((month - start) / (end - start)) * RIGHT;
  const y = (v: number) => BOTTOM - ((v - low) / (high - low)) * (BOTTOM - TOP);
  const draw = (points: Point[]) => {
    // Un trimestre sans prix coupe la courbe au lieu d'être inventé.
    let pen = "M";
    return points.map(p => {
      if (p.ppm2 === null) { pen = "M"; return ""; }
      const step = `${pen}${x(p.month).toFixed(1)} ${y(p.ppm2).toFixed(1)}`;
      pen = "L";
      return step;
    }).join("");
  };
  const first = known[0], last = known[known.length - 1], shown = hover === null ? null : known[Math.min(hover, known.length - 1)];
  const parisAt = (month: number) => paris?.find(p => p.month === month)?.ppm2 ?? null;
  const beside = shown && parisAt(shown.month), parisLast = parisAt(last.month);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), at = ((e.clientX - box.left) / box.width) * WIDTH;
    setHover(known.reduce((best, p, i) => (Math.abs(x(p.month) - at) < Math.abs(x(known[best].month) - at) ? i : best), 0));
  };
  const spoken = (evolution
    ? `Évolution du prix au m², ${name} : ${show(last.ppm2)} entre ${monthName(first.month)} et ${monthName(last.month)}`
    : `Prix médian au m², ${name} : ${show(first.ppm2)} en ${monthName(first.month)}, ${show(last.ppm2)} en ${monthName(last.month)}`)
    + (parisLast === null ? "." : `. Tout Paris : ${show(parisLast)}.`);

  return (
    <div className="chart">
      {paris && <p className="key small"><span><i />{name}</span> <span><i className="other" />Tout Paris</span></p>}
      <p className="reading num small" aria-hidden="true">
        {shown ? <><b>{show(shown.ppm2)}{unit}</b>{beside !== null && `, Paris ${show(beside)}`}, {monthName(shown.month, "short")}</> : <span className="soft">Un point par trimestre</span>}
      </p>
      <svg viewBox={`0 0 ${WIDTH} 150`} role="img" onPointerMove={move} onPointerLeave={() => setHover(null)} aria-label={spoken}>
        {marks.map(v => (
          <g key={v}><line x2={RIGHT} y1={y(v)} y2={y(v)} className={evolution && Math.abs(v) < 1e-9 ? "cross" : "grid"} /><text x={RIGHT + 8} y={y(v) + 4}>{show(v)}</text></g>
        ))}
        {series.filter(p => isJanuary(p.month)).map(p => <text key={p.month} x={x(p.month)} y="144" textAnchor="middle">{yearOf(p.month)}</text>)}
        {shown && <line x1={x(shown.month)} x2={x(shown.month)} y1={TOP} y2={BOTTOM} className="cross" />}
        {paris && <path d={draw(paris)} className="other" />}
        <path d={draw(series)} />
        <circle cx={x((shown ?? last).month)} cy={y((shown ?? last).ppm2)} r="4.5" />
      </svg>
    </div>
  );
}
