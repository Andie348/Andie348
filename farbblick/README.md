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
- **Sehhilfe:** klassische CV-Heuristik im Browser (Papier/Schatten trennen, Textmarker ohne Neon-Dominanz, Strichbreite, Glyph-Form) mappt nur Zeichenfarben auf eine CVD-sichere Palette (**Gelb→Orange**, **Grün→Blau**); Text/Labels und dunkle Logos bleiben. Kreuz-Probe bevorzugt Tinte/Marke statt Papier-AA. Keine Cloud-API.
- **Arbeitsblatt erkannt:** Kamera schlägt Foto vor → gründliche Offline-Sehhilfe über das ganze Blatt
