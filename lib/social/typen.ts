// ─── MAKE OS — Social (Markttraktion › Social, 26.10.2026) — Typen ─────────────────────────────────────────────────────────────────
// Kevin 26.10.: „Ein Agent, der mein Social Media aufbaut und verwaltet — Faceless-Kanäle, Kommentare, Funnel … damit wir Reichweite aufbauen.“
// Grundlage SOCIAL_PLAN.md. Hier liegt NUR die Form der Daten; Regeln in daten.ts (Schreiben), pruefer.ts (vor jeder Veröffentlichung),
// autonomie.ts (Stufe 2: was der Agent selbst darf), analyse.ts (Lernschleife), csv.ts (Kennzahlen-Import aus den Plattform-Exporten).
// Nichts Persönliches fest im Code: Kanäle, Markenprofile, Personas und Leitplanken trägt die Instanz ein (Plattform-Regel).

export type SocialPlattform = 'tiktok' | 'instagram' | 'youtube' | 'linkedin';
export const SOCIAL_PLATTFORMEN: readonly SocialPlattform[] = ['tiktok', 'instagram', 'youtube', 'linkedin'];
export const PLATTFORM_NAME: Record<SocialPlattform, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn' };

/**
 * Art des Accounts (27.10., Kevin: „überall anders nutzen … einmal Faceless und einmal wirklich unsere Personenmarken oder auch die Firmenaccounts“).
 *   faceless — kein Gesicht, eine Marke oder offen KI-geführte Persona (`kiKanal`)
 *   person   — die Marke EINER Person des Haushalts (`person` = Speichername): nur sie gibt Formate frei, stellt Stufe 2 ein und bestätigt eigene Erlebnisse
 *   firma    — der Account einer Gesellschaft (`gesellschaft`): Absender und Impressum, Personen im Bild nur mit Einwilligung
 * Fehlt die Angabe (Altbestand), gilt „faceless“.
 */
export type KontoArt = 'faceless' | 'person' | 'firma';
export const KONTO_ARTEN: readonly KontoArt[] = ['faceless', 'person', 'firma'];
export const KONTO_ART_NAME: Record<KontoArt, string> = { faceless: 'Faceless', person: 'Personenmarke', firma: 'Firmenaccount' };

/** Inhaltsart eines Formats bzw. einer Folge — die Länge prüft der Prüfer nur bei Video. Fehlt sie, gilt Video. */
export type InhaltArt = 'video' | 'karussell' | 'text' | 'bild';
export const INHALT_ARTEN: readonly InhaltArt[] = ['video', 'karussell', 'text', 'bild'];
export const INHALT_ART_NAME: Record<InhaltArt, string> = { video: 'Video', karussell: 'Karussell', text: 'Textpost', bild: 'Bild' };

/** Erkennbare Personen im Bild (Mitarbeitende, Kund:innen, Gäste): ohne Einwilligung nie raus (KUG § 22, DSGVO). Fehlt = keine. */
export type PersonenImBild = 'keine' | 'offen' | 'einwilligung';

/**
 * Ziel eines Kanals (27.10.). Zwei Arten:
 *   Bestand/Summe bis zum Tag `bis` — follower (letzter Kontostand), aufrufe (Summe der Folgen, die ab `von` veröffentlicht wurden):
 *     Fortschritt gegen eine gerade Linie von `startwert` (am Tag `von`) bis `zielwert` (am Tag `bis`).
 *   Takt/Qualität laufend — posts-woche (Ø Veröffentlichungen je Woche der letzten 4 Wochen), halte3s und shares-je-tsd (Median der letzten 10 Folgen).
 * Gemessen wird NUR aus eingetragenen Zahlen; ohne Zahlen „ohne Daten“, nie geschätzt.
 */
export type ZielMetrik = 'follower' | 'aufrufe' | 'posts-woche' | 'halte3s' | 'shares-je-tsd';
export const ZIEL_METRIKEN: readonly ZielMetrik[] = ['follower', 'aufrufe', 'posts-woche', 'halte3s', 'shares-je-tsd'];
export const ZIEL_METRIK_NAME: Record<ZielMetrik, string> = {
  follower: 'Follower', aufrufe: 'Aufrufe', 'posts-woche': 'Veröffentlichungen je Woche', halte3s: 'Haltequote nach 3 s (%)', 'shares-je-tsd': 'Shares je 1.000 Aufrufe',
};
/** Ziele mit Linie (Start → Ziel bis zum Tag) — die anderen sind laufende Takt-/Qualitätsziele. */
export const ZIEL_MIT_LINIE: readonly ZielMetrik[] = ['follower', 'aufrufe'];

export interface KanalZiel {
  id: string;
  metrik: ZielMetrik;
  zielwert: number;
  /** Nur diese Plattform (sonst alle des Kanals zusammen). */
  plattform?: SocialPlattform;
  /** Start (Berliner Tag) — setzt der Server beim Anlegen, wenn er fehlt. */
  von: string;
  /** Bis wann (nur Ziele mit Linie). */
  bis?: string;
  /** Wert am Tag `von` — rechnet der Server beim Anlegen aus den Zahlen (nie aus dem Browser). */
  startwert: number;
  notiz?: string;
}

/** Follower eines Accounts an einem Tag (aus den Plattform-Insights, von Hand oder später per API) — nie geschätzt. */
export interface KontoStand { id: string; plattform: SocialPlattform; am: string; follower: number; quelle: 'hand' | 'import' | 'api' }

/**
 * Redaktionsplan eines Kanals (27.10., Kevin: „bau tiefer und besser — es soll voll automatisiert laufen“). Der Redaktions-Agent
 * (lib/social/agent-server.ts) füllt die freien Termine der nächsten `vorlauf` Tage mit Entwürfen; was die Leitplanken erlauben
 * (autonomie.ts), plant er ein, der Veröffentlicher (lib/social/veroeffentlichen-server.ts) postet es zum Termin. Ohne Plan: Vorgabe.
 */
export interface Redaktionsplan {
  /** Der Agent schreibt im Takt selbst Entwürfe. Aus = nur auf Knopfdruck. */
  agent: boolean;
  /** Beiträge je Woche — fehlt: aus dem Ziel „Veröffentlichungen je Woche“, sonst 3. */
  proWoche?: number;
  /** Wochentage 1 = Mo … 7 = So. */
  tage: number[];
  /** Uhrzeit (Berliner Zeit, HH:MM) — Startannahme, die Analyse zeigt später, was wirkt. */
  uhrzeit: string;
  /** So viele Tage im Voraus füllt der Agent (1–21). */
  vorlauf: number;
  /**
   * Auto-Reel (28.10., Malin-Paket): neue Videos im Album `rohAlbum` der Medien-Ablage werden ohne Klick zu Reels — Untertitel, Schnitt (KI),
   * Rendern, Beitrag mit Beschriftung im nächsten freien Termin. Raus geht es erst nach der Freigabe eines Menschen (Ablage + Beitrag).
   */
  autoReel?: boolean;
  rohAlbum?: string;
}
export const PLAN_VORGABE: Redaktionsplan = { agent: false, tage: [2, 4, 6], uhrzeit: '18:00', vorlauf: 7 };

/**
 * Antworten auf Kommentare und DMs (28.10., Kevin: „automatisiert bei unseren eigenen kommentieren — ohne gesperrt zu werden“; Fakten:
 * research/social/FAKTEN_AUTO_KOMMENTARE.md). `aus` = nichts · `vorschlag` = Manni schreibt Entwürfe, ein Mensch sendet · `auto` = Manni antwortet
 * SELBST, aber nur auf Fragen und freundliche Kommentare unter EIGENEN Beiträgen (DMs nur mit `dmsAuto`) — Kritik, Beschwerden, Beratungs-
 * themen, Werbung, Spam gehen immer als Entwurf an einen Menschen. Bei anderen kommentiert NIE die Maschine: dort gibt es Entwürfe, gepostet
 * wird von Hand (Instagram erlaubt das per Schnittstelle gar nicht, LinkedIn/YouTube verbieten Automatik). KI-Hinweis Pflicht (KI-VO Art. 50).
 */
export interface CommunityEinstellung {
  modus: 'aus' | 'vorschlag' | 'auto';
  /** Auto auch für DMs (sonst nur Kommentare automatisch). */
  dmsAuto: boolean;
  /** Satz, den die ERSTE automatische DM eines Gesprächs trägt (Offenlegung). */
  hinweisDm: string;
  /** Zeichen am Ende jeder automatischen Kommentar-Antwort. */
  zeichen: string;
  /** Accounts, bei denen ihr regelmäßig mitreden wollt (ohne @) — nur Liste + Entwürfe. */
  wunsch: string[];
  /** Ziel: so viele Kommentare bei anderen je Tag (Anzeige). */
  fremdJeTag: number;
}
export const COMMUNITY_VORGABE: CommunityEinstellung = {
  modus: 'vorschlag', dmsAuto: false, hinweisDm: 'Kurzer Hinweis: Diese Antwort ist KI-unterstützt — ein Mensch aus dem Team liest mit.', zeichen: ' · KI-unterstützt', wunsch: [], fremdJeTag: 3,
};

/** Autonomie-Stufe eines Kanals (SOCIAL_PLAN.md › 4): 0 Entwurf · 1 Freigabe per Klick · 2 selbstständig mit Leitplanken. */
export type AutonomieStufe = 0 | 1 | 2;

export interface Leitplanken {
  autonomie: AutonomieStufe;
  /** Tageslimits je Kanal — darüber geht alles in den Freigabe-Stapel. */
  postsProTag: number;
  antwortenProTag: number;
  dmsProTag: number;
  /** Not-Aus: Posten bzw. Antworten angehalten (setzt nur eine Person per Klick). */
  postenAus: boolean;
  antwortenAus: boolean;
  /** Anteil negativer Kommentare (%) in 24 h, ab dem der Agent selbst anhält. */
  negativSchwelle: number;
}

export interface Markenprofil {
  versprechen?: string;
  zielgruppe?: string;
  ton?: string;
  /** Wörter, die der Kanal nie sagt — der Prüfer stoppt sie. */
  nieSagen: string[];
  saeulen: string[];
  cta?: string;
  bio?: string;
}

export interface SocialKanal {
  id: string;
  name: string;
  /** Art des Accounts — fehlt = faceless (Altbestand). */
  art?: KontoArt;
  /** Personenmarke: Speichername der Person (Konto im Haushalt). */
  person?: string;
  /** Absender und Impressum: Gesellschaftskennung (kdc · kdv · ug · g-…) — Pflicht für Firmenaccounts, Hinweis für alle anderen. */
  gesellschaft?: string;
  /** 'person' = nur die Person der Marke sieht und ändert den Kanal (serverseitig gefiltert). Fehlt = alle im Haushalt. */
  sichtbarkeit?: 'haushalt' | 'person';
  /** Aus welcher Vorlage angelegt (lib/social/vorlagen.ts) — nur Herkunft, steuert nichts. */
  vorlage?: string;
  ziele: KanalZiel[];
  staende: KontoStand[];
  /** Redaktionsplan — fehlt = `PLAN_VORGABE` (Agent aus). */
  plan?: Redaktionsplan;
  /** Antworten auf Kommentare/DMs und Kommentieren bei anderen (28.10.) — fehlt = `COMMUNITY_VORGABE` (Vorschlag). */
  community?: CommunityEinstellung;
  /** Handle ohne @ (gleich auf allen Plattformen, wenn möglich). */
  handle?: string;
  sprache: 'de' | 'en';
  plattformen: SocialPlattform[];
  /** Offen KI-geführter Kanal (Persona in Ich-Form) — strengere Prüfung (nie „lebendig/bewusst“), immer KI-Hinweis. */
  kiKanal: boolean;
  persona?: { name: string; look?: string };
  marke: Markenprofil;
  leitplanken: Leitplanken;
  status: 'aktiv' | 'pausiert';
  archiviertAm?: string;
  geaendert: string;
  geaendertVon?: string;
}

/** Serienformat — einmal freigegeben, führt der Agent (Stufe 2) es selbst weiter. */
export interface SocialFormat {
  id: string;
  kanalId: string;
  name: string;
  beschreibung?: string;
  /** Video (Vorgabe) · Karussell · Textpost · Bild. */
  art?: InhaltArt;
  /** Ziel-Länge in Sekunden (Prüfer warnt bei grober Abweichung, nur Video). */
  laengeSek?: number;
  /** Freigabe durch eine Person (Server-Zeit + Speichername) — ohne Freigabe nie selbstständig. */
  freigegebenAm?: string;
  freigegebenVon?: string;
  geaendert: string;
  geaendertVon?: string;
}

export interface Hook { id: string; text: string; bildschirm?: string }

export type FolgeStatus = 'idee' | 'entwurf' | 'freigegeben' | 'geplant' | 'veroeffentlicht' | 'verworfen';
export const FOLGE_STATUS: readonly FolgeStatus[] = ['idee', 'entwurf', 'freigegeben', 'geplant', 'veroeffentlicht', 'verworfen'];
export const FOLGE_STATUS_NAME: Record<FolgeStatus, string> = {
  idee: 'Idee', entwurf: 'Entwurf', freigegeben: 'Freigegeben', geplant: 'Geplant', veroeffentlicht: 'Veröffentlicht', verworfen: 'Verworfen',
};

/** Eine Messung aus den Plattform-Insights (von Hand, per CSV-Import oder später per API) — nie geschätzt. */
export interface Messung {
  id: string;
  plattform: SocialPlattform;
  /** Tag der Messung (Berliner Tag). */
  am: string;
  views: number;
  /** Anteil, der nach 3 Sekunden noch schaut (0–100). */
  halte3s?: number;
  /** Anteil, der bis zum Ende schaut (0–100). */
  durchsehen?: number;
  schnittSek?: number;
  likes?: number;
  kommentare?: number;
  shares?: number;
  saves?: number;
  follows?: number;
  /** Welche Hook-Variante lief (für den Hook-Vergleich). */
  hookId?: string;
  quelle: 'hand' | 'import' | 'api';
}

export interface Veroeffentlichung {
  plattform: SocialPlattform;
  am: string;
  link?: string;
  /** Kennung des Beitrags bei der Plattform (nur automatisch veröffentlicht) — für die Zahlen. */
  externeId?: string;
  /** 'automatik' = vom Veröffentlicher gepostet, sonst von Hand eingetragen. */
  durch?: 'automatik' | 'hand';
}

/** Ein Veröffentlichungs-Versuch, der gerade läuft oder unklar endete — nie automatisch wiederholt (sonst doppelt online). */
export interface PostVersuch {
  plattform: SocialPlattform; seit: string; zustand: 'laeuft' | 'fehler' | 'unklar'; text?: string;
  /**
   * Läuft beim Anbieter weiter (28.10., Instagram: der Container verarbeitet ein Video Minuten lang) — der Zustand des Anbieters (z. B. die
   * Container-Kennung), den der nächste Lauf mit `weiter` fortsetzt. Nie ein Token. Setzt nur der Server.
   */
  warten?: string;
}

export interface SocialFolge {
  id: string;
  kanalId: string;
  formatId?: string;
  titel: string;
  saeule?: string;
  skript: string;
  hooks: Hook[];
  hookId?: string;
  cta?: string;
  /**
   * Beschriftung (28.10.): der Text UNTER einem Bild/Karussell/Reel — kurz, mit Aufruf und Hashtags (Instagram: ≤ 2.200 Zeichen, ≤ 30 Hashtags).
   * Bei Reels ist das Skript gesprochen und nicht der Post-Text. Fehlt sie, gilt wie bisher Skript + Aufruf (Textbeiträge).
   */
  beschriftung?: string;
  /**
   * Erster Kommentar (21.11.): der Text, den die Person direkt nach dem Posten als ersten Kommentar setzt — z. B. Link oder Quelle (LinkedIn
   * zeigt Links im Beitrag schwächer). Zum Kopieren; gilt als Inhalt (Änderung nimmt die Freigabe zurück), Prüfer liest ihn mit.
   */
  ersterKommentar?: string;
  /** Kampagne (21.11.): freie Bezeichnung (≤ 60), um Beiträge einer Aktion zusammen zu sehen und zu filtern — reine Ordnung, kein Inhalt. */
  kampagne?: string;
  quellen: string[];
  /**
   * Fotos und Videos des Beitrags (28.10., Malin-Paket): Kennungen `md-…` aus der Medien-Ablage (Business), in Reihenfolge — beim Karussell
   * je Element eins, beim Reel das fertige Video aus der Reel-Werkstatt. Nur Kennungen: ob ein Medium für Social freigegeben ist, prüft der
   * Server bei jeder Prüfung und vor dem Posten neu (Einwilligungen, Widerruf, Ablauf wirken sofort).
   */
  medien?: string[];
  /** Bild oder Stimme stammen von einer KI → Plattform-Label Pflicht (Art. 50 KI-VO, Plattformregeln). */
  kiInhalt: boolean;
  /** Erkennbare Personen im Bild — 'offen' bremst bis zur Einwilligung. */
  personenImBild?: PersonenImBild;
  /** Werbung oder Kooperation mit Gegenleistung — Kennzeichnung Pflicht, nie ohne Person. */
  werbung?: boolean;
  /** Freigabe durch eine Person (Server-Zeit + Speichername) — jede Änderung an Titel, Skript, Hooks oder CTA nimmt sie zurück. */
  freigegebenAm?: string;
  freigegebenVon?: string;
  status: FolgeStatus;
  geplantAm?: string;
  /** Uhrzeit des Termins (Berliner Zeit, HH:MM) — fehlt = Uhrzeit des Redaktionsplans. */
  geplantUm?: string;
  /** Vom Redaktions-Agenten geschrieben (Herkunft; die Prüfung ist dieselbe). */
  quelle?: 'agent';
  /**
   * Beitrag des Redaktionsplans, zu dem diese Folge gehört (02.11., Marketing-Projekt M3) — z. B. ein Instagram-Entwurf des Head of Marketing, der
   * im Redaktionsplan als Beitrag steht. Nur Kennung; gezählt wird die Veröffentlichung EINMAL (lib/crm/marketing.ts `veroeffentlichungen`).
   */
  beitragId?: string;
  /** Termin-Platz des Redaktionsplans (`JJJJ-MM-TTTHH:MM`) — der Agent füllt jeden Platz höchstens einmal. */
  platz?: string;
  /** Laufende bzw. gescheiterte Veröffentlichungs-Versuche je Plattform (setzt nur der Server). */
  versuche?: PostVersuch[];
  veroeffentlicht: Veroeffentlichung[];
  messungen: Messung[];
  geaendert: string;
  geaendertVon?: string;
}

export interface SocialDatei {
  kanaele: SocialKanal[];
  formate: SocialFormat[];
  folgen: SocialFolge[];
}

export const leereSocial = (): SocialDatei => ({ kanaele: [], formate: [], folgen: [] });

/** Startwerte der Leitplanken (SOCIAL_PLAN.md › 4) — je Kanal änderbar, nie fest im Ablauf. */
export const LEITPLANKEN_VORGABE: Leitplanken = {
  autonomie: 1, postsProTag: 3, antwortenProTag: 100, dmsProTag: 50, postenAus: false, antwortenAus: false, negativSchwelle: 30,
};

/** Grenzen — darüber lehnt der Schreibweg ab (413), nie still gekürzt. */
export const SOCIAL_GRENZEN = {
  ops: 60, kanaele: 40, formate: 400, folgen: 5000, hooks: 8, quellen: 20, messungenJeFolge: 400, veroeffentlichungen: 12, ziele: 20, staende: 2000,
  skript: 12_000, text: 300, langtext: 2_000, woerterListe: 100, medien: 20, beschriftung: 2200,
} as const;

/** Business-Bereich: Social gehört zur Markttraktion, Privat bekommt hier nichts. */
export const NUR_BUSINESS = 'Social gehört zur Markttraktion (Business) — der Privat-Bereich bekommt hier nichts.';
