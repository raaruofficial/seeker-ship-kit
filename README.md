# Seeker Ship Kit

The estate's industrial cookie cutter for Seeker titles. Every tool
in this kit is a thin verification layer over stock Solana tooling,
named after the failure it prevents — the failures are real, from
the estate's QC audit of 2026-12-04 (14 instances across five
classes: claims relayed unchecked, emulation graded as surface
proof, wrong lineage, figures without live re-derivation, listing
truth unaudited). The kit inverts that audit: each failure class
gets a machine that refuses to let it happen again.

**Design law:** never fork the wallet adapter or the protocol
stack. The kit checks stock tooling's inputs and outputs; when an
official tool appears that does a check better, the kit's check
retires and the interface stays.

## The tools

| Tool | Failure it prevents | Proof |
|---|---|---|
| **Listing linter** (`tools/listing-linter/`) | QC #13 — Paper Moon's listing rejected because the website field held an X profile. Audits a listing manifest against the store's recorded rules; a social profile in the website field FAILS by name. | Self-test 2/2: the actual Paper Moon failure shape is refused naming `WEBSITE_IS_A_WEBSITE`; a clean listing passes. CI-PROVEN. |
| **Lineage pin** (`tools/lineage-pin/`) | QC #7/#8 — two months on the wrong game; a wrong-branch APK shipped as "the build." Refuses any APK whose sha256 or manifest package doesn't match the product's canon record. | Self-test 3/3 on synthetic APKs (wrong hash refused, wrong package refused). Real-world: the VOIDRUNNER armed APK passes its canon; a different VOIDRUNNER APK is refused. CI-PROVEN. |
| **Reviewer harness** (`tools/reviewer-harness/` + `rig/`) | QC #4/#9 — VOIDRUNNER v1.0.12 rejected at review: its signMessage spoke the legacy one-argument shape. Replays the reviewer's walk (install → first screen → connect → signMessage → sign transaction → sign-and-send) against a real walletlib rig wallet on an emulator. | Discrimination run in CI: the conforming rig dApp must PASS every flow; the defective rig dApp (the legacy shape, deliberately preserved) must be REFUSED at the sign leg. Ceiling EMULATION-PROVEN — the device leg rides the owner's Seeker sitting and is never claimed from emulator evidence. |
| **Fixed scaffold** (`scaffold/`) | The October defect — the template passed a plain `Activity` where `ActivityResultSender` requires a `ComponentActivity`, plus a missing `successPayload` import; root-caused 2026-10-12 after a burned week. Stock clientlib-ktx template with the defect corrected, the sender hoisted once, and the adapter PINNED (2.0.8). | CI builds the template FRESH on every change and greps the defect patterns dead: exactly one `ActivityResultSender(` (in `MainActivity`), `ComponentActivity` present, `successPayload` import present. |
| **Cookie cutter** (`bin/new-title.mjs` + `templates/title-skeleton/`) | Every title re-deriving the pipeline by hand — the meta-failure behind the others. Stamps a new title repo: scaffold (package renamed), CANON.md + ship-canon.json, listing.json + placeholder media at store dimensions, FIX_LEDGER.md conventions, and `ship.yml` wiring build → harness → linter → pin. | CI stamps a throwaway demo, lints its listing, checks canon/package consistency, and builds the stamped project fresh under its new package name. |

## The pipeline (what a stamped title runs)

```
stamp → build → harness → linter → pin → submit (owner's fire word only)
```

1. `node bin/new-title.mjs "My Title"` stamps the repo.
2. Fill in CANON.md / ship-canon.json and listing.json truthfully.
3. Push: `ship.yml` builds the candidate, runs the reviewer
   harness, lints the listing, and pins the APK against canon.
4. Arm a candidate by updating the canon sha256 in the same commit
   that arms it. Submit only on all-green plus the owner's word.

## Proof discipline (the estate's rules, baked in)

- A rig's pass counts only after the rig has been shown to FAIL a
  known-bad input. Every tool here ships its planted-bad case.
- Grades are quoted exactly: SHIPPED-UNPROVEN / EMULATION-PROVEN /
  CI-PROVEN / SERVER-PROVEN / DEVICE-CONFIRMED / DEVICE-FAILED /
  SOURCE-ONLY / SUPERSEDED. Emulator evidence never grades above
  EMULATION-PROVEN.
- Captures are reviewed to their last frame before a grade is
  claimed. The builder never certifies its own work.

## Upstream note

The scaffold follows the Solana Mobile wallet-adapter template
shape (Apache-2.0, Solana Mobile / solana-mobile-stack) with the
estate's corrections and Seeker Platform Framework defaults
(pixel-ratio caps, dispose-on-reset, throttled input) documented in
the scaffold source as a thin layer — not a divergent rewrite. Rig
components build on the stock `walletlib` / `clientlib` artifacts
from Maven Central, unmodified.
