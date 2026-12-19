// ─── Spracherkennung auf dem eigenen Server (30.11. für „Reden“, seit 14.12. neutral — auch für Manni) ─────────────────────────────────────
// Ton verlässt den Server nie: ffmpeg + whisper.cpp laufen HIER (lib/social/werkstatt/werkzeuge.ts), je Stück ein eigener Arbeitsordner (0700),
// der danach IMMER gelöscht wird — der Ton liegt nur Sekunden im Temp-Ordner, nie im Datenordner, nie in einer Sicherung. Was mit dem Text
// geschieht, entscheidet der Aufrufer (Reden: Abschrift auf Zeit; Manni: nur die Antwort, nichts gespeichert).
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ausfuehren, ffmpegPfad, imArbeitsordner, werkstattThreads, werkzeugStand, whisperModell, whisperPfad } from '@/lib/social/werkstatt/werkzeuge';

/** Ist Zuhören auf dieser Instanz möglich (ffmpeg, whisper.cpp und Modell da)? */
export async function zuhoerenMoeglich(): Promise<boolean> {
  const w = await werkzeugStand();
  return w.ffmpeg && w.whisper;
}

/**
 * Ist das ein Ton-Format, das Browser aufnehmen (WebM/Matroska, Ogg, MP4/M4A, WAV, MP3)? Rein, an den ersten Bytes erkannt. Sicherheitsprüfung
 * 19.12. (N1): ffmpeg erkennt das Format sonst selbst — eine Wiedergabeliste (HLS/Text) könnte dann andere Dateien öffnen. Alles andere geht
 * gar nicht erst an ffmpeg.
 */
export function tonArtErkannt(ton: Uint8Array): boolean {
  if (ton.byteLength < 12) return false;
  const b = (i: number) => ton[i];
  const ascii = (von: number, text: string) => [...text].every((c, i) => b(von + i) === c.charCodeAt(0));
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return true; // WebM / Matroska
  if (ascii(0, 'OggS')) return true;
  if (ascii(4, 'ftyp')) return true; // MP4 / M4A (Safari)
  if (ascii(0, 'RIFF') && ascii(8, 'WAVE')) return true;
  if (ascii(0, 'ID3') || (b(0) === 0xff && (b(1) & 0xe0) === 0xe0)) return true; // MP3
  return false;
}

/** Ein Stück Ton → Text. Der Ton liegt nur im Arbeitsordner, der danach gelöscht wird. */
export async function tonAbschreiben(ton: Uint8Array): Promise<{ ok: true; text: string } | { ok: false; fehler: string }> {
  if (!tonArtErkannt(ton)) return { ok: false, fehler: 'Der Ton ließ sich nicht lesen.' };
  return imArbeitsordner(async ordner => {
    const ein = path.join(ordner, 'ton.bin'), wav = path.join(ordner, 'ton.wav'), aus = path.join(ordner, 'text');
    await fs.writeFile(ein, ton, { mode: 0o600 });
    // nur lokale Dateien (keine Netz-Protokolle, keine eingebetteten Verweise auf andere Quellen)
    const x = await ausfuehren(ffmpegPfad(), ['-hide_banner', '-loglevel', 'error', '-y', '-protocol_whitelist', 'file', '-i', ein, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], { zeitMs: 60_000, ordner });
    await fs.rm(ein, { force: true });
    if (!x.ok) return { ok: false as const, fehler: 'Der Ton ließ sich nicht lesen.' };
    const y = await ausfuehren(whisperPfad(), ['-m', whisperModell(), '-f', wav, '-l', 'de', '-otxt', '-of', aus, '-t', String(werkstattThreads()), '-np'], { zeitMs: 5 * 60_000, ordner });
    await fs.rm(wav, { force: true });
    if (!y.ok) return { ok: false as const, fehler: y.zeitUeber ? 'Die Spracherkennung brauchte zu lange.' : 'Die Spracherkennung brach ab.' };
    const text = (await fs.readFile(`${aus}.txt`, 'utf8').catch(() => '')).replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    return { ok: true as const, text };
  });
}
