#!/usr/bin/env node
// Reproducibility probe self-test — the discrimination proof.
//
// Frozen case list, written before the run:
//   CASE 1 (same bytes): a synthetic zip compared with itself MUST
//          be reported identical.
//   CASE 2 (one byte flipped inside an entry): MUST be reported
//          DIFFER, and the differing entry MUST be named.
//   CASE 3 (entry added): MUST be reported DIFFER, naming the entry
//          that exists in only one build.
// The zips are built here (stored entries), so the test is hermetic
// and exercises the same central-directory reader the probe uses on
// real APKs.

import { compareBuilds } from "./probe.mjs";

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
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cdStart = offset;
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdStart, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

let failures = 0;
const apk = buildZip([
  ["AndroidManifest.xml", Buffer.from("manifest-bytes")],
  ["classes.dex", Buffer.from("dex-bytes-0123456789")],
]);

const c1 = compareBuilds(apk, Buffer.from(apk));
if (!c1.identical) {
  console.log("CASE 1 FAIL: identical bytes were reported as different.");
  failures++;
} else console.log("CASE 1 PASS: identical builds reported identical.");

// Rebuild the zip with one payload byte flipped, so the entry CRC
// reflects the new bytes — exactly as a genuinely different build
// would present itself to the probe.
const apk2 = buildZip([
  ["AndroidManifest.xml", Buffer.from("manifest-bytes")],
  ["classes.dex", Buffer.from("dex-bytes-0123456789").map((b, i) => (i === 3 ? b ^ 0xff : b))],
]);
const c2 = compareBuilds(apk, apk2);
if (c2.identical || !c2.differences.some((d) => d.includes("entry differs: classes.dex"))) {
  console.log(`CASE 2 FAIL: a build differing in classes.dex was not named (${JSON.stringify(c2.differences)}).`);
  failures++;
} else console.log("CASE 2 PASS: differing build refused — entry classes.dex named.");

const apk3 = buildZip([
  ["AndroidManifest.xml", Buffer.from("manifest-bytes")],
  ["classes.dex", Buffer.from("dex-bytes-0123456789")],
  ["assets/extra.txt", Buffer.from("surprise")],
]);
const c3 = compareBuilds(apk, apk3);
if (c3.identical || !c3.differences.some((d) => d.includes("entry only in second build: assets/extra.txt"))) {
  console.log(`CASE 3 FAIL: an added entry was not named (${JSON.stringify(c3.differences)}).`);
  failures++;
} else console.log("CASE 3 PASS: added entry named — assets/extra.txt.");

console.log(failures === 0 ? "PROBE SELF-TEST: DISCRIMINATION PROVEN (3/3 cases)." : "PROBE SELF-TEST: FAILED.");
process.exit(failures === 0 ? 0 : 1);
