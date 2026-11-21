// ─── Brevo — Mail-Vorlagen (rein, Server UND Browser, 13.11.2026 spät) ───────────────────────────────────────────────────────────────────
// Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand über die Schnittstelle.“ Die vorbereiteten Mails liegen als
// TRANSAKTIONALE Vorlagen in Brevo. MAKE OS merkt sich NUR Angaben dazu (Kennung, Name, Kürzel/Gruppe aus dem Namensanfang, Betreff, aktiv,
// Platzhalter, Stand) — der Text bleibt in Brevo, die Vorschau holt der Server auf Klick und speichert sie nie.
//
// Namensregel der Vorlagen (Instanz-Einrichtung, keine Inhalte im Code): „<GRUPPE>-<NR> <Rest>“, z. B. „TERMIN-01 …“ → Kürzel „TERMIN-01“,
// Gruppe „TERMIN“. Ohne dieses Muster: kein Kürzel, Gruppe „Ohne Kürzel“.
// Platzhalter: `{{ params.X }}` füllt der Absender über `params` (belegt: API-Referenz POST /v3/smtp/email, Feld `params` —
// https://developers.brevo.com/reference/sendtransacemail, abgerufen 13.11.2026). `{{ contact.X }}` und feste wie `{{ unsubscribe }}` füllt
// Brevo selbst — Annahme (in den Vorlagen der Instanz so vorhanden, die Referenz nennt sie nicht wörtlich).
// Der Webhook (später) hängt Ereignisse über die messageId an (`mailEreignisAnhaengen`) — gebaut ist hier nur die Andock-Stelle.

/** Eine Vorlage, wie MAKE OS sie sich merkt — nie mit Text/HTML. */
export interface BrevoVorlage {
  id: number;
  name: string;
  /** „TERMIN-01“ — null, wenn der Name dem Muster nicht folgt. */
  kuerzel: string | null;
  /** „TERMIN“ — null ohne Kürzel. */
  gruppe: string | null;
  betreff: string;
  aktiv: boolean;
  /** z. B. `params.meeting_name`, `contact.FIRSTNAME`, `unsubscribe` — sortiert, ohne Doppelte. */
  platzhalter: string[];
  /** Zuletzt in Brevo geändert (ISO), wenn Brevo es liefert. */
  geaendertAm?: string;
  /**
   * Für welche Gesellschaften die Vorlage gilt (14.11., „Team-Konten: Sicherheit nachgeschärft“) — setzen nur volle Mitglieder in MAKE OS
   * (nie aus Brevo; „Aus Brevo holen“ behält den Wert je Kennung). Leer/fehlt = für alle vollen Mitglieder, aber NIE für Team-Konten:
   * ein Team-Konto bekommt nur Vorlagen, die eine Gesellschaft seiner Freigabe nennen (`teamDarfVorlage`, Server-Filter in GET und beim Senden).
   */
  gesellschaften?: VorlageGesellschaft[];
}

/** Kennungen, die eine Vorlage tragen darf (die festen Gesellschaften — dieselben wie in der Freigabe eines Team-Kontos). */
export type VorlageGesellschaft = 'kdc' | 'kdv' | 'ug';
const VORLAGE_GESELLSCHAFT = /^(kdc|kdv|ug)$/;

/** Gesellschaften einer Vorlage säubern: nur bekannte Kennungen, ohne Doppelte, sortiert — leer → undefined. */
export function vorlageGesellschaftenSaeubern(roh: unknown): VorlageGesellschaft[] | undefined {
  if (!Array.isArray(roh)) return undefined;
  const g = [...new Set(roh.filter((x): x is VorlageGesellschaft => typeof x === 'string' && VORLAGE_GESELLSCHAFT.test(x)))].sort();
  return g.length ? g : undefined;
}

/** Darf ein Team-Konto mit diesen Gesellschaften die Vorlage sehen und senden? Ohne Angabe an der Vorlage: nein. */
export const teamDarfVorlage = (v: Pick<BrevoVorlage, 'gesellschaften'>, gesellschaften: readonly string[]): boolean =>
  (v.gesellschaften ?? []).some(g => gesellschaften.includes(g));

/** Die Liste so, wie ein Team-Konto sie bekommt: nur freigegebene Vorlagen, Gesellschaften nur die eigenen, ohne `von` (wer geholt hat). */
export function vorlagenFuerTeam(b: VorlagenBestand, gesellschaften: readonly string[]): VorlagenBestand {
  const { von: _von, ...rest } = b;
  return {
    ...rest,
    vorlagen: b.vorlagen.filter(v => teamDarfVorlage(v, gesellschaften)).map(v => ({ ...v, gesellschaften: (v.gesellschaften ?? []).filter(g => gesellschaften.includes(g)) })),
  };
}

export interface VorlagenBestand {
  vorlagen: BrevoVorlage[];
  /** Wann zuletzt aus Brevo geholt (ISO) — null = noch nie. */
  abgeholtAm: string | null;
  /** false = Brevo hat mehr Seiten geliefert, als ein Lauf liest. */
  vollstaendig: boolean;
  /** Fingerabdruck der Liste (ändert sich bei jeder echten Änderung). */
  stand: string;
  /** Wer zuletzt geholt hat (Speichername). */
  von?: string;
}

export const LEER_BESTAND: VorlagenBestand = { vorlagen: [], abgeholtAm: null, vollstaendig: true, stand: '' };

/** Grenzen — über ihnen wird abgelehnt bzw. der Lauf als unvollständig markiert, nie still gekürzt. */
export const VORLAGEN_GRENZEN = { vorlagen: 1000, name: 200, betreff: 300, platzhalter: 60, params: 30, paramWert: 1000 } as const;

const KUERZEL = /^([A-ZÄÖÜ]{2,12})-([A-Z0-9]{1,4})(?=\s|$)/;
/** Form eines Kürzels (auch für die Werkstatt-Maske). */
export const KUERZEL_FORM = /^[A-ZÄÖÜ]{2,12}-[A-Z0-9]{1,4}$/;
export const OHNE_KUERZEL = 'Ohne Kürzel';

export function kuerzelAus(name: string): { kuerzel: string | null; gruppe: string | null } {
  const m = KUERZEL.exec(name.trim());
  return m ? { kuerzel: `${m[1]}-${m[2]}`, gruppe: m[1] } : { kuerzel: null, gruppe: null };
}

/** Platzhalter aus Betreff und Text (Text wird nur hierfür gelesen, nie gespeichert). */
export function platzhalterAus(...texte: (string | undefined | null)[]): string[] {
  const s = new Set<string>();
  for (const t of texte) {
    if (!t) continue;
    for (const m of t.matchAll(/\{\{-?\s*([A-Za-z_][A-Za-z0-9_]{0,60}(?:\.[A-Za-z_][A-Za-z0-9_]{0,60})?)/g)) {
      if (s.size >= VORLAGEN_GRENZEN.platzhalter) break;
      s.add(m[1]);
    }
  }
  return [...s].sort();
}

/** Die `params.*`-Namen einer Vorlage — nur die füllt MAKE OS beim Senden (contact.* kommt aus dem Brevo-Kontakt). */
export const paramNamen = (v: Pick<BrevoVorlage, 'platzhalter'>): string[] =>
  v.platzhalter.filter(p => p.startsWith('params.')).map(p => p.slice('params.'.length));

const text = (v: unknown, n: number): string => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

/**
 * Eine Vorlage aus der Antwort von GET /v3/smtp/templates (Felder `id`, `name`, `subject`, `isActive`, `htmlContent`, `modifiedAt` — belegt:
 * https://developers.brevo.com/reference/getsmtptemplates). Das HTML wird nur für die Platzhalter gelesen und fällt dann weg.
 */
export function vorlageAusBrevo(roh: unknown): BrevoVorlage | null {
  if (!roh || typeof roh !== 'object') return null;
  const o = roh as Record<string, unknown>;
  const id = Number(o.id);
  if (!Number.isInteger(id) || id < 1 || id > 1e9) return null;
  const name = text(o.name, VORLAGEN_GRENZEN.name);
  if (!name) return null;
  const betreff = text(o.subject, VORLAGEN_GRENZEN.betreff);
  const geaendert = typeof o.modifiedAt === 'string' && !Number.isNaN(Date.parse(o.modifiedAt)) ? new Date(o.modifiedAt).toISOString() : undefined;
  return {
    id, name, ...kuerzelAus(name), betreff, aktiv: o.isActive === true,
    platzhalter: platzhalterAus(typeof o.subject === 'string' ? o.subject : '', typeof o.htmlContent === 'string' ? o.htmlContent : ''),
    ...(geaendert ? { geaendertAm: geaendert } : {}),
  };
}

/** Säubern beim Lesen des Bestands (Form prüfen; Fremdes fällt weg). */
export function vorlageSaeubern(roh: unknown): BrevoVorlage | null {
  if (!roh || typeof roh !== 'object') return null;
  const o = roh as Record<string, unknown>;
  const id = Number(o.id);
  const name = text(o.name, VORLAGEN_GRENZEN.name);
  if (!Number.isInteger(id) || id < 1 || id > 1e9 || !name) return null;
  const platz = Array.isArray(o.platzhalter) ? o.platzhalter.filter((p): p is string => typeof p === 'string' && /^[A-Za-z_][A-Za-z0-9_.]{0,121}$/.test(p)) : [];
  return {
    id, name, ...kuerzelAus(name), betreff: text(o.betreff, VORLAGEN_GRENZEN.betreff), aktiv: o.aktiv === true,
    platzhalter: [...new Set(platz)].sort().slice(0, VORLAGEN_GRENZEN.platzhalter),
    ...(typeof o.geaendertAm === 'string' && !Number.isNaN(Date.parse(o.geaendertAm)) ? { geaendertAm: o.geaendertAm } : {}),
    ...(vorlageGesellschaftenSaeubern(o.gesellschaften) ? { gesellschaften: vorlageGesellschaftenSaeubern(o.gesellschaften) } : {}),
  };
}

export function bestandSaeubern(roh: unknown): VorlagenBestand {
  if (!roh || typeof roh !== 'object') return { ...LEER_BESTAND };
  const o = roh as Record<string, unknown>;
  const vorlagen = Array.isArray(o.vorlagen) ? o.vorlagen.map(vorlageSaeubern).filter((v): v is BrevoVorlage => !!v) : [];
  return {
    vorlagen,
    abgeholtAm: typeof o.abgeholtAm === 'string' ? o.abgeholtAm : null,
    vollstaendig: o.vollstaendig !== false,
    stand: typeof o.stand === 'string' ? o.stand : '',
    ...(typeof o.von === 'string' && /^[a-z0-9-]{1,40}$/.test(o.von) ? { von: o.von } : {}),
  };
}

export interface VorlagenGruppe { gruppe: string; vorlagen: BrevoVorlage[]; aktiv: number }

/** Nach Gruppe (Kürzel-Anfang), innerhalb nach Kürzel/Name; „Ohne Kürzel“ zuletzt. */
export function gruppieren(vorlagen: readonly BrevoVorlage[]): VorlagenGruppe[] {
  const m = new Map<string, BrevoVorlage[]>();
  for (const v of vorlagen) { const g = v.gruppe ?? OHNE_KUERZEL; m.set(g, [...(m.get(g) ?? []), v]); }
  return [...m.entries()]
    .sort(([a], [b]) => (a === OHNE_KUERZEL ? 1 : b === OHNE_KUERZEL ? -1 : a.localeCompare(b, 'de')))
    .map(([gruppe, l]) => ({ gruppe, aktiv: l.filter(v => v.aktiv).length, vorlagen: [...l].sort((a, b) => (a.kuerzel ?? a.name).localeCompare(b.kuerzel ?? b.name, 'de', { numeric: true })) }));
}

/** Eine Vorlage über ihr Kürzel (Werkstatt-Schritte nennen das Kürzel, nicht die Kennung). Mehrdeutig → null. */
export function vorlageNachKuerzel(vorlagen: readonly BrevoVorlage[], kuerzel: string): BrevoVorlage | null {
  const t = vorlagen.filter(v => v.kuerzel === kuerzel.trim().toUpperCase());
  return t.length === 1 ? t[0] : null;
}

/**
 * Vorlagen, deren Name „Anwalt“ trägt, brauchen beim Senden eine zweite, ausdrückliche Bestätigung (Kevin 13.11.: noch nicht anwaltlich
 * freigegebene Texte). Die Regel liest nur den Namen — so bleibt sie ohne feste Vorlage im Code.
 */
export const brauchtAnwaltBestaetigung = (v: Pick<BrevoVorlage, 'name'>): boolean => /anwalt/i.test(v.name);

export const INAKTIV_HINWEIS = 'In Brevo inaktiv — dort aktivieren, dann hier „Aus Brevo holen“.';

/**
 * Die Werte für `params` prüfen: nur Platzhalter, die die Vorlage wirklich trägt, nur Text, ohne Steuerzeichen, begrenzt (über der Grenze → Fehler,
 * nie kürzen). Fehlende Werte bleiben leer — Brevo setzt dann nichts ein (Annahme: kein Fehler bei fehlendem Param).
 */
export function paramsPruefen(v: Pick<BrevoVorlage, 'platzhalter'>, roh: unknown): { ok: true; params: Record<string, string> } | { ok: false; fehler: string } {
  if (roh === undefined || roh === null) return { ok: true, params: {} };
  if (typeof roh !== 'object' || Array.isArray(roh)) return { ok: false, fehler: 'Platzhalter-Werte ungültig.' };
  const erlaubt = new Set(paramNamen(v));
  const params: Record<string, string> = {};
  const eintraege = Object.entries(roh as Record<string, unknown>);
  if (eintraege.length > VORLAGEN_GRENZEN.params) return { ok: false, fehler: 'Zu viele Platzhalter-Werte.' };
  for (const [k, w] of eintraege) {
    if (!erlaubt.has(k)) return { ok: false, fehler: `Die Vorlage kennt den Platzhalter „${k.slice(0, 40)}“ nicht.` };
    if (typeof w !== 'string') return { ok: false, fehler: `Wert für „${k}“ muss Text sein.` };
    const t = w.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (t.length > VORLAGEN_GRENZEN.paramWert) return { ok: false, fehler: `Wert für „${k}“ ist zu lang (höchstens ${VORLAGEN_GRENZEN.paramWert} Zeichen).` };
    if (t) params[k] = t;
  }
  return { ok: true, params };
}

/** Bekannte Platzhalter-Namen (klein geschrieben), die MAKE OS aus der Akte vorbelegt — fehlt der Wert, bleibt der Platzhalter leer. */
const VORBELEGUNG: Record<string, 'vorname' | 'nachname' | 'name' | 'firma'> = {
  vorname: 'vorname', firstname: 'vorname', first_name: 'vorname', nachname: 'nachname', lastname: 'nachname', last_name: 'nachname',
  name: 'name', fullname: 'name', full_name: 'name', firma: 'firma', company: 'firma', unternehmen: 'firma',
};

/**
 * `params.*` aus der Akte vorbelegen (Vorname, Nachname, Name, Firma) — nur Namen, die die Vorlage trägt. Eingaben der Person gewinnen
 * (die Route legt sie darüber). `contact.*` füllt Brevo selbst aus seinem Kontakt — Annahme: leer, solange die Person dort nicht als Kontakt steht.
 */
export function paramsVorbelegen(v: Pick<BrevoVorlage, 'platzhalter'>, k: { vorname?: string; nachname?: string; firma?: string }): Record<string, string> {
  const werte = { vorname: k.vorname?.trim() ?? '', nachname: k.nachname?.trim() ?? '', firma: k.firma?.trim() ?? '', name: `${k.vorname ?? ''} ${k.nachname ?? ''}`.trim() };
  const aus: Record<string, string> = {};
  for (const n of paramNamen(v)) {
    const feld = VORBELEGUNG[n.toLowerCase()];
    const w = feld ? text(werte[feld], VORLAGEN_GRENZEN.paramWert) : '';
    if (w) aus[n] = w;
  }
  return aus;
}

// ── Versand-Spur an der Aktivität (für den späteren Webhook) ───────────────────────────────────────────────────────────────────────────────

/** Ereignisse, die der Webhook später per messageId anhängt (Brevo-Ereignisse delivered · opened · click · hard/soft bounce · unsubscribed). */
export const MAIL_EREIGNISSE = ['zugestellt', 'geoeffnet', 'geklickt', 'bounce', 'abgemeldet'] as const;
export type MailEreignis = (typeof MAIL_EREIGNISSE)[number];
export const MAIL_EREIGNIS_NAME: Record<MailEreignis, string> = { zugestellt: 'zugestellt', geoeffnet: 'geöffnet', geklickt: 'geklickt', bounce: 'nicht zustellbar', abgemeldet: 'abgemeldet' };

/** Am Verlauf: welche Vorlage, welche Brevo-messageId, später die Ereignisse. Nie der Text. */
export interface BrevoMailSpur {
  messageId: string;
  vorlageId: number;
  kuerzel?: string;
  ereignisse?: { art: MailEreignis; am: string }[];
}

export const MESSAGE_ID_FORM = /^[\x21-\x7e]{1,200}$/;
const EREIGNISSE_MAX = 50;

export function mailSpurSaeubern(roh: unknown): BrevoMailSpur | undefined {
  if (!roh || typeof roh !== 'object') return undefined;
  const o = roh as Record<string, unknown>;
  const vorlageId = Number(o.vorlageId);
  if (typeof o.messageId !== 'string' || !MESSAGE_ID_FORM.test(o.messageId) || !Number.isInteger(vorlageId) || vorlageId < 1 || vorlageId > 1e9) return undefined;
  const ereignisse = Array.isArray(o.ereignisse)
    ? o.ereignisse.flatMap(e => {
      const x = (e ?? {}) as Record<string, unknown>;
      return MAIL_EREIGNISSE.includes(x.art as MailEreignis) && typeof x.am === 'string' && !Number.isNaN(Date.parse(x.am)) ? [{ art: x.art as MailEreignis, am: x.am.slice(0, 30) }] : [];
    }).slice(-EREIGNISSE_MAX)
    : [];
  return {
    messageId: o.messageId, vorlageId,
    ...(typeof o.kuerzel === 'string' && KUERZEL_FORM.test(o.kuerzel) ? { kuerzel: o.kuerzel } : {}),
    ...(ereignisse.length ? { ereignisse } : {}),
  };
}

/**
 * Andock-Stelle für den Webhook (später): ein Ereignis an die Aktivität mit dieser messageId hängen — idempotent (gleiches Ereignis zur
 * gleichen Zeit nur einmal). Gibt `null` zurück, wenn keine Aktivität passt.
 */
export function mailEreignisAnhaengen<A extends { brevo?: BrevoMailSpur }>(aktivitaeten: readonly A[], messageId: string, art: MailEreignis, am: string): A[] | null {
  const i = aktivitaeten.findIndex(a => a.brevo?.messageId === messageId);
  if (i < 0) return null;
  const a = aktivitaeten[i];
  const alt = a.brevo!.ereignisse ?? [];
  if (alt.some(e => e.art === art && e.am === am)) return [...aktivitaeten];
  const neu = [...aktivitaeten];
  neu[i] = { ...a, brevo: { ...a.brevo!, ereignisse: [...alt, { art, am }].slice(-EREIGNISSE_MAX) } };
  return neu;
}
