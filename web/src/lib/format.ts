const NBSP = "\u00a0";

export const number = (v: number, digits = 0) => v.toLocaleString("fr-FR", { maximumFractionDigits: digits });
export const euros = (v: number) => `${number(Math.round(v))}${NBSP}€`;
/** Une estimation n'est pas précise à l'euro : on l'arrondit au millier. */
export const thousands = (v: number) => euros(Math.round(v / 1000) * 1000);
export const percent = (v: number) => `${number(Number((100 * v).toFixed(1)), 1)}${NBSP}%`;

export function signed(v: number, unit: string): string {
  const size = number(Math.abs(v), 1);
  return `${size === "0" ? "" : v < 0 ? `−${NBSP}` : `+${NBSP}`}${size}${NBSP}${unit}`;
}
export const change = (v: number) => signed(Number((100 * v).toFixed(1)), "%");

/** Le mois 0 est juillet 2021, comme dans le pipeline. */
const dateOf = (month: number) => new Date(2021, 6 + month);
export const yearOf = (month: number) => dateOf(month).getFullYear();
export const isJanuary = (month: number) => dateOf(month).getMonth() === 0;
export const monthName = (month: number, style: "long" | "short" = "long") =>
  dateOf(month).toLocaleDateString("fr-FR", { month: style, year: "numeric" });

export function longDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
export const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);
