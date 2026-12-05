#!/usr/bin/env node
// Policy watch — the store's rules, under version control.
//
// Failure it prevents: the listing linter's rules are a snapshot of
// the Solana dApp Store's requirements as recorded when the kit was
// written. Stores move. If the Publisher Policy changes and nobody
// notices, the kit keeps blessing listings against yesterday's
// rules — a silent rot of exactly the kind this kit exists to kill.
//
// This script fetches the official sources, normalises them to
// text (so asset hashes and page chrome do not churn the diff),
// hashes and snapshots the text in this repo, and diffs against the
// previous snapshot. A weekly scheduled run files the new snapshot
// and surfaces any change; silence means no change.
//
// Sources (official Solana Mobile properties):
//   - Publisher Policy — legal.solanamobile.com/publisher-policy-web
//     (the policy the Developer Agreement incorporates)
//   - "Submit a New App" — docs.solanamobile.com/dapp-store/submit-new-app
//     (the submission requirements + common rejection reasons)
//
//   node watch.mjs            fetch + compare (exit 3 when changed)
//   node watch.mjs --init     fetch + write the baseline snapshot
//   node watch.mjs --self-test  prove the normaliser discriminates
// Exit codes: 0 = no change, 2 = fetch/normalise failure, 3 = CHANGED.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const snapshotsDir = resolve(here, "snapshots");
const latestPath = resolve(here, "latest.json");

export const SOURCES = [
  { id: "publisher-policy", url: "https://legal.solanamobile.com/publisher-policy-web" },
  { id: "submit-new-app", url: "https://docs.solanamobile.com/dapp-store/submit-new-app" },
];

// HTML → stable text: drop script/style/noscript payloads (Next.js
// flight data churns per deploy and would drown the diff), strip
// tags, decode the common entities, collapse whitespace, and put
// block boundaries on their own lines so diffs read as prose.
export function normalize(html) {
  let s = String(html);
  s = s.replace(/<script[\s\S]*?<\/script>/gi, " ");
  s = s.replace(/<style[\s\S]*?<\/style>/gi, " ");
  s = s.replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer|ul|ol|table)>/gi, "\n");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<[^>]+>/g, " ");
  s = s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&ldquo;/g, "“")
    .replace(/&rdquo;/g, "”")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–");
  const lines = s
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0);
  return lines.join("\n") + "\n";
}

export function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

// Line-level diff summary: counts + the first few changed lines,
// enough for a human to judge whether the linter's rules are
// affected without reading two whole policies.
export function diffSummary(oldText, newText, maxShow = 12) {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const oldSet = new Map();
  for (const l of oldLines) oldSet.set(l, (oldSet.get(l) ?? 0) + 1);
  const added = [];
  for (const l of newLines) {
    const n = oldSet.get(l) ?? 0;
    if (n > 0) oldSet.set(l, n - 1);
    else added.push(l);
  }
  const newSet = new Map();
  for (const l of newLines) newSet.set(l, (newSet.get(l) ?? 0) + 1);
  const removed = [];
  for (const l of oldLines) {
    const n = newSet.get(l) ?? 0;
    if (n > 0) newSet.set(l, n - 1);
    else removed.push(l);
  }
  return {
    addedCount: added.length,
    removedCount: removed.length,
    addedSample: added.slice(0, maxShow),
    removedSample: removed.slice(0, maxShow),
  };
}

async function fetchText(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": "seeker-ship-kit policy-watch (estate tooling; weekly diff of public policy pages)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function run(init) {
  mkdirSync(snapshotsDir, { recursive: true });
  const prev = existsSync(latestPath) ? JSON.parse(readFileSync(latestPath, "utf8")) : { sources: {} };
  const next = { generated_at: new Date().toISOString(), sources: {} };
  let anyChanged = false;
  for (const src of SOURCES) {
    let html;
    try {
      html = await fetchText(src.url);
    } catch (e) {
      console.error(`POLICY WATCH: FETCH FAILED — ${src.id} (${src.url}): ${e.message}`);
      process.exit(2);
    }
    const text = normalize(html);
    if (text.length < 500) {
      console.error(`POLICY WATCH: FETCH FAILED — ${src.id} normalised to ${text.length} chars; the page shape changed under the normaliser. Refusing to snapshot a husk.`);
      process.exit(2);
    }
    const sha = sha256Hex(text);
    const snapName = `${src.id}-${sha.slice(0, 12)}.txt`;
    const prevEntry = prev.sources?.[src.id];
    next.sources[src.id] = { url: src.url, sha256: sha, snapshot: `snapshots/${snapName}`, chars: text.length };
    if (!prevEntry) {
      writeFileSync(resolve(snapshotsDir, snapName), text);
      console.log(`POLICY WATCH: BASELINE — ${src.id} snapshotted (${text.length} chars, sha256 ${sha.slice(0, 12)}…).`);
      continue;
    }
    if (prevEntry.sha256 === sha) {
      console.log(`POLICY WATCH: NO CHANGE — ${src.id} (sha256 ${sha.slice(0, 12)}…).`);
      continue;
    }
    anyChanged = true;
    const oldText = readFileSync(resolve(here, prevEntry.snapshot), "utf8");
    writeFileSync(resolve(snapshotsDir, snapName), text);
    const d = diffSummary(oldText, text);
    console.log(`POLICY WATCH: CHANGED — ${src.id}: ${d.addedCount} line(s) added, ${d.removedCount} line(s) removed (sha ${prevEntry.sha256.slice(0, 12)}… → ${sha.slice(0, 12)}…).`);
    for (const l of d.removedSample) console.log(`  - ${l}`);
    for (const l of d.addedSample) console.log(`  + ${l}`);
    console.log(`  → Review the listing linter's rules (tools/listing-linter/rules.mjs) against this change before the next submission.`);
  }
  writeFileSync(latestPath, JSON.stringify(next, null, 2) + "\n");
  if (anyChanged && !init) process.exit(3);
  process.exit(0);
}

function selfTest() {
  // Frozen cases: (1) identical content under different page chrome
  // (script payload + asset churn) MUST normalise identically;
  // (2) one changed policy sentence MUST change the hash and be
  // named by the diff summary.
  const pageA = `<html><head><style>.x{color:red}</style><script>self.__next_f.push([1,"deploy-A"])</script></head><body><h1>Publisher Policy</h1><p>Apps must not mislead users.</p><p>Icons are 512 by 512.</p></body></html>`;
  const pageB = `<html><head><style>.y{color:blue}</style><script>self.__next_f.push([1,"deploy-B-different"])</script></head><body><h1>Publisher Policy</h1><p>Apps must not mislead users.</p><p>Icons are 512 by 512.</p></body></html>`;
  const pageC = `<html><body><h1>Publisher Policy</h1><p>Apps must not mislead users.</p><p>Icons are 1024 by 1024.</p></body></html>`;
  let failures = 0;
  const na = normalize(pageA);
  const nb = normalize(pageB);
  if (na !== nb || sha256Hex(na) !== sha256Hex(nb)) {
    console.log("CASE 1 FAIL: page chrome churn (script/style) leaked into the normalised text — the watch would cry wolf on every deploy.");
    failures++;
  } else console.log("CASE 1 PASS: chrome churn normalises away — identical policy text, identical hash.");
  const nc = normalize(pageC);
  const d = diffSummary(na, nc);
  if (sha256Hex(na) === sha256Hex(nc) || !d.addedSample.some((l) => l.includes("1024"))) {
    console.log("CASE 2 FAIL: a changed policy sentence was not detected/named.");
    failures++;
  } else console.log("CASE 2 PASS: changed policy sentence detected and named by the diff ('Icons are 1024 by 1024.').");
  console.log(failures === 0 ? "POLICY WATCH SELF-TEST: DISCRIMINATION PROVEN (2/2 cases)." : "POLICY WATCH SELF-TEST: FAILED.");
  process.exit(failures === 0 ? 0 : 1);
}

const args = process.argv.slice(2);
if (args.includes("--self-test")) selfTest();
else run(args.includes("--init"));
