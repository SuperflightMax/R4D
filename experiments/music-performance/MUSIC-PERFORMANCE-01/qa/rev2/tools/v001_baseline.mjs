#!/usr/bin/env node

import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const V001_COMMIT = "1c56e05157f1c743a2282fe5a3afe6effc6542ae";
const V001_RUNTIME_TREE = "53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803";
const V001_GIT_ARCHIVE_RUNTIME_TREE = "79f799b942db932f5afa552860096b41fb386f30a00cd4b870a30913754ca042";
const REV2_CANON = "7e7b9d3b8938c6b55084053cefe2e44fe543ade8";
const RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime";

function findRepo(start) {
  let cursor = resolve(start);
  for (;;) {
    if (existsSync(join(cursor, ".git"))) return cursor;
    const parent = dirname(cursor);
    if (parent === cursor) throw new Error("repository root not found");
    cursor = parent;
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function filesUnder(root) {
  const result = [];
  function visit(dir) {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const stat = statSync(path);
      if (stat.isDirectory()) visit(path);
      else if (stat.isFile()) result.push(path);
    }
  }
  visit(root);
  return result;
}

function treeIdentity(root) {
  const rows = filesUnder(root).map((path) => {
    const bytes = readFileSync(path);
    return {
      path: relative(root, path).split(sep).join("/"),
      bytes: bytes.length,
      sha256: sha256(bytes),
    };
  });
  const digest = createHash("sha256");
  for (const row of rows) digest.update(`${row.sha256}  ${row.bytes}  ${row.path}\n`, "utf8");
  return { file_count: rows.length, total_bytes: rows.reduce((sum, row) => sum + row.bytes, 0), sha256: digest.digest("hex") };
}

function quantile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function rounded(value, digits = 6) {
  return value == null ? null : Number(value.toFixed(digits));
}

function describe(values) {
  return {
    count: values.length,
    min: rounded(values.length ? Math.min(...values) : null),
    p10: rounded(quantile(values, 0.10)),
    p25: rounded(quantile(values, 0.25)),
    median: rounded(quantile(values, 0.50)),
    p75: rounded(quantile(values, 0.75)),
    p90: rounded(quantile(values, 0.90)),
    max: rounded(values.length ? Math.max(...values) : null),
  };
}

function groupByBeat(layout) {
  const groups = [];
  for (const event of layout) {
    const previous = groups.at(-1);
    if (previous && Math.abs(previous.beat - event.beat) < 1e-9) previous.events.push(event);
    else groups.push({ beat: event.beat, events: [event] });
  }
  return groups;
}

function densestWindow(events, bpm, seconds, hand = null) {
  const selected = events
    .filter((event) => hand == null || (event.lane < 2 ? "left" : "right") === hand)
    .map((event) => ({ ...event, time_s: event.beat * 60 / bpm }));
  let best = { count: 0, start_s: null, end_s: null, event_ids: [] };
  for (let start = 0; start < selected.length; start += 1) {
    let end = start;
    while (end < selected.length && selected[end].time_s - selected[start].time_s <= seconds + 1e-9) end += 1;
    const slice = selected.slice(start, end);
    if (slice.length > best.count) {
      best = {
        count: slice.length,
        start_s: rounded(slice[0].time_s),
        end_s: rounded(slice.at(-1).time_s),
        event_ids: slice.map((event) => event.id),
      };
    }
  }
  return best;
}

function topHardWindows(events, bpm) {
  const candidates = [];
  const seen = new Set();
  for (const event of events) {
    if (seen.has(event.beat)) continue;
    seen.add(event.beat);
    const start = event.beat * 60 / bpm;
    const inside = events.filter((candidate) => {
      const time = candidate.beat * 60 / bpm;
      return time >= start - 1e-9 && time <= start + 1 + 1e-9;
    });
    candidates.push({
      start_beat: event.beat,
      start_s: rounded(start),
      action_count: inside.length,
      onset_count: new Set(inside.map((candidate) => candidate.beat)).size,
      event_ids: inside.map((candidate) => candidate.id),
    });
  }
  return candidates
    .sort((left, right) => right.action_count - left.action_count || left.start_beat - right.start_beat)
    .slice(0, 5);
}

function handMetrics(layout, bpm, hand) {
  const events = layout.filter((event) => (event.lane < 2 ? "left" : "right") === hand);
  const gaps = [];
  const repetitions = [];
  const transfers = [];
  for (let index = 1; index < events.length; index += 1) {
    const previous = events[index - 1];
    const current = events[index];
    const gap = (current.beat - previous.beat) * 60 / bpm;
    const row = {
      from: previous.id,
      to: current.id,
      from_lane: previous.lane,
      to_lane: current.lane,
      gap_s: rounded(gap),
    };
    gaps.push(gap);
    if (previous.lane === current.lane) repetitions.push(row);
    else transfers.push(row);
  }
  return {
    action_count: events.length,
    gap_s: describe(gaps),
    same_lane_repetition_count: repetitions.length,
    adjacent_lane_transfer_count: transfers.length,
    fastest_repetitions: repetitions.sort((a, b) => a.gap_s - b.gap_s).slice(0, 5),
    fastest_transfers: transfers.sort((a, b) => a.gap_s - b.gap_s).slice(0, 5),
    densest_1s: densestWindow(layout, bpm, 1, hand),
  };
}

function packageMetrics(manifest, layout, bpm) {
  const groups = groupByBeat(layout);
  const onsetGaps = [];
  for (let index = 1; index < groups.length; index += 1) {
    onsetGaps.push((groups[index].beat - groups[index - 1].beat) * 60 / bpm);
  }
  const simultaneous = groups
    .filter((group) => group.events.length > 1)
    .map((group) => ({
      beat: group.beat,
      time_s: rounded(group.beat * 60 / bpm),
      event_ids: group.events.map((event) => event.id),
      lanes: group.events.map((event) => event.lane),
      hands: group.events.map((event) => event.lane < 2 ? "left" : "right"),
    }));
  const holds = layout.filter((event) => event.kind === "hold").map((event) => ({
    event_id: event.id,
    lane: event.lane,
    hand: event.lane < 2 ? "left" : "right",
    beat: event.beat,
    duration_beats: event.durationBeats,
    duration_s: rounded(event.durationBeats * 60 / bpm),
  }));
  const elapsed = manifest.durationBeats * 60 / bpm;
  return {
    bpm,
    duration_s: rounded(elapsed),
    action_count: layout.length,
    onset_group_count: groups.length,
    action_rate_per_s: rounded(layout.length / elapsed),
    onset_interval_s: describe(onsetGaps),
    simultaneous_group_count: simultaneous.length,
    simultaneous_groups: simultaneous,
    hold_count: holds.length,
    hold_duration_s: describe(holds.map((hold) => hold.duration_s)),
    holds,
    hands: {
      left: handMetrics(layout, bpm, "left"),
      right: handMetrics(layout, bpm, "right"),
    },
    densest_1s_all_actions: densestWindow(layout, bpm, 1),
    hard_windows_1s: topHardWindows(layout, bpm),
  };
}

function main() {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const repo = findRepo(scriptDir);
  const outputIndex = process.argv.indexOf("--out");
  if (outputIndex < 0 || !process.argv[outputIndex + 1]) throw new Error("usage: v001_baseline.mjs --out <json>");
  const output = resolve(process.cwd(), process.argv[outputIndex + 1]);

  const temporary = mkdtempSync(join(tmpdir(), "mpqa-v001-archive-"));
  process.once("exit", () => rmSync(temporary, { recursive: true, force: true }));
  const archive = join(temporary, "v001.tar");
  const archived = spawnSync("git", ["archive", "--format=tar", `--output=${archive}`, V001_COMMIT, RUNTIME_PREFIX], { cwd: repo });
  if (archived.status !== 0) throw new Error(`git archive failed: ${archived.stderr?.toString() ?? "unknown error"}`);
  const extracted = spawnSync("tar", ["-xf", archive, "-C", temporary], { cwd: repo });
  if (extracted.status !== 0) throw new Error(`tar extraction failed: ${extracted.stderr?.toString() ?? "unknown error"}`);
  const runtime = join(temporary, ...RUNTIME_PREFIX.split("/"));
  const runtimeIdentity = treeIdentity(runtime);
  if (runtimeIdentity.sha256 !== V001_GIT_ARCHIVE_RUNTIME_TREE) {
    throw new Error(`v001 git-archive runtime tree mismatch: ${runtimeIdentity.sha256}`);
  }

  const catalog = JSON.parse(readFileSync(join(runtime, "package-catalog.json"), "utf8"));
  const layoutModulePath = join(runtime, "src", "core", "layout.js");
  return import(pathToFileURL(layoutModulePath).href).then(({ createDeterministicLayout }) => {
    const packages = [];
    for (const entry of catalog.packages) {
      const manifestPath = resolve(runtime, entry.manifest.replace(/^\.\//, ""));
      const manifestBytes = readFileSync(manifestPath);
      const manifestHash = sha256(manifestBytes);
      const manifest = JSON.parse(manifestBytes);
      const layout = createDeterministicLayout(manifest.events);
      const reverse = createDeterministicLayout([...manifest.events].reverse());
      const signature = (items) => items.map(({ id, beat, lane, kind }) => ({ id, beat, lane, kind }));
      if (JSON.stringify(signature(layout)) !== JSON.stringify(signature(reverse))) {
        throw new Error(`${entry.id} layout is not deterministic`);
      }
      packages.push({
        id: manifest.id,
        title: manifest.title,
        manifest_checkout_sha256: entry.manifestSha256,
        manifest_git_blob_sha256: manifestHash,
        event_count: manifest.events.length,
        duration_beats: manifest.durationBeats,
        lane_counts: Object.fromEntries([0, 1, 2, 3].map((lane) => [lane, layout.filter((event) => event.lane === lane).length])),
        layout_sha256: sha256(Buffer.from(JSON.stringify(signature(layout)))),
        tempo_metrics: manifest.tempoOptions.map((option) => packageMetrics(manifest, layout, option.tempoBpm)),
      });
    }

    const result = {
      schema: "music-performance.rev2.v001-baseline.v1",
      generated_at_utc: new Date().toISOString(),
      rev2_canon_commit: REV2_CANON,
      source: {
        candidate_commit: V001_COMMIT,
        runtime_tree_sha256: V001_RUNTIME_TREE,
        git_archive_runtime_tree_sha256: runtimeIdentity.sha256,
        runtime_file_count: runtimeIdentity.file_count,
        runtime_total_bytes: runtimeIdentity.total_bytes,
        byte_source: "git archive of exact v001 commit; independent Windows checkout identity retained separately",
        working_head_runtime_diff: "NOT_READ_OR_REQUIRED",
        layout_source_sha256: sha256(readFileSync(layoutModulePath)),
      },
      definitions: {
        action: "one v001 manifest event after deterministic four-lane layout",
        onset_interval: "time between adjacent distinct action onset beats",
        repetition: "adjacent actions assigned to the same hand and same lane",
        transfer: "adjacent actions assigned to the same hand but its other lane",
        simultaneous_group: "two actions at the same onset beat; each action is counted",
        hard_window: "descriptive densest inclusive one-second window, not a human limit",
      },
      comparison_guidance: {
        status: "REFERENCE_ONLY_NOT_A_UNIVERSAL_HUMAN_NORM",
        easy_pattern_goal: "compare candidate action frequency and intervals with v001; approximately 2x relief is a correction direction",
        hard_place_goal: "compare candidate densest windows and fastest same-hand gaps with v001; approximately 3x relief is a correction direction",
        prohibited_inference: "these ratios and automated taps do not establish human mobile playability",
      },
      packages,
    };
    writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    console.log(JSON.stringify({
      status: "V001_BASELINE_CREATED",
      output,
      packages: packages.length,
      candidate_checkout_runtime_tree_sha256: V001_RUNTIME_TREE,
      git_archive_runtime_tree_sha256: runtimeIdentity.sha256,
    }));
  });
}

main().catch((error) => {
  console.error(error.stack || String(error));
  process.exitCode = 1;
});
