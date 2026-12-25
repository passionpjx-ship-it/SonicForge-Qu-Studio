// src_web/34_coachAudio.js — SonicForge Qu Studio v2.2 Coach DSP Renderer & Live WebAudio Player.
// Flat JS chunk (no import/export). Reuses SF.dsp (24_dspPrimitives.js) & SF.sources (25_sourceSynth.js).
// Fixes quirks #1, #2, #5, #6, #7, #8, #9, #10, #11, #12, #13, #16, #19, #20.
var SF = globalThis.SF = globalThis.SF || {};
SF.coach = SF.coach || {};

(function initCoachAudio(C) {
	"use strict";

	var TWO_PI = Math.PI * 2;
	var HALF_PI = Math.PI * 0.5;
	var DEFAULT_SR = 44100;
	var DEFAULT_DUR = 2.4;
	var REF_TARGET_RMS = 0.18;

	var baseCache = new Map();
	var noteCache = new Map();

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function dbToLin(db) {
		if (SF.dsp && typeof SF.dsp.dbToLinear === "function") return SF.dsp.dbToLinear(db);
		return Math.pow(10, (Number(db) || 0) / 20);
	}

	function cloneStereo(left, right) {
		return {
			left: Float32Array.from(left),
			right: Float32Array.from(right || left)
		};
	}

	function softClipSafety(left, right) {
		var n = left.length;
		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		var rIn = right || left;
		for (var i = 0; i < n; i++) {
			outL[i] = 0.78 * Math.tanh(left[i] * 0.95);
			outR[i] = 0.78 * Math.tanh(rIn[i] * 0.95);
		}
		return { left: outL, right: outR };
	}

	function hardCeilingClamp(left, right, ceilVal) {
		var c = ceilVal > 0 ? ceilVal : 0.98;
		var n = left.length;
		var rIn = right || left;
		for (var i = 0; i < n; i++) {
			var lv = left[i];
			var rv = rIn[i];
			if (lv > c) left[i] = c;
			else if (lv < -c) left[i] = -c;
			if (rv > c) rIn[i] = c;
			else if (rv < -c) rIn[i] = -c;
		}
	}

	function fitStereoLength(left, right, targetN) {
		var rIn = right || left;
		var srcLen = left.length;
		if (srcLen === targetN) return cloneStereo(left, rIn);
		var outL = new Float32Array(targetN);
		var outR = new Float32Array(targetN);
		if (srcLen === 0) return { left: outL, right: outR };
		for (var i = 0; i < targetN; i++) {
			var idx = i % srcLen;
			outL[i] = left[idx];
			outR[i] = rIn[idx];
		}
		return { left: outL, right: outR };
	}

	function applyResampleLinearStereo(srcL, srcR, srcSr, dstSr) {
		if (!srcL || srcL.length === 0 || Math.abs(srcSr - dstSr) < 1) {
			return { left: Float32Array.from(srcL || []), right: Float32Array.from(srcR || srcL || []) };
		}
		var ratio = srcSr / dstSr;
		var outLen = Math.max(64, Math.round(srcL.length / ratio));
		var outL = new Float32Array(outLen);
		var outR = new Float32Array(outLen);
		var maxIdx = srcL.length - 1;
		for (var i = 0; i < outLen; i++) {
			var pos = i * ratio;
			var i0 = Math.floor(pos);
			if (i0 >= maxIdx) {
				outL[i] = srcL[maxIdx];
				outR[i] = srcR[maxIdx];
			} else {
				var frac = pos - i0;
				outL[i] = srcL[i0] + (srcL[i0 + 1] - srcL[i0]) * frac;
				outR[i] = srcR[i0] + (srcR[i0 + 1] - srcR[i0]) * frac;
			}
		}
		return { left: outL, right: outR };
	}

	function cacheGetPut(map, key, value, maxEntries) {
		map.set(key, value);
		if (map.size > maxEntries) {
			var oldest = map.keys().next().value;
			map.delete(oldest);
		}
		return value;
	}

	function normalizeSourceId(source) {
		if (!source) return "mix";
		if (typeof source === "string") {
			var s = source.toLowerCase();
			if (s === "mix" || s === "ear_trainer_4stem_mix") return "mix";
			if (s === "drums" || s === "drum_bus_groove") return "drums";
			if (s === "synth" || s === "pad" || s === "warm_pad" || s === "warm_pad_amaj7") return "synth";
			if (s === "pink" || s === "pink_noise_cal") return "pink";
			return source;
		}
		return "custom";
	}

	function getCachedStems(sr, durSec, seed) {
		var key = "stems|" + sr + "|" + Math.round(durSec * 100) + "|" + seed;
		if (baseCache.has(key)) return baseCache.get(key);
		var stems = SF.sources && typeof SF.sources.renderEarTrainerStems === "function"
			? SF.sources.renderEarTrainerStems({ durationSec: durSec, sampleRate: sr, seed: seed, bpm: 110 })
			: null;
		if (!stems) {
			var n = Math.max(64, Math.round(durSec * sr));
			var z = new Float32Array(n);
			stems = {
				kick: { left: z, right: z },
				snare: { left: z, right: z },
				hats: { left: z, right: z },
				bass: { left: z, right: z },
				keys: { left: z, right: z },
				drums: { left: z, right: z },
				mix: { left: z, right: z },
				pink: { left: z, right: z },
				synth: { left: z, right: z }
			};
		}
		return cacheGetPut(baseCache, key, stems, 12);
	}

	function getBaseSourceStereo(spec, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var sr = Math.max(8000, Math.round(o.sampleRate || DEFAULT_SR));
		var durSec = clamp(Number(o.durationSec) || DEFAULT_DUR, 0.25, 12.0);
		var seed = o.seed === undefined ? 101 : o.seed;
		var targetN = Math.max(64, Math.round(durSec * sr));

		if (spec && spec.customBuffer && spec.customBuffer.left) {
			var cb = spec.customBuffer;
			var cbSr = Number(cb.sampleRate) || sr;
			var rs = applyResampleLinearStereo(cb.left, cb.right || cb.left, cbSr, sr);
			return fitStereoLength(rs.left, rs.right, targetN);
		}

		var src = spec && spec.source !== undefined ? spec.source : "mix";
		var srcId = normalizeSourceId(src);

		if (srcId === "mix" || srcId === "drums" || srcId === "synth" || srcId === "pink") {
			var stems = getCachedStems(sr, durSec, seed);
			var pair = stems[srcId] || stems.mix;
			return fitStereoLength(pair.left, pair.right, targetN);
		}

		// Any SF.sources factory id or procedural spec object
		if (SF.sources && typeof SF.sources.renderSync === "function") {
			var keyObj = typeof src === "string" ? src : (src.id || src.engine || "custom");
			var ck = "src|" + keyObj + "|" + sr + "|" + Math.round(durSec * 100) + "|" + seed;
			if (typeof src === "string" && baseCache.has(ck)) {
				var cached = baseCache.get(ck);
				return fitStereoLength(cached.left, cached.right, targetN);
			}
			var pcm = SF.sources.renderSync(src, { durationSec: durSec, sampleRate: sr, seed: seed });
			if (typeof src === "string") cacheGetPut(baseCache, ck, pcm, 16);
			return fitStereoLength(pcm.left, pcm.right, targetN);
		}

		var fallbackStems = getCachedStems(sr, durSec, seed);
		return fitStereoLength(fallbackStems.mix.left, fallbackStems.mix.right, targetN);
	}

	function getCachedNote(freqHz, timbre, sr, durSec) {
		var f = clamp(Number(freqHz) || 440, 20, sr * 0.42);
		var mode = String(timbre || "keys").toLowerCase();
		// Quirk #1 fixed: "synth" / "pad" / "warm_pad" use true 15-harmonic detuned stereo pad!
		var normTimbre = (mode === "synth" || mode === "pad" || mode === "warm_pad") ? "synth"
			: (mode === "sine" ? "sine" : (mode === "pluck" ? "pluck" : "keys"));
		var ck = f.toFixed(2) + "|" + normTimbre + "|" + sr + "|" + Math.round(durSec * 100);
		if (noteCache.has(ck)) return noteCache.get(ck);
		var res;
		if (SF.sources && typeof SF.sources.renderNoteTimbre === "function") {
			res = SF.sources.renderNoteTimbre(f, normTimbre, { sampleRate: sr, durationSec: durSec });
		} else {
			var n = Math.max(64, Math.round(durSec * sr));
			var L = new Float32Array(n);
			for (var i = 0; i < n; i++) L[i] = 0.34 * Math.sin((TWO_PI * f * i) / sr);
			res = { left: L, right: Float32Array.from(L), sampleRate: sr, durationSec: n / sr };
		}
		return cacheGetPut(noteCache, ck, res, 72);
	}

	function applyEqStereo(left, right, type, freq, q, gainDb, sr) {
		var D = SF.dsp;
		if (!D || typeof D.biquadCoeffs !== "function" || typeof D.applyBiquadStereo !== "function") {
			return cloneStereo(left, right);
		}
		var coeffs = D.biquadCoeffs(type, freq, q, gainDb, sr);
		return D.applyBiquadStereo(left, right, coeffs, 2048);
	}

	function renderMelodicPair(rootBuf, targetBuf, targetN) {
		var outL = new Float32Array(targetN);
		var outR = new Float32Array(targetN);
		var half = Math.floor(targetN / 2);
		var fade = Math.min(Math.floor(half * 0.08), 1024);
		for (var i = 0; i < targetN; i++) {
			var isFirst = i < half;
			var localPos = isFirst ? i : (i - half);
			var segLen = isFirst ? half : (targetN - half);
			var src = isFirst ? rootBuf : targetBuf;
			var idx = i % src.left.length;
			var g = 1.0;
			if (localPos < fade) g = Math.sin((localPos / Math.max(1, fade)) * HALF_PI);
			else if (localPos >= segLen - fade) g = Math.sin(((segLen - localPos) / Math.max(1, fade)) * HALF_PI);
			outL[i] = src.left[idx] * g;
			outR[i] = src.right[idx] * g;
		}
		return { left: outL, right: outR };
	}

	function renderHarmonicPair(rootBuf, targetBuf, targetN, gain) {
		var g = Number.isFinite(Number(gain)) ? Number(gain) : 0.54;
		var outL = new Float32Array(targetN);
		var outR = new Float32Array(targetN);
		var rLen = rootBuf.left.length;
		var tLen = targetBuf.left.length;
		for (var i = 0; i < targetN; i++) {
			var ri = i % rLen;
			var ti = i % tLen;
			outL[i] = (rootBuf.left[ri] + targetBuf.left[ti]) * g;
			outR[i] = (rootBuf.right[ri] + targetBuf.right[ti]) * g;
		}
		return { left: outL, right: outR };
	}

	function computeRenderStats(left, right, sr, grEnv, peakGrDb, includeProfile) {
		var D = SF.dsp;
		var rms = D && typeof D.rmsDb === "function" ? D.rmsDb(left, right) : -140;
		var pk = D && typeof D.peakDb === "function" ? D.peakDb(left, right) : -140;
		var cr = D && typeof D.crestDb === "function" ? D.crestDb(left, right) : Math.max(0, pk - rms);
		var wp = D && typeof D.stereoWidthPct === "function" ? D.stereoWidthPct(left, right) : 0;
		var pc = D && typeof D.phaseCorrelation === "function" ? D.phaseCorrelation(left, right) : 1;
		var prof = includeProfile && D && typeof D.analyzeAudioProfile === "function"
			? D.analyzeAudioProfile(left, right, "drill", sr)
			: null;
		var env = grEnv || new Float32Array(left.length);
		return {
			left: left,
			right: right,
			sampleRate: sr,
			durationSec: left.length / sr,
			grEnvelope: env,
			peakGrDb: Number((peakGrDb || 0).toFixed(2)),
			rmsDb: Number(rms.toFixed(2)),
			peakDb: Number(pk.toFixed(2)),
			crestDb: Number(cr.toFixed(2)),
			widthPct: Number(wp.toFixed(1)),
			phaseCorr: Number(pc.toFixed(3)),
			profile: prof
		};
	}

	// Deterministic offline drill renderer covering all Coach & Quiz modes.
	function renderDrill(spec, opts) {
		var s = spec && typeof spec === "object" ? spec : {};
		var o = opts && typeof opts === "object" ? opts : {};
		var sr = Math.max(8000, Math.round(o.sampleRate || s.sampleRate || DEFAULT_SR));
		var durSec = clamp(Number(o.durationSec || s.durationSec) || DEFAULT_DUR, 0.25, 12.0);
		var seed = o.seed === undefined ? (s.seed === undefined ? 101 : s.seed) : o.seed;
		var targetN = Math.max(64, Math.round(durSec * sr));
		var mode = String(s.mode || "lesson").toLowerCase();
		var bypassed = Boolean(s.bypassed);
		var solo = Boolean(s.solo);
		var includeProfile = Boolean(o.includeProfile || mode === "refmatch");
		var D = SF.dsp;

		var outL, outR;
		var grEnv = null;
		var peakGrDb = 0;

		if (mode === "lesson") {
			var baseL = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
			var tgt = s.target || { freq: Number(s.targetFreq) || 1000, q: Number(s.q) || 2.2, mode: s.filterMode || "peaking" };
			var tFreq = Number(tgt.freq) || 1000;
			var tQ = Number(tgt.q) || 2.2;
			var isHpf = String(tgt.mode || "peaking").toLowerCase() === "highpass";
			var gDb = Number.isFinite(Number(s.gainDb)) ? Number(s.gainDb) : 12.0;

			if (bypassed) {
				outL = baseL.left;
				outR = baseL.right;
			} else if (isHpf) {
				// Quirk #13 fixed: HPF ignores peaking gain offsets in non-solo mode;
				// solo isolates the actual removed sub rumble (dry - highpass(dry)).
				var hp = applyEqStereo(baseL.left, baseL.right, "highpass", tFreq, tQ || 0.71, 0, sr);
				if (solo) {
					outL = new Float32Array(baseL.left.length);
					outR = new Float32Array(baseL.right.length);
					for (var hi = 0; hi < baseL.left.length; hi++) {
						outL[hi] = (baseL.left[hi] - hp.left[hi]) * 2.2;
						outR[hi] = (baseL.right[hi] - hp.right[hi]) * 2.2;
					}
				} else {
					outL = hp.left;
					outR = hp.right;
				}
			} else if (solo) {
				var bp = applyEqStereo(baseL.left, baseL.right, "bandpass", tFreq, Math.max(1.5, tQ), 0, sr);
				outL = bp.left;
				outR = bp.right;
				for (var bi = 0; bi < outL.length; bi++) {
					outL[bi] *= 2.3;
					outR[bi] *= 2.3;
				}
			} else {
				var pk = applyEqStereo(baseL.left, baseL.right, "peaking", tFreq, tQ, gDb, sr);
				outL = pk.left;
				outR = pk.right;
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "sweep") {
			var baseS = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
			var swCfg = (typeof C.getSweepConfig === "function")
				? C.getSweepConfig(s.difficulty || "pro")
				: { boostDb: 8.0, cutDb: -8.0, problemGainDb: 8.0, problemQ: 4.4, userQ: 3.2 };
			var pHz = Number(s.problemHz) || 400;
			var pGain = Number.isFinite(Number(s.problemGainDb)) ? Number(s.problemGainDb) : swCfg.problemGainDb;
			var pQ = Number(s.problemQ) || swCfg.problemQ;
			var uHz = Number(s.userHz) || 1000;
			var uQ = Number(s.userQ) || swCfg.userQ;
			var uBoost = Number.isFinite(Number(s.userBoostDb)) ? Number(s.userBoostDb) : swCfg.boostDb;
			var uCut = Number.isFinite(Number(s.userCutDb)) ? Number(s.userCutDb) : swCfg.cutDb;
			var stage = String(s.stage || "boost").toLowerCase();

			if (bypassed) {
				outL = baseS.left;
				outR = baseS.right;
			} else {
				// First inject the hidden problem resonance
				var prob = applyEqStereo(baseS.left, baseS.right, "peaking", pHz, pQ, pGain, sr);
				if (solo) {
					var sbp = applyEqStereo(prob.left, prob.right, "bandpass", uHz, Math.max(2.0, uQ), 0, sr);
					outL = sbp.left;
					outR = sbp.right;
					for (var sb = 0; sb < outL.length; sb++) {
						outL[sb] *= 2.3;
						outR[sb] *= 2.3;
					}
				} else if (stage === "problem_only") {
					outL = prob.left;
					outR = prob.right;
				} else {
					var eqGain = stage === "cut" ? uCut : uBoost;
					var swept = applyEqStereo(prob.left, prob.right, "peaking", uHz, uQ, eqGain, sr);
					if (stage === "boost") {
						// Safety soft-clipper so boosting directly over the hidden peak never hard-clips.
						var safe = softClipSafety(swept.left, swept.right);
						outL = safe.left;
						outR = safe.right;
					} else {
						outL = swept.left;
						outR = swept.right;
					}
				}
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "pitch") {
			var rootHz = Number(s.rootHz) || 261.63;
			var tgtHz = Number(s.targetHz) || rootHz;
			var usrHz = Number(s.userHz) || rootHz;
			var timbre = s.timbre || "keys";
			var style = String(s.style || "melodic").toLowerCase();
			var rootBuf = getCachedNote(rootHz, timbre, sr, durSec);

			if (bypassed) {
				var byp = fitStereoLength(rootBuf.left, rootBuf.right, targetN);
				outL = byp.left;
				outR = byp.right;
			} else if (style === "unison") {
				var tBufU = getCachedNote(tgtHz, timbre, sr, durSec);
				var uBufU = getCachedNote(usrHz, timbre, sr, durSec);
				if (solo) {
					var soloU = fitStereoLength(tBufU.left, tBufU.right, targetN);
					outL = soloU.left;
					outR = soloU.right;
				} else {
					var beat = renderHarmonicPair(tBufU, uBufU, targetN, 0.54);
					outL = beat.left;
					outR = beat.right;
				}
			} else {
				var tgtBuf = getCachedNote(tgtHz, timbre, sr, durSec);
				if (style === "target_only" || solo) {
					var soloP = fitStereoLength(tgtBuf.left, tgtBuf.right, targetN);
					outL = soloP.left;
					outR = soloP.right;
				} else if (style === "harmonic") {
					var harm = renderHarmonicPair(rootBuf, tgtBuf, targetN, 0.54);
					outL = harm.left;
					outR = harm.right;
				} else {
					var mel = renderMelodicPair(rootBuf, tgtBuf, targetN);
					outL = mel.left;
					outR = mel.right;
				}
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "note") {
			var noteTimbre = s.timbre || "keys";
			var freq = bypassed ? 440.0 : (Number(s.freqHz) || 440.0);
			var noteBuf = getCachedNote(freq, noteTimbre, sr, durSec);
			var nf = fitStereoLength(noteBuf.left, noteBuf.right, targetN);
			outL = nf.left;
			outR = nf.right;
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "freq") {
			var baseF = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
			var useGuess = s.auditionMode === "guess" && Number(s.guessHz) > 0;
			var fTarget = useGuess ? Number(s.guessHz) : (Number(s.targetFreq || s.targetHz) || 1000);
			var fGain = Number.isFinite(Number(s.gainDb)) ? Number(s.gainDb) : 6.0;
			var fQ = Number(s.q) || 2.87;
			if (bypassed || s.auditionMode === "flat") {
				outL = baseF.left;
				outR = baseF.right;
			} else if (solo) {
				var fbp = applyEqStereo(baseF.left, baseF.right, "bandpass", fTarget, Math.max(1.5, fQ), 0, sr);
				outL = fbp.left;
				outR = fbp.right;
				for (var fb = 0; fb < outL.length; fb++) {
					outL[fb] *= 2.3;
					outR[fb] *= 2.3;
				}
			} else {
				var fpk = applyEqStereo(baseF.left, baseF.right, "peaking", fTarget, fQ, fGain, sr);
				outL = fpk.left;
				outR = fpk.right;
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "level") {
			var sub = s.submode === "stem" ? "stem" : "delta";
			if (sub === "stem") {
				// Quirk #16 fixed: separable stems (kick, snare, hats, bass, keys) with zero kick/snare collision.
				var stems = getCachedStems(sr, durSec, seed);
				var stemKey = String(s.targetStem || "snare");
				var useStemGuess = s.auditionMode === "guess" && s.guessStem;
				var activeStem = useStemGuess ? String(s.guessStem) : stemKey;
				var activeDir = useStemGuess ? Number(s.guessStemDir || 1) : Number(s.targetStemDir || 1);
				var shiftDb = (bypassed || s.auditionMode === "flat") ? 0 : (Math.abs(Number(s.stemDeltaDb) || 3.5) * (activeDir >= 0 ? 1 : -1));
				var sLen = stems.kick.left.length;
				var tmpL = new Float32Array(sLen);
				var tmpR = new Float32Array(sLen);
				if (solo && stems[activeStem]) {
					for (var sk = 0; sk < sLen; sk++) {
						tmpL[sk] = stems[activeStem].left[sk] * 0.85;
						tmpR[sk] = stems[activeStem].right[sk] * 0.85;
					}
				} else {
					var keys = ["kick", "snare", "hats", "bass", "keys"];
					for (var ki = 0; ki < keys.length; ki++) {
						var kName = keys[ki];
						var pair = stems[kName];
						if (!pair) continue;
						var g = (kName === activeStem ? dbToLin(shiftDb) : 1.0) * 0.72;
						for (var si = 0; si < sLen; si++) {
							tmpL[si] += pair.left[si] * g;
							tmpR[si] += pair.right[si] * g;
						}
					}
				}
				var fittedS = fitStereoLength(tmpL, tmpR, targetN);
				outL = fittedS.left;
				outR = fittedS.right;
			} else {
				var baseLv = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
				var dDb = (bypassed || s.auditionMode === "flat")
					? 0
					: (s.auditionMode === "guess" && Number.isFinite(Number(s.guessDeltaDb))
						? Number(s.guessDeltaDb)
						: (Number(s.targetDeltaDb) || 0));
				var gainLin = dbToLin(dDb);
				outL = new Float32Array(baseLv.left.length);
				outR = new Float32Array(baseLv.right.length);
				for (var li = 0; li < outL.length; li++) {
					outL[li] = baseLv.left[li] * gainLin;
					outR[li] = baseLv.right[li] * gainLin;
				}
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "dynamics") {
			var dynSrc = s.source !== undefined ? s : Object.assign({}, s, { source: "drums" });
			var baseD = getBaseSourceStereo(dynSrc, { sampleRate: sr, durationSec: durSec, seed: seed });
			var profiles = (C.DYNAMICS_PROFILES || []);
			var dynId = (s.auditionMode === "guess" && s.guessDynId) ? s.guessDynId : s.targetDynId;
			var prof = profiles.find(function (p) { return p.id === dynId; }) || profiles[0] || {
				attack_ms: 15, release_ms: 140, thresh_db: -18, ratio: 4
			};
			if (bypassed || s.auditionMode === "flat") {
				outL = baseD.left;
				outR = baseD.right;
			} else if (D && typeof D.applyCompressorStereo === "function") {
				// Quirk #10 fixed: returns full per-sample grEnvelope so GR meter genuinely bounces!
				var comp = D.applyCompressorStereo(baseD.left, baseD.right, {
					attackMs: prof.attack_ms,
					releaseMs: prof.release_ms,
					threshDb: prof.thresh_db,
					ratio: prof.ratio,
					autoMakeup: true,
					sr: sr
				});
				outL = comp.left;
				outR = comp.right;
				grEnv = comp.grEnvelope;
				peakGrDb = comp.peakGrDb;
			} else {
				outL = baseD.left;
				outR = baseD.right;
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "spatial") {
			var baseSp = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
			var spId = (s.auditionMode === "guess" && s.guessSpatialId) ? s.guessSpatialId : (s.targetSpatialId || "ph_mono");
			// Quirk #20 fixed: bypass ALWAYS returns exact unmodified stereo base across pan, space, AND phase!
			if (bypassed || s.auditionMode === "flat") {
				outL = baseSp.left;
				outR = baseSp.right;
			} else if (D && typeof D.applySpatialStereo === "function") {
				// Quirks #7 & #8 fixed inside SF.dsp.applySpatialStereo (Schroeder reverbs + allpass ph_wide).
				var spOut = D.applySpatialStereo(baseSp.left, baseSp.right, spId, sr);
				outL = spOut.left;
				outR = spOut.right;
			} else {
				outL = baseSp.left;
				outR = baseSp.right;
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "artifacts") {
			var baseAr = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
			var artId = (s.auditionMode === "guess" && s.guessArtifactId) ? s.guessArtifactId : (s.targetArtifactId || "hard_clip");
			var snrDb = Number.isFinite(Number(s.snrDb)) ? Number(s.snrDb) : -24.0;
			if (bypassed || s.auditionMode === "flat") {
				outL = baseAr.left;
				outR = baseAr.right;
			} else if (D && typeof D.applyArtifactStereo === "function") {
				// Quirks #5 & #6 fixed: ALL 6 artifacts scale with snrDb and edit_click RMS-matches.
				var arOut = D.applyArtifactStereo(baseAr.left, baseAr.right, artId, snrDb, sr, { matchRms: true });
				outL = arOut.left;
				outR = arOut.right;
			} else {
				outL = baseAr.left;
				outR = baseAr.right;
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
		}

		if (mode === "refmatch") {
			// Quirk #12 fixed: supports selecting ANY loaded reference clip index for A/B audition.
			var showRef = Boolean(s.showRef || bypassed);
			var refClips = Array.isArray(s.refClips) ? s.refClips : [];
			var refIdx = clamp(Math.round(Number(s.activeRefIdx) || 0), 0, Math.max(0, refClips.length - 1));
			var chosenClip = showRef && refClips[refIdx] ? refClips[refIdx] : (s.wipClip || null);
			if (chosenClip && chosenClip.left) {
				var cSr = Number(chosenClip.sampleRate) || sr;
				var rsClip = applyResampleLinearStereo(chosenClip.left, chosenClip.right || chosenClip.left, cSr, sr);
				var fitC = fitStereoLength(rsClip.left, rsClip.right, targetN);
				outL = fitC.left;
				outR = fitC.right;
			} else {
				var fallbackRef = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
				outL = fallbackRef.left;
				outR = fallbackRef.right;
			}
			if (s.levelMatch !== false && D && typeof D.matchRmsStereo === "function") {
				var matched = D.matchRmsStereo(outL, outR, REF_TARGET_RMS, 12.0);
				outL = matched.left;
				outR = matched.right;
			}
			hardCeilingClamp(outL, outR, 0.98);
			return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, true);
		}

		// Default: base mix
		var defBase = getBaseSourceStereo(s, { sampleRate: sr, durationSec: durSec, seed: seed });
		outL = defBase.left;
		outR = defBase.right;
		hardCeilingClamp(outL, outR, 0.98);
		return computeRenderStats(outL, outR, sr, grEnv, peakGrDb, includeProfile);
	}

	// ---- Analysis & External Audio Decoding (Quirks #9 & #11 Fixes) ----
	function analyzeClip(left, right, name, sr) {
		var sampleRate = Math.max(8000, Number(sr) || DEFAULT_SR);
		if (SF.dsp && typeof SF.dsp.analyzeAudioProfile === "function") {
			return SF.dsp.analyzeAudioProfile(left, right || left, name || "clip", sampleRate);
		}
		return {
			name: name || "clip",
			bands: { 31: 0, 63: 0, 125: 0, 250: 0, 500: 0, 1000: 0, 2000: 0, 4000: 0, 8000: 0, 16000: 0 },
			rms_db: -60,
			peak_db: -60,
			crest_db: 0,
			width_pct: 0,
			corr: 1
		};
	}

	function extractLoudestWindow(left, right, sr, maxSec) {
		var maxLen = Math.round((maxSec || 10.0) * sr);
		var n = left.length;
		if (n <= maxLen) return { left: left, right: right };
		var win = Math.min(maxLen, n);
		var hop = Math.max(1024, Math.floor(sr * 0.5));
		var bestStart = 0;
		var bestEnergy = -1;
		for (var start = 0; start + win <= n; start += hop) {
			var e = 0;
			// Stride by 8 samples for fast window ranking
			for (var i = start; i < start + win; i += 8) {
				var l = left[i];
				var r = right[i];
				e += l * l + r * r;
			}
			if (e > bestEnergy) {
				bestEnergy = e;
				bestStart = start;
			}
		}
		return {
			left: Float32Array.from(left.subarray(bestStart, bestStart + win)),
			right: Float32Array.from(right.subarray(bestStart, bestStart + win))
		};
	}

	// Native browser decodeAudioData handles float32 WAV, int16/24/32 WAV, MP3, M4A, FLAC, OGG (quirk #11).
	async function decodeAudioFile(fileOrBuffer, audioCtx, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var name = (fileOrBuffer && fileOrBuffer.name) ? fileOrBuffer.name : (o.name || "audio_clip");
		var arrayBuffer;
		if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === "function") {
			arrayBuffer = await fileOrBuffer.arrayBuffer();
		} else if (fileOrBuffer instanceof ArrayBuffer) {
			arrayBuffer = fileOrBuffer.slice(0);
		} else {
			throw new TypeError("decodeAudioFile expects a File/Blob or ArrayBuffer");
		}
		var ctx = audioCtx;
		var created = false;
		if (!ctx) {
			var AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext))
				|| (typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext));
			if (!AC) throw new Error("WebAudio AudioContext unavailable for decodeAudioData");
			ctx = new AC();
			created = true;
		}
		try {
			var decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
			var sr = decoded.sampleRate || DEFAULT_SR;
			var rawL = Float32Array.from(decoded.getChannelData(0));
			var rawR = decoded.numberOfChannels > 1 ? Float32Array.from(decoded.getChannelData(1)) : Float32Array.from(rawL);
			var win = extractLoudestWindow(rawL, rawR, sr, o.maxSec || 10.0);
			var fadeN = Math.min(Math.round(0.05 * sr), Math.floor(win.left.length * 0.1));
			var xfaded = (SF.dsp && typeof SF.dsp.circularCrossfadeStereo === "function")
				? SF.dsp.circularCrossfadeStereo(win.left, win.right, fadeN)
				: win;
			var profile = analyzeClip(xfaded.left, xfaded.right, name, sr);
			return {
				name: name,
				left: xfaded.left,
				right: xfaded.right,
				sampleRate: sr,
				durationSec: xfaded.left.length / sr,
				profile: profile
			};
		} finally {
			if (created && typeof ctx.close === "function") {
				try { ctx.close(); } catch {}
			}
		}
	}

	// ---- Real 48-Bin Log RTA & Dynamic Frame Metering (Quirks #9 & #10 Fixes) ----
	function buildSpectrum48FromFft(freqBinsDb, sampleRate, outBuf) {
		var out = outBuf && outBuf.length === 48 ? outBuf : new Float32Array(48);
		if (!freqBinsDb || freqBinsDb.length === 0) {
			out.fill(-90);
			return out;
		}
		var nyquist = Math.max(4000, Number(sampleRate) || DEFAULT_SR) * 0.5;
		var bins = freqBinsDb.length;
		for (var i = 0; i < 48; i++) {
			var f0 = 25.0 * Math.pow(20000.0 / 25.0, i / 47.0);
			var fLo = i === 0 ? 20.0 : 25.0 * Math.pow(20000.0 / 25.0, (i - 0.5) / 47.0);
			var fHi = i === 47 ? nyquist : 25.0 * Math.pow(20000.0 / 25.0, (i + 0.5) / 47.0);
			var k0 = Math.max(0, Math.min(bins - 1, Math.floor((fLo / nyquist) * (bins - 1))));
			var k1 = Math.max(k0, Math.min(bins - 1, Math.ceil((fHi / nyquist) * (bins - 1))));
			if (k1 <= k0) {
				var kMid = Math.max(0, Math.min(bins - 1, Math.round((f0 / nyquist) * (bins - 1))));
				var v = freqBinsDb[kMid];
				out[i] = Number.isFinite(v) ? clamp(v, -95, 6) : -95;
			} else {
				var mx = -95;
				for (var k = k0; k <= k1; k++) {
					var vk = freqBinsDb[k];
					if (Number.isFinite(vk) && vk > mx) mx = vk;
				}
				out[i] = clamp(mx, -95, 6);
			}
		}
		return out;
	}

	function computeFrameMeters(left, right, grEnvelope, sampleIdx, windowSize) {
		var n = left ? left.length : 0;
		if (n === 0) return { rmsDb: -90, phaseCorr: 0, grDb: 0 };
		var win = Math.min(n, Math.max(64, Math.round(windowSize || 1024)));
		var start = ((Math.round(sampleIdx) % n) + n) % n;
		var lSq = 0, rSq = 0, lr = 0, grPeak = 0;
		var rIn = right || left;
		var hasGr = grEnvelope && grEnvelope.length === n;
		for (var i = 0; i < win; i++) {
			var idx = (start + i) % n;
			var l = left[idx];
			var r = rIn[idx];
			lSq += l * l;
			rSq += r * r;
			lr += l * r;
			if (hasGr && grEnvelope[idx] > grPeak) grPeak = grEnvelope[idx];
		}
		var rms = Math.sqrt((lSq + rSq) / (2 * win));
		var rmsDbVal = 20 * Math.log10(Math.max(1e-7, rms));
		var denom = Math.sqrt(lSq * rSq);
		var corr = denom > 1e-12 ? clamp(lr / denom, -1, 1) : 0;
		return {
			rmsDb: Number(rmsDbVal.toFixed(1)),
			phaseCorr: Number(corr.toFixed(3)),
			grDb: Number(grPeak.toFixed(2))
		};
	}

	// ---- Live Browser WebAudio Loop Player (Quirk #9, #10, #19 Fixes) ----
	function createCoachPlayer() {
		var ctx = null;
		var masterGain = null;
		var analyser = null;
		var srcNode = null;
		var currentRender = null;
		var playing = false;
		var startCtxTime = 0;
		var volumeDb = -6;

		// Pre-allocated reusable buffers (zero per-frame allocations)
		var fftBuf = null;
		var spec48 = new Float32Array(48);
		var smoothSpec48 = new Float32Array(48);
		spec48.fill(-90);
		smoothSpec48.fill(-90);
		var smoothGr = 0;
		var smoothCorr = 0;

		function ensureContext() {
			if (ctx) return ctx;
			var AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext))
				|| (typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext));
			if (!AC) return null;
			ctx = new AC();
			masterGain = ctx.createGain();
			masterGain.gain.value = dbToLin(volumeDb);
			analyser = ctx.createAnalyser();
			analyser.fftSize = 2048;
			analyser.smoothingTimeConstant = 0.65;
			masterGain.connect(analyser);
			analyser.connect(ctx.destination);
			fftBuf = new Float32Array(analyser.frequencyBinCount);
			return ctx;
		}

		function stopSource() {
			if (srcNode) {
				try { srcNode.stop(); } catch {}
				try { srcNode.disconnect(); } catch {}
				srcNode = null;
			}
		}

		function makeAudioBuffer(rendered) {
			if (!ctx || !rendered || !rendered.left) return null;
			var sr = rendered.sampleRate || ctx.sampleRate;
			var n = rendered.left.length;
			var buf = ctx.createBuffer(2, Math.max(1, n), sr);
			buf.getChannelData(0).set(rendered.left.subarray(0, buf.length));
			buf.getChannelData(1).set((rendered.right || rendered.left).subarray(0, buf.length));
			return buf;
		}

		function mountBuffer(rendered, preserveOffset) {
			currentRender = rendered;
			if (!playing) return;
			var c = ensureContext();
			if (!c) return;
			if (c.state === "suspended" && typeof c.resume === "function") {
				try { c.resume(); } catch {}
			}
			var dur = Math.max(0.05, rendered.durationSec || (rendered.left.length / (rendered.sampleRate || c.sampleRate)));
			var offset = preserveOffset ? ((c.currentTime - startCtxTime) % dur + dur) % dur : 0;
			var oldNode = srcNode;
			var buf = makeAudioBuffer(rendered);
			if (!buf) return;
			var next = c.createBufferSource();
			next.buffer = buf;
			next.loop = true;
			next.connect(masterGain);
			next.start(0, offset);
			startCtxTime = c.currentTime - offset;
			srcNode = next;
			if (oldNode) {
				try { oldNode.stop(); } catch {}
				try { oldNode.disconnect(); } catch {}
			}
		}

		return {
			start: function (rendered) {
				playing = true;
				if (rendered) mountBuffer(rendered, false);
				else if (currentRender) mountBuffer(currentRender, false);
				return playing;
			},
			update: function (rendered) {
				if (!rendered) return;
				if (playing) mountBuffer(rendered, true);
				else currentRender = rendered;
			},
			stop: function () {
				playing = false;
				stopSource();
				return false;
			},
			isPlaying: function () {
				return playing;
			},
			setVolumeDb: function (db) {
				volumeDb = clamp(Number(db) || -6, -36, 0);
				if (masterGain && ctx) {
					masterGain.gain.setTargetAtTime(dbToLin(volumeDb), ctx.currentTime, 0.015);
				}
			},
			getAudioContext: function () {
				return ensureContext();
			},
			getTelemetry: function () {
				if (!playing || !currentRender || !currentRender.left) {
					for (var z = 0; z < 48; z++) {
						smoothSpec48[z] = smoothSpec48[z] * 0.8 + (-90) * 0.2;
					}
					smoothGr *= 0.8;
					return {
						playing: false,
						spectrum48: smoothSpec48,
						rmsDb: -90,
						grDb: smoothGr,
						phaseCorr: smoothCorr,
						playPosSec: 0
					};
				}
				var sr = currentRender.sampleRate || (ctx ? ctx.sampleRate : DEFAULT_SR);
				var dur = Math.max(0.05, currentRender.left.length / sr);
				var elapsed = ctx ? ((ctx.currentTime - startCtxTime) % dur + dur) % dur : 0;
				var sampleIdx = Math.floor(elapsed * sr);
				var frame = computeFrameMeters(currentRender.left, currentRender.right, currentRender.grEnvelope, sampleIdx, 1024);

				if (analyser && fftBuf) {
					analyser.getFloatFrequencyData(fftBuf);
					buildSpectrum48FromFft(fftBuf, ctx.sampleRate, spec48);
					for (var i = 0; i < 48; i++) {
						smoothSpec48[i] = smoothSpec48[i] * 0.65 + spec48[i] * 0.35;
					}
				}
				smoothGr = smoothGr * 0.55 + frame.grDb * 0.45;
				smoothCorr = smoothCorr * 0.6 + frame.phaseCorr * 0.4;
				return {
					playing: true,
					spectrum48: smoothSpec48,
					rmsDb: frame.rmsDb,
					grDb: Number(smoothGr.toFixed(2)),
					phaseCorr: Number(smoothCorr.toFixed(3)),
					playPosSec: elapsed
				};
			},
			dispose: function () {
				playing = false;
				stopSource();
				if (ctx) {
					try { ctx.close(); } catch {}
					ctx = null;
					masterGain = null;
					analyser = null;
					fftBuf = null;
				}
				currentRender = null;
			}
		};
	}

	var audioApi = {
		REF_TARGET_RMS: REF_TARGET_RMS,
		softClipSafety: softClipSafety,
		getBaseSourceStereo: getBaseSourceStereo,
		renderDrill: renderDrill,
		analyzeClip: analyzeClip,
		extractLoudestWindow: extractLoudestWindow,
		decodeAudioFile: decodeAudioFile,
		buildSpectrum48FromFft: buildSpectrum48FromFft,
		computeFrameMeters: computeFrameMeters,
		createCoachPlayer: createCoachPlayer,
		clearCaches: function () {
			baseCache.clear();
			noteCache.clear();
		}
	};

	C.audio = audioApi;
	C.renderDrill = renderDrill;
	C.analyzeClip = analyzeClip;
	C.decodeAudioFile = decodeAudioFile;
	C.buildSpectrum48FromFft = buildSpectrum48FromFft;
	C.createCoachPlayer = createCoachPlayer;
})(SF.coach);
