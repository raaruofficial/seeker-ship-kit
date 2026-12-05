#!/usr/bin/env node
// Lineage pin — the submit gate.
//
// Prevents: QC audit #7/#8 — the wrong game built for two months
// (Voidstorm shipped as VOIDRUNNER) and the wrong-branch Kingdom APK
// the owner installed ("the complete wrong one"). A build whose bytes
// and package do not match the product's canon record DOES NOT SHIP.
// The refusal is mechanical, not a judgement call.
//
// v1.1 (the comb pass): the pin covers the whole RELEASE BUNDLE, not
// just the APK. A canon may also declare:
//   media: [{ path, sha256 }]  — listing media (icon, screenshots).
//          A screenshot from a different build than the pinned one
//          is the lineage sin in a prettier coat; it is refused here.
//   legal: [{ name, path, sha256 }] — the privacy / terms pages as
//          files in the bundle. They are pinned as FILES, never
//          fetched from URLs at gate time: a gate that depends on the
//          network cannot refuse deterministically.
//   first_screen: { surface, landmarks[] } — read by the reviewer
//          harness, ignored by this gate except for shape.
// Canons without media/legal (e.g. the VOIDRUNNER example) behave
// exactly as v1: APK hash + package only.
//
// Usage:
//   node pin-check.mjs --canon <ship-canon.json> --apk <app.apk>
//       [--bundle-dir <dir>] [--json]
// Bundle files resolve relative to --bundle-dir (default: the canon
// file's own directory).
// Exit codes: 0 = pin holds, 1 = REFUSED (mismatch), 2 = unreadable input.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { packageNameFromApk } from "./axml.mjs";

export function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function checkPin(canon, apkBuffer) {
  const problems = [];
  const sha = sha256Hex(apkBuffer);
  if (sha.toLowerCase() !== String(canon.apk_sha256).toLowerCase()) {
    problems.push(
      `hash mismatch — the APK's sha256 is ${sha}, but ${canon.product}'s canon record pins ${canon.apk_sha256}. ` +
        `These are different bytes from the build of record (${canon.repo} @ ${canon.branch}). Refusing: a wrong-lineage build must never reach the store.`
    );
  }
  let pkg = null;
  try {
    pkg = packageNameFromApk(apkBuffer);
  } catch (e) {
    problems.push(`package unreadable — ${e.message}. Refusing: an APK whose package cannot be proven is not the pinned build.`);
  }
  if (pkg && pkg !== canon.package) {
    problems.push(
      `package mismatch — the APK's package is '${pkg}', but the canon record pins '${canon.package}'. Refusing: this APK belongs to a different product line.`
    );
  }
  return { ok: problems.length === 0, sha256: sha, package: pkg, problems };
}

// The bundle-wide check. readBundleFile(relPath) must return a Buffer
// for the bundle member, or null when it cannot be read. Every member
// the canon declares is verified; a declared member that is missing
// is a refusal, not a skip — a gate that skips what it cannot find
// would pass a bundle with its screenshots quietly deleted.
export function checkBundle(canon, apkBuffer, readBundleFile) {
  const base = checkPin(canon, apkBuffer);
  const problems = [...base.problems];
  const checked = [{ kind: "apk", path: "(apk)", sha256: base.sha256 }];

  const verifyMember = (kind, label, entry) => {
    if (!entry || typeof entry.path !== "string" || typeof entry.sha256 !== "string") {
      problems.push(`${kind} entry malformed in canon — ${JSON.stringify(entry)}. Refusing: a canon entry that cannot name its bytes cannot pin them.`);
      return;
    }
    const buf = readBundleFile(entry.path);
    if (buf == null) {
      problems.push(
        `${kind} member missing — canon declares '${entry.path}' (${label}) but it cannot be read from the bundle. Refusing: a declared bundle member that is absent is not the pinned bundle.`
      );
      return;
    }
    const sha = sha256Hex(buf);
    checked.push({ kind, path: entry.path, sha256: sha });
    if (sha.toLowerCase() !== entry.sha256.toLowerCase()) {
      problems.push(
        `${kind} hash mismatch — '${entry.path}' (${label}) hashes to ${sha}, but the canon record pins ${entry.sha256}. ` +
          `These are not the bytes that were armed with this build. Refusing: bundle members ship with the pinned build or not at all.`
      );
    }
  };

  if (canon.media !== undefined) {
    if (!Array.isArray(canon.media)) problems.push("canon 'media' is not an array. Refusing: an unreadable bundle declaration cannot pin a bundle.");
    else for (const entry of canon.media) verifyMember("media", "listing media", entry);
  }
  if (canon.legal !== undefined) {
    if (!Array.isArray(canon.legal)) problems.push("canon 'legal' is not an array. Refusing: an unreadable bundle declaration cannot pin a bundle.");
    else for (const entry of canon.legal) verifyMember("legal", entry?.name ? `legal page '${entry.name}'` : "legal page", entry);
  }

  return { ok: problems.length === 0, sha256: base.sha256, package: base.package, checked, problems };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : null;
  };
  const canonPath = get("--canon");
  const apkPath = get("--apk");
  if (!canonPath || !apkPath) {
    console.error("usage: pin-check.mjs --canon <ship-canon.json> --apk <app.apk> [--bundle-dir <dir>] [--json]");
    process.exit(2);
  }
  const bundleDir = resolve(get("--bundle-dir") ?? dirname(resolve(canonPath)));
  let canon, apk;
  try {
    canon = JSON.parse(readFileSync(canonPath, "utf8"));
    apk = readFileSync(apkPath);
  } catch (e) {
    console.error(`LINEAGE PIN: UNREADABLE — ${e.message}`);
    process.exit(2);
  }
  for (const field of ["product", "repo", "branch", "package", "apk_sha256"]) {
    if (!canon[field]) {
      console.error(`LINEAGE PIN: UNREADABLE — canon file '${canonPath}' is missing '${field}'. A canon record that cannot name its build cannot pin one.`);
      process.exit(2);
    }
  }
  const readBundleFile = (rel) => {
    try {
      return readFileSync(resolve(bundleDir, rel));
    } catch {
      return null;
    }
  };
  const result = checkBundle(canon, apk, readBundleFile);
  if (json) console.log(JSON.stringify(result, null, 2));
  if (result.ok) {
    console.log(
      `LINEAGE PIN: PASS — ${apkPath} is the pinned build of ${canon.product} (package ${result.package}, sha256 ${result.sha256}); ${result.checked.length} bundle member(s) verified.`
    );
    process.exit(0);
  }
  for (const p of result.problems) console.log(`LINEAGE PIN: REFUSED — ${p}`);
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
