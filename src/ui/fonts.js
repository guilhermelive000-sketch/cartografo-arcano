// Fontes livres (SIL OFL 1.1) para os textos do mapa.
export const FONTS = [
  { family: "Cinzel", label: "Cinzel — clássica", file: "cinzel.woff2" },
  { family: "Cinzel Decorative", label: "Cinzel Decorative — títulos", file: "cinzel-decorative.woff2" },
  { family: "IM Fell English SC", label: "IM Fell — mapa antigo", file: "im-fell-english-sc.woff2" },
  { family: "MedievalSharp", label: "MedievalSharp — medieval", file: "medievalsharp.woff2" },
  { family: "Almendra", label: "Almendra — caligrafia", file: "almendra.woff2" },
  { family: "Fondamento", label: "Fondamento — manuscrita", file: "fondamento.woff2" },
  { family: "Uncial Antiqua", label: "Uncial Antiqua — celta", file: "uncial-antiqua.woff2" },
  { family: "Pirata One", label: "Pirata One — gótica", file: "pirata-one.woff2" },
  { family: "UnifrakturMaguntia", label: "Unifraktur — fraktur", file: "unifrakturmaguntia.woff2" },
  { family: "Grenze Gotisch", label: "Grenze Gotisch — gótica", file: "grenze-gotisch.woff2" },
  { family: "Metamorphous", label: "Metamorphous — fantasia", file: "metamorphous.woff2" },
  { family: "New Rocker", label: "New Rocker — rúnica", file: "new-rocker.woff2" },
  { family: "Creepster", label: "Creepster — terror", file: "creepster.woff2" },
  { family: "Orbitron", label: "Orbitron — futurista", file: "orbitron.woff2" },
  { family: "Exo 2", label: "Exo 2 — sci-fi", file: "exo-2.woff2" },
  { family: "Share Tech Mono", label: "Share Tech Mono — terminal", file: "share-tech-mono.woff2" },
  { family: "Georgia", label: "Georgia — sistema", system: true },
  { family: "Segoe UI", label: "Segoe UI — sistema", system: true },
];

export async function loadFonts(base = "fonts/") {
  const jobs = FONTS.filter((f) => !f.system).map(async (f) => {
    try {
      const ff = new FontFace(f.family, `url(${base}${f.file})`, { weight: "100 900" });
      await ff.load();
      document.fonts.add(ff);
    } catch (e) { console.warn("[fonte]", f.family, e); }
  });
  await Promise.all(jobs);
}
