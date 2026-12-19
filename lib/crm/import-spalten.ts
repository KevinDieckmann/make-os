// ─── CRM-Import: freie Spaltenköpfe → Spalten der Masterliste (19.12.; Wächter `tests/manni-extern-oeffnen.test.ts` › Import) ──────────────────
// Der Import (`ausZeile` in lib/make-one/crm.ts) kennt nur die Spalten der Masterliste (VORNAME, NACHNAME, EMAIL, FIRMA, TELEFON, SMS, LINKEDIN …).
// Lead-Listen aus Recherche-Werkzeugen tragen gewöhnliche Köpfe („Firma“, „Ansprechpartner“, „Telefon“, „Handy“, „E-Mail“, „LinkedIn“, „Website“) —
// ohne Zuordnung wäre jede Zeile leer und würde still übersprungen.
// Regeln (rein, additiv):
//   · Nur wenn die Datei KEINE Spalte der Masterliste trägt (`freiesFormat`) — eine Masterliste rechnet bit-gleich wie bisher.
//   · Gesetzt wird nur, was die Zeile noch nicht hat; die Originalspalten bleiben in der Zeile (der Import liest sie nicht).
//   · „Ansprechpartner“ (ganzer Name) → VORNAME/NACHNAME (Anrede/Titel vorn weg, bei mehreren Personen die erste); LinkedIn → Personenprofil
//     (`/in/…`) als LINKEDIN, eine Firmenseite als FIRMA_LINKEDIN.
//   · Herkunft: ohne Quellen-Spalte trägt jede Zeile die Upload-Quelle („Upload: <Dateiname>“) — `herkunftAusQuelle` macht daraus „Recherche“
//     (Daten nicht von der Person selbst → Art.-14-Uhr).
//   · Lead-Fit (0–100) → Einstufung A/B/C (Kevin 19.12., Klickrunde „Lead-Fit → A/B/C“: ab 70 A, 40–69 B, darunter C); Priorität, Website-Note,
//     Social-Sichtbarkeit und Gruppe als EINE kurze Zeile in die Notiz am Kontakt (nur Zahlen bzw. kurze Werte — nichts geht verloren).
//   · Nicht zugeordnete Spalten werden in der Vorschau genannt — nie geraten (übrige Noten, Notizen Dritter bleiben draußen).

/** Spalten, an denen eine Masterliste erkennbar ist. */
const MASTER = ['VORNAME', 'NACHNAME', 'EMAIL', 'FIRMA', 'TELEFON', 'LINKEDIN'];

const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');

/** Normalisierter Kopf → Ziel der Masterliste. `NAME` = ganzer Name (wird geteilt), `LINKEDIN` wird je Wert Person/Firma. */
const ALIAS: Readonly<Record<string, string>> = {
  firma: 'FIRMA', unternehmen: 'FIRMA', company: 'FIRMA', firmenname: 'FIRMA',
  ansprechpartner: 'NAME', ansprechperson: 'NAME', kontaktperson: 'NAME', name: 'NAME', vollername: 'NAME',
  vorname: 'VORNAME', firstname: 'VORNAME', nachname: 'NACHNAME', lastname: 'NACHNAME',
  rolle: 'JOBTITEL', position: 'JOBTITEL', funktion: 'JOBTITEL', jobtitel: 'JOBTITEL', jobtitle: 'JOBTITEL',
  telefon: 'TELEFON', telefonnummer: 'TELEFON', tel: 'TELEFON', phone: 'TELEFON', festnetz: 'TELEFON',
  handy: 'SMS', handynummer: 'SMS', mobil: 'SMS', mobilnummer: 'SMS', mobile: 'SMS', mobiltelefon: 'SMS',
  email: 'EMAIL', emailadresse: 'EMAIL', mail: 'EMAIL',
  linkedin: 'LINKEDIN', linkedinprofil: 'LINKEDIN', linkedinurl: 'LINKEDIN',
  website: 'FIRMA_WEBSEITE', webseite: 'FIRMA_WEBSEITE', homepage: 'FIRMA_WEBSEITE', url: 'FIRMA_WEBSEITE',
  branche: 'FIRMA_BRANCHE', industry: 'FIRMA_BRANCHE',
  ort: 'FIRMA_STADT', stadt: 'FIRMA_STADT', city: 'FIRMA_STADT',
  quelle: 'QUELLE', herkunft: 'QUELLE', source: 'QUELLE',
};

const ANREDE = /^(herr|frau|hr\.?|fr\.?|dr\.?|prof\.?|dipl\.?-?\S*|mag\.?|ing\.?|med\.?|rer\.?|nat\.?)$/i;

/** „Frau Dr. Erika Beispiel“ → Vorname „Erika“, Nachname „Beispiel“; bei „A und B“ / „A, B“ / „A / B“ die erste Person. */
export function nameTeilen(voll: string): { vorname: string; nachname: string } {
  const erste = voll.split(/\s*(?:,|;|\/|\bund\b|&|\+)\s*/i)[0] ?? '';
  const w = erste.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  while (w.length > 1 && ANREDE.test(w[0])) w.shift();
  if (!w.length || (w.length === 1 && ANREDE.test(w[0]))) return { vorname: '', nachname: '' };
  if (w.length === 1) return { vorname: '', nachname: w[0] };
  return { vorname: w.slice(0, -1).join(' '), nachname: w[w.length - 1] };
}

/** Lead-Fit → Einstufung (Kevin 19.12.). */
export const LEAD_FIT_STUFEN = { a: 70, b: 40 } as const;
export function stufeAusLeadFit(v: string): 'A' | 'B' | 'C' | '' {
  const n = Number(String(v).replace(',', '.').replace(/[^0-9.]/g, ''));
  if (!String(v).trim() || !Number.isFinite(n)) return '';
  return n >= LEAD_FIT_STUFEN.a ? 'A' : n >= LEAD_FIT_STUFEN.b ? 'B' : 'C';
}
/** Spalten, die zusammen als eine Notiz-Zeile ans Ziel gehen (Anfang des normalisierten Kopfs → Beschriftung). */
const NOTIZ_TEILE: readonly (readonly [string, string])[] = [
  ['prioritaet', 'Priorität'], ['leadfit', 'Lead-Fit'], ['websitenote', 'Website-Note'], ['socialsichtbarkeit', 'Social-Sichtbarkeit'], ['gruppe', 'Gruppe'],
];
const notizTeil = (k: string): string | null => NOTIZ_TEILE.find(([a]) => norm(k).startsWith(a))?.[1] ?? null;
const istLeadFit = (k: string) => norm(k).startsWith('leadfit');
/** Höchstlänge eines Werts in der Notiz-Zeile (Zahlen, kurze Gruppennamen). */
const NOTIZ_WERT_MAX = 60;

/** Trägt die Datei keine Spalte der Masterliste? Dann gilt die Zuordnung freier Köpfe. */
export const freiesFormat = (kopf: readonly string[]): boolean => !kopf.some(k => MASTER.includes(k.trim()));

export interface SpaltenZuordnung {
  /** Kopf der Datei → Ziel (Masterliste). */
  zugeordnet: Record<string, string>;
  /** Köpfe ohne Zuordnung (bleiben draußen). */
  ohne: string[];
}

/** Die Zuordnung der Köpfe (für die Vorschau) — leer bei einer Masterliste. Je Ziel gilt der ERSTE passende Kopf. */
export function spaltenZuordnung(kopf: readonly string[]): SpaltenZuordnung {
  if (!freiesFormat(kopf)) return { zugeordnet: {}, ohne: [] };
  const zugeordnet: Record<string, string> = {};
  const belegt = new Set<string>();
  const ohne: string[] = [];
  for (const k of kopf) {
    if (notizTeil(k)) { zugeordnet[k] = istLeadFit(k) && !belegt.has('PRIORITAET') ? 'PRIORITAET + NOTIZ' : 'NOTIZ'; if (istLeadFit(k)) belegt.add('PRIORITAET'); continue; }
    const ziel = ALIAS[norm(k)];
    if (!ziel || belegt.has(ziel)) { ohne.push(k); continue; }
    zugeordnet[k] = ziel; belegt.add(ziel);
  }
  // Ein ganzer Name nur, wenn es keine eigenen Vor-/Nachname-Spalten gibt.
  if (belegt.has('VORNAME') || belegt.has('NACHNAME')) for (const [k, z] of Object.entries(zugeordnet)) if (z === 'NAME') { delete zugeordnet[k]; ohne.push(k); }
  return { zugeordnet, ohne };
}

const PERSON_PROFIL = /linkedin\.com\/(in|pub)\//i;
const FIRMEN_SEITE = /linkedin\.com\/(company|school|showcase)\//i;

/**
 * Zeilen einer Datei mit freien Köpfen um die Spalten der Masterliste ergänzen (rein). `quelle` = Herkunft des Uploads (z. B. „Upload: liste.csv“).
 * Eine Masterliste kommt unverändert zurück (dieselben Objekte).
 */
export function spaltenAngleichen(kopf: readonly string[], zeilen: Record<string, string>[], quelle: string): Record<string, string>[] {
  if (!freiesFormat(kopf)) return zeilen;
  const { zugeordnet } = spaltenZuordnung(kopf);
  const mitQuelle = Object.values(zugeordnet).includes('QUELLE');
  return zeilen.map(z => {
    const n: Record<string, string> = { ...z };
    const setze = (ziel: string, wert: string) => { if (wert && !n[ziel]) n[ziel] = wert; };
    const notiz: string[] = [];
    for (const [k, ziel] of Object.entries(zugeordnet)) {
      const v = (z[k] ?? '').trim();
      if (!v) continue;
      if (ziel === 'NOTIZ' || ziel === 'PRIORITAET + NOTIZ') {
        if (ziel === 'PRIORITAET + NOTIZ') setze('PRIORITAET', stufeAusLeadFit(v));
        if (v.length <= NOTIZ_WERT_MAX) notiz.push(`${notizTeil(k)} ${v}`);
        continue;
      }
      if (ziel === 'NAME') { const t = nameTeilen(v); setze('VORNAME', t.vorname); setze('NACHNAME', t.nachname); }
      else if (ziel === 'LINKEDIN') { if (PERSON_PROFIL.test(v)) setze('LINKEDIN', v); else if (FIRMEN_SEITE.test(v)) setze('FIRMA_LINKEDIN', v); }
      else setze(ziel, v);
    }
    if (notiz.length) setze('KEVIN_NOTIZ', `Aus der Lead-Liste: ${notiz.join(' · ')}`);
    if (!mitQuelle) setze('QUELLE', quelle);
    return n;
  });
}
