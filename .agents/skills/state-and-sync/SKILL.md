---
name: state-and-sync
description: >-
  Use this skill when modifying persisted profile or application state in
  js/storage.js, adding migrations, or changing multi-device QR / #sync= link
  encoding, decoding, or CRDT-lite merge behavior in js/sync.js or
  js/ui/syncModal.js.
---

# Evolving State Schema & Multi-Device Sync

All user data lives in browser `localStorage` (`daily_thinking_studio_v1`) and transfers between devices via local-only `#sync=` URL fragments (compressed JSON) and JSON backup files. Every schema change must preserve backward compatibility and conflict-free merging.

## 1. Update `js/storage.js`

When adding or modifying a persisted field on a profile or root state:
1. Initialize the field with a safe default in `createProfile()` (or `defaultState()`).
2. Sanitize and migrate it in `hydrateState()` / profile hydration:
   - Guard against prototype pollution using `FORBIDDEN_KEYS` (`__proto__`, `constructor`, `prototype`).
   - Validate dates with `isValidDateKey()`.
   - Ensure legacy v1/v2 backups without the new field hydrate cleanly without throwing.
3. Call `touchProfileSettings(profile)` whenever user-editable profile settings (`name`, `avatar`, `tier`, `readAloud`, `calmMode`, `labMode`) change so LWW (last-write-wins) conflict resolution works accurately across devices.

## 2. Keep `js/sync.js` CRDT-Lite Merge in Sync

Every persisted profile field must have an explicit merge strategy in `js/sync.js`:
- **Set-union / monotonic fields** (e.g., `completedDates`, `unlockedBadges`, `dailyProgress[day].doneGameIds`): union both sides so progress is never lost.
- **Spaced-retrieval maps** (`factHistory`, `wordHistory`, `rootHistory`): merge per key keeping higher mastery / fresher timestamps / max attempt counters.
- **Continuous skill ratings** (`gameSkills`): merge per `gameId` using `updatedAt` / `roundsLogged` dominance.
- **Profile settings**: compare `settingsUpdatedAt` timestamps (LWW).
- **Compact wire codec**: update compact encoding/decoding in `js/sync.js` so QR URLs stay well under `MAX_QR_URL_CHARS` (1680 chars, QR Version 29-L) and round-trip losslessly.
- **Preview delta**: update `summarizeMergeDelta()` and `formatDeltaChips()` in `js/ui/syncModal.js` if the field should appear in the merge preview card.

## 3. Security & Privacy Invariants

- Never log, transmit, or persist secrets; keep `#sync=` strictly in the URL hash fragment (never query params).
- Always strip `#sync=` from `window.location` immediately via `history.replaceState` on intake (`js/main.js`).
- Maintain strict payload size limits and prototype-pollution guards in `decodeSyncPayload()`.

## 4. Verification

1. Add or update assertions in `tests/verify_sync_merge.mjs` covering:
   - New field round-trip through `encodeSyncPayload` → `decodeSyncPayload` and `exportStateJson` → `importStateJson`.
   - Commutative / idempotent CRDT-lite merge (`mergeStates(A, B)` vs `mergeStates(B, A)`).
   - Legacy backup migration without the new field.
2. Bump `CACHE_NAME` in `sw.js`.
3. Run `npm test` and confirm all 4 suites (especially `verify_sync_merge.mjs` and `verify_ui_smoke.mjs`) pass.
