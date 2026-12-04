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
- **Optionen:** Farbnamen/Labels an Skizzenstrichen An/Aus (gespeichert in localStorage).
- **Sehhilfe / Original:** Umschalter in Live und Foto. Live remappt mit **max. Auflösung** (bis ~2880 px, rAF/volle Framerate); Foto/Galerie bis ~4096 px. Nur echte Zeichenfarben mit **einfachen Umschaltungen** (**Gelb→Orange**, **Grün→Blau**, Rot→Rostbraun, Cyan→Hellblau …); Papier, Text, Tisch/Hintergrund und weiche Licht-Washes bleiben unangetastet. Farbnamen/Kreuz zeigen weiter die **Originalfarbe**. Keine Cloud-API.
- **Arbeitsblatt erkannt:** Kamera schlägt Foto vor → gründliche Offline-Sehhilfe über das ganze Blatt
