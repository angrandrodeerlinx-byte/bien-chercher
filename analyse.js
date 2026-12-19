// Détection des problèmes de requête. Aucune manipulation de la page ici.
const Analyse = (() => {
  const SANS_OPERATEURS_WEB = ["hal", "wikipedia"];

  // Applique une transformation uniquement hors des guillemets.
  const horsGuillemets = (texte, transformer) =>
    texte.split('"').map((bout, i) => (i % 2 ? bout : transformer(bout))).join('"');

  function syntaxe(saisie, moteur) {
    const messages = [];
    let texte = saisie.replace(/[«“]\s*/g, '"').replace(/\s*[»”]/g, '"');

    if ((texte.match(/"/g) || []).length % 2) {
      // Le guillemet se ferme avant un éventuel site: ou filetype:, sinon à la fin.
      const debut = texte.lastIndexOf('"');
      const operateur = texte.slice(debut).search(/\s+(site|filetype)\s*:/i);
      const fin = operateur < 0 ? texte.length : debut + operateur;
      texte = texte.slice(0, fin) + '"' + texte.slice(fin);
      messages.push("Un guillemet est ouvert mais pas fermé. Vérifiez la place proposée pour le second.");
    }

    let espace = false;
    texte = horsGuillemets(texte, (bout) =>
      bout.replace(/\b(site|filetype)(\s+:\s*|:\s+)(?=\S)/gi, (_, op) => {
        espace = true;
        return op.toLowerCase() + ":";
      }));
    if (espace) messages.push("Une espace sépare site: ou filetype: de sa valeur.");

    const avecOr = texte.replace(/(\S\s+)or(?=\s+\S)/g, "$1OR");
    // On ne corrige que les « or » placés hors d'une expression exacte.
    const corrige = texte.split('"')
      .map((bout, i) => (i % 2 ? bout : avecOr.split('"')[i]))
      .join('"');
    if (corrige !== texte) {
      texte = corrige;
      messages.push("« or » est écrit en minuscules entre deux termes. L'opérateur s'écrit OR.");
    }

    if (SANS_OPERATEURS_WEB.includes(moteur) && /\b(site|filetype):/i.test(texte)) {
      messages.push("site: et filetype: sont des opérateurs de moteurs web. Avec HAL ou Wikipédia, retirez-les ou changez de moteur.");
    }
    return { texte, messages };
  }

  function besoin(texte) {
    if (/["]|\b(site|filetype):|\bOR\b|(^|\s)-\S/.test(texte)) return null;
    const mots = texte.split(/\s+/).filter(Boolean).length;
    if (mots === 1) return "La requête contient un seul mot.";
    if (mots > 20) return `La requête est longue (${mots} mots).`;
    return null;
  }

  return { syntaxe, besoin };
})();

// Vérification orthographique par l'API publique LanguageTool.
const Orthographe = (() => {
  const URL_API = "https://api.languagetool.org/v2/check";
  const IGNOREES = ["TYPOGRAPHY", "CASING", "PUNCTUATION", "STYLE", "REDUNDANCY"];
  const appels = [];

  // Les opérateurs sont remplacés par des espaces : les positions restent exactes.
  const masquer = (texte) =>
    texte.replace(/\b(site|filetype|intitle|inurl):\S*|\bOR\b|"|(^|\s)-(?=\S)/g,
      (m, ...groupes) => (groupes[1] ?? "") + " ".repeat(m.length - (groupes[1] ?? "").length));

  async function verifier(texte) {
    const maintenant = Date.now();
    while (appels.length && maintenant - appels[0] > 60000) appels.shift();
    if (appels.length >= 20) throw new Error("limite");
    appels.push(maintenant);

    const masque = masquer(texte);
    const arret = new AbortController();
    const delai = setTimeout(() => arret.abort(), 4000);
    try {
      const reponse = await fetch(URL_API, {
        method: "POST",
        body: new URLSearchParams({ text: masque, language: "fr" }),
        signal: arret.signal,
      });
      if (!reponse.ok) throw new Error("api");
      const { matches } = await reponse.json();

      let corrige = texte;
      const messages = [];
      matches
        .filter((m) => m.replacements.length && !IGNOREES.includes(m.rule.category.id))
        .filter((m) => {
          const original = texte.slice(m.offset, m.offset + m.length);
          return original.trim() && original === masque.slice(m.offset, m.offset + m.length);
        })
        .sort((a, b) => b.offset - a.offset) // de la fin vers le début
        .forEach((m) => {
          const avant = texte.slice(m.offset, m.offset + m.length);
          const apres = m.replacements[0].value;
          corrige = corrige.slice(0, m.offset) + apres + corrige.slice(m.offset + m.length);
          messages.unshift(`LanguageTool suggère « ${apres} » à la place de « ${avant} ».`);
        });
      return { texte: corrige, messages };
    } finally {
      clearTimeout(delai);
    }
  }

  return { verifier };
})();
