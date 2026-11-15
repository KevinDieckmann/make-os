// ─── Brevo — Homepage-Leads: vormerken, senden, Vorschau (Server, 15.11.2026) ────────────────────────────────────────────────────────
// Die reine Abbildung steht in lib/brevo/lead-daten.ts. Hier: der Weg eines Lead-Ereignisses nach Brevo — über die vorhandenen Bausteine.
//   brevoLeadVormerken   von den Einhängern (lib/brevo/lead-quellen.ts): kein Netz, wirft nie. Schalter der Funktion AN und `BREVO_SCHREIBEN=1`
//                        → Auftrag im Ausgang (lib/brevo/ausgang.ts, Art `lead`); sonst → Probelauf (lib/brevo/probelauf.ts). Brevo nicht
//                        eingerichtet → nichts (kein Bestand). Art. 18 → nichts, auch nicht im Probelauf. Werbesperre → nur Kanal `sperre`.
//   leadSenden           vom Ausgang im Takt: Schalter NOCH EINMAL geprüft; Kontakt frisch aus der Kartei (Recht im Augenblick des Sendens);
//                        Attribute aus Brevo (nur was Brevo kennt, wird gesendet); Stand des Kontakts in Brevo gelesen (Felder „nur wenn leer /
//                        nur aufwärts“ überschreiben nichts); dann POST /contacts und POST /events. Bricht es nach dem Kontakt ab, sendet der
//                        nächste Versuch nur noch das Ereignis (`kontaktGesetzt`).
//   leadVorschauLaden    für die Brevo-Karte (GET /api/brevo?nur=lead-daten): je Kanal ein erfundenes Beispiel und zu jedem Lead-Eintrag des
//                        Probelaufs GENAU die Körper, die an Brevo gingen — sendet nichts, schreibt nichts in Brevo (liest dort höchstens die
//                        Attribut-Liste).
// Bestand `brevo-attribute`: die Attribut-Liste aus Brevo (Name, Art, Auswahl-Werte — keine Personendaten), 6 Stunden gültig.

import { loadJson, saveJson, updateJson } from '@/lib/store/local-db';
import { istSammelAdresse, normTelefon, type Kontakt } from '@/lib/make-one/crm';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { brevoAnfrage, brevoKontaktAendern, brevoKontaktLesen, brevoSchreiben, brevoSchreibenAn, BrevoApiFehler, type Zaehler } from './api';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { aenderungAn, type BrevoEinstellungen } from './einstellungen';
import { BREVO_AUSGANG, auftragAblegen, auftragNeu, ausgangLesen, type Auftrag } from './ausgang';
import { BREVO_PROBELAUF, probeAblegen, probeFuer, probeLesen, type ProbeEintrag, type ProbeGrund } from './probelauf';
import { vollMelden, wegFuer } from './aenderung-freigabe';
import type { Ergebnis } from './ausgang-server';
import {
  BEISPIEL_KONTAKT, EREIGNIS_MERKMALE, LEAD_FUNKTION, LEAD_KANAELE, LEAD_KANAL_NAME, NIE_NACH_BREVO, attributeSaeubern, felderLage, leadAbbilden, leadBeispiele,
  leadFaktenSaeubern, leadFeldNamen, type BrevoAttribut, type LeadAbbild, type LeadFakten, type LeadKanal, type LeadKontakt,
} from './lead-daten';

// ── Attribute aus Brevo (Zwischenspeicher) ────────────────────────────────────────────────────────────────────────────────────────

export const BREVO_ATTRIBUTE = 'brevo-attribute';
/** So lange gilt die gelesene Attribut-Liste — danach liest der nächste Lauf sie neu (ein neues Feld in Brevo wirkt also spätestens nach 6 Stunden bzw. sofort über „neu lesen“). */
export const ATTRIBUTE_GUELTIG_MS = 6 * 3600_000;
interface AttributBestand { geholt: string; attribute: BrevoAttribut[] }

const attributBestandLesen = (roh: unknown): AttributBestand | null => {
  const r = roh as Partial<AttributBestand> | null;
  if (!r || typeof r !== 'object' || typeof r.geholt !== 'string' || !Number.isFinite(Date.parse(r.geholt)) || !Array.isArray(r.attribute)) return null;
  return { geholt: r.geholt, attribute: attributeSaeubern({ attributes: r.attribute }) };
};

/**
 * Die Attribut-Liste: aus dem Zwischenspeicher, solange er frisch ist; sonst GET /v3/contacts/attributes (liest nur). `nurCache` fragt Brevo nie.
 * `null` = unbekannt (nicht eingerichtet und nie gelesen). Fehler beim Lesen wirft (`BrevoApiFehler`) — der Aufrufer entscheidet.
 */
export async function brevoAttributeLaden(o: { zaehler?: Zaehler; env?: Umgebung; jetztMs?: number; frisch?: boolean; nurCache?: boolean } = {}): Promise<AttributBestand | null> {
  const jetztMs = o.jetztMs ?? Date.now();
  const da = attributBestandLesen(await loadJson<unknown>(BREVO_ATTRIBUTE));
  if (da && !o.frisch && jetztMs - Date.parse(da.geholt) < ATTRIBUTE_GUELTIG_MS) return da;
  if (o.nurCache || !brevoKonfiguriert(o.env)) return da;
  const r = await brevoAnfrage<unknown>('/contacts/attributes', {}, { zaehler: o.zaehler, env: o.env });
  const attribute = attributeSaeubern(r.json);
  // Eine leere Antwort ersetzt keine vorhandene Liste (jedes Konto hat Attribute — leer heißt: etwas stimmt nicht).
  if (!attribute.length) return da;
  const neu: AttributBestand = { geholt: new Date(jetztMs).toISOString(), attribute };
  await saveJson(BREVO_ATTRIBUTE, neu);
  return neu;
}

// ── Kontakt ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Vom Kontakt nur, was nach Brevo darf (`LeadKontakt`) — Telefon in der EINEN Form (`normTelefon`). */
export function leadKontaktAus(k: Kontakt): LeadKontakt {
  const telefon = normTelefon(k.telefon);
  return {
    id: k.id,
    ...(k.email ? { email: k.email.trim().toLowerCase() } : {}), ...(k.vorname ? { vorname: k.vorname } : {}), ...(k.nachname ? { nachname: k.nachname } : {}),
    ...(k.firma ? { firma: k.firma } : {}), ...(k.position ? { position: k.position } : {}), ...(telefon ? { telefon } : {}), ...(k.anrede ? { anrede: k.anrede } : {}),
  };
}

/** Zuständige Person als Vorname — nur, wenn `besitzer` ein Konto der Instanz ist (nie ein fester Name, nie geraten). */
async function ownerVon(k: Kontakt): Promise<string | undefined> {
  if (!k.besitzer) return undefined;
  try {
    const { namenVon } = await import('@/lib/zugang/konten');
    const n = (await namenVon())[k.besitzer];
    return typeof n === 'string' && n.trim() ? n.trim().split(/\s+/)[0] : undefined;
  } catch { return undefined; }
}

// ── Vormerken ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Ein Lead-Ereignis vormerken. `kennung` = der Vorgang in MAKE OS (Check-Sitzung, Buchung, Bestellung, Anmeldung, Follow-up) — zusammen mit Kanal
 * und Schritt die Kennung des Auftrags (ein zweites Vormerken ist ein Nichts). Wirft nie; `null` = nichts zu tun bzw. nichts erlaubt.
 */
export async function brevoLeadVormerken(p: { kontaktId: string; kennung: string; fakten: LeadFakten }, o: { env?: Umgebung; jetzt?: Date } = {}): Promise<'ausgang' | 'probelauf' | null> {
  try {
    if (!brevoKonfiguriert(o.env)) return null;
    const fakten = leadFaktenSaeubern(p.fakten);
    if (!fakten) return null;
    // Recht zuerst: eingeschränkte Personen (Art. 18) fehlen im Leser — dann nichts, auch kein Probelauf. Werbesperre: nur als Sperre.
    const [{ kontakteFuerVerarbeitung }, { ausgenommen }] = await Promise.all([import('@/lib/crm/verarbeitung'), import('@/lib/crm/einschraenkung')]);
    const k = (await kontakteFuerVerarbeitung()).find(x => x.id === p.kontaktId);
    if (!k) return null;
    if (fakten.kanal === 'sperre' ? !k.werbesperre : ausgenommen(k)) return null;
    const { einstellungen: e } = await ladeBrevoEinstellungen();
    const funktion = LEAD_FUNKTION[fakten.kanal];
    const weg = wegFuer(e, funktion, o.env);
    const jetzt = (o.jetzt ?? new Date()).toISOString();
    const a = auftragNeu({ art: 'lead', kontaktId: p.kontaktId, kennung: p.kennung, fakten }, jetzt);
    if (!a) return null;
    let neu = false, voll = false;
    if (weg === 'ausgang') {
      await updateJson<unknown>(BREVO_AUSGANG, cur => {
        const z = auftragAblegen(ausgangLesen(cur), a);
        neu = z.neu; voll = !!z.voll;
        return z.neu ? z.bestand : cur;
      });
    } else {
      const grund: ProbeGrund = weg;
      const eintrag: ProbeEintrag = { id: a.id, funktion, am: jetzt, grund, kontaktId: p.kontaktId, felder: leadFeldNamen(fakten, leadKontaktAus(k), e, k.besitzer ? 'x' : undefined), lead: fakten };
      await updateJson<unknown>(BREVO_PROBELAUF, cur => {
        const z = probeAblegen(probeLesen(cur), eintrag);
        neu = z.neu; voll = !!z.voll;
        return z.neu ? z.bestand : cur;
      });
    }
    if (voll) { console.warn('[brevo] Lead: Ausgang bzw. Probelauf voll — nicht abgelegt.'); await vollMelden(); return null; }
    return neu ? (weg === 'ausgang' ? 'ausgang' : 'probelauf') : null;
  } catch (x) {
    console.warn(`[brevo] Lead: vormerken gescheitert (${x instanceof Error ? x.name : 'Fehler'})`);
    return null;
  }
}

/**
 * Ist dieses Lead-Ereignis schon vorgemerkt (Ausgang oder Probelauf)? Für Folge-Ereignisse, die nur Sinn haben, wenn das erste gemeldet wurde
 * (eine Absage nur nach einer gemeldeten Bestätigung). Aufträge fallen 30 Tage nach dem Senden weg — danach `false`. Wirft nie.
 */
export async function leadVorgemerkt(fakten: LeadFakten, kennung: string): Promise<boolean> {
  try {
    const a = auftragNeu({ art: 'lead', kontaktId: 'x', kennung, fakten }, new Date(0).toISOString());
    if (!a) return false;
    if (ausgangLesen(await loadJson<unknown>(BREVO_AUSGANG)).auftraege[a.id]) return true;
    return !!probeLesen(await loadJson<unknown>(BREVO_PROBELAUF)).eintraege[a.id];
  } catch { return false; }
}

// ── Senden (aus dem Ausgang) ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LeadSendeKontext {
  kartei: Map<string, Kontakt>;
  sperrTreffer: (k: Kontakt) => boolean;
  ausgenommen: (k: Kontakt) => boolean;
  newsletter: (k: Kontakt) => boolean;
  zaehler: Zaehler;
  env?: Umgebung;
  /** Ein Fehler → Ergebnis des Auftrags (Pause, Backoff, gescheitert) — die EINE Regel des Ausgangs. */
  fehler: (x: unknown, patch?: Partial<Auftrag>) => Ergebnis;
}

/** Einen Lead-Auftrag senden. Wirft nie (Fehler → `c.fehler`). */
export async function leadSenden(a: Auftrag, e: BrevoEinstellungen, c: LeadSendeKontext): Promise<Ergebnis> {
  const fakten = leadFaktenSaeubern(a.lead);
  if (!fakten) return { status: 'entfallen', grund: 'ohne Inhalt' };
  // Der Schalter gilt im Augenblick des Sendens (aus = nichts geht raus).
  if (!aenderungAn(e, LEAD_FUNKTION[fakten.kanal])) return { status: 'entfallen', grund: 'Änderung in Brevo nicht freigegeben' };
  const k = a.kontaktId ? c.kartei.get(a.kontaktId) : undefined;
  if (!k) return { status: 'entfallen', grund: 'Kontakt fehlt oder eingeschränkt (Art. 18)' };
  if (fakten.kanal === 'sperre') { if (!k.werbesperre) return { status: 'entfallen', grund: 'keine Werbesperre mehr' }; }
  else {
    if (c.ausgenommen(k)) return { status: 'entfallen', grund: 'Werbesperre oder Art. 18' };
    if (c.sperrTreffer(k)) return { status: 'entfallen', grund: 'Sperrliste' };
  }
  const email = typeof k.email === 'string' ? k.email.trim().toLowerCase() : '';
  if (!email || istSammelAdresse(email)) return { status: 'entfallen', grund: 'ohne Adresse' };
  const nl = fakten.kanal !== 'sperre' && c.newsletter(k);
  // Newsletter nur mit Einwilligung mit vollem Nachweis (wie der Eingang, Prüfung 13.11.).
  if (fakten.kanal === 'newsletter' && !nl) return { status: 'entfallen', grund: 'Newsletter ohne Einwilligung mit vollem Nachweis' };
  let gesetzt = a.kontaktGesetzt === true;
  try {
    const liste = await brevoAttributeLaden({ zaehler: c.zaehler, env: c.env });
    // Ohne die echte Attribut-Liste wird nie gesendet (sonst gingen Felder raus, die Brevo nicht kennt) — später noch einmal.
    if (!liste) throw new BrevoApiFehler('Attribute aus Brevo nicht lesbar.', 503, true);
    const eingabe = { fakten, kontakt: leadKontaktAus(k), email, einstellungen: e, am: a.angelegt, attribute: liste.attribute, newsletterEinwilligung: nl, owner: await ownerVon(k) };
    if (fakten.kanal === 'sperre') {
      const abbild = leadAbbilden({ ...eingabe, bestand: null });
      if (!gesetzt && abbild.aendern && Object.keys(abbild.aendern.attributes).length) {
        const r = await brevoKontaktAendern(email, abbild.aendern, { zaehler: c.zaehler, env: c.env });
        if (!r) return { status: 'entfallen', grund: 'Schreiben aus' };
        // PUT legt nie an: kennt Brevo die Adresse nicht, gibt es dort nichts zu sperren — und kein Ereignis (es legte sonst womöglich an, Annahme A5).
        if (r.status === 404) return { status: 'entfallen', grund: 'Brevo kennt den Kontakt nicht' };
        gesetzt = true;
      }
      const r = await brevoSchreiben('/events', abbild.ereignis, { zaehler: c.zaehler, env: c.env });
      return r ? { status: 'gesendet' } : { status: 'entfallen', grund: 'Schreiben aus' };
    }
    let abbild: LeadAbbild;
    if (!gesetzt) {
      const stand = await brevoKontaktLesen(email, { zaehler: c.zaehler, env: c.env });
      abbild = leadAbbilden({ ...eingabe, bestand: stand ? stand.attributes : null });
      if (!abbild.kontakt) return { status: 'entfallen', grund: 'ohne Inhalt' };
      let r: Awaited<ReturnType<typeof brevoSchreiben>>;
      try {
        r = await brevoSchreiben('/contacts', abbild.kontakt, { zaehler: c.zaehler, env: c.env });
      } catch (x) {
        // Annahme A6: 400 = Konflikt bei einer eindeutigen Kennung (`ext_id` bzw. `SMS` gehört in Brevo schon zu einem anderen Kontakt) — einmal ohne beide.
        if (!(x instanceof BrevoApiFehler) || x.status !== 400) throw x;
        const { ext_id: _e, attributes, ...rest } = abbild.kontakt;
        const sms = abbild.felder.find(f => f.key === 'telefon')?.name;
        const ohne = Object.fromEntries(Object.entries(attributes ?? {}).filter(([n]) => n !== sms));
        r = await brevoSchreiben('/contacts', { ...rest, ...(Object.keys(ohne).length ? { attributes: ohne } : {}) }, { zaehler: c.zaehler, env: c.env });
      }
      if (!r) return { status: 'entfallen', grund: 'Schreiben aus' };
      gesetzt = true;
    } else {
      abbild = leadAbbilden({ ...eingabe, bestand: undefined });
    }
    const r = await brevoSchreiben('/events', abbild.ereignis, { zaehler: c.zaehler, env: c.env });
    if (!r) return { status: 'entfallen', grund: 'Schreiben aus' };
    // Mit Einwilligung steht der Kontakt jetzt auf der Newsletter-Liste — merken, damit Abmeldung/Art. 18 ihn später wieder herunternehmen.
    return nl && e.newsletterListe && abbild.kontakt?.listIds?.includes(e.newsletterListe) ? { status: 'gesendet', liste: { hinzu: { kontaktId: k.id, email, liste: e.newsletterListe } } } : { status: 'gesendet' };
  } catch (x) {
    return c.fehler(x, gesetzt && !a.kontaktGesetzt ? { kontaktGesetzt: true } : {});
  }
}

// ── Vorschau ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LeadVorschauZeile {
  titel: string;
  kanal: LeadKanal;
  /** Fehlt, wenn nichts ginge (`entfaellt` sagt warum). */
  abbild?: LeadAbbild;
  entfaellt?: string;
  /** Nur bei Einträgen des Probelaufs. */
  id?: string;
  am?: string;
  grund?: ProbeGrund;
}

export interface LeadVorschau {
  ok: true;
  eingerichtet: boolean;
  /** `BREVO_SCHREIBEN=1` am Server? Sonst landet auch Eingeschaltetes im Probelauf. */
  schreiben: boolean;
  /** Stand der Attribut-Liste aus Brevo — null = nie gelesen (dann gilt der Plan vom 15.11.). */
  attribute: { geholt: string; anzahl: number } | null;
  attributeFehler?: string;
  felder: ReturnType<typeof felderLage>;
  kanaele: { kanal: LeadKanal; name: string; funktion: string; an: boolean }[];
  ereignisse: Record<string, readonly string[]>;
  beispiele: LeadVorschauZeile[];
  probelauf: LeadVorschauZeile[];
  probelaufGesamt: number;
  nie: readonly string[];
}

/** Adressen in einem Abbild maskieren (die Vorschau zeigt, WAS ginge — die Adresse selbst steht in der Akte). */
function maskiert(a: LeadAbbild, maske: (s: string) => string): LeadAbbild {
  return { ...a, ...(a.kontakt ? { kontakt: { ...a.kontakt, email: maske(a.kontakt.email) } } : {}), ereignis: { ...a.ereignis, identifiers: { email_id: maske(a.ereignis.identifiers.email_id) } } };
}

/** Höchstens so viele Lead-Einträge des Probelaufs rechnet die Vorschau aus (jüngste zuerst); die Gesamtzahl steht dabei. */
export const VORSCHAU_MAX = 50;

/**
 * Die Vorschau „was ginge je Kanal an Brevo“. Sendet nichts. `frisch` liest die Attribut-Liste neu aus Brevo (nur lesend). Der Stand des
 * einzelnen Kontakts in Brevo wird hier NICHT gelesen — Felder mit Regel „nur wenn leer / nur aufwärts / dazu / +1“ tragen `bedingt`.
 */
export async function leadVorschauLaden(o: { env?: Umgebung; jetzt?: Date; frisch?: boolean } = {}): Promise<LeadVorschau> {
  const jetzt = o.jetzt ?? new Date();
  const { einstellungen: e } = await ladeBrevoEinstellungen();
  let attributeFehler: string | undefined;
  let liste: Awaited<ReturnType<typeof brevoAttributeLaden>> = null;
  try { liste = await brevoAttributeLaden({ env: o.env, jetztMs: jetzt.getTime(), frisch: o.frisch }); }
  catch (x) {
    attributeFehler = x instanceof BrevoApiFehler ? x.message : 'Attribute aus Brevo gerade nicht lesbar.';
    liste = await brevoAttributeLaden({ env: o.env, nurCache: true }).catch(() => null);
  }
  const attribute = liste?.attribute ?? null;
  const { localDay } = await import('@/lib/zeit');
  const heute = localDay(jetzt);
  const am = jetzt.toISOString();
  const beispiele: LeadVorschauZeile[] = leadBeispiele(heute).map(b => ({
    titel: b.titel, kanal: b.fakten.kanal,
    abbild: leadAbbilden({ fakten: b.fakten, kontakt: BEISPIEL_KONTAKT, email: BEISPIEL_KONTAKT.email ?? '', einstellungen: e, am, attribute, newsletterEinwilligung: b.fakten.kanal === 'newsletter', owner: 'Beispiel' }),
  }));
  // Echte Einträge des Probelaufs: frisch aus der Akte gerechnet (Recht im Augenblick der Vorschau).
  const [{ kontakteFuerVerarbeitung }, { ausgenommen }, { hatVolleNewsletterEinwilligung }, { nachweisLuecken }, { adresseMaskiert }] = await Promise.all([
    import('@/lib/crm/verarbeitung'), import('@/lib/crm/einschraenkung'), import('@/lib/newsletter/regeln'), import('@/lib/crm/einwilligung'), import('@/lib/zugang/konten'),
  ]);
  const eintraege = probeFuer(probeLesen(await loadJson<unknown>(BREVO_PROBELAUF)), { alles: true }).filter(x => !!x.lead);
  const kartei = eintraege.length ? new Map((await kontakteFuerVerarbeitung()).map(k => [k.id, k])) : new Map<string, Kontakt>();
  const probelauf: LeadVorschauZeile[] = [];
  for (const x of eintraege.slice(0, VORSCHAU_MAX)) {
    const fakten = x.lead!;
    const kopf = { titel: `${LEAD_KANAL_NAME[fakten.kanal]} · Kontakt ${x.kontaktId}`, kanal: fakten.kanal, id: x.id, am: x.am, grund: x.grund };
    const k = kartei.get(x.kontaktId);
    if (!k) { probelauf.push({ ...kopf, entfaellt: 'Kontakt fehlt oder eingeschränkt (Art. 18) — es ginge nichts.' }); continue; }
    if (fakten.kanal === 'sperre' ? !k.werbesperre : ausgenommen(k)) { probelauf.push({ ...kopf, entfaellt: fakten.kanal === 'sperre' ? 'Keine Werbesperre mehr — es ginge nichts.' : 'Werbesperre — es ginge nur die Sperre.' }); continue; }
    const email = typeof k.email === 'string' ? k.email.trim().toLowerCase() : '';
    if (!email || istSammelAdresse(email)) { probelauf.push({ ...kopf, entfaellt: 'Ohne persönliche Adresse — es ginge nichts.' }); continue; }
    const nl = fakten.kanal !== 'sperre' && hatVolleNewsletterEinwilligung(k.einwilligungen, nachweisLuecken);
    if (fakten.kanal === 'newsletter' && !nl) { probelauf.push({ ...kopf, entfaellt: 'Newsletter ohne Einwilligung mit vollem Nachweis — es ginge nichts.' }); continue; }
    const abbild = leadAbbilden({ fakten, kontakt: leadKontaktAus(k), email, einstellungen: e, am: x.am, attribute, newsletterEinwilligung: nl, owner: await ownerVon(k) });
    probelauf.push({ ...kopf, abbild: maskiert(abbild, adresseMaskiert) });
  }
  return {
    ok: true, eingerichtet: brevoKonfiguriert(o.env), schreiben: brevoSchreibenAn(o.env),
    attribute: liste ? { geholt: liste.geholt, anzahl: liste.attribute.length } : null, ...(attributeFehler ? { attributeFehler } : {}),
    felder: felderLage(e, attribute),
    kanaele: LEAD_KANAELE.map(kanal => ({ kanal, name: LEAD_KANAL_NAME[kanal], funktion: LEAD_FUNKTION[kanal], an: aenderungAn(e, LEAD_FUNKTION[kanal]) })),
    ereignisse: EREIGNIS_MERKMALE, beispiele, probelauf, probelaufGesamt: eintraege.length, nie: NIE_NACH_BREVO,
  };
}
