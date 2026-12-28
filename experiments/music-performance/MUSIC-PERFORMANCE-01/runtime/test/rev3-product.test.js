import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  createConfigurablePerformancePlan,
  layoutIdentity,
  v002ControlIdentity,
} from "../src/core/configurable-layout.js";
import { ManualStepRecorder, projectManualStepVisual } from "../src/core/manual-step.js";
import { createEasyPerformancePlan } from "../src/core/performance-events.js";
import { PerformanceSession } from "../src/core/performance-session.js";
import { validateRev2HandoffData, validateRev2RuntimeManifest } from "../src/core/rev2-package.js";
import {
  canonicalJson,
  defaultPackageSettings,
  RuntimeSettingsStore,
  sha256Hex,
} from "../src/core/settings-store.js";
import { AudioClockTransport } from "../src/core/transport.js";
import { FakeAudio, makePackage } from "./fixtures.js";
import { validateMusicPackage } from "../src/core/music-package.js";

const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(fs.readFileSync(path.join(runtimeRoot, "package-catalog.json"), "utf8"));

test("intentional pause freezes clocks, resumes only future motif attacks and never replays the first attack", () => {
  const { audio, session, layout } = makeSession({
    events: [
      { id: "a", beat: 2, durationBeats: 0.25, midi: 60, kind: "short" },
      { id: "b", beat: 2.5, durationBeats: 0.25, midi: 62, kind: "short" },
      { id: "c", beat: 3, durationBeats: 0.25, midi: 64, kind: "short" },
      { id: "later", beat: 5, durationBeats: 0.25, midi: 65, kind: "short" },
    ],
  });
  const motif = layout.find((action) => action.notes.some((note) => note.sourceId === "a"));
  audio.time = 2;
  session.press(motif.id, 1, audio.time);
  assert.equal(audio.noteOns.length, 3);

  audio.time = 2.2;
  const paused = session.pause("intentional-control", audio.time);
  const frozenBeat = paused.beat;
  const frozenMisses = paused.missedCount;
  audio.time = 20;
  assert.equal(session.snapshot().beat, frozenBeat);
  assert.equal(session.snapshot().missedCount, frozenMisses);

  session.resume(audio.time);
  assert.equal(audio.accompanimentStarts.at(-1).fromBeat, frozenBeat);
  assert.equal(audio.noteOns.filter((call) => call.eventId.endsWith("/a")).length, 1);
  assert.equal(audio.noteOns.filter((call) => String(call.pointerId).startsWith("resume:")).length, 2);
  assert.equal(session.snapshot().status, "running");
});

test("a hold opened under the panel is interrupted without a miss or stuck pointer", () => {
  const { audio, session, layout } = makeSession({
    events: [{ id: "hold", beat: 1, durationBeats: 4, midi: 60, kind: "hold" }],
  });
  audio.time = 1;
  session.press(layout[0].id, 7, audio.time);
  audio.time = 1.4;
  const snapshot = session.pause("intentional-control", audio.time);
  assert.equal(snapshot.notes[0].state, "interrupted");
  assert.equal(snapshot.interruptedHoldCount, 1);
  assert.equal(snapshot.missedCount, 0);
  assert.equal(snapshot.activePointerCount, 0);
  assert.equal(snapshot.notes[0].durationErrorBeats, null);
  assert.equal(audio.noteOffs[0].reason, "interrupted-by-pause");
});

test("manual stepping advances the same transport while two contacts remain independently held", () => {
  const { audio, session, layout } = makeSession({
    events: [
      { id: "left", beat: 2, durationBeats: 4, midi: 55, kind: "hold" },
      { id: "right", beat: 2, durationBeats: 4, midi: 67, kind: "hold" },
      { id: "later", beat: 8, durationBeats: 0.5, midi: 69, kind: "short" },
    ],
  });
  audio.time = 1;
  session.pause("manual-step", audio.time);
  session.enterStepMode(audio.time);
  session.stepBy(1, audio.time);
  const atBeatTwo = session.snapshot(audio.time);
  const left = atBeatTwo.notes.find((note) => note.notes.some((source) => source.sourceId === "left"));
  const right = atBeatTwo.notes.find((note) => note.notes.some((source) => source.sourceId === "right"));
  session.press(left.id, "key:1", audio.time);
  session.press(right.id, "key:3", audio.time);
  const before = session.snapshot(audio.time);
  session.stepBy(0.5, audio.time);
  const after = session.snapshot(audio.time);
  assert.equal(before.activePointerCount, 2);
  assert.equal(after.activePointerCount, 2);
  assert.ok(after.beat > before.beat);
  session.release("key:1", audio.time, "keyup");
  assert.equal(session.snapshot(audio.time).activePointerCount, 1);
  session.stop("diagnostic-reset", audio.time);
  assert.equal(session.snapshot(audio.time).activePointerCount, 0);
});

test("manual-step mini-field projection follows live plaques and two independent contacts", () => {
  const { audio, session, layout } = makeSession({
    events: [
      { id: "left", beat: 2, durationBeats: 4, midi: 55, kind: "hold" },
      { id: "right", beat: 2, durationBeats: 4, midi: 67, kind: "hold" },
    ],
  });
  audio.time = 1;
  session.pause("manual-step", audio.time);
  session.enterStepMode(audio.time);
  session.stepBy(1, audio.time);
  const atBeatTwo = session.snapshot(audio.time);
  const left = atBeatTwo.notes.find((note) => note.notes.some((source) => source.sourceId === "left"));
  const right = atBeatTwo.notes.find((note) => note.notes.some((source) => source.sourceId === "right"));
  session.press(left.id, "touch:left", audio.time);
  session.press(right.id, "touch:right", audio.time);

  const before = projectManualStepVisual(session.snapshot(audio.time), { hitLinePercent: 68 });
  assert.equal(before.guidePercent, 68);
  assert.equal(before.contacts.length, 2);
  assert.deepEqual(before.contacts.map((contact) => contact.pointerId).sort(), ["touch:left", "touch:right"]);
  assert.ok(before.notes.some((note) => note.id === left.id && note.kind === "hold" && note.state === "active"));
  assert.ok(before.notes.some((note) => note.id === right.id && note.kind === "hold" && note.state === "active"));

  session.stepBy(0.25, audio.time);
  const after = projectManualStepVisual(session.snapshot(audio.time), { hitLinePercent: 68 });
  assert.equal(after.contacts.length, 2);
  assert.ok(after.notes.find((note) => note.id === left.id).yPercent > before.notes.find((note) => note.id === left.id).yPercent);
  session.release("touch:left", audio.time, "pointerup");
  assert.deepEqual(projectManualStepVisual(session.snapshot(audio.time)).contacts.map((contact) => contact.pointerId), ["touch:right"]);
  session.release("touch:right", audio.time, "pointercancel");
  assert.equal(projectManualStepVisual(session.snapshot(audio.time)).contacts.length, 0);
  assert.equal(layout.length, 2);
});

test("manual-step recorder does not synthesize input while stepping or replay selection", () => {
  const recorder = new ManualStepRecorder();
  const snapshot = { logicalSeconds: 1, beat: 2 };
  recorder.recordInput("down", { pointerId: 1, lane: 0, actionId: "a" }, snapshot);
  recorder.record("STEP", "+16.67ms", { logicalSeconds: 1.01667, beat: 2.01667 });
  assert.equal(recorder.snapshot(snapshot).inputs.length, 1);
  assert.equal(recorder.beginReplay().total, 1);
  assert.equal(recorder.nextReplayInput().actionId, "a");
  assert.equal(recorder.nextReplayInput(), null);
});

test("settings scopes survive A to B to A and portable snapshot identity rejects tampering", () => {
  const storage = new MemoryStorage();
  const store = new RuntimeSettingsStore(storage);
  const [entryA, entryB] = catalog.packages;
  store.updateGlobal({ hitLinePercent: 68, warningSeconds: 2.7 });
  store.updatePackage(entryA.id, defaultPackageSettings(entryA), { bpm: 100, soloGain: 0.7 });
  store.updatePackage(entryB.id, defaultPackageSettings(entryB), { bpm: 120, soloGain: 0.4 });
  store.setLastPackageId(entryA.id);

  const reopened = new RuntimeSettingsStore(storage);
  assert.equal(reopened.global.hitLinePercent, 68);
  assert.equal(reopened.package(entryA.id, defaultPackageSettings(entryA)).bpm, 100);
  assert.equal(reopened.package(entryB.id, defaultPackageSettings(entryB)).bpm, 120);
  assert.equal(reopened.lastPackageId, entryA.id);

  const packageSettings = reopened.package(entryA.id, defaultPackageSettings(entryA));
  const snapshot = reopened.exportSnapshot({
    name: "A applied",
    packageId: entryA.id,
    packageManifestSha256: entryA.manifestSha256,
    layoutIdentity: v002ControlIdentity(entryA.id),
    packageSettings,
  });
  assert.equal(snapshot.identity.length, 64);
  assert.deepEqual(reopened.validateSnapshot(snapshot, { packageId: entryA.id, packageManifestSha256: entryA.manifestSha256 }).global, reopened.global);
  assert.throws(
    () => reopened.validateSnapshot({ ...snapshot, settings: { ...snapshot.settings, bpm: 101 } }, { packageId: entryA.id, packageManifestSha256: entryA.manifestSha256 }),
    /identity/,
  );
});

test("pure SHA-256 and canonical JSON match the platform implementation", () => {
  const value = canonicalJson({ z: "Ж", a: [1, true, null] });
  assert.equal(sha256Hex(value), createHash("sha256").update(value).digest("hex"));
});

test("all three custom layouts are deterministic, source-conserving and environment-independent", () => {
  for (const entry of catalog.packages) {
    const runtimeManifest = loadRuntimeManifest(entry.id);
    const settings = { ...defaultPackageSettings(entry), layoutPreset: "custom" };
    const first = createConfigurablePerformancePlan(runtimeManifest, settings, { leadBeats: 4 });
    const second = createConfigurablePerformancePlan(runtimeManifest, settings, { leadBeats: 4 });
    assert.equal(first.identity, second.identity, entry.id);
    assert.deepEqual(first.plan.actions, second.plan.actions, entry.id);
    assert.equal(first.plan.actions.flatMap((action) => action.notes).length, first.plan.sourceNoteCount, entry.id);
    assert.equal(new Set(first.plan.actions.flatMap((action) => action.notes.map((note) => note.sourceId))).size, first.plan.sourceNoteCount, entry.id);

    const different = createConfigurablePerformancePlan(runtimeManifest, {
      ...settings,
      layoutRules: {
        ...settings.layoutRules,
        maxGroupNotes: 1,
        maxGroupSpanBeats: 0,
        targetActionsPerBeat: 2,
        minRepeatMs: 0,
        minTransferMs: 0,
        maxSameHandSeries: 12,
        holdsEnabled: false,
      },
    }, { leadBeats: 7 });
    assert.notEqual(first.identity, different.identity, entry.id);
    assert.notDeepEqual(first.plan.actions, different.plan.actions, entry.id);
    assert.equal(layoutIdentity(entry.id, settings.layoutRules, first.plan.actions), first.identity, entry.id);
    assert.equal(first.identity, createConfigurablePerformancePlan(runtimeManifest, settings, { leadBeats: 7 }).identity, `${entry.id}: visual lead changed identity`);
  }
});

test("zero-lane drafts remain managed conflicts without mutating any applied v002 layout", () => {
  const storage = new MemoryStorage();
  const store = new RuntimeSettingsStore(storage);
  for (const entry of catalog.packages) {
    const defaults = defaultPackageSettings(entry);
    const appliedIdentity = v002ControlIdentity(entry.id);
    const applied = store.updatePackage(entry.id, defaults, { appliedLayoutIdentity: appliedIdentity });
    const withInvalidDraft = store.updatePackage(entry.id, defaults, {
      draftLayoutPreset: "custom",
      draftLayoutRules: { ...applied.layoutRules, enabledLanes: [] },
    });
    assert.equal(withInvalidDraft.appliedLayoutIdentity, appliedIdentity, entry.id);
    assert.deepEqual(withInvalidDraft.layoutRules.enabledLanes, [1, 2, 3, 4], entry.id);
    assert.deepEqual(withInvalidDraft.draftLayoutRules.enabledLanes, [], entry.id);
    assert.throws(
      () => createConfigurablePerformancePlan(loadRuntimeManifest(entry.id), {
        ...withInvalidDraft,
        layoutPreset: "custom",
        layoutRules: withInvalidDraft.draftLayoutRules,
      }, { leadBeats: 4 }),
      /Должна быть включена хотя бы одна дорожка 1–4/,
      entry.id,
    );
    const reopened = new RuntimeSettingsStore(storage).package(entry.id, defaults);
    assert.equal(reopened.appliedLayoutIdentity, appliedIdentity, entry.id);
    assert.deepEqual(reopened.draftLayoutRules.enabledLanes, [], entry.id);
  }
});

test("narrow control shell contains long layout identities and manual-step visual layers", () => {
  const css = fs.readFileSync(path.join(runtimeRoot, "styles.css"), "utf8");
  const html = fs.readFileSync(path.join(runtimeRoot, "index.html"), "utf8");
  assert.match(css, /\.control-tab-panel > \*, \.layout-facts > div \{ min-width: 0; max-width: 100%; \}/);
  assert.match(css, /\.layout-conflict, \.layout-conflict \*, \.layout-facts, \.layout-facts \*, \.layout-state \{[\s\S]*overflow-wrap: anywhere;/);
  assert.match(html, /id="qa-mini-notes"/);
  assert.match(html, /id="qa-mini-contacts"/);
  assert.match(html, /id="qa-mini-guide"/);
});

test("Mountain King comparison is an accessible inert relative release contract in setup and pause", () => {
  const html = fs.readFileSync(path.join(runtimeRoot, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(runtimeRoot, "src", "app.js"), "utf8");
  const links = [...html.matchAll(/<a\s+[\s\S]*?data-listen-contract="mountain-king-current-a-b"[\s\S]*?>/g)].map((match) => match[0]);
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.match(link, /href="\.\/listen\/"/);
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener"/);
    assert.match(link, /aria-label="Сравнить звук Mountain King: current \/ A \/ B \(откроется в новой вкладке\)"/);
    assert.doesNotMatch(link, /onclick=|onpointer|data-(?:bpm|preview|control-tab)=/);
  }
  assert.match(html, /Основной игровой звук остаётся контрольным v002/);
  assert.match(html, /Выбор ещё не сделан; сравнение содержит current, A и B/);
  assert.doesNotMatch(app, /listen-contract|sound-comparison-link|\.\/listen\//);
});

test("setup owns a bounded touch-scroll viewport so Start stays naturally reachable", () => {
  const css = fs.readFileSync(path.join(runtimeRoot, "styles.css"), "utf8");
  assert.match(css, /\.setup-card \{[\s\S]*?height: 100dvh;[\s\S]*?max-height: 100dvh;[\s\S]*?min-height: 0;[\s\S]*?touch-action: pan-y;/);
  assert.match(css, /@media \(max-height: 760px\) \{[\s\S]*?\.setup-card \{ justify-content: flex-start; \}/);
  assert.match(css, /body \{[\s\S]*?overflow: hidden;/);
});

test("control launcher finishes its touch gesture before revealing Continue", () => {
  const app = fs.readFileSync(path.join(runtimeRoot, "src", "app.js"), "utf8");
  assert.match(app, /controlLauncher\.addEventListener\("click",[\s\S]*?openControlPanel\(\);/);
  assert.doesNotMatch(app, /controlLauncher\.addEventListener\("pointerdown"/);
  assert.match(app, /continueButton\.addEventListener\("click", continuePerformance\)/);
  assert.match(app, /tile\.addEventListener\("pointerdown", \(pointerEvent\) => pressTile/);
});

test("Start preparation decodes the complete reachable UI image graph before gameplay", () => {
  const app = fs.readFileSync(path.join(runtimeRoot, "src", "app.js"), "utf8");
  const css = fs.readFileSync(path.join(runtimeRoot, "styles.css"), "utf8");
  const uiManifest = JSON.parse(fs.readFileSync(path.join(runtimeRoot, "assets", "ui", "rev2", "ui-manifest.json"), "utf8"));
  const configured = [...app.matchAll(/\{ path: "\.\/assets\/ui\/rev2\/([^"?]+\.png)", property: "(--ui-[^"]+)"(?:, mode: "object-url")? \}/g)];
  const prepared = new Set(configured.map((match) => match[1]));
  const configuredProperties = new Set(configured.map((match) => match[2]));
  const expected = new Set([uiManifest.master.file, ...uiManifest.sprites.map((sprite) => sprite.file)]);
  const cssProperties = new Set([...css.matchAll(/var\((--ui-[^,)]+)/g)].map((match) => match[1]));
  assert.deepEqual([...prepared].sort(), [...expected].sort());
  assert.deepEqual([...cssProperties].filter((property) => !configuredProperties.has(property)), []);
  assert.doesNotMatch(css, /url\("\.\/assets\/ui\/rev2\//);
  assert.match(app, /const uiPreparation = prepareUiImages\(\);[\s\S]*?await uiPreparation;[\s\S]*?beginPerformance\(\);/);
  assert.match(app, /retryWithTimeout\(async \(\{ signal \}\) => \{[\s\S]*?fetch\(asset\.path, \{ cache: "no-store", signal \}\)/);
  assert.match(app, /reader\.readAsDataURL\(blob\);/);
  assert.match(app, /asset\.mode === "object-url" \? URL\.createObjectURL\(blob\) : await blobToDataUrl\(blob\)/);
  assert.match(app, /document\.documentElement\.style\.setProperty\(asset\.property, `url\("\$\{sourceUrl\}"\)`\);/);
  assert.match(app, /preparedUiImages = ready\.map\(\(\{ image \}\) => image\);/);
  assert.match(app, /preparedUiObjectUrls = objectUrls;/);
  assert.match(app, /await image\.decode\(\);/);
});

test("transport pause, BPM replan and manual advance preserve position explicitly", () => {
  let time = 10;
  const transport = new AudioClockTransport({ now: () => time, bpm: 120 });
  transport.startAt(10, 4);
  time = 11;
  assert.equal(transport.pauseAt(), 6);
  time = 30;
  assert.equal(transport.beatAt(), 6);
  transport.setBpmAt(90, time);
  transport.advanceSeconds(2);
  assert.equal(transport.beatAt(), 9);
  transport.resumeAt(time);
  time = 31;
  assert.equal(transport.beatAt(), 10.5);
});

function makeSession(packageOverrides) {
  const audio = new FakeAudio();
  const manifest = validateMusicPackage(makePackage(packageOverrides));
  const plan = createEasyPerformancePlan(manifest, {
    leadBeats: 2,
    missWindowBeats: 0.25,
    maxMotifGapBeats: 0.5,
    maxMotifSpanBeats: 1,
  });
  const transport = new AudioClockTransport({ now: () => audio.now(), bpm: 60 });
  const session = new PerformanceSession({ manifest, layout: plan.actions, transport, audio });
  session.start(0);
  return { audio, session, layout: plan.actions };
}

function loadRuntimeManifest(packageId) {
  const root = path.join(runtimeRoot, "assets/audio", packageId);
  const manifest = validateRev2RuntimeManifest(JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8")));
  const data = Object.fromEntries(Object.entries(manifest.data).map(([name, reference]) => [
    name,
    JSON.parse(fs.readFileSync(path.join(root, reference.url.replace(/^\.\//, "")), "utf8")),
  ]));
  const handoff = validateRev2HandoffData(manifest, data);
  return { ...manifest, authoredActions: handoff.actions.actions };
}

class MemoryStorage {
  #items = new Map();
  getItem(key) { return this.#items.get(key) ?? null; }
  setItem(key, value) { this.#items.set(key, String(value)); }
}
