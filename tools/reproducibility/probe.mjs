#!/usr/bin/env node
// Reproducible-build probe — build the same commit twice and demand
// the same bytes.
//
// Why: the lineage pin is only as strong as the build behind it. If
// building one commit twice yields two different APKs, "the pinned
// build" is not a well-defined thing, and any hash recorded in a
// canon is a coin flip. This probe compares two APKs of (allegedly)
// the same build: identical hashes pass; differing hashes FAIL with
// the differing ZIP entries NAMED — entry payload CRC/size, or, when
// every entry matches, the difference is localised to signing / zip
// metadata outside the entry payloads. It never silently passes a
// difference and never reports a difference it cannot localise.
//
//   node probe.mjs --a <first.apk> --b <second.apk> [--json]
// Exit codes: 0 = byte-identical, 1 = DIFFER (named), 2 = unreadable.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

// Minimal ZIP central-directory reader: name -> { crc, compSize, size }.
export function zipEntries(buf) {
  // Find the End Of Central Directory record (scan the tail window).
  let eocd = -1;
  const windowStart = Math.max(0, buf.length - 65_557);
  for (let i = buf.length - 22; i >= windowStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("no ZIP end-of-central-directory record — not a readable APK/zip");
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error(`central directory entry ${n} has a bad signature`);
    const crc = buf.readUInt32LE(off + 16);
    const compSize = buf.readUInt32LE(off + 20);
    const size = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const name = buf.toString("utf8", off + 46, off + 46 + nameLen);
    entries.set(name, { crc: crc.toString(16).padStart(8, "0"), compSize, size });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export function compareBuilds(aBuf, bBuf) {
  const shaA = sha256Hex(aBuf);
  const shaB = sha256Hex(bBuf);
  if (shaA === shaB) return { identical: true, sha256: shaA, differences: [] };
  const differences = [];
  let ea, eb;
  try {
    ea = zipEntries(aBuf);
  } catch (e) {
    return { identical: false, sha256: shaA, sha256Other: shaB, differences: [`first file unreadable as a zip: ${e.message}`] };
  }
  try {
    eb = zipEntries(bBuf);
  } catch (e) {
    return { identical: false, sha256: shaA, sha256Other: shaB, differences: [`second file unreadable as a zip: ${e.message}`] };
  }
  for (const [name, a] of ea) {
    const b = eb.get(name);
    if (!b) differences.push(`entry only in first build: ${name}`);
    else if (a.crc !== b.crc || a.compSize !== b.compSize || a.size !== b.size)
      differences.push(
        `entry differs: ${name} (crc ${a.crc} vs ${b.crc}, compressed ${a.compSize} vs ${b.compSize}, size ${a.size} vs ${b.size})`
      );
  }
  for (const name of eb.keys()) if (!ea.has(name)) differences.push(`entry only in second build: ${name}`);
  if (differences.length === 0) {
    differences.push(
      "every ZIP entry payload is identical, yet the file hashes differ — the difference lives outside the entry payloads: " +
        "the APK signing block, zip metadata (timestamps / extra fields / ordering), or alignment padding. " +
        "Usual suspects: a regenerated debug keystore (signing), or a build step embedding a timestamp outside the entries."
    );
  }
  return { identical: false, sha256: shaA, sha256Other: shaB, differences };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : null;
  };
  const aPath = get("--a");
  const bPath = get("--b");
  if (!aPath || !bPath) {
    console.error("usage: probe.mjs --a <first.apk> --b <second.apk> [--json]");
    process.exit(2);
  }
  let a, b;
  try {
    a = readFileSync(aPath);
    b = readFileSync(bPath);
  } catch (e) {
    console.error(`REPRODUCIBILITY PROBE: UNREADABLE — ${e.message}`);
    process.exit(2);
  }
  const result = compareBuilds(a, b);
  if (json) console.log(JSON.stringify(result, null, 2));
  if (result.identical) {
    console.log(`REPRODUCIBILITY PROBE: PASS — both builds hash to ${result.sha256}. The pinned build is a well-defined byte string.`);
    process.exit(0);
  }
  console.log(`REPRODUCIBILITY PROBE: DIFFER — first ${result.sha256}, second ${result.sha256Other}. This commit does not build reproducibly; the differing inputs are:`);
  for (const d of result.differences) console.log(`  - ${d}`);
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
