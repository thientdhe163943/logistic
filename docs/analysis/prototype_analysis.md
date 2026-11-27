# Prototype analysis

The supplied text was split using its named section markers. All 14 sections are in [prototype](../../prototype/). Keep them as a parity reference and run the legacy application only against approved isolated data. Frontend assets in the root repository are a separate design kit.

| File | Behavior and production implications |
| --- | --- |
| build.sh | Concatenates shell and JS, excluding CommonJS export lines for the browser bundle |
| shell.html | Japanese layout, input controls and browser libraries, including external spreadsheet script |
| engine.js | Code normalization, address lookup, owner column parsing, computed loads, destination groups, vendor and tariff calculations |
| pins.js | Normalized place names, bigram similarity, time/vehicle cues, candidate ranking |
| solver.js | Route evaluation, pinned seeds, insertion, 2-opt, improvement, downsizing and unassigned outcomes |
| app.js | Browser state, import/dispatch actions, confirm/undo, actuals and freight; errors during stock apply/revert can leave confirmation proceeding |
| views.js | Operational screens including import, stock/actual and billing tables |
| map.js | Geographic presentation of stops, vehicle routes and coordinates |
| board.js | Vehicle cards, drag-and-drop and route interactions |
| print.js | Printable Japanese documents and generated PDFs with owner and original destination detail |
| loc.js | Stock allocation, inbound import, Otsuka PDF coverage, post-shipment report and histories |
| master.js | Editable master grids, configuration, tariff/JIS and pins |
| main.js | Tab navigation, event binding and bootstrapping |
| test/e2e.js | Puppeteer smoke flow against stubbed persistence; relies on Linux paths and absent seed and CSV files |

Key code evidence includes `Engine.computeLines` preferring positive imported `saiD`, solver detour using a strict greater-than threshold and a 0.1 divisor floor, `zrCovers` using the PDF date, and `zrHasIn` consuming available matching lot/quantity for same-day receipts. These are observations for parity and conflict review.

The legacy E2E expects `../seed/docs`, `取込_サンヨー.csv` and `取込_大塚.csv`, plus the specified Puppeteer and Chromium installations. Its browser-backed regression results remain pending.
