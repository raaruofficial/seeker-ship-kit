# CANON — {{TITLE_NAME}}

The lineage record for this title. The lineage pin
(`tools/lineage-pin` in the Seeker Ship Kit) refuses any APK whose
hash or package does not match this file's machine-readable twin,
`ship-canon.json`. Keep the two in step; when they disagree, the
JSON is what the gate reads and this file is what humans audit.

| Field | Value |
|---|---|
| Product | {{TITLE_NAME}} |
| Repo | {{REPO}} |
| Branch of record | main |
| Package | {{PACKAGE}} |
| Armed APK sha256 | _fill in when the first submission candidate is built — never before_ |
| First screen | _the surface a reviewer must land on, and its verbatim landmark text — the reviewer harness asserts the installed build opens HERE (QC audit #6: an APK "verified" by contents that opened as a forum)_ |
| Listing media | _every icon/screenshot, hash-pinned in `ship-canon.json` as armed with the build_ |
| Legal pages | _privacy + terms as files in this repo, hash-pinned the same way — never URLs the gate would have to fetch_ |

## Rules of this record

- One product, one canon. A build from another repo, another
  branch, or another package is a different product until this
  file says otherwise — that confusion is QC audit #7/#8 (two
  months spent on the wrong game's build; a wrong-branch APK
  presented as "the complete wrong one").
- The sha256 is updated ONLY when a new submission candidate is
  deliberately armed, in the same commit that arms it.
- The pin covers the whole bundle: APK, listing media, and legal
  pages. Media or legal bytes that were not armed with the build
  are refused, and a declared member missing from the bundle is
  refused — nothing ships on a partial bundle.
- Nothing is "the build" because a chat said so. It is the build
  when the pin passes against this record.
