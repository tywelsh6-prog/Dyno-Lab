# Optional hosted game databases

This directory contains exact copies of the two GLOBALB files supplied for Dyno Lab development, with normalized filenames:

- `GLOBALB.LZC` — modded database (64,495,920 bytes).
- `GLOBALB.BUN` — original-format comparison database (8,008,064 bytes; retail provenance not independently verified).

The editor downloads only the selected database, not both automatically. It still supports selecting a local database file. The app never uploads player saves or donor backups.

These binary game data files are not covered by the editor's MIT license. **Only publish or redistribute the supplied files if you have the necessary permission.** If not, delete both binaries before publishing and use local-file import instead, or use the original code-only export.

See `SHA256SUMS.txt` to verify the files.
