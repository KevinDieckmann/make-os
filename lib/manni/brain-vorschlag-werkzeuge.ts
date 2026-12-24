// ─── Manni: Brain-Vorschläge und Brain-Regeln im Gespräch (24.12., Ausbau „auf“) ─────────────────────────────────────────────────────────
//   brain_vorschlaege             LESEN, frei: offene Vorschläge in `_inbox/` DER SICHT — Business nur „gemeinsam“, Privat nur die eigenen „privat-<person>“.
//                                 Nur Kennung, Art (neu · ergaenzung · regel) und Titel — der Titel kann aus fremdem Text stammen und steht deshalb im
//                                 `fremd()`-Block (Fremd-Quelle `notizen`, kapselt selbst). Nie der Vorschlagstext.
//   brain_vorschlag_entscheiden   INTERN, immer Karte: annehmen bzw. ablehnen (mit Grund) über POST /api/brain/inbox — wie der Knopf im Brain.
//   brain_regel_vorbereiten       INTERN, immer Karte: eine Brain-Regel anlegen oder ändern über POST /api/brain/regeln (nur `anlegen`/`aendern`).
//                                 NIE die Konstitution, nie archivieren; Geltungsbereich `privat` nur in der Sicht Privat, im Business immer `intern`.
// Der Privat-Vault (lib/brain/privat-vault*) wird hier nie gelesen oder geschrieben — er hat seine eigenen Werkzeuge (privat_notizen/privat_notiz).
// Geschrieben wird NUR über die Routen im Prozess, wie ein Klick der Person (`x-make-user`, kein Dienstschlüssel).

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { erfolg, fehlschlag, klasseAusStatus } from '@/lib/werkzeuge/vertrag';

export const BRAIN_VORSCHLAEGE = 'brain_vorschlaege';
export const BRAIN_VORSCHLAG_ENTSCHEIDEN = 'brain_vorschlag_entscheiden';
export const BRAIN_REGEL_VORBEREITEN = 'brain_regel_vorbereiten';
export const BRAIN_VORSCHLAG_NAMEN: readonly string[] = [BRAIN_VORSCHLAEGE, BRAIN_VORSCHLAG_ENTSCHEIDEN, BRAIN_REGEL_VORBEREITEN];
export const BRAIN_VORSCHLAG_GRENZEN = { liste: 40, grund: 300, titel: 120, text: 4000 } as const;

const KEINE_PERSON = 'Nicht ausgeführt: ohne Person.';
const KEINE_SICHT = 'Nicht ausgeführt: das Brain gibt es hier nur innerhalb eines Bereichs (Privat oder Business).';
const kurz = (v: unknown, n = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const sichtVon = (k?: WerkzeugKontext): 'privat' | 'business' | null => { const s = k?.sicht ?? k?.bereich; return s === 'privat' || s === 'business' ? s : null; };

/** Rein (getestet): passt die Vertraulichkeit eines Vorschlags zur Sicht? Business nur gemeinsam, Privat nur die EIGENEN privaten. */
export function vorschlagInSicht(vertraulichkeit: string, sicht: 'privat' | 'business', person: string): boolean {
  return sicht === 'business' ? vertraulichkeit === 'gemeinsam' : vertraulichkeit === `privat-${person}`;
}

async function offeneDerSicht(person: string, sicht: 'privat' | 'business') {
  const { vorschlaegeLesen } = await import('@/lib/brain/inbox');
  return (await vorschlaegeLesen({ person }, 'offen')).filter(v => vorschlagInSicht(v.vertraulichkeit, sicht, person));
}

type Handler = (r: Request) => Promise<Response>;
async function wieKlick(pfad: '/api/brain/inbox' | '/api/brain/regeln', person: string, body: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const mod = (pfad === '/api/brain/inbox' ? await import('@/app/api/brain/inbox/route') : await import('@/app/api/brain/regeln/route')) as unknown as Record<string, Handler>;
  const { BAU_KOPF, bauKennung } = await import('@/lib/bau/kennung');
  const bau = bauKennung();
  const res = await mod.POST(new Request(`http://intern${pfad}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}
const grundAus = (r: { status: number; json: Record<string, unknown> }) => kurz(r.json.fehler ?? r.json.error ?? `abgelehnt (${r.status})`, 200);

async function vorschlaegeLauf(_i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sicht = sichtVon(kontext);
  if (!sicht) return fehlschlag('sperre', KEINE_SICHT);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nicht ausgeführt: das Brain gehört zum Haushalt des Inhabers.');
  const liste = await offeneDerSicht(person, sicht);
  if (!liste.length) return `Keine offenen Brain-Vorschläge im Bereich ${sicht === 'privat' ? 'Privat' : 'Business'}.`;
  const { fremd } = await import('@/lib/anthropic');
  const n = BRAIN_VORSCHLAG_GRENZEN.liste;
  const zeilen = liste.slice(0, n).map(v => `- [${v.id}] ${v.ziel} · ${kurz(v.titel, 100)}`);
  return [
    `Offene Brain-Vorschläge (${sicht === 'privat' ? 'Privat, nur deine' : 'Business, gemeinsam'}): ${liste.length}${liste.length > n ? ` (die ersten ${n}, ${liste.length - n} weitere im Brain)` : ''}.`,
    fremd('notizen', zeilen.join('\n')),
    'Entscheiden: brain_vorschlag_entscheiden mit der Kennung (annehmen oder ablehnen mit Grund) — immer als Karte.',
  ].join('\n');
}

async function entscheidenLauf(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sicht = sichtVon(kontext);
  if (!sicht) return fehlschlag('sperre', KEINE_SICHT);
  const id = kurz(i.vorschlag, 120);
  const aktion = i.entscheidung === 'annehmen' ? 'annehmen' : i.entscheidung === 'ablehnen' ? 'ablehnen' : '';
  if (!id || !aktion) return fehlschlag('eingabe', 'Nicht entschieden: vorschlag (Kennung) und entscheidung (annehmen | ablehnen) fehlen.');
  const grund = typeof i.grund === 'string' ? i.grund.trim() : '';
  if (grund.length > BRAIN_VORSCHLAG_GRENZEN.grund) return fehlschlag('grenze', `Nicht entschieden: grund höchstens ${BRAIN_VORSCHLAG_GRENZEN.grund} Zeichen.`);
  if (aktion === 'ablehnen' && !grund) return fehlschlag('eingabe', 'Nicht abgelehnt: bitte einen kurzen Grund nennen.');
  const v = (await offeneDerSicht(person, sicht)).find(x => x.id === id);
  if (!v) return fehlschlag('nicht_gefunden', 'Nicht entschieden: diesen offenen Vorschlag gibt es für dich in diesem Bereich nicht.');
  const r = await wieKlick('/api/brain/inbox', person, { aktion, id, ...(grund ? { grund } : {}) });
  if (r.status >= 400 || r.json.ok === false) return fehlschlag(klasseAusStatus(r.status >= 400 ? r.status : 400), `Nicht entschieden: ${grundAus(r)}.`);
  return erfolg(`Brain-Vorschlag [${id}] ${aktion === 'annehmen' ? 'angenommen' : 'abgelehnt'}.`, { vorschlag: id });
}

type RegelPlan = { ok: true; body: Record<string, unknown>; satz: string } | { ok: false; klasse: 'eingabe' | 'rechte' | 'nicht_gefunden' | 'grenze'; fehler: string };

/** Was genau angelegt bzw. geändert würde — nur `anlegen`/`aendern`, nie die Konstitution; Geltung `privat` nur in der Sicht Privat. Ändert nichts. */
export async function regelPlanen(i: Record<string, unknown>, person: string, sicht: 'privat' | 'business'): Promise<RegelPlan> {
  const aktion = i.aktion === 'aendern' ? 'aendern' : i.aktion === 'anlegen' ? 'anlegen' : '';
  if (!aktion) return { ok: false, klasse: 'eingabe', fehler: 'aktion ist anlegen oder aendern (die Konstitution ändert nur die Person im Brain selbst).' };
  const titel = typeof i.titel === 'string' ? i.titel.trim() : undefined;
  const text = typeof i.text === 'string' ? i.text.trim() : undefined;
  if (titel !== undefined && titel.length > BRAIN_VORSCHLAG_GRENZEN.titel) return { ok: false, klasse: 'grenze', fehler: `titel höchstens ${BRAIN_VORSCHLAG_GRENZEN.titel} Zeichen.` };
  if (text !== undefined && text.length > BRAIN_VORSCHLAG_GRENZEN.text) return { ok: false, klasse: 'grenze', fehler: `text höchstens ${BRAIN_VORSCHLAG_GRENZEN.text} Zeichen.` };
  const prioritaet = i.prioritaet === undefined ? undefined : Number(i.prioritaet);
  if (prioritaet !== undefined && ![0, 1, 2, 3].includes(prioritaet)) return { ok: false, klasse: 'eingabe', fehler: 'prioritaet ist 0 bis 3.' };
  const status = i.status === 'aktiv' || i.status === 'entwurf' || i.status === 'abgeloest' ? i.status : undefined;
  const scope = sicht === 'privat' && i.privat === true ? 'privat' : 'intern';
  if (aktion === 'anlegen') {
    if (!titel || !text) return { ok: false, klasse: 'eingabe', fehler: 'Für eine neue Regel braucht es titel und text.' };
    return { ok: true, body: { aktion, titel, text, ...(prioritaet !== undefined ? { prioritaet } : {}), status: status ?? 'entwurf', quelle: 'Manni (Gespräch)', scope },
      satz: `Neue Brain-Regel „${kurz(titel, 80)}“ (${status ?? 'entwurf'}${scope === 'privat' ? ', nur für dich' : ''})` };
  }
  const id = kurz(i.regel, 120);
  if (!/^[a-z0-9-]+\.md$/.test(id)) return { ok: false, klasse: 'eingabe', fehler: 'regel ist die Kennung der Regel (….md).' };
  const { regelnLesen } = await import('@/lib/brain/regeln');
  const alt = (await regelnLesen({ person })).find(r => r.id === id);
  // Business ändert nur interne Regeln, Privat nur private der Person — eine Regel des anderen Bereichs gibt es hier nicht.
  if (!alt || (sicht === 'business' ? alt.scope !== 'intern' : alt.scope !== 'privat' || alt.owner !== person)) return { ok: false, klasse: 'nicht_gefunden', fehler: 'Diese Regel gibt es für dich in diesem Bereich nicht.' };
  const felder = { ...(titel ? { titel } : {}), ...(text ? { text } : {}), ...(prioritaet !== undefined ? { prioritaet } : {}), ...(status ? { status } : {}) };
  if (!Object.keys(felder).length) return { ok: false, klasse: 'eingabe', fehler: 'Nichts zu ändern — nenne titel, text, prioritaet oder status.' };
  return { ok: true, body: { aktion, id, felder }, satz: `Brain-Regel „${kurz(alt.titel, 80)}“ ändern: ${Object.keys(felder).join(', ')}` };
}

async function regelLauf(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sicht = sichtVon(kontext);
  if (!sicht) return fehlschlag('sperre', KEINE_SICHT);
  const plan = await regelPlanen(i, person, sicht);
  if (!plan.ok) return fehlschlag(plan.klasse, `Nicht ausgeführt: ${plan.fehler}`);
  const r = await wieKlick('/api/brain/regeln', person, plan.body);
  if (r.status >= 400 || r.json.ok === false) return fehlschlag(klasseAusStatus(r.status >= 400 ? r.status : 400), `Nicht ausgeführt: ${grundAus(r)}.`);
  return erfolg(`Erledigt: ${plan.satz}.`);
}

export const BRAIN_VORSCHLAG_WERKZEUGE: Record<string, { gruppe: string; lauf: (i: Record<string, unknown>, o: string, p?: string, k?: WerkzeugKontext) => Promise<WerkzeugRueckgabe> }> = {
  [BRAIN_VORSCHLAEGE]: { gruppe: 'wissen', lauf: vorschlaegeLauf },
  [BRAIN_VORSCHLAG_ENTSCHEIDEN]: { gruppe: 'wissen', lauf: entscheidenLauf },
  [BRAIN_REGEL_VORBEREITEN]: { gruppe: 'wissen', lauf: regelLauf },
};

export const BRAIN_VORSCHLAG_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  [BRAIN_VORSCHLAEGE]: { gruppe: 'wissen', risiko: 'frei', vorschau: async () => ({ titel: 'Brain-Vorschläge ansehen', nachher: 'offene Vorschläge' }) },
  [BRAIN_VORSCHLAG_ENTSCHEIDEN]: { gruppe: 'wissen', risiko: 'freigabe', vorschau: async i => ({ titel: i.entscheidung === 'ablehnen' ? 'Brain-Vorschlag ablehnen' : 'Brain-Vorschlag annehmen', nachher: [`[${kurz(i.vorschlag, 80)}]`, typeof i.grund === 'string' && i.grund ? `Grund: ${kurz(i.grund, 120)}` : ''].filter(Boolean).join(' · ') }) },
  [BRAIN_REGEL_VORBEREITEN]: { gruppe: 'wissen', risiko: 'freigabe', vorschau: async i => ({ titel: i.aktion === 'aendern' ? 'Brain-Regel ändern' : 'Brain-Regel anlegen', nachher: kurz(i.titel ?? i.regel, 100) }) },
};

export const BRAIN_VORSCHLAG_WERKZEUG_DEFS = [
  {
    name: BRAIN_VORSCHLAEGE,
    description: 'Liest die offenen Brain-Vorschläge (_inbox) des aktuellen Bereichs: Kennung, Art (neu · ergaenzung · regel) und Titel — im Business die gemeinsamen, im Privat nur die eigenen. Nur lesen; entscheiden mit brain_vorschlag_entscheiden.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    name: BRAIN_VORSCHLAG_ENTSCHEIDEN,
    description: 'Nimmt EINEN offenen Brain-Vorschlag an oder lehnt ihn ab (mit kurzem Grund) — immer als Karte, entschieden wird erst mit dem Ja. Kennung aus brain_vorschlaege.',
    input_schema: {
      type: 'object',
      properties: {
        vorschlag: { type: 'string', maxLength: 120, description: 'Kennung des Vorschlags' },
        entscheidung: { type: 'string', enum: ['annehmen', 'ablehnen'], description: 'annehmen oder ablehnen' },
        grund: { type: 'string', maxLength: BRAIN_VORSCHLAG_GRENZEN.grund, description: 'Grund (Pflicht beim Ablehnen)' },
      },
      required: ['vorschlag', 'entscheidung'],
      additionalProperties: false,
    },
  },
  {
    name: BRAIN_REGEL_VORBEREITEN,
    description: 'Legt eine Brain-Regel (Arbeitsregel für Manni und den Haushalt) an oder ändert eine bestehende — immer als Karte. Nie die Konstitution, nie archivieren. Im Privat mit privat: true nur für die Person selbst.',
    input_schema: {
      type: 'object',
      properties: {
        aktion: { type: 'string', enum: ['anlegen', 'aendern'], description: 'anlegen oder aendern' },
        regel: { type: 'string', maxLength: 120, description: 'Bei aendern: Kennung der Regel (….md)' },
        titel: { type: 'string', maxLength: BRAIN_VORSCHLAG_GRENZEN.titel, description: 'Titel der Regel' },
        text: { type: 'string', maxLength: BRAIN_VORSCHLAG_GRENZEN.text, description: 'Wortlaut der Regel' },
        prioritaet: { type: 'integer', minimum: 0, maximum: 3, description: '0 (wichtigste) bis 3' },
        status: { type: 'string', enum: ['entwurf', 'aktiv', 'abgeloest'], description: 'Status (Vorgabe beim Anlegen: entwurf)' },
        privat: { type: 'boolean', description: 'Nur im Bereich Privat: Regel nur für dich' },
      },
      required: ['aktion'],
      additionalProperties: false,
    },
  },
] as const;
