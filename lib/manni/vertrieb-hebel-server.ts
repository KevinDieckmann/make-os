// ─── Vertriebs-Hebel für Manni (23.12., Manni führt den Vertrieb) — Server: lesen über `crmSicht`, rechnen rein, Karten nur in den Stapel ───────
// Drei Dinge, ohne Modell:
//   · `anrufVorbereitungFuer` — das Blatt zu EINEM Kontakt (lib/crm/anruf-vorbereitung.ts), Kontakt per Kennung oder eindeutigem Namen.
//   · `naechsteAktionenFuer` — die wertvollsten Handgriffe jetzt (lib/crm/naechste-aktion.ts) und `aktionKarteLegen` je Handgriff (Stapel, Klick der Person).
//   · `dealGruendeFuer` — Gewinn-/Verlustgründe gezählt (lib/crm/deal-gruende.ts).
// Nur Business, nur Personen im Haushalt der Inhaber mit Business-Sicht (Team-Konten haben keine `crmSicht`). Art. 18 fällt in `crmSicht` heraus.
// An das Modell gehen nur Kennungen, Zahlen, Tage, Arten und feste Vorlagen — Namen und Notizen zeigt die Bühne.

import type { CrmSicht } from './crm-sicht';
import type { NaechsteAktion } from '@/lib/crm/naechste-aktion';
import type { AnrufVorbereitungErgebnis } from '@/lib/crm/anruf-vorbereitung';
import type { DealGruende } from '@/lib/crm/deal-gruende';

export const VERTRIEB_HEBEL_NUR_BUSINESS = 'Vertriebs-Hebel (Anruf-Vorbereitung, nächste Schritte, Deal-Gründe) gibt es nur im Modus Business — oben umschalten (Manni wechselt nie selbst).';
const KEINE_SICHT = 'Die Markttraktion ist für diese Person nicht lesbar (nur Personen im Haushalt mit Business-Sicht, kein Team-Konto).';

type Nein = { ok: false; status: 401 | 403 | 404 | 409 | 503; fehler: string };
const nein = (status: Nein['status'], fehler: string): Nein => ({ ok: false, status, fehler });

/** Sicht der Person — nur Business, nur im Haushalt. */
export async function hebelSicht(person: string | undefined): Promise<{ ok: true; s: CrmSicht } | Nein> {
  if (!person) return nein(401, 'Keine Person — das liest Manni nur für eine angemeldete Person.');
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const k = await kontoSicht(person).catch(() => null);
  if (!k?.imHaushalt || k.operativ || !k.business) return nein(403, VERTRIEB_HEBEL_NUR_BUSINESS);
  const { werkzeugSperreFuer } = await import('@/lib/datenschutz/ki-werkzeuge');
  const sperre = await werkzeugSperreFuer('crm', person);
  if (sperre) return nein(403, sperre);
  const { crmSicht } = await import('./crm-sicht');
  const s = await crmSicht(person);
  return s ? { ok: true, s } : nein(403, KEINE_SICHT);
}

// ── 1 · Anruf-Vorbereitung ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export type KontaktTreffer = { ok: true; id: string } | { ok: false; grund: 'fehlt' | 'ausgenommen' | 'keiner' | 'mehrere'; ids?: string[] };

/** Kontakt per Kennung oder eindeutigem Namen/Firma/Adresse in der Sicht (rein bis auf die Sicht). Mehrdeutig → nur Kennungen, nie Namen. */
export async function kontaktAufloesen(s: CrmSicht, suche: unknown): Promise<KontaktTreffer> {
  const h = typeof suche === 'string' ? suche.trim().slice(0, 160) : '';
  if (!h) return { ok: false, grund: 'fehlt' };
  if (s.eingeschraenkt.has(h)) return { ok: false, grund: 'ausgenommen' };
  const [{ eindeutig }, { anzeigename }, { suchPasst }] = await Promise.all([import('./crm-sicht'), import('@/lib/make-one/crm'), import('@/lib/text/such-norm')]);
  const r = eindeutig(s.kontakte, h, k => [anzeigename(k), k.firma, k.email, ...(k.emails ?? []).map(e => e.adresse)], suchPasst);
  if (!r) return { ok: false, grund: 'keiner' };
  if (Array.isArray(r)) return { ok: false, grund: 'mehrere', ids: r.map(k => k.id) };
  return { ok: true, id: r.id };
}

export async function anrufVorbereitungFuer(person: string | undefined, kontakt: unknown): Promise<{ ok: true; s: CrmSicht; treffer: KontaktTreffer; ergebnis?: AnrufVorbereitungErgebnis } | Nein> {
  const v = await hebelSicht(person);
  if (!v.ok) return v;
  const treffer = await kontaktAufloesen(v.s, kontakt);
  if (!treffer.ok) return { ok: true, s: v.s, treffer };
  const { anrufVorbereitung } = await import('@/lib/crm/anruf-vorbereitung');
  return { ok: true, s: v.s, treffer, ergebnis: anrufVorbereitung(v.s, treffer.id) };
}

/** Das Blatt als Text eines Anruf-Leitfadens (Karte `anruf_leitfaden`) — nur feste Vorlagen, Tage und Arten. Rein. */
export function leitfadenText(zeilen: readonly string[]): string {
  return zeilen.filter(z => !z.startsWith('Anruf-Vorbereitung')).join('\n').slice(0, 6000);
}

// ── 2 · Nächste Aktionen ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Die Eingänge der Rangfolge aus der Sicht (lesen; Follow-up-Regeln der Person für „Angebot hat schon eine Regel“). */
export async function aktionsEingang(s: CrmSicht): Promise<import('@/lib/crm/naechste-aktion').AktionEingang> {
  const [{ leads }, { faellige }, { angeboteWarten }, { regelnLageFuer }] = await Promise.all([
    import('@/lib/crm/leads'), import('@/lib/crm/followup'), import('@/lib/crm/vertrieb-nachlauf'), import('@/lib/crm/followup-regel-server'),
  ]);
  const frei = (id: string | undefined) => { const k = id ? s.kontakt(id) : undefined; return !!k && !k.werbesperre && !s.eingeschraenkt.has(k.id); };
  const akt = new Map(s.kontakte.map(k => [k.id, k.aktivitaeten ?? []] as const));
  const regeln = await regelnLageFuer(s.person).catch(() => null);
  // Fail-closed: sind die Regeln nicht lesbar, gilt jedes Angebot als „hat schon eine Regel“ (kein doppelter Vorschlag).
  const angebote = angeboteWarten(s.crm.angebote ?? [], akt, s.heute);
  const mitRegel = new Set<string>(regeln ? regeln.filter(r => r.ab?.id).map(r => r.ab!.id) : angebote.map(a => a.angebotId));
  return {
    heute: s.heute,
    chancen: s.crm.chancen,
    leads: leads(s.kontakte, s.crm, s.heute),
    faellige: faellige(s.kontakte, s.crm, s.heute, { wertelisten: s.crm.wertelisten, ausgeblendet: s.eingeschraenkt }),
    angeboteWarten: angebote,
    mitOffenemFollowup: new Set(s.crm.followups.filter(f => f.status === 'offen' && f.kontaktId).map(f => f.kontaktId!)),
    angeboteMitRegel: mitRegel,
    kontaktFrei: frei,
  };
}

export async function naechsteAktionenFuer(person: string | undefined, n?: number): Promise<{ ok: true; s: CrmSicht; aktionen: NaechsteAktion[] } | Nein> {
  const v = await hebelSicht(person);
  if (!v.ok) return v;
  const { naechsteAktionen } = await import('@/lib/crm/naechste-aktion');
  return { ok: true, s: v.s, aktionen: naechsteAktionen(await aktionsEingang(v.s), n) };
}

export type KartenErgebnis = { ok: true; vorschlagId: string; schon: boolean } | { ok: false; grund: string };

/** Feste Kennung einer Karte aus „nächste Schritte“ — je Handgriff und Tag (zweimal fragen legt nichts doppelt). Rein. */
export const aktionKennung = (a: Pick<NaechsteAktion, 'art' | 'kennung'>, heute: string): string => `nba:${a.art}:${a.kennung}:${heute}`;

/** Eine CRM-Karte über die Prüfwege von `crm_vorschlag` ablegen (Art. 18, Werbesperre, Kanal-Ampel) — mit fester Kennung. */
export async function crmKarteAblegen(person: string, eingabe: Record<string, unknown>, einmalig: string, anlass: string, quelle: 'gespraech' | 'lauf'): Promise<KartenErgebnis> {
  const { crmVorschlagPlanen, CRM_VORSCHLAG_WERKZEUG } = await import('./crm-vorschlag');
  const p = await crmVorschlagPlanen(eingabe, person);
  if ('fehler' in p) return { ok: false, grund: p.fehler.meldung.slice(0, 200) };
  const { lege } = await import('./stapel');
  const vorher = new Date(Date.now() - 1000).toISOString();
  const v = await lege({
    werkzeug: CRM_VORSCHLAG_WERKZEUG, gruppe: 'crm', titel: p.plan.titel, ...(p.plan.vorher ? { vorher: p.plan.vorher } : {}), nachher: p.plan.nachher,
    eingabe: p.plan.eingabe, person, quelle, bezug: { art: 'crm', id: einmalig }, anlass, einmalig,
  }, { gespraech: 'business' });
  // `lege` gibt bei derselben Kennung die vorhandene Karte zurück — dann lag sie schon da (auch abgelehnt: kein zweites Mal).
  return { ok: true, vorschlagId: v.id, schon: v.zeit < vorher };
}

/** Die vorbereitete Karte eines Handgriffs legen (nur Stapel). Anruf-Leitfaden bekommt den Text aus der Anruf-Vorbereitung. */
export async function aktionKarteLegen(person: string, s: CrmSicht, a: NaechsteAktion, quelle: 'gespraech' | 'lauf' = 'gespraech'): Promise<KartenErgebnis> {
  const { AKTION_NAME, anrufRueckfall } = await import('@/lib/crm/naechste-aktion');
  const anlass = `Nächster Schritt im Vertrieb: ${AKTION_NAME[a.art]}`;
  const einmalig = aktionKennung(a, s.heute);
  if (a.karte.werkzeug === 'followup_regel_vorbereiten') {
    const [{ FOLLOWUP_REGEL_WERKZEUGE, FOLLOWUP_REGEL_WERKZEUG }, { istWerkzeugErgebnis }] = await Promise.all([import('./followup-regel-werkzeuge'), import('@/lib/werkzeuge/vertrag')]);
    const r = await FOLLOWUP_REGEL_WERKZEUGE[FOLLOWUP_REGEL_WERKZEUG].lauf(a.karte.eingabe, '', person, { sicht: 'business' });
    if (istWerkzeugErgebnis(r) && r.art === 'braucht_freigabe' && r.vorschlagId) return { ok: true, vorschlagId: r.vorschlagId, schon: false };
    return { ok: false, grund: (istWerkzeugErgebnis(r) ? r.meldung : String(r)).slice(0, 200) };
  }
  let eingabe = a.karte.eingabe;
  if (eingabe.art === 'anruf_leitfaden' && a.kontaktId) {
    const [{ anrufVorbereitung, anrufVorbereitungZeilen }, { EINWAND_NAME }] = await Promise.all([import('@/lib/crm/anruf-vorbereitung'), import('@/lib/crm/einwaende')]);
    const v = anrufVorbereitung(s, a.kontaktId);
    eingabe = v.ok ? { ...eingabe, text: leitfadenText(anrufVorbereitungZeilen(v.v, x => EINWAND_NAME[x])) } : anrufRueckfall(a.kontaktId, s.heute).eingabe;
  }
  const r = await crmKarteAblegen(person, eingabe, einmalig, anlass, quelle);
  // Kanal rot o. Ä. für die Mail bzw. den Leitfaden → wenigstens ein Anruf-Follow-up für heute (dieselben Prüfwege).
  if (!r.ok && a.kontaktId && eingabe.art !== 'followup') return crmKarteAblegen(person, anrufRueckfall(a.kontaktId, s.heute).eingabe, `${einmalig}:anruf`, anlass, quelle);
  return r;
}

// ── 3 · Gewinn-/Verlustgründe ────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dealGruendeFuer(person: string | undefined, tage?: number): Promise<{ ok: true; g: DealGruende } | Nein> {
  const v = await hebelSicht(person);
  if (!v.ok) return v;
  const [{ dealGruende }, { verlustgruende }] = await Promise.all([import('@/lib/crm/deal-gruende'), import('@/lib/crm/pipeline')]);
  return { ok: true, g: dealGruende(v.s.crm.chancen, v.s.heute, { ...(tage !== undefined ? { tage } : {}), verlustgruende: verlustgruende(v.s.crm.wertelisten) }) };
}
