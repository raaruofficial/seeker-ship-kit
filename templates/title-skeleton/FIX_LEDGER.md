# Fix-ledger conventions — {{TITLE_NAME}}

Every shipped fix or change to this title gets ONE entry in the
estate fix-ledger (`~/workspace/fix-ledger/ledger.jsonl`, held by
the estate — not in this repo) carrying:

- `item` — what changed, in one line
- `sequence` — the exact user sequence that proves it (the taps and
  screens, not "tested the flow")
- `surface` — the surface the proof ran on (emulator / CI / server /
  the owner's device)
- `proof` — what the capture or log actually showed
- `status` — one of the grades below, quoted exactly
- `ts` — when the proof ran

## Grades (quote verbatim, never upgrade)

| Grade | Meaning |
|---|---|
| `SHIPPED-UNPROVEN` | Code shipped; no proof capture yet. |
| `EMULATION-PROVEN` | Proven on an emulator capture, reviewed to its last frame. The ceiling for anything the reviewer harness reports. |
| `CI-PROVEN` | Proven by a CI run (build, self-test, discrimination test). |
| `SERVER-PROVEN` | Proven against the live server. |
| `DEVICE-CONFIRMED` | Proven on the target device itself. Only a device capture earns this. |
| `DEVICE-FAILED` | A device capture disproved it — this REOPENS the item everywhere it was claimed closed. |
| `SOURCE-ONLY` | Read in source only; no run of any kind. |
| `SUPERSEDED` | Replaced by a later entry. |

## Rules

- The builder never certifies its own work. A second pair of eyes
  (or the harness, or CI) grades the proof.
- No fix is reported as fixed without a capture reviewed to its
  LAST frame.
- Proofs run at the tier the claim is about. A fixture-wallet proof
  does not prove the owner's tier; an emulator proof does not prove
  the device.
