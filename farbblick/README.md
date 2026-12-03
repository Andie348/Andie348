# Farbblick

Mobile-first Web-App: Farben mit Live-Kamera erkennen, Foto/Galerie laden, mit dem Finger abtasten – und das **gesamte Bild** für Rot-Grün-Sehschwäche auf ≈10 sichere Vollfarben umfärben.

## Lokal starten

```bash
cd farbblick
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann im Browser öffnen: `http://127.0.0.1:8765`

## Bedienung

- **Live / Foto / Galerie:** Bildquelle wählen
- Kreuz erst beim Ziehen bewegen; im Ring 2×-Zoom
- **Sehhilfe:** alle Pixel auf ≈10 CVD-sichere Farben (Original wieder zuschaltbar)
- **Arbeitsblatt erkannt:** Kamera schlägt Foto vor → gründliche Offline-Sehhilfe über das ganze Blatt
