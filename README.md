# Raampost

Versleutelde chat tussen kantoren die elkaar door het raam zien. Elk kantoor krijgt een eigen QR-code; wie scant, chat mee namens dat kantoor. Inclusief de Dagelijkse uitdaging: een schaakpuzzel (mat in 2 of 3) met ranglijst per gesprek.

- De hele app is één bestand: `index.html`.
- Berichten lopen versleuteld (AES-GCM) en ondertekend (ECDSA) via de openbare dienst ntfy.sh.
- Er staan geen sleutels in dit bestand; die zitten alleen in de QR-links.

Online via GitHub Pages: https://afghani3552.github.io/Raampost/

## Licenties van onderdelen

- Schaakpuzzels: openbare puzzeldatabase van Lichess (CC0), https://database.lichess.org
- Schaakregels: chess.js 1.4.0 (BSD-2-Clause), (c) Jeff Hlywa
- Schaakstukken: Cburnett en Rfc1394 via Wikimedia Commons (CC BY-SA 3.0), aangepast door shaack (cm-chessboard)
- QR-codes: qrcode-generator 1.4.4 (MIT), (c) Kazuhiko Arase
