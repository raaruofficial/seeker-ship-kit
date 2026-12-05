# Listing linter — the tool that would have caught the Paper Moon rejection before the store did

**Failure it prevents:** QC audit #13 (class E — listing truth
unaudited). Paper Moon's dApp Store listing was rejected because the
`website` field held an X (Twitter) profile. A social profile is not
a website; the store said so, after submission, at review speed.
This linter audits a listing manifest against the store's rules as
recorded in the estate's records, in milliseconds, before anything
is submitted.

**Rules (12):** required fields present and shaped; `website` must
be a real website — X/social profiles FAIL by name
(`WEBSITE_IS_A_WEBSITE`); icon exists and is a 512×512 PNG;
screenshots exist and meet the 720px minimum dimension; 4+
screenshots recommended; publisher name and email present and
shaped; package name well-formed; description lengths sane.

**Discrimination proof:** `fixtures/paper-moon-x-website.json` is
the actual failure shape — the linter MUST refuse it, naming the
website rule. `fixtures/clean-listing.json` must pass. The
self-test stages its own media hermetically and runs both:

```
node tools/listing-linter/self-test.mjs   # 2/2 or CI fails
node tools/listing-linter/lint-listing.mjs <listing.json>
```

Exit 0 = pass. Exit non-zero = refused, with each tripped rule
named in plain language.

Design law: a thin check over the listing manifest — it validates
the store's rules, it does not generate copy and it never edits the
listing to make it pass.
