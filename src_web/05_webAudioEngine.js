// src_web/05_webAudioEngine.js
// SonicForge Qu Studio v2.2 — 24-Channel WebAudio DSP + Acoustic Venue Engine.
// Backward-compatible WebAudioMixerEngine API (toggle, sync, initGraph, dispose) plus
// procedural/buffer source binding, mic/speaker coloration filters, 28-band M1 GEQ,
// clickless double-buffered ConvolverNode room IR, live BS.1770/RMS/GR meters,
// listener positions, and deterministic renderOffline() (OfflineAudioContext + pure-JS fallback).
var SF = globalThis.SF = globalThis.SF || {};
SF.modules = SF.modules || {};

var WebAudioMixerEngine = (function () {
	"use strict";

	var NUM_STRIPS = 24;
	var DEFAULT_GEQ_BANDS = [
		31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
		800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000
	];
	var DEFAULT_FALLBACK_FREQS = [
		55, 180, 400, 220, 440, 160, 130, 82, 340, 110, 55, 82,
		110, 196, 261, 220, 261, 220, 220, 220, 55, 55, 220, 440
	];

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function dbToLin(db) {
		if (SF.dsp && typeof SF.dsp.dbToLinear === "function") return SF.dsp.dbToLinear(db);
		var d = Number(db);
		if (!Number.isFinite(d)) return d === Infinity ? Infinity : 0;
		return Math.pow(10, d / 20);
	}

	function linToDb(lin) {
		if (SF.dsp && typeof SF.dsp.linearToDb === "function") return SF.dsp.linearToDb(lin);
		return 20 * Math.log10(Math.max(1e-7, Math.abs(Number(lin) || 0)));
	}

	function clampCompThresh(val) {
		var n = Number(val);
		if (!Number.isFinite(n)) return 0;
		return clamp(n, -100, 0);
	}

	function mapWebAudioFilterType(type) {
		var t = String(type || "peaking").toLowerCase();
		if (t === "bell" || t === "eq" || t === "peak") return "peaking";
		if (t === "hpf" || t === "hp") return "highpass";
		if (t === "lpf" || t === "lp") return "lowpass";
		if (t === "bp") return "bandpass";
		if (t === "lowshelf" || t === "highshelf" || t === "peaking" || t === "highpass" || t === "lowpass" || t === "notch" || t === "bandpass") {
			return t;
		}
		return "peaking";
	}

	function getGeqFreqs() {
		if (typeof globalThis.GEQ_FREQS !== "undefined" && Array.isArray(globalThis.GEQ_FREQS) && globalThis.GEQ_FREQS.length > 0) {
			return globalThis.GEQ_FREQS;
		}
		if (SF.acoustics && Array.isArray(SF.acoustics.GEQ_BANDS) && SF.acoustics.GEQ_BANDS.length > 0) {
			return SF.acoustics.GEQ_BANDS;
		}
		return DEFAULT_GEQ_BANDS;
	}

	function resolveListenerObj(listenerPos, scene) {
		if (listenerPos && typeof listenerPos === "object" && typeof listenerPos.x === "number") {
			return {
				x: listenerPos.x,
				y: typeof listenerPos.y === "number" ? listenerPos.y : 1.65,
				z: typeof listenerPos.z === "number" ? listenerPos.z : 4,
				yaw: typeof listenerPos.yaw === "number" ? listenerPos.yaw : 0
			};
		}
		var key = typeof listenerPos === "string" ? listenerPos : "foh";
		if (scene && scene.listeners && scene.listeners[key]) return scene.listeners[key];
		var l = (scene && scene.room && scene.room.l) || 18;
		if (key === "wedge") return { x: 0, y: 1.65, z: -l * 0.25, yaw: Math.PI };
		if (key === "balcony") return { x: 0, y: 4.0, z: l * 0.4, yaw: 0 };
		return { x: 0, y: 1.65, z: l * 0.25, yaw: 0 };
	}

	function getPrimarySpeaker(scene) {
		if (scene && Array.isArray(scene.speakers) && scene.speakers.length > 0) {
			for (var i = 0; i < scene.speakers.length; i++) {
				if (scene.speakers[i] && scene.speakers[i].bus === "LR") return scene.speakers[i];
			}
			return scene.speakers[0];
		}
		return { id: "LR-L", speakerId: "line_array_2x10", bus: "LR", pos: { x: -4.5, y: 3.4, z: -4.4 }, aim: { az: 8, el: -10 } };
	}

	// Derive 3-band EQ voicing [lowshelf 120 Hz, peaking 1200 Hz, highshelf 5000 Hz] from mic/speaker response curves
	function fitThreeBandVoicing(respDbArr, lowIdx, midIdx, highIdx) {
		var lo = Number(respDbArr && respDbArr[lowIdx]) || 0;
		var md = Number(respDbArr && respDbArr[midIdx]) || 0;
		var hi = Number(respDbArr && respDbArr[highIdx]) || 0;
		return {
			lowDb: clamp(lo - md, -12, 12),
			midDb: clamp(md, -12, 12),
			highDb: clamp(hi - md, -12, 12)
		};
	}

	function findSceneMicEntry(scene, stripIdx) {
		if (scene && Array.isArray(scene.mics)) {
			for (var i = 0; i < scene.mics.length; i++) {
				if (scene.mics[i] && scene.mics[i].stripId === stripIdx) return scene.mics[i];
			}
			return scene.mics[stripIdx] || null;
		}
		return null;
	}

	function isStripClosedLoop(scene, stripIdx, strip) {
		var A = SF.acoustics;
		if (!A || typeof A.isClosedLoopInput !== "function") return false;
		var micEntry = findSceneMicEntry(scene, stripIdx);
		var micId = (micEntry && micEntry.micId) || (strip && strip.micId) || null;
		return Boolean(A.isClosedLoopInput(micId, strip));
	}

	function getMicVoicing(scene, stripIdx, strip) {
		var A = SF.acoustics;
		if (!A || typeof A.micResponseDb !== "function") return { lowDb: 0, midDb: 0, highDb: 0 };
		var micEntry = findSceneMicEntry(scene, stripIdx);
		var resolvedMicId = (micEntry && micEntry.micId) || (strip && strip.micId) || null;
		if (typeof A.isClosedLoopInput === "function" && A.isClosedLoopInput(resolvedMicId, strip)) {
			return { lowDb: 0, midDb: 0, highDb: 0 };
		}
		var micId = resolvedMicId || "sm58";
		var distM = (micEntry && typeof micEntry.sourceDistM === "number") ? micEntry.sourceDistM : 0.15;
		var arr = A.micResponseDb(micId, { angleDeg: 0, distanceM: distM, freqsHz: [100, 1000, 4800] });
		return fitThreeBandVoicing(arr, 0, 1, 2);
	}

	function getSpeakerVoicing(scene, listenerObj) {
		var A = SF.acoustics;
		if (!A || typeof A.speakerAxisResponse !== "function") return { lowDb: 0, midDb: 0, highDb: 0 };
		var spk = getPrimarySpeaker(scene);
		var freqs = [80, 1000, 6300];
		var axis = A.speakerAxisResponse(spk.speakerId, freqs);
		var off = new Float32Array(3);
		if (typeof A.speakerOffAxisDb === "function" && typeof A.vectorToAzElDeg === "function" && spk.pos && listenerObj) {
			var ang = A.vectorToAzElDeg(
				listenerObj.x - spk.pos.x,
				listenerObj.y - spk.pos.y,
				listenerObj.z - spk.pos.z,
				spk.aim || { az: 0, el: 0 }
			);
			off = A.speakerOffAxisDb(spk.speakerId, { azimuthDeg: ang.azDeg, elevationDeg: ang.elDeg, freqsHz: freqs });
		}
		return fitThreeBandVoicing([axis[0] + off[0], axis[1] + off[1], axis[2] + off[2]], 0, 1, 2);
	}

	function makeSourceKey(spec, strip, idx) {
		if (!spec) {
			var defId = (SF.sources && typeof SF.sources.defaultSourceIdForStrip === "function")
				? SF.sources.defaultSourceIdForStrip(strip, idx)
				: "warm_pad_amaj7";
			return "factory:" + defId;
		}
		if (typeof spec === "string") return "str:" + spec;
		if (spec.id) return "id:" + spec.id + ":" + (spec.gainDb || 0) + ":" + (spec.rate || 1);
		if (spec.kind === "buffer") return "buf:" + (spec.name || "") + ":" + (spec.gainDb || 0) + ":" + (spec.rate || 1);
		return "obj:" + (spec.kind || "") + ":" + (spec.engine || "") + ":" + JSON.stringify(spec.params || {});
	}

	function stereoPcmToAudioBuffer(ctx, pcm) {
		var sr = pcm.sampleRate || ctx.sampleRate;
		var n = pcm.left.length;
		var buf = ctx.createBuffer(2, Math.max(1, n), sr);
		buf.getChannelData(0).set(pcm.left.subarray(0, buf.length));
		buf.getChannelData(1).set((pcm.right || pcm.left).subarray(0, buf.length));
		return buf;
	}

	function renderStripAudioBuffer(ctx, spec, strip, idx, durationSec, seed) {
		if (spec && spec.kind === "buffer" && spec.buffer && typeof spec.buffer.getChannelData === "function") {
			return spec.buffer;
		}
		var targetSpec = spec;
		if (!targetSpec) {
			targetSpec = (SF.sources && typeof SF.sources.defaultSourceIdForStrip === "function")
				? SF.sources.defaultSourceIdForStrip(strip, idx)
				: "warm_pad_amaj7";
		}
		if (SF.sources && typeof SF.sources.renderSync === "function") {
			var pcm = SF.sources.renderSync(targetSpec, {
				durationSec: durationSec || 2.5,
				sampleRate: ctx.sampleRate,
				seed: seed || (101 + idx * 37)
			});
			return stereoPcmToAudioBuffer(ctx, pcm);
		}
		// Minimal fallback if 25_sourceSynth.js is not loaded
		var sr = ctx.sampleRate;
		var n = Math.max(256, Math.round((durationSec || 2.0) * sr));
		var buf = ctx.createBuffer(2, n, sr);
		var ch0 = buf.getChannelData(0);
		var ch1 = buf.getChannelData(1);
		var hz = (strip && strip.baseHz) || DEFAULT_FALLBACK_FREQS[idx % DEFAULT_FALLBACK_FREQS.length];
		for (var i = 0; i < n; i++) {
			var v = Math.sin((2 * Math.PI * hz * i) / sr) * 0.25;
			ch0[i] = v;
			ch1[i] = v;
		}
		return buf;
	}

	function isPatchInputActive(idx) {
		if (typeof SF !== "undefined" && SF.patch && typeof SF.patch.isInputActive === "function") {
			return Boolean(SF.patch.isInputActive(idx));
		}
		return true;
	}

	function isPatchOutputActive(busKey) {
		if (typeof SF !== "undefined" && SF.patch && typeof SF.patch.isOutputActive === "function") {
			return Boolean(SF.patch.isOutputActive(busKey));
		}
		return true;
	}

	function isSendAssigned(s, busKey) {
		if (!s) return false;
		if (s.mixAssigns && s.mixAssigns[busKey] === false) return false;
		return true;
	}

	function isSendPre(s, busKey) {
		if (s && s.mixPrePost && typeof s.mixPrePost[busKey] === "boolean") {
			return s.mixPrePost[busKey];
		}
		// Qu-24 hardware default: Mix buses (M1..M9_10) default PRE; FX, GRP, MTX default POST.
		return /^M\d/.test(String(busKey || ""));
	}

	function computePreampDeltaDb(s) {
		var gainDb = (s && typeof s.gain === "number" && Number.isFinite(s.gain)) ? s.gain : 28;
		var padDb = (s && s.pad) ? 20 : 0;
		return gainDb - 28 - padDb;
	}

	function computePreampGainLin(s) {
		if (!s) return 1.0;
		var deltaDb = computePreampDeltaDb(s);
		if (Math.abs(deltaDb) < 1e-9) return 1.0;
		return clamp(dbToLin(deltaDb), 0.005, 45.0);
	}

	function softClipSample(x, kneeStart, maxOut) {
		var k = (typeof kneeStart === "number" && Number.isFinite(kneeStart)) ? clamp(kneeStart, 0.1, 0.99) : 0.85;
		var m = (typeof maxOut === "number" && Number.isFinite(maxOut)) ? clamp(maxOut, k + 0.01, 1.0) : 0.98;
		var v = Number(x) || 0;
		var ax = Math.abs(v);
		if (ax <= k) return v;
		var span = m - k;
		return (v < 0 ? -1 : 1) * (k + span * Math.tanh((ax - k) / span));
	}

	function makeSoftClipCurve(kneeStart, maxOut) {
		var k = (typeof kneeStart === "number" && Number.isFinite(kneeStart)) ? clamp(kneeStart, 0.1, 0.99) : 0.85;
		var m = (typeof maxOut === "number" && Number.isFinite(maxOut)) ? clamp(maxOut, k + 0.01, 1.0) : 0.98;
		var len = 1025;
		var curve = new Float32Array(len);
		var mid = (len - 1) * 0.5;
		for (var i = 0; i < len; i++) {
			var x = (i - mid) / mid;
			curve[i] = softClipSample(x, k, m);
		}
		return curve;
	}

	function computeFeedbackRegime(loopGain) {
		var lg = Number.isFinite(Number(loopGain)) ? Number(loopGain) : 0;
		if (lg < 0.55) {
			return { regime: "clean", loopFeedbackGain: 0, q: 6, oscSeedAmp: 0 };
		}
		if (lg < 0.96) {
			var tPre = (lg - 0.55) / (0.96 - 0.55);
			return {
				regime: "pre_ring",
				loopFeedbackGain: Number((0.08 + tPre * 0.54).toFixed(3)),
				q: Number((6 + tPre * 18).toFixed(2)),
				oscSeedAmp: 0
			};
		}
		var tHowl = clamp((lg - 0.96) / 0.49, 0, 1);
		return {
			regime: "howl",
			loopFeedbackGain: Number((0.68 + tHowl * 0.20).toFixed(3)),
			q: Number((24 + tHowl * 10).toFixed(2)),
			oscSeedAmp: Number((0.015 + tHowl * 0.095).toFixed(4))
		};
	}

	var MIC_Q_BY_PATTERN = {
		omni: 1.0,
		cardioid: 3.0,
		supercardioid: 3.7,
		hypercardioid: 4.0,
		fig8: 3.0,
		figure8: 3.0
	};

	function getMicDirectivityQForStrip(scene, stripIdx) {
		var A = SF.acoustics;
		var micEntry = null;
		if (scene && Array.isArray(scene.mics)) {
			for (var i = 0; i < scene.mics.length; i++) {
				if (scene.mics[i] && scene.mics[i].stripId === stripIdx) {
					micEntry = scene.mics[i];
					break;
				}
			}
			if (!micEntry) micEntry = scene.mics[stripIdx];
		}
		var micId = (micEntry && micEntry.micId) || "sm58";
		var micSpec = (A && typeof A.getMic === "function") ? A.getMic(micId) : null;
		if (A && typeof A.getMicDirectivityQ === "function" && micSpec) {
			var qVal = Number(A.getMicDirectivityQ(micSpec));
			if (Number.isFinite(qVal) && qVal > 0) return qVal;
		}
		var pattern = (micSpec && micSpec.pattern) ? String(micSpec.pattern).toLowerCase() : "cardioid";
		return MIC_Q_BY_PATTERN[pattern] || 3.0;
	}

	function computeRoomLiveliness(scene) {
		if (!scene || !scene.room) return { isOutdoor: false, liveliness: 0.5 };
		if (scene.room.openAir) return { isOutdoor: true, liveliness: 0 };
		var isOutdoor = false;
		var alphaBar = 0.3;
		if (SF.acoustics && typeof SF.acoustics.computeRoom === "function") {
			var info = SF.acoustics.computeRoom(scene.room);
			if (info) {
				isOutdoor = Boolean(info.isOutdoor);
				if (isOutdoor) return { isOutdoor: true, liveliness: 0 };
				if (typeof info.alphaBar === "number" && Number.isFinite(info.alphaBar)) {
					alphaBar = info.alphaBar;
				} else if (info.roomConstant && info.surfaceArea > 0) {
					var rcMid = ((Number(info.roomConstant[500]) || 0) + (Number(info.roomConstant[1000]) || 0)) * 0.5;
					if (rcMid > 0) alphaBar = rcMid / (info.surfaceArea + rcMid);
				}
			}
		}
		return { isOutdoor: isOutdoor, liveliness: clamp(1 - alphaBar, 0.1, 0.95) };
	}

	function synthesizeRoomPickupStereo(sampleRate, durationSec, seed) {
		var sr = Math.max(8000, Math.round(Number(sampleRate) || 48000));
		var dur = clamp(Number(durationSec) || 2.0, 0.2, 8.0);
		var outLen = Math.max(64, Math.round(dur * sr));
		var fadeSamples = Math.min(Math.floor(outLen / 4), Math.max(32, Math.round(0.15 * sr)));
		var rawLen = outLen + fadeSamples;
		var baseSeed = Number.isFinite(Number(seed)) ? (Math.floor(Number(seed)) >>> 0) : 9901;
		var rngL = ambMulberry32(baseSeed ^ 0x1F2E3D4C);
		var rngR = ambMulberry32(baseSeed ^ 0x5B6A7988);
		var rawL = ambPinkNoise(rawLen, rngL);
		var rawR = ambPinkNoise(rawLen, rngR);
		var hpC = ambBiquadCoeffs("highpass", 65, Math.SQRT1_2, 0, sr);
		var lpC = ambBiquadCoeffs("lowpass", Math.min(4500, sr * 0.42), Math.SQRT1_2, 0, sr);
		ambApplyBiquadLoopInPlace(rawL, hpC);
		ambApplyBiquadLoopInPlace(rawR, hpC);
		ambApplyBiquadLoopInPlace(rawL, lpC);
		ambApplyBiquadLoopInPlace(rawR, lpC);
		ambApplyDcBlockerInPlace(rawL, sr);
		ambApplyDcBlockerInPlace(rawR, sr);
		var looped = ambEqualPowerCrossfade(rawL, rawR, outLen, fadeSamples);
		ambNormalizeStereo(looped.left, looped.right, -10.0, -1.0);
		return { left: looped.left, right: looped.right, sampleRate: sr };
	}

	function computeStripGainLin(s, anyPafl, scale) {
		if (!s || s.mute || (anyPafl && !s.pafl) || typeof s.fader !== "number" || !Number.isFinite(s.fader) || s.fader <= -59) return 0;
		return Math.min(1.5, dbToLin(s.fader) * scale);
	}

	// Qu-24 Mute & Pre/Post Send Rule (verified against Allen & Heath Qu Reference Guide AP9372,
	// Getting Started Guide AP10025_2 V1.9, and A&H Forums #2803 / #5739):
	// - Input channel Mute sits BEFORE both post-fader AND pre-fader Mix/FX/Group/Matrix sends
	//   (pre-fader sends are post-processing, post-mute, pre-fader). Muting a strip silences LR,
	//   pre-fader sends, and post-fader sends.
	// - On Qu-24 hardware, PAFL (default PFL on inputs) taps before Mute and Fader into the
	//   headphones bus without affecting FOH or monitor mixes. In this single-stereo engine,
	//   `anyPafl` solos PAFL'd strips on LR only (computeStripGainLin); computeSendGainLin ignores
	//   `anyPafl` so monitor/matrix sends stay unaffected by PAFL.
	// - Send nodes tap `chDelay` (post-processing, pre-pan, pre-lrAssign, pre-PAFL, pre-faderGain);
	//   when `!isPre`, computeSendGainLin multiplies by dbToLin(s.fader) (and returns 0 at <= -59 dB),
	//   which matches a dedicated post-fader tap without inheriting pan, lrAssign, or PAFL gating.
	function computeSendGainLin(s, busKey, scale) {
		if (!s || s.mute || !isSendAssigned(s, busKey) || !s.sends || typeof s.sends[busKey] !== "number") return 0;
		var sendDb = s.sends[busKey];
		if (!Number.isFinite(sendDb) || sendDb <= -59) return 0;
		var isPre = isSendPre(s, busKey);
		if (!isPre) {
			var faderDb = typeof s.fader === "number" && Number.isFinite(s.fader) ? s.fader : -60;
			if (faderDb <= -59) return 0;
			return Math.min(1.5, dbToLin(sendDb + faderDb) * scale);
		}
		return Math.min(1.5, dbToLin(sendDb) * scale);
	}

	// ---- Light Background Venue Ambience DSP ----
	var AMBIENCE_PROFILE_DEFAULT = "show_quiet";
	var AMBIENCE_LEVEL_MIN_DB = -60;
	var AMBIENCE_LEVEL_MAX_DB = -18;
	var AMBIENCE_LEVEL_DEFAULT_DB = -34;
	var AMBIENCE_DEFAULT_DURATION_SEC = 4.0;
	var AMBIENCE_PROFILES = {
		hvac_empty: {
			id: "hvac_empty",
			label: "HVAC / Empty Hall",
			description: "Pre-doors soundcheck room tone and soft HVAC air",
			targetRmsDb: -19.0,
			maxPeakDb: -6.0,
			filterType: "lowpass",
			filterHz: 5600,
			filterQ: Math.SQRT1_2,
			defaultSeed: 4101
		},
		doors_murmur: {
			id: "doors_murmur",
			label: "Doors Open Murmur",
			description: "Light polite crowd murmur with gentle breathing and >3.5 kHz roll-off",
			targetRmsDb: -14.5,
			maxPeakDb: -4.0,
			filterType: "lowpass",
			filterHz: 3300,
			filterQ: Math.SQRT1_2,
			defaultSeed: 4202
		},
		show_quiet: {
			id: "show_quiet",
			label: "Show Quiet Floor",
			description: "Attentive keynote and ballad occupied-room floor",
			targetRmsDb: -17.5,
			maxPeakDb: -6.0,
			filterType: "lowpass",
			filterHz: 3800,
			filterQ: Math.SQRT1_2,
			defaultSeed: 4303
		},
		show_lively: {
			id: "show_lively",
			label: "Show Lively Energy",
			description: "Warm live-room presence for bands, Q&A, and awards",
			targetRmsDb: -12.5,
			maxPeakDb: -3.5,
			filterType: "lowpass",
			filterHz: 4600,
			filterQ: Math.SQRT1_2,
			defaultSeed: 4404
		}
	};

	function getAmbienceProfileMeta(profile) {
		if (typeof profile === "string" && Object.prototype.hasOwnProperty.call(AMBIENCE_PROFILES, profile)) {
			return AMBIENCE_PROFILES[profile];
		}
		return AMBIENCE_PROFILES[AMBIENCE_PROFILE_DEFAULT];
	}

	function resolveAmbienceLevelDb(levelDb) {
		var n = Number(levelDb);
		if (!Number.isFinite(n)) return AMBIENCE_LEVEL_DEFAULT_DB;
		return clamp(n, AMBIENCE_LEVEL_MIN_DB, AMBIENCE_LEVEL_MAX_DB);
	}

	function getAmbienceFilterParams(profile, scene) {
		var meta = getAmbienceProfileMeta(profile);
		var baseHz = meta.filterHz;
		var q = meta.filterQ || Math.SQRT1_2;
		var type = meta.filterType || "lowpass";
		if (scene && scene.room) {
			var isOutdoor = Boolean(scene.room.openAir);
			var rt60Mid = 0.9;
			if (SF.acoustics && typeof SF.acoustics.computeRoom === "function") {
				var info = SF.acoustics.computeRoom(scene.room);
				if (info) {
					isOutdoor = Boolean(info.isOutdoor);
					if (typeof info.rt60Mid === "number" && Number.isFinite(info.rt60Mid)) {
						rt60Mid = info.rt60Mid;
					}
				}
			}
			if (isOutdoor) {
				baseHz = meta.id === "doors_murmur" ? Math.min(3400, baseHz * 1.03) : baseHz * 1.15;
			} else if (rt60Mid < 0.55) {
				baseHz *= 0.88;
			} else if (rt60Mid > 1.5) {
				baseHz = meta.id === "doors_murmur" ? Math.min(3400, baseHz * 1.02) : baseHz * 1.08;
			}
		}
		if (meta.id === "doors_murmur") baseHz = Math.min(3400, baseHz);
		return { type: type, frequency: clamp(baseHz, 400, 12000), Q: q };
	}

	function ambMulberry32(seed) {
		var t = (seed >>> 0) || 1;
		return function () {
			t = (t + 0x6D2B79F5) >>> 0;
			var r = Math.imul(t ^ (t >>> 15), 1 | t);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	}

	function ambPinkNoise(n, rng) {
		var out = new Float32Array(n);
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
		for (var i = 0; i < n; i++) {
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

	function ambBrownNoise(n, rng) {
		var out = new Float32Array(n);
		var y = 0;
		for (var wi = 0; wi < 512; wi++) {
			y = 0.992 * y + (rng() * 2 - 1) * 0.08;
		}
		for (var i = 0; i < n; i++) {
			y = 0.992 * y + (rng() * 2 - 1) * 0.08;
			out[i] = y;
		}
		return out;
	}

	function ambBiquadCoeffs(type, freq, q, gainDb, sr) {
		if (SF.dsp && typeof SF.dsp.biquadCoeffs === "function") {
			return SF.dsp.biquadCoeffs(type, freq, q, gainDb, sr);
		}
		var sampleRate = Math.max(8000, Number(sr) || 48000);
		var f0 = clamp(Number(freq) || 1000, 20, sampleRate * 0.45);
		var w0 = (2 * Math.PI * f0) / sampleRate;
		var cosW0 = Math.cos(w0);
		var sinW0 = Math.sin(w0);
		var Q = Math.max(0.15, Number(q) || Math.SQRT1_2);
		var alpha = sinW0 / (2 * Q);
		var amp = Math.pow(10, (Number(gainDb) || 0) / 40);
		var beta = 2 * Math.sqrt(amp) * alpha;
		var b0, b1, b2, a0, a1, a2;
		if (type === "lowpass") {
			b0 = (1 - cosW0) * 0.5; b1 = 1 - cosW0; b2 = (1 - cosW0) * 0.5;
			a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
		} else if (type === "highpass") {
			b0 = (1 + cosW0) * 0.5; b1 = -(1 + cosW0); b2 = (1 + cosW0) * 0.5;
			a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
		} else if (type === "bandpass") {
			b0 = alpha; b1 = 0; b2 = -alpha;
			a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
		} else if (type === "lowshelf") {
			b0 = amp * ((amp + 1) - (amp - 1) * cosW0 + beta);
			b1 = 2 * amp * ((amp - 1) - (amp + 1) * cosW0);
			b2 = amp * ((amp + 1) - (amp - 1) * cosW0 - beta);
			a0 = (amp + 1) + (amp - 1) * cosW0 + beta;
			a1 = -2 * ((amp - 1) + (amp + 1) * cosW0);
			a2 = (amp + 1) + (amp - 1) * cosW0 - beta;
		} else if (type === "highshelf") {
			b0 = amp * ((amp + 1) + (amp - 1) * cosW0 + beta);
			b1 = -2 * amp * ((amp - 1) + (amp + 1) * cosW0);
			b2 = amp * ((amp + 1) + (amp - 1) * cosW0 - beta);
			a0 = (amp + 1) - (amp - 1) * cosW0 + beta;
			a1 = 2 * ((amp - 1) - (amp + 1) * cosW0);
			a2 = (amp + 1) - (amp - 1) * cosW0 - beta;
		} else {
			b0 = 1 + alpha * amp; b1 = -2 * cosW0; b2 = 1 - alpha * amp;
			a0 = 1 + alpha / amp; a1 = -2 * cosW0; a2 = 1 - alpha / amp;
		}
		var inv = 1 / (a0 || 1);
		return { b0: b0 * inv, b1: b1 * inv, b2: b2 * inv, a1: a1 * inv, a2: a2 * inv };
	}

	function ambApplyBiquadLoopInPlace(buf, coeffs) {
		var n = buf ? buf.length : 0;
		if (n === 0 || !coeffs) return buf;
		var b0 = coeffs.b0, b1 = coeffs.b1, b2 = coeffs.b2, a1 = coeffs.a1, a2 = coeffs.a2;
		var z1 = 0, z2 = 0;
		var wCount = Math.min(2048, n);
		for (var wi = n - wCount; wi < n; wi++) {
			var wx = buf[wi];
			var wy = b0 * wx + z1;
			z1 = b1 * wx - a1 * wy + z2;
			z2 = b2 * wx - a2 * wy;
		}
		for (var i = 0; i < n; i++) {
			var x = buf[i];
			var y = b0 * x + z1;
			z1 = b1 * x - a1 * y + z2;
			z2 = b2 * x - a2 * y;
			buf[i] = y;
		}
		return buf;
	}

	function ambCopyFiltered(src, type, freq, q, gainDb, sr) {
		var dst = Float32Array.from(src);
		ambApplyBiquadLoopInPlace(dst, ambBiquadCoeffs(type, clamp(freq, 20, sr * 0.44), q, gainDb, sr));
		return dst;
	}

	function ambApplyDcBlockerInPlace(buf, sr) {
		var n = buf.length;
		if (n === 0) return buf;
		var R = Math.exp((-2 * Math.PI * 18) / Math.max(8000, sr));
		var x1 = 0, y1 = 0;
		var wCount = Math.min(1024, n);
		for (var wi = n - wCount; wi < n; wi++) {
			var wx = buf[wi];
			var wy = wx - x1 + R * y1;
			x1 = wx;
			y1 = wy;
		}
		for (var i = 0; i < n; i++) {
			var x = buf[i];
			var y = x - x1 + R * y1;
			x1 = x;
			y1 = y;
			buf[i] = y;
		}
		return buf;
	}

	function ambBuildBreathEnvelope(rawLen, outLen, sr, rng, breathCycles, breathDepth, syllabicHz, syllabicDepth) {
		var env = new Float32Array(rawLen);
		var phase0 = rng() * Math.PI * 2;
		var lfoW = (2 * Math.PI * breathCycles) / Math.max(1, outLen);
		var lpAlpha = Math.exp((-2 * Math.PI * syllabicHz) / Math.max(8000, sr));
		var s = 0;
		for (var wi = 0; wi < 256; wi++) {
			s = lpAlpha * s + (1 - lpAlpha) * (rng() * 2 - 1);
		}
		for (var i = 0; i < rawLen; i++) {
			s = lpAlpha * s + (1 - lpAlpha) * (rng() * 2 - 1);
			var syll = clamp(1 + s * syllabicDepth * 2.8, 0.35, 1.45);
			var breath = 1 + Math.sin(lfoW * i + phase0) * breathDepth;
			env[i] = breath * syll;
		}
		return env;
	}

	function ambEqualPowerCrossfade(rawL, rawR, outLen, fadeSamples) {
		var outL = new Float32Array(outLen);
		var outR = new Float32Array(outLen);
		var halfPi = Math.PI * 0.5;
		for (var i = 0; i < fadeSamples; i++) {
			var theta = (i / fadeSamples) * halfPi;
			var ct = Math.cos(theta);
			var st = Math.sin(theta);
			outL[i] = rawL[outLen + i] * ct + rawL[i] * st;
			outR[i] = rawR[outLen + i] * ct + rawR[i] * st;
		}
		for (var j = fadeSamples; j < outLen; j++) {
			outL[j] = rawL[j];
			outR[j] = rawR[j];
		}
		return { left: outL, right: outR };
	}

	function ambNormalizeStereo(left, right, targetRmsDb, maxPeakDb) {
		var n = left.length;
		if (n === 0) return;
		var sumSq = 0;
		var peak = 0;
		for (var i = 0; i < n; i++) {
			var l = Number.isFinite(left[i]) ? left[i] : 0;
			var r = Number.isFinite(right[i]) ? right[i] : 0;
			left[i] = l;
			right[i] = r;
			sumSq += l * l + r * r;
			var al = Math.abs(l), ar = Math.abs(r);
			if (al > peak) peak = al;
			if (ar > peak) peak = ar;
		}
		var rms = Math.sqrt(sumSq / (2 * n));
		if (rms <= 1e-12) return;
		var gain = dbToLin(targetRmsDb) / rms;
		var maxPeakLin = dbToLin(maxPeakDb);
		if (peak * gain > maxPeakLin && peak > 1e-12) {
			gain = maxPeakLin / peak;
		}
		for (var j = 0; j < n; j++) {
			left[j] *= gain;
			right[j] *= gain;
		}
	}

	function ambBuildMurmurChannel(rawLen, outLen, sr, rng, f1a, f1b, f2a, f2b, f3, lively) {
		var basePink = ambPinkNoise(rawLen, rng);
		var base = ambCopyFiltered(basePink, "lowpass", lively ? 980 : 800, 0.7, 0, sr);
		ambApplyBiquadLoopInPlace(base, ambBiquadCoeffs("highpass", 95, Math.SQRT1_2, 0, sr));

		var chest = ambCopyFiltered(ambPinkNoise(rawLen, rng), "bandpass", lively ? 245 : 220, 1.5, 0, sr);
		var v1a = ambCopyFiltered(ambPinkNoise(rawLen, rng), "bandpass", f1a, 2.2, 0, sr);
		var v1b = ambCopyFiltered(ambPinkNoise(rawLen, rng), "bandpass", f1b, 2.2, 0, sr);
		var v2a = ambCopyFiltered(ambPinkNoise(rawLen, rng), "bandpass", f2a, 2.5, 0, sr);
		var v2b = ambCopyFiltered(ambPinkNoise(rawLen, rng), "bandpass", f2b, 2.5, 0, sr);
		var v3 = ambCopyFiltered(ambPinkNoise(rawLen, rng), "bandpass", f3, 2.8, 0, sr);

		var envBase = ambBuildBreathEnvelope(rawLen, outLen, sr, rng, 1, lively ? 0.14 : 0.10, 0.9, lively ? 0.18 : 0.12);
		var env1a = ambBuildBreathEnvelope(rawLen, outLen, sr, rng, 2, lively ? 0.18 : 0.14, 3.2, lively ? 0.42 : 0.34);
		var env1b = ambBuildBreathEnvelope(rawLen, outLen, sr, rng, 1, lively ? 0.16 : 0.12, 3.8, lively ? 0.38 : 0.32);
		var env2a = ambBuildBreathEnvelope(rawLen, outLen, sr, rng, 3, lively ? 0.16 : 0.13, 4.1, lively ? 0.40 : 0.34);
		var env2b = ambBuildBreathEnvelope(rawLen, outLen, sr, rng, 2, lively ? 0.15 : 0.12, 4.6, lively ? 0.38 : 0.32);
		var env3 = ambBuildBreathEnvelope(rawLen, outLen, sr, rng, 1, 0.14, 4.8, 0.35);

		var out = new Float32Array(rawLen);
		var wBase = lively ? 0.42 : 0.48;
		var wChest = lively ? 0.56 : 0.42;
		var wF1 = lively ? 0.58 : 0.52;
		var wF2 = lively ? 0.40 : 0.32;
		var wF3 = lively ? 0.24 : 0.13;
		for (var i = 0; i < rawLen; i++) {
			out[i] = base[i] * wBase * envBase[i]
				+ chest[i] * wChest * envBase[i]
				+ (v1a[i] * env1a[i] + v1b[i] * env1b[i]) * wF1
				+ (v2a[i] * env2a[i] + v2b[i] * env2b[i]) * wF2
				+ v3[i] * wF3 * env3[i];
		}
		return out;
	}

	function synthesizeAmbienceStereo(sampleRate, durationSec, profile, seed) {
		var sr = Math.max(8000, Math.round(Number(sampleRate) || 48000));
		var dur = clamp(Number(durationSec) || AMBIENCE_DEFAULT_DURATION_SEC, 0.2, 16.0);
		var meta = getAmbienceProfileMeta(profile);
		var outLen = Math.max(64, Math.round(dur * sr));
		var fadeSamples = Math.min(Math.floor(outLen / 4), Math.max(32, Math.round(0.25 * sr)));
		var rawLen = outLen + fadeSamples;
		var baseSeed = (seed !== undefined && seed !== null && Number.isFinite(Number(seed)))
			? (Math.floor(Number(seed)) >>> 0)
			: meta.defaultSeed;
		var rngL = ambMulberry32(baseSeed ^ 0x13579BDF);
		var rngR = ambMulberry32(baseSeed ^ 0x2468ACE1);
		var rngC = ambMulberry32(baseSeed ^ 0x5A5A3C3C);

		var rawL = new Float32Array(rawLen);
		var rawR = new Float32Array(rawLen);

		if (meta.id === "hvac_empty") {
			var rumC = ambCopyFiltered(ambBrownNoise(rawLen, rngC), "lowpass", 145, 0.7, 0, sr);
			ambApplyBiquadLoopInPlace(rumC, ambBiquadCoeffs("highpass", 32, Math.SQRT1_2, 0, sr));
			ambApplyBiquadLoopInPlace(rumC, ambBiquadCoeffs("peaking", 63, 1.4, 2.5, sr));
			ambApplyBiquadLoopInPlace(rumC, ambBiquadCoeffs("peaking", 120, 1.8, 1.5, sr));

			var rumL = ambCopyFiltered(ambBrownNoise(rawLen, rngL), "lowpass", 155, 0.7, 0, sr);
			var rumR = ambCopyFiltered(ambBrownNoise(rawLen, rngR), "lowpass", 155, 0.7, 0, sr);
			var airL = ambCopyFiltered(ambPinkNoise(rawLen, rngL), "highpass", 220, Math.SQRT1_2, 0, sr);
			var airR = ambCopyFiltered(ambPinkNoise(rawLen, rngR), "highpass", 220, Math.SQRT1_2, 0, sr);
			ambApplyBiquadLoopInPlace(airL, ambBiquadCoeffs("lowpass", 1750, 0.6, 0, sr));
			ambApplyBiquadLoopInPlace(airR, ambBiquadCoeffs("lowpass", 1750, 0.6, 0, sr));
			ambApplyBiquadLoopInPlace(airL, ambBiquadCoeffs("highshelf", 2500, Math.SQRT1_2, -6, sr));
			ambApplyBiquadLoopInPlace(airR, ambBiquadCoeffs("highshelf", 2500, Math.SQRT1_2, -6, sr));

			var hEnvL = ambBuildBreathEnvelope(rawLen, outLen, sr, rngL, 1, 0.04, 0.4, 0.04);
			var hEnvR = ambBuildBreathEnvelope(rawLen, outLen, sr, rngR, 1, 0.04, 0.4, 0.04);
			for (var hi = 0; hi < rawLen; hi++) {
				rawL[hi] = (rumC[hi] * 0.65 + rumL[hi] * 0.35) * 0.72 + airL[hi] * 0.58 * hEnvL[hi];
				rawR[hi] = (rumC[hi] * 0.65 + rumR[hi] * 0.35) * 0.72 + airR[hi] * 0.58 * hEnvR[hi];
			}
			ambApplyDcBlockerInPlace(rawL, sr);
			ambApplyDcBlockerInPlace(rawR, sr);
		} else if (meta.id === "doors_murmur") {
			var mL = ambBuildMurmurChannel(rawLen, outLen, sr, rngL, 430, 595, 1080, 1480, 2050, false);
			var mR = ambBuildMurmurChannel(rawLen, outLen, sr, rngR, 475, 640, 1160, 1565, 2210, false);
			for (var mi = 0; mi < rawLen; mi++) {
				rawL[mi] = mL[mi] * 0.90 + mR[mi] * 0.14;
				rawR[mi] = mR[mi] * 0.90 + mL[mi] * 0.14;
			}
			// Steep >3.5 kHz roll-off (cascaded 4th-order lowpass @ 2.55 kHz + gentle shelf)
			var dHp = ambBiquadCoeffs("highpass", 85, Math.SQRT1_2, 0, sr);
			var dLp = ambBiquadCoeffs("lowpass", Math.min(2550, sr * 0.42), Math.SQRT1_2, 0, sr);
			var dHs = ambBiquadCoeffs("highshelf", Math.min(3000, sr * 0.42), Math.SQRT1_2, -6, sr);
			ambApplyBiquadLoopInPlace(rawL, dHp);
			ambApplyBiquadLoopInPlace(rawR, dHp);
			ambApplyBiquadLoopInPlace(rawL, dLp);
			ambApplyBiquadLoopInPlace(rawR, dLp);
			ambApplyBiquadLoopInPlace(rawL, dLp);
			ambApplyBiquadLoopInPlace(rawR, dLp);
			ambApplyBiquadLoopInPlace(rawL, dHs);
			ambApplyBiquadLoopInPlace(rawR, dHs);
			ambApplyDcBlockerInPlace(rawL, sr);
			ambApplyDcBlockerInPlace(rawR, sr);
		} else if (meta.id === "show_lively") {
			var lvFloorC = ambCopyFiltered(ambBrownNoise(rawLen, rngC), "lowpass", 225, 0.7, 0, sr);
			ambApplyBiquadLoopInPlace(lvFloorC, ambBiquadCoeffs("highpass", 55, Math.SQRT1_2, 0, sr));
			var lvL = ambBuildMurmurChannel(rawLen, outLen, sr, rngL, 455, 645, 1140, 1640, 2380, true);
			var lvR = ambBuildMurmurChannel(rawLen, outLen, sr, rngR, 495, 690, 1220, 1730, 2520, true);
			for (var li = 0; li < rawLen; li++) {
				rawL[li] = lvL[li] * 0.90 + lvR[li] * 0.14 + lvFloorC[li] * 0.045;
				rawR[li] = lvR[li] * 0.90 + lvL[li] * 0.14 + lvFloorC[li] * 0.045;
			}
			var lHp = ambBiquadCoeffs("highpass", 65, Math.SQRT1_2, 0, sr);
			var lLs = ambBiquadCoeffs("lowshelf", 180, Math.SQRT1_2, 1.5, sr);
			var lLp = ambBiquadCoeffs("lowpass", Math.min(3800, sr * 0.42), Math.SQRT1_2, 0, sr);
			ambApplyBiquadLoopInPlace(rawL, lHp);
			ambApplyBiquadLoopInPlace(rawR, lHp);
			ambApplyBiquadLoopInPlace(rawL, lLs);
			ambApplyBiquadLoopInPlace(rawR, lLs);
			ambApplyBiquadLoopInPlace(rawL, lLp);
			ambApplyBiquadLoopInPlace(rawR, lLp);
			ambApplyDcBlockerInPlace(rawL, sr);
			ambApplyDcBlockerInPlace(rawR, sr);
		} else {
			// show_quiet: subtle occupied-room floor for keynotes and ballads
			var qFloorC = ambCopyFiltered(ambBrownNoise(rawLen, rngC), "lowpass", 165, 0.7, 0, sr);
			ambApplyBiquadLoopInPlace(qFloorC, ambBiquadCoeffs("highpass", 42, Math.SQRT1_2, 0, sr));
			var qFloorL = ambCopyFiltered(ambBrownNoise(rawLen, rngL), "lowpass", 175, 0.7, 0, sr);
			var qFloorR = ambCopyFiltered(ambBrownNoise(rawLen, rngR), "lowpass", 175, 0.7, 0, sr);
			var qAirL = ambCopyFiltered(ambPinkNoise(rawLen, rngL), "lowpass", 1350, 0.65, 0, sr);
			var qAirR = ambCopyFiltered(ambPinkNoise(rawLen, rngR), "lowpass", 1350, 0.65, 0, sr);
			ambApplyBiquadLoopInPlace(qAirL, ambBiquadCoeffs("highpass", 120, Math.SQRT1_2, 0, sr));
			ambApplyBiquadLoopInPlace(qAirR, ambBiquadCoeffs("highpass", 120, Math.SQRT1_2, 0, sr));
			var qPresL = ambCopyFiltered(ambPinkNoise(rawLen, rngL), "bandpass", 460, 2.0, 0, sr);
			var qPresR = ambCopyFiltered(ambPinkNoise(rawLen, rngR), "bandpass", 510, 2.0, 0, sr);
			var qEnvL = ambBuildBreathEnvelope(rawLen, outLen, sr, rngL, 1, 0.05, 0.8, 0.10);
			var qEnvR = ambBuildBreathEnvelope(rawLen, outLen, sr, rngR, 1, 0.05, 0.8, 0.10);
			for (var qi = 0; qi < rawLen; qi++) {
				rawL[qi] = (qFloorC[qi] * 0.45 + qFloorL[qi] * 0.55) * 0.08 + (qAirL[qi] * 0.82 + qPresL[qi] * 0.24) * qEnvL[qi];
				rawR[qi] = (qFloorC[qi] * 0.45 + qFloorR[qi] * 0.55) * 0.08 + (qAirR[qi] * 0.82 + qPresR[qi] * 0.24) * qEnvR[qi];
			}
			var qLp = ambBiquadCoeffs("lowpass", Math.min(2600, sr * 0.42), Math.SQRT1_2, 0, sr);
			ambApplyBiquadLoopInPlace(rawL, qLp);
			ambApplyBiquadLoopInPlace(rawR, qLp);
			ambApplyDcBlockerInPlace(rawL, sr);
			ambApplyDcBlockerInPlace(rawR, sr);
		}

		var looped = ambEqualPowerCrossfade(rawL, rawR, outLen, fadeSamples);
		ambNormalizeStereo(looped.left, looped.right, meta.targetRmsDb, meta.maxPeakDb);
		return {
			left: looped.left,
			right: looped.right,
			sampleRate: sr,
			profile: meta.id
		};
	}

	// Fast pure-JS radix-2 FFT overlap-add stereo convolution for offline room IR rendering
	function convolveStereoFft(inL, inR, irL, irR) {
		var D = SF.dsp;
		var n = inL.length;
		var m = irL.length;
		var outL = new Float32Array(n);
		var outR = new Float32Array(n);
		if (n === 0 || m === 0 || !D || typeof D.fftRadix2 !== "function") {
			// Direct fallback if FFT helper unavailable
			var directLen = Math.min(m, 4096);
			for (var i = 0; i < n; i++) {
				var accL = 0, accR = 0;
				var lim = Math.min(i + 1, directLen);
				for (var k = 0; k < lim; k++) {
					accL += inL[i - k] * irL[k];
					accR += inR[i - k] * irR[k];
				}
				outL[i] = accL;
				outR[i] = accR;
			}
			return { left: outL, right: outR };
		}

		// Energy-normalize IR so wet tail stays balanced across room presets & sizes
		var irEnergy = 0;
		for (var e = 0; e < m; e++) irEnergy += irL[e] * irL[e] + irR[e] * irR[e];
		var irScale = irEnergy > 1e-9 ? 1 / Math.sqrt(irEnergy * 0.5) : 1;

		var fftSize = D.nextPow2(Math.max(512, m + 1024));
		if (fftSize > 65536) fftSize = 65536;
		var blockSize = Math.max(256, fftSize - Math.min(m, fftSize >> 1));
		var effM = Math.min(m, fftSize - blockSize + 1);

		var hReL = new Float64Array(fftSize), hImL = new Float64Array(fftSize);
		var hReR = new Float64Array(fftSize), hImR = new Float64Array(fftSize);
		for (var h = 0; h < effM; h++) {
			hReL[h] = irL[h] * irScale;
			hReR[h] = irR[h] * irScale;
		}
		D.fftRadix2(hReL, hImL, false);
		D.fftRadix2(hReR, hImR, false);

		var xRe = new Float64Array(fftSize), xIm = new Float64Array(fftSize);
		var yRe = new Float64Array(fftSize), yIm = new Float64Array(fftSize);

		function processChannel(src, hRe, hIm, dst) {
			for (var pos = 0; pos < n; pos += blockSize) {
				xRe.fill(0);
				xIm.fill(0);
				var copyLen = Math.min(blockSize, n - pos);
				for (var c = 0; c < copyLen; c++) xRe[c] = src[pos + c];
				D.fftRadix2(xRe, xIm, false);
				for (var k = 0; k < fftSize; k++) {
					var xr = xRe[k], xi = xIm[k];
					var hr = hRe[k], hi = hIm[k];
					yRe[k] = xr * hr - xi * hi;
					yIm[k] = xr * hi + xi * hr;
				}
				D.fftRadix2(yRe, yIm, true);
				var outEnd = Math.min(n, pos + fftSize);
				for (var o = pos; o < outEnd; o++) {
					dst[o] += yRe[o - pos];
				}
			}
		}

		processChannel(inL, hReL, hImL, outL);
		processChannel(inR, hReR, hImR, outR);
		return { left: outL, right: outR };
	}

	function applyThreeBandVoicingJs(left, right, voicing, sr) {
		var D = SF.dsp;
		if (!D || typeof D.biquadCoeffs !== "function") return;
		if (Math.abs(voicing.lowDb) > 0.08) {
			var cLo = D.biquadCoeffs("lowshelf", 120, Math.SQRT1_2, voicing.lowDb, sr);
			D.applyBiquadInPlace(left, cLo);
			D.applyBiquadInPlace(right, cLo);
		}
		if (Math.abs(voicing.midDb) > 0.08) {
			var cMd = D.biquadCoeffs("peaking", 1000, 0.9, voicing.midDb, sr);
			D.applyBiquadInPlace(left, cMd);
			D.applyBiquadInPlace(right, cMd);
		}
		if (Math.abs(voicing.highDb) > 0.08) {
			var cHi = D.biquadCoeffs("highshelf", 4800, Math.SQRT1_2, voicing.highDb, sr);
			D.applyBiquadInPlace(left, cHi);
			D.applyBiquadInPlace(right, cHi);
		}
	}

	function shiftDelayInPlace(buf, delaySamples) {
		var d = Math.round(delaySamples || 0);
		if (d <= 0) return buf;
		var n = buf.length;
		for (var i = n - 1; i >= 0; i--) {
			buf[i] = i >= d ? buf[i - d] : 0;
		}
		return buf;
	}

	function computeOfflineStats(left, right, sr) {
		var D = SF.dsp;
		var peakDb = D && typeof D.peakDb === "function" ? D.peakDb(left, right) : -140;
		var rmsDb = D && typeof D.rmsDb === "function" ? D.rmsDb(left, right) : -140;
		var lufs = D && typeof D.lufsIntegrated === "function" ? D.lufsIntegrated(left, right, sr) : rmsDb;
		return {
			peakDb: Number(peakDb.toFixed(2)),
			rmsDb: Number(rmsDb.toFixed(2)),
			lufs: Number(lufs.toFixed(2))
		};
	}

	// ---- Pure-JS Offline Mixer & Convolution Engine (used in Node VM & fallback) ----
	function renderOfflineJs(opts) {
		var sr = Math.max(8000, Math.round(opts.sampleRate || 48000));
		var durSec = clamp(Number(opts.durationSec) || 2.0, 0.1, 15.0);
		var n = Math.max(64, Math.round(durSec * sr));
		var seed = opts.seed === undefined ? 1337 : opts.seed;
		var snapshot = opts.snapshot || (typeof createDefaultMixerSnapshot === "function" ? createDefaultMixerSnapshot() : { strips: [], busMasters: {} });
		var strips = Array.isArray(snapshot.strips) ? snapshot.strips : [];
		var busMasters = snapshot.busMasters || {};
		var scene = opts.scene || (SF.acoustics && typeof SF.acoustics.createDefaultAcousticScene === "function" ? SF.acoustics.createDefaultAcousticScene("club", strips) : { room: { l: 18, w: 12, h: 5.5 }, mics: [], speakers: [], listeners: {} });
		var listenerObj = resolveListenerObj(opts.listenerPos, scene);
		var roomSimEnabled = opts.roomSimEnabled !== false;
		var srcMap = opts.stripSources || {};
		var D = SF.dsp;

		var lrL = new Float32Array(n), lrR = new Float32Array(n);
		var m1L = new Float32Array(n), m1R = new Float32Array(n);
		var mtxL = new Float32Array(n), mtxR = new Float32Array(n);
		var paflL = new Float32Array(n), paflR = new Float32Array(n);

		var anyPafl = strips.some(function (st, si) { return st && st.pafl && isPatchInputActive(si); });
		var paflSoloActive = anyPafl && opts.paflSolo !== false;
		var lrActive = isPatchOutputActive("LR");
		var m1Active = isPatchOutputActive("M1");
		var mtxActive = isPatchOutputActive("MTX1");
		var lrMaster = busMasters.LR || { fader: 0, mute: false };
		var m1Master = busMasters.M1 || { fader: -60, mute: true, geqEnabled: false, geqCuts: {} };
		var mtx1Master = busMasters.MTX1 || { fader: -60, mute: true, delayEnabled: false, delayMs: 0 };
		var activeStrips = 0;
		var preampClippedStrips = [];

		for (var i = 0; i < Math.min(NUM_STRIPS, strips.length); i++) {
			var s = strips[i];
			if (!s || !isPatchInputActive(i)) continue;
			var paflLin = (paflSoloActive && s.pafl) ? 0.24 : 0;
			var lrAssigned = s.lrAssign !== false;
			var faderLin = (!s.mute && lrActive && lrAssigned) ? computeStripGainLin(s, anyPafl, 0.22) : 0;
			var m1Lin = (!s.mute && m1Active && !m1Master.mute && m1Master.fader > -59) ? computeSendGainLin(s, "M1", 0.14) : 0;
			var mtxLin = (!s.mute && mtxActive && !mtx1Master.mute && mtx1Master.fader > -59) ? computeSendGainLin(s, "MTX1", 0.14) : 0;
			if (faderLin <= 0 && m1Lin <= 0 && mtxLin <= 0 && paflLin <= 0) continue;

			activeStrips++;
			var spec = srcMap[i] !== undefined ? srcMap[i] : srcMap[String(i)];
			var targetSpec = spec || (SF.sources && typeof SF.sources.defaultSourceIdForStrip === "function" ? SF.sources.defaultSourceIdForStrip(s, i) : "warm_pad_amaj7");
			var pcm = SF.sources && typeof SF.sources.renderSync === "function"
				? SF.sources.renderSync(targetSpec, { durationSec: durSec, sampleRate: sr, seed: seed + i * 37 })
				: { left: new Float32Array(n), right: new Float32Array(n) };
			var cL = Float32Array.from(pcm.left.subarray(0, Math.min(n, pcm.left.length)));
			var cR = Float32Array.from((pcm.right || pcm.left).subarray(0, Math.min(n, (pcm.right || pcm.left).length)));
			if (cL.length < n) {
				var padL = new Float32Array(n), padR = new Float32Array(n);
				padL.set(cL);
				padR.set(cR);
				cL = padL;
				cR = padR;
			}

			// Mic coloration model
			applyThreeBandVoicingJs(cL, cR, getMicVoicing(scene, i, s), sr);

			// Preamp gain (head of strip chain, before polarity/HPF/PEQ/gate/comp/sends/PAFL)
			var preampLin = computePreampGainLin(s);
			var stripPreampPeak = 0;
			if (preampLin !== 1.0) {
				for (var pgi = 0; pgi < n; pgi++) {
					var vl = cL[pgi] * preampLin;
					var vr = cR[pgi] * preampLin;
					var al = Math.abs(vl);
					var ar = Math.abs(vr);
					if (al > stripPreampPeak) stripPreampPeak = al;
					if (ar > stripPreampPeak) stripPreampPeak = ar;
					cL[pgi] = vl;
					cR[pgi] = vr;
				}
			} else {
				for (var pgc = 0; pgc < n; pgc++) {
					var alc = Math.abs(cL[pgc]);
					var arc = Math.abs(cR[pgc]);
					if (alc > stripPreampPeak) stripPreampPeak = alc;
					if (arc > stripPreampPeak) stripPreampPeak = arc;
				}
			}
			// AnalogIQ soft-clipping knee above 0.95 peak (transparent on normal -18 dBFS signals)
			if (stripPreampPeak > 0.95) {
				preampClippedStrips.push(i);
				for (var sci = 0; sci < n; sci++) {
					cL[sci] = softClipSample(cL[sci], 0.85, 0.98);
					cR[sci] = softClipSample(cR[sci], 0.85, 0.98);
				}
			}

			// Polarity
			if (s.polarity) {
				for (var pi = 0; pi < n; pi++) {
					cL[pi] = -cL[pi];
					cR[pi] = -cR[pi];
				}
			}

			// HPF
			if (s.hpf && D && typeof D.biquadCoeffs === "function") {
				var hpfC = D.biquadCoeffs("highpass", clamp(s.hpfHz || 80, 20, 400), Math.SQRT1_2, 0, sr);
				D.applyBiquadInPlace(cL, hpfC);
				D.applyBiquadInPlace(cR, hpfC);
			}

			// 4-band PEQ
			if (s.peqEnabled && Array.isArray(s.peqBands) && D && typeof D.biquadCoeffs === "function") {
				for (var bi = 0; bi < s.peqBands.length; bi++) {
					var b = s.peqBands[bi];
					if (!b || Math.abs(Number(b.gain) || 0) < 0.01) continue;
					var bc = D.biquadCoeffs(b.type || "peaking", b.freq || 1000, b.q || 1.4, b.gain, sr);
					D.applyBiquadInPlace(cL, bc);
					D.applyBiquadInPlace(cR, bc);
				}
			}

			// Gate
			if (s.gateEnabled && D && typeof D.applyGateStereo === "function") {
				var gRes = D.applyGateStereo(cL, cR, {
					threshDb: s.gateThresh != null ? s.gateThresh : -40,
					depthDb: s.gateDepth != null ? s.gateDepth : 20,
					attackMs: s.gateAttackMs || 5,
					holdMs: s.gateHoldMs || 50,
					releaseMs: s.gateReleaseMs || 200,
					sr: sr
				});
				cL = gRes.left;
				cR = gRes.right;
			}

			// Compressor (Qu compThresh up to +18 dB never throws!)
			if (s.compEnabled && D && typeof D.applyCompressorStereo === "function") {
				var compRes = D.applyCompressorStereo(cL, cR, {
					attackMs: s.compAttackMs || 10,
					releaseMs: s.compReleaseMs || 200,
					threshDb: clamp(Number(s.compThresh) || 0, -100, 18),
					ratio: clamp(Number(s.compRatio) || 1, 1, 20),
					kneeDb: clamp(Number(s.compKnee) || 0, 0, 40),
					makeupDb: Number(s.compMakeupDb) || 0,
					autoMakeup: false,
					sr: sr
				});
				cL = compRes.left;
				cR = compRes.right;
			}

			// Channel delay
			if (s.delayEnabled && s.delayMs > 0) {
				var dSamp = Math.round(clamp(s.delayMs, 0, 500) * 0.001 * sr);
				shiftDelayInPlace(cL, dSamp);
				shiftDelayInPlace(cR, dSamp);
			}

			// PAFL pre-fader tap (post-processing, pre-pan/lrAssign)
			if (paflLin > 0) {
				for (var pfi = 0; pfi < n; pfi++) {
					paflL[pfi] += cL[pfi] * paflLin;
					paflR[pfi] += cR[pfi] * paflLin;
				}
			}

			// Bus sends: M1 (pre/post handled in computeSendGainLin), MTX1
			if (m1Lin > 0) {
				for (var mi = 0; mi < n; mi++) {
					m1L[mi] += cL[mi] * m1Lin;
					m1R[mi] += cR[mi] * m1Lin;
				}
			}
			if (mtxLin > 0) {
				for (var mxi = 0; mxi < n; mxi++) {
					mtxL[mxi] += cL[mxi] * mtxLin;
					mtxR[mxi] += cR[mxi] * mtxLin;
				}
			}

			// Pan + lrAssign + fader
			if (faderLin > 0) {
				var pan = clamp((Number(s.pan) || 0) / 100, -1, 1);
				var angle = ((pan + 1) * Math.PI) / 4;
				var gl = Math.cos(angle) * Math.SQRT2 * faderLin;
				var gr = Math.sin(angle) * Math.SQRT2 * faderLin;
				for (var fi = 0; fi < n; fi++) {
					lrL[fi] += cL[fi] * gl;
					lrR[fi] += cR[fi] * gr;
				}
			}
		}

		// LR master bus + speaker voicing (muted in monitor output when PAFL solo is active)
		var lrGain = (!paflSoloActive && !lrMaster.mute && lrMaster.fader > -59) ? Math.min(1.6, dbToLin(lrMaster.fader)) : 0;
		var mixL = new Float32Array(n), mixR = new Float32Array(n);
		if (lrGain > 0) {
			applyThreeBandVoicingJs(lrL, lrR, getSpeakerVoicing(scene, listenerObj), sr);
			for (var li = 0; li < n; li++) {
				mixL[li] += lrL[li] * lrGain;
				mixR[li] += lrR[li] * lrGain;
			}
		}

		// M1 monitor bus -> 28-band GEQ -> acoustic stage wedge contribution
		var m1Gain = (!paflSoloActive && !m1Master.mute && m1Master.fader > -59) ? Math.min(1.2, dbToLin(m1Master.fader)) * 0.25 : 0;
		if (m1Gain > 0) {
			var geqCuts = m1Master.geqCuts || {};
			var geqFreqs = getGeqFreqs();
			if (m1Master.geqEnabled && D && typeof D.biquadCoeffs === "function") {
				for (var gi = 0; gi < geqFreqs.length; gi++) {
					var fHz = geqFreqs[gi];
					var cut = Number(geqCuts[fHz] || geqCuts[String(fHz)] || 0);
					if (Math.abs(cut) > 0.05) {
						var gc = D.biquadCoeffs("peaking", fHz, 4.32, clamp(cut, -15, 15), sr);
						D.applyBiquadInPlace(m1L, gc);
						D.applyBiquadInPlace(m1R, gc);
					}
				}
			}
			for (var m1i = 0; m1i < n; m1i++) {
				mixL[m1i] += m1L[m1i] * m1Gain;
				mixR[m1i] += m1R[m1i] * m1Gain;
			}
		}

		// MTX1 delay tower bus
		var mtxGain = (!paflSoloActive && !mtx1Master.mute && mtx1Master.fader > -59) ? Math.min(1.2, dbToLin(mtx1Master.fader)) * 0.35 : 0;
		if (mtxGain > 0) {
			if (mtx1Master.delayEnabled && mtx1Master.delayMs > 0) {
				var mtxDelayS = Math.round(clamp(mtx1Master.delayMs, 0, 500) * 0.001 * sr);
				shiftDelayInPlace(mtxL, mtxDelayS);
				shiftDelayInPlace(mtxR, mtxDelayS);
			}
			for (var ti = 0; ti < n; ti++) {
				mixL[ti] += mtxL[ti] * mtxGain;
				mixR[ti] += mtxR[ti] * mtxGain;
			}
		}

		// Opt-in light background venue ambience (OFF by default so existing bounces stay unchanged; muted during PAFL)
		var ambEnabled = opts.ambienceEnabled === true;
		var ambProfile = getAmbienceProfileMeta(opts.ambienceProfile).id;
		var ambLevelDb = resolveAmbienceLevelDb(opts.ambienceLevelDb);
		if (ambEnabled && !paflSoloActive) {
			var ambSeed = opts.ambienceSeed !== undefined ? opts.ambienceSeed : (seed + 9001);
			var ambPcm = synthesizeAmbienceStereo(sr, Math.min(durSec, AMBIENCE_DEFAULT_DURATION_SEC), ambProfile, ambSeed);
			var ambFParams = getAmbienceFilterParams(ambProfile, scene);
			var ambCoeffs = ambBiquadCoeffs(ambFParams.type, clamp(ambFParams.frequency, 400, sr * 0.44), ambFParams.Q, 0, sr);
			var ambL = Float32Array.from(ambPcm.left);
			var ambR = Float32Array.from(ambPcm.right);
			ambApplyBiquadLoopInPlace(ambL, ambCoeffs);
			ambApplyBiquadLoopInPlace(ambR, ambCoeffs);
			var ambGainLin = dbToLin(ambLevelDb);
			var ambLen = ambL.length;
			for (var ai = 0; ai < n; ai++) {
				var aIdx = ai % ambLen;
				mixL[ai] += ambL[aIdx] * ambGainLin;
				mixR[ai] += ambR[aIdx] * ambGainLin;
			}
		}

		// Room IR convolution (bypassed when PAFL solo is active)
		var irRt60 = 0;
		var isOutdoor = false;
		if (paflSoloActive) {
			for (var pi2 = 0; pi2 < n; pi2++) {
				mixL[pi2] = paflL[pi2];
				mixR[pi2] = paflR[pi2];
			}
		} else if (roomSimEnabled && SF.acoustics && typeof SF.acoustics.generateIR === "function") {
			var spk = getPrimarySpeaker(scene);
			var roomInfo = typeof SF.acoustics.computeRoom === "function" ? SF.acoustics.computeRoom(scene.room) : { rt60Mid: 1.0, isOutdoor: false };
			isOutdoor = Boolean(roomInfo.isOutdoor);
			var irDur = clamp(roomInfo.rt60Mid * 1.2 + 0.15, 0.45, Math.min(2.2, durSec));
			var ir = SF.acoustics.generateIR({
				room: scene.room,
				source: { x: spk.pos ? spk.pos.x : -4, y: spk.pos ? spk.pos.y : 3.2, z: spk.pos ? spk.pos.z : -4, speakerId: spk.speakerId, aim: spk.aim },
				listener: listenerObj,
				sampleRate: sr,
				maxOrder: 3,
				durationSec: irDur,
				seed: seed
			});
			irRt60 = ir.meta ? ir.meta.rt60 : roomInfo.rt60Mid;
			var wet = convolveStereoFft(mixL, mixR, ir.left, ir.right);
			var wetScale = isOutdoor ? 0.08 : 0.58;
			var dryScale = isOutdoor ? 0.96 : 0.72;
			for (var ri = 0; ri < n; ri++) {
				mixL[ri] = mixL[ri] * dryScale + wet.left[ri] * wetScale;
				mixR[ri] = mixR[ri] * dryScale + wet.right[ri] * wetScale;
			}
		}

		// Soft safety clamp to [-0.99, 0.99]
		for (var ci = 0; ci < n; ci++) {
			if (mixL[ci] > 0.99) mixL[ci] = 0.99;
			else if (mixL[ci] < -0.99) mixL[ci] = -0.99;
			if (mixR[ci] > 0.99) mixR[ci] = 0.99;
			else if (mixR[ci] < -0.99) mixR[ci] = -0.99;
		}

		var stats = computeOfflineStats(mixL, mixR, sr);
		return {
			left: mixL,
			right: mixR,
			sampleRate: sr,
			peakDb: stats.peakDb,
			rmsDb: stats.rmsDb,
			lufs: stats.lufs,
			meta: {
				backend: "js_dsp",
				roomSimEnabled: roomSimEnabled,
				paflActive: anyPafl,
				roomBypassedByPafl: paflSoloActive,
				listenerPos: opts.listenerPos || "foh",
				activeStrips: activeStrips,
				irRt60: irRt60,
				isOutdoor: isOutdoor,
				durationSec: n / sr,
				ambienceEnabled: ambEnabled,
				ambienceProfile: ambEnabled ? ambProfile : null,
				ambienceLevelDb: ambEnabled ? ambLevelDb : null,
				preampClippedStrips: preampClippedStrips
			}
		};
	}

	// ---- Native OfflineAudioContext Renderer (Chromium) ----
	async function renderOfflineNative(OAC, opts) {
		var sr = Math.max(8000, Math.round(opts.sampleRate || 48000));
		var durSec = clamp(Number(opts.durationSec) || 2.0, 0.1, 15.0);
		var n = Math.max(64, Math.round(durSec * sr));
		var seed = opts.seed === undefined ? 1337 : opts.seed;
		var snapshot = opts.snapshot || (typeof createDefaultMixerSnapshot === "function" ? createDefaultMixerSnapshot() : { strips: [], busMasters: {} });
		var strips = Array.isArray(snapshot.strips) ? snapshot.strips : [];
		var busMasters = snapshot.busMasters || {};
		var scene = opts.scene || (SF.acoustics && typeof SF.acoustics.createDefaultAcousticScene === "function" ? SF.acoustics.createDefaultAcousticScene("club", strips) : { room: { l: 18, w: 12, h: 5.5 }, mics: [], speakers: [], listeners: {} });
		var listenerObj = resolveListenerObj(opts.listenerPos, scene);
		var roomSimEnabled = opts.roomSimEnabled !== false;
		var srcMap = opts.stripSources || {};

		var ctx = new OAC(2, n, sr);
		var masterGain = ctx.createGain();
		masterGain.gain.value = 1.0;
		masterGain.connect(ctx.destination);

		var anyPafl = strips.some(function (st, si) { return st && st.pafl && isPatchInputActive(si); });
		var paflSoloActive = anyPafl && opts.paflSolo !== false;

		var lrBus = ctx.createGain();
		var lrMaster = busMasters.LR || { fader: 0, mute: false };
		lrBus.gain.value = (!paflSoloActive && !lrMaster.mute && lrMaster.fader > -59) ? Math.min(1.6, dbToLin(lrMaster.fader)) : 0;

		var spkV = getSpeakerVoicing(scene, listenerObj);
		var spkLo = ctx.createBiquadFilter(); spkLo.type = "lowshelf"; spkLo.frequency.value = 120; spkLo.gain.value = spkV.lowDb;
		var spkMd = ctx.createBiquadFilter(); spkMd.type = "peaking"; spkMd.frequency.value = 1000; spkMd.Q.value = 0.9; spkMd.gain.value = spkV.midDb;
		var spkHi = ctx.createBiquadFilter(); spkHi.type = "highshelf"; spkHi.frequency.value = 4800; spkHi.gain.value = spkV.highDb;
		lrBus.connect(spkLo); spkLo.connect(spkMd); spkMd.connect(spkHi);

		var roomIn = ctx.createGain();
		roomIn.gain.value = 1.0;
		spkHi.connect(roomIn);

		var m1Bus = ctx.createGain();
		var m1Master = busMasters.M1 || { fader: -60, mute: true, geqEnabled: false, geqCuts: {} };
		m1Bus.gain.value = (!paflSoloActive && !m1Master.mute && m1Master.fader > -59) ? Math.min(1.2, dbToLin(m1Master.fader)) * 0.25 : 0;
		var m1Head = m1Bus;
		var geqFreqs = getGeqFreqs();
		if (m1Master.geqEnabled) {
			var gCuts = m1Master.geqCuts || {};
			for (var gi = 0; gi < geqFreqs.length; gi++) {
				var fHz = geqFreqs[gi];
				var gDb = Number(gCuts[fHz] || gCuts[String(fHz)] || 0);
				if (Math.abs(gDb) > 0.05) {
					var gf = ctx.createBiquadFilter();
					gf.type = "peaking";
					gf.frequency.value = fHz;
					gf.Q.value = 4.32;
					gf.gain.value = clamp(gDb, -15, 15);
					m1Head.connect(gf);
					m1Head = gf;
				}
			}
		}
		m1Head.connect(roomIn);

		var mtxBus = ctx.createGain();
		var mtxMaster = busMasters.MTX1 || { fader: -60, mute: true, delayEnabled: false, delayMs: 0 };
		mtxBus.gain.value = (!paflSoloActive && !mtxMaster.mute && mtxMaster.fader > -59) ? Math.min(1.2, dbToLin(mtxMaster.fader)) * 0.35 : 0;
		var mtxDelay = ctx.createDelay(0.5);
		mtxDelay.delayTime.value = mtxMaster.delayEnabled ? clamp((mtxMaster.delayMs || 0) / 1000, 0, 0.5) : 0;
		mtxBus.connect(mtxDelay);
		mtxDelay.connect(roomIn);

		var paflBus = ctx.createGain();
		paflBus.gain.value = paflSoloActive ? 0.24 : 0;
		paflBus.connect(masterGain);

		var ambEnabled = opts.ambienceEnabled === true;
		var ambProfile = getAmbienceProfileMeta(opts.ambienceProfile).id;
		var ambLevelDb = resolveAmbienceLevelDb(opts.ambienceLevelDb);
		if (ambEnabled && !paflSoloActive) {
			var ambSeed = opts.ambienceSeed !== undefined ? opts.ambienceSeed : (seed + 9001);
			var ambPcm = synthesizeAmbienceStereo(sr, Math.min(durSec, AMBIENCE_DEFAULT_DURATION_SEC), ambProfile, ambSeed);
			var ambSrc = ctx.createBufferSource();
			ambSrc.buffer = stereoPcmToAudioBuffer(ctx, ambPcm);
			ambSrc.loop = true;
			var ambFParams = getAmbienceFilterParams(ambProfile, scene);
			var ambFlt = ctx.createBiquadFilter();
			ambFlt.type = ambFParams.type;
			ambFlt.frequency.value = clamp(ambFParams.frequency, 400, sr * 0.44);
			ambFlt.Q.value = ambFParams.Q;
			var ambGainNode = ctx.createGain();
			ambGainNode.gain.value = dbToLin(ambLevelDb);
			ambSrc.connect(ambFlt);
			ambFlt.connect(ambGainNode);
			ambGainNode.connect(roomIn);
			ambSrc.start(0);
		}

		var irRt60 = 0;
		var isOutdoor = false;
		if (!paflSoloActive && roomSimEnabled && SF.acoustics && typeof SF.acoustics.generateIR === "function") {
			var spk = getPrimarySpeaker(scene);
			var roomInfo = typeof SF.acoustics.computeRoom === "function" ? SF.acoustics.computeRoom(scene.room) : { rt60Mid: 1.0, isOutdoor: false };
			isOutdoor = Boolean(roomInfo.isOutdoor);
			var irDur = clamp(roomInfo.rt60Mid * 1.2 + 0.15, 0.45, Math.min(2.2, durSec));
			var ir = SF.acoustics.generateIR({
				room: scene.room,
				source: { x: spk.pos ? spk.pos.x : -4, y: spk.pos ? spk.pos.y : 3.2, z: spk.pos ? spk.pos.z : -4, speakerId: spk.speakerId, aim: spk.aim },
				listener: listenerObj,
				sampleRate: sr,
				maxOrder: 3,
				durationSec: irDur,
				seed: seed
			});
			irRt60 = ir.meta ? ir.meta.rt60 : roomInfo.rt60Mid;
			var conv = ctx.createConvolver();
			conv.normalize = true;
			conv.buffer = stereoPcmToAudioBuffer(ctx, { left: ir.left, right: ir.right, sampleRate: sr });
			var dryG = ctx.createGain();
			var wetG = ctx.createGain();
			dryG.gain.value = isOutdoor ? 0.96 : 0.72;
			wetG.gain.value = isOutdoor ? 0.08 : 0.58;
			roomIn.connect(dryG);
			roomIn.connect(conv);
			conv.connect(wetG);
			dryG.connect(masterGain);
			wetG.connect(masterGain);
		} else {
			roomIn.connect(masterGain);
		}

		var lrActive = isPatchOutputActive("LR");
		var m1Active = isPatchOutputActive("M1");
		var mtxActive = isPatchOutputActive("MTX1");
		var activeStrips = 0;

		for (var i = 0; i < Math.min(NUM_STRIPS, strips.length); i++) {
			var s = strips[i];
			if (!s || !isPatchInputActive(i)) continue;
			var paflLin = (paflSoloActive && s.pafl) ? 1.0 : 0;
			var lrAssigned = s.lrAssign !== false;
			var faderLin = (!s.mute && lrActive && lrAssigned) ? computeStripGainLin(s, anyPafl, 0.22) : 0;
			var m1Lin = (!s.mute && m1Active && !m1Master.mute && m1Master.fader > -59) ? computeSendGainLin(s, "M1", 0.14) : 0;
			var mtxLin = (!s.mute && mtxActive && !mtxMaster.mute && mtxMaster.fader > -59) ? computeSendGainLin(s, "MTX1", 0.14) : 0;
			if (faderLin <= 0 && m1Lin <= 0 && mtxLin <= 0 && paflLin <= 0) continue;

			activeStrips++;
			var spec = srcMap[i] !== undefined ? srcMap[i] : srcMap[String(i)];
			var srcNode = ctx.createBufferSource();
			srcNode.buffer = renderStripAudioBuffer(ctx, spec, s, i, durSec, seed + i * 37);

			var mv = getMicVoicing(scene, i, s);
			var mLo = ctx.createBiquadFilter(); mLo.type = "lowshelf"; mLo.frequency.value = 120; mLo.gain.value = mv.lowDb;
			var mMd = ctx.createBiquadFilter(); mMd.type = "peaking"; mMd.frequency.value = 1000; mMd.Q.value = 0.9; mMd.gain.value = mv.midDb;
			var mHi = ctx.createBiquadFilter(); mHi.type = "highshelf"; mHi.frequency.value = 4800; mHi.gain.value = mv.highDb;

			var preampGain = ctx.createGain();
			preampGain.gain.value = computePreampGainLin(s);

			var pol = ctx.createGain();
			pol.gain.value = s.polarity ? -1 : 1;

			var hpf = ctx.createBiquadFilter();
			hpf.type = "highpass";
			hpf.frequency.value = s.hpf ? clamp(s.hpfHz || 80, 20, sr * 0.44) : 20;
			hpf.Q.value = Math.SQRT1_2;

			var head = hpf;
			srcNode.connect(mLo); mLo.connect(mMd); mMd.connect(mHi); mHi.connect(preampGain); preampGain.connect(pol); pol.connect(hpf);

			var peqBands = Array.isArray(s.peqBands) ? s.peqBands : [];
			for (var bi = 0; bi < peqBands.length; bi++) {
				var b = peqBands[bi];
				var flt = ctx.createBiquadFilter();
				flt.type = mapWebAudioFilterType(b.type);
				flt.frequency.value = clamp(b.freq || 1000, 20, sr * 0.44);
				flt.Q.value = Math.max(0.2, b.q || 1.4);
				flt.gain.value = s.peqEnabled ? clamp(b.gain || 0, -24, 24) : 0;
				head.connect(flt);
				head = flt;
			}

			var comp = ctx.createDynamicsCompressor();
			// CRITICAL: Qu compThresh goes up to +18 dB; WebAudio throws outside [-100, 0]!
			comp.threshold.value = clampCompThresh(s.compThresh);
			comp.ratio.value = s.compEnabled ? clamp(s.compRatio || 1, 1, 20) : 1;
			comp.knee.value = clamp(s.compKnee || 0, 0, 40);
			comp.attack.value = clamp((s.compAttackMs || 10) / 1000, 0, 1);
			comp.release.value = clamp((s.compReleaseMs || 200) / 1000, 0, 1);

			var makeup = ctx.createGain();
			makeup.gain.value = s.compEnabled ? dbToLin(s.compMakeupDb || 0) : 1;

			var chDelay = ctx.createDelay(0.5);
			chDelay.delayTime.value = s.delayEnabled ? clamp((s.delayMs || 0) / 1000, 0, 0.5) : 0;

			head.connect(comp); comp.connect(makeup); makeup.connect(chDelay);

			if (paflLin > 0) {
				var paflG = ctx.createGain();
				paflG.gain.value = paflLin;
				chDelay.connect(paflG);
				paflG.connect(paflBus);
			}
			if (m1Lin > 0) {
				var m1S = ctx.createGain();
				m1S.gain.value = m1Lin;
				chDelay.connect(m1S);
				m1S.connect(m1Bus);
			}
			if (mtxLin > 0) {
				var mtxS = ctx.createGain();
				mtxS.gain.value = mtxLin;
				chDelay.connect(mtxS);
				mtxS.connect(mtxBus);
			}

			var faderG = ctx.createGain();
			faderG.gain.value = faderLin;
			if (ctx.createStereoPanner) {
				var panner = ctx.createStereoPanner();
				panner.pan.value = clamp((s.pan || 0) / 100, -1, 1);
				chDelay.connect(panner);
				panner.connect(faderG);
			} else {
				chDelay.connect(faderG);
			}
			faderG.connect(lrBus);

			srcNode.start(0);
		}

		var rendered = await ctx.startRendering();
		var outL = Float32Array.from(rendered.getChannelData(0));
		var outR = Float32Array.from(rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : rendered.getChannelData(0));
		var stats = computeOfflineStats(outL, outR, sr);
		return {
			left: outL,
			right: outR,
			sampleRate: sr,
			peakDb: stats.peakDb,
			rmsDb: stats.rmsDb,
			lufs: stats.lufs,
			meta: {
				backend: "offline_audio_context",
				roomSimEnabled: roomSimEnabled,
				paflActive: anyPafl,
				roomBypassedByPafl: paflSoloActive,
				listenerPos: opts.listenerPos || "foh",
				activeStrips: activeStrips,
				irRt60: irRt60,
				isOutdoor: isOutdoor,
				durationSec: outL.length / sr,
				ambienceEnabled: ambEnabled,
				ambienceProfile: ambEnabled ? ambProfile : null,
				ambienceLevelDb: ambEnabled ? ambLevelDb : null
			}
		};
	}

	SF.audio = SF.audio || {};
	var _sharedCueCtx = null;

	function getCueAudioContext(preferredCtx) {
		if (preferredCtx && preferredCtx.state !== "closed" && typeof preferredCtx.createOscillator === "function" && typeof preferredCtx.createGain === "function") {
			return preferredCtx;
		}
		if (SF.engine && SF.engine.ctx && SF.engine.ctx.state !== "closed" && typeof SF.engine.ctx.createOscillator === "function" && typeof SF.engine.ctx.createGain === "function") {
			return SF.engine.ctx;
		}
		if (_sharedCueCtx && _sharedCueCtx.state !== "closed") {
			return _sharedCueCtx;
		}
		var AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext))
			|| (typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext));
		if (!AC) return null;
		try {
			_sharedCueCtx = new AC();
			return _sharedCueCtx;
		} catch {
			return null;
		}
	}

	function setAudioParamAt(param, val, t) {
		if (!param) return;
		if (typeof param.setValueAtTime === "function") param.setValueAtTime(val, t);
		param.value = val;
	}

	function rampAudioParamTo(param, val, t) {
		if (!param) return;
		if (typeof param.exponentialRampToValueAtTime === "function") {
			param.exponentialRampToValueAtTime(Math.max(0.0001, val), t);
		} else if (typeof param.linearRampToValueAtTime === "function") {
			param.linearRampToValueAtTime(val, t);
		} else {
			param.value = val;
		}
	}

	function playCountdownCueInternal(preferredCtx, step, label, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var rawStep = Number(step);
		var sVal = Number.isFinite(rawStep) ? Math.max(0, Math.round(rawStep)) : 0;
		var mode = sVal === 0 ? "go" : "tick";
		var freqHz = sVal === 0 ? 1046.5 : (sVal === 1 ? 988 : (sVal === 2 ? 880 : (sVal === 3 ? 784 : 660)));
		var played = false;

		var ctx = getCueAudioContext(preferredCtx);
		if (ctx && ctx.destination) {
			try {
				if (ctx.state === "suspended" && typeof ctx.resume === "function") {
					var rp = ctx.resume();
					if (rp && typeof rp.catch === "function") rp.catch(function () {});
				}
				var now = (typeof ctx.currentTime === "number" && Number.isFinite(ctx.currentTime)) ? ctx.currentTime : 0;
				var env = ctx.createGain();
				env.connect(ctx.destination);

				if (sVal > 0) {
					var oscSin = ctx.createOscillator();
					var oscTri = ctx.createOscillator();
					var gSin = ctx.createGain();
					var gTri = ctx.createGain();
					oscSin.type = "sine";
					oscTri.type = "triangle";
					setAudioParamAt(oscSin.frequency, freqHz, now);
					setAudioParamAt(oscTri.frequency, freqHz, now);
					setAudioParamAt(gSin.gain, 0.7, now);
					setAudioParamAt(gTri.gain, 0.3, now);
					setAudioParamAt(env.gain, 0.0001, now);
					if (typeof env.gain.linearRampToValueAtTime === "function") env.gain.linearRampToValueAtTime(0.2, now + 0.006);
					else env.gain.value = 0.2;
					rampAudioParamTo(env.gain, 0.0001, now + 0.095);
					oscSin.connect(gSin);
					oscTri.connect(gTri);
					gSin.connect(env);
					gTri.connect(env);
					oscSin.start(now);
					oscTri.start(now);
					oscSin.stop(now + 0.11);
					oscTri.stop(now + 0.11);
				} else {
					var oscRoot = ctx.createOscillator();
					var oscFifth = ctx.createOscillator();
					var gRoot = ctx.createGain();
					var gFifth = ctx.createGain();
					oscRoot.type = "sine";
					oscFifth.type = "triangle";
					setAudioParamAt(oscRoot.frequency, 1046.5, now);
					setAudioParamAt(oscFifth.frequency, 1568, now);
					setAudioParamAt(gRoot.gain, 0.6, now);
					setAudioParamAt(gFifth.gain, 0.4, now);
					setAudioParamAt(env.gain, 0.0001, now);
					if (typeof env.gain.linearRampToValueAtTime === "function") env.gain.linearRampToValueAtTime(0.25, now + 0.006);
					else env.gain.value = 0.25;
					rampAudioParamTo(env.gain, 0.0001, now + 0.246);
					oscRoot.connect(gRoot);
					oscFifth.connect(gFifth);
					gRoot.connect(env);
					gFifth.connect(env);
					oscRoot.start(now);
					oscFifth.start(now);
					oscRoot.stop(now + 0.26);
					oscFifth.stop(now + 0.26);
				}
				played = true;
			} catch {
				played = false;
			}
		}

		if (o.voiceEnabled === true && typeof speechSynthesis !== "undefined" && speechSynthesis && typeof speechSynthesis.speak === "function") {
			try {
				var Utter = typeof SpeechSynthesisUtterance === "function" ? SpeechSynthesisUtterance : null;
				if (Utter) {
					var cueText = sVal > 0 ? String(sVal) : ("Go! " + (label || ""));
					var utter = new Utter(cueText.trim());
					utter.rate = 1.15;
					speechSynthesis.speak(utter);
				}
			} catch {}
		}

		return { played: played, step: sVal, freqHz: freqHz, mode: mode };
	}

	SF.audio.playCountdownCue = function (step, label, opts) {
		return playCountdownCueInternal(null, step, label, opts);
	};

	SF.engineHelpers = {
		isSendPre: isSendPre,
		isSendAssigned: isSendAssigned,
		isStripClosedLoop: isStripClosedLoop,
		getMicVoicing: getMicVoicing,
		computePreampDeltaDb: computePreampDeltaDb,
		computePreampGainLin: computePreampGainLin,
		computeStripGainLin: computeStripGainLin,
		computeSendGainLin: computeSendGainLin,
		computeFeedbackRegime: computeFeedbackRegime,
		makeSoftClipCurve: makeSoftClipCurve,
		AMBIENCE_PROFILES: AMBIENCE_PROFILES,
		synthesizeAmbienceStereo: synthesizeAmbienceStereo
	};

	return class WebAudioMixerEngine {
		constructor() {
			this.ctx = null;
			this.masterGain = null;
			this.masterAnalyser = null;
			this.masterAnalyserL = null;
			this.masterAnalyserR = null;
			this.masterSplitter = null;
			this.lrBus = null;
			this.m1Bus = null;
			this.m1GeqFilters = [];
			this.m1MasterGain = null;
			this.mtx1Bus = null;
			this.mtx1Delay = null;
			this.mtx1MasterGain = null;
			this.paflBus = null;
			this.speakerFilters = [];
			this.roomInBus = null;
			this.roomPostBus = null;
			this.dryGain = null;
			this.wetGain = null;
			this.convolverA = null;
			this.convolverB = null;
			this.convolverGainA = null;
			this.convolverGainB = null;
			this._activeConvolver = "A";
			this._irTimer = null;
			this._irVersion = 0;

			this.feedbackOsc = null;
			this.feedbackFilter = null;
			this.feedbackGain = null;
			this.fbDelay = null;
			this.fbRes1 = null;
			this.fbRes2 = null;
			this.fbSoftClip = null;
			this.fbLoopGain = null;
			this._roomPickupSource = null;
			this.chains = [];
			this.enabled = false;

			this.stripSources = {};
			this._sourceKeys = new Array(NUM_STRIPS).fill("");
			this._bufferCache = new Map();
			this._lastSnapshot = null;
			this.scene = null;
			this.listenerPos = "foh";
			this.roomSimEnabled = true;
			this._auditionNode = null;
			this._auditionGain = null;
			this._tmpTimeBuf = null;
			this._tmpTimeBufL = null;
			this._tmpTimeBufR = null;
			this._tmpFreqBuf = null;
			this._smoothedLufs = -100;

			this.ambience = {
				enabled: false,
				profile: AMBIENCE_PROFILE_DEFAULT,
				levelDb: AMBIENCE_LEVEL_DEFAULT_DB
			};
			this._ambienceSource = null;
			this._ambienceFilter = null;
			this._ambienceGain = null;
			this._ambienceBufferCache = new Map();
			this._ambienceActiveProfile = null;
			this._unsubShowAmbience = null;
			var self = this;
			if (SF.bus && typeof SF.bus.on === "function") {
				this._unsubShowAmbience = SF.bus.on("show:ambience", function (payload) {
					if (payload && typeof payload === "object") {
						self.setAmbience(payload);
					}
				});
			}

			if (!SF.engine) SF.engine = this;
		}

		toggle(snapshot, feedbackHz, loopGain) {
			if (!this.ctx) this.initGraph(snapshot, feedbackHz);
			if (this.ctx && this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
				this.ctx.resume();
			}
			this.enabled = !this.enabled;
			this.sync(snapshot, feedbackHz, loopGain);
			return this.enabled;
		}

		initGraph(snapshot, feedbackHz) {
			var AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext))
				|| (typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext));
			if (!AC) return;

			var snap = snapshot || this._lastSnapshot || (typeof createDefaultMixerSnapshot === "function" ? createDefaultMixerSnapshot() : { strips: [], busMasters: {} });
			this._lastSnapshot = snap;
			if (!this.scene && SF.acoustics && typeof SF.acoustics.createDefaultAcousticScene === "function") {
				this.scene = SF.acoustics.createDefaultAcousticScene("club", snap.strips);
			}

			var ctx = new AC();
			this.ctx = ctx;

			var masterGain = ctx.createGain();
			masterGain.gain.value = 0.24;
			masterGain.connect(ctx.destination);
			this.masterGain = masterGain;

			var masterAnalyser = ctx.createAnalyser();
			masterAnalyser.fftSize = 2048;
			masterAnalyser.smoothingTimeConstant = 0.65;
			this.masterAnalyser = masterAnalyser;

			var masterSplitter = ctx.createChannelSplitter(2);
			var masterAnalyserL = ctx.createAnalyser();
			var masterAnalyserR = ctx.createAnalyser();
			masterAnalyserL.fftSize = 1024;
			masterAnalyserR.fftSize = 1024;
			this.masterSplitter = masterSplitter;
			this.masterAnalyserL = masterAnalyserL;
			this.masterAnalyserR = masterAnalyserR;

			var roomPostBus = ctx.createGain();
			roomPostBus.gain.value = 1.0;
			roomPostBus.connect(masterAnalyser);
			roomPostBus.connect(masterSplitter);
			masterSplitter.connect(masterAnalyserL, 0);
			masterSplitter.connect(masterAnalyserR, 1);
			masterAnalyser.connect(masterGain);
			this.roomPostBus = roomPostBus;

			// Room dry / double-buffered clickless convolver wet paths
			var roomInBus = ctx.createGain();
			roomInBus.gain.value = 1.0;
			this.roomInBus = roomInBus;

			var dryGain = ctx.createGain();
			dryGain.gain.value = this.roomSimEnabled ? 0.72 : 1.0;
			var wetGain = ctx.createGain();
			wetGain.gain.value = this.roomSimEnabled ? 0.45 : 0.0;
			roomInBus.connect(dryGain);
			dryGain.connect(roomPostBus);
			this.dryGain = dryGain;
			this.wetGain = wetGain;

			var convA = ctx.createConvolver();
			var convB = ctx.createConvolver();
			convA.normalize = true;
			convB.normalize = true;
			var cgA = ctx.createGain();
			var cgB = ctx.createGain();
			cgA.gain.value = 1;
			cgB.gain.value = 0;
			roomInBus.connect(convA);
			roomInBus.connect(convB);
			convA.connect(cgA);
			convB.connect(cgB);
			cgA.connect(wetGain);
			cgB.connect(wetGain);
			wetGain.connect(roomPostBus);
			this.convolverA = convA;
			this.convolverB = convB;
			this.convolverGainA = cgA;
			this.convolverGainB = cgB;
			this._activeConvolver = "A";

			// Speaker voicing/dispersion filters
			var lrBus = ctx.createGain();
			lrBus.gain.value = 1.0;
			var spkLo = ctx.createBiquadFilter(); spkLo.type = "lowshelf"; spkLo.frequency.value = 120;
			var spkMd = ctx.createBiquadFilter(); spkMd.type = "peaking"; spkMd.frequency.value = 1000; spkMd.Q.value = 0.9;
			var spkHi = ctx.createBiquadFilter(); spkHi.type = "highshelf"; spkHi.frequency.value = 4800;
			lrBus.connect(spkLo);
			spkLo.connect(spkMd);
			spkMd.connect(spkHi);
			spkHi.connect(roomInBus);
			this.lrBus = lrBus;
			this.speakerFilters = [spkLo, spkMd, spkHi];

			// M1 monitor bus -> 28-band GEQ (cascaded 1/3-oct peaking filters) -> acoustic wedge spill into room
			var m1Bus = ctx.createGain();
			m1Bus.gain.value = 1.0;
			var geqFreqs = getGeqFreqs();
			var m1GeqFilters = [];
			var m1Tail = m1Bus;
			for (var gi = 0; gi < geqFreqs.length; gi++) {
				var gf = ctx.createBiquadFilter();
				gf.type = "peaking";
				gf.frequency.value = geqFreqs[gi];
				gf.Q.value = 4.32;
				gf.gain.value = 0;
				m1Tail.connect(gf);
				m1Tail = gf;
				m1GeqFilters.push(gf);
			}
			var m1MasterGain = ctx.createGain();
			m1MasterGain.gain.value = 0;
			m1Tail.connect(m1MasterGain);
			m1MasterGain.connect(roomInBus);
			this.m1Bus = m1Bus;
			this.m1GeqFilters = m1GeqFilters;
			this.m1MasterGain = m1MasterGain;

			// MTX1 delay tower bus
			var mtx1Bus = ctx.createGain();
			var mtx1Delay = ctx.createDelay(0.5);
			var mtx1MasterGain = ctx.createGain();
			mtx1MasterGain.gain.value = 0;
			mtx1Bus.connect(mtx1Delay);
			mtx1Delay.connect(mtx1MasterGain);
			mtx1MasterGain.connect(roomInBus);
			this.mtx1Bus = mtx1Bus;
			this.mtx1Delay = mtx1Delay;
			this.mtx1MasterGain = mtx1MasterGain;

			// Dedicated PAFL Solo Bus -> roomPostBus (bypasses speakerFilters, roomInBus, convolvers, ambience)
			var paflBus = ctx.createGain();
			paflBus.gain.value = 0;
			paflBus.connect(roomPostBus);
			this.paflBus = paflBus;

			// Dynamic Larsen feedback resonator + multi-mode room-reflection feedback loop
			var fbOsc = ctx.createOscillator();
			fbOsc.type = "sine";
			fbOsc.frequency.value = feedbackHz || 2500;
			var fbFilter = ctx.createBiquadFilter();
			fbFilter.type = "bandpass";
			fbFilter.frequency.value = feedbackHz || 2500;
			fbFilter.Q.value = 6.0;
			var fbGain = ctx.createGain();
			fbGain.gain.value = 0;
			fbOsc.connect(fbFilter);
			fbFilter.connect(fbGain);

			if (typeof ctx.createDelay === "function" && typeof ctx.createWaveShaper === "function") {
				var fbDelay = ctx.createDelay(0.15);
				fbDelay.delayTime.value = 0.016;
				var maxFbFreq = Math.min(14000, (ctx.sampleRate || 48000) * 0.44);
				var initFbHz = clamp(feedbackHz || 2500, 40, maxFbFreq);
				var fbRes1 = ctx.createBiquadFilter();
				fbRes1.type = "bandpass";
				fbRes1.frequency.value = initFbHz;
				fbRes1.Q.value = 6.0;
				var fbRes2 = ctx.createBiquadFilter();
				fbRes2.type = "bandpass";
				fbRes2.frequency.value = clamp(initFbHz * 0.5, 40, maxFbFreq);
				fbRes2.Q.value = 6.0;
				var fbSoftClip = ctx.createWaveShaper();
				try { fbSoftClip.curve = makeSoftClipCurve(0.75, 0.92); } catch {}
				try { fbSoftClip.oversample = "2x"; } catch {}
				var fbLoopGain = ctx.createGain();
				fbLoopGain.gain.value = 0;

				roomPostBus.connect(fbDelay);
				fbGain.connect(fbDelay);
				fbDelay.connect(fbRes1);
				fbDelay.connect(fbRes2);
				fbRes1.connect(fbSoftClip);
				fbRes2.connect(fbSoftClip);
				fbSoftClip.connect(fbLoopGain);
				fbLoopGain.connect(roomInBus);

				this.fbDelay = fbDelay;
				this.fbRes1 = fbRes1;
				this.fbRes2 = fbRes2;
				this.fbSoftClip = fbSoftClip;
				this.fbLoopGain = fbLoopGain;
			} else {
				fbGain.connect(roomInBus);
				this.fbDelay = null;
				this.fbRes1 = null;
				this.fbRes2 = null;
				this.fbSoftClip = null;
				this.fbLoopGain = null;
			}
			fbOsc.start();
			this.feedbackOsc = fbOsc;
			this.feedbackFilter = fbFilter;
			this.feedbackGain = fbGain;

			// Shared looping pink-filtered room-pickup floor (feeds each open mic before preamp/gate/EQ/comp)
			this._roomPickupSource = null;
			if (typeof ctx.createBuffer === "function" && typeof ctx.createBufferSource === "function") {
				try {
					var rpPcm = synthesizeRoomPickupStereo(ctx.sampleRate, 2.0, 9901);
					var rpBuf = stereoPcmToAudioBuffer(ctx, rpPcm);
					var rpSrc = ctx.createBufferSource();
					rpSrc.buffer = rpBuf;
					rpSrc.loop = true;
					try { rpSrc.start(); } catch {}
					this._roomPickupSource = rpSrc;
				} catch {
					this._roomPickupSource = null;
				}
			}

			// Light background venue ambience -> room-aware filter -> ambienceGain -> roomInBus
			// (passes through 3D room IR convolver; never enters per-strip stripAnalyser meters or strip gates)
			var ambMeta = getAmbienceProfileMeta(this.ambience && this.ambience.profile);
			var ambFParams = getAmbienceFilterParams(ambMeta.id, this.scene);
			var ambFilter = ctx.createBiquadFilter();
			ambFilter.type = ambFParams.type;
			ambFilter.frequency.value = clamp(ambFParams.frequency, 400, ctx.sampleRate * 0.44);
			ambFilter.Q.value = ambFParams.Q;
			var ambGain = ctx.createGain();
			ambGain.gain.value = 0;
			ambFilter.connect(ambGain);
			ambGain.connect(roomInBus);
			this._ambienceFilter = ambFilter;
			this._ambienceGain = ambGain;
			this._ambienceSource = null;
			this._ambienceActiveProfile = null;

			// Build 24 full channel strips
			var strips = Array.isArray(snap.strips) ? snap.strips : [];
			this.chains = [];
			for (var i = 0; i < NUM_STRIPS; i++) {
				var s = strips[i] || {
					id: i, name: "", cat: "none", baseHz: DEFAULT_FALLBACK_FREQS[i],
					fader: -60, gain: 28, pan: 0, lrAssign: true, mute: false, polarity: false,
					hpf: false, hpfHz: 80, peqEnabled: false, peqBands: [
						{ freq: 100, gain: 0, q: 1.4, type: "lowshelf" },
						{ freq: 400, gain: 0, q: 1.4, type: "peaking" },
						{ freq: 2000, gain: 0, q: 1.4, type: "peaking" },
						{ freq: 8000, gain: 0, q: 1.4, type: "highshelf" }
					],
					compEnabled: false, compThresh: 0, compRatio: 2, compKnee: 0,
					compAttackMs: 10, compReleaseMs: 200, compMakeupDb: 0,
					delayEnabled: false, delayMs: 0, sends: {}
				};
				this.chains.push(this._buildStripChain(ctx, s, i));
			}

			this._applyTransducerFilters();
			this._rebuildIrNow();
		}

		_buildStripChain(ctx, s, idx) {
			var sourceInput = ctx.createGain();
			sourceInput.gain.value = 1.0;

			var roomPickupGain = null;
			if (this._roomPickupSource) {
				roomPickupGain = ctx.createGain();
				roomPickupGain.gain.value = 0;
				try {
					this._roomPickupSource.connect(roomPickupGain);
					roomPickupGain.connect(sourceInput);
				} catch {
					roomPickupGain = null;
				}
			}

			var mLo = ctx.createBiquadFilter(); mLo.type = "lowshelf"; mLo.frequency.value = 120;
			var mMd = ctx.createBiquadFilter(); mMd.type = "peaking"; mMd.frequency.value = 1000; mMd.Q.value = 0.9;
			var mHi = ctx.createBiquadFilter(); mHi.type = "highshelf"; mHi.frequency.value = 4800;

			var preampGain = ctx.createGain();
			preampGain.gain.value = computePreampGainLin(s);

			var preampClipper = null;
			if (typeof ctx.createWaveShaper === "function") {
				preampClipper = ctx.createWaveShaper();
				try { preampClipper.curve = makeSoftClipCurve(0.85, 0.98); } catch {}
				try { preampClipper.oversample = "2x"; } catch {}
			}

			var polarityGain = ctx.createGain();
			polarityGain.gain.value = s.polarity ? -1 : 1;

			var hpf = ctx.createBiquadFilter();
			hpf.type = "highpass";
			hpf.frequency.value = s.hpf ? clamp(s.hpfHz || 80, 20, ctx.sampleRate * 0.44) : 20;
			hpf.Q.value = Math.SQRT1_2;

			var peqBands = Array.isArray(s.peqBands) ? s.peqBands : [];
			var peqFilters = [];
			for (var bi = 0; bi < 4; bi++) {
				var b = peqBands[bi] || { freq: 1000, q: 1.4, gain: 0, type: "peaking" };
				var flt = ctx.createBiquadFilter();
				flt.type = mapWebAudioFilterType(b.type);
				flt.frequency.value = clamp(b.freq || 1000, 20, ctx.sampleRate * 0.44);
				flt.Q.value = Math.max(0.2, b.q || 1.4);
				flt.gain.value = s.peqEnabled ? clamp(b.gain || 0, -24, 24) : 0;
				peqFilters.push(flt);
			}

			var gateGain = ctx.createGain();
			gateGain.gain.value = 1.0;

			var comp = ctx.createDynamicsCompressor();
			// CRITICAL: clamp Qu compThresh (+18 max) into WebAudio valid [-100, 0] range
			comp.threshold.value = clampCompThresh(s.compThresh);
			comp.ratio.value = s.compEnabled ? clamp(s.compRatio || 1, 1, 20) : 1;
			comp.knee.value = clamp(s.compKnee || 0, 0, 40);
			comp.attack.value = clamp((s.compAttackMs || 10) / 1000, 0, 1);
			comp.release.value = clamp((s.compReleaseMs || 200) / 1000, 0, 1);

			var makeup = ctx.createGain();
			makeup.gain.value = s.compEnabled ? dbToLin(s.compMakeupDb || 0) : 1;

			var chDelay = ctx.createDelay(0.5);
			chDelay.delayTime.value = s.delayEnabled ? clamp((s.delayMs || 0) / 1000, 0, 0.5) : 0;

			var stripAnalyser = ctx.createAnalyser();
			stripAnalyser.fftSize = 512;

			var panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
			if (panner) panner.pan.value = clamp((s.pan || 0) / 100, -1, 1);

			var lrAssignGain = ctx.createGain();
			lrAssignGain.gain.value = s.lrAssign !== false ? 1 : 0;

			var faderGain = ctx.createGain();
			faderGain.gain.value = 0;

			var m1SendGain = ctx.createGain();
			m1SendGain.gain.value = 0;
			var mtx1SendGain = ctx.createGain();
			mtx1SendGain.gain.value = 0;
			var paflGain = ctx.createGain();
			paflGain.gain.value = 0;

			sourceInput.connect(mLo);
			mLo.connect(mMd);
			mMd.connect(mHi);
			mHi.connect(preampGain);
			if (preampClipper) {
				preampGain.connect(preampClipper);
				preampClipper.connect(polarityGain);
			} else {
				preampGain.connect(polarityGain);
			}
			polarityGain.connect(hpf);
			hpf.connect(peqFilters[0]);
			peqFilters[0].connect(peqFilters[1]);
			peqFilters[1].connect(peqFilters[2]);
			peqFilters[2].connect(peqFilters[3]);
			peqFilters[3].connect(gateGain);
			gateGain.connect(comp);
			comp.connect(makeup);
			makeup.connect(chDelay);
			chDelay.connect(stripAnalyser);
			chDelay.connect(m1SendGain);
			m1SendGain.connect(this.m1Bus);
			chDelay.connect(mtx1SendGain);
			mtx1SendGain.connect(this.mtx1Bus);
			chDelay.connect(paflGain);
			if (this.paflBus) paflGain.connect(this.paflBus);

			if (panner) {
				chDelay.connect(panner);
				panner.connect(lrAssignGain);
			} else {
				chDelay.connect(lrAssignGain);
			}
			lrAssignGain.connect(faderGain);
			faderGain.connect(this.lrBus);

			var chain = {
				sourceNode: null,
				sourceInput: sourceInput,
				roomPickupGain: roomPickupGain,
				micFilters: [mLo, mMd, mHi],
				preampGain: preampGain,
				preampClipper: preampClipper,
				polarityGain: polarityGain,
				hpf: hpf,
				peqFilters: peqFilters,
				gateGain: gateGain,
				comp: comp,
				makeup: makeup,
				chDelay: chDelay,
				stripAnalyser: stripAnalyser,
				panner: panner,
				lrAssignGain: lrAssignGain,
				faderGain: faderGain,
				m1SendGain: m1SendGain,
				mtx1SendGain: mtx1SendGain,
				paflGain: paflGain
			};

			this._swapStripSourceNode(chain, this.stripSources[idx], s, idx);
			return chain;
		}

		_swapStripSourceNode(chain, spec, strip, idx) {
			if (!this.ctx || !chain) return;
			var key = makeSourceKey(spec, strip, idx);
			if (chain.sourceNode && this._sourceKeys[idx] === key) return;
			this._sourceKeys[idx] = key;

			var oldNode = chain.sourceNode;
			var cacheKey = key + "@" + this.ctx.sampleRate;
			var buf = (this._bufferCache && key.indexOf("buf:") !== 0 && this._bufferCache.has(cacheKey))
				? this._bufferCache.get(cacheKey)
				: null;
			if (!buf) {
				buf = renderStripAudioBuffer(this.ctx, spec, strip, idx, 2.0, 101 + idx * 37);
				if (this._bufferCache && key.indexOf("buf:") !== 0) {
					if (this._bufferCache.size >= 48) {
						var firstKey = this._bufferCache.keys().next().value;
						this._bufferCache.delete(firstKey);
					}
					this._bufferCache.set(cacheKey, buf);
				}
			}
			var srcNode = this.ctx.createBufferSource();
			srcNode.buffer = buf;
			srcNode.loop = true;
			if (spec && spec.loop && spec.loop.enabled && typeof spec.loop.start === "number" && typeof spec.loop.end === "number") {
				srcNode.loopStart = clamp(spec.loop.start * buf.duration, 0, buf.duration);
				srcNode.loopEnd = clamp(spec.loop.end * buf.duration, srcNode.loopStart, buf.duration);
			}
			if (spec && typeof spec.rate === "number" && spec.rate > 0) {
				srcNode.playbackRate.value = clamp(spec.rate, 0.25, 4);
			}
			srcNode.connect(chain.sourceInput);
			try { srcNode.start(); } catch {}
			chain.sourceNode = srcNode;

			if (oldNode) {
				try { oldNode.stop(); } catch {}
				try { oldNode.disconnect(); } catch {}
			}
		}

		_applyTransducerFilters() {
			if (!this.ctx) return;
			var now = this.ctx.currentTime;
			var lastStrips = (this._lastSnapshot && Array.isArray(this._lastSnapshot.strips)) ? this._lastSnapshot.strips : [];
			for (var i = 0; i < this.chains.length; i++) {
				var ch = this.chains[i];
				var mv = getMicVoicing(this.scene, i, lastStrips[i]);
				if (ch.micFilters && ch.micFilters.length === 3) {
					ch.micFilters[0].gain.setTargetAtTime(mv.lowDb, now, 0.03);
					ch.micFilters[1].gain.setTargetAtTime(mv.midDb, now, 0.03);
					ch.micFilters[2].gain.setTargetAtTime(mv.highDb, now, 0.03);
				}
			}
			if (this.speakerFilters && this.speakerFilters.length === 3) {
				var sv = getSpeakerVoicing(this.scene, resolveListenerObj(this.listenerPos, this.scene));
				this.speakerFilters[0].gain.setTargetAtTime(sv.lowDb, now, 0.03);
				this.speakerFilters[1].gain.setTargetAtTime(sv.midDb, now, 0.03);
				this.speakerFilters[2].gain.setTargetAtTime(sv.highDb, now, 0.03);
			}
			if (this._ambienceFilter && this.ambience) {
				var ambF = getAmbienceFilterParams(this.ambience.profile, this.scene);
				if (this._ambienceFilter.type !== ambF.type) this._ambienceFilter.type = ambF.type;
				this._ambienceFilter.frequency.setTargetAtTime(clamp(ambF.frequency, 400, this.ctx.sampleRate * 0.44), now, 0.06);
				this._ambienceFilter.Q.setTargetAtTime(ambF.Q, now, 0.06);
			}
		}

		_scheduleIrUpdate() {
			if (!this.ctx) return;
			var self = this;
			if (this._irTimer) clearTimeout(this._irTimer);
			this._irTimer = setTimeout(function () {
				self._irTimer = null;
				self._rebuildIrNow();
			}, 180);
		}

		_rebuildIrNow() {
			if (!this.ctx || !this.convolverA || !this.convolverB) return;
			if (!SF.acoustics || typeof SF.acoustics.generateIR !== "function") return;
			var scene = this.scene || (typeof SF.acoustics.createDefaultAcousticScene === "function" ? SF.acoustics.createDefaultAcousticScene("club") : null);
			if (!scene) return;
			var spk = getPrimarySpeaker(scene);
			var listenerObj = resolveListenerObj(this.listenerPos, scene);
			var roomInfo = typeof SF.acoustics.computeRoom === "function" ? SF.acoustics.computeRoom(scene.room) : { rt60Mid: 1.0, isOutdoor: false };
			var durSec = clamp(roomInfo.rt60Mid * 1.3 + 0.15, 0.45, 2.8);
			var ir = SF.acoustics.generateIR({
				room: scene.room,
				source: { x: spk.pos ? spk.pos.x : -4, y: spk.pos ? spk.pos.y : 3.2, z: spk.pos ? spk.pos.z : -4, speakerId: spk.speakerId, aim: spk.aim },
				listener: listenerObj,
				sampleRate: this.ctx.sampleRate,
				maxOrder: 3,
				durationSec: durSec,
				seed: 1337
			});
			var irBuf = stereoPcmToAudioBuffer(this.ctx, { left: ir.left, right: ir.right, sampleRate: this.ctx.sampleRate });
			var now = this.ctx.currentTime;
			var xfade = 0.08;

			if (this._activeConvolver === "A") {
				this.convolverB.buffer = irBuf;
				this.convolverGainA.gain.cancelScheduledValues(now);
				this.convolverGainB.gain.cancelScheduledValues(now);
				this.convolverGainA.gain.setValueAtTime(this.convolverGainA.gain.value, now);
				this.convolverGainB.gain.setValueAtTime(this.convolverGainB.gain.value, now);
				this.convolverGainA.gain.linearRampToValueAtTime(0, now + xfade);
				this.convolverGainB.gain.linearRampToValueAtTime(1, now + xfade);
				this._activeConvolver = "B";
			} else {
				this.convolverA.buffer = irBuf;
				this.convolverGainA.gain.cancelScheduledValues(now);
				this.convolverGainB.gain.cancelScheduledValues(now);
				this.convolverGainA.gain.setValueAtTime(this.convolverGainA.gain.value, now);
				this.convolverGainB.gain.setValueAtTime(this.convolverGainB.gain.value, now);
				this.convolverGainB.gain.linearRampToValueAtTime(0, now + xfade);
				this.convolverGainA.gain.linearRampToValueAtTime(1, now + xfade);
				this._activeConvolver = "A";
			}

			var isOut = Boolean(roomInfo.isOutdoor);
			if (this.dryGain && this.wetGain) {
				this.dryGain.gain.setTargetAtTime(this.roomSimEnabled ? (isOut ? 0.96 : 0.72) : 1.0, now, 0.04);
				this.wetGain.gain.setTargetAtTime(this.roomSimEnabled ? (isOut ? 0.06 : 0.45) : 0.0, now, 0.04);
			}
			this._irVersion++;
		}

		sync(snapshot, feedbackHz, loopGain, acousticsV2) {
			if (!this.ctx || !this.masterGain || !snapshot) return;
			this._lastSnapshot = snapshot;
			var now = this.ctx.currentTime;
			var bm = snapshot.busMasters || {};
			var lr = bm.LR || { fader: 0, mute: false };
			var m1 = bm.M1 || { fader: -60, mute: true, geqEnabled: false, geqCuts: {} };
			var mtx1 = bm.MTX1 || { fader: -60, mute: true, delayEnabled: false, delayMs: 0 };
			var strips = Array.isArray(snapshot.strips) ? snapshot.strips : [];
			var anyPafl = strips.some(function (st, si) { return st && st.pafl && isPatchInputActive(si); });
			var lrActive = isPatchOutputActive("LR");
			var m1Active = isPatchOutputActive("M1");
			var mtxActive = isPatchOutputActive("MTX1");
			var roomMeta = computeRoomLiveliness(this.scene);

			var lrLin = this.enabled && !anyPafl && lrActive && !lr.mute && lr.fader > -59 ? Math.min(1.6, dbToLin(lr.fader) * 0.28) : 0;
			this.masterGain.gain.setTargetAtTime(this.enabled ? 0.85 : 0, now, 0.02);
			if (this.lrBus) this.lrBus.gain.setTargetAtTime(lrLin, now, 0.02);
			if (this.paflBus) this.paflBus.gain.setTargetAtTime(this.enabled && anyPafl ? 0.24 : 0, now, 0.02);

			var m1Lin = this.enabled && !anyPafl && m1Active && !m1.mute && m1.fader > -59 ? Math.min(1.2, dbToLin(m1.fader) * 0.08) : 0;
			if (this.m1MasterGain) this.m1MasterGain.gain.setTargetAtTime(m1Lin, now, 0.02);
			if (this.m1GeqFilters && this.m1GeqFilters.length > 0) {
				var geqFreqs = getGeqFreqs();
				var gCuts = m1.geqCuts || {};
				for (var gi = 0; gi < this.m1GeqFilters.length; gi++) {
					var fHz = geqFreqs[gi];
					var gDb = m1.geqEnabled ? clamp(Number(gCuts[fHz] || gCuts[String(fHz)] || 0), -15, 15) : 0;
					this.m1GeqFilters[gi].gain.setTargetAtTime(gDb, now, 0.02);
				}
			}

			var mtxLin = this.enabled && !anyPafl && mtxActive && !mtx1.mute && mtx1.fader > -59 ? Math.min(1.2, dbToLin(mtx1.fader) * 0.12) : 0;
			if (this.mtx1MasterGain) this.mtx1MasterGain.gain.setTargetAtTime(mtxLin, now, 0.02);
			if (this.mtx1Delay) {
				this.mtx1Delay.delayTime.setTargetAtTime(mtx1.delayEnabled ? clamp((mtx1.delayMs || 0) / 1000, 0, 0.5) : 0, now, 0.03);
			}

			for (var idx = 0; idx < this.chains.length; idx++) {
				var n = this.chains[idx];
				var s = strips[idx];
				if (!s) continue;
				var inputActive = isPatchInputActive(idx);
				var closedLoop = isStripClosedLoop(this.scene, idx, s);
				if (n.micFilters && n.micFilters.length === 3) {
					var mvSync = getMicVoicing(this.scene, idx, s);
					n.micFilters[0].gain.setTargetAtTime(mvSync.lowDb, now, 0.03);
					n.micFilters[1].gain.setTargetAtTime(mvSync.midDb, now, 0.03);
					n.micFilters[2].gain.setTargetAtTime(mvSync.highDb, now, 0.03);
				}
				if (n.roomPickupGain) {
					var rpActive = this.enabled && this.roomSimEnabled && !roomMeta.isOutdoor && !anyPafl && !s.mute && inputActive && !closedLoop;
					var rpLin = 0;
					if (rpActive) {
						var micQ = getMicDirectivityQForStrip(this.scene, idx);
						rpLin = 0.0012 * (1 / Math.sqrt(Math.max(1, micQ))) * roomMeta.liveliness;
					}
					n.roomPickupGain.gain.setTargetAtTime(rpLin, now, 0.03);
				}
				if (n.preampGain) n.preampGain.gain.setTargetAtTime(computePreampGainLin(s), now, 0.015);
				n.polarityGain.gain.setTargetAtTime(s.polarity ? -1 : 1, now, 0.015);
				n.hpf.frequency.setTargetAtTime(s.hpf ? clamp(s.hpfHz || 80, 20, this.ctx.sampleRate * 0.44) : 20, now, 0.015);
				if (Array.isArray(s.peqBands)) {
					for (var bi = 0; bi < Math.min(n.peqFilters.length, s.peqBands.length); bi++) {
						var b = s.peqBands[bi];
						var flt = n.peqFilters[bi];
						var fType = mapWebAudioFilterType(b.type);
						if (flt.type !== fType) flt.type = fType;
						flt.frequency.setTargetAtTime(clamp(b.freq || 1000, 20, this.ctx.sampleRate * 0.44), now, 0.015);
						flt.Q.setTargetAtTime(Math.max(0.2, b.q || 1.4), now, 0.015);
						flt.gain.setTargetAtTime(s.peqEnabled ? clamp(b.gain || 0, -24, 24) : 0, now, 0.015);
					}
				}
				// CRITICAL: clamp Qu compThresh (+18 dB max) to WebAudio [-100, 0]
				n.comp.threshold.setTargetAtTime(clampCompThresh(s.compThresh), now, 0.02);
				n.comp.ratio.setTargetAtTime(s.compEnabled ? clamp(s.compRatio || 1, 1, 20) : 1, now, 0.02);
				n.comp.knee.setTargetAtTime(clamp(s.compKnee || 0, 0, 40), now, 0.02);
				n.comp.attack.setTargetAtTime(clamp((s.compAttackMs || 10) / 1000, 0, 1), now, 0.02);
				n.comp.release.setTargetAtTime(clamp((s.compReleaseMs || 200) / 1000, 0, 1), now, 0.02);
				n.makeup.gain.setTargetAtTime(s.compEnabled ? dbToLin(s.compMakeupDb || 0) : 1, now, 0.02);
				n.chDelay.delayTime.setTargetAtTime(s.delayEnabled ? clamp((s.delayMs || 0) / 1000, 0, 0.5) : 0, now, 0.02);
				if (n.panner) n.panner.pan.setTargetAtTime(clamp((s.pan || 0) / 100, -1, 1), now, 0.02);
				n.lrAssignGain.gain.setTargetAtTime(inputActive && lrActive && s.lrAssign !== false ? 1 : 0, now, 0.015);

				var faderLin = this.enabled && inputActive && lrActive ? computeStripGainLin(s, anyPafl, 0.14) : 0;
				n.faderGain.gain.setTargetAtTime(Math.min(0.95, faderLin), now, 0.025);
				n.m1SendGain.gain.setTargetAtTime(this.enabled && inputActive && m1Active ? computeSendGainLin(s, "M1", 0.12) : 0, now, 0.025);
				n.mtx1SendGain.gain.setTargetAtTime(this.enabled && inputActive && mtxActive ? computeSendGainLin(s, "MTX1", 0.12) : 0, now, 0.025);
				if (n.paflGain) n.paflGain.gain.setTargetAtTime(this.enabled && inputActive && s.pafl ? 1.0 : 0, now, 0.015);
			}

			var v2 = null;
			if (acousticsV2 && acousticsV2.feedbackMatrix) {
				v2 = acousticsV2;
			} else if (SF.acoustics && typeof SF.acoustics.computeAcousticsV2 === "function" && this.scene) {
				v2 = SF.acoustics.computeAcousticsV2({
					scene: this.scene,
					strips: strips,
					busMasters: bm,
					feedbackHz: feedbackHz || 2500
				});
			}

			var ringDrillOverride = Boolean(acousticsV2 && acousticsV2._ringDrillOverride);
			var effFbHz = feedbackHz;
			if (v2 && typeof v2.worstFeedbackHz === "number" && Number.isFinite(v2.worstFeedbackHz) && !ringDrillOverride) {
				effFbHz = v2.worstFeedbackHz;
			} else if (!effFbHz && v2 && typeof v2.worstFeedbackHz === "number" && Number.isFinite(v2.worstFeedbackHz)) {
				effFbHz = v2.worstFeedbackHz;
			}
			var effLoop = loopGain;
			if (effLoop === undefined && v2 && typeof v2.loopGain === "number") {
				effLoop = v2.loopGain;
			}

			var regime = computeFeedbackRegime(effLoop);
			var maxFreq = Math.min(14000, (this.ctx.sampleRate || 48000) * 0.44);
			var fTarget = clamp(effFbHz || 2500, 40, maxFreq);
			var topModes = (v2 && v2.feedbackMatrix && Array.isArray(v2.feedbackMatrix.topModes)) ? v2.feedbackMatrix.topModes : [];
			var mode0 = topModes[0] || null;
			var mode1 = topModes[1] || null;
			var res1Hz = clamp((mode0 && Number.isFinite(Number(mode0.peakHz))) ? Number(mode0.peakHz) : fTarget, 40, maxFreq);
			var res2Hz = clamp((mode1 && Number.isFinite(Number(mode1.peakHz))) ? Number(mode1.peakHz) : Math.max(40, res1Hz * 0.5), 40, maxFreq);
			var rtDelayMs = (mode0 && Number.isFinite(Number(mode0.roundTripDelayMs))) ? Number(mode0.roundTripDelayMs) : 16;
			var delaySec = clamp((rtDelayMs || 16) / 1000, 0.004, 0.12);
			var fbActive = Boolean(this.enabled && !anyPafl);

			if (this.fbDelay) {
				this.fbDelay.delayTime.setTargetAtTime(delaySec, now, 0.03);
			}
			if (this.fbRes1) {
				this.fbRes1.frequency.setTargetAtTime(res1Hz, now, 0.025);
				this.fbRes1.Q.setTargetAtTime(regime.q, now, 0.03);
			}
			if (this.fbRes2) {
				this.fbRes2.frequency.setTargetAtTime(res2Hz, now, 0.025);
				this.fbRes2.Q.setTargetAtTime(regime.q, now, 0.03);
			}
			if (this.fbLoopGain) {
				if (anyPafl) {
					if (typeof this.fbLoopGain.gain.cancelScheduledValues === "function") this.fbLoopGain.gain.cancelScheduledValues(now);
					if (typeof this.fbLoopGain.gain.setValueAtTime === "function") this.fbLoopGain.gain.setValueAtTime(0, now);
					else this.fbLoopGain.gain.setTargetAtTime(0, now, 0.005);
				} else {
					this.fbLoopGain.gain.setTargetAtTime(fbActive ? regime.loopFeedbackGain : 0, now, 0.03);
				}
			}
			if (this.feedbackOsc && this.feedbackGain) {
				this.feedbackOsc.frequency.setTargetAtTime(fTarget, now, 0.02);
				if (this.feedbackFilter) {
					this.feedbackFilter.frequency.setTargetAtTime(fTarget, now, 0.02);
					this.feedbackFilter.Q.setTargetAtTime(regime.q, now, 0.03);
				}
				if (anyPafl) {
					if (typeof this.feedbackGain.gain.cancelScheduledValues === "function") this.feedbackGain.gain.cancelScheduledValues(now);
					if (typeof this.feedbackGain.gain.setValueAtTime === "function") this.feedbackGain.gain.setValueAtTime(0, now);
					else this.feedbackGain.gain.setTargetAtTime(0, now, 0.005);
				} else {
					this.feedbackGain.gain.setTargetAtTime(fbActive ? regime.oscSeedAmp : 0, now, 0.04);
				}
			}
			this._syncAmbienceGraph();
		}

		assignSource(stripId, spec) {
			var idx = Math.round(Number(stripId));
			if (!Number.isFinite(idx) || idx < 0 || idx >= NUM_STRIPS) return;
			if (spec == null) delete this.stripSources[idx];
			else this.stripSources[idx] = spec;
			if (this.ctx && this.chains[idx]) {
				var s = (this._lastSnapshot && this._lastSnapshot.strips && this._lastSnapshot.strips[idx]) || { id: idx };
				this._swapStripSourceNode(this.chains[idx], spec || null, s, idx);
			}
		}

		syncSources(map) {
			if (!map || typeof map !== "object") return;
			for (var i = 0; i < NUM_STRIPS; i++) {
				var spec = map[i] !== undefined ? map[i] : map[String(i)];
				if (spec === undefined) {
					if (this.stripSources[i] !== undefined) this.assignSource(i, null);
				} else {
					this.assignSource(i, spec);
				}
			}
		}

		setScene(scene) {
			if (!scene || typeof scene !== "object") return;
			this.scene = scene;
			this._applyTransducerFilters();
			this._scheduleIrUpdate();
		}

		setListener(pos) {
			this.listenerPos = pos || "foh";
			this._applyTransducerFilters();
			this._scheduleIrUpdate();
		}

		setRoomSimEnabled(enabled) {
			this.roomSimEnabled = Boolean(enabled);
			if (this.ctx && this.dryGain && this.wetGain) {
				var now = this.ctx.currentTime;
				var isOut = Boolean(this.scene && this.scene.room && this.scene.room.openAir);
				this.dryGain.gain.setTargetAtTime(this.roomSimEnabled ? (isOut ? 0.96 : 0.72) : 1.0, now, 0.03);
				this.wetGain.gain.setTargetAtTime(this.roomSimEnabled ? (isOut ? 0.06 : 0.45) : 0.0, now, 0.03);
			}
			if (this.ctx && this.chains.length > 0 && this._lastSnapshot) {
				var rpNow = this.ctx.currentTime;
				var rpMeta = computeRoomLiveliness(this.scene);
				var rpPafl = this._isAnyPaflActive();
				var rpStrips = Array.isArray(this._lastSnapshot.strips) ? this._lastSnapshot.strips : [];
				for (var rpi = 0; rpi < this.chains.length; rpi++) {
					var rpCh = this.chains[rpi];
					var rpSt = rpStrips[rpi];
					if (!rpCh || !rpCh.roomPickupGain) continue;
					var rpActive = this.enabled && this.roomSimEnabled && !rpMeta.isOutdoor && !rpPafl && rpSt && !rpSt.mute && isPatchInputActive(rpi) && !isStripClosedLoop(this.scene, rpi, rpSt);
					var rpVal = rpActive ? (0.0012 * (1 / Math.sqrt(Math.max(1, getMicDirectivityQForStrip(this.scene, rpi)))) * rpMeta.liveliness) : 0;
					rpCh.roomPickupGain.gain.setTargetAtTime(rpVal, rpNow, 0.03);
				}
			}
			this._syncAmbienceGraph();
		}

		_isAnyPaflActive() {
			var strips = (this._lastSnapshot && Array.isArray(this._lastSnapshot.strips)) ? this._lastSnapshot.strips : [];
			return strips.some(function (st, si) { return st && st.pafl && isPatchInputActive(si); });
		}

		_syncAmbienceGraph() {
			if (!this.ctx || !this._ambienceFilter || !this._ambienceGain) return;
			var now = this.ctx.currentTime;
			var a = this.ambience || { enabled: false, profile: AMBIENCE_PROFILE_DEFAULT, levelDb: AMBIENCE_LEVEL_DEFAULT_DB };
			var profile = getAmbienceProfileMeta(a.profile).id;
			var fParams = getAmbienceFilterParams(profile, this.scene);
			if (this._ambienceFilter.type !== fParams.type) {
				this._ambienceFilter.type = fParams.type;
			}
			this._ambienceFilter.frequency.setTargetAtTime(clamp(fParams.frequency, 400, this.ctx.sampleRate * 0.44), now, 0.06);
			this._ambienceFilter.Q.setTargetAtTime(fParams.Q, now, 0.06);

			var anyPafl = this._isAnyPaflActive();
			var active = Boolean(a.enabled && this.enabled && !anyPafl);
			var targetLin = active ? dbToLin(a.levelDb) : 0;

			if (active && (!this._ambienceSource || this._ambienceActiveProfile !== profile)) {
				var sr = this.ctx.sampleRate;
				var cacheKey = profile + "@" + sr;
				var buf = this._ambienceBufferCache ? this._ambienceBufferCache.get(cacheKey) : null;
				if (!buf) {
					var pcm = synthesizeAmbienceStereo(sr, AMBIENCE_DEFAULT_DURATION_SEC, profile);
					buf = stereoPcmToAudioBuffer(this.ctx, pcm);
					if (this._ambienceBufferCache) this._ambienceBufferCache.set(cacheKey, buf);
				}
				var oldSrc = this._ambienceSource;
				var srcNode = this.ctx.createBufferSource();
				srcNode.buffer = buf;
				srcNode.loop = true;
				srcNode.connect(this._ambienceFilter);
				try { srcNode.start(); } catch {}
				this._ambienceSource = srcNode;
				this._ambienceActiveProfile = profile;
				if (oldSrc) {
					try { oldSrc.stop(); } catch {}
					try { oldSrc.disconnect(); } catch {}
				}
			}

			this._ambienceGain.gain.setTargetAtTime(targetLin, now, 0.06);
		}

		setAmbience(opts) {
			if (!this.ambience) {
				this.ambience = {
					enabled: false,
					profile: AMBIENCE_PROFILE_DEFAULT,
					levelDb: AMBIENCE_LEVEL_DEFAULT_DB
				};
			}
			if (opts && typeof opts === "object") {
				if (typeof opts.enabled === "boolean") {
					this.ambience.enabled = opts.enabled;
				}
				if (typeof opts.profile === "string" && Object.prototype.hasOwnProperty.call(AMBIENCE_PROFILES, opts.profile)) {
					this.ambience.profile = opts.profile;
				}
				if (opts.levelDb !== undefined && opts.levelDb !== null && Number.isFinite(Number(opts.levelDb))) {
					this.ambience.levelDb = resolveAmbienceLevelDb(opts.levelDb);
				}
			}
			this._syncAmbienceGraph();
			var state = this.getAmbience();
			if (SF.bus && typeof SF.bus.emit === "function") {
				SF.bus.emit("ambience:changed", state);
			}
			return state;
		}

		getAmbience() {
			var a = this.ambience || {
				enabled: false,
				profile: AMBIENCE_PROFILE_DEFAULT,
				levelDb: AMBIENCE_LEVEL_DEFAULT_DB
			};
			var levelDb = resolveAmbienceLevelDb(a.levelDb);
			var enabled = Boolean(a.enabled);
			var profile = getAmbienceProfileMeta(a.profile).id;
			return {
				enabled: enabled,
				profile: profile,
				levelDb: levelDb,
				effectiveGainLin: enabled ? dbToLin(levelDb) : 0
			};
		}

		playCountdownCue(step, label, opts) {
			return playCountdownCueInternal(this.ctx, step, label, opts);
		}

		auditionSource(spec, opts) {
			var o = opts && typeof opts === "object" ? opts : {};
			var AC = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext))
				|| (typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext));
			if (!this.ctx && AC) {
				this.ctx = new AC();
			}
			if (!this.ctx) return null;
			if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") this.ctx.resume();

			if (this._auditionNode) {
				try { this._auditionNode.stop(); } catch {}
				try { this._auditionNode.disconnect(); } catch {}
				this._auditionNode = null;
			}
			var dur = clamp(Number(o.durationSec) || 2.0, 0.1, 10);
			var buf = renderStripAudioBuffer(this.ctx, spec, { id: 0 }, 0, dur, o.seed || 777);
			var node = this.ctx.createBufferSource();
			node.buffer = buf;
			node.loop = Boolean(o.loop);
			var g = this.ctx.createGain();
			g.gain.value = clamp(dbToLin(o.gainDb || 0) * 0.45, 0, 1.0);
			node.connect(g);
			var targetDest = (!o.bypassRoom && this.roomInBus) ? this.roomInBus : (this.masterGain || this.ctx.destination);
			g.connect(targetDest);
			node.start();
			this._auditionNode = node;
			this._auditionGain = g;
			return node;
		}

		getAnalyser(point) {
			if (!this.ctx) return null;
			if (point === "master" || point === "room" || point == null) return this.masterAnalyser;
			if (point === "masterL") return this.masterAnalyserL;
			if (point === "masterR") return this.masterAnalyserR;
			if (typeof point === "number" && this.chains[point]) return this.chains[point].stripAnalyser;
			if (typeof point === "string" && point.indexOf("strip-") === 0) {
				var idx = parseInt(point.slice(6), 10);
				if (this.chains[idx]) return this.chains[idx].stripAnalyser;
			}
			return this.masterAnalyser;
		}

		getSpectrumBins(count) {
			var nBins = Math.max(8, Math.min(256, Math.round(count || 48)));
			var out = new Float32Array(nBins);
			out.fill(-100);
			if (!this.masterAnalyser || !this.ctx || !this.enabled) return out;
			var binCount = this.masterAnalyser.frequencyBinCount;
			if (!this._tmpFreqBuf || this._tmpFreqBuf.length !== binCount) {
				this._tmpFreqBuf = new Float32Array(binCount);
			}
			this.masterAnalyser.getFloatFrequencyData(this._tmpFreqBuf);
			var nyquist = this.ctx.sampleRate * 0.5;
			for (var i = 0; i < nBins; i++) {
				var f = 25 * Math.pow(20000 / 25, i / Math.max(1, nBins - 1));
				var idx = Math.min(binCount - 1, Math.max(0, Math.round((f / nyquist) * (binCount - 1))));
				var v = this._tmpFreqBuf[idx];
				out[i] = Number.isFinite(v) ? clamp(v, -100, 12) : -100;
			}
			return out;
		}

		getMeters() {
			var stripsOut = new Array(NUM_STRIPS);
			var grOut = new Array(NUM_STRIPS);
			var anyPafl = Boolean(this.enabled && this._isAnyPaflActive());
			if (!this.ctx || !this.enabled || this.chains.length === 0) {
				for (var z = 0; z < NUM_STRIPS; z++) {
					stripsOut[z] = { rmsDb: -100, peakDb: -100 };
					grOut[z] = 0;
				}
				return { strips: stripsOut, gr: grOut, master: { l: -100, r: -100, lufs: -100 }, masterL: -100, masterR: -100, paflActive: false, roomBypassedByPafl: false };
			}

			var D = SF.dsp;
			if (!this._tmpTimeBuf || this._tmpTimeBuf.length !== 512) this._tmpTimeBuf = new Float32Array(512);
			var lastStrips = (this._lastSnapshot && Array.isArray(this._lastSnapshot.strips)) ? this._lastSnapshot.strips : [];
			var now = this.ctx.currentTime;

			for (var i = 0; i < NUM_STRIPS; i++) {
				var ch = this.chains[i];
				if (!ch || !ch.stripAnalyser) {
					stripsOut[i] = { rmsDb: -100, peakDb: -100 };
					grOut[i] = 0;
					continue;
				}
				ch.stripAnalyser.getFloatTimeDomainData(this._tmpTimeBuf);
				var rms = D ? D.rmsDb(this._tmpTimeBuf) : -100;
				var pk = D ? D.peakDb(this._tmpTimeBuf) : -100;
				stripsOut[i] = { rmsDb: Number(rms.toFixed(1)), peakDb: Number(pk.toFixed(1)) };
				grOut[i] = Number(Math.abs(ch.comp && typeof ch.comp.reduction === "number" ? ch.comp.reduction : 0).toFixed(2));

				// Lightweight real-time gate follower driven by true measured strip RMS
				var st = lastStrips[i];
				if (st && st.gateEnabled && ch.gateGain) {
					var closed = dbToLin(-Math.abs(st.gateDepth != null ? st.gateDepth : 20));
					ch.gateGain.gain.setTargetAtTime(rms >= (st.gateThresh != null ? st.gateThresh : -40) ? 1.0 : closed, now, 0.02);
				} else if (ch.gateGain) {
					ch.gateGain.gain.setTargetAtTime(1.0, now, 0.02);
				}
			}

			var lDb = -100, rDb = -100, lufs = -100;
			if (this.masterAnalyserL && this.masterAnalyserR) {
				var len = this.masterAnalyserL.fftSize;
				if (!this._tmpTimeBufL || this._tmpTimeBufL.length !== len) {
					this._tmpTimeBufL = new Float32Array(len);
					this._tmpTimeBufR = new Float32Array(len);
				}
				this.masterAnalyserL.getFloatTimeDomainData(this._tmpTimeBufL);
				this.masterAnalyserR.getFloatTimeDomainData(this._tmpTimeBufR);
				lDb = D ? D.rmsDb(this._tmpTimeBufL) : -100;
				rDb = D ? D.rmsDb(this._tmpTimeBufR) : -100;
				if (D && typeof D.kWeightStereo === "function") {
					var kw = D.kWeightStereo(this._tmpTimeBufL, this._tmpTimeBufR, this.ctx.sampleRate);
					var pSum = 0;
					for (var k = 0; k < kw.left.length; k++) {
						pSum += kw.left[k] * kw.left[k] + kw.right[k] * kw.right[k];
					}
					var ms = pSum / Math.max(1, kw.left.length);
					var instLufs = ms > 1e-12 ? Math.max(-100, -0.691 + 10 * Math.log10(ms)) : -100;
					this._smoothedLufs = this._smoothedLufs <= -99 ? instLufs : (this._smoothedLufs * 0.7 + instLufs * 0.3);
					lufs = this._smoothedLufs;
				} else {
					lufs = Math.max(lDb, rDb);
				}
			}

			return {
				strips: stripsOut,
				gr: grOut,
				master: {
					l: Number(lDb.toFixed(1)),
					r: Number(rDb.toFixed(1)),
					lufs: Number(lufs.toFixed(1))
				},
				masterL: Number(lDb.toFixed(1)),
				masterR: Number(rDb.toFixed(1)),
				paflActive: anyPafl,
				roomBypassedByPafl: anyPafl
			};
		}

		renderOffline(opts) {
			var o = opts && typeof opts === "object" ? opts : {};
			var OAC = !o.forceJs
				? ((typeof OfflineAudioContext === "function" && OfflineAudioContext)
					|| (typeof webkitOfflineAudioContext === "function" && webkitOfflineAudioContext)
					|| null)
				: null;
			if (OAC) {
				return renderOfflineNative(OAC, o);
			}
			return Promise.resolve().then(function () {
				return renderOfflineJs(o);
			});
		}

		dispose() {
			if (this._irTimer) {
				clearTimeout(this._irTimer);
				this._irTimer = null;
			}
			if (this._unsubShowAmbience) {
				try { this._unsubShowAmbience(); } catch {}
				this._unsubShowAmbience = null;
			}
			if (this._ambienceSource) {
				try { this._ambienceSource.stop(); } catch {}
				try { this._ambienceSource.disconnect(); } catch {}
				this._ambienceSource = null;
			}
			if (this._ambienceFilter) {
				try { this._ambienceFilter.disconnect(); } catch {}
				this._ambienceFilter = null;
			}
			if (this._ambienceGain) {
				try { this._ambienceGain.disconnect(); } catch {}
				this._ambienceGain = null;
			}
			this._ambienceActiveProfile = null;
			if (this._ambienceBufferCache) this._ambienceBufferCache.clear();
			if (this.ambience) this.ambience.enabled = false;
			if (this._auditionNode) {
				try { this._auditionNode.stop(); } catch {}
				try { this._auditionNode.disconnect(); } catch {}
				this._auditionNode = null;
			}
			if (this._roomPickupSource) {
				try { this._roomPickupSource.stop(); } catch {}
				try { this._roomPickupSource.disconnect(); } catch {}
				this._roomPickupSource = null;
			}
			for (var i = 0; i < this.chains.length; i++) {
				var c = this.chains[i];
				if (c && c.sourceNode) {
					try { c.sourceNode.stop(); } catch {}
					try { c.sourceNode.disconnect(); } catch {}
				}
				if (c && c.roomPickupGain) {
					try { c.roomPickupGain.disconnect(); } catch {}
				}
				if (c && c.preampClipper) {
					try { c.preampClipper.disconnect(); } catch {}
				}
			}
			if (this.feedbackOsc) {
				try { this.feedbackOsc.stop(); } catch {}
				try { this.feedbackOsc.disconnect(); } catch {}
				this.feedbackOsc = null;
			}
			if (this.feedbackFilter) {
				try { this.feedbackFilter.disconnect(); } catch {}
				this.feedbackFilter = null;
			}
			if (this.feedbackGain) {
				try { this.feedbackGain.disconnect(); } catch {}
				this.feedbackGain = null;
			}
			if (this.fbDelay) {
				try { this.fbDelay.disconnect(); } catch {}
				this.fbDelay = null;
			}
			if (this.fbRes1) {
				try { this.fbRes1.disconnect(); } catch {}
				this.fbRes1 = null;
			}
			if (this.fbRes2) {
				try { this.fbRes2.disconnect(); } catch {}
				this.fbRes2 = null;
			}
			if (this.fbSoftClip) {
				try { this.fbSoftClip.disconnect(); } catch {}
				this.fbSoftClip = null;
			}
			if (this.fbLoopGain) {
				try { this.fbLoopGain.disconnect(); } catch {}
				this.fbLoopGain = null;
			}
			if (this.ctx) {
				try { this.ctx.close(); } catch {}
				this.ctx = null;
			}
			this.chains = [];
			this.masterGain = null;
			this.masterAnalyser = null;
			this.masterAnalyserL = null;
			this.masterAnalyserR = null;
			this.masterSplitter = null;
			this.paflBus = null;
			this.roomInBus = null;
			this.convolverA = null;
			this.convolverB = null;
			this.convolverGainA = null;
			this.convolverGainB = null;
			this.m1GeqFilters = [];
			this.speakerFilters = [];
			this._sourceKeys.fill("");
			if (this._bufferCache) this._bufferCache.clear();
			this.enabled = false;
			this._smoothedLufs = -100;
			if (SF.engine === this) SF.engine = null;
		}
	};
})();

SF.WebAudioMixerEngine = WebAudioMixerEngine;
SF.modules.engine = WebAudioMixerEngine;
