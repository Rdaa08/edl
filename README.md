# EDL Together : étude et révision du Coran, en groupe

EDL Together est une web app qui te dit chaque jour quoi étudier et quoi réviser dans le Coran, page par page (mushaf de Médine, 604 pages). Elle part de ton niveau, de tes objectifs et du temps que tu as, puis elle s'adapte à tes bilans : une page mal maîtrisée revient le lendemain, et une séance ratée ne double pas le travail du jour suivant.

- S'installe sur iPhone, Android et ordinateur (ajout à l'écran d'accueil), et marche hors ligne.
- Mêmes données sur tous tes appareils.
- Envoie un rappel de séance et un rappel de bilan chaque jour, aux heures que tu choisis.
- Faite pour un groupe d'amis : chacun a son compte, son programme et ses rappels, et voit où en sont les autres.
- Le capitaine du groupe crée les comptes, voit le détail de chacun, peut relancer un membre ou écrire à tout le groupe, et affiche un tableau de bilan chaque semaine.
- Le groupe est prévenu des belles séries, des sourates terminées, des semaines sans page difficile, et quand quelqu'un manque 3 séances de suite.

Une installation sert un groupe. Pour un autre groupe, son capitaine installe sa propre copie (voir plus bas) : c'est gratuit.

## Installer EDL Together (environ 10 minutes, sans coder)

C'est le capitaine du groupe qui installe l'app. Les membres reçoivent ensuite leurs identifiants.

Il te faut un compte [GitHub](https://github.com) et un compte [Vercel](https://vercel.com) (offre gratuite « Hobby »). Connecte-toi d'abord à Vercel avec ton compte GitHub.

### 1. Créer ta copie en un clic

[![Déployer sur Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FRdaa08%2Fedl&project-name=edl&repository-name=edl&env=EDL_PASSWORD&envDescription=Code%20d%27installation%2C%20demand%C3%A9%20une%20fois%20pour%20cr%C3%A9er%20le%20compte%20du%20capitaine&products=%5B%7B%22type%22%3A%22integration%22%2C%22protocol%22%3A%22storage%22%2C%22productSlug%22%3A%22neon%22%2C%22integrationSlug%22%3A%22neon%22%7D%5D)

Ce bouton fait trois choses : il copie le code sur ton GitHub, crée ton projet sur Vercel et propose d'ajouter la base de données gratuite Neon.

1. Clique sur le bouton, puis choisis où créer ta copie sur GitHub.
2. Si Vercel propose **Neon**, accepte : c'est la base de données (offre gratuite). Sinon, fais l'étape 2 ci-dessous.
3. Dans `EDL_PASSWORD`, choisis un **code d'installation**. Il sert une seule fois, pour créer ton compte de capitaine : personne d'autre ne pourra prendre ta place.
4. Clique sur **Deploy**. Le premier déploiement prend environ 1 minute.

### 2. Vérifier la base de données

Dans ton projet Vercel, ouvre l'onglet **Storage**. Si aucune base n'est reliée :

1. Clique sur **Create Database**, choisis **Neon** (Postgres), offre gratuite, région Europe si tu y vis.
2. Relie-la à ton projet. Vercel ajoute tout seul les variables de connexion.
3. Dans l'onglet **Deployments**, ouvre le dernier déploiement, puis menu **⋯ → Redeploy**.

Les tables sont créées automatiquement au premier lancement.

### 3. Mettre à jour plus tard

Ta copie est indépendante : tes données restent chez toi, mais elle ne reçoit pas toute seule les améliorations faites sur ce dépôt. Pour les récupérer, il faut recopier les fichiers modifiés dans ta copie sur GitHub ; Vercel remet alors l'app en ligne tout seul.

### 4. Premier lancement

1. Ouvre l'adresse de ton app (du type `https://edl-xxx.vercel.app`).
2. Crée le groupe : code d'installation, nom du groupe, ton prénom, ton identifiant et ton mot de passe.
3. Suis les 6 étapes de ton programme : niveau par sourate, objectifs, semaine type, rythme, rappels, vérification.
4. Dans l'onglet **Groupe → Membres**, crée le compte de chaque ami. L'app affiche un mot de passe provisoire : envoie-le avec l'adresse de l'app (bouton « Copier le message à envoyer »). Ton ami choisira son propre mot de passe à sa première connexion, puis réglera son programme.

Si tu utilisais déjà la version à une personne d'EDL, tes données et tes appareils abonnés passent automatiquement à ton compte de capitaine.

### 5. Installer l'app sur l'iPhone

1. Ouvre l'adresse dans **Safari**.
2. Touche le bouton **Partager**, puis **Sur l'écran d'accueil**.
3. Ouvre EDL Together depuis sa nouvelle icône et connecte-toi.
4. Va dans **Réglages → Activer les rappels sur cet appareil**, accepte, puis touche **Tester**.

Sur iPhone, les notifications ne marchent que depuis l'icône de l'écran d'accueil (iOS 16.4 ou plus récent). Sur Android et sur ordinateur, il suffit d'activer les rappels dans Réglages.

### 6. Faire partir les rappels à l'heure

L'offre gratuite de Vercel ne lance ses tâches programmées qu'une fois par jour. On utilise donc un planificateur gratuit qui appelle l'app toutes les 15 minutes.

1. Avec ton compte de capitaine, va dans **Réglages → Afficher l'adresse du planificateur** et copie l'adresse.
2. Crée un compte gratuit sur [cron-job.org](https://cron-job.org).
3. Clique sur **Create cronjob**, colle l'adresse, choisis **Every 15 minutes**, puis enregistre.

Garde cette adresse pour toi : elle contient une clé secrète. Un seul planificateur suffit pour tout le groupe.

## Ce que chacun voit

| | Membre | Capitaine |
| --- | --- | --- |
| Son propre programme | tout | tout |
| Les autres membres | un résumé : à jour ou en retard, série, séances de la semaine, avancement des objectifs | le détail : pages, notes, dernières séances, date de fin prévue |
| Bilan de la semaine | non | oui, avec un mode plein écran à montrer pendant la discussion |
| Comptes | changer son mot de passe | créer un compte, redonner un mot de passe provisoire, supprimer un compte |

## Comment le plan est construit

| Type de séance | Ce qu'elle contient |
| --- | --- |
| Étude | Les pages suivantes de ton objectif prioritaire, au rythme réglé (par exemple 1 page par heure). Une page déjà bien connue compte pour une demi-page. |
| Révision | D'abord les pages étudiées récemment qui sont dues, puis l'entretien des pages solides, en reprenant le tour là où il s'est arrêté. |
| Mixte | Moitié étude, moitié révision. |

Une page étudiée revient à J+1, J+3, J+7, J+14, puis J+30. Notée **bien**, elle avance d'un cran ; **moyen**, elle garde le même intervalle ; **faible**, elle repart à J+1. Après 5 révisions réussies, elle passe en entretien.

Une nouvelle journée commence à 4 h : un bilan fait à minuit et demi compte pour la veille.

## Pour les développeurs

```bash
npm install
npm run dev        # http://localhost:3000 ; sans DATABASE_URL, les données vont dans .data/ (code d'installation libre en local)
npm test           # tests du moteur de planification
npm run gen:quran  # régénère lib/quran-data.ts depuis le paquet quran-meta
```

- `lib/planner.ts` : moteur de planification (fonctions pures, testées dans `tests/`).
- `lib/notify.ts` : quelles notifications personnelles envoyer et quand.
- `lib/group.ts` : résumé de chaque membre, tableau du bilan et nouvelles du groupe (fonctions pures, testées).
- `lib/auth.ts` : comptes (mots de passe hachés avec scrypt) et sessions.
- `app/api/*` : comptes, état de chaque membre, groupe, bilan, relances, abonnements aux notifications, planificateur.
- `components/*` : écrans.
- Les clés des notifications (VAPID) et la clé du planificateur sont générées au premier usage et gardées en base. On peut les imposer avec les variables `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` et `EDL_SECRET` (signature des sessions).

Données du mushaf : paquet [quran-meta](https://www.npmjs.com/package/quran-meta) (mushaf de Médine, riwaya Hafs).
