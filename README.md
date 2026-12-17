# Dyno Lab

A browser-based career save editor and dyno tuning utility for Need for Speed: Underground 2, including compatible 25-slot web-mod profiles.

**Version 0.4.6** · No installation or account required · All save processing happens locally on your device.

## Getting started

1. Open the project's GitHub Pages site (once published), or download and open `index.html` in a current version of Chrome or Edge.
2. Export a backup from your game. Keep an untouched original.
3. Import the backup ZIP in Dyno Lab. Alternatively, load the career file and matching `GARAGE.DAT`.
4. Select **Load modded LZC** or **Load original-format BUN** to download the supplied database from this repository, or select your own matching GLOBALB file for dyno estimates, tuning limits and career tools. Use the modded LZC for the matching custom-car version.
5. Select a car or career tool, make your changes, then use **Export backup ZIP**. Restore the new backup in your game.

## Features

- Supports five native garage slots and compatible N2GA v2 25-slot saves.
- Estimated horsepower and torque graphs; manual ECU and turbo tuning with game-derived bounds.
- **Max Legal Power** preset for ECU and turbo: searches standard slider adjustments and paired, budget-balanced torque redistributions for combined estimated peak horsepower and peak torque (equal percentage weighting with an additional small low-RPM donor preference). Neither peak may fall below the neutral tune. Both ECU and turbo bands 6–9 are protected at or above their neutral byte (100), and native bounds and separate torque budgets are enforced. The search starts from neutral and considers donor bars 1–5 in ascending RPM order, favoring removal from the lowest bands. Bars 1–2 may be lowered but never increased above neutral. Unavailable donor headroom is skipped (e.g. turbo bands already at their native minimum), and the direction of paired transfers is always toward a higher RPM. Bars already at their native maximum stay within that limit. Paired transfers are validated against the model’s normal per-band ranges and separate curve budgets, not asserted to reproduce a particular in-game slider sequence. If no better legal candidate is found, the neutral tune is retained. Requires both installed tuning upgrades and glitch mode off. For one car, apply to the selected race mode and optionally use Copy ECU + turbo to all 5 modes. In Batch Edit, select owned cars and click **Max Legal Power · all modes** to tune all five race modes independently for each eligible car. Cars missing the required upgrades or a valid model are skipped and listed; no parts are installed automatically. Progress, cancellation and one-step undo are supported. No extended raw-byte option.
- Separate native-range glitch presets with adjustable low/high RPM splits.
- Chassis and gearing controls, installed performance upgrades, unique parts, and batch edits.
- Career completion and cash editing (up to the signed 32-bit save-field limit).
- Replace a car with one of 31 stock templates or an owned donor record from the current garage or a matching donor backup.
- Undo, export to a separate backup, and save checksum/garage fingerprint validation.

Max Legal Power is a bounded search, not an exhaustive optimum or a guarantee of an in-game dyno result. Dyno estimates use a reverse-engineered reference physics model; they are not direct game measurements. The glitch presets approximate final saved byte shapes, not the original in-game dyno sequence. Custom car replacements require genuine compatible owned donor records rather than unsafe identity-only edits. Career completion completes defined events, photographs and stages; it does not fabricate money, car ownership, collectibles, or unique rewards. Ranked profiles are not supported. Keep original backups and verify edits in-game, preferably offline. Respect the rules of any multiplayer server.

## Privacy and compatibility

The editor is a self-contained static HTML file. It does not require external dependencies, an account or uploading your saves. The optional hosted database buttons need the GitHub Pages site or another static HTTP server. Your own save, donor and database files are read locally through the browser. This edition includes two user-supplied GLOBALB files in `databases/`. Hosted database buttons download only the selected public file; no saves are uploaded. When opening the HTML directly from disk, use the local file picker. No personal saves are included. Compatibility with other mod versions is not guaranteed.

## Development

The complete build is checked in as the root `index.html`, so GitHub Pages can serve it directly. The source modules, stock donor definitions, build tool and regression tests are under `src/`.

Build with Node.js (24 recommended):

```sh
node src/build.mjs
node src/build.mjs --check
```

Regression tests use your own private fixtures; no private save fixtures are committed:

```sh
node src/test-v04.mjs "/path/to/backup.zip" "/path/to/GLOBALB.LZC"
node src/test-native.mjs "/path/to/backup.zip" "/path/to/GLOBALB.LZC"
node src/test-glitch.mjs "/path/to/backup.zip" "/path/to/GLOBALB.LZC"
node src/test-legal-power.mjs "/path/to/backup.zip" "/path/to/GLOBALB.LZC"
node src/test-batch-legal-power.mjs "/path/to/backup.zip" "/path/to/GLOBALB.LZC"
```

See [DEPLOY.md](DEPLOY.md) for publishing this repository with GitHub Pages.

## Credits and license

Dyno Lab builds on Christopher Hack's MIT-licensed [NFSU2 Savegame Editor](https://github.com/hackch/NFSU2-Savegame-Editor), including the reverse-engineered physics model, save-layout logic, career database processing, and stock donor templates. The original copyright and permission notice is retained in [LICENSE](LICENSE) and in the standalone editor. The MIT notice covers the editor code, not the separate GLOBALB game databases; publish those only if you have permission from the relevant rights holders. See [database notes](databases/README.md). Dyno Lab is an independent community project, not affiliated with Electronic Arts or any particular game-mod operator.
