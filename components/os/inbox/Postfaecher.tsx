'use client';

// ─── Inbox 2 — Postfächer verbinden, einstellen, erneuern, trennen + Absender (06.10.2026) ─────────────────────────
// Ablauf „Postfach hinzufügen“: Anbieter wählen → Anleitung (iCloud: App-spezifisches Passwort mit Link zu appleid.apple.com; IONOS:
// Passwort des Postfachs) → Adresse → Passwort → Bereich → „Verbinden“. Der Server meldet sich ZUERST beim Anbieter an; nur wenn das
// klappt, wird gespeichert (sonst eine klare Fehlerkarte, nichts gespeichert). Passwörter gehen nie zurück an den Browser.
// Je Postfach: Bereich, Name, Absendername, Signatur · „Verbindung erneuern“ (Apple macht App-Passwörter bei jedem Passwortwechsel
// ungültig) · „Trennen“ (Rückfrage; löscht die Kopie in MAKE OS, beim Anbieter bleibt alles). Gmail: über die Google-Verbindung (eigener
// Knopf), hier nur der Bereich. WhatsApp (07.10.): die Business-Nummer der Instanz — Zustand hier, Einrichten/Prüfen unter System ›
// Verbindungen; Absender-Entscheidungen gelten auch für Nummern. Business-Sicht (`space=business`, 07.10. abends): der SERVER liefert nur
// Postfächer mit Business-Bereich, nur Business-Bereiche zur Wahl und nur Absender aus diesen Postfächern („Business sieht nie Privat“).
// Teilen (08.10., Lücke 6): „Mit dem Team teilen“ je eigenem IMAP-Postfach mit Business-Bereich (Schalter; der Server prüft Bereich und
// Besitz) — Passwort, Abgleich und Senden bleiben bei dir. „Mit dir geteilt“ zeigt Team-Postfächer anderer (nur ansehen).
// Weitere Postfächer und Kundenpostfächer (09.10., Kevin: „ein zweites Google-Konto … von den Kunden Postfächer“): „+ Postfach“ fragt zuerst
// den Weg — Google Workspace (eigene Firma, OAuth) · Google Workspace eines Kunden (App-Passwort, IMAP) · iCloud · IONOS · anderes IMAP;
// Microsoft 365 steht ehrlich als „geht heute nicht“ da. Bereich = Privat · Gesellschaft · Kunde (aktive Mandate aus dem CRM, `m-<firmaId>`,
// lib/postfach/bereich.ts) — als Label mit Farbe je Postfach. Postfächer ohne Bereich stehen oben mit „jetzt zuordnen“ (auch in der
// Business-Sicht; der Server liefert dafür nur Kennung, Quelle und die maskierte Adresse).

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Knopf, Hinweis, Pillen, Feldzeile, eingabe, auswahl, Leer, Punkt, Schalter, Chip, LEUCHT, useRueckfrage } from '../ui';
import { raumVon } from '@/lib/inbox/teilen';
import { KUGEL } from '@/lib/make-one/design';
import { GmailVerbinden, type GmailMeta } from './GmailVerbinden';
import type { PostfachOeffentlich } from '@/lib/postfach/typen';
import { bereichAnzeige, BEREICH_GRUPPE, type BereichEintrag } from '@/lib/postfach/bereich';
import { holen, senden, vorText, type PostfaecherAntwort } from './daten';

/** Antwort der Postfächer-Route mit den Angaben vom 09.10. (Bereichs-Art, Postfächer ohne Bereich, was nicht geht). */
type Antwort = Omit<PostfaecherAntwort, 'bereiche'> & {
  bereiche: BereichEintrag[];
  /** Eigene Postfächer ohne Bereich (maskiert) und die Bereiche dieser Sicht zum Zuordnen — dieselben Felder wie im Strom der Inbox. */
  unzugeordnet?: { id: string; quelle: string; anzeigename: string; adresse: string; nachrichten?: number }[];
  waehlbar?: BereichEintrag[];
  nichtMoeglich?: { name: string; text: string }[];
};

/** Die Wege unter „+ Postfach“ — `google-eigen` ist die Google-Verbindung der Person (OAuth), alles andere IMAP mit Voreinstellung. */
type Weg = 'google-eigen' | 'google' | 'icloud' | 'ionos' | 'eigen' | 'demo';
const WEG_NAME: Partial<Record<Weg, string>> = { 'google-eigen': 'Google Workspace (eigene Firma)', google: 'Google Workspace eines Kunden (App-Passwort)', eigen: 'Anderes IMAP' };

/** Bereich wählen: Privat · Gesellschaften · Kunden (aktive Mandate) als Gruppen. Nur, was der Server zur Wahl stellt. */
function BereichWahl({ wert, onWahl, bereiche, hoehe = 48 }: { wert: string; onWahl: (b: string) => void; bereiche: BereichEintrag[]; hoehe?: number }) {
  const gruppen = (['privat', 'gesellschaft', 'kunde'] as const).map(art => ({ art, liste: bereiche.filter(b => (b.art ?? 'gesellschaft') === art) })).filter(g => g.liste.length);
  return (
    <select value={wert} onChange={e => onWahl(e.target.value)} required style={{ ...auswahl, minHeight: hoehe, fontSize: 16, width: '100%' }} aria-label="Bereich">
      <option value="">— bitte wählen —</option>
      {gruppen.map(g => (
        <optgroup key={g.art} label={BEREICH_GRUPPE[g.art]}>
          {g.liste.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

/** Label des Bereichs (Farbe aus `bereichAnzeige`, Name vom Server). */
export function BereichLabel({ bereich, name }: { bereich: string | null; name: string }) {
  return <Chip farbe={bereichAnzeige(bereich).farbe}>{name}</Chip>;
}

export const STUFE_FARBE: Record<PostfachOeffentlich['zustand']['stufe'], string> = {
  aktuell: KUGEL.smaragd, verzoegert: LEUCHT.achtung, anmeldung: KUGEL.granat, fehler: LEUCHT.achtung, neu: C.inkLeise, aus: C.inkLeise, vorbereitet: C.inkLeise,
};
export const STUFE_TEXT: Record<PostfachOeffentlich['zustand']['stufe'], string> = {
  aktuell: 'aktuell', verzoegert: 'verzögert', anmeldung: 'Anmeldung abgelehnt', fehler: 'gerade nicht erreichbar', neu: 'wird eingerichtet', aus: 'aus', vorbereitet: 'vorbereitet',
};

function Hinzufuegen({ d, onFertig, gmail, onGeaendert, meldung }: { d: Antwort; onFertig: (t: string) => void; gmail: GmailMeta; onGeaendert: () => void; meldung: (t: string) => void }) {
  const googleEigen = d.google.konfiguriert || d.google.verbunden;
  const wege: { id: Weg; label: string }[] = [
    ...(googleEigen ? [{ id: 'google-eigen' as Weg, label: WEG_NAME['google-eigen'] ?? 'Google Workspace (eigene Firma)' }] : []),
    ...d.anbieter.map(x => ({ id: x.id as Weg, label: WEG_NAME[x.id as Weg] ?? x.name })),
  ];
  const [weg, setWeg] = useState<Weg>(wege[0]?.id ?? 'icloud');
  const anbieter = weg === 'google-eigen' ? 'google' : weg;
  const [adresse, setAdresse] = useState('');
  const [passwort, setPasswort] = useState('');
  const [bereich, setBereich] = useState('');
  const [name, setName] = useState('');
  const [absenderName, setAbsenderName] = useState('');
  // 19.12.: abweichender Anmeldename (eigene Domain in iCloud, eigener Server mit Kontonamen) — leer = wie die Adresse.
  const [anmeldename, setAnmeldename] = useState('');
  const [smtpAnmeldename, setSmtpAnmeldename] = useState('');
  const mitAnmeldename = anbieter === 'icloud' || anbieter === 'eigen';
  const [imap, setImap] = useState({ host: '', port: '993' });
  const [smtp, setSmtp] = useState({ host: '', port: '465', sicherheit: 'ssl' });
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const a = d.anbieter.find(x => x.id === anbieter);
  const kunden = d.bereiche.filter(b => b.art === 'kunde');
  const los = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLaeuft(true); setFehler('');
    const r = await senden('/api/inbox/postfaecher', {
      aktion: 'hinzufuegen', anbieter, adresse, passwort, bereich, ...(name.trim() ? { anzeigename: name.trim() } : {}), ...(absenderName.trim() ? { absenderName: absenderName.trim() } : {}),
      ...(a?.eigeneServer ? { imap: { host: imap.host.trim(), port: Number(imap.port) }, smtp: { host: smtp.host.trim(), port: Number(smtp.port), sicherheit: smtp.sicherheit } } : {}),
      ...(mitAnmeldename && anmeldename.trim() ? { anmeldename: anmeldename.trim() } : {}),
      ...(a?.eigeneServer && smtpAnmeldename.trim() ? { smtpAnmeldename: smtpAnmeldename.trim() } : {}),
    });
    setLaeuft(false);
    if (r.d.ok) { setPasswort(''); onFertig(String(r.d.text ?? 'Verbunden.')); return; }
    setFehler(String(r.d.fehler ?? 'Das Postfach ließ sich nicht verbinden.'));
  };
  return (
    <div style={{ display: 'grid', gap: 12 }} data-inbox="postfach-neu">
      <Ueberschrift>Postfach hinzufügen</Ueberschrift>
      <Pillen liste={wege} aktiv={weg} onWahl={w => { setWeg(w as Weg); setFehler(''); }} />
      {(d.nichtMoeglich ?? []).map(n => <Hinweis key={n.name} art="info" titel={`${n.name}: heute nicht möglich`}>{n.text}</Hinweis>)}
      {weg === 'google-eigen' ? (
        <div style={{ display: 'grid', gap: 10 }} data-inbox="weg-google-eigen">
          <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.55 }}>
            Die Adresse deiner eigenen Firma verbindest du über deine Google-Anmeldung (eine Verbindung je Person, kein Passwort in MAKE OS). Danach unter „Deine Postfächer“ den Bereich wählen.
            {d.google.bereit ? ' Deine Google-Verbindung steht schon — eine WEITERE Adresse verbindest du mit „Google Workspace eines Kunden (App-Passwort)“ und wählst als Bereich die Gesellschaft.' : ''}
          </div>
          <GmailVerbinden meta={gmail} onGeaendert={onGeaendert} meldung={meldung} />
        </div>
      ) : (
        <form onSubmit={los} style={{ display: 'grid', gap: 12 }}>
          {a && (
            <div style={{ display: 'grid', gap: 6, fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.55 }}>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>{a.anleitung.map(t => <li key={t}>{t}</li>)}</ol>
              {a.link && <a href={a.link.url} target="_blank" rel="noopener noreferrer" style={{ color: C.aktiv, minHeight: 32, display: 'inline-flex', alignItems: 'center' }}>{a.link.text} ↗</a>}
            </div>
          )}
          {weg === 'google' && !kunden.length && <Hinweis art="info">Noch kein Kunde mit aktivem Mandat im CRM — ein Kundenpostfach bekommt den Bereich des Kunden. Mandate legst du unter Produkte & Mandate an; bis dahin geht auch eine Gesellschaft.</Hinweis>}
          {fehler && <Hinweis art="kritisch" rolle="alert" titel="Nicht verbunden — nichts gespeichert">{fehler}</Hinweis>}
          <Feldzeile label="E-Mail-Adresse"><input value={adresse} onChange={e => setAdresse(e.target.value)} type="email" inputMode="email" autoComplete="off" required style={eingabe} /></Feldzeile>
          <Feldzeile label={a?.passwortWort ?? 'Passwort'}><input value={passwort} onChange={e => setPasswort(e.target.value)} type="password" autoComplete="new-password" required style={eingabe} /></Feldzeile>
          <Feldzeile label={weg === 'google' ? 'Bereich (beim Kundenpostfach: der Kunde)' : 'Bereich'}><BereichWahl wert={bereich} onWahl={setBereich} bereiche={d.bereiche} /></Feldzeile>
          <Feldzeile label="Name in der Inbox (optional)"><input value={name} onChange={e => setName(e.target.value)} placeholder={weg === 'google' ? 'z. B. Name des Kunden' : 'z. B. Privat · iCloud'} style={eingabe} /></Feldzeile>
          <Feldzeile label="Absendername (optional)"><input value={absenderName} onChange={e => setAbsenderName(e.target.value)} placeholder="So steht dein Name beim Empfänger" style={eingabe} /></Feldzeile>
          {a?.eigeneServer && (
            <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
              <Feldzeile label="IMAP-Server"><input value={imap.host} onChange={e => setImap({ ...imap, host: e.target.value })} placeholder="imap.anbieter.de" style={eingabe} /></Feldzeile>
              <Feldzeile label="Port"><input value={imap.port} onChange={e => setImap({ ...imap, port: e.target.value })} inputMode="numeric" style={eingabe} /></Feldzeile>
              <Feldzeile label="SMTP-Server"><input value={smtp.host} onChange={e => setSmtp({ ...smtp, host: e.target.value })} placeholder="smtp.anbieter.de" style={eingabe} /></Feldzeile>
              <Feldzeile label="Port"><input value={smtp.port} onChange={e => setSmtp({ ...smtp, port: e.target.value, sicherheit: e.target.value === '587' ? 'starttls' : 'ssl' })} inputMode="numeric" style={eingabe} /></Feldzeile>
            </div>
          )}
          {mitAnmeldename && (
            <Feldzeile label={anbieter === 'icloud' ? 'Anmeldename (nur bei eigener Domain: deine iCloud-Adresse)' : 'Anmeldename (nur falls er von der Adresse abweicht)'}>
              <input value={anmeldename} onChange={e => setAnmeldename(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={anbieter === 'icloud' ? '…@icloud.com' : 'leer lassen = die E-Mail-Adresse'} style={eingabe} data-inbox="anmeldename" />
            </Feldzeile>
          )}
          {a?.eigeneServer && (
            <Feldzeile label="Anmeldename für den Postausgang (nur falls anders als beim Posteingang)">
              <input value={smtpAnmeldename} onChange={e => setSmtpAnmeldename(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="leer lassen = wie oben" style={eingabe} data-inbox="smtp-anmeldename" />
            </Feldzeile>
          )}
          {a?.sendeHinweis && <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{a.sendeHinweis}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Knopf haupt typ="submit" aus={laeuft || !adresse || !passwort || !bereich}>{laeuft ? 'prüft die Anmeldung …' : 'Verbinden'}</Knopf>
            <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Gespeichert wird erst, wenn die Anmeldung klappt. Das Passwort liegt verschlüsselt auf dem Server und wird nie angezeigt.</span>
          </div>
        </form>
      )}
    </div>
  );
}

/** Die Bereiche zur Wahl plus der gespeicherte des Postfachs, falls er nicht mehr wählbar ist (z. B. Mandat beendet). */
function mitBisherigem(bereiche: BereichEintrag[], p: PostfachOeffentlich): BereichEintrag[] {
  if (!p.bereich || bereiche.some(b => b.id === p.bereich)) return bereiche;
  const art = bereichAnzeige(p.bereich).art;
  return [...bereiche, { id: p.bereich, name: p.bereichName, art: art === 'ohne' ? 'gesellschaft' : art }];
}

/** Postfächer ohne Bereich — oben, mit „jetzt zuordnen“ (Bereiche der aktuellen Sicht). Nur maskierte Adresse, kein Inhalt. */
function OhneBereich({ liste, bereiche, onGeaendert, meldung }: { liste: NonNullable<Antwort['unzugeordnet']>; bereiche: BereichEintrag[]; onGeaendert: () => void; meldung: (t: string) => void }) {
  const [wahl, setWahl] = useState<Record<string, string>>({});
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const zuordnen = async (id: string) => {
    setLaeuft(true); setFehler('');
    const r = await senden('/api/inbox/postfaecher', { aktion: 'einstellen', id, bereich: wahl[id] });
    setLaeuft(false);
    if (r.d.ok) { meldung('Zugeordnet.'); onGeaendert(); } else setFehler(String(r.d.fehler ?? 'Das ging nicht.'));
  };
  return (
    <Hinweis art="achtung" titel={liste.length === 1 ? '1 Postfach ist noch keinem Bereich zugeordnet — jetzt zuordnen' : `${liste.length} Postfächer sind noch keinem Bereich zugeordnet — jetzt zuordnen`}>
      <div style={{ display: 'grid', gap: 10 }} data-inbox="ohne-bereich">
        <span>Ohne Bereich erscheint es nur unter „Alle“ — nie in Privat, einer Gesellschaft oder bei einem Kunden.</span>
        {fehler && <span role="alert" style={{ color: LEUCHT.kritisch }}>{fehler}</span>}
        {liste.map(p => (
          <div key={p.id} style={{ display: 'grid', gap: 8 }} data-ohne-bereich={p.id}>
            <span style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{p.anzeigename} · {p.quelle === 'gmail' ? 'Gmail' : p.quelle === 'whatsapp' ? 'WhatsApp' : 'IMAP'}{p.adresse ? ` · ${p.adresse}` : ''}{typeof p.nachrichten === 'number' ? ` · ${p.nachrichten} Nachrichten` : ''}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}><BereichWahl wert={wahl[p.id] ?? ''} onWahl={b => setWahl({ ...wahl, [p.id]: b })} bereiche={bereiche} hoehe={44} /></div>
              <Knopf onClick={() => zuordnen(p.id)} aus={laeuft || !wahl[p.id]}>Zuordnen</Knopf>
            </div>
          </div>
        ))}
      </div>
    </Hinweis>
  );
}

function PostfachZeile({ p, bereiche, onGeaendert, meldung }: { p: PostfachOeffentlich; bereiche: BereichEintrag[]; onGeaendert: () => void; meldung: (t: string) => void }) {
  const [auf, setAuf] = useState(p.zustand.stufe === 'anmeldung');
  const [neu, setNeu] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const [f, setF] = useState({ bereich: p.bereich ?? '', anzeigename: p.anzeigename, absenderName: p.absenderName ?? '', signatur: p.signatur ?? '' });
  const { bestaetigen, dialog } = useRueckfrage();
  const post = async (body: Record<string, unknown>) => {
    setLaeuft(true); setFehler('');
    const r = await senden('/api/inbox/postfaecher', { id: p.id, ...body });
    setLaeuft(false);
    if (r.d.ok) { meldung(String(r.d.text ?? 'Gespeichert.')); onGeaendert(); return true; }
    setFehler(String(r.d.fehler ?? 'Das ging nicht.')); return false;
  };
  const z = p.zustand;
  return (
    <div style={{ borderTop: `1px solid ${C.linie}`, paddingTop: 10, display: 'grid', gap: 8 }} data-postfach={p.id}>
      <button type="button" onClick={() => setAuf(x => !x)} aria-expanded={auf} style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'none', border: 'none', padding: 0, minHeight: 48, cursor: 'pointer', color: C.ink, textAlign: 'left', width: '100%' }}>
        <Punkt farbe={STUFE_FARBE[z.stufe]} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontWeight: 600, fontSize: TYP.body, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.anzeigename}</span>
          <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: TYP.bedien, color: C.inkLeise }}><BereichLabel bereich={p.bereich} name={p.bereichName} />{p.quelle === 'gmail' ? 'Gmail' : p.quelle === 'whatsapp' ? 'WhatsApp' : 'IMAP'}{p.geteilt ? ' · mit dem Team geteilt' : ''} · {STUFE_TEXT[z.stufe]}{z.vorMin != null && z.stufe !== 'anmeldung' ? ` · ${vorText(z.vorMin)}` : ''}{z.idle ? ' · sofort (IDLE)' : ''}</span>
        </span>
        <span style={{ color: C.inkLeise }}>{auf ? '▴' : '▾'}</span>
      </button>
      {auf && (
        <div style={{ display: 'grid', gap: 10, paddingBottom: 6 }}>
          {fehler && <Hinweis art="kritisch" rolle="alert">{fehler}</Hinweis>}
          {z.stufe === 'anmeldung' && p.quelle === 'imap' && (
            <form onSubmit={e => { e.preventDefault(); void post({ aktion: 'erneuern', passwort: neu }).then(ok => { if (ok) setNeu(''); }); }} style={{ display: 'grid', gap: 8 }}>
              <Hinweis art="kritisch" titel="Verbindung erneuern">Der Anbieter hat die Anmeldung abgelehnt — meist ein neues Passwort (iCloud: nach einem Wechsel des Apple-Passworts ist jedes App-Passwort ungültig). MAKE OS fragt nicht weiter an, bis ein neues Passwort eingetragen ist.</Hinweis>
              <Feldzeile label="Neues Passwort"><input value={neu} onChange={e => setNeu(e.target.value)} type="password" autoComplete="new-password" style={eingabe} /></Feldzeile>
              <div><Knopf typ="submit" aus={laeuft || !neu}>{laeuft ? 'prüft …' : 'Verbindung erneuern'}</Knopf></div>
            </form>
          )}
          {z.stufe === 'fehler' && z.fehler && <Hinweis art="achtung">{z.fehler}</Hinweis>}
          {p.quelle === 'whatsapp' ? (
            <div style={{ display: 'grid', gap: 8, fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.55 }}>
              <span>Die Business-Nummer gehört der Instanz (Bereich {p.bereichName}) — alle mit Zugang sehen dieselben Gespräche. Antworten nur per Klick; frei schreiben 24 Stunden nach der letzten Nachricht der Person, danach nur mit genehmigter Vorlage.</span>
              <Link href="/os/verbindungen#whatsapp" style={{ color: C.aktiv, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Einrichten und prüfen unter Verbindungen ›</Link>
            </div>
          ) : (
            <>
              <Feldzeile label="Bereich">
                {/* Ein Kunde ohne aktives Mandat steht nicht mehr zur Wahl — der gespeicherte Bereich bleibt trotzdem sichtbar und speicherbar. */}
                <BereichWahl wert={f.bereich} onWahl={b => setF({ ...f, bereich: b })} bereiche={mitBisherigem(bereiche, p)} hoehe={44} />
              </Feldzeile>
              <Feldzeile label="Name in der Inbox"><input value={f.anzeigename} onChange={e => setF({ ...f, anzeigename: e.target.value })} style={eingabe} /></Feldzeile>
              {p.quelle === 'imap' && <Feldzeile label="Absendername"><input value={f.absenderName} onChange={e => setF({ ...f, absenderName: e.target.value })} style={eingabe} /></Feldzeile>}
              <Feldzeile label="Signatur (steht beim Antworten unten im Text)"><textarea value={f.signatur} onChange={e => setF({ ...f, signatur: e.target.value })} rows={3} style={{ ...eingabe, minHeight: 88, resize: 'vertical' }} /></Feldzeile>
              {p.quelle === 'imap' && (
                <Schalter karte erklaerung="postfach.teilen" an={!!p.geteilt} aus={laeuft || (!p.geteilt && raumVon(p.bereich) !== 'business')} onChange={an => void post({ aktion: 'einstellen', geteilt: an })}
                  beschreibung={raumVon(p.bereich) === 'business' ? 'Alle im Haushalt mit Zugang zu diesem Bereich sehen die Gespräche, antworten als dieses Postfach und tragen ein, wer sich kümmert. Dein Passwort, der Abgleich und das Senden bleiben bei dir.' : 'Geht nur mit einem Business-Bereich — private Postfächer bleiben privat.'}>
                  Mit dem Team teilen
                </Schalter>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Knopf onClick={() => post({ aktion: 'einstellen', bereich: f.bereich, anzeigename: f.anzeigename, ...(p.quelle === 'imap' ? { absenderName: f.absenderName } : {}), signatur: f.signatur })} aus={laeuft || !f.bereich}>Speichern</Knopf>
                <Knopf leise onClick={async () => { if (await bestaetigen({ titel: `${p.anzeigename} trennen?`, text: 'Die Kopie in MAKE OS (Nachrichten, Wiedervorlagen, Zuordnungen) wird gelöscht, das Passwort auch. Beim Anbieter bleibt alles, wie es ist.', ja: 'Trennen', gefahr: true })) await post({ aktion: 'trennen' }); }} aus={laeuft}>Trennen</Knopf>
              </div>
            </>
          )}
        </div>
      )}
      {dialog}
    </div>
  );
}

export function Postfaecher({ onGeaendert, meldung, space }: { onGeaendert: () => void; meldung: (t: string) => void; space?: 'privat' | 'business' | null }) {
  const [d, setD] = useState<Antwort | null>(null);
  const [fehler, setFehler] = useState('');
  const [neu, setNeu] = useState(false);
  const laden = useCallback(async () => {
    const r = await holen<Antwort>(`/api/inbox/postfaecher${space ? `?space=${space}` : ''}`);
    if (r.d.ok) { setD(r.d as Antwort); setFehler(''); } else setFehler(String(r.d.fehler ?? 'Die Postfächer ließen sich nicht laden.'));
  }, [space]);
  useEffect(() => { void laden(); }, [laden]);
  const geaendert = () => { void laden(); onGeaendert(); };
  if (fehler) return <Hinweis art="kritisch" rolle="alert" aktion={<Knopf leise onClick={() => void laden()}>Noch einmal</Knopf>}>{fehler}</Hinweis>;
  if (!d) return <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>lädt …</div>;
  const waPostfach = d.postfaecher.find(p => p.quelle === 'whatsapp');
  const gmailMeta: GmailMeta = { konfiguriert: d.google.konfiguriert, verbunden: d.google.verbunden, bereit: d.google.bereit, ...(d.google.konto ? { konto: d.google.konto } : {}), ...(d.google.getrennt ? { getrennt: { grund: 'getrennt' } } : {}) };
  return (
    <div style={{ display: 'grid', gap: 14 }} data-inbox="postfaecher">
      {d.nurBusiness && <Hinweis art="info">Business-Sicht: hier stehen nur Postfächer mit einem Business-Bereich (Gesellschaften und Kunden). Private Postfächer verwaltest du in der Sicht Privat.</Hinweis>}
      {(d.unzugeordnet ?? []).length > 0 && <OhneBereich liste={d.unzugeordnet!} bereiche={d.waehlbar ?? d.bereiche} onGeaendert={geaendert} meldung={meldung} />}
      <Karte i={0}>
        <Ueberschrift rechts={!neu ? <Knopf leise onClick={() => setNeu(true)}>+ Postfach</Knopf> : <Knopf leise onClick={() => setNeu(false)}>Schließen</Knopf>}>Deine Postfächer</Ueberschrift>
        {!d.postfaecher.length && !neu && <Leer>Noch kein Postfach verbunden.</Leer>}
        {d.postfaecher.map(p => <PostfachZeile key={p.id} p={p} bereiche={d.bereiche} onGeaendert={geaendert} meldung={meldung} />)}
        {neu && <div style={{ marginTop: 14 }}><Hinzufuegen d={d} gmail={gmailMeta} onGeaendert={geaendert} meldung={meldung} onFertig={t => { setNeu(false); meldung(t); geaendert(); }} /></div>}
      </Karte>
      {(d.mitDirGeteilt ?? []).length > 0 && (
        <Karte i={1} flach>
          <Ueberschrift rechts={`${d.mitDirGeteilt!.length}`}>Mit dir geteilt</Ueberschrift>
          <div style={{ display: 'grid', gap: 6 }}>
            {d.mitDirGeteilt!.map(p => (
              <div key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }} data-postfach-geteilt={p.id}>
                <Punkt farbe={STUFE_FARBE[p.zustand.stufe]} />
                <span style={{ flex: 1, minWidth: 0, fontSize: TYP.bedien, overflowWrap: 'anywhere' }}><b style={{ fontSize: TYP.body }}>{p.anzeigename}</b><span style={{ color: C.inkLeise }}> · {p.bereichName} · von {p.besitzerName}</span></span>
              </div>
            ))}
            <div style={{ fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5 }}>Team-Postfächer: du siehst die Gespräche, antwortest als dieses Postfach und trägst ein, wer sich kümmert. Einstellen und trennen kann nur, wer es eingerichtet hat.</div>
          </div>
        </Karte>
      )}
      {(d.google.konfiguriert || d.google.verbunden) && !neu && <GmailVerbinden meta={gmailMeta} onGeaendert={geaendert} meldung={meldung} />}
      {!waPostfach && (
        <Karte i={1} flach>
          <Ueberschrift>WhatsApp Business</Ueberschrift>
          <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.55 }}>Eine eigene Business-Nummer über die WhatsApp Cloud API (Meta) — Chats kommen hier als Gespräche an, Antworten innerhalb von 24 Stunden frei, danach nur mit genehmigter Vorlage. Private WhatsApp-Konten lassen sich nicht anbinden. Für dieses Konto ist noch keine Nummer freigegeben.</div>
          <Link href="/os/verbindungen#whatsapp" style={{ color: C.aktiv, fontSize: TYP.bedien, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Anleitung unter Verbindungen ›</Link>
        </Karte>
      )}
      <Karte i={2} flach>
        <Ueberschrift rechts={`${d.absender.length}`}>Absender-Entscheidungen</Ueberschrift>
        {!d.absender.length ? <Leer>Noch keine — neue Absender entscheidest du im Fach „Neue Absender“.</Leer> : (
          <div style={{ display: 'grid', gap: 4 }}>
            {d.absender.slice(0, 50).map(x => (
              <div key={x.adresse} style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44, flexWrap: 'wrap' }}>
                <Punkt farbe={x.status === 'geblockt' ? KUGEL.granat : KUGEL.smaragd} />
                <span style={{ flex: 1, minWidth: 0, fontSize: TYP.bedien, overflowWrap: 'anywhere' }}>{x.adresse.startsWith('+') ? `WhatsApp ${x.adresse}` : x.adresse} · {x.status === 'geblockt' ? 'geblockt' : 'zugelassen'}</span>
                <Knopf leise onClick={async () => { await senden('/api/inbox/postfaecher', { aktion: 'absender', adresse: x.adresse, status: x.status === 'geblockt' ? 'zugelassen' : 'geblockt' }); geaendert(); }}>{x.status === 'geblockt' ? 'Zulassen' : 'Blocken'}</Knopf>
                <Knopf leise onClick={async () => { await senden('/api/inbox/postfaecher', { aktion: 'absender', adresse: x.adresse, status: null }); geaendert(); }}>Vergessen</Knopf>
              </div>
            ))}
          </div>
        )}
      </Karte>
    </div>
  );
}
