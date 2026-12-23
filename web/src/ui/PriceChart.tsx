import { useState, type PointerEvent } from "react";
import { euros, isJanuary, monthName, yearOf } from "../lib/format";
import type { Point } from "../lib/market";

const WIDTH = 344, RIGHT = 286, TOP = 12, BOTTOM = 122;

function ticks(low: number, high: number): number[] {
  const step = [250, 500, 1000, 2000, 5000, 10_000].find(s => (high - low) / s <= 3) ?? 20_000;
  const first = Math.floor(low / step) * step, list: number[] = [];
  for (let v = first; v < high + step; v += step) list.push(v);
  return list;
}

export function PriceChart({ series }: { series: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const known = series.flatMap(p => (p.ppm2 === null ? [] : [{ ...p, ppm2: p.ppm2 }]));
  if (known.length < 2) return <p className="soft small">Pas assez de ventes pour tracer une courbe.</p>;

  const prices = known.map(p => p.ppm2), marks = ticks(Math.min(...prices), Math.max(...prices));
  const low = marks[0], high = marks[marks.length - 1], start = series[0].month, end = series[series.length - 1].month;
  const x = (month: number) => ((month - start) / (end - start)) * RIGHT;
  const y = (v: number) => BOTTOM - ((v - low) / (high - low)) * (BOTTOM - TOP);
  // Un trimestre sans prix coupe la courbe au lieu d'être inventé.
  let pen = "M";
  const path = series.map(p => {
    if (p.ppm2 === null) { pen = "M"; return ""; }
    const step = `${pen}${x(p.month).toFixed(1)} ${y(p.ppm2).toFixed(1)}`;
    pen = "L";
    return step;
  }).join("");
  const first = known[0], last = known[known.length - 1], shown = hover === null ? null : known[hover];
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), at = ((e.clientX - box.left) / box.width) * WIDTH;
    setHover(known.reduce((best, p, i) => (Math.abs(x(p.month) - at) < Math.abs(x(known[best].month) - at) ? i : best), 0));
  };

  return (
    <div className="chart">
      <p className="reading num small" aria-hidden="true">
        {shown ? <><b>{euros(shown.ppm2)}/m²</b> au trimestre de {monthName(shown.month)}</> : <span className="soft">Un point par trimestre</span>}
      </p>
      <svg viewBox={`0 0 ${WIDTH} 150`} role="img" onPointerMove={move} onPointerLeave={() => setHover(null)}
        aria-label={`Prix médian au m² : ${euros(first.ppm2)} en ${monthName(first.month)}, ${euros(last.ppm2)} en ${monthName(last.month)}.`}>
        {marks.map(v => (
          <g key={v}><line x2={RIGHT} y1={y(v)} y2={y(v)} className="grid" /><text x={RIGHT + 8} y={y(v) + 4}>{euros(v)}</text></g>
        ))}
        {series.filter(p => isJanuary(p.month)).map(p => <text key={p.month} x={x(p.month)} y="144" textAnchor="middle">{yearOf(p.month)}</text>)}
        {shown && <line x1={x(shown.month)} x2={x(shown.month)} y1={TOP} y2={BOTTOM} className="cross" />}
        <path d={path} />
        <circle cx={x((shown ?? last).month)} cy={y((shown ?? last).ppm2)} r="4.5" />
      </svg>
    </div>
  );
}
