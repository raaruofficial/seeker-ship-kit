# Scar coverage — every QC failure instance, mapped to the check that catches it (or the reason none can)

Source of record: the estate QC audit of 2026-12-04
(`~/workspace/fix-ledger/QC_AUDIT_2026-12-04.md`) — 14 core instances
plus 2 adjacent claim failures, each one a time a deliverable or
status was reported correct on proxy evidence and proved wrong at
the surface. This ledger maps every instance to the kit check that
catches it, or marks it UNCOVERED with the reason.

**The honesty rule:** an instance is COVERED only if a named kit
check demonstrably fails on that failure shape — a planted-bad
fixture refused with the expected signature (the kit's
discrimination standard). A mitigation is recorded as a mitigation,
never upgraded to coverage. The machine-readable twin is
[`coverage.json`](coverage.json); `tools/coverage/check-coverage.mjs`
validates it in CI (every instance present, every COVERED check's
file exists, counts consistent).

## Score

| | Count |
|---|---|
| Instances (14 core + 2 adjacent) | 16 |
| Covered before the comb pass (v1) | 4 |
| **Covered after the comb pass (v1.1)** | **5** |
| Uncovered — process/status claims, no kit surface | 6 |
| Uncovered — numeric claims, no kit surface | 4 |
| Uncovered — needs the device surface | 1 |

The uncovered majority is not a backlog of missing features: most
QC instances are *claims made in conversation* (a credential's
state, a cost figure, a queue's state), and this kit verifies
*deliverables* (builds, listings, bundles). A kit that claimed to
cover conversation would be lying. What the kit owes those classes
is exactly what this ledger does: name them, every time, so nobody
mistakes a green pipeline for a truthful sentence.

## Covered

| # | Instance | Check | Fixture that proves it |
|---|---|---|---|
| 4 | VOIDRUNNER v1.0.12 rejected — legacy one-argument signMessage shape (2026-11-01) | Reviewer harness: sign-message flow + discrimination mode (`--expect fail-sign`) — `tools/reviewer-harness/run-review.mjs` | `rig/dapp-defective` (legacy shape, deliberately preserved) is refused at the sign leg by stock walletlib; the conforming build passes every flow |
| 6 | Kingdom main APK "verified" by contents — opened as a forum (2026-12-04) | Reviewer harness: **first-screen identity leg** (`--mode first-screen`; also graded in flows mode with `--canon`) — NEW in v1.1 | `rig/dapp-wrongscreen` opens as a forum while its canon declares the product home → refused, missing landmarks named; conforming build passes against its own canon |
| 7 | Two months on the wrong game — Voidstorm as VOIDRUNNER (2026-11-19→22) | Lineage pin: APK sha256 + manifest package vs `ship-canon.json` — `tools/lineage-pin/pin-check.mjs` | Pin self-test cases 2–3; real-world: VOIDRUNNER armed APK passes its canon, a different VOIDRUNNER APK is refused. v1.1: the refusal now covers the whole bundle (media + legal) |
| 8 | Kingdom APK built from the wrong branch delivered as "the build" (2026-12-04) | Lineage pin: sha256 vs the canon of record | Pin self-test case 2 — one byte of difference from the armed candidate is a refusal |
| 13 | Paper Moon rejected — listing "website" held an X profile (2026-10-27) | Listing linter: `WEBSITE_IS_A_WEBSITE` — `tools/listing-linter/rules.mjs` | `fixtures/paper-moon-x-website.json` refused naming the rule (self-test case 1); v1.1 cases 3–4 add media-lineage refusal |

## Uncovered — with reasons

| # | Instance | Why no kit check covers it |
|---|---|---|
| 1 | DO login reported "unavailable" (2026-10-31) | Credential-custody claim about an external vault — no build/listing/emulator surface. Control: verify in held custody firsthand (process rule, AGENTS.md) |
| 2 | AWS hard-stop / support status claimed on prose (2026-12-04) | Status claim about an external system, attached to no deliverable. Control: firsthand read-back at claim time |
| 3 | Relay reported delivered on a send receipt | Messaging-delivery claim; the kit never sends the relay and cannot observe delivery |
| 5 | Simulator login "proven" in emulation, failed on the owner's phone (2026-11-22) | **Needs the device surface** — the fault lives in wallet intent handling on a real phone; no emulator check can express it. Mitigation (not coverage): every harness report hard-codes the EMULATION-PROVEN ceiling so kit evidence can never be over-graded into a device claim. The wallet-abandonment runtime cell is the named future rig work for this class |
| 9 | Motherlode rank restated inconsistently | Numeric claim inside an analytics report; the kit verifies builds/listings, not derivations. Control: whole-corpus re-derivation at claim time |
| 10 | Rank reported on a partial pack (×2) | Same class as #9 — a data-coverage claim in a report, no kit surface |
| 11 | GitHub Actions cost figure (owner right on challenge) | Conversational figure about an external billing surface. Control: live re-derivation; the audit names the owner's challenge as a real detection layer for this class |
| 12 | Alchemy email figure (owner right on challenge) | Same class as #11 |
| 14 | Queue restated as cleared while refilling | Status claim about a live work queue the kit does not own or observe |
| A1 | "Device track is the only blocker" posture | Conversational posture, no artifact to check. The audit names this class: named, not solved |
| A2 | Categorical timeline assurance during the AWS hold | Same class as A1 — a sentence, not a deliverable; kit machinery binds at delivery time |

## Beyond the audit — legs the comb pass added for known open classes

Not QC instances, but failure classes the estate already carries as
open wounds; the harness now hunts them in every title:

- **Cold-start session hand-off** (the known Kingdom remainder:
  sign-in works, the session only engages at the next cold start) —
  harness `--mode cold-start`: sign in → process kill → cold start →
  the persisted session must still work. `rig/dapp-session` (loss
  flavour) reproduces the hand-off break and is refused.
- **Upgrade state loss** — harness `--mode upgrade`: install v1,
  write state, upgrade to v2, the state must survive. The conforming
  build's `wipe` flavour (a bad migration that clears state) is
  refused.

## The standing intake rule

**No future fix is complete until its failure exists as a fixture
in this kit.** When a new failure class is found — in review, on a
device, in the owner's hands — the fix ships with: (1) a planted-bad
fixture in the relevant tool or rig, (2) the check that refuses it,
proven discriminating in CI, and (3) a row in this ledger moving the
instance (or adding the new one) to COVERED. A fix without its
fixture is a claim, and claims are what the QC audit is made of.
