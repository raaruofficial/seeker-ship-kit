# Reviewer harness — the tool that would have caught the v1.0.12 rejection before the store did

**Failure it prevents:** QC audit #4 and #9 — VOIDRUNNER v1.0.12 was
rejected by dApp Store reviewers because its wallet connection flow
could not complete: the build signed messages with the legacy
one-argument adapter shape while current wallets require the
two-argument shape. The mismatch was only discovered by the store,
weeks in. This harness replays the reviewer's own walk — install,
first screen, connect, signMessage, sign transaction, sign-and-send —
on an emulator, against a real walletlib counterparty (the rig
wallet in `../../rig/`), and grades each flow from the candidate's
own `RIGFLOW` logcat markers plus a capture at every boundary.

**v1.1 — three more legs, each with its own planted-bad control**
(see `../../COVERAGE.md` for which QC instances they close):

| Leg (`--mode`) | Failure class | Control that must be REFUSED |
|---|---|---|
| `flows` (+ `--canon`) | sign shapes; first-screen identity as an extra graded flow | `dapp-defective` at the sign leg |
| `first-screen` | QC #6 — the APK was "verified" by its contents while it opened as the wrong surface (Kingdom: forum, not home) | `dapp-wrongscreen`: opens as a forum; its canon declares the product home |
| `cold-start` | the session hand-off class — sign-in works, the session does not survive process death (Kingdom remainder) | `dapp-session` **loss** flavour: the cold start reads a key the sign-in never wrote → `SESSION_LOST` |
| `upgrade` | a bad migration wiping persisted state on upgrade | `dapp-conforming` **wipe** flavour: its "migration" clears the store → `STATE_LOST` |

Each leg is run in CI against both sides: the good build must pass
and the control must be refused **with the named signature**
(`fail-sign` / `fail-first-screen` / `fail-session` /
`fail-upgrade`). A control that stops discriminating fails CI —
that is what makes the passes worth anything. The defective
variants are test equipment only: they live in `rig/`, clearly
labelled, and never enter the scaffold or a stamped title.

**Ceiling, stated plainly:** EMULATION-PROVEN. Every report the
harness writes carries that ceiling in its text. Emulator evidence
never proves the real-device leg — QC #5 (an emulator-proven login
that failed on the owner's phone) is exactly why. The device pass
rides the owner's Seeker sitting; until a capture from the device
exists, no report from this harness may be filed above
EMULATION-PROVEN.

## Run it

```
# flows (+ optional first-screen identity grading via --canon)
node run-review.mjs --mode flows --apk <candidate.apk> --package <pkg> \
    --wallet-apk <rig-wallet.apk> [--canon <ship-canon.json>] \
    --out <report-dir> [--expect pass|fail-sign]

# first-screen identity
node run-review.mjs --mode first-screen --apk <candidate.apk> \
    --package <pkg> --canon <ship-canon.json> --out <report-dir> \
    [--expect pass|fail-first-screen]

# cold-start session survival
node run-review.mjs --mode cold-start --apk <session.apk> \
    --package <pkg> --wallet-apk <rig-wallet.apk> --out <report-dir> \
    [--expect pass|fail-session]

# upgrade state survival
node run-review.mjs --mode upgrade --apk-old <v1.apk> \
    --apk-new <v2.apk> --package <pkg> --out <report-dir> \
    [--expect pass|fail-upgrade]
```

The first-screen check reads the live window hierarchy
(uiautomator) and requires every landmark the canon's
`first_screen.landmarks` declares to be on screen; the canon's
package must match the installed package or the leg refuses on
that ground alone. The read happens on a PLAIN launch, before any
flow runs: once a wallet flow starts, the wallet's association
screen takes the foreground within seconds and the candidate's
own first screen no longer exists to be graded (learned in CI —
the harness graded the rig wallet's screen and failed a
conforming build). The upgrade leg also grades that the version
actually advanced — an "upgrade" to the same versionCode would be
vacuous, and the harness says so.

The candidate must implement the rig contract to be graded by it:
accept a `rigflow=<mode>` intent extra, run its reviewer flows, and
log `RIGFLOW <MARKER>` lines under the `RigFlow` tag. New titles
stamped by the cookie cutter get this contract from the scaffold.

## Report

`report.json` + `report.md` + boundary captures, written to drop
straight into the fix-ledger, with the evidence ceiling quoted in
full.
