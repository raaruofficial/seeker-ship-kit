# Lineage pin — the gate that refuses the wrong build

**Failures it prevents:** QC audit #7 and #8 (class C — wrong
lineage). Two months of work once went to Voidstorm while everyone
believed it was VOIDRUNNER, and a wrong-branch Kingdom APK was once
presented as "the complete wrong one." Both happened because "the
build" was whatever file someone pointed at. The pin makes the
build a checked fact instead: an APK is the submission candidate
only when its sha256 AND its manifest package match the product's
canon record.

**How it works:** `pin-check.mjs` reads a canon JSON
(`product / repo / branch / package / apk_sha256`), hashes the APK,
and parses the package name out of its binary `AndroidManifest.xml`
with a dependency-free AXML reader (`axml.mjs`). Mismatch on either
leg → exit 1 with the plain-language reason. Unreadable input →
exit 2. Match → exit 0.

```
node tools/lineage-pin/pin-check.mjs <ship-canon.json> <candidate.apk>
node tools/lineage-pin/self-test.mjs   # 3/3 or CI fails
```

**Discrimination proof:** the self-test builds synthetic APKs and
requires: matching canon passes; wrong hash refused; wrong package
refused. Proven against reality too: the VOIDRUNNER armed APK
(sha256 `019aa7ec…`, package `com.voidrunner.app`) passes against
`examples/voidrunner/ship-canon.json`, and a different VOIDRUNNER
APK is refused for hash mismatch. The APK itself is never committed
to this repo — the canon records its hash, which is the point.

Design law: a thin check over the store's own identity facts (hash
+ package). It signs nothing, builds nothing, and cannot be talked
into passing.
