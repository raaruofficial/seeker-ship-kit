#!/usr/bin/env node
// Listing linter self-test — the discrimination proof.
//
// A linter that has never failed a bad listing has no verdict power.
// This test freezes the case list BEFORE running:
//   CASE 1 (known-bad):  fixtures/paper-moon-x-website.json — the actual
//          Paper Moon failure shape (QC audit #13): website field holds
//          an X profile. MUST FAIL, and the tripped rule MUST be
//          WEBSITE_IS_A_WEBSITE.
//   CASE 2 (known-good): fixtures/clean-listing.json — MUST PASS with
//          zero FAIL findings.
// Media files are generated fresh into a temp dir (512x512 icon PNG,
// 1080x2400 screenshot PNGs), so the test is hermetic.
// Exit 0 only if both cases discriminate as designed.

import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { lintListing } from "./lint-listing.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// --- minimal PNG writer (truecolor, no filtering) -------------------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
export function makePng(width, height, rgb = [0x2b, 0x6c, 0xb0]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = rgb[0];
    row[1 + x * 3 + 1] = rgb[1];
    row[1 + x * 3 + 2] = rgb[2];
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- stage fixtures + media ----------------------------------------
const work = mkdtempSync(join(tmpdir(), "ship-kit-lint-"));
mkdirSync(join(work, "media"), { recursive: true });
writeFileSync(join(work, "media", "icon.png"), makePng(512, 512));
for (const n of ["shot1.png", "shot2.png", "shot3.png", "shot4.png"]) {
  writeFileSync(join(work, "media", n), makePng(1080, 2400));
}
const badPath = join(work, "paper-moon-x-website.json");
const goodPath = join(work, "clean-listing.json");
copyFileSync(join(here, "fixtures", "paper-moon-x-website.json"), badPath);
copyFileSync(join(here, "fixtures", "clean-listing.json"), goodPath);

// --- run the frozen case list --------------------------------------
let failures = 0;

const bad = lintListing(badPath);
const badTripped = bad.findings.filter((f) => f.level === "FAIL").map((f) => f.rule);
if (bad.ok) {
  console.log("CASE 1 FAIL: the Paper Moon X-website fixture PASSED the linter — the rig has no verdict power.");
  failures++;
} else if (!badTripped.includes("WEBSITE_IS_A_WEBSITE")) {
  console.log(`CASE 1 FAIL: fixture failed, but for the wrong reason (tripped: ${badTripped.join(", ") || "none"}).`);
  failures++;
} else {
  console.log("CASE 1 PASS: Paper Moon X-website fixture refused, rule WEBSITE_IS_A_WEBSITE tripped as designed.");
}

const good = lintListing(goodPath);
if (!good.ok) {
  console.log(`CASE 2 FAIL: the clean fixture was refused (tripped: ${good.findings.map((f) => f.rule).join(", ")}).`);
  failures++;
} else {
  console.log("CASE 2 PASS: clean fixture passes with zero blocking findings.");
}

console.log(failures === 0 ? "LINTER SELF-TEST: DISCRIMINATION PROVEN (2/2 cases)." : "LINTER SELF-TEST: FAILED.");
process.exit(failures === 0 ? 0 : 1);
