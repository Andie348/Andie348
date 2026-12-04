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
- **Sehhilfe / Original:** Umschalter in Live und Foto. Live remappt scharf (bis ~1080 px) den Kamerastream fortlaufend (inkl. dünner Fineliner); Foto/Galerie gründlich bis ~1800 px. Nur Zeichenfarben → CVD-Palette (**Gelb→Orange**, **Grün→Blau**). Auf Mathe-Skizzen/Arbeitsblättern setzt Sehhilfe deutsche Farbnamen an die Striche. Kreuz zeigt weiter die Originalfarbe. Keine Cloud-API.
- **Arbeitsblatt erkannt:** Kamera schlägt Foto vor → gründliche Offline-Sehhilfe über das ganze Blatt
