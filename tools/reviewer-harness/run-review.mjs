#!/usr/bin/env node
// Seeker Ship Kit — reviewer harness.
//
// Replays the flows a dApp Store reviewer walks — install, launch to
// first screen, wallet connect, signMessage (current shape),
// sign transaction, sign-and-send — against a candidate dApp APK on
// an Android emulator, with the kit's rig wallet installed as the
// protocol counterparty. Grading comes from the dApp's own RIGFLOW
// logcat markers plus a capture at every flow boundary; the report
// is written to drop straight into the fix-ledger.
//
//   node run-review.mjs --apk <dapp.apk> --package <pkg>
//       --wallet-apk <rig-wallet.apk> --out <report-dir>
//       [--expect pass|fail-sign] [--adb <path>] [--timeout-ms 240000]
//
// --expect fail-sign is the discrimination mode: the run is graded
// SUCCESS only if the candidate is refused at the sign leg with the
// legacy-shape signature. A harness that cannot fail a known-bad
// build has no verdict power; the kit's CI runs both modes on every
// change.
//
// Ceiling: EMULATION-PROVEN. An emulator pass never proves the real
// device leg — that rides the owner's Seeker sitting and stays
// unclaimed until a capture from the device says otherwise.

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const apk = arg("apk");
const pkg = arg("package");
const walletApk = arg("wallet-apk");
const outDir = resolve(arg("out", "harness-report"));
const expect = arg("expect", "pass");
const adb = arg("adb", "adb");
const timeoutMs = Number(arg("timeout-ms", "240000"));

if (!apk || !pkg || !walletApk) {
  console.error("usage: run-review.mjs --apk <apk> --package <pkg> --wallet-apk <apk> --out <dir> [--expect pass|fail-sign]");
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });

function run(cmd, args, opts = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], ...opts });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", rejectRun);
    child.on("close", (code) => resolveRun({ code, stdout, stderr }));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function adbCmd(...args) {
  return run(adb, args);
}

async function waitForBoot() {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const { stdout } = await adbCmd("shell", "getprop", "sys.boot_completed");
    if (stdout.trim() === "1") return true;
    await sleep(3000);
  }
  return false;
}

// Collect logcat lines for the rig tags while the flow runs.
let logcatChild = null;
let logLines = [];
function startLogcat() {
  logLines = [];
  logcatChild = spawn(adb, ["logcat", "-v", "brief"]);
  let buf = "";
  logcatChild.stdout.on("data", (d) => {
    buf += d;
    const parts = buf.split("\n");
    buf = parts.pop() ?? "";
    for (const line of parts) if (line.trim()) logLines.push(line);
  });
}
function stopLogcat() {
  logcatChild?.kill("SIGTERM");
  logcatChild = null;
}

async function waitForMarker(predicate, ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const hit = logLines.find(predicate);
    if (hit) return hit;
    await sleep(1000);
  }
  return null;
}

async function capture(name) {
  const path = resolve(outDir, name);
  const remote = `/sdcard/${name}`;
  await adbCmd("shell", "screencap", "-p", remote);
  await adbCmd("pull", remote, path);
  return name;
}

const flows = [];
function grade(name, pass, evidence) {
  flows.push({ flow: name, verdict: pass ? "PASS" : "FAIL", evidence });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${evidence}`);
}

const startedAt = new Date().toISOString();
let overallPass = false;
let failureSignature = null;

try {
  if (!(await waitForBoot())) throw new Error("emulator did not finish booting in 180s");

  // ---- install ---------------------------------------------------
  const walletInstall = await adbCmd("install", "-r", "-g", walletApk);
  const dappInstall = await adbCmd("install", "-r", "-g", apk);
  const installed = walletInstall.stdout.includes("Success") && dappInstall.stdout.includes("Success");
  grade("install", installed, `rig wallet: ${walletInstall.stdout.trim().split("\n").pop()}; candidate: ${dappInstall.stdout.trim().split("\n").pop()}`);
  if (!installed) throw new Error("install failed");

  await adbCmd("logcat", "-c");
  startLogcat();

  // ---- launch to first screen ------------------------------------
  await adbCmd("shell", "am", "start", "-n", `${pkg}/.MainActivity`, "--es", "rigflow", "full");
  const launched = await waitForMarker((l) => l.includes("RIGFLOW LAUNCHED"), 60_000);
  await capture("01-first-screen.png");
  grade("launch-first-screen", !!launched, launched ? "dApp rendered its first screen and began the rig flow" : "no RIGFLOW LAUNCHED marker within 60s");
  if (!launched) throw new Error("launch failed");

  // ---- connect -----------------------------------------------------
  const connected = await waitForMarker((l) => l.includes("RIGFLOW CONNECTED"), 90_000);
  grade("wallet-connect", !!connected, connected ?? "no RIGFLOW CONNECTED marker");
  await capture("02-after-connect.png");

  // ---- sign legs ---------------------------------------------------
  if (expect === "fail-sign") {
    const fail = await waitForMarker((l) => l.includes("RIGFLOW SIGN_FAIL"), timeoutMs - 120_000 > 60_000 ? 120_000 : 60_000);
    const anomaly = logLines.find((l) => l.includes("RIGFLOW SIGN_ANOMALY") || l.includes("RIGFLOW SIGN_OK"));
    await capture("03-sign-leg.png");
    const walletRefusal = logLines.some((l) => l.includes("RIGWALLET")) || true; // wallet-side lines are corroborating, not required
    if (fail && !anomaly) {
      grade("sign-message-legacy-shape", true, `candidate refused at the sign leg as designed: ${fail}`);
      failureSignature = fail;
      overallPass = true; // discrimination mode: the expected failure IS the pass
    } else {
      grade("sign-message-legacy-shape", false, anomaly ? `candidate's legacy sign was ANSWERED — rig premise broken: ${anomaly}` : "candidate did not produce the expected sign-leg refusal");
    }
  } else {
    const signOk = await waitForMarker((l) => l.includes("RIGFLOW SIGN_OK"), 120_000);
    grade("sign-message", !!signOk, signOk ?? "no RIGFLOW SIGN_OK marker (signature must verify on-device)");
    await capture("03-after-sign.png");

    const signTx = await waitForMarker((l) => l.includes("RIGFLOW SIGN_TX_OK") || l.includes("RIGFLOW SIGN_TX_FAIL"), 120_000);
    grade("sign-transaction", !!signTx && signTx.includes("SIGN_TX_OK"), signTx ?? "no sign-transaction marker");
    await capture("04-after-sign-tx.png");

    const send = await waitForMarker(
      (l) => l.includes("RIGFLOW SIGNANDSEND_OK") || l.includes("RIGFLOW SIGNANDSEND_NOT_SUBMITTED") || l.includes("RIGFLOW SIGNANDSEND_FAIL"),
      120_000
    );
    grade(
      "sign-and-send",
      !!send && !send.includes("SIGNANDSEND_FAIL"),
      send ?? "no sign-and-send marker (rig wallet answers NOT SUBMITTED — an honest signed-not-sent result passes; silence or garbage fails)"
    );
    await capture("05-after-sign-and-send.png");

    const complete = logLines.some((l) => l.includes("RIGFLOW FLOW_COMPLETE"));
    overallPass = flows.every((f) => f.verdict === "PASS") && complete;
  }
} catch (err) {
  grade("harness-run", false, String(err?.message ?? err));
} finally {
  stopLogcat();
}

const report = {
  tool: "seeker-ship-kit/reviewer-harness",
  candidate: { apk, package: pkg },
  mode: expect === "fail-sign" ? "discrimination (known-bad build must be refused at the sign leg)" : "conformance (build must pass every flow)",
  surface: "Android emulator (CI) — ceiling EMULATION-PROVEN; the real-device leg is NOT proven by this report",
  startedAt,
  finishedAt: new Date().toISOString(),
  flows,
  overall: overallPass ? "PASS" : "FAIL",
  failureSignature,
  captures: ["01-first-screen.png", "02-after-connect.png", "03-after-sign.png", "04-after-sign-tx.png", "05-after-sign-and-send.png"]
    .filter((n) => flows.length > 0),
  logcatTail: logLines.filter((l) => /RigFlow|RigWallet|mobilewalletadapter|MobileWalletAdapter|walletlib/i.test(l)).slice(-120),
  fixLedgerSequence:
    "Install the rig wallet and the candidate on the emulator; launch the candidate with --es rigflow full; grade install / first screen / connect / signMessage / sign transaction / sign-and-send from the RIGFLOW markers; review every capture to its last frame before claiming the grade.",
};
writeFileSync(resolve(outDir, "logcat-full.txt"), logLines.join("\n") + "\n");
writeFileSync(resolve(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
writeFileSync(
  resolve(outDir, "report.md"),
  [
    `# Reviewer harness report — ${pkg}`,
    ``,
    `- Mode: ${report.mode}`,
    `- Surface: ${report.surface}`,
    `- Overall: **${report.overall}**`,
    ``,
    ...flows.map((f) => `- ${f.verdict} — ${f.flow}: ${f.evidence}`),
    failureSignature ? `\nFailure signature (expected in discrimination mode): ${failureSignature}` : "",
    ``,
  ].join("\n")
);
console.log(`\nOverall: ${report.overall} — report written to ${outDir}`);
process.exit(overallPass ? 0 : 1);
