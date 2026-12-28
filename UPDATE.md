# Dyno Lab v0.4.8 — Save import hotfix

This is a small overlay for the existing v0.4.7 repository. Extract the update into your existing Dyno Lab project, overwriting matching paths. Commit and push. The repository root index.html is the built website; replace it to fix the live application once GitHub Pages deploys. Replace the source files too so later builds retain the fix. No changes to the database or save files are needed.

## What broke

In v0.4.7 the visual module imported and re-exported two names from the same module. The standalone HTML bundler emitted both as const declarations in the same scope, causing the embedded page script to fail to parse before any event handlers were registered. Save import and the other controls therefore could not initialize.

The corrected visual module re-exports its existing local bindings. The build now checks the generated JavaScript syntax automatically, including on --check. A regression test executes the exact embedded script with a lightweight DOM test harness and exercises its import, add, replace, undo, donor-copy and export handlers.

## Verified

- Embedded script syntax and initialization.
- Opening a verified 25-slot backup ZIP before loading the database.
- Loading the latest modded GLOBALB and using its 92-entry non-traffic catalog.
- Opening a five-slot native career file after loading the database.
- Locked empty-slot check, search, add, replace, undo, donor cloning and export/re-import integrity, including unchanged cash and unrelated slots.

This test exercises the actual generated script and handlers, not a full graphical browser. In-game compatibility of reconstructed stock modded cars still requires testing. Keep a clean backup. The v0.4.7 features and database remain unchanged.
