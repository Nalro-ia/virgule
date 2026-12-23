// Graphique du README : progression de Virgule, version après version.
//
//   node outils/graphique-progression.mjs
//
// Lit docs/progression.json (toutes les versions mesurées sur les mêmes textes, voir
// docs/DEVELOPPEMENT.md) et écrit docs/images/progression-clair.svg et -sombre.svg.

import { readFileSync, writeFileSync } from "node:fs";

const { versions } = JSON.parse(readFileSync(new URL("../docs/progression.json", import.meta.url), "utf8"));
const THEMES = {
  clair: { fond: "#ffffff", texte: "#191919", discret: "#666666", grille: "#e6e6e6", series: ["#257de0", "#f47230"] },
  sombre: { fond: "#191919", texte: "#efefef", discret: "#9c9c9c", grille: "#333333", series: ["#338ced", "#e76624"] },
};
const [L, H, G, D, HAUT, BAS] = [760, 380, 56, 200, 74, 48];
const x = (i) => G + (i * (L - G - D)) / (versions.length - 1);
const y = (v) => HAUT + ((100 - v) * (H - HAUT - BAS)) / 100;
const SERIES = [
  { nom: ["Pièges du français", "(nos 543 fautes)"], valeur: (v) => v.pieges },
  { nom: ["Mots mal employés", "(1 500 vraies fautes)"], valeur: (v) => v.malEmployesModele ?? v.malEmployes },
];

for (const [theme, c] of Object.entries(THEMES)) {
  const grille = [0, 25, 50, 75, 100].map(
    (v) => `<line x1="${G}" x2="${L - D}" y1="${y(v)}" y2="${y(v)}" stroke="${c.grille}"/><text x="${G - 10}" y="${y(v) + 4}" text-anchor="end" fill="${c.discret}">${v} %</text>`,
  );
  const axe = versions.map((v, i) => `<text x="${x(i)}" y="${H - BAS + 24}" text-anchor="middle" fill="${c.discret}">${v.version}</text>`);
  const courbes = SERIES.map((s, k) => {
    const points = versions.map((v, i) => [x(i), y(s.valeur(v))]);
    const [fx, fy] = points.at(-1);
    const pourcent = (v) => `${Math.round(v)} %`;
    return `<polyline points="${points.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${c.series[k]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
${points.map(([a, b]) => `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="5" fill="${c.series[k]}" stroke="${c.fond}" stroke-width="2"/>`).join("")}
<text x="${points[0][0]}" y="${points[0][1] - 13}" fill="${c.texte}" font-weight="600">${pourcent(s.valeur(versions[0]))}</text>
<text x="${fx + 16}" y="${fy + 7}" fill="${c.texte}" font-size="20" font-weight="700">${pourcent(s.valeur(versions.at(-1)))}</text>
<text x="${fx + 16}" y="${fy + 26}" fill="${c.discret}">${s.nom[0]}</text><text x="${fx + 16}" y="${fy + 42}" fill="${c.discret}">${s.nom[1]}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="${L}" height="${H}" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="13" role="img" aria-labelledby="t d">
<title id="t">Fautes trouvées par Virgule, version après version</title>
<desc id="d">${SERIES.map((s) => `${s.nom.join(" ")} : ${versions.map((v) => `${v.version} ${s.valeur(v)} %`).join(", ")}`).join(". ")}.</desc>
<rect width="${L}" height="${H}" rx="10" fill="${c.fond}"/>
<text x="20" y="30" fill="${c.texte}" font-size="17" font-weight="700">Fautes trouvées, version après version</text>
<text x="20" y="50" fill="${c.discret}">Toutes les versions sont mesurées sur les mêmes textes. Modèle de langue activé à partir de la 1.5.</text>
${[...grille, ...axe, ...courbes].join("\n")}
</svg>
`;
  writeFileSync(new URL(`../docs/images/progression-${theme}.svg`, import.meta.url), svg);
}
console.log("docs/images/progression-clair.svg et progression-sombre.svg écrits.");
