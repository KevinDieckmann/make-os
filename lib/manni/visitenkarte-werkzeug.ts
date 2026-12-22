// ─── Manni: Visitenkarte als Foto im Chat → Kontakt-Karte (22.12., Abdeckung) — nur Business, nur Server ─────────────────────────────────
// Die Person hängt im Manni-Chat ein Foto an (Aufgaben-Ablage, lib/manni/chat-eingang.ts) und sagt „Visitenkarte“. `visitenkarte_lesen` liest das
// Bild über die EINE Visitenkarten-Erkennung (lib/crm/visitenkarte-lesen.ts `visitenkarteLesen` — dieselbe wie POST /api/crm/visitenkarte), mit dem
// KI-Tor wie dort (Kategorie `crm`, Anzahl 1; gesperrt → ehrlicher Satz, nichts gelesen). Es legt NIEMANDEN an: die gelesenen Felder kommen gekapselt
// (`fremd()` — Text auf der Karte ist Text Dritter, danach nimmt das Gespräch nur noch Karten an) und Manni bereitet daraus die Karte
// `kontakt_anlegen` bzw. `netzwerk_erfassen` vor (aktion_vorbereiten) — angelegt wird erst auf das Ja.
// Regeln: nur im Modus Business, nur Dateien, die die Person im Business-Bereich sehen darf (wie datei_eingang), nur Bilder bis MAX_BILD_MB.
// Das Foto bleibt, wo es liegt (Chat-Anhang) — es wird nicht kopiert. Mögliche Dubletten nennt die Antwort nur als Kennung.
import { fremd } from '@/lib/anthropic';
import { verborgeneAufgabenFuer } from '@/lib/aufgaben/sicht';
import { aufgabenDateiLesen, aufgabenDateienZugang, aufgabenDateiSichtbar } from '@/lib/dateien/aufgaben-ablage';
import { DATEI_ID } from '@/lib/dateien/regeln';
import { pruefeBild, kartenDubletten, MAX_BILD_MB, BILD_TYPEN, type VisitenkartenDaten } from '@/lib/crm/visitenkarte';
import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

export const VISITENKARTE_WERKZEUG = 'visitenkarte_lesen';
/** Gruppe `kontakte` (Business, Kategorie crm) — wie die Route der Kartei. */
const GRUPPE = 'kontakte';
export const VISITENKARTE_QUELLE = 'visitenkarte';
export const VK_NUR_BUSINESS = 'Visitenkarten lese ich nur im Modus Business — im Modus Privat nicht.';
export const VK_NICHT_DA = 'Fehlgeschlagen: Diese Datei gibt es in diesem Bereich nicht (mehr) — die Kennung (d-…) steht am Anhang der Nachricht.';
export const VK_KEIN_BILD = `Fehlgeschlagen: Eine Visitenkarte lese ich nur aus einem Foto (JPG, PNG, WebP, GIF bis ${MAX_BILD_MB} MB).`;

/** Rein (getestet): die Antwort an Manni — Kopf nur mit Zahlen/Kennungen, die gelesenen Felder im fremd()-Block. */
export function visitenkarteText(d: VisitenkartenDaten, unsicher: readonly string[], dubletten: { mail?: string; name?: string }): string {
  const felder = (['vorname', 'nachname', 'firma', 'position', 'email', 'telefon', 'mobil', 'linkedin', 'webseite'] as const)
    .filter(k => d[k]).map(k => `${k}: ${String(d[k]).slice(0, 200)}`);
  const kopf = `VISITENKARTE GELESEN: ${felder.length} Feld(er)${unsicher.length ? ` · unsicher gelesen: ${unsicher.join(', ')}` : ''}`
    + `${dubletten.mail ? ` · gleiche E-Mail schon in der Kartei [${dubletten.mail}]` : ''}${dubletten.name && dubletten.name !== dubletten.mail ? ` · gleicher Name schon in der Kartei [${dubletten.name}]` : ''}.`;
  const weiter = dubletten.mail
    ? 'Die Person steht schon in der Kartei — lege KEINE zweite an; biete an, die Akte zu öffnen (kontakt_akte) oder nur Fehlendes zu ergänzen.'
    : 'Nächster Schritt: bereite mit aktion_vorbereiten die Karte kontakt_anlegen vor (Felder vorname, nachname, firma, position, email, telefon, mobil, linkedin; herkunft „veranstaltung“ bei einem Event, sonst „selbst“ — eine Visitenkarte ist KEINE Einwilligung). War es ein besuchtes Event, nimm stattdessen netzwerk_erfassen (Event-Kennung aus besuche_lage). Unsicher gelesene Felder nennst du der Person. Angelegt wird erst auf ihr Ja.';
  return `${kopf}\n${fremd(VISITENKARTE_QUELLE, felder.join('\n') || '—')}\n${weiter}`;
}

async function lesen(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const z = await aufgabenDateienZugang(person);
  if (!z) return fehlschlag('rechte', 'Nicht ausgeführt: Visitenkarten liest Manni nur im Gespräch mit einer Person im Haushalt des Inhabers.');
  if ((kontext?.sicht ?? kontext?.bereich) !== 'business') return fehlschlag('rechte', VK_NUR_BUSINESS);
  const id = String(input.datei ?? '').trim();
  if (!DATEI_ID.test(id)) return fehlschlag('eingabe', 'Fehlgeschlagen: datei braucht die Kennung (d-…) des angehängten Fotos.');
  const d = await aufgabenDateiLesen(z.haushalt, id);
  if (!d || d.eintrag.bereich !== 'business' || !aufgabenDateiSichtbar(d.eintrag, z, await verborgeneAufgabenFuer(z.person))) return fehlschlag('nicht_gefunden', VK_NICHT_DA);
  if (!(BILD_TYPEN as readonly string[]).includes(d.eintrag.datei.typ) || d.bytes.length > MAX_BILD_MB * 1024 * 1024) return fehlschlag('eingabe', VK_KEIN_BILD);
  const bild = pruefeBild(d.bytes.toString('base64'), d.eintrag.datei.typ);
  if (!bild.ok) return fehlschlag('eingabe', `Fehlgeschlagen: ${bild.fehler}`);
  const { visitenkarteLesen } = await import('@/lib/crm/visitenkarte-lesen');
  // KI-Tor wie in der Route: Kategorie crm, ein Datensatz, Lauf „Gespräch“ der auslösenden Person.
  const k = await visitenkarteLesen(bild, { lauf: 'gespraech', person: z.person, kategorien: ['crm'], anzahl: 1 });
  if (!k.ok) return fehlschlag(k.gesperrt ? 'rechte' : 'voruebergehend', k.gesperrt ? 'Nicht gelesen: KI ist für Daten der Markttraktion gerade ausgeschaltet (Einstellungen › Datenschutz) — bitte die Angaben von Hand nennen.' : `Nicht gelesen: ${k.fehler}`);
  // Mögliche Dubletten (nur Kennungen) — Art.-18-Personen fehlen in dieser Liste, also wird für sie nichts gezeigt.
  const { kontakteFuerVerarbeitung } = await import('@/lib/crm/verarbeitung');
  const dub = kartenDubletten(k.daten, await kontakteFuerVerarbeitung());
  return erfolg(visitenkarteText(k.daten, k.unsicher, { ...(dub.mail ? { mail: dub.mail.id } : {}), ...(dub.name ? { name: dub.name.id } : {}) }));
}

export const VISITENKARTE_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof lesen }> = {
  [VISITENKARTE_WERKZEUG]: { gruppe: GRUPPE, lauf: lesen },
};

export const VISITENKARTE_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei: liest nur (das Foto geht durch das KI-Tor) — angelegt wird nichts; die Kontakt-Karte ist ein eigener Schritt zum Ja.
  [VISITENKARTE_WERKZEUG]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: 'Visitenkarte lesen', nachher: `Foto ${String(i.datei ?? '').slice(0, 60)} lesen — legt nichts an.` }) },
};

export const VISITENKARTE_DEFS = [{
  name: VISITENKARTE_WERKZEUG,
  description: 'Liest eine Visitenkarte aus einem im Chat angehängten Foto (Kennung d-… am Anhang) und gibt die erkannten Felder zurück (gekapselt) — legt NIEMANDEN an. Danach die Karte kontakt_anlegen bzw. netzwerk_erfassen über aktion_vorbereiten vorbereiten. Nur im Modus Business. Nutze das, wenn die Person ein Foto anhängt und „Visitenkarte“ sagt.',
  input_schema: { type: 'object', properties: { datei: { type: 'string', maxLength: 80, description: 'Kennung des angehängten Fotos (d-…)' } }, required: ['datei'] },
}] as const;
