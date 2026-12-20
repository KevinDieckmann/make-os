// ─── Check auf der Website — die Seite (13.12., statische Fassung) ─────────────────────────────────────────────────────────────
// Dieselbe Oberfläche wie /check in der Anwendung (components/check/InnovationsCheck.tsx), aber ohne Server: Katalog und Sätze der
// Figur entstehen hier aus den Daten der Website, die Strecke rechnet statisch/check/lokal.ts im Browser.

import './grund.css';
import { createRoot } from 'react-dom/client';
import { InnovationsCheck } from '@/components/check/InnovationsCheck';
import { vorlageVon, vorlageFuerThema, VORLAGEN, AKTIVE_VORLAGEN, checkPfad } from '@/lib/check/katalog';
import { oeffentlicherKatalog } from '@/lib/check/oeffentlich';
import { begruessung, begruessungStart, gespraechSatz, kontaktSatz, kontaktSatzLang, WAHL_SATZ } from '@/lib/check/manni-texte';
import type { CheckEinstellungen } from '@/lib/check/speicher';
import { lokalerCheck, type LokalEinstellungen } from './lokal';

/** Einstellungen der Seite (check/daten.json › einstellungen) — Inhalte der Website, nichts davon ist geheim. */
interface Einstellungen {
  marke: string;
  claim?: string;
  figur: string;
  gastgeber?: string;
  kopf?: { logo?: string; website?: string; erstgespraech?: string };
  kontakt?: string;
  hinweis: { zeilen: string[]; link: string | null; fassung: string };
  newsletter?: { wortlaut: string; fassung: string; feld: string; liste: string };
  formulare?: LokalEinstellungen['formulare'];
  checkFassung: string;
  angebote?: CheckEinstellungen['angebote'];
}

const QUELLE_OK = /^[a-z0-9_-]{1,40}$/;

export function starten(wurzel: HTMLElement) {
  const E = (globalThis as unknown as { __makeCheckDaten: { einstellungen: Einstellungen } }).__makeCheckDaten.einstellungen;
  const p = new URLSearchParams(location.search);
  const v = vorlageVon(vorlageFuerThema(p.get('thema')));
  if (!v) throw new Error('Vorlage fehlt');
  const k = { marke: E.marke, gastgeber: E.gastgeber || 'uns', name: E.figur };
  const q = p.get('q') ?? '';
  const erst = E.kopf?.erstgespraech;
  const nl = E.newsletter && E.formulare?.newsletter ? E.newsletter : undefined;
  (globalThis as { __makeCheckLeitung?: unknown }).__makeCheckLeitung = lokalerCheck({
    formulare: E.formulare ?? {},
    ...(nl ? { newsletter: { feld: nl.feld, liste: nl.liste, fassung: nl.fassung } } : {}),
    checkFassung: E.checkFassung,
    hinweisFassung: E.hinweis.fassung,
    gespraech: { satz: gespraechSatz(k), ...(erst ? { pfad: erst } : {}) },
    ...(E.angebote ? { angebote: E.angebote } : {}),
  }, location.search);
  const katalog = oeffentlicherKatalog(v);
  document.title = `${katalog.name} · ${E.marke}`;
  createRoot(wurzel).render(
    <InnovationsCheck
      marke={E.marke}
      {...(E.claim ? { claim: E.claim } : {})}
      kopf={E.kopf ?? {}}
      katalog={katalog}
      seite={v.seite}
      weitere={Object.values(VORLAGEN).filter(x => x.id !== v.id && AKTIVE_VORLAGEN.includes(x.id)).map(x => ({ name: x.name, pfad: checkPfad(x.id), text: (x.seite.bereiche ?? []).map(b => b.name).join(' · ') }))}
      zoe={{ begruessung: begruessung(k, v.seite.einleitung), start: begruessungStart(k, v.seite.einleitung), kontakt: kontaktSatz(k, false), kontaktLang: kontaktSatzLang(k, false), wahl: WAHL_SATZ, gespraech: gespraechSatz(k) }}
      hinweis={E.hinweis}
      {...(nl ? { newsletter: { wortlaut: nl.wortlaut, fassung: nl.fassung } } : {})}
      {...(QUELLE_OK.test(q) ? { quelle: q } : {})}
      figur={{ name: E.figur }}
      ohneMail
      begleiter={{ gastgeber: k.gastgeber, kontakt: E.kontakt ?? null }}
    />,
  );
}
