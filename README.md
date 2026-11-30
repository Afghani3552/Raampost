# Raampost

Versleutelde chat tussen kantoren die elkaar door het raam zien. Elk kantoor krijgt een eigen QR-code; wie scant, chat mee namens dat kantoor. Inclusief de Dagelijkse uitdaging (puzzel + ranglijst per gesprek).

- De hele app is één bestand: `index.html`.
- Berichten lopen versleuteld (AES-GCM) en ondertekend (ECDSA) via de openbare dienst ntfy.sh.
- Er staan geen sleutels in dit bestand; die zitten alleen in de QR-links.

Online via GitHub Pages: https://afghani3552.github.io/Raampost/
