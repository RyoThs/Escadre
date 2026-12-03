// Tests rapides : lance « node tests/regles.test.js »
const assert = require("assert");
const R = require("../js/regles.js");
const M = require("../js/moteur.js");
const D = require("../js/discussion.js");
const IA = require("../js/ia.js");
const TR = require("../js/trophees.js");
let ok = 0;
function test(nom, fn) { fn(); ok++; console.log("✔", nom); }
// Hasard reproductible : les tests donnent toujours le même résultat
function graine(n) { let x = n; return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); }

// ---------- Règles ----------
test("flotte : 5 navires dont 2 larges, 27 cases ; bonus frégate et vedette", () => {
  assert.deepStrictEqual(R.flotteDe({}).map((n) => n.id), ["pa", "cr", "sm", "ct", "to"]);
  assert.strictEqual(R.totalCases({}), 27);
  assert.strictEqual(R.totalCases({ bonus: 1 }), 30);
  assert.strictEqual(R.totalCases({ bonus: 2 }), 32);
  assert.deepStrictEqual([R.NAVIRES.pa.long, R.NAVIRES.pa.larg, R.NAVIRES.cr.larg, R.NAVIRES.sm.long], [5, 2, 2, 4]);
});
test("réglages : tailles 8 à 14, le mode Compétences impose 12 ou 14", () => {
  assert.strictEqual(R.normaliser({ taille: 8 }).taille, 8);
  assert.strictEqual(R.normaliser({ taille: 9 }).taille, 10);
  assert.strictEqual(R.normaliser({ taille: 8, competences: true }).taille, 12);
  assert.strictEqual(R.normaliser({ taille: 14, competences: true }).taille, 14);
  assert.strictEqual(R.normaliser({ bonus: 7 }).bonus, 2);
});
test("navire large : 10 cases, horizontal ou vertical", () => {
  const h = R.casesDe({ id: "pa", x: 0, y: 0, h: true });
  assert.strictEqual(h.length, 10);
  assert.ok(h.some((c) => c.x === 4 && c.y === 1));
  const v = R.casesDe({ id: "pa", x: 0, y: 0, h: false });
  assert.ok(v.some((c) => c.x === 1 && c.y === 4));
});
test("un navire ne dépasse pas de la grille (selon la taille de la carte)", () => {
  assert.ok(!R.placementValide([], { id: "pa", x: 6, y: 0, h: true }, { taille: 10 }).ok);
  assert.ok(R.placementValide([], { id: "pa", x: 5, y: 8, h: true }, { taille: 10 }).ok);
  assert.ok(!R.placementValide([], { id: "pa", x: 5, y: 9, h: true }, { taille: 10 }).ok, "la largeur compte aussi");
  assert.ok(R.placementValide([], { id: "pa", x: 9, y: 0, h: true }, { taille: 14 }).ok);
  assert.deepStrictEqual(R.recadrer({ id: "cr", x: 9, y: 9, h: true }, 10), { id: "cr", x: 6, y: 8, h: true });
});
test("chevauchement et option « navires collés »", () => {
  const a = [{ id: "pa", x: 0, y: 0, h: true }];
  assert.ok(!R.placementValide(a, { id: "to", x: 2, y: 1, h: true }).ok);
  assert.ok(R.placementValide(a, { id: "to", x: 0, y: 2, h: true }, { colles: true }).ok);
  assert.ok(!R.placementValide(a, { id: "to", x: 0, y: 2, h: true }, { colles: false }).ok);
  assert.ok(R.placementValide(a, { id: "to", x: 0, y: 3, h: true }, { colles: false }).ok);
});
test("placement aléatoire toujours valide (toutes les cartes, avec bonus)", () => {
  for (let i = 0; i < 240; i++) {
    const regles = { taille: R.TAILLES[i % 4], bonus: i % 3, colles: i % 2 === 0 };
    if (!R.reglesJouables(regles)) continue;
    assert.ok(R.flotteValide(R.placementAleatoire(regles, graine(i + 1)), regles), JSON.stringify(regles));
  }
});
test("nom des cases jusqu'à N14", () => {
  assert.strictEqual(R.nomCase(0, 0), "A1");
  assert.strictEqual(R.nomCase(13, 13), "N14");
});

// ---------- Moteur : tours, compétences, anti-triche ----------
// Une petite flotte connue pour tester les compétences
const REG = { taille: 12, competences: true };
const FLOTTE = [
  { id: "pa", x: 0, y: 0, h: true },  // A1-E2
  { id: "cr", x: 0, y: 4, h: true },  // A5-D6
  { id: "sm", x: 11, y: 0, h: false }, // L1-L4
  { id: "ct", x: 6, y: 9, h: true },  // G10-I10
  { id: "to", x: 10, y: 11, h: true }, // K12-L12
];
const action = (g, qui, type, p) => ({ g, qui, type, p: M.normaliserParams(type, p, 12), res: null });
function resoudre(journal, a, defense) {
  const e = M.etatDefense(FLOTTE, defense || [], journal, "invite", REG);
  a.res = e.resoudre(a, graine(1));
  journal.push(a);
  return a.res;
}
// L'invité joue « à l'eau » sur la grille de l'hôte (résultat inventé)
const coupInvite = (journal) => journal.push({ g: journal.length, qui: "invite", type: "tir", p: { x: 0, y: 0 }, res: { cases: [{ x: 0, y: 0, res: "eau" }] } });

test("tir : à l'eau, touché, coulé (navire large = 10 cases)", () => {
  const j = [];
  assert.strictEqual(resoudre(j, action(0, "hote", "tir", { x: 6, y: 6 })).cases[0].res, "eau");
  assert.strictEqual(resoudre(j, action(1, "hote", "tir", { x: 0, y: 0 })).cases[0].res, "touche");
  const e = M.etatDefense(FLOTTE, [], j, "invite", REG);
  let dernier;
  R.casesDe(FLOTTE[0]).slice(1).forEach((c) => (dernier = e.resoudre({ type: "tir", p: c })));
  assert.strictEqual(dernier.cases[0].res, "coule");
  assert.strictEqual(dernier.cases[0].navire, "pa");
});
test("à qui le tour : alternance, Éclair qui fait rejouer, mine qui fait perdre un tour", () => {
  const j = [];
  assert.strictEqual(M.quiJoue(j, "hote"), "hote");
  j.push({ g: 0, qui: "hote", type: "tir", res: { cases: [] } });
  assert.strictEqual(M.quiJoue(j, "hote"), "invite");
  j.push({ g: 1, qui: "invite", type: "eclair", res: { cases: [], rejoue: true } });
  assert.strictEqual(M.quiJoue(j, "hote"), "invite", "Éclair réussi : l'invité rejoue");
  j.push({ g: 2, qui: "invite", type: "tir", res: { cases: [], perdTour: true } });
  assert.strictEqual(M.quiJoue(j, "hote"), "hote");
  j.push({ g: 3, qui: "hote", type: "tir", res: { cases: [] } });
  assert.strictEqual(M.quiJoue(j, "hote"), "hote", "l'invité a marché sur une mine : il passe son tour");
  j.push({ g: 4, qui: "hote", type: "tir", res: null });
  assert.strictEqual(M.quiJoue(j, "hote"), null, "réponse en attente : personne ne joue");
});
test("compétences gagnées : 2 tirs à l'eau d'affilée, 2 en réserve au maximum", () => {
  const j = [];
  const eau = (qui) => j.push({ g: j.length, qui, type: "tir", res: { cases: [{ x: 0, y: 0, res: "eau" }] } });
  eau("hote"); eau("invite");
  assert.strictEqual(M.stock(j, "hote").dispo, 0);
  eau("hote");
  assert.strictEqual(M.stock(j, "hote").dispo, 1);
  j.push({ g: j.length, qui: "hote", type: "tir", res: { cases: [{ x: 1, y: 0, res: "touche" }] } });
  eau("hote");
  assert.strictEqual(M.stock(j, "hote").dispo, 1, "un touché remet la série à zéro");
  eau("hote"); eau("hote"); eau("hote"); eau("hote"); eau("hote");
  assert.strictEqual(M.stock(j, "hote").dispo, 2, "jamais plus de 2 en réserve");
});
test("une compétence n'est acceptée que si on l'a gagnée, et seulement en mode Compétences", () => {
  const j = [];
  assert.strictEqual(M.actionValide(j, REG, "hote", { g: 0, qui: "hote", type: "sonar", p: { x: 3, y: 3 } }), null);
  assert.ok(M.actionValide(j, REG, "hote", { g: 0, qui: "hote", type: "tir", p: { x: 3, y: 3 } }));
  assert.strictEqual(M.actionValide(j, REG, "hote", { g: 0, qui: "invite", type: "tir", p: { x: 3, y: 3 } }), null, "pas son tour");
  assert.strictEqual(M.actionValide(j, REG, "hote", { g: 0, qui: "hote", type: "tir", p: { x: 12, y: 3 } }), null, "hors de la carte");
  const jeuSans = [{ g: 0, qui: "hote", type: "tir", res: { cases: [{ x: 0, y: 0, res: "eau" }] } }, { g: 1, qui: "invite", type: "tir", res: { cases: [{ x: 0, y: 0, res: "eau" }] } }, { g: 2, qui: "hote", type: "tir", res: { cases: [{ x: 0, y: 1, res: "eau" }] } }, { g: 3, qui: "invite", type: "tir", res: { cases: [{ x: 0, y: 0, res: "eau" }] } }];
  assert.ok(M.actionValide(jeuSans, REG, "hote", { g: 4, qui: "hote", type: "sonar", p: { x: 3, y: 3 } }));
  assert.strictEqual(M.actionValide(jeuSans, { taille: 12 }, "hote", { g: 4, qui: "hote", type: "sonar", p: { x: 3, y: 3 } }), null, "mode normal : pas de compétence");
});
test("sonar, radar et grenadage comptent les cases de navire intactes", () => {
  const e = M.EtatDefense(FLOTTE, REG);
  assert.strictEqual(e.resoudre(action(0, "hote", "sonar", { x: 1, y: 1 })).info.n, 6);  // A1-C3 : 6 cases du porte-avions
  assert.strictEqual(e.resoudre(action(0, "hote", "radar", { axe: "colonne", index: 11 })).info.n, 5); // sous-marin 4 + torpilleur 1
  const g = e.resoudre(action(0, "hote", "grenadage", { x: 1, y: 2 }));
  assert.strictEqual(g.cases[0].res, "eau");
  assert.strictEqual(g.info.n, 3, "B3 est entouré de 3 cases du porte-avions");
});
test("salve, raid et bombardement frappent plusieurs cases", () => {
  const e = M.EtatDefense(FLOTTE, REG);
  assert.deepStrictEqual(e.resoudre(action(0, "hote", "salve", { cases: [{ x: 0, y: 0 }, { x: 6, y: 6 }] })).cases.map((c) => c.res), ["touche", "eau"]);
  assert.deepStrictEqual(e.resoudre(action(0, "hote", "raid", { x: 11, y: 1, h: false })).cases.map((c) => c.y), [1, 2, 3]);
  const b = e.resoudre(action(0, "hote", "bombardement", { x: 11, y: 11 }));
  assert.strictEqual(b.cases.length, 4, "recadré dans la carte");
  assert.strictEqual(b.cases.filter((c) => c.res === "touche" || c.res === "coule").length, 2);
});
test("torpille : file jusqu'au premier navire intact", () => {
  const e = M.EtatDefense(FLOTTE, REG);
  const t = e.resoudre(action(0, "hote", "torpille", { axe: "ligne", index: 9, sens: 1 }));
  assert.deepStrictEqual(t.cases.map((c) => c.res), ["eau", "eau", "eau", "eau", "eau", "eau", "touche"]);
  const t2 = e.resoudre(action(1, "hote", "torpille", { axe: "ligne", index: 9, sens: 1 }));
  assert.strictEqual(t2.cases[t2.cases.length - 1].x, 7, "passe au-dessus de la case déjà touchée");
});
test("Éclair fait rejouer, périscope montre une vraie case de navire", () => {
  const e = M.EtatDefense(FLOTTE, REG);
  assert.ok(e.resoudre(action(0, "hote", "eclair", { x: 0, y: 0 })).rejoue);
  assert.ok(!e.resoudre(action(0, "hote", "eclair", { x: 6, y: 6 })).rejoue);
  const p = e.resoudre(action(0, "hote", "periscope", {}), graine(5));
  assert.ok(e.intacte(p.info.x, p.info.y));
});
test("bouclier et mine : posés en secret, puis déclenchés", () => {
  const j = [];
  coupInvite(j); // g0 : l'invité (défenseur ici = invité) … on simule l'ordre
  j.length = 0;
  const defense = [{ type: "bouclier", x: 0, y: 4, g: 0 }, { type: "mine", x: 6, y: 6, g: 1 }];
  j.push({ g: 0, qui: "invite", type: "bouclier", p: {}, res: { cases: [] } });
  j.push({ g: 1, qui: "invite", type: "mine", p: {}, res: { cases: [] } });
  const r1 = resoudre(j, action(2, "hote", "tir", { x: 0, y: 4 }), defense);
  assert.strictEqual(r1.cases[0].res, "bouclier");
  const r2 = resoudre(j, action(3, "hote", "tir", { x: 0, y: 4 }), defense);
  assert.strictEqual(r2.cases[0].res, "touche", "le bouclier ne sert qu'une fois");
  const r3 = resoudre(j, action(4, "hote", "tir", { x: 6, y: 6 }), defense);
  assert.ok(r3.cases[0].mine && r3.perdTour);
  assert.ok(M.verifierDefense(FLOTTE, defense, j, "invite", REG).ok);
  assert.ok(!M.verifierDefense(FLOTTE, [defense[1]], j, "invite", REG).ok, "bouclier caché à la fin : triche détectée");
  const e = M.etatDefense(FLOTTE, defense, j, "invite", REG);
  assert.ok(!e.defensePossible("mine", 0, 0), "pas de mine sous un navire");
  assert.ok(!e.defensePossible("bouclier", 6, 0), "pas de bouclier sur l'eau");
});
test("anti-triche : une réponse fausse est détectée", () => {
  const j = [];
  resoudre(j, action(0, "hote", "tir", { x: 0, y: 0 }));
  coupInvite(j);
  resoudre(j, action(2, "hote", "sonar", { x: 5, y: 5 }));
  assert.ok(M.verifierDefense(FLOTTE, [], j, "invite", REG).ok);
  j[2].res.info.n = 3;
  assert.ok(!M.verifierDefense(FLOTTE, [], j, "invite", REG).ok);
});
test("réponse abîmée venue du réseau : refusée sans planter", () => {
  assert.strictEqual(M.nettoyerRes(null, 12), null);
  assert.strictEqual(M.nettoyerRes({ cases: [{ x: 40, y: 0, res: "eau" }] }, 12), null);
  assert.strictEqual(M.nettoyerRes({ cases: [{ x: 1, y: 0, res: "boum" }] }, 12), null);
  assert.deepStrictEqual(M.nettoyerRes({ cases: [{ x: 1, y: 0, res: "eau", pirate: 1 }], info: { n: 2 } }, 12).cases, [{ x: 1, y: 0, res: "eau" }]);
});
test("tirage des compétences : 3 différentes, sans celles des navires coulés", () => {
  const liste = M.reserve({ bonus: 2 }, ["sm"]);
  assert.ok(!liste.includes("periscope") && liste.includes("radar") && liste.includes("mine") && liste.includes("sonar"));
  const t = M.tirage(liste, 3, graine(2));
  assert.strictEqual(new Set(t).size, 3);
});

// ---------- Ordinateur ----------
/* Partie complète ordinateur contre ordinateur, avec le vrai moteur : chaque
   camp résout les actions de l'autre sur sa flotte, avec compétences. */
function partieOrdis(niveaux, regles, rnd) {
  const r = R.normaliser(regles);
  const camp = {
    hote: { navires: R.placementAleatoire(r, rnd), defense: [], main: [], vues: 0, niveau: niveaux[0] },
    invite: { navires: R.placementAleatoire(r, rnd), defense: [], main: [], vues: 0, niveau: niveaux[1] },
  };
  const journal = [];
  for (let tour = 0; tour < 1000; tour++) {
    const qui = M.quiJoue(journal, "hote"), lui = M.autre(qui), c = camp[qui];
    if (r.competences) {
      const s = M.stock(journal, qui);
      while (c.vues < s.gagnees) { c.vues++; c.main.push(IA.choisirCompetence(M.tirage(M.reserve(r, []), 3, rnd), c.niveau, rnd)); }
    }
    let type = "tir", p = null;
    if (r.competences && c.main.length && M.stock(journal, qui).dispo > 0) {
      type = c.main.shift();
      if (type === "bouclier" || type === "mine") {
        const e = M.etatDefense(c.navires, c.defense, journal, qui, r);
        const libres = [];
        for (let y = 0; y < r.taille; y++) for (let x = 0; x < r.taille; x++) if (e.defensePossible(type, x, y)) libres.push({ x, y });
        if (libres.length) c.defense.push({ type, g: journal.length, ...libres[Math.floor(rnd() * libres.length)] });
        else type = "tir";
      }
      if (type !== "tir") p = M.normaliserParams(type, IA.preparerAction(type, c.niveau, journal, qui, r, rnd, true), r.taille);
      if (!p) type = "tir";
    }
    if (type === "tir") p = M.normaliserParams("tir", IA.preparerAction("tir", c.niveau, journal, qui, r, rnd), r.taille);
    const a = M.actionValide(journal, r, "hote", { g: journal.length, qui, type, p });
    assert.ok(a, "action refusée : " + type + " " + JSON.stringify(p));
    a.res = M.etatDefense(camp[lui].navires, camp[lui].defense, journal, lui, r).resoudre(a, rnd);
    journal.push(a);
    if (a.res.fin) {
      // l'anti-triche des deux côtés doit être d'accord
      assert.ok(M.verifierDefense(camp.hote.navires, camp.hote.defense, journal, "hote", r).ok);
      assert.ok(M.verifierDefense(camp.invite.navires, camp.invite.defense, journal, "invite", r).ok);
      return { gagnant: qui, actions: journal.filter((x) => x.qui === qui).length, competences: journal.filter((x) => x.type !== "tir").length };
    }
  }
  throw new Error("partie non terminée");
}
test("ordinateur : parties complètes sur toutes les cartes, avec et sans compétences", () => {
  for (let i = 0; i < 24; i++) {
    const regles = { taille: R.TAILLES[i % 4], bonus: i % 3, competences: i % 2 === 1, colles: true };
    partieOrdis(["moyen", "difficile"], regles, graine(i + 7));
  }
});
test("ordinateur : le difficile est le plus fort, et il utilise ses compétences", () => {
  const victoires = { facile: 0, moyen: 0, difficile: 0 };
  let competences = 0;
  for (let i = 0; i < 20; i++) {
    const g1 = partieOrdis(["difficile", "facile"], { taille: 12, competences: true }, graine(100 + i));
    victoires[g1.gagnant === "hote" ? "difficile" : "facile"]++;
    competences += g1.competences;
    const g2 = partieOrdis(["moyen", "facile"], { taille: 10 }, graine(200 + i));
    if (g2.gagnant === "hote") victoires.moyen++;
  }
  console.log("   difficile bat facile :", victoires.difficile, "/ 20 · moyen bat facile :", victoires.moyen, "/ 20 · compétences utilisées :", competences);
  assert.ok(victoires.difficile >= 15);
  assert.ok(victoires.moyen >= 12);
  assert.ok(competences > 20);
});
test("ordinateur : après un touché, il achève le navire", () => {
  const k = new Array(100).fill(null);
  k[44] = "touche";
  for (const niveau of ["moyen", "difficile"]) {
    const c = IA.choisirTir(niveau, k, R.flotteDe({}), { taille: 10 }, graine(3));
    assert.strictEqual(Math.abs(c.x - 4) + Math.abs(c.y - 4), 1, niveau + " vise une case voisine");
  }
});

// ---------- Discussion ----------
test("discussion : messages numérotés, doublons ignorés, ordre respecté", () => {
  const moi = D.initialiser({}), ami = D.initialiser({});
  const m0 = D.ecrire(moi, "  Salut   capitaine ! ");
  const m1 = D.ecrire(moi, "Prêt ?");
  assert.strictEqual(m0.texte, "Salut capitaine !");
  assert.strictEqual(D.ecrire(moi, "   "), null, "message vide refusé");
  assert.strictEqual(D.recevoir(ami, m1), null, "message 1 avant le 0 : refusé");
  assert.ok(D.recevoir(ami, m0));
  assert.strictEqual(D.recevoir(ami, m0), null, "doublon ignoré");
  assert.ok(D.recevoir(ami, m1));
});
test("discussion : les messages perdus sont renvoyés", () => {
  const moi = D.initialiser({}), ami = D.initialiser({});
  const envois = ["a", "b", "c"].map((t) => D.ecrire(moi, t));
  D.recevoir(ami, envois[0]);
  const renvoi = D.aRenvoyer(moi, ami.chatRecus);
  assert.deepStrictEqual(renvoi.map((m) => m.texte), ["b", "c"]);
  renvoi.forEach((m) => D.recevoir(ami, m));
  assert.deepStrictEqual(D.aRenvoyer(moi, ami.chatRecus), []);
});

// ---------- Scores et trophées ----------
test("trophées : score face à face et premiers trophées", () => {
  const p = TR.initialiser({ victoires: 0, defaites: 0 });
  const g = TR.enregistrerPartie(p, { gagne: true, tirs: 40, reussis: 27, mesCoules: 0, nbNavires: 5, totalCases: 27, idAdverse: "ami1", nomAdverse: "Léa" }, 1);
  assert.deepStrictEqual(g.sort(), ["eclair", "elite", "intouchable", "premiere"]);
  TR.enregistrerPartie(p, { gagne: false, tirs: 60, reussis: 12, mesCoules: 5, nbNavires: 5, totalCases: 27, idAdverse: "ami1" }, 2);
  assert.deepStrictEqual(TR.score(p, "ami1"), { v: 1, d: 1 });
});
test("trophées : sur le fil (selon le nombre de navires), amiral, fidèle, beau joueur", () => {
  const p = TR.initialiser({});
  TR.enregistrerPartie(p, { gagne: true, tirs: 99, reussis: 30, mesCoules: 6, nbNavires: 7, totalCases: 32, idAdverse: "a" });
  assert.ok(p.trophees.fil);
  TR.enregistrerPartie(p, { gagne: true, tirs: 99, reussis: 27, mesCoules: 2, nbNavires: 5, totalCases: 27, idAdverse: "ordinateur-difficile", solo: true, niveau: "difficile" });
  assert.ok(p.trophees.amiral);
  for (let i = 0; i < 4; i++) TR.enregistrerPartie(p, { gagne: false, tirs: 70, reussis: 10, mesCoules: 5, nbNavires: 5, totalCases: 27, idAdverse: "a" });
  assert.ok(p.trophees.fidele);
  assert.deepStrictEqual(TR.beauJoueur(p), ["beau"]);
});

// ---------- Sécurité (audit du 2026-11-29) ----------
test("sécurité : la page n'accepte que son propre code (règle CSP stricte)", () => {
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, "il manque la balise CSP dans index.html");
  const csp = m[1];
  for (const regle of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"])
    assert.ok(csp.includes(regle), "règle manquante : " + regle);
  assert.ok(!/script-src[^;]*'unsafe-(inline|eval)'/.test(csp), "le code en ligne ou eval ne doit jamais être autorisé");
  const connect = (csp.match(/connect-src ([^;]+)/) || [])[1] || "";
  assert.deepStrictEqual(connect.trim().split(/\s+/).sort(), ["'self'", "https://0.peerjs.com", "wss://0.peerjs.com"].sort(), "connexions limitées au serveur de mise en relation PeerJS");
});
// ---------- Progression : niveau de capitaine, couleurs de flotte, défi du jour (v2.1) ----------
const PG = require("../js/progression.js");
test("expérience : une partie rapporte des points, une victoire et la difficulté en rapportent plus", () => {
  const perdu = PG.xpPartie({ gagne: false });
  const gagne = PG.xpPartie({ gagne: true });
  const amiral = PG.xpPartie({ gagne: true, solo: true, niveau: "difficile" });
  const defi = PG.xpPartie({ gagne: true, defi: true });
  assert.ok(perdu > 0, "même une défaite rapporte un peu");
  assert.ok(gagne > perdu && amiral > gagne && defi > gagne);
});
test("niveau de capitaine : seuils croissants, rang et progression vers le niveau suivant", () => {
  assert.deepStrictEqual([PG.niveauDe(0).niveau, PG.niveauDe(49).niveau, PG.niveauDe(50).niveau, PG.niveauDe(150).niveau], [1, 1, 2, 3]);
  assert.strictEqual(PG.niveauDe(0).rang, "Mousse");
  const n = PG.niveauDe(100);
  assert.strictEqual(n.niveau, 2);
  assert.ok(n.progres > 0 && n.progres < 1, "barre de progression entre 0 et 1");
  assert.strictEqual(n.reste, 50, "50 points avant le niveau 3");
  assert.strictEqual(PG.niveauDe(-5).niveau, 1, "valeur absurde : niveau 1");
  assert.strictEqual(PG.niveauDe("abc").niveau, 1);
});
test("gagner de l'expérience : signale le passage de niveau et les couleurs débloquées", () => {
  const profil = { xp: 40 };
  const r = PG.ajouterXp(profil, 30);
  assert.strictEqual(profil.xp, 70);
  assert.strictEqual(r.niveauAvant, 1);
  assert.strictEqual(r.niveauApres, 2);
  assert.deepStrictEqual(r.couleurs, ["acier"]);
  assert.deepStrictEqual(PG.ajouterXp({}, 5).couleurs, [], "profil neuf sans xp : accepté");
});
test("couleurs de flotte : la marine est offerte, les autres se débloquent avec le niveau", () => {
  assert.deepStrictEqual(PG.couleursDebloquees(1).map((c) => c.id), ["marine"]);
  assert.ok(PG.couleursDebloquees(99).length === PG.COULEURS.length);
  assert.strictEqual(PG.couleurValide("emeraude", 1), "marine", "couleur pas encore gagnée → marine");
  assert.strictEqual(PG.couleurValide("__proto__", 99), "marine", "nom inconnu (ou piégé) → marine");
  assert.strictEqual(PG.couleurValide("acier", 2), "acier");
});
test("défi du jour : même carte et même flotte ennemie pour tout le monde le même jour", () => {
  const a = PG.defiDuJour(new Date(2026, 10, 30, 8)), b = PG.defiDuJour(new Date(2026, 10, 30, 22));
  assert.strictEqual(a.jour, "2026-11-30");
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(R.placementAleatoire(a.regles, PG.hasardDe(a.graine)), R.placementAleatoire(b.regles, PG.hasardDe(b.graine)));
  const c = PG.defiDuJour(new Date(2026, 11, 1));
  assert.notStrictEqual(a.graine, c.graine, "le lendemain, un autre défi");
  assert.ok(R.flotteValide(R.placementAleatoire(c.regles, PG.hasardDe(c.graine)), c.regles));
  // Sur une semaine, les réglages varient (taille et mode)
  const semaine = [0, 1, 2, 3, 4, 5, 6].map((i) => PG.defiDuJour(new Date(2026, 11, 1 + i)).regles);
  assert.ok(new Set(semaine.map((r) => r.taille)).size >= 2 && semaine.some((r) => r.competences) && semaine.some((r) => !r.competences));
});
test("défi du jour : un seul essai compté par jour, série de jours d'affilée, meilleur score", () => {
  const profil = {};
  assert.ok(PG.enregistrerDefi(profil, "2026-11-28", { gagne: true, tirs: 40 }).compte);
  assert.ok(!PG.enregistrerDefi(profil, "2026-11-28", { gagne: true, tirs: 20 }).compte, "deuxième essai du jour : pas compté");
  assert.strictEqual(profil.defi.meilleur, 40);
  PG.enregistrerDefi(profil, "2026-11-29", { gagne: false, tirs: 60 });
  assert.strictEqual(profil.defi.serie, 2, "jouer (même perdre) garde la série");
  assert.strictEqual(profil.defi.meilleur, 40, "une défaite ne compte pas comme score");
  PG.enregistrerDefi(profil, "2026-11-30", { gagne: true, tirs: 33 });
  assert.deepStrictEqual([profil.defi.serie, profil.defi.meilleureSerie, profil.defi.meilleur], [3, 3, 33]);
  PG.enregistrerDefi(profil, "2026-12-03", { gagne: true, tirs: 50 });
  assert.strictEqual(profil.defi.serie, 1, "un jour manqué : la série repart à 1");
  assert.strictEqual(PG.dejaJoue(profil, "2026-12-03"), true);
  assert.strictEqual(PG.dejaJoue(profil, "2026-12-04"), false);
  // Mémoire limitée : 60 jours maximum
  for (let i = 0; i < 80; i++) PG.enregistrerDefi(profil, PG.jourDe(new Date(2027, 0, 1 + i)), { gagne: true, tirs: 30 });
  assert.ok(Object.keys(profil.defi.jours).length <= 60);
});
test("défi du jour : texte à partager, sans rien révéler de la flotte", () => {
  const t = PG.texteDefi({ jour: "2026-11-30", gagne: true, tirs: 33, serie: 3 });
  assert.ok(t.includes("30/11") && t.includes("33") && t.includes("3"));
  assert.ok(PG.texteDefi({ jour: "2026-11-30", gagne: false, tirs: 70, serie: 1 }).includes("coulé"));
});
test("bouclier inutilisable : plus aucune case intacte sans bouclier → compétence impossible (bug du 2026-12-01)", () => {
  const regles = { taille: 10 };
  const navires = R.placementAleatoire(regles, graine(7));
  const cases = navires.flatMap((n) => R.casesDe(n));
  const derniere = cases.pop();
  // L'ami (invité) a touché toutes mes cases sauf une
  const journal = cases.map((c, i) => ({ g: i + 1, qui: "invite", type: "tir", p: { x: c.x, y: c.y }, res: { cases: [] } }));
  assert.strictEqual(M.defenseUtilisable("bouclier", navires, [], journal, "hote", regles), true, "une case intacte : bouclier possible");
  // Je protège ma dernière case intacte
  const g = journal.length + 1;
  journal.push({ g, qui: "hote", type: "bouclier", p: {}, res: { cases: [] } });
  const defense = [{ type: "bouclier", x: derniere.x, y: derniere.y, g }];
  assert.strictEqual(M.defenseUtilisable("bouclier", navires, defense, journal, "hote", regles), false, "toutes protégées : bouclier impossible");
  assert.strictEqual(M.defenseUtilisable("mine", navires, defense, journal, "hote", regles), true, "il reste des cases vides : mine possible");
  assert.strictEqual(M.defenseUtilisable("sonar", navires, defense, journal, "hote", regles), true, "les autres compétences ne sont pas concernées");
});
test("défi du jour : l'ordinateur place la flotte du jour (la même pour tous)", () => {
  const defi = PG.defiDuJour(new Date(2026, 10, 30));
  let memo = null;
  const ordi = IA.Ordinateur({ niveau: "moyen", rapide: true, graine: defi.graine, lire: () => null, ecrire: (e) => (memo = e), envoyer: () => {} });
  ordi.recevoir({ t: "bienvenue", partieId: "defi1", premier: "hote", regles: defi.regles });
  ordi.arreter();
  assert.deepStrictEqual(memo.navires, R.placementAleatoire(defi.regles, PG.hasardDe(defi.graine)));
});
test("attaque : un code d'invitation venu d'un lien est nettoyé (lettres et chiffres, 5 maximum)", () => {
  assert.strictEqual(R.nettoyerCode("ab12c"), "AB12C");
  assert.strictEqual(R.nettoyerCode("<script>alert(1)</script>"), "SCRIP");
  assert.strictEqual(R.nettoyerCode("__proto__"), "PROTO");
  assert.strictEqual(R.nettoyerCode(null), "");
  assert.strictEqual(R.nettoyerCode({ toString: () => "PIEGE" }), "", "seul un texte est accepté");
  assert.strictEqual(R.nettoyerCode("A".repeat(10000)).length, 5);
});
// ---------- Service worker : ne jamais effacer la mémoire des autres applis ----------
// Toutes les applis de ryoths.github.io partagent le même espace de caches (bug trouvé le 2026-11-30).
const testSW = (async () => {
  const nom = "service worker : à l'activation, ne supprime que les caches d'Escadre (jamais ceux des autres applis)";
  const fs = require("fs"), vm = require("vm");
  const caches = new Set(["escadre-ancienne", "workbox-precache-v2-https://ryoths.github.io/Listo/", "fluxe-suivi-v58", "seogi-quest-v0.5.0"]);
  const ecouteurs = {}, attentes = [];
  const self = { addEventListener: (t, f) => (ecouteurs[t] = f), skipWaiting() {}, clients: { claim() {} } };
  const fauxCaches = { keys: async () => [...caches], delete: async (c) => caches.delete(c), open: async () => ({ addAll: async () => {} }), match: async () => undefined };
  vm.runInNewContext(fs.readFileSync(__dirname + "/../sw.js", "utf8"), { self, caches: fauxCaches, location: { origin: "https://ryoths.github.io" }, URL, fetch: async () => ({}) });
  ecouteurs.activate({ waitUntil: (p) => attentes.push(p) });
  await Promise.all(attentes);
  assert.ok(!caches.has("escadre-ancienne"), "l'ancien cache d'Escadre doit être supprimé");
  for (const autre of ["workbox-precache-v2-https://ryoths.github.io/Listo/", "fluxe-suivi-v58", "seogi-quest-v0.5.0"])
    assert.ok(caches.has(autre), `le cache d'une autre appli a été effacé : ${autre}`);
  ok++; console.log("✔", nom);
})();

// Installation : chaque fichier téléchargé à neuf (bug trouvé sur Seogi Quest le 2026-12-01 : GitHub Pages
// fait garder les fichiers 10 minutes au navigateur, et la nouvelle version devenait un mélange d'ancien et de nouveau).
const testInstallation = (async () => {
  const nom = "service worker : à l'installation, chaque fichier est téléchargé à neuf (jamais depuis la mémoire courte du navigateur)";
  const fs = require("fs"), vm = require("vm");
  const demandes = [], ecouteurs = {}, attentes = [];
  const self = { addEventListener: (t, f) => (ecouteurs[t] = f), skipWaiting() {}, clients: { claim() {} } };
  const fauxCaches = { keys: async () => [], delete: async () => true, open: async () => ({ addAll: async (l) => { demandes.push(...l); } }), match: async () => undefined };
  // dans le téléphone, une adresse « ./ » se lit à partir de celle du service worker
  const RequestTel = class extends Request { constructor(u, o) { super(new URL(u, "https://ryoths.github.io/Escadre/sw.js"), o); } };
  vm.runInNewContext(fs.readFileSync(__dirname + "/../sw.js", "utf8"), { self, caches: fauxCaches, location: { origin: "https://ryoths.github.io" }, URL, Request: RequestTel, fetch: async () => ({}) });
  ecouteurs.install({ waitUntil: (p) => attentes.push(p) });
  await Promise.all(attentes);
  assert.ok(demandes.length >= 15, demandes.length + " fichiers demandés");
  for (const d of demandes) assert.strictEqual(typeof d === "string" ? "texte (mémoire courte possible)" : d.cache, "reload", String(d.url || d));
  ok++; console.log("✔", nom);
})();

Promise.all([testSW, testInstallation]).then(() => console.log(`\n${ok} tests réussis`), (e) => { console.error("✘ service worker :", e.message); process.exitCode = 1; });
