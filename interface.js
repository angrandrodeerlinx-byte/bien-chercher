// Interface : tuiles de moteurs, fenêtres, compte local (mot de passe, photo), exemples.
(() => {
  const $ = (id) => document.getElementById(id);
  const moteur = $("moteur");
  const tuiles = document.querySelectorAll(".tuile");

  function choisir(cle) {
    moteur.value = cle;
    tuiles.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.moteur === cle)));
  }
  tuiles.forEach((t) => t.addEventListener("click", () => choisir(t.dataset.moteur)));
  choisir(moteur.value);

  // Exemples : remplissent la barre de recherche en haut de page.
  document.querySelectorAll("[data-q]").forEach((b) =>
    b.addEventListener("click", () => {
      $("besoin").value = b.dataset.q;
      choisir(b.dataset.m || "google");
      $("recherche").scrollIntoView({ behavior: "smooth" });
      $("besoin").focus({ preventScroll: true });
    }));

  // Fenêtres (mentions, confidentialité, conditions, classements, compte).
  const ouvrir = (dlg) => (dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", ""));
  document.querySelectorAll("[data-fenetre]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      ouvrir($(a.dataset.fenetre));
    }));
  document.querySelectorAll("dialog").forEach((d) => {
    d.querySelectorAll("[data-fermer]").forEach((b) => b.addEventListener("click", () => d.close()));
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  });

  // Compte : enregistré uniquement dans ce navigateur. Le mot de passe n'est
  // jamais gardé en clair : seule son empreinte (PBKDF2) est stockée.
  const CLE = "bien-chercher-profil";
  const CLE_SESSION = "bien-chercher-session";
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; } };
  const ecrire = (v) => {
    try {
      if (v) localStorage.setItem(CLE, JSON.stringify(v));
      else { localStorage.removeItem(CLE); localStorage.removeItem(CLE_SESSION); }
      return true;
    } catch { return false; }
  };
  const sessionOuverte = () => { try { return localStorage.getItem(CLE_SESSION) === "1"; } catch { return false; } };
  const fixerSession = (ouverte) => {
    try { ouverte ? localStorage.setItem(CLE_SESSION, "1") : localStorage.removeItem(CLE_SESSION); } catch {}
  };

  const base64 = (octets) => btoa(String.fromCharCode(...new Uint8Array(octets)));
  const depuisBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  async function empreinte(motDePasse, sel) {
    if (!window.crypto || !crypto.subtle) throw new Error("crypto");
    const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(motDePasse), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: 150000 }, cle, 256);
    return base64(bits);
  }

  // Photo : recadrée au carré et réduite à 128 px pour rester légère.
  function reduirePhoto(fichier) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(fichier);
      const img = new Image();
      img.onload = () => {
        const taille = 128;
        const toile = document.createElement("canvas");
        toile.width = toile.height = taille;
        const cote = Math.min(img.width, img.height);
        toile.getContext("2d").drawImage(img, (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, taille, taille);
        URL.revokeObjectURL(url);
        resolve(toile.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.src = url;
    });
  }

  // Cercle de profil : la photo, sinon la première lettre du nom.
  function dessiner(element, nom, photo) {
    element.style.backgroundImage = photo ? `url("${photo}")` : "";
    element.textContent = photo ? "" : (Array.from(nom.trim())[0] || "?").toUpperCase();
  }

  function afficherCompte() {
    const profil = lire();
    const connecte = Boolean(profil) && (!profil.hash || sessionOuverte());
    $("compte-visiteur").hidden = Boolean(profil);
    $("compte-absent").hidden = !profil || connecte;
    $("compte-membre").hidden = !connecte;
    if (connecte) {
      $("bonjour").textContent = "Bonjour, " + profil.nom;
      dessiner($("avatar"), profil.nom, profil.photo);
    }
  }

  let photoChoisie = "";
  const apercu = $("c-apercu");
  dessiner(apercu, "", "");

  $("c-nom").addEventListener("input", () => { if (!photoChoisie) dessiner(apercu, $("c-nom").value, ""); });

  $("c-photo").addEventListener("change", async (e) => {
    const fichier = e.target.files[0];
    const erreur = $("c-erreur");
    photoChoisie = "";
    erreur.textContent = "";
    if (fichier) {
      if (fichier.size > 10 * 1024 * 1024) {
        erreur.textContent = "Cette image est trop lourde (10 Mo au maximum).";
        e.target.value = "";
      } else {
        try { photoChoisie = await reduirePhoto(fichier); }
        catch { erreur.textContent = "Cette image n'a pas pu être lue. Essayez un fichier JPG, PNG ou WebP."; e.target.value = ""; }
      }
    }
    dessiner(apercu, $("c-nom").value, photoChoisie);
  });

  $("form-compte").addEventListener("submit", async (e) => {
    e.preventDefault();
    const formulaire = e.target;
    const nom = $("c-nom").value.trim();
    const mail = $("c-mail").value.trim();
    const mdp = $("c-mdp").value;
    const erreur = $("c-erreur");
    if (!nom || !/^\S+@\S+\.\S+$/.test(mail)) {
      erreur.textContent = "Indiquez un nom et une adresse e-mail valide.";
      return;
    }
    if (mdp.length < 8) {
      erreur.textContent = "Le mot de passe doit contenir au moins 8 caractères.";
      return;
    }
    if (mdp !== $("c-mdp2").value) {
      erreur.textContent = "Les deux mots de passe ne sont pas identiques.";
      return;
    }
    let sel, hash;
    try {
      sel = crypto.getRandomValues(new Uint8Array(16));
      hash = await empreinte(mdp, sel);
    } catch {
      erreur.textContent = "Ce navigateur ne permet pas de protéger le mot de passe (page non sécurisée ?).";
      return;
    }
    if (!ecrire({ nom, mail, photo: photoChoisie, sel: base64(sel), hash })) {
      erreur.textContent = "Ce navigateur refuse l'enregistrement local (navigation privée ?).";
      return;
    }
    fixerSession(true);
    erreur.textContent = "";
    $("dlg-compte").close();
    formulaire.reset();
    photoChoisie = "";
    dessiner(apercu, "", "");
    afficherCompte();
  });

  $("form-connexion").addEventListener("submit", async (e) => {
    e.preventDefault();
    const profil = lire();
    const erreur = $("k-erreur");
    if (!profil || !profil.hash) { afficherCompte(); return; }
    let hash;
    try { hash = await empreinte($("k-mdp").value, depuisBase64(profil.sel)); }
    catch { erreur.textContent = "Ce navigateur ne permet pas de vérifier le mot de passe (page non sécurisée ?)."; return; }
    if (hash !== profil.hash) {
      erreur.textContent = "Mot de passe incorrect.";
      $("k-mdp").select();
      return;
    }
    fixerSession(true);
    erreur.textContent = "";
    $("dlg-connexion").close();
    e.target.reset();
    afficherCompte();
  });

  $("supprimer-compte").addEventListener("click", () => {
    if (!confirm("Supprimer ce compte de ce navigateur ? Le nom, l'e-mail, la photo et le mot de passe seront effacés.")) return;
    ecrire(null);
    $("form-connexion").reset();
    $("k-erreur").textContent = "";
    $("dlg-connexion").close();
    afficherCompte();
  });

  $("deconnexion").addEventListener("click", () => { fixerSession(false); afficherCompte(); });
  afficherCompte();
})();
