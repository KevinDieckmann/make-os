// ─── Morgen-Briefing über der Welt › Ort einer Meldung (18.12., Vision Control Paket B1) — rein, ohne Modell ─────────────────────────────
// Regelwerk: Länder-, Städte- und Gegendwörter im Titel → ein Ort auf der Erde. Die Städte kommen aus dem Verzeichnis der Welt
// (components/os/welt/orte.ts), dazu hier nur reine Geografie (Länder/Gegenden mit ihrem Mittelpunkt bzw. ihrer Hauptstadt) — nie Personen
// (auch keine Namen von Amtsträgern) oder Firmen. Der erste Treffer nach Stelle im Titel gewinnt (bei gleicher Stelle das längere Wort); ohne Treffer null — der Aufrufer nimmt
// dann den Ort des Kapitels.

import { WELT_ORTE, type Kontinent } from '@/components/os/welt/orte';

export interface MeldungsOrt { id: string; name: string; lat: number; lon: number; kontinent: Kontinent }

const L = (id: string, name: string, lat: number, lon: number, kontinent: Kontinent, woerter: string[]) => ({ ort: { id, name, lat, lon, kontinent }, woerter });

/** Länder und Gegenden (Mittelpunkt bzw. Hauptstadt). Wörter klein, ohne Endungen — gesucht wird am Wortanfang. */
const LAENDER = [
  L('de', 'Deutschland', 51.1, 10.4, 'europa', ['deutschland', 'bundesregierung', 'bundestag', 'bundesrat', 'bundesbank', 'dax', 'ifo']),
  L('at', 'Österreich', 47.6, 14.1, 'europa', ['österreich', 'oesterreich']),
  L('ch', 'Schweiz', 46.8, 8.2, 'europa', ['schweiz']),
  L('fr', 'Frankreich', 46.6, 2.4, 'europa', ['frankreich', 'französisch']),
  L('uk', 'Großbritannien', 52.4, -1.5, 'europa', ['großbritannien', 'grossbritannien', 'britisch', 'briten', 'england', 'vereinigtes königreich']),
  L('it', 'Italien', 42.8, 12.6, 'europa', ['italien']),
  L('es', 'Spanien', 40.2, -3.6, 'europa', ['spanien']),
  L('pl', 'Polen', 52.1, 19.4, 'europa', ['polen', 'polnisch']),
  L('nl', 'Niederlande', 52.2, 5.3, 'europa', ['niederlande', 'niederländisch']),
  L('eu', 'Europäische Union', 50.85, 4.35, 'europa', ['eu-', 'eu ', 'europäische union', 'eu-kommission', 'ezb', 'eurozone', 'europaparlament']),
  L('ua', 'Ukraine', 49.0, 31.4, 'europa', ['ukraine', 'ukrainisch', 'donbass', 'charkiw', 'odessa', 'krim']),
  L('ru', 'Russland', 55.76, 37.62, 'europa', ['russland', 'russisch', 'kreml']),
  L('tr', 'Türkei', 39.0, 35.2, 'asien', ['türkei', 'tuerkei', 'türkisch', 'ankara']),
  L('il', 'Israel', 31.5, 34.9, 'asien', ['israel', 'israelisch', 'jerusalem']),
  L('ps', 'Gaza', 31.4, 34.4, 'asien', ['gaza', 'westjordanland', 'palästin', 'hamas']),
  L('lb', 'Libanon', 33.9, 35.9, 'asien', ['libanon', 'hisbollah', 'beirut']),
  L('sy', 'Syrien', 35.0, 38.5, 'asien', ['syrien', 'syrisch', 'damaskus']),
  L('ir', 'Iran', 35.7, 51.4, 'asien', ['iran', 'iranisch', 'teheran']),
  L('ye', 'Jemen', 15.4, 44.2, 'asien', ['jemen', 'huthi', 'rotes meer']),
  L('sa', 'Saudi-Arabien', 24.7, 46.7, 'asien', ['saudi', 'opec']),
  L('in', 'Indien', 22.0, 79.0, 'asien', ['indien', 'indisch']),
  L('cn', 'China', 35.0, 104.0, 'asien', ['china', 'chinesisch', 'peking']),
  L('tw', 'Taiwan', 23.7, 121.0, 'asien', ['taiwan']),
  L('jp', 'Japan', 36.2, 138.3, 'asien', ['japan', 'japanisch', 'nikkei']),
  L('kr', 'Südkorea', 36.5, 127.9, 'asien', ['südkorea', 'suedkorea', 'koreanisch']),
  L('kp', 'Nordkorea', 40.3, 127.5, 'asien', ['nordkorea', 'pjöngjang']),
  L('af', 'Afghanistan', 33.9, 67.7, 'asien', ['afghanistan', 'taliban']),
  L('us', 'USA', 38.91, -77.04, 'nordamerika', ['usa', 'us-', 'vereinigte staaten', 'amerikanisch', 'weißes haus', 'weisses haus', 'kongress', 'senat', 'fed ', 'us-notenbank', 'wall street', 'dow jones', 'nasdaq', 's&p 500']),
  L('ca', 'Kanada', 56.1, -106.3, 'nordamerika', ['kanada', 'kanadisch']),
  L('mx', 'Mexiko', 23.6, -102.5, 'nordamerika', ['mexiko', 'mexikanisch']),
  L('br', 'Brasilien', -14.2, -51.9, 'suedamerika', ['brasilien', 'brasilianisch']),
  L('ar', 'Argentinien', -38.4, -63.6, 'suedamerika', ['argentinien']),
  L('ve', 'Venezuela', 6.4, -66.6, 'suedamerika', ['venezuela']),
  L('eg', 'Ägypten', 26.8, 30.8, 'afrika', ['ägypten', 'aegypten']),
  L('sd', 'Sudan', 12.9, 30.2, 'afrika', ['sudan']),
  L('za', 'Südafrika', -30.6, 22.9, 'afrika', ['südafrika', 'suedafrika']),
  L('ng', 'Nigeria', 9.1, 8.7, 'afrika', ['nigeria']),
  L('afr', 'Afrika', 3.0, 19.0, 'afrika', ['afrika', 'afrikanisch', 'sahel']),
  L('au', 'Australien', -25.3, 133.8, 'ozeanien', ['australien', 'australisch']),
  L('nz', 'Neuseeland', -40.9, 174.9, 'ozeanien', ['neuseeland']),
];

const VERZEICHNIS: { ort: MeldungsOrt; wort: string }[] = [
  ...WELT_ORTE.map(o => ({ ort: { id: o.id, name: o.name, lat: o.lat, lon: o.lon, kontinent: o.kontinent }, wort: o.name.toLowerCase() })),
  ...LAENDER.flatMap(l => l.woerter.map(w => ({ ort: l.ort, wort: w }))),
];

const BUCHSTABE = /[\p{L}\p{N}]/u;

/** Den Ort einer Meldung aus ihrem Titel bestimmen — Wortanfang muss passen („Irans“ ja, „Tirana“ nein). */
export function ortAusText(text: string): MeldungsOrt | null {
  const t = ` ${String(text ?? '').toLowerCase()} `;
  let best: { stelle: number; laenge: number; ort: MeldungsOrt } | null = null;
  for (const v of VERZEICHNIS) {
    let von = 0;
    while (true) {
      const i = t.indexOf(v.wort, von);
      if (i < 0) break;
      if (!BUCHSTABE.test(t[i - 1] ?? ' ')) {
        if (!best || i < best.stelle || (i === best.stelle && v.wort.length > best.laenge)) best = { stelle: i, laenge: v.wort.length, ort: v.ort };
        break;
      }
      von = i + 1;
    }
  }
  return best?.ort ?? null;
}

/** Ein Ort aus dem Verzeichnis der Städte über seine Kennung. */
export function stadtOrt(id: string): MeldungsOrt | null {
  const o = WELT_ORTE.find(x => x.id === id);
  return o ? { id: o.id, name: o.name, lat: o.lat, lon: o.lon, kontinent: o.kontinent } : null;
}
