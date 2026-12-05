#!/usr/bin/env node
// Lineage pin self-test — the discrimination proof.
//
// Frozen case list, written before the run:
//   CASE 1 (pinned build): a synthetic APK whose sha256 and package
//          match its canon record MUST PASS.
//   CASE 2 (wrong bytes): the same canon against a tampered APK (one
//          byte flipped) MUST be REFUSED for hash mismatch.
//   CASE 3 (wrong product): a canon naming a different package MUST
//          be REFUSED for package mismatch.
// The synthetic APK is built here (zip + binary AndroidManifest.xml
// written by this file), so the test is hermetic and exercises the
// same AXML parser the gate uses on real APKs.

import { createHash } from "node:crypto";
import { checkPin } from "./pin-check.mjs";
import { packageNameFromApk } from "./axml.mjs";

// --- CRC32 (for the zip writer) ------------------------------------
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

// --- binary AndroidManifest.xml writer ------------------------------
function buildManifestAxML(packageName) {
  const strings = ["manifest", "package", packageName];
  // string pool (UTF-16)
  const headerSize = 28;
  const stringsStart = headerSize + strings.length * 4;
  const encoded = strings.map((s) => {
    const b = Buffer.alloc(2 + s.length * 2 + 2);
    b.writeUInt16LE(s.length, 0);
    b.write(s, 2, "utf16le");
    return b;
  });
  const poolSize = stringsStart + encoded.reduce((n, b) => n + b.length, 0);
  const pool = Buffer.alloc(poolSize);
  pool.writeUInt16LE(0x0001, 0);
  pool.writeUInt16LE(headerSize, 2);
  pool.writeUInt32LE(poolSize, 4);
  pool.writeUInt32LE(strings.length, 8);
  pool.writeUInt32LE(0, 12); // styleCount
  pool.writeUInt32LE(0, 16); // flags: UTF-16
  pool.writeUInt32LE(stringsStart, 20);
  pool.writeUInt32LE(0, 24); // stylesStart
  let off = 0;
  encoded.forEach((b, i) => {
    pool.writeUInt32LE(off, headerSize + i * 4);
    b.copy(pool, stringsStart + off);
    off += b.length;
  });
  // start element <manifest package="...">
  const elSize = 16 + 20 + 20;
  const el = Buffer.alloc(elSize);
  el.writeUInt16LE(0x0102, 0);
  el.writeUInt16LE(16, 2);
  el.writeUInt32LE(elSize, 4);
  el.writeUInt32LE(0, 8); // lineNumber
  el.writeInt32LE(-1, 12); // comment
  el.writeInt32LE(-1, 16); // ns
  el.writeUInt32LE(0, 20); // name -> "manifest"
  el.writeUInt16LE(20, 24); // attributeStart
  el.writeUInt16LE(20, 26); // attributeSize
  el.writeUInt16LE(1, 28); // attributeCount
  // attribute at 36
  el.writeInt32LE(-1, 36); // ns
  el.writeUInt32LE(1, 40); // name -> "package"
  el.writeUInt32LE(2, 44); // rawValue -> package string
  el.writeUInt16LE(8, 48); // typed value size
  el.writeUInt8(0, 50); // res0
  el.writeUInt8(0x03, 51); // dataType: STRING
  el.writeUInt32LE(2, 52); // data -> package string
  // file header
  const total = 8 + poolSize + elSize;
  const file = Buffer.alloc(total);
  file.writeUInt16LE(0x0003, 0);
  file.writeUInt16LE(8, 2);
  file.writeUInt32LE(total, 4);
  pool.copy(file, 8);
  el.copy(file, 8 + poolSize);
  return file;
}

// --- stored-zip writer ----------------------------------------------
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

// --- frozen cases ----------------------------------------------------
const PKG = "com.example.pinned";
const apk = buildZip([["AndroidManifest.xml", buildManifestAxML(PKG)]]);
const sha = createHash("sha256").update(apk).digest("hex");
const canon = {
  product: "Pin Test Product",
  repo: "raaruofficial/pin-test",
  branch: "main",
  package: PKG,
  apk_sha256: sha,
};

let failures = 0;
const parsed = packageNameFromApk(apk);
if (parsed !== PKG) {
  console.log(`PARSER FAIL: synthetic manifest package read as '${parsed}', expected '${PKG}'.`);
  failures++;
}

const c1 = checkPin(canon, apk);
if (!c1.ok) {
  console.log(`CASE 1 FAIL: the pinned build was refused (${c1.problems.join(" ")}).`);
  failures++;
} else console.log("CASE 1 PASS: pinned build passes the gate.");

const tampered = Buffer.from(apk);
tampered[tampered.length - 30] ^= 0xff;
const c2 = checkPin(canon, tampered);
if (c2.ok || !c2.problems.some((p) => p.includes("hash mismatch"))) {
  console.log("CASE 2 FAIL: tampered APK was not refused for hash mismatch.");
  failures++;
} else console.log("CASE 2 PASS: tampered APK refused — hash mismatch named.");

const c3 = checkPin({ ...canon, package: "com.example.other" }, apk);
if (c3.ok || !c3.problems.some((p) => p.includes("package mismatch"))) {
  console.log("CASE 3 FAIL: wrong-package canon was not refused for package mismatch.");
  failures++;
} else console.log("CASE 3 PASS: wrong-package canon refused — package mismatch named.");

console.log(failures === 0 ? "PIN SELF-TEST: DISCRIMINATION PROVEN (3/3 cases)." : "PIN SELF-TEST: FAILED.");
process.exit(failures === 0 ? 0 : 1);
