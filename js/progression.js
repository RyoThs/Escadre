/* ==========================================================================
   Escadre — PROGRESSION (logique seulement, testable sans navigateur)
   --------------------------------------------------------------------------
   - Niveau de capitaine : chaque partie rapporte des points d'expérience (XP).
   - Couleurs de flotte : de nouvelles couleurs se débloquent avec le niveau
     (purement décoratif : aucun avantage en jeu, rien à acheter).
   - Défi du jour : la même carte et la même flotte ennemie pour tout le monde,
     un seul essai compté par jour, une série de jours d'affilée.
   ========================================================================== */
(function (racine) {
  "use strict";
  const R = typeof module !== "undefined" && module.exports ? require("./regles.js") : racine.Regles;

  /* ---------------- Expérience et niveau ---------------- */

  // Points gagnés à la fin d'une partie
  function xpPartie(r) {
    r = r || {};
    let xp = 10;                                   // avoir joué
    if (r.gagne) {
      xp += 20;                                    // victoire
      if (r.solo && r.niveau === "moyen") xp += 5;
      if (r.solo && r.niveau === "difficile") xp += 15;
    }
    if (r.defi) xp += 15;                          // défi du jour
    return xp;
  }

  // XP total nécessaire pour atteindre le niveau n : 0, 50, 150, 300, 500…
  const seuil = (n) => 25 * n * (n - 1);

  const RANGS = [
    [1, "Mousse"], [3, "Matelot"], [5, "Quartier-maître"], [7, "Second-maître"],
    [10, "Enseigne"], [13, "Lieutenant"], [16, "Capitaine"], [20, "Amiral"],
  ];

  function niveauDe(xp) {
    xp = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
    let niveau = 1;
    while (seuil(niveau + 1) <= xp) niveau++;
    const debut = seuil(niveau), fin = seuil(niveau + 1);
    const rang = RANGS.filter(([n]) => n <= niveau).pop()[1];
    return { niveau, rang, xp, progres: (xp - debut) / (fin - debut), reste: fin - xp };
  }

  /* ---------------- Couleurs de flotte ---------------- */

  const COULEURS = [
    { id: "marine",   nom: "Marine",   niveau: 1 },
    { id: "acier",    nom: "Acier",    niveau: 2 },
    { id: "emeraude", nom: "Émeraude", niveau: 4 },
    { id: "prune",    nom: "Prune",    niveau: 6 },
    { id: "or",       nom: "Or",       niveau: 9 },
    { id: "abysse",   nom: "Abysse",   niveau: 12 },
  ];

  const couleursDebloquees = (niveau) => COULEURS.filter((c) => c.niveau <= niveau);

  // Couleur choisie, seulement si elle existe et qu'elle est gagnée (sinon : marine)
  function couleurValide(id, niveau) {
    const c = COULEURS.find((c) => c.id === id);
    return c && c.niveau <= niveau ? c.id : "marine";
  }

  // Ajoute des XP au profil et dit ce qui a changé (niveau, couleurs nouvelles)
  function ajouterXp(profil, points) {
    const avant = niveauDe(profil.xp);
    profil.xp = avant.xp + Math.max(0, Math.floor(points) || 0);
    const apres = niveauDe(profil.xp);
    const couleurs = COULEURS.filter((c) => c.niveau > avant.niveau && c.niveau <= apres.niveau).map((c) => c.id);
    return { gain: profil.xp - avant.xp, niveauAvant: avant.niveau, niveauApres: apres.niveau, couleurs };
  }

  /* ---------------- Défi du jour ---------------- */

  // « 2026-11-30 », selon l'heure du téléphone
  const deux = (n) => String(n).padStart(2, "0");
  const jourDe = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  function numeroDuJour(jour) {
    const [a, m, j] = jour.split("-").map(Number);
    return Math.round(Date.UTC(a, m - 1, j) / 86400000);
  }

  // Les réglages changent chaque jour de la semaine (cycle de 7)
  const DEFIS = [
    { taille: 10 },
    { taille: 12, competences: true },
    { taille: 8, colles: true },
    { taille: 12, competences: true, bonus: 1 },
    { taille: 10, bonus: 1 },
    { taille: 14, competences: true, bonus: 2 },
    { taille: 12 },
  ];

  // Petit calcul qui transforme un texte en nombre (toujours le même pour le même texte)
  function graineDe(texte) {
    let h = 2166136261;
    for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // Hasard « reproductible » : la même graine donne toujours la même suite de nombres
  function hasardDe(graine) {
    let a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function defiDuJour(date) {
    const jour = jourDe(date || new Date());
    const n = numeroDuJour(jour);
    return { jour, graine: graineDe("escadre-defi-" + jour), regles: R.normaliser(Object.assign({ colles: true }, DEFIS[((n % 7) + 7) % 7])) };
  }

  const dejaJoue = (profil, jour) => !!(profil.defi && profil.defi.jours && profil.defi.jours[jour]);

  // Enregistre le résultat du défi. Seul le premier essai de la journée compte.
  function enregistrerDefi(profil, jour, resultat) {
    if (!profil.defi || typeof profil.defi !== "object") profil.defi = {};
    const d = profil.defi;
    if (!d.jours || typeof d.jours !== "object") d.jours = {};
    if (!Number.isInteger(d.serie)) d.serie = 0;
    if (!Number.isInteger(d.meilleureSerie)) d.meilleureSerie = 0;
    if (d.jours[jour]) return { compte: false, defi: d };

    const gagne = !!resultat.gagne, tirs = Math.max(0, Math.floor(resultat.tirs) || 0);
    d.jours[jour] = { gagne, tirs };
    d.serie = d.dernier && numeroDuJour(jour) - numeroDuJour(d.dernier) === 1 ? d.serie + 1 : 1;
    d.dernier = jour;
    d.meilleureSerie = Math.max(d.meilleureSerie, d.serie);
    if (gagne && (!d.meilleur || tirs < d.meilleur)) d.meilleur = tirs;
    // On ne garde que les 60 derniers jours
    const jours = Object.keys(d.jours).sort();
    jours.slice(0, Math.max(0, jours.length - 60)).forEach((j) => delete d.jours[j]);
    return { compte: true, defi: d };
  }

  // Texte à partager (aucune information sur la position des navires)
  function texteDefi(r) {
    const [, m, j] = r.jour.split("-");
    const serie = r.serie > 1 ? ` · série de ${r.serie} jours 🔥` : "";
    return r.gagne
      ? `⚓ Escadre · Défi du ${j}/${m} : flotte ennemie coulée en ${r.tirs} tirs 🎯${serie}`
      : `⚓ Escadre · Défi du ${j}/${m} : ma flotte a été coulée… je prendrai ma revanche demain !${serie}`;
  }

  const api = {
    xpPartie, niveauDe, ajouterXp, RANGS,
    COULEURS, couleursDebloquees, couleurValide,
    jourDe, defiDuJour, hasardDe, enregistrerDefi, dejaJoue, texteDefi,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.Progression = api;
})(this);
