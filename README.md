# EDL : suivi d'étude et de révision du Coran

EDL est une web app qui te dit chaque jour quoi étudier et quoi réviser dans le Coran, page par page (mushaf de Médine, 604 pages). Elle part de ton niveau, de tes objectifs et du temps que tu as, puis elle s'adapte à tes bilans : une page mal maîtrisée revient le lendemain, et une séance ratée ne double pas le travail du jour suivant.

- S'installe sur iPhone, Android et ordinateur (ajout à l'écran d'accueil), et marche hors ligne.
- Mêmes données sur tous tes appareils.
- Envoie un rappel de séance et un rappel de bilan chaque jour, aux heures que tu choisis.
- Une installation sert une seule personne. Pour l'utiliser à plusieurs, chacun installe sa propre copie (voir plus bas) : c'est gratuit.

## Installer EDL (environ 15 minutes, sans coder)

Il te faut un compte [GitHub](https://github.com) et un compte [Vercel](https://vercel.com) (offre gratuite « Hobby »).

### 1. Récupérer le code

- **Si tu es le propriétaire du dépôt :** rien à faire, passe à l'étape 2.
- **Si quelqu'un t'a donné accès au dépôt :** ouvre-le sur GitHub, puis clique sur « Use this template » ou « Fork » pour en avoir ta propre copie.

### 2. Créer le projet sur Vercel

1. Sur Vercel, clique sur **Add New… → Project**.
2. Choisis ton dépôt `edl` et clique sur **Import**.
3. Ouvre **Environment Variables** et ajoute :
   - `EDL_PASSWORD` : le mot de passe qui protégera ton app. Choisis-en un solide.
4. Clique sur **Deploy**. Le premier déploiement prend environ 1 minute.

### 3. Ajouter la base de données

1. Dans ton projet Vercel, ouvre l'onglet **Storage**.
2. Clique sur **Create Database**, choisis **Neon** (Postgres), offre gratuite, région Europe si tu y vis.
3. Relie-la à ton projet. Vercel ajoute tout seul la variable `DATABASE_URL`.
4. Dans l'onglet **Deployments**, ouvre le dernier déploiement, puis menu **⋯ → Redeploy**, pour qu'il prenne la base en compte.

Les tables sont créées automatiquement au premier lancement.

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
