#!/usr/bin/env node
// Lineage pin — the submit gate.
//
// Prevents: QC audit #7/#8 — the wrong game built for two months
// (Voidstorm shipped as VOIDRUNNER) and the wrong-branch Kingdom APK
// the owner installed ("the complete wrong one"). A build whose bytes
// and package do not match the product's canon record DOES NOT SHIP.
// The refusal is mechanical, not a judgement call.
//
// Usage:
//   node pin-check.mjs --canon <ship-canon.json> --apk <app.apk> [--json]
// The canon file is the machine-readable companion of the product's
// CANON.md and carries: product, repo, branch, package, apk_sha256.
// Exit codes: 0 = pin holds, 1 = REFUSED (mismatch), 2 = unreadable input.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { packageNameFromApk } from "./axml.mjs";

export function checkPin(canon, apkBuffer) {
  const problems = [];
  const sha = createHash("sha256").update(apkBuffer).digest("hex");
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
    console.error("usage: pin-check.mjs --canon <ship-canon.json> --apk <app.apk> [--json]");
    process.exit(2);
  }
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
  const result = checkPin(canon, apk);
  if (json) console.log(JSON.stringify(result, null, 2));
  if (result.ok) {
    console.log(
      `LINEAGE PIN: PASS — ${apkPath} is the pinned build of ${canon.product} (package ${result.package}, sha256 ${result.sha256}).`
    );
    process.exit(0);
  }
  for (const p of result.problems) console.log(`LINEAGE PIN: REFUSED — ${p}`);
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
