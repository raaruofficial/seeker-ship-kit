#!/usr/bin/env node
// Coverage ledger validator — keeps COVERAGE.md / coverage.json
// honest over time.
//
// The ledger's whole value is that it cannot quietly rot: this
// check fails CI when an instance goes missing, when a COVERED row
// names a check whose file does not exist in the repo, when an
// UNCOVERED row loses its reason, or when the summary counts stop
// matching the rows. It validates the LEDGER, never the claims —
// the discrimination proofs live in each tool's own self-test.
//
//   node check-coverage.mjs [--json]
// Exit codes: 0 = ledger consistent, 1 = inconsistent, 2 = unreadable.

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const EXPECTED_IDS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "A1", "A2"];

export function validateCoverage(doc) {
  const problems = [];
  if (!doc || !Array.isArray(doc.instances)) return ["coverage document has no instances array"];
  const ids = doc.instances.map((i) => i.id);
  for (const id of EXPECTED_IDS) if (!ids.includes(id)) problems.push(`instance ${id} is missing from the ledger`);
  for (const id of ids) if (!EXPECTED_IDS.includes(id)) problems.push(`unknown instance id '${id}' — the ledger covers the QC audit of 2026-12-04; new instances extend EXPECTED_IDS and the audit trail together`);
  let covered = 0;
  for (const inst of doc.instances) {
    if (inst.status === "COVERED") {
      covered++;
      if (!inst.check || !inst.check.tool || !inst.check.name || !inst.check.where)
        problems.push(`instance ${inst.id} is COVERED but does not name its check (tool / name / where)`);
      else if (!existsSync(resolve(kitRoot, inst.check.where)))
        problems.push(`instance ${inst.id} is COVERED by '${inst.check.where}', but that file does not exist in the repo`);
      if (!inst.check?.fixture) problems.push(`instance ${inst.id} is COVERED but names no proving fixture — coverage without a fixture is a claim`);
    } else if (inst.status === "UNCOVERED") {
      if (!inst.reason || inst.reason.trim().length < 20)
        problems.push(`instance ${inst.id} is UNCOVERED without a stated reason — an uncovered row must say why`);
    } else {
      problems.push(`instance ${inst.id} has status '${inst.status}' — only COVERED or UNCOVERED exist in this ledger`);
    }
  }
  if (doc.summary) {
    if (doc.summary.total !== doc.instances.length)
      problems.push(`summary.total (${doc.summary.total}) does not match the instance rows (${doc.instances.length})`);
    if (doc.summary.covered_after_v1_1 !== covered)
      problems.push(`summary.covered_after_v1_1 (${doc.summary.covered_after_v1_1}) does not match the COVERED rows (${covered})`);
  }
  return problems;
}

function main() {
  const json = process.argv.includes("--json");
  let doc;
  try {
    doc = JSON.parse(readFileSync(resolve(kitRoot, "coverage.json"), "utf8"));
  } catch (e) {
    console.error(`COVERAGE CHECK: UNREADABLE — ${e.message}`);
    process.exit(2);
  }
  const problems = validateCoverage(doc);
  if (json) console.log(JSON.stringify({ ok: problems.length === 0, problems }, null, 2));
  if (problems.length === 0) {
    const covered = doc.instances.filter((i) => i.status === "COVERED").length;
    console.log(`COVERAGE CHECK: PASS — ${doc.instances.length} instances accounted for, ${covered} COVERED with named checks and fixtures, ${doc.instances.length - covered} UNCOVERED with reasons.`);
    process.exit(0);
  }
  for (const p of problems) console.log(`COVERAGE CHECK: FAIL — ${p}`);
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
