'use client';
import { useMemo, useState } from 'react';
import { buildPages, forecast } from '@/lib/planner';
import { formatShort } from '@/lib/dates';
import type { AppState, Goal, Level, Settings, Slot } from '@/lib/types';
import { GOAL_LABEL, GoalsEditor, LevelsEditor, RemindersEditor, RhythmEditor, SlotsEditor } from './editors';
import { SURAHS } from '@/lib/quran-data';

const STEPS = ['Ton niveau', 'Tes objectifs', 'Ta semaine type', 'Ton rythme', 'Tes rappels', 'Vérification'];

export function Setup({ state, today, onDone }: { state: AppState; today: string; onDone: (s: AppState) => void }) {
  const [step, setStep] = useState(0);
  const [levels, setLevels] = useState<Record<number, Level>>(state.levels);
  const [goals, setGoals] = useState<Goal[]>(state.goals);
  const [slots, setSlots] = useState<Slot[]>(state.slots);
  const [settings, setSettings] = useState<Settings>(state.settings);
  const [doneUntil, setDoneUntil] = useState<Record<string, number>>({});

  const draft = useMemo<AppState>(() => ({
    ...state, levels, goals, slots, settings, setupDone: true,
    pages: buildPages({ settings, levels, goals, slots, doneUntil }),
  }), [state, levels, goals, slots, settings, doneUntil]);

  const fc = useMemo(() => (step === 5 ? forecast(draft, today) : []), [draft, step, today]);
  const canNext = step !== 1 || goals.length > 0;

  return (
    <main>
      <p className="muted small">Étape {step + 1} sur {STEPS.length}</p>
      <h1>{STEPS[step]}</h1>

      {step === 0 && (
        <>
          <p className="muted">Pour chaque sourate, indique où tu en es. Commence par les grandes plages, puis ajuste.</p>
          <LevelsEditor levels={levels} onChange={setLevels} />
        </>
      )}
      {step === 1 && (
        <>
          <p className="muted"><strong>Consolider</strong> : reprendre des pages déjà vues. <strong>Mémoriser</strong> : apprendre des pages nouvelles. <strong>Entretenir</strong> : garder ce qui est acquis. Le premier objectif passe en premier.</p>
          <GoalsEditor goals={goals} onChange={setGoals} doneUntil={doneUntil} onDoneUntil={setDoneUntil} />
        </>
      )}
      {step === 2 && (
        <>
          <p className="muted">Les séances d&apos;étude prennent des pages nouvelles ; les séances de révision reprennent ce qui est dû puis l&apos;entretien.</p>
          <SlotsEditor slots={slots} onChange={setSlots} />
        </>
      )}
      {step === 3 && <RhythmEditor settings={settings} onChange={setSettings} />}
      {step === 4 && <RemindersEditor settings={settings} onChange={setSettings} />}
      {step === 5 && (
        <div className="stack">
          <p className="muted">Début le {formatShort(settings.startDate)}. Estimation si chaque séance est faite comme prévu :</p>
          {fc.map((f) => (
            <div key={f.goal.id} className="card stack">
              <strong>{GOAL_LABEL[f.goal.kind]} {SURAHS[f.goal.fromSurah - 1].name} → {SURAHS[f.goal.toSurah - 1].name}</strong>
              <span className="muted small">{f.total} pages{f.studied ? `, dont ${f.studied} déjà reprises` : ''}</span>
              {f.goal.kind === 'entretenir' ? (
                <span>Révisé en continu pendant les séances de révision.</span>
              ) : f.plannedEnd ? (
                <span>Fin estimée : <strong>{formatShort(f.plannedEnd)}</strong>
                  {f.goal.deadline && (f.onTrack
                    ? <> <span className="chip good">dans les temps</span></>
                    : <> <span className="chip weak">après l&apos;échéance du {formatShort(f.goal.deadline)}</span></>)}
                </span>
              ) : (
                <span className="err">Aucune séance d&apos;étude prévue : ajoute un créneau d&apos;étude ou mixte.</span>
              )}
              {f.onTrack === false && (
                <p className="small muted">Pour tenir l&apos;échéance : plus de pages par heure d&apos;étude, une zone plus petite, une échéance plus tardive, ou des pages déjà reprises avant le début.</p>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="row between" style={{ marginTop: 20 }}>
        <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>Retour</button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Suivant</button>
        ) : (
          <button type="button" className="primary" onClick={() => onDone(draft)}>Commencer</button>
        )}
      </div>
    </main>
  );
}
