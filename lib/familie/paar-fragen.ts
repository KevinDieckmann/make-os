// ─── Paar-Funktionen „Stufe 1“ · Tagesfrage — der Fragenkatalog (27.11., Bericht „Erfolgreiche Paarbeziehungen und Paar-Apps“) ──
// Eine Frage am Tag, 60–90 Sekunden. Die Tiefe steigt (Aron: Selbstöffnung schrittweise): 1 = leicht, 2 = persönlich, 3 = tief.
// Nur Daten — keine Namen, keine Lebensumstände, keine Gesundheit. Eine Instanz kann den Katalog tauschen, ohne Code zu ändern:
// gespeichert wird je Antwort nur die Kennung (`frageId`), unbekannte Kennungen zeigen „Frage aus einem früheren Katalog“.
// Kennungen NIE ändern (Antworten hängen daran) — neue Fragen hinten anhängen.

export interface TagesFrage { id: string; text: string; tiefe: 1 | 2 | 3 }

export const TAGES_FRAGEN: readonly TagesFrage[] = [
  { id: 'tf-01', tiefe: 1, text: 'Was war heute der schönste Moment — auch wenn er klein war?' },
  { id: 'tf-02', tiefe: 1, text: 'Worauf freust du dich in den nächsten sieben Tagen am meisten?' },
  { id: 'tf-03', tiefe: 1, text: 'Welches Essen würdest du diese Woche gern zusammen kochen?' },
  { id: 'tf-04', tiefe: 1, text: 'Was hat dich heute zum Lachen gebracht?' },
  { id: 'tf-05', tiefe: 1, text: 'Wenn du morgen frei hättest: Wie sähe der perfekte Tag aus?' },
  { id: 'tf-06', tiefe: 1, text: 'Welches Lied, welcher Film oder welches Buch beschäftigt dich gerade?' },
  { id: 'tf-07', tiefe: 1, text: 'Was möchtest du einmal mit mir zum ersten Mal ausprobieren?' },
  { id: 'tf-08', tiefe: 1, text: 'Wofür hattest du heute zu wenig Zeit?' },
  { id: 'tf-09', tiefe: 1, text: 'Welcher Ort, an dem wir zusammen waren, fällt dir gerade ein — und warum?' },
  { id: 'tf-10', tiefe: 1, text: 'Was hat dir heute Energie gegeben, was hat sie gekostet?' },
  { id: 'tf-11', tiefe: 1, text: 'Welche Kleinigkeit von mir hat dir diese Woche gutgetan?' },
  { id: 'tf-12', tiefe: 1, text: 'Wenn wir am Wochenende zwei Stunden nur für uns hätten — was machen wir?' },
  { id: 'tf-13', tiefe: 1, text: 'Was hast du heute Neues gelernt oder bemerkt?' },
  { id: 'tf-14', tiefe: 1, text: 'Welche Gewohnheit von uns beiden magst du besonders?' },
  { id: 'tf-15', tiefe: 2, text: 'Was beschäftigt dich gerade, über das wir noch nicht gesprochen haben?' },
  { id: 'tf-16', tiefe: 2, text: 'Wann hast du dich in letzter Zeit von mir richtig gesehen gefühlt?' },
  { id: 'tf-17', tiefe: 2, text: 'Was wünschst du dir von mir in einer anstrengenden Woche?' },
  { id: 'tf-18', tiefe: 2, text: 'Worauf bist du in diesem Jahr bei dir selbst stolz?' },
  { id: 'tf-19', tiefe: 2, text: 'Welcher Traum ist dir in den letzten Monaten wichtiger geworden?' },
  { id: 'tf-20', tiefe: 2, text: 'Was gibt dir das Gefühl, zu Hause zu sein?' },
  { id: 'tf-21', tiefe: 2, text: 'Welche Erinnerung an uns trägst du gern mit dir herum?' },
  { id: 'tf-22', tiefe: 2, text: 'Was macht dir gerade Sorgen, auch wenn es klein wirkt?' },
  { id: 'tf-23', tiefe: 2, text: 'Wann fühlst du dich mir am nächsten?' },
  { id: 'tf-24', tiefe: 2, text: 'Was möchtest du im nächsten Monat für dich allein tun?' },
  { id: 'tf-25', tiefe: 2, text: 'Welche Sache, die ich mache, wirkt auf dich wie „Ich hab an dich gedacht“?' },
  { id: 'tf-26', tiefe: 2, text: 'Was hast du von deinen Eltern übernommen, das du an uns magst?' },
  { id: 'tf-27', tiefe: 2, text: 'Wobei könnte ich dich diese Woche unterstützen, ohne dass du fragen musst?' },
  { id: 'tf-28', tiefe: 2, text: 'Wofür bist du gerade dankbar, das du selten aussprichst?' },
  { id: 'tf-29', tiefe: 3, text: 'Was ist ein Wunsch für unser gemeinsames Leben, den du noch nie ganz ausgesprochen hast?' },
  { id: 'tf-30', tiefe: 3, text: 'Was hast du in einem Streit mit mir einmal gebraucht und nicht bekommen?' },
  { id: 'tf-31', tiefe: 3, text: 'Wie möchtest du, dass wir in zehn Jahren miteinander umgehen?' },
  { id: 'tf-32', tiefe: 3, text: 'Wovor hast du in unserer Beziehung manchmal Angst?' },
  { id: 'tf-33', tiefe: 3, text: 'Was an dir selbst würdest du gern öfter zeigen, wenn du dich ganz sicher fühlst?' },
  { id: 'tf-34', tiefe: 3, text: 'Welche Zeit in unserer Beziehung hat uns am stärksten zusammengeschweißt?' },
  { id: 'tf-35', tiefe: 3, text: 'Was bedeutet Nähe für dich gerade — und hat sich das verändert?' },
  { id: 'tf-36', tiefe: 3, text: 'Was sollten wir uns gegenseitig öfter verzeihen?' },
  { id: 'tf-37', tiefe: 3, text: 'Was möchtest du einmal über mich wissen, hast aber nie gefragt?' },
  { id: 'tf-38', tiefe: 3, text: 'Welche Rolle soll unsere Familie in unserem Leben in fünf Jahren spielen?' },
  { id: 'tf-39', tiefe: 3, text: 'Wann hast du dich zuletzt verletzlich gefühlt — und was hätte dir geholfen?' },
  { id: 'tf-40', tiefe: 3, text: 'Was sollen andere eines Tages über uns als Paar sagen?' },
];

export const frageNachId = (id: string): TagesFrage | undefined => TAGES_FRAGEN.find(f => f.id === id);

/** Reihenfolge mit steigender Tiefe (stabil): alle leichten, dann persönliche, dann tiefe — danach von vorn. */
export const FRAGEN_REIHE: readonly TagesFrage[] = [...TAGES_FRAGEN].sort((a, b) => a.tiefe - b.tiefe || a.id.localeCompare(b.id));
