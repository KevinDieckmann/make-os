'use client';

// ─── Markttraktion · Social › Startpaket laden (26.10.2026, erweitert 21.11.2026) ──────────────────────────────────────────────────────
// Eine JSON-Datei (`art: make-os-social-startpaket`) mit Kanälen, Formaten und Folgen — z. B. eine ganze Kampagne — in einem Rutsch anlegen.
// Geschrieben wird über DENSELBEN Weg wie jede Eingabe (PATCH /api/social, Einzel-Schritte in Paketen): erst der Kanal, dann seine Formate,
// dann die Folgen mit dem passenden Format.
// Seit 21.11.: Bilder dürfen mit (mehrere Dateien wählen, z. B. den ganzen Paket-Ordner). Eine Folge nennt sie in `bilder` (Dateinamen); sie
// gehen über die Medien-Warteschlange (dieselbe wie „Hochladen“ in Medien, Bereich Business, NICHT fürs Marketing freigegeben — das macht ein
// Mensch in Medien) und stehen danach als `medien` an der Folge. Ein Kanal mit gleichem Namen wird wiederverwendet; Formate und Folgen,
// deren Name/Titel es dort schon gibt, werden übersprungen — ein zweites Laden legt nichts doppelt an.

import { useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Knopf, Hinweis, Feldzeile, feld } from '../../ui';
import { SOCIAL_GRENZEN } from '@/lib/social/typen';
import { geteilteMedienSchlange } from '@/lib/medien/warteschlange';
import type { SocialApi } from './daten';

type Folge = Record<string, unknown> & { titel?: string; formatName?: string; bilder?: string[]; bilderPersonen?: 'ja' | 'nein' };
interface Paket {
  art?: string;
  titel?: string;
  kanaele?: { eintrag: Record<string, unknown> & { name?: string }; formate?: (Record<string, unknown> & { name?: string })[]; folgen?: Folge[] }[];
}

const BILD = /\.(png|jpe?g|webp|heic)$/i;
const MEDIEN_MAX = 20;

export function Startpaket({ api, onFertig }: { api: SocialApi; onFertig?: () => void }) {
  const [paket, setPaket] = useState<Paket | null>(null);
  const [bilder, setBilder] = useState<Map<string, File>>(new Map());
  const [name, setName] = useState('');
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung' | 'kritisch'; text: string } | null>(null);

  const dateien = async (liste: FileList | null) => {
    setMeldung(null); setPaket(null); setBilder(new Map());
    const alle = Array.from(liste ?? []);
    const json = alle.find(f => /\.json$/i.test(f.name));
    if (!json) { if (alle.length) setMeldung({ art: 'kritisch', text: 'Bitte die Paket-Datei (JSON) mit auswählen.' }); return; }
    setName(json.name);
    try {
      const p = JSON.parse(await json.text()) as Paket;
      if (p.art !== 'make-os-social-startpaket' || !Array.isArray(p.kanaele)) { setMeldung({ art: 'kritisch', text: 'Das ist kein Social-Startpaket.' }); return; }
      setPaket(p);
      setBilder(new Map(alle.filter(f => BILD.test(f.name)).map(f => [f.name, f])));
    } catch { setMeldung({ art: 'kritisch', text: 'Die Datei ist kein gültiges JSON.' }); }
  };

  const gebraucht = (p: Paket) => Array.from(new Set((p.kanaele ?? []).flatMap(k => (k.folgen ?? []).flatMap(f => f.bilder ?? []))));
  const fehlend = paket ? gebraucht(paket).filter(n => !bilder.has(n)) : [];

  /** Ein Bild über die Medien-Warteschlange ablegen → Kennung md-<uuid>. Zwischenspeicher je Dateiname: dasselbe Bild nur einmal. */
  const hochgeladen = new Map<string, string>();
  const bildAblegen = async (n: string, personen: 'ja' | 'nein'): Promise<string | null> => {
    const schon = hochgeladen.get(n);
    if (schon) return schon;
    const datei = bilder.get(n);
    if (!datei) return null;
    const { vorbereiten } = await import('@/lib/medien/vorbereiten');
    const v = await vorbereiten(datei, { tonBehalten: false });
    const id = crypto.randomUUID();
    const q = geteilteMedienSchlange();
    await q.ablegen({
      id, ...(q.person ? { person: q.person } : {}), bytes: v.bytes, daten: v.daten, datei: v.datei, patches: v.patches,
      vorschau: { raster: v.vorschau.raster, ...(v.vorschau.ansicht ? { ansicht: v.vorschau.ansicht } : {}), ...(v.vorschau.poster ? { poster: v.vorschau.poster } : {}) },
      anlegen: { typ: v.typ, bytes: v.bytes, bereich: 'business', name: n.replace(/\.[^.]+$/, '').slice(0, 120), ...v.meta, erkennbarePersonen: personen },
      anzeige: { name: n, art: v.art },
    });
    const md = `md-${id}`;
    hochgeladen.set(n, md);
    return md;
  };

  const laden = async () => {
    if (!paket?.kanaele) return;
    const berichte: string[] = [];
    const probleme: string[] = [];
    let bilderZahl = 0;
    try {
      for (const k of paket.kanaele) {
        let lage = api.lage;
        let kanal = lage?.datei.kanaele.find(x => x.name === k.eintrag.name);
        const neuerKanal = !kanal;
        if (!kanal) {
          setLaeuft(`Lege Kanal „${k.eintrag.name}“ an …`);
          // „person: ich“ im Paket = die angemeldete Person (nie ein fester Name im Paket nötig).
          const eintrag = k.eintrag.person === 'ich' ? { ...k.eintrag, person: api.lage?.ich ?? undefined } : k.eintrag;
          lage = await api.schreiben([{ op: 'kanal', eintrag }]);
          kanal = lage?.datei.kanaele.find(x => x.name === k.eintrag.name);
          if (!kanal) { setMeldung({ art: 'kritisch', text: `Kanal „${k.eintrag.name}“ nicht angelegt — abgebrochen.` }); return; }
        }
        const kid = kanal.id;
        const formateNeu = (k.formate ?? []).filter(f => !lage?.datei.formate.some(x => x.kanalId === kid && x.name === f.name));
        if (formateNeu.length) lage = await api.schreiben(formateNeu.map(f => ({ op: 'format', eintrag: { ...f, kanalId: kid } }))) ?? lage;
        const formatId = (n?: string) => (n ? lage?.datei.formate.find(f => f.kanalId === kid && f.name === n)?.id : undefined);
        const folgenNeu = (k.folgen ?? []).filter(f => !lage?.datei.folgen.some(x => x.kanalId === kid && x.titel === f.titel));
        const ops: { op: 'folge'; eintrag: Record<string, unknown> }[] = [];
        for (const [i, roh] of folgenNeu.entries()) {
          const { formatName, bilder: namen, bilderPersonen, ...f } = roh;
          const medien: string[] = [];
          for (const [j, n] of (namen ?? []).slice(0, MEDIEN_MAX).entries()) {
            setLaeuft(`${kanal.name}: Folge ${i + 1} von ${folgenNeu.length} · Bild ${j + 1} von ${Math.min(namen!.length, MEDIEN_MAX)}`);
            try {
              const md = await bildAblegen(n, bilderPersonen === 'ja' ? 'ja' : 'nein');
              if (md) { medien.push(md); bilderZahl++; } else probleme.push(`${n} fehlt`);
            } catch (e) { probleme.push(`${n}: ${e instanceof Error ? e.message : 'nicht lesbar'}`); }
          }
          ops.push({ op: 'folge', eintrag: { ...f, kanalId: kid, formatId: formatId(formatName), ...(medien.length ? { medien } : {}) } });
        }
        for (let i = 0; i < ops.length; i += SOCIAL_GRENZEN.ops) {
          setLaeuft(`${kanal.name}: speichere Folgen …`);
          if (!(await api.schreiben(ops.slice(i, i + SOCIAL_GRENZEN.ops)))) { setMeldung({ art: 'kritisch', text: `Folgen von „${kanal.name}“ ab Nr. ${i + 1} nicht angelegt.` }); return; }
        }
        const uebersprungen = (k.folgen?.length ?? 0) - folgenNeu.length;
        berichte.push(`„${kanal.name}“${neuerKanal ? ' (neu)' : ''}: ${formateNeu.length} Formate, ${ops.length} Folgen${uebersprungen ? `, ${uebersprungen} schon da` : ''}.`);
      }
      if (hochgeladen.size) {
        setLaeuft('Sende Bilder …');
        window.dispatchEvent(new Event('make-medien-neu'));
        void geteilteMedienSchlange().senden().then(() => window.dispatchEvent(new Event('make-medien-neu')));
      }
    } finally { setLaeuft(null); }
    const bildSatz = bilderZahl ? ` ${hochgeladen.size} Bilder gehen jetzt in die Medien (Business) — fürs Posten dort freigeben.` : '';
    setMeldung({ art: probleme.length ? 'achtung' : 'gut', text: berichte.join(' ') + bildSatz + (probleme.length ? ` Nicht geladen: ${probleme.join(' · ')}.` : '') });
    setPaket(null);
    onFertig?.();
  };

  return (
    <Karte>
      <Ueberschrift>Startpaket laden</Ueberschrift>
      <p style={{ color: C.inkLeise, fontSize: TYP.bedien, marginTop: 0 }}>Kanäle, Formate und Folgen aus einer Datei (Startpaket, JSON) — die Bilder dazu einfach mit auswählen. Alles kommt als Entwurf an, nichts wird gepostet; Bilder und Formate geben Sie selbst frei.</p>
      <Feldzeile label="Dateien (JSON + Bilder)"><input type="file" multiple accept=".json,application/json,image/png,image/jpeg,image/webp,image/heic" style={feld} onChange={e => void dateien(e.target.files)} /></Feldzeile>
      {paket?.kanaele && (
        <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          <span style={{ color: C.inkDim, fontSize: TYP.bedien }}>{paket.titel ?? name}: {paket.kanaele.map(k => `${k.eintrag.name} (${k.folgen?.length ?? 0} Folgen)`).join(' · ')} · {bilder.size} Bilder gewählt</span>
          {fehlend.length > 0 && <Hinweis art="achtung">{fehlend.length} Bilder aus dem Paket fehlen in der Auswahl — die Folgen kommen trotzdem an, nur ohne diese Bilder.</Hinweis>}
          <div><Knopf haupt onClick={laden}>{laeuft ?? 'Anlegen'}</Knopf></div>
        </div>
      )}
      {laeuft && !paket && <span style={{ color: C.inkDim, fontSize: TYP.bedien }}>{laeuft}</span>}
      {meldung && <div style={{ marginTop: 12 }}><Hinweis art={meldung.art}>{meldung.text}</Hinweis></div>}
    </Karte>
  );
}
