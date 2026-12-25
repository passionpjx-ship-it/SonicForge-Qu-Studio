// src_web/04_acoustics.js
// Exact RBJ Audio EQ Cookbook magnitude responses, soft-knee compressor curve, and
// backward-compatible computeAcoustics() wrapper (fixes LR-vs-M1 GEQ bug and delegates
// at CALL TIME to SF.acoustics.computeAcousticsV2 once chunks 20..23 are loaded).
var SF = globalThis.SF = globalThis.SF || {};
SF.acoustics = SF.acoustics || {};

function _rbjEvalMagnitudeDb(b0, b1, b2, a0, a1, a2, fTest, sampleRate) {
	const sr = Math.max(8000, Number(sampleRate) || 48000);
	const f = Math.max(10, Math.min(sr * 0.495, Number(fTest) || 1000));
	const w = (2 * Math.PI * f) / sr;
	const cw = Math.cos(w);
	const sw = Math.sin(w);
	const c2w = Math.cos(2 * w);
	const s2w = Math.sin(2 * w);
	const zr = b0 + b1 * cw + b2 * c2w;
	const zi = -b1 * sw - b2 * s2w;
	const pr = a0 + a1 * cw + a2 * c2w;
	const pi = -a1 * sw - a2 * s2w;
	const mag2 = (zr * zr + zi * zi) / Math.max(1e-24, pr * pr + pi * pi);
	return 10 * Math.log10(Math.max(1e-18, mag2));
}

function biquadResponseDb(band, fTest, hpfEnabled = false, hpfHz = 80) {
	const sr = (band && typeof band === "object" && band.sampleRate) ? band.sampleRate : 48000;
	if (band === "hpf" || (band && band.type === "hpf")) {
		const enabled = band === "hpf" ? hpfEnabled : (band.enabled !== false);
		if (!enabled) return 0;
		const f0Raw = band === "hpf" ? hpfHz : band.freq;
		const f0 = Math.max(15, Math.min(sr * 0.45, Number(f0Raw) || 80));
		const qHpf = (band && typeof band === "object" && band.q) ? Math.max(0.25, band.q) : Math.SQRT1_2;
		const w0 = (2 * Math.PI * f0) / sr;
		const cosW0 = Math.cos(w0);
		const alpha = Math.sin(w0) / (2 * qHpf);
		return _rbjEvalMagnitudeDb(
			(1 + cosW0) * 0.5,
			-(1 + cosW0),
			(1 + cosW0) * 0.5,
			1 + alpha,
			-2 * cosW0,
			1 - alpha,
			fTest,
			sr
		);
	}
	if (!band || typeof band !== "object") return 0;
	const { freq, gain = 0, q = 1.4, type = "peaking" } = band;
	const f0 = Math.max(15, Math.min(sr * 0.48, Number(freq) || 1000));
	const Q = Math.max(0.1, Number(q) || 1.4);
	const w0 = (2 * Math.PI * f0) / sr;
	const cosW0 = Math.cos(w0);
	const sinW0 = Math.sin(w0);
	const alpha = sinW0 / (2 * Q);

	if (type === "lpf") {
		return _rbjEvalMagnitudeDb(
			(1 - cosW0) * 0.5,
			1 - cosW0,
			(1 - cosW0) * 0.5,
			1 + alpha,
			-2 * cosW0,
			1 - alpha,
			fTest,
			sr
		);
	}
	if (type === "bandpass") {
		return _rbjEvalMagnitudeDb(alpha, 0, -alpha, 1 + alpha, -2 * cosW0, 1 - alpha, fTest, sr);
	}
	if (type === "notch") {
		return _rbjEvalMagnitudeDb(1, -2 * cosW0, 1, 1 + alpha, -2 * cosW0, 1 - alpha, fTest, sr);
	}

	if (Math.abs(gain) < 0.001) return 0;
	const A = Math.pow(10, gain / 40);

	if (type === "lowshelf") {
		const beta = 2 * Math.sqrt(A) * alpha;
		return _rbjEvalMagnitudeDb(
			A * ((A + 1) - (A - 1) * cosW0 + beta),
			2 * A * ((A - 1) - (A + 1) * cosW0),
			A * ((A + 1) - (A - 1) * cosW0 - beta),
			(A + 1) + (A - 1) * cosW0 + beta,
			-2 * ((A - 1) + (A + 1) * cosW0),
			(A + 1) + (A - 1) * cosW0 - beta,
			fTest,
			sr
		);
	}
	if (type === "highshelf") {
		const beta = 2 * Math.sqrt(A) * alpha;
		return _rbjEvalMagnitudeDb(
			A * ((A + 1) + (A - 1) * cosW0 + beta),
			-2 * A * ((A - 1) + (A + 1) * cosW0),
			A * ((A + 1) + (A - 1) * cosW0 - beta),
			(A + 1) - (A - 1) * cosW0 + beta,
			2 * ((A - 1) - (A + 1) * cosW0),
			(A + 1) - (A - 1) * cosW0 - beta,
			fTest,
			sr
		);
	}
	// Default: RBJ peaking / bell EQ
	return _rbjEvalMagnitudeDb(
		1 + alpha * A,
		-2 * cosW0,
		1 - alpha * A,
		1 + alpha / A,
		-2 * cosW0,
		1 - alpha / A,
		fTest,
		sr
	);
}

function computeStripEqAtHz(strip, targetHz) {
	if (!strip) return 0;
	let db = biquadResponseDb("hpf", targetHz, Boolean(strip.hpf), strip.hpfHz);
	if (strip.peqEnabled && Array.isArray(strip.peqBands)) {
		for (const b of strip.peqBands) db += biquadResponseDb(b, targetHz);
	}
	return db;
}

function computeCompressorOutputDb(inDb, threshold, ratio, makeupDb, enabled, kneeDb = 0) {
	if (!enabled) return inDb;
	const r = Math.max(1, Number(ratio) || 1);
	const w = Math.max(0, Number(kneeDb) || 0);
	const diff = inDb - threshold;
	let raw;
	if (w <= 0 || 2 * diff > w) {
		raw = inDb <= threshold ? inDb : threshold + diff / r;
	} else if (2 * diff < -w) {
		raw = inDb;
	} else {
		const slope = 1 / r - 1;
		const d = diff + w * 0.5;
		raw = inDb + slope * (d * d) / (2 * w);
	}
	return Math.min(12, raw + (makeupDb || 0));
}

function computeAcoustics(params) {
	const p = params && typeof params === "object" ? params : {};
	// Delegate at call time to V2 acoustics solver when chunks 20..23 are loaded
	if (SF.acoustics && typeof SF.acoustics.computeAcousticsV2 === "function") {
		return SF.acoustics.computeAcousticsV2(p);
	}
	// Standalone fallback (preserves legacy API & fixes LR-vs-M1 GEQ bug)
	const {
		room = { preset: "club", l: 18, w: 12, h: 5.5 },
		crowdPct = 0,
		micPattern = "cardioid",
		wedgeProfile = "coax12",
		mtxDelayMs = 0,
		feedbackHz = 2500,
		ringDrillActive = false,
		strips = [],
		busMasters = {},
		geqCuts = {},
		m1GeqCuts
	} = p;
	const crowd = Math.max(0, Math.min(100, crowdPct));
	const vol = room.l * room.w * room.h;
	const rt60 = Math.max(0.38, 0.086 * Math.cbrt(vol) * (1 - crowd * 0.0044));
	const idealDelayMs = Math.round((room.l * 0.6 / 343) * 1000);
	const delayErrMs = Math.abs(mtxDelayMs - idealDelayMs);
	const vox = strips[3];
	const voxClosedLoop = Boolean(
		vox && SF.acoustics && typeof SF.acoustics.isClosedLoopInput === "function" &&
		SF.acoustics.isClosedLoopInput(vox.micId || (micPattern === "direct" ? "direct_line" : null), vox)
	);
	const patFactor = micPattern === "omni" ? 1.42 : micPattern === "condenser" ? 1.18 : micPattern === "supercardioid" ? 0.92 : 0.85;
	const wedgeFactor = wedgeProfile === "horn15" ? 1.18 : 0.95;
	// BUG FIX: read M1 monitor bus GEQ cuts first instead of LR-only geqCuts
	const effectiveGeqCuts = m1GeqCuts ?? busMasters?.M1?.geqCuts ?? geqCuts ?? {};
	const geqCutDb = effectiveGeqCuts[feedbackHz] ?? 0;
	const peqAtRingDb = vox ? computeStripEqAtHz(vox, feedbackHz) : 0;
	const preampGainDb = (vox && typeof vox.gain === "number" && Number.isFinite(vox.gain)) ? vox.gain : 28;
	const padDb = (vox && vox.pad) ? 20 : 0;
	const preampFactor = Math.pow(10, (preampGainDb - 28 - padDb) / 20);
	const totalEqRelief = Math.pow(10, (geqCutDb + peqAtRingDb) / 26);
	const m1Master = busMasters.M1 ?? { fader: 0, mute: false, pafl: false };
	const m1Trim = m1Master.mute ? 0.02 : Math.pow(10, m1Master.fader / 32);
	const drillBoost = ringDrillActive ? 1.55 : 1;
	const sendM1 = vox?.sends?.M1 ?? -20;
	const sendNorm = Math.max(0, (sendM1 + 60) / 70) * m1Trim * drillBoost;
	const loopGain = voxClosedLoop
		? 0.01
		: (!vox || vox.mute ? 0.04 : Math.min(1.45, Math.max(0.01, sendNorm * preampFactor * patFactor * wedgeFactor * totalEqRelief * (1 + rt60 * 0.14))));
	const gbfDb = voxClosedLoop ? 48 : (1 - loopGain) * 16;
	const lrMaster = busMasters.LR ?? { fader: 0, mute: false, pafl: false };
	const fohSpl = lrMaster.mute ? 54 : Math.round(92 + lrMaster.fader * 0.7);
	const wedgeSpl = m1Master.mute || !vox || vox.mute ? 55 : Math.round(94 + (sendM1 + 12) * 0.65 + m1Master.fader * 0.6);
	return {
		rt60: Number(rt60.toFixed(2)),
		fohSpl,
		wedgeSpl,
		idealDelayMs,
		delayErrMs,
		loopGain: Number(loopGain.toFixed(3)),
		gbfDb: Number(gbfDb.toFixed(1)),
		ringAlert: !voxClosedLoop && loopGain >= 0.95
	};
}

// Expose legacy helpers on SF.acoustics namespace as well for VM/test callers
SF.acoustics.biquadResponseDb = biquadResponseDb;
SF.acoustics.computeStripEqAtHz = computeStripEqAtHz;
SF.acoustics.computeCompressorOutputDb = computeCompressorOutputDb;
SF.acoustics.computeAcoustics = computeAcoustics;
