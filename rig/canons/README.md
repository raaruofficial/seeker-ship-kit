# Rig canons — identity records for test equipment

These are `ship-canon.json` records for the rig's own dApps, used by
the reviewer harness's first-screen identity leg. They declare the
package and the first screen a build of that name must open on —
nothing more:

- `apk_sha256` stays zeroed. Rig builds are test equipment, never
  submission candidates; pinning their hashes would be theatre.
- `dapp-wrongscreen.json` deliberately declares the CONFORMING
  product home ("Rig Dapp — Conforming" / "Run full flow") for a
  build that actually opens as a forum. The canon is the
  expectation; the module is the violation. That mismatch is the
  QC #6 failure shape, and the harness must refuse it by name.
