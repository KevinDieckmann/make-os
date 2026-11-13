'use client';

// ─── Brevo — Verbindungs-Karte unter Einstellungen › Verbindungen (Paket B, 13.11.) ──────────────────────────────────────────────
// Kevin 13.11.: „Alles passiert in Brevo — MAKE OS holt nur die Kennzahlen.“ Die Karte zeigt den Stand des Abgleichs (GET /api/brevo, Haushalt
// des Inhabers), „Jetzt abgleichen“, und — NUR für den Inhaber — die Zuordnungen, ohne die keine Kennzahl rechnet:
//   Pipeline + Stufen → Kategorie (+ Quote) · Herkunft-Feld + Marketing-Werte · Gesprächs-Typen · Newsletter-/Anfragen-Liste ·
//   Brevo-Nutzer → Konto · Schalter „CRM in Brevo“ (Rückfrage; danach `BREVO_GEAENDERT`, Leiste und Seiten fragen neu).
// Die Auswahl (Listen, Deal-Felder, Konten als Speichername + Vorname) holt der Klick „Auswahl aus Brevo laden“ (GET ?nur=auswahl, nur Inhaber).
// Gespeichert wird über POST { aktion: 'einstellungen', einstellungen, stand } — der Server prüft (400/413), Stand → 409. Nie ein Schlüssel.

import { useEffect, useState } from 'react';
import { FARBE as C, SCHRIFT, TYP, KUGEL } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Chip, Knopf, Hinweis, Feldzeile, Schalter, Klappbar, eingabe, auswahl as auswahlStil, LEUCHT, useRueckfrage } from '../ui';
import { useInhaber, useBetreiber } from '../useInhaber';
import { BETREIBER_RICHTET_EIN } from '@/lib/betrieb/betreiber';
import { GesellschaftWahl } from '../crm/GesellschaftWahl';
import type { Gesellschaft } from '@/lib/crm/typen';
import { STUFEN_KATEGORIEN, KATEGORIE_NAME, QUOTE_VORGABE, type BrevoEinstellungen, type StufenKategorie } from '@/lib/brevo/einstellungen';
import type { BrevoAufbau, BrevoZustand } from '@/lib/brevo/abgleich';
import type { BrevoListe, BrevoDealFeld } from '@/lib/brevo/auswahl';
import { BREVO_LINK } from '@/lib/brevo/traktion';
import { BREVO_GEAENDERT } from './useCrmQuelle';

interface Lage {
  konfiguriert: boolean; fehlt: string[]; laeuft: boolean; zustand: BrevoZustand; letzterErfolg: string | null; fehler: string | null;
  pauseBis: number | null; aufbau: BrevoAufbau | null; einstellungen: BrevoEinstellungen; stand: string;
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

export function BrevoKarte({ i = 0 }: { i?: number }) {
  const inhaber = useInhaber() === true;
  const betreiber = useBetreiber() === true;
  const [l, setL] = useState<Lage | null>(null);
  const [e, setE] = useState<BrevoEinstellungen | null>(null);
  const [aw, setAw] = useState<Auswahl | null>(null);
  const [offen, setOffen] = useState(false);
  const [meldung, setMeldung] = useState<{ text: string; gut: boolean } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const { bestaetigen, dialog } = useRueckfrage();

  const laden = async () => {
    const r = await fetch('/api/brevo', { cache: 'no-store' }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) as Lage | null : null;
    if (d) { setL(d); setE(d.einstellungen); }
  };
  useEffect(() => { void laden(); }, []);

  const abgleichen = async () => {
    setLaeuft(true); setMeldung(null);
    const r = await fetch('/api/brevo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'abgleichen' }) }).catch(() => null);
    const x = r ? await r.json().catch(() => null) : null;
    setLaeuft(false);
    if (x?.ok) { setL(x as Lage); setMeldung({ text: x.lauf?.ok === false ? GRUND[x.lauf.grund] ?? 'Abgleich übersprungen.' : 'Abgleich gelaufen.', gut: x.lauf?.ok !== false || x.lauf?.grund === 'frisch' }); }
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
    if (r?.ok && x?.ok) { setL({ ...l, einstellungen: x.einstellungen, stand: x.stand }); setE(x.einstellungen); setMeldung({ text: erfolg, gut: true }); return true; }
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
    if (await speichern({ ...l.einstellungen, crmQuelle: an ? 'brevo' : 'make' }, an ? 'Brevo führt jetzt das CRM.' : 'Die eigene Kartei führt wieder.')) {
      window.dispatchEvent(new Event(BREVO_GEAENDERT));
    }
  };

  const z = !l ? { text: 'lädt …', farbe: C.inkLeise } : !l.konfiguriert ? { text: 'nicht eingerichtet', farbe: C.inkLeise } : ZUSTAND[l.zustand];
  const aufbau = aw?.aufbau ?? l?.aufbau ?? null;

  return (
    <Karte i={i} id="brevo" akzent={l?.konfiguriert && l.zustand === 'ok' ? KUGEL.smaragd : undefined}>
      <Ueberschrift farbe={KUGEL.smaragd} rechts={<Chip farbe={z.farbe}>{z.text}</Chip>}>Brevo</Ueberschrift>
      <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.6, marginBottom: 12 }}>
        CRM und Marketing in Brevo — MAKE OS holt einmal je Stunde nur Summen je Tag (keine Personen, keine Namen) und zeigt sie als Kennzahlen der Markttraktion.
      </div>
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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Knopf onClick={abgleichen} aus={laeuft || l.laeuft}>{laeuft || l.laeuft ? 'Gleicht ab …' : 'Jetzt abgleichen'}</Knopf>
            <Knopf leise href={BREVO_LINK} ariaLabel="Brevo in neuem Tab öffnen">In Brevo öffnen</Knopf>
          </div>
        </div>
      )}
      {meldung && <div style={{ marginTop: 10 }}><Hinweis art={meldung.gut ? 'gut' : 'achtung'} rolle="status">{meldung.text}</Hinweis></div>}

      {inhaber && l && e && (
        <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
          <Schalter karte an={l.einstellungen.crmQuelle === 'brevo'} onChange={v => void umschalten(v)} erklaerung={SCHALTER_ERKLAERUNG}
            beschreibung="Markttraktion als Kennzahlen aus Brevo, Heads nur mit Zahlen. Nichts wird gelöscht.">CRM in Brevo</Schalter>
          <Klappbar id="brevo-zuordnung" titel="Zuordnungen" offen={offen} umschalten={() => setOffen(o => !o)}>
            <Zuordnungen e={e} setE={setE} aufbau={aufbau} aw={aw} onAuswahl={auswahlLaden} konfiguriert={l.konfiguriert}
              onSpeichern={() => void speichern(e)} geaendert={JSON.stringify(e) !== JSON.stringify(l.einstellungen)} onVerwerfen={() => setE(l.einstellungen)} />
          </Klappbar>
        </div>
      )}
      {dialog}
    </Karte>
  );
}

function Zuordnungen({ e, setE, aufbau, aw, onAuswahl, konfiguriert, onSpeichern, geaendert, onVerwerfen }: {
  e: BrevoEinstellungen; setE: (e: BrevoEinstellungen) => void; aufbau: BrevoAufbau | null; aw: Auswahl | null; onAuswahl: () => Promise<void>;
  konfiguriert: boolean; onSpeichern: () => void; geaendert: boolean; onVerwerfen: () => void;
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

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf haupt onClick={onSpeichern} aus={!geaendert}>Zuordnungen speichern</Knopf>
        {geaendert && <Knopf leise onClick={onVerwerfen}>Verwerfen</Knopf>}
      </div>
    </div>
  );
}
