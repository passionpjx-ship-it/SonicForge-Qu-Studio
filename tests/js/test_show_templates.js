"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SRC_WEB, loadChunks, createMemoryStorage, createStubDocument } = require("./harness.js");

const BASE_CHUNKS = [
	"19_sfRegistry.js",
	"01_quProtocol.js",
	"02_mixerState.js",
	"04_acoustics.js",
	"20_acousticsMaterials.js",
	"21_acousticsRoom.js",
	"22_acousticsTransducers.js",
	"23_acousticsField.js",
	"24_dspPrimitives.js",
	"25_sourceSynth.js",
	"30_telemetryRecorder.js",
	"31_scorecard.js",
	"37_showTemplates.js",
	"38_ShowPanel.js"
];

function makeFakeTimers() {
	let nowMs = 1_000_000;
	let nextId = 1;
	const intervals = new Map();
	const timeouts = new Map();
	return {
		now: () => nowMs,
		setInterval: (fn, ms) => {
			const id = nextId++;
			intervals.set(id, { fn, ms: Math.max(1, ms || 250), nextAt: nowMs + Math.max(1, ms || 250) });
			return id;
		},
		clearInterval: (id) => {
			intervals.delete(id);
		},
		setTimeout: (fn, ms) => {
			const id = nextId++;
			timeouts.set(id, { fn, at: nowMs + Math.max(0, ms || 0) });
			return id;
		},
		clearTimeout: (id) => {
			timeouts.delete(id);
		},
		advance: (ms) => {
			const target = nowMs + ms;
			let safety = 0;
			while (safety++ < 10000) {
				let soonest = null;
				for (const [id, entry] of intervals.entries()) {
					if (entry.nextAt <= target && (!soonest || entry.nextAt < soonest.at)) {
						soonest = { kind: "interval", id, at: entry.nextAt, entry };
					}
				}
				for (const [id, entry] of timeouts.entries()) {
					if (entry.at <= target && (!soonest || entry.at < soonest.at)) {
						soonest = { kind: "timeout", id, at: entry.at, entry };
					}
				}
				if (!soonest) break;
				nowMs = soonest.at;
				if (soonest.kind === "interval") {
					soonest.entry.nextAt += soonest.entry.ms;
					soonest.entry.fn();
				} else {
					timeouts.delete(soonest.id);
					soonest.entry.fn();
				}
			}
			nowMs = target;
		},
		activeCount: () => intervals.size + timeouts.size
	};
}

function makeFakeCtx(vmCtx) {
	const controls = [];
	const sources = {};
	const calls = { rooms: [], crowd: [], listeners: [], meta: [], ambience: [] };
	const ctx = {
		snapshot: vmCtx.createDefaultMixerSnapshot(),
		acousticScene: vmCtx.SF.acoustics.createDefaultAcousticScene("club"),
		metrics: { gbfDb: 12, fohSpl: 78, rt60: 0.9, ringAlert: false },
		stripSources: sources,
		engine: {
			setAmbience(payload) {
				calls.ambience.push(payload);
			}
		},
		applyControl(ev, src) {
			controls.push({ ev, src });
			ctx.snapshot = vmCtx.applyControlEventToSnapshot(ctx.snapshot, ev);
		},
		updateInputMeta(ch, meta) {
			calls.meta.push({ ch, meta });
			if (ctx.snapshot.strips[ch]) {
				if (meta.name) ctx.snapshot.strips[ch].name = meta.name;
				if (meta.cat) ctx.snapshot.strips[ch].cat = meta.cat;
			}
		},
		setStripSource(ch, spec) {
			sources[ch] = spec;
		},
		setRoom(room) {
			calls.rooms.push(room);
		},
		setCrowdPct(pct) {
			calls.crowd.push(pct);
		},
		setListener(pos) {
			calls.listeners.push(pos);
		},
		setAcousticScene(updater) {
			ctx.acousticScene = typeof updater === "function" ? updater(ctx.acousticScene) : updater;
		}
	};
	return { ctx, controls, sources, calls };
}

function makeFakeTelemetry() {
	let rec = false;
	const markers = [];
	const starts = [];
	let stops = 0;
	return {
		starts,
		markers,
		getStops: () => stops,
		isRecording: () => rec,
		start(opts) {
			rec = true;
			starts.push(opts);
			return { ok: true, id: "run_fake_" + starts.length };
		},
		addMarker(label) {
			if (!rec) return null;
			const m = { label, t: markers.length * 1000 };
			markers.push(m);
			return m;
		},
		stop() {
			if (!rec) return null;
			rec = false;
			stops++;
			return {
				id: "run_fake_" + starts.length,
				genreTarget: starts[starts.length - 1]?.genreTarget || "Acoustic / Vocal",
				events: markers.map((m) => ({ t: m.t, kind: "marker", data: { label: m.label } })),
				samples: {
					hz: 10,
					cols: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
					rows: [[0, -14, -14, -16, 12, 78, 0.9, 0]],
					strips: { rms: [], gr: [] }
				}
			};
		}
	};
}

function loadShowEnv(extraGlobals) {
	const storage = createMemoryStorage();
	const doc = createStubDocument();
	const vmCtx = loadChunks(BASE_CHUNKS, Object.assign({
		require_client: () => ({}),
		document: doc,
		localStorage: storage
	}, extraGlobals || {}));
	return { vmCtx, SF: vmCtx.SF, storage, doc };
}

describe("SF.show templates validation", () => {
	it("loads all 3 standard templates with cue-0 rig_placement -> soundcheck -> doors_walkin, valid phase/ambienceProfile, and 0 errors/warnings", () => {
		const { SF } = loadShowEnv();
		const templates = SF.show.listTemplates();
		assert.equal(templates.length, 3);
		const validPhases = new Set(["placement", "soundcheck", "doors", "show", "outro"]);
		const validProfiles = new Set(["hvac_empty", "doors_murmur", "show_quiet", "show_lively"]);
		const ids = new Set();

		for (const tpl of templates) {
			assert.ok(!ids.has(tpl.id), `duplicate template id: ${tpl.id}`);
			ids.add(tpl.id);
			assert.ok(tpl.inputs.length <= 24, `${tpl.id} exceeds 24 inputs`);
			const res = SF.show.validateTemplate(tpl);
			assert.equal(res.valid, true, `${tpl.id} validation failed: ${res.errors.join("; ")}`);
			assert.equal(res.errors.length, 0);
			assert.equal(res.warnings.length, 0, `${tpl.id} unexpected warnings: ${res.warnings.join("; ")}`);

			// Cue 0 must be rig_placement (phase: placement, ambienceProfile: hvac_empty, duration: 45)
			assert.equal(tpl.cues[0].id, "rig_placement", `${tpl.id} cue 0 should be rig_placement`);
			assert.equal(tpl.cues[0].phase, "placement");
			assert.equal(tpl.cues[0].ambienceProfile, "hvac_empty");
			assert.equal(tpl.cues[0].duration, 45);
			assert.equal(tpl.cues[0].t, 0);

			// Cue 1 must be timed pre-doors soundcheck with hvac_empty
			assert.equal(tpl.cues[1].id, "soundcheck", `${tpl.id} cue 1 should be soundcheck`);
			assert.equal(tpl.cues[1].phase, "soundcheck");
			assert.equal(tpl.cues[1].ambienceProfile, "hvac_empty");
			assert.ok(tpl.cues[1].timeLimitSec > 0);
			assert.equal(tpl.cues[1].t, 45);

			for (const inp of tpl.inputs) {
				const s = SF.show.resolveSource(inp.sourceId);
				assert.equal(s.found, true, `${tpl.id} ch ${inp.ch} source missing: ${inp.sourceId}`);
				const m = SF.show.resolveMicMeta(inp.micId);
				assert.ok(SF.acoustics.MICS[m.resolvedId], `${tpl.id} ch ${inp.ch} mic unresolved: ${inp.micId}`);
				assert.equal(m.usedFallback, false, `${tpl.id} ch ${inp.ch} unexpectedly fell back for ${inp.micId}`);
			}

			const cueIds = new Set();
			for (let i = 0; i < tpl.cues.length; i++) {
				const c = tpl.cues[i];
				assert.ok(!cueIds.has(c.id), `duplicate cue id: ${c.id}`);
				cueIds.add(c.id);
				assert.ok(validPhases.has(c.phase), `${tpl.id}/${c.id} invalid phase: ${c.phase}`);
				assert.ok(validProfiles.has(c.ambienceProfile), `${tpl.id}/${c.id} invalid ambienceProfile: ${c.ambienceProfile}`);
				if (i > 0) {
					assert.ok(c.t >= tpl.cues[i - 1].t, `cue ${c.id} out of order`);
					assert.equal(c.t, tpl.cues[i - 1].t + tpl.cues[i - 1].duration, `${tpl.id}/${c.id} gap/overlap in cue offsets`);
				}
			}
		}

		// Exact cue counts & time limits per contract
		const corp = SF.show.getTemplate("corporate_conference");
		assert.equal(corp.inputs.length, 12);
		assert.equal(corp.outputs.length, 10);
		assert.equal(corp.cues.length, 10);
		assert.equal(corp.cues[1].timeLimitSec, 75);
		assert.equal(corp.cues[2].id, "doors_walkin");
		assert.equal(corp.cues[2].ambienceProfile, "doors_murmur");
		assert.ok(corp.inputs.some((i) => i.micId.startsWith("shure_")));
		assert.ok(corp.outputs.some((o) => o.bus === "M4"));
		assert.equal(corp.inputs.find((i) => i.name === "Aud Mic").lrAssign, false);

		const music = SF.show.getTemplate("music_performance");
		assert.equal(music.inputs.length, 16);
		assert.equal(music.outputs.length, 13);
		assert.equal(music.cues.length, 10);
		assert.equal(music.cues[1].timeLimitSec, 90);
		assert.equal(music.cues[2].id, "doors_walkin");
		assert.equal(music.cues[2].duration, 40);
		assert.equal(music.cues[2].phase, "doors");
		assert.equal(music.cues[2].ambienceProfile, "doors_murmur");
		assert.equal(music.cues[3].id, "walkon_intro");
		assert.ok(music.inputs.some((i) => i.micId === "beta52a"));
		assert.ok(music.inputs.some((i) => i.micId === "sm57"));
		assert.ok(music.inputs.some((i) => i.micId === "e604"));
		assert.ok(music.inputs.some((i) => i.micId === "beta58a"));
		assert.ok(music.inputs.find((i) => i.name === "Ld Vox").sends.M1.pre === true);
		assert.ok(music.inputs.find((i) => i.name === "Ld Vox").sends.FX1.pre === false);

		const gala = SF.show.getTemplate("corporate_awards_gala");
		assert.equal(gala.inputs.length, 6);
		assert.equal(gala.outputs.length, 4);
		assert.equal(gala.cues.length, 7);
		assert.equal(gala.cues[1].timeLimitSec, 60);
		assert.equal(gala.cues[2].id, "dinner_underscore");
		assert.equal(gala.cues[2].phase, "doors");
	});

	it("rejects invalid templates, phases, and ambienceProfiles in validateTemplate", () => {
		const { SF } = loadShowEnv();
		const bad = {
			id: "bad_tpl",
			name: "Bad",
			inputs: Array.from({ length: 25 }, (_, i) => ({ ch: i, name: "X" + i, sourceId: "nonexistent_src" })),
			outputs: [{ bus: "BOGUS", label: "Nope" }],
			cues: [
				{ id: "c1", t: 20, duration: 10, phase: "nope", ambienceProfile: "jungle", actions: [{ type: "bad_action" }] },
				{ id: "c1", t: 5, duration: 0, timeLimitSec: -5, actions: [] }
			]
		};
		const res = SF.show.validateTemplate(bad);
		assert.equal(res.valid, false);
		assert.ok(res.errors.some((e) => e.includes("exceeds 24")));
		assert.ok(res.errors.some((e) => e.includes("nonexistent_src")));
		assert.ok(res.errors.some((e) => e.includes("BOGUS")));
		assert.ok(res.errors.some((e) => e.includes("Duplicate cue id")));
		assert.ok(res.errors.some((e) => e.includes("out of order")));
		assert.ok(res.errors.some((e) => e.includes("bad_action")));
		assert.ok(res.errors.some((e) => e.includes("invalid phase")));
		assert.ok(res.errors.some((e) => e.includes("invalid ambienceProfile")));
		assert.ok(res.errors.some((e) => e.includes("invalid timeLimitSec")));
	});

	it("resolves Shure lav IDs directly, falls back when missing, and resolves custom SF.library & direct source specs", () => {
		const { SF } = loadShowEnv();
		const saved = SF.acoustics.MICS.shure_mx150;
		delete SF.acoustics.MICS.shure_mx150;
		const fb = SF.show.resolveMicMeta("shure_mx150");
		assert.equal(fb.usedFallback, true);
		assert.ok(SF.acoustics.MICS[fb.resolvedId]);

		SF.acoustics.MICS.shure_mx150 = saved || { id: "shure_mx150", worn: true, category: "lavalier" };
		const direct = SF.show.resolveMicMeta("shure_mx150");
		assert.equal(direct.usedFallback, false);
		assert.equal(direct.resolvedId, "shure_mx150");

		// Custom SF.library item
		SF.library = {
			getItem(id) {
				if (id === "lib_custom_vox") {
					return { id: "lib_custom_vox", name: "CEO Keynote Voice", kind: "voice", category: "vox", isFactory: false, procedural: { engine: "formant_voice", params: { pitchHz: 185 } }, gainDb: -1 };
				}
				return null;
			},
			list() {
				return [{ id: "lib_custom_vox", name: "CEO Keynote Voice", kind: "voice", category: "vox", isFactory: false, procedural: { engine: "formant_voice", params: { pitchHz: 185 } }, gainDb: -1 }];
			}
		};
		const libRes = SF.show.resolveSource("lib_custom_vox");
		assert.equal(libRes.found, true);
		assert.equal(libRes.isCustom, true);
		assert.equal(libRes.origin, "library");
		assert.equal(libRes.spec.engine, "formant_voice");

		// Direct spec object
		const directSrc = SF.show.resolveSource({ id: "direct_pad", name: "Direct Pad", kind: "buffer", category: "inst" });
		assert.equal(directSrc.found, true);
		assert.equal(directSrc.isCustom, true);
		assert.equal(directSrc.origin, "direct");
	});
});

describe("SF.show template application, template-matched 3D speakers & SF.patch integration", () => {
	it("applies inputs, outputs, sources, template-matched 3D speakers, mix_assign value, and SF.patch", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx, controls, sources, calls } = makeFakeCtx(vmCtx);
		const patchCalls = { inputs: null, outputs: null };
		SF.patch = {
			setActiveInputs(arr) { patchCalls.inputs = arr; return { ok: true }; },
			setActiveOutputs(arr) { patchCalls.outputs = arr; return { ok: true }; }
		};
		let wornCalled = false;
		SF.acoustics.MICS.shure_mx150 = Object.assign({}, SF.acoustics.MICS.shure_mx150 || SF.acoustics.MICS.sm58, { id: "shure_mx150", worn: true });
		SF.acoustics.wornMicDefaults = (micId, pos) => {
			wornCalled = true;
			return { position: { x: pos.x, y: pos.y - 0.15, z: pos.z + 0.05 }, aimDeg: 65 };
		};

		const res = SF.show.applyTemplate("corporate_conference", ctx);
		assert.equal(res.ok, true);
		assert.equal(res.patchApplied, true);
		assert.equal(patchCalls.inputs.length, 12);
		assert.equal(patchCalls.outputs.length, 10);
		assert.ok(patchCalls.outputs.includes("LR"));
		assert.ok(patchCalls.outputs.includes("M4"));
		assert.equal(sources[0].id, "vox_baritone_spoken");
		assert.equal(ctx.snapshot.strips[0].name, "MC Lav");
		assert.equal(ctx.snapshot.strips[0].mixAssigns.M1, true);
		assert.equal(ctx.snapshot.strips[0].mixPrePost.M1, true);
		assert.equal(ctx.snapshot.strips[0].mixPrePost.FX1, false);
		assert.equal(ctx.snapshot.busMasters.MTX1.delayEnabled, true);
		assert.equal(ctx.snapshot.busMasters.MTX1.delayMs, 42);
		assert.equal(ctx.snapshot.strips[23].mute, true);
		assert.equal(ctx.snapshot.strips[23].fader, -60);
		assert.equal(wornCalled, true);

		// Verify mix_assign strictly uses `value` (never `assigned`)
		const mixAssignEvs = controls.filter((c) => c.ev.control === "mix_assign");
		assert.ok(mixAssignEvs.length > 0);
		for (const c of mixAssignEvs) {
			assert.equal(typeof c.ev.value, "boolean");
			assert.equal("assigned" in c.ev, false);
		}

		// Template-matched 3D speakers populated for corporate_conference (LR + Subs + M1/M2/M3 + MTX1 delays)
		assert.ok(calls.rooms.length === 1);
		assert.equal(ctx.acousticScene.room.preset, "ballroom");
		assert.equal(ctx.acousticScene.room.audiencePct, 75);
		const buses = new Set(ctx.acousticScene.speakers.map((s) => s.bus));
		assert.ok(buses.has("LR"));
		assert.ok(buses.has("M1"));
		assert.ok(buses.has("M2"));
		assert.ok(buses.has("M3"));
		assert.ok(buses.has("MTX1"));
		assert.ok(ctx.acousticScene.speakers.some((s) => s.speakerId === "qsc_ks118" || s.speakerId === "sub_18" || s.speakerId === "sub_dual18"));
		assert.ok(ctx.acousticScene.speakers.some((s) => s.speakerId === "qsc_k12_2" || s.speakerId === "point_12_2way"));
		assert.ok(ctx.acousticScene.speakers.some((s) => s.speakerId === "delay_tower_10"));

		const mcMic = ctx.acousticScene.mics.find((m) => m.stripId === 0);
		assert.equal(mcMic.micId, "shure_mx150");
		assert.equal(mcMic.aim.el, 65);
	});

	it("degrades gracefully when SF.patch is absent and populates music_performance M1..M4 + front fills", () => {
		const { vmCtx, SF } = loadShowEnv();
		delete SF.patch;
		const { ctx } = makeFakeCtx(vmCtx);
		const res = SF.show.applyTemplate("music_performance", ctx);
		assert.equal(res.ok, true);
		assert.equal(res.patchApplied, false);
		assert.equal(ctx.snapshot.strips[0].name, "Kick");
		assert.equal(ctx.snapshot.strips[12].name, "Ld Vox");
		const buses = new Set(ctx.acousticScene.speakers.map((s) => s.bus));
		assert.ok(buses.has("M1"));
		assert.ok(buses.has("M2"));
		assert.ok(buses.has("M3"));
		assert.ok(buses.has("M4"));
		assert.ok(ctx.acousticScene.speakers.some((s) => s.speakerId === "front_fill_8"));
	});
});

describe("SF.show runner state machine, timed pre-doors soundcheck, ambience & persistence", () => {
	it("walks rehearsal soundcheck -> doors -> show, expires without auto-advance, marks late reads, and toggles ambience", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx, calls } = makeFakeCtx(vmCtx);
		const tel = makeFakeTelemetry();
		const timers = makeFakeTimers();
		const ambEvents = [];
		const scEvents = [];
		SF.bus.on("show:ambience", (p) => ambEvents.push(p));
		SF.bus.on("show:soundcheck", (p) => scEvents.push(p));

		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			telemetry: tel,
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			storage,
			tickMs: 1000
		});

		let st = runner.load("corporate_conference", { apply: true });
		assert.equal(st.status, "idle");
		assert.equal(st.phase, "idle");
		assert.equal(st.currentIndex, -1);
		assert.equal(st.ambience.enabled, false);
		assert.equal(st.ambience.levelDb, -34);
		assert.equal(st.soundcheck.limitSec, 75);
		assert.equal(st.soundcheck.totalMics, 9);

		// GO -> cue 0 (rig_placement, phase: placement, hvac_empty)
		st = runner.go();
		assert.equal(st.status, "running");
		assert.equal(st.phase, "placement");
		assert.equal(st.currentIndex, 0);
		assert.equal(st.currentCue.id, "rig_placement");
		assert.equal(st.soundcheck.active, false);
		assert.equal(st.ambience.enabled, true);
		assert.equal(st.ambience.profile, "hvac_empty");
		assert.equal(tel.isRecording(), true);
		assert.equal(tel.markers.length, 1);
		assert.equal(calls.ambience[calls.ambience.length - 1].profile, "hvac_empty");
		assert.equal(calls.ambience[calls.ambience.length - 1].enabled, true);
		assert.ok(ambEvents.some((e) => e.enabled === true && e.profile === "hvac_empty"));

		// GO -> cue 1 (timed soundcheck, hvac_empty)
		st = runner.go();
		assert.equal(st.status, "running");
		assert.equal(st.phase, "soundcheck");
		assert.equal(st.currentIndex, 1);
		assert.equal(st.currentCue.id, "soundcheck");
		assert.equal(st.soundcheck.active, true);
		assert.equal(tel.markers.length, 2);

		// Read ch 0 on time
		st = runner.readMic(0);
		assert.equal(st.soundcheck.activeTestCh, 0);
		assert.equal(st.soundcheck.channels[0].read, true);
		assert.equal(st.soundcheck.channels[0].late, false);
		assert.equal(st.soundcheck.readMics, 1);
		assert.ok(scEvents.length > 0);

		// Auto-mark ch 1 read via SF.bus "control" when healthy HPF & no ring
		ctx.snapshot.strips[1].hpf = true;
		ctx.snapshot.strips[1].mute = false;
		SF.bus.emit("control", { event: { control: "mute", ch: 1, mute: false }, source: "ui" });
		assert.equal(runner.getState().soundcheck.channels[1].read, true);
		assert.equal(runner.getState().soundcheck.readMics, 2);

		// Do NOT auto-mark ch 2 when HPF is bypassed on vocal mic
		ctx.snapshot.strips[2].hpf = false;
		ctx.snapshot.strips[2].mute = false;
		SF.bus.emit("control", { event: { control: "mute", ch: 2, mute: false }, source: "ui" });
		assert.equal(runner.getState().soundcheck.channels[2].read, false);

		// Rehearsal mode does NOT auto-advance at 75s, instead flips expired=true
		timers.advance(80_000);
		st = runner.getState();
		assert.equal(st.currentIndex, 1);
		assert.equal(st.phase, "soundcheck");
		assert.equal(st.soundcheck.expired, true);
		assert.equal(st.soundcheck.remainingSec, 0);

		// Reading after expiry marks late:true without inflating on-time readMics
		st = runner.readMic(2);
		assert.equal(st.soundcheck.channels[2].late, true);
		assert.equal(st.soundcheck.channels[2].read, false);
		assert.equal(st.soundcheck.readMics, 2);

		// Manual GO -> cue 2 (doors_walkin, doors_murmur) — manualMixMode defaults to true so faders/mutes stay put!
		st = runner.go();
		assert.equal(st.manualMixMode, true);
		assert.equal(st.currentIndex, 2);
		assert.equal(st.currentCue.id, "doors_walkin");
		assert.equal(st.phase, "doors");
		assert.equal(st.ambience.profile, "doors_murmur");
		assert.equal(st.soundcheck.active, false);
		assert.equal(ctx.snapshot.strips[9].fader, -12);
		assert.equal(ctx.snapshot.strips[9].mute, false);
		assert.ok(st.rpg.nextPrepSteps.length > 0);
		assert.ok(st.rpg.nextPrepSummary.includes("WalkIn"));
		assert.ok(st.rpg.narratorHistory.some((h) => h.kind === "cue" && h.phase === "doors" && h.text.includes("Manual faders:")));

		// GO -> cue 3 (welcome_mc, show_quiet) — ch 0 stays muted & at -60 until user moves it manually!
		ctx.snapshot.strips[0].fader = -60;
		ctx.snapshot.strips[0].mute = true;
		st = runner.go();
		assert.equal(st.currentIndex, 3);
		assert.equal(st.currentCue.id, "welcome_mc");
		assert.equal(st.phase, "show");
		assert.equal(st.ambience.profile, "show_quiet");
		assert.equal(ctx.snapshot.strips[0].mute, true);
		assert.equal(ctx.snapshot.strips[0].fader, -60);
		assert.ok(st.rpg.nextPrepSummary.includes("MC Lav"));
		assert.ok(st.rpg.narratorHistory.some((h) => h.kind === "cue" && h.phase === "show" && h.text.includes("MC Lav") && h.text.includes("Manual faders:")));
		assert.ok(st.rpg.nextPrepSteps.some((s) => s.ch === 0 && s.mute === false));
		assert.equal(tel.markers.length, 4);

		// Prev -> back to doors_walkin — user's manual ch 0 state is preserved
		ctx.snapshot.strips[0].mute = false;
		st = runner.prev();
		assert.equal(st.currentIndex, 2);
		assert.equal(ctx.snapshot.strips[0].mute, false);

		// Pause halts elapsed clock
		st = runner.pause();
		assert.equal(st.status, "paused");
		const pausedElapsed = st.elapsedSec;
		timers.advance(10_000);
		assert.equal(runner.getState().elapsedSec, pausedElapsed);
		assert.equal(timers.activeCount(), 0);

		// Resume restarts timer
		st = runner.resume();
		assert.equal(st.status, "running");
		timers.advance(5_000);
		assert.ok(runner.getState().elapsedSec > pausedElapsed);

		// Jump to live_qa (show_lively)
		st = runner.jumpTo("live_qa");
		assert.equal(st.currentCue.id, "live_qa");
		assert.equal(st.ambience.profile, "show_lively");

		// Clamping ambience levelDb & auto preference persistence
		st = runner.setAmbience({ levelDb: -5, auto: false });
		assert.equal(st.ambience.levelDb, -18);
		assert.equal(st.ambience.auto, false);
		st = runner.setAmbience({ levelDb: -99 });
		assert.equal(st.ambience.levelDb, -60);
		st = runner.setAmbience({ levelDb: -32, auto: true });
		assert.equal(st.ambience.levelDb, -32);

		// Checklist toggles and persists across runner instances
		st = runner.toggleChecklist("panel_setup", 0);
		assert.equal(st.checked.panel_setup[0], true);
		const runner2 = SF.show.createRunner({ storage, getCtx: () => ctx, telemetry: tel });
		assert.equal(runner2.getState().templateId, "corporate_conference");
		assert.equal(runner2.getState().checked.panel_setup[0], true);
		assert.equal(runner2.getState().ambience.levelDb, -32);
		runner2.dispose();

		// Restart resets cleanly, turns ambience off while keeping auto & levelDb preference
		st = runner.restart();
		assert.equal(st.status, "idle");
		assert.equal(st.phase, "idle");
		assert.equal(st.currentIndex, -1);
		assert.equal(st.elapsedSec, 0);
		assert.equal(st.ambience.enabled, false);
		assert.equal(st.ambience.levelDb, -32);
		assert.equal(st.ambience.auto, true);
		assert.equal(tel.isRecording(), false);
		assert.equal(tel.getStops(), 1);
		assert.equal(timers.activeCount(), 0);
		runner.dispose();
	});

	it("readNextMic steps through every mic with NOM=1 muting and parks all stage mics muted after last mic", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			telemetry: makeFakeTelemetry(),
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			storage,
			tickMs: 1000
		});
		runner.load("corporate_awards_gala", { apply: true });
		runner.go(); // 5 stage channels: 0..4 (Fanfare ch 5 excluded)
		assert.equal(runner.getState().soundcheck.totalMics, 5);

		runner.readNextMic(); // ch 0 open
		assert.equal(runner.getState().soundcheck.activeTestCh, 0);
		assert.equal(ctx.snapshot.strips[0].mute, false);

		runner.readNextMic(); // ch 0 muted, ch 1 open
		assert.equal(ctx.snapshot.strips[0].mute, true);
		assert.equal(ctx.snapshot.strips[1].mute, false);
		assert.equal(runner.getState().soundcheck.readMics, 2);

		runner.readNextMic(); // ch 2
		runner.readNextMic(); // ch 3
		const finalSc = runner.readNextMic(); // ch 4 (last!) -> parks ALL stage mics muted
		assert.equal(finalSc.soundcheck.readMics, 5);
		assert.equal(finalSc.soundcheck.allRead, true);
		assert.equal(finalSc.soundcheck.activeTestCh, null);
		for (let ch = 0; ch < 5; ch++) {
			assert.equal(ctx.snapshot.strips[ch].mute, true, `expected ch ${ch} parked muted after last mic read`);
		}
		assert.equal(finalSc.cueGrades.soundcheck.breakdown.soundcheck, 100);
		assert.equal(finalSc.cueGrades.soundcheck.score, 100);
		runner.dispose();
	});

	it("auto-advances from placement -> timed soundcheck -> doors_walkin and completes all 7 gala cues in practice mode", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const tel = makeFakeTelemetry();
		const timers = makeFakeTimers();
		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			telemetry: tel,
			score: SF.score,
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			manualMixMode: false,
			storage,
			tickMs: 5000
		});

		runner.load("corporate_awards_gala", { apply: true });
		runner.setMode("practice");
		runner.go();
		assert.equal(runner.getState().currentCue.id, "rig_placement");
		// Advance 45s -> auto-advances into soundcheck
		timers.advance(45_000);
		assert.equal(runner.getState().currentCue.id, "soundcheck");

		// Read all 5 mics before the 60s countdown ends
		for (let i = 0; i < 5; i++) runner.readNextMic();
		// Advance 65s -> auto-advances into dinner_underscore (doors)
		timers.advance(65_000);
		assert.equal(runner.getState().currentCue.id, "dinner_underscore");
		assert.equal(runner.getState().phase, "doors");
		assert.equal(runner.getState().ambience.profile, "doors_murmur");

		// Advance remaining 260s -> finishes all 7 cues (total 360s)
		timers.advance(260_000);
		const st = runner.getState();
		assert.equal(st.status, "completed");
		assert.equal(st.phase, "completed");
		assert.equal(st.progressPct, 100);
		assert.equal(st.ambience.enabled, false);
		assert.equal(tel.isRecording(), false);
		assert.equal(tel.markers.length, 7);
		assert.ok(st.report);
		assert.equal(st.report.visitedCount, 7);
		assert.equal(st.report.cueCount, 7);
		assert.ok(st.report.soundcheckSummary);
		assert.equal(st.report.soundcheckSummary.allRead, true);
		assert.equal(st.report.soundcheckSummary.readMics, 5);
		assert.ok(st.report.overallScore >= 80, `expected good score, got ${st.report.overallScore}`);
		assert.ok(st.report.scorecardOverall !== null);
		assert.equal(st.report.cueGrades.length, 7);
		assert.equal(timers.activeCount(), 0);
		runner.dispose();
	});
});

describe("SF.show rig inspection, adaptation & dynamic custom-rig show builder", () => {
	it("inspectRigAndSources classifies custom 3D speakers, ideal delay ms, active inputs, and custom SF.library items", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		SF.patch = {
			getActiveInputs: () => [0, 1, 2],
			getActiveOutputs: () => ["LR", "M2", "MTX1"],
			setActiveInputs: () => ({ ok: true }),
			setActiveOutputs: () => ({ ok: true })
		};
		SF.library = {
			list: () => [{ id: "lib_custom_gtr", name: "My Strat Riff", kind: "sample", category: "inst", isFactory: false }],
			getItem: (id) => id === "lib_custom_gtr" ? { id: "lib_custom_gtr", name: "My Strat Riff", kind: "sample", category: "inst", isFactory: false } : null
		};
		ctx.acousticScene = {
			room: { preset: "theater", l: 24, w: 16, h: 9, audiencePct: 60, tempC: 20 },
			mics: [
				{ id: "m0", micId: "shure_mx150", stripId: 0, pos: { x: 0, y: 1.6, z: -8 } },
				{ id: "m1", micId: "r121", stripId: 1, pos: { x: -2, y: 0.9, z: -8 } },
				{ id: "m2", micId: "beta52a", stripId: 2, pos: { x: 0, y: 0.4, z: -9 } }
			],
			speakers: [
				{ id: "L", name: "Main L", speakerId: "line_array_2x10", bus: "LR", pos: { x: -5, y: 4, z: -7 } },
				{ id: "R", name: "Main R", speakerId: "line_array_2x10", bus: "LR", pos: { x: 5, y: 4, z: -7 } },
				{ id: "S1", name: "Sub Center", speakerId: "sub_dual18", bus: "LR", pos: { x: 0, y: 0.5, z: -7 } },
				{ id: "W2", name: "Stage Left Wedge", speakerId: "wedge_coax12", bus: "M2", pos: { x: -2, y: 1.1, z: -6 } },
				{ id: "DL", name: "Balcony Delay", speakerId: "delay_tower_10", bus: "MTX1", pos: { x: -5, y: 4, z: 3 } }
			],
			listeners: { foh: { x: 0, y: 1.65, z: 5 }, wedge: { x: 0, y: 2.5, z: -7.5 } }
		};
		ctx.snapshot.strips[0].name = "Host";
		ctx.snapshot.strips[0].cat = "vox";
		ctx.snapshot.strips[0].hpf = false; // triggers HPF warning
		ctx.snapshot.strips[1].name = "Strat";
		ctx.snapshot.strips[1].cat = "inst";
		ctx.snapshot.strips[2].name = "Kick";
		ctx.snapshot.strips[2].cat = "drums";
		ctx.stripSources[0] = { id: "vox_lead_soprano", name: "Lead Vocal — Soprano", category: "vox" };
		ctx.stripSources[1] = { id: "lib_custom_gtr", name: "My Strat Riff", kind: "buffer", category: "inst", isFactory: false };
		ctx.stripSources[2] = { id: "kick_punch", name: "Punchy Club Kick", category: "drums" };

		const rig = SF.show.inspectRigAndSources(ctx);
		assert.equal(rig.roomPreset, "theater");
		assert.equal(rig.speakers.total, 5);
		assert.equal(rig.speakers.fohMains.length, 2);
		assert.equal(rig.speakers.subs.length, 1);
		assert.equal(rig.speakers.stageMonitors.length, 1);
		assert.equal(rig.speakers.delayAndFills.length, 1);
		assert.deepEqual(Array.from(rig.speakers.monitorBuses), ["M2"]);
		assert.deepEqual(Array.from(rig.speakers.delayBuses), ["MTX1"]);
		assert.ok(rig.speakers.delayAndFills[0].idealDelayMs > 25); // 10m / 343.4m/s ~= 29.1ms
		assert.equal(rig.sources.patchedCount, 3);
		assert.equal(rig.sources.customLibraryCount, 1);
		assert.equal(rig.sources.factoryCount, 2);
		assert.equal(rig.sources.byRole.vox, 1);
		assert.equal(rig.sources.byRole.inst, 1);
		assert.equal(rig.sources.byRole.drums, 1);
		assert.ok(rig.warnings.some((w) => w.includes("HPF disabled")));

		// adaptTemplateToRig preserves room/speakers, remaps M1/M3/M4 -> M2, maps custom SF.library item
		const adapted = SF.show.adaptTemplateToRig("corporate_conference", ctx);
		assert.equal(adapted.adapted, true);
		assert.equal(adapted.roomPreset, "theater");
		assert.ok(adapted.outputs.some((o) => o.bus === "M2"));
		assert.ok(!adapted.outputs.some((o) => o.bus === "M1"));
		assert.ok(!adapted.outputs.some((o) => o.bus === "M3"));
		assert.ok(adapted.inputs.some((inp) => inp.sourceId === "lib_custom_gtr"));
		const adaptCheck = SF.show.validateTemplate(adapted);
		assert.equal(adaptCheck.valid, true, `adapted template invalid: ${adaptCheck.errors.join("; ")}`);

		// buildPracticeShowFromRig + runner.buildFromCurrentRig builds valid current_rig_custom routing ONLY to present buses + FX1
		const runner = SF.show.createRunner({ getCtx: () => ctx, telemetry: makeFakeTelemetry(), storage: createMemoryStorage() });
		const builtState = runner.buildFromCurrentRig();
		assert.equal(builtState.templateId, "current_rig_custom");
		assert.equal(SF.show.getTemplate("current_rig_custom").id, "current_rig_custom");
		assert.ok(SF.show.listTemplates().some((t) => t.id === "current_rig_custom"));
		assert.equal(builtState.rigInspection.adapted, true);
		assert.equal(ctx.acousticScene.room.preset, "theater");
		assert.equal(ctx.acousticScene.speakers.length, 5);

		const customTpl = builtState.template;
		const validCustom = SF.show.validateTemplate(customTpl);
		assert.equal(validCustom.valid, true, `custom rig show invalid: ${validCustom.errors.join("; ")}`);
		assert.equal(customTpl.cues[0].id, "rig_placement");
		assert.equal(customTpl.cues[0].phase, "placement");
		assert.equal(customTpl.cues[1].phase, "soundcheck");
		assert.equal(customTpl.cues[2].id, "doors_walkin");
		assert.equal(customTpl.cues[customTpl.cues.length - 1].phase, "outro");
		assert.ok(customTpl.inputs.some((inp) => inp.sourceId === "lib_custom_gtr"));
		for (const inp of customTpl.inputs) {
			for (const bk of Object.keys(inp.sends || {})) {
				assert.ok(["LR", "M2", "MTX1", "FX1"].includes(bk), `unexpected bus send ${bk} on custom rig show`);
			}
		}
		runner.dispose();
	});
});

describe("SF.show grading, reporting & exports", () => {
	it("penalizes fader misses, unmuted mics, feedback events, clipping, low GBF, and incomplete/late soundcheck", () => {
		const { vmCtx, SF } = loadShowEnv();
		const tpl = SF.show.getTemplate("corporate_conference");
		const scCue = tpl.cues[1]; // soundcheck
		const mcCue = tpl.cues[3]; // welcome_mc

		const scGood = SF.show.gradeCue(scCue, {
			feedbackEvents: 0,
			minGbfDb: 10,
			clipCount: 0,
			peakDb: -6,
			soundcheck: {
				totalMics: 2,
				readMics: 2,
				expired: false,
				allRead: true,
				channels: {
					0: { isMic: true, read: true, late: false, hpfOk: true, gbfOk: true },
					1: { isMic: true, read: true, late: false, hpfOk: true, gbfOk: true }
				}
			}
		});
		assert.equal(scGood.score, 100);
		assert.equal(scGood.grade, "A+");
		assert.equal(scGood.breakdown.soundcheck, 100);

		const scBad = SF.show.gradeCue(scCue, {
			feedbackEvents: 1,
			minGbfDb: 2,
			clipCount: 0,
			peakDb: -2,
			soundcheck: {
				totalMics: 2,
				readMics: 0,
				expired: true,
				allRead: false,
				channels: {
					0: { isMic: true, read: false, late: true, hpfOk: false, gbfOk: false },
					1: { isMic: true, read: false, late: false, hpfOk: false, gbfOk: true }
				}
			}
		});
		assert.ok(scBad.score < 50, `expected poor soundcheck score, got ${scBad.score}`);
		assert.ok(scBad.tips.some((t) => t.toLowerCase().includes("sound check")));

		const goodSnap = vmCtx.createDefaultMixerSnapshot();
		goodSnap.strips[0].fader = 0;
		goodSnap.strips[0].mute = false;
		goodSnap.strips[0].mixPrePost.M1 = true;
		goodSnap.strips[0].mixPrePost.FX1 = false;
		goodSnap.strips[1].mute = true;
		goodSnap.strips[9].fader = -26;
		const good = SF.show.gradeCue(mcCue, {
			snapshot: goodSnap,
			feedbackEvents: 0,
			minGbfDb: 10,
			clipCount: 0,
			peakDb: -6,
			checklistDone: 3
		});
		assert.equal(good.score, 100);
		assert.equal(good.grade, "A+");

		const badSnap = vmCtx.createDefaultMixerSnapshot();
		badSnap.strips[0].fader = -25;
		badSnap.strips[0].mute = true;
		badSnap.strips[0].mixPrePost.M1 = false;
		badSnap.strips[1].mute = false;
		badSnap.strips[9].fader = 0;
		const bad = SF.show.gradeCue(mcCue, {
			snapshot: badSnap,
			feedbackEvents: 2,
			minGbfDb: 0,
			clipCount: 3,
			peakDb: 1.5,
			checklistDone: 0
		});
		assert.ok(bad.score < 50, `expected poor score, got ${bad.score}`);
		assert.ok(bad.tips.length >= 3);
	});

	it("exports valid JSON, CSV, and printable HTML with escaping", () => {
		const { SF } = loadShowEnv();
		const tpl = SF.show.getTemplate("corporate_conference");
		const report = SF.show.buildShowReport({
			template: tpl,
			mode: "rehearsal",
			elapsedSec: 120,
			cueObservations: {
				doors_walkin: { feedbackEvents: 0, clipCount: 0 }
			},
			checked: {}
		});

		const jsonStr = SF.show.exportJson(tpl, report);
		const parsed = JSON.parse(jsonStr);
		assert.equal(parsed.template.id, "corporate_conference");
		assert.equal(parsed.report.templateId, "corporate_conference");

		const csvStr = SF.show.exportCsv(tpl, report);
		assert.ok(csvStr.includes("soundcheck"));
		assert.ok(csvStr.includes("doors_walkin"));
		assert.ok(csvStr.includes("Cue #"));

		const htmlStr = SF.show.exportHtml(tpl, report);
		assert.ok(htmlStr.includes("<!doctype html>"));
		assert.ok(htmlStr.includes("@media print"));
		assert.ok(htmlStr.includes("Corporate Keynote &amp; Panel"));
		assert.ok(htmlStr.includes("Show Report"));
	});
});

describe("38_ShowPanel registration & testids", () => {
	it("registers tab 'show' at order 45 with testId 'show-tab' and meets all static invariants", () => {
		const { SF, doc } = loadShowEnv();
		const showTab = SF.getTabs().find((t) => t.id === "show");
		assert.ok(showTab);
		assert.equal(showTab.order, 45);
		assert.equal(showTab.testId, "show-tab");
		assert.equal(typeof showTab.Component, "function");
		assert.ok(doc.head.children.some((el) => el.getAttribute("data-sf-css") === "show-templates"));

		const src = fs.readFileSync(path.join(SRC_WEB, "38_ShowPanel.js"), "utf8");
		assert.ok(!/^\s*(import|export)\s/m.test(src), "38_ShowPanel.js must not use import/export");
		assert.ok(!src.includes("globalThis["), "must not use dynamic globalThis[iconName]");
		assert.ok(!src.includes("window.confirm"), "must not call window.confirm()");
		for (const tid of [
			"show-tab",
			"show-template-select",
			"show-load",
			"show-build-from-rig",
			"show-adapt-rig",
			"show-rig-audit",
			"show-soundcheck-panel",
			"show-read-next-mic",
			"show-read-mic-",
			"show-ambience-toggle",
			"show-ambience-level",
			"show-open-venue3d",
			"show-go",
			"show-prev",
			"show-pause",
			"show-restart",
			"show-cue-",
			"show-progress",
			"show-report"
		]) {
			assert.ok(src.includes(tid), `missing testid string: ${tid}`);
		}
	});

	it("renders ShowPanel cleanly via lightweight React/JSX stubs and emits all required data-testids", () => {
		const jsx = (type, props) => ({ type, props: props || {} });
		const fakeReact = {
			useState(init) {
				const val = typeof init === "function" ? init() : init;
				return [val, () => {}];
			},
			useEffect() {}
		};
		const fakeJsx = {
			jsx,
			jsxs: jsx,
			Fragment: "Fragment"
		};
		const { SF } = loadShowEnv({
			import_react: fakeReact,
			import_jsx_runtime: fakeJsx
		});
		let switchedTab = null;
		const showTab = SF.getTabs().find((t) => t.id === "show");
		const tree = showTab.Component({ ctx: { setActiveTab(t) { switchedTab = t; } } });

		const foundIds = new Set();
		const nodesById = new Map();
		function walk(node) {
			if (!node) return;
			if (Array.isArray(node)) {
				node.forEach(walk);
				return;
			}
			if (typeof node !== "object") return;
			if (node.props && node.props["data-testid"]) {
				foundIds.add(node.props["data-testid"]);
				nodesById.set(node.props["data-testid"], node);
			}
			if (node.props && node.props.children) walk(node.props.children);
		}
		walk(tree);

		for (const tid of [
			"show-template-select",
			"show-load",
			"show-build-from-rig",
			"show-adapt-rig",
			"show-rig-audit",
			"show-soundcheck-panel",
			"show-read-next-mic",
			"show-read-mic-0",
			"show-ambience-toggle",
			"show-ambience-level",
			"show-open-venue3d",
			"show-go",
			"show-prev",
			"show-pause",
			"show-restart",
			"show-cue-soundcheck",
			"show-cue-doors_walkin",
			"show-cue-panel_setup",
			"show-progress",
			"show-report"
		]) {
			assert.ok(foundIds.has(tid), `rendered ShowPanel missing data-testid="${tid}"`);
		}

		// Verify Enter 3D Show Simulator button calls ctx.setActiveTab("venue")
		nodesById.get("show-open-venue3d").props.onClick();
		assert.equal(switchedTab, "venue");

		// Verify Wave 9 testids are present in rendered ShowPanel
		for (const tid of [
			"show-scene-builder",
			"show-add-cue",
			"show-stem-file-input",
			"show-stem-assign-cue",
			"show-stem-bounce",
			"show-scenario-panel",
			"show-scenario-select",
			"show-trigger-scenario"
		]) {
			assert.ok(foundIds.has(tid), `rendered ShowPanel missing Wave 9 data-testid="${tid}"`);
		}
	});
});

describe("SF.show Wave 9 scene layout editor, stem inserter & engineer scenarios", () => {
	it("persists saveCustomLayout / deleteCustomLayout under sonicforge_show_custom_layouts_v1", () => {
		const { SF, storage } = loadShowEnv();
		const saved = SF.show.saveCustomLayout({
			id: "my_custom_club",
			name: "My Custom Club Set",
			roomPreset: "club",
			audiencePct: 80,
			inputs: [
				{ ch: 0, name: "Lead", cat: "vox", sourceId: "vox_lead_soprano", micId: "sm58", gain: 24, fader: 0, mute: false, sends: {} }
			],
			outputs: [{ bus: "LR", label: "Main PA", fader: 0, mute: false }],
			cues: [
				{ id: "opener", title: "Opener", phase: "show", duration: 60, actions: [] }
			]
		});
		assert.equal(saved.id, "my_custom_club");
		assert.equal(saved.isCustom, true);
		const raw = JSON.parse(storage.getItem("sonicforge_show_custom_layouts_v1"));
		assert.ok(raw.my_custom_club);
		assert.ok(SF.show.listTemplates().some((t) => t.id === "my_custom_club"));

		// Hydrates in a fresh VM sharing the same storage
		const vm2 = loadChunks(BASE_CHUNKS, {
			require_client: () => ({}),
			document: createStubDocument(),
			localStorage: storage
		});
		assert.ok(vm2.SF.show.getTemplate("my_custom_club"));
		assert.equal(vm2.SF.show.getTemplate("my_custom_club").name, "My Custom Club Set");

		assert.equal(SF.show.deleteCustomLayout("my_custom_club"), true);
		assert.equal(SF.show.getTemplate("my_custom_club"), null);
	});

	it("supports addCueToTemplate, updateCueInTemplate, removeCueFromTemplate, and assignAudioToCue", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx, sources } = makeFakeCtx(vmCtx);

		let tpl = SF.show.addCueToTemplate("corporate_awards_gala", {
			id: "encore_jam",
			title: "Encore Jam",
			phase: "show",
			duration: 90,
			roomPreset: "theater",
			audiencePct: 95
		});
		assert.equal(tpl.cues.length, 8);
		const addedCue = tpl.cues[7];
		assert.equal(addedCue.id, "encore_jam");
		assert.equal(addedCue.t, 360);
		assert.ok(addedCue.actions.some((a) => a.type === "scene" && a.preset === "theater" && a.audiencePct === 95));

		tpl = SF.show.updateCueInTemplate("corporate_awards_gala", "encore_jam", {
			title: "Encore Finale",
			duration: 60,
			moveToIndex: 5
		});
		assert.equal(tpl.cues[5].id, "encore_jam");
		assert.equal(tpl.cues[5].title, "Encore Finale");
		assert.equal(tpl.cues[5].duration, 60);

		tpl = SF.show.assignAudioToCue("corporate_awards_gala", "encore_jam", 2, {
			sourceId: "keys_epiano",
			faderDb: -3,
			mute: false,
			sends: { M1: { db: -10, pre: true, assigned: true } }
		});
		const assignedCue = tpl.cues.find((c) => c.id === "encore_jam");
		assert.ok(assignedCue.actions.some((a) => a.type === "source" && a.ch === 2 && a.sourceId === "keys_epiano"));
		assert.ok(assignedCue.actions.some((a) => a.type === "fader" && a.ch === 2 && a.db === -3));
		assert.ok(assignedCue.actions.some((a) => a.type === "mute" && a.ch === 2 && a.mute === false));
		assert.ok(assignedCue.actions.some((a) => a.type === "send" && a.ch === 2 && a.bus === "M1" && a.db === -10));

		SF.show.applyCueActions(assignedCue, ctx);
		assert.equal(sources[2].id, "keys_epiano");
		assert.equal(ctx.snapshot.strips[2].fader, -3);
		assert.equal(ctx.snapshot.strips[2].mute, false);

		tpl = SF.show.removeCueFromTemplate("corporate_awards_gala", "encore_jam");
		assert.equal(tpl.cues.length, 7);
	});

	it("inserts multiple SF.library stems into a show, activates SF.patch, and syncs stripSources", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx, sources } = makeFakeCtx(vmCtx);
		let patchedInputs = null;
		SF.patch = {
			setActiveInputs(arr) { patchedInputs = arr; return { ok: true }; },
			setActiveOutputs() { return { ok: true }; }
		};
		SF.library = {
			list() {
				return [
					{ id: "stem_drums", name: "Song Drums", kind: "sample", category: "drums", isFactory: false },
					{ id: "stem_vox", name: "Song Lead Vox", kind: "voice", category: "vox", isFactory: false }
				];
			},
			getItem(id) {
				return this.list().find((x) => x.id === id) || null;
			}
		};

		const res = SF.show.insertStemsIntoShow("corporate_awards_gala", [
			{ sourceId: "stem_drums", name: "Song Drums", category: "drums", faderDb: -2 },
			{ sourceId: "stem_vox", name: "Song Lead Vox", category: "vox", faderDb: 0, sends: { M1: { db: -12, pre: true } } }
		], { cueId: "award_walkup", ctx });

		assert.equal(res.ok, true);
		assert.equal(res.mapped.length, 2);
		assert.equal(res.mapped[0].ch, 6);
		assert.equal(res.mapped[1].ch, 7);
		assert.ok(Array.isArray(patchedInputs) && patchedInputs.includes(6) && patchedInputs.includes(7));
		assert.equal(sources[6].id, "stem_drums");
		assert.equal(sources[7].id, "stem_vox");

		const targetCue = res.template.cues.find((c) => c.id === "award_walkup");
		assert.ok(targetCue.actions.some((a) => a.type === "source" && a.ch === 6 && a.sourceId === "stem_drums"));
		assert.ok(targetCue.actions.some((a) => a.type === "mute" && a.ch === 6 && a.mute === false));
		const otherCue = res.template.cues.find((c) => c.id === "dinner_underscore");
		assert.ok(otherCue.actions.some((a) => a.type === "mute" && a.ch === 6 && a.mute === true));
	});

	it("triggers, detects, resolves all 5 engineer scenarios, emits show:scenario, and scores in buildShowReport", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const tel = makeFakeTelemetry();
		const scenEvents = [];
		SF.bus.on("show:scenario", (p) => scenEvents.push(p));

		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			telemetry: tel,
			storage,
			tickMs: 1000
		});
		runner.load("corporate_conference", { apply: true });
		runner.go();

		// 1. feedback_wedge_ring
		let st = runner.triggerScenario("feedback_wedge_ring");
		assert.equal(st.scenarios.active.length, 1);
		assert.equal(ctx.snapshot.strips[0].peqBands[2].gain, 8);
		ctx.metrics = { gbfDb: 6, fohSpl: 78, rt60: 0.9, ringAlert: false };
		ctx.applyControl({ control: "peq_gain", ch: 0, band: 2, gain: -6 }, "ui");
		SF.bus.emit("control", { event: { control: "peq_gain", ch: 0, band: 2, gain: -6 }, source: "ui" });
		st = runner.getState();
		assert.equal(st.scenarios.active.length, 0);
		assert.equal(st.scenarios.resolved.length, 1);
		assert.equal(st.scenarios.scoreBonus, 10);

		// 2. gain_staging_clip
		runner.triggerScenario("gain_staging_clip");
		assert.ok(ctx.snapshot.strips[0].gain >= 48);
		ctx.applyControl({ control: "preamp_gain", ch: 0, gainDb: 30 }, "ui");
		runner.checkScenarios();
		assert.equal(runner.getState().scenarios.resolved.length, 2);

		// 3. lav_chest_mud
		runner.triggerScenario("lav_chest_mud");
		assert.equal(ctx.snapshot.strips[0].hpf, false);
		ctx.applyControl({ control: "hpf_in", ch: 0, value: true }, "ui");
		ctx.applyControl({ control: "hpf_freq", ch: 0, hz: 110 }, "ui");
		runner.checkScenarios();
		assert.equal(runner.getState().scenarios.resolved.length, 3);

		// 4. delay_tower_echo
		runner.triggerScenario("delay_tower_echo");
		assert.equal(ctx.snapshot.busMasters.MTX1.delayMs, 0);
		ctx.applyControl({ control: "delay_in", bus: "MTX1", enabled: true }, "ui");
		ctx.applyControl({ control: "delay_time", bus: "MTX1", delayMs: 42 }, "ui");
		runner.checkScenarios();
		assert.equal(runner.getState().scenarios.resolved.length, 4);

		// 5. hot_mic_backstage
		const hotSt = runner.triggerScenario("hot_mic_backstage");
		const hotCh = hotSt.scenarios.active[0].ch;
		assert.equal(ctx.snapshot.strips[hotCh].mute, false);
		ctx.applyControl({ control: "mute", ch: hotCh, mute: true }, "ui");
		runner.checkScenarios();
		assert.equal(runner.getState().scenarios.resolved.length, 5);
		assert.equal(runner.getState().scenarios.scoreBonus, 50);

		assert.ok(scenEvents.some((e) => e.action === "triggered"));
		assert.ok(scenEvents.some((e) => e.action === "resolved"));

		const completed = runner.complete();
		assert.ok(completed.report.scenariosSummary);
		assert.equal(completed.report.scenariosSummary.totalTriggered, 5);
		assert.equal(completed.report.scenariosSummary.resolvedCount, 5);
		assert.equal(completed.report.scenariosSummary.scoreBonus, 50);
		runner.dispose();
	});
});

describe("SF.show RPG Narrator Engine, Shure PTT Podium & ShowRpgOverlay", () => {
	it("resolves shure_mx412d / shure_mx418d directly when present and falls back cleanly when absent", () => {
		const { SF } = loadShowEnv();
		assert.equal(SF.show.MIC_FALLBACKS.shure_mx412d, "sm58");
		assert.equal(SF.show.MIC_FALLBACKS.shure_mx418d, "beta58a");

		// Standalone fallback when MICS lacks shure_mx412d / shure_mx418d
		const orig412 = SF.acoustics.MICS.shure_mx412d;
		const orig418 = SF.acoustics.MICS.shure_mx418d;
		delete SF.acoustics.MICS.shure_mx412d;
		delete SF.acoustics.MICS.shure_mx418d;
		const fb412 = SF.show.resolveMicMeta("shure_mx412d");
		const fb418 = SF.show.resolveMicMeta("shure_mx418d");
		assert.equal(fb412.resolvedId, "sm58");
		assert.equal(fb412.usedFallback, true);
		assert.equal(fb418.resolvedId, "beta58a");
		assert.equal(fb418.usedFallback, true);

		// Restore or inject and verify direct resolution
		SF.acoustics.MICS.shure_mx412d = orig412 || { id: "shure_mx412d", name: "Shure MX412D/C", pushToTalk: true };
		SF.acoustics.MICS.shure_mx418d = orig418 || { id: "shure_mx418d", name: "Shure MX418D/S", pushToTalk: true };
		const direct412 = SF.show.resolveMicMeta("shure_mx412d");
		assert.equal(direct412.resolvedId, "shure_mx412d");
		assert.equal(direct412.usedFallback, false);

		const corp = SF.show.getTemplate("corporate_conference");
		assert.equal(corp.inputs.length, 12);
		assert.equal(corp.outputs.length, 10);
		assert.equal(corp.cues.length, 10);
		const corpPodium = corp.inputs.find((i) => i.ch === 1);
		assert.equal(corpPodium.name, "Podium");
		assert.equal(corpPodium.micId, "shure_mx412d");
		assert.equal(corpPodium.pushToTalk, true);

		const gala = SF.show.getTemplate("corporate_awards_gala");
		const galaPodium = gala.inputs.find((i) => i.name === "Podium");
		assert.equal(galaPodium.micId, "shure_mx412d");
		assert.equal(galaPodium.pushToTalk, true);
	});

	it("tracks state.rpg phases (incl. placement), narratorHistory, live objective XP/level, toastQueue, dismissToast, togglePtt, and rpgSummary", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const rpgEvents = [];
		const unsubBus = SF.bus.on("show:rpg", (payload) => rpgEvents.push(payload));

		const runner = SF.show.createRunner({
			ctx,
			storage: createMemoryStorage(),
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			autoRecord: false
		});

		let st = runner.load("corporate_conference", { apply: true });
		assert.equal(st.rpg.phase, "idle");
		assert.equal(st.rpg.phaseLabel, "PROLOGUE: STANDBY");
		assert.equal(st.rpg.xpEarned, 0);
		assert.equal(st.rpg.level, 1);
		assert.equal(st.rpg.pttChannels.length, 1);
		assert.equal(st.rpg.pttChannels[0].ch, 1);
		assert.equal(st.rpg.pttChannels[0].keyed, false);

		// Start Show -> Phase 0 Speaker & Mic Placement
		st = runner.go();
		assert.equal(st.rpg.chapter, 1);
		assert.equal(st.rpg.phase, "placement");
		assert.equal(st.rpg.phaseLabel, "PHASE 0: SPEAKER & MIC PLACEMENT");
		assert.ok(st.rpg.narratorHistory.length >= 1);
		assert.ok(st.rpg.toastQueue.some((t) => t.kind === "phase"));
		assert.ok(rpgEvents.length >= 1);

		// Phase 1: Soundcheck
		st = runner.go();
		assert.equal(st.rpg.chapter, 2);
		assert.equal(st.rpg.phase, "soundcheck");
		assert.equal(st.rpg.phaseLabel, "PHASE 1: SOUND CHECK");

		// Complete soundcheck objectives by reading all mics
		const scKeys = Object.keys(st.soundcheck.channels).map(Number);
		for (const ch of scKeys) {
			st = runner.readMic(ch);
		}
		assert.equal(st.soundcheck.allRead, true);
		assert.ok(st.rpg.objectives.every((o) => o.done));
		assert.ok(st.rpg.xpEarned >= 110);
		assert.equal(st.rpg.level, 1 + Math.floor(st.rpg.xpEarned / 100));
		assert.ok(st.rpg.toastQueue.some((t) => t.kind === "objective"));

		// Dismiss a toast
		const firstToastId = st.rpg.toastQueue[0].id;
		const prevToastCount = st.rpg.toastQueue.length;
		st = runner.dismissToast(firstToastId);
		assert.equal(st.rpg.toastQueue.length, prevToastCount - 1);

		// Phase 2: Doors Open
		st = runner.go();
		assert.equal(st.rpg.chapter, 3);
		assert.equal(st.rpg.phase, "doors");
		assert.equal(st.rpg.phaseLabel, "PHASE 2: DOORS OPEN");

		// Phase 3: Live Show + togglePtt
		st = runner.go();
		assert.equal(st.rpg.chapter, 4);
		assert.equal(st.rpg.phase, "show");
		assert.equal(st.rpg.phaseLabel, "PHASE 3: LIVE SHOW");

		st = runner.togglePtt(1, true);
		assert.equal(ctx.snapshot.strips[1].mute, false);
		assert.equal(st.rpg.pttChannels[0].keyed, true);
		assert.ok(st.rpg.narratorHistory.some((h) => h.kind === "ptt" && h.text.includes("KEYED LIVE")));

		st = runner.togglePtt(1, false);
		assert.equal(ctx.snapshot.strips[1].mute, true);
		assert.equal(st.rpg.pttChannels[0].keyed, false);

		// Jump to Outro (Phase 4) and complete -> Epilogue
		st = runner.jumpTo("closing_walkout");
		assert.equal(st.rpg.phase, "outro");
		assert.equal(st.rpg.phaseLabel, "PHASE 4: OUTRO");

		st = runner.complete();
		assert.equal(st.rpg.phase, "completed");
		assert.equal(st.rpg.phaseLabel, "EPILOGUE");
		assert.ok(st.report.rpgSummary);
		assert.equal(st.report.rpgSummary.xpEarned, st.rpg.xpEarned);
		assert.equal(st.report.rpgSummary.level, st.rpg.level);
		assert.ok(st.report.rpgSummary.objectivesCompleted > 0);
		assert.ok(st.report.rpgSummary.objectivesTotal >= st.report.rpgSummary.objectivesCompleted);

		unsubBus();
		runner.dispose();
	});

	it("renders RPG testids and placement card testids in ShowPanel and global ShowRpgOverlay header widget", () => {
		const jsx = (type, props) => ({ type, props: props || {} });
		const fakeReact = {
			useState(init) {
				const val = typeof init === "function" ? init() : init;
				return [val, () => {}];
			},
			useEffect() {}
		};
		const fakeJsx = { jsx, jsxs: jsx, Fragment: "Fragment" };
		const { vmCtx, SF } = loadShowEnv({
			import_react: fakeReact,
			import_jsx_runtime: fakeJsx
		});
		const { ctx } = makeFakeCtx(vmCtx);
		SF.ctx = ctx;

		const runner = SF.show.getRunner();
		runner.load("corporate_conference", { apply: true });
		runner.go();

		function collectTestIds(node, set = new Set(), map = new Map()) {
			if (!node) return { set, map };
			if (Array.isArray(node)) {
				node.forEach((n) => collectTestIds(n, set, map));
				return { set, map };
			}
			if (typeof node !== "object") return { set, map };
			if (node.props && node.props["data-testid"]) {
				set.add(node.props["data-testid"]);
				map.set(node.props["data-testid"], node);
			}
			if (node.props && node.props.children) collectTestIds(node.props.children, set, map);
			return { set, map };
		}

		// 1. ShowPanel RPG & Placement testids
		const showTab = SF.getTabs().find((t) => t.id === "show");
		const panelTree = showTab.Component({ ctx });
		const panelIds = collectTestIds(panelTree);
		for (const tid of [
			"rpg-narrator-box",
			"rpg-status-hud",
			"rpg-objectives-list",
			"rpg-podium-ptt-btn",
			"show-placement-panel",
			"show-speaker-model-select",
			"show-apply-placement"
		]) {
			assert.ok(panelIds.set.has(tid), `ShowPanel missing data-testid="${tid}"`);
		}

		// Clicking Apply Recommended Placement completes placement objectives
		panelIds.map.get("show-apply-placement").props.onClick();
		assert.equal(runner.getState().placement.fohPlaced, true);
		assert.equal(runner.getState().placement.wedgesPlaced, true);
		assert.equal(runner.getState().placement.micsPlaced, true);

		// Clicking PTT button toggles Ch 1 Podium mic
		panelIds.map.get("rpg-podium-ptt-btn").props.onClick();
		assert.equal(runner.getState().rpg.pttChannels[0].keyed, true);

		// 2. Global ShowRpgOverlay header widget
		const hudWidget = SF.getHeaderWidgets().find((w) => w.id === "show-rpg-hud");
		assert.ok(hudWidget, "show-rpg-hud header widget must be registered");
		assert.equal(hudWidget.order, 20);
		const overlayTree = hudWidget.Component({ ctx });
		const overlayIds = collectTestIds(overlayTree);
		assert.ok(overlayIds.set.has("rpg-objective-popup"), "ShowRpgOverlay missing rpg-objective-popup");
		assert.ok(overlayIds.set.has("rpg-popup-dismiss"), "ShowRpgOverlay missing rpg-popup-dismiss");

		const beforeToasts = runner.getState().rpg.toastQueue.length;
		overlayIds.map.get("rpg-popup-dismiss").props.onClick();
		assert.equal(runner.getState().rpg.toastQueue.length, beforeToasts - 1);

		runner.complete();
		runner.dispose();
	});
});

describe("SF.show Phase 0 Speaker & Mic Placement API", () => {
	it("supports placeSpeaker, placeMic, and applyRecommendedPlacement with qsc_k12_2 & jbl_srx815p (or clean fallback)", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const setSceneCalls = [];
		ctx.engine.setScene = (sc) => setSceneCalls.push(sc);

		const placementEvents = [];
		const rpgEvents = [];
		const unsubP = SF.bus.on("show:placement", (p) => placementEvents.push(p));
		const unsubR = SF.bus.on("show:rpg", (p) => rpgEvents.push(p));

		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			storage: createMemoryStorage(),
			autoRecord: false
		});

		let st = runner.load("corporate_conference", { apply: true });
		st = runner.go();
		assert.equal(st.phase, "placement");
		assert.equal(st.currentCue.id, "rig_placement");
		assert.equal(st.rpg.phaseLabel, "PHASE 0: SPEAKER & MIC PLACEMENT");
		assert.equal(st.rpg.objectives.length, 3);
		assert.equal(st.rpg.objectives.every((o) => !o.done), true);

		// 1. placeSpeaker on LR mains with qsc_k12_2
		st = runner.placeSpeaker("LR", {
			speakerId: "qsc_k12_2",
			pos: { x: -4.2, y: 4.1, z: -9.5 },
			aim: { az: 10, el: -12 }
		});
		const expectedQsc = SF.acoustics.SPEAKERS.qsc_k12_2 ? "qsc_k12_2" : SF.show.resolveSpeakerId("qsc_k12_2");
		const lrL = ctx.acousticScene.speakers.find((s) => s.id === "LR-L");
		assert.equal(lrL.speakerId, expectedQsc);
		assert.equal(lrL.aim.az, 10);
		assert.equal(st.placement.fohPlaced, true);
		assert.equal(st.placement.wedgesPlaced, false);
		assert.ok(setSceneCalls.length >= 1);
		assert.ok(placementEvents.length >= 1);
		assert.ok(rpgEvents.length >= 1);
		assert.equal(st.rpg.objectives.find((o) => o.id === "corp_place_foh").done, true);

		// 2. placeSpeaker on stage wedge
		st = runner.placeSpeaker("M1-Wedge1", { aim: { az: 185, el: 40 } });
		assert.equal(st.placement.wedgesPlaced, true);
		assert.equal(st.rpg.objectives.find((o) => o.id === "corp_place_wedges").done, true);

		// 3. placeMic on ch 0 (worn lav)
		st = runner.placeMic(0, { pos: { x: -1.5, y: 1.65, z: -11.5 }, wornPosition: "chest" });
		const mic0 = ctx.acousticScene.mics.find((m) => m.stripId === 0);
		assert.equal(mic0.wornPosition, "chest");
		assert.equal(mic0.pos.x, -1.5);
		assert.equal(st.placement.micsPlaced, true);
		assert.equal(st.rpg.objectives.every((o) => o.done), true);

		// 4. applyRecommendedPlacement with jbl_srx815p
		const prevNarLen = st.rpg.narratorHistory.length;
		st = runner.applyRecommendedPlacement({ fohSpeakerId: "jbl_srx815p" });
		const expectedJbl = SF.acoustics.SPEAKERS.jbl_srx815p ? "jbl_srx815p" : SF.show.resolveSpeakerId("jbl_srx815p");
		assert.equal(ctx.acousticScene.speakers.find((s) => s.id === "LR-L").speakerId, expectedJbl);
		assert.equal(ctx.acousticScene.speakers.find((s) => s.id === "LR-R").speakerId, expectedJbl);
		assert.equal(st.placement.fohSpeakerId, expectedJbl);
		assert.ok(st.rpg.narratorHistory.length > prevNarLen);

		unsubP();
		unsubR();
		runner.dispose();
	});
});

describe("SF.show Wave 15 SoftKey phase advancement & ShowPanel flow hooks", () => {
	it("runner.advancePhase() steps placement -> soundcheck -> doors -> show -> outro -> completed", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			telemetry: makeFakeTelemetry(),
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			storage
		});

		let st = runner.load("corporate_conference", { apply: true });
		assert.equal(st.phase, "idle");

		// idle -> placement
		st = runner.advancePhase();
		assert.equal(st.status, "running");
		assert.equal(st.phase, "placement");
		assert.equal(st.currentCue.id, "rig_placement");

		// placement -> soundcheck
		st = runner.advancePhase();
		assert.equal(st.phase, "soundcheck");
		assert.equal(st.currentCue.id, "soundcheck");

		// soundcheck -> doors
		st = runner.advancePhase();
		assert.equal(st.phase, "doors");
		assert.equal(st.currentCue.id, "doors_walkin");

		// doors -> show (first cue of show phase: welcome_mc)
		st = runner.advancePhase();
		assert.equal(st.phase, "show");
		assert.equal(st.currentCue.id, "welcome_mc");

		// show -> outro (jumps across remaining show cues directly to closing_walkout)
		st = runner.advancePhase();
		assert.equal(st.phase, "outro");
		assert.equal(st.currentCue.id, "closing_walkout");

		// outro -> completed
		st = runner.advancePhase();
		assert.equal(st.status, "completed");
		assert.equal(st.phase, "completed");
		assert.ok(st.report);

		runner.dispose();
	});

	it("runner.handleSoftKey and SF.bus.emit('show:softkey', ...) drive the show hands-free", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			telemetry: makeFakeTelemetry(),
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			storage
		});

		runner.load("corporate_awards_gala", { apply: true });

		// Key release (pressed: false) is ignored
		let st = runner.handleSoftKey({ key: 1, action: "go_next", pressed: false });
		assert.equal(st.status, "idle");

		// SK1 go_next via SF.bus -> starts show at placement
		SF.bus.emit("show:softkey", { key: 1, action: "go_next", pressed: true });
		st = runner.getState();
		assert.equal(st.status, "running");
		assert.equal(st.phase, "placement");

		// SK5 check_next during placement -> applyRecommendedPlacement()
		SF.bus.emit("show:softkey", { key: 5, action: "check_next", pressed: true });
		st = runner.getState();
		assert.equal(st.placement.fohPlaced, true);
		assert.equal(st.placement.wedgesPlaced, true);
		assert.equal(st.placement.micsPlaced, true);

		// SK2 next_phase -> soundcheck
		SF.bus.emit("show:softkey", { key: 2, action: "next_phase", pressed: true });
		st = runner.getState();
		assert.equal(st.phase, "soundcheck");

		// SK5 check_next during soundcheck -> readNextMic()
		SF.bus.emit("show:softkey", { key: 5, action: "check_next", pressed: true });
		st = runner.getState();
		assert.equal(st.soundcheck.activeTestCh, 0);
		assert.equal(st.soundcheck.readMics, 1);

		// SK4 toggle_pause -> pauses then resumes
		SF.bus.emit("show:softkey", { key: 4, action: "toggle_pause", pressed: true });
		assert.equal(runner.getState().status, "paused");
		SF.bus.emit("show:softkey", { key: 4, action: "toggle_pause", pressed: true });
		assert.equal(runner.getState().status, "running");

		// SK6 toggle_ptt -> keys then releases Podium PTT
		st = runner.handleSoftKey({ key: 6, action: "toggle_ptt" });
		assert.equal(st.rpg.pttChannels[0].keyed, true);
		st = runner.handleSoftKey({ key: 6, action: "toggle_ptt" });
		assert.equal(st.rpg.pttChannels[0].keyed, false);

		// SK3 prev_cue -> back to placement
		st = runner.handleSoftKey({ key: 3, action: "prev_cue" });
		assert.equal(st.phase, "placement");

		// SK5 check_next in doors/show -> go()
		runner.handleSoftKey({ key: 2, action: "next_phase" }); // soundcheck
		runner.handleSoftKey({ key: 2, action: "next_phase" }); // doors
		assert.equal(runner.getState().phase, "doors");
		st = runner.handleSoftKey({ key: 5, action: "check_next" }); // advances to next cue (show)
		assert.equal(st.phase, "show");

		runner.dispose();
	});

	it("renders ShowPanel flow quick-action strip and SoftKey 1-6 legend with ctx.flow hooks", () => {
		const jsx = (type, props) => ({ type, props: props || {} });
		const fakeReact = {
			useState(init) {
				const val = typeof init === "function" ? init() : init;
				return [val, () => {}];
			},
			useEffect() {}
		};
		const fakeJsx = { jsx, jsxs: jsx, Fragment: "Fragment" };
		const { SF } = loadShowEnv({
			import_react: fakeReact,
			import_jsx_runtime: fakeJsx
		});

		const flowCalls = { steps: [], fullscreen: [] };
		const showTab = SF.getTabs().find((t) => t.id === "show");
		const tree = showTab.Component({
			ctx: {
				flow: {
					step: 4,
					goToStep(n) { flowCalls.steps.push(n); },
					setFullscreenShow(v) { flowCalls.fullscreen.push(v); }
				}
			}
		});

		const nodesById = new Map();
		function walk(node) {
			if (!node) return;
			if (Array.isArray(node)) { node.forEach(walk); return; }
			if (typeof node !== "object") return;
			if (node.props && node.props["data-testid"]) {
				nodesById.set(node.props["data-testid"], node);
			}
			if (node.props && node.props.children) walk(node.props.children);
		}
		walk(tree);

		for (const tid of [
			"show-flow-strip",
			"show-flow-next-sounds",
			"show-lock-fullscreen-sim",
			"show-advance-phase",
			"show-softkey-legend",
			"show-softkey-btn-1",
			"show-softkey-btn-2",
			"show-softkey-btn-3",
			"show-softkey-btn-4",
			"show-softkey-btn-5",
			"show-softkey-btn-6"
		]) {
			assert.ok(nodesById.has(tid), `ShowPanel missing Wave 15 data-testid="${tid}"`);
		}

		nodesById.get("show-flow-next-sounds").props.onClick();
		assert.deepEqual(flowCalls.steps, [5]);

		nodesById.get("show-lock-fullscreen-sim").props.onClick();
		assert.deepEqual(flowCalls.fullscreen, [true]);
		assert.deepEqual(flowCalls.steps, [5, 6]);
	});
});

describe("SF.show v3.1 closed-loop inputs, manualMixMode & phase countdown", () => {
	it("resolves corporate_conference Laptop/WalkIn/Sting as closed-loop direct_line/playback_stereo and propagates strip & scene flags", () => {
		const { vmCtx, SF } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);

		assert.equal(SF.show.MIC_FALLBACKS.direct_line, "pzm_boundary");
		assert.equal(SF.show.MIC_FALLBACKS.di_box, "pzm_boundary");
		assert.equal(SF.show.MIC_FALLBACKS.playback_stereo, "pzm_boundary");

		const corp = SF.show.getTemplate("corporate_conference");
		const check = SF.show.validateTemplate(corp);
		assert.equal(check.valid, true, check.errors.join("; "));
		assert.equal(check.errors.length, 0);
		assert.equal(check.warnings.length, 0);

		const walkIn = corp.inputs.find((i) => i.name === "WalkIn");
		const laptop = corp.inputs.find((i) => i.name === "Laptop");
		const sting = corp.inputs.find((i) => i.name === "Sting");
		assert.equal(walkIn.micId, "playback_stereo");
		assert.equal(walkIn.inputType, "line");
		assert.equal(walkIn.closedLoop, true);
		assert.equal(laptop.micId, "direct_line");
		assert.equal(laptop.inputType, "line");
		assert.equal(laptop.closedLoop, true);
		assert.equal(sting.micId, "playback_stereo");
		assert.equal(sting.inputType, "line");
		assert.equal(sting.closedLoop, true);

		// Also verify music_performance DI/line inputs
		const music = SF.show.getTemplate("music_performance");
		const bassDi = music.inputs.find((i) => i.name === "Bass DI");
		const keys = music.inputs.find((i) => i.name === "Keys");
		const padStr = music.inputs.find((i) => i.name === "Pad/Str");
		const breakMus = music.inputs.find((i) => i.name === "BreakMus");
		assert.equal(bassDi.micId, "di_box");
		assert.equal(bassDi.inputType, "di");
		assert.equal(bassDi.closedLoop, true);
		assert.equal(keys.micId, "di_box");
		assert.equal(keys.closedLoop, true);
		assert.equal(padStr.micId, "direct_line");
		assert.equal(padStr.closedLoop, true);
		assert.equal(breakMus.micId, "playback_stereo");
		assert.equal(breakMus.closedLoop, true);

		// Fallback test when MICS lacks closed-loop models
		const savedDirect = SF.acoustics.MICS.direct_line;
		delete SF.acoustics.MICS.direct_line;
		const fb = SF.show.resolveMicMeta("direct_line");
		assert.equal(fb.resolvedId, "pzm_boundary");
		assert.equal(fb.usedFallback, true);
		if (savedDirect) SF.acoustics.MICS.direct_line = savedDirect;

		// Propagation onto strip objects and acousticScene.mics
		SF.show.applyTemplate("corporate_conference", ctx);
		assert.equal(ctx.snapshot.strips[9].closedLoop, true);
		assert.equal(ctx.snapshot.strips[9].inputType, "line");
		assert.equal(ctx.snapshot.strips[10].closedLoop, true);
		assert.equal(ctx.snapshot.strips[10].inputType, "line");
		assert.equal(ctx.snapshot.strips[0].closedLoop, false);
		assert.equal(ctx.snapshot.strips[0].inputType, "mic");

		const mic9 = ctx.acousticScene.mics.find((m) => m.stripId === 9);
		const mic10 = ctx.acousticScene.mics.find((m) => m.stripId === 10);
		assert.equal(mic9.closedLoop, true);
		assert.equal(mic9.inputType, "line");
		assert.equal(mic10.closedLoop, true);
		assert.equal(mic10.inputType, "line");
		if (typeof SF.acoustics.isClosedLoopInput === "function") {
			assert.equal(SF.acoustics.isClosedLoopInput(mic10.micId, ctx.snapshot.strips[10]), true);
			assert.equal(SF.acoustics.isClosedLoopInput("sm58", ctx.snapshot.strips[0]), false);
		}
	});

	it("keeps manualMixMode=true by default (never moves faders/mutes/send-db) and supports manualMixMode=false opt-in", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const corp = SF.show.getTemplate("corporate_conference");
		const welcomeCue = corp.cues.find((c) => c.id === "welcome_mc");

		// buildCueManualInstructions produces clear summary + structured steps
		const instr = SF.show.buildCueManualInstructions(welcomeCue, corp);
		assert.ok(typeof instr.summary === "string" && instr.summary.length > 0);
		assert.ok(Array.isArray(instr.steps) && instr.steps.length > 0);
		assert.ok(instr.summary.includes("MC Lav"));
		assert.ok(instr.steps.some((s) => s.ch === 0 && s.targetDb === 0 && s.mute === false));

		// applyCueActions with manualMixMode: true skips fader, mute, bus_fader, bus_mute, and send db
		ctx.snapshot.strips[0].fader = -25;
		ctx.snapshot.strips[0].mute = true;
		ctx.snapshot.strips[0].sends.M1 = -40;
		ctx.snapshot.busMasters.FX1.fader = -22;
		ctx.snapshot.busMasters.FX1.mute = true;
		SF.show.applyCueActions({
			id: "manual_test",
			actions: [
				{ type: "fader", ch: 0, db: 0 },
				{ type: "mute", ch: 0, mute: false },
				{ type: "bus_fader", bus: "FX1", db: -8 },
				{ type: "bus_mute", bus: "FX1", mute: false },
				{ type: "send", ch: 0, bus: "M1", db: -12, pre: true, assigned: true }
			]
		}, ctx, { manualMixMode: true });
		assert.equal(ctx.snapshot.strips[0].fader, -25);
		assert.equal(ctx.snapshot.strips[0].mute, true);
		assert.equal(ctx.snapshot.strips[0].sends.M1, -40);
		assert.equal(ctx.snapshot.busMasters.FX1.fader, -22);
		assert.equal(ctx.snapshot.busMasters.FX1.mute, true);
		assert.equal(ctx.snapshot.strips[0].mixPrePost.M1, true);
		assert.equal(ctx.snapshot.strips[0].mixAssigns.M1, true);

		// Opt-in manualMixMode: false STILL auto-applies faders & mutes
		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			storage,
			manualMixMode: false,
			autoRecord: false
		});
		runner.load("corporate_conference", { apply: true });
		assert.equal(runner.getState().manualMixMode, false);
		runner.go(); // placement
		runner.go(); // soundcheck
		runner.go(); // doors_walkin
		runner.go(); // welcome_mc -> auto-moves ch 0 to 0 dB unmuted
		assert.equal(ctx.snapshot.strips[0].fader, 0);
		assert.equal(ctx.snapshot.strips[0].mute, false);

		// Toggling setManualMixMode(true) persists and populates nextPrepSteps
		const toggled = runner.setManualMixMode(true);
		assert.equal(toggled.manualMixMode, true);
		assert.ok(toggled.rpg.nextPrepSteps.length > 0);
		const reloaded = SF.show.createRunner({ getCtx: () => ctx, storage, autoRecord: false });
		assert.equal(reloaded.getState().manualMixMode, true);
		reloaded.dispose();
		runner.dispose();
	});

	it("runs visual & audible phase countdown 3->2->1->GO! without moving faders, and supports skipCountdown & cancelCountdown", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const audioCalls = [];
		const cdEvents = [];
		SF.audio = {
			playCountdownCue(step, label, opts) {
				audioCalls.push({ step, label, opts });
				return { played: true, step };
			}
		};
		const unsubCd = SF.bus.on("show:countdown", (payload) => cdEvents.push(payload));

		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			storage,
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			setTimeout: timers.setTimeout,
			clearTimeout: timers.clearTimeout,
			phaseCountdownEnabled: true,
			phaseCountdownSec: 3,
			phaseCountdownAudio: true,
			autoRecord: false
		});

		runner.load("corporate_conference", { apply: true });
		let st = runner.go(); // idle -> cue 0 (placement) starts immediately
		assert.equal(st.phase, "placement");
		assert.equal(st.phaseCountdown.active, false);

		// Trigger phase change placement -> soundcheck via advancePhase() -> starts 3s countdown!
		st = runner.advancePhase();
		assert.equal(st.phase, "placement");
		assert.equal(st.phaseCountdown.active, true);
		assert.equal(st.phaseCountdown.secondsLeft, 3);
		assert.equal(st.phaseCountdown.toPhase, "soundcheck");
		assert.ok(st.phaseCountdown.narratorPrep.includes("Standby for PHASE 1: SOUND CHECK in 3s"));
		assert.ok(Array.isArray(st.phaseCountdown.prepSteps) && st.phaseCountdown.prepSteps.length > 0);
		assert.deepEqual(audioCalls.map((c) => c.step), [3]);

		// Tick 3 -> 2
		timers.advance(1000);
		st = runner.getState();
		assert.equal(st.phaseCountdown.active, true);
		assert.equal(st.phaseCountdown.secondsLeft, 2);
		assert.deepEqual(audioCalls.map((c) => c.step), [3, 2]);

		// Tick 2 -> 1
		timers.advance(1000);
		st = runner.getState();
		assert.equal(st.phaseCountdown.active, true);
		assert.equal(st.phaseCountdown.secondsLeft, 1);
		assert.deepEqual(audioCalls.map((c) => c.step), [3, 2, 1]);

		// Keep a user fader position on ch 9 before commit -> must NOT move in manualMixMode!
		ctx.snapshot.strips[9].fader = -18;
		ctx.snapshot.strips[9].mute = false;

		// Tick 1 -> 0 (GO! commits soundcheck without moving ch 9!)
		timers.advance(1000);
		st = runner.getState();
		assert.equal(st.phaseCountdown.active, false);
		assert.equal(st.phaseCountdown.isGo, true);
		assert.equal(st.phase, "soundcheck");
		assert.equal(ctx.snapshot.strips[9].fader, -18);
		assert.equal(ctx.snapshot.strips[9].mute, false);
		assert.deepEqual(audioCalls.map((c) => c.step), [3, 2, 1, 0]);

		// After 600ms, isGo clears cleanly
		timers.advance(600);
		assert.equal(runner.getState().phaseCountdown.isGo, false);

		// 2nd press of go() skips straight to GO! (doors_walkin)
		audioCalls.length = 0;
		st = runner.go(); // starts countdown for doors_walkin
		assert.equal(st.phaseCountdown.active, true);
		assert.equal(st.phaseCountdown.toPhase, "doors");
		st = runner.go(); // 2nd press calls skipCountdown()!
		assert.equal(st.phaseCountdown.active, false);
		assert.equal(st.phaseCountdown.isGo, false);
		assert.equal(st.phase, "doors");
		assert.deepEqual(audioCalls.map((c) => c.step), [3, 0]);

		// cancelCountdown() aborts cleanly without changing phase
		st = runner.advancePhase(); // starts countdown for show
		assert.equal(st.phaseCountdown.active, true);
		st = runner.cancelCountdown();
		assert.equal(st.phaseCountdown.active, false);
		assert.equal(st.phaseCountdown.targetCueIdx, null);
		assert.equal(st.phase, "doors");
		timers.advance(5000);
		assert.equal(runner.getState().phase, "doors");

		// setPhaseCountdownConfig updates settings & audioEnabled
		audioCalls.length = 0;
		st = runner.setPhaseCountdownConfig({ seconds: 2, audioEnabled: false });
		assert.equal(st.countdownConfig.seconds, 2);
		assert.equal(st.countdownConfig.audioEnabled, false);
		runner.startPhaseCountdown(3);
		assert.equal(audioCalls.length, 0);
		assert.equal(runner.getState().phaseCountdown.secondsLeft, 2);
		runner.cancelCountdown();

		assert.ok(cdEvents.length >= 6);
		unsubCd();
		runner.dispose();
		assert.equal(timers.activeCount(), 0);
	});

	it("auto-triggers countdown in practice mode when approaching a new phase boundary", () => {
		const { vmCtx, SF, storage } = loadShowEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const runner = SF.show.createRunner({
			getCtx: () => ctx,
			storage,
			now: timers.now,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			setTimeout: timers.setTimeout,
			clearTimeout: timers.clearTimeout,
			phaseCountdownEnabled: true,
			phaseCountdownSec: 3,
			autoRecord: false,
			tickMs: 1000
		});
		runner.load("corporate_awards_gala", { apply: true });
		runner.setMode("practice");
		runner.go(); // cue 0: rig_placement (duration 45s)
		timers.advance(42_000); // rem = 3s -> triggers countdown to soundcheck!
		let st = runner.getState();
		assert.equal(st.phase, "placement");
		assert.equal(st.phaseCountdown.active, true);
		assert.equal(st.phaseCountdown.toPhase, "soundcheck");
		timers.advance(3_000); // completes countdown -> commits soundcheck exactly once
		st = runner.getState();
		assert.equal(st.phase, "soundcheck");
		assert.equal(st.currentCue.id, "soundcheck");
		runner.dispose();
	});
});
