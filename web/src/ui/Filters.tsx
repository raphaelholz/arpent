import { useId, type ReactNode } from "react";
import { SURFACE_OPEN, type Filters as Values } from "../lib/market";

export const PERIODS = [{ months: 12, label: "1 an" }, { months: 24, label: "2 ans" }, { months: 60, label: "5 ans" }];
const ROOMS = ["1", "2", "3", "4", "5 et +"];
const SURFACES: { label: string; name: string; range: [number, number] }[] = [
  { label: "< 30 m²", name: "moins de 30 m²", range: [0, 29.99] },
  { label: "30 à 60", name: "30 à 60 m²", range: [30, 59.99] },
  { label: "60 à 100", name: "60 à 100 m²", range: [60, 99.99] },
  { label: "100 et +", name: "100 et + m²", range: [100, SURFACE_OPEN] },
];
export const ANY_SURFACE: [number, number] = [0, SURFACE_OPEN];

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return <div><h3 id={id}>{title}</h3><div className="seg" role="group" aria-labelledby={id}>{children}</div></div>;
}

export function Filters({ value, onChange }: { value: Values; onChange: (v: Values) => void }) {
  const length = value.to - value.from + 1;
  return (
    <div className="filters">
      <Group title="Période">
        {PERIODS.map(p => {
          const from = Math.max(0, value.to - p.months + 1);
          return <button key={p.months} aria-pressed={length === value.to - from + 1} onClick={() => onChange({ ...value, from })}>{p.label}</button>;
        })}
      </Group>
      <Group title="Pièces">
        {ROOMS.map((label, i) => {
          const rooms = i + 1, on = value.rooms.includes(rooms);
          return (
            <button key={label} aria-pressed={on}
              onClick={() => onChange({ ...value, rooms: on ? value.rooms.filter(r => r !== rooms) : [...value.rooms, rooms] })}>{label}</button>
          );
        })}
      </Group>
      <Group title="Surface">
        {SURFACES.map(({ label, name, range }) => {
          const on = value.surface[0] === range[0] && value.surface[1] === range[1];
          return <button key={name} aria-label={name} aria-pressed={on} onClick={() => onChange({ ...value, surface: on ? ANY_SURFACE : range })}>{label}</button>;
        })}
      </Group>
    </div>
  );
}
