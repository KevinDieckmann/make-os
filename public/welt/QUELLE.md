# Bilder der Erde (Komponente `components/os/welt`)

Alle Bilder stammen von der NASA (Earth Observatory / Visible Earth) und sind gemeinfrei (US-Regierungswerk). Die NASA hat dieses
Produkt weder geprüft noch empfohlen; es tragen keine NASA-Zeichen. Geladen wurden sie von assets.science.nasa.gov; die Fassungen hier
sind daraus verkleinert bzw. aufbereitet.

| Datei | Größe | Quelle |
|---|---|---|
| tag-2k.jpg · tag-4k.jpg · tag-8k.jpg | 2048 × 1024 · 4096 × 2048 · 8192 × 4096 | Blue Marble Next Generation mit Relief und Meerestiefen, April 2004 (`world.topo.bathy.200404.3x21600x10800.jpg`), geladen 18.12.2026, verkleinert mit `sips` |
| nacht-2k.jpg · nacht-4k.jpg · nacht-8k.jpg | wie oben, grau (ein Kanal) | Black Marble 2016, 3 km, Graustufen (`imagerecords/144000/144897/BlackMarble_2016_3km_gray.jpg`, 13500 × 6750), geladen 22.12.2026 — warm getönt wird erst im Shader |
| gelaende-2k.jpg · gelaende-4k.jpg · gelaende-8k.jpg | wie oben | R/G = Neigung nach Ost/Nord (Normalkarte) aus den GEBCO-Höhen der Blue Marble NG (`bmng/topography/gebco_08_rev_elev_21600x10800.jpg`), B = Wasser aus den GEBCO-Tiefen (`bmng/bathymetry/gebco_08_rev_bath_21600x10800.jpg`, Land = 255), geladen 22.12.2026 |
| wolken-2k.jpg | 2048 × 1024, grau | Blue Marble „cloud_combined“ (`content-feature/bluemarble/images/cloud_combined_2048.jpg`), geladen 22.12.2026 — eine höher aufgelöste Fassung mit klarer Lizenz war nicht auffindbar; die feine Struktur rechnet der Shader dazu |

Aufbereitung (Gelände, Nacht, Wolken) reproduzierbar mit `scripts/welt-texturen.mjs --roh <Ordner mit elev.jpg, bath.jpg, bm-gray.jpg, wolken.jpg>`
(lädt nichts aus dem Netz). Die Dateien enthalten nichts Privates und nichts von einer Instanz; geladen werden sie nur von der eigenen
Adresse (`/welt/…`), nie von einem fremden Server.
