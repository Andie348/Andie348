# Farbblick

Mobile-first Web-App: Farben mit Live-Kamera erkennen, Foto/Galerie laden, mit dem Finger abtasten – und Skizzenfarben für Rot-Grün-Sehschwäche umfärben.

## Lokal starten

```bash
cd farbblick
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann im Browser öffnen: `http://127.0.0.1:8765`

## Bedienung

- **Live / Foto / Galerie:** Bildquelle wählen
- Kreuz erst beim Ziehen bewegen; im Ring 2×-Zoom
- **Rot-Grün-sicher:** bunte Markierungen in gut unterscheidbare Farben umwandeln (Original wieder zuschaltbar)
