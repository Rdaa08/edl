export type Level = 'non' | 'faible' | 'moyen' | 'bien';
export type Grade = 'faible' | 'moyen' | 'bien';
export type GoalKind = 'consolider' | 'memoriser' | 'entretenir';
export type SlotKind = 'etude' | 'revision' | 'mixte';
export type PageStatus = 'hors' | 'a_etudier' | 'revision' | 'entretien';
export type ItemRole = 'etude' | 'recent' | 'entretien';
export type Done = 'fait' | 'partiel' | 'non';

export type Goal = {
  id: string;
  kind: GoalKind;
  fromSurah: number;
  toSurah: number;
  /** AAAA-MM-JJ, facultatif */
  deadline?: string;
};

export type Slot = {
  id: string;
  /** Jours possibles (0 = dimanche … 6 = samedi). Pour un créneau flottant : les jours parmi lesquels on choisit chaque semaine. */
  days: number[];
  minutes: number;
  kind: SlotKind;
  /** Un créneau flottant a lieu un seul jour par semaine, choisi parmi `days`. Il remplace le créneau fixe de ce jour-là. */
  floating: boolean;
  /** Créneau combiné (plusieurs créneaux fixes le même jour) : minutes consacrées à l'étude. Calculé, jamais enregistré. */
  studyMinutes?: number;
};

export type PageState = {
  status: PageStatus;
  /** Niveau de départ déclaré (le plus faible des sourates présentes sur la page) */
  level: Level;
  /** Rang dans les intervalles de révision (0 = J+1 …) */
  step: number;
  due?: string;
  grade?: Grade;
  lastSeen?: string;
};

export type Settings = {
  timezone: string;
  /** HH:MM */
  reminderTime: string;
  /** HH:MM */
  bilanTime: string;
  /** Premier jour du programme, AAAA-MM-JJ */
  startDate: string;
  /** Pages nouvelles par heure d'étude (R : 1, soit 2 pages par séance de 2 h) */
  studyPagesPerHour: number;
  /** Pages révisées par demi-heure */
  reviewPagesPer30: number;
  /** Heure à laquelle commence une nouvelle journée (un bilan fait avant compte pour la veille) */
  dayStartHour: number;
};

export type PlanItem = { page: number; role: ItemRole };

export type ItemResult = { page: number; role: ItemRole; done: Done; grade?: Grade };

export type LogEntry = {
  date: string;
  /** Créneau de la semaine type, ou `extra-…` pour une séance ponctuelle */
  slotId: string;
  /** Séance ponctuelle, hors semaine type */
  extra?: { minutes: number; kind: SlotKind; goalId?: string };
  items: ItemResult[];
  recited?: boolean;
  note?: string;
};

export type AppState = {
  schema: 1;
  setupDone: boolean;
  settings: Settings;
  levels: Record<number, Level>;
  goals: Goal[];
  slots: Slot[];
  pages: Record<number, PageState>;
  /** clé = lundi de la semaine, valeur = jour choisi pour chaque créneau flottant (id du créneau → jour) */
  floatingChoice: Record<string, Record<string, number>>;
  unavailable: string[];
  logs: LogEntry[];
  /** Prochaine page d'entretien à revoir (le tour reprend là) */
  maintenanceCursor: number;
  updatedAt: string;
};
