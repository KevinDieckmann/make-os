// ─── Manni: Follow-up-Regel („schick ihm nach 3 Tagen ein Follow-up, falls er nicht antwortet“) — 19.12.2026 ────────────────────────
// Entscheidung des Inhabers 19.12. (Wahl „Automatisch, Text vorab freigegeben“) — dokumentierte Ausnahme von der Eisernen Regel 3; die Regeln
// stehen in lib/crm/followup-regel.ts, der Versand allein in lib/crm/followup-regel-server.ts (`regelStufeAbarbeiten`). Hier nur das Gespräch:
//   1. `followup_regel_vorbereiten` (Vertrag `vorschlag`): legt EINE Karte der Stapel-Art „followup-regel“ — sie zeigt unübersehbar „wird am <Datum>
//      automatisch gesendet, wenn bis dahin keine Antwort da ist“ und je Stufe den GANZEN Text. Es legt keine Regel an und sendet nichts.
//      Empfänger NUR ein Kontakt der Kartei (Kennung; die Adresse liest der Server), Absender ein eigenes Business-Postfach — dieselben Prüfungen wie
//      die neue Mail (`empfaengerPruefen`, `absenderWaehlen` aus lib/manni/mail-neu.ts: Art. 18, Werbesperre, rote Mail-Ampel, gültige Adresse).
//   2. Die Freigabe (`FOLLOWUP_REGEL_STAPEL_ART`): NUR der Klick der Person in ihrer eigenen Sitzung (Karte `rechte: 'aussen'` → nie Dienstweg, Kanal,
//      Ja per Wort, nie ohne Stand; zusätzlich prüft die Art `opt.sitzung`). „Ändern & freigeben“ ändert nur Betreff und Text je Stufe; was die
//      Person dabei freigibt, wird als Fingerabdruck an der Regel festgehalten. Erst dann entsteht die Regel (`regelAnlegen`).
//   3. `followup_regeln_lage` (lesen): die EIGENEN Regeln — Kennungen, Daten, Zustände, eigener Betreff; nie Mailtext, nie eine Adresse.
//   4. `followup_regel_abbrechen` (intern): eine eigene Regel bis zum Senden abbrechen.
// Nur Business; ein Konto „nur Business“ (kein volles Mitglied) legt keine automatische Regel an. Wächter: tests/followup-regel-server.test.ts.
// 22.12.: Stufen-Art `anruf` (am Stichtag nur ein Follow-up „Anrufen“, nie eine Mail, nie automatisch telefoniert) und Anker `ab: 'angebot:<id>'`
// (Stichtage ab dem Versand eines Angebots). Die Karte gilt, solange kein Stichtag, den sie zeigt, vorbei ist (vorher: nur am Tag des Vorbereitens).

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { StapelArtFreigabe } from '@/lib/manni/stapel-arten';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { istKontaktKennung } from '@/lib/kennung';
import { POSTFACH_ID } from '@/lib/postfach/typen';
import { localDay, tagVon } from '@/lib/zeit';
import { FOLLOWUP_REGEL, abAusEingabe, angebotAnker, istAnruf, regelNachher, stichtag, stufenFeld, stufenPruefen, uhrzeitOk, type RegelAnker, type StufenEingabe } from '@/lib/crm/followup-regel';

export const FOLLOWUP_REGEL_WERKZEUG = 'followup_regel_vorbereiten';
export const FOLLOWUP_REGELN_LAGE = 'followup_regeln_lage';
export const FOLLOWUP_REGEL_ABBRECHEN = 'followup_regel_abbrechen';
/** Gruppe „kontakte“: Business (lib/manni/bereich.ts `BUSINESS_GRUPPEN`), KI-Kategorie „crm“ (lib/datenschutz/ki-werkzeuge.ts). */
export const FOLLOWUP_REGEL_GRUPPE = 'kontakte';
export const FOLLOWUP_REGEL_ART = 'followup-regel';

const KEINE_PERSON = 'Keine Person — eine Follow-up-Regel gibt es nur für eine angemeldete Person.';
const NUR_HAUSHALT = 'Nur im Haushalt des Inhabers.';
export const REGEL_NUR_BUSINESS = 'Nicht vorbereitet: Follow-up-Regeln gehören zum Business — im Modus Privat gibt es sie nicht. Wechsle oben auf Business, dann geht es.';
export const REGEL_NUR_KONTAKT = 'Nicht vorbereitet: Empfänger ist immer ein Kontakt der Kartei — nenne seine Kennung (crm_suche), nie eine Mail-Adresse.';
export const REGEL_NUR_VOLL = 'Automatische Follow-ups geben nur Inhaber und volle Mitglieder frei — für dieses Konto nicht verfügbar. Eine einzelne Mail kannst du mit mail_neu_vorbereiten als Karte vorbereiten.';
export const REGEL_NUR_SITZUNG = 'Eine Follow-up-Regel gibt nur die Person selbst per Klick in ihrer eigenen Sitzung frei — nie über Telegram, WhatsApp oder den Dienstweg. Nichts angelegt.';

/** Darf diese Person eine automatische Regel haben? Im Haushalt UND Inhaber bzw. volles Mitglied (lib/zugang/steuern.ts) — fail-closed. */
async function darf(person: string): Promise<'ok' | 'haushalt' | 'voll'> {
  const [{ personImHaushaltDesInhabers }, { darfSteuern }] = await Promise.all([import('@/lib/zugang/haushalt-inhaber'), import('@/lib/zugang/steuern')]);
  if (!(await personImHaushaltDesInhabers(person).catch(() => false))) return 'haushalt';
  return (await darfSteuern(person).catch(() => false)) ? 'ok' : 'voll';
}

/** Den Anker aus einem Angebot lesen (Markttraktion, nur zur Prüfung — kein Inhalt an das Modell außer Nummer und Tag). */
async function angebotAnkerLesen(angebotId: string, kontaktId: string): Promise<ReturnType<typeof angebotAnker>> {
  const [{ ladeCrm }, { karteiFuerPruefung }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/manni/crm-sicht')]);
  const [crm, kartei] = await Promise.all([ladeCrm(), karteiFuerPruefung()]);
  const k = kartei.find(x => x.id === kontaktId);
  if (!k) return { ok: false, status: 404, fehler: 'Diesen Kontakt gibt es in der Kartei nicht (mehr).' };
  return angebotAnker((crm.angebote ?? []).find(x => x.id === angebotId), { id: k.id, ...(k.firmaId ? { firmaId: k.firmaId } : {}) }, tagVon);
}

// ── Vorbereiten: nur die Karte ──────────────────────────────────────────────────────────────────────────────────────────────────────

async function vorbereiten(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const d = await darf(person);
  if (d === 'haushalt') return fehlschlag('rechte', NUR_HAUSHALT);
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', REGEL_NUR_BUSINESS);
  if (d === 'voll') return fehlschlag('rechte', REGEL_NUR_VOLL);
  // Nie eine freie Adresse — das Schema kennt kein Feld dafür, und im Feld `kontakt` zählt nur die Kennung.
  for (const f of ['an', 'cc', 'bcc', 'email', 'adresse', 'empfaenger']) if (input[f] !== undefined) return fehlschlag('eingabe', REGEL_NUR_KONTAKT);
  const kontakt = typeof input.kontakt === 'string' ? input.kontakt.trim() : '';
  if (!kontakt) return fehlschlag('eingabe', 'kontakt fehlt — die Kennung des Kontakts aus der Kartei (crm_suche).');
  if (!istKontaktKennung(kontakt)) return fehlschlag('eingabe', REGEL_NUR_KONTAKT);
  const st = stufenPruefen(input.stufen);
  if (!st.ok) return fehlschlag(st.status === 413 ? 'grenze' : 'eingabe', st.fehler);
  const nurWerktags = input.nur_werktags !== false;
  const postfach = typeof input.postfach === 'string' && input.postfach.trim() ? input.postfach.trim() : undefined;
  const ab = abAusEingabe(input.ab);
  if (!ab.ok) return fehlschlag('eingabe', ab.fehler);

  const { empfaengerPruefen, absenderWaehlen } = await import('@/lib/manni/mail-neu');
  const e = await empfaengerPruefen(kontakt);
  if (!e.ok) return fehlschlag(e.klasse, e.fehler);
  const a = await absenderWaehlen(person, postfach);
  if (!a.ok) return fehlschlag(a.klasse, a.fehler);

  const heute = localDay();
  // Anker: ab dem Versand eines Angebots dieses Kontakts (bzw. seiner Firma) — sonst ab heute wie bisher.
  let anker: RegelAnker | null = null;
  if (ab.angebot) {
    const g = await angebotAnkerLesen(ab.angebot, e.e.kontakt);
    if (!g.ok) return fehlschlag(g.status === 404 ? 'nicht_gefunden' : 'konflikt', g.fehler);
    anker = g.anker;
  }
  const basis = anker?.tag ?? heute;
  const faellig = st.stufen.map(s => stichtag(basis, s.tage, nurWerktags));
  const vorbei = faellig.findIndex(f => f < heute);
  if (vorbei >= 0) return fehlschlag('eingabe', `Stufe ${vorbei + 1} läge am ${faellig[vorbei]} — schon vorbei (gerechnet ab dem Versand des Angebots am ${basis}). Mehr Tage wählen oder ohne ab (ab heute). Nichts vorbereitet.`);

  const { schalterLesen } = await import('@/lib/crm/followup-regel-server');
  const automatik = await schalterLesen().then(s => s.an, () => false);
  const fremd = kontext?.zoe?.fremdGelesen === true;
  const eingabe: Record<string, unknown> = {
    _kontakt: e.e.kontakt, _an: [e.e.adresse], _postfach: a.a.id, _tage: st.stufen.map(s => s.tage), _nurWerktags: nurWerktags, _automatik: automatik, _heute: heute,
    _arten: st.stufen.map(s => (istAnruf(s) ? 'anruf' : 'mail')), _uhrzeiten: st.stufen.map(s => s.uhrzeit ?? ''), _anker: basis,
    ...(anker ? { _ab: anker.id, ...(anker.nummer ? { _abNummer: anker.nummer } : {}) } : {}),
  };
  st.stufen.forEach((s, i) => { eingabe[stufenFeld('betreff', i + 1)] = s.betreff; eingabe[stufenFeld('text', i + 1)] = s.text; });
  const { lege } = await import('@/lib/manni/stapel');
  const titel = automatik ? 'Follow-up-Regel: wird automatisch gesendet, wenn keine Antwort kommt' : 'Follow-up-Regel: wird am Stichtag als Karte vorgelegt';
  const v = await lege({
    werkzeug: FOLLOWUP_REGEL_WERKZEUG, gruppe: FOLLOWUP_REGEL_GRUPPE, titel: fremd ? `Prüfen · ${titel}` : titel,
    nachher: regelNachher({ name: e.e.name, adresse: e.e.adresse, absender: a.a.name, absenderAdresse: a.a.adresse, stufen: st.stufen.map((s, i) => ({ ...s, faellig: faellig[i] })), automatik, nurWerktags, ...(anker ? { ab: anker } : {}) }),
    eingabe, person, quelle: 'gespraech', bezug: { art: FOLLOWUP_REGEL_ART, id: e.e.kontakt },
    // Außenwirkung: nur der Klick aus der eigenen Sitzung gibt frei (lib/manni/freigabe-schutz.ts).
    rechte: 'aussen', ...(fremd ? { fremdGelesen: true as const } : {}),
  }, { gespraech: 'business' });
  const { adresseMaskiert } = await import('@/lib/zugang/konten');
  const anrufe = st.stufen.filter(s => istAnruf(s)).length;
  const anrufSatz = anrufe ? ` Anruf-Stufen (${anrufe}): am Stichtag liegt nur ein Follow-up „Anrufen“ bei der Person — es wird nie automatisch telefoniert und keine Mail gesendet.` : '';
  const abSatz = anker ? ` Stichtage gerechnet ab dem Versand des Angebots ${anker.nummer ?? anker.id} am ${anker.tag}.` : '';
  const wie = automatik
    ? `Gibt die Person die Karte frei, geht am Stichtag GENAU der freigegebene Text von selbst hinaus (${nurWerktags ? 'werktags 8–18 Uhr' : 'tagsüber'}), wenn bis dahin keine Antwort da ist; eine Antwort stoppt alle folgenden Stufen.`
    : 'Automatische Follow-ups sind in dieser Instanz AUSGESCHALTET (Einstellung des Inhabers): am Stichtag liegt die Mail als Karte zum Klick bereit, wenn bis dahin keine Antwort da ist — sag das der Person so.';
  return brauchtFreigabe(`VORBEREITET, NICHT ANGELEGT UND NICHT GESENDET — Follow-up-Regel für Kontakt ${e.e.kontakt} (${adresseMaskiert(e.e.adresse)}), ${st.stufen.length} Stufe${st.stufen.length === 1 ? '' : 'n'} (Stichtag ${faellig.join(', ')}), aus dem Postfach ${a.a.id}.${abSatz}${anrufSatz} Karte ${v.id} wartet im Freigabe-Stapel; freigegeben wird NUR per Klick der Person an der Karte (nicht per Wort, nicht über Telegram/WhatsApp), Betreff und Text kann sie dort ändern. ${wie} Behaupte NICHT, die Regel laufe schon.`, v.id);
}

// ── Die Freigabe: nur der Klick aus der eigenen Sitzung legt die Regel an ───────────────────────────────────────────────────────────

/** Die gespeicherte Eingabe einer Karte (aus dem Bestand, nicht vom Modell). Rein. */
export function regelEingabe(v: { eingabe?: Record<string, unknown> | null }): { kontakt: string; an: string; postfach: string; tage: number[]; nurWerktags: boolean; automatik: boolean; heute: string; anker: string; ab: string | null; stufen: StufenEingabe[] } | null {
  const e = v.eingabe ?? {};
  const an = Array.isArray(e._an) && e._an.length === 1 && typeof e._an[0] === 'string' ? e._an[0] : '';
  if (typeof e._kontakt !== 'string' || !istKontaktKennung(e._kontakt) || !an || typeof e._postfach !== 'string' || !POSTFACH_ID.test(e._postfach)) return null;
  const tage = Array.isArray(e._tage) && e._tage.length >= 1 && e._tage.length <= FOLLOWUP_REGEL.stufenMax && e._tage.every(t => typeof t === 'number') ? e._tage as number[] : null;
  if (!tage || typeof e._heute !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e._heute)) return null;
  // Altbestand (Karten vor dem 22.12.) ohne `_arten`/`_anker`: alles Mail-Stufen, Anker = Tag des Vorbereitens.
  const arten = Array.isArray(e._arten) ? e._arten : null;
  if (arten && (arten.length !== tage.length || !arten.every(x => x === 'mail' || x === 'anruf'))) return null;
  const uhrzeiten = Array.isArray(e._uhrzeiten) ? e._uhrzeiten : [];
  const anker = e._anker === undefined ? e._heute : e._anker;
  if (typeof anker !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(anker)) return null;
  const ab = typeof e._ab === 'string' && e._ab ? e._ab : null;
  const stufen: StufenEingabe[] = [];
  for (let i = 0; i < tage.length; i++) {
    const betreff = e[stufenFeld('betreff', i + 1)], text = e[stufenFeld('text', i + 1)];
    if (typeof betreff !== 'string' || typeof text !== 'string') return null;
    const anruf = arten?.[i] === 'anruf';
    const uhrzeit = anruf ? uhrzeitOk(uhrzeiten[i]) : null;
    stufen.push({ tage: tage[i], betreff, text, ...(anruf ? { art: 'anruf' as const, ...(uhrzeit ? { uhrzeit } : {}) } : {}) });
  }
  return { kontakt: e._kontakt, an, postfach: e._postfach, tage, nurWerktags: e._nurWerktags !== false, automatik: e._automatik === true, heute: e._heute, anker, ab, stufen };
}

type ArtNein = { ok: false; status: 400 | 403 | 404 | 409 | 413; fehler: string };
const artNein = (status: ArtNein['status'], fehler: string): ArtNein => ({ ok: false, status, fehler });

export const FOLLOWUP_REGEL_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (vIn, person, opt) => {
    if (!person) return artNein(403, NUR_HAUSHALT);
    const d = await darf(person);
    if (d === 'haushalt') return artNein(403, NUR_HAUSHALT);
    if (d === 'voll') return artNein(403, REGEL_NUR_VOLL);
    // Nie über den Dienstweg oder einen Kanal — auch wenn ein Aufrufer die Prüfung der Route ausließe.
    if (opt?.sitzung !== true) return artNein(403, REGEL_NUR_SITZUNG);
    const { beanspruche, entscheide, loslassen } = await import('@/lib/manni/stapel');
    const anspruch = await beanspruche(vIn.id, person, v => {
      if (v.bezug?.art !== FOLLOWUP_REGEL_ART || v.werkzeug !== FOLLOWUP_REGEL_WERKZEUG) return { status: 404, fehler: 'Karte nicht gefunden.' };
      // Die Regel einer Person: nur sie selbst gibt frei — nie eine andere Person des Haushalts, nie ein personloser Vorschlag.
      if (v.person !== person) return { status: 403, fehler: 'Nur die Person, für die Manni die Follow-up-Regel vorbereitet hat, gibt sie frei.' };
      return null;
    });
    if (!anspruch.ok) return artNein(anspruch.status, anspruch.fehler);
    const v = anspruch.v;
    const los = async (r: ArtNein): Promise<ArtNein> => { await loslassen(v.id); return r; };
    try {
      const m = regelEingabe(v);
      if (!m) return await los(artNein(400, 'Die Karte ist unvollständig — nichts angelegt. Bitte ablehnen und neu vorbereiten.'));
      // Die Stichtage sind die, die die Karte ZEIGT (gerechnet ab ihrem Anker: Tag des Vorbereitens bzw. Versand des Angebots) — die Freigabe legt
      // genau sie fest. Bis 22.12. galt die Karte nur am Tag des Vorbereitens, weil die Regel die Tage ab dem Klick neu rechnete und sonst andere
      // Daten bekam als gezeigt; jetzt rechnet sie ab dem Anker der Karte. Grund bleibt nur: ein gezeigter Stichtag ist schon vorbei → neu vorbereiten.
      const heute = localDay();
      const vorbei = m.stufen.map(s => stichtag(m.anker, s.tage, m.nurWerktags)).find(f => f < heute);
      if (vorbei) return await los(artNein(409, `Ein Stichtag der Karte (${vorbei}) ist schon vorbei — bitte ablehnen und neu vorbereiten. Nichts angelegt.`));
      // „Ändern & freigeben“: nur Betreff und Text je Stufe (bei Anruf-Stufen die Notiz) — Empfänger, Postfach, Tage, Art und Uhrzeit bleiben, wie die Karte sie zeigt.
      const roh = m.stufen.map((s, i) => {
        const b = opt.eingabe?.[stufenFeld('betreff', i + 1)], t = opt.eingabe?.[stufenFeld('text', i + 1)];
        return { tage: s.tage, betreff: typeof b === 'string' ? b : s.betreff, text: typeof t === 'string' ? t : s.text, ...(s.art ? { art: s.art } : {}), ...(s.uhrzeit ? { uhrzeit: s.uhrzeit } : {}) };
      });
      const st = stufenPruefen(roh);
      if (!st.ok) return await los(artNein(st.status, `${st.fehler} Nichts angelegt.`));
      const geaendert = st.stufen.some((s, i) => s.betreff !== m.stufen[i].betreff || s.text !== m.stufen[i].text);
      // Regel ab einem Angebot: es muss beim Klick noch offen sein und denselben Versandtag tragen, den die Karte zeigt.
      let ab: RegelAnker | undefined;
      if (m.ab) {
        const g = await angebotAnkerLesen(m.ab, m.kontakt);
        if (!g.ok) return await los(artNein(g.status, `${g.fehler} Nichts angelegt.`));
        if (g.anker.tag !== m.anker) return await los(artNein(409, 'Das Angebot wurde seit dem Vorbereiten erneut versendet — die Stichtage der Karte stimmen nicht mehr. Bitte ablehnen und neu vorbereiten. Nichts angelegt.'));
        ab = g.anker;
      }
      const { empfaengerPruefen, absenderPruefen } = await import('@/lib/manni/mail-neu');
      const e = await empfaengerPruefen(m.kontakt, { adresse: m.an, fest: true });
      if (!e.ok) return await los(artNein(e.status, `${e.fehler.replace(/\s*Nichts gesendet\.?$/i, '')} Nichts angelegt.`));
      const a = await absenderPruefen(person, m.postfach);
      if (!a.ok) return await los(artNein(a.status === 400 ? 409 : a.status, `${a.fehler} Nichts angelegt — bitte ablehnen und neu vorbereiten.`));
      const { regelAnlegen } = await import('@/lib/crm/followup-regel-server');
      const r = await regelAnlegen({ person, kontaktId: m.kontakt, an: e.e.adresse, postfach: a.a.id, stufen: st.stufen, nurWerktags: m.nurWerktags, automatikLautKarte: m.automatik, karte: v.id, anker: m.anker, ...(ab ? { ab } : {}) });
      if (!r.ok) return await los(artNein(r.status, r.fehler));
      const tage = r.regel.stufen.map(s => (istAnruf(s) ? `${s.faellig} Anruf` : s.faellig)).join(', ');
      const ergebnis = r.regel.automatik
        ? `Follow-up-Regel angelegt: ${r.regel.stufen.length} Stufe${r.regel.stufen.length === 1 ? '' : 'n'} (Stichtag ${tage}) — geht automatisch hinaus, wenn bis dahin keine Antwort da ist. Abbrechen jederzeit.`
        : `Follow-up-Regel angelegt: ${r.regel.stufen.length} Stufe${r.regel.stufen.length === 1 ? '' : 'n'} (Stichtag ${tage}) — die Automatik ist aus, am Stichtag liegt eine Karte zum Klick bereit.`;
      const neueEingabe = geaendert ? { ...v.eingabe, ...Object.fromEntries(st.stufen.flatMap((s, i) => [[stufenFeld('betreff', i + 1), s.betreff], [stufenFeld('text', i + 1), s.text]])) } : null;
      await entscheide(v.id, 'freigegeben', { ergebnis, von: person, ausArbeit: true, ...(neueEingabe ? { eingabe: neueEingabe } : {}) });
      // Protokoll: nur Kennungen und Feldnamen — nie Adresse, Betreff oder Text.
      const { notiere } = await import('@/lib/manni/protokoll');
      await notiere({ werkzeug: FOLLOWUP_REGEL_WERKZEUG, gruppe: FOLLOWUP_REGEL_GRUPPE, risiko: 'freigabe', eingabe: { vorschlagId: v.id, regel: r.regel.id }, felder: ['stufen', r.regel.automatik ? 'automatik' : 'karte-am-stichtag', ...(geaendert ? ['geaendert'] : [])], ergebnis, ok: true, quelle: 'stapel', person, ruecknahme: null });
      return { ok: true, text: ergebnis };
    } catch (err) {
      await loslassen(v.id);
      return artNein(409, `Nicht angelegt (${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}). Die Karte bleibt offen.`);
    }
  },
};

// ── Lesen und Abbrechen ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function lage(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if ((await darf(person)) === 'haushalt') return fehlschlag('rechte', NUR_HAUSHALT);
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', REGEL_NUR_BUSINESS);
  const kontakt = typeof input.kontakt === 'string' && input.kontakt.trim() ? input.kontakt.trim() : undefined;
  if (kontakt && !istKontaktKennung(kontakt)) return fehlschlag('eingabe', 'kontakt ist die Kennung eines Kontakts (c-…) — oder weglassen für alle eigenen Regeln.');
  const { regelnLageFuer, schalterLesen } = await import('@/lib/crm/followup-regel-server');
  const [regeln, schalter] = await Promise.all([regelnLageFuer(person, { ...(kontakt ? { kontaktId: kontakt } : {}), nurAktiv: input.alle !== true }), schalterLesen().then(s => s.an, () => false)]);
  const kopf = `Follow-up-Regeln (nur deine eigenen): ${regeln.length}${input.alle === true ? '' : ' laufend'}. Automatische Follow-ups in dieser Instanz: ${schalter ? 'AN' : 'AUS (am Stichtag Karte zum Klick)'}.`;
  if (!regeln.length) return erfolg(kopf);
  // Nur Kennungen, Daten, Zustände und der eigene Betreff — kein Mailtext, keine Adresse, kein Name.
  const zeilen = regeln.slice(0, 40).map(r => `${r.id} · Kontakt ${r.kontakt} · ${r.zustand}${r.automatik ? ' · automatisch' : ' · als Karte'} · angelegt ${r.angelegt}${r.ab ? ` · ab Angebot ${r.ab.nummer ?? r.ab.id} (${r.ab.tag})` : ''}${r.ende ? ` · beendet ${r.ende.am.slice(0, 10)}` : ''}\n${r.stufen.map(s => `   Stufe ${s.nr}: ${s.faellig}${s.uhrzeit ? ` ${s.uhrzeit}` : ''} · ${s.art === 'anruf' ? 'Anruf' : 'Mail'} · ${s.zustand}${s.gesendetAm ? ` am ${s.gesendetAm.slice(0, 10)}` : ''}${s.art === 'anruf' ? '' : ` · Betreff „${s.betreff}“`}`).join('\n')}`);
  return erfolg(`${kopf}\n${zeilen.join('\n')}${regeln.length > 40 ? `\n… und ${regeln.length - 40} weitere (mit kontakt eingrenzen).` : ''}`);
}

async function abbrechen(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if ((await darf(person)) === 'haushalt') return fehlschlag('rechte', NUR_HAUSHALT);
  if (kontext?.sicht === 'privat') return fehlschlag('rechte', REGEL_NUR_BUSINESS);
  const { regelAbbrechen } = await import('@/lib/crm/followup-regel-server');
  const r = await regelAbbrechen(person, input.regel);
  if (!r.ok) return fehlschlag(r.status === 404 ? 'nicht_gefunden' : 'eingabe', r.fehler);
  return erfolg(r.schon ? `Die Regel ${r.lage.id} war schon beendet (${r.lage.zustand}) — nichts geändert.` : `Follow-up-Regel ${r.lage.id} abgebrochen — es geht nichts mehr von selbst hinaus; die offenen Follow-ups dazu sind abgesagt.`);
}

export const FOLLOWUP_REGEL_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof vorbereiten }> = {
  [FOLLOWUP_REGEL_WERKZEUG]: { gruppe: FOLLOWUP_REGEL_GRUPPE, lauf: vorbereiten },
  [FOLLOWUP_REGELN_LAGE]: { gruppe: FOLLOWUP_REGEL_GRUPPE, lauf: lage },
  [FOLLOWUP_REGEL_ABBRECHEN]: { gruppe: FOLLOWUP_REGEL_GRUPPE, lauf: abbrechen },
};

export const FOLLOWUP_REGEL_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei, weil es NUR eine Karte in den Stapel legt (wie mail_neu_vorbereiten) — die Regel entsteht erst auf den Klick an der Karte.
  [FOLLOWUP_REGEL_WERKZEUG]: { gruppe: FOLLOWUP_REGEL_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Follow-up-Regel vorbereiten', nachher: 'Regel als Karte zum Freigeben — angelegt wird sie erst per Klick' }) },
  [FOLLOWUP_REGELN_LAGE]: { gruppe: FOLLOWUP_REGEL_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Eigene Follow-up-Regeln lesen', nachher: '' }) },
  // Frei: Abbrechen nimmt nur eine eigene, noch nicht gesendete Automatik zurück (die sichere Richtung).
  [FOLLOWUP_REGEL_ABBRECHEN]: { gruppe: FOLLOWUP_REGEL_GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: 'Follow-up-Regel abbrechen', nachher: String(i.regel ?? '').slice(0, 60) }) },
};

export const FOLLOWUP_REGEL_WERKZEUG_DEFS = [
  {
    name: FOLLOWUP_REGEL_WERKZEUG,
    description: 'Bereitet eine Follow-up-REGEL an EINEN Kontakt der Kartei vor: „schick ihm nach 3 (oder 5) Tagen ein Follow-up, falls er nicht antwortet“. Legt NUR eine Karte in den Freigabe-Stapel — es legt keine Regel an und sendet nichts. Gibt die Person die Karte per Klick frei, geht am Stichtag GENAU der freigegebene Text von selbst aus ihrem Business-Postfach hinaus, wenn bis dahin keine Antwort da ist (ist die Automatik in der Instanz ausgeschaltet, liegt dann stattdessen eine Karte zum Klick bereit — die Antwort des Werkzeugs sagt, was gilt). Schreib je Stufe betreff und text FERTIG, in den Worten und der Anrede der Person, ohne Platzhalter — am Stichtag wird nichts mehr eingesetzt oder umformuliert. Bis zu 3 Stufen (z. B. Tag 3 Mail und Tag 7 Anruf), jede Mail-Stufe mit eigenem Text; eine Antwort stoppt alle folgenden. Eine Stufe mit art „anruf“ sendet NIE etwas und telefoniert nie: am Stichtag liegt bei der Person ein Follow-up „Anrufen“ (optional mit uhrzeit und kurzer Notiz in text) — mindestens eine Stufe muss eine Mail sein. Mit ab: „angebot:<Kennung>“ zählen die Tage ab dem Versand dieses Angebots (es muss zum Kontakt gehören und offen sein; wird es angenommen oder abgelehnt, endet die Regel), sonst ab heute. Empfänger ist immer die Kennung eines Kontakts (crm_suche bzw. kontakt_akte) — nie eine Mail-Adresse. Personen mit Werbesperre, eingeschränkter Verarbeitung oder roter Mail-Ampel werden abgelehnt. Für EINE Mail jetzt nimm mail_neu_vorbereiten. Nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        kontakt: { type: 'string', maxLength: 80, description: 'Kennung des Kontakts aus der Kartei (c-…) — nie eine Mail-Adresse, nie ein Name' },
        stufen: {
          type: 'array', minItems: 1, maxItems: FOLLOWUP_REGEL.stufenMax, description: 'Die Stufen in zeitlicher Reihenfolge',
          items: {
            type: 'object',
            properties: {
              art: { type: 'string', enum: ['mail', 'anruf'], description: 'Vorgabe mail. anruf = am Stichtag nur ein Follow-up „Anrufen“ für die Person (keine Mail, kein automatischer Anruf)' },
              tage: { type: 'integer', minimum: FOLLOWUP_REGEL.tageMin, maximum: FOLLOWUP_REGEL.tageMax, description: 'Tage bis zum Stichtag — ab heute bzw. ab dem Versand des Angebots (ab)' },
              betreff: { type: 'string', maxLength: FOLLOWUP_REGEL.betreffMax, description: 'Nur Mail: Betreff (eine Zeile)' },
              text: { type: 'string', maxLength: FOLLOWUP_REGEL.textMax, description: `Mail: der ganze Mailtext mit Anrede und Gruß, so wie er hinausgehen soll. Anruf: optionale kurze Notiz (≤ ${FOLLOWUP_REGEL.anrufNotizMax} Zeichen)` },
              uhrzeit: { type: 'string', maxLength: 5, description: 'Nur Anruf: Uhrzeit HH:MM des Follow-ups (optional)' },
            },
            required: ['tage'],
          },
        },
        nur_werktags: { type: 'boolean', description: 'Vorgabe true: nur werktags 8–18 Uhr senden (fällt der Stichtag aufs Wochenende, der nächste Werktag). false nur, wenn die Person es ausdrücklich so will.' },
        postfach: { type: 'string', maxLength: 40, description: 'Kennung des eigenen Absender-Postfachs — nur nötig, wenn mehrere infrage kommen' },
        ab: { type: 'string', maxLength: 90, description: 'Anker der Stichtage: „heute“ (Vorgabe) oder „angebot:<Kennung>“ — dann ab dem Versand dieses Angebots' },
      },
      required: ['kontakt', 'stufen'],
    },
  },
  {
    name: FOLLOWUP_REGELN_LAGE,
    description: 'Liest die EIGENEN Follow-up-Regeln der Person: Kennung, Kontakt-Kennung, Stichtage, Zustand je Stufe (wartet · gesendet · als Karte vorgelegt · entfällt), Betreff — und ob automatische Follow-ups in der Instanz an sind. Nie Mailtext, nie Regeln anderer Personen. Vor dem Abbrechen hier die Kennung holen. Nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        kontakt: { type: 'string', maxLength: 80, description: 'Nur Regeln an diesem Kontakt (Kennung c-…)' },
        alle: { type: 'boolean', description: 'true: auch beendete Regeln (Vorgabe: nur laufende)' },
      },
      required: [],
    },
  },
  {
    name: FOLLOWUP_REGEL_ABBRECHEN,
    description: 'Bricht eine EIGENE laufende Follow-up-Regel ab (Kennung fr-… aus followup_regeln_lage): danach geht nichts mehr von selbst hinaus, die offenen Follow-ups dazu werden abgesagt. Schon Gesendetes bleibt gesendet. Nur Business.',
    input_schema: {
      type: 'object',
      properties: { regel: { type: 'string', maxLength: 60, description: 'Kennung der Regel (fr-…)' } },
      required: ['regel'],
    },
  },
];
