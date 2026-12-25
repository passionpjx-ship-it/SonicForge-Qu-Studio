// tests/js/test_acoustics_feedback_physics.js
// Physics verification suite for real-world preamp gain sensitivity, 20 dB pad,
// 6-wall first-order image-source reflections, diffuse reverberant field (REE 1/Q_mic),
// room eigenmode boost, NOM penalty, and Yamaha Sound Reinforcement Handbook PAG/NAG.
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

function makeZeroGeq() {
	const freqs = [
		31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
		800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000
	];
	const geq = {};
	for (const f of freqs) geq[f] = 0;
	return geq;
}

function makeRig(overrides) {
	const o = overrides || {};
	const strips = Array.from({ length: 24 }, (_, i) => ({
		id: i,
		name: i === 3 ? "Lead Vox" : `CH ${i + 1}`,
		fader: -60,
		lrAssign: true,
		mute: false,
		gain: 28,
		pad: false,
		sends: { M1: -60, M2: -60, MTX1: -60 },
		mixAssigns: { M1: true, M2: true, MTX1: true },
		mixPrePost: { M1: true, M2: true, MTX1: false },
		hpf: false,
		hpfHz: 100,
		peqEnabled: false,
		peqBands: []
	}));
	strips[3].fader = o.fader != null ? o.fader : 0;
	strips[3].gain = o.gain != null ? o.gain : 28;
	strips[3].pad = Boolean(o.pad);
	strips[3].sends.M1 = o.sendM1 != null ? o.sendM1 : -10;
	if (o.hpf) {
		strips[3].hpf = true;
		strips[3].hpfHz = o.hpfHz || 100;
	}
	const geqZero = makeZeroGeq();
	const busMasters = {
		LR: { fader: o.lrFader != null ? o.lrFader : 0, mute: Boolean(o.lrMute), geqCuts: { ...geqZero } },
		M1: { fader: o.m1Fader != null ? o.m1Fader : 0, mute: Boolean(o.m1Mute), geqCuts: { ...geqZero } },
		M2: { fader: -60, mute: true, geqCuts: { ...geqZero } },
		MTX1: { fader: -60, mute: true, geqCuts: { ...geqZero } }
	};
	return { strips, busMasters };
}

test("23_acousticsField: exported physics helpers (Q_mic, sensitivity, preamp loop, reflections, modes)", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	// Random-Energy Efficiency Q_mic
	assert.equal(A.getMicDirectivityQ({ pattern: "omni" }), 1.0);
	assert.equal(A.getMicDirectivityQ({ pattern: "cardioid" }), 3.0);
	assert.equal(A.getMicDirectivityQ({ pattern: "supercardioid" }), 3.7);
	assert.equal(A.getMicDirectivityQ({ pattern: "hypercardioid" }), 4.0);
	assert.equal(A.getMicDirectivityQ({ pattern: "figure8" }), 3.0);

	// Sensitivity offsets & dBV/Pa
	assert.equal(A.computeMicSensitivityOffsetDb(A.MICS.sm58), 0);
	assert.equal(A.computeMicSensitivityDbvPa(A.MICS.sm58), -54.7);
	assert.ok(A.computeMicSensitivityOffsetDb(A.MICS.c414_cardioid) > 7.0);
	assert.equal(A.computeMicSensitivityOffsetDb(A.MICS.u87_cardioid), 8.0);
	assert.ok(A.computeMicSensitivityOffsetDb(A.MICS.sm7b) < -1.0);
	assert.ok(A.computeMicSensitivityOffsetDb(A.MICS.beta52a) < -3.0);

	// Preamp loop dB
	assert.equal(A.computeStripPreampLoopDb({ gain: 28, pad: false }, A.MICS.sm58), 0);
	assert.equal(A.computeStripPreampLoopDb({ gain: 40, pad: false }, A.MICS.sm58), 12);
	assert.equal(A.computeStripPreampLoopDb({ gain: 48, pad: true }, A.MICS.sm58), 0);

	// Reflections outdoor vs indoor
	const club = A.createDefaultAcousticScene("club");
	const outdoor = A.createDefaultAcousticScene("outdoor_festival");
	const clubRoom = A.computeRoom(club.room);
	const outRoom = A.computeRoom(outdoor.room);
	const freqs = A.GEQ_BANDS;
	const airOut = freqs.map((f) => A.airAbsDbPerM(f, outRoom.room.tempC, outRoom.room.humidityPct));
	const airClub = freqs.map((f) => A.airAbsDbPerM(f, clubRoom.room.tempC, clubRoom.room.humidityPct));
	const spkAxis = A.speakerAxisResponse("wedge_horn15", freqs);

	const rOut = A.computeFirstOrderWallReflections(outdoor.speakers[4], outdoor.mics[3], outRoom, freqs, airOut, spkAxis);
	assert.equal(rOut.dominantWall, null);
	assert.equal(rOut.meanDelayMs, 0);
	assert.equal(rOut.energyByFreq.reduce((a, b) => a + b, 0), 0);

	const rClub = A.computeFirstOrderWallReflections(club.speakers[4], club.mics[3], clubRoom, freqs, airClub, spkAxis);
	assert.ok(rClub.dominantWall !== null);
	assert.ok(rClub.meanDelayMs > 0);
	assert.ok(rClub.energyByFreq.reduce((a, b) => a + b, 0) > 0);

	// Modal boost outdoor vs live room
	assert.equal(A.computeRoomModalBoostDb(outRoom, 100), 0);
	assert.ok(clubRoom.modes.length > 0);
	const firstAxial = clubRoom.modes.find((m) => m.type === "axial");
	assert.ok(firstAxial);
	assert.ok(A.computeRoomModalBoostDb(clubRoom, firstAxial.hz) > 0.2);
});

test("Invariant 1: raising strip.gain (+12/+20 dB) monotonically raises loopGain, drops gbfDb by matching dB, and trips ringAlert without ring drill", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const rBase = makeRig({ gain: 28, fader: 0, sendM1: -10 });
	const r6 = makeRig({ gain: 34, fader: 0, sendM1: -10 });
	const r12 = makeRig({ gain: 40, fader: 0, sendM1: -10 });
	const r20 = makeRig({ gain: 48, fader: 0, sendM1: -10 });
	const scene = A.createDefaultAcousticScene("club", rBase.strips);

	const m0 = A.computeAcousticsV2({ scene, strips: rBase.strips, busMasters: rBase.busMasters, ringDrillActive: false });
	const m6 = A.computeAcousticsV2({ scene, strips: r6.strips, busMasters: r6.busMasters, ringDrillActive: false });
	const m12 = A.computeAcousticsV2({ scene, strips: r12.strips, busMasters: r12.busMasters, ringDrillActive: false });
	const m20 = A.computeAcousticsV2({ scene, strips: r20.strips, busMasters: r20.busMasters, ringDrillActive: false });

	// Nominal club sits safely around +6..+14 dB GBF
	assert.ok(m0.gbfDb >= 6 && m0.gbfDb <= 14, `Expected nominal club GBF in [6, 14], got ${m0.gbfDb}`);
	assert.equal(m0.ringAlert, false);

	assert.ok(m6.loopGain > m0.loopGain);
	assert.ok(m12.loopGain > m6.loopGain);
	assert.ok(m20.loopGain >= m12.loopGain); // legacy computeAcousticsV2 caps loopGain at 1.45
	assert.ok(m12.feedbackMatrix.worstLoopDb > m0.feedbackMatrix.worstLoopDb);
	assert.ok(m20.feedbackMatrix.worstLoopDb > m12.feedbackMatrix.worstLoopDb);
	assert.ok(Math.abs((m0.gbfDb - m12.gbfDb) - 12.0) <= 0.2, `Expected +12 dB gain to drop GBF by ~12 dB (${m0.gbfDb} -> ${m12.gbfDb})`);
	assert.ok(Math.abs((m0.gbfDb - m20.gbfDb) - 20.0) <= 0.2, `Expected +20 dB gain to drop GBF by ~20 dB (${m0.gbfDb} -> ${m20.gbfDb})`);
	assert.equal(m20.ringAlert, true, `Expected gain=48 (+20 dB) to trip ringAlert without drill (gbf=${m20.gbfDb})`);

	// Standalone 04_acoustics.js fallback also reflects preamp gain
	const standaloneCtx = loadChunks(["04_acoustics.js"]);
	const s0 = standaloneCtx.computeAcoustics({ strips: rBase.strips, busMasters: rBase.busMasters, ringDrillActive: false });
	const s20 = standaloneCtx.computeAcoustics({ strips: r20.strips, busMasters: r20.busMasters, ringDrillActive: false });
	assert.ok(s20.loopGain > s0.loopGain, "Standalone fallback must raise loopGain when strip.gain increases");
	assert.ok(s20.gbfDb < s0.gbfDb);
});

test("Invariant 2: engaging strip.pad = true raises gbfDb by ~20 dB and clears feedback", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const rHot = makeRig({ gain: 44, pad: false, fader: 0, sendM1: -10 });
	const rPad = makeRig({ gain: 44, pad: true, fader: 0, sendM1: -10 });
	const scene = A.createDefaultAcousticScene("club", rHot.strips);

	const mHot = A.computeAcousticsV2({ scene, strips: rHot.strips, busMasters: rHot.busMasters, ringDrillActive: false });
	const mPad = A.computeAcousticsV2({ scene, strips: rPad.strips, busMasters: rPad.busMasters, ringDrillActive: false });

	assert.equal(mHot.ringAlert, true, `Expected unpadded hot rig to feed back (gbf=${mHot.gbfDb})`);
	assert.equal(mPad.ringAlert, false, `Expected -20 dB pad to clear feedback (gbf=${mPad.gbfDb})`);
	assert.ok(Math.abs((mPad.gbfDb - mHot.gbfDb) - 20.0) <= 0.2, `Expected pad to raise GBF by ~20 dB (${mHot.gbfDb} -> ${mPad.gbfDb})`);

	// Standalone 04_acoustics.js fallback honors pad
	const standaloneCtx = loadChunks(["04_acoustics.js"]);
	const sHot = standaloneCtx.computeAcoustics({ strips: rHot.strips, busMasters: rHot.busMasters, ringDrillActive: false });
	const sPad = standaloneCtx.computeAcoustics({ strips: rPad.strips, busMasters: rPad.busMasters, ringDrillActive: false });
	assert.ok(sPad.loopGain < sHot.loopGain);
	assert.ok(sPad.gbfDb > sHot.gbfDb);
});

test("Invariant 3: reflective walls vs heavy absorption raise wallReflectionSharePct and drop gbfDb for cardioid mic aimed away from FOH", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const rig = makeRig({ gain: 28, fader: 0, sendM1: -60, m1Mute: true, lrFader: 0, hpf: true, hpfHz: 100 });
	const reflRoom = {
		...A.ROOM_PRESETS.club,
		audiencePct: 0,
		surfaces: {
			floor: "concrete_bare",
			ceiling: "concrete_bare",
			front: "concrete_bare",
			back: "glass_window",
			left: "concrete_bare",
			right: "glass_window"
		}
	};
	const deadRoom = {
		...A.ROOM_PRESETS.club,
		audiencePct: 0,
		surfaces: {
			floor: "carpet_thick_pad",
			ceiling: "acoustic_panel_100mm",
			front: "curtain_heavy_velour",
			back: "acoustic_panel_100mm",
			left: "curtain_heavy_velour",
			right: "acoustic_panel_100mm"
		}
	};
	const scRefl = A.createDefaultAcousticScene(reflRoom, rig.strips);
	const scDead = A.createDefaultAcousticScene(deadRoom, rig.strips);
	// Cardioid vocal mic aimed upstage (az=180) away from FOH arrays
	assert.equal(scRefl.mics[3].micId, "sm58");
	assert.equal(scRefl.mics[3].aim.az, 180);

	const mRefl = A.computeAcousticsV2({ scene: scRefl, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });
	const mDead = A.computeAcousticsV2({ scene: scDead, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });

	assert.ok(
		mRefl.wallReflectionSharePct > mDead.wallReflectionSharePct + 5,
		`Expected reflective walls (${mRefl.wallReflectionSharePct}%) >> absorbed (${mDead.wallReflectionSharePct}%)`
	);
	assert.ok(
		mRefl.gbfDb < mDead.gbfDb - 5,
		`Expected reflective walls GBF (${mRefl.gbfDb}) << absorbed GBF (${mDead.gbfDb})`
	);
});

test("Invariant 4: NOM doubling (1 -> 2 -> 4 identical open mics on same bus) lowers gbfDb by ~3 dB per doubling", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	function runWithOpenCount(nOpen) {
		const rig = makeRig({ lrMute: true, m1Fader: 0, sendM1: -60 });
		const scene = A.createDefaultAcousticScene("club", rig.strips);
		// Make strips 3..6 identical SM58s at the same monitor send level so NOM scales cleanly 1 -> 2 -> 4
		for (let idx = 3; idx < 7; idx++) {
			scene.mics[idx] = { ...scene.mics[idx], micId: "sm58" };
			if (idx - 3 < nOpen) {
				rig.strips[idx].gain = 28;
				rig.strips[idx].pad = false;
				rig.strips[idx].mute = false;
				rig.strips[idx].sends.M1 = 0;
				rig.strips[idx].mixAssigns.M1 = true;
				rig.strips[idx].mixPrePost.M1 = true;
			}
		}
		return A.computeAcousticsV2({ scene, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });
	}

	const m1 = runWithOpenCount(1);
	const m2 = runWithOpenCount(2);
	const m4 = runWithOpenCount(4);

	assert.equal(m1.nom, 1);
	assert.equal(m2.nom, 2);
	assert.equal(m4.nom, 4);
	assert.ok(Math.abs((m1.gbfDb - m2.gbfDb) - 3.0) <= 0.3, `Expected 1->2 NOM drop ~3 dB, got ${m1.gbfDb} -> ${m2.gbfDb}`);
	assert.ok(Math.abs((m2.gbfDb - m4.gbfDb) - 3.0) <= 0.3, `Expected 2->4 NOM drop ~3 dB, got ${m2.gbfDb} -> ${m4.gbfDb}`);
});

test("Invariant 5: high-sensitivity condensers (C414/U87) feed back at lower preamp gain than dynamics (SM7B/SM58)", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	function findFeedbackGainDb(micId, hpf, lrMute) {
		const rig = makeRig({ fader: 0, sendM1: -10, lrFader: 0, lrMute, hpf, hpfHz: 100 });
		const scene = A.createDefaultAcousticScene("club", rig.strips);
		scene.mics[3] = { ...scene.mics[3], micId };
		let lo = 10;
		let hi = 65;
		for (let iter = 0; iter < 12; iter++) {
			const mid = (lo + hi) * 0.5;
			rig.strips[3].gain = mid;
			const res = A.computeAcousticsV2({ scene, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });
			if (res.ringAlert) hi = mid;
			else lo = mid;
		}
		return Number(hi.toFixed(2));
	}

	// Full PA (no HPF): condensers feed back >> 10 dB earlier than dynamics
	const gC414Raw = findFeedbackGainDb("c414_cardioid", false, false);
	const gU87Raw = findFeedbackGainDb("u87_cardioid", false, false);
	const gSm58Raw = findFeedbackGainDb("sm58", false, false);
	const gSm7bRaw = findFeedbackGainDb("sm7b", false, false);
	assert.ok(gC414Raw < gSm58Raw - 8, `Expected C414 (${gC414Raw}) << SM58 (${gSm58Raw})`);
	assert.ok(gU87Raw < gSm58Raw - 8, `Expected U87 (${gU87Raw}) << SM58 (${gSm58Raw})`);
	assert.ok(gC414Raw < gSm7bRaw - 8, `Expected C414 (${gC414Raw}) << SM7B (${gSm7bRaw})`);
	assert.ok(gU87Raw < gSm7bRaw - 8, `Expected U87 (${gU87Raw}) << SM7B (${gSm7bRaw})`);

	// Vocal wedge with 100 Hz HPF: condensers < SM58 < SM7B (no sub-bass FR skew)
	const gC414 = findFeedbackGainDb("c414_cardioid", true, true);
	const gU87 = findFeedbackGainDb("u87_cardioid", true, true);
	const gSm58 = findFeedbackGainDb("sm58", true, true);
	const gSm7b = findFeedbackGainDb("sm7b", true, true);
	assert.ok(gC414 < gSm58, `Expected C414 (${gC414} dB) < SM58 (${gSm58} dB)`);
	assert.ok(gU87 < gSm58, `Expected U87 (${gU87} dB) < SM58 (${gSm58} dB)`);
	assert.ok(gSm58 < gSm7b, `Expected SM58 (${gSm58} dB) < SM7B (${gSm7b} dB)`);
});

test("Invariant 6: outdoor_festival yields wallReflectionSharePct === 0 and higher GBF than indoor concrete room", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const rig = makeRig({ gain: 34, fader: 0, sendM1: -10 });
	const concreteRoom = {
		...A.ROOM_PRESETS.club,
		audiencePct: 0,
		surfaces: {
			floor: "concrete_terrazzo",
			ceiling: "concrete_terrazzo",
			front: "concrete_terrazzo",
			back: "concrete_terrazzo",
			left: "concrete_terrazzo",
			right: "concrete_terrazzo"
		}
	};
	const scOut = A.createDefaultAcousticScene("outdoor_festival", rig.strips);
	const scConc = A.createDefaultAcousticScene(concreteRoom, rig.strips);

	const mOut = A.computeAcousticsV2({ scene: scOut, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });
	const mConc = A.computeAcousticsV2({ scene: scConc, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });

	assert.equal(mOut.wallReflectionSharePct, 0);
	assert.equal(mOut.feedbackMatrix.wallReflectionSharePct, 0);
	assert.equal(mOut.feedbackMatrix.topModes[0].dominantWall, null);
	assert.equal(mOut.feedbackMatrix.topModes[0].dominantPath, "direct");
	assert.ok(mOut.gbfDb > mConc.gbfDb + 10, `Expected outdoor GBF (${mOut.gbfDb}) >> indoor concrete GBF (${mConc.gbfDb})`);
});

test("Invariant 7: PAG/NAG diagnostics, nom, topModes, and perMic[i].gbfDb are populated and finite", () => {
	const ctx = loadChunks(ACOUSTICS_CHUNKS);
	const A = ctx.SF.acoustics;

	const rig = makeRig({ gain: 28, fader: 0, sendM1: -10 });
	const scene = A.createDefaultAcousticScene("club", rig.strips);
	const m = A.computeAcousticsV2({ scene, strips: rig.strips, busMasters: rig.busMasters, ringDrillActive: false });

	assert.ok(Number.isFinite(m.pagDb));
	assert.ok(Number.isFinite(m.nagDb) && m.nagDb > 0);
	assert.ok(Number.isFinite(m.pagMinusNagDb));
	assert.ok(Math.abs(m.pagMinusNagDb - (m.pagDb - m.nagDb)) < 0.2);
	assert.equal(m.eadM, 1.2);
	assert.ok(Number.isFinite(m.nom) && m.nom >= 1);
	assert.ok(Number.isFinite(m.wallReflectionSharePct) && m.wallReflectionSharePct >= 0 && m.wallReflectionSharePct <= 100);

	assert.ok(Array.isArray(m.topModes) && m.topModes.length > 0 && m.topModes.length <= 3);
	assert.deepEqual(m.topModes, m.feedbackMatrix.topModes);
	for (const mode of m.topModes) {
		assert.equal(typeof mode.speakerId, "string");
		assert.equal(typeof mode.bus, "string");
		assert.equal(typeof mode.micId, "string");
		assert.ok(Number.isFinite(mode.stripId));
		assert.ok(Number.isFinite(mode.peakHz));
		assert.ok(Number.isFinite(mode.peakGainDb));
		assert.ok(Number.isFinite(mode.loopGain));
		assert.ok(["direct", "wall_reflection", "reverb_field"].includes(mode.dominantPath));
		assert.ok(Number.isFinite(mode.wallReflectionSharePct));
		assert.ok(Number.isFinite(mode.roundTripDelayMs) && mode.roundTripDelayMs >= 0);
	}

	assert.equal(m.perMic.length, 24);
	for (let i = 0; i < 24; i++) {
		const pm = m.perMic[i];
		assert.ok(Number.isFinite(pm.gbfDb) && pm.gbfDb >= -18 && pm.gbfDb <= 48);
		assert.ok(Number.isFinite(pm.sensitivityDbvPa));
		assert.ok(Number.isFinite(pm.directivityQ) && pm.directivityQ >= 1);
		assert.ok(Number.isFinite(pm.wallReflectionSharePct) && pm.wallReflectionSharePct >= 0 && pm.wallReflectionSharePct <= 100);
	}
	// Active strip 3 has lower GBF than inactive strip 10 (default 48 dB)
	assert.ok(m.perMic[3].gbfDb < m.perMic[10].gbfDb);
	assert.equal(m.perMic[10].gbfDb, 48);
	assert.equal(m.perMic[3].gbfDb, m.gbfDb);
});
