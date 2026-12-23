import { useState } from "react";
import { change, euros, number, ordinal } from "../lib/format";
import type { Quartiers } from "../lib/types";

type Column = "name" | "ppm2" | "change1y" | "n";
const COLUMNS: [Column, string][] = [["name", "Quartier"], ["ppm2", "Prix au m²"], ["change1y", "Sur 1 an"], ["n", "Ventes"]];

export function QuartierTable({ quartiers, onChoose }: { quartiers: Quartiers; onChoose: (code: string) => void }) {
  const [sort, setSort] = useState<{ by: Column; down: boolean }>({ by: "name", down: false });
  const rows = quartiers.features.map(f => f.properties).sort((a, b) => {
    if (sort.by === "name") return a.code.localeCompare(b.code) * (sort.down ? -1 : 1);
    const x = a[sort.by], y = b[sort.by];
    // Les quartiers sans prix restent en bas dans les deux sens.
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (x - y) * (sort.down ? -1 : 1);
  });
  return (
    <table className="num">
      <thead>
        <tr>
          {COLUMNS.map(([by, label]) => (
            <th key={by} scope="col" aria-sort={sort.by === by ? (sort.down ? "descending" : "ascending") : undefined}>
              <button onClick={() => setSort({ by, down: sort.by === by ? !sort.down : by !== "name" })}>{label}</button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(q => (
          <tr key={q.code}>
            <th scope="row"><button onClick={() => onChoose(q.code)}>{q.name}, {ordinal(q.arr)}</button></th>
            <td>{q.ppm2 === null ? <span className="soft">trop peu de ventes</span> : euros(q.ppm2)}</td>
            <td>{q.change1y === null ? "" : change(q.change1y)}</td>
            <td>{number(q.n)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
