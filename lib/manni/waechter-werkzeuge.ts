// ─── Manni: „Sag mir Bescheid, wenn …“ — Werkzeuge der Kennzahl-Wächter (25.12.) ──────────────────────────────────────────────────────────
// Ein Wächter ist eine EIGENE Erinnerung der Person ohne Außenwirkung (wie `followup_regel_abbrechen` oder ein Merker): darum Rechteklasse
// `intern`, im Register frei — im Gespräch legt Manni ihn direkt an; nach fremdem Text macht die Hülle daraus eine Karte (Rule of Two).
// Bereich NUR aus dem Gespräch (`kontext.sicht`, bei der Freigabe der Bereich der Karte) — nie aus der Eingabe des Modells. Regeln rein in
// ./waechter.ts, Schreibstelle ./waechter-server.ts. Gemeldet wird im Takt (Glocke, neutral), nie hier.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { WAECHTER_GRENZEN, WAECHTER_ID, bereichVonWaechterId, katalog, kennzahlFinden, waechterPruefen, waechterSatz, wertText, type WaechterBereich } from './waechter';

export const WAECHTER_ANLEGEN = 'waechter_anlegen';
export const WAECHTER_LISTE = 'waechter_liste';
export const WAECHTER_ENTFERNEN = 'waechter_entfernen';

const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
const KEIN_BEREICH = 'Nicht ausgeführt: Wächter gelten je Bereich — das Gespräch hat keinen (Privat oder Business oben wählen).';

const bereichAus = (k?: WerkzeugKontext): WaechterBereich | null => {
  const b = k?.sicht ?? k?.bereich ?? null;
  return b === 'privat' || b === 'business' ? b : null;
};

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

const anlegen: Lauf = async (input, _o, person, kontext) => {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichAus(kontext);
  if (!bereich) return fehlschlag('rechte', KEIN_BEREICH);
  const p = waechterPruefen(bereich, input);
  if (!p.ok) return fehlschlag('eingabe', p.fehler);
  const { waechterAnlegen } = await import('./waechter-server');
  const r = await waechterAnlegen(person, bereich, p.w);
  if (!r.ok) return fehlschlag(r.art, r.fehler);
  const satz = waechterSatz(bereich, r.waechter);
  const stand = r.wert === null ? 'Ein aktueller Wert fehlt (Lücke im Index) — ich prüfe weiter, sobald es einen gibt.'
    : `Aktuell: ${wertText(r.wert, p.w.kennzahl.einheit)}${r.waechter.erfuellt ? ' — die Bedingung ist schon erfüllt; ich melde mich erst, wenn sie wieder umschlägt.' : '.'}`;
  return erfolg(`${r.neu ? 'Wächter angelegt' : 'Diesen Wächter gibt es schon'} [${r.waechter.id}]: Bescheid, wenn ${satz}. ${stand} Geprüft wird stündlich; gemeldet wird EINMAL in der Glocke, wenn die Schwelle umschlägt (nie jeden Tag).`);
};

const liste: Lauf = async (input, _o, person, kontext) => {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichAus(kontext);
  if (!bereich) return fehlschlag('rechte', KEIN_BEREICH);
  const { waechterLesen, waechterZugang } = await import('./waechter-server');
  const z = await waechterZugang(person, bereich);
  if (!z.ok) return fehlschlag('rechte', `Nicht ausgeführt: ${z.grund}`);
  const eigene = await waechterLesen(person, bereich);
  const zeilen = eigene.map(w => `- [${w.id}] ${waechterSatz(bereich, w)} · ${w.erfuellt === null ? 'noch nicht gemessen' : w.erfuellt ? 'gerade erfüllt' : 'nicht erfüllt'}`);
  const teile = [`${eigene.length} eigene Wächter im Bereich ${bereich === 'business' ? 'Business' : 'Privat'} (höchstens ${WAECHTER_GRENZEN.jePersonUndBereich}).`, ...zeilen];
  if (input.katalog === true || !eigene.length) teile.push(`Kennzahlen, die ein Wächter beobachten kann: ${katalog(bereich).map(k => `${k.label} [${k.id}, ${k.einheit}]`).join(', ')}.`);
  return erfolg(teile.join('\n'));
};

const loeschen: Lauf = async (input, _o, person, kontext) => {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichAus(kontext);
  if (!bereich) return fehlschlag('rechte', KEIN_BEREICH);
  const id = typeof input.id === 'string' ? input.id.trim() : '';
  if (!WAECHTER_ID.test(id)) return fehlschlag('eingabe', 'Die Kennung eines Wächters (wb-… bzw. wp-…) aus waechter_liste angeben.');
  if (bereichVonWaechterId(id) !== bereich) return fehlschlag('nicht_gefunden', 'Dieser Wächter gehört nicht zum Bereich des Gesprächs.');
  const { waechterLoeschen } = await import('./waechter-server');
  if (!(await waechterLoeschen(person, bereich, id))) return fehlschlag('nicht_gefunden', 'Diesen Wächter gibt es bei dir nicht (waechter_liste zeigt die eigenen).');
  return erfolg(`Wächter ${id} entfernt — dazu kommt keine Meldung mehr.`);
};

export const WAECHTER_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [WAECHTER_ANLEGEN]: { gruppe: 'agenten', lauf: anlegen },
  [WAECHTER_LISTE]: { gruppe: 'agenten', lauf: liste },
  [WAECHTER_ENTFERNEN]: { gruppe: 'agenten', lauf: loeschen },
};

const kennzahlName = (i: Record<string, unknown>) => kennzahlFinden('business', i.kennzahl)?.label ?? kennzahlFinden('privat', i.kennzahl)?.label ?? 'Kennzahl';

export const WAECHTER_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei: eine eigene Erinnerung ohne Außenwirkung; gemeldet wird nur in der eigenen Glocke.
  [WAECHTER_ANLEGEN]: { gruppe: 'agenten', risiko: 'frei', vorschau: async i => ({ titel: 'Wächter anlegen', nachher: `${kennzahlName(i)} ${i.richtung === 'ueber' ? 'über' : 'unter'} Schwelle` }) },
  [WAECHTER_LISTE]: { gruppe: 'agenten', risiko: 'frei', vorschau: async () => ({ titel: 'Eigene Wächter lesen', nachher: 'nur lesen' }) },
  // Frei: nimmt nur eine eigene Erinnerung zurück (wie `followup_regel_abbrechen`) — kein Datensatz, nichts nach außen.
  [WAECHTER_ENTFERNEN]: { gruppe: 'agenten', risiko: 'frei', vorschau: async i => ({ titel: 'Wächter entfernen', nachher: String(i.id ?? '') }) },
};

export const WAECHTER_DEFS = [
  {
    name: WAECHTER_ANLEGEN,
    description: 'Legt einen eigenen Kennzahl-Wächter an, wenn die Person sagt „Sag mir Bescheid, wenn <Kennzahl> unter/über <Wert> fällt/steigt“. Nur Kennzahlen des Index im Bereich des Gesprächs (Business-Index bzw. Privat-Index, dazu „index“ selbst); kennst du die Kennung nicht, erst waechter_liste mit katalog. Schwelle in der Einheit der Kennzahl (Monate, Prozent, Tage, Euro, Punkte). Gibt es keine passende Kennzahl, sag das ehrlich und nenne die nächstliegende — nie eine erfinden. Gesundheit gibt es hier nicht.',
    input_schema: {
      type: 'object',
      properties: {
        kennzahl: { type: 'string', maxLength: 60, description: 'Kennung (z. B. „runway“) oder Name der Kennzahl aus dem Katalog' },
        richtung: { type: 'string', enum: ['unter', 'ueber'], description: '„unter“ = fällt unter die Schwelle, „ueber“ = steigt über die Schwelle' },
        schwelle: { type: 'number', description: 'Schwelle in der Einheit der Kennzahl' },
        sicht: { type: 'string', maxLength: 40, description: 'Nur Business: Gesamt oder eine Business-Gesellschaft (Vorgabe Gesamt)' },
      },
      required: ['kennzahl', 'richtung', 'schwelle'],
      additionalProperties: false,
    },
  },
  {
    name: WAECHTER_LISTE,
    description: 'Liest die eigenen Kennzahl-Wächter im Bereich des Gesprächs (Kennung, Bedingung, ob gerade erfüllt) und mit katalog die Kennzahlen, die ein Wächter beobachten kann.',
    input_schema: {
      type: 'object',
      properties: { katalog: { type: 'boolean', description: 'Auch den Katalog der Kennzahlen zeigen' } },
      additionalProperties: false,
    },
  },
  {
    name: WAECHTER_ENTFERNEN,
    description: 'Entfernt einen eigenen Kennzahl-Wächter („sag mir dazu nicht mehr Bescheid“). Kennung aus waechter_liste.',
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', maxLength: 60, description: 'Kennung des Wächters (wb-… bzw. wp-…)' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
] as const;
