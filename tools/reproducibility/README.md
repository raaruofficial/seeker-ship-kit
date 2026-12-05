# Reproducible-build probe — is "the pinned build" a well-defined byte string?

**Failure it prevents:** a lineage pin over a non-reproducible build.
If one commit builds to two different APKs, the sha256 in a canon
record names a coin flip, not a build — and the pin would refuse a
legitimate rebuild (or bless whichever bytes happened to be armed).
This probe is the pin's foundation check: build twice from the same
commit, compare bytes.

## Run it

```
node probe.mjs --a <first.apk> --b <second.apk>
```

- Exit 0 — byte-identical. The build is reproducible; a canon hash
  names exactly one byte string.
- Exit 1 — the builds DIFFER, and the probe names the differing
  inputs: each ZIP entry whose payload CRC/size changed, entries
  present in only one build, or — when every entry payload matches —
  a plain statement that the difference lives in the signing block /
  zip metadata outside the entries (regenerated debug keystore and
  embedded timestamps are the usual suspects).
- Exit 2 — an input could not be read.

## Discrimination proof

`self-test.mjs` freezes three cases before running: identical bytes
pass; a one-byte difference inside `classes.dex` is refused with
that entry named; an added entry is refused with that entry named.
CI (`.github/workflows/reproducibility.yml`) additionally builds the
scaffold twice from one commit and runs the probe on the real pair,
then runs the probe against a deliberately byte-flipped copy of the
first build, which must be refused.
