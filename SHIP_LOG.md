# Ship log — what the cookie cutter actually saves, measured

The kit's reason to exist is time: stamp → submittable, faster than
deriving the pipeline by hand. This log is where that claim is
proven or dies. Every title stamped from the kit adds a row when it
is stamped and completes the row when it first reaches
**submittable** (all pipeline stages green: build → harness →
linter → pin; submission itself still waits on the owner's fire
word).

Rules for this log:

- Elapsed is wall-clock from stamp to submittable, recorded when it
  happens. Estimates and reconstructions are marked as such — a
  number nobody measured does not go in the elapsed column.
- If a title's row is never completed, that is data too: the row
  stays, marked STALLED with the reason.
- Two kit-era titles without a measurable improvement over the
  baseline pattern is the kit's delete-law review trigger
  (README: a tool unused by the next two submissions gets deleted).

| Title | Stamped | Submittable | Elapsed | Kit version | Notes |
|---|---|---|---|---|---|
| VOIDRUNNER | — (pre-kit) | 2026-12-04 | BASELINE (pre-kit) — exact hours unknown; the run stretched from the v1.0.12 store rejection (2026-11-01) through a wrong-game rebuild and the armed submission run completed 2026-12-04. No number is invented for it | none (pre-kit) | Armed APK sha256 `019aa7ec…` (canon: `examples/voidrunner/`). The scar-ridden reference run every kit-era title is compared against |
| Kit Demo (throwaway stamp, CI only) | 2026-12-05 | 2026-12-05 | 52 seconds, CI-run scope only — stamp → lint → canon consistency → fresh build inside one GitHub Actions run (`cookie-cutter` run 47510682938, 10:41:44Z→10:42:36Z). Proves the stamp is internally consistent and builds; it is NOT a stamp-to-submittable time (no harness, no pin arming, no human fill-in) | 1.0 | First kit-era entry. The honest comparison starts with the first real title |

## How to add a row

1. At stamp time: add the row with the stamp date and kit version.
2. At submittable: fill in the date and the elapsed wall-clock, and
   say in Notes what actually consumed the time (the kit's next
   comb pass works from those notes, not from vibes).
