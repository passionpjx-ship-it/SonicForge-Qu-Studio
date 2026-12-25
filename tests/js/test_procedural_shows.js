"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks, createMemoryStorage, createStubDocument } = require("./harness.js");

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
	"39_proceduralShowGen.js",
	"38_ShowPanel.js"
];

const ARCHETYPES = [
	"corporate_summit",
	"club_band_night",
	"festival_showcase",
	"worship_broadcast",
	"acoustic_theater"
];

const DIFFICULTIES = ["rookie", "pro", "chaos"];

const FAULT_TYPES = [
	"proc_feedback_ring",
	"proc_preamp_overload",
	"proc_mud_or_harsh_eq",
	"proc_delay_drift",
	"proc_hot_mic_leak",
	"proc_phantom_missing",
	"proc_monitor_post_fader",
	"proc_lr_unassigned"
];

function makeFakeTimers() {
	let nowMs = 1_000_000;
	let nextId = 1;
	const intervals = new Map();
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
		advance: (ms) => {
			nowMs += ms;
		},
		activeCount: () => intervals.size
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
	return {
		starts,
		markers,
		isRecording: () => rec,
		start(opts) {
			rec = true;
			starts.push(opts);
			return { ok: true, id: "run_proc_" + starts.length };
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
			return {
				id: "run_proc_" + starts.length,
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

function loadEnv(extraGlobals) {
	const storage = createMemoryStorage();
	const doc = createStubDocument();
	const vmCtx = loadChunks(BASE_CHUNKS, Object.assign({
		require_client: () => ({}),
		document: doc,
		localStorage: storage
	}, extraGlobals || {}));
	return { vmCtx, SF: vmCtx.SF, storage, doc };
}

function applyEngineerFix(ctx, tpl, scenarioId, entry) {
	const ft = entry.faultType;
	if (ft === "proc_feedback_ring") {
		ctx.metrics = { gbfDb: 10, fohSpl: 78, rt60: 0.9, ringAlert: false };
		ctx.applyControl({ control: "peq_gain", ch: entry.ch, band: 2, gain: -6 }, "user");
	} else if (ft === "proc_preamp_overload") {
		ctx.applyControl({ control: "preamp_gain", ch: entry.ch, gainDb: 28 }, "user");
	} else if (ft === "proc_mud_or_harsh_eq") {
		if (entry.mode === "mud") {
			ctx.applyControl({ control: "hpf_in", ch: entry.ch, value: true }, "user");
			ctx.applyControl({ control: "hpf_freq", ch: entry.ch, hz: 110 }, "user");
		} else {
			ctx.applyControl({ control: "peq_gain", ch: entry.ch, band: 2, gain: -4 }, "user");
		}
	} else if (ft === "proc_delay_drift") {
		ctx.applyControl({ control: "delay_in", bus: "MTX1", enabled: true }, "user");
		ctx.applyControl({ control: "delay_time", bus: "MTX1", delayMs: entry.idealDelayMs }, "user");
	} else if (ft === "proc_hot_mic_leak") {
		ctx.applyControl({ control: "mute", ch: entry.ch, mute: true }, "user");
	} else if (ft === "proc_phantom_missing") {
		ctx.applyControl({ control: "phantom", ch: entry.ch, value: true }, "user");
	} else if (ft === "proc_monitor_post_fader") {
		ctx.applyControl({ control: "mix_pre_post", ch: entry.ch, bus: entry.bus, pre: true }, "user");
	} else if (ft === "proc_lr_unassigned") {
		ctx.applyControl({ control: "lr_assign", ch: entry.ch, value: true }, "user");
	} else {
		throw new Error("Unhandled fault type in test fix helper: " + ft);
	}
}

describe("SF.procedural API surface & seeds", () => {
	it("exposes all required exports on both SF.procedural and SF.show without polluting built-in template count", () => {
		const { SF } = loadEnv();
		const required = [
			"PROCEDURAL_ARCHETYPES",
			"PROCEDURAL_DIFFICULTIES",
			"PROCEDURAL_FAULT_TYPES",
			"randomSeed",
			"generateProceduralShow",
			"generateProceduralScenario",
			"registerProceduralScenario",
			"hydrateTemplateScenarios",
			"generateAndLoadProceduralShow",
			"triggerRandomProceduralScenario"
		];
		assert.ok(SF.procedural, "SF.procedural must exist");
		assert.ok(SF.show, "SF.show must exist");
		for (const key of required) {
			assert.notEqual(SF.procedural[key], undefined, `SF.procedural.${key} missing`);
			assert.strictEqual(SF.show[key], SF.procedural[key], `SF.show.${key} should mirror SF.procedural.${key}`);
		}
		assert.equal(Object.keys(SF.procedural.PROCEDURAL_ARCHETYPES).length, 5);
		assert.equal(Object.keys(SF.procedural.PROCEDURAL_DIFFICULTIES).length, 3);
		assert.equal(Object.keys(SF.procedural.PROCEDURAL_FAULT_TYPES).length, 8);
		// Fresh environment keeps exactly 3 built-in templates
		assert.equal(SF.show.listTemplates().length, 3);
	});

	it("generates readable 6-digit seeds via randomSeed()", () => {
		const { SF } = loadEnv();
		for (let i = 0; i < 10; i++) {
			const s = SF.procedural.randomSeed();
			assert.match(s, /^\d{6}$/, `Expected 6-digit seed, got ${s}`);
		}
	});
});

describe("Determinism & variation", () => {
	it("produces deep-equal templates and scenario specs for identical seed/archetype/difficulty (numeric or string seed)", () => {
		const { SF } = loadEnv();
		const a = SF.procedural.generateProceduralShow({ seed: "482917", archetype: "corporate_summit", difficulty: "pro" });
		const b = SF.procedural.generateProceduralShow({ seed: 482917, archetype: "corporate_summit", difficulty: "pro" });
		assert.equal(a.id, b.id);
		assert.equal(a.name, b.name);
		assert.deepEqual(a.room, b.room);
		assert.equal(a.fohSpeakerId, b.fohSpeakerId);
		assert.deepEqual(a.inputs, b.inputs);
		assert.deepEqual(a.outputs, b.outputs);
		assert.deepEqual(a.cues, b.cues);
		assert.deepEqual(a.proceduralScenarios, b.proceduralScenarios);
	});

	it("produces varied names, mics, cues, or scenarios across distinct seeds", () => {
		const { SF } = loadEnv();
		const names = new Set();
		const sigs = new Set();
		for (const seed of ["101010", "202020", "303030", "404040", "505050"]) {
			const tpl = SF.procedural.generateProceduralShow({ seed, archetype: "corporate_summit", difficulty: "pro" });
			names.add(tpl.name);
			sigs.add(JSON.stringify({
				mics: tpl.inputs.map((i) => i.micId),
				room: tpl.roomPreset,
				foh: tpl.fohSpeakerId,
				faults: tpl.proceduralScenarios.map((s) => s.faultType)
			}));
		}
		assert.equal(names.size, 5, "Distinct seeds should produce distinct show names");
		assert.ok(sigs.size >= 4, "Distinct seeds should vary mics/room/speaker/scenarios");
	});

	it("deterministically selects an archetype when archetype is omitted or 'random'", () => {
		const { SF } = loadEnv();
		const a = SF.procedural.generateProceduralShow({ seed: "998877", archetype: "random", difficulty: "rookie" });
		const b = SF.procedural.generateProceduralShow({ seed: "998877", difficulty: "rookie" });
		assert.equal(a.archetype, b.archetype);
		assert.ok(ARCHETYPES.includes(a.archetype));
		assert.equal(a.id, b.id);
	});
});

describe("5 archetypes x 3 difficulties matrix validation", () => {
	const expectedDiffBounds = {
		rookie: { ch: [6, 10], sc: [1, 2], timer: 90 },
		pro: { ch: [10, 16], sc: [2, 3], timer: 75 },
		chaos: { ch: [14, 20], sc: [3, 5], timer: 60 }
	};

	it("validates all 15 archetype x difficulty combinations with 0 errors, 0 warnings, and all 5 phases", () => {
		const { SF } = loadEnv();
		for (let ai = 0; ai < ARCHETYPES.length; ai++) {
			const arch = ARCHETYPES[ai];
			for (let di = 0; di < DIFFICULTIES.length; di++) {
				const diff = DIFFICULTIES[di];
				const seed = `${100000 + ai * 1000 + di * 73}`;
				const tpl = SF.procedural.generateProceduralShow({ seed, archetype: arch, difficulty: diff });

				assert.equal(tpl.procedural, true);
				assert.equal(tpl.archetype, arch);
				assert.equal(tpl.difficulty, diff);
				assert.equal(tpl.seed, seed);
				assert.ok(tpl.id.startsWith("proc_" + arch + "_"));
				assert.ok(SF.acoustics.ROOM_PRESETS[tpl.roomPreset], `Invalid roomPreset ${tpl.roomPreset}`);
				assert.ok(tpl.room && tpl.room.preset === tpl.roomPreset);
				assert.ok(SF.acoustics.SPEAKERS[tpl.fohSpeakerId], `Invalid fohSpeakerId ${tpl.fohSpeakerId}`);

				const res = SF.show.validateTemplate(tpl);
				assert.equal(res.valid, true, `${arch}/${diff} invalid: ${res.errors.join("; ")}`);
				assert.equal(res.errors.length, 0, `${arch}/${diff} errors: ${res.errors.join("; ")}`);
				assert.equal(res.warnings.length, 0, `${arch}/${diff} warnings: ${res.warnings.join("; ")}`);

				const bounds = expectedDiffBounds[diff];
				assert.ok(tpl.inputs.length >= bounds.ch[0] && tpl.inputs.length <= bounds.ch[1], `${arch}/${diff} ch count ${tpl.inputs.length} outside ${bounds.ch}`);
				assert.ok(tpl.proceduralScenarios.length >= bounds.sc[0] && tpl.proceduralScenarios.length <= bounds.sc[1], `${arch}/${diff} scenario count ${tpl.proceduralScenarios.length} outside ${bounds.sc}`);

				const closedLoopNames = new Set(["WalkIn", "Laptop", "Sting", "Video B", "Stinger", "Keys", "Synth Pad", "Sub Synth", "Pad Keys", "Organ/EP", "EP Keys", "Pad Bed"]);
				const closedLoopMicIds = new Set(["direct_line", "di_box", "playback_stereo"]);
				for (const inp of tpl.inputs) {
					const m = SF.show.resolveMicMeta(inp.micId);
					assert.equal(m.usedFallback, false, `${arch}/${diff} mic ${inp.micId} fell back`);
					assert.ok(SF.acoustics.MICS[inp.micId], `${arch}/${diff} mic ${inp.micId} missing`);
					const s = SF.show.resolveSource(inp.sourceId);
					assert.equal(s.found, true, `${arch}/${diff} source ${inp.sourceId} missing`);
					if (closedLoopNames.has(inp.name) || (arch === "worship_broadcast" && inp.name === "Bass")) {
						assert.ok(closedLoopMicIds.has(inp.micId), `${arch}/${diff} ${inp.name} should use closed-loop model, got ${inp.micId}`);
						assert.equal(inp.closedLoop, true, `${arch}/${diff} ${inp.name} must set closedLoop: true`);
						assert.ok(inp.inputType === "line" || inp.inputType === "di", `${arch}/${diff} ${inp.name} must set inputType line/di`);
					}
				}

				const phases = tpl.cues.map((c) => c.phase);
				assert.equal(phases[0], "placement");
				assert.equal(phases[1], "soundcheck");
				assert.equal(phases[2], "doors");
				assert.equal(phases[phases.length - 1], "outro");
				const showCues = tpl.cues.filter((c) => c.phase === "show");
				assert.ok(showCues.length >= 3 && showCues.length <= 5, `${arch}/${diff} show cue count ${showCues.length}`);
				assert.equal(tpl.cues[1].timeLimitSec, bounds.timer);

				let prevT = -1;
				for (const cue of tpl.cues) {
					assert.ok(cue.t > prevT, `${arch}/${diff} cue ${cue.id} t not monotonic`);
					prevT = cue.t;
					assert.ok(cue.duration > 0);
					assert.ok(cue.narratorIntro && cue.narratorComplete);
					assert.ok(Array.isArray(cue.objectives) && cue.objectives.length > 0);
					if (cue.scenarioId) {
						assert.ok(SF.show.SCENARIOS[cue.scenarioId], `Scenario ${cue.scenarioId} must be registered`);
					}
				}
				const attachedScenarios = showCues.filter((c) => Boolean(c.scenarioId)).length;
				assert.equal(attachedScenarios, tpl.proceduralScenarios.length, `${arch}/${diff} all generated scenarios must attach to show cues`);
			}
		}
	});
});

describe("All 8 procedural fault types trigger -> unresolved -> fix -> resolved -> runner score", () => {
	for (const faultType of FAULT_TYPES) {
		it(`handles ${faultType} end-to-end and awards runner points`, () => {
			const { vmCtx, SF } = loadEnv();
			const { ctx } = makeFakeCtx(vmCtx);
			const timers = makeFakeTimers();
			const tpl = SF.procedural.generateProceduralShow({ seed: "555123", archetype: "corporate_summit", difficulty: "pro" });
			SF.show.saveCustomLayout(tpl);

			const runner = SF.show.createRunner({ ctx, setInterval: timers.setInterval, clearInterval: timers.clearInterval, now: timers.now, autoRecord: false });
			runner.load(tpl.id, { apply: true });
			runner.go();

			const gen = SF.procedural.generateProceduralScenario({
				seed: "777001",
				faultType,
				template: tpl,
				difficulty: "pro",
				ctx
			});
			const reg = SF.procedural.registerProceduralScenario(gen.spec);
			assert.equal(reg.procedural, true);
			assert.equal(reg.faultType, faultType);

			// Verify trigger -> unresolved directly
			const meta = reg.trigger(ctx, tpl, {});
			if (faultType === "proc_feedback_ring") {
				ctx.metrics = { gbfDb: 1, fohSpl: 86, rt60: 0.9, ringAlert: true };
			}
			const initialCheck = reg.check(ctx, tpl, Object.assign({ id: reg.id }, meta));
			assert.equal(initialCheck.resolved, false, `${faultType} should start unresolved`);

			// Now verify through runner lifecycle + scoreBonus
			const afterTrigger = runner.triggerScenario(reg.id);
			assert.ok(afterTrigger.scenarios.active.some((a) => a.id === reg.id));
			const bonusBefore = afterTrigger.scenarios.scoreBonus;

			if (faultType === "proc_feedback_ring") {
				// Even with PEQ notched, active ringAlert keeps scenario unresolved
				ctx.applyControl({ control: "peq_gain", ch: meta.ch, band: 2, gain: -6 }, "user");
				const blocked = runner.checkScenarios();
				assert.equal(blocked.active.some((a) => a.id === reg.id), true, "ringAlert must block feedback resolution");
				ctx.metrics = { gbfDb: 10, fohSpl: 78, rt60: 0.9, ringAlert: false };
			} else {
				applyEngineerFix(ctx, tpl, reg.id, meta);
			}

			const afterFix = runner.checkScenarios();
			assert.equal(afterFix.active.some((a) => a.id === reg.id), false, `${faultType} should resolve after fix`);
			assert.equal(afterFix.resolved.some((r) => r.id === reg.id), true, `${faultType} should appear in resolved`);
			assert.equal(afterFix.scoreBonus, bonusBefore + reg.points, `${faultType} should award ${reg.points} points`);
		});
	}

	it("handles proc_mud_or_harsh_eq in BOTH mud and harsh modes", () => {
		const { vmCtx, SF } = loadEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const tpl = SF.procedural.generateProceduralShow({ seed: "246810", archetype: "club_band_night", difficulty: "pro" });

		// Mud mode
		const mudGen = SF.procedural.generateProceduralScenario({ seed: "mud1", faultType: "proc_mud_or_harsh_eq", template: tpl });
		mudGen.spec.params.mode = "mud";
		mudGen.spec.params.band = 1;
		mudGen.spec.params.freqHz = 200;
		const mudDef = SF.procedural.registerProceduralScenario(mudGen.spec);
		const mudMeta = mudDef.trigger(ctx, tpl, { mode: "mud", freqHz: 200 });
		assert.equal(mudDef.check(ctx, tpl, mudMeta).resolved, false);
		ctx.applyControl({ control: "hpf_in", ch: mudMeta.ch, value: true }, "user");
		ctx.applyControl({ control: "hpf_freq", ch: mudMeta.ch, hz: 110 }, "user");
		assert.equal(mudDef.check(ctx, tpl, mudMeta).resolved, true);

		// Harsh mode
		const harshGen = SF.procedural.generateProceduralScenario({ seed: "harsh1", faultType: "proc_mud_or_harsh_eq", template: tpl });
		harshGen.spec.params.mode = "harsh";
		harshGen.spec.params.band = 2;
		harshGen.spec.params.freqHz = 4000;
		const harshDef = SF.procedural.registerProceduralScenario(harshGen.spec);
		const harshMeta = harshDef.trigger(ctx, tpl, { mode: "harsh", freqHz: 4000 });
		assert.equal(harshDef.check(ctx, tpl, harshMeta).resolved, false);
		ctx.applyControl({ control: "peq_gain", ch: harshMeta.ch, band: 2, gain: -5 }, "user");
		assert.equal(harshDef.check(ctx, tpl, harshMeta).resolved, true);
	});
});

describe("Scenario hydration, pruning, current rig & random trigger", () => {
	it("re-hydrates deleted procedural scenarios via hydrateTemplateScenarios(tpl)", () => {
		const { vmCtx, SF } = loadEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const tpl = SF.procedural.generateProceduralShow({ seed: "864209", archetype: "festival_showcase", difficulty: "chaos" });
		assert.ok(tpl.proceduralScenarios.length >= 3);

		for (const spec of tpl.proceduralScenarios) {
			delete SF.show.SCENARIOS[spec.id];
			assert.equal(SF.show.SCENARIOS[spec.id], undefined);
		}
		const restored = SF.procedural.hydrateTemplateScenarios(tpl);
		assert.equal(restored.length, tpl.proceduralScenarios.length);
		for (const spec of tpl.proceduralScenarios) {
			const def = SF.show.SCENARIOS[spec.id];
			assert.ok(def, `Restored scenario ${spec.id} missing`);
			assert.equal(typeof def.trigger, "function");
			assert.equal(typeof def.check, "function");
			const meta = def.trigger(ctx, tpl, {});
			assert.equal(def.check(ctx, tpl, Object.assign({ id: spec.id }, meta)).resolved, false);
		}
	});

	it("auto-hydrates stored procedural templates from localStorage on module init", () => {
		const first = loadEnv();
		const tpl = first.SF.procedural.generateProceduralShow({ seed: "314159", archetype: "worship_broadcast", difficulty: "pro" });
		first.SF.show.saveCustomLayout(tpl);
		const rawStored = first.storage.getItem(first.SF.show.CUSTOM_LAYOUTS_STORAGE_KEY);
		assert.ok(rawStored);

		const secondStorage = createMemoryStorage({
			[first.SF.show.CUSTOM_LAYOUTS_STORAGE_KEY]: rawStored
		});
		const second = loadChunks(BASE_CHUNKS, {
			require_client: () => ({}),
			document: createStubDocument(),
			localStorage: secondStorage
		});
		for (const spec of tpl.proceduralScenarios) {
			const def = second.SF.show.SCENARIOS[spec.id];
			assert.ok(def && def.procedural === true, `Expected auto-hydrated scenario ${spec.id}`);
		}
	});

	it("bounds SF.show.SCENARIOS to at most 40 procedural entries without deleting built-ins or active scenarios", () => {
		const { SF } = loadEnv();
		const builtInKeys = Object.keys(SF.show.SCENARIOS).filter((k) => !SF.show.SCENARIOS[k].procedural);
		for (let i = 0; i < 52; i++) {
			const gen = SF.procedural.generateProceduralScenario({
				seed: "prune_" + i,
				faultType: FAULT_TYPES[i % FAULT_TYPES.length],
				index: i
			});
			SF.procedural.registerProceduralScenario(gen.spec);
		}
		const procKeys = Object.keys(SF.show.SCENARIOS).filter((k) => SF.show.SCENARIOS[k] && SF.show.SCENARIOS[k].procedural === true);
		assert.ok(procKeys.length <= 40, `Expected <= 40 procedural scenarios, got ${procKeys.length}`);
		for (const bk of builtInKeys) {
			assert.ok(SF.show.SCENARIOS[bk], `Built-in scenario ${bk} must never be pruned`);
		}
	});

	it("caps stored procedural templates at 8 most recent when calling generateAndLoadProceduralShow", () => {
		const { SF } = loadEnv();
		for (let i = 0; i < 11; i++) {
			const out = SF.procedural.generateAndLoadProceduralShow({
				seed: String(900000 + i),
				archetype: ARCHETYPES[i % ARCHETYPES.length],
				difficulty: "rookie"
			});
			assert.equal(out.validation.valid, true);
			assert.equal(out.validation.errors.length, 0);
			assert.equal(out.validation.warnings.length, 0);
			assert.equal(out.state.templateId, out.template.id);
		}
		const procTemplates = SF.show.listTemplates().filter((t) => t.procedural === true || String(t.id).startsWith("proc_"));
		assert.ok(procTemplates.length <= 8, `Expected <= 8 stored procedural templates, got ${procTemplates.length}`);
		assert.ok(procTemplates.some((t) => t.id.endsWith("900010")), "Newest active template must be kept");
	});

	it("supports useCurrentRig: true using inspectRigAndSources", () => {
		const { vmCtx, SF } = loadEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		ctx.updateInputMeta(0, { name: "Pastor", cat: "vox" });
		ctx.updateInputMeta(1, { name: "Acoustic", cat: "inst" });
		ctx.updateInputMeta(2, { name: "Kick", cat: "drums" });
		SF.patch.setActiveInputs([0, 1, 2], { source: "test" });

		const tpl = SF.procedural.generateProceduralShow({
			seed: "112233",
			archetype: "worship_broadcast",
			difficulty: "pro",
			useCurrentRig: true,
			ctx
		});
		const res = SF.show.validateTemplate(tpl);
		assert.equal(res.valid, true, res.errors.join("; "));
		assert.equal(res.errors.length, 0);
		assert.equal(res.warnings.length, 0);
		assert.equal(tpl.inputs.length, 3);
		assert.equal(tpl.inputs[0].name, "Pastor");
	});

	it("triggerRandomProceduralScenario avoids already-active fault types when possible", () => {
		const { vmCtx, SF } = loadEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const tpl = SF.procedural.generateProceduralShow({ seed: "445566", archetype: "acoustic_theater", difficulty: "pro" });
		SF.show.saveCustomLayout(tpl);
		const runner = SF.show.createRunner({ ctx, setInterval: timers.setInterval, clearInterval: timers.clearInterval, now: timers.now, autoRecord: false });
		runner.load(tpl.id, { apply: true });
		runner.go();

		const seenFaults = new Set();
		for (let i = 0; i < 8; i++) {
			const res = SF.procedural.triggerRandomProceduralScenario({}, runner);
			assert.ok(res.scenario && res.entry && res.state);
			assert.equal(seenFaults.has(res.scenario.faultType), false, `Expected distinct fault type on draw ${i}, got repeat ${res.scenario.faultType}`);
			seenFaults.add(res.scenario.faultType);
		}
		assert.equal(seenFaults.size, 8);
	});
});

describe("Full runner walkthrough & buildShowReport", () => {
	it("walks a generated procedural show from placement through outro and builds a complete report", () => {
		const { vmCtx, SF } = loadEnv();
		const { ctx } = makeFakeCtx(vmCtx);
		const timers = makeFakeTimers();
		const tel = makeFakeTelemetry();

		const tpl = SF.procedural.generateProceduralShow({ seed: "135790", archetype: "club_band_night", difficulty: "pro" });
		assert.equal(SF.show.validateTemplate(tpl).valid, true);
		SF.show.saveCustomLayout(tpl);

		const runner = SF.show.createRunner({
			ctx,
			telemetry: tel,
			setInterval: timers.setInterval,
			clearInterval: timers.clearInterval,
			now: timers.now,
			autoRecord: true
		});
		runner.load(tpl.id, { apply: true });
		let st = runner.go();
		assert.equal(st.currentCue.phase, "placement");

		// Step through every cue, resolving any triggered procedural scenario on the way
		let totalExpectedResolved = 0;
		for (let step = 0; step < tpl.cues.length; step++) {
			timers.advance(5000);
			st = runner.getState();
			if (st.scenarios && st.scenarios.active.length > 0) {
				for (const activeEntry of st.scenarios.active) {
					applyEngineerFix(ctx, tpl, activeEntry.id, activeEntry);
					totalExpectedResolved++;
				}
				runner.checkScenarios();
			}
			st = runner.go();
		}

		assert.equal(st.status, "completed");
		assert.ok(totalExpectedResolved >= 2, `Expected >= 2 procedural scenarios resolved, got ${totalExpectedResolved}`);
		assert.ok(st.report, "Runner must produce a show report on completion");
		assert.equal(st.report.templateId, tpl.id);
		assert.equal(st.report.visitedCount, tpl.cues.length);
		assert.equal(st.report.scenariosSummary.resolvedCount, totalExpectedResolved);
		assert.equal(st.report.scenariosSummary.activeCount, 0);
		assert.ok(st.report.scenariosSummary.scoreBonus > 0);
		assert.ok(st.report.overallGrade && st.report.overallGrade !== "N/A");

		// Also verify standalone buildShowReport call directly
		const rebuilt = SF.show.buildShowReport({
			templateId: tpl.id,
			template: tpl,
			mode: st.mode,
			elapsedSec: st.elapsedSec,
			cueObservations: st.cueObservations,
			scenarios: st.scenarios,
			rpg: st.rpg
		});
		assert.ok(rebuilt);
		assert.equal(rebuilt.scenariosSummary.resolvedCount, totalExpectedResolved);
	});
});
