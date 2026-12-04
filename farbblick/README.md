# Farbblick

Mobile-first Web-App: Farben mit Live-Kamera erkennen, Foto/Galerie laden, mit dem Finger abtasten – und auf Arbeitsblättern **farbige Linien/Flächen/Marker** für Rot-Grün-Sehschwäche umfärben, ohne Text und Beschriftungen anzufassen.

## Lokal starten

```bash
cd farbblick
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann im Browser öffnen: `http://127.0.0.1:8765`

## Bedienung

- **Live / Foto / Galerie:** Bildquelle wählen
- Kreuz erst beim Ziehen bewegen; im Ring 2×-Zoom
- **Sehhilfe / Original:** Umschalter in Live und Foto. Live remappt den Kamerastream fortlaufend (gleiche Zeichenfarben-Heuristik, inkl. dünner Fineliner/Diagrammstriche); Foto/Galerie rechnet gründlich über das ganze Bild. Nur Zeichenfarben → CVD-Palette (**Gelb→Orange**, **Grün→Blau**); Text/Labels und dunkle Logos bleiben. Kreuz zeigt weiter die Originalfarbe. Keine Cloud-API.
- **Arbeitsblatt erkannt:** Kamera schlägt Foto vor → gründliche Offline-Sehhilfe über das ganze Blatt
