# Dyno Lab v0.4.7 — Car manager

## Update your existing GitHub project

1. Extract this code-only update directly into your existing Dyno Lab repository root. Allow it to overwrite matching files. Keep your existing database directory and the rest of the source tree.
2. For the latest car roster, use your new December 27 modded GLOBALB file. If authorized to host it, replace `databases/GLOBALB.LZC` with `GLOBALB (3).LZC` (rename it to `GLOBALB.LZC`). The supplied comparison BUN did not change. You can instead select the new LZC locally in the app without hosting it.
3. Commit and push the changed files. Refresh the GitHub Pages site after deployment. The built `index.html` is included, so no build step is needed.

Expected SHA-256 of the latest modded LZC: `643a3e2e17e876b140c6ca0fa34c5b42ee151d1af53fe392abdafdbc5f240104`.
If updating the hosted file, refresh the database checksum inventory to match before committing.

## Add or replace a car

- Import your backup ZIP and load the matching modded LZC, either hosted or locally.
- Click an open garage slot; select **Add car**, search by car name or internal model ID and confirm. If locked, click **Unlock slot** first.
- Click an existing car and select **Replace car** to swap its model using the same picker.
- Stock choices reset appearance, installed performance parts, uniques and all five tunes to stock/neutral. Or choose an owned car / donor backup to copy the whole configured build.
- Undo reverses the change. Export creates a separate backup and validates its checksums. Cash and all other slots are preserved.

The catalog is dynamic: the latest modded LZC has 107 vehicle records, 92 non-traffic entries (including the experimental internal LOCK record, which is not a confirmed playable vehicle). This includes the new SOLST, FALCONXR8 and VITZ records. No hard-coded roster update is needed for future matching databases, provided their structure remains compatible.

## Validation and limits

Regression checks passed for 184 stock additions, 184 stock replacements, 21 donor additions, 62 retail-template additions and 27 export/re-import round trips using private five-slot and 25-slot save fixtures. Valid per-model visual references, neutral tunes, ownership, locked and occupied-slot safeguards, money and other slot preservation were checked. The existing career and replacement regression also ran.

This does not establish live-game compatibility. The newly reconstructed stock models are not game-created donor records; optional missing visual parts are left unset, and an unidentified cached float uses an estimate where no real matching donor or template exists. Keep an untouched backup and verify in-game offline, particularly for new models. Traffic-only entries are filtered; LOCK is explicitly experimental. The local browser executable was unavailable for interactive UI testing.
