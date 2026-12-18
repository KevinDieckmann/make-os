'use client';

// ─── Wer gehört zu welchem Haushalt? (Konto-Seite, nur Inhaber) ─────────────
// Private Finanzen sieht nur, wer einem Haushalt zugeordnet ist — dem Haushalt der Inhaber (kommt vom Server, nie ein Name im Code;
// 09.10.). Alle anderen: kein Haushalt — auch keine Summen. Solange es mehrere Inhaber gibt, bleibt ihr Haushalt (Server 409).
// Generalprobe Neustart (09.10. abends): hat der Inhaber noch KEINEN Haushalt (erstes Konto einer neuen Instanz), wird der Name eingetippt —
// vorbelegt mit dem Namen, unter dem schon Bestände liegen (`vorschlaege` vom Server, z. B. nach dem Neustart-Umzug). Vorher setzte
// „Freischalten“ fest „haushalt“, und die übernommenen CRM-/Aufgaben-Dateien und die Sperrliste waren nicht zu finden.

import { useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Liste, Zeile, Knopf, LEUCHT, Feldzeile, feld } from './ui';
import { FREIGABE_MODULE, MODUL_NAME, type Freigabe, type FreigabeGesellschaft, type FreigabeModul } from '@/lib/zugang/freigabe';
import { finanzOrtName } from '@/lib/einheiten';

/** Gesellschaften, die ein Team-Konto sehen darf (feste Kennungen; die Namen kommen aus lib/einheiten.ts). */
const FREI_GESELLSCHAFTEN: readonly FreigabeGesellschaft[] = ['ug', 'kdv', 'kdc'];

/** Ohne Haushalt der Inhaber (Erstkonto noch ohne Zuordnung) ein neutraler Name. */
const ERSATZ = 'haushalt';
interface K { speicher: string; name: string; rolle: string; haushalt: string | null; finanzRecht?: 'business' | null; operativ?: boolean; privatFinanzen?: boolean; freigabe?: Freigabe }

/**
 * Was die Zeile über ein Konto sagt (17.10., Abnahme 3 · B10) — aus der Regel des Servers (`privatFinanzen` = `privatFinanzZugangFuer`), nie aus
 * dem Haushalt allein; ohne die interne Haushaltskennung. Rein (Test tests/abnahme3-rest.test.ts).
 */
export function haushaltZeile(k: K): { unter: string; aktion: 'entziehen' | 'freischalten' | null } {
  if (k.privatFinanzen) return { unter: 'sieht und pflegt die privaten Finanzen', aktion: 'entziehen' };
  if (k.haushalt && k.finanzRecht === 'business' && k.operativ) return { unter: 'operativ — Business ohne Finanzen und Management', aktion: null };
  if (k.haushalt && k.finanzRecht === 'business') return { unter: 'nur Business — sieht die privaten Finanzen nicht', aktion: null };
  return { unter: 'kein Zugang', aktion: 'freischalten' };
}

export function HaushaltZuordnung() {
  const [konten, setKonten] = useState<K[] | null>(null);
  const [standard, setStandard] = useState(ERSATZ);
  // Noch kein Haushalt der Inhaber: der Name wird eingetippt (vorbelegt mit dem ersten Vorschlag des Servers).
  const [offen, setOffen] = useState(false);
  const [vorschlaege, setVorschlaege] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [meldung, setMeldung] = useState('');
  const laden = () => fetch('/api/konto/haushalt').then(r => r.json()).then(d => {
    setKonten(d.ok ? d.konten : null);
    setStandard(d.haushalt ?? ERSATZ);
    setOffen(d.ok && !d.haushalt);
    const v: string[] = Array.isArray(d.vorschlaege) ? d.vorschlaege : [];
    setVorschlaege(v);
    setName(n => n || v[0] || ERSATZ);
  }).catch(() => setKonten(null));
  useEffect(() => { void laden(); }, []);
  if (!konten) return null;
  const nameSauber = name.trim().toLowerCase();
  const nameOk = /^[a-z0-9][a-z0-9-]{0,39}$/.test(nameSauber);
  async function setze(speicher: string, haushalt: string | null) {
    const r = await fetch('/api/konto/haushalt', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ speicher, haushalt }) }).then(x => x.json()).catch(() => ({ ok: false, fehler: 'nicht erreichbar' }));
    setMeldung(r.ok ? (haushalt ? 'Freigeschaltet.' : 'Zugang entzogen.') : r.fehler);
    void laden();
  }
  /** Rolle eines Kontos im Haushalt (05.11.): voll · nur Business · operativ (ohne Firmenfinanzen/Management). Der Server prüft alles. */
  async function rolle(k: K, art: 'voll' | 'business' | 'operativ') {
    const body = { speicher: k.speicher, haushalt: k.haushalt ?? standard, finanzRecht: art === 'voll' ? null : 'business', operativ: art === 'operativ' };
    const r = await fetch('/api/konto/haushalt', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => ({ ok: false, fehler: 'nicht erreichbar' }));
    setMeldung(r.ok ? 'Gespeichert.' : r.fehler);
    void laden();
  }
  /** Team-Freigabe (13.11.): welche Gesellschaften und Module ein operatives Konto sieht — Standard: nichts. Nur der Inhaber; der Server prüft. */
  async function freigeben(k: K, f: Freigabe) {
    const body = { speicher: k.speicher, haushalt: k.haushalt ?? standard, finanzRecht: 'business', operativ: true, freigabe: f };
    const r = await fetch('/api/konto/haushalt', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => ({ ok: false, fehler: 'nicht erreichbar' }));
    setMeldung(r.ok ? 'Freigabe gespeichert.' : r.fehler);
    void laden();
  }
  const umschalten = <T extends string>(liste: readonly T[], x: T): T[] => (liste.includes(x) ? liste.filter(y => y !== x) : [...liste, x]);
  const artVon = (k: K): 'voll' | 'business' | 'operativ' => (k.finanzRecht === 'business' ? (k.operativ ? 'operativ' : 'business') : 'voll');
  return (
    <Karte i={5} akzent={LEUCHT.geld}>
      <Ueberschrift farbe={LEUCHT.geld} erklaerung="konto.haushalt">Haushaltsfinanzen</Ueberschrift>
      <div style={{ fontSize: 13, color: C.inkDim, marginBottom: 6 }}>Wer eure privaten Finanzen unter „Finanzen › Privat“ sieht und pflegt. Alle anderen Konten sehen davon nichts, auch keine Summen.</div>
      {offen && (
        <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
          <Feldzeile label="Name des Haushalts" fehler={name && !nameOk ? 'Nur Kleinbuchstaben, Ziffern und Bindestrich (höchstens 40 Zeichen).' : undefined}>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="z. B. familie-muster" aria-label="Name des Haushalts" autoComplete="off" spellCheck={false} style={feld} />
          </Feldzeile>
          <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.45 }}>
            {vorschlaege.length
              ? <>Hier liegen schon Daten unter {vorschlaege.map((v, i) => <span key={v}>{i ? ', ' : ''}<button type="button" onClick={() => setName(v)} style={{ background: 'none', border: 'none', padding: 0, color: C.ink, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}>„{v}“</button></span>)} — nach einem Neustart genau diesen Namen nehmen (er steht auch im Bericht des Umzugs).</>
              : 'Ein kurzer Name ohne Leerzeichen. Er gilt für alle Konten dieses Haushalts und lässt sich später nicht einfach ändern.'}
          </div>
        </div>
      )}
      <Liste>
        {konten.map(k => { const z = haushaltZeile(k); return (
          <div key={k.speicher}>
          <Zeile titel={k.name} unter={z.unter}
            rechts={z.aktion === 'entziehen' ? <Knopf leise onClick={() => void setze(k.speicher, null)}>Entziehen</Knopf>
              : z.aktion === 'freischalten' ? <Knopf farbe={LEUCHT.geld} aus={offen && !nameOk} onClick={() => void setze(k.speicher, offen ? nameSauber : standard)}>{offen ? `Haushalt „${nameOk ? nameSauber : '…'}“` : 'Freischalten'}</Knopf>
              : undefined} />
          {k.rolle !== 'inhaber' && !offen && (
            <div role="group" aria-label={`Rolle von ${k.name}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '2px 0 8px' }}>
              {([['voll', 'Alles'], ['business', 'Nur Business'], ['operativ', 'Operativ (ohne Finanzen)']] as const).map(([art, text]) => (
                <Knopf key={art} leise={artVon(k) !== art} farbe={artVon(k) === art ? LEUCHT.geld : undefined} onClick={async () => { if (artVon(k) !== art) await rolle(k, art); }}>{text}</Knopf>
              ))}
            </div>
          )}
          {k.operativ && k.finanzRecht === 'business' && !offen && (() => {
            const f: Freigabe = k.freigabe ?? { gesellschaften: [], module: [] };
            return (
              <div style={{ display: 'grid', gap: 6, margin: '0 0 10px' }}>
                <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Freigegeben für {k.name} — alles andere sieht das Konto nicht (auch keine Finanzen, kein CRM, keine Kontakte, kein Kalender, keine Inbox, kein Manni):</div>
                <div role="group" aria-label={`Gesellschaften für ${k.name}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {FREI_GESELLSCHAFTEN.map(g => { const an = f.gesellschaften.includes(g); return (
                    <Knopf key={g} leise={!an} farbe={an ? LEUCHT.business : undefined} onClick={async () => { await freigeben(k, { ...f, gesellschaften: umschalten(f.gesellschaften, g) }); }}>{an ? '✓ ' : ''}{finanzOrtName(g)}</Knopf>
                  ); })}
                </div>
                <div role="group" aria-label={`Bereiche für ${k.name}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {FREIGABE_MODULE.map((m: FreigabeModul) => { const an = f.module.includes(m); return (
                    <Knopf key={m} leise={!an} farbe={an ? LEUCHT.business : undefined} onClick={async () => { await freigeben(k, { ...f, module: umschalten(f.module, m) }); }}>{an ? '✓ ' : ''}{MODUL_NAME[m]}</Knopf>
                  ); })}
                </div>
                <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Aufgaben sieht das Konto nur in Projekten, die ihr auf der Projektseite für es freigebt. Anmelden nur mit zweitem Faktor.</div>
              </div>
            );
          })()}
          </div>
        ); })}
      </Liste>
      {meldung && <div style={{ fontSize: TYP.bedien, color: C.inkDim, marginTop: 8 }}>{meldung}</div>}
    </Karte>
  );
}
