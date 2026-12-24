# Résultats du modèle

Mesure sur 14 023 ventes de janvier à juin 2026 que le modèle n'avait jamais vues. Les réglages ont été choisis sur le second semestre 2025. L'étage a été ajouté ensuite, après un essai sur ces mêmes ventes de test (voir plus bas) : le gain affiché peut donc être un peu flatteur.

| Mesure | Résultat |
|---|---|
| Erreur médiane | 11,5 % |
| Erreur médiane de la référence (prix médian du quartier) | 12,7 % |
| Estimations à moins de 10 % du prix réel | 45,0 % |
| Estimations à moins de 20 % du prix réel | 73,3 % |
| Prix réels dans la fourchette (objectif 80 %) | 81,8 % |

L'avance sur la référence est réelle mais modeste. L'état, l'ascenseur et la vue ne sont pas dans les données officielles, et pèsent lourd dans un prix parisien.

## Par surface

| Surface | Ventes | Modèle | Référence |
|---|---|---|---|
| moins de 20 m² | 1568 | 13,7 % | 14,4 % |
| 20 à 30 m² | 2484 | 11,6 % | 12,8 % |
| 30 à 45 m² | 3474 | 11,1 % | 12,2 % |
| 45 à 65 m² | 2768 | 10,6 % | 11,5 % |
| 65 à 100 m² | 2439 | 10,9 % | 12,8 % |
| 100 m² et plus | 1290 | 13,3 % | 15,5 % |

## Par arrondissement

| Arrondissement | Ventes | Modèle | Référence |
|---|---|---|---|
| 1 | 161 | 14,1 % | 14,3 % |
| 2 | 187 | 11,3 % | 12,7 % |
| 3 | 324 | 12,3 % | 13,1 % |
| 4 | 250 | 15,0 % | 15,2 % |
| 5 | 417 | 12,5 % | 13,9 % |
| 6 | 393 | 16,1 % | 16,3 % |
| 7 | 448 | 15,5 % | 16,7 % |
| 8 | 280 | 13,0 % | 14,2 % |
| 9 | 488 | 12,3 % | 13,0 % |
| 10 | 664 | 12,4 % | 13,6 % |
| 11 | 1232 | 10,2 % | 11,3 % |
| 12 | 739 | 10,4 % | 10,7 % |
| 13 | 673 | 9,7 % | 11,3 % |
| 14 | 768 | 10,9 % | 12,1 % |
| 15 | 1489 | 9,9 % | 11,8 % |
| 16 | 1179 | 11,9 % | 13,9 % |
| 17 | 1195 | 11,2 % | 12,0 % |
| 18 | 1440 | 12,4 % | 14,9 % |
| 19 | 755 | 11,5 % | 12,7 % |
| 20 | 941 | 10,8 % | 11,4 % |

## Comparaison avec une régression

Mêmes ventes de test, sans l'étage pour toutes les méthodes. La forme de la régression a été choisie sur le second semestre 2025 : régression médiane du logarithme du prix au m², avec surface, pièces, immeuble, arrondissement, métro et prix des ventes voisines.

| Méthode | Erreur médiane | À moins de 10 % | À moins de 20 % |
|---|---|---|---|
| Prix médian du quartier | 12,7 % | 40,9 % | 69,4 % |
| Régression simple, sans les ventes voisines | 12,5 % | 41,8 % | 69,7 % |
| Régression avec les ventes voisines | 11,9 % | 43,6 % | 71,5 % |
| Arbres de décision, méthode du site | 11,7 % | 44,3 % | 72,8 % |
| Moyenne de la régression et du modèle | 11,7 % | 44,1 % | 72,4 % |

Le site garde les arbres. Pour refaire la mesure, depuis `pipeline/` : `python -m experiences.regression`.

## Apport de l'étage

L'étage n'est pas dans les ventes officielles. Il est lu dans le texte de 573 211 diagnostics énergie d'appartements (ADEME), reliés aux ventes par l'adresse, la surface et la date. Le lien est probable, pas certain : l'étage n'est retenu que si toutes les fiches correspondantes donnent le même, soit 17,8 % des ventes.

Mesure sur les ventes de janvier à juin 2026 dont l'étage est connu (3 133), moyenne de trois entraînements :

| Modèle | Erreur médiane | À moins de 10 % |
|---|---|---|
| Sans étage | 10,9 % | 46,9 % |
| Avec étage | 10,2 % | 49,2 % |
| Avec étage, champ laissé vide | 10,8 % | 46,8 % |
| Étage tiré au hasard (contrôle) | 10,8 % | 46,9 % |

Gain : 0,67 point, intervalle à 95 % de 0,39 à 0,92. Au rez-de-chaussée, l'erreur passe de 13,5 % à 11,8 %. Sur le second semestre 2025, le gain était plus faible, 0,36 point, et l'erreur au rez-de-chaussée montait de 12,6 % à 13,2 %.

Ces ventes sont plus faciles à estimer que la moyenne : l'erreur de 10,2 % ne vaut pas pour toutes. Pour refaire la mesure, depuis `pipeline/` : `python -m experiences.etage`.
