# Instructions pour Claude (Escadre)

Yoann est débutant : réponds en français, simplement, code complet d'abord puis explications.
Mémoire longue et décisions : coffre `RyoThs/MonCerveau` (fiche `02 - Projets/ESCADRE/Escadre.md`).

## Méthode TDD : priorité pour tout le code
Toute demande qui touche au code suit le TDD (détails : fiche `14 - TDD (tests d'abord)` du coffre MonCerveau).
1. 🔴 Écrire d'abord UN test pour UN comportement, le lancer, le voir échouer pour la bonne raison.
2. 🟢 Écrire le code le plus simple qui le fait passer, puis lancer TOUTE la suite.
3. 🔧 Ranger le code ; les tests restent verts.
- Un bug = d'abord un test qui le reproduit, puis la correction.
- Ne jamais modifier ni supprimer un test pour obtenir le vert (si un test semble faux : l'expliquer à Yoann et attendre son accord).
- Montrer à Yoann chaque cycle en une ligne et la preuve finale (commande + résultat).
- Exceptions : maquette jetable, pur style CSS (capture avant/après).

## Tests de ce projet
- Règles, discussion, ordinateur, trophées : `node tests/regles.test.js` (rapide, à lancer à chaque cycle). La logique pure va dans `js/regles.js`, `js/moteur.js`, `js/trophees.js`… pour être testable sans navigateur.
- Parties complètes dans un vrai navigateur : `node tests/e2e/escadre.e2e.js` (Playwright ; à lancer avant de proposer une fusion).
- GitHub lance les deux à chaque push sur `main` et ne publie que si tout est vert.

## Règles
- Code de l'appli : toujours une demande de fusion, et attendre l'accord de Yoann et les tests verts avant de fusionner.
- JavaScript sans framework : attention, deux fonctions du même nom s'écrasent sans erreur.
- Jamais de mot de passe ni de clé d'API dans le dépôt.

## Contrôle de cybersécurité avant chaque fusion (demandé par Yoann le 2026-11-29)
Aucune demande de fusion n'est envoyée ni fusionnée sans ce contrôle (skill `controle-securite` et fiches 35 à 37 du coffre MonCerveau) :
1. **Secrets** : aucun mot de passe, clé privée ou jeton dans le diff.
2. **Dépendances** : `npm audit --json` lu en entier → 0 critique, 0 importante ; nouveau paquet = origine vérifiée, version figée.
3. **Endroits dangereux** (`innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `document.write`) : rien de nouveau sans échappement.
4. **Données extérieures nouvelles** (saisie, fichier, lien, réseau, cloud) : validées, clés `__proto__` / `constructor` / `prototype` bloquées, **et un test d'attaque**.
5. **Accès** : règles de la base inchangées ou testées ; ne jamais croire un en-tête, une longueur ou une identité envoyés par le client.
6. **CSP** toujours présente et stricte ; un nouveau service internet doit y être ajouté.
7. **Tests** au vert : `node tests/regles.test.js` + `node tests/e2e/escadre.e2e.js`.
Écrire le résultat en une ligne dans la demande de fusion (« Contrôle sécurité : OK … »). Problème critique ou important = pas de fusion avant correction.
