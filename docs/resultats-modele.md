# Résultats du modèle

Mesure faite une seule fois, sur 14023 ventes de janvier à juin 2026 que le modèle n'avait jamais vues. Les réglages ont été choisis sur le second semestre 2025.

| Mesure | Résultat |
|---|---|
| Erreur médiane | 11,7 % |
| Erreur médiane de la référence (prix médian du quartier) | 12,7 % |
| Estimations à moins de 10 % du prix réel | 44,3 % |
| Estimations à moins de 20 % du prix réel | 72,8 % |
| Prix réels dans la fourchette (objectif 80 %) | 81,9 % |

L'avance sur la référence est réelle mais modeste. L'étage, l'état, l'ascenseur et la vue ne sont pas dans les données officielles, et pèsent lourd dans un prix parisien.

## Par surface

| Surface | Ventes | Modèle | Référence |
|---|---|---|---|
| moins de 20 m² | 1568 | 13,9 % | 14,4 % |
| 20 à 30 m² | 2484 | 11,7 % | 12,8 % |
| 30 à 45 m² | 3474 | 11,1 % | 12,2 % |
| 45 à 65 m² | 2768 | 10,7 % | 11,5 % |
| 65 à 100 m² | 2439 | 11,2 % | 12,8 % |
| 100 m² et plus | 1290 | 13,5 % | 15,5 % |

## Par arrondissement

| Arrondissement | Ventes | Modèle | Référence |
|---|---|---|---|
| 1 | 161 | 13,1 % | 14,3 % |
| 2 | 187 | 12,5 % | 12,7 % |
| 3 | 324 | 12,6 % | 13,1 % |
| 4 | 250 | 14,8 % | 15,2 % |
| 5 | 417 | 13,8 % | 13,9 % |
| 6 | 393 | 15,9 % | 16,3 % |
| 7 | 448 | 15,1 % | 16,7 % |
| 8 | 280 | 13,5 % | 14,2 % |
| 9 | 488 | 12,5 % | 13,0 % |
| 10 | 664 | 12,9 % | 13,6 % |
| 11 | 1232 | 10,5 % | 11,3 % |
| 12 | 739 | 10,2 % | 10,7 % |
| 13 | 673 | 9,7 % | 11,3 % |
| 14 | 768 | 11,2 % | 12,1 % |
| 15 | 1489 | 10,1 % | 11,8 % |
| 16 | 1179 | 12,4 % | 13,9 % |
| 17 | 1195 | 11,2 % | 12,0 % |
| 18 | 1440 | 12,5 % | 14,9 % |
| 19 | 755 | 11,5 % | 12,7 % |
| 20 | 941 | 10,9 % | 11,4 % |

## Comparaison avec une régression

Mêmes ventes de test. La forme de la régression a été choisie sur le second semestre 2025 : régression médiane du logarithme du prix au m², avec surface, pièces, immeuble, arrondissement, métro et prix des ventes voisines.

| Méthode | Erreur médiane | À moins de 10 % | À moins de 20 % |
|---|---|---|---|
| Prix médian du quartier | 12,7 % | 40,9 % | 69,4 % |
| Régression simple, sans les ventes voisines | 12,5 % | 41,8 % | 69,7 % |
| Régression avec les ventes voisines | 11,9 % | 43,6 % | 71,5 % |
| Modèle du site (arbres de décision) | 11,7 % | 44,3 % | 72,8 % |
| Moyenne de la régression et du modèle | 11,7 % | 44,1 % | 72,4 % |

Le site garde les arbres. Pour refaire la mesure, depuis `pipeline/` : `python -m experiences.regression`.

## Essai de l'étage

L'étage n'est pas dans les ventes officielles. Il a été lu dans le texte de 573 211 diagnostics énergie d'appartements (ADEME), reliés aux ventes par l'adresse, la surface et la date. Le lien est probable, pas certain : une vente n'est gardée que si toutes les fiches correspondantes donnent le même étage, soit 17,7 % des ventes.

Mesure sur les ventes de janvier à juin 2026 dont l'étage est connu (3 121), moyenne de trois entraînements :

| Modèle | Erreur médiane | À moins de 10 % |
|---|---|---|
| Sans étage | 10,9 % | 47,0 % |
| Avec étage | 10,2 % | 49,1 % |
| Avec étage, champ laissé vide | 10,8 % | 47,1 % |
| Étage tiré au hasard (contrôle) | 10,8 % | 46,0 % |

Gain : 0,64 point, intervalle à 95 % de 0,36 à 0,88. Au rez-de-chaussée, l'erreur passe de 13,5 % à 11,7 %. Sur le second semestre 2025, le gain était de 0,39 point.

Ces ventes sont plus faciles à estimer que la moyenne : l'erreur de 10,2 % ne vaut pas pour toutes. Le site n'utilise pas encore l'étage. Pour refaire la mesure, depuis `pipeline/` : `python -m experiences.etage`.
