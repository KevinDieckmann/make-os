// ─── Gesundheit einrichten (25.12.) — rein, client-sicher ───────────────────────────────────────────────────────────────────────────────────────
// Inhaber: „Ich will mir jetzt die Tage alles einstellen mit ihm [Manni] zusammen.“ Eine Liste aller Einstellungen des Bereichs Gesundheit mit
// „steht schon?“ — gerechnet aus vorhandenen Beständen (Fakten liest `einrichtung-server.ts`), nie gespeichert. Die Karte unter Gesundheit › Heute
// und der Ablauf `gesundheit-einrichten` (lib/ablauf/arten) lesen dieselbe Liste — eine Stelle für Reihenfolge, Texte und Fertig-Regel.
//   Datenschutz: Fakten sind nur ja/nein und Zähler, nie ein Gesundheitswert, nie ein Titel. Einwilligungen, WHOOP, Teilen und „Kopf & Energie“
//   erklärt nur die Person selbst auf der Seite (`nurSeite`) — Manni zeigt dorthin, schlägt dafür nie eine Karte vor.
//   Medizinische Grenze: die Texte erklären, wozu eine Einstellung dient — nie, was gesund ist.

import { WEG } from '@/lib/wege';

export interface EinrichtungFakten {
  /** Einwilligung (a) verarbeiten, (b) an die KI, (c) Partner — der aktuelle Stand. */
  verarbeiten: boolean;
  ki: boolean;
  partner: boolean;
  /** `aus` = WHOOP ist auf dieser Instanz nicht eingerichtet (der Schritt entfällt). */
  whoop: 'verbunden' | 'offen' | 'getrennt' | 'aus';
  koerper: boolean;
  sport: { einstieg: boolean; ziele: number };
  ernaehrung: boolean;
  /** Schlaf-Hilfe: Ziel-Aufstehzeit oder Schlafziel gesetzt. */
  schlaf: boolean;
  /** Eigene Auswahl der Tages-Check-Fragen getroffen. */
  check: boolean;
  /** Aktive eigene Routinen der Kategorie Gesundheit/Erholung. */
  routinen: number;
  erholung: { programme: number; ziele: number };
  /** Mindestens eine Reha-/Erholungs-Erinnerung an. */
  erinnerungen: boolean;
  /** Aktive Gesundheitspläne. */
  plaene: number;
  /** Mit wie vielen Personen die eigene Gesundheit geteilt ist. */
  teilt: number;
  /** „Kopf & Energie“ zählt in der Kapazität (eigene Einwilligung). */
  kopfEnergie: boolean;
  /** Auftrag an den Gesundheits-Agenten oder eine Unterlage. */
  agent: boolean;
}

export type EinrichtungGruppe = 'grundlage' | 'koerper' | 'alltag' | 'erholung' | 'mehr';
export const EINRICHTUNG_GRUPPEN: Record<EinrichtungGruppe, string> = {
  grundlage: 'Grundlage', koerper: 'Körper & Bewegung', alltag: 'Alltag', erholung: 'Erholung', mehr: 'Teilen & mehr',
};

export type EinrichtungStatus = 'fertig' | 'offen' | 'gesperrt' | 'entfaellt';

export interface EinrichtungSchrittDef {
  /** Feste Kennung — steht in gespeicherten Abläufen, nie ändern. */
  id: string;
  gruppe: EinrichtungGruppe;
  titel: string;
  /** Wozu — ein Satz, ohne Rat. */
  warum: string;
  optional?: boolean;
  /** Nur die Person selbst auf der Seite (Einwilligung, Anmeldung bei einem Dienst) — Manni zeigt nur den Weg. */
  nurSeite?: boolean;
  /** Bühnen-Kennung (lib/make-one/seiten.ts) für die Schritt-Leiste; fehlt = nur Link. */
  seite?: string;
  weg: string;
  /** Karten, mit denen Manni diesen Schritt vorschlagen kann (lib/manni/aktionen/privat.ts). */
  karten?: readonly string[];
  /** Was Manni die Person fragen soll — in eigenen Worten der Person, nichts erfinden. */
  fragen?: string;
  fertig: (f: EinrichtungFakten) => boolean;
  befund: (f: EinrichtungFakten) => string;
}

const zahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;

export const EINRICHTUNG_SCHRITTE: readonly EinrichtungSchrittDef[] = [
  {
    id: 'einwilligung', gruppe: 'grundlage', titel: 'Einwilligung: Gesundheitsdaten erfassen', nurSeite: true, seite: 'datenschutz', weg: WEG.datenschutz('gesundheit'),
    warum: 'Ohne sie speichert MAKE OS keine Gesundheitswerte — alles andere baut darauf auf.',
    fertig: f => f.verarbeiten, befund: f => (f.verarbeiten ? 'erklärt' : 'noch nicht erklärt'),
  },
  {
    id: 'ki', gruppe: 'grundlage', titel: 'Einwilligung: Manni darf mithelfen', nurSeite: true, seite: 'datenschutz', weg: WEG.datenschutz('gesundheit'),
    warum: 'Damit Manni mit dir einrichten, erinnern und Bilder zeigen kann. Ohne sie richtest du alles selbst auf den Seiten ein.',
    fertig: f => f.ki, befund: f => (f.ki ? 'erklärt' : 'noch nicht erklärt'),
  },
  {
    id: 'whoop', gruppe: 'grundlage', titel: 'WHOOP verbinden', optional: true, nurSeite: true, seite: 'verbindungen', weg: WEG.verbindungen(),
    warum: 'Schlaf, Erholung und Belastung kommen dann jeden Morgen von selbst — sonst über den Morgen-Check.',
    fertig: f => f.whoop === 'verbunden',
    befund: f => (f.whoop === 'verbunden' ? 'verbunden' : f.whoop === 'getrennt' ? 'Verbindung getrennt — neu verbinden' : f.whoop === 'aus' ? 'auf dieser Instanz nicht eingerichtet' : 'nicht verbunden'),
  },
  {
    id: 'koerper', gruppe: 'koerper', titel: 'Körper-Profil', seite: 'koerper', weg: WEG.energie(), karten: ['koerper_leitsatz', 'koerper_eintrag', 'koerper_modul'],
    warum: 'Dein Leitsatz und was dir guttut — in deinen Worten. Manni und die Auswertungen richten sich danach.',
    fragen: 'Welcher Satz soll dich leiten? Was hilft dir erfahrungsgemäß? Soll ein Tagebuch oder ein Zähler mitlaufen?',
    fertig: f => f.koerper, befund: f => (f.koerper ? 'hat Inhalt' : 'noch leer'),
  },
  {
    id: 'sport', gruppe: 'koerper', titel: 'Sport: Einstieg und Ziel', seite: 'sport', weg: WEG.sport(), karten: ['sport_ziel', 'trainingsplan_vorschlagen'],
    warum: 'Mit einem Ziel und Datum plant die Woche sich von selbst — Training, Countdown, Plan gegen Ist.',
    fragen: 'Worauf willst du hin (z. B. ein Lauf, ein Wettkampf, regelmäßig ins Gym) — und bis wann? Wie viele Einheiten je Woche passen?',
    fertig: f => f.sport.einstieg && f.sport.ziele > 0,
    befund: f => (!f.sport.einstieg ? 'Einstieg offen' : f.sport.ziele ? zahl(f.sport.ziele, 'Ziel', 'Ziele') : 'noch kein Ziel'),
  },
  {
    id: 'ernaehrung', gruppe: 'koerper', titel: 'Ernährungsprofil', seite: 'ernaehrung', weg: WEG.ernaehrung(), karten: ['ernaehrung_profil'],
    warum: 'Bedarf, Ziel und was du nicht verträgst — danach richten sich Rezepte und der Einkauf zu zweit.',
    fragen: 'Wie isst du (z. B. vegetarisch)? Worauf achtest du gerade? Was verträgst du nicht?',
    fertig: f => f.ernaehrung, befund: f => (f.ernaehrung ? 'steht' : 'noch leer'),
  },
  {
    id: 'schlaf', gruppe: 'alltag', titel: 'Schlaf-Hilfe', seite: 'gesundheit', weg: WEG.gesundheit(), karten: ['alltag_einstellen'],
    warum: 'Mit deiner Aufstehzeit rechnet die Schlaf-Hilfe, wann du ins Bett solltest, und erinnert abends.',
    fragen: 'Wann willst du aufstehen? Wie viele Stunden Schlaf peilst du an? Soll abends eine Erinnerung kommen?',
    fertig: f => f.schlaf, befund: f => (f.schlaf ? 'eingestellt' : 'keine Aufstehzeit'),
  },
  {
    id: 'check', gruppe: 'alltag', titel: 'Tages-Check-Fragen', optional: true, seite: 'gesundheit', weg: WEG.gesundheit(), karten: ['alltag_einstellen', 'tages_check_fragen'],
    warum: 'Ein paar Ja/Nein-Fragen am Tag — nach einigen Tagen zeigt der Check, was mit deinem Schlaf zusammenhängt.',
    fragen: 'Welche Fragen willst du täglich beantworten?',
    fertig: f => f.check, befund: f => (f.check ? 'eigene Auswahl' : 'Vorgabe'),
  },
  {
    id: 'routinen', gruppe: 'alltag', titel: 'Gesundheits-Routinen', seite: 'routinen', weg: WEG.routinen(), karten: ['routine_privat_anlegen'],
    warum: 'Was du regelmäßig tun willst — erscheint jeden Tag auf Heute zum Abhaken.',
    fragen: 'Was willst du täglich oder wöchentlich tun, und zu welcher Tageszeit?',
    fertig: f => f.routinen > 0, befund: f => (f.routinen ? zahl(f.routinen, 'Routine', 'Routinen') : 'noch keine'),
  },
  {
    id: 'erholung', gruppe: 'erholung', titel: 'Erholung: Programm oder Ziel', seite: 'erholung', weg: WEG.erholung(), karten: ['erholung_programm', 'erholung_ziel', 'erholung_fokus'],
    warum: 'Ein Programm (z. B. Mobility 4× je Woche) oder ein Ziel — Erholung zählt dann wie Training.',
    fragen: 'Was tust du zur Erholung, wie oft je Woche und wie lange?',
    fertig: f => f.erholung.programme + f.erholung.ziele > 0,
    befund: f => (f.erholung.programme || f.erholung.ziele ? [f.erholung.programme ? zahl(f.erholung.programme, 'Programm', 'Programme') : '', f.erholung.ziele ? zahl(f.erholung.ziele, 'Ziel', 'Ziele') : ''].filter(Boolean).join(' · ') : 'noch nichts'),
  },
  {
    id: 'erinnerungen', gruppe: 'erholung', titel: 'Erinnerungen', optional: true, seite: 'erholung', weg: WEG.erholung(), karten: ['reha_erinnerung', 'erholung_einstellungen'],
    warum: 'Übungen, Check-in oder Termin am Vortag — nur in deine Glocke, mit festem Text ohne Werte.',
    fragen: 'Woran soll MAKE OS dich erinnern, und um welche Uhrzeit?',
    fertig: f => f.erinnerungen, befund: f => (f.erinnerungen ? 'an' : 'aus'),
  },
  {
    id: 'plan', gruppe: 'erholung', titel: 'Gesundheitsplan', optional: true, seite: 'erholung', weg: WEG.erholung(), karten: ['gesundheitsplan_anlegen'],
    warum: 'Für eine Reha, einen Wiedereinstieg oder ein eigenes Ziel: Stufen mit Datum und Check-ins — so, wie deine Therapie es vorgibt.',
    fragen: 'Gibt es einen Plan von Ärztin, Arzt oder Therapie? Welche Stufen und bis wann?',
    fertig: f => f.plaene > 0, befund: f => (f.plaene ? zahl(f.plaene, 'Plan', 'Pläne') : 'keiner'),
  },
  {
    id: 'teilen', gruppe: 'mehr', titel: 'Mit dem Partner teilen', optional: true, nurSeite: true, seite: 'konto', weg: WEG.konto(),
    warum: 'Wenn du möchtest, sieht dein Partner deine Gesundheit mit — braucht die Einwilligung (c) und die Freigabe im Konto.',
    fertig: f => f.partner && f.teilt > 0, befund: f => (f.partner && f.teilt ? 'geteilt' : 'nur du'),
  },
  {
    id: 'kopf', gruppe: 'mehr', titel: 'Kopf & Energie in der Planung', optional: true, nurSeite: true, weg: WEG.kapazitaet(),
    warum: 'Deine Erholung fließt in die Wochenplanung ein — an schlechten Tagen wird weniger eingeplant.',
    fertig: f => f.kopfEnergie, befund: f => (f.kopfEnergie ? 'an' : 'aus'),
  },
  {
    id: 'agent', gruppe: 'mehr', titel: 'Unterlagen & Auftrag', optional: true, seite: 'gesundheit', weg: WEG.gesundheit(),
    warum: 'Arztbrief, Trainingsplan oder ein eigener Auftrag — der Gesundheits-Agent liest es mit (verschlüsselt, nur für dich).',
    fertig: f => f.agent, befund: f => (f.agent ? 'vorhanden' : 'noch nichts'),
  },
];

export interface EinrichtungSchritt {
  id: string; gruppe: EinrichtungGruppe; titel: string; warum: string; weg: string; seite?: string;
  optional: boolean; nurSeite: boolean; status: EinrichtungStatus; befund: string; mitManni: boolean;
}

export interface EinrichtungLage {
  schritte: EinrichtungSchritt[];
  /** Pflicht-Schritte: fertig von gesamt. */
  fertig: number;
  gesamt: number;
  /** Zusätzliche (optionale) Schritte, die nicht entfallen. */
  extraFertig: number;
  extraGesamt: number;
  /** Der nächste offene Pflicht-Schritt (sonst der nächste offene zusätzliche), null = alles steht. */
  naechster: string | null;
  /** Manni kann mithelfen (Einwilligung (b)). */
  manni: boolean;
}

/** Rein: Fakten → Lage. Ohne Einwilligung (a) sind alle Schritte außer den beiden Einwilligungen gesperrt; Manni-Hilfe nur mit (b). */
export function einrichtungLage(f: EinrichtungFakten): EinrichtungLage {
  const schritte: EinrichtungSchritt[] = EINRICHTUNG_SCHRITTE.map(d => {
    const fertig = d.fertig(f);
    const status: EinrichtungStatus = d.id === 'whoop' && f.whoop === 'aus' ? 'entfaellt'
      : fertig ? 'fertig'
      : d.id !== 'einwilligung' && !f.verarbeiten ? 'gesperrt'
      : 'offen';
    return {
      id: d.id, gruppe: d.gruppe, titel: d.titel, warum: d.warum, weg: d.weg, ...(d.seite ? { seite: d.seite } : {}),
      optional: !!d.optional, nurSeite: !!d.nurSeite, status, befund: d.befund(f), mitManni: !d.nurSeite && f.ki && status === 'offen',
    };
  });
  const pflicht = schritte.filter(s => !s.optional && s.status !== 'entfaellt');
  const extra = schritte.filter(s => s.optional && s.status !== 'entfaellt');
  const naechster = (pflicht.find(s => s.status === 'offen') ?? extra.find(s => s.status === 'offen'))?.id ?? null;
  return {
    schritte,
    fertig: pflicht.filter(s => s.status === 'fertig').length, gesamt: pflicht.length,
    extraFertig: extra.filter(s => s.status === 'fertig').length, extraGesamt: extra.length,
    naechster, manni: f.ki,
  };
}

export function einrichtungSchrittDef(id: string): EinrichtungSchrittDef | undefined {
  return EINRICHTUNG_SCHRITTE.find(d => d.id === id);
}

/** Leere Fakten (Tests, Rückfall). */
export const EINRICHTUNG_LEER: EinrichtungFakten = {
  verarbeiten: false, ki: false, partner: false, whoop: 'offen', koerper: false, sport: { einstieg: false, ziele: 0 }, ernaehrung: false, schlaf: false,
  check: false, routinen: 0, erholung: { programme: 0, ziele: 0 }, erinnerungen: false, plaene: 0, teilt: 0, kopfEnergie: false, agent: false,
};
