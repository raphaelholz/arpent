import type { Tree } from "./types";

/** Somme des arbres pour une ligne de variables ; `NaN` signifie « inconnu ». */
export function predictLog(trees: Tree[], row: number[]): number {
  let total = 0;
  for (const tree of trees) {
    let node = tree.f.length ? 0 : -1;
    while (node >= 0) {
      const value = row[tree.f[node]];
      const left = Number.isNaN(value) ? tree.d[node] === 1 : value <= tree.t[node];
      node = left ? tree.l[node] : tree.r[node];
    }
    total += tree.v[-node - 1];
  }
  return total;
}
