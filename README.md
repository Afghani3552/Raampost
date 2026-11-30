# Raampost

Versleutelde chat tussen kantoren die elkaar door het raam zien. Elk kantoor krijgt een eigen QR-code; wie scant, chat mee namens dat kantoor en kan dat niet zelf veranderen. Met een Dagelijkse uitdaging (schaakpuzzel, mat in 2 of 3) en een beheerportaal voor Mustafa.

Wat je als gebruiker krijgt is nog steeds één statisch HTML-bestand. Geen accounts, geen eigen server.

## Mappen

| Map | Inhoud |
| --- | --- |
| `src/head.html`, `src/body.html` | De HTML-opbouw van de pagina |
| `src/css/` | Stijlen per onderdeel (basis, chat, dialogen, portaal, schaak, uitdaging) |
| `src/js/` | Code per onderdeel, in laadvolgorde genummerd |
| `data/chess/` | Schaakpuzzels (Lichess, CC0) als CSV |
| `vendor/` | Externe bibliotheken (QR-codes, schaakregels) |
| `demo/` | Nep-server en voorbeeldgesprek voor de demo in Claude |
| `tools/build.py` | Bouwt alles tot `site/index.html`, `site/demo.html` en `index.html` |
| `tests/` | Tests: P-256-rekenwerk en end-to-end met een nagebootste ntfy-server |

`index.html` in de root is een kopie van `site/index.html`, omdat GitHub Pages de root serveert. Wijzig nooit `index.html` zelf: wijzig `src/` en bouw opnieuw.

## Bouwen en testen

```
python3 tools/build.py
node tests/p256.test.mjs
pip install playwright zxing-cpp pillow && python3 -m playwright install chromium
python3 tests/e2e.py
```

De build stopt met een fout als een CSS-klasse van het ene onderdeel per ongeluk een ander onderdeel raakt (zoals eerder `.dot` en `.hint` in het schaakbord). Bij elke push draait GitHub dezelfde build en tests, en controleert of `index.html` bij de bron hoort.

## Hoe het werkt

- **Link en QR-code (versie 4):** `#4.<gesprekssleutel>.<beheerhash>.<kantoor-id>.<kantoorsleutel>`. De kantoorsleutel is alleen het geheime getal van de ECDSA P-256-sleutel (43 tekens); de app rekent het openbare deel zelf uit. Daardoor is de link ongeveer 140 tekens en de QR-code versie 8 in plaats van 11. Links van versie 3 (sleutel van 128 tekens) blijven werken.
- **Geen sleutel in de adresbalk:** na het openen bewaart de app de sleutel op het apparaat en haalt hem uit de adresbalk. Het kale adres opent daarna het laatste gesprek. Kan de browser niets blijvend bewaren, dan blijft de link staan.
- **Versleuteling en afzender:** alle berichten zijn versleuteld met AES-GCM en ondertekend met de sleutel van het kantoor. De beheerder ondertekent de kantorenlijst; apparaten accepteren alleen berichten van sleutels uit die lijst.
- **Berichtenserver:** ntfy.sh, gratis en openbaar. De server ziet alleen versleutelde tekst, bewaart berichten 12 uur en staat 250 berichten per dag per IP-adres toe.
- **Robuust versturen:** alles wat je verstuurt gaat via een bewaarde wachtrij. Bij een storing, een herlaadbeurt of de daglimiet gaat het later vanzelf alsnog weg.
- **Gemiste berichten doorgeven:** een apparaat dat langer dan ongeveer 12 uur weg was (of nieuw is), vraagt of iemand die online is de gemiste berichten doorgeeft. Het antwoord bestaat uit de originele, ondertekende berichten, dus wie doorgeeft kan niets veranderen.
- **Volgorde:** binnenkomende berichten worden één voor één verwerkt, zodat een oudere kantorenlijst nooit een nieuwere kan overschrijven.

## Beheer en het beheerportaal

- Wie een gesprek start, krijgt de beheersleutel en kan kantoren toevoegen, hernoemen, een nieuwe QR-code geven en verwijderen.
- **Beheerportaal:** opent alleen als je naam Mustafa is én dit apparaat de beheersleutel heeft. Daarin: status van verbinding en wachtrij, kantoren met logo en QR-code, standaard-avatars en de vaste avatar, de easter egg, een mededeling bovenaan het gesprek, de naam van het gesprek, de Dagelijkse uitdaging aan of uit, alle berichten wissen voor iedereen, en de beheer-QR om een tweede apparaat beheerder te maken.
- **De naam Mustafa is gereserveerd:** op een apparaat zonder beheersleutel kun je die naam niet kiezen. Berichten met die naam tellen alleen als ze ook met de beheersleutel zijn ondertekend; andere apparaten controleren dat.

## Foto's en avatars

- **Kantoorlogo:** in het beheerportaal (of Kantoren beheren) via de drie puntjes bij een kantoor, "Logo kiezen".
- **Profielfoto:** iedereen kiest zelf een foto in Gegevens. Die staat bij je berichten en op de ranglijst.
- **Standaard-avatars:** wie geen eigen foto kiest, krijgt een van de avatars die Mustafa in het portaal uploadt. Eén avatar kun je vastzetten: die gaat altijd naar iemand zonder eigen foto. Het beheerapparaat kiest wie en zet dat in de ondertekende instellingen, zodat iedereen dezelfde persoon ziet.
- Afbeeldingen worden verkleind tot een kleine JPEG en gaan versleuteld via dezelfde server als de chat, ondertekend met de kantoor- of beheersleutel. Een apparaat dat langer dan 12 uur weg was of nieuw is, krijgt ze van een ander apparaat dat online is.

## Easter egg

Typ "kk zooi" in de chat: de foto die Mustafa in het portaal koos verschijnt met confetti, en een fragment van maximaal 30 seconden van Cheerio van Justen de Wildt speelt via de Spotify-speler (stoppen kan met het kruisje). Wie in Gegevens een eigen mp3 of mp4 kiest, hoort op dat apparaat dat bestand in plaats van Spotify; het bestand blijft op het apparaat. Wie het bericht live binnenkrijgt, ziet het ook. De foto staat niet in deze repository: hij gaat alleen versleuteld rond in het gesprek. Aan of uit zetten kan in het portaal.

## Verhuizen naar een eigen adres (zonder je naam erin)

De app werkt op elk statisch adres. Om van `afghani3552.github.io` af te gaan:

1. Maak een gratis account op Cloudflare en kies Workers & Pages, Create, Pages, Connect to Git.
2. Kies deze repository. Build command: leeg laten. Build output directory: `site`.
3. Je krijgt een adres zoals `https://raampost.pages.dev/`.
4. Zet dat adres in `src/js/01-core.js` bij `CANONICAL_URL` en bouw opnieuw. Vanaf dan sturen oude links en geprinte QR-codes bezoekers door naar het nieuwe adres, inclusief hun sleutels.
5. Print nieuwe QR-codes vanuit het beheerportaal (die wijzen naar het nieuwe adres).

## Licenties van onderdelen

- Schaakpuzzels: openbare puzzeldatabase van Lichess (CC0), https://database.lichess.org
- Schaakregels: chess.js 1.4.0 (BSD-2-Clause), (c) Jeff Hlywa
- Schaakstukken: Cburnett en Rfc1394 via Wikimedia Commons (CC BY-SA 3.0), aangepast door shaack (cm-chessboard)
- QR-codes: qrcode-generator 1.4.4 (MIT), (c) Kazuhiko Arase
