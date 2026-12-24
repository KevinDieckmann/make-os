// ─── Manni berät privat zur eigenen Gesundheit (24.12.) — EIN Lese-Werkzeug `gesundheit_lage` ───────────────────────────────────────
// Modus Privat, nur die Person selbst, nur mit ihrer Einwilligung „An die KI geben“ (b) — Gruppe `gesundheit` (KI-Tor: Kategorie gesundheit,
// angeboten/ausgeführt nur mit (a)+(b)), dazu hier noch einmal `gesundheitAnKi`. Nie in der Sicht Business, nie für eine andere Person (auch nicht bei
// geteilter Gesundheit: Manni berät die Person über IHRE Daten), nie über Telegram (Bilder gehen dort nicht hin, der Text nennt keine Werte an Dritte).
//   teil  woche       „Wie geht es mir diese Woche?“ — Schlaf, Recovery, Strain (eigene Vitalwerte), Routinen erledigt/fällig, Erholung (Min.) je Tag + Bild
//         plaene      Gesundheitspläne (Reha · Wiedereinstieg · Ziel) mit Kennungen, Stufen, nächstem Check-in + Bild der Stufen (des ersten aktiven)
//         routinen    Routinen der Woche als Raster (erledigt · offen · frei · kommt) mit Serie + Bild
//         behandlungen  Behandlungsserien mit Kennung, Termine (Tag/Uhr), wahrgenommen — keine Unterlagen, keine Kalender-Verweise
// Liest nur; Schreiben geht über die Karten (lib/manni/aktionen/privat.ts: gesundheitsplan_*, erholung_*). Kein Rat: die Antwort beschreibt die eigenen
// Angaben, Behandlungsfragen gehören zu Ärztin/Arzt bzw. Therapie (`PLAN_HINWEIS`).

import type { Risiko, Vorschau } from './register';
import type { WerkzeugKontext } from './werkzeuge';
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { andererModusSatz } from './modus';

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

export const GESUNDHEIT_TEILE = ['woche', 'plaene', 'routinen', 'behandlungen'] as const;
export type GesundheitTeil = (typeof GESUNDHEIT_TEILE)[number];

const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
export const GESUNDHEIT_OHNE_EINWILLIGUNG = 'Nicht ausgeführt: Deine Gesundheitsdaten gehen nur mit deiner Einwilligung „An die KI geben“ an Manni (Einstellungen › Datenschutz › Gesundheit, /os/datenschutz?s=gesundheit). Sag das ruhig und ohne Druck — ohne die Einwilligung zeigt die Seite Gesundheit alles weiter.';
const RAT = 'Kein Rat: beschreibe nur die eigenen Angaben; bei Fragen zur Behandlung: mit Ärztin/Arzt bzw. Therapie abstimmen.';

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const wt = (tag: string) => WT[new Date(`${tag}T12:00:00Z`).getUTCDay()];

/** Die Privat-Routinen der Person (eigene + gemeinsame, aktiv) mit Log — für Raster und Woche. */
async function routinenDerWoche(person: string, woche: readonly string[], heute: string) {
  const [{ loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { spaceVonRoutine, erledigtTage }, { geplanteTage, routineStatistik }] = await Promise.all([
    import('@/lib/store/local-db'), import('./raum'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen'), import('@/lib/planung/rhythmus'),
  ]);
  type R = import('@/lib/planung/typen').Routine;
  const f = await loadJson<{ routinen?: R[] }>('routinen');
  const alle = (await routinenSichtbarFuer((f?.routinen ?? []).filter(r => r && r.aktiv), person)).filter(r => spaceVonRoutine(r) === 'privat');
  const log = (await loadJson<Record<string, string[]>>(speicherFuer('health-log', person))) ?? {};
  return alle.map(r => {
    const tage = erledigtTage(log, r.id);
    const geplant = new Set(geplanteTage(r, tage, woche[0], woche[6]));
    const zustand = woche.map(d => ((log[d] ?? []).includes(r.id) ? 'erledigt' : geplant.has(d) ? (d > heute ? 'kommt' : 'offen') : 'frei'));
    return { id: r.id, label: r.label, tage: zustand, streak: routineStatistik(r, tage, heute).streak };
  });
}

async function wocheTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ loadJson }, { speicherFuer }, { wocheVon, tagesErholung }, { erholungLaden }, { gesundheitWocheBild }] = await Promise.all([
    import('@/lib/store/local-db'), import('./raum'), import('@/lib/gesundheit/erholung-lage'), import('@/lib/gesundheit/erholung-server'), import('./antwort-bild-gesundheit'),
  ]);
  const woche = wocheVon(heute);
  const [vitals, routinen, { erholung }] = await Promise.all([
    loadJson<Record<string, { rec?: number; sleep?: number; strain?: number } | undefined>>(speicherFuer('vitals', person)).then(v => v ?? {}),
    routinenDerWoche(person, woche, heute),
    erholungLaden(person),
  ]);
  const tage = woche.map(t => {
    const v = vitals[t];
    const r = routinen.filter(x => x.tage[woche.indexOf(t)] === 'erledigt').length;
    // Fällig nur bis heute (offen oder erledigt) — „kommt noch“ zählt nicht.
    const f = routinen.filter(x => ['offen', 'erledigt'].includes(x.tage[woche.indexOf(t)])).length;
    return {
      tag: t,
      ...(typeof v?.sleep === 'number' && v.sleep > 0 ? { schlaf: Math.round(v.sleep * 10) / 10 } : {}),
      ...(typeof v?.rec === 'number' && v.rec > 0 ? { recovery: Math.round(Math.min(100, v.rec)) } : {}),
      ...(typeof v?.strain === 'number' && v.strain > 0 ? { strain: Math.round(Math.min(21, v.strain) * 10) / 10 } : {}),
      routinen: r, faellig: Math.max(f, r),
      erholung: erholung ? Math.min(1440, tagesErholung(erholung, {}, t).minuten) : 0,
    };
  });
  const bild = gesundheitWocheBild(woche[0], heute, tage);
  const zeile = (t: (typeof tage)[number]) => `- ${wt(t.tag)} ${t.tag}${t.tag > heute ? ' (kommt)' : ''}: ${[
    'schlaf' in t ? `Schlaf ${t.schlaf} h` : '', 'recovery' in t ? `Recovery ${t.recovery} %` : '', 'strain' in t ? `Strain ${t.strain}` : '',
    t.faellig ? `Routinen ${t.routinen}/${t.faellig}` : '', t.erholung ? `Erholung ${t.erholung} Min.` : '',
  ].filter(Boolean).join(' · ') || 'keine Werte'}`;
  const plaene = (erholung?.plaene ?? []).filter(p => p.status === 'aktiv').length;
  return erfolg([
    `Diese Woche (eigene Werte der Person, Mo–So): ${RAT} Antworte in zwei, drei ruhigen Sätzen: was gut lief, was auffällt, ein kleiner nächster Schritt (z. B. eine Routine, ein Check-in). Keine Diagnose, keine Deutung als Ursache.`,
    ...tage.map(zeile),
    plaene ? `Aktive Gesundheitspläne: ${plaene} (Einzelheiten: gesundheit_lage teil „plaene“).` : '',
    'Die Ansicht heißt „erholung“ (Gesundheit › Erholung).',
  ].filter(Boolean).join('\n'), bild ? { bild } : undefined);
}

async function plaeneTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ erholungLaden }, { planLagen, planSatz }, { PLAN_HINWEIS, PLAN_ART_NAME }, { gesundheitsplanBild }] = await Promise.all([
    import('@/lib/gesundheit/erholung-server'), import('@/lib/gesundheit/plan-lage'), import('@/lib/gesundheit/erholung'), import('./antwort-bild-gesundheit'),
  ]);
  const { erholung } = await erholungLaden(person);
  const lagen = planLagen(erholung?.plaene, heute);
  if (!lagen.length) return erfolg(`Gesundheitspläne: noch keiner angelegt. Anlegen als Karte: aktion_vorbereiten gesundheitsplan_anlegen (Art reha · wiedereinstieg · ziel, Stufen so, wie die Person bzw. ihre Therapie sie vorgibt). ${PLAN_HINWEIS}`);
  const erster = lagen.find(l => l.status === 'aktiv') ?? lagen[0];
  const bild = gesundheitsplanBild(erster);
  const zeilen = lagen.flatMap(l => [
    `- ${PLAN_ART_NAME[l.art]} „${l.titel}“ (${l.id}) · ${l.status}${l.abgestimmt ? ' · abgestimmt' : ''} · ${planSatz(l)}`,
    ...l.stufen.map((s, i) => `  · Stufe ${i + 1} „${s.name}“ (${s.id}) · ${s.lage === 'ueberfaellig' ? 'überfällig' : s.lage === 'erledigt' ? `geschafft ${s.erledigtAm ?? ''}`.trim() : s.lage === 'aktuell' ? 'dran' : 'kommt'}${s.bis ? ` · bis ${s.bis}` : ''}${s.kriterium ? ` · Kriterium: ${s.kriterium}` : ''}`),
    l.verlauf.length ? `  · Check-ins zuletzt: ${l.verlauf.map(c => `${c.tag}${c.befinden ? ` Befinden ${c.befinden}/5` : ''}${c.belastbar ? ` belastbar ${c.belastbar}/5` : ''}`).join('; ')}` : '',
  ]);
  return erfolg([
    `Gesundheitspläne der Person (eigene Angaben): ${lagen.length}. ${PLAN_HINWEIS} Ändern nur als Karte (aktion_vorbereiten: gesundheitsplan_stufe · gesundheitsplan_checkin · gesundheitsplan_status). Eine Stufe weiter ist keine Freigabe zur Belastung — das entscheidet die Therapie.`,
    ...zeilen.filter(Boolean),
    'Die Ansicht heißt „erholung“.',
  ].join('\n'), bild ? { bild } : undefined);
}

async function routinenTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ wocheVon }, { rasterBild, RASTER_WORT }] = await Promise.all([import('@/lib/gesundheit/erholung-lage'), import('./antwort-bild-gesundheit')]);
  const woche = wocheVon(heute);
  const r = await routinenDerWoche(person, woche, heute);
  if (!r.length) return erfolg('Routinen (Privat): keine aktiven. Anlegen als Karte: aktion_vorbereiten routine_privat_anlegen; die Ansicht heißt „routinen“.');
  const bild = rasterBild(woche[0], heute, r);
  return erfolg([
    `Routinen dieser Woche (Privat, eigene und gemeinsame; Mo–So): ${r.length}. Abhaken mit hake_routine; ändern als Karte routine_aendern. Im Bild heißen sie „Routine 1 …“ in dieser Reihenfolge.`,
    ...r.map((x, i) => `- ${i + 1}. ${x.label} (${x.id}) · ${x.tage.map((z, j) => `${wt(woche[j])} ${RASTER_WORT[z]}`).join(', ')} · Serie ${x.streak}`),
  ].join('\n'), bild ? { bild } : undefined);
}

async function behandlungenTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ erholungLaden }, { behandlungLage }] = await Promise.all([import('@/lib/gesundheit/erholung-server'), import('@/lib/gesundheit/erholung-lage')]);
  const { erholung } = await erholungLaden(person);
  const b = erholung?.behandlungen ?? [];
  if (!b.length) return erfolg('Behandlungsserien: keine angelegt. Anlegen als Karte: aktion_vorbereiten erholung_behandlung; Termine: erholung_behandlung_termin.');
  return erfolg([
    `Behandlungsserien der Person (eigene Angaben, ohne Unterlagen): ${b.length}. Termin eintragen oder als wahrgenommen abhaken nur als Karte (erholung_behandlung_termin, behandlung = Kennung). Kein Kalender-Eintrag — den legt die Person selbst an.`,
    ...b.map(x => {
      const l = behandlungLage(x, heute);
      const next = x.termine.filter(t => !t.erledigt && t.tag >= heute).sort((a, c) => a.tag.localeCompare(c.tag))[0];
      return `- ${x.art} (${x.id}) · ${l.erledigt}${x.geplant ? ` von ${x.geplant}` : ''} wahrgenommen${next ? ` · nächster Termin ${next.tag}${next.uhr ? ` ${next.uhr}` : ''}` : ''}`;
    }),
  ].join('\n'));
}

async function gesundheitLage(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  // 24.12. (Sicherheitsprüfung): streng „nur Privat“ wie die Karten (aktion-werkzeug) — ein Gespräch ohne festen Bereich bekommt keine Gesundheitswerte.
  if (kontext?.sicht !== 'privat') return fehlschlag('sperre', andererModusSatz('business'));
  const teil = (i.teil ?? 'woche') as GesundheitTeil;
  if (!GESUNDHEIT_TEILE.includes(teil)) return fehlschlag('eingabe', `Nicht ausgeführt: teil ist ${GESUNDHEIT_TEILE.map(t => `„${t}“`).join(', ')}.`);
  const [{ gesundheitAnKi }, { localDay }] = await Promise.all([import('@/lib/datenschutz/gesundheit-einwilligung'), import('@/lib/zeit')]);
  if (!(await gesundheitAnKi(person))) return fehlschlag('sperre', GESUNDHEIT_OHNE_EINWILLIGUNG);
  const heute = localDay();
  if (teil === 'plaene') return plaeneTeil(person, heute);
  if (teil === 'routinen') return routinenTeil(person, heute);
  if (teil === 'behandlungen') return behandlungenTeil(person, heute);
  return wocheTeil(person, heute);
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

export const GESUNDHEIT_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  gesundheit_lage: { gruppe: 'gesundheit', lauf: gesundheitLage },
};

export const GESUNDHEIT_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  gesundheit_lage: { gruppe: 'gesundheit', risiko: 'frei', vorschau: async i => ({ titel: 'Eigene Gesundheit lesen', nachher: String(i.teil ?? 'woche').slice(0, 20) }) },
};

export const GESUNDHEIT_WERKZEUG_DEFS = [
  {
    name: 'gesundheit_lage',
    description: 'Liest die EIGENE Gesundheit der Person (nur Modus Privat, nur mit ihrer Einwilligung) und zeigt ein Bild: teil „woche“ (Vorgabe) = „Wie geht es mir diese Woche?“ mit Schlaf, Recovery, Strain, Routinen und Erholung je Tag · „plaene“ = Gesundheitspläne (Reha, Wiedereinstieg, Gesundheitsziel) mit Stufen, Kennungen, nächstem Check-in · „routinen“ = Routinen der Woche als Raster mit Serie · „behandlungen“ = Behandlungsserien mit Terminen. Nutze es vor jeder Karte zu Plänen/Behandlungen (Kennungen). Keine Diagnose, kein Behandlungsrat — bei Behandlung: mit Ärztin/Arzt bzw. Therapie abstimmen.',
    input_schema: { type: 'object', properties: { teil: { type: 'string', enum: [...GESUNDHEIT_TEILE], description: 'Vorgabe woche' } }, required: [], additionalProperties: false },
  },
];
