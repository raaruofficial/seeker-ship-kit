#!/usr/bin/env node
// Listing linter — audits a dApp Store listing manifest against the
// store's rules as recorded in the estate's records (see rules.mjs).
//
// Prevents: QC audit #13 — Paper Moon rejected because its listing
// "website" field held an X profile. Listing truth is now audited
// against the real rules before any submission, mechanically.
//
// Usage:
//   node lint-listing.mjs <listing.json> [--canon <ship-canon.json>] [--json]
// With --canon, the MEDIA_MATCHES_PINNED_BUILD rule activates: the
// listing's media must hash to the canon's pinned media hashes, so a
// listing cannot carry screenshots from a different build than the
// one the lineage pin armed.
// Exit codes: 0 = pass (warnings allowed), 1 = at least one FAIL rule
// tripped, 2 = the listing (or canon) could not be read at all.

import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { RULES } from "./rules.mjs";

// Minimal image header reader (PNG IHDR + JPEG SOF) — no dependencies.
export function imageInfo(absPath) {
  let buf;
  try {
    buf = readFileSync(absPath);
  } catch {
    return null;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at bytes 16..24
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG: FF D8, walk segments to a SOF marker
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { format: "jpeg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
    return null;
  }
  return null;
}

export function lintListing(listingPath, opts = {}) {
  const abs = resolve(listingPath);
  const baseDir = dirname(abs);
  let listing;
  try {
    listing = JSON.parse(readFileSync(abs, "utf8"));
  } catch (e) {
    return { ok: false, unreadable: true, error: `cannot read listing '${listingPath}': ${e.message}`, findings: [] };
  }
  let canon = null;
  if (opts.canonPath) {
    try {
      canon = JSON.parse(readFileSync(resolve(opts.canonPath), "utf8"));
    } catch (e) {
      return { ok: false, unreadable: true, error: `cannot read canon '${opts.canonPath}': ${e.message}`, findings: [] };
    }
  }
  const ctx = {
    fileExists: (rel) => existsSync(resolve(baseDir, rel)),
    imageInfo: (rel) => imageInfo(resolve(baseDir, rel)),
    sha256File: (rel) => {
      try {
        return createHash("sha256").update(readFileSync(resolve(baseDir, rel))).digest("hex");
      } catch {
        return null;
      }
    },
    canon,
  };
  const findings = [];
  for (const rule of RULES) {
    const problem = rule.check(listing, ctx);
    if (problem) findings.push({ rule: rule.id, level: rule.level, message: problem });
  }
  const fails = findings.filter((f) => f.level === "FAIL");
  return { ok: fails.length === 0, findings, fails: fails.length, warns: findings.length - fails.length };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const canonIdx = args.indexOf("--canon");
  const canonPath = canonIdx >= 0 ? args[canonIdx + 1] : null;
  const target = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--canon");
  if (!target) {
    console.error("usage: lint-listing.mjs <listing.json> [--canon <ship-canon.json>] [--json]");
    process.exit(2);
  }
  const result = lintListing(target, { canonPath });
  if (result.unreadable) {
    console.error(`LISTING LINT: UNREADABLE — ${result.error}`);
    process.exit(2);
  }
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.findings.length === 0) {
    console.log(`LISTING LINT: PASS — ${target} trips no rules.`);
  } else {
    for (const f of result.findings) {
      console.log(`LISTING LINT: ${f.level} [${f.rule}] ${f.message}`);
    }
    console.log(
      result.ok
        ? `LISTING LINT: PASS with ${result.warns} warning(s).`
        : `LISTING LINT: FAIL — ${result.fails} blocking problem(s). Do not submit this listing.`
    );
  }
  process.exit(result.ok ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
