# Policy watch — the store's rules, under version control

**Failure it prevents:** the listing linter's rules are a snapshot of
the Solana dApp Store's requirements as recorded when the kit was
written. Stores move. If the Publisher Policy changes unnoticed, the
kit goes on blessing listings against yesterday's rules — the
silent-rot failure this whole kit exists to prevent, one level up.

## What it does

`watch.mjs` fetches the official sources, normalises them to text
(so page chrome — script payloads, asset hashes, deploy churn —
cannot drown the diff), hashes the text, snapshots it under
`snapshots/`, and diffs against the previous snapshot:

- **Publisher Policy** — https://legal.solanamobile.com/publisher-policy-web
  (the policy the dApp Store Developer Agreement incorporates)
- **Submit a New App** — https://docs.solanamobile.com/dapp-store/submit-new-app
  (submission requirements + the common rejection reasons)

```
node watch.mjs              fetch + compare (exit 3 when CHANGED, with the differing lines printed)
node watch.mjs --init       fetch + write the baseline snapshot
node watch.mjs --self-test  the normaliser's discrimination proof
```

Exit 0 = no change; exit 2 = a fetch failed or a page normalised to
a husk (the script refuses to snapshot an empty shell and call it a
policy); exit 3 = changed, with added/removed lines printed and a
standing instruction to review the linter's rules against them.

## Schedule

A weekly scheduled run executes the script in this repo. On NO
CHANGE it is silent. On CHANGED it surfaces the diff (and the new
snapshot is committed), so a human reviews
`tools/listing-linter/rules.mjs` against the new policy text before
the next submission. The schedule's verified status is recorded in
the fix-ledger entry for this tool — the script existing is not
proof the schedule runs, and this README does not claim it.

## Discrimination proof

`--self-test` freezes two cases: identical policy text under
different page chrome (script/style churn) must normalise to the
same hash — otherwise the watch cries wolf on every site deploy;
and one changed policy sentence must change the hash and be named
in the diff summary.
