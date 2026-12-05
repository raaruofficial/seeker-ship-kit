#!/usr/bin/env node
// Seeker Ship Kit — cookie cutter.
//
//   node bin/new-title.mjs "<Title Name>" [--slug <slug>] [--package <pkg>] [--out <dir>]
//
// Stamps a new Seeker title repo from the kit:
//   - the fixed scaffold (defects corrected) with the package renamed
//   - CANON.md + ship-canon.json (the lineage record the pin checks)
//   - listing.json (a clean listing the linter passes — fill it in
//     truthfully; the linter will refuse the known-bad shapes)
//   - .github/workflows/ship.yml wiring build → harness → linter → pin
//   - FIX_LEDGER.md (the estate's proof conventions)
//   - README.md walking stamp → build → verify → submit
//
// The stamp is the start of the pipeline, not a shortcut around it:
// nothing here marks anything proven. The new repo's own CI earns
// the grades.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

// Minimal true PNG writer for placeholder media: a fresh stamp must
// pass its own listing linter end-to-end, and the linter checks real
// dimensions (icon 512x512, screenshots >= 720px). Placeholders are
// solid-colour and obviously replaceable — real art is the title's
// own work, never the stamp's.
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
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function solidPng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = rgb[0];
    row[1 + x * 3 + 1] = rgb[1];
    row[1 + x * 3 + 2] = rgb[2];
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const positional = process.argv.slice(2).filter((a, i, arr) => !a.startsWith("--") && (i === 0 || !arr[i - 1].startsWith("--")));
const titleName = positional[0];
if (!titleName) {
  console.error('usage: new-title.mjs "<Title Name>" [--slug <slug>] [--package <pkg>] [--out <dir>]');
  process.exit(2);
}
const slug = arg("slug", titleName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
const pkg = arg("package", `com.raaru.${slug.replace(/-/g, "")}`);
const outDir = resolve(arg("out", slug));

if (existsSync(outDir) && readdirSync(outDir).length > 0) {
  console.error(`refusing to stamp into a non-empty directory: ${outDir}`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const replacements = new Map([
  ["{{TITLE_NAME}}", titleName],
  ["{{TITLE_SLUG}}", slug],
  ["{{PACKAGE}}", pkg],
  ["{{REPO}}", `raaruofficial/${slug}`],
]);

const TEXT_RE = /\.(md|json|yml|yaml|kts|kt|xml|properties|gitignore|txt)$/;

function stampFile(src, dest) {
  const raw = readFileSync(src);
  if (!TEXT_RE.test(src) && !src.endsWith("gradlew")) {
    writeFileSync(dest, raw); // binaries (gradle-wrapper.jar) pass through untouched
    return;
  }
  let text = raw.toString("utf8");
  for (const [k, v] of replacements) text = text.split(k).join(v);
  writeFileSync(dest, text);
}

function stampTree(srcDir, destDir, skip = () => false) {
  mkdirSync(destDir, { recursive: true });
  for (const entry of readdirSync(srcDir)) {
    const s = join(srcDir, entry);
    const d = join(destDir, entry);
    if (skip(s)) continue;
    if (statSync(s).isDirectory()) stampTree(s, d, skip);
    else stampFile(s, d);
  }
}

// 1. The fixed scaffold.
stampTree(join(kitRoot, "scaffold"), outDir, (p) =>
  /(^|\/)(build|\.gradle|\.git)(\/|$)/.test(p) || p.endsWith(".apk")
);

// 2. The title skeleton overlay (canon, listing, CI, ledger, README).
stampTree(join(kitRoot, "templates/title-skeleton"), outDir);

// 2b. Placeholder listing media at the store's real dimensions, so
// the stamped listing passes the linter before real art exists.
const mediaDir = join(outDir, "media");
mkdirSync(mediaDir, { recursive: true });
writeFileSync(join(mediaDir, "icon.png"), solidPng(512, 512, [0x33, 0x66, 0x99]));
for (let i = 1; i <= 4; i++) {
  writeFileSync(join(mediaDir, `shot${i}.png`), solidPng(1080, 1920, [0x22 + i * 8, 0x44, 0x66]));
}

// 3. Rename the Kotlin package: move the source tree, rewrite refs.
const oldPkg = "com.raaru.shipkit.scaffold";
if (pkg !== oldPkg) {
  const oldPath = join(outDir, "app/src/main/java", ...oldPkg.split("."));
  const newPath = join(outDir, "app/src/main/java", ...pkg.split("."));
  if (existsSync(oldPath)) {
    mkdirSync(dirname(newPath), { recursive: true });
    cpSync(oldPath, newPath, { recursive: true });
    rmSync(join(outDir, "app/src/main/java/com/raaru/shipkit"), { recursive: true, force: true });
  }
}

function rewriteTree(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      if (entry === "build" || entry === ".gradle") continue;
      rewriteTree(p);
      continue;
    }
    if (!TEXT_RE.test(entry)) continue;
    let text = readFileSync(p, "utf8");
    const before = text;
    text = text.split(oldPkg).join(pkg);
    text = text.split("ship-kit-scaffold").join(slug);
    text = text.split("Ship Kit Scaffold").join(titleName);
    if (text !== before) writeFileSync(p, text);
  }
}
rewriteTree(outDir);

console.log(`stamped "${titleName}" → ${outDir}`);
console.log(`  package: ${pkg}`);
console.log(`  repo:    raaruofficial/${slug} (create it PUBLIC, then push)`);
console.log(`  next:    fill in CANON.md + listing.json truthfully, then let ship.yml run.`);
