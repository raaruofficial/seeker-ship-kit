#!/usr/bin/env node
// Seeker Ship Kit — reviewer harness.
//
// Replays the journeys a dApp Store reviewer (and the first real
// user) walks, against a candidate dApp APK on an Android emulator,
// with the kit's rig wallet installed as the protocol counterparty.
// Grading comes from the dApp's own RIGFLOW logcat markers, the
// on-screen view hierarchy, and captures at every boundary; the
// report is written to drop straight into the fix-ledger.
//
// MODES (--mode):
//   flows (default) — install, launch to first screen, wallet
//     connect, signMessage (current shape), sign transaction,
//     sign-and-send. With --canon, a first-screen identity check is
//     graded as an additional flow (QC #6 coverage).
//   first-screen — install, launch, and assert the first screen IS
//     the surface the canon declares (its landmark texts are on
//     screen). The QC #6 leg: the forum-instead-of-home class.
//   cold-start — sign in (rigflow=session), force-stop the process,
//     cold-start (rigflow=session-check), and assert the session
//     survived process death. The Kingdom hand-off class.
//   upgrade — install the previous build (rigflow=persist), upgrade
//     in place (--apk-new over --apk-old), and assert persisted
//     state survived (rigflow=persist-check).
//
// EXPECT MODES (--expect):
//   pass — every graded flow passes.
//   fail-sign — the sign flow fails with the LEGACY one-argument
//     signMessage rejection (rig/dapp-defective). Any other failure
//     shape, or a pass, fails the harness RUN: a negative control
//     that stops discriminating invalidates every report the
//     harness has ever written.
//   fail-first-screen — the first screen is NOT the canon's
//     declared surface (rig/dapp-wrongscreen).
//   fail-session — the session does not survive the cold start
//     (rig/dapp-session, loss flavour).
//   fail-upgrade — persisted state does not survive the upgrade
//     (rig/dapp-conforming, wipe flavour).
//
// Evidence ceiling, stated on every report: EMULATION-PROVEN at
// best. The emulator proves the flows run; only a capture from the
// owner's physical device raises any of this to DEVICE-CONFIRMED,
// and no report this harness writes may claim otherwise.

import { execFileSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function arg(name, fallback = null) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
const MODE = arg("mode", "flows");
const APK = arg("apk");
const APK_OLD = arg("apk-old");
const APK_NEW = arg("apk-new");
const PKG = arg("package");
const WALLET_APK = arg("wallet-apk");
const CANON_PATH = arg("canon");
const OUT = resolve(arg("out", "harness-report"));
const EXPECT = arg("expect", "pass");
const ADB = process.env.ADB || "adb";

const CEILING =
  "EMULATION-PROVEN ceiling: this run executed on an emulator. It proves the flows run; it does not prove device behaviour. A DEVICE-CONFIRMED grade requires a capture from the owner's physical device, reviewed to its last frame.";

const flows = [];
const captures = [];
function grade(name, pass, evidence) {
  flows.push({ name, pass: !!pass, evidence: String(evidence).slice(0, 600) });
  console.log(`[harness] ${pass ? "PASS" : "FAIL"} ${name} — ${evidence}`);
}
function note(msg) {
  console.log(`[harness] ${msg}`);
}
function adbCmd(...args) {
  return execFileSync(ADB, args, { encoding: "utf8", timeout: 180000 });
}
function adbShell(cmd) {
  return adbCmd("shell", cmd);
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function logLines() {
  try {
    return (await adbCmd("logcat", "-d", "-s", "RigFlow:I", "*:S")).split("\n");
  } catch {
    return [];
  }
}
async function waitForMarker(predicate, timeoutMs, fromIndex = 0) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const lines = await logLines();
    for (let i = fromIndex; i < lines.length; i++) {
      if (predicate(lines[i])) return lines[i].trim();
    }
    await sleep(1500);
  }
  return null;
}
async function capture(name) {
  const file = resolve(OUT, name);
  const remote = `/sdcard/shipkit-${name}`;
  try {
    await adbShell(`screencap -p ${remote}`);
    const data = execFileSync(ADB, ["pull", remote, file], { encoding: "buffer", timeout: 60000 });
    void data;
    captures.push(name);
    note(`captured ${name}`);
  } catch (e) {
    note(`capture ${name} FAILED: ${e.message}`);
  }
}

function decodeXmlEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** The visible texts of the current window (uiautomator dump). */
async function dumpUiTexts() {
  const local = resolve(OUT, "window-dump.xml");
  try {
    await adbShell("uiautomator dump /sdcard/shipkit-window.xml");
    execFileSync(ADB, ["pull", "/sdcard/shipkit-window.xml", local], { timeout: 60000 });
    const xml = readFileSync(local, "utf8");
    const texts = [];
    for (const m of xml.matchAll(/(?:text|content-desc)="([^"]+)"/g)) {
      const t = decodeXmlEntities(m[1]).replace(/\s+/g, " ").trim();
      if (t) texts.push(t);
    }
    return texts;
  } catch (e) {
    note(`uiautomator dump failed: ${e.message}`);
    return null;
  }
}

async function installedVersionCode() {
  try {
    const out = await adbShell(`dumpsys package ${PKG}`);
    const m = out.match(/versionCode=(\d+)/);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}

function loadCanon() {
  if (!CANON_PATH) return null;
  try {
    return JSON.parse(readFileSync(resolve(CANON_PATH), "utf8"));
  } catch (e) {
    console.error(`[harness] cannot read --canon ${CANON_PATH}: ${e.message}`);
    process.exit(2);
  }
}

/** Poll the window hierarchy until it yields the app's visible text. */
async function waitForUiTexts(timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  let lastGood = null;
  while (Date.now() < deadline) {
    const texts = await dumpUiTexts();
    if (texts && texts.length) {
      last = texts;
      // A system ANR dialog ("<app> isn't responding — Close app /
      // Wait") can squat on the foreground of a loaded emulator and
      // be the only thing the dump can see (CI run 47514465900:
      // Pixel Launcher's ANR was graded as the candidate's first
      // screen). It is not the app's window: dismiss it and keep
      // waiting rather than grading the dialog.
      const anr = texts.some((t) => t.includes("isn't responding") || t.includes("isn’t responding"));
      if (!anr) return texts;
      lastGood = null;
      try { adbShell("input keyevent 4"); } catch {}
      note("a system ANR dialog is squatting on the foreground — dismissed it, still waiting for the app window");
    }
    await sleep(1500);
  }
  return lastGood ?? last;
}

/** Grade the first screen against the canon's declared landmarks. */
async function gradeFirstScreen(canon, texts) {
  const landmarks = canon?.first_screen?.landmarks ?? [];
  if (canon?.package && canon.package !== PKG) {
    grade("first-screen-identity", false,
      `canon package ${canon.package} does not match the installed package ${PKG} — the harness was pointed at the wrong canon (or the wrong build)`);
    return { ok: false, missing: landmarks, observed: [] };
  }
  if (!landmarks.length) {
    grade("first-screen-identity", false, "canon declares no first_screen.landmarks — there is nothing to check the screen against");
    return { ok: false, missing: landmarks, observed: [] };
  }
  if (texts === null) {
    grade("first-screen-identity", false, "uiautomator dump unavailable — the first screen could not be read, so its identity is unproven");
    return { ok: false, missing: landmarks, observed: [] };
  }
  const missing = landmarks.filter((lm) => !texts.some((t) => t.includes(lm)));
  const ok = missing.length === 0;
  grade("first-screen-identity", ok, ok
    ? `declared surface "${canon.first_screen.surface ?? "product home"}" on screen — landmarks found: ${landmarks.join(" | ")}`
    : `declared surface "${canon.first_screen.surface ?? "product home"}" NOT on screen — missing landmark(s): ${missing.join(" | ")}; observed: ${texts.slice(0, 8).join(" | ")}`);
  return { ok, missing, observed: texts };
}

function launch(rigflow) {
  return adbShell(`am start -n ${PKG}/.MainActivity --es rigflow ${rigflow}`);
}
function launchPlain() {
  return adbShell(`am start -n ${PKG}/.MainActivity`);
}

let failureSignature = null;

async function runFlows(canon) {
  await adbCmd("install", "-r", "-g", WALLET_APK);
  grade("install-wallet", true, "rig wallet installed");
  await adbCmd("install", "-r", "-g", APK);
  grade("install", true, `${PKG} installed`);
  if (canon) {
    // Identity pass FIRST, on a plain launch with no flow running:
    // once the rig flow starts, the wallet's association screen
    // takes the foreground within seconds and the candidate's own
    // first screen is gone (CI run 47513506042 graded the WALLET's
    // screen and failed a conforming build). A plain launch renders
    // the same first screen with nothing racing it.
    launchPlain();
    const texts = await waitForUiTexts(60000);
    await capture("01-first-screen.png");
    await gradeFirstScreen(canon, texts);
    try { adbShell(`am force-stop ${PKG}`); } catch {}
    await sleep(1000);
  }
  try { adbShell("logcat -c"); } catch {}
  launch("full");
  const launched = await waitForMarker((l) => l.includes("RIGFLOW LAUNCHED"), 60000);
  grade("launch-first-screen", !!launched, launched || "no RIGFLOW LAUNCHED marker within 60s");
  if (!canon) await capture("01-first-screen.png");
  if (!launched) return false;
  // The rig's marker vocabulary (rig/*/RigFlow): CONNECTED, SIGN_OK,
  // SIGN_TX_OK, SIGNANDSEND_OK / SIGNANDSEND_NOT_SUBMITTED. These
  // names are the contract — v1's CI-proven set.
  const connected = await waitForMarker((l) => l.includes("RIGFLOW CONNECTED"), 90000);
  grade("wallet-connect", !!connected, connected || "no RIGFLOW CONNECTED marker within 90s");
  await capture("02-after-connect.png");

  if (EXPECT === "fail-sign") {
    // Discrimination: the defective build must be REFUSED at the
    // sign leg (SIGN_FAIL, carrying the wallet's rejection), and
    // its legacy sign must NOT be answered (no SIGN_OK, no
    // SIGN_ANOMALY). Here the expected failure IS the pass.
    const fail = await waitForMarker((l) => l.includes("RIGFLOW SIGN_FAIL"), 120000);
    const lines = await logLines();
    const anomaly = lines.find((l) => l.includes("RIGFLOW SIGN_ANOMALY") || l.includes("RIGFLOW SIGN_OK"));
    await capture("03-sign-leg.png");
    if (fail && !anomaly) {
      grade("sign-message-legacy-shape", true, `candidate refused at the sign leg as designed: ${fail}`);
      failureSignature = fail;
      return true;
    }
    grade("sign-message-legacy-shape", false, anomaly
      ? `candidate's legacy sign was ANSWERED — rig premise broken: ${anomaly}`
      : "candidate did not produce the expected sign-leg refusal");
    if (fail) failureSignature = fail;
    return false;
  }

  const signOk = await waitForMarker((l) => l.includes("RIGFLOW SIGN_OK"), 120000);
  grade("sign-message", !!signOk, signOk || "no RIGFLOW SIGN_OK marker within 120s (signature must verify on-device)");
  await capture("03-after-sign.png");

  const signTx = await waitForMarker(
    (l) => l.includes("RIGFLOW SIGN_TX_OK") || l.includes("RIGFLOW SIGN_TX_FAIL"),
    120000
  );
  const txOk = !!signTx && signTx.includes("SIGN_TX_OK");
  if (!txOk && signTx) failureSignature = signTx;
  grade("sign-transaction", txOk, signTx || "no sign-transaction marker within 120s");
  await capture("04-after-sign-tx.png");

  const send = await waitForMarker(
    (l) => l.includes("RIGFLOW SIGNANDSEND_OK") || l.includes("RIGFLOW SIGNANDSEND_NOT_SUBMITTED") || l.includes("RIGFLOW SIGNANDSEND_FAIL"),
    120000
  );
  const sendOk = !!send && !send.includes("SIGNANDSEND_FAIL");
  if (!sendOk && send) failureSignature = send;
  grade("sign-and-send", sendOk,
    send || "no sign-and-send marker within 120s (rig wallet answers NOT SUBMITTED — an honest signed-not-sent result passes; silence or garbage fails)");
  await capture("05-after-sign-and-send.png");

  const complete = (await logLines()).some((l) => l.includes("RIGFLOW FLOW_COMPLETE"));
  grade("flow-complete", complete, complete ? "RIGFLOW FLOW_COMPLETE observed" : "no RIGFLOW FLOW_COMPLETE marker — the flow did not run to its end");
  const allOk = flows.every((f) => f.pass);
  if (allOk) failureSignature = null;
  return allOk;
}

async function runFirstScreen(canon) {
  if (WALLET_APK) await adbCmd("install", "-r", "-g", WALLET_APK);
  await adbCmd("install", "-r", "-g", APK);
  grade("install", true, `${PKG} installed`);
  // Plain launch, nothing auto-running: the first screen is graded
  // as the user meets it, with no flow racing the read.
  launchPlain();
  const texts = await waitForUiTexts(60000);
  grade("launch-first-screen", !!texts,
    texts ? `first screen rendered (${texts.length} visible texts)` : "window hierarchy unreadable or empty within 60s of launch");
  await capture("01-first-screen.png");
  if (!texts) return false;
  const r = await gradeFirstScreen(canon, texts);
  if (!r.ok) {
    failureSignature =
      `first-screen identity mismatch — the build does not open on its canon's declared surface. Missing landmark(s): ${r.missing.join(" | ")}. Observed on screen: ${r.observed.slice(0, 8).join(" | ")}`;
  }
  return r.ok;
}

async function runColdStart() {
  await adbCmd("install", "-r", "-g", WALLET_APK);
  grade("install-wallet", true, "rig wallet installed");
  // Clean slate: a session persisted by an earlier run must not
  // leak into this one — the leg grades THIS sign-in's hand-off.
  try { adbShell(`pm uninstall ${PKG}`); } catch {}
  await adbCmd("install", "-g", APK);
  grade("install", true, `${PKG} installed (clean)`);
  try { adbShell("logcat -c"); } catch {}
  launch("session");
  const saved = await waitForMarker(
    (l) => l.includes("RIGFLOW SESSION_SAVED") || l.includes("RIGFLOW SESSION_SAVE_FAIL"),
    120000
  );
  const savedOk = !!saved && saved.includes("SESSION_SAVED");
  grade("sign-in-saves-session", savedOk, saved || "no SESSION_SAVED marker within 120s");
  await capture("01-after-sign-in.png");
  if (!savedOk) {
    if (saved) failureSignature = saved;
    return false;
  }
  await adbShell(`am force-stop ${PKG}`);
  note("process force-stopped — cold start next; the log buffer is cleared so only the cold start's own lines can grade it");
  await sleep(2000);
  // Buffer CLEAR, not a line offset: logcat's ring buffer rotates
  // under a long multi-leg run, and an absolute line index into a
  // rotated buffer silently points past the marker being waited
  // for (the upgrade leg's STATE_SURVIVED was on screen while the
  // harness read past it — CI run 47514787096, capture-reviewed).
  try { adbShell("logcat -c"); } catch {}
  launch("session-check");
  const verdict = await waitForMarker(
    (l) => l.includes("RIGFLOW SESSION_ALIVE") || l.includes("RIGFLOW SESSION_LOST"),
    120000
  );
  const alive = !!verdict && verdict.includes("SESSION_ALIVE");
  grade("session-survives-cold-start", alive,
    verdict || "no SESSION_ALIVE / SESSION_LOST verdict within 120s of the cold start");
  await capture("02-after-cold-start.png");
  if (!alive && verdict) failureSignature = verdict;
  return alive;
}

async function runUpgrade() {
  // Clean slate, then v1 writes its state.
  try { adbShell(`pm uninstall ${PKG}`); } catch {}
  await adbCmd("install", "-g", APK_OLD);
  const vcOld = await installedVersionCode();
  grade("install-previous", true, `${PKG} v${vcOld ?? "?"} installed (clean)`);
  try { adbShell("logcat -c"); } catch {}
  launch("persist");
  const written = await waitForMarker(
    (l) => l.includes("RIGFLOW STATE_WRITTEN"),
    60000
  );
  grade("previous-writes-state", !!written, written || "no STATE_WRITTEN marker within 60s");
  await capture("01-v1-state.png");
  if (!written) return false;
  // The upgrade itself: install -r over the top, data preserved.
  await adbCmd("install", "-r", "-g", APK_NEW);
  const vcNew = await installedVersionCode();
  const advanced = vcOld !== null && vcNew !== null && vcNew > vcOld;
  grade("upgrade-version-advanced", advanced,
    `versionCode ${vcOld ?? "?"} → ${vcNew ?? "?"}${advanced ? "" : " — the 'upgrade' did not advance the version; the leg would be vacuous"}`);
  if (!advanced) return false;
  // Kill the old process/task before relaunching: without this,
  // `am start` delivers the new intent to the still-running v1
  // activity (onNewIntent, which the rig does not handle) and the
  // check never runs — CI run 47513858102 timed out with no
  // verdict marker at all. force-stop does NOT clear app data
  // (that is `pm clear`); persisted state survives, which is the
  // whole point of the leg. It is also the realistic shape: after
  // a store upgrade, the app is not running when next opened.
  try { adbShell(`am force-stop ${PKG}`); } catch {}
  await sleep(1000);
  // Buffer clear before the relaunch — see runColdStart: a line
  // offset into a rotating ring buffer is not a stable reference.
  try { adbShell("logcat -c"); } catch {}
  launch("persist-check");
  const verdict = await waitForMarker(
    (l) => l.includes("RIGFLOW STATE_SURVIVED") || l.includes("RIGFLOW STATE_LOST"),
    60000
  );
  const survived = !!verdict && verdict.includes("STATE_SURVIVED");
  grade("state-survives-upgrade", survived,
    verdict || "no STATE_SURVIVED / STATE_LOST verdict within 60s of the upgraded launch");
  await capture("02-after-upgrade.png");
  if (!survived && verdict) failureSignature = verdict;
  return survived;
}

async function main() {
  if (!PKG || !["flows", "first-screen", "cold-start", "upgrade"].includes(MODE)) {
    console.error("[harness] usage: run-review.mjs --mode flows|first-screen|cold-start|upgrade --package <pkg> [--apk <apk> | --apk-old <a> --apk-new <b>] [--wallet-apk <apk>] [--canon <ship-canon.json>] [--out <dir>] [--expect pass|fail-sign|fail-first-screen|fail-session|fail-upgrade]");
    process.exit(2);
  }
  if (MODE === "upgrade" ? !(APK_OLD && APK_NEW) : !APK) {
    console.error(`[harness] mode ${MODE} needs ${MODE === "upgrade" ? "--apk-old and --apk-new" : "--apk"}`);
    process.exit(2);
  }
  const canon = loadCanon();
  if ((MODE === "first-screen" || EXPECT === "fail-first-screen") && !canon) {
    console.error("[harness] the first-screen leg needs --canon (the declared surface lives there)");
    process.exit(2);
  }
  for (const f of [APK, APK_OLD, APK_NEW, WALLET_APK]) {
    if (f && !existsSync(f)) {
      console.error(`[harness] file not found: ${f}`);
      process.exit(2);
    }
  }
  mkdirSync(OUT, { recursive: true });

  // The emulator must be up before anything else means anything.
  const boot = (await adbShell("getprop sys.boot_completed")).trim();
  if (boot !== "1") {
    console.error("[harness] emulator not booted (sys.boot_completed != 1)");
    process.exit(2);
  }

  let runPass;
  if (MODE === "flows") runPass = await runFlows(canon);
  else if (MODE === "first-screen") runPass = await runFirstScreen(canon);
  else if (MODE === "cold-start") runPass = await runColdStart();
  else runPass = await runUpgrade();

  // The expect layer: the run's verdict against the CONTROL it was
  // pointed at. A negative control that stops failing (or fails
  // with the wrong signature) fails the harness run itself.
  let verdict;
  if (EXPECT === "pass") {
    verdict = runPass;
  } else if (EXPECT === "fail-sign") {
    // runFlows grades the discrimination itself in this mode: its
    // return value IS the verdict (true = refused at the sign leg,
    // legacy sign unanswered).
    verdict = runPass;
    if (!verdict) {
      note(`DISCRIMINATION FAILURE: expected the defective build to be refused at the sign leg; signature=${failureSignature ?? "none"}`);
    }
  } else if (EXPECT === "fail-first-screen") {
    const fsFlow = flows.find((f) => f.name === "first-screen-identity");
    verdict = !runPass && fsFlow && !fsFlow.pass && !!failureSignature && failureSignature.includes("first-screen identity mismatch");
    if (!verdict) note(`DISCRIMINATION FAILURE: expected a first-screen identity refusal; got runPass=${runPass}, signature=${failureSignature ?? "none"}`);
  } else if (EXPECT === "fail-session") {
    const csFlow = flows.find((f) => f.name === "session-survives-cold-start");
    verdict = !runPass && csFlow && !csFlow.pass && !!failureSignature && failureSignature.includes("SESSION_LOST");
    if (!verdict) note(`DISCRIMINATION FAILURE: expected SESSION_LOST after the cold start; got runPass=${runPass}, signature=${failureSignature ?? "none"}`);
  } else if (EXPECT === "fail-upgrade") {
    const upFlow = flows.find((f) => f.name === "state-survives-upgrade");
    verdict = !runPass && upFlow && !upFlow.pass && !!failureSignature && failureSignature.includes("STATE_LOST");
    if (!verdict) note(`DISCRIMINATION FAILURE: expected STATE_LOST after the upgrade; got runPass=${runPass}, signature=${failureSignature ?? "none"}`);
  } else {
    console.error(`[harness] unknown --expect ${EXPECT}`);
    process.exit(2);
  }

  const report = {
    tool: "seeker-ship-kit reviewer harness",
    mode: MODE,
    expect: EXPECT,
    package: PKG,
    apk: MODE === "upgrade" ? { old: APK_OLD, new: APK_NEW } : APK,
    canon: CANON_PATH || null,
    verdict: verdict ? "PASS" : "FAIL",
    failure_signature: failureSignature,
    flows,
    captures,
    surface: "Android emulator (CI)",
    evidence_ceiling: CEILING,
    ts: new Date().toISOString(),
  };
  writeFileSync(resolve(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
  const md = [
    `# Reviewer harness report — ${PKG} (${MODE})`,
    "",
    `Verdict: **${report.verdict}** (expect: ${EXPECT})`,
    failureSignature ? `\nFailure signature: \`${failureSignature}\`` : "",
    "",
    ...flows.map((f) => `- ${f.pass ? "PASS" : "FAIL"} ${f.name} — ${f.evidence}`),
    "",
    `Captures: ${captures.join(", ") || "none"}`,
    "",
    CEILING,
    "",
  ].join("\n");
  writeFileSync(resolve(OUT, "report.md"), md);
  note(`report written to ${OUT} — verdict ${report.verdict}`);
  process.exit(verdict ? 0 : 1);
}

main().catch((e) => {
  console.error(`[harness] fatal: ${e.message}`);
  process.exit(2);
});
