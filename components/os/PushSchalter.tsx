'use client';

// ─── Einstellungen › Bedienung › Push aufs Handy (18.12., Vision Control als Handy-App) ─────────────────────────────────────────────
// Je Person UND Gerät: der Schalter gilt für dieses Gerät; darunter die anderen eigenen Geräte zum Ausschalten. Hinweise sind immer
// neutral („Eine Freigabe wartet.“) — der Inhalt steht nur in MAKE OS. Ohne Schlüssel der Instanz ist Push aus, und das steht da.

import { useCallback, useEffect, useState } from 'react';
import { Karte, Ueberschrift, Schalter, Knopf, Hinweis, Liste, Zeile } from './ui';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { PUSH_GERAET_LABEL, type AboSicht } from '@/lib/push/regeln';
import { eigenesAbo, pushAusschalten, pushEinschalten, pushGeraetAus, pushKann, pushStatus, pushTesten, type PushKann, type PushStatus } from '@/lib/push/browser';

const text = { fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.5, margin: '8px 0 0' } as const;
const tag = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }); };

const KANN_TEXT: Record<Exclude<PushKann, 'ja'>, string> = {
  'nicht-unterstuetzt': 'Dieser Browser kann keinen Push empfangen.',
  'erst-installieren': 'Am iPhone und iPad geht Push nur in der installierten App: im Browser „Teilen“ › „Zum Home-Bildschirm“, dann die App von dort öffnen und hier einschalten.',
  gesperrt: 'Mitteilungen sind für diese Seite im Browser gesperrt. Erlaube sie in den Einstellungen des Browsers, dann lässt sich Push hier einschalten.',
};

export function PushSchalter({ i }: { i?: number }) {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [kann, setKann] = useState<PushKann>('ja');
  const [an, setAn] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung'; text: string } | null>(null);

  const laden = useCallback(async () => {
    setKann(pushKann());
    const [s, abo] = await Promise.all([pushStatus(), eigenesAbo()]);
    setStatus(s);
    setAn(!!abo && !!s && s.abos.length > 0);
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const umschalten = async (ein: boolean) => {
    if (laeuft || !status) return;
    setLaeuft(true); setMeldung(null);
    const r = ein && status.schluessel ? await pushEinschalten(status.schluessel) : await pushAusschalten();
    setLaeuft(false);
    if (!r.ok) setMeldung({ art: 'achtung', text: r.fehler ?? 'Das hat nicht geklappt.' });
    await laden();
  };
  const testen = async () => {
    setMeldung(null);
    const r = await pushTesten();
    setMeldung(r.ok ? { art: 'gut', text: 'Test gesendet — der Hinweis sollte gleich auf deinen Geräten erscheinen.' } : { art: 'achtung', text: r.fehler ?? 'Der Test kam bei keinem Gerät an.' });
    await laden();
  };
  const geraetAus = async (a: AboSicht) => { await pushGeraetAus(a.id); await laden(); };

  const nichtEingerichtet = status !== null && !status.eingerichtet;
  const gesperrt = nichtEingerichtet || kann !== 'ja' || status === null;
  return (
    <Karte i={i}>
      <Ueberschrift>Push aufs Handy</Ueberschrift>
      <Schalter karte erklaerung="bedienung.push" an={an} aus={gesperrt || laeuft} onChange={v => { void umschalten(v); }}
        beschreibung="Ein kurzer, neutraler Hinweis auf diesem Gerät, wenn eine Freigabe wartet oder ein Bericht bereitliegt — ohne Namen, Zahlen oder Inhalte.">
        Hinweise auf diesem Gerät
      </Schalter>
      {nichtEingerichtet && <Hinweis art="info">Push ist auf dieser Instanz noch nicht eingerichtet — es fehlen die Schlüssel in der Umgebung des Servers. Bis dahin bleibt die Glocke oben rechts der Ort für Hinweise.</Hinweis>}
      {!nichtEingerichtet && kann !== 'ja' && <Hinweis art="info">{KANN_TEXT[kann]}</Hinweis>}
      {meldung && <Hinweis art={meldung.art}>{meldung.text}</Hinweis>}
      {status && status.abos.length > 0 && (
        <>
          <p style={text}>Deine Geräte mit Push:</p>
          <Liste>
            {status.abos.map(a => (
              <Zeile key={a.id} titel={PUSH_GERAET_LABEL[a.geraet]} unter={`eingeschaltet am ${tag(a.angelegt)}`}
                rechts={<Knopf leise onClick={async () => { await geraetAus(a); }} ariaLabel={`Push auf ${PUSH_GERAET_LABEL[a.geraet]} vom ${tag(a.angelegt)} ausschalten`}>Ausschalten</Knopf>} />
            ))}
          </Liste>
          {!nichtEingerichtet && <div style={{ marginTop: 12 }}><Knopf leise onClick={async () => { await testen(); }}>Test-Hinweis senden</Knopf></div>}
        </>
      )}
    </Karte>
  );
}
