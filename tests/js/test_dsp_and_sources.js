// tests/js/test_dsp_and_sources.js
// Comprehensive zero-dep node:test suite for 24_dspPrimitives.js, 25_sourceSynth.js,
// and 05_webAudioEngine.js (loaded with acoustics + protocol/state chunks inside node:vm).
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks } = require("./harness");

const CHUNKS = [
	"01_quProtocol.js",
	"02_mixerState.js",
	"19_sfRegistry.js",
	"04_acoustics.js",
	"20_acousticsMaterials.js",
	"21_acousticsRoom.js",
	"22_acousticsTransducers.js",
	"23_acousticsField.js",
	"24_dspPrimitives.js",
	"25_sourceSynth.js",
	"05_webAudioEngine.js"
];

function loadStack(globals) {
	return loadChunks(CHUNKS, { require_client: () => ({}), ...(globals || {}) });
}

function makeSine(freqHz, sr, durationSec, amp = 1.0, phase = 0) {
	const n = Math.round(sr * durationSec);
	const out = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		out[i] = amp * Math.sin((2 * Math.PI * freqHz * i) / sr + phase);
	}
	return out;
}

function diffRms(aL, aR, bL, bR) {
	let sum = 0;
	const n = aL.length;
	for (let i = 0; i < n; i++) {
		const dl = aL[i] - bL[i];
		const dr = aR[i] - bR[i];
		sum += dl * dl + dr * dr;
	}
	return Math.sqrt(sum / (2 * n));
}

function assertFiniteArray(arr, label) {
	for (let i = 0; i < arr.length; i++) {
		assert.ok(Number.isFinite(arr[i]), `${label}[${i}] is not finite: ${arr[i]}`);
	}
}

function makeActiveSnapshot(ctx) {
	const snap = ctx.createDefaultMixerSnapshot();
	snap.busMasters.LR.fader = 0;
	snap.busMasters.LR.mute = false;
	return snap;
}

test("SF.dsp RBJ biquad analytical accuracy & time-domain match", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;
	const sr = 48000;

	// Peaking +6 dB @ 1 kHz
	const pk = D.biquadCoeffs("peaking", 1000, 2.0, 6.0, sr);
	assert.ok(Math.abs(D.biquadMagDb(pk, 1000, sr) - 6.0) < 0.05);
	assert.ok(Math.abs(D.biquadMagDb(pk, 50, sr)) < 0.1);
	// Time-domain sine at 1 kHz through DF2T peaking filter
	const s1k = makeSine(1000, sr, 0.25, 0.5);
	const out1k = D.applyBiquadMono(s1k, pk, 2048);
	const gainDb = D.rmsDb(out1k) - D.rmsDb(s1k);
	assert.ok(Math.abs(gainDb - 6.0) < 0.25, `Expected +6 dB, got ${gainDb}`);

	// Bandpass 0 dB peak @ 2 kHz
	const bp = D.biquadCoeffs("bandpass", 2000, 3.0, 0, sr);
	assert.ok(Math.abs(D.biquadMagDb(bp, 2000, sr)) < 0.05);
	assert.ok(D.biquadMagDb(bp, 250, sr) < -18);

	// Highpass 200 Hz
	const hp = D.biquadCoeffs("highpass", 200, Math.SQRT1_2, 0, sr);
	assert.ok(Math.abs(D.biquadMagDb(hp, 200, sr) + 3.01) < 0.15);
	assert.ok(D.biquadMagDb(hp, 50, sr) < -22);
	assert.ok(Math.abs(D.biquadMagDb(hp, 4000, sr)) < 0.1);

	// Lowpass 2000 Hz
	const lp = D.biquadCoeffs("lowpass", 2000, Math.SQRT1_2, 0, sr);
	assert.ok(Math.abs(D.biquadMagDb(lp, 2000, sr) + 3.01) < 0.15);
	assert.ok(D.biquadMagDb(lp, 8000, sr) < -22);

	// Lowshelf +6 dB @ 200 Hz & Highshelf -6 dB @ 4000 Hz
	const ls = D.biquadCoeffs("lowshelf", 200, Math.SQRT1_2, 6.0, sr);
	assert.ok(Math.abs(D.biquadMagDb(ls, 25, sr) - 6.0) < 0.2);
	assert.ok(Math.abs(D.biquadMagDb(ls, 8000, sr)) < 0.1);

	const hs = D.biquadCoeffs("highshelf", 4000, Math.SQRT1_2, -6.0, sr);
	assert.ok(Math.abs(D.biquadMagDb(hs, 18000, sr) + 6.0) < 0.25);
	assert.ok(Math.abs(D.biquadMagDb(hs, 100, sr)) < 0.1);

	// Notch @ 2500 Hz
	const nt = D.biquadCoeffs("notch", 2500, 6.0, 0, sr);
	assert.ok(D.biquadMagDb(nt, 2500, sr) < -40);
	assert.ok(Math.abs(D.biquadMagDb(nt, 200, sr)) < 0.1);
});

test("SF.dsp BS.1770 K-weighted LUFS (48 kHz & 44.1 kHz, linearity, gating)", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;

	const sr = 48000;
	const sFull = makeSine(1000, sr, 2.0, 1.0);
	const zeros = new Float32Array(sFull.length);
	const sQuiet = makeSine(1000, sr, 2.0, D.dbToLinear(-12));

	// Mono 1 kHz 0 dBFS sine ~= -3.01 LKFS
	const monoLufs = D.lufsIntegrated(sFull, null, sr);
	assert.ok(Math.abs(monoLufs - (-3.01)) < 0.5, `Mono 1kHz 0dBFS LUFS expected ~-3.01, got ${monoLufs}`);

	// Stereo L-only 1 kHz 0 dBFS sine ~= -3.01 LKFS
	const lOnlyLufs = D.lufsIntegrated(sFull, zeros, sr);
	assert.ok(Math.abs(lOnlyLufs - (-3.01)) < 0.5, `L-only LUFS expected ~-3.01, got ${lOnlyLufs}`);

	// Dual-mono stereo 1 kHz 0 dBFS sine ~= 0.0 LKFS (+3.01 over single channel)
	const dualLufs = D.lufsIntegrated(sFull, sFull, sr);
	assert.ok(Math.abs(dualLufs - 0.0) < 0.5, `Dual-mono LUFS expected ~0.0, got ${dualLufs}`);
	assert.ok(Math.abs((dualLufs - monoLufs) - 3.01) < 0.15);

	// Linear level scaling (-12 dB)
	const quietLufs = D.lufsIntegrated(sQuiet, null, sr);
	assert.ok(Math.abs((monoLufs - quietLufs) - 12.0) < 0.2, `Expected 12 LU delta, got ${monoLufs - quietLufs}`);

	// 44.1 kHz matches 48 kHz
	const s44 = makeSine(1000, 44100, 2.0, 1.0);
	const lufs44 = D.lufsIntegrated(s44, null, 44100);
	assert.ok(Math.abs(lufs44 - monoLufs) < 0.25, `44.1 vs 48 mismatch: ${lufs44} vs ${monoLufs}`);

	// Short-term loudness on 3.5 s steady tone
	const sLong = makeSine(1000, sr, 3.5, 0.5);
	const stLufs = D.lufsShortTerm(sLong, null, sr);
	const intLufs = D.lufsIntegrated(sLong, null, sr);
	assert.ok(Math.abs(stLufs - intLufs) < 0.25);

	// Absolute gate at -70 LKFS
	const ultraQuiet = makeSine(1000, sr, 2.0, D.dbToLinear(-82));
	assert.equal(D.lufsIntegrated(ultraQuiet, null, sr), -100);
});

test("SF.dsp true peak >= sample peak & catches inter-sample peaks", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;

	const sr = 48000;
	const sNorm = makeSine(1000, sr, 0.1, 0.75);
	assert.ok(D.truePeakDb(sNorm, sNorm) >= D.peakDb(sNorm, sNorm) - 1e-6);

	// fs/4 sine shifted by pi/4: sample values are +-0.7071 (-3.01 dBFS), true peak is 1.0 (0 dBFS)!
	const inter = makeSine(sr / 4, sr, 0.05, 1.0, Math.PI / 4);
	const spDb = D.peakDb(inter);
	const tpDb = D.truePeakDb(inter);
	assert.ok(spDb < -2.9 && spDb > -3.15, `Sample peak expected -3.01, got ${spDb}`);
	assert.ok(tpDb > spDb + 2.2, `True peak should detect inter-sample peak > sample peak: tp=${tpDb}, sp=${spDb}`);
});

test("SF.dsp Hann FFT peak bin & Hann-windowed Goertzel accuracy", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;

	const sr = 48000;
	const fftN = 4096;
	const targetHz = 1000;
	const frame = makeSine(targetHz, sr, fftN / sr, 0.8);
	const mags = D.hannFft(frame);
	let peakBin = 0;
	let peakVal = -1;
	for (let k = 0; k < mags.length; k++) {
		if (mags[k] > peakVal) {
			peakVal = mags[k];
			peakBin = k;
		}
	}
	const estHz = (peakBin * sr) / fftN;
	assert.ok(Math.abs(estHz - targetHz) <= sr / fftN + 1, `FFT peak bin ${estHz} Hz off target ${targetHz}`);
	assert.ok(Math.abs(peakVal - 0.8) < 0.08, `Expected FFT magnitude ~0.8, got ${peakVal}`);

	// Low-band Hann Goertzel (quirk #9 fix)
	const lowFrame = makeSine(63, sr, 8192 / sr, 0.5);
	const onBand = D.goertzelDb(lowFrame, 63, sr);
	const offBand = D.goertzelDb(lowFrame, 250, sr);
	assert.ok(Math.abs(onBand - D.linearToDb(0.5)) < 0.5, `Goertzel 63 Hz expected -6 dB, got ${onBand}`);
	assert.ok(onBand - offBand > 45, `Hann Goertzel rejection too low: on=${onBand}, off=${offBand}`);
});

test("SF.dsp pink noise spectral slope (~-3 dB/oct) & analyzeAudioProfile", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;

	const sr = 48000;
	const p1 = D.pinkNoise(sr * 3, 101);
	const p2 = D.pinkNoise(sr * 3, 101);
	assert.deepEqual(p1, p2, "pinkNoise must be deterministic by seed");

	const pR = D.pinkNoise(sr * 3, 601);
	const wL = D.whiteNoise(sr * 3, 101);
	const wR = D.whiteNoise(sr * 3, 601);

	// Measure raw Goertzel slope across 250..8000 Hz (pink ~= -3 dB/oct, white ~= 0 dB/oct)
	const octBands = [250, 500, 1000, 2000, 4000, 8000];
	const pinkVals = [];
	const whiteVals = [];
	const frames = 8;
	const winLen = 8192;
	for (const hz of octBands) {
		let pp = 0, wp = 0;
		for (let f = 0; f < frames; f++) {
			const off = Math.floor((f * (p1.length - winLen)) / (frames - 1));
			pp += Math.pow(10, D.goertzelDb(p1.subarray(off, off + winLen), hz, sr) / 10);
			wp += Math.pow(10, D.goertzelDb(wL.subarray(off, off + winLen), hz, sr) / 10);
		}
		pinkVals.push(10 * Math.log10(pp / frames));
		whiteVals.push(10 * Math.log10(wp / frames));
	}
	const pinkSlope = (pinkVals[pinkVals.length - 1] - pinkVals[0]) / (octBands.length - 1);
	const whiteSlope = (whiteVals[whiteVals.length - 1] - whiteVals[0]) / (octBands.length - 1);
	assert.ok(pinkSlope > -4.6 && pinkSlope < -1.4, `Pink noise slope expected ~-3 dB/oct, got ${pinkSlope}`);
	assert.ok(Math.abs(whiteSlope) < 1.5, `White noise slope expected ~0 dB/oct, got ${whiteSlope}`);

	// analyzeAudioProfile shape
	const prof = D.analyzeAudioProfile(p1, pR, "pink_test", sr);
	assert.equal(prof.name, "pink_test");
	for (const hz of D.ISO_BANDS_HZ) {
		assert.ok(typeof prof.bands[hz] === "number" && Number.isFinite(prof.bands[hz]));
	}
	assert.ok(Number.isFinite(prof.rms_db) && Number.isFinite(prof.peak_db) && Number.isFinite(prof.true_peak_db));
	assert.ok(prof.true_peak_db >= prof.peak_db - 0.05);
	assert.ok(prof.crest_db >= 0);
	assert.ok(prof.width_pct > 40 && prof.width_pct <= 160);
	assert.ok(Math.abs(prof.corr) < 0.35, `Decorrelated pink noise corr should be near 0, got ${prof.corr}`);
	assert.ok(Number.isFinite(prof.lufs));
	assert.ok(D.rmsDb(wL, wR) > -20);
});

test("SF.dsp offline compressor, gate & all 12 spatial options", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;
	const S = ctx.SF.sources;
	const sr = 48000;
	const src = S.renderSync("ear_trainer_4stem_mix", { durationSec: 2.0, sampleRate: sr, seed: 101 });

	// Compressor
	const comp = D.applyCompressorStereo(src.left, src.right, {
		attackMs: 2, releaseMs: 80, threshDb: -24, ratio: 8, kneeDb: 4, autoMakeup: true, sr
	});
	assert.ok(comp.peakGrDb > 2.0, `Expected significant GR, got ${comp.peakGrDb}`);
	assert.equal(comp.grEnvelope.length, src.left.length);
	assert.ok(Math.abs(D.rmsDb(comp.left, comp.right) - D.rmsDb(src.left, src.right)) < 1.5);

	// Gate on burst + silence
	const burstL = new Float32Array(sr);
	const burstR = new Float32Array(sr);
	for (let i = 0; i < Math.round(sr * 0.25); i++) {
		const v = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
		burstL[i] = v;
		burstR[i] = v;
	}
	for (let i = Math.round(sr * 0.25); i < sr; i++) {
		const v = 0.005 * Math.sin((2 * Math.PI * 440 * i) / sr);
		burstL[i] = v;
		burstR[i] = v;
	}
	const gated = D.applyGateStereo(burstL, burstR, { threshDb: -20, depthDb: 24, attackMs: 2, holdMs: 20, releaseMs: 40, sr });
	const tailStart = Math.round(sr * 0.7);
	const dryTail = D.rmsDb(burstL.subarray(tailStart), burstR.subarray(tailStart));
	const wetTail = D.rmsDb(gated.left.subarray(tailStart), gated.right.subarray(tailStart));
	assert.ok(dryTail - wetTail > 15, `Gate should attenuate quiet tail by >15 dB, got ${dryTail - wetTail}`);

	// All 12 spatial options
	const ids = [
		"pan_l100", "pan_l55", "pan_r55", "pan_r100",
		"rev_slap", "rev_room", "rev_plate", "rev_hall",
		"ph_mono", "ph_wide", "ph_haas", "ph_invert"
	];
	for (const id of ids) {
		const res = D.applySpatialStereo(src.left, src.right, id, sr);
		assertFiniteArray(res.left, `spatial:${id}:L`);
		assertFiniteArray(res.right, `spatial:${id}:R`);
		assert.ok(D.rmsDb(res.left, res.right) > -45, `spatial:${id} is too quiet`);
	}
	const panL = D.applySpatialStereo(src.left, src.right, "pan_l100", sr);
	assert.ok(D.rmsDb(panL.left) > D.rmsDb(panL.right) + 40);
	const panR = D.applySpatialStereo(src.left, src.right, "pan_r100", sr);
	assert.ok(D.rmsDb(panR.right) > D.rmsDb(panR.left) + 40);
	const mono = D.applySpatialStereo(src.left, src.right, "ph_mono", sr);
	assert.ok(D.phaseCorrelation(mono.left, mono.right) > 0.999);
	const inv = D.applySpatialStereo(mono.left, mono.right, "ph_invert", sr);
	assert.ok(D.phaseCorrelation(inv.left, inv.right) < -0.999);
	const wide = D.applySpatialStereo(mono.left, mono.right, "ph_wide", sr);
	assert.ok(D.stereoWidthPct(wide.left, wide.right) > 25, "ph_wide must widen mono source");

	// Hall reverb tail > Room reverb tail on impulse
	const impL = new Float32Array(sr * 1.5);
	const impR = new Float32Array(sr * 1.5);
	for (let i = 0; i < 400; i++) impL[i] = impR[i] = Math.sin((Math.PI * i) / 400) * 0.8;
	const room = D.applySpatialStereo(impL, impR, "rev_room", sr);
	const hall = D.applySpatialStereo(impL, impR, "rev_hall", sr);
	const lateOff = Math.round(sr * 0.6);
	assert.ok(D.rmsDb(hall.left.subarray(lateOff), hall.right.subarray(lateOff)) > D.rmsDb(room.left.subarray(lateOff), room.right.subarray(lateOff)) + 3);
});

test("SF.dsp all 6 artifacts scale with snrDb & edit_click RMS matching (quirks #5/#6)", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;
	const S = ctx.SF.sources;
	const sr = 48000;
	const src = S.renderSync("warm_pad_amaj7", { durationSec: 2.0, sampleRate: sr, seed: 42 });
	const dryRmsDb = D.rmsDb(src.left, src.right);

	const artIds = ["hard_clip", "tube_sat", "hum_60", "tape_hiss", "edit_click", "comb_phase"];
	for (const artId of artIds) {
		const subtle = D.applyArtifactStereo(src.left, src.right, artId, -32, sr);
		const mid = D.applyArtifactStereo(src.left, src.right, artId, -24, sr);
		const severe = D.applyArtifactStereo(src.left, src.right, artId, -16, sr);

		const e32 = diffRms(src.left, src.right, subtle.left, subtle.right);
		const e24 = diffRms(src.left, src.right, mid.left, mid.right);
		const e16 = diffRms(src.left, src.right, severe.left, severe.right);

		assert.ok(e32 > 1e-5, `${artId} at -32 dB had zero effect`);
		assert.ok(e24 > e32 * 1.05, `${artId} did not scale -32 -> -24 dB (${e32} vs ${e24})`);
		assert.ok(e16 > e24 * 1.05, `${artId} did not scale -24 -> -16 dB (${e24} vs ${e16})`);

		if (artId === "edit_click") {
			const clickRmsDb = D.rmsDb(severe.left, severe.right);
			assert.ok(Math.abs(clickRmsDb - dryRmsDb) < 0.6, `edit_click not RMS-matched: dry=${dryRmsDb}, wet=${clickRmsDb}`);
		}
	}
});

test("SF.sources >= 26 deterministic factory sources, formant distinctness, warm_pad, separable stems", () => {
	const ctx = loadStack();
	const S = ctx.SF.sources;
	const D = ctx.SF.dsp;
	const sr = 48000;

	assert.ok(Array.isArray(S.FACTORY) && S.FACTORY.length >= 26, `Expected >= 26 factory sources, got ${S.FACTORY.length}`);
	const seen = new Set();
	for (const item of S.FACTORY) {
		assert.ok(item.id && !seen.has(item.id), `Duplicate or missing id: ${item.id}`);
		seen.add(item.id);
		const r1 = S.renderSync(item, { durationSec: 1.0, sampleRate: sr, seed: 123 });
		const r2 = S.renderSync(item, { durationSec: 1.0, sampleRate: sr, seed: 123 });
		assert.equal(r1.left.length, sr, `${item.id} wrong sample count`);
		assertFiniteArray(r1.left, `${item.id}:L`);
		assertFiniteArray(r1.right, `${item.id}:R`);
		const rms = D.rmsDb(r1.left, r1.right);
		assert.ok(rms > -50, `${item.id} is too silent: ${rms} dB`);
		assert.deepEqual(r1.left, r2.left, `${item.id} left not deterministic`);
		assert.deepEqual(r1.right, r2.right, `${item.id} right not deterministic`);
	}

	// Formant voice distinct from kick (voice carries far more 1-2 kHz vs 63 Hz energy than kick)
	const vox = S.renderSync("vox_lead_tenor", { durationSec: 1.5, sampleRate: sr, seed: 7 });
	const kick = S.renderSync("kick_punch", { durationSec: 1.5, sampleRate: sr, seed: 7 });
	const voxProf = D.analyzeAudioProfile(vox.left, vox.right, "vox", sr);
	const kickProf = D.analyzeAudioProfile(kick.left, kick.right, "kick", sr);
	const voxMidVsLow = (voxProf.bands[1000] + voxProf.bands[2000]) * 0.5 - voxProf.bands[63];
	const kickMidVsLow = (kickProf.bands[1000] + kickProf.bands[2000]) * 0.5 - kickProf.bands[63];
	assert.ok(voxMidVsLow > kickMidVsLow + 10, `Formant voice not distinct from kick: vox=${voxMidVsLow}, kick=${kickMidVsLow}`);

	// True warm_pad note timbre distinct from keys (quirk #1 fix)
	const padNote = S.renderNoteTimbre(220, "synth", { durationSec: 1.5, sampleRate: sr });
	const keysNote = S.renderNoteTimbre(220, "keys", { durationSec: 1.5, sampleRate: sr });
	assert.ok(diffRms(padNote.left, padNote.right, keysNote.left, keysNote.right) > 0.05, "synth/pad must differ from keys");

	// Separable ear trainer stems without kick/snare collision on step 6 (quirk #16 fix)
	const stems = S.renderEarTrainerStems({ durationSec: 4.36, sampleRate: sr, seed: 101 });
	assert.ok(stems.hats && D.rmsDb(stems.hats.left, stems.hats.right) > -55);
	const stepSec = (60 / 110) * 0.5;
	const s6Start = Math.round(6 * stepSec * sr);
	const s6Len = Math.round(0.08 * sr);
	const snareAt6 = D.rmsDb(stems.snare.left.subarray(s6Start, s6Start + s6Len));
	const kickAt6 = D.rmsDb(stems.kick.left.subarray(s6Start, s6Start + s6Len));
	assert.ok(snareAt6 > -30, `Snare should hit on step 6: ${snareAt6}`);
	assert.ok(kickAt6 < snareAt6 - 15, `Kick should NOT collide with snare on step 6: kick=${kickAt6}, snare=${snareAt6}`);
});

test("SF.sources multisample instrument zone selection & buffer pitch/loop", () => {
	const ctx = loadStack();
	const S = ctx.SF.sources;
	const D = ctx.SF.dsp;
	const sr = 48000;

	const lowTone = makeSine(220, sr, 0.5, 0.6); // root A3 (MIDI 57)
	const highTone = makeSine(880, sr, 0.5, 0.6); // root A5 (MIDI 81)
	const inst = {
		kind: "instrument",
		zones: [
			{ id: "z_lo", rootNote: 57, noteLo: 36, noteHi: 68, left: lowTone, right: lowTone, sampleRate: sr },
			{ id: "z_hi", rootNote: 81, noteLo: 69, noteHi: 108, left: highTone, right: highTone, sampleRate: sr }
		],
		attackMs: 2, decayMs: 50, sustain: 0.9, releaseMs: 20
	};

	// Play C4 (60) -> selects low zone (root 57, +3 semitones -> ~261.63 Hz)
	const c4 = S.renderSync(inst, { durationSec: 0.4, sampleRate: sr, note: "C4" });
	assert.ok(D.goertzelDb(c4.left.subarray(2000, 10192), 261.63, sr) > D.goertzelDb(c4.left.subarray(2000, 10192), 880, sr) + 25);

	// Play A5 (81) -> selects high zone (root 81 -> ~880 Hz)
	const a5 = S.renderSync(inst, { durationSec: 0.4, sampleRate: sr, note: 81 });
	assert.ok(D.goertzelDb(a5.left.subarray(2000, 10192), 880, sr) > D.goertzelDb(a5.left.subarray(2000, 10192), 261.63, sr) + 25);

	// Buffer spec with loop & gainDb
	const bufSpec = { kind: "buffer", left: lowTone, right: lowTone, sampleRate: sr, loop: { enabled: true, start: 0, end: 1 }, gainDb: -6 };
	const outBuf = S.renderSync(bufSpec, { durationSec: 1.0, sampleRate: sr });
	assert.equal(outBuf.left.length, sr);
	assert.ok(Math.abs(D.rmsDb(outBuf.left) - (D.rmsDb(lowTone) - 6)) < 0.8);
});

test("WebAudioMixerEngine renderOffline honors mute, lrAssign, compThresh=+18, PEQ cut, and room IR", async () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;
	const Engine = ctx.WebAudioMixerEngine;
	const eng = new Engine();
	assert.equal(typeof eng.toggle, "function");
	assert.equal(typeof eng.sync, "function");
	assert.equal(typeof eng.initGraph, "function");
	assert.equal(typeof eng.dispose, "function");
	assert.equal(typeof eng.assignSource, "function");
	assert.equal(typeof eng.setScene, "function");
	assert.equal(typeof eng.setListener, "function");
	assert.equal(typeof eng.setRoomSimEnabled, "function");
	assert.equal(typeof eng.getMeters, "function");
	assert.equal(typeof eng.getAnalyser, "function");
	assert.equal(typeof eng.renderOffline, "function");

	// Baseline active strip 0 with pink noise + compThresh = +18 dB (must NOT throw!)
	const snap = makeActiveSnapshot(ctx);
	snap.strips[0].fader = 0;
	snap.strips[0].gain = 28;
	snap.strips[0].mute = false;
	snap.strips[0].lrAssign = true;
	snap.strips[0].compEnabled = true;
	snap.strips[0].compThresh = 18;
	snap.strips[0].compRatio = 4;

	const resBase = await eng.renderOffline({
		durationSec: 1.2,
		sampleRate: 48000,
		snapshot: snap,
		stripSources: { 0: "pink_noise_cal" },
		roomSimEnabled: false,
		seed: 1337
	});
	assert.equal(resBase.meta.backend, "js_dsp");
	assertFiniteArray(resBase.left, "renderOffline:base:L");
	assertFiniteArray(resBase.right, "renderOffline:base:R");
	assert.ok(resBase.rmsDb > -45, `Expected non-silent baseline render, got ${resBase.rmsDb}`);

	// Mute honored
	const snapMute = makeActiveSnapshot(ctx);
	snapMute.strips[0].fader = 0;
	snapMute.strips[0].mute = true;
	const resMute = await eng.renderOffline({
		durationSec: 0.6,
		sampleRate: 48000,
		snapshot: snapMute,
		stripSources: { 0: "pink_noise_cal" },
		roomSimEnabled: false
	});
	assert.ok(resMute.rmsDb < -100, `Muted strip should be silent, got ${resMute.rmsDb}`);

	// lrAssign: false honored
	const snapNoLr = makeActiveSnapshot(ctx);
	snapNoLr.strips[0].fader = 0;
	snapNoLr.strips[0].mute = false;
	snapNoLr.strips[0].lrAssign = false;
	const resNoLr = await eng.renderOffline({
		durationSec: 0.6,
		sampleRate: 48000,
		snapshot: snapNoLr,
		stripSources: { 0: "pink_noise_cal" },
		roomSimEnabled: false
	});
	assert.ok(resNoLr.rmsDb < -100, `lrAssign:false strip should be silent on LR, got ${resNoLr.rmsDb}`);

	// PEQ -12 dB cut @ 1 kHz lowers 1 kHz band energy measurably
	const snapCut = makeActiveSnapshot(ctx);
	snapCut.strips[0].fader = 0;
	snapCut.strips[0].peqEnabled = true;
	snapCut.strips[0].peqBands[2] = { freq: 1000, gain: -12, q: 1.4, type: "peaking" };
	const resCut = await eng.renderOffline({
		durationSec: 1.2,
		sampleRate: 48000,
		snapshot: snapCut,
		stripSources: { 0: "pink_noise_cal" },
		roomSimEnabled: false,
		seed: 1337
	});
	const off = 8192;
	const flat1k = D.goertzelDb(resBase.left.subarray(off, off + 8192), 1000, 48000);
	const cut1k = D.goertzelDb(resCut.left.subarray(off, off + 8192), 1000, 48000);
	assert.ok(flat1k - cut1k > 8.0, `Expected >8 dB drop at 1 kHz from -12 dB PEQ cut, got ${flat1k - cut1k}`);

	// roomSimEnabled: true vs false produces measurably different tail energy after a short impulse
	const sr = 48000;
	const imp = new Float32Array(sr * 1.5);
	for (let i = 0; i < 600; i++) imp[i] = Math.sin((Math.PI * i) / 600) * 0.9;
	const burstSrc = { kind: "buffer", left: imp, right: imp, sampleRate: sr, loop: { enabled: false } };
	const snapRoom = makeActiveSnapshot(ctx);
	snapRoom.strips[0].fader = 0;
	const dryRoom = await eng.renderOffline({
		durationSec: 1.5,
		sampleRate: sr,
		snapshot: snapRoom,
		stripSources: { 0: burstSrc },
		roomSimEnabled: false,
		seed: 1337
	});
	const wetRoom = await eng.renderOffline({
		durationSec: 1.5,
		sampleRate: sr,
		snapshot: snapRoom,
		stripSources: { 0: burstSrc },
		roomSimEnabled: true,
		seed: 1337
	});
	const tailStart = Math.round(sr * 0.45);
	const dryTailDb = D.rmsDb(dryRoom.left.subarray(tailStart), dryRoom.right.subarray(tailStart));
	const wetTailDb = D.rmsDb(wetRoom.left.subarray(tailStart), wetRoom.right.subarray(tailStart));
	assert.ok(wetTailDb > dryTailDb + 20, `Room IR should add tail energy: wet=${wetTailDb}, dry=${dryTailDb}`);
});

test("WebAudioMixerEngine real-time mock AudioContext clamps compThresh & honors lrAssign + dispose", () => {
	const createdComps = [];
	let closed = false;
	function makeParam(val = 0) {
		return {
			value: val,
			setTargetAtTime(v) { this.value = v; },
			setValueAtTime(v) { this.value = v; },
			linearRampToValueAtTime(v) { this.value = v; },
			cancelScheduledValues() {}
		};
	}
	class MockNode {
		connect() { return this; }
		disconnect() {}
	}
	class MockAudioContext {
		constructor() {
			this.sampleRate = 48000;
			this.currentTime = 0;
			this.state = "running";
			this.destination = new MockNode();
		}
		resume() {}
		close() { closed = true; }
		createGain() { const n = new MockNode(); n.gain = makeParam(1); return n; }
		createBiquadFilter() { const n = new MockNode(); n.type = "peaking"; n.frequency = makeParam(1000); n.Q = makeParam(1); n.gain = makeParam(0); return n; }
		createDynamicsCompressor() {
			const comp = new MockNode();
			const rawThresh = makeParam(0);
			const origSet = rawThresh.setTargetAtTime;
			rawThresh.setTargetAtTime = (v) => {
				if (v < -100 || v > 0) throw new RangeError(`compThresh out of range: ${v}`);
				origSet.call(rawThresh, v);
			};
			Object.defineProperty(comp, "threshold", {
				get: () => rawThresh,
				set: () => {}
			});
			comp.ratio = makeParam(12);
			comp.knee = makeParam(30);
			comp.attack = makeParam(0.003);
			comp.release = makeParam(0.25);
			comp.reduction = -3.2;
			createdComps.push(comp);
			return comp;
		}
		createDelay() { const n = new MockNode(); n.delayTime = makeParam(0); return n; }
		createStereoPanner() { const n = new MockNode(); n.pan = makeParam(0); return n; }
		createAnalyser() {
			const n = new MockNode();
			n.fftSize = 512;
			n.frequencyBinCount = 256;
			n.smoothingTimeConstant = 0.65;
			n.getFloatTimeDomainData = (arr) => arr.fill(0.1);
			n.getFloatFrequencyData = (arr) => arr.fill(-30);
			return n;
		}
		createChannelSplitter() { return new MockNode(); }
		createConvolver() { const n = new MockNode(); n.normalize = true; n.buffer = null; return n; }
		createOscillator() { const n = new MockNode(); n.type = "sine"; n.frequency = makeParam(440); n.start = () => {}; n.stop = () => {}; return n; }
		createBuffer(ch, len, sr) {
			const data = Array.from({ length: ch }, () => new Float32Array(len));
			return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (c) => data[c] };
		}
		createBufferSource() {
			const n = new MockNode();
			n.buffer = null;
			n.loop = false;
			n.playbackRate = makeParam(1);
			n.start = () => {};
			n.stop = () => {};
			return n;
		}
	}

	const ctx = loadStack({ AudioContext: MockAudioContext });
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeActiveSnapshot(ctx);
	snap.strips[0].compThresh = 18;
	snap.strips[0].lrAssign = false;
	snap.strips[0].fader = 0;

	const enabled = eng.toggle(snap, 2500, 1.0);
	assert.equal(enabled, true);
	assert.ok(createdComps.length === 24);
	assert.ok(createdComps[0].threshold.value <= 0 && createdComps[0].threshold.value >= -100);
	assert.equal(eng.chains[0].lrAssignGain.gain.value, 0, "lrAssign:false must mute LR assign gain");

	const meters = eng.getMeters();
	assert.equal(meters.strips.length, 24);
	assert.equal(meters.gr.length, 24);
	assert.ok(meters.gr[0] > 3.0);
	assert.ok(Number.isFinite(meters.master.lufs));
	assert.equal(eng.getSpectrumBins(48).length, 48);

	eng.dispose();
	assert.equal(closed, true);
	assert.equal(eng.ctx, null);
});
