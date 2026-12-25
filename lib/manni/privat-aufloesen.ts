// ─── Privat-Aktionen vorbereiten: was NUR der Server weiß (19.12., Paket P6 „Privat“; Katalog lib/manni/aktionen/privat.ts) ───────────────
// `aktion_vorbereiten` ruft das hier für jede Aktion mit `bereich: 'privat'` — NACH der Feld-Prüfung, VOR der Karte:
//   · Art. 9: Aktionen aus `PRIVAT_GESUNDHEIT` (und Routinen der Kategorie Gesundheit/Erholung) nur mit der EIGENEN Einwilligung „An die KI geben“;
//   · Konto „nur Business“ bekommt keine Privat-Aktion (fail-closed, auch wenn die Sicht falsch mitkäme);
//   · Felder „setzt das System“: Person der Sitzung (Planer, Inhaber der Routine), die andere Person des Haushalts (Wertschätzung — nie ein Name
//     vom Modell), Kennung/Stand/Stammdaten des Eintrags (Kategorie, Sparziel, Einkaufsposten, Mensch) — was das Modell dort angab, fällt weg;
//   · den Stand des ganzen Bestands (Erholung, Körper-Profil, Alltag) hält der Katalog fest (`standDokument`) — erst NACH dieser Prüfung gelesen.
// Gelesen wird über die GET-Route der Oberfläche im Namen der Person (`x-make-user`, kein Dienstschlüssel) — dieselben Rechte, dieselbe Sicht
// („nur ich“ der anderen fehlt, ohne privaten Finanzzugang 403, Gesundheit nur die eigene; die Routen führen das Lese-Protokoll).
// Geschrieben wird hier NICHTS. Keine Namen, Beträge oder Gesundheitsangaben im Code.

import type { Fehlerklasse } from '@/lib/werkzeuge/vertrag';
import { klasseAusStatus } from '@/lib/werkzeuge/vertrag';
import type { AktionDef } from './aktionen/typen';
import { MENSCH_NOTIZ_MAX, PRIVAT_GESUNDHEIT, PRIVAT_SYSTEM_FELD, WOCHENCHECK_GESUNDHEIT, programmeAus } from './aktionen/privat';

export type PrivatAufloesung =
  | { ok: true; felder: Record<string, unknown> }
  | { ok: false; klasse: Fehlerklasse; fehler: string };

export const PRIVAT_OHNE_EINWILLIGUNG = 'Nicht vorbereitet: Gesundheitsangaben gehen nur mit der Einwilligung „An die KI geben“ an Manni (Einstellungen › Datenschutz › Gesundheit). Sag das ruhig und ohne Druck.';
export const WOCHENCHECK_OHNE_EINWILLIGUNG = 'Nicht vorbereitet: Gesundheit und Sport im Wochen-Check gehen nur mit den Einwilligungen „Gesundheitsdaten verarbeiten“ und „An die KI geben“ (Einstellungen › Datenschutz › Gesundheit). Ohne sie trag nur Beziehung und Routinen ein — sag das ruhig und ohne Druck.';
export const PRIVAT_KEIN_ZUGANG = 'Nicht vorbereitet: Dieses Konto hat keinen Privat-Bereich.';

/** Felder, die NUR der Server setzt — aus der Eingabe des Modells werden sie immer entfernt. */
const SYSTEM_FELDER = ['postenText', 'owner', 'planer', 'an', 'notizGanz', 'heute', 'katId', 'katTyp', 'katSortierung', 'zeilenStand', 'zielId', 'zielStand', 'termin', 'ritualId', 'ritualTitel', 'name'] as const;

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

/** GET der Route, wie ein Klick der Person sie liest. */
async function lesen(route: string, person: string): Promise<{ status: number; json: Record<string, unknown> }> {
  const { AKTION_ROUTEN } = await import('./aktion-werkzeug');
  const laden = AKTION_ROUTEN[route];
  const h = laden ? (await laden()).GET as Handler | undefined : undefined;
  if (typeof h !== 'function') return { status: 404, json: {} };
  const res = await h(new Request(`http://intern${route}`, { method: 'GET', headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}

const nein = (klasse: Fehlerklasse, fehler: string): PrivatAufloesung => ({ ok: false, klasse, fehler });
const nichtLesbar = (r: { status: number; json: Record<string, unknown> }): PrivatAufloesung =>
  nein(klasseAusStatus(r.status), `Nicht vorbereitet: ${String(r.json.fehler ?? r.json.error ?? `nicht lesbar (${r.status})`).slice(0, 300)}`);
const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);
const gleich = (a: unknown, b: unknown) => String(a ?? '').trim().toLocaleLowerCase('de') === String(b ?? '').trim().toLocaleLowerCase('de');

/** Aktionen auf einen bestehenden Eintrag der eigenen Erholung: Liste im Bestand, Feld mit der Kennung, Wort für den Satz. */
const BEZUG_ERHOLUNG: Readonly<Record<string, readonly [string, string, string]>> = {
  erholung_programm_aendern: ['programme', 'programm', 'Dieses Programm'],
  erholung_behandlung_termin: ['behandlungen', 'behandlung', 'Diese Behandlungsserie'],
  gesundheitsplan_stufe: ['plaene', 'plan', 'Diesen Gesundheitsplan'],
  gesundheitsplan_checkin: ['plaene', 'plan', 'Diesen Gesundheitsplan'],
  gesundheitsplan_status: ['plaene', 'plan', 'Diesen Gesundheitsplan'],
};

export async function privatAufloesen(def: AktionDef, ein: Readonly<Record<string, unknown>>, person: string): Promise<PrivatAufloesung> {
  const f: Record<string, unknown> = { ...ein };
  // 19.12. (Runde 2, FEHLER): entfernt wird ein System-Feld nur, wo es für DIESE Aktion ein System-Feld ist (oder gar nicht zu ihr gehört). Vorher fiel
  // `an` bei JEDER Privat-Aktion weg — bei `fixkosten_markieren` ist `an` aber die Angabe der Person („Marke wegnehmen“ = an: false): die Karte setzte
  // die Marke, statt sie zu nehmen.
  for (const k of SYSTEM_FELDER) if (!(k in def.felder) || def.felder[k].beschreibung === PRIVAT_SYSTEM_FELD) delete f[k];
  if (def.id === 'familie_wertschaetzung') delete f.datum;

  const [{ kontoSicht }, { modusErlaubt }] = await Promise.all([import('@/lib/zugang/konto-sicht-server'), import('./modus')]);
  if (!modusErlaubt('privat', await kontoSicht(person).catch(() => null))) return nein('rechte', PRIVAT_KEIN_ZUGANG);

  // 23.12.: Wochen-Check mit Gesundheit/Sport (Art. 9) nur mit (a) „verarbeiten“ UND (b) „An die KI geben“ — sonst keine Karte (die Route ließe die Werte
  // ohne (a) still fallen; Manni sagt es lieber vorher klar).
  if (def.id === 'familie_wochencheck_eintragen' && WOCHENCHECK_GESUNDHEIT.some(b => f[b] !== undefined)) {
    const { gesundheitAnKi, gesundheitVerarbeitungErlaubt } = await import('@/lib/datenschutz/gesundheit-einwilligung');
    if (!(await gesundheitVerarbeitungErlaubt(person)) || !(await gesundheitAnKi(person))) return nein('sperre', WOCHENCHECK_OHNE_EINWILLIGUNG);
  }
  const gesundheit = PRIVAT_GESUNDHEIT.has(def.id) || (def.id === 'routine_privat_anlegen' && (f.kategorie === 'gesundheit' || f.kategorie === 'erholung'));
  if (gesundheit) {
    const { gesundheitAnKi } = await import('@/lib/datenschutz/gesundheit-einwilligung');
    if (!(await gesundheitAnKi(person))) return nein('sperre', PRIVAT_OHNE_EINWILLIGUNG);
  }
  const { localDay } = await import('@/lib/zeit');

  // Erholung zu einem Programm: das Programm muss es im EIGENEN Bestand geben.
  if (PRIVAT_GESUNDHEIT.has(def.id)) {
    if (def.id === 'erholung_einheit' && f.programm !== undefined) {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const programme = liste((r.json.erholung as { programme?: unknown } | null)?.programme);
      if (!programme.some(p => p.id === f.programm)) return nein('nicht_gefunden', 'Nicht vorbereitet: Dieses Programm gibt es nicht — sieh mit routinen_lage (teil „erholung“) nach der Kennung.');
    }
    // 24.12.: Reha-Tagebuch — Plan (mit Check-in) und JEDES Programm müssen im EIGENEN Bestand stehen; sonst keine Karte (nie halb).
    if (def.id === 'reha_tagebuch') {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const e = (r.json.erholung ?? {}) as Record<string, unknown>;
      const ids = new Set(liste(e.programme).map(p => p.id));
      if (programmeAus(f.programme).some(p => !ids.has(p))) return nein('nicht_gefunden', 'Nicht vorbereitet: Ein genanntes Programm gibt es nicht (mehr) — sieh mit gesundheit_lage teil „reha“ nach den Kennungen.');
      if (f.plan !== undefined && !liste(e.plaene).some(p => p.id === f.plan)) return nein('nicht_gefunden', 'Nicht vorbereitet: Diesen Gesundheitsplan gibt es nicht (mehr) — sieh mit gesundheit_lage nach der Kennung.');
    }
    // 24.12. (Schmerz & Schübe): ändern/beenden nur einen Schub aus dem EIGENEN Protokoll; das Ende nie vor dem Beginn.
    if (def.id === 'reha_schub' && f.schub !== undefined) {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const x = liste(((r.json.erholung ?? {}) as Record<string, unknown>).schuebe).find(y => y.id === f.schub);
      if (!x) return nein('nicht_gefunden', 'Nicht vorbereitet: Diesen Schub gibt es nicht (mehr) — sieh mit gesundheit_lage teil „reha“ nach der Kennung.');
      if (f.ende !== undefined && String(f.ende) < String(f.beginn ?? x.beginn)) return nein('eingabe', 'Nicht vorbereitet: Das Ende läge vor dem Beginn des Schubs.');
    }
    // 24.12.: Programm anpassen, Behandlungstermin, Gesundheitspläne — der Eintrag muss im EIGENEN Bestand stehen (Kennung aus gesundheit_lage).
    if (BEZUG_ERHOLUNG[def.id]) {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const e = (r.json.erholung ?? {}) as Record<string, unknown>;
      const [liste_, feld, wort] = BEZUG_ERHOLUNG[def.id];
      const eintrag = liste(e[liste_]).find(x => x.id === f[feld]);
      if (!eintrag) return nein('nicht_gefunden', `Nicht vorbereitet: ${wort} gibt es nicht (mehr) — sieh mit gesundheit_lage nach der Kennung.`);
      if (def.id === 'gesundheitsplan_stufe') {
        if (f.stufe !== undefined && !liste(eintrag.stufen).some(x => x.id === f.stufe)) return nein('nicht_gefunden', 'Nicht vorbereitet: Diese Stufe gibt es in dem Plan nicht — sieh mit gesundheit_lage (teil „plaene“) nach der Kennung.');
        f.heute = localDay();
      }
      if (def.id === 'erholung_behandlung_termin') {
        // Ein Termin am selben Tag wird geändert (z. B. abgehakt), sonst kommt ein neuer dazu.
        const termin = liste(eintrag.termine).find(x => x.tag === f.tag);
        if (termin) f.termin = String(termin.id);
      }
    }
    // 25.12. (Karten zum Einrichten): Pausen im Arbeitstag — die Route verlangt alle vier Werte; was die Person nicht nennt, bleibt wie im EIGENEN Bestand.
    if (def.id === 'erholung_einstellungen' && ['pausen', 'pausenAlleMin', 'pausenVon', 'pausenBis'].some(k => f[k] !== undefined)) {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const alt = (((r.json.erholung ?? {}) as Record<string, unknown>).einstellungen ?? {}) as { pausen?: { an?: unknown; alleMin?: unknown; von?: unknown; bis?: unknown } };
      const p = alt.pausen ?? {};
      if (f.pausen === undefined) f.pausen = p.an === true;
      if (f.pausenAlleMin === undefined && typeof p.alleMin === 'number') f.pausenAlleMin = p.alleMin;
      if (f.pausenVon === undefined && typeof p.von === 'string') f.pausenVon = p.von;
      if (f.pausenBis === undefined && typeof p.bis === 'string') f.pausenBis = p.bis;
      if (String(f.pausenVon ?? '09:00') >= String(f.pausenBis ?? '17:00')) return nein('eingabe', 'Nicht vorbereitet: Der Arbeitstag beginnt dann nicht vor seinem Ende — nenne von und bis.');
    }
    // Ernährungsprofil: immer das EIGENE (die Route nimmt ohne `person` die Person der Sitzung). Ein neues Profil bekommt den Vornamen aus dem Konto.
    if (def.id === 'ernaehrung_profil') {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const ich = String(r.json.ich ?? person);
      if (!liste(r.json.profile).some(p => p.person === ich)) {
        const n = liste(r.json.personen).find(p => p.id === ich)?.name;
        if (typeof n === 'string' && n.trim()) f.name = n.trim().slice(0, 60);
      }
    }
    // Sport-Einstieg nur, solange er offen ist — danach setzt die Karte keine Vorschlagswoche mehr über einen gepflegten Plan.
    if (def.id === 'sport_einstieg') {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const e = ((r.json.stand ?? {}) as { einstieg?: { fertig?: unknown } }).einstieg;
      if (e?.fertig === true) return nein('eingabe', 'Nicht vorbereitet: Der Sport-Einstieg ist schon abgeschlossen — ein neues Ziel geht mit sport_ziel, den Wochenplan ändert die Person in der Oberfläche.');
      f.heute = localDay();
    }
    return { ok: true, felder: f };
  }

  switch (def.id) {
    case 'einkauf_abhaken': {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const p = liste(r.json.einkauf).find(x => x.id === f.id);
      if (!p) return nein('nicht_gefunden', 'Nicht vorbereitet: Diesen Posten gibt es nicht (mehr) — sieh mit einkauf_lage nach der Kennung.');
      f.postenText = String(p.text ?? '').slice(0, 200);
      return { ok: true, felder: f };
    }
    case 'routine_privat_anlegen':
      f.owner = person;
      return { ok: true, felder: f };
    case 'familie_date': {
      f.planer = person;
      if (f.idee !== undefined) {
        const r = await lesen(def.route, person);
        if (r.status >= 400) return nichtLesbar(r);
        if (!liste((r.json.familie as { ideen?: unknown } | undefined)?.ideen).some(i => i.id === f.idee)) return nein('nicht_gefunden', 'Nicht vorbereitet: Diese Date-Idee gibt es für dich nicht — sieh mit familie_lage (teil „listen“) nach der Kennung.');
      }
      return { ok: true, felder: f };
    }
    case 'familie_wertschaetzung': {
      const [{ haushaltFuer }, { mitgliederVon }] = await Promise.all([import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/familie/zukunft-server')]);
      const z = await haushaltFuer(person);
      if (!z?.haushalt) return nein('rechte', 'Nicht vorbereitet: Familie & Partnerschaft gibt es nur für Konten mit Haushalt.');
      // Nur Personen, die Familie & Partnerschaft selbst sehen (ein Konto „nur Business“ im selben Haushalt zählt nicht).
      const andere: string[] = [];
      for (const m of await mitgliederVon(z.haushalt)) if (m.person !== person && (await haushaltFuer(m.person))) andere.push(m.person);
      if (andere.length !== 1) return nein('eingabe', andere.length ? 'Nicht vorbereitet: Im Haushalt sind mehrere andere Personen — an wen die Wertschätzung geht, wählt die Person in der Oberfläche.' : 'Nicht vorbereitet: Im Haushalt gibt es keine zweite Person.');
      f.an = andere[0];
      f.datum = localDay();
      return { ok: true, felder: f };
    }
    case 'mensch_notiz': {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const m = liste((r.json.familie as { menschen?: unknown } | undefined)?.menschen).find(x => x.id === f.id);
      if (!m) return nein('nicht_gefunden', 'Nicht vorbereitet: Diesen Menschen gibt es für dich nicht — sieh mit familie_lage (teil „menschen“) nach der Kennung.');
      const heute = localDay();
      f.heute = heute;
      if (f.notiz) {
        const alt = typeof m.notiz === 'string' ? m.notiz.trim() : '';
        const ganz = `${alt ? `${alt}\n` : ''}${heute}: ${String(f.notiz)}`;
        if (ganz.length > MENSCH_NOTIZ_MAX) return nein('grenze', `Nicht vorbereitet: Die Notiz würde ${ganz.length} Zeichen lang (höchstens ${MENSCH_NOTIZ_MAX}) — bitte in der Oberfläche kürzen.`);
        f.notizGanz = ganz;
      }
      return { ok: true, felder: f };
    }
    case 'haushalt_budget': {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const { normal } = await import('@/lib/finanzen/haushalt/regeln');
      const alle = liste((r.json.stamm as { kategorien?: unknown } | undefined)?.kategorien);
      const treffer = alle.filter(k => normal(k.name) === normal(f.kategorie));
      if (treffer.length !== 1) return nein(treffer.length ? 'eingabe' : 'nicht_gefunden', `Nicht vorbereitet: ${treffer.length ? 'Mehrere Kategorien heißen so' : 'Diese Kategorie gibt es nicht'} — vorhanden: ${alle.map(k => String(k.name)).join(', ').slice(0, 600) || 'keine'}.`);
      const k = treffer[0];
      if (k.typ === 'umbuchung') return nein('eingabe', 'Nicht vorbereitet: Umbuchungs-Kategorien tragen kein Budget.');
      Object.assign(f, { kategorie: String(k.name), katId: String(k.id), katTyp: k.typ === 'einnahme' ? 'einnahme' : 'ausgabe', katSortierung: Number.isFinite(Number(k.sortierung)) ? Number(k.sortierung) : 100, zeilenStand: Number(k.stand) });
      if (!Number.isFinite(f.zeilenStand as number)) return nein('intern', 'Nicht vorbereitet: Der Stand der Kategorie ist nicht lesbar.');
      return { ok: true, felder: f };
    }
    // 24.12. (Ausbau mt): Prüfliste der Entflechtung — nur mit privatem Finanzzugang, nur ein Posten, den die Liste gerade zeigt, nur eine Aktion,
    // die die Liste für ihn anbietet (`behalten` schreibt nichts → keine Karte). Die Route prüft beim Ja erneut (Rechnungsschutz 409).
    case 'haushalt_pruefliste': {
      const { privatFinanzZugangFuer } = await import('@/lib/finanzen/haushalt/zugriff');
      if (!(await privatFinanzZugangFuer(person).catch(() => null))) return nein('rechte', 'Nicht vorbereitet: Die Prüfliste gibt es nur mit Zugang zu den privaten Finanzen.');
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const posten = liste(r.json.posten).find(x => x.quelle === f.quelle && x.id === f.id);
      // Nicht gefunden → die Liste als Kennungen (Quelle:Kennung · mögliche Aktionen), nie Titel/Empfänger (können Namen Dritter tragen).
      if (!posten) {
        const alle = liste(r.json.posten);
        return nein('nicht_gefunden', `Nicht vorbereitet: Diesen Posten zeigt die Prüfliste nicht (mehr). Offen (${alle.length}): ${alle.slice(0, 40).map(x => `${String(x.quelle)}:${String(x.id)} (${(Array.isArray(x.aktionen) ? x.aktionen : []).map(String).filter(a => a !== 'behalten').join('/') || '—'})`).join(', ').slice(0, 1500) || 'keine'}.`);
      }
      const erlaubt = (Array.isArray(posten.aktionen) ? posten.aktionen : []).map(String).filter(a => a !== 'behalten');
      if (!erlaubt.includes(String(f.aktion))) return nein('eingabe', `Nicht vorbereitet: Für diesen Posten geht nur ${erlaubt.join(' · ') || 'behalten (schreibt nichts)'}.`);
      // Für die Karte nur die Stelle (`unter`, ein fester Text der Liste wie „Konto Privat im Finanzplan der Firmen“) — kein Titel/Empfänger.
      f.postenText = `${String(f.quelle)} ${String(f.id)}`.slice(0, 80);
      return { ok: true, felder: f };
    }
    case 'sparziel_einzahlen': {
      const r = await lesen(def.route, person);
      if (r.status >= 400) return nichtLesbar(r);
      const aktiv = liste(r.json.ziele).filter(z => z.archiviert !== true);
      const treffer = aktiv.filter(z => z.id === f.ziel || gleich(z.titel, f.ziel));
      if (treffer.length !== 1) return nein(treffer.length ? 'eingabe' : 'nicht_gefunden', `Nicht vorbereitet: ${treffer.length ? 'Mehrere Sparziele heißen so — nenne die Kennung' : 'Dieses Sparziel gibt es nicht'}. Vorhanden: ${aktiv.map(z => `${String(z.titel)} (${String(z.id)})`).join(', ').slice(0, 800) || 'keins'}.`);
      const z = treffer[0];
      Object.assign(f, { ziel: String(z.titel), zielId: String(z.id), zielStand: String(z.geaendert ?? '') });
      if (!f.zielStand) return nein('intern', 'Nicht vorbereitet: Der Stand des Sparziels ist nicht lesbar.');
      return { ok: true, felder: f };
    }
    // 24.12. (Ausbau Kalender & Planung): das Ritual muss es in der Familie der Person geben — Titel oder Kennung, nur eindeutig, nie geraten.
    case 'ritual_gehalten': {
      const r = await lesen('/api/familie', person);
      if (r.status >= 400) return nichtLesbar(r);
      const alle = liste((r.json.familie as { rituale?: unknown } | undefined)?.rituale).filter(x => !x.archiviertAm);
      const genau = alle.filter(x => x.id === f.ritual);
      const treffer = genau.length ? genau : alle.filter(x => gleich(x.titel, f.ritual));
      if (treffer.length !== 1) return nein(treffer.length ? 'eingabe' : 'nicht_gefunden', `Nicht vorbereitet: ${treffer.length ? 'Mehrere Rituale heißen so — nenne die Kennung' : 'Dieses Ritual gibt es nicht'}. Vorhanden: ${alle.map(x => `${String(x.titel)} (${String(x.id)})`).join(', ').slice(0, 800) || 'keins'}.`);
      Object.assign(f, { ritualId: String(treffer[0].id), ritualTitel: String(treffer[0].titel ?? '').slice(0, 120) });
      return { ok: true, felder: f };
    }
    default:
      return { ok: true, felder: f };
  }
}
