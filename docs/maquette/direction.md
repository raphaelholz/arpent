# Arpent : direction visuelle

## Idée
Un outil d'arpenteur. La carte se lit comme un plan : aplats calmes, contours nets, échelles graduées. Rien d'autre ne cherche l'attention.

**L'élément signature est l'échelle graduée des plans**, faite de segments alternés. Elle sert trois fois, toujours pour mesurer un prix : légende de la carte, fourchette de l'estimation, position du prix demandé.

## Couleurs
| Rôle | Valeur | Origine |
|---|---|---|
| Papier | `#F6F8F7` | plan imprimé, blanc froid |
| Surface | `#FFFFFF` | panneau |
| Encre | `#12231C` | textes, contours, segments d'échelle |
| Encre douce | `#52635B` | textes secondaires |
| Trait | `#D3DCD7` | séparations |
| Vert wagon | `#0B5A43` | actions ; mobilier urbain parisien |
| Rose de marquage | `#D6156C` | le bien placé par le visiteur, et lui seul ; bombe de géomètre |

Prix : une seule teinte, du vert très pâle au vert wagon foncé. Une donnée absente est hachurée, jamais pâle, pour ne pas être lue comme « bon marché ».

## Typographie
Archivo variable, une seule famille. La largeur fait la hiérarchie : étendue pour les titres et les grands prix, normale pour le reste. Chiffres tabulaires partout où des prix se comparent. Texte courant à 16 px, jamais moins de 13 px.

## Mise en page
La carte occupe tout l'écran, le panneau est posé à gauche (384 px) sans cartes imbriquées ni ombres décoratives. Sur téléphone, il devient un volet en bas. Textes alignés à gauche, coins de 4 px sur ce qui se clique, droits ailleurs.

## Animations
Pondération : outil de travail, Emil Kowalski d'abord, Jakub Krehel ensuite. Courbe `cubic-bezier(0.23, 1, 0.32, 1)`.

| Moment | Effet | Durée | Raison |
|---|---|---|---|
| Point posé sur la carte | descente de 8 px et opacité | 180 ms | montrer où le bien est placé |
| Résultat prêt | opacité et 6 px | 200 ms | signaler que le panneau a changé |
| Volet du téléphone | translation | 260 ms | garder la continuité |
| Bouton pressé | échelle 0,97 | 120 ms | retour tactile |

Sans animation : filtres, onglets, tableau, survol, clavier. Aucune boucle. Tout est supprimé si le visiteur a réduit les animations.
