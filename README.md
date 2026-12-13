# EDL : suivi d'étude et de révision du Coran

EDL est une web app qui te dit chaque jour quoi étudier et quoi réviser dans le Coran, page par page (mushaf de Médine, 604 pages). Elle part de ton niveau, de tes objectifs et du temps que tu as, puis elle s'adapte à tes bilans : une page mal maîtrisée revient le lendemain, et une séance ratée ne double pas le travail du jour suivant.

- S'installe sur iPhone, Android et ordinateur (ajout à l'écran d'accueil), et marche hors ligne.
- Mêmes données sur tous tes appareils.
- Envoie un rappel de séance et un rappel de bilan chaque jour, aux heures que tu choisis.
- Une installation sert une seule personne. Pour l'utiliser à plusieurs, chacun installe sa propre copie (voir plus bas) : c'est gratuit.

## Installer EDL (environ 10 minutes, sans coder)

Il te faut un compte [GitHub](https://github.com) et un compte [Vercel](https://vercel.com) (offre gratuite « Hobby »). Connecte-toi d'abord à Vercel avec ton compte GitHub.

### 1. Créer ta copie en un clic

[![Déployer sur Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FRdaa08%2Fedl&project-name=edl&repository-name=edl&env=EDL_PASSWORD&envDescription=Mot%20de%20passe%20qui%20prot%C3%A8ge%20ton%20app%20EDL&products=%5B%7B%22type%22%3A%22integration%22%2C%22protocol%22%3A%22storage%22%2C%22productSlug%22%3A%22neon%22%2C%22integrationSlug%22%3A%22neon%22%7D%5D)

Ce bouton fait trois choses : il copie le code sur ton GitHub, crée ton projet sur Vercel et propose d'ajouter la base de données gratuite Neon.

1. Clique sur le bouton, puis choisis où créer ta copie sur GitHub.
2. Si Vercel propose **Neon**, accepte : c'est la base de données (offre gratuite). Sinon, fais l'étape 2 ci-dessous.
3. Dans `EDL_PASSWORD`, choisis le mot de passe qui protégera ton app.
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

1. Ouvre l'adresse de ton app (du type `https://edl-xxx.vercel.app`) et entre ton mot de passe.
2. Suis les 6 étapes : niveau par sourate, objectifs, semaine type, rythme, rappels, vérification.

### 5. Installer l'app sur l'iPhone

1. Ouvre l'adresse dans **Safari**.
2. Touche le bouton **Partager**, puis **Sur l'écran d'accueil**.
3. Ouvre EDL depuis sa nouvelle icône et entre ton mot de passe.
4. Va dans **Réglages → Activer les rappels sur cet appareil**, accepte, puis touche **Tester**.

Sur iPhone, les notifications ne marchent que depuis l'icône de l'écran d'accueil (iOS 16.4 ou plus récent). Sur Android et sur ordinateur, il suffit d'activer les rappels dans Réglages.

### 6. Faire partir les rappels à l'heure

L'offre gratuite de Vercel ne lance ses tâches programmées qu'une fois par jour. On utilise donc un planificateur gratuit qui appelle l'app toutes les 15 minutes.

1. Dans EDL, va dans **Réglages → Afficher l'adresse du planificateur** et copie l'adresse.
2. Crée un compte gratuit sur [cron-job.org](https://cron-job.org).
3. Clique sur **Create cronjob**, colle l'adresse, choisis **Every 15 minutes**, puis enregistre.

Garde cette adresse pour toi : elle contient une clé secrète.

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
npm run dev        # http://localhost:3000 ; sans DATABASE_URL, les données vont dans .data/
npm test           # tests du moteur de planification
npm run gen:quran  # régénère lib/quran-data.ts depuis le paquet quran-meta
```

- `lib/planner.ts` : moteur de planification (fonctions pures, testées dans `tests/`).
- `lib/notify.ts` : quelles notifications envoyer et quand.
- `app/api/*` : synchronisation de l'état, abonnements aux notifications, planificateur.
- `components/*` : écrans.
- Les clés des notifications (VAPID) et la clé du planificateur sont générées au premier usage et gardées en base. On peut les imposer avec les variables `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` et `CRON_SECRET`.

Données du mushaf : paquet [quran-meta](https://www.npmjs.com/package/quran-meta) (mushaf de Médine, riwaya Hafs).
