# {{TITLE_NAME}}

Stamped from the **Seeker Ship Kit** (`raaruofficial/seeker-ship-kit`).
This repo is a stock Solana Mobile clientlib-ktx app on the kit's
fixed scaffold, wired into the kit's verification pipeline.

## The pipeline: stamp → build → verify → submit

1. **Stamp** (done — this repo is the stamp). The scaffold carries
   the corrected wallet pattern: `MainActivity` is a
   `ComponentActivity` with ONE hoisted `ActivityResultSender`, and
   the MWA clientlib is pinned. Do not unpin it and do not construct
   a second sender; both were October defects that cost a week.
2. **Build.** `./gradlew assembleDebug` locally, or push and let
   `ship.yml` build it. Fill in `CANON.md` and `ship-canon.json`
   (package, repo) and `listing.json` (truthful copy, a REAL
   website — an X/social profile in the website field is a store
   rejection, see the kit's listing linter) before the first
   submission candidate.
3. **Verify.** `ship.yml` runs four stages in order:
   - **build** — the candidate APK, hash recorded;
   - **harness** — the kit's reviewer harness replays the store
     review flows (install, first screen, connect, signMessage,
     sign transaction, sign-and-send) against the kit's rig wallet
     on an emulator. Ceiling: EMULATION-PROVEN;
   - **listing** — the kit's listing linter audits `listing.json`
     against the store's recorded rules;
   - **pin** — the kit's lineage pin refuses the candidate unless
     its hash and package match `ship-canon.json`. When you
     deliberately arm a new candidate, update the sha256 in
     `ship-canon.json` and `CANON.md` in the same commit.
4. **Submit.** Only with all four stages green, a fix-ledger entry
   filed per `FIX_LEDGER.md`, and the owner's fire word. The
   pipeline prepares; it never publishes on its own.

## Layout

- `app/` — the title itself (scaffold source, package `{{PACKAGE}}`)
- `CANON.md` / `ship-canon.json` — the lineage record
- `listing.json` — the dApp Store listing manifest the linter audits
- `FIX_LEDGER.md` — the estate's proof conventions for this title
- `.github/workflows/ship.yml` — the pipeline above
