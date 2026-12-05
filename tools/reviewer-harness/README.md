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

**Discrimination proof (the part that makes its passes worth
anything):** the kit ships two rig dApps. `dapp-conforming` uses the
current shapes and must PASS every flow. `dapp-defective` carries
the legacy one-argument sign shape — a raw `sign_messages` RPC with
no `addresses` — and must be REFUSED at the sign leg. Kit CI runs
both on every change; a harness run that passes the defective build
fails CI.

**Ceiling, stated plainly:** EMULATION-PROVEN. Emulator evidence
never proves the real-device leg. The device pass rides the owner's
Seeker sitting; until a capture from the device exists, no report
from this harness may be filed above EMULATION-PROVEN.

## Run it

```
node run-review.mjs --apk <candidate.apk> --package <pkg> \
    --wallet-apk <rig-wallet.apk> --out <report-dir> \
    [--expect pass|fail-sign]
```

The candidate must implement the rig contract to be graded by it:
accept a `rigflow=full` intent extra, run its reviewer flows, and
log `RIGFLOW <MARKER>` lines (LAUNCHED / CONNECTED / SIGN_OK /
SIGN_TX_OK / SIGNANDSEND_OK|SIGNANDSEND_NOT_SUBMITTED /
FLOW_COMPLETE) under the `RigFlow` tag. New titles stamped by the
cookie cutter get this contract from the scaffold.

## Report

`report.json` + `report.md` + boundary captures. The JSON carries a
`fixLedgerSequence` field written to be pasted into a fix-ledger
entry verbatim, with the honest grade.
