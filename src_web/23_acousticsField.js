// src_web/23_acousticsField.js
// Acoustic field solver: default 3D venue scene factory, 24x24 source->mic bleed matrix,
// speaker x mic x 28-band closed-loop feedback matrix (fixing LR-vs-M1 GEQ bug),
// 2D floor SPL heatmap grid, and computeAcousticsV2 superset (Contract C2).
var SF = globalThis.SF = globalThis.SF || {};
SF.acoustics = SF.acoustics || {};

(function (A) {
	"use strict";

	var BANDS = A.OCTAVE_BANDS || [63, 125, 250, 500, 1000, 2000, 4000, 8000];
	var DEFAULT_GEQ_FREQS = A.GEQ_BANDS || [
		31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
		800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000
	];

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function dist3(a, b) {
		var dx = a.x - b.x;
		var dy = a.y - b.y;
		var dz = a.z - b.z;
		return Math.sqrt(dx * dx + dy * dy + dz * dz);
	}

	function mapLegacyMicPattern(pattern) {
		switch (String(pattern || "cardioid").toLowerCase()) {
			case "omni": return "c414_omni";
			case "condenser": return "c414_cardioid";
			case "supercardioid": return "beta58a";
			case "hypercardioid": return "audix_om7";
			case "figure8": return "c414_fig8";
			case "ribbon": return "r121";
			case "boundary": return "pzm_boundary";
			default: return "sm58";
		}
	}

	function mapLegacyWedgeProfile(profile) {
		return String(profile || "coax12").toLowerCase() === "horn15" ? "wedge_horn15" : "wedge_coax12";
	}

	var DEFAULT_STRIP_MICS = [
		"beta52a", "sm57", "km184", "sm58", "beta58a", "sm58", "e604", "e604",
		"km184", "km184", "md421", "sm57", "r121", "km184", "c414_cardioid", "c414_cardioid",
		"md421", "sm57", "sm58", "sm7b", "c414_cardioid", "u87_cardioid", "c414_omni", "pzm_boundary"
	];

	function createDefaultAcousticScene(presetOrRoom, strips) {
		var room = (presetOrRoom && typeof presetOrRoom === "object")
			? A.normalizeRoom(presetOrRoom)
			: A.getRoomPreset(presetOrRoom || "club");
		var l = room.l;
		var w = room.w;
		var h = room.h;
		var isSmallRoom = room.preset === "studio_live" || room.preset === "rehearsal_box";
		var stageY = isSmallRoom ? 0.0 : 0.9;
		var stageZ = -l * 0.5 + (isSmallRoom ? 2.4 : 3.2);
		var micStandZ = stageZ + 1.1;

		var mics = [];
		for (var i = 0; i < 24; i++) {
			var s = Array.isArray(strips) ? strips[i] : null;
			var sx = s && typeof s.stageX === "number" ? clamp(s.stageX, -w * 0.42, w * 0.42) : Number((((i % 8) - 3.5) * Math.min(1.4, (w * 0.65) / 8)).toFixed(2));
			var sz = s && typeof s.stageZ === "number" ? clamp(s.stageZ, -l * 0.46, l * 0.15) : Number((stageZ - 1.2 + Math.floor(i / 8) * 1.1).toFixed(2));
			var sy = stageY + (i === 0 ? 0.45 : i === 3 ? 1.55 : i === 4 || i === 5 ? 1.52 : i === 8 || i === 9 ? 2.1 : i === 23 ? 0.05 : 1.1);
			// Lead & backing vocal mics sit downstage center/flanks facing upstage (az=180 -> -z),
			// placing floor wedges (downstage at +z) in the cardioid rear rejection zone.
			if (i === 3) {
				sx = 0;
				sz = micStandZ;
			} else if (i === 4) {
				sx = -Math.min(2.6, w * 0.22);
				sz = micStandZ;
			} else if (i === 5) {
				sx = Math.min(2.6, w * 0.22);
				sz = micStandZ;
			}
			var micModel = (s && s.micId && A.MICS[s.micId]) ? s.micId : DEFAULT_STRIP_MICS[i] || "sm58";
			mics.push({
				id: "mic-" + i,
				micId: micModel,
				stripId: i,
				pos: { x: Number(sx.toFixed(2)), y: Number(sy.toFixed(2)), z: Number(sz.toFixed(2)) },
				aim: { az: 180, el: 0 },
				sourceDistM: i === 3 || i === 4 || i === 5 ? 0.06 : i === 0 || i === 1 ? 0.12 : 0.25
			});
		}

		var arrayX = Number((w * 0.39).toFixed(2));
		var arrayY = Number(Math.min(h - 1.2, Math.max(3.4, h * 0.58)).toFixed(2));
		var arrayZ = Number((stageZ + 1.4).toFixed(2));
		var delayZ = Number((-l * 0.5 + l * 0.6).toFixed(2));
		var delayX = Number((w * 0.32).toFixed(2));
		var delayY = Number(Math.min(h - 1.0, Math.max(2.8, h * 0.52)).toFixed(2));

		var speakers = [
			{
				id: "LR-L",
				name: "Main Left Array",
				speakerId: isSmallRoom ? "point_12_2way" : "line_array_2x10",
				bus: "LR",
				pos: { x: -arrayX, y: arrayY, z: arrayZ },
				aim: { az: 8, el: -10 },
				powerW: isSmallRoom ? 15 : 35,
				gainDb: 0
			},
			{
				id: "LR-R",
				name: "Main Right Array",
				speakerId: isSmallRoom ? "point_12_2way" : "line_array_2x10",
				bus: "LR",
				pos: { x: arrayX, y: arrayY, z: arrayZ },
				aim: { az: -8, el: -10 },
				powerW: isSmallRoom ? 15 : 35,
				gainDb: 0
			},
			{
				id: "Sub-L",
				name: "Subwoofer Left",
				speakerId: "sub_dual18",
				bus: "LR",
				pos: { x: -arrayX, y: 0.6, z: Number((arrayZ + 0.2).toFixed(2)) },
				aim: { az: 0, el: 0 },
				powerW: isSmallRoom ? 20 : 45,
				gainDb: 0
			},
			{
				id: "Sub-R",
				name: "Subwoofer Right",
				speakerId: "sub_dual18",
				bus: "LR",
				pos: { x: arrayX, y: 0.6, z: Number((arrayZ + 0.2).toFixed(2)) },
				aim: { az: 0, el: 0 },
				powerW: isSmallRoom ? 20 : 45,
				gainDb: 0
			},
			{
				id: "M1-Wedge1",
				name: "Mix 1 Center Vocal Wedge",
				speakerId: "wedge_horn15",
				bus: "M1",
				pos: { x: 0, y: Number((stageY + 0.25).toFixed(2)), z: Number((stageZ + 2.15).toFixed(2)) },
				aim: { az: 180, el: 38 },
				powerW: 25,
				gainDb: 0
			},
			{
				id: "M2-Wedge2",
				name: "Mix 2 Stage-Left Wedge",
				speakerId: "wedge_coax12",
				bus: "M2",
				pos: { x: Number((-Math.min(2.6, w * 0.22)).toFixed(2)), y: Number((stageY + 0.25).toFixed(2)), z: Number((stageZ + 2.15).toFixed(2)) },
				aim: { az: 180, el: 38 },
				powerW: 20,
				gainDb: 0
			},
			{
				id: "Delay-L",
				name: "Delay Tower Left",
				speakerId: "delay_tower_10",
				bus: "MTX1",
				pos: { x: -delayX, y: delayY, z: delayZ },
				aim: { az: 5, el: -12 },
				powerW: 15,
				gainDb: 0
			},
			{
				id: "Delay-R",
				name: "Delay Tower Right",
				speakerId: "delay_tower_10",
				bus: "MTX1",
				pos: { x: delayX, y: delayY, z: delayZ },
				aim: { az: -5, el: -12 },
				powerW: 15,
				gainDb: 0
			}
		];

		var listeners = {
			foh: { x: 0, y: 1.65, z: Number((l * 0.5 - Math.min(3.6, l * 0.25)).toFixed(2)), yaw: 0 },
			wedge: { x: 0, y: Number((stageY + 1.65).toFixed(2)), z: Number((micStandZ - 0.3).toFixed(2)), yaw: Math.PI },
			balcony: { x: 0, y: Number(Math.min(h - 1.2, Math.max(2.6, h * 0.55)).toFixed(2)), z: Number((l * 0.5 - Math.min(1.8, l * 0.14)).toFixed(2)), yaw: 0 }
		};

		return {
			room: room,
			mics: mics,
			speakers: speakers,
			listeners: listeners
		};
	}

	function computeAngleDegBetween(originPos, aim, targetPos) {
		var dx = targetPos.x - originPos.x;
		var dy = targetPos.y - originPos.y;
		var dz = targetPos.z - originPos.z;
		var mag = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
		var b = A.computeAimBasis(aim);
		var dot = clamp((dx * b.f[0] + dy * b.f[1] + dz * b.f[2]) / mag, -1, 1);
		return Math.acos(dot) * 180 / Math.PI;
	}

	function getSourcePosFromMic(micEntry, strip) {
		var b = A.computeAimBasis(micEntry.aim);
		var dSrc = Math.max(0.03, micEntry.sourceDistM || 0.15);
		var mx = (strip && typeof strip.stageX === "number") ? strip.stageX : micEntry.pos.x;
		var mz = (strip && typeof strip.stageZ === "number") ? strip.stageZ : micEntry.pos.z;
		// Keep vocal stand override when strip wasn't explicitly dragged away
		if (micEntry.stripId === 3 && Math.abs(micEntry.pos.x - mx) > 0.01 && (!strip || strip._manualStage !== true)) {
			mx = micEntry.pos.x;
			mz = micEntry.pos.z;
		}
		return {
			x: mx + b.f[0] * dSrc,
			y: micEntry.pos.y + b.f[1] * dSrc,
			z: mz + b.f[2] * dSrc
		};
	}

	function isClosedLoop(micIdOrSpec, strip) {
		return Boolean(A && typeof A.isClosedLoopInput === "function" && A.isClosedLoopInput(micIdOrSpec, strip));
	}

	function computeBleedMatrix(scene, strips) {
		var sc = scene && scene.mics ? scene : createDefaultAcousticScene(scene && scene.room ? scene.room : "club", strips);
		var roomInfo = A.computeRoom(sc.room);
		var c = roomInfo.speedOfSound;
		var n = 24;
		var db = new Array(n);
		var delayMs = new Array(n);
		var maxBleedDb = -72;
		var worstPair = null;

		var srcPositions = new Array(n);
		var micEntries = new Array(n);
		var closedFlags = new Array(n);
		for (var idx = 0; idx < n; idx++) {
			var me = sc.mics[idx] || { id: "mic-" + idx, micId: "sm58", stripId: idx, pos: { x: 0, y: 1.4, z: -4 }, aim: { az: 180, el: 0 }, sourceDistM: 0.15 };
			var sEntry = Array.isArray(strips) ? strips[idx] : null;
			micEntries[idx] = me;
			srcPositions[idx] = getSourcePosFromMic(me, sEntry);
			closedFlags[idx] = isClosedLoop(me.micId, sEntry);
		}

		var refFreqs = [500, 1000, 2000];
		for (var i = 0; i < n; i++) {
			var rowDb = new Array(n);
			var rowDelay = new Array(n);
			var srcPos = srcPositions[i];
			var refDist = Math.max(0.03, micEntries[i].sourceDistM || 0.15);

			for (var j = 0; j < n; j++) {
				var targetMic = micEntries[j];
				if (i === j) {
					rowDb[j] = 0;
					rowDelay[j] = Number(((refDist / c) * 1000).toFixed(2));
					continue;
				}
				if (closedFlags[i] || closedFlags[j]) {
					rowDb[j] = -72;
					rowDelay[j] = 0;
					continue;
				}
				var d = Math.max(0.15, dist3(srcPos, targetMic.pos));
				var distLossDb = 20 * Math.log10(refDist / d);
				var angleDeg = computeAngleDegBetween(targetMic.pos, targetMic.aim, srcPos);
				var resp = A.micResponseDb(targetMic.micId, { angleDeg: angleDeg, distanceM: d, freqsHz: refFreqs });
				var refResp = A.micResponseDb(targetMic.micId, { angleDeg: 0, distanceM: refDist, freqsHz: refFreqs });
				var polDelta = ((resp[0] - refResp[0]) + (resp[1] - refResp[1]) + (resp[2] - refResp[2])) / 3;
				var bleedVal = Number(clamp(distLossDb + polDelta, -72, -1.5).toFixed(2));
				rowDb[j] = bleedVal;
				rowDelay[j] = Number(((d / c) * 1000).toFixed(2));
				if (bleedVal > maxBleedDb) {
					maxBleedDb = bleedVal;
					worstPair = { srcStripId: i, micStripId: j, bleedDb: bleedVal, delayMs: rowDelay[j] };
				}
			}
			db[i] = rowDb;
			delayMs[i] = rowDelay;
		}

		return {
			db: db,
			delayMs: delayMs,
			maxBleedDb: Number(maxBleedDb.toFixed(2)),
			worstPair: worstPair
		};
	}

	function resolveGeqCutsForBus(busKey, busMasters, legacyGeqCuts, m1GeqCuts) {
		var bm = busMasters && busMasters[busKey];
		if (busKey === "M1") {
			if (m1GeqCuts && typeof m1GeqCuts === "object") return m1GeqCuts;
			if (bm && bm.geqCuts && typeof bm.geqCuts === "object") return bm.geqCuts;
			return legacyGeqCuts || {};
		}
		if (busKey === "LR") {
			if (bm && bm.geqCuts && typeof bm.geqCuts === "object") return bm.geqCuts;
			return legacyGeqCuts || {};
		}
		return (bm && bm.geqCuts && typeof bm.geqCuts === "object") ? bm.geqCuts : {};
	}

	function lookupGeqDb(geqCuts, hz) {
		if (!geqCuts || typeof geqCuts !== "object") return 0;
		if (typeof geqCuts[hz] === "number" && Number.isFinite(geqCuts[hz])) return geqCuts[hz];
		if (typeof geqCuts[String(hz)] === "number" && Number.isFinite(geqCuts[String(hz)])) return geqCuts[String(hz)];
		// Nearest band fallback (within 1/6 octave)
		var bestDist = Infinity;
		var bestVal = 0;
		for (var k in geqCuts) {
			if (!Object.prototype.hasOwnProperty.call(geqCuts, k)) continue;
			var f = Number(k);
			if (!Number.isFinite(f) || f <= 0) continue;
			var d = Math.abs(Math.log2(f / hz));
			if (d < bestDist && d < 0.2) {
				bestDist = d;
				bestVal = Number(geqCuts[k]) || 0;
			}
		}
		return bestVal;
	}

	function stripEqDbAt(strip, hz) {
		if (!strip) return 0;
		if (typeof globalThis.computeStripEqAtHz === "function") {
			return globalThis.computeStripEqAtHz(strip, hz);
		}
		if (typeof A.computeStripEqAtHz === "function") {
			return A.computeStripEqAtHz(strip, hz);
		}
		return 0;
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

	function isSendAssigned(strip, busKey) {
		if (!strip) return false;
		if (strip.mixAssigns && strip.mixAssigns[busKey] === false) return false;
		return true;
	}

	function isSendPre(strip, busKey) {
		if (strip && strip.mixPrePost && typeof strip.mixPrePost[busKey] === "boolean") {
			return strip.mixPrePost[busKey];
		}
		// Qu-24 hardware default: Mix buses (M1..M9_10) default PRE; FX, GRP, MTX default POST.
		return /^M\d/.test(String(busKey || ""));
	}

	function computeEffectiveBusSendDb(strip, busKey) {
		// Qu-24 Mute Rule: channel Mute kills LR, pre-fader sends, AND post-fader sends.
		if (!strip || strip.mute) return -Infinity;
		if (busKey === "LR") {
			if (strip.lrAssign === false) return -Infinity;
			return typeof strip.fader === "number" && Number.isFinite(strip.fader) ? strip.fader : -Infinity;
		}
		if (!isSendAssigned(strip, busKey)) return -Infinity;
		var sLevel = strip.sends && typeof strip.sends[busKey] === "number" && Number.isFinite(strip.sends[busKey])
			? strip.sends[busKey]
			: -Infinity;
		if (sLevel <= -58) return -Infinity;
		if (!isSendPre(strip, busKey)) {
			var stripFader = typeof strip.fader === "number" && Number.isFinite(strip.fader) ? strip.fader : -60;
			if (stripFader <= -59) return -Infinity;
			return sLevel + stripFader;
		}
		return sLevel;
	}

	function computeEffectiveBusDriveDb(strips, busKey) {
		if (!Array.isArray(strips) || strips.length === 0) return null;
		if (!isPatchOutputActive(busKey)) return -Infinity;
		var energy = 0;
		for (var i = 0; i < Math.min(24, strips.length); i++) {
			if (!isPatchInputActive(i)) continue;
			var sendDb = computeEffectiveBusSendDb(strips[i], busKey);
			if (sendDb <= -58) continue;
			energy += Math.pow(10, sendDb / 10);
		}
		return energy > 0 ? 10 * Math.log10(energy) : -Infinity;
	}

	var FEEDBACK_K_CAL_DB = -2.5;

	function getMicDirectivityQ(micSpec) {
		var spec = typeof micSpec === "string" ? A.getMic(micSpec) : micSpec;
		var pat = String((spec && spec.pattern) || "cardioid").toLowerCase();
		switch (pat) {
			case "omni": return 1.0;
			case "cardioid": return 3.0;
			case "supercardioid": return 3.7;
			case "hypercardioid": return 4.0;
			case "figure8":
			case "figure-8":
			case "bidirectional":
				return 3.0;
			default: return 3.0;
		}
	}

	function resolveMicSensitivityMvPa(micSpec) {
		var spec = typeof micSpec === "string" ? A.getMic(micSpec) : micSpec;
		var mv = spec && typeof spec.sensitivityMvPa === "number" && Number.isFinite(spec.sensitivityMvPa) && spec.sensitivityMvPa > 0
			? spec.sensitivityMvPa
			: 1.85;
		return mv;
	}

	function computeMicSensitivityOffsetDb(micSpec) {
		var mv = resolveMicSensitivityMvPa(micSpec);
		return clamp(20 * Math.log10(mv / 1.85) * 0.35, -5.0, 8.0);
	}

	function computeMicSensitivityDbvPa(micSpec) {
		var mv = resolveMicSensitivityMvPa(micSpec);
		return Number((20 * Math.log10(mv / 1000)).toFixed(1));
	}

	function computeStripPreampLoopDb(strip, micSpec) {
		var gainDb = (strip && typeof strip.gain === "number" && Number.isFinite(strip.gain)) ? strip.gain : 28;
		var padDb = (strip && strip.pad) ? 20 : 0;
		return (gainDb - 28) - padDb + computeMicSensitivityOffsetDb(micSpec);
	}

	function estimateSpkDirectivityQ(spkSpec) {
		var dir = spkSpec && spkSpec.directivity;
		if (dir && Array.isArray(dir.horizDeg) && Array.isArray(dir.vertDeg) && dir.horizDeg.length > 0 && dir.vertDeg.length > 0) {
			var midIdx = Math.min(dir.horizDeg.length - 1, Math.floor(dir.horizDeg.length * 0.5));
			var hDeg = Math.max(10, dir.horizDeg[midIdx] || 90);
			var vDeg = Math.max(10, dir.vertDeg[midIdx] || 60);
			return clamp((41253 / (hDeg * vDeg)) * 0.78, 2.0, 16.0);
		}
		return 2.0;
	}

	function getEffectiveWallAlpha(room, surfaceName, hz) {
		var matId = room.surfaces[surfaceName];
		var mat = A.getMaterial(matId);
		var alpha = A.interpBandMap(mat.alpha, hz);
		if (surfaceName === "floor" && room.audiencePct > 0 && matId !== "audience_seated" && matId !== "audience_standing") {
			var audMat = A.getMaterial(room.audienceType === "seated" ? "audience_seated" : "audience_standing");
			var audAlpha = A.interpBandMap(audMat.alpha, hz);
			var audFrac = 0.68 * (room.audiencePct / 100);
			alpha = alpha * (1 - audFrac) + audAlpha * audFrac;
		}
		return clamp(alpha, 0.005, 0.998);
	}

	function computeFirstOrderWallReflections(spk, mic, roomInfo, freqsHz, airByFreq, spkAxis) {
		var n = freqsHz.length;
		var energyByFreq = new Float32Array(n);
		if (!roomInfo || roomInfo.isOutdoor) {
			return { energyByFreq: energyByFreq, dominantWall: null, meanDelayMs: 0 };
		}
		var room = roomInfo.room;
		var w = room.w;
		var h = room.h;
		var l = room.l;
		var c = roomInfo.speedOfSound || 343.4;
		var dDirect = Math.max(0.35, dist3(spk.pos, mic.pos));
		// Room bounds: x in [-w/2, +w/2], y in [0, h], z in [-l/2, +l/2]
		var images = [
			{ key: "left", pos: { x: -w - spk.pos.x, y: spk.pos.y, z: spk.pos.z } },
			{ key: "right", pos: { x: w - spk.pos.x, y: spk.pos.y, z: spk.pos.z } },
			{ key: "floor", pos: { x: spk.pos.x, y: -spk.pos.y, z: spk.pos.z } },
			{ key: "ceiling", pos: { x: spk.pos.x, y: 2 * h - spk.pos.y, z: spk.pos.z } },
			{ key: "front", pos: { x: spk.pos.x, y: spk.pos.y, z: -l - spk.pos.z } },
			{ key: "back", pos: { x: spk.pos.x, y: spk.pos.y, z: l - spk.pos.z } }
		];

		var dominantWall = null;
		var maxWallPower = 0;
		var totalPower = 0;
		var weightedDelayMs = 0;

		for (var i = 0; i < images.length; i++) {
			var surfKey = images[i].key;
			if (room.surfaces && room.surfaces[surfKey] === "open_air") continue;
			var imgPos = images[i].pos;
			var dk = Math.max(0.5, dist3(imgPos, mic.pos));
			// Reflected wave arrives from imgPos at mic (upstage wall bounce hits front 0 deg of vocal mic)
			var micIncDeg = computeAngleDegBetween(mic.pos, mic.aim, imgPos);
			var spkAng = A.vectorToAzElDeg(imgPos.x - spk.pos.x, imgPos.y - spk.pos.y, imgPos.z - spk.pos.z, spk.aim);
			var spkOff = A.speakerOffAxisDb(spk.speakerId, { azimuthDeg: spkAng.azDeg, elevationDeg: spkAng.elDeg, freqsHz: freqsHz });
			var micResp = A.micResponseDb(mic.micId, { angleDeg: micIncDeg, distanceM: dk, freqsHz: freqsHz });
			var inv4PiD2 = 1 / (4 * Math.PI * dk * dk);
			var dtSec = Math.max(0.001, (dk - dDirect) / c);
			var delayMs = (dk / c) * 1000;
			var wallPower = 0;

			for (var bi = 0; bi < n; bi++) {
				var hz = freqsHz[bi];
				var alpha = getEffectiveWallAlpha(room, surfKey, hz);
				var refl = clamp(1 - alpha, 0.02, 0.99);
				var airLoss = (airByFreq && airByFreq[bi] ? airByFreq[bi] : 0) * dk;
				var combPow = 1.0 + 0.35 * Math.cos(2 * Math.PI * hz * dtSec);
				var p = refl * Math.pow(10, (spkOff[bi] + micResp[bi] - airLoss) / 10) * inv4PiD2 * combPow;
				energyByFreq[bi] += p;
				wallPower += p;
			}

			if (wallPower > maxWallPower) {
				maxWallPower = wallPower;
				dominantWall = surfKey;
			}
			totalPower += wallPower;
			weightedDelayMs += wallPower * delayMs;
		}

		// Retain spkAxis parameter compatibility without double-applying on-axis FR outside roomCouplingDb.
		void spkAxis;
		return {
			energyByFreq: energyByFreq,
			dominantWall: dominantWall,
			meanDelayMs: totalPower > 0 ? Number((weightedDelayMs / totalPower).toFixed(2)) : 0
		};
	}

	function computeRoomModalBoostDb(roomInfo, hz) {
		if (!roomInfo || roomInfo.isOutdoor || !Array.isArray(roomInfo.modes) || roomInfo.modes.length === 0 || !(hz > 0)) {
			return 0;
		}
		var alphaBarMid = 0.3;
		if (roomInfo.roomConstant && roomInfo.surfaceArea > 0) {
			var rc500 = roomInfo.roomConstant[500] != null ? roomInfo.roomConstant[500] : 100;
			var rc1000 = roomInfo.roomConstant[1000] != null ? roomInfo.roomConstant[1000] : rc500;
			var rcMid = (rc500 + rc1000) * 0.5;
			alphaBarMid = rcMid / Math.max(1, roomInfo.surfaceArea + rcMid);
		} else if (roomInfo.rt60Mid > 0 && roomInfo.volume > 0 && roomInfo.surfaceArea > 0) {
			alphaBarMid = (0.161 * roomInfo.volume) / Math.max(1, roomInfo.surfaceArea * roomInfo.rt60Mid);
		}
		var liveFactor = clamp(1 - alphaBarMid, 0.1, 0.95);
		var sigmaOct = 0.08;
		var denom = 2 * sigmaOct * sigmaOct;
		var sum = 0;

		for (var i = 0; i < roomInfo.modes.length; i++) {
			var mode = roomInfo.modes[i];
			if (!mode || !(mode.hz > 0)) continue;
			var octDist = Math.log2(hz / mode.hz);
			if (Math.abs(octDist) > 0.4) continue;
			var wType = mode.type === "axial" ? 1.0 : mode.type === "tangential" ? 0.55 : 0.25;
			sum += wType * 1.8 * liveFactor * Math.exp(-(octDist * octDist) / denom);
		}

		return clamp(sum, 0, 4.5 * liveFactor);
	}

	function computeFeedbackMatrix(scene, strips, busMasters, ringDrillActive, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var sc = scene && scene.speakers ? scene : createDefaultAcousticScene(scene && scene.room ? scene.room : "club", strips);
		var roomInfo = A.computeRoom(sc.room);
		var c = roomInfo.speedOfSound;
		var geqFreqs = (typeof globalThis.GEQ_FREQS !== "undefined" && Array.isArray(globalThis.GEQ_FREQS))
			? globalThis.GEQ_FREQS
			: DEFAULT_GEQ_FREQS;
		var feedbackHz = Number(o.feedbackHz) || 2500;
		var bmMap = busMasters || {};
		var legacyGeqCuts = o.legacyGeqCuts || null;
		var m1GeqCuts = o.m1GeqCuts || null;

		var airByFreq = new Float32Array(geqFreqs.length);
		var rcByFreq = new Float32Array(geqFreqs.length);
		var modalByFreq = new Float32Array(geqFreqs.length);
		for (var fi = 0; fi < geqFreqs.length; fi++) {
			airByFreq[fi] = A.airAbsDbPerM(geqFreqs[fi], roomInfo.room.tempC, roomInfo.room.humidityPct);
			rcByFreq[fi] = roomInfo.isOutdoor ? 1e9 : A.interpBandMap(roomInfo.roomConstant, geqFreqs[fi]);
			modalByFreq[fi] = computeRoomModalBoostDb(roomInfo, geqFreqs[fi]);
		}

		// Precompute speaker on-axis FR arrays
		var spkAxisCache = {};
		for (var si = 0; si < sc.speakers.length; si++) {
			var sid = sc.speakers[si].speakerId;
			if (!spkAxisCache[sid]) spkAxisCache[sid] = A.speakerAxisResponse(sid, geqFreqs);
		}

		var micCount = Math.min(24, sc.mics.length);
		var hasStrips = Array.isArray(strips) && strips.length > 0;

		// Count active open microphones per bus (gain-weighted effective NOM matches Yamaha/Don Davis:
		// equal-gain mics yield exact 1, 2, 4 -> +0, +3.0, +6.0 dB; -24 dB idle mics add negligible penalty).
		var nomByBus = {};
		var maxNom = 1;
		for (var ns = 0; ns < sc.speakers.length; ns++) {
			var nbk = sc.speakers[ns].bus || "LR";
			if (Object.prototype.hasOwnProperty.call(nomByBus, nbk)) continue;
			if (!isPatchOutputActive(nbk)) { nomByBus[nbk] = 0; continue; }
			var nbm = bmMap[nbk];
			if (nbm && (nbm.mute || (typeof nbm.fader === "number" && nbm.fader <= -58))) {
				nomByBus[nbk] = 0;
				continue;
			}
			var micEffGains = [];
			var maxMicGain = -Infinity;
			for (var nm = 0; nm < micCount; nm++) {
				var nMic = sc.mics[nm];
				var nStripId = nMic.stripId != null ? nMic.stripId : nm;
				if (!isPatchInputActive(nStripId)) continue;
				var nStrip = hasStrips ? strips[nStripId] : null;
				if (nStrip && nStrip.mute) continue;
				if (isClosedLoop(nMic.micId, nStrip)) continue;
				var nSendDb = computeEffectiveBusSendDb(nStrip, nbk);
				if (!Number.isFinite(nSendDb) || nSendDb <= -58) continue;
				var nEffGain = nSendDb + computeStripPreampLoopDb(nStrip, A.getMic(nMic.micId));
				micEffGains.push(nEffGain);
				if (nEffGain > maxMicGain) maxMicGain = nEffGain;
			}
			if (micEffGains.length === 0) {
				nomByBus[nbk] = 0;
			} else {
				var nomSum = 0;
				for (var ng = 0; ng < micEffGains.length; ng++) {
					nomSum += Math.pow(10, (micEffGains[ng] - maxMicGain) / 10);
				}
				nomByBus[nbk] = Math.max(1, nomSum);
				if (nomByBus[nbk] > maxNom) maxNom = nomByBus[nbk];
			}
		}

		var entries = [];
		var worstLoopDb = -96;
		var worstFeedbackHz = feedbackHz;
		var worstMicStripId = 3;
		var worstSpeakerId = sc.speakers[4] ? sc.speakers[4].id : (sc.speakers[0] ? sc.speakers[0].id : "M1-Wedge1");
		var worstBus = null;
		var worstWallSharePct = 0;
		var perStripWorstLoopDb = new Array(Math.max(24, micCount));
		var perStripWallSharePct = new Array(Math.max(24, micCount));
		for (var pi = 0; pi < perStripWorstLoopDb.length; pi++) {
			perStripWorstLoopDb[pi] = -96;
			perStripWallSharePct[pi] = 0;
		}
		var mfpDelayMs = roomInfo.isOutdoor ? 0 : (((4 * roomInfo.volume) / Math.max(1, roomInfo.surfaceArea)) / c) * 1000;

		for (var sIdx = 0; sIdx < sc.speakers.length; sIdx++) {
			var spk = sc.speakers[sIdx];
			var busKey = spk.bus || "LR";
			if (!isPatchOutputActive(busKey)) continue;
			var bm = bmMap[busKey] || { fader: -60, mute: false, geqCuts: {} };
			if (bm.mute || (typeof bm.fader === "number" && bm.fader <= -58)) continue;

			var busGeq = resolveGeqCutsForBus(busKey, bmMap, legacyGeqCuts, m1GeqCuts);
			var spkSpec = A.getSpeaker(spk.speakerId);
			var spkAxis = spkAxisCache[spk.speakerId];
			var spkQ = estimateSpkDirectivityQ(spkSpec);
			var spkRefGainDb = (spkSpec.sensitivityDb1W1m - 98) + (spk.gainDb || 0) + 10 * Math.log10(Math.max(5, spk.powerW || 25) / 25);
			var busNom = Math.max(1, nomByBus[busKey] || 1);
			var busNomInt = Math.max(1, Math.round(busNom));
			var nomPenaltyDb = 10 * Math.log10(busNom);

			for (var mIdx = 0; mIdx < micCount; mIdx++) {
				var mic = sc.mics[mIdx];
				var stripId = mic.stripId != null ? mic.stripId : mIdx;
				if (!isPatchInputActive(stripId)) continue;
				var strip = hasStrips ? strips[stripId] : null;
				// Qu-24 Mute Rule: muting an input strip kills LR, PRE-fader sends, AND POST-fader sends.
				if (strip && strip.mute) continue;
				// Closed-loop electrical inputs (line/DI/playback) have no acoustic pickup and cannot feed back.
				if (isClosedLoop(mic.micId, strip)) continue;

				var isPre = busKey === "LR" ? false : isSendPre(strip, busKey);
				var sendDb = computeEffectiveBusSendDb(strip, busKey);
				if (!Number.isFinite(sendDb) || sendDb <= -58) continue;

				var micSpec = A.getMic(mic.micId);
				var micQ = getMicDirectivityQ(micSpec);
				var preampLoopDb = computeStripPreampLoopDb(strip, micSpec);
				var d = Math.max(0.35, dist3(spk.pos, mic.pos));
				var inv4PiD2 = 1 / (4 * Math.PI * d * d);
				var spkAng = A.vectorToAzElDeg(mic.pos.x - spk.pos.x, mic.pos.y - spk.pos.y, mic.pos.z - spk.pos.z, spk.aim);
				var spkOff = A.speakerOffAxisDb(spk.speakerId, { azimuthDeg: spkAng.azDeg, elevationDeg: spkAng.elDeg, freqsHz: geqFreqs });
				var micIncDeg = computeAngleDegBetween(mic.pos, mic.aim, spk.pos);
				var micResp = A.micResponseDb(mic.micId, { angleDeg: micIncDeg, distanceM: d, freqsHz: geqFreqs });
				var reflRes = computeFirstOrderWallReflections(spk, mic, roomInfo, geqFreqs, airByFreq, spkAxis);

				var delayMs = Number(((d / c) * 1000).toFixed(2));
				// Calibrated electro-acoustic loop constant: nominal club rig (gain=28, fader=0, M1=-10)
				// sits around +8.6 dB GBF; pushing preamp +16..+24 dB or ring drill crosses 0 dB GBF.
				var loopBaseDb = preampLoopDb + sendDb + (bm.fader || 0) + spkRefGainDb + nomPenaltyDb + FEEDBACK_K_CAL_DB;
				var bandGainsDb = new Array(geqFreqs.length);
				var pairPeakDb = -96;
				var pairPeakHz = feedbackHz;
				var peakDir = 0;
				var peakRefl = 0;
				var peakRev = 0;

				for (var bi = 0; bi < geqFreqs.length; bi++) {
					var hz = geqFreqs[bi];
					var airLoss = airByFreq[bi] * d;
					var rc = rcByFreq[bi];
					var eDir = Math.pow(10, (spkOff[bi] + micResp[bi] - airLoss) / 10) * inv4PiD2;
					var eRefl = reflRes.energyByFreq[bi];
					var micFrLin = Math.pow(10, A.interpPointsDb(micSpec.fr, hz) / 10);
					var eRev = roomInfo.isOutdoor ? 0 : (4 / Math.max(1, rc)) * (1 / spkQ) * (1 / micQ) * micFrLin;
					var roomCouplingDb = 10 * Math.log10(Math.max(1e-12, 4 * Math.PI * (eDir + eRefl + eRev))) + spkAxis[bi] + modalByFreq[bi];
					var eqDb = stripEqDbAt(strip, hz);
					var geqDb = lookupGeqDb(busGeq, hz);
					// Physical resonant room/wedge mode emphasized during the ring-out drill around feedbackHz
					var drillModeDb = 0;
					if (ringDrillActive && busKey === "M1" && stripId === 3) {
						var octDist = Math.log2(hz / feedbackHz);
						drillModeDb = 5.5 + 11.5 * Math.exp(-octDist * octDist * 38.0);
					}
					var gDb = loopBaseDb + roomCouplingDb + eqDb + geqDb + drillModeDb;
					bandGainsDb[bi] = Number(gDb.toFixed(2));
					if (gDb > pairPeakDb) {
						pairPeakDb = gDb;
						pairPeakHz = hz;
						peakDir = eDir;
						peakRefl = eRefl;
						peakRev = eRev;
					}
				}

				var pTot = Math.max(1e-12, peakDir + peakRefl + peakRev);
				var wallSharePct = roomInfo.isOutdoor
					? 0
					: Number(clamp(((peakRefl + peakRev) / pTot) * 100, 0, 100).toFixed(1));
				var dominantPath = peakDir >= peakRefl && peakDir >= peakRev
					? "direct"
					: peakRefl >= peakRev
						? "wall_reflection"
						: "reverb_field";
				var reflDelayMs = reflRes.meanDelayMs > 0 ? reflRes.meanDelayMs : delayMs;
				var roundTripDelayMs = roomInfo.isOutdoor
					? delayMs
					: Number(((peakDir * delayMs + peakRefl * reflDelayMs + peakRev * Math.max(delayMs, mfpDelayMs)) / pTot).toFixed(2));

				if (pairPeakDb > perStripWorstLoopDb[stripId]) {
					perStripWorstLoopDb[stripId] = Number(pairPeakDb.toFixed(2));
					perStripWallSharePct[stripId] = wallSharePct;
				}

				if (pairPeakDb > -36) {
					entries.push({
						speakerId: spk.id,
						bus: busKey,
						isPre: isPre,
						micId: mic.id,
						micModel: mic.micId,
						stripId: stripId,
						distanceM: Number(d.toFixed(2)),
						delayMs: delayMs,
						roundTripDelayMs: roundTripDelayMs,
						peakGainDb: Number(pairPeakDb.toFixed(2)),
						peakHz: pairPeakHz,
						dominantPath: dominantPath,
						dominantWall: reflRes.dominantWall,
						wallReflectionSharePct: wallSharePct,
						preampLoopDb: Number(preampLoopDb.toFixed(2)),
						nom: busNomInt,
						bandGainsDb: bandGainsDb
					});
				}
				if (pairPeakDb > worstLoopDb) {
					worstLoopDb = pairPeakDb;
					worstFeedbackHz = pairPeakHz;
					worstMicStripId = stripId;
					worstSpeakerId = spk.id;
					worstBus = busKey;
					worstWallSharePct = wallSharePct;
				}
			}
		}

		entries.sort(function (a, b) { return b.peakGainDb - a.peakGainDb; });
		var topModes = entries.slice(0, 3).map(function (e) {
			return {
				speakerId: e.speakerId,
				bus: e.bus,
				micId: e.micId,
				stripId: e.stripId,
				peakHz: e.peakHz,
				peakGainDb: e.peakGainDb,
				loopGain: Number(clamp(Math.pow(10, e.peakGainDb / 20), 0.01, 2.0).toFixed(3)),
				dominantPath: e.dominantPath,
				dominantWall: e.dominantWall,
				wallReflectionSharePct: e.wallReflectionSharePct,
				roundTripDelayMs: e.roundTripDelayMs
			};
		});
		var worstNom = Math.max(1, Math.round(worstBus && nomByBus[worstBus] ? nomByBus[worstBus] : maxNom));

		return {
			freqsHz: geqFreqs.slice(),
			entries: entries.slice(0, 48),
			topModes: topModes,
			worstLoopDb: Number(worstLoopDb.toFixed(2)),
			worstLoopGain: Number(clamp(Math.pow(10, worstLoopDb / 20), 0.01, 2.0).toFixed(3)),
			gbfDb: Number(clamp(-worstLoopDb, -18, 48).toFixed(1)),
			worstFeedbackHz: worstFeedbackHz,
			worstMicStripId: worstMicStripId,
			worstSpeakerId: worstSpeakerId,
			nom: worstNom,
			wallReflectionSharePct: worstWallSharePct,
			perStripWorstLoopDb: perStripWorstLoopDb,
			perStripWallSharePct: perStripWallSharePct
		};
	}

	function computeSplFieldGrid(scene, busMasters, cols, rows) {
		var sc = scene && scene.speakers ? scene : createDefaultAcousticScene(scene && scene.room ? scene.room : "club");
		var roomInfo = A.computeRoom(sc.room);
		var nCols = clamp(Math.round(cols || 24), 4, 64);
		var nRows = clamp(Math.round(rows || 16), 4, 64);
		var w = roomInfo.room.w;
		var l = roomInfo.room.l;
		var grid = new Array(nRows);
		var minDb = 999;
		var maxDb = -999;

		var activeSpeakers = [];
		for (var si = 0; si < sc.speakers.length; si++) {
			var spk = sc.speakers[si];
			var bm = busMasters && busMasters[spk.bus];
			if (bm && (bm.mute || (typeof bm.fader === "number" && bm.fader <= -58))) continue;
			var trimDb = bm && typeof bm.fader === "number" ? bm.fader : 0;
			var effPower = Math.max(0.01, (spk.powerW || 250) * Math.pow(10, trimDb / 10));
			activeSpeakers.push({ spk: spk, powerW: effPower });
		}

		for (var r = 0; r < nRows; r++) {
			var rowArr = new Array(nCols);
			var z = -l * 0.5 + 0.5 + ((l - 1.0) * r) / Math.max(1, nRows - 1);
			for (var c = 0; c < nCols; c++) {
				var x = -w * 0.5 + 0.5 + ((w - 1.0) * c) / Math.max(1, nCols - 1);
				var energySum = 0;
				for (var k = 0; k < activeSpeakers.length; k++) {
					var res = A.splAtListener({
						speaker: activeSpeakers[k].spk,
						listener: { x: x, y: 1.65, z: z },
						room: roomInfo.room,
						roomInfo: roomInfo,
						powerW: activeSpeakers[k].powerW
					});
					energySum += Math.pow(10, res.totalDb / 10);
				}
				var splDb = energySum > 0 ? 10 * Math.log10(energySum) : 32;
				splDb = Number(clamp(splDb, 32, 145).toFixed(1));
				rowArr[c] = splDb;
				if (splDb < minDb) minDb = splDb;
				if (splDb > maxDb) maxDb = splDb;
			}
			grid[r] = rowArr;
		}

		return {
			cols: nCols,
			rows: nRows,
			width: w,
			length: l,
			minDb: Number(minDb.toFixed(1)),
			maxDb: Number(maxDb.toFixed(1)),
			grid: grid
		};
	}

	function computeSummedListenerSpl(scene, listenerPos, busMasters, busFilter, roomInfo, busDriveOffsets) {
		var energySum = 0;
		var dirSum = 0;
		var revSum = 0;
		var perBandEnergy = {};
		for (var b = 0; b < BANDS.length; b++) perBandEnergy[BANDS[b]] = 0;

		for (var i = 0; i < scene.speakers.length; i++) {
			var spk = scene.speakers[i];
			if (busFilter && spk.bus !== busFilter) continue;
			if (!isPatchOutputActive(spk.bus)) continue;
			var bm = busMasters && busMasters[spk.bus];
			if (bm && (bm.mute || (typeof bm.fader === "number" && bm.fader <= -58))) continue;
			var trimDb = bm && typeof bm.fader === "number" ? bm.fader : 0;
			if (busDriveOffsets && Object.prototype.hasOwnProperty.call(busDriveOffsets, spk.bus) && busDriveOffsets[spk.bus] !== null) {
				var driveDb = busDriveOffsets[spk.bus];
				if (!Number.isFinite(driveDb) || driveDb <= -58) continue;
				trimDb += clamp(driveDb, -48, 12);
			}
			var effPower = Math.max(0.01, (spk.powerW || 250) * Math.pow(10, trimDb / 10));
			var res = A.splAtListener({
				speaker: spk,
				listener: listenerPos,
				room: scene.room,
				roomInfo: roomInfo,
				powerW: effPower
			});
			energySum += Math.pow(10, res.totalDb / 10);
			dirSum += Math.pow(10, res.directDb / 10);
			revSum += Math.pow(10, res.reverbDb / 10);
			for (var bi = 0; bi < BANDS.length; bi++) {
				var f = BANDS[bi];
				perBandEnergy[f] += Math.pow(10, res.perBandDb[f] / 10);
			}
		}

		var perBandDb = {};
		for (var bk = 0; bk < BANDS.length; bk++) {
			var fb = BANDS[bk];
			perBandDb[fb] = perBandEnergy[fb] > 0 ? Number((10 * Math.log10(perBandEnergy[fb])).toFixed(1)) : 32;
		}
		return {
			totalDb: energySum > 0 ? Number((10 * Math.log10(energySum)).toFixed(1)) : 38,
			directDb: dirSum > 0 ? Number((10 * Math.log10(dirSum)).toFixed(1)) : 35,
			reverbDb: revSum > 0 ? Number((10 * Math.log10(revSum)).toFixed(1)) : 30,
			perBandDb: perBandDb
		};
	}

	function computeQuickSti(roomInfo, directDb, reverbDb) {
		if (roomInfo.isOutdoor) return 0.94;
		var rt = Math.max(0.05, roomInfo.rt60Mid);
		var snr = Math.pow(10, clamp(directDb - reverbDb + 3, -15, 20) / 10);
		var modFreqs = [0.63, 0.8, 1.0, 1.25, 1.6, 2.0, 2.5, 3.15, 4.0, 5.0, 6.3, 8.0, 10.0, 12.5];
		var sum = 0;
		for (var i = 0; i < modFreqs.length; i++) {
			var F = modFreqs[i];
			var mRev = 1 / Math.sqrt(1 + Math.pow((2 * Math.PI * F * rt) / 13.8, 2));
			var mSnr = snr / (1 + snr);
			var m = clamp(mRev * (0.5 + 0.5 * mSnr), 0.001, 0.999);
			sum += clamp((10 * Math.log10(m / (1 - m)) + 15) / 30, 0, 1);
		}
		return Number(clamp(sum / modFreqs.length, 0, 1).toFixed(3));
	}

	function buildSceneFromLegacyParams(params) {
		if (params.scene && params.scene.room && Array.isArray(params.scene.mics) && Array.isArray(params.scene.speakers)) {
			var roomNorm = A.normalizeRoom({
				...params.scene.room,
				...(params.crowdPct != null ? { audiencePct: params.crowdPct } : {})
			});
			return {
				room: roomNorm,
				mics: params.scene.mics,
				speakers: params.scene.speakers,
				listeners: params.scene.listeners || createDefaultAcousticScene(roomNorm).listeners
			};
		}
		var baseRoom = A.normalizeRoom({
			...(params.room || {}),
			...(params.crowdPct != null ? { audiencePct: params.crowdPct } : {})
		});
		var sc = createDefaultAcousticScene(baseRoom, params.strips);
		if (params.micPattern && sc.mics[3]) {
			sc.mics[3] = { ...sc.mics[3], micId: mapLegacyMicPattern(params.micPattern) };
		}
		if (params.wedgeProfile) {
			var wId = mapLegacyWedgeProfile(params.wedgeProfile);
			for (var i = 0; i < sc.speakers.length; i++) {
				if (sc.speakers[i].id === "M1-Wedge1") {
					sc.speakers[i] = { ...sc.speakers[i], speakerId: wId };
				}
			}
		}
		return sc;
	}

	function computeAcousticsV2(params) {
		var p = params && typeof params === "object" ? params : {};
		var scene = buildSceneFromLegacyParams(p);
		var roomInfo = A.computeRoom(scene.room);
		var strips = Array.isArray(p.strips) ? p.strips : [];
		var busMasters = p.busMasters || {};
		var mtxDelayMs = Number(p.mtxDelayMs) || 0;
		var feedbackHz = Number(p.feedbackHz) || 2500;
		var ringDrillActive = Boolean(p.ringDrillActive);

		// Ideal delay alignment from main LR arrays to delay tower (speed of sound temp-corrected)
		var mainL = scene.speakers[0];
		var delayL = scene.speakers.find(function (s) { return s.id === "Delay-L"; });
		var idealDelayMs = (mainL && delayL)
			? Math.round((dist3(mainL.pos, delayL.pos) / roomInfo.speedOfSound) * 1000)
			: Math.round((scene.room.l * 0.6 / roomInfo.speedOfSound) * 1000);
		var delayErrMs = Math.abs(mtxDelayMs - idealDelayMs);

		var bleed = computeBleedMatrix(scene, strips);
		var fb = computeFeedbackMatrix(scene, strips, busMasters, ringDrillActive, {
			feedbackHz: feedbackHz,
			legacyGeqCuts: p.geqCuts,
			m1GeqCuts: p.m1GeqCuts
		});

		var m1DriveDb = strips.length > 0 ? computeEffectiveBusDriveDb(strips, "M1") : null;
		var fohRes = computeSummedListenerSpl(scene, scene.listeners.foh, busMasters, null, roomInfo);
		var wedgeRes = computeSummedListenerSpl(scene, scene.listeners.wedge, busMasters, "M1", roomInfo, m1DriveDb !== null ? { M1: m1DriveDb } : null);
		var balconyRes = computeSummedListenerSpl(scene, scene.listeners.balcony, busMasters, null, roomInfo);

		var stiApprox = computeQuickSti(roomInfo, fohRes.directDb, fohRes.reverbDb);

		var lrMuted = Boolean((busMasters.LR && (busMasters.LR.mute || busMasters.LR.fader <= -58)) || !isPatchOutputActive("LR"));
		var m1Muted = Boolean((busMasters.M1 && (busMasters.M1.mute || busMasters.M1.fader <= -58)) || !isPatchOutputActive("M1") || (m1DriveDb !== null && m1DriveDb <= -58));
		var fohSpl = lrMuted ? 54 : Math.round(fohRes.totalDb);
		var wedgeSpl = m1Muted ? 55 : Math.round(wedgeRes.totalDb);

		var perMic = scene.mics.map(function (m, idx) {
			var micSpec = A.getMic(m.micId);
			var sId = m.stripId != null ? m.stripId : idx;
			var s = strips[sId];
			var isClosed = isClosedLoop(m.micId, s);
			if (isClosed) {
				return {
					stripId: sId,
					micId: m.micId,
					pattern: micSpec.pattern,
					name: (s && s.name) || micSpec.name,
					closedLoop: true,
					acousticPickup: false,
					feedbackImmune: true,
					proximityBoost80HzDb: 0,
					maxBleedInDb: -72,
					selfNoiseDbA: micSpec.selfNoiseDbA,
					maxSplDb: micSpec.maxSplDb,
					gbfDb: 48,
					sensitivityDbvPa: null,
					directivityQ: null,
					wallReflectionSharePct: 0
				};
			}
			var proxArr = A.micResponseDb(m.micId, { angleDeg: 0, distanceM: m.sourceDistM || 0.15, freqsHz: [80, 1000] });
			var refArr = A.micResponseDb(m.micId, { angleDeg: 0, distanceM: 0.5, freqsHz: [80, 1000] });
			var proxBoost80Db = Number((proxArr[0] - refArr[0]).toFixed(1));
			var maxBleedInto = -72;
			for (var src = 0; src < 24; src++) {
				if (src !== idx && bleed.db[src][idx] > maxBleedInto) maxBleedInto = bleed.db[src][idx];
			}
			var stripLoopDb = (fb.perStripWorstLoopDb && fb.perStripWorstLoopDb[sId] != null) ? fb.perStripWorstLoopDb[sId] : -96;
			var micGbfDb = stripLoopDb > -90 ? Number(clamp(-stripLoopDb, -18, 48).toFixed(1)) : 48;
			var micWallShare = (stripLoopDb > -90 && fb.perStripWallSharePct && fb.perStripWallSharePct[sId] != null)
				? fb.perStripWallSharePct[sId]
				: 0;
			return {
				stripId: sId,
				micId: m.micId,
				pattern: micSpec.pattern,
				name: (s && s.name) || micSpec.name,
				closedLoop: false,
				acousticPickup: true,
				feedbackImmune: false,
				proximityBoost80HzDb: proxBoost80Db,
				maxBleedInDb: Number(maxBleedInto.toFixed(1)),
				selfNoiseDbA: micSpec.selfNoiseDbA,
				maxSplDb: micSpec.maxSplDb,
				gbfDb: micGbfDb,
				sensitivityDbvPa: computeMicSensitivityDbvPa(micSpec),
				directivityQ: getMicDirectivityQ(micSpec),
				wallReflectionSharePct: micWallShare
			};
		});

		// Yamaha Sound Reinforcement Handbook / Don Davis PAG & NAG diagnostics
		var worstMic = scene.mics.find(function (m) { return m.stripId === fb.worstMicStripId; }) || scene.mics[3] || scene.mics[0];
		var worstSpk = scene.speakers.find(function (sp) { return sp.id === fb.worstSpeakerId; }) || scene.speakers[4] || scene.speakers[0];
		var fohPos = (scene.listeners && scene.listeners.foh) || { x: 0, y: 1.65, z: Math.max(1, scene.room.l * 0.25) };
		var d0 = Math.max(0.03, (worstMic && worstMic.sourceDistM) || 0.15);
		var d1 = (worstSpk && worstMic) ? Math.max(0.25, dist3(worstSpk.pos, worstMic.pos)) : 1.8;
		var d2 = worstSpk ? Math.max(0.5, dist3(worstSpk.pos, fohPos)) : 8.0;
		var worstSrcPos = worstMic ? getSourcePosFromMic(worstMic, strips[worstMic.stripId]) : { x: 0, y: 1.6, z: -4.0 };
		var ds = Math.max(0.5, dist3(worstSrcPos, fohPos));
		var eadM = 1.2;
		var nom = Math.max(1, fb.nom || 1);
		var fsm = 6;
		var pagDb = Number((20 * Math.log10((d1 * ds) / Math.max(1e-4, d0 * d2)) - 10 * Math.log10(nom) - fsm).toFixed(1));
		var nagDb = Number((20 * Math.log10(ds / eadM)).toFixed(1));
		var pagMinusNagDb = Number((pagDb - nagDb).toFixed(1));

		var loopGain = Number(clamp(fb.worstLoopGain, 0.02, 1.45).toFixed(3));
		var gbfDb = fb.gbfDb;
		var ringAlert = fb.worstLoopDb >= -0.45 || loopGain >= 0.95;

		var warnings = [];
		if (ringAlert) warnings.push("Feedback risk near " + fb.worstFeedbackHz + " Hz on CH " + (fb.worstMicStripId + 1) + " / " + fb.worstSpeakerId + " (" + gbfDb + " dB GBF)");
		if (delayErrMs > 8) warnings.push("Delay tower misalignment: " + delayErrMs + " ms (ideal " + idealDelayMs + " ms)");
		if (!roomInfo.isOutdoor && roomInfo.rt60Mid > 2.2) warnings.push("High reverberation time (RT60 " + roomInfo.rt60Mid + " s): reduced intelligibility (STI ~" + stiApprox + ")");
		if (fohSpl > 105) warnings.push("High FOH SPL warning: " + fohSpl + " dB SPL");

		return {
			// Legacy fields (strictly backward-compatible)
			rt60: Number(roomInfo.rt60Mid.toFixed(2)),
			fohSpl: fohSpl,
			wedgeSpl: wedgeSpl,
			idealDelayMs: idealDelayMs,
			delayErrMs: delayErrMs,
			loopGain: loopGain,
			gbfDb: gbfDb,
			ringAlert: ringAlert,
			// V2 physics superset
			rt60Bands: roomInfo.rt60,
			rt60Sabine: roomInfo.rt60Sabine,
			rt60Eyring: roomInfo.rt60Eyring,
			rt60Fitzroy: roomInfo.rt60Fitzroy,
			schroederHz: roomInfo.schroederHz,
			criticalDistM: roomInfo.criticalDistM,
			speedOfSound: roomInfo.speedOfSound,
			airAbsDbPerM: roomInfo.airAbsDbPerM,
			modes: roomInfo.modes,
			bleedMatrix: bleed.db,
			bleedDelayMs: bleed.delayMs,
			feedbackMatrix: fb,
			worstFeedbackHz: fb.worstFeedbackHz,
			worstMicStripId: fb.worstMicStripId,
			worstSpeakerId: fb.worstSpeakerId,
			nom: nom,
			wallReflectionSharePct: fb.wallReflectionSharePct,
			pagDb: pagDb,
			nagDb: nagDb,
			pagMinusNagDb: pagMinusNagDb,
			eadM: eadM,
			topModes: fb.topModes,
			perMic: perMic,
			perListener: {
				foh: fohRes,
				wedge: wedgeRes,
				balcony: balconyRes
			},
			stiApprox: stiApprox,
			warnings: warnings,
			scene: scene,
			roomInfo: roomInfo
		};
	}

	A.isSendPre = isSendPre;
	A.isSendAssigned = isSendAssigned;
	A.getMicDirectivityQ = getMicDirectivityQ;
	A.computeMicSensitivityOffsetDb = computeMicSensitivityOffsetDb;
	A.computeMicSensitivityDbvPa = computeMicSensitivityDbvPa;
	A.computeStripPreampLoopDb = computeStripPreampLoopDb;
	A.computeFirstOrderWallReflections = computeFirstOrderWallReflections;
	A.computeRoomModalBoostDb = computeRoomModalBoostDb;
	A.computeEffectiveBusSendDb = computeEffectiveBusSendDb;
	A.computeEffectiveBusDriveDb = computeEffectiveBusDriveDb;
	A.createDefaultAcousticScene = createDefaultAcousticScene;
	A.computeBleedMatrix = computeBleedMatrix;
	A.computeFeedbackMatrix = computeFeedbackMatrix;
	A.computeSplFieldGrid = computeSplFieldGrid;
	A.computeAcousticsV2 = computeAcousticsV2;
})(SF.acoustics);
