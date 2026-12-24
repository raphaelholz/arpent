import { Fragment } from "react";
import { signed } from "../lib/format";
import type { GroupName } from "../lib/types";

const NAMES: Record<GroupName, string> = { emplacement: "Emplacement", taille: "Taille", immeuble: "Immeuble", etage: "Étage", periode: "Période" };

/** Barres de part et d'autre d'un zéro commun, dont la position suit les valeurs. */
export function Contributions({ values }: { values: Partial<Record<GroupName, number>> }) {
  const rows = Object.entries(values).filter(([, v]) => v !== undefined) as [GroupName, number][];
  const below = Math.max(0, ...rows.map(([, v]) => -v)), above = Math.max(0, ...rows.map(([, v]) => v));
  const total = below + above || 1, zero = 2 + (below / total) * 96;
  return (
    <div className="parts num">
      {rows.map(([group, v]) => {
        const width = (Math.abs(v) / total) * 96;
        return (
          <Fragment key={group}>
            <span>{NAMES[group]}</span>
            <div className={v < 0 ? "bar minus" : "bar"} aria-hidden="true">
              <i style={{ left: `${v < 0 ? zero - width : zero}%`, width: `${width}%` }} />
              <s style={{ left: `${zero}%` }} />
            </div>
            <span>{signed(Math.round(v), "€/m²")}</span>
          </Fragment>
        );
      })}
    </div>
  );
}
