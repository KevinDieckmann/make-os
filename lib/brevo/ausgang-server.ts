// ─── Brevo Paket E — Ausgang: vormerken und gebündelt senden (Server, 13.11.2026) ─────────────────────────────────────────
// Regeln (lib/brevo/ausgang.ts): Aufrufer (Formular-, Check-, Buchungs-, Newsletter- und Fulfillment-Wege) rufen NUR `…Vormerken` — billig, ohne
// Netz, wirft nie. Ein Auftrag entsteht nur, wenn ALLES an ist: Brevo eingerichtet, `BREVO_SCHREIBEN=1` und der Schalter dieser Automatik
// (Vorgabe aus). Sonst geschieht nichts — kein Bestand, kein Schreiben (bit-gleich, Test).
// Seit 14.11.2026 (Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo nur noch als Versand“): `eingang` und `ergebnis` laufen UNABHÄNGIG vom Schalter
// „CRM in Brevo“ (`crmQuelle`) — nur `fulfillment` (Notiz/Stufe am Brevo-Deal) braucht weiter `crmQuelle === 'brevo'`.
// Gesendet wird im Takt (`ausgangImTakt`, lib/brevo/takt.ts): höchstens `AUSGANG_JE_LAUF` Aufträge je Lauf und `AUSGANG_JE_STUNDE` Anfragen je
// Stunde; 429 → Pause nach Brevo; 401 → Pause 1 h; 5xx/Netz → Backoff je Auftrag (5 · 3^(n−1) min); 400 u. a. → „gescheitert“ mit kurzem Grund.
// Recht im Augenblick des Sendens: der Kontakt wird frisch aus der Kartei gelesen (`kontakteFuerVerarbeitung` — eingeschränkte fehlen);
// Art. 18, Werbesperre (`ausgenommen`) oder Sperrliste → nichts gesendet („entfallen“). Eine Anfrage (Art. 6 Abs. 1 lit. b) kommt nie auf die
// Newsletter-Liste — dorthin nur mit Newsletter-Einwilligung mit vollem Nachweis (`hatVolleNewsletterEinwilligung`).
// API (belegt 13.11.2026, siehe lib/brevo/api.ts): POST /contacts (`updateEnabled`), POST /events, POST /crm/notes, PATCH /crm/deals/{id}.

import { loadJson, updateJson } from '@/lib/store/local-db';
import type { Kontakt } from '@/lib/make-one/crm';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { brevoKontaktAendern, brevoKontaktLoeschen, brevoSchreiben, brevoSchreibenAn, BrevoApiFehler, BrevoBudgetErschoepft, BrevoUeberlastet, neuerZaehler, type Zaehler } from './api';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { notizEinmal } from './notiz';
import { aenderungAn, automatikAn, gewonnenAttribute, GEWONNEN_WERT, FORMULAR_NAME, type Automatik, type BrevoEinstellungen, type FormularArt } from './einstellungen';
import { istSammelAdresse } from '@/lib/make-one/crm';
import { formularListen } from './lead-daten';
import { BREVO_NEWSLETTER_LISTE, LISTE_JE_ANFRAGE, eintragFuer, listeBuendel, listeLesen, listeNachSenden, newsletterEmpfaenger, type ListenBestand } from './newsletter-liste';
import {
  ABSCHLUSS_TEXT, AUSGANG_JE_LAUF, BREVO_AUSGANG, LAUF_ABSTAND_MS, VERSUCHE_MAX, aufKennungen, auftragAblegen, auftragErneut, auftragNeu, ausgangAufraeumen,
  ausgangLesen, ausgangZaehler, backoffMs, budgetFrei, budgetZaehlen, faellige, loeschenOffen, type AbschlussAnlass, type Auftrag, type AuftragEingabe, type AusgangBestand,
  type EreignisName,
} from './ausgang';

export const ladeAusgang = async (): Promise<AusgangBestand> => ausgangLesen(await loadJson<unknown>(BREVO_AUSGANG));

/** Ist der Ausgang überhaupt an (ohne Automatik-Schalter)? Nur lokale Werte — kein Netz. Unabhängig von `crmQuelle` (14.11.). */
async function grundAn(env?: Umgebung): Promise<BrevoEinstellungen | null> {
  if (!brevoKonfiguriert(env) || !brevoSchreibenAn(env)) return null;
  const { einstellungen } = await ladeBrevoEinstellungen();
  return einstellungen;
}

/** Deals in Brevo gibt es nur, wenn Brevo das CRM führt — `fulfillment` bleibt daran gebunden (14.11.). */
const fulfillmentAn = (e: BrevoEinstellungen): boolean => e.crmQuelle === 'brevo' && automatikAn(e, 'fulfillment');

/** Ablegen, wenn die Automatik an ist. Wirft nie; liefert, ob ein NEUER Auftrag entstand. */
async function vormerken(automatiken: readonly Automatik[], eingaben: (e: BrevoEinstellungen, b: AusgangBestand) => AuftragEingabe[], o: { env?: Umgebung; jetzt?: Date } = {}): Promise<boolean> {
  try {
    const e = await grundAn(o.env);
    if (!e || !automatiken.every(a => automatikAn(e, a))) return false;
    const jetzt = (o.jetzt ?? new Date()).toISOString();
    let neu = false, voll = false;
    await updateJson<unknown>(BREVO_AUSGANG, cur => {
      let b = ausgangLesen(cur);
      for (const ein of eingaben(e, b)) {
        const a = auftragNeu(ein, jetzt);
        if (!a) continue;
        const r = auftragAblegen(b, a);
        b = r.bestand; neu ||= r.neu; voll ||= !!r.voll;
      }
      return neu ? b : cur;
    });
    if (voll) console.warn('[brevo] Ausgang voll — Auftrag nicht abgelegt.');
    return neu;
  } catch (x) {
    console.warn(`[brevo] Ausgang: vormerken gescheitert (${x instanceof Error ? x.name : 'Fehler'})`);
    return false;
  }
}

/** Eingang (Formular, Check, Buchung, Newsletter, Angebot anfordern) → Kontakt in Brevo. `quelle` + `kennung` = der Vorgang (idempotent). */
export function brevoEingangVormerken(p: { kontaktId: string; formular: FormularArt; quelle: string; kennung: string }, o: { env?: Umgebung; jetzt?: Date } = {}): Promise<boolean> {
  return vormerken(['eingang'], () => [{ art: 'eingang', ...p }], o);
}

/**
 * Ergebnis verschickt / Termin gebucht → Ereignis am Kontakt. Braucht auch den Eingang-Schalter (der Kontakt muss in Brevo stehen — mit dessen
 * Rechtsgrundlage); fehlt für den Kontakt noch ein Eingang-Auftrag, entsteht er mit (`formular`). Merkmale nur aus `EREIGNIS_MERKMALE`.
 */
export function brevoEreignisVormerken(p: { kontaktId: string; ereignis: EreignisName; formular: FormularArt; quelle: string; kennung: string; merkmale: Record<string, string> }, o: { env?: Umgebung; jetzt?: Date } = {}): Promise<boolean> {
  return vormerken(['eingang', 'ergebnis'], (_e, b) => {
    const hatEingang = Object.values(b.auftraege).some(a => a.art === 'eingang' && a.kontaktId === p.kontaktId && a.status !== 'entfallen');
    return [
      ...(hatEingang ? [] : [{ art: 'eingang' as const, kontaktId: p.kontaktId, formular: p.formular, quelle: p.quelle, kennung: p.kennung }]),
      { art: 'ereignis' as const, kontaktId: p.kontaktId, ereignis: p.ereignis, quelle: p.quelle, kennung: p.kennung, merkmale: p.merkmale },
    ];
  }, o);
}

/** Der Brevo-Deal zu einem Mandat aus „Projekt starten“ (Paket C, `mb-<16 hex>`) — sonst null (dann kein Auftrag). */
export async function dealZuMandat(mandatId: string): Promise<string | null> {
  if (!/^mb-[a-f0-9]{16}$/.test(mandatId)) return null;
  const { ladeGewonnen, mandatIdFuer } = await import('./gewonnen-server');
  const { karteiHaushalt } = await import('@/lib/crm/sperrliste');
  const h = await karteiHaushalt();
  const b = await ladeGewonnen(h);
  for (const k of Object.values(b.karten)) if (k.gestartet?.mandatId === mandatId) return k.dealId;
  // Karten fallen 90 Tage nach dem Start heraus — `gesehen` (nur Deal-Kennungen) bleibt, und die Mandats-Kennung ist aus ihr abgeleitet.
  for (const d of Object.keys(b.gesehen)) if (mandatIdFuer(h, d) === mandatId) return d;
  return null;
}

/** Projekt abgeschlossen bzw. Mandat beendet → Notiz (+ Stufe) am Brevo-Deal. EIN Auftrag je Deal (beide Anlässe teilen die Kennung). */
export async function brevoAbschlussVormerken(p: { mandatId: string; anlass: AbschlussAnlass }, o: { env?: Umgebung; jetzt?: Date } = {}): Promise<boolean> {
  try {
    if (!/^mb-[a-f0-9]{16}$/.test(p.mandatId)) return false; // kein Fall aus Brevo — nichts lesen
    const e = await grundAn(o.env);
    if (!e || !fulfillmentAn(e)) return false;
    const dealId = await dealZuMandat(p.mandatId);
    if (!dealId) return false;
    return await vormerken(['fulfillment'], () => [{ art: 'abschluss', dealId, mandatId: p.mandatId, anlass: p.anlass }], o);
  } catch { return false; }
}

// ── Art. 17 in Brevo (14.11., Sackgasse H2) ─────────────────────────────────────────────────────────────────────────────────────

/**
 * Art. 17: für jede Adresse der Person einen Lösch-Auftrag ablegen — nur, wenn Brevo eingerichtet ist (sonst stand dort nie etwas aus MAKE OS:
 * nichts abgelegt, kein Bestand). Unabhängig von den Automatik-Schaltern. Liefert die Zahl der (neuen oder schon offenen) Lösch-Aufträge.
 * Wirft nie (der Art.-17-Vorgang ruft es in einem eigenen Schritt, ein Fehler dort macht die Löschung „unvollständig“ und wird wiederholt).
 */
export async function brevoLoeschenVormerken(adressen: readonly string[], o: { env?: Umgebung; jetzt?: Date } = {}): Promise<number> {
  if (!brevoKonfiguriert(o.env)) return 0;
  const sauber = [...new Set(adressen.map(a => a.trim().toLowerCase()).filter(a => a && !istSammelAdresse(a)))];
  if (!sauber.length) return 0;
  const jetzt = (o.jetzt ?? new Date()).toISOString();
  let voll = false, offen = 0;
  await updateJson<unknown>(BREVO_AUSGANG, cur => {
    let b = ausgangLesen(cur), neu = false;
    for (const adresse of sauber) {
      const a = auftragNeu({ art: 'loeschen', adresse }, jetzt);
      if (!a) continue;
      const r = auftragAblegen(b, a);
      b = r.bestand; neu ||= r.neu; voll ||= !!r.voll;
    }
    offen = loeschenOffen(b, sauber);
    return neu ? b : cur;
  });
  if (voll) throw new Error('Brevo-Ausgang voll — Lösch-Auftrag nicht abgelegt');
  return offen;
}

/**
 * Art. 17 sofort: ablegen und — wenn Schreiben an ist und kein Lauf läuft — gleich einen Lauf versuchen. Liefert, was danach noch offen ist
 * (`offen` = „in Brevo noch zu löschen“) bzw. erledigt (`geloescht`). Nie ein Fehler nach außen außer beim Ablegen.
 */
export async function brevoLoeschenJetzt(adressen: readonly string[], o: { env?: Umgebung; jetzt?: Date } = {}): Promise<{ geloescht: number; offen: number }> {
  const vorher = await brevoLoeschenVormerken(adressen, o);
  if (!vorher) return { geloescht: 0, offen: 0 };
  if (brevoSchreibenAn(o.env) && !laeuft) await ausgangSenden(o).catch(() => undefined);
  const nachher = loeschenOffen(await ladeAusgang(), adressen.map(a => a.trim().toLowerCase()));
  return { geloescht: Math.max(0, vorher - nachher), offen: nachher };
}

/** „Erneut“ (M4): einen gescheiterten Auftrag wieder anstoßen. false = gibt es nicht bzw. nicht gescheitert. */
export async function ausgangErneut(id: string): Promise<boolean> {
  let ok = false;
  await updateJson<unknown>(BREVO_AUSGANG, cur => { const r = auftragErneut(ausgangLesen(cur), id); ok = !!r; return r ?? cur; });
  return ok;
}

/** Glocke an die Inhaber, wenn ein Lauf Aufträge endgültig scheitern ließ (M4) — EINE ungelesene je Art (die Glocke entdoppelt), ohne Inhalte. */
async function gescheitertMelden(n: number): Promise<void> {
  try {
    const [{ melde }, { alleInhaberSpeicher }, { WEG }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/zugang/haushalt-inhaber'), import('@/lib/wege')]);
    for (const an of await alleInhaberSpeicher().catch(() => [] as string[])) {
      await melde({ an, art: 'verbindung', titel: n === 1 ? 'Brevo: ein Auftrag ist gescheitert — bitte in der Brevo-Karte ansehen.' : `Brevo: ${n} Aufträge sind gescheitert — bitte in der Brevo-Karte ansehen.`, link: WEG.verbindungen() });
    }
  } catch { /* die Glocke ist Hinweis — der Auftrag steht sichtbar in der Karte */ }
}

// ── Senden ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

let laeuft = false;
export const ausgangLaeuft = (): boolean => laeuft;

/** Was ein gesendeter Auftrag an der Newsletter-Liste geändert hat (für `brevo-newsletter-liste`). */
export type ListenWirkung = { hinzu?: { kontaktId: string; email: string; liste: number }; runter?: string };
export type Ergebnis = { status: 'gesendet' | 'gescheitert' | 'entfallen'; grund?: string; liste?: ListenWirkung } | { status: 'offen'; patch: Partial<Auftrag> } | { status: 'halt'; patch?: Partial<Auftrag>; pauseSek?: number };

export interface SendeErgebnis { ok: boolean; grund?: 'aus' | 'pause' | 'laeuft' | 'leer'; gesendet: number; gescheitert: number; entfallen: number; anfragen: number }

type KontaktSicht = Kontakt;

/** Ein Lauf: fällige Aufträge senden. Wirft nie (Fehler je Auftrag). */
export async function ausgangSenden(o: { jetzt?: Date; env?: Umgebung } = {}): Promise<SendeErgebnis> {
  const leer = { gesendet: 0, gescheitert: 0, entfallen: 0, anfragen: 0 };
  if (laeuft) return { ok: false, grund: 'laeuft', ...leer };
  laeuft = true;
  try {
    const e = await grundAn(o.env);
    if (!e) return { ok: false, grund: 'aus', ...leer };
    const jetztD = o.jetzt ?? new Date();
    const jetzt = jetztD.toISOString(), ms = jetztD.getTime();
    const b = await ladeAusgang();
    if (b.pauseBis && Date.parse(b.pauseBis) > ms) return { ok: false, grund: 'pause', ...leer };
    const frei = budgetFrei(b, ms);
    const alle = faellige(b, ms);
    const l = alle.filter(a => a.art !== 'liste').slice(0, AUSGANG_JE_LAUF);
    const listen = alle.filter(a => a.art === 'liste').slice(0, LISTE_JE_LAUF);
    if ((!l.length && !listen.length) || frei <= 0) {
      await updateJson<unknown>(BREVO_AUSGANG, cur => (cur ? { ...ausgangLesen(cur), letzterLauf: jetzt } : cur));
      return { ok: true, grund: 'leer', ...leer };
    }
    const [{ kontakteFuerVerarbeitung }, { ausgenommen }, { sperrlisteLaden, sperrTreffer }, { hatVolleNewsletterEinwilligung }, { nachweisLuecken }] = await Promise.all([
      import('@/lib/crm/verarbeitung'), import('@/lib/crm/einschraenkung'), import('@/lib/crm/sperrliste'), import('@/lib/newsletter/regeln'), import('@/lib/crm/einwilligung'),
    ]);
    const kartei = new Map((await kontakteFuerVerarbeitung()).map(k => [k.id, k]));
    const sperre = await sperrlisteLaden();
    const zaehler = neuerZaehler(frei);
    const ergebnisse = new Map<string, Ergebnis>();
    let pauseSek: number | undefined;

    // Sperre (P5): auch eingeschränkte Personen (Art. 18) — sie in Brevo zu sperren IST die Einschränkung; nur bei Bedarf gelesen.
    let karteiVoll: Map<string, KontaktSicht> | null = null;
    const karteiAlle = async () => (karteiVoll ??= new Map((await kontakteFuerVerarbeitung({ mitEingeschraenkten: true })).map(k => [k.id, k])));
    const ctx: SendeKontext = { kartei, karteiAlle, sperrTreffer: k => !!sperrTreffer(sperre, k), ausgenommen, newsletter: k => hatVolleNewsletterEinwilligung(k.einwilligungen, nachweisLuecken), zaehler, env: o.env, jetzt };
    let halt = false;
    for (const a of l) {
      const r = await einenSenden(a, e, ctx);
      ergebnisse.set(a.id, r);
      if (r.status === 'halt') { pauseSek = r.pauseSek; halt = true; break; }
    }
    // Listen-Aufträge (14.11.): gebündelt je Liste und Richtung — mit dem Rest des Budgets.
    if (!halt && listen.length) {
      const lb = listeLesen(await loadJson<unknown>(BREVO_NEWSLETTER_LISTE));
      for (const bd of listeBuendel(listen)) {
        const r = await buendelSenden(bd, e, lb, ctx);
        for (const [id, x] of r.ergebnisse) ergebnisse.set(id, x);
        if (r.halt) { pauseSek = r.halt.pauseSek; break; }
      }
    }

    const z = { ...leer, anfragen: zaehler.anfragen };
    await updateJson<unknown>(BREVO_AUSGANG, cur => {
      const s = ausgangLesen(cur);
      const auftraege = { ...s.auftraege };
      for (const [id, r] of ergebnisse) {
        const a = auftraege[id];
        if (!a || a.status !== 'offen') continue;
        if (r.status === 'offen' || r.status === 'halt') { if ('patch' in r && r.patch) auftraege[id] = { ...a, ...r.patch }; continue; }
        // Lösch-Auftrag gelungen: der GANZE Auftrag fällt weg (die Adresse bleibt nicht liegen).
        if (a.art === 'loeschen' && r.status !== 'gescheitert') delete auftraege[id];
        else auftraege[id] = aufKennungen(a, r.status, jetzt, r.grund);
        z[r.status]++;
      }
      return {
        ...s, auftraege, letzterLauf: jetzt,
        zaehler: { gesendet: s.zaehler.gesendet + z.gesendet, gescheitert: s.zaehler.gescheitert + z.gescheitert, entfallen: s.zaehler.entfallen + z.entfallen },
        ...(budgetZaehlen(s, zaehler.anfragen, jetzt) ? { stunde: budgetZaehlen(s, zaehler.anfragen, jetzt) } : {}),
        ...(pauseSek ? { pauseBis: new Date(ms + pauseSek * 1000).toISOString() } : {}),
      };
    });
    // Die Newsletter-Liste nachziehen (nur, was in Brevo wirklich geschehen ist). Ohne Listen-Wirkung kein Schreiben (bit-gleich).
    const hinzu = [...ergebnisse.values()].flatMap(r => ('liste' in r && r.liste?.hinzu ? [r.liste.hinzu] : []));
    const runter = [...ergebnisse.values()].flatMap(r => ('liste' in r && r.liste?.runter ? [r.liste.runter] : []));
    if (hinzu.length || runter.length) await updateJson<unknown>(BREVO_NEWSLETTER_LISTE, cur => listeNachSenden(listeLesen(cur), { hinzu, runter }, jetzt));
    if (z.gescheitert) { console.warn(`[brevo] Ausgang: ${z.gescheitert} Auftrag/Aufträge gescheitert`); await gescheitertMelden(z.gescheitert); }
    return { ok: true, ...z };
  } catch (x) {
    console.warn(`[brevo] Ausgang: Lauf gescheitert (${x instanceof Error ? x.name : 'Fehler'})`);
    return { ok: false, ...leer };
  } finally {
    laeuft = false;
  }
}

interface SendeKontext {
  kartei: Map<string, KontaktSicht>;
  karteiAlle: () => Promise<Map<string, KontaktSicht>>;
  sperrTreffer: (k: KontaktSicht) => boolean;
  ausgenommen: (k: KontaktSicht) => boolean;
  newsletter: (k: KontaktSicht) => boolean;
  zaehler: Zaehler; env?: Umgebung; jetzt: string;
}

async function einenSenden(a: Auftrag, e: BrevoEinstellungen, c: SendeKontext): Promise<Ergebnis> {
  if (a.art === 'loeschen') {
    // Art. 17 — Pflicht, kein Schalter. 404 = Brevo kannte den Kontakt nicht = erledigt.
    if (!a.adresse) return { status: 'entfallen', grund: 'ohne Adresse' };
    try {
      const r = await brevoKontaktLoeschen(a.adresse, { zaehler: c.zaehler, env: c.env });
      return r ? { status: 'gesendet' } : { status: 'offen', patch: {} };
    } catch (x) { return fehlerErgebnis(x, a, c.jetzt); }
  }
  if (a.art === 'gewonnen' || a.art === 'sperre') return aenderungSenden(a, e, c);
  // Homepage-Leads (15.11.): Kontaktfelder + Liste + Ereignis — eigener Schalter je Kanal, beim Senden NOCH EINMAL geprüft (lib/brevo/lead-daten-server.ts).
  if (a.art === 'lead') {
    const { leadSenden } = await import('./lead-daten-server');
    return leadSenden(a, e, { kartei: c.kartei, sperrTreffer: c.sperrTreffer, ausgenommen: c.ausgenommen, newsletter: c.newsletter, zaehler: c.zaehler, env: c.env, fehler: (x, patch) => fehlerErgebnis(x, a, c.jetzt, patch) });
  }
  const art: Automatik = a.art === 'abschluss' ? 'fulfillment' : a.art === 'eingang' ? 'eingang' : 'ergebnis';
  if (!automatikAn(e, art) || (a.art === 'ereignis' && !automatikAn(e, 'eingang'))) return { status: 'entfallen', grund: 'Automatik ausgeschaltet' };
  if (a.art === 'abschluss' && !fulfillmentAn(e)) return { status: 'entfallen', grund: 'CRM führt MAKE OS — keine Deals in Brevo' };
  let notizGesetzt = a.notizGesetzt === true;
  try {
    if (a.art === 'abschluss') {
      if (!a.dealId || !a.anlass) return { status: 'entfallen', grund: 'ohne Deal' };
      if (!notizGesetzt) {
        // Idempotent (Prüfung 13.11., B4): Marke mit der Auftrags-Kennung — bricht der Lauf nach dem POST ab, legt der nächste Versuch keine zweite an.
        if ((await notizEinmal({ dealId: a.dealId, text: ABSCHLUSS_TEXT[a.anlass], kennung: a.id, zaehler: c.zaehler, env: c.env })) === 'aus') return { status: 'entfallen', grund: 'Schreiben aus' };
        notizGesetzt = true;
      }
      if (e.abgeschlossenStufe && e.pipelineId) {
        await brevoSchreiben(`/crm/deals/${a.dealId}`, { attributes: { pipeline: e.pipelineId, deal_stage: e.abgeschlossenStufe } }, { zaehler: c.zaehler, env: c.env, methode: 'PATCH' });
      }
      return { status: 'gesendet' };
    }
    // Eingang/Ereignis: der Kontakt frisch aus der Kartei — Recht im Augenblick des Sendens.
    const k = a.kontaktId ? c.kartei.get(a.kontaktId) : undefined;
    if (!k) return { status: 'entfallen', grund: 'Kontakt fehlt oder eingeschränkt (Art. 18)' };
    if (c.ausgenommen(k)) return { status: 'entfallen', grund: 'Werbesperre oder Art. 18' };
    if (c.sperrTreffer(k)) return { status: 'entfallen', grund: 'Sperrliste' };
    const email = typeof k.email === 'string' ? k.email.trim().toLowerCase() : '';
    if (!email) return { status: 'entfallen', grund: 'ohne Adresse' };
    if (a.art === 'eingang') {
      // Newsletter-Formular nur mit Einwilligung mit vollem Nachweis (Prüfung 13.11.) — sonst gar nicht an Brevo.
      if (a.formular === 'newsletter' && !c.newsletter(k)) return { status: 'entfallen', grund: 'Newsletter ohne Einwilligung mit vollem Nachweis' };
      const nl = c.newsletter(k);
      const r = await brevoSchreiben('/contacts', eingangKoerper(a.formular ?? 'website', k, email, e, nl), { zaehler: c.zaehler, env: c.env });
      if (!r) return { status: 'entfallen', grund: 'Schreiben aus' };
      // Mit Einwilligung steht der Kontakt jetzt auf der Newsletter-Liste — merken, damit Abmeldung/Art. 18 ihn später wieder herunternehmen.
      return nl && e.newsletterListe && !istSammelAdresse(email) ? { status: 'gesendet', liste: { hinzu: { kontaktId: k.id, email, liste: e.newsletterListe } } } : { status: 'gesendet' };
    }
    if (!a.ereignis) return { status: 'entfallen', grund: 'ohne Ereignis' };
    const r = await brevoSchreiben('/events', {
      event_name: a.ereignis, identifiers: { email_id: email }, event_date: a.angelegt,
      ...(a.merkmale && Object.keys(a.merkmale).length ? { event_properties: a.merkmale } : {}),
    }, { zaehler: c.zaehler, env: c.env });
    return r ? { status: 'gesendet' } : { status: 'entfallen', grund: 'Schreiben aus' };
  } catch (x) {
    return fehlerErgebnis(x, a, c.jetzt, notizGesetzt && !a.notizGesetzt ? { notizGesetzt: true } : {});
  }
}

/**
 * P5 (14.11.): Änderungen in Brevo, die keine Mail sind — „gewonnen“ (Kontakt-Attribute) und „Sperre“ (`emailBlacklisted`). Beide nur mit ihrem
 * Schalter (lib/brevo/aenderung-freigabe.ts) — der Schalter wird beim Senden NOCH EINMAL geprüft (aus = entfallen, nichts geht raus). `PUT /contacts`
 * legt nie einen Kontakt an: 404 = Brevo kennt ihn nicht = nichts zu ändern (entfallen mit Grund).
 */
async function aenderungSenden(a: Auftrag, e: BrevoEinstellungen, c: SendeKontext): Promise<Ergebnis> {
  if (!aenderungAn(e, a.art === 'gewonnen' ? 'gewonnen' : 'sperre')) return { status: 'entfallen', grund: 'Änderung in Brevo nicht freigegeben' };
  try {
    if (a.art === 'gewonnen') {
      const k = a.kontaktId ? c.kartei.get(a.kontaktId) : undefined;
      if (!k) return { status: 'entfallen', grund: 'Kontakt fehlt oder eingeschränkt (Art. 18)' };
      const email = typeof k.email === 'string' ? k.email.trim().toLowerCase() : '';
      if (!email || istSammelAdresse(email)) return { status: 'entfallen', grund: 'ohne Adresse' };
      const attr = gewonnenAttribute(e);
      const r = await brevoKontaktAendern(email, { attributes: { [attr.status]: GEWONNEN_WERT, [attr.datum]: a.tag ?? a.angelegt.slice(0, 10) } }, { zaehler: c.zaehler, env: c.env });
      if (!r) return { status: 'entfallen', grund: 'Schreiben aus' };
      return r.status === 404 ? { status: 'entfallen', grund: 'Brevo kennt den Kontakt nicht' } : { status: 'gesendet' };
    }
    const k = a.kontaktId ? (await c.karteiAlle()).get(a.kontaktId) : undefined;
    if (!k) return { status: 'entfallen', grund: 'Kontakt fehlt' };
    const { alleAdressen } = await import('@/lib/crm/emails');
    const adressen = [...new Set(alleAdressen(k).map(x => x.trim().toLowerCase()).filter(x => x && !istSammelAdresse(x)))];
    if (!adressen.length) return { status: 'entfallen', grund: 'ohne Adresse' };
    let bekannt = 0;
    for (const adresse of adressen) {
      const r = await brevoKontaktAendern(adresse, { emailBlacklisted: true }, { zaehler: c.zaehler, env: c.env });
      if (!r) return { status: 'entfallen', grund: 'Schreiben aus' };
      if (r.status !== 404) bekannt++;
    }
    return bekannt ? { status: 'gesendet' } : { status: 'entfallen', grund: 'Brevo kennt den Kontakt nicht' };
  } catch (x) { return fehlerErgebnis(x, a, c.jetzt); }
}

/** Ein Fehler beim Senden → Ergebnis des Auftrags (Pause, Backoff, gescheitert). */
function fehlerErgebnis(x: unknown, a: Auftrag, jetzt: string, patch: Partial<Auftrag> = {}): Ergebnis {
  if (x instanceof BrevoBudgetErschoepft) return { status: 'halt', patch };
  if (x instanceof BrevoUeberlastet) return { status: 'halt', patch, pauseSek: x.sekunden };
  if (x instanceof BrevoApiFehler && x.abgelehnt) return { status: 'halt', patch, pauseSek: 3600 };
  if (x instanceof BrevoApiFehler && !x.vorlaeufig) return { status: 'gescheitert', grund: `Brevo lehnt ab (${x.status})` };
  const versuche = a.versuche + 1;
  if (versuche >= VERSUCHE_MAX) return { status: 'gescheitert', grund: `Brevo nicht erreichbar (${versuche} Versuche)` };
  return { status: 'offen', patch: { ...patch, versuche, naechsterVersuch: new Date(Date.parse(jetzt) + backoffMs(versuche)).toISOString(), grund: x instanceof BrevoApiFehler ? `vorläufig (${x.status})` : 'vorläufig' } };
}

// ── Newsletter-Liste (14.11.): gebündelt hinzu bzw. herunter ─────────────────────────────────────────────────────────────────────

/** Höchstens so viele Listen-Aufträge je Lauf (drei Bündel). */
const LISTE_JE_LAUF = 3 * LISTE_JE_ANFRAGE;

interface BrevoListenAntwort { contacts?: { success?: unknown; failure?: unknown } }
const adressen = (v: unknown): Set<string> => new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(x => x.trim().toLowerCase()) : []);

/**
 * Ein Bündel senden. Hinzu: Regel im Augenblick des Sendens frisch aus der Kartei (`newsletterEmpfaenger`) — sonst „entfallen“; Kontakte, die
 * Brevo noch nicht kennt (`failure` bzw. 400 fürs Bündel), legt der nächste Versuch einzeln an (POST /contacts mit `listIds`). Herunter: Adresse
 * aus `brevo-newsletter-liste` (die Akte kann geändert oder gelöscht sein); was Brevo nicht findet, gilt als erledigt.
 */
async function buendelSenden(bd: { liste: number; aktion: 'hinzu' | 'runter'; auftraege: Auftrag[] }, e: BrevoEinstellungen, lb: ListenBestand, c: SendeKontext): Promise<{ ergebnisse: Map<string, Ergebnis>; halt?: { pauseSek?: number } }> {
  const ergebnisse = new Map<string, Ergebnis>();
  const ziel: { a: Auftrag; email: string }[] = [];
  for (const a of bd.auftraege) {
    const kennung = a.kontaktId ?? '';
    if (bd.aktion === 'runter') {
      const x = eintragFuer(lb, kennung);
      if (!x || x.liste !== bd.liste) { ergebnisse.set(a.id, { status: 'entfallen', grund: 'nicht (mehr) auf der Liste', liste: { runter: kennung } }); continue; }
      ziel.push({ a, email: x.email });
      continue;
    }
    if (bd.liste !== e.newsletterListe) { ergebnisse.set(a.id, { status: 'entfallen', grund: 'Newsletter-Liste geändert' }); continue; }
    const k = c.kartei.get(kennung);
    const r = k ? newsletterEmpfaenger([k], { gesperrt: c.sperrTreffer }) : null;
    const em = r?.empfaenger[0];
    if (!k || !em) { ergebnisse.set(a.id, { status: 'entfallen', grund: k ? 'gehört nicht (mehr) auf die Liste' : 'Kontakt fehlt oder eingeschränkt (Art. 18)' }); continue; }
    if (a.einzeln) {
      // Brevo kannte den Kontakt nicht — einzeln anlegen, gleich mit der Liste.
      try {
        const w = await brevoSchreiben('/contacts', eingangKoerper('newsletter', k, em.email, { ...e, formulare: undefined, herkunftAttribut: undefined }, true), { zaehler: c.zaehler, env: c.env });
        ergebnisse.set(a.id, w ? { status: 'gesendet', liste: { hinzu: { kontaktId: k.id, email: em.email, liste: bd.liste } } } : { status: 'entfallen', grund: 'Schreiben aus' });
      } catch (x) {
        const r2 = fehlerErgebnis(x, a, c.jetzt);
        ergebnisse.set(a.id, r2);
        if (r2.status === 'halt') return { ergebnisse, halt: { pauseSek: r2.pauseSek } };
      }
      continue;
    }
    ziel.push({ a, email: em.email });
  }
  if (!ziel.length) return { ergebnisse };
  try {
    const w = await brevoSchreiben<BrevoListenAntwort>(`/contacts/lists/${bd.liste}/contacts/${bd.aktion === 'hinzu' ? 'add' : 'remove'}`, { emails: ziel.map(z => z.email) }, { zaehler: c.zaehler, env: c.env });
    if (!w) { for (const z of ziel) ergebnisse.set(z.a.id, { status: 'entfallen', grund: 'Schreiben aus' }); return { ergebnisse }; }
    const fehlt = adressen(w.json?.contacts?.failure);
    for (const z of ziel) {
      const kennung = z.a.kontaktId ?? '';
      if (bd.aktion === 'runter') ergebnisse.set(z.a.id, { status: 'gesendet', liste: { runter: kennung } });
      else if (fehlt.has(z.email)) ergebnisse.set(z.a.id, { status: 'offen', patch: { einzeln: true } });
      else ergebnisse.set(z.a.id, { status: 'gesendet', liste: { hinzu: { kontaktId: kennung, email: z.email, liste: bd.liste } } });
    }
    return { ergebnisse };
  } catch (x) {
    if (x instanceof BrevoApiFehler && x.status === 404) {
      // Liste fehlt in Brevo: hinzu scheitert sichtbar; herunter ist damit erledigt (dort steht niemand mehr).
      for (const z of ziel) ergebnisse.set(z.a.id, bd.aktion === 'runter' ? { status: 'entfallen', grund: 'Liste in Brevo nicht gefunden', liste: { runter: z.a.kontaktId ?? '' } } : { status: 'gescheitert', grund: 'Liste in Brevo nicht gefunden' });
      return { ergebnisse };
    }
    if (bd.aktion === 'hinzu' && x instanceof BrevoApiFehler && x.status === 400) {
      // Annahme: 400 fürs ganze Bündel = Kontakte fehlen in Brevo — einzeln anlegen.
      for (const z of ziel) ergebnisse.set(z.a.id, { status: 'offen', patch: { einzeln: true } });
      return { ergebnisse };
    }
    let halt: { pauseSek?: number } | undefined;
    for (const z of ziel) { const r = fehlerErgebnis(x, z.a, c.jetzt); ergebnisse.set(z.a.id, r); if (r.status === 'halt') halt = { pauseSek: r.pauseSek }; }
    return { ergebnisse, ...(halt ? { halt } : {}) };
  }
}

/**
 * Der Körper für POST /contacts (rein, exportiert für Tests). Liste der Formular-Art (sonst die Anfragen-Liste; nie die Newsletter-Liste) und — nur mit
 * Newsletter-Einwilligung mit vollem Nachweis — die Newsletter-Liste. Attribute nur, wenn ihr Name in den Einstellungen steht.
 */
export function eingangKoerper(f: FormularArt, k: KontaktSicht, email: string, e: BrevoEinstellungen, newsletterEinwilligung: boolean): Record<string, unknown> {
  // Listen NUR mit benannter Newsletter-Liste (Prüfung 13.11.) — die EINE Regel steht in lib/brevo/lead-daten.ts (`formularListen`, auch für die Homepage-Leads).
  const listIds = formularListen(f, e, newsletterEinwilligung);
  const attributes: Record<string, string> = {};
  if (e.herkunftAttribut) attributes[e.herkunftAttribut] = e.formulare?.[f]?.herkunft ?? FORMULAR_NAME[f];
  if (e.vornameAttribut && k.vorname?.trim()) attributes[e.vornameAttribut] = k.vorname.trim().slice(0, 80);
  if (e.nachnameAttribut && k.nachname?.trim()) attributes[e.nachnameAttribut] = k.nachname.trim().slice(0, 80);
  return { email, updateEnabled: true, ...(Object.keys(attributes).length ? { attributes } : {}), ...(listIds.length ? { listIds } : {}) };
}

// ── Takt, Morgenlauf, Lage ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Im Takt: einen Lauf anstoßen, wenn etwas fällig ist (nie öfter als alle 2 Min.). Liefert, ob gestartet wurde. Wirft nie. */
export async function ausgangImTakt(jetzt = Date.now()): Promise<boolean> {
  try {
    if (laeuft) return false;
    const e = await grundAn();
    if (!e) return false;
    const b = await ladeAusgang();
    if (b.pauseBis && Date.parse(b.pauseBis) > jetzt) return false;
    if (b.letzterLauf && jetzt - Date.parse(b.letzterLauf) < LAUF_ABSTAND_MS) return false;
    if (!faellige(b, jetzt).length) return false;
    void ausgangSenden({ jetzt: new Date(jetzt) }).catch(() => undefined);
    return true;
  } catch { return false; }
}

/** Morgenlauf: Aufträge älter als 30 Tage weg. Ohne Bestand nichts. */
export async function ausgangFristLauf(jetzt = new Date()): Promise<number> {
  const roh = await loadJson<unknown>(BREVO_AUSGANG);
  if (!roh) return 0;
  let n = 0;
  await updateJson<unknown>(BREVO_AUSGANG, cur => { const r = ausgangAufraeumen(ausgangLesen(cur), jetzt.getTime()); n = r.n; return r.n ? r.bestand : cur; });
  return n;
}

/** Für den Head of IT: nur Zähler. */
export async function ausgangLage(jetzt = Date.now()): Promise<{ an: boolean; offen: number; gescheitert: number; aeltesterOffenMin: number | null }> {
  const e = await grundAn().catch(() => null);
  const b = await ladeAusgang();
  const z = ausgangZaehler(b);
  const offen = Object.values(b.auftraege).filter(a => a.status === 'offen').map(a => Date.parse(a.angelegt)).filter(Number.isFinite);
  return { an: !!e?.automatik || Object.values(b.auftraege).some(a => a.art === 'liste' || a.art === 'loeschen' || a.art === 'lead'), offen: z.offen, gescheitert: z.gescheitert, aeltesterOffenMin: offen.length ? Math.max(0, Math.round((jetzt - Math.min(...offen)) / 60_000)) : null };
}
