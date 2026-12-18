// ─── Team-Vorschläge: Person, die ein Team-Konto anlegen wollte, steht schon AUSSERHALB seiner Freigabe in der Kartei (14.11., M8) ───────────
// Befund M8: „+ Person“ eines Team-Kontos traf eine vorhandene Person, die es nicht sieht — bisher kam nur „bitte fragen“ zurück, die Eingabe war
// weg und die Inhaber erfuhren nichts. Jetzt: die Eingabe wird als VORSCHLAG abgelegt (Bestand `team-vorschlaege--<haushalt>`, Haushalt des
// Inhabers), die Inhaber bekommen EINE Glocke ohne Namen (lib/crm/team-inhaber.ts), das Team-Konto liest „an Inhaber weitergegeben“ — nie den
// Namen oder die Kennung der vorhandenen Person. Kein Manni-Stapel. Entscheiden nur Inhaber (Route /api/team/vorschlaege):
//   anhaengen  — leere Kontaktfelder der vorhandenen Person mit der Eingabe füllen (nie überschreiben), Vorschlag erledigt;
//   freigeben  — die vorhandene Person dem Team-Konto zuordnen (Zuständig = Team-Konto → sie steht in seiner Sicht, `teamUmfang` › eigene);
//   verwerfen  — nichts an der Kartei.
// Löschfrist: offene 90 Tage nach Anlage, entschiedene 30 Tage nach der Entscheidung — bereinigt bei jedem Schreiben und im Löschfristen-Lauf;
// Lesen blendet Abgelaufenes aus (schreibt nie). Art. 15/17: lib/crm/person-bestaende.ts (`teamVorschlaegeVon` / `teamVorschlaegeOhne`).

import { loadJson, updateJson } from '@/lib/store/local-db';
import { neueKennung } from '@/lib/kennung';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Wer } from '@/lib/store/aenderungsprotokoll';

export type TeamVorschlagStatus = 'offen' | 'angehaengt' | 'freigegeben' | 'verworfen';
export type TeamVorschlagAktion = 'anhaengen' | 'freigeben' | 'verwerfen';

/** Die Eingabe des Team-Kontos (nur Kontaktangaben, kein Freitext außer dem nächsten Schritt). */
export interface TeamVorschlagEingabe {
  vorname?: string; nachname?: string; email?: string; telefon?: string; mobil?: string; position?: string; linkedin?: string; anrede?: string; naechsterSchritt?: string;
}

export interface TeamVorschlag {
  id: string;
  am: string;
  /** Speichername des Team-Kontos. */
  von: string;
  art: 'kontakt-dublette';
  eingabe: TeamVorschlagEingabe;
  /** Kartei-Kennung der vorhandenen Person — geht nie an das Team-Konto. */
  trefferId: string;
  status: TeamVorschlagStatus;
  entschiedenAm?: string;
  entschiedenVon?: string;
}

export interface TeamVorschlagBestand { eintraege: TeamVorschlag[] }

export const OFFEN_TAGE = 90;
export const ENTSCHIEDEN_TAGE = 30;
/** Höchstens so viele offene Vorschläge je Haushalt — darüber 413 (nie still kürzen). */
export const OFFEN_MAX = 500;

/** Text an das Team-Konto (nie Name oder Kennung der vorhandenen Person). */
export const TEAM_VORSCHLAG_TEXT = 'Diese Person steht schon in der Kartei, aber nicht in deiner Freigabe — an die Inhaberin bzw. den Inhaber weitergegeben. Nichts angelegt.';
/** Titel der Glocke (ohne Namen). */
export const TEAM_VORSCHLAG_GLOCKE = 'Team-Konto wollte eine Person anlegen, die schon in der Kartei steht — bitte entscheiden';

export const vorschlagName = (haushalt: string) => `team-vorschlaege--${haushalt}`;

const FELDER = ['vorname', 'nachname', 'email', 'telefon', 'mobil', 'position', 'linkedin', 'anrede', 'naechsterSchritt'] as const;
/** Felder, die „anhängen“ an der vorhandenen Person füllen darf (nur leere; Name/Mail bleiben — sie haben die Dublette erst ergeben). */
export const ANHAENGEN_FELDER = ['telefon', 'mobil', 'position', 'linkedin'] as const;

const tageZwischen = (von: string, bis: string) => (Date.parse(bis) - Date.parse(von)) / 86_400_000;

/** Ist der Vorschlag noch innerhalb seiner Frist? Rein. */
export function vorschlagGilt(v: Pick<TeamVorschlag, 'am' | 'status' | 'entschiedenAm'>, jetzt: string): boolean {
  if (v.status === 'offen') return tageZwischen(v.am, jetzt) <= OFFEN_TAGE;
  return tageZwischen(v.entschiedenAm ?? v.am, jetzt) <= ENTSCHIEDEN_TAGE;
}

/** Eingabe säubern: nur bekannte Felder, Text, gekürzt auf vernünftige Länge (die Eingabe kam schon durch `eingabeSaeubern`). Rein. */
export function eingabeFuerVorschlag(e: Record<string, unknown>): TeamVorschlagEingabe {
  const r: TeamVorschlagEingabe = {};
  for (const f of FELDER) { const x = e[f]; if (typeof x === 'string' && x.trim()) r[f] = x.trim().slice(0, f === 'naechsterSchritt' ? 300 : 200); }
  return r;
}

/** Leere Felder einer Person aus der Eingabe füllen — nie überschreiben. Gibt null zurück, wenn nichts zu füllen ist. Rein. */
export function luekenAusEingabe(k: Kontakt, e: TeamVorschlagEingabe): Partial<Kontakt> | null {
  const teil: Record<string, string> = {};
  for (const f of ANHAENGEN_FELDER) {
    const neu = e[f];
    const alt = (k as unknown as Record<string, unknown>)[f];
    if (neu && (typeof alt !== 'string' || !alt.trim())) teil[f] = neu;
  }
  return Object.keys(teil).length ? (teil as Partial<Kontakt>) : null;
}

/** Abgelaufene Einträge raus. Rein. */
export function bereinigen(b: TeamVorschlagBestand | null, jetzt: string): TeamVorschlagBestand {
  return { eintraege: (b?.eintraege ?? []).filter(v => vorschlagGilt(v, jetzt)) };
}

// ── Server ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function haushalt(): Promise<string> {
  const { karteiHaushalt } = await import('./sperrliste');
  return karteiHaushalt();
}

/** Vorschlag ablegen (Team-Lauf). Ein offener Vorschlag desselben Team-Kontos zu derselben Person wird ersetzt (kein Stapel gleicher Einträge). */
export async function vorschlagAblegen(v: { von: string; trefferId: string; eingabe: TeamVorschlagEingabe }, jetzt = new Date().toISOString()): Promise<{ ok: true; id: string } | { ok: false; status: 413; fehler: string }> {
  const h = await haushalt();
  let id = '';
  let zuViele = false;
  await updateJson<TeamVorschlagBestand>(vorschlagName(h), cur => {
    const b = bereinigen(cur, jetzt);
    const gleich = b.eintraege.find(x => x.status === 'offen' && x.von === v.von && x.trefferId === v.trefferId);
    if (gleich) { id = gleich.id; return { eintraege: b.eintraege.map(x => (x.id === gleich.id ? { ...x, am: jetzt, eingabe: v.eingabe } : x)) }; }
    if (b.eintraege.filter(x => x.status === 'offen').length >= OFFEN_MAX) { zuViele = true; return cur ?? b; }
    id = neueKennung('tv');
    return { eintraege: [...b.eintraege, { id, am: jetzt, von: v.von, art: 'kontakt-dublette', eingabe: v.eingabe, trefferId: v.trefferId, status: 'offen' }] };
  });
  if (zuViele) return { ok: false, status: 413, fehler: 'Es liegen schon zu viele offene Team-Vorschläge — bitte erst entscheiden lassen. Nichts angelegt.' };
  return { ok: true, id };
}

/** Alle gültigen Vorschläge (nur Inhaber lesen sie — die Route prüft das). Schreibt nie. */
export async function vorschlaegeLesen(jetzt = new Date().toISOString()): Promise<TeamVorschlag[]> {
  const h = await haushalt();
  return bereinigen(await loadJson<TeamVorschlagBestand>(vorschlagName(h)), jetzt).eintraege;
}

export interface EntscheidenErgebnis { ok: boolean; status?: number; fehler?: string; vorschlag?: TeamVorschlag; gefuellt?: string[] }

/** Inhaber entscheidet. Nur offene Vorschläge; Art. 18 / archiviert / gelöscht → 409. `wer` für das Änderungsprotokoll der Kartei. */
export async function vorschlagEntscheiden(a: { id: string; aktion: TeamVorschlagAktion; person: string; wer?: Wer }, jetzt = new Date().toISOString()): Promise<EntscheidenErgebnis> {
  const h = await haushalt();
  const v = (await vorschlaegeLesen(jetzt)).find(x => x.id === a.id);
  if (!v) return { ok: false, status: 404, fehler: 'Vorschlag nicht gefunden (oder schon abgelaufen).' };
  if (v.status !== 'offen') return { ok: false, status: 409, fehler: 'Über diesen Vorschlag wurde schon entschieden.' };
  let gefuellt: string[] = [];
  if (a.aktion !== 'verwerfen') {
    const { aendereKontakte } = await import('./kartei-schreiben');
    let fehler: { status: number; fehler: string } | null = null;
    await aendereKontakte<{ kontakte: Kontakt[] }>(cur => {
      const c = cur ?? { kontakte: [] };
      const k = c.kontakte.find(x => x.id === v.trefferId);
      if (!k) { fehler = { status: 409, fehler: 'Die vorhandene Person gibt es nicht mehr — bitte verwerfen.' }; return c; }
      if (k.eingeschraenkt) { fehler = { status: 409, fehler: 'Die vorhandene Person ist eingeschränkt (Art. 18) — sie wird nicht bearbeitet und nicht freigegeben.' }; return c; }
      if (a.aktion === 'freigeben') {
        if (k.archiviertAm) { fehler = { status: 409, fehler: 'Die vorhandene Person ist archiviert — erst zurückholen.' }; return c; }
        if (k.besitzer === v.von) return c;
        return { ...c, kontakte: c.kontakte.map(x => (x.id === k.id ? { ...x, besitzer: v.von, geaendertAm: jetzt } : x)) };
      }
      const teil = luekenAusEingabe(k, v.eingabe);
      if (!teil) return c;
      gefuellt = Object.keys(teil);
      return { ...c, kontakte: c.kontakte.map(x => (x.id === k.id ? { ...x, ...teil, geaendertAm: jetzt } : x)) };
    }, a.wer);
    if (fehler) return { ok: false, ...(fehler as { status: number; fehler: string }) };
  }
  const status: TeamVorschlagStatus = a.aktion === 'anhaengen' ? 'angehaengt' : a.aktion === 'freigeben' ? 'freigegeben' : 'verworfen';
  let neu: TeamVorschlag | undefined;
  await updateJson<TeamVorschlagBestand>(vorschlagName(h), cur => {
    const b = bereinigen(cur, jetzt);
    return { eintraege: b.eintraege.map(x => (x.id === v.id ? (neu = { ...x, status, entschiedenAm: jetzt, entschiedenVon: a.person }) : x)) };
  });
  return { ok: true, vorschlag: neu, ...(gefuellt.length ? { gefuellt } : {}) };
}

/** Löschfristen-Lauf: Abgelaufenes raus. Gibt die Zahl entfernter Einträge zurück. */
export async function teamVorschlaegeAufraeumen(jetzt = new Date().toISOString()): Promise<number> {
  const h = await haushalt();
  let n = 0;
  const vorher = await loadJson<TeamVorschlagBestand>(vorschlagName(h));
  if (!vorher?.eintraege?.length) return 0;
  await updateJson<TeamVorschlagBestand>(vorschlagName(h), cur => {
    const b = bereinigen(cur, jetzt);
    n = (cur?.eintraege.length ?? 0) - b.eintraege.length;
    return n ? b : (cur ?? b);
  });
  return n;
}

const nenntPerson = (v: TeamVorschlag, id: string, emails: readonly string[]) =>
  v.trefferId === id || (!!v.eingabe.email && emails.includes(v.eingabe.email.toLowerCase()));

/** Art. 15: Vorschläge, die die Person betreffen (vorhandene Person oder ihre Adresse in der Eingabe) — ohne Speichernamen der Konten. */
export async function teamVorschlaegeVon(id: string, emails: readonly string[]): Promise<{ am: string; status: TeamVorschlagStatus; eingabe: TeamVorschlagEingabe }[]> {
  const h = await haushalt();
  const b = await loadJson<TeamVorschlagBestand>(vorschlagName(h)).catch(() => null);
  return (b?.eintraege ?? []).filter(v => nenntPerson(v, id, emails)).map(v => ({ am: v.am, status: v.status, eingabe: v.eingabe }));
}

/** Art. 17: Vorschläge, die die Person betreffen, raus. Gibt die Zahl zurück; der Bestandsname für den Bericht über `vorschlagName`. */
export async function teamVorschlaegeOhne(id: string, emails: readonly string[]): Promise<{ name: string; n: number }> {
  const h = await haushalt();
  const name = vorschlagName(h);
  const vorher = await loadJson<TeamVorschlagBestand>(name);
  if (!vorher?.eintraege?.some(v => nenntPerson(v, id, emails))) return { name, n: 0 };
  let n = 0;
  await updateJson<TeamVorschlagBestand>(name, cur => {
    const alle = cur?.eintraege ?? [];
    const rest = alle.filter(v => !nenntPerson(v, id, emails));
    n = alle.length - rest.length;
    return { eintraege: rest };
  });
  return { name, n };
}
