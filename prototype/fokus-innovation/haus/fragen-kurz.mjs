// Fragen tippen (N2): macht aus den vorhandenen Fragen und Antworten einer Website die Datei js/nexo-fragen.json (Kurzantwort = die ersten ein bis zwei Sätze der
// vorhandenen Antwort, nichts Neues). Preise stehen nie in den Texten der Figur: Sätze mit Euro-Beträgen fallen weg (die ganze Antwort steht auf der Seite, der Verweis führt hin).
// Dieselbe Funktion steht (als Kopie) in den Bauskripten von makestudios.de (seo.mjs) und makerevenue.de (bauen.mjs).
const GESCHUETZT = '․';
const PREIS = /€|\bEuro\b|\bab\s+\d/;
export function kurzAntwort(text, max = 300) {
  const t = String(text).replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#8239;| | /g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&shy;|­/g, '').replace(/\s+/g, ' ').trim();
  const geschuetzt = t.replace(/\b([zdusvoi])\. ?([A-Za-z])\./g, `$1${GESCHUETZT}$2${GESCHUETZT}`).replace(/\b(ca|bzw|inkl|ggf|Nr|Min|Std|evtl|usw|etc|vgl|max|mind|rd|Mio|Mrd)\./g, `$1${GESCHUETZT}`);
  const saetze = geschuetzt.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„"(\d])/).map((x) => x.split(GESCHUETZT).join('.').trim()).filter(Boolean).filter((s) => !PREIS.test(s));
  if (!saetze.length) return '';
  const zwei = saetze.slice(0, 2).join(' ');
  return zwei.length <= max ? zwei : saetze[0];
}
export function fragenDatei(liste, quelle) {
  const gesehen = new Set(), fragen = [];
  for (const x of liste) { const frage = String(x.frage).replace(/\s+/g, ' ').trim(); if (!frage || gesehen.has(frage)) continue; gesehen.add(frage); fragen.push({ frage, antwort: kurzAntwort(x.antwort), href: x.href }); }
  return `${JSON.stringify({ hinweis: `Von ${quelle} erzeugt, nicht von Hand ändern. Kurzantworten aus den vorhandenen Fragen der Website; die Figur lädt die Datei erst beim ersten Öffnen des Eingabefelds.`, fragen }, null, 1)}\n`;
}
