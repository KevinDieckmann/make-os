// Manifest der privaten Instanz (30.11.): Name auf dem Home-Bildschirm = Name der Instanz (`landingName`), Farben „Zuhause“ (Creme).
// Öffentlich wie public/manifest.webmanifest (Middleware-Matcher nimmt es aus) — enthält nur Name, Farben, Symbole; außerhalb von privat 404.
import { NextResponse } from 'next/server';
import { instanzArt } from '@/lib/instanz/art';
import { landingName } from '@/lib/instanz/landing';

export const dynamic = 'force-dynamic';

export function GET() {
  if (instanzArt() !== 'privat') return new NextResponse('Nicht gefunden', { status: 404 });
  const name = landingName();
  return new NextResponse(JSON.stringify({
    name,
    short_name: name.length <= 12 ? name : name.slice(0, 12).trim(),
    description: name,
    start_url: '/os',
    display: 'standalone',
    background_color: '#F5EFE6',
    theme_color: '#F5EFE6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
