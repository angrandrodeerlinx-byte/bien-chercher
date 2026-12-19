// Formulaire de recherche : analyse, aide éventuelle, ouverture des résultats.
(() => {
  const MOTEURS = {
    google: ["Google", "https://www.google.com/search?hl=fr&q="],
    bing: ["Bing", "https://www.bing.com/search?setlang=fr&q="],
    duckduckgo: ["DuckDuckGo", "https://duckduckgo.com/?q="],
    scholar: ["Google Scholar", "https://scholar.google.com/scholar?hl=fr&q="],
    hal: ["HAL", "https://hal.science/search/index/?q="],
    wikipedia: ["Wikipédia", "https://fr.wikipedia.org/w/index.php?search="],
  };

  const $ = (id) => document.getElementById(id);
  const form = $("form-recherche");
  const champ = $("besoin");
  const moteur = $("moteur");
  const bouton = form.querySelector("button[type=submit]");
  const aide = $("aide");
  const etat = $("etat");
  const proposition = $("proposition");

  function ouvrir(requete) {
    const [nom, base] = MOTEURS[moteur.value];
    const url = base + encodeURIComponent(requete);
    const onglet = window.open(url, "_blank");
    if (onglet) onglet.opener = null;

    const lien = document.createElement("a");
    lien.href = url;
    lien.target = "_blank";
    lien.rel = "noopener";
    lien.textContent = "Ouvrir les résultats";
    etat.replaceChildren(
      onglet ? `Recherche ouverte sur ${nom}. Rien ne s'affiche ? `
             : "Le navigateur a bloqué le nouvel onglet. ",
      lien);
    proposerAutres(requete);
  }

  // Mêmes mots sur les autres moteurs qui acceptent la syntaxe utilisée.
  function proposerAutres(requete) {
    const webSeulement = /\b(site|filetype):/i.test(requete);
    const liens = Object.entries(MOTEURS)
      .filter(([cle]) => cle !== moteur.value)
      .filter(([cle]) => !webSeulement || ["google", "bing", "duckduckgo"].includes(cle))
      .map(([, [nom, base]]) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = base + encodeURIComponent(requete);
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = nom;
        li.append(a);
        return li;
      });
    $("autres-liens").replaceChildren(...liens);
    $("autres").hidden = false;
  }

  function afficherAide(messages, texte, poserQuestions) {
    $("detections").replaceChildren(...messages.map((m) => {
      const li = document.createElement("li");
      li.textContent = m;
      return li;
    }));
    proposition.value = texte;
    $("questions").hidden = !poserQuestions;
    $("sujet").value = poserQuestions && texte.split(/\s+/).length === 1 ? texte : "";
    $("but").value = "";
    $("cadre").value = "";
    aide.hidden = false;
    $("titre-aide").focus();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const saisie = champ.value.trim();
    aide.hidden = true;
    $("autres").hidden = true;
    if (!saisie) {
      etat.textContent = "Écrivez d'abord ce que vous cherchez.";
      champ.focus();
      return;
    }

    const syntaxe = Analyse.syntaxe(saisie, moteur.value);
    const besoin = Analyse.besoin(syntaxe.texte);
    const messages = [...syntaxe.messages];
    let texte = syntaxe.texte;
    let panne = "";

    if ($("verifier").checked) {
      bouton.disabled = true;
      etat.textContent = "Vérification de l'orthographe…";
      try {
        const resultat = await Orthographe.verifier(texte);
        texte = resultat.texte;
        messages.push(...resultat.messages);
      } catch (erreur) {
        panne = erreur.message === "limite"
          ? "Limite de 20 vérifications par minute atteinte : orthographe non vérifiée."
          : "LanguageTool ne répond pas : orthographe non vérifiée.";
      }
      bouton.disabled = false;
    }

    if (besoin) messages.push(besoin);
    etat.textContent = "";
    if (!messages.length) {
      ouvrir(saisie);
      if (panne) etat.prepend(panne + " ");
      return;
    }
    etat.textContent = panne;
    afficherAide(messages, texte, Boolean(besoin));
  });

  $("composer").addEventListener("click", () => {
    const sujet = $("sujet").value.trim().replace(/"/g, "");
    if (!sujet) {
      etat.textContent = "Indiquez au moins le sujet.";
      $("sujet").focus();
      return;
    }
    const web = ["google", "bing", "duckduckgo"].includes(moteur.value);
    let but = $("but").value;
    if (but === "filetype:pdf" && !web) but = "";
    const exact = /\s/.test(sujet) && sujet.split(/\s+/).length <= 4;
    proposition.value = [exact ? `"${sujet}"` : sujet, $("cadre").value.trim(), but]
      .filter(Boolean).join(" ");
    etat.textContent = "Requête assemblée à partir de vos réponses. Vous pouvez la modifier.";
    proposition.focus();
  });

  $("accepter").addEventListener("click", () => {
    const texte = proposition.value.trim();
    if (!texte) return proposition.focus();
    champ.value = texte;
    aide.hidden = true;
    ouvrir(texte);
  });

  $("ignorer").addEventListener("click", () => {
    aide.hidden = true;
    ouvrir(champ.value.trim());
  });

  champ.addEventListener("input", () => {
    aide.hidden = true;
    $("autres").hidden = true;
    etat.textContent = "";
  });

  // Préremplissage depuis les boutons « Essayer ».
  const params = new URLSearchParams(location.search);
  if (params.has("q")) champ.value = params.get("q");
  if (MOTEURS[params.get("m")]) moteur.value = params.get("m");
})();
