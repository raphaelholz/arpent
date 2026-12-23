import { euros, thousands } from "../lib/format";

const SEGMENTS = 7;

/** Échelle de plan : la fourchette, l'estimation (repère plein) et le prix demandé (repère creux). */
export function RangeBar({ low, price, high, asking }: { low: number; price: number; high: number; asking: number | null }) {
  const from = low - (high - low) * 0.25, to = high + (high - low) * 0.25;
  const at = (v: number) => `${Math.min(100, Math.max(0, ((v - from) / (to - from)) * 100))}%`;
  const label = `Fourchette de ${thousands(low)} à ${thousands(high)}, estimation à ${thousands(price)}${asking ? `, prix demandé ${euros(asking)}` : ""}`;
  return (
    <div className="rule num" role="img" aria-label={label}>
      <div className="axis" />
      <div className="span" style={{ left: at(low), right: `calc(100% - ${at(high)})` }}>
        {Array.from({ length: SEGMENTS }, (_, i) => <i key={i} />)}
      </div>
      {asking !== null && <div className="pin asking" style={{ left: at(asking) }} />}
      <div className="pin" style={{ left: at(price) }} />
      <span className="end" style={{ left: at(low) }}>{thousands(low)}</span>
      <span className="end" style={{ left: at(high) }}>{thousands(high)}</span>
    </div>
  );
}
