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

## Rules of this record

- One product, one canon. A build from another repo, another
  branch, or another package is a different product until this
  file says otherwise — that confusion is QC audit #7/#8 (two
  months spent on the wrong game's build; a wrong-branch APK
  presented as "the complete wrong one").
- The sha256 is updated ONLY when a new submission candidate is
  deliberately armed, in the same commit that arms it.
- Nothing is "the build" because a chat said so. It is the build
  when the pin passes against this record.
