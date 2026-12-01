---
"@jag-k/fluent": patch
---

Check loaded catalogues instead of failing later.

- `fetchCatalogue` rejects with a clear error when the response isn't a catalogue; lists missing from it are empty.
- `l10nFrom` given something that isn't a catalogue (a broken inlined one) reports it through `onError` and shows the code's texts instead of throwing.
- The README describes how a translation falls back: per part, never a throw.
