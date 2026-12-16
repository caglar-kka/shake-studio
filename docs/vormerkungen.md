# Vormerkungen für spätere Etappen

Stand: 16.12.2026.

## Etappe 7

Lange Shake-Namen (30 Zeichen, Umlaute, ohne Leerzeichen): kein Datenverlust (`e2e/namen.spec.ts`). Offen, nur Darstellung:

- Die Silbentrennung setzt Trennstriche in den Namen; sie können wie ein Teil des Namens wirken.
- Bei 200 % Schrift nimmt ein langer Name viel Höhe ein, auch in der Rückfrage zum Löschen (dort muss man scrollen).
- Eine Kopie erhält bei langen Namen nur die ersten 22 Zeichen und " (Kopie)". Die Kopie einer solchen Kopie heißt deshalb genauso wie ihre Vorlage.

## Etappe 8

- Weitere Browser und Geräte werden hier verbindlich geprüft: Samsung Chrome, Samsung Internet, iPhone Safari, PC Chrome, Edge, Firefox.
- Meldungen aus `npm audit` erneut prüfen (`docs/npm-audit.md`).
