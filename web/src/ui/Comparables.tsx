import type { Comparable } from "../lib/estimate";
import { euros, monthName, number } from "../lib/format";

export function Comparables({ list }: { list: Comparable[] }) {
  if (!list.length) return <p className="soft small">Aucune vente de taille proche à moins de 500 m depuis deux ans.</p>;
  return (
    <>
      <p className="soft small">Appartements de taille proche, vendus depuis deux ans à moins de 500 m. Ce sont les points noirs sur la carte.</p>
      <table className="num">
        <thead><tr><th scope="col">Rue</th><th scope="col">Surface</th><th scope="col">Date</th><th scope="col">Prix</th></tr></thead>
        <tbody>
          {list.map((c, i) => (
            <tr key={i}><td>{c.street}</td><td>{number(c.surface, 1)} m²</td><td>{monthName(c.month, "short")}</td><td>{euros(c.price)}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
