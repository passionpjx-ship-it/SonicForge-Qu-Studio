"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks, createMemoryStorage, createStubDocument } = require("./harness");

function makeRng(seed) {
	let s = (seed >>> 0) || 1;
	return () => {
		s = (Math.imul(1664525, s) + 1013904223) >>> 0;
		return s / 4294967296;
	};
}

function loadCoachEnv(extraGlobals) {
	return loadChunks(
		["19_sfRegistry", "24_dspPrimitives", "25_sourceSynth", "33_coachCurriculum", "34_coachAudio"],
		Object.assign({ localStorage: createMemoryStorage(), document: createStubDocument() }, extraGlobals || {})
	);
}

function assertValidNonSilentPcm(res, label) {
	assert.ok(res && res.left && res.right, `${label}: missing left/right`);
	assert.ok(res.left.length > 0 && res.left.length === res.right.length, `${label}: invalid length`);
	let maxAbs = 0;
	let sumSq = 0;
	for (let i = 0; i < res.left.length; i++) {
		const lv = res.left[i];
		const rv = res.right[i];
		assert.ok(Number.isFinite(lv) && Number.isFinite(rv), `${label}: non-finite sample at ${i}`);
		const al = Math.abs(lv);
		const ar = Math.abs(rv);
		if (al > maxAbs) maxAbs = al;
		if (ar > maxAbs) maxAbs = ar;
		sumSq += lv * lv + rv * rv;
	}
	const rms = Math.sqrt(sumSq / (2 * res.left.length));
	assert.ok(maxAbs > 1e-4 && rms > 1e-4, `${label}: expected non-silent PCM (max=${maxAbs}, rms=${rms})`);
	assert.ok(maxAbs <= 1.0, `${label}: sample exceeded 1.0 ceiling (${maxAbs})`);
	return { maxAbs, rms };
}

describe("Coach Curriculum Constants & Quirk Fixes", () => {
	it("exports exact verbatim curriculum counts and fixes quirks #4 and #17", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		const cur = C.CURRICULUM;

		assert.equal(cur.ISO_BANDS.length, 10);
		assert.equal(Object.keys(cur.BAND_MIX_ADVICE).length, 10);
		assert.equal(cur.RANGE_FOCUS_PRESETS.length, 6);
		assert.equal(cur.RANGE_FOCUS_PRESETS[5][0], "weak");
		assert.ok(cur.RANGE_FOCUS_PRESETS[5][1].includes("Weak Spots"));
		assert.deepEqual(Object.keys(cur.DIFFICULTY_CONFIG).sort(), ["master", "novice", "pro"]);
		assert.equal(cur.STEM_DEFS.length, 4);
		assert.equal(cur.DYNAMICS_PROFILES.length, 5);
		assert.equal(cur.SPATIAL_OPTIONS.length, 12);
		assert.equal(cur.ARTIFACT_OPTIONS.length, 6);
		assert.equal(cur.CHROMATIC_NOTES.length, 12);
		assert.equal(Object.keys(cur.INTERVAL_COACH_CUES).length, 12);
		assert.equal(Object.keys(cur.GENRE_REF_CURVES).length, 3);
		assert.equal(cur.COACH_STRUCTURED_LESSONS.length, 6);
		const totalTargets = cur.COACH_STRUCTURED_LESSONS.reduce((n, l) => n + l.targets.length, 0);
		assert.equal(totalTargets, 17);
		assert.equal(cur.COACH_GAIN_MODES.length, 5);
		assert.equal(cur.SWEEP_MISSIONS.length, 4);
		assert.equal(cur.COACH_PITCH_LESSONS.length, 6);
		assert.equal(cur.COACH_PITCH_LESSONS[5].is_unison_lab, true);
		assert.equal(
			cur.COACH_PITCH_LESSONS.slice(0, 5).reduce((n, l) => n + l.steps.length, 0),
			14
		);

		// Quirk #17 typo fixed
		assert.ok(cur.INTERVAL_COACH_CUES[4].includes("major-triad bell"));
		assert.ok(!cur.INTERVAL_COACH_CUES[4].includes("major-triadbell"));

		// Quirk #4 dynamics tags aligned with numeric values
		const byId = Object.fromEntries(cur.DYNAMICS_PROFILES.map((p) => [p.id, p]));
		assert.equal(byId.slow_punch.tag, "35ms Atk / 4.5:1");
		assert.equal(byId.fast_pump.tag, "22ms Rel / 6.5:1");
		assert.equal(byId.over_squash.tag, "0.15ms Atk / 16:1");
	});

	it("round-trips log slider, MIDI/note, ISO band, and frequency formatting helpers", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		for (const f of [35, 125, 440, 1000, 3200, 14000]) {
			const pos = C.hzToSliderPos(f, 35, 14000);
			const back = C.sliderPosToHz(pos, 35, 14000);
			assert.ok(Math.abs(Math.log2(back / f)) < 0.015, `Round-trip failed for ${f}: ${back}`);
		}
		assert.ok(Math.abs(C.noteToFreq(9, 4) - 440) < 0.01);
		assert.equal(C.midiToNoteLabel(69), "A4");
		assert.equal(C.midiToNoteLabel(60), "C4");
		assert.equal(C.nearestIsoBandForHz(440), "500 Hz");
		assert.equal(C.formatFreq(250), "250 Hz");
		assert.equal(C.formatFreq(2000), "2 kHz");
		assert.equal(C.formatFreq(2400), "2.4 kHz");
	});

	it("fixes quirk #14 circular pitch distance and quirk #15 singular octave pluralization", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;

		const bc = C.buildNoteCoachDiagnostic(11, 0, 4); // B -> C
		assert.equal(bc.signedDiff, 1);
		assert.equal(bc.semis, 1);
		assert.equal(bc.direction, "HIGHER");
		assert.ok(bc.headline.includes("1 semitone HIGHER"), bc.headline);
		assert.ok(!bc.headline.includes("11"), bc.headline);

		const cb = C.buildNoteCoachDiagnostic(0, 11, 4); // C -> B
		assert.equal(cb.signedDiff, -1);
		assert.equal(cb.semis, 1);
		assert.equal(cb.direction, "LOWER");
		assert.ok(cb.headline.includes("1 semitone LOWER"), cb.headline);

		const eq1 = C.buildEqCoachDiagnostic(31, 63, 6);
		assert.ok(eq1.headline.includes("1.0 octave "), `Expected singular octave: ${eq1.headline}`);
		assert.ok(!eq1.headline.includes("1.0 octaves"), eq1.headline);

		const eq2 = C.buildEqCoachDiagnostic(63, 250, -6);
		assert.ok(eq2.headline.includes("2.0 octaves"), eq2.headline);
	});

	it("builds Show-Me-Why diagnostics across all 6 quiz modes", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		const cases = [
			["freq", { targetFreq: 500, targetGainDb: 6 }, 250],
			["level", { submode: "delta", targetDeltaDb: 3 }, -3],
			["level", { submode: "stem", targetStem: "snare", targetStemDir: 1 }, ["kick", -1]],
			["dynamics", { targetDynId: "fast_pump" }, "slow_punch"],
			["spatial", { targetSpatialId: "rev_hall" }, "ph_mono"],
			["artifacts", { targetArtifactId: "comb_phase" }, "hum_60"],
			["note", { targetNoteSemi: 0, targetNoteOctave: 4 }, 11]
		];
		for (const [mode, ch, guess] of cases) {
			const diag = C.buildWhyDiagnostic(mode, ch, guess);
			assert.ok(diag.headline && diag.detail, `${mode}: missing headline/detail`);
			assert.equal(diag.wasCorrect, false, `${mode}: expected wrong guess`);
			assert.ok(diag.guessLabel && diag.actualLabel, `${mode}: expected guess/actual labels`);
		}
		const eqOk = C.buildWhyDiagnostic("freq", { targetFreq: 1000, targetGainDb: -6 }, 1000);
		assert.equal(eqOk.wasCorrect, true);
		assert.equal(eqOk.guessLabel, null);
	});
});

describe("Sweep, Unison & Ring-Out Grading + Quirk #2 & #3", () => {
	it("scales sweep boost/cut with difficulty (quirk #2)", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		assert.equal(C.getSweepConfig("novice").boostDb, 10);
		assert.equal(C.getSweepConfig("novice").cutDb, -10);
		assert.equal(C.getSweepConfig("pro").boostDb, 8);
		assert.equal(C.getSweepConfig("pro").cutDb, -8);
		assert.equal(C.getSweepConfig("master").boostDb, 6);
		assert.equal(C.getSweepConfig("master").cutDb, -6);

		const round = C.createSweepRound(1, "master", makeRng(42));
		assert.equal(round.boostDb, 6);
		assert.equal(round.cutDb, -6);
		assert.equal(round.problemGainDb, 6);
	});

	it("enforces sweep & unison thresholds and duplicate-lock guard (quirk #3)", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;

		const sSurg = C.gradeSweep(1000, 1050, false);
		assert.equal(sSurg.tier, "surgical");
		assert.equal(sSurg.correct, true);
		assert.equal(sSurg.scoreDelta, 1);
		assert.equal(sSurg.xpBonus, 25);
		assert.equal(sSurg.duplicate, false);

		const sDup = C.gradeSweep(1000, 1050, true);
		assert.equal(sDup.duplicate, true);
		assert.equal(sDup.scoreDelta, 0);
		assert.equal(sDup.xpBonus, 0);

		const sClose = C.gradeSweep(1000, 1300, false);
		assert.equal(sClose.tier, "close");
		assert.equal(sClose.xpBonus, 12);

		const sMiss = C.gradeSweep(1000, 2000, false);
		assert.equal(sMiss.tier, "miss");
		assert.equal(sMiss.correct, false);
		assert.equal(sMiss.xpBonus, 2);

		assert.equal(C.getSweepHint(1000, 1040).tier, "locked");
		assert.equal(C.getSweepHint(1000, 1250).tier, "warm");
		assert.equal(C.getSweepHint(1000, 2000).tier, "cold");

		const uBeat = C.gradeUnison(440, 442.5, false);
		assert.equal(uBeat.tier, "beatless");
		assert.equal(uBeat.xpBonus, 25);
		assert.equal(C.gradeUnison(440, 442.5, true).xpBonus, 0);
		assert.equal(C.gradeUnison(440, 442.5, true).scoreDelta, 0);
		assert.equal(C.gradeUnison(440, 447, false).tier, "tight");
		assert.equal(C.gradeUnison(440, 460, false).tier, "miss");

		assert.equal(C.getUnisonHint(440, 441).tier, "glass");
		assert.equal(C.getUnisonHint(440, 448).tier, "close");
		assert.equal(C.getUnisonHint(440, 470).tier, "slide");

		const rhOk = C.gradeRingOut(2500, 2500, -9, 6.2, false);
		assert.equal(rhOk.correct, true);
		assert.equal(rhOk.tier, "surgical");
		assert.ok(rhOk.xpBonus >= 30);
		assert.equal(C.gradeRingOut(2500, 2500, -9, 6.2, true).xpBonus, 0);
		assert.equal(C.gradeRingOut(2500, 2500, 0, 5, false).correct, false);
	});
});

describe("Adaptive Weak Spots & Deterministic Quiz Generation", () => {
	it("weights Weak Spots ★ by (1 + misses) when >= 2 bands missed and falls back otherwise", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;

		const oneMiss = C.getActiveFreqPool("weak", { 250: 4 });
		assert.equal(oneMiss.weighted, false);
		assert.equal(oneMiss.bands.length, 10);

		const multiMiss = C.getActiveFreqPool("weak", { 250: 5, 4000: 1 });
		assert.equal(multiMiss.weighted, true);
		assert.equal(multiMiss.bands.length, 2);
		const b250 = multiMiss.bands.find((b) => b.freq === 250);
		const b4k = multiMiss.bands.find((b) => b.freq === 4000);
		assert.equal(b250.weight, 6);
		assert.equal(b4k.weight, 2);

		const rng = makeRng(999);
		let c250 = 0;
		for (let i = 0; i < 400; i++) {
			const q = C.nextQuizItem("freq", { difficulty: "pro", rangeFocus: "weak", missCounts: { 250: 5, 4000: 1 } }, rng);
			assert.ok(q.targetFreq === 250 || q.targetFreq === 4000);
			if (q.targetFreq === 250) c250++;
		}
		assert.ok(c250 > 240 && c250 < 360, `Expected ~300/400 weighted hits at 250 Hz, got ${c250}`);
	});

	it("generates deterministic quiz items across modes & respects novice constraints", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		const a = C.nextQuizItem("freq", { difficulty: "pro", rangeFocus: "mud" }, makeRng(7));
		const b = C.nextQuizItem("freq", { difficulty: "pro", rangeFocus: "mud" }, makeRng(7));
		assert.deepEqual(a, b);
		assert.ok([125, 250, 500].includes(a.targetFreq));

		const novNote = C.nextQuizItem("note", { difficulty: "novice" }, makeRng(12));
		assert.equal(novNote.naturalsOnly, true);
		assert.equal(novNote.targetNoteOctave, 4);
		assert.ok([0, 2, 4, 5, 7, 9, 11].includes(novNote.targetNoteSemi));

		const spPan = C.nextQuizItem("spatial", { spatialFocus: "pan" }, makeRng(5));
		assert.equal(spPan.option.cat, "pan");

		const stem = C.nextQuizItem("level", { levelSubmode: "stem", difficulty: "master" }, makeRng(3));
		assert.equal(stem.submode, "stem");
		assert.equal(stem.stemDeltaDb, 2.0);
	});
});

describe("Coach Audio Renderer & DSP Quirk Fixes (#1, #5–#13, #16, #20)", () => {
	it("produces distinct Warm Pad vs Keys note timbres (quirk #1)", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		const pad = C.renderDrill({ mode: "note", freqHz: 220, timbre: "synth" }, { sampleRate: 22050, durationSec: 0.6, seed: 101 });
		const keys = C.renderDrill({ mode: "note", freqHz: 220, timbre: "keys" }, { sampleRate: 22050, durationSec: 0.6, seed: 101 });
		assertValidNonSilentPcm(pad, "warm_pad");
		assertValidNonSilentPcm(keys, "keys");
		let diffSum = 0;
		for (let i = 0; i < pad.left.length; i++) diffSum += Math.abs(pad.left[i] - keys.left[i]);
		assert.ok(diffSum / pad.left.length > 0.01, "Warm Pad must be genuinely distinct from Keys");
	});

	it("renders valid non-silent PCM across all drill modes and verifies dynamic GR, artifacts, HPF & symmetric spatial bypass", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		const sr = 22050;
		const dur = 0.8;

		// Lesson peaking + HPF (quirk #13: HPF solo isolates sub rumble removed)
		const lesPk = C.renderDrill({ mode: "lesson", target: { freq: 500, q: 2.2, mode: "peaking" }, gainDb: 12 }, { sampleRate: sr, durationSec: dur, seed: 101 });
		const lesHpf = C.renderDrill({ mode: "lesson", target: { freq: 42, q: 0.71, mode: "highpass" }, gainDb: 12 }, { sampleRate: sr, durationSec: dur, seed: 101 });
		const lesHpfLowGain = C.renderDrill({ mode: "lesson", target: { freq: 42, q: 0.71, mode: "highpass" }, gainDb: -6 }, { sampleRate: sr, durationSec: dur, seed: 101 });
		const lesHpfSolo = C.renderDrill({ mode: "lesson", target: { freq: 42, q: 0.71, mode: "highpass" }, solo: true }, { sampleRate: sr, durationSec: dur, seed: 101 });
		assertValidNonSilentPcm(lesPk, "lesson_peaking");
		assertValidNonSilentPcm(lesHpf, "lesson_hpf");
		assertValidNonSilentPcm(lesHpfSolo, "lesson_hpf_solo");
		assert.equal(lesHpf.rmsDb, lesHpfLowGain.rmsDb, "HPF should ignore peaking gainDb");

		// Sweep boost (soft-clip safety) / cut / problem_only
		for (const stage of ["boost", "cut", "problem_only"]) {
			const sw = C.renderDrill({ mode: "sweep", difficulty: "novice", problemHz: 400, userHz: 400, stage }, { sampleRate: sr, durationSec: dur, seed: 101 });
			assertValidNonSilentPcm(sw, `sweep_${stage}`);
			if (stage === "boost") assert.ok(sw.peakDb <= -2.0, `Expected soft-clip ceiling <= 0.78 (~-2.16 dBFS), got ${sw.peakDb}`);
		}

		// Pitch styles
		for (const style of ["melodic", "harmonic", "target_only", "unison"]) {
			const p = C.renderDrill({ mode: "pitch", rootHz: 220, targetHz: 330, userHz: 325, timbre: "synth", style }, { sampleRate: sr, durationSec: dur, seed: 101 });
			assertValidNonSilentPcm(p, `pitch_${style}`);
		}

		// Freq & Level (delta + separable stem quirk #16)
		assertValidNonSilentPcm(C.renderDrill({ mode: "freq", targetFreq: 2000, gainDb: 6, q: 2.87 }, { sampleRate: sr, durationSec: dur, seed: 101 }), "freq");
		assertValidNonSilentPcm(C.renderDrill({ mode: "level", submode: "delta", targetDeltaDb: -3 }, { sampleRate: sr, durationSec: dur, seed: 101 }), "level_delta");
		const stemMix = C.renderDrill({ mode: "level", submode: "stem", targetStem: "kick", targetStemDir: 1, stemDeltaDb: 5 }, { sampleRate: sr, durationSec: dur, seed: 101 });
		assertValidNonSilentPcm(stemMix, "level_stem");

		// Dynamics: dynamic bouncing grEnvelope (quirk #10)
		const dyn = C.renderDrill({ mode: "dynamics", targetDynId: "over_squash" }, { sampleRate: sr, durationSec: 1.2, seed: 101 });
		assertValidNonSilentPcm(dyn, "dynamics");
		assert.ok(dyn.grEnvelope && dyn.grEnvelope.length === dyn.left.length);
		let grMin = Infinity;
		let grMax = 0;
		for (let i = 0; i < dyn.grEnvelope.length; i++) {
			const v = dyn.grEnvelope[i];
			if (v < grMin) grMin = v;
			if (v > grMax) grMax = v;
		}
		assert.ok(grMax > 1.0 && grMax - grMin > 0.5, `Expected dynamic GR bounce, got min=${grMin}, max=${grMax}`);

		// Spatial: symmetric bypass (quirk #20) + Schroeder hall + clean ph_wide
		const spPanByp = C.renderDrill({ mode: "spatial", targetSpatialId: "pan_l100", bypassed: true }, { sampleRate: sr, durationSec: dur, seed: 101 });
		const spHallByp = C.renderDrill({ mode: "spatial", targetSpatialId: "rev_hall", bypassed: true }, { sampleRate: sr, durationSec: dur, seed: 101 });
		assert.deepEqual(Array.from(spPanByp.left.subarray(0, 64)), Array.from(spHallByp.left.subarray(0, 64)));
		assert.deepEqual(Array.from(spPanByp.right.subarray(0, 64)), Array.from(spHallByp.right.subarray(0, 64)));
		assertValidNonSilentPcm(C.renderDrill({ mode: "spatial", targetSpatialId: "rev_hall" }, { sampleRate: sr, durationSec: dur, seed: 101 }), "rev_hall");
		assertValidNonSilentPcm(C.renderDrill({ mode: "spatial", targetSpatialId: "ph_wide" }, { sampleRate: sr, durationSec: dur, seed: 101 }), "ph_wide");

		// Artifacts: all 6 SNR-scaled (quirk #5) + edit_click RMS match (quirk #6)
		const baseMix = C.renderDrill({ mode: "spatial", targetSpatialId: "ph_mono", bypassed: true }, { sampleRate: sr, durationSec: 1.0, seed: 101 });
		for (const opt of C.CURRICULUM.ARTIFACT_OPTIONS) {
			const mild = C.renderDrill({ mode: "artifacts", targetArtifactId: opt.id, snrDb: -32 }, { sampleRate: sr, durationSec: 1.0, seed: 101 });
			const harsh = C.renderDrill({ mode: "artifacts", targetArtifactId: opt.id, snrDb: -16 }, { sampleRate: sr, durationSec: 1.0, seed: 101 });
			assertValidNonSilentPcm(mild, `art_${opt.id}_mild`);
			assertValidNonSilentPcm(harsh, `art_${opt.id}_harsh`);
			let delta = 0;
			for (let i = 0; i < mild.left.length; i++) delta += Math.abs(mild.left[i] - harsh.left[i]);
			assert.ok(delta > 1e-3, `Artifact ${opt.id} ignored snrDb!`);
			if (opt.id === "edit_click") {
				assert.ok(Math.abs(mild.rmsDb - baseMix.rmsDb) < 0.8, `edit_click RMS mismatch: ${mild.rmsDb} vs ${baseMix.rmsDb}`);
			}
		}

		// RefMatch: selectable activeRefIdx (quirk #12) + 0.18 RMS level match
		const refA = { name: "A", sampleRate: sr, left: new Float32Array(sr).fill(0.1), right: new Float32Array(sr).fill(0.1) };
		const refB = { name: "B", sampleRate: sr, left: Float32Array.from({ length: sr }, (_, i) => 0.25 * Math.sin(2 * Math.PI * 1000 * i / sr)), right: Float32Array.from({ length: sr }, (_, i) => 0.25 * Math.sin(2 * Math.PI * 1000 * i / sr)) };
		const rmA = C.renderDrill({ mode: "refmatch", showRef: true, refClips: [refA, refB], activeRefIdx: 0, levelMatch: true }, { sampleRate: sr, durationSec: 0.6, seed: 101 });
		const rmB = C.renderDrill({ mode: "refmatch", showRef: true, refClips: [refA, refB], activeRefIdx: 1, levelMatch: true }, { sampleRate: sr, durationSec: 0.6, seed: 101 });
		assertValidNonSilentPcm(rmA, "refmatch_A");
		assertValidNonSilentPcm(rmB, "refmatch_B");
		assert.notEqual(rmA.left[10], rmB.left[10], "RefMatch must audition activeRefIdx");
		assert.ok(Math.abs(Math.pow(10, rmB.rmsDb / 20) - 0.18) < 0.02, `Expected ~0.18 RMS matched, got ${rmB.rmsDb} dBFS`);

		// Real FFT 48-log-bin mapping (deterministic, zero jitter)
		const fakeFft = new Float32Array(1025).fill(-80);
		fakeFft[23] = -6;
		const b1 = Array.from(C.buildSpectrum48FromFft(fakeFft, 44100));
		const b2 = Array.from(C.buildSpectrum48FromFft(fakeFft, 44100));
		assert.equal(b1.length, 48);
		assert.deepEqual(b1, b2);
		assert.ok(b1.some((v) => v > -10));
	});
});

describe("RefMatch Critique, Progression, SM-2 & Persistence", () => {
	it("enforces exact RefMatch critique thresholds and 4-note cap", () => {
		const ctx = loadCoachEnv();
		const C = ctx.SF.coach;
		const target = Object.assign({ name: "Rock" }, C.CURRICULUM.GENRE_REF_CURVES["Rock / Full Band"]);
		const flatBands = { 31: 0, 63: 0, 125: 0, 250: 0, 500: 0, 1000: 0, 2000: 0, 4000: 0, 8000: 0, 16000: 0 };
		const wip = {
			bands: Object.assign({}, flatBands, { 31: 2.0, 250: 4.0, 1000: -2.5, 8000: 5.0 }),
			crest_db: 7.0, // delta -3.5 < -2.2
			width_pct: 25.0,
			corr: 0.1 // < 0.25 -> phase warning overrides width
		};
		const crit = C.buildRefCritique(wip, target);
		assert.equal(crit.phaseWarning, true);
		assert.equal(crit.notes.length, 4, "Should cap critique notes at 4");
		assert.equal(crit.notes.filter((n) => n.kind === "eq").length, 3);
		assert.ok(crit.notes.some((n) => n.kind === "dynamics" || n.kind === "phase"));

		const avg = C.averageRefProfiles([
			{ name: "R1", bands: Object.assign({}, flatBands, { 63: 2 }), crest_db: 8, width_pct: 40, corr: 0.8 },
			{ name: "R2", bands: Object.assign({}, flatBands, { 63: 6 }), crest_db: 12, width_pct: 60, corr: 0.6 }
		]);
		assert.equal(avg.bands[63], 4);
		assert.equal(avg.crest_db, 10);
		assert.equal(avg.width_pct, 50);
		assert.equal(avg.corr, 0.7);
	});

	it("tracks XP, level, streak, mastery, missCounts, SM-2 SRS, emits coach_result, and persists via REST + localStorage", async () => {
		const calls = [];
		const storage = createMemoryStorage();
		const mockFetch = async (url, init) => {
			calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
			return {
				ok: true,
				status: 200,
				text: async () => JSON.stringify({ ok: true, profile: null, session: { id: "cs_1" } })
			};
		};
		const ctx = loadCoachEnv({ localStorage: storage, fetch: mockFetch });
		const C = ctx.SF.coach;
		const emitted = [];
		ctx.SF.bus.on("coach_result", (p) => emitted.push(p));

		let p = C.defaultProfile();
		const t0 = 1_700_000_000_000;
		p = C.recordAttempt(p, { mode: "sweep", skillKey: "sweep:mud", correct: true, xpBonus: 25, detail: { octErr: 0.1 }, nowMs: t0 });
		p = C.recordAttempt(p, { mode: "freq", skillKey: "freq:250", correct: false, bandFreq: 250, detail: { targetFreq: 250 }, nowMs: t0 + 1000 });
		p = C.recordAttempt(p, { mode: "freq", skillKey: "freq:250", correct: true, xpBonus: 80, detail: { targetFreq: 250 }, nowMs: t0 + 2000 });

		assert.equal(p.xp, 107);
		assert.equal(p.level, 2);
		assert.equal(p.streak, 1);
		assert.equal(p.bestStreak, 1);
		assert.equal(p.total, 3);
		assert.equal(p.correct, 2);
		assert.equal(p.mastery["freq:250"], 50);
		assert.equal(p.missCounts["250"], 1);
		assert.ok(p.srs["sweep:mud"].reps === 1 && p.srs["sweep:mud"].intervalDays === 1);
		assert.equal(emitted.length, 3);
		assert.equal(emitted[0].mode, "sweep");
		assert.equal(emitted[0].octErr, 0.1);

		const dueNow = C.getDueSkills(p, t0 + 86400000 * 2);
		assert.ok(dueNow.length >= 2);

		const saved = await C.saveProfile(p);
		assert.equal(saved.synced, true);
		assert.ok(storage.getItem(C.PROFILE_STORAGE_KEY), "localStorage fallback must be written");
		assert.ok(calls.some((c) => c.method === "PUT" && c.url.endsWith("/api/coaching/profile")));

		await C.logSession({ mode: "sweep", correct: true, xp: p.xp });
		assert.ok(calls.some((c) => c.method === "POST" && c.url.endsWith("/api/coaching/sessions")));
	});

	it("registers tab `coach` cleanly in SF registry without globalThis icon lookup", () => {
		const ctx = loadChunks(["19_sfRegistry", "33_coachCurriculum", "34_coachAudio", "35_CoachPanel"], {
			localStorage: createMemoryStorage(),
			document: createStubDocument()
		});
		const tab = ctx.SF.getTabs().find((t) => t.id === "coach");
		assert.ok(tab, "coach tab must be registered");
		assert.equal(tab.testId, "tab-coach");
		assert.equal(tab.order, 70);
		assert.equal(tab.icon, "coach");
		assert.equal(typeof tab.Component, "function");
	});
});
