"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks, createMemoryStorage } = require("./harness");

function loadPatchContext(opts) {
	const storage = (opts && opts.localStorage) || createMemoryStorage();
	const chunks = (opts && opts.withRegistry === false)
		? ["01_quProtocol.js", "02_mixerState.js"]
		: ["01_quProtocol.js", "02_mixerState.js", "19_sfRegistry.js"];
	const ctx = loadChunks(chunks, { localStorage: storage, require_client: () => ({}) });
	return { ctx, storage };
}

function plain(x) {
	return JSON.parse(JSON.stringify(x));
}

describe("SF.patch I/O configuration layer", () => {
	it("defaults to all 24 inputs and all 16 MIX_BUS_DEFS outputs active on fresh boot", () => {
		const { ctx } = loadPatchContext();
		const st = ctx.SF.patch.getState();
		assert.equal(st.maxInputs, 24);
		assert.equal(st.maxOutputs, 16);
		assert.equal(st.version, 1);
		assert.equal(st.activeInputs.length, 24);
		assert.equal(st.activeOutputs.length, 16);
		assert.equal(ctx.SF.patch.isInputActive(0), true);
		assert.equal(ctx.SF.patch.isInputActive(23), true);
		assert.equal(ctx.SF.patch.isInputActive(24), false);
		assert.equal(ctx.SF.patch.isInputActive(-1), false);
		assert.equal(ctx.SF.patch.isInputActive(1.5), false);
		assert.equal(ctx.SF.patch.isOutputActive("LR"), true);
		assert.equal(ctx.SF.patch.isOutputActive("MTX2"), true);
		assert.equal(ctx.SF.patch.isOutputActive("NOPE"), false);
		assert.deepEqual(plain(ctx.SF.patch.getActiveInputs()), Array.from({ length: 24 }, (_, i) => i));
		assert.deepEqual(plain(ctx.SF.patch.getActiveOutputs()), plain(ctx.MIX_BUS_DEFS.map((b) => b.key)));
	});

	it("works cleanly even when 02_mixerState.js loads before 19_sfRegistry.js", () => {
		const { ctx } = loadPatchContext({ withRegistry: false });
		assert.equal(ctx.SF.patch.getActiveInputs().length, 24);
		const r = ctx.SF.patch.removeInput();
		assert.equal(r.ok, true);
		assert.equal(r.ch, 23);
		assert.equal(ctx.SF.patch.getActiveInputs().length, 23);
	});

	it("adds and removes inputs respecting min=1, max=24, and next-free/highest-active order", () => {
		const { ctx } = loadPatchContext();
		const p = ctx.SF.patch;

		const atMax = p.addInput();
		assert.equal(atMax.ok, false);
		assert.equal(atMax.reason, "max_inputs");

		// Remove highest active (23), then explicit ch 2
		const r1 = p.removeInput();
		assert.equal(r1.ok, true);
		assert.equal(r1.ch, 23);
		assert.equal(p.isInputActive(23), false);
		assert.equal(p.getActiveInputs().length, 23);

		const r2 = p.removeInput(2);
		assert.equal(r2.ok, true);
		assert.equal(r2.ch, 2);
		assert.equal(p.isInputActive(2), false);

		const dupOff = p.removeInput(2);
		assert.equal(dupOff.ok, false);
		assert.equal(dupOff.reason, "already_inactive");

		const badIdx = p.removeInput(25);
		assert.equal(badIdx.ok, false);
		assert.equal(badIdx.reason, "invalid_input");

		// Next free input should be lowest inactive (2), then 23
		const a1 = p.addInput();
		assert.equal(a1.ok, true);
		assert.equal(a1.ch, 2);
		const a2 = p.addInput();
		assert.equal(a2.ok, true);
		assert.equal(a2.ch, 23);

		// Already active explicit add fails cleanly
		const dupOn = p.addInput(0);
		assert.equal(dupOn.ok, false);
		assert.equal(dupOn.reason, "already_active");

		// Drain down to 1 active input
		assert.equal(p.setActiveInputs([7]).ok, true);
		assert.deepEqual(plain(p.getActiveInputs()), [7]);
		const rMin = p.removeInput();
		assert.equal(rMin.ok, false);
		assert.equal(rMin.reason, "min_inputs");
		assert.deepEqual(plain(p.getActiveInputs()), [7]);
	});

	it("adds and removes outputs while protecting Main LR and respecting 1..16 limits", () => {
		const { ctx } = loadPatchContext();
		const p = ctx.SF.patch;

		const atMax = p.addOutput();
		assert.equal(atMax.ok, false);
		assert.equal(atMax.reason, "max_outputs");

		const lrDel = p.removeOutput("LR");
		assert.equal(lrDel.ok, false);
		assert.equal(lrDel.reason, "protected_lr");
		assert.equal(p.isOutputActive("LR"), true);

		const rLast = p.removeOutput();
		assert.equal(rLast.ok, true);
		assert.equal(rLast.bus, "MTX2");
		assert.equal(p.isOutputActive("MTX2"), false);

		const rM1 = p.removeOutput("M1");
		assert.equal(rM1.ok, true);
		assert.equal(rM1.bus, "M1");

		// First inactive in MIX_BUS_DEFS order is M1, then MTX2
		const a1 = p.addOutput();
		assert.equal(a1.ok, true);
		assert.equal(a1.bus, "M1");
		const a2 = p.addOutput();
		assert.equal(a2.ok, true);
		assert.equal(a2.bus, "MTX2");

		// Set to LR only (always keeps LR even if omitted)
		p.setActiveOutputs(["M2"]);
		assert.deepEqual(plain(p.getActiveOutputs()), ["LR", "M2"]);
		assert.equal(p.removeOutput("M2").ok, true);
		assert.deepEqual(plain(p.getActiveOutputs()), ["LR"]);
		const minOut = p.removeOutput();
		assert.equal(minOut.ok, false);
		assert.equal(minOut.reason, "min_outputs");
	});

	it("supports setActiveInputs(count|array), setActiveOutputs(array), and resetAllActive()", () => {
		const { ctx } = loadPatchContext();
		const p = ctx.SF.patch;

		assert.equal(p.setActiveInputs(12).ok, true);
		assert.deepEqual(plain(p.getActiveInputs()), Array.from({ length: 12 }, (_, i) => i));

		p.setActiveInputs(0);
		assert.deepEqual(plain(p.getActiveInputs()), [0]);

		p.setActiveInputs(99);
		assert.equal(p.getActiveInputs().length, 24);

		p.setActiveInputs([9, 3, 9, -2, 40, 1.2, 5]);
		assert.deepEqual(plain(p.getActiveInputs()), [3, 5, 9]);

		const emptyErr = p.setActiveInputs([]);
		assert.equal(emptyErr.ok, false);
		assert.equal(emptyErr.reason, "min_inputs");

		p.setActiveOutputs(["FX2", "M1", "UNKNOWN", "M1"]);
		assert.deepEqual(plain(p.getActiveOutputs()), ["LR", "M1", "FX2"]);

		p.resetAllActive();
		assert.equal(p.getActiveInputs().length, 24);
		assert.equal(p.getActiveOutputs().length, 16);
	});

	it("persists active config in localStorage and survives fresh context reload", () => {
		const storage = createMemoryStorage();
		const first = loadPatchContext({ localStorage: storage });
		first.ctx.SF.patch.setActiveInputs([0, 1, 2, 3, 10]);
		first.ctx.SF.patch.setActiveOutputs(["M1", "M2", "FX1"]);

		const raw = storage.getItem(first.ctx.SF.patch.STORAGE_KEY);
		assert.ok(raw, "expected persisted localStorage entry");
		const parsed = JSON.parse(raw);
		assert.deepEqual(parsed.activeInputs, [0, 1, 2, 3, 10]);
		assert.deepEqual(parsed.activeOutputs, ["LR", "M1", "M2", "FX1"]);

		const second = loadPatchContext({ localStorage: storage });
		assert.deepEqual(plain(second.ctx.SF.patch.getActiveInputs()), [0, 1, 2, 3, 10]);
		assert.deepEqual(plain(second.ctx.SF.patch.getActiveOutputs()), ["LR", "M1", "M2", "FX1"]);

		// Corrupt JSON gracefully falls back to all 24/16
		const badStorage = createMemoryStorage({
			[first.ctx.SF.patch.STORAGE_KEY]: "{not-valid-json"
		});
		const third = loadPatchContext({ localStorage: badStorage });
		assert.equal(third.ctx.SF.patch.getActiveInputs().length, 24);
		assert.equal(third.ctx.SF.patch.getActiveOutputs().length, 16);
	});

	it("emits patch:changed events on SF.bus with accurate diffs and skips no-op writes", () => {
		const { ctx } = loadPatchContext();
		const events = [];
		const off = ctx.SF.bus.on("patch:changed", (ev) => events.push(ev));

		ctx.SF.patch.removeInput(5);
		ctx.SF.patch.addInput(5);
		ctx.SF.patch.setActiveInputs(24); // no-op since all 24 active
		ctx.SF.patch.setActiveOutputs(["M1", "FX1"]);

		off();
		ctx.SF.patch.removeInput(0); // unsubscribed

		assert.equal(events.length, 3);
		assert.equal(events[0].action, "remove_input");
		assert.deepEqual(plain(events[0].removedInputs), [5]);
		assert.deepEqual(plain(events[0].addedInputs), []);
		assert.equal(events[1].action, "add_input");
		assert.deepEqual(plain(events[1].addedInputs), [5]);
		assert.equal(events[2].action, "set_outputs");
		assert.equal(events[2].removedOutputs.includes("MTX2"), true);
		assert.deepEqual(plain(events[2].state.activeOutputs), ["LR", "M1", "FX1"]);
	});

	it("preserves Qu-24 hardware shape, fixes mixPrePost/mixAssigns defaults, and leaves wire frames unchanged", () => {
		const { ctx } = loadPatchContext();
		const snap = ctx.createDefaultMixerSnapshot();
		assert.equal(snap.strips.length, 24);
		assert.equal(Object.keys(snap.busMasters).length, 16);

		// Verify mixPrePost default fix: M1..M9_10 PRE=true, FX/GRP/MTX POST=false
		const s0 = snap.strips[0];
		for (const k of ["M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10"]) {
			assert.equal(s0.mixPrePost[k], true, `${k} should default PRE`);
			assert.equal(s0.mixAssigns[k], true, `${k} should default assigned ON at -60 dB`);
		}
		for (const k of ["FX1", "FX2", "FX3", "FX4"]) {
			assert.equal(s0.mixPrePost[k], false, `${k} should default POST`);
			assert.equal(s0.mixAssigns[k], true, `${k} should default assigned ON at -60 dB`);
		}
		for (const k of ["GRP1", "GRP2", "MTX1", "MTX2"]) {
			assert.equal(s0.mixPrePost[k], false, `${k} should default POST`);
			assert.equal(s0.mixAssigns[k], false, `${k} should default unassigned`);
		}

		// Wire frames must be byte-for-byte identical regardless of active patch config
		const framesFull = ctx.buildFullSnapshotFrames(snap, 0, "classic");
		ctx.SF.patch.setActiveInputs(4);
		ctx.SF.patch.setActiveOutputs(["M1"]);
		const snapWithPatch = { ...snap, patchConfig: ctx.SF.patch.getState() };
		const framesReduced = ctx.buildFullSnapshotFrames(snapWithPatch, 0, "classic");

		assert.equal(framesReduced.length, framesFull.length);
		assert.deepEqual(
			plain(framesReduced.map((f) => f.bytes)),
			plain(framesFull.map((f) => f.bytes))
		);

		// normalizeMixerSnapshot still enforces 24-strip hardware shape and strips patchConfig
		const norm = ctx.normalizeMixerSnapshot(snapWithPatch);
		assert.equal(norm.strips.length, 24);
		assert.equal("patchConfig" in norm, false);
	});

	it("handles applyImport for legacy snapshots (no patchConfig) and partial patchConfig safely", () => {
		const { ctx } = loadPatchContext();
		const events = [];
		ctx.SF.bus.on("patch:changed", (ev) => events.push(ev));

		ctx.SF.patch.applyImport({ activeInputs: [1, 4, 4, 99], activeOutputs: ["M3"] });
		assert.deepEqual(plain(ctx.SF.patch.getActiveInputs()), [1, 4]);
		assert.deepEqual(plain(ctx.SF.patch.getActiveOutputs()), ["LR", "M3"]);
		assert.equal(events[0].action, "import");
		assert.equal(events[0].cleanRemoved, false);
		assert.equal(events[0].skipRestore, true);

		// Legacy file without patchConfig restores all 24/16
		ctx.SF.patch.applyImport(null);
		assert.equal(ctx.SF.patch.getActiveInputs().length, 24);
		assert.equal(ctx.SF.patch.getActiveOutputs().length, 16);
	});

	it("validates IoPatchEditor import/export and FaderDeck source contracts without syntax errors", () => {
		const fs = require("node:fs");
		const path = require("node:path");
		const vm = require("node:vm");
		const srcDir = path.resolve(__dirname, "../../src_web");
		for (const file of ["02_mixerState.js", "08_IoPatchEditor.js", "10_FaderDeck.js", "18_App_main.js"]) {
			const code = fs.readFileSync(path.join(srcDir, file), "utf8");
			// Compile check via vm.Script (catches any syntax issues)
			new vm.Script(code, { filename: file });
		}
		const ioCode = fs.readFileSync(path.join(srcDir, "08_IoPatchEditor.js"), "utf8");
		assert.match(ioCode, /io-add-input/);
		assert.match(ioCode, /io-remove-input/);
		assert.match(ioCode, /io-add-output/);
		assert.match(ioCode, /io-remove-output/);
		assert.match(ioCode, /io-row-remove-/);
		assert.match(ioCode, /parsed\.strips\.length !== 24/);
		assert.match(ioCode, /patchConfig/);
		assert.doesNotMatch(ioCode, /window\.confirm\s*\(/);
		assert.match(ioCode, /Qu-24 hardware: 24 in/);

		const deckCode = fs.readFileSync(path.join(srcDir, "10_FaderDeck.js"), "utf8");
		assert.match(deckCode, /isInputActive/);
		assert.match(deckCode, /isOutputActive/);
	});
});
