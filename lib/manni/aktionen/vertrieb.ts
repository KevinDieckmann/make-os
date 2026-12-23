// ─── Aktions-Katalog · Vertrieb (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Gleiche Regeln: Route der Oberfläche, Felder, Wirkung, Vorschau — rein, client-sicher,
// keine Namen/Beträge. Hilfen (`t`, `mitWert`) bei Bedarf hier lokal definieren, nicht aus aktionen.ts importieren (Kreis).
//
// Paket P1 (MANNI_ABDECKUNG.md): was die Oberfläche der Markttraktion per Klick kann und Manni bisher nicht erreichte —
//   · Person anlegen, Firma anlegen            POST /api/crm/person   (der EINE Weg „Person anlegen“: Dublette/Art. 18 → 409, Firma verknüpfen)
//   · Angebot: neue Version, gesendet, Versand POST /api/crm/angebot  (`version` · `gesendet` · `brevo-senden` — Versand = außen)
//   · „Angebot anfordern“, externe Links       POST /api/crm/formulare (`anfordern` = außen: versendet mit Leitplanken; Links nur wer steuern darf)
//   · Netzwerken: erfassen, Danke raus/Verzicht POST /api/netzwerken
//   · Vernetzen-Runde: Status je Person        POST /api/crm/netzwerk
// Alle diese Routen (außer `crm/netzwerk` und `version`) nehmen NUR eine Sitzung — ein Ja über einen Kanal (Dienstweg) führt nichts aus, die Karte bleibt offen.
// Nicht hier (ein Weg statt zwei): Deal-Felder, Kontakt/Firma archivieren bzw. Papierkorb → `crm_vorschlag` (lib/manni/crm-vorschlag.ts — dort mit
// Art.-18-Sicht und Stand); Deal „archivieren“ = Stufe geparkt/verloren (`deal_stufe`).
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { adresseStehtImSatz } from '@/lib/manni/adresse-im-satz';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
/** „a, b“ → ['a', 'b'] — leere fallen weg, doppelte auch. */
const kennungen = (v: unknown): string[] => [...new Set(String(v ?? '').split(',').map(x => x.trim()).filter(Boolean))];
/** Die UUID der Karten-Kennung (`mk-<uuid>`) — für Routen, die eine reine UUID als Wiederholungs-Schlüssel erwarten. */
const uuidAus = (kennung: string) => kennung.replace(/^[a-z]+-/, '');

const ANREDEN = ['Sie', 'Du'] as const;
/** Lebensphasen und Herkunft — dieselben Kennungen wie `LEBENSPHASEN`/`HERKUNFT` in lib/make-one/crm.ts (Wächter prüft den Gleichlauf). */
export const KONTAKT_LEBENSPHASEN = ['kontakt', 'interessent', 'kunde', 'ex_kunde', 'partner', 'multiplikator'] as const;
export const KONTAKT_HERKUNFT = ['selbst', 'bekannt', 'vertrag', 'veranstaltung', 'hubspot', 'empfehlung', 'recherche'] as const;
/** Nächste Schritte einer Erfassung — Kennungen aus `SCHRITTE` in lib/crm/netzwerken.ts, ohne „termin“ (Termine legt termin_vorbereiten an). */
export const ERFASSEN_SCHRITTE = ['qualifizieren', 'followup', 'vermitteln', 'andere', 'angebot', 'makeone', 'nur-kontakt'] as const;
/** Schritte der Vernetzen-Runde (POST /api/crm/netzwerk). */
export const NETZ_SCHRITTE = ['profil', 'nicht_gefunden', 'angefragt', 'vernetzt', 'geschrieben', 'antwort', 'zurueckgezogen', 'abgelehnt'] as const;
/** Ein „Ja, ihr dürft schreiben“ ist eine Einwilligung (Wortlaut + Beleg) — die vermerkt die Person selbst, nie eine Karte von Manni. */
export const NETZ_JA_NUR_VON_HAND = 'Ein „Ja“ auf LinkedIn ist eine Einwilligung mit Wortlaut — das vermerkt die Person selbst in der Vernetzen-Runde. Ich bereite nur „Gespräch vereinbart“ oder „kein Interesse“ vor.';
export const LINK_ADRESSE_HINWEIS = 'Die Adresse des Links zeigt nur die Seite Formulare — dort „Link erneuern“ wählen, dann steht sie einmal zum Kopieren da.';

const KONTAKT_ID = /^c-[a-z0-9-]{2,80}$/;
const LINK_ID = /^fl-[a-z0-9-]{4,60}$/;

// ── Prospecting (23.12., Lücke 9): Zielliste pflegen, einen Eintrag in die Kartei übernehmen ────────────────────────────────────────────
// Zielliste = PATCH /api/state/prospects (Einzeländerung mit Stand je Zeile, 409 bei fremder Änderung) — derselbe Weg wie die Oberfläche
// (components/os/ProspectingView.tsx). Übernehmen = POST /api/crm/person, GENAU der Körper der Oberfläche (mit Person `weg: 'prospecting'`,
// sonst `aktion: 'firma'`); Dublette/Art. 18 → 409 der Route. Alle `freigabe: 'sitzung'` (nie Dienstweg/Kanal). Nicht hier: Senden, Web-Anreichern,
// automatisches Übernehmen. Den Kartei-Vermerk am Prospect (`kartei`) setzt danach `zielliste_aendern` nicht von selbst — die Oberfläche zeigt die Firma.
export const PROSPECT_STATUS = ['neu', 'qualifiziert', 'kontaktiert', 'verworfen'] as const;
const PROSPECT_ID = /^p-[a-z0-9-]{1,80}$/;
const PROSPECT_FELDER = {
  domain: { typ: 'text', max: 200, beschreibung: 'Webseite/Domain (optional)' },
  industry: { typ: 'text', max: 200, beschreibung: 'Branche (optional)' },
  size: { typ: 'text', max: 200, beschreibung: 'Größe, z. B. „11–50“ (optional)' },
  region: { typ: 'text', max: 200, beschreibung: 'Region/Stadt (optional)' },
  status: { typ: 'wahl', werte: PROSPECT_STATUS, beschreibung: 'Status in der Zielliste (ohne Angabe: neu)' },
  fit: { typ: 'text', max: 2000, beschreibung: 'Warum sie passt — in den Worten der Person (optional)' },
  angle: { typ: 'text', max: 2000, beschreibung: 'Aufhänger für die Ansprache (optional)' },
} as const;
const prospectZeile = (f: Readonly<Record<string, unknown>>) => [f.company && `„${t(f.company, 100)}“`, f.industry && t(f.industry, 60), f.region && t(f.region, 60), f.size && t(f.size, 40), f.domain && t(f.domain, 80), f.status && `Status ${t(f.status, 20)}`].filter(Boolean).join(' · ');
/** Neue Kennung wie `prospectKennung` (lib/make-one/prospecting-data.ts): aus dem Namen + Zufallsteil der Karte — wiederholbar, nie aus der Zeit. */
const neueProspectKennung = (name: unknown, kennung: string) => `p-${String(name ?? '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'firma'}-${uuidAus(kennung).replace(/[^a-z0-9]/g, '').slice(0, 12)}`;

/** Felder von `prospect_uebernehmen`, die NUR der Server aus dem Bestand der Zielliste setzt (Angaben des Modells fallen weg). */
const PROSPECT_SYSTEM = 'Setzt das System aus der Zielliste — nicht angeben';
const PROSPECT_AUS_BESTAND = ['company', 'domain', 'industry', 'size'] as const;
/** Text WÖRTLICH für die Karte — Leerraum zusammengefasst, nie gekürzt (Feld-Grenzen prüft `aktionPruefen`). */
const wort = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
/** Antwort, wenn eine E-Mail genannt war, die nicht wörtlich in der Nachricht der Person steht. */
export const PROSPECT_EMAIL_WEG = 'Die E-Mail habe ich weggelassen: übernommen wird eine Adresse nur, wenn du sie selbst in deine Nachricht schreibst.';

/**
 * Rein (23.12., Sicherheitsprüfung): die Felder für `prospect_uebernehmen` aus dem gelesenen Eintrag der Zielliste — Firmendaten NUR aus dem Bestand,
 * die E-Mail nur, wenn sie wörtlich unter den Adressen der Nachricht der Person steht (`imSatz`; ohne Liste nie). Grenzen wie die Felder (sonst `null` = keine Karte).
 */
export function prospectFelder(felder: Readonly<Record<string, unknown>>, eintrag: Readonly<Record<string, unknown>>, imSatz: readonly string[] | null | undefined): { felder: Record<string, unknown>; emailWeg: boolean } | null {
  const aus: Record<string, unknown> = { ...felder };
  for (const k of PROSPECT_AUS_BESTAND) delete aus[k];
  const grenze: Record<typeof PROSPECT_AUS_BESTAND[number], number> = { company: 200, domain: 300, industry: 200, size: 200 };
  for (const k of PROSPECT_AUS_BESTAND) {
    const v = eintrag[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (v.length > grenze[k]) return null;
    aus[k] = v;
  }
  if (typeof aus.company !== 'string' || !aus.company) return null;
  let emailWeg = false;
  if (typeof aus.email === 'string' && aus.email) {
    const a = aus.email.trim().toLowerCase();
    if (adresseStehtImSatz(a, imSatz)) aus.email = a;
    else { delete aus.email; emailWeg = true; }
  }
  return { felder: aus, emailWeg };
}

const AKTIONEN_PROSPECTING: readonly AktionDef[] = [
  {
    id: 'zielliste_setzen', bereich: 'vertrieb', titel: 'Firma auf die Zielliste setzen',
    beschreibung: 'Setzt eine NEUE Firma auf die Zielliste des Prospectings (Status „neu“, ohne Angabe). Nur Firmendaten, keine Personen. Steht sie schon dort (funde_stand teil zielliste), stattdessen zielliste_aendern. Angeschrieben wird niemand.',
    route: '/api/state/prospects', methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'funde_stand',
    felder: { company: { typ: 'text', max: 200, beschreibung: 'Name der Firma' }, ...PROSPECT_FELDER },
    pflicht: ['company'],
    anfrage: (f, kennung) => ({ ops: [{ op: 'upsert', eintrag: { id: neueProspectKennung(f.company, kennung), company: f.company, status: f.status ?? 'neu', ...mitWert({ domain: f.domain, industry: f.industry, size: f.size, region: f.region, fit: f.fit, angle: f.angle }), source: 'Manni', addedAt: new Date().toISOString() } }] }),
    vorschau: f => `Neu auf der Zielliste: ${prospectZeile(f)} · nur Firmendaten, es geht nichts raus`,
    zeigen: () => WEG.prospecting(),
  },
  {
    id: 'zielliste_aendern', bereich: 'vertrieb', titel: 'Eintrag der Zielliste ändern',
    beschreibung: 'Ändert einen Eintrag der Zielliste (Status, Branche, Fit, Aufhänger …) mit dem Stand vom Vorbereiten — inzwischen geändert → nichts gespeichert. Kennung p-… aus funde_stand teil zielliste.',
    route: '/api/state/prospects', methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'funde_stand',
    stand: { liste: 'state.prospects', feld: 'stand', idFeld: 'id' },
    felder: { id: { typ: 'text', max: 82, beschreibung: 'Kennung des Eintrags (p-…)' }, company: { typ: 'text', max: 200, beschreibung: 'Neuer Name der Firma (optional)' }, ...PROSPECT_FELDER },
    pflicht: ['id'],
    pruefen: f => (!PROSPECT_ID.test(String(f.id)) ? 'id: Kennung p-… erwartet.' : ['company', ...Object.keys(PROSPECT_FELDER)].some(n => f[n] !== undefined) ? null : 'Nichts zu ändern — nenne mindestens ein Feld.'),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'teil', id: f.id, felder: mitWert({ company: f.company, domain: f.domain, industry: f.industry, size: f.size, region: f.region, status: f.status, fit: f.fit, angle: f.angle }), ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Zielliste ${t(f.id, 82)}: ${prospectZeile(f) || '—'} · es geht nichts raus`,
    zeigen: () => WEG.prospecting(),
  },
  {
    id: 'zielliste_entfernen', bereich: 'vertrieb', titel: 'Eintrag von der Zielliste löschen',
    beschreibung: 'Löscht einen Eintrag ganz von der Zielliste (endgültig). Wer ihn nur aussortieren will: zielliste_aendern mit status verworfen. Kennung p-… aus funde_stand teil zielliste.',
    route: '/api/state/prospects', methode: 'PATCH', wirkung: 'loeschen', liestAus: 'funde_stand',
    stand: { liste: 'state.prospects', feld: 'stand', idFeld: 'id' },
    felder: { id: { typ: 'text', max: 82, beschreibung: 'Kennung des Eintrags (p-…)' } },
    pflicht: ['id'],
    pruefen: f => (PROSPECT_ID.test(String(f.id)) ? null : 'id: Kennung p-… erwartet.'),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'delete', id: f.id, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `Eintrag ${t(f.id, 82)} wird von der Zielliste gelöscht (endgültig) — die Kartei bleibt unberührt`,
    zeigen: () => WEG.prospecting(),
  },
  {
    // 23.12. (Sicherheitsprüfung Manni-Karten): die Firmendaten kommen NUR aus dem Bestand der Zielliste — über die Kennung p-… beim Vorbereiten UND beim Ja
    // gelesen (Stand des Eintrags; inzwischen geändert → 409, nichts geschrieben; lib/manni/aktion-werkzeug.ts). Was das Modell in company/domain/industry/size
    // schreibt, fällt weg. Eine E-Mail nur, wenn sie WÖRTLICH in der Nachricht der Person dieses Zugs steht (lib/manni/adresse-im-satz.ts) — sonst ohne.
    // Die Karte zeigt alles, was übernommen wird (Firma, Branche, Webseite, Größe, Ansprechpartner mit E-Mail und Position) vollständig.
    id: 'prospect_uebernehmen', bereich: 'vertrieb', titel: 'Eintrag der Zielliste in die Kartei übernehmen',
    beschreibung: 'Übernimmt eine Firma der Zielliste in die Kartei (wie „In die Kartei“ im Prospecting) — Kennung p-… aus funde_stand teil zielliste; die Firmendaten nimmt der Server aus der Zielliste. Mit vorname/nachname zusätzlich den Ansprechpartner über den Weg „Person anlegen“ (Herkunft Recherche); eine E-Mail nur, wenn die Person sie selbst in ihre Nachricht geschrieben hat. Gibt es die Person schon, lehnt der Server ab. Keine Einwilligung, es geht nichts raus.',
    route: '/api/crm/person', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'funde_stand',
    felder: {
      prospect: { typ: 'text', max: 82, beschreibung: 'Kennung des Eintrags der Zielliste (p-…)' },
      vorname: { typ: 'text', max: 80, beschreibung: 'Vorname des Ansprechpartners (optional)' },
      nachname: { typ: 'text', max: 80, beschreibung: 'Nachname des Ansprechpartners (optional)' },
      email: { typ: 'text', max: 160, beschreibung: 'E-Mail des Ansprechpartners (optional, nur mit Namen und nur, wenn die Person sie selbst geschrieben hat)' },
      position: { typ: 'text', max: 120, beschreibung: 'Position des Ansprechpartners (optional, nur mit Namen)' },
      company: { typ: 'text', max: 200, beschreibung: PROSPECT_SYSTEM },
      domain: { typ: 'text', max: 300, beschreibung: PROSPECT_SYSTEM },
      industry: { typ: 'text', max: 200, beschreibung: PROSPECT_SYSTEM },
      size: { typ: 'text', max: 200, beschreibung: PROSPECT_SYSTEM },
    },
    pflicht: ['prospect'],
    pruefen: f => (!PROSPECT_ID.test(String(f.prospect)) ? 'prospect: Kennung p-… erwartet (funde_stand teil zielliste).' : !f.vorname && !f.nachname && (f.email || f.position) ? 'email/position gehören zu einem Ansprechpartner — nenne vorname oder nachname.' : null),
    anfrage: (f, kennung) => (f.vorname || f.nachname
      ? { aktion: 'anlegen', weg: 'prospecting', id: `c-${uuidAus(kennung)}`, person: { vorname: f.vorname ?? '', nachname: f.nachname ?? '', email: f.email ?? '', position: f.position ?? '', firma: f.company, ...(f.domain ? { webseite: f.domain } : {}), firmaZusatz: mitWert({ branche: f.industry, mitarbeiter: f.size }) } }
      : { aktion: 'firma', firma: mitWert({ name: f.company, webseite: f.domain, branche: f.industry, mitarbeiter: f.size }) }),
    vorschau: f => [
      `Firma „${wort(f.company)}“ in die Kartei (Zielliste ${wort(f.prospect)})`, f.industry && `Branche ${wort(f.industry)}`, f.domain && `Webseite ${wort(f.domain)}`, f.size && `Größe ${wort(f.size)}`,
      (f.vorname || f.nachname) && `mit Ansprechpartner ${`${wort(f.vorname)} ${wort(f.nachname)}`.trim()}${f.position ? `, Position ${wort(f.position)}` : ''}${f.email ? `, E-Mail ${wort(f.email)}` : ', ohne E-Mail'}`,
      'Herkunft Recherche — keine Einwilligung, es geht nichts raus',
    ].filter(Boolean).join(' · '),
    zeigen: (f, kennung) => (f.vorname || f.nachname ? WEG.kontakt(`c-${uuidAus(kennung)}`) : WEG.firma()),
  },
];

export const AKTIONEN_VERTRIEB: readonly AktionDef[] = [
  {
    // Der Weg der Kartei („+ Kontakt“, components/os/crm/daten.ts): Dublette (Mail, Nummer + Nachname) und Art. 18 lehnt die Route mit 409 ab,
    // die Firma wird verknüpft bzw. angelegt, Sperrliste und Herkunft stempelt der Server. Nie eine Einwilligung — die gibt es nur mit Wortlaut + Beleg.
    id: 'kontakt_anlegen', bereich: 'vertrieb', titel: 'Kontakt anlegen',
    beschreibung: 'Legt eine NEUE Person in der Kartei an (wie „+ Kontakt“) — erst mit crm_suche prüfen, ob es sie schon gibt; eine Dublette lehnt der Server ab. Angaben nur so, wie die Person sie nennt. Firma als Name (wird verknüpft oder neu angelegt) oder Kennung f-…. Mit naechsterSchritt + schrittDatum entsteht ein Follow-up. Keine Einwilligung, keine Notiz zu Dritten — dafür notiere_kontakt bzw. crm_vorschlag.',
    route: '/api/crm/person', methode: 'POST', wirkung: 'intern',
    felder: {
      vorname: { typ: 'text', max: 80, beschreibung: 'Vorname (Vor- oder Nachname ist Pflicht)' },
      nachname: { typ: 'text', max: 80, beschreibung: 'Nachname' },
      email: { typ: 'text', max: 160, beschreibung: 'E-Mail (optional)' },
      telefon: { typ: 'text', max: 60, beschreibung: 'Telefon (optional)' },
      mobil: { typ: 'text', max: 60, beschreibung: 'Handy (optional)' },
      position: { typ: 'text', max: 120, beschreibung: 'Position (optional)' },
      linkedin: { typ: 'text', max: 300, beschreibung: 'LinkedIn-Profil (optional)' },
      firma: { typ: 'text', max: 140, beschreibung: 'Firma als Name (optional)' },
      firmaId: { typ: 'text', max: 66, beschreibung: 'Firma als Kennung f-… (statt firma)' },
      anrede: { typ: 'wahl', werte: ANREDEN, beschreibung: 'Anrede (optional)' },
      lebensphase: { typ: 'wahl', werte: KONTAKT_LEBENSPHASEN, beschreibung: 'Lebensphase (ohne Angabe: kontakt)' },
      herkunft: { typ: 'wahl', werte: KONTAKT_HERKUNFT, beschreibung: 'Woher die Daten stammen (Art. 14): selbst angegeben, persönlich bekannt, Veranstaltung, Empfehlung, Recherche …' },
      naechsterSchritt: { typ: 'text', max: 300, beschreibung: 'Nächster Schritt → Follow-up (nur mit schrittDatum)' },
      schrittDatum: { typ: 'datum', beschreibung: 'Datum des nächsten Schritts JJJJ-MM-TT' },
    },
    pflicht: [],
    pruefen: f => (!f.vorname && !f.nachname ? 'Es fehlt: vorname oder nachname.' : (f.naechsterSchritt ? !f.schrittDatum : !!f.schrittDatum) ? 'naechsterSchritt und schrittDatum gehören zusammen.' : null),
    anfrage: (f, kennung) => ({
      aktion: 'anlegen', weg: 'kartei', id: `c-${uuidAus(kennung)}`,
      person: {
        ...mitWert({ vorname: f.vorname, nachname: f.nachname, email: f.email, telefon: f.telefon, mobil: f.mobil, position: f.position, linkedin: f.linkedin, firma: f.firmaId ? undefined : f.firma, firmaId: f.firmaId, anrede: f.anrede, lebensphase: f.lebensphase, herkunft: f.herkunft }),
        ...(f.naechsterSchritt && f.schrittDatum ? { naechsterSchritt: { text: f.naechsterSchritt, datum: f.schrittDatum } } : {}),
      },
    }),
    vorschau: f => [`${t(f.vorname, 80)} ${t(f.nachname, 80)}`.trim(), f.firma && `Firma ${t(f.firma, 80)}`, f.firmaId && `Firma ${t(f.firmaId, 66)}`, f.email && t(f.email, 80), f.naechsterSchritt && `nächster Schritt ${t(f.schrittDatum, 10)}: ${t(f.naechsterSchritt, 80)}`, 'neu in der Kartei — keine Einwilligung, nichts wird versendet'].filter(Boolean).join(' · '),
    zeigen: (_f, kennung) => WEG.kontakt(`c-${uuidAus(kennung)}`),
  },
  {
    // „+ Firma“ der Kartei: derselbe Weg (`firmaSichern`) — vorhandene Firma wird verknüpft statt verdoppelt, eine aus dem Papierkorb kommt zurück.
    id: 'firma_anlegen', bereich: 'vertrieb', titel: 'Firma anlegen',
    beschreibung: 'Legt eine Firma in der Kartei an (wie „+ Firma“) — gibt es sie schon (gleicher Name ohne Rechtsform, gleiche Domain), entsteht keine zweite. Weitere Stammdaten danach über crm_vorschlag art firma_felder.',
    route: '/api/crm/person', methode: 'POST', wirkung: 'intern',
    felder: {
      name: { typ: 'text', max: 160, beschreibung: 'Name der Firma, gern mit Rechtsform' },
      webseite: { typ: 'text', max: 300, beschreibung: 'Webseite (optional)' },
      branche: { typ: 'text', max: 160, beschreibung: 'Branche (optional)' },
      stadt: { typ: 'text', max: 160, beschreibung: 'Stadt (optional)' },
      mitarbeiter: { typ: 'text', max: 160, beschreibung: 'Größe, z. B. „11–50“ (optional)' },
    },
    pflicht: ['name'],
    anfrage: f => ({ aktion: 'firma', firma: mitWert({ name: f.name, webseite: f.webseite, branche: f.branche, stadt: f.stadt, mitarbeiter: f.mitarbeiter }) }),
    vorschau: f => [`Firma „${t(f.name, 100)}“`, f.branche && t(f.branche, 60), f.stadt && t(f.stadt, 60), f.webseite && t(f.webseite, 80)].filter(Boolean).join(' · '),
    zeigen: () => WEG.firma(),
  },
  {
    id: 'angebot_version', bereich: 'vertrieb', titel: 'Neue Version eines Angebots',
    beschreibung: 'Legt zu einem GESTELLTEN Angebot eine neue Version als Entwurf an (wie „Neue Version“) — das alte bleibt unverändert, verschickt wird nichts. Kennung aus angebote_lage. Den neuen Entwurf danach über crm_vorschlag art angebot_entwurf ändern.',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'intern',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung des gestellten Angebots' } },
    pflicht: ['id'],
    // Der Stand hält fest, WELCHES Angebot die Karte meint (Name an der Karte, unbekannte Kennung → keine Karte); die Route selbst nimmt keinen.
    stand: { liste: 'angebote', feld: 'stand', idFeld: 'id' },
    anfrage: f => ({ aktion: 'version', id: f.id }),
    vorschau: f => `neue Version von Angebot ${t(f.id, 40)} als Entwurf — das gestellte bleibt, nichts wird versendet`,
    zeigen: () => WEG.angebot(),
  },
  {
    // „Gesendet“ ist eine Aussage über etwas, das die Person außerhalb getan hat (im Verlauf des Kontakts sichtbar) — die Route nimmt nur einen Klick.
    id: 'angebot_gesendet', bereich: 'vertrieb', titel: 'Angebot als gesendet vermerken',
    beschreibung: 'Vermerkt an einem GESTELLTEN Angebot, dass die Person es selbst verschickt hat (Post, eigenes Mail-Programm) — steht danach im Verlauf des Kontakts. Es wird dabei nichts versendet. Nur, wenn die Person sagt, dass es raus ist.',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'aussen',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung des gestellten Angebots' } },
    pflicht: ['id'],
    stand: { liste: 'angebote', feld: 'stand', idFeld: 'id' },
    anfrage: f => ({ aktion: 'gesendet', id: f.id }),
    vorschau: f => `Angebot ${t(f.id, 40)} als gesendet vermerkt (Verlauf des Kontakts) — versendet wird dabei nichts`,
    zeigen: () => WEG.angebot(),
  },
  {
    // Versand über Brevo (Knopf „Senden“ am gestellten Angebot). Empfänger ist die Ansprechperson des Angebots — nie eine Adresse vom Modell.
    // 19.12.: Der Vorrang liegt beim Postfach der GESELLSCHAFT des Angebots (Werkzeug `beleg_mail_vorbereiten`, lib/manni/mail-neu.ts — derselbe Weg wie
    // der Knopf „Über <Postfach> senden (mit PDF)“); Brevo ist der Weg, wenn für die Gesellschaft kein eigenes Postfach angebunden ist. Die EINE Regel
    // dazu: lib/manni/angebot-versandweg.ts (`angebotVersandweg`).
    // Die Bestätigungen der Oberfläche (Werbesperre, § 7 UWG, „trotzdem“) schickt Manni NIE mit: verlangt die Route eine, bleibt die Karte offen.
    id: 'angebot_senden', bereich: 'vertrieb', titel: 'Angebot versenden',
    beschreibung: 'Verschickt ein GESTELLTES Angebot mit PDF per Mail an die Ansprechperson des Angebots — über BREVO (fester Brevo-Absender, wie „Senden“). Soll es aus dem eigenen Postfach der Gesellschaft gehen (Normalfall, sobald eins angebunden ist), nimm stattdessen beleg_mail_vorbereiten; diese Aktion ist der Weg, wenn die Gesellschaft kein Postfach hat oder die Person ausdrücklich Brevo will. Empfänger und Betrag stehen an der Karte. Verlangt der Versand eine Bestätigung (Werbesperre, erste Ansprache), geht es nur in der Oberfläche. Nur auf ausdrückliches Ja aus der eigenen Sitzung.',
    route: '/api/crm/angebot', methode: 'POST', wirkung: 'aussen',
    felder: { id: { typ: 'text', max: 80, beschreibung: 'Kennung des gestellten Angebots' } },
    pflicht: ['id'],
    stand: { liste: 'angebote', feld: 'stand', idFeld: 'id' },
    anfrage: (f, kennung) => ({ aktion: 'brevo-senden', id: f.id, anfrageId: uuidAus(kennung) }),
    vorschau: f => `Angebot ${t(f.id, 40)} geht per Mail mit PDF an die Ansprechperson`,
    zeigen: () => WEG.angebot(),
  },
  {
    // Formular „Angebot anfordern“ (Markttraktion › Formulare): Kunde, Deal, Angebot — und der Versand, wenn alle Leitplanken stimmen (Listenpreise,
    // gültige Adresse, keine Sperre, Absender gewählt), sonst Freigabe durch einen Inhaber. Rabatt und eigene Preise gibt es hier nicht.
    id: 'angebot_anfordern', bereich: 'vertrieb', titel: 'Angebot anfordern (Formular)',
    beschreibung: 'Füllt das Formular „Angebot anfordern“ aus: Firma und Ansprechperson des Kunden, Produkte aus der Produktliste (Kennungen aus stammdaten_lage, mit Komma) zu LISTENPREISEN. Stimmen alle Leitplanken, wird das Angebot gestellt und AUTOMATISCH an die genannte E-Mail verschickt — sonst wartet es auf die Freigabe eines Inhabers. Adresse und Namen nur so, wie die Person sie nennt; fehlt etwas: nachfragen. Nur auf ausdrückliches Ja aus der eigenen Sitzung.',
    route: '/api/crm/formulare', methode: 'POST', wirkung: 'aussen',
    felder: {
      firma: { typ: 'text', max: 160, beschreibung: 'Firma des Kunden' },
      strasse: { typ: 'text', max: 160, beschreibung: 'Straße und Hausnummer (optional)' },
      plz: { typ: 'text', max: 12, beschreibung: 'PLZ (optional)' },
      ort: { typ: 'text', max: 120, beschreibung: 'Ort (optional)' },
      anrede: { typ: 'wahl', werte: ANREDEN, beschreibung: 'Anrede in der Mail (ohne Angabe: Sie)' },
      vorname: { typ: 'text', max: 80, beschreibung: 'Vorname der Ansprechperson' },
      nachname: { typ: 'text', max: 80, beschreibung: 'Nachname der Ansprechperson' },
      email: { typ: 'text', max: 254, beschreibung: 'E-Mail der Ansprechperson — an sie geht das Angebot' },
      telefon: { typ: 'text', max: 60, beschreibung: 'Telefon (optional)' },
      kontaktId: { typ: 'text', max: 66, beschreibung: 'Vorhandene Person c-… (optional)' },
      firmaId: { typ: 'text', max: 66, beschreibung: 'Vorhandene Firma f-… (optional)' },
      produkte: { typ: 'text', max: 600, beschreibung: 'Kennungen der Produkte, mit Komma' },
      start: { typ: 'datum', beschreibung: 'Gewünschter Start JJJJ-MM-TT (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz für intern — geht an den Deal, nie ins Angebot (optional)' },
    },
    pflicht: ['firma', 'vorname', 'nachname', 'email', 'produkte'],
    pruefen: f => (kennungen(f.produkte).length ? null : 'Es fehlt: produkte (mindestens eine Kennung).'),
    anfrage: (f, kennung) => ({
      aktion: 'anfordern', anfrageId: uuidAus(kennung),
      anfrage: {
        firma: mitWert({ name: f.firma, strasse: f.strasse, plz: f.plz, ort: f.ort }),
        person: mitWert({ anrede: f.anrede ?? 'Sie', vorname: f.vorname, nachname: f.nachname, email: f.email, telefon: f.telefon }),
        ...mitWert({ kontaktId: f.kontaktId, firmaId: f.firmaId, start: f.start, notiz: f.notiz }),
        produkte: kennungen(f.produkte).map(id => ({ id })),
      },
    }),
    vorschau: f => `Angebot an ${t(f.vorname, 40)} ${t(f.nachname, 40)} (${t(f.firma, 80)}) · geht an ${t(f.email, 120)} · ${kennungen(f.produkte).length} Produkt(e) zu Listenpreisen${f.start ? ` · Start ${t(f.start, 10)}` : ''} · wird bei erfüllten Leitplanken automatisch verschickt, sonst Freigabe`,
    zeigen: () => WEG.formulare(),
  },
  {
    // Externer Link für Vertriebler: die Adresse (mit Geheimnis) steht NUR einmal in der Antwort der Route — sie geht nie in Karte, Stapel oder Protokoll.
    // Darum: Manni legt den Link an, die Adresse holt die Person auf der Seite Formulare („Link erneuern“ zeigt sie einmal).
    id: 'formular_link_anlegen', bereich: 'vertrieb', titel: 'Externen Formular-Link anlegen',
    beschreibung: `Legt einen externen Link zum Formular „Angebot anfordern“ für einen Vertriebler an (Name, freigegebene Produkte, optional Ablaufdatum) — nur wer den Vertrieb steuern darf. Der Link öffnet das Formular für jemanden OHNE Konto: nur auf ausdrückliches Ja aus der eigenen Sitzung. ${LINK_ADRESSE_HINWEIS}`,
    route: '/api/crm/formulare', methode: 'POST', wirkung: 'aussen',
    felder: {
      name: { typ: 'text', max: 120, beschreibung: 'Name des Vertrieblers' },
      email: { typ: 'text', max: 254, beschreibung: 'Adresse des Vertrieblers (optional)' },
      produkte: { typ: 'text', max: 600, beschreibung: 'Kennungen der freigegebenen Produkte, mit Komma (nur aktive)' },
      bis: { typ: 'datum', beschreibung: 'Ablaufdatum JJJJ-MM-TT (optional)' },
    },
    pflicht: ['name', 'produkte'],
    pruefen: f => (kennungen(f.produkte).length ? null : 'Es fehlt: produkte (mindestens eine Kennung).'),
    anfrage: f => ({ aktion: 'link-neu', name: f.name, produkte: kennungen(f.produkte), ...mitWert({ email: f.email, bis: f.bis }) }),
    vorschau: f => `Externer Link für „${t(f.name, 80)}“ · ${kennungen(f.produkte).length} Produkt(e)${f.bis ? ` · gültig bis ${t(f.bis, 10)}` : ' · ohne Ablauf'} · ${LINK_ADRESSE_HINWEIS}`,
    zeigen: () => WEG.formulare(),
  },
  {
    id: 'formular_link_aendern', bereich: 'vertrieb', titel: 'Externen Formular-Link ändern',
    beschreibung: 'Ändert einen externen Formular-Link (Kennung fl-… von der Seite Formulare): Name, Adresse, freigegebene Produkte oder Ablaufdatum. Mehr Produkte bzw. ein späteres Ablaufdatum erweitern, was ein Externer anfordern kann — nur auf ausdrückliches Ja aus der eigenen Sitzung.',
    route: '/api/crm/formulare', methode: 'POST', wirkung: 'aussen',
    felder: {
      id: { typ: 'text', max: 66, beschreibung: 'Kennung des Links (fl-…)' },
      name: { typ: 'text', max: 120, beschreibung: 'Neuer Name (optional)' },
      email: { typ: 'text', max: 254, beschreibung: 'Neue Adresse des Vertrieblers (optional)' },
      produkte: { typ: 'text', max: 600, beschreibung: 'Neue Liste der freigegebenen Produkte, mit Komma (ersetzt die alte; optional)' },
      bis: { typ: 'datum', beschreibung: 'Neues Ablaufdatum JJJJ-MM-TT (optional)' },
    },
    pflicht: ['id'],
    pruefen: f => (!LINK_ID.test(String(f.id)) ? 'id: Kennung des Links (fl-…).' : f.name || f.email || f.produkte || f.bis ? null : 'Nichts zu ändern (name, email, produkte oder bis).'),
    anfrage: f => ({ aktion: 'link-aendern', id: f.id, felder: { ...mitWert({ name: f.name, email: f.email, bis: f.bis }), ...(f.produkte ? { produkte: kennungen(f.produkte) } : {}) } }),
    vorschau: f => [`Link ${t(f.id, 66)}`, f.name && `Name „${t(f.name, 80)}“`, f.email && `Adresse ${t(f.email, 120)}`, f.produkte && `${kennungen(f.produkte).length} Produkt(e) (ersetzt die Liste)`, f.bis && `gültig bis ${t(f.bis, 10)}`].filter(Boolean).join(' · '),
    zeigen: () => WEG.formulare(),
  },
  {
    // Widerrufen macht zu und lässt sich nicht zurückholen → `loeschen` (19.12. abends, Runde 2; vorher „intern“): nur der Klick aus der eigenen Sitzung.
    id: 'formular_link_widerrufen', bereich: 'vertrieb', titel: 'Externen Formular-Link widerrufen',
    beschreibung: 'Widerruft einen externen Formular-Link (Kennung fl-…): er gilt ab sofort nicht mehr. Rückgängig geht das nicht — danach braucht es einen neuen Link. Eingegangene Anfragen bleiben.',
    route: '/api/crm/formulare', methode: 'POST', wirkung: 'loeschen',
    felder: { id: { typ: 'text', max: 66, beschreibung: 'Kennung des Links (fl-…)' } },
    pflicht: ['id'],
    pruefen: f => (LINK_ID.test(String(f.id)) ? null : 'id: Kennung des Links (fl-…).'),
    anfrage: f => ({ aktion: 'link-widerrufen', id: f.id }),
    vorschau: f => `Link ${t(f.id, 66)} wird widerrufen — gilt sofort nicht mehr, nicht rückholbar (neuer Link nötig); Eingänge bleiben`,
    zeigen: () => WEG.formulare(),
  },
  {
    // Netzwerken › Erfassen (die Seite für unterwegs): Kontakt + Firma + Teilnahme + nächster Schritt in EINEM idempotenten Lauf (`erfassungId`).
    // `erfasstVon` setzt das System auf die Person des Gesprächs (lib/manni/aktion-werkzeug.ts) — die Route lehnt eine fremde Sitzung mit 409 ab.
    id: 'netzwerk_erfassen', bereich: 'vertrieb', titel: 'Person vom Event erfassen',
    beschreibung: 'Erfasst eine Person, die jemand auf einem BESUCHTEN Event kennengelernt hat (wie Netzwerken › Erfassen): Kontakt, Firma, Teilnahme am Event und der nächste Schritt. Event als Kennung aus besuche_lage. schritt: qualifizieren, followup (optional mit followupFaellig), vermitteln (mit vermittelnAn), andere (mit andereText), angebot, makeone, nur-kontakt. Ein Termin entsteht hier nicht — dafür termin_vorbereiten. gesprochen=false, wenn nur die Karte mitgenommen wurde (dann kein Danke-Entwurf).',
    route: '/api/netzwerken', methode: 'POST', wirkung: 'intern',
    felder: {
      eventId: { typ: 'text', max: 64, beschreibung: 'Kennung des besuchten Events' },
      vorname: { typ: 'text', max: 80, beschreibung: 'Vorname (Vor- oder Nachname ist Pflicht, außer bei vorhandenKontaktId)' },
      nachname: { typ: 'text', max: 80, beschreibung: 'Nachname' },
      firma: { typ: 'text', max: 140, beschreibung: 'Firma (optional)' },
      position: { typ: 'text', max: 120, beschreibung: 'Position (optional)' },
      email: { typ: 'text', max: 160, beschreibung: 'E-Mail (optional)' },
      telefon: { typ: 'text', max: 60, beschreibung: 'Telefon mit Vorwahl (optional)' },
      mobil: { typ: 'text', max: 60, beschreibung: 'Handy mit Vorwahl (optional)' },
      linkedin: { typ: 'text', max: 300, beschreibung: 'LinkedIn-Profil linkedin.com/in/… (optional)' },
      anrede: { typ: 'wahl', werte: ANREDEN, beschreibung: 'Anrede (optional)' },
      vorhandenKontaktId: { typ: 'text', max: 66, beschreibung: 'Die Person gibt es schon: Kennung c-… (dann keine neue)' },
      gesprochen: { typ: 'bool', beschreibung: 'false = nur Karte erhalten, kein Gespräch (ohne Angabe: gesprochen)' },
      schritt: { typ: 'wahl', werte: ERFASSEN_SCHRITTE, beschreibung: 'Nächster Schritt' },
      info: { typ: 'text', max: 1500, beschreibung: 'Worum es ging — in den Worten der Person (optional)' },
      zustaendig: { typ: 'text', max: 40, beschreibung: 'Wer zuständig ist: Kennung einer Person des Haushalts (ohne Angabe: wer erfasst)' },
      followupFaellig: { typ: 'datum', beschreibung: 'schritt followup: bis wann JJJJ-MM-TT (ohne: die eingestellte Frist)' },
      vermittelnAn: { typ: 'text', max: 160, beschreibung: 'schritt vermitteln: an wen' },
      andereText: { typ: 'text', max: 300, beschreibung: 'schritt andere: was zu tun ist' },
      andereFaellig: { typ: 'datum', beschreibung: 'schritt andere: bis wann JJJJ-MM-TT (optional)' },
      erfasstVon: { typ: 'text', max: 40, beschreibung: 'Setzt das System (wer erfasst) — nicht angeben' },
    },
    pflicht: ['eventId', 'schritt'],
    pruefen: f => (
      !f.vorhandenKontaktId && !f.vorname && !f.nachname ? 'Es fehlt: vorname oder nachname (oder vorhandenKontaktId).'
        : f.vorhandenKontaktId && !KONTAKT_ID.test(String(f.vorhandenKontaktId)) ? 'vorhandenKontaktId: Kennung c-….'
          : f.schritt === 'vermitteln' && !f.vermittelnAn ? 'Es fehlt: vermittelnAn (an wen vermitteln).'
            : f.schritt === 'andere' && !f.andereText ? 'Es fehlt: andereText (was zu tun ist).' : null),
    anfrage: (f, kennung) => ({
      aktion: 'erfassen', erfassungId: uuidAus(kennung), eventId: f.eventId,
      kontakt: mitWert({ vorname: f.vorname, nachname: f.nachname, firma: f.firma, position: f.position, email: f.email, telefon: f.telefon, mobil: f.mobil, linkedin: f.linkedin, anrede: f.anrede }),
      ...mitWert({ vorhandenKontaktId: f.vorhandenKontaktId, info: f.info, erfasstVon: f.erfasstVon }),
      ...(f.gesprochen === false ? { gesprochen: false } : {}),
      bilder: [], schritt: f.schritt, zustaendig: f.zustaendig ?? f.erfasstVon,
      ...(f.schritt === 'followup' && f.followupFaellig ? { followup: { faellig: f.followupFaellig } } : {}),
      ...(f.schritt === 'vermitteln' ? { vermitteln: { an: f.vermittelnAn } } : {}),
      ...(f.schritt === 'andere' ? { andere: mitWert({ text: f.andereText, faellig: f.andereFaellig }) } : {}),
    }),
    vorschau: f => [f.vorhandenKontaktId ? `Person ${t(f.vorhandenKontaktId, 66)}` : `${t(f.vorname, 80)} ${t(f.nachname, 80)}`.trim(), f.firma && t(f.firma, 80), `Event ${t(f.eventId, 64)}`, `nächster Schritt: ${t(f.schritt, 20)}${f.vermittelnAn ? ` an ${t(f.vermittelnAn, 60)}` : ''}${f.andereText ? ` — ${t(f.andereText, 80)}` : ''}${f.followupFaellig ? ` bis ${t(f.followupFaellig, 10)}` : ''}`, f.gesprochen === false && 'nur Karte, kein Gespräch'].filter(Boolean).join(' · '),
    zeigen: f => WEG.netzwerken({ event: String(f.eventId) }),
  },
  {
    // „Danke ist raus“ stempelt zugleich „Datenschutzhinweis erteilt“ (Art. 13) — eine Aussage über etwas, das die Person selbst verschickt hat. Darum „aussen“
    // (nur per Klick in der eigenen Sitzung); „nicht senden“ nimmt die Erinnerung nur aus Glocke und Heute.
    id: 'netzwerk_danke', bereich: 'vertrieb', titel: 'Danke-Mail: raus oder nicht senden',
    beschreibung: 'Vermerkt zu einer erfassten Person eines Events: „raus“ = die Person HAT die Danke-Mail selbst geschickt (stempelt auch den Datenschutzhinweis nach Art. 13) — oder „verzicht“ = bewusst keine Danke-Mail. Versendet wird hier nichts. Event und Person als Kennung aus besuche_lage. Nur, wer die Person selbst erfasst hat.',
    route: '/api/netzwerken', methode: 'POST', wirkung: 'aussen',
    felder: {
      eventId: { typ: 'text', max: 64, beschreibung: 'Kennung des Events' },
      kontaktId: { typ: 'text', max: 66, beschreibung: 'Kennung der Person (c-…)' },
      was: { typ: 'wahl', werte: ['raus', 'verzicht'], beschreibung: 'raus = ist verschickt · verzicht = bewusst nicht senden' },
      anrede: { typ: 'wahl', werte: ANREDEN, beschreibung: 'Bei „raus“: verwendete Anrede (optional)' },
    },
    pflicht: ['eventId', 'kontaktId', 'was'],
    pruefen: f => (KONTAKT_ID.test(String(f.kontaktId)) ? null : 'kontaktId: Kennung c-….'),
    anfrage: f => (f.was === 'verzicht' ? { aktion: 'danke-verzicht', eventId: f.eventId, kontaktId: f.kontaktId } : { aktion: 'danke-raus', eventId: f.eventId, kontaktId: f.kontaktId, ...mitWert({ anrede: f.anrede }) }),
    vorschau: f => (f.was === 'verzicht' ? `Person ${t(f.kontaktId, 66)} · Event ${t(f.eventId, 64)}: bewusst keine Danke-Mail` : `Person ${t(f.kontaktId, 66)} · Event ${t(f.eventId, 64)}: Danke-Mail ist raus (von der Person selbst geschickt) — vermerkt auch den Datenschutzhinweis`),
    zeigen: f => WEG.netzwerken({ bericht: String(f.eventId) }),
  },
  {
    // Vernetzen-Runde (LinkedIn): MAKE OS versendet nichts — es merkt sich, was die Person in LinkedIn getan hat. Art. 18 und Werbesperre prüft die Route
    // in der Sperre. Ein „Ja“ (Einwilligung mit Wortlaut) bereitet Manni nie vor.
    id: 'netzwerk_status', bereich: 'vertrieb', titel: 'Vernetzen: Stand festhalten',
    beschreibung: 'Hält in der Vernetzen-Runde fest, was die Person in LinkedIn getan hat — für IHR Profil: profil (mit url), nicht_gefunden, angefragt, vernetzt, geschrieben (optional mit text), antwort (art gespraech oder kein_interesse), zurueckgezogen, abgelehnt. Es wird nichts an LinkedIn gesendet. Person als Kennung c-… aus qualifizierung_lage bzw. crm_suche. Ein „Ja, ihr dürft schreiben“ vermerkt die Person selbst (Einwilligung).',
    route: '/api/crm/netzwerk', methode: 'POST', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 82, beschreibung: 'Kennung der Person (c-…)' },
      schritt: { typ: 'wahl', werte: NETZ_SCHRITTE, beschreibung: 'Was passiert ist' },
      url: { typ: 'text', max: 300, beschreibung: 'schritt profil: Adresse des LinkedIn-Profils (linkedin.com/in/…)' },
      text: { typ: 'text', max: 2000, beschreibung: 'schritt geschrieben: die Nachricht, so wie die Person sie geschickt hat (optional)' },
      art: { typ: 'wahl', werte: ['gespraech', 'kein_interesse', 'ja'], beschreibung: 'schritt antwort: Art der Antwort' },
      kampagneId: { typ: 'text', max: 64, beschreibung: 'Kampagne kp-… (optional)' },
    },
    pflicht: ['id', 'schritt'],
    pruefen: f => (
      !KONTAKT_ID.test(String(f.id)) ? 'id: Kennung der Person (c-…).'
        : f.schritt === 'profil' && !f.url ? 'Es fehlt: url (LinkedIn-Profil).'
          : f.schritt === 'antwort' && !f.art ? 'Es fehlt: art (gespraech oder kein_interesse).'
            : f.schritt === 'antwort' && f.art === 'ja' ? NETZ_JA_NUR_VON_HAND : null),
    anfrage: f => ({ aktion: f.schritt, id: f.id, ...mitWert({ url: f.schritt === 'profil' ? f.url : undefined, text: f.schritt === 'geschrieben' ? f.text : undefined, art: f.schritt === 'antwort' ? f.art : undefined, kampagneId: f.kampagneId }) }),
    vorschau: f => [`Person ${t(f.id, 82)}`, `LinkedIn: ${t(f.schritt, 20)}${f.schritt === 'antwort' ? ` (${t(f.art, 20)})` : ''}`, f.schritt === 'profil' && t(f.url, 120), f.schritt === 'geschrieben' && f.text && `„${t(f.text, 100)}“`, 'nur vermerkt — nichts geht an LinkedIn'].filter(Boolean).join(' · '),
    zeigen: f => WEG.kontakt(String(f.id)),
  },
  ...AKTIONEN_PROSPECTING,
];
