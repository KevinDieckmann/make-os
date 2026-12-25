// ─── MAKE OS — Der Standard: gemeinsame Bausteine (03.10.) ───────────────────
// EIN Ort für das, was Netzwerken edel macht (DESIGN_STANDARD.md). Seiten importieren von hier, nicht aus netzwerken/ oder schlank.tsx.
// Was kein Standard-Baustein ist (Ring, Balken, Haken, Punkt, Raster/Spalten), wird aus schlank.tsx unverändert weitergereicht — Importe laufen so über EINE Stelle.

export { Seite, Karte, Ueberschrift, Abschnitt, Titel, Beschriftung, Kennzahl, Zahl, Raster, Liste, Zeile, Eigenschaft, Initialen, Fortschritt, SEITE_BREIT, EineZahl, type EineZahlTrend } from './flaechen';
export { Knopf, Gross, Wahl, Pillen, MehrfachPillen, Chip, Segmente, Reiter, Schalter, Aktionsleiste, HakenZiel, SymbolKnopf, type KnopfProps, type KnopfTon, type ReiterEintrag } from './knoepfe';
export { Hinweis, Leerzustand, Leer, Erfolg, Schritte } from './rueckmeldung';
export { FehlerGrenze } from './fehler-grenze';
// Lage (11.10., „Antwort zuerst“): höchstens fünf Kacheln oben in einer Ansicht — wo wir stehen, was als Nächstes kommt, was hängt.
export { Lage, LAGE_MAX, type LageEintrag } from './lage';
// Erklärung (10.10.): „i“ → Was es bedeutet · Beispiel · Wenn an/aus (Texte als Daten: lib/erklaerungen). `Schalter`, `Zeile`, `Ueberschrift`, `Beschriftung`,
// `Feldzeile`, `Kennzahl` und `Zahl` nehmen `erklaerung`; `Erklaert` legt ein „i“ um jedes andere Bedienelement.
export { Erklaert, ErklaerKnopf, ErklaerPanel, ErklaerZeichen, useErklaerung, type ErklaerungsQuelle } from './erklaerung';
// Klappbar (08.10.): Abschnitt einer Seite zum Auf- und Zuklappen — zugeklappt nicht gerendert, Anker #<id> (Finanzen › Planung).
export { Klappbar } from './klappbar';
export { eingabe, feld, auswahl, Feldzeile } from './felder';
// Ziel-Bezug: `ZielChip`/`useZielBezug` = je Aufgabe (Kern), `ZielBezug` = je Bereich/Seite (Privat: Gesundheit, Familie, Kompass …).
export { ZielChip, useZielBezug } from './ziel';
export { ZielBezug } from './ziel-bezug';
export { useHandy, useBreit, useMedien, HANDY_BIS, SPALTEN_AB } from './medien';
// Fokus-Signatur (04.10., DESIGN_STANDARD.md › Fokus-Signatur): Mini-Strahl über einer echten Reihe, Segmentbalken, Kante, Netz.
export { FadenLinie, Segmentbalken, FokusKante, NetzMotiv, type FadenLinieProps } from './fokus';
// Markenzeichen: der Flow (17.10., DESIGN_STANDARD.md › Markenzeichen: der Flow): der Lichtfaden für jeden Weg — Reise, Fluss, Fläche, als Nächstes mehr.
export { FlowLinie, flowFaedenAus, type FlowLinieProps } from './flow';
// Zeilen-Aktionen (04.10., neu 10.10. — DESIGN_STANDARD.md › Zeilen-Aktionen): „⋯“ in eigener Spalte → Menü; Handy: wischen (je Gerät
// einstellbar, Einstellungen › Bedienung); „Rückgängig“, Rückfrage.
export { ZeileAktionen, RueckgaengigLeiste, useRueckgaengig, Rueckfrage, useRueckfrage, RUECKGAENGIG_MS, RICHTUNG_AB, ZEILE_MEHR_BREITE, type ZeileAktionenProps, type Rueckgaengig, type RueckfrageDaten, type RueckfrageWahl, type Bestaetigung } from './zeile-aktionen';
export { MenueListe, ZeilenMenueFenster, zeilenMenueEintraege, type ZeilenMehr, type ZeilenAuswahl, type MenueEintrag } from './zeilen-menue';
export { useBedienung, bedienungAendern, BedienungAnwenden, ruckeln, kannVibrieren } from './bedienung';
export { Ring, Balken, Punkt, Haken, Spalten, Spalte, aufZwei, useHochzaehlen, LEUCHT, zoneFarbe, scoreZoneFarbe, prioFarbe } from '../schlank';
// Überblick „Für dich“ je Bereich (04.10. abends, DESIGN_STANDARD.md › Überblick): Ist 3 Monate · heute · Prognose aus echten Daten.
export { FlussKarte, useFluss, flussPunkte, flussInInstanz, type FlussKarteProps } from './fluss';
// Daten-Assistenten (09.10., ONBOARDING_PLAN.md › B9 a–c): aus Excel/BWA-CSV einfügen — Zuordnung, Vorschau vom Server, Übernehmen, Rückgängig.
export { EinfuegeTabelle, type EinfuegeTabelleProps, type EinfuegeErgebnis } from './einfuegen';
// Arbeitsfläche (29.10., DESIGN_STANDARD.md › Arbeitsfläche): Listen-/Detail-Seiten — Kopf in einer Zeile, Suche + Filter in einer Zeile, Liste und Detail
// füllen die Höhe und rollen je für sich; „⋯“ für Nebenaktionen, „Filter ▾“ als Popover, Abschnittsköpfe in der Liste.
export { Arbeitsflaeche, MehrMenue, FilterKnopf, FilterGruppe, ListenAbschnitt, useArbeitsflaeche, useBreite, ZWEI_AB } from './arbeitsflaeche';
// Antwort zuerst (18.12., Vision-Stil): EINE große Zahl, höchstens zwei daneben, höchstens drei Handgriffe — Daten rein in lib/make-one/antwort-kopf.ts.
export { AntwortKopf } from './antwort-kopf';
