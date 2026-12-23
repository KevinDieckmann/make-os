// Lichtstrom in Vision Control (23.12.): rein, ohne Browser — die Hülle misst, diese Regel entscheidet.

/** Rein (23.12.): ob der Lichtstrom zwischen Start und Ziel ruhig und lesbar läuft — sonst lieber keiner. */
export function lichtstromSinnvoll(p: { x1: number; y1: number; x2: number; y2: number; breite: number; hoehe: number }): boolean {
  const imBild = (x: number, y: number) => x >= 0 && x <= p.breite && y >= 0 && y <= p.hoehe;
  if (!imBild(p.x1, p.y1) || !imBild(p.x2, p.y2)) return false;
  if (p.x2 <= p.x1 + 24) return false;
  const dy = Math.abs(p.y2 - p.y1), dx = p.x2 - p.x1;
  return !(dy > p.hoehe / 3 && dy > dx);
}
