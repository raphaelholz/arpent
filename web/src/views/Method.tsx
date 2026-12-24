import { longDate, number, percent } from "../lib/format";
import { REPOSITORY } from "../lib/site";
import type { Meta } from "../lib/types";

const month = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y, m - 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
};

export function Method({ meta }: { meta: Meta }) {
  const { metrics: m } = meta;
  return (
    <article className="method">
      <h1>Méthode</h1>
      <p>Arpent s'appuie sur {number(meta.nSales)} ventes d'appartements enregistrées par l'administration fiscale. La dernière date du {longDate(meta.lastSale)}.</p>

      <h2>Précision mesurée</h2>
      <p>Le modèle a appris sur les ventes antérieures à {month(m.test_from)}, puis il a estimé {number(m.n_test)} ventes conclues de {month(m.test_from)} à {month(m.test_to)}, qu'il n'avait jamais vues.</p>
      <table className="num">
        <thead><tr><th scope="col">Sur ces ventes</th><th scope="col">Résultat</th></tr></thead>
        <tbody>
          <tr><th scope="row">Erreur médiane du modèle</th><td><b>{percent(m.median_ape)}</b></td></tr>
          <tr><th scope="row">Erreur médiane en appliquant le prix au m² du quartier</th><td>{percent(m.baseline_median_ape)}</td></tr>
          <tr><th scope="row">Estimations à moins de 10 % du prix payé</th><td>{percent(m.within10)}</td></tr>
          <tr><th scope="row">Estimations à moins de 20 % du prix payé</th><td>{percent(m.within20)}</td></tr>
          <tr><th scope="row">Prix payés compris dans la fourchette, pour un objectif de 80 %</th><td>{percent(m.coverage)}</td></tr>
        </tbody>
      </table>
      <p>Une erreur médiane de {percent(m.median_ape)} veut dire qu'une estimation sur deux s'écarte davantage du prix payé. Pour un appartement de 400 000 €, cela représente {number(Math.round((m.median_ape * 400_000) / 1000) * 1000)} €. Le modèle publié a ensuite été réentraîné avec toutes les ventes.</p>

      <h2>Limites</h2>
      <p>Les données officielles ne disent rien de l'ascenseur, de l'état du logement, de la vue, du balcon ni des salles de bain. Un appartement refait à neuf et un autre à rénover, au même étage du même immeuble et de même surface, reçoivent la même estimation.</p>
      <p>Les ventes officielles ne donnent pas non plus l'étage. Arpent le retrouve pour {percent(meta.floorShare)} d'entre elles, en rapprochant l'adresse, la surface et la date des diagnostics énergie. Ce rapprochement peut se tromper. L'effet de l'étage est donc appris sur une partie des ventes seulement.</p>
      <p>Les ventes sont publiées deux fois par an, avec plusieurs mois de décalage. Un changement récent du marché n'apparaît donc pas. L'estimation ne remplace pas l'avis d'un professionnel qui a visité le bien.</p>

      <h2>Calcul d'une estimation</h2>
      <p>Le modèle, un ensemble d'arbres de décision (LightGBM), prédit un prix au m². Il regarde la position, le prix des 20 ventes les plus proches, le prix récent du quartier, la distance au métro, la surface, le nombre de pièces, l'étage s'il est connu, l'année et le DPE de l'immeuble, et la date.</p>
      <p>« Ce qui fait le prix » répartit l'écart avec un appartement parisien typique entre cinq groupes, par la méthode des valeurs de Shapley. Si l'étage n'est pas renseigné, il ne compte pas. Cette répartition décrit le raisonnement du modèle ; elle ne prouve pas une cause.</p>
      <p>Tout est calculé dans votre navigateur.</p>

      <h2>Ventes retenues</h2>
      <p>Seules comptent les ventes d'un seul appartement d'au moins 9 m², sans maison ni local commercial dans le même acte, à un prix compris entre 3 000 et 40 000 € par m². Une dépendance, comme une cave ou un parking, peut être incluse dans le prix. Sous 10 ventes, le site n'affiche pas de prix médian.</p>

      <h2>Sources</h2>
      <ul>
        <li><a href="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees">Demandes de valeurs foncières géolocalisées</a>, Etalab et DGFiP : les ventes</li>
        <li><a href="https://bdnb.io">Base de données nationale des bâtiments</a>, CSTB : année de construction, DPE, hauteur</li>
        <li><a href="https://data.ademe.fr/datasets/dpe03existant">Diagnostics de performance énergétique</a>, ADEME : l'étage</li>
        <li><a href="https://data.iledefrance-mobilites.fr">Île-de-France Mobilités</a> : les stations</li>
        <li><a href="https://opendata.paris.fr">Paris Data</a> : les 80 quartiers</li>
        <li><a href="https://geoservices.ign.fr">Géoplateforme, IGN</a> : la recherche d'adresse</li>
        <li><a href="https://openfreemap.org">OpenFreeMap</a> et <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> : le fond de carte</li>
      </ul>

      <h2>Vie privée</h2>
      <p>Une vente apparaît avec sa rue sans numéro, son mois et une position arrondie à quelques dizaines de mètres. L'étage retrouvé n'est jamais publié. Il est interdit de s'en servir pour identifier les personnes concernées.</p>
      <p>L'adresse que vous cherchez, ou le point que vous placez, est envoyé au service public d'adresses de l'IGN pour être localisé. Arpent ne l'enregistre pas. La surface, l'étage et le prix que vous saisissez restent sur votre appareil.</p>

      <h2>Crédits</h2>
      <p>Conçu et réalisé par Raphaël Holz.{REPOSITORY && <> <a href={REPOSITORY}>Le code est public</a>.</>}</p>
    </article>
  );
}
