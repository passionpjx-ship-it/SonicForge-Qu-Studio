// tests/js/test_acoustics.js
// Standalone node:test suite loading 04_acoustics.js + 20_..23_ inside node:vm (no 18_App_main.js needed).
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "../..");
const SRC_WEB = path.join(ROOT, "src_web");

const ACOUSTICS_CHUNKS = [
	"04_acoustics.js",
	"20_acousticsMaterials.js",
	"21_acousticsRoom.js",
	"22_acousticsTransducers.js",
	"23_acousticsField.js"
];

function loadChunks(chunkNames) {
	const sandbox = {
		console,
		Math,
		Number,
		Object,
		Array,
		String,
		Boolean,
		Float32Array,
		Float64Array,
		Int32Array,
		Uint32Array,
		Map,
		Set,
		JSON
	};
	sandbox.globalThis = sandbox;
	const ctx = vm.createContext(sandbox);
	for (const name of chunkNames) {
		const code = fs.readFileSync(path.join(SRC_WEB, name), "utf8");
		vm.runInContext(code, ctx, { filename: name });
	}
	return ctx;
}

function makeTestStrips() {
	const geqZero = {};
	const freqs = [31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000];
	for (const f of freqs) geqZero[f] = 0;
	const strips = Array.from({ length: 24 }, (_, i) => ({
		id: i,
		name: i === 3 ? "Lead Vox" : `CH ${i + 1}`,
		fader: -60,
		lrAssign: true,
		mute: false,
		sends: { M1: -60, M2: -60, MTX1: -60 },
		mixPrePost: { M1: true, M2: true, MTX1: true },
		hpf: false,
		hpfHz: 80,
		peqEnabled: false,
		peqBands: [
			{ freq: 100, gain: 0, q: 1.4, type: "lowshelf" },
			{ freq: 400, gain: 0, q: 1.4, type: "peaking" },
			{ freq: 2500, gain: 0, q: 1.4, type: "peaking" },
			{ freq: 8000, gain: 0, q: 1.4, type: "highshelf" }
		],
		stageX: Number((((i % 8) - 3.5) * 1.4).toFixed(2)),
		stageZ: Number((-6.8 + Math.floor(i / 8) * 1.1).toFixed(2))
	}));
	strips[3].fader = 0;
	strips[3].sends.M1 = 2;
	strips[3].peqEnabled = true;
	strips[3].peqBands[2] = { freq: 2500, gain: 4.5, q: 2.0, type: "peaking" };
	const busMasters = {
		LR: { fader: 0, mute: false, geqEnabled: true, geqCuts: { ...geqZero } },
		M1: { fader: 0, mute: false, geqEnabled: false, geqCuts: { ...geqZero } },
		M2: { fader: -60, mute: false, geqEnabled: false, geqCuts: { ...geqZero } },
		MTX1: { fader: 0, mute: false, geqEnabled: false, geqCuts: { ...geqZero } }
	};
	return { strips, busMasters, geqZero };
}

test("20_acousticsMaterials: exports >= 22 materials and >= 8 venue presets", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;
	assert.deepEqual(Array.from(A.OCTAVE_BANDS), [63, 125, 250, 500, 1000, 2000, 4000, 8000]);
	const matKeys = Object.keys(A.MATERIALS);
	assert.ok(matKeys.length >= 22, `Expected >= 22 materials, got ${matKeys.length}`);
	for (const k of matKeys) {
		const m = A.MATERIALS[k];
		assert.equal(m.id, k);
		assert.equal(typeof m.name, "string");
		assert.equal(typeof m.category, "string");
		assert.equal(typeof m.color, "string");
		assert.ok(m.scatter >= 0 && m.scatter <= 1);
		for (const f of A.OCTAVE_BANDS) {
			assert.ok(m.alpha[f] >= 0 && m.alpha[f] <= 1, `${k}.alpha[${f}] out of range`);
		}
	}
	const requiredPresets = ["club", "ballroom", "theater", "cathedral", "arena", "studio_live", "rehearsal_box", "outdoor_festival"];
	for (const p of requiredPresets) {
		assert.ok(A.ROOM_PRESETS[p], `Missing preset ${p}`);
		const pr = A.ROOM_PRESETS[p];
		assert.ok(pr.l > 0 && pr.w > 0 && pr.h > 0);
		assert.ok(pr.surfaces.floor && pr.surfaces.ceiling && pr.surfaces.front && pr.surfaces.back && pr.surfaces.left && pr.surfaces.right);
	}
	assert.equal(A.ROOM_PRESETS.outdoor_festival.surfaces.ceiling, "open_air");
	assert.equal(A.ROOM_PRESETS.outdoor_festival.surfaces.front, "open_air");
});

test("21_acousticsRoom: speed of sound, monotonic ISO 9613-1 air absorption, RT60 physics", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	assert.ok(Math.abs(A.speedOfSound(20) - 343.42) < 0.05);
	assert.ok(A.speedOfSound(30) > A.speedOfSound(10));

	// Monotonic air absorption 63 Hz -> 8 kHz
	let prev = -1;
	for (const f of A.OCTAVE_BANDS) {
		const val = A.airAbsDbPerM(f, 20, 50);
		assert.ok(val > prev, `Air abs must increase monotonically: ${f}Hz=${val} <= ${prev}`);
		prev = val;
	}
	// Humidity & temperature dependence at 8 kHz
	const dryAir = A.airAbsDbPerM(8000, 20, 15);
	const humidAir = A.airAbsDbPerM(8000, 20, 80);
	const coldAir = A.airAbsDbPerM(8000, 5, 50);
	assert.notEqual(dryAir, humidAir);
	assert.notEqual(coldAir, A.airAbsDbPerM(8000, 25, 50));

	// Cathedral RT60 > Studio RT60
	const cathedral = A.computeRoom(A.ROOM_PRESETS.cathedral);
	const studio = A.computeRoom(A.ROOM_PRESETS.studio_live);
	assert.ok(cathedral.rt60Mid > studio.rt60Mid * 3, `Expected cathedral (${cathedral.rt60Mid}) >> studio (${studio.rt60Mid})`);
	assert.ok(cathedral.schroederHz > 0 && studio.schroederHz > 0);
	assert.ok(cathedral.modes.length > 0 && studio.modes.length > 0);
	assert.ok(cathedral.criticalDistance(2) > studio.criticalDistance(2));

	// More audience reduces RT60
	const clubEmpty = A.computeRoom({ ...A.ROOM_PRESETS.club, audiencePct: 0 });
	const clubFull = A.computeRoom({ ...A.ROOM_PRESETS.club, audiencePct: 100 });
	assert.ok(clubFull.rt60Mid < clubEmpty.rt60Mid, `Full club (${clubFull.rt60Mid}) should be drier than empty (${clubEmpty.rt60Mid})`);

	// Carpet reduces RT60 vs bare concrete
	const hardRoom = A.computeRoom({
		...A.ROOM_PRESETS.club,
		audiencePct: 0,
		surfaces: { ...A.ROOM_PRESETS.club.surfaces, floor: "concrete_bare" }
	});
	const carpetedRoom = A.computeRoom({
		...A.ROOM_PRESETS.club,
		audiencePct: 0,
		surfaces: { ...A.ROOM_PRESETS.club.surfaces, floor: "carpet_thick_pad" }
	});
	assert.ok(carpetedRoom.rt60Mid < hardRoom.rt60Mid, `Carpet (${carpetedRoom.rt60Mid}) should reduce RT60 vs concrete (${hardRoom.rt60Mid})`);

	// Outdoor open-air guards: very low RT60 and no closed-box modes
	const outdoor = A.computeRoom(A.ROOM_PRESETS.outdoor_festival);
	assert.equal(outdoor.isOutdoor, true);
	assert.ok(outdoor.rt60Mid < 0.3, `Outdoor RT60 too high: ${outdoor.rt60Mid}`);
	assert.equal(outdoor.modes.length, 0);
	assert.equal(outdoor.schroederHz, 0);
});

test("21_acousticsRoom: generateIR determinism, room contrast (c80 studio > cathedral), reflections & no clip", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const studioArgs = {
		room: A.ROOM_PRESETS.studio_live,
		source: { x: -1.5, y: 1.5, z: -2.0, speakerId: "nearfield_8", aim: { az: 20, el: 0 } },
		listener: { x: 0.5, y: 1.5, z: 2.0, yaw: 0 },
		sampleRate: 24000,
		maxOrder: 3,
		durationSec: 1.2,
		seed: 4242
	};
	const ir1 = A.generateIR(studioArgs);
	const ir2 = A.generateIR(studioArgs);
	assert.ok(ir1.left instanceof Float32Array);
	assert.ok(ir1.right instanceof Float32Array);
	assert.equal(ir1.left.length, ir2.left.length);
	for (let i = 0; i < ir1.left.length; i++) {
		assert.equal(ir1.left[i], ir2.left[i], `Non-deterministic left sample at ${i}`);
		assert.equal(ir1.right[i], ir2.right[i], `Non-deterministic right sample at ${i}`);
	}
	assert.ok(ir1.meta.peak > 0 && ir1.meta.peak <= 0.95);
	assert.ok(ir1.reflections.length > 0, "Expected early reflection rays for Venue3D");
	assert.ok(ir1.reflections[0].hit && typeof ir1.reflections[0].delayMs === "number");

	// Different seed changes diffuse tail
	const irSeedDiff = A.generateIR({ ...studioArgs, seed: 9999 });
	let diffCount = 0;
	for (let i = 0; i < ir1.left.length; i++) {
		if (Math.abs(ir1.left[i] - irSeedDiff.left[i]) > 1e-6) diffCount++;
	}
	assert.ok(diffCount > 100, "Different seed should alter diffuse tail");

	// Studio vs cathedral clarity C80 & D50
	const cathIR = A.generateIR({
		room: A.ROOM_PRESETS.cathedral,
		source: { x: 0, y: 2.5, z: -18, speakerId: "line_array_2x10", aim: { az: 0, el: -5 } },
		listener: { x: 0, y: 1.65, z: 8, yaw: 0 },
		sampleRate: 24000,
		maxOrder: 3,
		durationSec: 2.4,
		seed: 4242
	});
	assert.ok(ir1.meta.c80 > cathIR.meta.c80, `Expected studio c80 (${ir1.meta.c80}) > cathedral c80 (${cathIR.meta.c80})`);
	assert.ok(ir1.meta.d50 > cathIR.meta.d50, `Expected studio d50 (${ir1.meta.d50}) > cathedral d50 (${cathIR.meta.d50})`);
	assert.ok(ir1.meta.stiApprox > cathIR.meta.stiApprox, `Expected studio STI (${ir1.meta.stiApprox}) > cathedral STI (${cathIR.meta.stiApprox})`);
	assert.ok(cathIR.meta.rt60 > ir1.meta.rt60, `Expected cathedral IR RT60 (${cathIR.meta.rt60}) > studio IR RT60 (${ir1.meta.rt60})`);
});

test("22_acousticsTransducers: mic proximity (SM58 & fig-8 vs omni), cardioid 180 deg rejection, speaker directivity & inverse-square SPL", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	assert.ok(Object.keys(A.MICS).length >= 12);
	assert.ok(Object.keys(A.SPEAKERS).length >= 10);

	const freqs = [80, 1000, 4000, 8000];
	// Proximity effect at 80 Hz: 0.03 m vs 1.0 m
	const sm58Near = A.micResponseDb("sm58", { angleDeg: 0, distanceM: 0.03, freqsHz: freqs });
	const sm58Far = A.micResponseDb("sm58", { angleDeg: 0, distanceM: 1.0, freqsHz: freqs });
	const sm58Prox = sm58Near[0] - sm58Far[0];
	assert.ok(sm58Prox >= 6.0, `Expected SM58 proximity boost >= 6 dB at 80 Hz, got ${sm58Prox.toFixed(2)}`);

	const fig8Near = A.micResponseDb("c414_fig8", { angleDeg: 0, distanceM: 0.03, freqsHz: freqs });
	const fig8Far = A.micResponseDb("c414_fig8", { angleDeg: 0, distanceM: 1.0, freqsHz: freqs });
	const fig8Prox = fig8Near[0] - fig8Far[0];
	assert.ok(fig8Prox > sm58Prox, `Expected figure-8 proximity (${fig8Prox.toFixed(2)}) > cardioid (${sm58Prox.toFixed(2)})`);

	const omniNear = A.micResponseDb("c414_omni", { angleDeg: 0, distanceM: 0.03, freqsHz: freqs });
	const omniFar = A.micResponseDb("c414_omni", { angleDeg: 0, distanceM: 1.0, freqsHz: freqs });
	assert.ok(Math.abs(omniNear[0] - omniFar[0]) < 0.05, `Expected omni proximity ~0 dB, got ${omniNear[0] - omniFar[0]}`);

	const pzmNear = A.micResponseDb("pzm_boundary", { angleDeg: 0, distanceM: 0.03, freqsHz: freqs });
	const pzmFar = A.micResponseDb("pzm_boundary", { angleDeg: 0, distanceM: 1.0, freqsHz: freqs });
	assert.ok(Math.abs(pzmNear[0] - pzmFar[0]) < 0.05, `Expected PZM proximity ~0 dB, got ${pzmNear[0] - pzmFar[0]}`);

	// Cardioid 180 deg off-axis rejection at 1 kHz > 12 dB
	const onAxis = A.micResponseDb("sm58", { angleDeg: 0, distanceM: 0.5, freqsHz: [1000] })[0];
	const rear = A.micResponseDb("sm58", { angleDeg: 180, distanceM: 0.5, freqsHz: [1000] })[0];
	assert.ok(onAxis - rear > 12, `Expected cardioid 180 deg rejection > 12 dB at 1 kHz, got ${(onAxis - rear).toFixed(2)}`);

	// Speaker off-axis attenuates high freqs more than low freqs
	const spkOff = A.speakerOffAxisDb("point_12_2way", { azimuthDeg: 65, elevationDeg: 0, freqsHz: [125, 8000] });
	assert.ok(spkOff[1] < spkOff[0] - 4, `Expected HF off-axis (${spkOff[1].toFixed(2)}) << LF (${spkOff[0].toFixed(2)})`);

	// Inverse-square SPL drops ~6 dB per doubling of distance outdoors
	const outdoor = A.ROOM_PRESETS.outdoor_festival;
	const spk = { speakerId: "point_12_2way", pos: { x: 0, y: 2.0, z: -20 }, aim: { az: 0, el: 0 }, powerW: 100 };
	const spl4 = A.splAtListener({ speaker: spk, listener: { x: 0, y: 2.0, z: -16 }, room: outdoor });
	const spl8 = A.splAtListener({ speaker: spk, listener: { x: 0, y: 2.0, z: -12 }, room: outdoor });
	const spl16 = A.splAtListener({ speaker: spk, listener: { x: 0, y: 2.0, z: -4 }, room: outdoor });
	const drop1 = spl4.totalDb - spl8.totalDb;
	const drop2 = spl8.totalDb - spl16.totalDb;
	assert.ok(drop1 > 5.7 && drop1 < 6.5, `Expected ~6 dB drop from 4m to 8m, got ${drop1.toFixed(2)}`);
	assert.ok(drop2 > 5.7 && drop2 < 6.8, `Expected ~6 dB drop from 8m to 16m, got ${drop2.toFixed(2)}`);
});

test("04_acoustics: exact RBJ cookbook magnitude responses & soft-knee compressor", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const { biquadResponseDb, computeCompressorOutputDb } = ctx;

	// Peaking EQ at center frequency = exact gain dB
	const peakGain = biquadResponseDb({ freq: 1000, gain: 6.0, q: 1.4, type: "peaking" }, 1000);
	assert.ok(Math.abs(peakGain - 6.0) < 0.01, `Expected +6.00 dB at 1 kHz, got ${peakGain}`);

	// Peaking EQ far away (~50 Hz) ~ 0 dB
	const peakFar = biquadResponseDb({ freq: 1000, gain: 6.0, q: 2.0, type: "peaking" }, 50);
	assert.ok(Math.abs(peakFar) < 0.05, `Expected ~0 dB at 50 Hz, got ${peakFar}`);

	// 2nd-order Butterworth HPF: -3.01 dB at fc, ~-12 dB at fc/2
	const hpfAtFc = biquadResponseDb("hpf", 100, true, 100);
	const hpfAtHalf = biquadResponseDb("hpf", 50, true, 100);
	assert.ok(Math.abs(hpfAtFc - (-3.01)) < 0.1, `Expected -3.01 dB at HPF fc, got ${hpfAtFc}`);
	assert.ok(hpfAtHalf < -11.5 && hpfAtHalf > -13.0, `Expected ~-12.3 dB at fc/2, got ${hpfAtHalf}`);

	// LPF symmetric check
	const lpfAtFc = biquadResponseDb({ freq: 4000, q: Math.SQRT1_2, type: "lpf" }, 4000);
	assert.ok(Math.abs(lpfAtFc - (-3.01)) < 0.1, `Expected -3.01 dB at LPF fc, got ${lpfAtFc}`);

	// Shelves
	const lsDC = biquadResponseDb({ freq: 200, gain: 8, q: Math.SQRT1_2, type: "lowshelf" }, 20);
	const lsHi = biquadResponseDb({ freq: 200, gain: 8, q: Math.SQRT1_2, type: "lowshelf" }, 10000);
	assert.ok(lsDC > 7.5 && lsDC < 8.1, `Expected lowshelf ~+8 dB at 20 Hz, got ${lsDC}`);
	assert.ok(Math.abs(lsHi) < 0.1, `Expected lowshelf ~0 dB at 10 kHz, got ${lsHi}`);

	const hsLo = biquadResponseDb({ freq: 4000, gain: -6, q: Math.SQRT1_2, type: "highshelf" }, 100);
	const hsHi = biquadResponseDb({ freq: 4000, gain: -6, q: Math.SQRT1_2, type: "highshelf" }, 16000);
	assert.ok(Math.abs(hsLo) < 0.1);
	assert.ok(hsHi < -5.2 && hsHi > -6.1, `Expected highshelf ~-6 dB at 16 kHz, got ${hsHi}`);

	// Hard-knee vs soft-knee compressor
	assert.equal(computeCompressorOutputDb(-10, -20, 4, 0, true), -17.5);
	const softAtThresh = computeCompressorOutputDb(-20, -20, 4, 0, true, 12);
	assert.ok(softAtThresh < -20 && softAtThresh > -22, `Soft knee at threshold should gently compress, got ${softAtThresh}`);
	assert.equal(computeCompressorOutputDb(-10, -20, 4, 0, false), -10);
});

test("04_acoustics + 23_acousticsField: LR-vs-M1 GEQ bug fix verified in both V2 and standalone fallback", () => {
	// 1. Standalone 04_acoustics.js only (before 20..23 loaded)
	const standaloneCtx = loadChunks(["04_acoustics.js"]);
	const sData = makeTestStrips();
	const resFlat = standaloneCtx.computeAcoustics({
		room: { preset: "club", l: 18, w: 12, h: 5.5 },
		crowdPct: 30,
		micPattern: "cardioid",
		wedgeProfile: "horn15",
		mtxDelayMs: 30,
		feedbackHz: 2500,
		ringDrillActive: true,
		strips: sData.strips,
		busMasters: sData.busMasters,
		geqCuts: sData.geqZero // LR flat
	});
	sData.busMasters.M1.geqCuts[2500] = -12; // cut ONLY M1, LR remains completely flat
	const resCutStandalone = standaloneCtx.computeAcoustics({
		room: { preset: "club", l: 18, w: 12, h: 5.5 },
		crowdPct: 30,
		micPattern: "cardioid",
		wedgeProfile: "horn15",
		mtxDelayMs: 30,
		feedbackHz: 2500,
		ringDrillActive: true,
		strips: sData.strips,
		busMasters: sData.busMasters,
		geqCuts: sData.geqZero // LR STILL flat!
	});
	assert.ok(resCutStandalone.loopGain < resFlat.loopGain, `Standalone fallback: M1 GEQ cut must lower loopGain (${resCutStandalone.loopGain} vs ${resFlat.loopGain})`);
	assert.ok(resCutStandalone.gbfDb > resFlat.gbfDb, `Standalone fallback: M1 GEQ cut must raise gbfDb (${resCutStandalone.gbfDb} vs ${resFlat.gbfDb})`);

	// 2. Full V2 acoustics engine
	const fullCtx = loadChunks(ACOUSTICS_CHUNKS);
	const vData = makeTestStrips();
	const v2Flat = fullCtx.computeAcoustics({
		room: fullCtx.SF.acoustics.ROOM_PRESETS.club,
		crowdPct: 30,
		micPattern: "cardioid",
		wedgeProfile: "horn15",
		mtxDelayMs: 30,
		feedbackHz: 2500,
		ringDrillActive: true,
		strips: vData.strips,
		busMasters: vData.busMasters,
		geqCuts: vData.geqZero // LR flat
	});
	assert.equal(v2Flat.ringAlert, true, `Expected ring drill to alert feedback (loopGain=${v2Flat.loopGain}, gbf=${v2Flat.gbfDb})`);

	vData.busMasters.M1.geqCuts[2500] = -12; // M1 notched, LR stays flat!
	const v2Cut = fullCtx.computeAcoustics({
		room: fullCtx.SF.acoustics.ROOM_PRESETS.club,
		crowdPct: 30,
		micPattern: "cardioid",
		wedgeProfile: "horn15",
		mtxDelayMs: 30,
		feedbackHz: 2500,
		ringDrillActive: true,
		strips: vData.strips,
		busMasters: vData.busMasters,
		geqCuts: vData.geqZero // LR STILL flat!
	});
	assert.ok(v2Cut.loopGain < v2Flat.loopGain, `V2: M1 GEQ cut must reduce loopGain (${v2Cut.loopGain} vs ${v2Flat.loopGain})`);
	assert.ok(v2Cut.gbfDb > v2Flat.gbfDb, `V2: M1 GEQ cut must raise gbfDb (${v2Cut.gbfDb} vs ${v2Flat.gbfDb})`);

	// Verify V2 superset fields
	assert.equal(v2Flat.bleedMatrix.length, 24);
	assert.equal(v2Flat.bleedMatrix[0].length, 24);
	assert.equal(v2Flat.bleedMatrix[3][3], 0);
	assert.ok(v2Flat.bleedMatrix[3][4] < 0);
	assert.ok(v2Flat.feedbackMatrix.entries.length > 0);
	assert.equal(v2Flat.perMic.length, 24);
	assert.ok(v2Flat.perListener.foh && v2Flat.perListener.wedge && v2Flat.perListener.balcony);
	assert.ok(Array.isArray(v2Flat.warnings));
	assert.ok(typeof v2Flat.stiApprox === "number" && v2Flat.stiApprox >= 0 && v2Flat.stiApprox <= 1);
	assert.ok(typeof v2Flat.rt60Bands[1000] === "number");

	// Verify SPL field grid
	const scene = fullCtx.SF.acoustics.createDefaultAcousticScene("club", vData.strips);
	assert.equal(scene.mics.length, 24);
	assert.equal(scene.speakers.length, 8);
	const grid = fullCtx.SF.acoustics.computeSplFieldGrid(scene, vData.busMasters, 24, 16);
	assert.equal(grid.grid.length, 16);
	assert.equal(grid.grid[0].length, 24);
	assert.ok(grid.maxDb > grid.minDb);
});

test("22_acousticsTransducers: QSC & JBL speakers resolve, pass bounds, and show distinct FR/directivity/sub rolloff", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const expectedSpecs = [
		{ id: "qsc_k12_2", brand: "QSC", kind: "point", maxSplDb: 132, powerW: 1000 },
		{ id: "qsc_kla12", brand: "QSC", kind: "line", maxSplDb: 131, powerW: 1000 },
		{ id: "qsc_ks118", brand: "QSC", kind: "sub", maxSplDb: 136, powerW: 1800 },
		{ id: "jbl_srx815p", brand: "JBL", kind: "point", maxSplDb: 137, powerW: 2000 },
		{ id: "jbl_vtx_a8", brand: "JBL", kind: "line", maxSplDb: 139, powerW: 1200 },
		{ id: "jbl_eon712", brand: "JBL", kind: "point", maxSplDb: 127, powerW: 1300 },
		{ id: "jbl_srx828sp", brand: "JBL", kind: "sub", maxSplDb: 141, powerW: 2000 },
		{ id: "jbl_prx912_wedge", brand: "JBL", kind: "wedge", maxSplDb: 132, powerW: 1000 }
	];

	assert.ok(Object.keys(A.SPEAKERS).length >= 18);
	assert.ok(A.SPEAKER_CATEGORIES && A.SPEAKER_CATEGORIES.qsc && A.SPEAKER_CATEGORIES.jbl && A.SPEAKER_CATEGORIES.generic);

	for (const spec of expectedSpecs) {
		const spk = A.getSpeaker(spec.id);
		assert.equal(spk.id, spec.id, `getSpeaker(${spec.id}) returned ${spk.id}`);
		assert.equal(spk.brand, spec.brand);
		assert.equal(spk.kind, spec.kind);
		assert.equal(spk.maxSplDb, spec.maxSplDb);
		assert.equal(spk.powerW, spec.powerW);
		assert.ok(spk.sensitivityDb1W1m >= 85 && spk.sensitivityDb1W1m <= 110);
		assert.ok(spk.crossoverHz > 50 && spk.crossoverHz < 5000);
		assert.ok(Array.isArray(spk.fr) && spk.fr.length >= 7);
		assert.equal(spk.directivity.hz.length, 7);
		assert.equal(spk.directivity.horizDeg.length, 7);
		assert.equal(spk.directivity.vertDeg.length, 7);
		for (let i = 0; i < 7; i++) {
			assert.ok(spk.directivity.horizDeg[i] > 0 && spk.directivity.horizDeg[i] <= 360);
			assert.ok(spk.directivity.vertDeg[i] > 0 && spk.directivity.vertDeg[i] <= 360);
		}
		const axis = A.speakerAxisResponse(spec.id, [63, 100, 1000, 4000, 8000]);
		assert.equal(axis.length, 5);
		for (let i = 0; i < axis.length; i++) {
			assert.ok(Number.isFinite(axis[i]) && axis[i] >= -50 && axis[i] <= 12);
		}
	}

	// Distinct voicing: qsc_k12_2 vs jbl_srx815p (15" low-mid & bright horn vs 12" modern HF)
	const k12Fr = A.speakerAxisResponse("qsc_k12_2", [50, 100, 1000, 4000]);
	const srxFr = A.speakerAxisResponse("jbl_srx815p", [50, 100, 1000, 4000]);
	assert.ok(srxFr[1] > k12Fr[1], `Expected JBL SRX815P 100 Hz (${srxFr[1]}) > QSC K12.2 (${k12Fr[1]})`);
	assert.ok(Math.abs(srxFr[3] - k12Fr[3]) >= 0.5, "Expected distinct 4 kHz horn voicing");

	// Vertical beamwidth: jbl_vtx_a8 (10 deg) is much narrower vertically than qsc_k12_2 (75 deg)
	const vtxVertOff = A.speakerOffAxisDb("jbl_vtx_a8", { azimuthDeg: 0, elevationDeg: 25, freqsHz: [2000, 4000] });
	const k12VertOff = A.speakerOffAxisDb("qsc_k12_2", { azimuthDeg: 0, elevationDeg: 25, freqsHz: [2000, 4000] });
	assert.ok(vtxVertOff[0] < k12VertOff[0] - 6, `Expected VTX A8 25 deg vert off-axis (${vtxVertOff[0]}) << K12.2 (${k12VertOff[0]})`);

	// QSC K12.2 DMT conical coverage: symmetric horizontal & vertical off-axis
	const k12HorizOff = A.speakerOffAxisDb("qsc_k12_2", { azimuthDeg: 35, elevationDeg: 0, freqsHz: [2000, 4000] });
	const k12VertSym = A.speakerOffAxisDb("qsc_k12_2", { azimuthDeg: 0, elevationDeg: 35, freqsHz: [2000, 4000] });
	assert.ok(Math.abs(k12HorizOff[0] - k12VertSym[0]) < 3.5);

	// Subwoofers roll off steeply above 120 Hz
	for (const subId of ["qsc_ks118", "jbl_srx828sp"]) {
		const subFr = A.speakerAxisResponse(subId, [55, 160, 500]);
		assert.ok(subFr[1] < subFr[0] - 10, `Expected ${subId} 160 Hz (${subFr[1]}) << 55 Hz (${subFr[0]})`);
		assert.ok(subFr[2] < -25, `Expected ${subId} 500 Hz (${subFr[2]}) < -25 dB`);
	}

	// splAtListener works with new speaker IDs
	const outdoor = A.ROOM_PRESETS.outdoor_festival;
	const spl = A.splAtListener({
		speaker: { speakerId: "jbl_vtx_a8", pos: { x: 0, y: 4, z: -15 }, aim: { az: 0, el: -5 }, powerW: 600 },
		listener: { x: 0, y: 1.65, z: 5 },
		room: outdoor
	});
	assert.ok(spl.totalDb > 80 && spl.totalDb < 130, `Unexpected SPL at 20m: ${spl.totalDb}`);
});

