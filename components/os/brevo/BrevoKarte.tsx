'use client';

// ─── Brevo — Verbindungs-Karte unter Einstellungen › Verbindungen (Paket B, 13.11.) ──────────────────────────────────────────────
// Kevin 13.11.: „Alles passiert in Brevo — MAKE OS holt nur die Kennzahlen.“ Die Karte zeigt den Stand des Abgleichs (GET /api/brevo, Haushalt
// des Inhabers), „Jetzt abgleichen“, und — NUR für den Inhaber — die Zuordnungen, ohne die keine Kennzahl rechnet:
//   Pipeline + Stufen → Kategorie (+ Quote) · Herkunft-Feld + Marketing-Werte · Gesprächs-Typen · Newsletter-/Anfragen-Liste ·
//   Brevo-Nutzer → Konto · Schalter „CRM in Brevo“ (Rückfrage; danach `BREVO_GEAENDERT`, Leiste und Seiten fragen neu).
// Die Auswahl (Listen, Deal-Felder, Konten als Speichername + Vorname) holt der Klick „Auswahl aus Brevo laden“ (GET ?nur=auswahl, nur Inhaber).
// Gespeichert wird über POST { aktion: 'einstellungen', einstellungen, stand } — der Server prüft (400/413), Stand → 409. Nie ein Schlüssel.

import { useEffect, useState, type ReactNode } from 'react';
import { FARBE as C, SCHRIFT, TYP, KUGEL } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Chip, Knopf, Hinweis, Feldzeile, Schalter, Klappbar, eingabe, auswahl as auswahlStil, LEUCHT, useRueckfrage } from '../ui';
import { useInhaber, useBetreiber } from '../useInhaber';
import { BETREIBER_RICHTET_EIN } from '@/lib/betrieb/betreiber';
import { GesellschaftWahl } from '../crm/GesellschaftWahl';
import type { Gesellschaft } from '@/lib/crm/typen';
import { STUFEN_KATEGORIEN, KATEGORIE_NAME, QUOTE_VORGABE, AUTOMATIKEN, AUTOMATIK_NAME, FORMULAR_ARTEN, FORMULAR_NAME, BREVO_AENDERUNGEN, LEAD_AENDERUNGEN, istLeadAenderung, AENDERUNG_NAME, GEWONNEN_ATTRIBUT_VORGABE, GEWONNEN_DATUM_VORGABE, type BrevoAenderung, type BrevoEinstellungen, type StufenKategorie, type FormularArt } from '@/lib/brevo/einstellungen';
import type { BrevoAufbau, BrevoZustand } from '@/lib/brevo/abgleich';
import type { BrevoListe, BrevoDealFeld } from '@/lib/brevo/auswahl';
import { BREVO_LINK } from '@/lib/brevo/traktion';
import { BREVO_GEAENDERT } from './useCrmQuelle';
import { RM_ART_TEXT, type RmArt } from '@/lib/brevo/rueckmeldung-text';
import type { AusgangZeile, AuftragArt } from '@/lib/brevo/ausgang';
import type { UnzugeordnetZeile } from '@/lib/brevo/unzugeordnet';
import { PROBE_GRUND_TEXT, type ProbeEintrag } from '@/lib/brevo/probelauf';
import { LeadDatenVorschau } from './LeadDatenVorschau';
import { useCrmVerweise } from '../aufgaben/hilfe';
import { crmSuchen } from '@/lib/aufgaben/crm-verweise';

interface Lage {
  konfiguriert: boolean; fehlt: string[]; laeuft: boolean; zustand: BrevoZustand; letzterErfolg: string | null; fehler: string | null;
  pauseBis: number | null; aufbau: BrevoAufbau | null; einstellungen: BrevoEinstellungen; stand: string;
  /** Paket E: `BREVO_SCHREIBEN=1` gesetzt? Und Zähler des Ausgangs (nur Zahlen). */
  schreiben?: boolean; ausgang?: { offen: number; gescheitert: number; gesendet: number; entfallen: number };
  /** 14.11. (M4): Aufträge, die nicht rausgingen — mit festem Grund (nie eine Adresse); gescheiterte lassen sich erneut anstoßen. */
  ausgangNichtGesendet?: AusgangZeile[];
  /** 14.11. (H2): Art.-17-Löschungen, die in Brevo noch ausstehen (nur die Zahl). */
  loeschenOffen?: number;
  /** Prüfung 13.11. (B5): gemeinsames Stundenfenster aller schreibenden Aufrufe an Brevo (nur Zahlen). */
  schreibBudget?: { grenze: number; genutzt: number; frei: number; abgewiesen: number; neuAb: string | null };
  /** Rückmeldungen zu versendeten Mails (13.11.) — nur Zähler, nie Adressen. */
  rueckmeldung?: { zaehler: Partial<Record<RmArt, number>>; kontakte: number; ohneKontakt: number; letzteAm: string | null; letzteArt: RmArt | null; wartend: number; tokenGesetzt: boolean; abgelehnt: number };
}
interface Auswahl { listen: BrevoListe[]; dealFelder: BrevoDealFeld[]; konten: { id: string; name: string }[]; aufbau: BrevoAufbau | null; fehler?: string }

const ZUSTAND: Record<BrevoZustand, { text: string; farbe: string }> = {
  nie: { text: 'noch kein Abgleich', farbe: C.inkLeise }, ok: { text: 'verbunden', farbe: KUGEL.smaragd }, pause: { text: 'Pause', farbe: LEUCHT.achtung },
  fehler: { text: 'Fehler', farbe: LEUCHT.achtung }, abgelehnt: { text: 'Schlüssel abgelehnt', farbe: KUGEL.granat },
};
const GRUND: Record<string, string> = { aus: 'Brevo ist nicht eingerichtet.', pause: 'Brevo bremst gerade — der nächste Abgleich läuft nach der Pause.', frisch: 'Die Zahlen sind schon frisch.', abgelehnt: 'Brevo hat den Schlüssel abgelehnt.', fehler: 'Der Abgleich ging gerade nicht.' };

const zeit = (iso: string | null) => {
  if (!iso) return 'noch nie';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'noch nie' : d.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const SCHALTER_ERKLAERUNG = [
  { kopf: 'Was es bedeutet', text: 'An: Brevo führt das CRM. Die Markttraktion zeigt dann nur die Kennzahlen aus Brevo; neue Angebote und neue Netzwerken-Erfassungen entstehen in Brevo. Die Heads arbeiten nur noch mit Zahlen, nie mit Personen.' },
  { kopf: 'Beispiel', text: 'Ein Deal wandert in Brevo in die Stufe „Angebot“ — beim nächsten stündlichen Abgleich steigt in MAKE OS die gewichtete Pipeline.' },
  { kopf: 'Wenn aus', text: 'Alles wie bisher: die eigene Kartei in MAKE OS rechnet. Nichts wird gelöscht — beim Umschalten bleibt alles gespeichert.' },
] as const;

/** Newsletter-Versand (14.11.): was der Schalter bewirkt — nur Text. */
const VERSAND_ERKLAERUNG = [
  { kopf: 'Was es bedeutet', text: 'An: unter Marketing › Newsletter gibt es zusätzlich „Test-Mail senden“ (nur an die eigene Adresse) und „Jetzt versenden“ per Klick mit Rückfrage „An n Empfänger …“ — nur nach einem Empfänger-Abgleich der letzten 24 Stunden, nie automatisch, nie durch Manni.' },
  { kopf: 'Beispiel', text: 'Ausgabe als Entwurf an Brevo, Empfänger abgleichen, Test-Mail ansehen, „Jetzt versenden“ — danach stehen Zustellung, Öffnungen, Klicks und Abmeldungen an der Ausgabe.' },
  { kopf: 'Wenn aus', text: 'Wie bisher: MAKE OS legt nur den Entwurf in Brevo an, versendet wird in Brevo selbst.' },
] as const;

/** Paket E: Erklärung je Automatik (was, Beispiel, wenn aus) — nur Text, keine Werte. */
const AUTOMATIK_ERKLAERUNG = {
  eingang: [
    { kopf: 'Was es bedeutet', text: 'Neue Anfragen aus Formularen, Checks und Buchungsseiten landen als Kontakt in Brevo — in der Liste, die unten je Formular eingetragen ist. In die Newsletter-Liste nur mit Einwilligung und vollem Nachweis.' },
    { kopf: 'Beispiel', text: 'Jemand füllt das Kontaktformular aus — wenige Minuten später steht die Person in Brevo in der Liste der Anfragen, mit Herkunft „Kontaktformular“.' },
    { kopf: 'Wenn aus', text: 'Nichts geht nach Brevo. Die Anfrage entsteht wie bisher nur in MAKE OS.' },
  ],
  ergebnis: [
    { kopf: 'Was es bedeutet', text: 'Wird ein Check-Ergebnis verschickt oder ein Termin gebucht, bekommt der Kontakt in Brevo ein Ereignis — nur Art des Checks, Datum und Link-Art, nie Antworten oder Ergebnisse.' },
    { kopf: 'Beispiel', text: 'Der Innovations-Check-Bericht geht raus — in Brevo kann eine Automation auf „check_ergebnis_versendet“ eine Folge-Mail starten.' },
    { kopf: 'Wenn aus', text: 'Keine Ereignisse in Brevo; Ergebnis und Termin bleiben in MAKE OS.' },
  ],
  fulfillment: [
    { kopf: 'Was es bedeutet', text: 'Ist ein Projekt aus „Projekt starten“ abgeschlossen oder das Mandat beendet, bekommt der Deal in Brevo eine Notiz und — wenn unten gewählt — die Stufe „abgeschlossen“.' },
    { kopf: 'Beispiel', text: 'Der Fulfillment-Fall wird geschlossen — der Deal in Brevo zeigt „Projekt in MAKE OS abgeschlossen.“' },
    { kopf: 'Wenn aus', text: 'Der Deal in Brevo bleibt, wie er ist.' },
  ],
} as const;

export function BrevoKarte({ i = 0 }: { i?: number }) {
  const inhaber = useInhaber() === true;
  const betreiber = useBetreiber() === true;
  const [l, setL] = useState<Lage | null>(null);
  const [e, setE] = useState<BrevoEinstellungen | null>(null);
  const [aw, setAw] = useState<Auswahl | null>(null);
  const [offen, setOffen] = useState(false);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  /** Prüfung 13.11. (B6): Zustand nicht lesbar bzw. nicht erreichbar → sichtbarer Fehlerzustand statt einer stumm leeren Karte. */
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const { bestaetigen, dialog } = useRueckfrage();

  const laden = async () => {
    const r = await fetch('/api/brevo', { cache: 'no-store' }).catch(() => null);
    const d = r ? await r.json().catch(() => null) as (Lage & { ok?: boolean; fehler?: string | null }) | null : null;
    if (r?.ok && d) { setL(d); setE(d.einstellungen); setLadeFehler(null); return; }
    setLadeFehler(d?.fehler ?? (r ? 'Der Brevo-Zustand ist gerade nicht lesbar.' : 'MAKE OS ist gerade nicht erreichbar.'));
  };
  useEffect(() => { void laden(); }, []);

  const abgleichen = async () => {
    setLaeuft(true); setMeldung(null);
    const r = await fetch('/api/brevo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'abgleichen' }) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    setLaeuft(false);
    if (x?.ok) { setL(x as Lage); setLadeFehler(null); setMeldung({ text: x.lauf?.ok === false ? GRUND[x.lauf.grund] ?? 'Abgleich übersprungen.' : 'Abgleich gelaufen.', gut: x.lauf?.ok !== false || x.lauf?.grund === 'frisch' }); }
    else setMeldung({ text: x?.fehler ?? 'Der Abgleich ging gerade nicht.', gut: false });
  };

  const auswahlLaden = async () => {
    const r = await fetch('/api/brevo?nur=auswahl', { cache: 'no-store' }).catch(() => null);
    const x = r?.ok ? await r.json().catch(() => null) as Auswahl | null : null;
    if (x) setAw(x); else setMeldung({ text: 'Die Auswahl konnte nicht geladen werden.', gut: false });
  };

  const speichern = async (neu: BrevoEinstellungen, erfolg = 'Gespeichert.'): Promise<boolean> => {
    if (!l) return false;
    const r = await fetch('/api/brevo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'einstellungen', einstellungen: neu, stand: l.stand }) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    if (r?.ok && x?.ok) {
      setL({ ...l, einstellungen: x.einstellungen, stand: x.stand }); setE(x.einstellungen); setMeldung({ text: erfolg, gut: true });
      // Leiste und Seiten fragen neu (CRM-Quelle, Newsletter über Brevo — 14.11.).
      window.dispatchEvent(new Event(BREVO_GEAENDERT));
      return true;
    }
    if (r?.status === 409) { await laden(); setMeldung({ text: 'Inzwischen hat jemand anderes gespeichert — der neue Stand ist geladen, bitte noch einmal.', gut: false }); return false; }
    setMeldung({ text: x?.fehler ?? 'Nicht gespeichert.', gut: false });
    return false;
  };

  const umschalten = async (an: boolean) => {
    if (!l) return;
    const ok = await bestaetigen(an
      ? { titel: 'CRM in Brevo führen?', text: 'Die Markttraktion zeigt dann nur Kennzahlen aus Brevo; neue Angebote und Netzwerken-Erfassungen entstehen in Brevo, die Heads arbeiten nur mit Zahlen. Nichts wird gelöscht — Umschalten zurück geht jederzeit.', ja: 'Brevo führt das CRM' }
      : { titel: 'Zurück zur eigenen Kartei?', text: 'Die Markttraktion rechnet wieder mit der Kartei in MAKE OS. Was in Brevo dazukam, kommt nicht automatisch zurück.', ja: 'Zurückschalten' });
    if (!ok) return;
    // Nur der Schalter — ungespeicherte Änderungen an den Zuordnungen bleiben im Entwurf.
    await speichern({ ...l.einstellungen, crmQuelle: an ? 'brevo' : 'make' }, an ? 'Brevo führt jetzt das CRM.' : 'Die eigene Kartei führt wieder.');
  };

  const z = !l ? { text: 'lädt …', farbe: C.inkLeise } : !l.konfiguriert ? { text: 'nicht eingerichtet', farbe: C.inkLeise } : ZUSTAND[l.zustand];
  const aufbau = aw?.aufbau ?? l?.aufbau ?? null;

  return (
    <Karte i={i} id="brevo" akzent={l?.konfiguriert && l.zustand === 'ok' ? KUGEL.smaragd : undefined}>
      <Ueberschrift farbe={KUGEL.smaragd} rechts={<Chip farbe={z.farbe}>{z.text}</Chip>}>Brevo</Ueberschrift>
      <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.6, marginBottom: 12 }}>
        CRM und Marketing in Brevo — MAKE OS holt einmal je Stunde nur Summen je Tag (keine Personen, keine Namen) und zeigt sie als Kennzahlen der Markttraktion.
      </div>
      {ladeFehler && (
        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
          <Hinweis art="kritisch" titel="Brevo-Zustand nicht lesbar" rolle="status">{ladeFehler}</Hinweis>
          <div><Knopf onClick={laden}>Neu laden</Knopf></div>
        </div>
      )}
      {l && !l.konfiguriert && (
        betreiber
          ? <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.6 }}>
              Auf dem Server <code style={{ fontFamily: SCHRIFT.mono }}>deploy/brevo-verbinden.sh</code> ausführen — es fragt den Lese-Schlüssel verdeckt ab.
              {l.fehlt.length > 0 && <div style={{ fontFamily: SCHRIFT.mono, color: C.inkLeise, marginTop: 6, wordBreak: 'break-word' }}>Auf dem Server fehlt noch: {l.fehlt.join(' · ')}</div>}
            </div>
          : <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.6 }}>{BETREIBER_RICHTET_EIN}</div>
      )}
      {l && l.konfiguriert && (
        <div style={{ display: 'grid', gap: 12 }}>
          {l.zustand === 'abgelehnt' && <Hinweis art="kritisch" titel="Schlüssel erneuern">Brevo lehnt den API-Schlüssel ab. {betreiber ? <>Neuen Schlüssel in Brevo erzeugen und <code style={{ fontFamily: SCHRIFT.mono }}>deploy/brevo-verbinden.sh</code> erneut ausführen.</> : 'Den neuen Schlüssel trägt der Betreiber eurer Instanz ein.'}</Hinweis>}
          {l.zustand !== 'abgelehnt' && l.fehler && <Hinweis art="achtung">{l.fehler}</Hinweis>}
          <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Letzter Abgleich: {zeit(l.letzterErfolg)} · CRM führt: <strong style={{ color: C.ink }}>{l.einstellungen.crmQuelle === 'brevo' ? 'Brevo' : 'MAKE OS (eigene Kartei)'}</strong></div>
          {l.rueckmeldung?.tokenGesetzt && <Rueckmeldungen r={l.rueckmeldung} />}
          {(l.rueckmeldung?.ohneKontakt ?? 0) > 0 && <OhneKontakt />}
          {(l.loeschenOffen ?? 0) > 0 && <Hinweis art="achtung" titel="In Brevo noch zu löschen">{l.loeschenOffen} {l.loeschenOffen === 1 ? 'Person' : 'Personen'} aus einer Löschung (Art. 17) — MAKE OS versucht es im Hintergrund weiter.</Hinweis>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Knopf onClick={abgleichen} aus={laeuft || l.laeuft}>{laeuft || l.laeuft ? 'Gleicht ab …' : 'Jetzt abgleichen'}</Knopf>
            <Knopf leise href={BREVO_LINK} ariaLabel="Brevo in neuem Tab öffnen">In Brevo öffnen</Knopf>
          </div>
        </div>
      )}
      {meldung && <div style={{ marginTop: 10 }}><Hinweis art={meldung.gut ? 'gut' : 'achtung'} rolle="status">{meldung.text}</Hinweis></div>}

      {inhaber && l && e && (
        <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
          {/* 13.11. spät (Kevin): „CRM bleibt in MAKE OS, Brevo nur Versand“ — der Schalter „CRM in Brevo“ bleibt nur als ungenutzte Option auf dem
              Server. Sichtbar ist er nur noch, solange er an steht (zum Ausschalten); einschalten geht über die Oberfläche nicht mehr. */}
          {!l.konfiguriert && l.einstellungen.crmQuelle === 'brevo' && <Hinweis art="achtung" titel="Brevo als Quelle gewählt, aber nicht eingerichtet">Bis der Schlüssel am Server hinterlegt ist, läuft die Markttraktion wie ohne Brevo. Hier ausschalten oder Brevo einrichten.</Hinweis>}
          {l.einstellungen.crmQuelle === 'brevo' && <Schalter karte an={l.einstellungen.crmQuelle === 'brevo'} onChange={v => void umschalten(v)} erklaerung={SCHALTER_ERKLAERUNG}
            beschreibung="Markttraktion als Kennzahlen aus Brevo, Heads nur mit Zahlen. Nichts wird gelöscht.">CRM in Brevo</Schalter>}
          <Klappbar id="brevo-zuordnung" titel="Zuordnungen" offen={offen} umschalten={() => setOffen(o => !o)}>
            <Zuordnungen e={e} setE={setE} aufbau={aufbau} aw={aw} onAuswahl={auswahlLaden} konfiguriert={l.konfiguriert} schreiben={l.schreiben === true} ausgang={l.ausgang} budget={l.schreibBudget}
              nichtGesendet={l.ausgangNichtGesendet} onLage={x => setL(x)}
              onSpeichern={() => void speichern(e)} geaendert={JSON.stringify(e) !== JSON.stringify(l.einstellungen)} onVerwerfen={() => setE(l.einstellungen)} />
          </Klappbar>
        </div>
      )}
      {dialog}
    </Karte>
  );
}

/** Rückmeldungen zu versendeten Mails (13.11.): letzte Rückmeldung + Zähler je Art — nur Zahlen. */
function Rueckmeldungen({ r }: { r: NonNullable<Lage['rueckmeldung']> }) {
  const teile = (['zugestellt', 'geoeffnet', 'geklickt', 'hard', 'soft', 'spam', 'abmeldung'] as const).filter(a => (r.zaehler[a] ?? 0) > 0).map(a => `${r.zaehler[a]} ${RM_ART_TEXT[a]}`);
  return (
    <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.6 }}>
      Mail-Rückmeldungen: {r.letzteAm ? <>letzte {zeit(r.letzteAm)}{r.letzteArt ? ` (${RM_ART_TEXT[r.letzteArt]})` : ''}</> : 'noch keine — Webhook in Brevo einrichten'}
      {teile.length > 0 && <div style={{ color: C.inkLeise }}>{teile.join(' · ')}{r.ohneKontakt ? ` · ${r.ohneKontakt} ohne Kontakt` : ''}{r.wartend ? ` · ${r.wartend} wartend` : ''}</div>}
      {r.abgelehnt > 0 && <div style={{ color: LEUCHT.achtung }}>{r.abgelehnt} Aufrufe mit falschem Token seit dem Start</div>}
    </div>
  );
}

function Zuordnungen({ e, setE, aufbau, aw, onAuswahl, konfiguriert, schreiben, ausgang, budget, nichtGesendet, onLage, onSpeichern, geaendert, onVerwerfen }: {
  e: BrevoEinstellungen; setE: (e: BrevoEinstellungen) => void; aufbau: BrevoAufbau | null; aw: Auswahl | null; onAuswahl: () => Promise<void>;
  konfiguriert: boolean; schreiben: boolean; ausgang?: Lage['ausgang']; budget?: Lage['schreibBudget']; nichtGesendet?: AusgangZeile[]; onLage: (l: Lage) => void;
  onSpeichern: () => void; geaendert: boolean; onVerwerfen: () => void;
}) {
  const pipelines = aufbau?.pipelines ?? [];
  const pipeline = pipelines.find(p => p.id === e.pipelineId);
  const feld = aw?.dealFelder.find(f => f.name === e.herkunftFeld);
  const nutzerIds = Array.from(new Set([...(aufbau?.besitzer ?? []), ...Object.keys(e.nutzer)])).sort();
  const zahlOder = (v: string): number | undefined => { const n = Number(v); return v.trim() && Number.isInteger(n) && n > 0 ? n : undefined; };
  const liste = (label: string, wert: number | undefined, setzen: (n: number | undefined) => void) => (
    <Feldzeile label={label}>
      {aw?.listen.length
        ? <select value={wert ?? ''} onChange={x => setzen(zahlOder(x.target.value))} style={auswahlStil} aria-label={label}>
            <option value="">— keine —</option>
            {aw.listen.map(li => <option key={li.id} value={li.id}>{li.name} (#{li.id})</option>)}
            {wert && !aw.listen.some(li => li.id === wert) && <option value={wert}>#{wert}</option>}
          </select>
        : <input value={wert ?? ''} onChange={x => setzen(zahlOder(x.target.value))} inputMode="numeric" placeholder="Kennung der Liste" style={{ ...eingabe, maxWidth: 220 }} aria-label={label} />}
    </Feldzeile>
  );

  return (
    <div style={{ display: 'grid', gap: 14, fontSize: TYP.bedien, color: C.inkDim }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Knopf leise onClick={onAuswahl} aus={!konfiguriert}>Auswahl aus Brevo laden</Knopf>
        <span style={{ color: C.inkLeise }}>{aw ? (aw.fehler ?? `${aw.listen.length} Listen · ${aw.dealFelder.length} Deal-Felder geladen`) : 'Pipelines und Stufen kommen aus dem letzten Abgleich.'}</span>
      </div>

      <Feldzeile label="Pipeline">
        {pipelines.length
          ? <select value={e.pipelineId ?? ''} onChange={x => setE({ ...e, pipelineId: x.target.value || undefined })} style={auswahlStil} aria-label="Pipeline">
              <option value="">— keine (keine Deal-Kennzahlen) —</option>
              {pipelines.map(p => <option key={p.id} value={p.id}>{p.name || p.id}</option>)}
            </select>
          : <span style={{ color: C.inkLeise }}>Noch keine Pipelines — erst „Jetzt abgleichen“.</span>}
      </Feldzeile>

      {pipeline && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontWeight: 600 }}>Stufen → Kategorie</div>
          {pipeline.stufen.map(s => {
            const z = e.stufen[s.id];
            return (
              <div key={s.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ minWidth: 160, color: C.ink }}>{s.name || s.id}</span>
                <select value={z?.kategorie ?? ''} aria-label={`Kategorie für ${s.name || s.id}`} style={auswahlStil} onChange={x => {
                  const k = x.target.value as StufenKategorie | '';
                  const stufen = { ...e.stufen };
                  if (k) stufen[s.id] = { kategorie: k, ...(z?.quote !== undefined ? { quote: z.quote } : {}) }; else delete stufen[s.id];
                  setE({ ...e, stufen });
                }}>
                  <option value="">— nicht zuordnen —</option>
                  {STUFEN_KATEGORIEN.map(k => <option key={k} value={k}>{KATEGORIE_NAME[k]}</option>)}
                </select>
                {z && <input value={z.quote ?? ''} inputMode="numeric" placeholder={`${QUOTE_VORGABE[z.kategorie]} %`} aria-label={`Abschlussquote für ${s.name || s.id} in Prozent`} style={{ ...eingabe, width: 96 }}
                  onChange={x => { const n = Number(x.target.value); const q = x.target.value.trim() && Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : undefined; setE({ ...e, stufen: { ...e.stufen, [s.id]: { kategorie: z.kategorie, ...(q !== undefined ? { quote: q } : {}) } } }); }} />}
              </div>
            );
          })}
        </div>
      )}

      <Feldzeile label="Herkunft-Feld am Deal">
        {aw?.dealFelder.length
          ? <select value={e.herkunftFeld ?? ''} onChange={x => setE({ ...e, herkunftFeld: x.target.value || undefined })} style={auswahlStil} aria-label="Herkunft-Feld">
              <option value="">— keins (kein Marketing-Anteil) —</option>
              {aw.dealFelder.map(f => <option key={f.name} value={f.name}>{f.label}</option>)}
            </select>
          : <input value={e.herkunftFeld ?? ''} onChange={x => setE({ ...e, herkunftFeld: x.target.value.trim() || undefined })} placeholder="interner Name des Felds" style={{ ...eingabe, maxWidth: 280 }} aria-label="Herkunft-Feld" />}
      </Feldzeile>
      {e.herkunftFeld && (
        <Feldzeile label="Werte, die als Marketing zählen (mit Komma)">
          <input value={e.marketingWerte.join(', ')} onChange={x => setE({ ...e, marketingWerte: x.target.value.split(',').map(w => w.trim()).filter(Boolean) })} style={eingabe} aria-label="Marketing-Werte" />
          {feld?.werte.length ? <span style={{ color: C.inkLeise }}>Mögliche Werte: {feld.werte.join(' · ')}</span> : null}
        </Feldzeile>
      )}

      {(aufbau?.taskTypen.length ?? 0) > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ fontWeight: 600 }}>Aufgaben-Typen, die als Gespräch zählen</div>
          <div style={{ color: C.inkLeise }}>Keiner gewählt = nach dem Namen des Typs (Anruf, Meeting, Lunch).</div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {aufbau!.taskTypen.map(t => (
              <label key={t.id} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', minHeight: 44, color: C.ink, cursor: 'pointer' }}>
                <input type="checkbox" checked={e.gespraechTypen.includes(t.id)} style={{ width: 18, height: 18 }}
                  onChange={x => setE({ ...e, gespraechTypen: x.target.checked ? [...e.gespraechTypen, t.id] : e.gespraechTypen.filter(g => g !== t.id) })} />
                {t.titel || t.id}
              </label>
            ))}
          </div>
        </div>
      )}

      {liste('Newsletter-Liste', e.newsletterListe, n => setE({ ...e, newsletterListe: n }))}
      <Schalter an={e.newsletterVersand === true} onChange={v => setE({ ...e, newsletterVersand: v ? true : undefined })}
        erklaerung={VERSAND_ERKLAERUNG}>
        Newsletter über Brevo versenden
      </Schalter>
      {liste('Liste der Anfragen', e.anfragenListe, n => setE({ ...e, anfragenListe: n }))}

      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ fontWeight: 600 }}>Brevo-Nutzer → Konto</div>
        {!nutzerIds.length && <div style={{ color: C.inkLeise }}>Noch keine Betreuer von Deals gesehen — sie erscheinen nach dem nächsten Abgleich mit Pipeline.</div>}
        {nutzerIds.map(id => (
          <div key={id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <code style={{ fontFamily: SCHRIFT.mono, minWidth: 160, color: C.ink, overflowWrap: 'anywhere' }}>{id}</code>
            {aw?.konten.length
              ? <select value={e.nutzer[id] ?? ''} aria-label={`Konto für Brevo-Nutzer ${id}`} style={auswahlStil} onChange={x => {
                  const nutzer = { ...e.nutzer };
                  if (x.target.value) nutzer[id] = x.target.value; else delete nutzer[id];
                  setE({ ...e, nutzer });
                }}>
                  <option value="">— niemand —</option>
                  {aw.konten.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              : <span style={{ color: C.inkLeise }}>{e.nutzer[id] ?? 'nicht zugeordnet'} — zum Ändern „Auswahl aus Brevo laden“</span>}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gap: 6 }}>
        <div style={{ fontWeight: 600 }}>„Projekt starten“ — Gesellschaft für das Mandat</div>
        <div style={{ color: C.inkLeise }}>Ein Deal in einer Stufe „Gewonnen“ wird zur Karte „Neuer Kunde“ in der Markttraktion. Vorgabe für das Mandat — beim Start änderbar.</div>
        <GesellschaftWahl wert={(e.gesellschaft ?? 'offen') as Gesellschaft} onWahl={g => setE({ ...e, gesellschaft: g === 'offen' ? undefined : g })} />
      </div>

      <Automatik e={e} setE={setE} pipeline={pipeline} liste={liste} schreiben={schreiben} ausgang={ausgang} budget={budget} />
      <Aenderungen e={e} setE={setE} schreiben={schreiben} />
      {nichtGesendet && nichtGesendet.length > 0 && <NichtGesendet zeilen={nichtGesendet} onLage={onLage} />}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf haupt onClick={onSpeichern} aus={!geaendert}>Zuordnungen speichern</Knopf>
        {geaendert && <Knopf leise onClick={onVerwerfen}>Verwerfen</Knopf>}
      </div>
    </div>
  );
}

/** Paket E: Automatik MAKE OS → Brevo — Schalter je Automatik (Vorgabe aus), Attribute, Liste/Herkunft je Formular-Art, Stufe „abgeschlossen“. */
function Automatik({ e, setE, pipeline, liste, schreiben, ausgang, budget }: {
  e: BrevoEinstellungen; setE: (e: BrevoEinstellungen) => void; pipeline?: { id: string; name: string; stufen: { id: string; name: string }[] };
  liste: (label: string, wert: number | undefined, setzen: (n: number | undefined) => void) => ReactNode; schreiben: boolean; ausgang?: Lage['ausgang']; budget?: Lage['schreibBudget'];
}) {
  const formular = (art: FormularArt, teil: { liste?: number; herkunft?: string }) => {
    const alt = e.formulare?.[art] ?? {};
    const neu = { ...alt, ...teil };
    if (neu.liste === undefined) delete neu.liste;
    if (!neu.herkunft) delete neu.herkunft;
    const formulare = { ...(e.formulare ?? {}) };
    if (Object.keys(neu).length) formulare[art] = neu; else delete formulare[art];
    setE({ ...e, formulare: Object.keys(formulare).length ? formulare : undefined });
  };
  const attribut = (k: 'herkunftAttribut' | 'vornameAttribut' | 'nachnameAttribut', label: string, platz: string) => (
    <Feldzeile label={label}>
      <input value={e[k] ?? ''} onChange={x => setE({ ...e, [k]: x.target.value.trim() || undefined })} placeholder={platz} style={{ ...eingabe, maxWidth: 240 }} aria-label={label} />
    </Feldzeile>
  );
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ fontWeight: 600 }}>Automatik MAKE OS → Brevo</div>
      <div style={{ color: C.inkLeise }}>Läuft mit gesetztem Schreib-Schalter auf dem Server — auch wenn MAKE OS das CRM führt (Brevo ist dann nur Versand); „Projekt abgeschlossen am Deal“ braucht „CRM in Brevo“. Gesendet wird im Hintergrund, nie aus dem Formular selbst; Anfragen kommen nie in die Newsletter-Liste — dorthin nur mit Einwilligung und vollem Nachweis. Eingeschränkte, gesperrte und abgemeldete Personen werden nie gesendet.</div>
      {!schreiben && <Hinweis art="info">Auf dem Server ist das Schreiben nach Brevo aus (<code style={{ fontFamily: SCHRIFT.mono }}>BREVO_SCHREIBEN=1</code> fehlt) — die Schalter wirken erst danach.</Hinweis>}
      {ausgang && (ausgang.offen + ausgang.gescheitert + ausgang.gesendet + ausgang.entfallen) > 0 && (
        <div style={{ color: C.inkDim }}>Ausgang: {ausgang.offen} offen · {ausgang.gesendet} gesendet · {ausgang.entfallen} entfallen{ausgang.gescheitert ? <> · <strong style={{ color: LEUCHT.achtung }}>{ausgang.gescheitert} gescheitert</strong></> : null}</div>
      )}
      {schreiben && budget && (
        <div style={{ color: C.inkDim }}>Schreiben an Brevo diese Stunde: {budget.genutzt} von {budget.grenze}{budget.abgewiesen ? <> · <strong style={{ color: LEUCHT.achtung }}>{budget.abgewiesen} zurückgehalten</strong> — geht im nächsten Fenster raus</> : null}</div>
      )}
      {AUTOMATIKEN.map(a => (
        <Schalter key={a} erklaerung={AUTOMATIK_ERKLAERUNG[a]} an={e.automatik?.[a] === true} onChange={v => {
          const an = { ...(e.automatik ?? {}) };
          if (v) an[a] = true; else delete an[a];
          setE({ ...e, automatik: Object.keys(an).length ? an : undefined });
        }}>{AUTOMATIK_NAME[a]}</Schalter>
      ))}
      {attribut('herkunftAttribut', 'Kontakt-Attribut für die Herkunft', 'z. B. HERKUNFT — leer = nicht senden')}
      {attribut('vornameAttribut', 'Kontakt-Attribut für den Vornamen', 'z. B. FIRSTNAME — leer = nicht senden')}
      {attribut('nachnameAttribut', 'Kontakt-Attribut für den Nachnamen', 'z. B. LASTNAME — leer = nicht senden')}
      {FORMULAR_ARTEN.map(art => (
        <div key={art} style={{ display: 'grid', gap: 6 }}>
          {liste(`${FORMULAR_NAME[art]} → Liste${art === 'newsletter' ? '' : ' (leer = Liste der Anfragen)'}`, e.formulare?.[art]?.liste, n => formular(art, { liste: n }))}
          <Feldzeile label={`${FORMULAR_NAME[art]} → Herkunfts-Wert`}>
            <input value={e.formulare?.[art]?.herkunft ?? ''} onChange={x => formular(art, { herkunft: x.target.value })} placeholder={FORMULAR_NAME[art]} style={{ ...eingabe, maxWidth: 280 }} aria-label={`Herkunfts-Wert für ${FORMULAR_NAME[art]}`} />
          </Feldzeile>
        </div>
      ))}
      <Feldzeile label="Stufe „Projekt abgeschlossen“ (nur Deals aus „Projekt starten“)">
        {pipeline?.stufen.length
          ? <select value={e.abgeschlossenStufe ?? ''} onChange={x => setE({ ...e, abgeschlossenStufe: x.target.value || undefined })} style={auswahlStil} aria-label="Stufe für abgeschlossen">
              <option value="">— keine (nur Notiz am Deal) —</option>
              {pipeline.stufen.map(s => <option key={s.id} value={s.id}>{s.name || s.id}</option>)}
            </select>
          : <span style={{ color: C.inkLeise }}>Erst eine Pipeline wählen — ohne Stufe kommt nur die Notiz an den Deal.</span>}
      </Feldzeile>
    </div>
  );
}

/** P5 (14.11.): Erklärung je Brevo-Änderung — nur Text, keine Werte. Kevin: „Jede Änderung in Brevo bedarf der Freigabe.“ */
const AENDERUNG_ERKLAERUNG: Record<BrevoAenderung, readonly { kopf: string; text: string }[]> = {
  gewonnen: [
    { kopf: 'Was es bedeutet', text: 'Wird ein Angebot angenommen oder ein Deal gewonnen — auch durch ein Team-Konto —, setzt MAKE OS am Kontakt in Brevo genau einmal die zwei Attribute unten (Status „gewonnen“ und das Datum). Den Kontakt legt das nicht an.' },
    { kopf: 'Beispiel', text: 'Das Angebot wird angenommen — wenige Minuten später trägt der Kontakt in Brevo „gewonnen“, und eine Automation in Brevo kann darauf reagieren.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre. Einschalten = ab dann direkt.' },
  ],
  sperre: [
    { kopf: 'Was es bedeutet', text: 'Wird in MAKE OS eine Werbesperre gesetzt oder die Verarbeitung eingeschränkt (Art. 18), sperrt MAKE OS die Adressen der Person in Brevo für Mails (Blockliste).' },
    { kopf: 'Beispiel', text: 'Jemand widerspricht der Werbung — die Person bekommt aus Brevo keine Kampagne mehr, auch nicht aus einer Liste, die in Brevo gepflegt wird.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf. Die Löschung nach Art. 17 läuft immer (sie ist Pflicht und hat keinen Schalter).' },
  ],
  leadCheck: [
    { kopf: 'Was es bedeutet', text: 'Schließt jemand einen Check der Website mit Kontaktdaten ab, setzt MAKE OS am Kontakt in Brevo die Felder des Ergebnisses (Stufe, Punkte, Datum, Lead-Bewertung, Interesse, Leadkanal), die Liste der Check-Teilnehmer und das Ereignis „Check abgeschlossen“. Antworten und eigene Texte gehen nie mit.' },
    { kopf: 'Beispiel', text: 'Eine Person füllt den Kurzcheck aus und hinterlässt ihre Adresse — in Brevo kann eine Strecke auf das Ereignis starten und nach Stufe oder Interesse verzweigen.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
  leadTermin: [
    { kopf: 'Was es bedeutet', text: 'Wird ein Termin der Buchungsseite bestätigt oder vom Gast abgesagt, setzt MAKE OS Tag, Art und Status des Termins am Kontakt in Brevo und sendet das passende Ereignis. Das Anliegen aus dem Formular geht nie mit.' },
    { kopf: 'Beispiel', text: 'Ein Erstgespräch wird freigegeben — eine laufende Strecke in Brevo kann mit „Termin schon gebucht“ enden.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
  leadVorlage: [
    { kopf: 'Was es bedeutet', text: 'Fordert jemand eine Vorlage gegen E-Mail an, setzt MAKE OS den Titel der Vorlage, das Thema als Interesse und zählt die Vorlagen am Kontakt in Brevo hoch; dazu das Ereignis „Vorlage angefordert“.' },
    { kopf: 'Beispiel', text: 'Jemand holt sich eine Vorlage — die Strecke in Brevo kennt Titel und Thema, ohne dass die Person ein Thema wählen muss.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
  leadBaustein: [
    { kopf: 'Was es bedeutet', text: 'Wird ein Baustein bestellt oder geliefert, setzt MAKE OS den Titel am Kontakt in Brevo und sendet das Ereignis; nach der Lieferung gilt der Kontakt dort als Kunde. Preis, Rechnung und Anschrift gehen nie mit.' },
    { kopf: 'Beispiel', text: 'Ein Baustein wird freigegeben und geliefert — in Brevo kann eine Strecke für Käufer starten.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
  leadNewsletter: [
    { kopf: 'Was es bedeutet', text: 'Bestätigt jemand die Newsletter-Anmeldung über den Link, setzt MAKE OS die Opt-in-Felder (Datum, Herkunft, bestätigt) am Kontakt in Brevo, die Newsletter-Liste und das Ereignis „Newsletter bestätigt“ — nur mit Einwilligung mit vollem Nachweis.' },
    { kopf: 'Beispiel', text: 'Eine Anmeldung wird bestätigt — die Begrüßungs-Strecke in Brevo kann starten.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
  leadNachricht: [
    { kopf: 'Was es bedeutet', text: 'Kommt eine Nachricht über das Formular der Website, setzt MAKE OS Leadkanal und Anlass am Kontakt in Brevo und sendet das Ereignis „Nachricht eingegangen“. Der Text der Nachricht geht nie mit.' },
    { kopf: 'Beispiel', text: 'Jemand schreibt wegen der Events — in Brevo steht der Anlass, die Nachricht selbst bleibt in MAKE OS.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
  leadSperre: [
    { kopf: 'Was es bedeutet', text: 'Wird in MAKE OS eine Werbesperre gesetzt, setzt MAKE OS am Kontakt in Brevo das Feld „Werbesperre“ und sendet das Ereignis „Werbesperre gesetzt“ — sonst nichts. Die Blockliste selbst steuert der Schalter „Kontakt in Brevo sperren“.' },
    { kopf: 'Beispiel', text: 'Jemand widerspricht der Werbung — laufende Strecken in Brevo können auf das Ereignis hin enden.' },
    { kopf: 'Wenn aus', text: 'Nichts geht an Brevo — es steht nur im Probelauf, was gegangen wäre (siehe „Vorschau je Kanal“). Einschalten = ab dann direkt.' },
  ],
};

/** P5: Änderungen in Brevo — je Funktion ein Schalter (Vorgabe aus), die Attributnamen und der Probelauf „würde an Brevo gehen“. */
function Aenderungen({ e, setE, schreiben }: { e: BrevoEinstellungen; setE: (e: BrevoEinstellungen) => void; schreiben: boolean }) {
  const attribut = (k: 'gewonnenAttribut' | 'gewonnenDatumAttribut', label: string, vorgabe: string) => (
    <Feldzeile label={label}>
      <input value={e[k] ?? ''} onChange={x => setE({ ...e, [k]: x.target.value.trim() || undefined })} placeholder={vorgabe} style={{ ...eingabe, maxWidth: 240 }} aria-label={label} />
    </Feldzeile>
  );
  const schalter = (a: BrevoAenderung) => (
    <Schalter key={a} erklaerung={AENDERUNG_ERKLAERUNG[a]} an={e.aenderungen?.[a] === true} onChange={v => {
      const an = { ...(e.aenderungen ?? {}) };
      if (v) an[a] = true; else delete an[a];
      setE({ ...e, aenderungen: Object.keys(an).length ? an : undefined });
    }}>{AENDERUNG_NAME[a]}</Schalter>
  );
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ fontWeight: 600 }}>Änderungen in Brevo</div>
      <div style={{ color: C.inkLeise }}>Jede Änderung an Kontakten in Brevo braucht eure Freigabe: solange ein Schalter aus ist, steht nur im Probelauf, was gegangen wäre. Die Attributnamen sind eine Annahme — legt die Attribute in Brevo genau so an (Text bzw. Datum) oder tragt eure Namen ein.</div>
      {!schreiben && <Hinweis art="info">Auf dem Server ist das Schreiben nach Brevo aus — auch eingeschaltete Änderungen landen im Probelauf.</Hinweis>}
      {BREVO_AENDERUNGEN.filter(a => !istLeadAenderung(a)).map(schalter)}
      {attribut('gewonnenAttribut', 'Kontakt-Attribut für „gewonnen“', GEWONNEN_ATTRIBUT_VORGABE)}
      {attribut('gewonnenDatumAttribut', 'Kontakt-Attribut für „gewonnen am“', GEWONNEN_DATUM_VORGABE)}
      <div style={{ fontWeight: 600, marginTop: 6 }}>Homepage-Leads an Brevo</div>
      <div style={{ color: C.inkLeise }}>Je Kanal der Websites gehen Kontaktfelder, die Liste und ein Ereignis an Brevo — damit die Mail-Strecken dort laufen können. Freie Texte, einzelne Antworten, Anschrift, Beträge und Notizen gehen nie mit. Jeder Kanal hat seinen Schalter; die Vorschau zeigt vorher genau, was ginge.</div>
      {LEAD_AENDERUNGEN.map(schalter)}
      <LeadDatenVorschau />
      <Probelauf />
    </div>
  );
}

/** P5: „Probelauf ansehen“ — nur Kennungen und Feldnamen (GET ?nur=probelauf, volle Mitglieder); Leeren nur der Inhaber, mit Rückfrage. */
function Probelauf() {
  const [zeilen, setZeilen] = useState<ProbeEintrag[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const { bestaetigen, dialog } = useRueckfrage();
  const laden = async () => {
    setFehler(null);
    const r = await fetch('/api/brevo?nur=probelauf', { cache: 'no-store' }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !j?.ok) { setFehler(j?.fehler ?? 'Probelauf gerade nicht lesbar.'); return; }
    setZeilen(j.eintraege as ProbeEintrag[]);
  };
  const leeren = async () => {
    if (!zeilen?.length || !(await bestaetigen({ titel: `Probelauf leeren (${zeilen.length})?`, text: 'Nur die Liste „würde an Brevo gehen“ wird geleert — an Brevo geht dabei nichts.', ja: 'Leeren' }))) return;
    const r = await fetch('/api/brevo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'probelauf-leeren' }) }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !j?.ok) { setFehler(j?.fehler ?? 'Nicht geleert.'); return; }
    setZeilen([]);
  };
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {dialog}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf leise onClick={laden}>{zeilen ? 'Probelauf neu laden' : 'Probelauf ansehen'}</Knopf>
        {!!zeilen?.length && <Knopf leise onClick={leeren}>Probelauf leeren</Knopf>}
      </div>
      {fehler && <Hinweis art="achtung">{fehler}</Hinweis>}
      {zeilen && !zeilen.length && <div style={{ color: C.inkLeise }}>Nichts im Probelauf — es wäre nichts an Brevo gegangen.</div>}
      {zeilen && zeilen.length > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          {zeilen.slice(0, 50).map(z => (
            <div key={z.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline', color: C.ink }}>
              <Chip farbe={LEUCHT.achtung}>{AENDERUNG_NAME[z.funktion]}</Chip>
              <span style={{ color: C.inkDim }}>{zeit(z.am)}</span>
              <span style={{ color: C.inkLeise }}>{PROBE_GRUND_TEXT[z.grund]}</span>
              <code style={{ fontFamily: SCHRIFT.mono, color: C.inkDim }}>{z.felder.join(', ')}</code>
            </div>
          ))}
          {zeilen.length > 50 && <div style={{ color: C.inkLeise }}>… und {zeilen.length - 50} weitere (ältere).</div>}
        </div>
      )}
    </div>
  );
}

const AUFTRAG_NAME: Record<AuftragArt, string> = { eingang: 'Neue Anfrage', ereignis: 'Ereignis', abschluss: 'Projekt abgeschlossen', liste: 'Newsletter-Liste', loeschen: 'Löschen (Art. 17)', gewonnen: 'Lead gewonnen', sperre: 'Sperre (Werbesperre/Art. 18)', lead: 'Homepage-Lead' };

/** 14.11. (M4): Was nicht nach Brevo ging — Art, Grund (feste Texte, nie eine Adresse), Datum; Gescheitertes per Klick erneut. */
function NichtGesendet({ zeilen, onLage }: { zeilen: AusgangZeile[]; onLage: (l: Lage) => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  const erneut = async (id: string) => {
    setFehler(null);
    const r = await fetch('/api/brevo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'ausgang-erneut', id }) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    if (r?.ok && x?.ok) onLage(x as Lage); else setFehler(x?.fehler ?? 'Das ging gerade nicht — bitte noch einmal.');
  };
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ fontWeight: 600 }}>Nicht nach Brevo gegangen</div>
      {zeilen.map(z => (
        <div key={z.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ color: C.ink }}>{AUFTRAG_NAME[z.art]}</span>
          <Chip farbe={z.status === 'gescheitert' ? LEUCHT.achtung : C.inkLeise}>{z.status === 'gescheitert' ? 'gescheitert' : 'entfallen'}</Chip>
          <span style={{ color: C.inkLeise }}>{z.grund ?? 'ohne Grund'} · {zeit(z.am)}</span>
          {z.status === 'gescheitert' && <Knopf leise onClick={async () => { await erneut(z.id); }}>Erneut versuchen</Knopf>}
        </div>
      ))}
      {fehler && <Hinweis art="achtung" rolle="status">{fehler}</Hinweis>}
    </div>
  );
}

/** 14.11. (N1): Rückmeldungen an Adressen ohne Kontakt — Adresse nur maskiert; Kontakt suchen, anlegen oder ignorieren. */
function OhneKontakt() {
  const [offen, setOffen] = useState(false);
  const [zeilen, setZeilen] = useState<UnzugeordnetZeile[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = async () => {
    const r = await fetch('/api/brevo/unzugeordnet', { cache: 'no-store' }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    if (r?.ok && x?.ok) { setZeilen(x.zeilen as UnzugeordnetZeile[]); setFehler(null); } else setFehler(x?.fehler ?? 'Die Liste ist gerade nicht lesbar.');
  };
  useEffect(() => { if (offen && !zeilen) void laden(); }, [offen, zeilen]);
  const senden = async (body: Record<string, unknown>): Promise<boolean> => {
    setFehler(null);
    const r = await fetch('/api/brevo/unzugeordnet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    if (r?.ok && x?.ok) { await laden(); return true; }
    setFehler(x?.fehler ?? 'Das hat nicht geklappt — nichts geändert.');
    return false;
  };
  return (
    <Klappbar id="brevo-ohne-kontakt" titel="Rückmeldungen ohne Kontakt" offen={offen} umschalten={() => setOffen(o => !o)}>
      <div style={{ display: 'grid', gap: 10, fontSize: TYP.bedien, color: C.inkDim }}>
        <div style={{ color: C.inkLeise }}>Brevo meldet etwas zu einer Adresse, die kein Kontakt trägt. Abmeldungen und Spam-Meldungen stehen schon auf der Sperrliste — hier nur noch die Zuordnung.</div>
        {zeilen === null && !fehler && <span>lädt …</span>}
        {zeilen && zeilen.length === 0 && <span>Nichts offen.</span>}
        {zeilen?.map(z => <OhneKontaktZeile key={z.h} z={z} senden={senden} />)}
        {fehler && <Hinweis art="achtung" rolle="status">{fehler}</Hinweis>}
      </div>
    </Klappbar>
  );
}

function OhneKontaktZeile({ z, senden }: { z: UnzugeordnetZeile; senden: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [modus, setModus] = useState<'nichts' | 'suchen' | 'anlegen'>('nichts');
  const [suche, setSuche] = useState('');
  const [name, setName] = useState({ vorname: '', nachname: '', firma: '' });
  const verweise = useCrmVerweise(modus === 'suchen');
  const treffer = crmSuchen(verweise, suche).filter(t => t.art === 'kontaktId');
  const arten = (Object.entries(z.arten) as [RmArt, number][]).map(([a, n]) => `${n} ${RM_ART_TEXT[a]}`).join(' · ');
  return (
    <div style={{ display: 'grid', gap: 6, paddingBottom: 8, borderBottom: `1px solid ${C.linie}` }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ color: C.ink, fontFamily: SCHRIFT.mono }}>{z.maske}</span>
        <span style={{ color: C.inkLeise }}>{arten} · zuletzt {zeit(z.letztes)}{z.mehrdeutig ? ' · mehrere Kontakte tragen sie' : ''}</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf leise onClick={() => setModus(m => m === 'suchen' ? 'nichts' : 'suchen')}>Kontakt suchen</Knopf>
        <Knopf leise onClick={() => setModus(m => m === 'anlegen' ? 'nichts' : 'anlegen')}>Kontakt anlegen</Knopf>
        <Knopf leise onClick={async () => { await senden({ aktion: 'ignorieren', h: z.h }); }}>Ignorieren</Knopf>
      </div>
      {modus === 'suchen' && (
        <div style={{ display: 'grid', gap: 6 }}>
          <input value={suche} onChange={x => setSuche(x.target.value)} placeholder="Name oder Firma" style={{ ...eingabe, maxWidth: 280 }} aria-label="Kontakt suchen" />
          {treffer.map(t => (
            <div key={t.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ color: C.ink }}>{t.name}</span>{t.unter && <span style={{ color: C.inkLeise }}>{t.unter}</span>}
              <Knopf leise onClick={async () => { await senden({ aktion: 'zuordnen', h: z.h, kontaktId: t.id }); }}>Adresse hier anhängen</Knopf>
            </div>
          ))}
        </div>
      )}
      {modus === 'anlegen' && (
        <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }} onSubmit={ev => { ev.preventDefault(); void senden({ aktion: 'anlegen', h: z.h, ...name }); }}>
          <input value={name.vorname} onChange={x => setName({ ...name, vorname: x.target.value })} placeholder="Vorname" maxLength={80} style={{ ...eingabe, maxWidth: 160 }} aria-label="Vorname" />
          <input value={name.nachname} onChange={x => setName({ ...name, nachname: x.target.value })} placeholder="Nachname" maxLength={80} style={{ ...eingabe, maxWidth: 160 }} aria-label="Nachname" />
          <input value={name.firma} onChange={x => setName({ ...name, firma: x.target.value })} placeholder="Firma" maxLength={80} style={{ ...eingabe, maxWidth: 200 }} aria-label="Firma" />
          <Knopf typ="submit" aus={!name.vorname.trim() && !name.nachname.trim() && !name.firma.trim()}>Anlegen</Knopf>
        </form>
      )}
    </div>
  );
}
