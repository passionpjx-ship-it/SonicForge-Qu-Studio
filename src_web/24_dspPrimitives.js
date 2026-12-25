// src_web/24_dspPrimitives.js
// Pure JS DSP primitives for SonicForge Qu Studio v2.2 (Contract C3):
// RBJ biquads, equal-power crossfade, Paul Kellet pink/white noise, RMS/peak/true-peak/crest/
// width/correlation meters, ITU-R BS.1770-4 K-weighted LUFS (short-term + gated integrated),
// Hann FFT + Hann-windowed Goertzel, 10-band RefMatch profile analyzer, and offline
// compressor/gate/spatial/artifact processors (fixing ear-trainer quirks #5-#9).
var SF = globalThis.SF = globalThis.SF || {};
SF.dsp = SF.dsp || {};
SF.modules = SF.modules || {};

(function (D) {
	"use strict";

	var ISO_BANDS_HZ = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
	var TWO_PI = Math.PI * 2;
	var HALF_PI = Math.PI * 0.5;

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function dbToLinear(dbVal) {
		var db = Number(dbVal);
		if (!Number.isFinite(db)) {
			if (db === Infinity) return Infinity;
			return 0;
		}
		return Math.pow(10, db / 20);
	}

	function linearToDb(linVal) {
		var lin = Math.abs(Number(linVal) || 0);
		return 20 * Math.log10(Math.max(1e-7, lin));
	}

	function mulberry32(seed) {
		var t = (seed >>> 0) || 1;
		return function () {
			t = (t + 0x6D2B79F5) >>> 0;
			var r = Math.imul(t ^ (t >>> 15), 1 | t);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	}

	function normalizeFilterType(type) {
		var t = String(type || "peaking").toLowerCase();
		if (t === "bell" || t === "eq" || t === "peak") return "peaking";
		if (t === "hpf" || t === "hp") return "highpass";
		if (t === "lpf" || t === "lp") return "lowpass";
		if (t === "bp") return "bandpass";
		if (t === "ls" || t === "low_shelf") return "lowshelf";
		if (t === "hs" || t === "high_shelf") return "highshelf";
		return t;
	}

	function biquadCoeffs(type, freq, q, gainDb, sr) {
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var fType = normalizeFilterType(type);
		var f0 = clamp(Number(freq) || 1000, 20, sampleRate * 0.45);
		var w0 = (TWO_PI * f0) / sampleRate;
		var cosW0 = Math.cos(w0);
		var sinW0 = Math.sin(w0);
		var gain = Number.isFinite(Number(gainDb)) ? Number(gainDb) : 0;
		var amp = Math.pow(10, gain / 40);
		var Q, alpha, beta;
		var b0, b1, b2, a0, a1, a2;

		if (fType === "bandpass") {
			Q = Math.max(0.2, Number(q) || 1.4);
			alpha = sinW0 / (2 * Q);
			b0 = alpha;
			b1 = 0;
			b2 = -alpha;
			a0 = 1 + alpha;
			a1 = -2 * cosW0;
			a2 = 1 - alpha;
		} else if (fType === "highpass") {
			Q = Math.max(0.2, Number(q) || Math.SQRT1_2);
			alpha = sinW0 / (2 * Q);
			b0 = (1 + cosW0) * 0.5;
			b1 = -(1 + cosW0);
			b2 = (1 + cosW0) * 0.5;
			a0 = 1 + alpha;
			a1 = -2 * cosW0;
			a2 = 1 - alpha;
		} else if (fType === "lowpass") {
			Q = Math.max(0.2, Number(q) || Math.SQRT1_2);
			alpha = sinW0 / (2 * Q);
			b0 = (1 - cosW0) * 0.5;
			b1 = 1 - cosW0;
			b2 = (1 - cosW0) * 0.5;
			a0 = 1 + alpha;
			a1 = -2 * cosW0;
			a2 = 1 - alpha;
		} else if (fType === "notch") {
			Q = Math.max(0.2, Number(q) || 1.4);
			alpha = sinW0 / (2 * Q);
			b0 = 1;
			b1 = -2 * cosW0;
			b2 = 1;
			a0 = 1 + alpha;
			a1 = -2 * cosW0;
			a2 = 1 - alpha;
		} else if (fType === "lowshelf") {
			Q = Math.max(0.15, Number(q) || Math.SQRT1_2);
			alpha = sinW0 / (2 * Q);
			beta = 2 * Math.sqrt(amp) * alpha;
			b0 = amp * ((amp + 1) - (amp - 1) * cosW0 + beta);
			b1 = 2 * amp * ((amp - 1) - (amp + 1) * cosW0);
			b2 = amp * ((amp + 1) - (amp - 1) * cosW0 - beta);
			a0 = (amp + 1) + (amp - 1) * cosW0 + beta;
			a1 = -2 * ((amp - 1) + (amp + 1) * cosW0);
			a2 = (amp + 1) + (amp - 1) * cosW0 - beta;
		} else if (fType === "highshelf") {
			Q = Math.max(0.15, Number(q) || Math.SQRT1_2);
			alpha = sinW0 / (2 * Q);
			beta = 2 * Math.sqrt(amp) * alpha;
			b0 = amp * ((amp + 1) + (amp - 1) * cosW0 + beta);
			b1 = -2 * amp * ((amp - 1) + (amp + 1) * cosW0);
			b2 = amp * ((amp + 1) + (amp - 1) * cosW0 - beta);
			a0 = (amp + 1) - (amp - 1) * cosW0 + beta;
			a1 = 2 * ((amp - 1) - (amp + 1) * cosW0);
			a2 = (amp + 1) - (amp - 1) * cosW0 - beta;
		} else {
			// Default: RBJ peaking EQ
			Q = Math.max(0.15, Number(q) || 1.4);
			alpha = sinW0 / (2 * Q);
			b0 = 1 + alpha * amp;
			b1 = -2 * cosW0;
			b2 = 1 - alpha * amp;
			a0 = 1 + alpha / amp;
			a1 = -2 * cosW0;
			a2 = 1 - alpha / amp;
		}

		var invA0 = 1 / (a0 || 1);
		return {
			b0: b0 * invA0,
			b1: b1 * invA0,
			b2: b2 * invA0,
			a1: a1 * invA0,
			a2: a2 * invA0
		};
	}

	function unpackCoeffs(coeffs) {
		if (Array.isArray(coeffs) || ArrayBuffer.isView(coeffs)) {
			return { b0: coeffs[0], b1: coeffs[1], b2: coeffs[2], a1: coeffs[3], a2: coeffs[4] };
		}
		return coeffs || { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
	}

	function biquadMagDb(coeffs, freqHz, sr) {
		var c = unpackCoeffs(coeffs);
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var f = clamp(Number(freqHz) || 1000, 1, sampleRate * 0.499);
		var w = (TWO_PI * f) / sampleRate;
		var cw = Math.cos(w);
		var sw = Math.sin(w);
		var c2w = Math.cos(2 * w);
		var s2w = Math.sin(2 * w);
		var nr = c.b0 + c.b1 * cw + c.b2 * c2w;
		var ni = -(c.b1 * sw + c.b2 * s2w);
		var dr = 1 + c.a1 * cw + c.a2 * c2w;
		var di = -(c.a1 * sw + c.a2 * s2w);
		var mag2 = (nr * nr + ni * ni) / Math.max(1e-24, dr * dr + di * di);
		return 10 * Math.log10(Math.max(1e-18, mag2));
	}

	function applyBiquadMono(samples, coeffs, warmup) {
		var n = samples ? samples.length : 0;
		var out = new Float32Array(n);
		if (n === 0) return out;
		var c = unpackCoeffs(coeffs);
		var b0 = c.b0, b1 = c.b1, b2 = c.b2, a1 = c.a1, a2 = c.a2;
		var z1 = 0;
		var z2 = 0;
		var w = warmup === undefined ? 2048 : Math.max(0, Math.round(warmup));
		if (w > 0) {
			var wCount = Math.min(w, n);
			var start = n - wCount;
			for (var wi = start; wi < n; wi++) {
				var wx = samples[wi];
				var wy = b0 * wx + z1;
				z1 = b1 * wx - a1 * wy + z2;
				z2 = b2 * wx - a2 * wy;
			}
		}
		for (var i = 0; i < n; i++) {
			var x = samples[i];
			var y = b0 * x + z1;
			z1 = b1 * x - a1 * y + z2;
			z2 = b2 * x - a2 * y;
			out[i] = y;
		}
		return out;
	}

	function applyBiquadInPlace(buf, coeffs) {
		var n = buf ? buf.length : 0;
		if (n === 0) return buf;
		var c = unpackCoeffs(coeffs);
		var b0 = c.b0, b1 = c.b1, b2 = c.b2, a1 = c.a1, a2 = c.a2;
		var z1 = 0;
		var z2 = 0;
		for (var i = 0; i < n; i++) {
			var x = buf[i];
			var y = b0 * x + z1;
			z1 = b1 * x - a1 * y + z2;
			z2 = b2 * x - a2 * y;
			buf[i] = y;
		}
		return buf;
	}

	function applyBiquadStereo(left, right, coeffs, warmup) {
		var w = warmup === undefined ? 2048 : warmup;
		return {
			left: applyBiquadMono(left, coeffs, w),
			right: applyBiquadMono(right || left, coeffs, w)
		};
	}

	function circularCrossfadeStereo(left, right, fadeSamples) {
		var n = left ? left.length : 0;
		var rIn = right || left;
		if (n === 0) return { left: new Float32Array(0), right: new Float32Array(0) };
		var reqFade = fadeSamples === undefined ? 2205 : Math.round(fadeSamples);
		var fade = Math.min(Math.floor(n / 4), Math.max(0, reqFade));
		if (fade <= 0) {
			return { left: Float32Array.from(left), right: Float32Array.from(rIn) };
		}
		var body = n - fade;
		var outL = new Float32Array(body);
		var outR = new Float32Array(body);
		for (var i = 0; i < fade; i++) {
			var theta = (i / fade) * HALF_PI;
			var ct = Math.cos(theta);
			var st = Math.sin(theta);
			outL[i] = left[body + i] * ct + left[i] * st;
			outR[i] = rIn[body + i] * ct + rIn[i] * st;
		}
		for (var j = fade; j < body; j++) {
			outL[j] = left[j];
			outR[j] = rIn[j];
		}
		return { left: outL, right: outR };
	}

	function whiteNoise(n, seed) {
		var len = Math.max(0, Math.round(n || 0));
		var out = new Float32Array(len);
		var rng = mulberry32(seed === undefined ? 101 : seed);
		for (var i = 0; i < len; i++) {
			out[i] = rng() * 2 - 1;
		}
		return out;
	}

	// Paul Kellet 7-state pink noise filter (ear trainer spec §3.3)
	function pinkNoise(n, seed) {
		var len = Math.max(0, Math.round(n || 0));
		var out = new Float32Array(len);
		var rng = mulberry32(seed === undefined ? 101 : seed);
		var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
		for (var wi = 0; wi < 512; wi++) {
			var ww = rng() * 2 - 1;
			b0 = 0.99886 * b0 + ww * 0.0555179;
			b1 = 0.99332 * b1 + ww * 0.0750759;
			b2 = 0.96900 * b2 + ww * 0.1538520;
			b3 = 0.86650 * b3 + ww * 0.3104856;
			b4 = 0.55000 * b4 + ww * 0.5329522;
			b5 = -0.7616 * b5 - ww * 0.0168980;
			b6 = ww * 0.115926;
		}
		for (var i = 0; i < len; i++) {
			var w = rng() * 2 - 1;
			b0 = 0.99886 * b0 + w * 0.0555179;
			b1 = 0.99332 * b1 + w * 0.0750759;
			b2 = 0.96900 * b2 + w * 0.1538520;
			b3 = 0.86650 * b3 + w * 0.3104856;
			b4 = 0.55000 * b4 + w * 0.5329522;
			b5 = -0.7616 * b5 - w * 0.0168980;
			var p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
			b6 = w * 0.115926;
			out[i] = p * 0.048;
		}
		return out;
	}

	function rmsLinear(left, right) {
		var n = left ? left.length : 0;
		if (n === 0) return 0;
		var sumSq = 0;
		if (right && right.length === n) {
			for (var i = 0; i < n; i++) {
				var l = left[i];
				var r = right[i];
				sumSq += l * l + r * r;
			}
			return Math.sqrt(sumSq / (2 * n));
		}
		for (var j = 0; j < n; j++) {
			var x = left[j];
			sumSq += x * x;
		}
		return Math.sqrt(sumSq / n);
	}

	function rmsDb(left, right) {
		return linearToDb(rmsLinear(left, right));
	}

	function peakLinear(left, right) {
		var n = left ? left.length : 0;
		var pk = 0;
		for (var i = 0; i < n; i++) {
			var al = Math.abs(left[i]);
			if (al > pk) pk = al;
		}
		if (right) {
			var nr = right.length;
			for (var j = 0; j < nr; j++) {
				var ar = Math.abs(right[j]);
				if (ar > pk) pk = ar;
			}
		}
		return pk;
	}

	function peakDb(left, right) {
		return linearToDb(peakLinear(left, right));
	}

	// Build 4-phase windowed-sinc polyphase FIR (12 taps/phase, unity DC per phase) for 4x true peak.
	var TP_TAPS = 12;
	var TP_HALF = TP_TAPS / 2;
	var TP_PHASES = (function buildPolyphase() {
		var phases = [];
		for (var p = 1; p < 4; p++) {
			var frac = p / 4;
			var taps = new Float64Array(TP_TAPS);
			var sum = 0;
			for (var k = 0; k < TP_TAPS; k++) {
				var x = (k - (TP_HALF - 1)) - frac;
				var sinc = Math.abs(x) < 1e-12 ? 1.0 : Math.sin(Math.PI * x) / (Math.PI * x);
				// Blackman-Harris-like smooth Kaiser/Hann window across 12 taps
				var wPos = (k + 0.5 - frac) / TP_TAPS;
				var win = wPos >= 0 && wPos <= 1 ? (0.5 - 0.5 * Math.cos(TWO_PI * wPos)) : 0;
				taps[k] = sinc * win;
				sum += taps[k];
			}
			var inv = sum !== 0 ? 1 / sum : 1;
			for (var j = 0; j < TP_TAPS; j++) taps[j] *= inv;
			phases.push(taps);
		}
		return phases;
	})();

	function channelTruePeakLinear(buf) {
		var n = buf ? buf.length : 0;
		if (n === 0) return 0;
		var pk = 0;
		for (var i = 0; i < n; i++) {
			var a0 = Math.abs(buf[i]);
			if (a0 > pk) pk = a0;
		}
		for (var idx = 0; idx < n; idx++) {
			for (var p = 0; p < 3; p++) {
				var taps = TP_PHASES[p];
				var acc = 0;
				for (var k = 0; k < TP_TAPS; k++) {
					var sIdx = idx + (k - (TP_HALF - 1));
					if (sIdx >= 0 && sIdx < n) {
						acc += buf[sIdx] * taps[k];
					}
				}
				var ap = Math.abs(acc);
				if (ap > pk) pk = ap;
			}
		}
		return pk;
	}

	function truePeakLinear(left, right) {
		var pkL = channelTruePeakLinear(left);
		var pkR = right ? channelTruePeakLinear(right) : 0;
		return Math.max(pkL, pkR);
	}

	function truePeakDb(left, right) {
		return linearToDb(truePeakLinear(left, right));
	}

	function crestDb(left, right) {
		var c = peakDb(left, right) - rmsDb(left, right);
		return Number.isFinite(c) && c > 0 ? c : 0;
	}

	function stereoWidthPct(left, right) {
		if (!left || !right || left.length === 0) return 0;
		var n = Math.min(left.length, right.length);
		var midSq = 0;
		var sideSq = 0;
		for (var i = 0; i < n; i++) {
			var m = (left[i] + right[i]) * 0.5;
			var s = (left[i] - right[i]) * 0.5;
			midSq += m * m;
			sideSq += s * s;
		}
		if (midSq < 1e-12 && sideSq < 1e-12) return 0;
		return clamp(Math.sqrt(sideSq / Math.max(1e-9, midSq)) * 100, 0, 160);
	}

	function phaseCorrelation(left, right) {
		if (!left || !right || left.length === 0) return 0;
		var n = Math.min(left.length, right.length);
		var num = 0;
		var lSq = 0;
		var rSq = 0;
		for (var i = 0; i < n; i++) {
			var l = left[i];
			var r = right[i];
			num += l * r;
			lSq += l * l;
			rSq += r * r;
		}
		var denom = Math.sqrt(lSq * rSq);
		if (denom < 1e-12) return 0;
		return clamp(num / denom, -1, 1);
	}

	function matchRmsStereo(left, right, targetRms, maxBoostDb) {
		var n = left ? left.length : 0;
		var rIn = right || left;
		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		if (n === 0) return { left: outL, right: outR, gain: 1 };
		var curRms = rmsLinear(left, rIn);
		var maxGain = dbToLinear(maxBoostDb === undefined ? 12 : maxBoostDb);
		var gain = curRms > 1e-6 ? Math.min(maxGain, Math.max(0, targetRms) / curRms) : 1;
		for (var i = 0; i < n; i++) {
			outL[i] = left[i] * gain;
			outR[i] = rIn[i] * gain;
		}
		return { left: outL, right: outR, gain: gain };
	}

	// ITU-R BS.1770-4 K-weighting biquad coefficients for arbitrary sample rate
	function kWeightCoeffs(sr) {
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		// Stage 1: head-related high-shelf pre-filter
		var f1 = 1681.974450955533;
		var G1 = 3.999843853973347;
		var Q1 = 0.7071752369554196;
		var K1 = Math.tan((Math.PI * f1) / sampleRate);
		var Vh = Math.pow(10, G1 / 20);
		var Vb = Math.pow(Vh, 0.4996667741545416);
		var a0_1 = 1 + K1 / Q1 + K1 * K1;
		var stage1 = {
			b0: (Vh + (Vb * K1) / Q1 + K1 * K1) / a0_1,
			b1: (2 * (K1 * K1 - Vh)) / a0_1,
			b2: (Vh - (Vb * K1) / Q1 + K1 * K1) / a0_1,
			a1: (2 * (K1 * K1 - 1)) / a0_1,
			a2: (1 - K1 / Q1 + K1 * K1) / a0_1
		};
		// Stage 2: Revised Low-frequency B-curve (RLB) 2nd-order high-pass
		var f2 = 38.13547087602444;
		var Q2 = 0.5003270373238773;
		var K2 = Math.tan((Math.PI * f2) / sampleRate);
		var a0_2 = 1 + K2 / Q2 + K2 * K2;
		var stage2 = {
			b0: 1 / a0_2,
			b1: -2 / a0_2,
			b2: 1 / a0_2,
			a1: (2 * (K2 * K2 - 1)) / a0_2,
			a2: (1 - K2 / Q2 + K2 * K2) / a0_2
		};
		return { stage1: stage1, stage2: stage2 };
	}

	function kWeightStereo(left, right, sr) {
		var kw = kWeightCoeffs(sr);
		var kl = applyBiquadMono(left || new Float32Array(0), kw.stage1, 0);
		applyBiquadInPlace(kl, kw.stage2);
		if (!right) {
			return { left: kl, right: null };
		}
		var kr = applyBiquadMono(right, kw.stage1, 0);
		applyBiquadInPlace(kr, kw.stage2);
		return { left: kl, right: kr };
	}

	function buildChannelPowerPrefix(kl, kr) {
		var n = kl.length;
		var prefix = new Float64Array(n + 1);
		if (kr && kr.length === n) {
			for (var i = 0; i < n; i++) {
				var l = kl[i];
				var r = kr[i];
				prefix[i + 1] = prefix[i] + l * l + r * r;
			}
		} else {
			for (var j = 0; j < n; j++) {
				var x = kl[j];
				prefix[j + 1] = prefix[j] + x * x;
			}
		}
		return prefix;
	}

	function lufsShortTermSeries(left, right, sr) {
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		if (!left || left.length === 0) return new Float32Array([-100]);
		var kw = kWeightStereo(left, right, sampleRate);
		var n = kw.left.length;
		var win = Math.max(1, Math.round(3.0 * sampleRate));
		var hop = Math.max(1, Math.round(0.1 * sampleRate));
		var prefix = buildChannelPowerPrefix(kw.left, kw.right);
		if (n <= win) {
			var msAll = prefix[n] / n;
			var lk = msAll > 1e-12 ? -0.691 + 10 * Math.log10(msAll) : -100;
			return new Float32Array([Math.max(-100, lk)]);
		}
		var vals = [];
		for (var start = 0; start + win <= n; start += hop) {
			var ms = (prefix[start + win] - prefix[start]) / win;
			vals.push(ms > 1e-12 ? Math.max(-100, -0.691 + 10 * Math.log10(ms)) : -100);
		}
		return Float32Array.from(vals);
	}

	function lufsShortTerm(left, right, sr) {
		var series = lufsShortTermSeries(left, right, sr);
		var mx = -100;
		for (var i = 0; i < series.length; i++) {
			if (series[i] > mx) mx = series[i];
		}
		return mx;
	}

	// ITU-R BS.1770-4 gated integrated loudness (400 ms blocks, 75% overlap, -70 LKFS abs, -10 LU rel).
	// Mono input (right omitted/null) sums single channel -> 1 kHz 0 dBFS sine ~= -3.01 LKFS.
	// Stereo input (left, right) sums G_L*z_L + G_R*z_R (G=1.0) -> dual-mono 0 dBFS ~= 0.0 LKFS, L-only ~= -3.01 LKFS.
	function lufsIntegrated(left, right, sr) {
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		if (!left || left.length === 0) return -100;
		var kw = kWeightStereo(left, right, sampleRate);
		var n = kw.left.length;
		var blockLen = Math.max(1, Math.round(0.4 * sampleRate));
		var hopLen = Math.max(1, Math.round(0.1 * sampleRate));
		var prefix = buildChannelPowerPrefix(kw.left, kw.right);

		if (n < blockLen) {
			var msShort = prefix[n] / n;
			var lkShort = msShort > 1e-12 ? -0.691 + 10 * Math.log10(msShort) : -100;
			return lkShort < -70 ? -100 : lkShort;
		}

		var absGatePow = Math.pow(10, (-70 + 0.691) / 10);
		var passedAbs = [];
		var sumAbs = 0;
		for (var start = 0; start + blockLen <= n; start += hopLen) {
			var z = (prefix[start + blockLen] - prefix[start]) / blockLen;
			if (z > absGatePow) {
				passedAbs.push(z);
				sumAbs += z;
			}
		}
		if (passedAbs.length === 0) return -100;

		var gammaR = -0.691 + 10 * Math.log10(sumAbs / passedAbs.length) - 10.0;
		var relGatePow = Math.pow(10, (gammaR + 0.691) / 10);
		var sumRel = 0;
		var cntRel = 0;
		for (var i = 0; i < passedAbs.length; i++) {
			if (passedAbs[i] > relGatePow) {
				sumRel += passedAbs[i];
				cntRel++;
			}
		}
		if (cntRel === 0) return -100;
		var lufs = -0.691 + 10 * Math.log10(sumRel / cntRel);
		return Number.isFinite(lufs) ? Math.max(-100, lufs) : -100;
	}

	// Spectral utilities
	var hannCache = new Map();
	function hannWindow(n) {
		var len = Math.max(1, Math.round(n || 0));
		if (len <= 1) return new Float32Array([1]);
		if (hannCache.has(len)) return hannCache.get(len);
		var win = new Float32Array(len);
		var denom = len - 1;
		for (var i = 0; i < len; i++) {
			win[i] = 0.5 * (1 - Math.cos((TWO_PI * i) / denom));
		}
		if (hannCache.size < 32) hannCache.set(len, win);
		return win;
	}

	function nextPow2(x) {
		var p = 1;
		while (p < x) p <<= 1;
		return p;
	}

	// In-place iterative radix-2 Cooley-Tukey FFT on Float64Array/Float32Array re, im.
	function fftRadix2(re, im, inverse) {
		var n = re.length;
		if (n <= 1) return;
		// Bit-reversal permutation
		for (var i = 1, j = 0; i < n; i++) {
			var bit = n >> 1;
			for (; j & bit; bit >>= 1) j ^= bit;
			j ^= bit;
			if (i < j) {
				var tr = re[i]; re[i] = re[j]; re[j] = tr;
				var ti = im[i]; im[i] = im[j]; im[j] = ti;
			}
		}
		var sign = inverse ? 1 : -1;
		for (var len = 2; len <= n; len <<= 1) {
			var ang = (sign * TWO_PI) / len;
			var wStepR = Math.cos(ang);
			var wStepI = Math.sin(ang);
			var half = len >> 1;
			for (var start = 0; start < n; start += len) {
				var wr = 1;
				var wi = 0;
				for (var k = 0; k < half; k++) {
					var i1 = start + k;
					var i2 = i1 + half;
					var vr = re[i2] * wr - im[i2] * wi;
					var vi = re[i2] * wi + im[i2] * wr;
					re[i2] = re[i1] - vr;
					im[i2] = im[i1] - vi;
					re[i1] += vr;
					im[i1] += vi;
					var nextWr = wr * wStepR - wi * wStepI;
					wi = wr * wStepI + wi * wStepR;
					wr = nextWr;
				}
			}
		}
		if (inverse) {
			var invN = 1 / n;
			for (var m = 0; m < n; m++) {
				re[m] *= invN;
				im[m] *= invN;
			}
		}
	}

	function hannFft(frame) {
		var len = frame ? frame.length : 0;
		if (len === 0) return new Float32Array(0);
		var fftSize = nextPow2(Math.max(2, len));
		var win = hannWindow(len);
		var re = new Float64Array(fftSize);
		var im = new Float64Array(fftSize);
		var winSum = 0;
		for (var i = 0; i < len; i++) {
			var w = win[i];
			re[i] = frame[i] * w;
			winSum += w;
		}
		fftRadix2(re, im, false);
		var bins = (fftSize >> 1) + 1;
		var mags = new Float32Array(bins);
		var norm = winSum > 1e-9 ? 2 / winSum : 1;
		for (var k = 0; k < bins; k++) {
			var m = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * norm;
			if (k === 0 || k === bins - 1) m *= 0.5;
			mags[k] = m;
		}
		return mags;
	}

	// Hann-windowed exact-frequency Goertzel DTFT magnitude in dB (fixes ear trainer quirk #9).
	function goertzelDb(samples, targetHz, sr) {
		var n = samples ? samples.length : 0;
		if (n === 0) return -85.0;
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var f = clamp(Number(targetHz) || 1000, 1, sampleRate * 0.495);
		var win = hannWindow(n);
		var w = (TWO_PI * f) / sampleRate;
		var cosW = Math.cos(w);
		var coeff = 2 * cosW;
		var s0 = 0, s1 = 0, s2 = 0;
		var winSum = 0;
		for (var i = 0; i < n; i++) {
			var wi = win[i];
			winSum += wi;
			s0 = samples[i] * wi + coeff * s1 - s2;
			s2 = s1;
			s1 = s0;
		}
		var power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
		var norm = winSum > 1e-9 ? winSum * 0.5 : n * 0.25;
		var mag = Math.sqrt(Math.max(0, power)) / norm;
		return Math.max(-85.0, 20 * Math.log10(Math.max(1e-6, mag)));
	}

	// Multi-frame Hann-windowed pink-tilted 10-band profile matching ear trainer §3.4.
	function analyzeAudioProfile(left, right, name, sr) {
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var lBuf = left || new Float32Array(0);
		var rBuf = right || lBuf;
		var n = Math.min(lBuf.length, rBuf.length);
		var rmsVal = rmsDb(lBuf, rBuf);
		var pkVal = peakDb(lBuf, rBuf);
		var tpVal = truePeakDb(lBuf, rBuf);
		var crVal = Math.max(0, pkVal - rmsVal);
		var wPct = stereoWidthPct(lBuf, rBuf);
		var corr = phaseCorrelation(lBuf, rBuf);
		var lufs = lufsIntegrated(lBuf, right ? rBuf : null, sampleRate);

		var mono = new Float32Array(n);
		for (var i = 0; i < n; i++) mono[i] = (lBuf[i] + rBuf[i]) * 0.5;

		var winLen = Math.min(n, 8192);
		var starts = [];
		if (n === 0) {
			starts = [];
		} else if (n <= winLen) {
			starts = [0];
		} else {
			var maxFrames = 12;
			var span = n - winLen;
			var numFrames = Math.min(maxFrames, Math.max(3, Math.floor(span / (winLen * 0.5)) + 1));
			for (var fi = 0; fi < numFrames; fi++) {
				starts.push(Math.round((span * fi) / Math.max(1, numFrames - 1)));
			}
		}

		var rawBands = {};
		var tilted = [];
		for (var bi = 0; bi < ISO_BANDS_HZ.length; bi++) {
			var fHz = ISO_BANDS_HZ[bi];
			var powSum = 0;
			if (starts.length > 0) {
				for (var sIdx = 0; sIdx < starts.length; sIdx++) {
					var st = starts[sIdx];
					var slice = mono.subarray(st, st + winLen);
					var db = goertzelDb(slice, fHz, sampleRate);
					powSum += Math.pow(10, db / 10);
				}
				var avgDb = 10 * Math.log10(Math.max(1e-12, powSum / starts.length));
				var tilt = 3.0 * Math.log2(Math.max(31.0, fHz) / 500.0);
				tilted.push(avgDb + tilt);
			} else {
				tilted.push(0);
			}
		}

		var meanTilt = 0;
		for (var m = 0; m < tilted.length; m++) meanTilt += tilted[m];
		meanTilt /= Math.max(1, tilted.length);

		for (var bk = 0; bk < ISO_BANDS_HZ.length; bk++) {
			rawBands[ISO_BANDS_HZ[bk]] = Number((tilted[bk] - meanTilt).toFixed(2));
		}

		return {
			name: name || "clip",
			bands: rawBands,
			rms_db: Number(rmsVal.toFixed(2)),
			peak_db: Number(pkVal.toFixed(2)),
			true_peak_db: Number(tpVal.toFixed(2)),
			crest_db: Number(crVal.toFixed(2)),
			width_pct: Number(wPct.toFixed(1)),
			corr: Number(corr.toFixed(3)),
			lufs: Number(lufs.toFixed(2))
		};
	}

	// Linked stereo feed-forward compressor (optional soft knee & auto RMS makeup).
	function applyCompressorStereo(left, right, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var n = left ? left.length : 0;
		var rIn = right || left;
		var sr = Math.max(8000, Number(o.sr) || 48000);
		var attackMs = Math.max(0.1, Number(o.attackMs) || 15);
		var releaseMs = Math.max(2.0, Number(o.releaseMs) || 150);
		var threshDb = Number.isFinite(Number(o.threshDb)) ? Number(o.threshDb) : -18;
		var ratio = Math.max(1.0, Number(o.ratio) || 4.0);
		var kneeDb = Math.max(0, Number(o.kneeDb) || 0);
		var makeupDb = Number.isFinite(Number(o.makeupDb)) ? Number(o.makeupDb) : 0;
		var autoMakeup = Boolean(o.autoMakeup);

		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		var grEnv = new Float32Array(n);
		if (n === 0) return { left: outL, right: outR, grEnvelope: grEnv, peakGrDb: 0 };

		var attA = Math.exp(-1 / (attackMs * 0.001 * sr));
		var relA = Math.exp(-1 / (releaseMs * 0.001 * sr));
		var slope = 1 - 1 / ratio;
		var env = 0;
		var peakGr = 0;
		var makeupLin = autoMakeup ? 1 : dbToLinear(makeupDb);

		for (var i = 0; i < n; i++) {
			var lx = left[i];
			var rx = rIn[i];
			var det = Math.max(Math.abs(lx), Math.abs(rx));
			var coeff = det > env ? attA : relA;
			env = coeff * env + (1 - coeff) * det;
			var lvlDb = linearToDb(env);
			var grDb = 0;
			var diff = lvlDb - threshDb;
			if (kneeDb <= 0 || 2 * diff > kneeDb) {
				if (diff > 0) grDb = diff * slope;
			} else if (2 * diff >= -kneeDb) {
				var d = diff + kneeDb * 0.5;
				grDb = (slope * d * d) / (2 * kneeDb);
			}
			if (grDb > peakGr) peakGr = grDb;
			grEnv[i] = grDb;
			var g = Math.pow(10, -grDb / 20) * makeupLin;
			outL[i] = lx * g;
			outR[i] = rx * g;
		}

		if (autoMakeup) {
			var targetRms = rmsLinear(left, rIn);
			var matched = matchRmsStereo(outL, outR, targetRms, 12.0);
			outL = matched.left;
			outR = matched.right;
		}

		return {
			left: outL,
			right: outR,
			grEnvelope: grEnv,
			peakGrDb: Number(peakGr.toFixed(2))
		};
	}

	function applyGateStereo(left, right, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var n = left ? left.length : 0;
		var rIn = right || left;
		var sr = Math.max(8000, Number(o.sr) || 48000);
		var threshDb = Number.isFinite(Number(o.threshDb)) ? Number(o.threshDb) : -40;
		var depthDb = Math.abs(Number.isFinite(Number(o.depthDb)) ? Number(o.depthDb) : 20);
		var attackMs = Math.max(0.1, Number(o.attackMs) || 5);
		var holdMs = Math.max(0, Number(o.holdMs) || 50);
		var releaseMs = Math.max(2.0, Number(o.releaseMs) || 200);

		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		var gainEnv = new Float32Array(n);
		if (n === 0) return { left: outL, right: outR, gainEnvelope: gainEnv };

		var attA = Math.exp(-1 / (attackMs * 0.001 * sr));
		var relA = Math.exp(-1 / (releaseMs * 0.001 * sr));
		var holdSamples = Math.round(holdMs * 0.001 * sr);
		var closedGain = dbToLinear(-depthDb);
		var holdCounter = 0;
		var gain = closedGain;

		for (var i = 0; i < n; i++) {
			var lx = left[i];
			var rx = rIn[i];
			var detDb = linearToDb(Math.max(Math.abs(lx), Math.abs(rx)));
			var targetGain;
			if (detDb >= threshDb) {
				holdCounter = holdSamples;
				targetGain = 1.0;
			} else if (holdCounter > 0) {
				holdCounter--;
				targetGain = 1.0;
			} else {
				targetGain = closedGain;
			}
			var coeff = targetGain > gain ? attA : relA;
			gain = coeff * gain + (1 - coeff) * targetGain;
			gainEnv[i] = gain;
			outL[i] = lx * gain;
			outR[i] = rx * gain;
		}
		return { left: outL, right: outR, gainEnvelope: gainEnv };
	}

	// Schroeder/Moorer stereo comb + allpass diffuse reverb (fixes ear trainer quirk #7).
	function applySmoothReverbStereo(left, right, sr, cfg) {
		var n = left.length;
		var wetMix = cfg.wet;
		var feedback = cfg.feedback;
		var damp = cfg.damp;
		var preDelay = Math.max(0, Math.round(cfg.preDelayMs * 0.001 * sr));
		var combDelaysL = cfg.combsMs.map(function (ms) { return Math.max(32, Math.round(ms * 0.001 * sr)); });
		var spread = Math.max(11, Math.round(0.0029 * sr));
		var combDelaysR = combDelaysL.map(function (d, idx) { return d + spread + idx * 7; });
		var apDelaysL = [Math.round(0.0051 * sr), Math.round(0.0017 * sr)];
		var apDelaysR = [Math.round(0.0055 * sr), Math.round(0.0021 * sr)];

		function runChannel(input, cDelays, aDelays) {
			var combs = cDelays.map(function (d) {
				return { buf: new Float32Array(d), idx: 0, lp: 0, len: d };
			});
			var aps = aDelays.map(function (d) {
				return { buf: new Float32Array(Math.max(8, d)), idx: 0, len: Math.max(8, d) };
			});
			var wet = new Float32Array(n);
			for (var i = 0; i < n; i++) {
				var x = i >= preDelay ? input[i - preDelay] : 0;
				var sum = 0;
				for (var c = 0; c < combs.length; c++) {
					var cb = combs[c];
					var delayed = cb.buf[cb.idx];
					cb.lp = delayed * (1 - damp) + cb.lp * damp;
					cb.buf[cb.idx] = x + cb.lp * feedback;
					cb.idx = (cb.idx + 1) % cb.len;
					sum += delayed;
				}
				var sig = sum / combs.length;
				for (var a = 0; a < aps.length; a++) {
					var ap = aps[a];
					var bufOut = ap.buf[ap.idx];
					var apIn = sig + bufOut * 0.5;
					ap.buf[ap.idx] = apIn;
					ap.idx = (ap.idx + 1) % ap.len;
					sig = bufOut - apIn * 0.5;
				}
				wet[i] = sig;
			}
			return wet;
		}

		var monoIn = new Float32Array(n);
		for (var i = 0; i < n; i++) monoIn[i] = (left[i] + right[i]) * 0.5;
		var wetL = runChannel(monoIn, combDelaysL, apDelaysL);
		var wetR = runChannel(monoIn, combDelaysR, apDelaysR);
		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		var dryG = 1 - wetMix * 0.35;
		for (var j = 0; j < n; j++) {
			outL[j] = left[j] * dryG + wetL[j] * wetMix * 1.4;
			outR[j] = right[j] * dryG + wetR[j] * wetMix * 1.4;
		}
		return { left: outL, right: outR };
	}

	// Single-pole allpass phase decorrelator for clean non-comb stereo widening (fixes quirk #8).
	function applyAllpassChain(buf, coeffs) {
		var out = Float32Array.from(buf);
		for (var ci = 0; ci < coeffs.length; ci++) {
			var a = coeffs[ci];
			var x1 = 0;
			var y1 = 0;
			for (var i = 0; i < out.length; i++) {
				var x = out[i];
				var y = -a * x + x1 + a * y1;
				x1 = x;
				y1 = y;
				out[i] = y;
			}
		}
		return out;
	}

	var SPATIAL_PAN_MAP = {
		pan_l100: -1.0,
		pan_l55: -0.55,
		pan_r55: 0.55,
		pan_r100: 1.0
	};

	function applySpatialStereo(left, right, opt, sr) {
		var n = left ? left.length : 0;
		var rIn = right || left;
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var optId = typeof opt === "string" ? opt : (opt && opt.id ? opt.id : "ph_mono");
		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		if (n === 0) return { left: outL, right: outR };
		var refRms = rmsLinear(left, rIn);

		if (Object.prototype.hasOwnProperty.call(SPATIAL_PAN_MAP, optId)) {
			var pan = (opt && typeof opt === "object" && typeof opt.pan === "number") ? clamp(opt.pan, -1, 1) : SPATIAL_PAN_MAP[optId];
			var angle = ((pan + 1) * Math.PI) / 4;
			var gl = Math.cos(angle) * Math.SQRT2;
			var gr = Math.sin(angle) * Math.SQRT2;
			for (var pi = 0; pi < n; pi++) {
				var mono = (left[pi] + rIn[pi]) * 0.5;
				outL[pi] = mono * gl;
				outR[pi] = mono * gr;
			}
			return { left: outL, right: outR };
		}

		if (optId === "rev_slap") {
			var d = Math.max(1, Math.round(0.125 * sampleRate));
			var rOff = Math.round(0.00249 * sampleRate);
			for (var si = 0; si < n; si++) {
				var il = si - d;
				var ir = si - d - rOff;
				outL[si] = left[si] + (il >= 0 ? 0.52 * left[il] : 0);
				outR[si] = rIn[si] + (ir >= 0 ? 0.52 * rIn[ir] : 0);
			}
			var slm = matchRmsStereo(outL, outR, refRms, 12);
			return { left: slm.left, right: slm.right };
		}

		if (optId === "rev_room") {
			var rr = applySmoothReverbStereo(left, rIn, sampleRate, {
				wet: 0.52,
				feedback: 0.72,
				damp: 0.40,
				preDelayMs: 8,
				combsMs: [21.3, 25.1, 29.7, 33.9]
			});
			var rrm = matchRmsStereo(rr.left, rr.right, refRms, 12);
			return { left: rrm.left, right: rrm.right };
		}

		if (optId === "rev_plate") {
			var rp = applySmoothReverbStereo(left, rIn, sampleRate, {
				wet: 0.58,
				feedback: 0.84,
				damp: 0.24,
				preDelayMs: 14,
				combsMs: [29.7, 37.1, 41.1, 43.7]
			});
			var rpm = matchRmsStereo(rp.left, rp.right, refRms, 12);
			return { left: rpm.left, right: rpm.right };
		}

		if (optId === "rev_hall") {
			var rh = applySmoothReverbStereo(left, rIn, sampleRate, {
				wet: 0.68,
				feedback: 0.90,
				damp: 0.34,
				preDelayMs: 28,
				combsMs: [43.3, 52.1, 61.7, 73.1]
			});
			var rhm = matchRmsStereo(rh.left, rh.right, refRms, 12);
			return { left: rhm.left, right: rhm.right };
		}

		if (optId === "ph_mono") {
			for (var mi = 0; mi < n; mi++) {
				var m = (left[mi] + rIn[mi]) * 0.5;
				outL[mi] = m;
				outR[mi] = m;
			}
			return { left: outL, right: outR };
		}

		if (optId === "ph_wide") {
			// Clean M/S boost + Hilbert-like allpass phase shift (zero comb notches)
			var midArr = new Float32Array(n);
			for (var wi = 0; wi < n; wi++) midArr[wi] = (left[wi] + rIn[wi]) * 0.5;
			var apSide = applyAllpassChain(midArr, [0.35, 0.72, -0.45, 0.84]);
			for (var wj = 0; wj < n; wj++) {
				var mid = midArr[wj];
				var origSide = (left[wj] - rIn[wj]) * 0.5;
				var side = origSide * 2.2 + apSide[wj] * 0.55;
				outL[wj] = mid + side;
				outR[wj] = mid - side;
			}
			var wm = matchRmsStereo(outL, outR, refRms, 12);
			return { left: wm.left, right: wm.right };
		}

		if (optId === "ph_haas") {
			var hd = Math.max(1, Math.round(0.0045 * sampleRate));
			for (var hi = 0; hi < n; hi++) {
				var hm = (left[hi] + rIn[hi]) * 0.5;
				var srcIdx = (hi - hd + n) % n;
				var hDelayed = (left[srcIdx] + rIn[srcIdx]) * 0.5;
				outL[hi] = hm;
				outR[hi] = hDelayed;
			}
			return { left: outL, right: outR };
		}

		if (optId === "ph_invert") {
			for (var ii = 0; ii < n; ii++) {
				outL[ii] = left[ii];
				outR[ii] = -rIn[ii];
			}
			return { left: outL, right: outR };
		}

		// Unknown id -> dry copy
		return { left: Float32Array.from(left), right: Float32Array.from(rIn) };
	}

	// All 6 audio artifact defects scale monotonically with snrDb (-32 subtle .. -16 severe),
	// and edit_click matches RMS by default (fixes ear trainer quirks #5 and #6).
	function applyArtifactStereo(left, right, artId, snrDb, sr, opts) {
		var n = left ? left.length : 0;
		var rIn = right || left;
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var snr = Number.isFinite(Number(snrDb)) ? Number(snrDb) : -24;
		var o = opts && typeof opts === "object" ? opts : {};
		var doMatchRms = o.matchRms !== false;
		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		if (n === 0) return { left: outL, right: outR };

		var refRms = rmsLinear(left, rIn);
		// Monotonic severity factor: -32 dB -> ~0.33, -24 dB -> ~0.60, -16 dB -> ~0.87
		var sev = clamp((snr + 42) / 30, 0.08, 1.8);

		if (artId === "hard_clip") {
			var drive = 1.15 + Math.pow(10, (snr + 32) / 24) * 1.15;
			var ceil = Math.max(0.03, refRms * clamp(2.4 - sev * 1.45, 0.38, 2.35));
			for (var ci = 0; ci < n; ci++) {
				outL[ci] = clamp(left[ci] * drive, -ceil, ceil);
				outR[ci] = clamp(rIn[ci] * drive, -ceil, ceil);
			}
			var hcm = doMatchRms ? matchRmsStereo(outL, outR, refRms, 12) : { left: outL, right: outR };
			return { left: hcm.left, right: hcm.right };
		}

		if (artId === "tube_sat") {
			var tDrive = 1.2 + Math.pow(10, (snr + 32) / 20) * 1.05;
			var asym = 0.04 + sev * 0.14;
			var norm = Math.tanh(tDrive) || 1;
			var bias = Math.tanh(asym);
			for (var ti = 0; ti < n; ti++) {
				outL[ti] = (Math.tanh(left[ti] * tDrive + asym) - bias) / norm;
				outR[ti] = (Math.tanh(rIn[ti] * tDrive + asym) - bias) / norm;
			}
			var tm = doMatchRms ? matchRmsStereo(outL, outR, refRms, 12) : { left: outL, right: outR };
			return { left: tm.left, right: tm.right };
		}

		if (artId === "hum_60") {
			var humAmp = Math.max(1e-4, refRms) * dbToLinear(snr);
			for (var hi = 0; hi < n; hi++) {
				var t = hi / sampleRate;
				var hum = humAmp * (
					0.65 * Math.sin(TWO_PI * 60 * t) +
					0.25 * Math.sin(TWO_PI * 120 * t) +
					0.15 * Math.sin(TWO_PI * 180 * t)
				);
				outL[hi] = left[hi] + hum;
				outR[hi] = rIn[hi] + hum;
			}
			var hm = doMatchRms ? matchRmsStereo(outL, outR, refRms, 12) : { left: outL, right: outR };
			return { left: hm.left, right: hm.right };
		}

		if (artId === "tape_hiss") {
			var hissAmp = Math.max(1e-4, refRms) * dbToLinear(snr - 2.0);
			var wL = whiteNoise(n, 404);
			var wR = whiteNoise(n, 904);
			var prevL = 0;
			var prevR = 0;
			for (var ni = 0; ni < n; ni++) {
				var wl = wL[ni];
				var wr = wR[ni];
				outL[ni] = left[ni] + (wl - 0.7 * prevL) * hissAmp;
				outR[ni] = rIn[ni] + (wr - 0.7 * prevR) * hissAmp;
				prevL = wl;
				prevR = wr;
			}
			var nm = doMatchRms ? matchRmsStereo(outL, outR, refRms, 12) : { left: outL, right: outR };
			return { left: nm.left, right: nm.right };
		}

		if (artId === "edit_click") {
			for (var ei = 0; ei < n; ei++) {
				outL[ei] = left[ei];
				outR[ei] = rIn[ei];
			}
			var step = Math.max(4000, Math.round(sampleRate * 0.54));
			var spikeScale = dbToLinear((snr + 16) * 0.5);
			var spike = Math.max(0.06 * spikeScale, refRms * 4.2 * spikeScale);
			var startIdx = Math.min(1800, Math.floor(n * 0.1));
			for (var idx = startIdx; idx < n - 1; idx += step) {
				outL[idx] = clamp(spike, -1.5, 1.5);
				outR[idx] = clamp(spike, -1.5, 1.5);
				outL[idx + 1] = clamp(-0.85 * spike, -1.5, 1.5);
				outR[idx + 1] = clamp(-0.85 * spike, -1.5, 1.5);
			}
			var em = doMatchRms ? matchRmsStereo(outL, outR, refRms, 12) : { left: outL, right: outR };
			return { left: em.left, right: em.right };
		}

		if (artId === "comb_phase") {
			var d = Math.max(1, Math.round(0.0016 * sampleRate));
			var mix = clamp(0.14 + 0.80 * dbToLinear((snr + 16) * 0.55), 0.12, 0.95);
			for (var ki = 0; ki < n; ki++) {
				var pIdx = (ki - d + n) % n;
				outL[ki] = (left[ki] + mix * left[pIdx]) / (1 + mix * 0.5);
				outR[ki] = (rIn[ki] + mix * rIn[pIdx]) / (1 + mix * 0.5);
			}
			var km = doMatchRms ? matchRmsStereo(outL, outR, refRms, 12) : { left: outL, right: outR };
			return { left: km.left, right: km.right };
		}

		return { left: Float32Array.from(left), right: Float32Array.from(rIn) };
	}

	D.ISO_BANDS_HZ = ISO_BANDS_HZ;
	D.dbToLinear = dbToLinear;
	D.linearToDb = linearToDb;
	D.mulberry32 = mulberry32;
	D.biquadCoeffs = biquadCoeffs;
	D.biquadMagDb = biquadMagDb;
	D.applyBiquadMono = applyBiquadMono;
	D.applyBiquadInPlace = applyBiquadInPlace;
	D.applyBiquadStereo = applyBiquadStereo;
	D.circularCrossfadeStereo = circularCrossfadeStereo;
	D.whiteNoise = whiteNoise;
	D.pinkNoise = pinkNoise;
	D.rmsLinear = rmsLinear;
	D.rmsDb = rmsDb;
	D.peakLinear = peakLinear;
	D.peakDb = peakDb;
	D.truePeakLinear = truePeakLinear;
	D.truePeakDb = truePeakDb;
	D.crestDb = crestDb;
	D.stereoWidthPct = stereoWidthPct;
	D.phaseCorrelation = phaseCorrelation;
	D.matchRmsStereo = matchRmsStereo;
	D.kWeightCoeffs = kWeightCoeffs;
	D.kWeightStereo = kWeightStereo;
	D.lufsShortTermSeries = lufsShortTermSeries;
	D.lufsShortTerm = lufsShortTerm;
	D.lufsIntegrated = lufsIntegrated;
	D.lufsK = lufsIntegrated;
	D.hannWindow = hannWindow;
	D.nextPow2 = nextPow2;
	D.fftRadix2 = fftRadix2;
	D.hannFft = hannFft;
	D.goertzelDb = goertzelDb;
	D.analyzeAudioProfile = analyzeAudioProfile;
	D.applyCompressorStereo = applyCompressorStereo;
	D.applyGateStereo = applyGateStereo;
	D.applySpatialStereo = applySpatialStereo;
	D.applyArtifactStereo = applyArtifactStereo;

	SF.modules.dsp = D;
})(SF.dsp);
