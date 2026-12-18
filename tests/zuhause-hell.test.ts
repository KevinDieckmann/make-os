// ─── Zuhause hell (28.11.): Seiten der privaten Instanz auf hellem Grund ─────────────────────────────────────────────────────────
// Die private Instanz „Nur für uns“ wechselt vom dunklen Abendlicht auf das helle Thema „Zuhause“. Feste weiße Halbtöne (Linien,
// Hauch-Flächen) laufen in den Seiten, die die private Instanz erreicht, über `hauch()` (lib/make-one/hauch.ts): in voll/business
// liefert es weiterhin Weiß mit Alpha (gleiche Farbe), in privat Tinte mit Alpha.
// Wächter: (a) hauch() in voll/business = rgba(255,255,255,a); (b) in den umgestellten Dateien kein festes `rgba(255,255,255`
// und kein festes Weiß als Textfarbe mehr — Ausnahmen nur mit `hell-ok: <Grund>` in derselben Zeile (z. B. Weiß auf Farbfläche).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import type { InstanzArt } from '@/lib/instanz/art';

const VARS = ['NEXT_PUBLIC_MAKE_OS_INSTANZ', 'MAKE_OS_INSTANZ'] as const;
const vorher = Object.fromEntries(VARS.map(v => [v, process.env[v]]));
afterEach(() => {
  for (const v of VARS) { if (vorher[v] === undefined) delete process.env[v]; else process.env[v] = vorher[v]; }
  vi.resetModules();
});

async function hauchIn(art: InstanzArt | null) {
  vi.resetModules();
  for (const v of VARS) { if (art === null) delete process.env[v]; else process.env[v] = art; }
  return (await import('@/lib/make-one/hauch')).hauch;
}

/** Dateien, deren feste Weiß-Werte auf `hauch()` bzw. Token umgestellt sind (in der privaten Instanz erreichbar). */
const UMGESTELLT: readonly string[] = [
  'components/os/AgentenHirn.tsx',
  'components/os/AgentenView.tsx',
  'components/os/ControllingView.tsx',
  'components/os/Fenster.tsx',
  'components/os/FinanzchefView.tsx',
  'components/os/FinanzplanungView.tsx',
  'components/os/GesundheitView.tsx',
  'components/os/Glocke.tsx',
  'components/os/GrundlageView.tsx',
  'components/os/HoiView.tsx',
  'components/os/JournalView.tsx',
  'components/os/KalenderAufgabenSchalter.tsx',
  'components/os/LiquiditaetView.tsx',
  'components/os/LoopView.tsx',
  'components/os/Mitarbeit.tsx',
  'components/os/OnboardingView.tsx',
  'components/os/PlanerLeiste.tsx',
  'components/os/Rich.tsx',
  'components/os/RitualView.tsx',
  'components/os/RoutinenPlanerView.tsx',
  'components/os/Schnellsuche.tsx',
  'components/os/StapelView.tsx',
  'components/os/SystemView.tsx',
  'components/os/TageslaufView.tsx',
  'components/os/TagesplanView.tsx',
  'components/os/Taktgeber.tsx',
  'components/os/Verlauf.tsx',
  'components/os/Willkommen.tsx',
  'components/os/WissenView.tsx',
  'components/os/Zeitstrahl.tsx',
  'components/os/ManniPanel.tsx',
  'components/os/ZusammenarbeitView.tsx',
  'components/os/aufgaben/AnsichtKalender.tsx',
  'components/os/aufgaben/AnsichtTabelle.tsx',
  'components/os/aufgaben/AufgabeDetail.tsx',
  'components/os/aufgaben/AufgabenRaum.tsx',
  'components/os/aufgaben/BaumAnsicht.tsx',
  'components/os/aufgaben/EigeneFelder.tsx',
  'components/os/aufgaben/Einheit.tsx',
  'components/os/aufgaben/EinzelArchiv.tsx',
  'components/os/aufgaben/NeuAnfangen.tsx',
  'components/os/aufgaben/NeustartArchiv.tsx',
  'components/os/aufgaben/Notiz.tsx',
  'components/os/aufgaben/Papierkorb.tsx',
  'components/os/aufgaben/ProjektDateien.tsx',
  'components/os/aufgaben/ProjektSeite.tsx',
  'components/os/aufgaben/SchnellAnlegen.tsx',
  'components/os/aufgaben/SerienListeEinstellen.tsx',
  'components/os/aufgaben/SpeicherHinweis.tsx',
  'components/os/aufgaben/StatusBoard.tsx',
  'components/os/aufgaben/Ueberblick.tsx',
  'components/os/aufgaben/VerlaufListe.tsx',
  'components/os/aufgaben/VorlagenDialog.tsx',
  'components/os/aufgaben/WiederholungWahl.tsx',
  'components/os/aufgaben/ManniAufgabe.tsx',
  'components/os/austausch/BeitragsVerlauf.tsx',
  'components/os/bauplan/BauplanBoard.tsx',
  'components/os/bauplan/KarteDetail.tsx',
  'components/os/bauplan/Planung.tsx',
  'components/os/bauplan/gemeinsam.tsx',
  'components/os/crm/Wahl.tsx',
  'components/os/crm/ManniFragen.tsx',
  'components/os/crm/angebot/Ansicht.tsx',
  'components/os/crm/angebot/Editor.tsx',
  'components/os/crm/angebot/Liste.tsx',
  'components/os/crm/angebot/Positionen.tsx',
  'components/os/crm/stammdaten/Gesellschaften.tsx',
  'components/os/crm/team.tsx',
  'components/os/crm/teile.tsx',
  'components/os/datenschutz/KiGesundheit.tsx',
  'components/os/finanzplan/Baukasten.tsx',
  'components/os/finanzplan/Blatt.tsx',
  'components/os/finanzplan/Geschaeft.tsx',
  'components/os/finanzplan/Steuern.tsx',
  'components/os/finanzplan/Ueberblick.tsx',
  'components/os/finanzplan/Verpflichtungen.tsx',
  'components/os/finanzplan/ZeileDialog.tsx',
  'components/os/finanzplan/diagramme.tsx',
  'components/os/finanzplan/teile.tsx',
  'components/os/fokus/Prioritaeten.tsx',
  'components/os/fokus/WieWirArbeiten.tsx',
  'components/os/fokus/ZeitSteuerung.tsx',
  'components/os/gesundheit/Erholung.tsx',
  'components/os/haushalt/Buchungen.tsx',
  'components/os/haushalt/Einnahmen.tsx',
  'components/os/haushalt/Fixkosten.tsx',
  'components/os/haushalt/GesamtView.tsx',
  'components/os/haushalt/HaushaltView.tsx',
  'components/os/haushalt/IstSoll.tsx',
  'components/os/haushalt/Pruefliste.tsx',
  'components/os/haushalt/Schulden.tsx',
  'components/os/haushalt/Sparziele.tsx',
  'components/os/haushalt/Stammdaten.tsx',
  'components/os/haushalt/Umzug.tsx',
  'components/os/haushalt/gemeinsam.tsx',
  'components/os/heute/Anstehend.tsx',
  'components/os/kalender/AbgleichStand.tsx',
  'components/os/kalender/AufgabenModus.tsx',
  'components/os/kalender/Auswertung.tsx',
  'components/os/kalender/Buchungsseiten.tsx',
  'components/os/kalender/EinstellungenBelegt.tsx',
  'components/os/kalender/Ganztags.tsx',
  'components/os/kalender/GoogleVerbindung.tsx',
  'components/os/kalender/IcloudVerbindung.tsx',
  'components/os/kalender/Jahr.tsx',
  'components/os/kalender/Kalender.tsx',
  'components/os/kalender/MitPlanen.tsx',
  'components/os/kalender/Monat.tsx',
  'components/os/kalender/NeuerTermin.tsx',
  'components/os/kalender/Planen.tsx',
  'components/os/kalender/Zeitraster.tsx',
  'components/os/kalender/darstellung.tsx',
  'components/os/kalender/verknuepfen.tsx',
  'components/os/kapazitaet/KapazitaetAnsicht.tsx',
  'components/os/kapazitaet/teile.tsx',
  'components/os/kennzahlen/IndexAnsicht.tsx',
  'components/os/konten/KontenKarte.tsx',
  'components/os/konten/KontoauszugEinlesen.tsx',
  'components/os/lichtfaeden/Engstellen.tsx',
  'components/os/lichtfaeden/Faedenband.tsx',
  'components/os/lichtfaeden/Lichtfaeden.tsx',
  'components/os/maki/MakiBegleiter.tsx',
  'components/os/maki/Spiele.tsx',
  'components/os/medien/Einwilligung.tsx',
  'components/os/medien/MedienSeite.tsx',
  'components/os/medien/MediumDetail.tsx',
  'components/os/planung/MeilensteinDetail.tsx',
  'components/os/planung/MeilensteinFenster.tsx',
  'components/os/planung/PfeilRang.tsx',
  'components/os/planung/WochenvorschlagKarte.tsx',
  'components/os/planung/ZielDetail.tsx',
  'components/os/planung/ZieleMeilensteine.tsx',
  'components/os/rechnung/Editor.tsx',
  'components/os/rechnung/RechnungenKarte.tsx',
  'components/os/routinen/RoutineEditor.tsx',
  'components/os/schlank.tsx',
  'components/os/seil/Seil.tsx',
  'components/os/seil/SeilHandy.tsx',
  'components/os/sport/DieseWoche.tsx',
  'components/os/sport/Einstieg.tsx',
  'components/os/sport/ErholungTeil.tsx',
  'components/os/sport/GymTeil.tsx',
  'components/os/sport/HyroxTeil.tsx',
  'components/os/sport/RunningTeil.tsx',
  'components/os/sport/ZielePlan.tsx',
  'components/os/sport/teile.tsx',
  'components/os/steuern/SteuernView.tsx',
  'components/os/ui/einfuegen.tsx',
  'components/os/ui/felder.tsx',
  'components/os/ui/flaechen.tsx',
  'components/os/ui/fluss.tsx',
  'components/os/ui/knoepfe.tsx',
  'components/os/ui/reise/Fluss.tsx',
  'components/os/ui/reise/ReiseBild.tsx',
  'components/os/ui/rueckmeldung.tsx',
  'components/os/unternehmen/schild/Recht.tsx',
  'components/os/wissen/Inbox.tsx',
  'components/os/wissen/Regeln.tsx',
  'components/os/zeit/ZeitJeEinheit.tsx',
  'components/zugang/Anmelden.tsx',
];

describe('Zuhause hell', () => {
  it('hauch(): voll und business weiß mit Alpha, privat Tinte mit Alpha', async () => {
    for (const art of [null, 'voll', 'business'] as const) {
      const hauch = await hauchIn(art);
      for (const a of [0.04, 0.1, 0.055, 1]) expect(hauch(a)).toBe(`rgba(255,255,255,${a})`);
    }
    const hauch = await hauchIn('privat');
    expect(hauch(0.08)).toBe('rgba(43,36,32,0.08)');
  });

  it('umgestellte Dateien: kein festes rgba(255,255,255 und kein festes Weiß als Textfarbe (außer „hell-ok“)', () => {
    const funde: string[] = [];
    for (const f of UMGESTELLT) {
      readFileSync(f, 'utf8').split('\n').forEach((z, i) => {
        if (z.includes('hell-ok')) return;
        if (/rgba\(\s*255\s*,\s*255\s*,\s*255/.test(z)) funde.push(`${f}:${i + 1} rgba(255,255,255`);
        if (/color\s*:\s*['"`](#fff|#ffffff|white)['"`]/i.test(z)) funde.push(`${f}:${i + 1} Weiß als Textfarbe`);
      });
    }
    expect(funde).toEqual([]);
  });

  it('jede umgestellte Datei holt hauch() aus der einen Stelle', () => {
    for (const f of UMGESTELLT) {
      const src = readFileSync(f, 'utf8');
      if (src.includes('hauch(')) expect(src, f).toContain("import { hauch } from '@/lib/make-one/hauch';");
    }
  });
});
