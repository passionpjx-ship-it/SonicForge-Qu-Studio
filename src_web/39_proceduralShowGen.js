// src_web/39_proceduralShowGen.js — SonicForge Qu Studio v2.9 Procedural Show & Scenario Generator
// Flat-concatenated script (NO import/export). Registers SF.procedural and mirrors API onto SF.show.
var SF = globalThis.SF = globalThis.SF || {};

(function initProceduralShowGen(ns) {
	"use strict";

	var MAX_PROCEDURAL_SCENARIOS = 40;
	var MAX_STORED_PROCEDURAL_TEMPLATES = 8;

	var CATEGORY_COLORS = {
		vox: "#F59E0B",
		drums: "#22A7F0",
		bass: "#8B5CF6",
		inst: "#10B981",
		fx: "#94A3B8",
		none: "#64748B"
	};

	var RING_FREQS_HZ = [800, 1250, 2000, 2500, 3150, 4000];
	var MUD_FREQS_HZ = [160, 180, 200, 220, 250];
	var HARSH_FREQS_HZ = [3000, 3150, 3500, 4000, 4500, 5000];

	var VALID_BUS_KEYS = [
		"LR", "M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10",
		"FX1", "FX2", "FX3", "FX4", "GRP1", "GRP2", "MTX1", "MTX2"
	];
	var VALID_BUS_SET = {};
	for (var vbi = 0; vbi < VALID_BUS_KEYS.length; vbi++) VALID_BUS_SET[VALID_BUS_KEYS[vbi]] = true;

	var MONITOR_CANDIDATES = ["M1", "M2", "M3"];
	var PREPOST_MONITOR_CANDIDATES = ["M1", "M2"];

	var FALLBACK_ROOM_DIMS = {
		club: { l: 18, w: 12, h: 5.5, audiencePct: 45, audienceType: "standing", tempC: 21, humidityPct: 45, capacity: 350, openAir: false },
		ballroom: { l: 32, w: 22, h: 8.5, audiencePct: 40, audienceType: "seated", tempC: 21, humidityPct: 45, capacity: 900, openAir: false },
		theater: { l: 26, w: 18, h: 11, audiencePct: 60, audienceType: "seated", tempC: 20, humidityPct: 45, capacity: 750, openAir: false },
		cathedral: { l: 48, w: 20, h: 22, audiencePct: 25, audienceType: "seated", tempC: 17, humidityPct: 52, capacity: 1200, openAir: false },
		arena: { l: 80, w: 55, h: 26, audiencePct: 55, audienceType: "standing", tempC: 20, humidityPct: 48, capacity: 12000, openAir: false },
		studio_live: { l: 11, w: 8, h: 4.2, audiencePct: 0, audienceType: "standing", tempC: 21, humidityPct: 45, capacity: 25, openAir: false },
		rehearsal_box: { l: 7, w: 5.5, h: 3.0, audiencePct: 0, audienceType: "standing", tempC: 22, humidityPct: 45, capacity: 12, openAir: false },
		outdoor_festival: { l: 60, w: 45, h: 35, audiencePct: 50, audienceType: "standing", tempC: 22, humidityPct: 50, capacity: 8000, openAir: true }
	};

	var CONDENSER_MIC_RE = /^(shure_|c414_|u87_|km184|pzm_boundary)/;

	// ---------------- Procedural Archetypes ----------------
	var PROCEDURAL_ARCHETYPES = {
		corporate_summit: {
			id: "corporate_summit",
			label: "Corporate Summit",
			category: "corporate",
			genre: "Acoustic / Vocal",
			description: "Executive keynote, multi-mic panel with mix-minus, Shure lavaliers, PTT podium goosenecks, Q&A handheld, and overflow delay.",
			rooms: ["ballroom", "theater"],
			fohSpeakers: ["qsc_kla12", "qsc_k12_2"],
			subSpeaker: "qsc_ks118",
			wedgeSpeaker: "jbl_prx912_wedge",
			audiencePctRange: [65, 90],
			titlePrefixes: ["Annual", "Global", "Executive", "Leadership", "Innovation", "Civic", "Summit", "Vertex"],
			titleNouns: ["Keynote & Panel", "Town Hall", "Partner Forum", "Policy Symposium", "Product Launch", "Founders Summit"],
			cueTitles: [
				"Opening Remarks & MC Intro",
				"Keynote Address",
				"Executive Panel Roundtable",
				"Live Audience Q&A",
				"Awards & Closing Sting"
			],
			lavMics: ["shure_mx150", "shure_mx153", "shure_wl184", "shure_wl185", "shure_tl47"],
			podiumMics: ["shure_mx412d", "shure_mx418d"],
			handheldMics: ["sm58"],
			outputs: [
				{ bus: "LR", label: "Main PA", fader: -2, mute: false },
				{ bus: "M1", label: "Stage Wedge", fader: -6, mute: false },
				{ bus: "M2", label: "Greenroom Feed", fader: -4, mute: false },
				{ bus: "M3", label: "Podium Mon", fader: -8, mute: false },
				{ bus: "M4", label: "Panel Mix-Minus", fader: -4, mute: false },
				{ bus: "FX1", label: "Subtle Plate", fader: -14, mute: false },
				{ bus: "GRP1", label: "Vox Group", fader: 0, mute: false },
				{ bus: "GRP2", label: "Playback Grp", fader: 0, mute: false },
				{ bus: "MTX1", label: "Overflow / Delay", fader: -4, mute: false, delayEnabled: true, delayMs: 42 },
				{ bus: "MTX2", label: "Stream / Rec", fader: 0, mute: false }
			]
		},
		club_band_night: {
			id: "club_band_night",
			label: "Club Band Night",
			category: "music",
			genre: "Rock / Full Band",
			description: "Full live band showcase with tight drum kit, bass, electric/acoustic guitars, keys, 2–4 vocal mics, pre-fader wedges, and FX throws.",
			rooms: ["club", "theater"],
			fohSpeakers: ["jbl_srx815p", "qsc_k12_2"],
			subSpeaker: "jbl_srx828sp",
			wedgeSpeaker: "jbl_prx912_wedge",
			audiencePctRange: [60, 95],
			titlePrefixes: ["Midnight", "Neon", "Velvet", "Electric", "Copper", "Downtown", "Analog", "Basement"],
			titleNouns: ["Band Night", "Live Showcase", "Record Release", "Late Set", "Rock Bill", "Friday Session"],
			cueTitles: [
				"Opener Song — Tight Groove",
				"Lead Vocal Feature",
				"Guitar Solo & Bridge Build",
				"Up-Tempo Peak Set",
				"Encore Finale"
			],
			voxMics: ["sm58", "beta58a", "audix_om7"],
			outputs: [
				{ bus: "LR", label: "Main Club PA", fader: 0, mute: false },
				{ bus: "M1", label: "Lead Wedge", fader: -4, mute: false },
				{ bus: "M2", label: "Drum Fill", fader: -4, mute: false },
				{ bus: "M3", label: "SL/SR Wedge", fader: -6, mute: false },
				{ bus: "FX1", label: "Vocal Plate", fader: -10, mute: false },
				{ bus: "FX2", label: "Delay Throw", fader: -14, mute: false },
				{ bus: "GRP1", label: "Drums Group", fader: 0, mute: false },
				{ bus: "GRP2", label: "Vox Group", fader: 0, mute: false },
				{ bus: "MTX1", label: "Front Fill / Delay", fader: -4, mute: false, delayEnabled: true, delayMs: 28 }
			]
		},
		festival_showcase: {
			id: "festival_showcase",
			label: "Festival Showcase",
			category: "music",
			genre: "Rock / Full Band",
			description: "High-channel outdoor/arena changeover bill with full rhythm section, brass, keys, multiple vocals, and time-aligned delay towers.",
			rooms: ["outdoor_festival", "arena"],
			fohSpeakers: ["jbl_vtx_a8"],
			subSpeaker: "jbl_srx828sp",
			wedgeSpeaker: "jbl_prx912_wedge",
			audiencePctRange: [70, 100],
			titlePrefixes: ["Sunset", "Harbor", "Horizon", "Solstice", "Mainstage", "Canyon", "Summer", "Metro"],
			titleNouns: ["Festival Slot", "Headliner Set", "Outdoor Showcase", "Mainstage Bill", "Twilight Show", "Live Broadcast"],
			cueTitles: [
				"Line-Check & Intro Stinger",
				"Opening Anthem",
				"Brass & Rhythm Feature",
				"Mid-Set Ballad / Dynamic Dip",
				"Mainstage Encore & Crowd Peak"
			],
			voxMics: ["beta58a", "audix_om7", "sm58"],
			outputs: [
				{ bus: "LR", label: "Main Line Array", fader: 0, mute: false },
				{ bus: "M1", label: "Stage Left Wedge", fader: -4, mute: false },
				{ bus: "M2", label: "Drum Sub/Wedge", fader: -2, mute: false },
				{ bus: "M3", label: "Stage Right Wedge", fader: -4, mute: false },
				{ bus: "FX1", label: "Festival Hall", fader: -10, mute: false },
				{ bus: "FX2", label: "Slap Delay", fader: -12, mute: false },
				{ bus: "GRP1", label: "Band Group", fader: 0, mute: false },
				{ bus: "GRP2", label: "Vox Group", fader: 0, mute: false },
				{ bus: "MTX1", label: "Delay Towers", fader: -2, mute: false, delayEnabled: true, delayMs: 65 },
				{ bus: "MTX2", label: "Broadcast Feed", fader: 0, mute: false }
			]
		},
		worship_broadcast: {
			id: "worship_broadcast",
			label: "Worship & Broadcast",
			category: "worship",
			genre: "Acoustic / Vocal",
			description: "Reverberant sanctuary service with Shure podium gooseneck, presenter lavaliers, choir, contemporary band, and isolated MTX2 broadcast room mic.",
			rooms: ["cathedral", "theater"],
			fohSpeakers: ["qsc_kla12"],
			subSpeaker: "qsc_ks118",
			wedgeSpeaker: "jbl_prx912_wedge",
			audiencePctRange: [55, 90],
			titlePrefixes: ["Sunday", "Grace", "Morning", "Sanctuary", "Evening", "Community", "Harbor", "Cedar"],
			titleNouns: ["Service & Stream", "Worship Gathering", "Choir & Sermon", "Broadcast Set", "Acoustic Service", "Candlelight Night"],
			cueTitles: [
				"Prelude & Call to Worship",
				"Full Band Worship Set",
				"Choir & Acoustic Reflection",
				"Message / Podium Address",
				"Benediction & Broadcast Outro"
			],
			lavMics: ["shure_mx150", "shure_mx153", "shure_wl185", "shure_tl48"],
			podiumMics: ["shure_mx418d"],
			outputs: [
				{ bus: "LR", label: "Sanctuary Mains", fader: -2, mute: false },
				{ bus: "M1", label: "Worship Mon 1", fader: -6, mute: false },
				{ bus: "M2", label: "Band Monitor", fader: -6, mute: false },
				{ bus: "M3", label: "Pulpit Mon", fader: -8, mute: false },
				{ bus: "FX1", label: "Cathedral Hall", fader: -14, mute: false },
				{ bus: "GRP1", label: "Vox / Choir Grp", fader: 0, mute: false },
				{ bus: "GRP2", label: "Band Grp", fader: 0, mute: false },
				{ bus: "MTX1", label: "Balcony Delay", fader: -4, mute: false, delayEnabled: true, delayMs: 52 },
				{ bus: "MTX2", label: "Broadcast Mix", fader: 0, mute: false }
			]
		},
		acoustic_theater: {
			id: "acoustic_theater",
			label: "Acoustic Theater",
			category: "music",
			genre: "Acoustic / Vocal",
			description: "Intimate theater or live studio recital featuring acoustic guitar, grand piano, upright bass, strings, and condenser/earset vocals.",
			rooms: ["theater", "studio_live"],
			fohSpeakers: ["qsc_k12_2", "jbl_eon712"],
			subSpeaker: "qsc_ks118",
			wedgeSpeaker: "jbl_prx912_wedge",
			audiencePctRange: [60, 95],
			titlePrefixes: ["Chamber", "Timber", "Candlelight", "Starlight", "Matinee", "Lyric", "Winter", "Autumn"],
			titleNouns: ["Acoustic Recital", "Storytellers Live", "Unplugged Evening", "Strings & Voice", "Concert Session", "Salon Performance"],
			cueTitles: [
				"Opening Instrumental Overture",
				"Solo Voice & Piano",
				"String Quartet & Acoustic Guitar",
				"Intimate Storytelling Moment",
				"Full Ensemble Finale"
			],
			voxMics: ["shure_mx153", "u87_cardioid", "shure_tl47", "sm58"],
			outputs: [
				{ bus: "LR", label: "Main Theater PA", fader: -2, mute: false },
				{ bus: "M1", label: "Soloist Wedge", fader: -8, mute: false },
				{ bus: "M2", label: "Ensemble Wedge", fader: -8, mute: false },
				{ bus: "FX1", label: "Concert Hall", fader: -12, mute: false },
				{ bus: "GRP1", label: "Strings / Keys", fader: 0, mute: false },
				{ bus: "MTX1", label: "Balcony Fill Delay", fader: -6, mute: false, delayEnabled: true, delayMs: 36 },
				{ bus: "MTX2", label: "Archival Rec", fader: 0, mute: false }
			]
		}
	};
	var ARCHETYPE_ORDER = ["corporate_summit", "club_band_night", "festival_showcase", "worship_broadcast", "acoustic_theater"];

	// ---------------- Difficulties ----------------
	var PROCEDURAL_DIFFICULTIES = {
		rookie: {
			id: "rookie",
			label: "Rookie",
			description: "6–10 channels, 1–2 scenarios, 90s soundcheck, forgiving GBF and peak targets.",
			channelRange: [6, 10],
			scenarioRange: [1, 2],
			soundcheckSec: 90,
			minGbfDb: 4,
			highNomGbfDb: 3,
			maxPeakDb: -0.3,
			maxClipCount: 1,
			maxFeedbackEvents: 1,
			faderTolDb: 8,
			nomWarnCount: 6,
			scenarioPoints: 10
		},
		pro: {
			id: "pro",
			label: "Pro",
			description: "10–16 channels, 2–3 scenarios, 75s soundcheck, realistic touring targets.",
			channelRange: [10, 16],
			scenarioRange: [2, 3],
			soundcheckSec: 75,
			minGbfDb: 6,
			highNomGbfDb: 4,
			maxPeakDb: -0.5,
			maxClipCount: 0,
			maxFeedbackEvents: 0,
			faderTolDb: 6,
			nomWarnCount: 4,
			scenarioPoints: 15
		},
		chaos: {
			id: "chaos",
			label: "Chaos",
			description: "14–20 channels, 3–5 scenarios, 60s soundcheck, tight GBF/NOM/peak targets.",
			channelRange: [14, 20],
			scenarioRange: [3, 5],
			soundcheckSec: 60,
			minGbfDb: 8,
			highNomGbfDb: 6,
			maxPeakDb: -1.0,
			maxClipCount: 0,
			maxFeedbackEvents: 0,
			faderTolDb: 4,
			nomWarnCount: 3,
			scenarioPoints: 20
		}
	};

	// ---------------- Fault Type Metadata ----------------
	var PROCEDURAL_FAULT_TYPES = {
		proc_feedback_ring: {
			id: "proc_feedback_ring",
			title: "Monitor Feedback Ring",
			category: "feedback",
			description: "Hot pre-fader monitor send and PEQ boost triggering ringing feedback."
		},
		proc_preamp_overload: {
			id: "proc_preamp_overload",
			title: "Preamp Gain Overload",
			category: "gainStaging",
			description: "Over-driven preamp gain (48–56 dB) causing input clipping."
		},
		proc_mud_or_harsh_eq: {
			id: "proc_mud_or_harsh_eq",
			title: "Muddy / Harsh Channel EQ",
			category: "eqHygiene",
			description: "HPF bypassed with low-mid mud boost (160–250 Hz) or harsh presence spike (3–5 kHz)."
		},
		proc_delay_drift: {
			id: "proc_delay_drift",
			title: "MTX1 Delay Tower Drift",
			category: "timing",
			description: "Delay matrix bypassed or shifted >= 20 ms off ideal acoustic alignment."
		},
		proc_hot_mic_leak: {
			id: "proc_hot_mic_leak",
			title: "Hot Unmuted Mic Leak",
			category: "routing",
			description: "Unused vocal, lavalier, or podium mic left open at -6..0 dB."
		},
		proc_phantom_missing: {
			id: "proc_phantom_missing",
			title: "Missing +48V Phantom Power",
			category: "gainStaging",
			description: "Condenser, lavalier, or podium mic lost +48V phantom power."
		},
		proc_monitor_post_fader: {
			id: "proc_monitor_post_fader",
			title: "Monitor Send Flipped Post-Fader",
			category: "routing",
			description: "Active stage monitor send switched from PRE-fader to POST-fader."
		},
		proc_lr_unassigned: {
			id: "proc_lr_unassigned",
			title: "Lead Mic Unassigned from Main LR",
			category: "routing",
			description: "Lead vocal or keynote presenter dropped out of the Main LR assignment."
		}
	};
	var FAULT_TYPE_ORDER = [
		"proc_feedback_ring",
		"proc_preamp_overload",
		"proc_mud_or_harsh_eq",
		"proc_delay_drift",
		"proc_hot_mic_leak",
		"proc_phantom_missing",
		"proc_monitor_post_fader",
		"proc_lr_unassigned"
	];

	var _proceduralScenarioOrder = [];
	var _dynamicSeq = 0;

	// ---------------- Helpers & Deterministic PRNG ----------------
	function isFiniteNum(v) {
		return typeof v === "number" && Number.isFinite(v);
	}

	function clamp(v, lo, hi) {
		return Math.max(lo, Math.min(hi, v));
	}

	function round1(v) {
		return Math.round((Number(v) || 0) * 10) / 10;
	}

	function deepClone(val) {
		if (val == null || typeof val !== "object") return val;
		try {
			return JSON.parse(JSON.stringify(val));
		} catch (e) {
			return val;
		}
	}

	function randomSeed() {
		var num = 100000;
		try {
			if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
				var buf = new Uint32Array(1);
				globalThis.crypto.getRandomValues(buf);
				num = 100000 + (buf[0] % 900000);
			} else {
				num = 100000 + Math.floor(Math.random() * 900000);
			}
		} catch (e) {
			num = 100000 + Math.floor(Math.random() * 900000);
		}
		return String(num);
	}

	function normalizeSeed(seed) {
		if (seed === undefined || seed === null) return randomSeed();
		var s = String(seed).trim();
		return s.length > 0 ? s : randomSeed();
	}

	function hashSeed(seedStr) {
		var s = String(seedStr == null ? "" : seedStr);
		var h = 2166136261 >>> 0;
		for (var i = 0; i < s.length; i++) {
			h ^= s.charCodeAt(i);
			h = Math.imul(h, 16777619) >>> 0;
		}
		// xmur3 final avalanche
		h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
		h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
		h = (h ^ (h >>> 16)) >>> 0;
		return h === 0 ? 0x9e3779b9 : h;
	}

	function mulberry32(u32) {
		var a = (u32 >>> 0) || 1;
		return function () {
			a = (a + 0x6d2b79f5) >>> 0;
			var t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	function createRng(seedStr) {
		var fn = mulberry32(hashSeed(seedStr));
		return {
			next: fn,
			int: function (lo, hi) {
				var a = Math.ceil(Math.min(lo, hi));
				var b = Math.floor(Math.max(lo, hi));
				if (a >= b) return a;
				return a + Math.floor(fn() * (b - a + 1));
			},
			float: function (lo, hi) {
				return lo + fn() * (hi - lo);
			},
			pick: function (arr) {
				if (!Array.isArray(arr) || arr.length === 0) return null;
				return arr[Math.floor(fn() * arr.length)];
			},
			chance: function (p) {
				return fn() < p;
			},
			shuffle: function (arr) {
				var out = Array.isArray(arr) ? arr.slice() : [];
				for (var i = out.length - 1; i > 0; i--) {
					var j = Math.floor(fn() * (i + 1));
					var tmp = out[i];
					out[i] = out[j];
					out[j] = tmp;
				}
				return out;
			}
		};
	}

	function slugifySeed(seedStr) {
		var s = String(seedStr || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
		if (s.length > 24) s = s.slice(0, 24);
		if (!s) s = hashSeed(seedStr).toString(16);
		return s;
	}

	function formatHzLabel(hz) {
		if (hz >= 1000) {
			var khz = hz / 1000;
			return (Math.round(khz * 100) / 100) + " kHz";
		}
		return hz + " Hz";
	}

	function applyControlSafe(ctx, ev) {
		if (ctx && typeof ctx.applyControl === "function") {
			ctx.applyControl(ev, "show");
			return true;
		}
		if (typeof ns.applyControl === "function") {
			ns.applyControl(ev, "show");
			return true;
		}
		return false;
	}

	function getRoomObj(roomPresetId) {
		var id = FALLBACK_ROOM_DIMS[roomPresetId] ? roomPresetId : "club";
		if (ns.acoustics && typeof ns.acoustics.getRoomPreset === "function") {
			var r = deepClone(ns.acoustics.getRoomPreset(id));
			if (r && r.preset) return r;
		}
		var fb = FALLBACK_ROOM_DIMS[id];
		return Object.assign({ id: id, preset: id, name: id }, deepClone(fb));
	}

	function getValidRoomPresetId(requested, arch, rng) {
		var presets = (ns.acoustics && ns.acoustics.ROOM_PRESETS) || FALLBACK_ROOM_DIMS;
		if (requested && typeof requested === "string" && presets[requested]) {
			return requested;
		}
		return rng.pick(arch.rooms) || "club";
	}

	function getValidMicId(micId, fallback) {
		var db = ns.acoustics && ns.acoustics.MICS;
		if (db) {
			if (micId && db[micId]) return micId;
			if (fallback && db[fallback]) return fallback;
			if (db.sm58) return "sm58";
		}
		return micId || fallback || "sm58";
	}

	function getValidSpeakerId(speakerId, fallback) {
		var db = ns.acoustics && ns.acoustics.SPEAKERS;
		if (db) {
			if (speakerId && db[speakerId]) return speakerId;
			if (fallback && db[fallback]) return fallback;
			if (db.qsc_k12_2) return "qsc_k12_2";
			if (db.point_12_2way) return "point_12_2way";
		}
		return speakerId || fallback || "qsc_k12_2";
	}

	function getFactorySourceSet() {
		var out = {};
		var list = (ns.sources && Array.isArray(ns.sources.FACTORY)) ? ns.sources.FACTORY : null;
		if (list) {
			for (var i = 0; i < list.length; i++) {
				var item = list[i];
				var id = typeof item === "string" ? item : (item && item.id);
				if (id) out[id] = true;
			}
		}
		return out;
	}

	function getValidSourceId(srcId, fallback) {
		var set = getFactorySourceSet();
		var keys = Object.keys(set);
		if (keys.length === 0) return srcId || fallback || "vox_baritone_spoken";
		if (srcId && set[srcId]) return srcId;
		if (fallback && set[fallback]) return fallback;
		return set.vox_baritone_spoken ? "vox_baritone_spoken" : keys[0];
	}

	function computeRoomDelayMs(room) {
		var l = (room && isFiniteNum(room.l)) ? room.l : 18;
		var tempC = (room && isFiniteNum(room.tempC)) ? room.tempC : 20;
		var cMs = (ns.acoustics && typeof ns.acoustics.speedOfSound === "function")
			? ns.acoustics.speedOfSound(tempC)
			: (331.3 + 0.606 * tempC);
		var distM = clamp(l * 0.48, 8, 28);
		return round1(clamp((distM / cMs) * 1000, 22, 82));
	}

	function computeStageGeometry(room, presetId) {
		var l = (room && isFiniteNum(room.l)) ? room.l : 18;
		var w = (room && isFiniteNum(room.w)) ? room.w : 12;
		var isSmallRoom = presetId === "studio_live" || presetId === "rehearsal_box" || l <= 12;
		var stageY = isSmallRoom ? 0.0 : 0.9;
		var stageZ = round1(-l * 0.5 + (isSmallRoom ? 2.4 : 3.2));
		var halfSpanX = round1(clamp(w * 0.32, 1.8, 5.5));
		return {
			l: l,
			w: w,
			isSmallRoom: isSmallRoom,
			stageY: stageY,
			stageZ: stageZ,
			halfSpanX: halfSpanX
		};
	}

	function isCondenserInput(inp) {
		if (!inp) return false;
		if (inp.closedLoop === true || inp.inputType === "line" || inp.inputType === "di" || inp.micId === "direct_line" || inp.micId === "di_box" || inp.micId === "playback_stereo") return false;
		if (inp.phantom === true) return true;
		var m = String(inp.micId || "");
		return CONDENSER_MIC_RE.test(m) && inp.cat !== "fx";
	}

	function isWalkinInput(inp) {
		if (!inp) return false;
		var n = String(inp.name || "").toLowerCase();
		return /walk.?in|break.?mus|bgm|changeover/.test(n);
	}

	function isRoomAmbienceInput(inp) {
		if (!inp) return false;
		var n = String(inp.name || "").toLowerCase();
		return inp.lrAssign === false && (/aud|amb|room|crowd/.test(n));
	}

	function pickChannelByPredicate(tpl, pred, fallbackCh, rng) {
		var inputs = (tpl && Array.isArray(tpl.inputs)) ? tpl.inputs : [];
		var matches = [];
		for (var i = 0; i < inputs.length; i++) {
			var inp = inputs[i];
			if (!inp || typeof inp.ch !== "number") continue;
			if (pred(inp)) matches.push(inp.ch);
		}
		if (matches.length > 0) {
			return rng ? rng.pick(matches) : matches[0];
		}
		if (inputs.length > 0 && typeof fallbackCh === "number") {
			for (var j = 0; j < inputs.length; j++) {
				if (inputs[j] && inputs[j].ch === fallbackCh) return fallbackCh;
			}
			return inputs[0].ch;
		}
		return typeof fallbackCh === "number" ? fallbackCh : 0;
	}

	function findInputMeta(tpl, ch) {
		var inputs = (tpl && Array.isArray(tpl.inputs)) ? tpl.inputs : [];
		for (var i = 0; i < inputs.length; i++) {
			if (inputs[i] && inputs[i].ch === ch) return inputs[i];
		}
		return null;
	}

	function getPresentMonitorBuses(tpl, candidates) {
		var outs = (tpl && Array.isArray(tpl.outputs)) ? tpl.outputs : [];
		var avail = {};
		for (var i = 0; i < outs.length; i++) {
			if (outs[i] && outs[i].bus) avail[outs[i].bus] = true;
		}
		var list = [];
		for (var ci = 0; ci < candidates.length; ci++) {
			if (avail[candidates[ci]]) list.push(candidates[ci]);
		}
		return list.length > 0 ? list : ["M1"];
	}

	function resolveIdealDelayMs(ctx, tpl, explicitIdeal) {
		if (isFiniteNum(explicitIdeal) && explicitIdeal > 15) return round1(explicitIdeal);
		if (ns.show && typeof ns.show.inspectRigAndSources === "function" && ctx) {
			try {
				var rig = ns.show.inspectRigAndSources(ctx);
				if (rig && rig.speakers && Array.isArray(rig.speakers.delayAndFills) && rig.speakers.delayAndFills.length > 0) {
					var cand = rig.speakers.delayAndFills[0].idealDelayMs;
					if (isFiniteNum(cand) && cand > 15) return round1(cand);
				}
			} catch (e) {}
		}
		if (tpl && Array.isArray(tpl.outputs)) {
			for (var i = 0; i < tpl.outputs.length; i++) {
				var outp = tpl.outputs[i];
				if (outp && outp.bus === "MTX1" && isFiniteNum(outp.delayMs) && outp.delayMs > 15) {
					return round1(outp.delayMs);
				}
			}
		}
		if (tpl && tpl.room) return Math.max(24, computeRoomDelayMs(tpl.room));
		return 42;
	}

	// ---------------- Scenario Hydration & Registry Management ----------------
	function hydrateScenarioSpec(spec) {
		if (!spec || typeof spec !== "object" || !spec.faultType) {
			throw new Error("Invalid procedural scenario spec");
		}
		var faultType = String(spec.faultType);
		if (!PROCEDURAL_FAULT_TYPES[faultType]) {
			throw new Error("Unknown procedural faultType: " + faultType);
		}
		var params = deepClone(spec.params || {});
		var id = String(spec.id || ("proc_" + faultType.replace(/^proc_/, "") + "_" + slugifySeed(spec.seed || "1")));
		var points = isFiniteNum(spec.points) ? spec.points : 15;
		var meta = PROCEDURAL_FAULT_TYPES[faultType];

		var def = {
			id: id,
			title: String(spec.title || meta.title),
			description: String(spec.description || meta.description),
			category: String(spec.category || meta.category),
			points: points,
			procedural: true,
			faultType: faultType,
			seed: String(spec.seed || ""),
			params: params
		};

		if (faultType === "proc_feedback_ring") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && !isRoomAmbienceInput(inp); }, 0));
				var bus = (typeof o.bus === "string" && VALID_BUS_SET[o.bus]) ? o.bus : (VALID_BUS_SET[params.bus] ? params.bus : getPresentMonitorBuses(tpl, MONITOR_CANDIDATES)[0]);
				var targetHz = isFiniteNum(o.targetHz) ? o.targetHz : (isFiniteNum(params.targetHz) ? params.targetHz : 2500);
				var boostDb = isFiniteNum(params.boostDb) ? clamp(params.boostDb, 5, 12) : 8;
				var q = isFiniteNum(params.q) ? clamp(params.q, 2.5, 8) : 4.0;
				var sendDb = isFiniteNum(params.sendDb) ? clamp(params.sendDb, 0, 6) : 2;
				applyControlSafe(ctx, { control: "mute", ch: ch, mute: false });
				applyControlSafe(ctx, { control: "mix_assign", ch: ch, bus: bus, value: true });
				applyControlSafe(ctx, { control: "mix_pre_post", ch: ch, bus: bus, pre: true });
				applyControlSafe(ctx, { control: "send", ch: ch, bus: bus, db: sendDb });
				applyControlSafe(ctx, { control: "peq_in", ch: ch, enabled: true });
				applyControlSafe(ctx, { control: "peq_freq", ch: ch, band: 2, freq: targetHz });
				applyControlSafe(ctx, { control: "peq_gain", ch: ch, band: 2, gain: boostDb });
				applyControlSafe(ctx, { control: "peq_q", ch: ch, band: 2, q: q });
				return { ch: ch, bus: bus, targetHz: targetHz, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 0);
				var bus = (entry && typeof entry.bus === "string") ? entry.bus : (params.bus || "M1");
				var targetHz = (entry && isFiniteNum(entry.targetHz)) ? entry.targetHz : (params.targetHz || 2500);
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				var metrics = (ctx && ctx.metrics) ? ctx.metrics : null;
				if (metrics && metrics.ringAlert === true) {
					return { resolved: false, detail: "Feedback ringAlert still active on " + bus + " (" + formatHzLabel(targetHz) + ")" };
				}
				if (metrics && isFiniteNum(metrics.gbfDb) && metrics.gbfDb < 3) {
					return { resolved: false, detail: "GBF margin " + round1(metrics.gbfDb) + " dB (< 3 dB)" };
				}
				if (!strip) {
					return { resolved: Boolean(metrics && !metrics.ringAlert), detail: "Ring cleared" };
				}
				var sendDb = (strip.sends && isFiniteNum(strip.sends[bus])) ? strip.sends[bus] : -60;
				var assigned = !(strip.mixAssigns && strip.mixAssigns[bus] === false);
				var band2 = (Array.isArray(strip.peqBands) && strip.peqBands[2]) ? strip.peqBands[2] : null;
				var peqNotched = !strip.peqEnabled || (Boolean(band2) && isFiniteNum(band2.gain) && band2.gain <= 0);
				var sendCut = !assigned || sendDb <= -4;
				var muted = strip.mute === true;
				var fixed = muted || sendCut || peqNotched;
				return {
					resolved: fixed,
					detail: fixed ? (bus + " ring tamed at " + formatHzLabel(targetHz)) : (bus + " send hot / " + formatHzLabel(targetHz) + " boost still active")
				};
			};
		} else if (faultType === "proc_preamp_overload") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat !== "fx" && !isWalkinInput(inp); }, 0));
				var gainDb = isFiniteNum(o.gainDb) ? o.gainDb : (isFiniteNum(params.gainDb) ? clamp(Math.round(params.gainDb), 48, 56) : 52);
				applyControlSafe(ctx, { control: "preamp_gain", ch: ch, gainDb: gainDb });
				return { ch: ch, gainDb: gainDb, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 0);
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = isFiniteNum(strip.gain) && strip.gain <= 36;
				return {
					resolved: ok,
					detail: ok ? ("Preamp trimmed to " + round1(strip.gain) + " dB") : ("Preamp still overloaded at " + round1(strip.gain) + " dB")
				};
			};
		} else if (faultType === "proc_mud_or_harsh_eq") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var mode = (o.mode === "mud" || o.mode === "harsh") ? o.mode : (params.mode === "harsh" ? "harsh" : "mud");
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && !isRoomAmbienceInput(inp); }, 0));
				var band = mode === "mud" ? 1 : 2;
				var freqHz = isFiniteNum(o.freqHz) ? o.freqHz : (isFiniteNum(params.freqHz) ? params.freqHz : (mode === "mud" ? 200 : 3500));
				var boostDb = isFiniteNum(params.boostDb) ? clamp(params.boostDb, 5, 8) : 6;
				var q = isFiniteNum(params.q) ? params.q : (mode === "mud" ? 1.8 : 2.6);
				if (mode === "mud") {
					applyControlSafe(ctx, { control: "hpf_in", ch: ch, value: false });
				}
				applyControlSafe(ctx, { control: "peq_in", ch: ch, enabled: true });
				applyControlSafe(ctx, { control: "peq_freq", ch: ch, band: band, freq: freqHz });
				applyControlSafe(ctx, { control: "peq_gain", ch: ch, band: band, gain: boostDb });
				applyControlSafe(ctx, { control: "peq_q", ch: ch, band: band, q: q });
				return { ch: ch, mode: mode, band: band, freqHz: freqHz, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 0);
				var mode = (entry && (entry.mode === "mud" || entry.mode === "harsh")) ? entry.mode : (params.mode === "harsh" ? "harsh" : "mud");
				var band = (entry && typeof entry.band === "number") ? entry.band : (mode === "mud" ? 1 : 2);
				var freqHz = (entry && isFiniteNum(entry.freqHz)) ? entry.freqHz : (params.freqHz || (mode === "mud" ? 200 : 3500));
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var peqBypassed = strip.peqEnabled === false;
				var bandObj = (Array.isArray(strip.peqBands) && strip.peqBands[band]) ? strip.peqBands[band] : null;
				var bandCut = Boolean(bandObj && isFiniteNum(bandObj.gain) && bandObj.gain <= 0);
				var hpfOk = mode === "mud" && Boolean(strip.hpf) && (!isFiniteNum(strip.hpfHz) || strip.hpfHz >= 90);
				var ok = peqBypassed || bandCut || hpfOk;
				var label = mode === "mud" ? "Mud" : "Harshness";
				return {
					resolved: ok,
					detail: ok ? (hpfOk ? ("HPF engaged @ " + strip.hpfHz + " Hz") : (peqBypassed ? "PEQ bypassed" : (formatHzLabel(freqHz) + " cut applied"))) : (label + " boost at " + formatHzLabel(freqHz) + " still active")
				};
			};
		} else if (faultType === "proc_delay_drift") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var idealDelayMs = resolveIdealDelayMs(ctx, tpl, isFiniteNum(o.idealDelayMs) ? o.idealDelayMs : params.idealDelayMs);
				var driftedMs = isFiniteNum(o.driftedMs) ? o.driftedMs : (isFiniteNum(params.driftedMs) ? params.driftedMs : 0);
				if (Math.abs(driftedMs - idealDelayMs) < 20) driftedMs = 0;
				if (Math.abs(driftedMs - idealDelayMs) < 20) driftedMs = round1(idealDelayMs + 24);
				applyControlSafe(ctx, { control: "delay_in", bus: "MTX1", enabled: false });
				applyControlSafe(ctx, { control: "delay_time", bus: "MTX1", delayMs: driftedMs });
				return { bus: "MTX1", idealDelayMs: round1(idealDelayMs), driftedMs: round1(driftedMs), faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ideal = (entry && isFiniteNum(entry.idealDelayMs)) ? entry.idealDelayMs : (isFiniteNum(params.idealDelayMs) ? params.idealDelayMs : 42);
				var bm = (ctx && ctx.snapshot && ctx.snapshot.busMasters) ? ctx.snapshot.busMasters.MTX1 : null;
				if (!bm) return { resolved: false, detail: "MTX1 bus master missing" };
				var curDelay = isFiniteNum(bm.delayMs) ? bm.delayMs : 0;
				var diff = Math.abs(curDelay - ideal);
				var ok = bm.delayEnabled !== false && diff <= 8;
				return {
					resolved: ok,
					detail: ok ? ("MTX1 aligned to " + round1(curDelay) + " ms (ideal " + round1(ideal) + " ms)") : ("MTX1 delay " + (bm.delayEnabled === false ? "bypassed" : (round1(curDelay) + " ms")) + " (ideal " + round1(ideal) + " ms)")
				};
			};
		} else if (faultType === "proc_hot_mic_leak") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && inp.ch > 0 && !isRoomAmbienceInput(inp); }, 1));
				var faderDb = isFiniteNum(o.faderDb) ? clamp(o.faderDb, -6, 0) : (isFiniteNum(params.faderDb) ? clamp(params.faderDb, -6, 0) : -3);
				applyControlSafe(ctx, { control: "mute", ch: ch, mute: false });
				applyControlSafe(ctx, { control: "fader", ch: ch, db: faderDb });
				return { ch: ch, faderDb: faderDb, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 1);
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = strip.mute === true || (isFiniteNum(strip.fader) && strip.fader <= -55);
				return {
					resolved: ok,
					detail: ok ? ("Ch " + (ch + 1) + " safely muted/pulled down") : ("Ch " + (ch + 1) + " still open at " + round1(strip.fader) + " dB")
				};
			};
		} else if (faultType === "proc_phantom_missing") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, isCondenserInput, 0));
				applyControlSafe(ctx, { control: "phantom", ch: ch, value: false });
				return { ch: ch, micId: params.micId || null, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 0);
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = strip.phantom === true;
				return {
					resolved: ok,
					detail: ok ? ("+48V phantom restored on Ch " + (ch + 1)) : ("+48V phantom still OFF on Ch " + (ch + 1))
				};
			};
		} else if (faultType === "proc_monitor_post_fader") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, function (inp) { return (inp.cat === "vox" || inp.cat === "inst") && !isRoomAmbienceInput(inp) && !isWalkinInput(inp); }, 0));
				var bus = (typeof o.bus === "string" && VALID_BUS_SET[o.bus]) ? o.bus : (VALID_BUS_SET[params.bus] ? params.bus : getPresentMonitorBuses(tpl, PREPOST_MONITOR_CANDIDATES)[0]);
				applyControlSafe(ctx, { control: "mix_assign", ch: ch, bus: bus, value: true });
				applyControlSafe(ctx, { control: "mix_pre_post", ch: ch, bus: bus, pre: false });
				return { ch: ch, bus: bus, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 0);
				var bus = (entry && typeof entry.bus === "string") ? entry.bus : (params.bus || "M1");
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = Boolean(strip.mixPrePost && strip.mixPrePost[bus] === true);
				return {
					resolved: ok,
					detail: ok ? ("Ch " + (ch + 1) + " " + bus + " send restored to PRE-fader") : ("Ch " + (ch + 1) + " " + bus + " send is still POST-fader")
				};
			};
		} else if (faultType === "proc_lr_unassigned") {
			def.trigger = function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = typeof o.ch === "number" ? o.ch : (typeof params.ch === "number" ? params.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && inp.lrAssign !== false && !isRoomAmbienceInput(inp); }, 0));
				applyControlSafe(ctx, { control: "lr_assign", ch: ch, value: false });
				return { ch: ch, faultType: faultType };
			};
			def.check = function (ctx, tpl, entry) {
				var ch = (entry && typeof entry.ch === "number") ? entry.ch : (typeof params.ch === "number" ? params.ch : 0);
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = strip.lrAssign === true;
				return {
					resolved: ok,
					detail: ok ? ("Ch " + (ch + 1) + " reassigned to Main LR") : ("Ch " + (ch + 1) + " still unassigned from Main LR")
				};
			};
		}

		return def;
	}

	function collectProtectedScenarioIds(extraProtected) {
		var protectedSet = {};
		if (Array.isArray(extraProtected)) {
			for (var ei = 0; ei < extraProtected.length; ei++) {
				if (extraProtected[ei]) protectedSet[String(extraProtected[ei])] = true;
			}
		}
		if (ns.show && typeof ns.show.getRunner === "function") {
			try {
				var rState = ns.show.getRunner().getState();
				if (rState && rState.template) {
					var tpl = rState.template;
					if (Array.isArray(tpl.proceduralScenarios)) {
						for (var pi = 0; pi < tpl.proceduralScenarios.length; pi++) {
							var ps = tpl.proceduralScenarios[pi];
							if (ps && ps.id) protectedSet[ps.id] = true;
						}
					}
					if (Array.isArray(tpl.cues)) {
						for (var ci = 0; ci < tpl.cues.length; ci++) {
							if (tpl.cues[ci] && tpl.cues[ci].scenarioId) {
								protectedSet[tpl.cues[ci].scenarioId] = true;
							}
						}
					}
				}
				if (rState && rState.scenarios && Array.isArray(rState.scenarios.active)) {
					for (var ai = 0; ai < rState.scenarios.active.length; ai++) {
						if (rState.scenarios.active[ai] && rState.scenarios.active[ai].id) {
							protectedSet[rState.scenarios.active[ai].id] = true;
						}
					}
				}
			} catch (e) {}
		}
		return protectedSet;
	}

	function pruneProceduralScenarios(protectedIds) {
		if (!ns.show || !ns.show.SCENARIOS) return 0;
		var scenarios = ns.show.SCENARIOS;
		var protectedSet = collectProtectedScenarioIds(protectedIds);

		// Rebuild tracked order so any externally-added procedural entries are accounted for
		var seen = {};
		var ordered = [];
		for (var i = 0; i < _proceduralScenarioOrder.length; i++) {
			var kid = _proceduralScenarioOrder[i];
			if (scenarios[kid] && scenarios[kid].procedural === true && !seen[kid]) {
				ordered.push(kid);
				seen[kid] = true;
			}
		}
		var allKeys = Object.keys(scenarios);
		for (var ak = 0; ak < allKeys.length; ak++) {
			var key = allKeys[ak];
			if (scenarios[key] && scenarios[key].procedural === true && !seen[key]) {
				ordered.push(key);
				seen[key] = true;
			}
		}

		var pruned = 0;
		var keep = [];
		var total = ordered.length;
		for (var oi = 0; oi < ordered.length; oi++) {
			var id = ordered[oi];
			if (total - pruned > MAX_PROCEDURAL_SCENARIOS && !protectedSet[id]) {
				delete scenarios[id];
				pruned++;
			} else {
				keep.push(id);
			}
		}
		_proceduralScenarioOrder = keep;
		return pruned;
	}

	function registerProceduralScenario(specOrDef, opts) {
		if (!ns.show || !ns.show.SCENARIOS) {
			throw new Error("SF.show.SCENARIOS is not available");
		}
		var def = (specOrDef && typeof specOrDef.trigger === "function" && typeof specOrDef.check === "function")
			? Object.assign(specOrDef, { procedural: true })
			: hydrateScenarioSpec(specOrDef);
		ns.show.SCENARIOS[def.id] = def;
		var existingIdx = _proceduralScenarioOrder.indexOf(def.id);
		if (existingIdx >= 0) _proceduralScenarioOrder.splice(existingIdx, 1);
		_proceduralScenarioOrder.push(def.id);
		var protectedIds = [def.id];
		if (opts && Array.isArray(opts.protectedIds)) {
			protectedIds = protectedIds.concat(opts.protectedIds);
		}
		pruneProceduralScenarios(protectedIds);
		return def;
	}

	function buildScenarioSpec(faultType, rng, opts) {
		var o = opts || {};
		var seedStr = String(o.seed || "100001");
		var tpl = o.template || null;
		var diffKey = (o.difficulty && PROCEDURAL_DIFFICULTIES[o.difficulty]) ? o.difficulty : "pro";
		var diff = PROCEDURAL_DIFFICULTIES[diffKey];
		var points = isFiniteNum(o.points) ? o.points : diff.scenarioPoints;
		var shortFault = faultType.replace(/^proc_/, "");
		var suffix = o.index !== undefined ? ("_" + (o.index + 1)) : "";
		var saltPart = o.uniqueSalt ? ("_" + slugifySeed(o.uniqueSalt)) : "";
		var id = "proc_" + shortFault + "_" + slugifySeed(seedStr) + suffix + saltPart;
		var params = {};
		var title = PROCEDURAL_FAULT_TYPES[faultType].title;
		var description = PROCEDURAL_FAULT_TYPES[faultType].description;
		var category = PROCEDURAL_FAULT_TYPES[faultType].category;

		if (faultType === "proc_feedback_ring") {
			var ringCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && !isRoomAmbienceInput(inp); }, 0, rng);
			var monBuses = getPresentMonitorBuses(tpl, MONITOR_CANDIDATES);
			var ringBus = (typeof o.bus === "string" && VALID_BUS_SET[o.bus]) ? o.bus : rng.pick(monBuses);
			var targetHz = rng.pick(RING_FREQS_HZ);
			var boostDb = rng.int(6, 9);
			var q = round1(rng.float(3.5, 5.0));
			var sendDb = rng.int(1, 4);
			var ringInp = findInputMeta(tpl, ringCh);
			var ringName = ringInp ? ringInp.name : ("Ch " + (ringCh + 1));
			params = { ch: ringCh, chName: ringName, bus: ringBus, targetHz: targetHz, boostDb: boostDb, q: q, sendDb: sendDb };
			title = ringBus + " Feedback Ring (" + formatHzLabel(targetHz) + ")";
			description = ringName + " (Ch " + (ringCh + 1) + ") is ringing at " + formatHzLabel(targetHz) + " on " + ringBus + ". Pull send <= -4 dB, unassign, mute, or notch PEQ band 2 <= 0 dB while keeping GBF >= 3 dB.";
		} else if (faultType === "proc_preamp_overload") {
			var gainCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat !== "fx" && !isWalkinInput(inp) && !isRoomAmbienceInput(inp); }, 0, rng);
			var gainDb = rng.int(48, 56);
			var gainInp = findInputMeta(tpl, gainCh);
			var gainName = gainInp ? gainInp.name : ("Ch " + (gainCh + 1));
			params = { ch: gainCh, chName: gainName, gainDb: gainDb };
			title = "Preamp Overload on " + gainName + " (" + gainDb + " dB)";
			description = gainName + " (Ch " + (gainCh + 1) + ") preamp jumped to " + gainDb + " dB. Trim preamp gain to <= 36 dB to restore headroom.";
		} else if (faultType === "proc_mud_or_harsh_eq") {
			var eqCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && !isRoomAmbienceInput(inp); }, 0, rng);
			var mode = rng.chance(0.5) ? "mud" : "harsh";
			var band = mode === "mud" ? 1 : 2;
			var freqHz = mode === "mud" ? rng.pick(MUD_FREQS_HZ) : rng.pick(HARSH_FREQS_HZ);
			var eqBoost = rng.int(5, 8);
			var eqQ = mode === "mud" ? round1(rng.float(1.6, 2.2)) : round1(rng.float(2.2, 3.2));
			var eqInp = findInputMeta(tpl, eqCh);
			var eqName = eqInp ? eqInp.name : ("Ch " + (eqCh + 1));
			params = { ch: eqCh, chName: eqName, mode: mode, band: band, freqHz: freqHz, boostDb: eqBoost, q: eqQ };
			if (mode === "mud") {
				title = eqName + " Chest Mud (" + formatHzLabel(freqHz) + " / HPF Off)";
				description = eqName + " (Ch " + (eqCh + 1) + ") lost HPF and gained +" + eqBoost + " dB at " + formatHzLabel(freqHz) + ". Engage HPF >= 90 Hz, cut band 1 <= 0 dB, or bypass PEQ.";
			} else {
				title = eqName + " Harshness Spike (" + formatHzLabel(freqHz) + ")";
				description = eqName + " (Ch " + (eqCh + 1) + ") has a +" + eqBoost + " dB harsh peak at " + formatHzLabel(freqHz) + ". Cut band 2 <= 0 dB or bypass PEQ.";
			}
		} else if (faultType === "proc_delay_drift") {
			var idealDelayMs = resolveIdealDelayMs(o.ctx, tpl, o.idealDelayMs);
			var driftedMs = rng.chance(0.6) ? 0 : round1(idealDelayMs + rng.int(22, 32));
			if (Math.abs(driftedMs - idealDelayMs) < 20) driftedMs = 0;
			if (Math.abs(driftedMs - idealDelayMs) < 20) driftedMs = round1(idealDelayMs + 24);
			params = { bus: "MTX1", idealDelayMs: round1(idealDelayMs), driftedMs: driftedMs };
			title = "MTX1 Delay Drift (Ideal " + round1(idealDelayMs) + " ms)";
			description = "MTX1 delay matrix dropped offline and drifted to " + driftedMs + " ms. Re-enable MTX1 delay and align within +/-8 ms of " + round1(idealDelayMs) + " ms.";
		} else if (faultType === "proc_hot_mic_leak") {
			var leakCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && inp.ch > 0 && !isRoomAmbienceInput(inp); }, 1, rng);
			var faderDb = rng.int(-6, 0);
			var leakInp = findInputMeta(tpl, leakCh);
			var leakName = leakInp ? leakInp.name : ("Ch " + (leakCh + 1));
			params = { ch: leakCh, chName: leakName, faderDb: faderDb };
			title = "Hot Mic Leak: " + leakName + " (" + faderDb + " dB)";
			description = leakName + " (Ch " + (leakCh + 1) + ") was left unmuted at " + faderDb + " dB. Mute the channel or pull fader <= -55 dB.";
		} else if (faultType === "proc_phantom_missing") {
			var phCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, isCondenserInput, 0, rng);
			var phInp = findInputMeta(tpl, phCh);
			var phName = phInp ? phInp.name : ("Ch " + (phCh + 1));
			var phMic = (phInp && phInp.micId) ? phInp.micId : "shure_mx150";
			params = { ch: phCh, chName: phName, micId: phMic };
			title = "+48V Phantom Missing on " + phName;
			description = "Condenser/lavalier channel " + phName + " (Ch " + (phCh + 1) + ") lost +48V phantom power. Re-engage +48V phantom on Ch " + (phCh + 1) + ".";
		} else if (faultType === "proc_monitor_post_fader") {
			var ppCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, function (inp) { return (inp.cat === "vox" || inp.cat === "inst") && !isRoomAmbienceInput(inp) && !isWalkinInput(inp); }, 0, rng);
			var ppBuses = getPresentMonitorBuses(tpl, PREPOST_MONITOR_CANDIDATES);
			var ppBus = (typeof o.bus === "string" && VALID_BUS_SET[o.bus]) ? o.bus : rng.pick(ppBuses);
			var ppInp = findInputMeta(tpl, ppCh);
			var ppName = ppInp ? ppInp.name : ("Ch " + (ppCh + 1));
			params = { ch: ppCh, chName: ppName, bus: ppBus };
			title = ppBus + " Send Flipped Post-Fader (" + ppName + ")";
			description = ppName + " (Ch " + (ppCh + 1) + ") monitor send to " + ppBus + " switched to POST-fader. Flip " + ppBus + " back to PRE-fader.";
		} else if (faultType === "proc_lr_unassigned") {
			var lrCh = typeof o.ch === "number" ? o.ch : pickChannelByPredicate(tpl, function (inp) { return inp.cat === "vox" && inp.lrAssign !== false && !isRoomAmbienceInput(inp); }, 0, rng);
			var lrInp = findInputMeta(tpl, lrCh);
			var lrName = lrInp ? lrInp.name : ("Ch " + (lrCh + 1));
			params = { ch: lrCh, chName: lrName };
			title = lrName + " Dropped from Main LR";
			description = "Lead channel " + lrName + " (Ch " + (lrCh + 1) + ") is unassigned from Main LR. Reassign Ch " + (lrCh + 1) + " to Main LR.";
		}

		return {
			id: id,
			faultType: faultType,
			seed: seedStr,
			title: title,
			description: description,
			category: category,
			points: points,
			params: params
		};
	}

	function generateProceduralScenario(opts) {
		var o = opts || {};
		var seedStr = normalizeSeed(o.seed);
		var rng = createRng("scen:" + seedStr + ":" + (o.index !== undefined ? o.index : 0) + ":" + (o.uniqueSalt || ""));
		var faultType = (o.faultType && PROCEDURAL_FAULT_TYPES[o.faultType]) ? o.faultType : null;
		if (!faultType) {
			var avoid = Array.isArray(o.avoidFaultTypes) ? o.avoidFaultTypes : [];
			var avoidSet = {};
			for (var ai = 0; ai < avoid.length; ai++) avoidSet[avoid[ai]] = true;
			var pool = FAULT_TYPE_ORDER.filter(function (ft) { return !avoidSet[ft]; });
			if (pool.length === 0) pool = FAULT_TYPE_ORDER;
			faultType = rng.pick(pool);
		}
		var spec = buildScenarioSpec(faultType, rng, {
			seed: seedStr,
			template: o.template || null,
			difficulty: o.difficulty || "pro",
			points: o.points,
			ctx: o.ctx || null,
			ch: o.ch,
			bus: o.bus,
			idealDelayMs: o.idealDelayMs,
			index: o.index,
			uniqueSalt: o.uniqueSalt
		});
		var scenario = hydrateScenarioSpec(spec);
		return { spec: spec, scenario: scenario };
	}

	function hydrateTemplateScenarios(tpl) {
		if (!tpl || !Array.isArray(tpl.proceduralScenarios)) return [];
		var hydrated = [];
		var protectedIds = [];
		for (var i = 0; i < tpl.proceduralScenarios.length; i++) {
			var spec = tpl.proceduralScenarios[i];
			if (spec && spec.id) protectedIds.push(spec.id);
		}
		for (var j = 0; j < tpl.proceduralScenarios.length; j++) {
			var sp = tpl.proceduralScenarios[j];
			if (!sp || !sp.faultType || !PROCEDURAL_FAULT_TYPES[sp.faultType]) continue;
			hydrated.push(registerProceduralScenario(sp, { protectedIds: protectedIds }));
		}
		return hydrated;
	}

	function hydrateStoredProceduralTemplates() {
		if (!ns.show || typeof ns.show.listTemplates !== "function") return 0;
		var count = 0;
		try {
			var list = ns.show.listTemplates();
			for (var i = 0; i < list.length; i++) {
				var tpl = list[i];
				if (!tpl) continue;
				if (tpl.procedural === true || Array.isArray(tpl.proceduralScenarios)) {
					count += hydrateTemplateScenarios(tpl).length;
				}
			}
		} catch (e) {}
		return count;
	}

	// ---------------- Input Channel Builders per Archetype ----------------
	function makeInput(ch, spec, stageGeo, idx, total) {
		var xFrac = total <= 1 ? 0 : ((idx / (total - 1)) * 2 - 1);
		var posX = round1(xFrac * stageGeo.halfSpanX);
		var posY = spec.cat === "vox" ? round1(stageGeo.stageY + 1.55) : (spec.cat === "drums" ? round1(stageGeo.stageY + 0.9) : round1(stageGeo.stageY + 1.1));
		var posZ = spec.stagePosZ !== undefined ? round1(spec.stagePosZ) : round1(stageGeo.stageZ + (spec.cat === "drums" ? -0.9 : (spec.cat === "vox" ? 0.5 : -0.1)));
		if (spec.isRoomAmb) {
			posX = round1(clamp(-stageGeo.w * 0.25, -4.5, 4.5));
			posY = round1(stageGeo.stageY + 1.8);
			posZ = round1(clamp(stageGeo.stageZ + Math.min(8, stageGeo.l * 0.35), -stageGeo.l * 0.4, stageGeo.l * 0.4));
		}
		var isClosedSpec = Boolean(spec.closedLoop === true || spec.inputType === "line" || spec.inputType === "di" || spec.micId === "direct_line" || spec.micId === "di_box" || spec.micId === "playback_stereo");
		var out = {
			ch: ch,
			name: spec.name,
			cat: spec.cat,
			color: CATEGORY_COLORS[spec.cat] || CATEGORY_COLORS.inst,
			sourceId: getValidSourceId(spec.sourceId, "vox_baritone_spoken"),
			micId: getValidMicId(spec.micId, isClosedSpec ? "pzm_boundary" : "sm58"),
			gain: isFiniteNum(spec.gain) ? spec.gain : 24,
			phantom: Boolean(spec.phantom),
			pad: Boolean(spec.pad),
			hpf: spec.hpf !== false,
			hpfHz: isFiniteNum(spec.hpfHz) ? spec.hpfHz : (spec.cat === "vox" ? 110 : 80),
			pan: isFiniteNum(spec.pan) ? spec.pan : 0,
			lrAssign: spec.lrAssign !== false,
			fader: isFiniteNum(spec.fader) ? spec.fader : -60,
			mute: spec.mute !== undefined ? Boolean(spec.mute) : true,
			stagePos: { x: posX, y: posY, z: posZ },
			roleNote: spec.roleNote || spec.name,
			sends: spec.sends || {}
		};
		if (spec.pushToTalk) out.pushToTalk = true;
		if (spec.inputType) out.inputType = spec.inputType;
		if (typeof spec.closedLoop === "boolean") out.closedLoop = spec.closedLoop;
		return out;
	}

	function buildSends(busList, cfgMap) {
		var out = {};
		var present = {};
		for (var i = 0; i < busList.length; i++) present[busList[i]] = true;
		for (var k in cfgMap) {
			if (Object.prototype.hasOwnProperty.call(cfgMap, k) && present[k] && VALID_BUS_SET[k]) {
				out[k] = deepClone(cfgMap[k]);
			}
		}
		return out;
	}

	function buildInputsForArchetype(archId, targetCount, arch, busList, stageGeo, rng) {
		var rawSpecs = [];
		var voxSourcePool = ["vox_baritone_spoken", "vox_lead_tenor", "vox_lead_soprano"];

		if (archId === "corporate_summit") {
			var lavPool = arch.lavMics;
			rawSpecs.push({ name: "MC Lav", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(lavPool), gain: 24, phantom: true, hpf: true, hpfHz: 110, roleNote: "Primary MC lavalier", sends: buildSends(busList, { M1: { db: -20, pre: true, assigned: true }, M2: { db: -12, pre: true, assigned: true }, M3: { db: -22, pre: true, assigned: true }, FX1: { db: -24, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -8, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Podium", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(arch.podiumMics), pushToTalk: true, gain: 26, phantom: true, hpf: true, hpfHz: 120, roleNote: "Shure PTT podium gooseneck", sends: buildSends(busList, { M1: { db: -18, pre: true, assigned: true }, M2: { db: -12, pre: true, assigned: true }, M3: { db: -16, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Keynote", cat: "vox", sourceId: "vox_lead_soprano", micId: rng.pick(["shure_mx153", "shure_mx150", "shure_tl47"]), gain: 26, phantom: true, hpf: true, hpfHz: 120, roleNote: "Keynote presenter earset/lav", sends: buildSends(busList, { M1: { db: -20, pre: true, assigned: true }, M2: { db: -12, pre: true, assigned: true }, M3: { db: -16, pre: true, assigned: true }, FX1: { db: -22, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "QA Run", cat: "vox", sourceId: "vox_baritone_spoken", micId: "sm58", gain: 26, phantom: false, hpf: true, hpfHz: 100, roleNote: "Audience Q&A handheld mic", sends: buildSends(busList, { M1: { db: -24, pre: true, assigned: true }, M4: { db: -12, pre: true, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "WalkIn", cat: "fx", sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 40, fader: -12, mute: false, roleNote: "House walk-in & walk-out bed (closed-loop line)", sends: buildSends(busList, { M2: { db: -18, pre: true, assigned: true }, GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -12, pre: false, assigned: true }, MTX2: { db: -12, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Laptop", cat: "fx", sourceId: "keys_epiano", micId: "direct_line", inputType: "line", closedLoop: true, gain: 12, phantom: false, pad: true, hpf: true, hpfHz: 40, roleNote: "Keynote presentation / video DI (closed-loop line)", sends: buildSends(busList, { M1: { db: -14, pre: true, assigned: true }, M2: { db: -14, pre: true, assigned: true }, GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });

			var extrasCorp = [
				{ name: "Panel 1", cat: "vox", sourceId: "vox_lead_tenor", micId: rng.pick(lavPool), gain: 28, phantom: true, hpf: true, hpfHz: 110, pan: -0.35, roleNote: "Panelist 1 lavalier" },
				{ name: "Panel 2", cat: "vox", sourceId: "vox_lead_soprano", micId: rng.pick(lavPool), gain: 27, phantom: true, hpf: true, hpfHz: 120, pan: -0.12, roleNote: "Panelist 2 lavalier" },
				{ name: "Panel 3", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(lavPool), gain: 26, phantom: true, hpf: true, hpfHz: 105, pan: 0.12, roleNote: "Panelist 3 lavalier" },
				{ name: "Panel 4", cat: "vox", sourceId: "vox_lead_tenor", micId: rng.pick(lavPool), gain: 28, phantom: true, hpf: true, hpfHz: 115, pan: 0.35, roleNote: "Panelist 4 lavalier" },
				{ name: "Aud Mic", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_omni", gain: 30, phantom: true, hpf: true, hpfHz: 120, lrAssign: false, isRoomAmb: true, roleNote: "Stream room ambience mic (OFF in PA)" },
				{ name: "Sting", cat: "fx", sourceId: "brass_stab", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 16, phantom: false, pad: true, hpf: true, hpfHz: 60, roleNote: "Awards sting playback (closed-loop line)" },
				{ name: "QA Run 2", cat: "vox", sourceId: "vox_lead_soprano", micId: "sm58", gain: 26, phantom: false, hpf: true, hpfHz: 100, roleNote: "Second Q&A aisle handheld" },
				{ name: "Podium B", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(arch.podiumMics), pushToTalk: true, gain: 26, phantom: true, hpf: true, hpfHz: 120, roleNote: "Backup lectern PTT gooseneck" },
				{ name: "Panel 5", cat: "vox", sourceId: "vox_lead_soprano", micId: rng.pick(lavPool), gain: 27, phantom: true, hpf: true, hpfHz: 115, pan: -0.25, roleNote: "Panelist 5 lavalier" },
				{ name: "Panel 6", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(lavPool), gain: 27, phantom: true, hpf: true, hpfHz: 115, pan: 0.25, roleNote: "Panelist 6 lavalier" },
				{ name: "Video B", cat: "fx", sourceId: "piano_grand_chords", micId: "direct_line", inputType: "line", closedLoop: true, gain: 12, phantom: false, pad: true, hpf: true, hpfHz: 40, roleNote: "Backup video playback DI (closed-loop line)" },
				{ name: "Host Spare", cat: "vox", sourceId: "vox_lead_tenor", micId: rng.pick(lavPool), gain: 25, phantom: true, hpf: true, hpfHz: 110, roleNote: "Spare presenter lavalier" },
				{ name: "Q&A 3", cat: "vox", sourceId: "vox_baritone_spoken", micId: "sm58", gain: 26, phantom: false, hpf: true, hpfHz: 100, roleNote: "Balcony Q&A handheld" },
				{ name: "Room R", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_omni", gain: 30, phantom: true, hpf: true, hpfHz: 120, lrAssign: false, isRoomAmb: true, roleNote: "Broadcast room right (OFF in PA)" }
			];
			for (var ec = 0; ec < extrasCorp.length && rawSpecs.length < targetCount; ec++) {
				var cItem = extrasCorp[ec];
				if (cItem.lrAssign === false) {
					cItem.sends = buildSends(busList, { MTX2: { db: -8, pre: false, assigned: true } });
				} else if (cItem.cat === "vox") {
					cItem.sends = buildSends(busList, { M1: { db: -20, pre: true, assigned: true }, M4: { db: -10, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } });
				} else {
					cItem.sends = buildSends(busList, { GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -8, pre: false, assigned: true }, MTX2: { db: -8, pre: false, assigned: true } });
				}
				rawSpecs.push(cItem);
			}
		} else if (archId === "club_band_night") {
			var voxPoolBand = arch.voxMics;
			rawSpecs.push({ name: "Kick", cat: "drums", sourceId: "kick_punch", micId: "beta52a", gain: 22, phantom: false, hpf: true, hpfHz: 35, roleNote: "Kick drum dynamic mic", sends: buildSends(busList, { M2: { db: -10, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Snare", cat: "drums", sourceId: rng.pick(["snare_studio", "snare_piccolo"]), micId: "sm57", gain: 24, phantom: false, hpf: true, hpfHz: 90, roleNote: "Snare top dynamic mic", sends: buildSends(busList, { M2: { db: -12, pre: true, assigned: true }, FX1: { db: -18, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Bass", cat: "bass", sourceId: rng.pick(["bass_fingered", "bass_pick_rock"]), micId: "sm7b", gain: 26, phantom: false, hpf: true, hpfHz: 40, roleNote: "Bass amp / DI", sends: buildSends(busList, { M2: { db: -10, pre: true, assigned: true }, M3: { db: -14, pre: true, assigned: true }, MTX1: { db: -8, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Elec Gtr", cat: "inst", sourceId: "electric_guitar_crunch", micId: "r121", gain: 22, phantom: false, hpf: true, hpfHz: 80, pan: -0.3, roleNote: "Electric guitar cab ribbon", sends: buildSends(busList, { M1: { db: -14, pre: true, assigned: true }, M3: { db: -10, pre: true, assigned: true } }) });
			rawSpecs.push({ name: "Lead Vox", cat: "vox", sourceId: rng.pick(["vox_lead_tenor", "vox_lead_soprano"]), micId: rng.pick(voxPoolBand), gain: 28, phantom: false, hpf: true, hpfHz: 110, roleNote: "Lead vocalist handheld", sends: buildSends(busList, { M1: { db: -10, pre: true, assigned: true }, M2: { db: -14, pre: true, assigned: true }, M3: { db: -14, pre: true, assigned: true }, FX1: { db: -14, pre: false, assigned: true }, FX2: { db: -18, pre: false, assigned: true }, GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "WalkIn", cat: "fx", sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 40, fader: -12, mute: false, roleNote: "House break/walk-in music (closed-loop line)", sends: buildSends(busList, { MTX1: { db: -10, pre: false, assigned: true } }) });

			var extrasBand = [
				{ name: "BGV 1", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(voxPoolBand), gain: 27, phantom: false, hpf: true, hpfHz: 115, pan: -0.25, roleNote: "Harmony vocal 1" },
				{ name: "Keys", cat: "inst", sourceId: rng.pick(["keys_epiano", "piano_grand_chords"]), micId: "di_box", inputType: "di", closedLoop: true, gain: 16, phantom: false, hpf: true, hpfHz: 60, pan: 0.25, roleNote: "Stage keys DI (closed-loop)" },
				{ name: "HiHat", cat: "drums", sourceId: "hihat_8ths", micId: "km184", gain: 26, phantom: true, hpf: true, hpfHz: 180, pan: -0.35, roleNote: "Hi-hat small diaphragm condenser" },
				{ name: "Rack Tom", cat: "drums", sourceId: "tom_rack", micId: "e604", gain: 22, phantom: false, hpf: true, hpfHz: 70, pan: -0.18, roleNote: "Rack tom clip-on" },
				{ name: "Floor Tom", cat: "drums", sourceId: "tom_floor", micId: "e604", gain: 22, phantom: false, hpf: true, hpfHz: 55, pan: 0.22, roleNote: "Floor tom clip-on" },
				{ name: "BGV 2", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(voxPoolBand), gain: 27, phantom: false, hpf: true, hpfHz: 115, pan: 0.25, roleNote: "Harmony vocal 2" },
				{ name: "Ac Gtr", cat: "inst", sourceId: "acoustic_guitar_strum", micId: "km184", gain: 26, phantom: true, hpf: true, hpfHz: 100, pan: 0.35, roleNote: "Acoustic guitar mic/DI" },
				{ name: "Ride / OH", cat: "drums", sourceId: "ride_cymbal", micId: "km184", gain: 28, phantom: true, hpf: true, hpfHz: 160, pan: 0.4, roleNote: "Overhead / ride condenser" },
				{ name: "BGV 3", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(voxPoolBand), gain: 27, phantom: false, hpf: true, hpfHz: 115, pan: -0.15, roleNote: "Harmony vocal 3" },
				{ name: "Rhy Gtr", cat: "inst", sourceId: "electric_guitar_crunch", micId: "sm57", gain: 24, phantom: false, hpf: true, hpfHz: 85, pan: 0.35, roleNote: "Rhythm guitar cab" },
				{ name: "Synth Pad", cat: "inst", sourceId: "warm_pad_amaj7", micId: "di_box", inputType: "di", closedLoop: true, gain: 16, phantom: false, hpf: true, hpfHz: 60, roleNote: "Synth pad DI (closed-loop)" },
				{ name: "Drum Bus", cat: "drums", sourceId: "drum_bus_groove", micId: "c414_cardioid", gain: 26, phantom: true, hpf: true, hpfHz: 60, roleNote: "Kit center condenser" },
				{ name: "Brass", cat: "inst", sourceId: "brass_stab", micId: "md421", gain: 24, phantom: false, hpf: true, hpfHz: 100, roleNote: "Guest horn mic" },
				{ name: "Sub Synth", cat: "bass", sourceId: "bass_sub_synth", micId: "di_box", inputType: "di", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 30, roleNote: "Synth bass sub DI (closed-loop)" }
			];
			for (var eb = 0; eb < extrasBand.length && rawSpecs.length < targetCount; eb++) {
				var bItem = extrasBand[eb];
				if (bItem.cat === "vox") {
					bItem.sends = buildSends(busList, { M1: { db: -14, pre: true, assigned: true }, M3: { db: -12, pre: true, assigned: true }, FX1: { db: -16, pre: false, assigned: true }, GRP2: { db: 0, pre: false, assigned: true } });
				} else if (bItem.cat === "drums") {
					bItem.sends = buildSends(busList, { M2: { db: -14, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true } });
				} else {
					bItem.sends = buildSends(busList, { M1: { db: -16, pre: true, assigned: true }, M3: { db: -14, pre: true, assigned: true } });
				}
				rawSpecs.push(bItem);
			}
		} else if (archId === "festival_showcase") {
			var voxPoolFest = arch.voxMics;
			rawSpecs.push({ name: "Kick", cat: "drums", sourceId: rng.pick(["kick_punch", "kick_sub808"]), micId: "beta52a", gain: 22, phantom: false, hpf: true, hpfHz: 32, roleNote: "Festival kick drum", sends: buildSends(busList, { M2: { db: -8, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Snare", cat: "drums", sourceId: "snare_studio", micId: "sm57", gain: 24, phantom: false, hpf: true, hpfHz: 95, roleNote: "Snare top dynamic", sends: buildSends(busList, { M2: { db: -10, pre: true, assigned: true }, FX1: { db: -18, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Bass", cat: "bass", sourceId: rng.pick(["bass_fingered", "bass_pick_rock"]), micId: "md421", gain: 24, phantom: false, hpf: true, hpfHz: 38, roleNote: "Festival bass rig", sends: buildSends(busList, { M2: { db: -10, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Lead Gtr", cat: "inst", sourceId: "electric_guitar_crunch", micId: "r121", gain: 22, phantom: false, hpf: true, hpfHz: 85, pan: -0.35, roleNote: "Mainstage lead guitar", sends: buildSends(busList, { M1: { db: -12, pre: true, assigned: true }, M3: { db: -10, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Lead Vox", cat: "vox", sourceId: rng.pick(["vox_lead_tenor", "vox_lead_soprano"]), micId: rng.pick(voxPoolFest), gain: 28, phantom: false, hpf: true, hpfHz: 115, roleNote: "Headliner lead vocal", sends: buildSends(busList, { M1: { db: -10, pre: true, assigned: true }, M2: { db: -14, pre: true, assigned: true }, M3: { db: -12, pre: true, assigned: true }, FX1: { db: -12, pre: false, assigned: true }, FX2: { db: -16, pre: false, assigned: true }, GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -4, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "WalkIn", cat: "fx", sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 40, fader: -12, mute: false, roleNote: "Changeover house music (closed-loop line)", sends: buildSends(busList, { MTX1: { db: -10, pre: false, assigned: true }, MTX2: { db: -10, pre: false, assigned: true } }) });

			var extrasFest = [
				{ name: "Brass 1", cat: "inst", sourceId: "brass_stab", micId: "md421", gain: 24, phantom: false, hpf: true, hpfHz: 110, pan: 0.25, roleNote: "Horn section lead" },
				{ name: "Keys", cat: "inst", sourceId: rng.pick(["keys_epiano", "piano_grand_chords"]), micId: "di_box", inputType: "di", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 60, pan: -0.25, roleNote: "Stage keys DI (closed-loop)" },
				{ name: "BGV 1", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(voxPoolFest), gain: 27, phantom: false, hpf: true, hpfHz: 115, pan: -0.25, roleNote: "Stage left BGV" },
				{ name: "HiHat", cat: "drums", sourceId: "hihat_8ths", micId: "km184", gain: 26, phantom: true, hpf: true, hpfHz: 180, pan: -0.35, roleNote: "Hi-hat condenser" },
				{ name: "Rack Tom", cat: "drums", sourceId: "tom_rack", micId: "e604", gain: 22, phantom: false, hpf: true, hpfHz: 75, pan: -0.15, roleNote: "Rack tom" },
				{ name: "Floor Tom", cat: "drums", sourceId: "tom_floor", micId: "e604", gain: 22, phantom: false, hpf: true, hpfHz: 55, pan: 0.25, roleNote: "Floor tom" },
				{ name: "Ride / OH", cat: "drums", sourceId: "ride_cymbal", micId: "km184", gain: 28, phantom: true, hpf: true, hpfHz: 160, pan: 0.4, roleNote: "OH condenser" },
				{ name: "BGV 2", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(voxPoolFest), gain: 27, phantom: false, hpf: true, hpfHz: 115, pan: 0.25, roleNote: "Stage right BGV" },
				{ name: "Ac Gtr", cat: "inst", sourceId: "acoustic_guitar_strum", micId: "km184", gain: 24, phantom: true, hpf: true, hpfHz: 100, pan: 0.35, roleNote: "Acoustic guitar" },
				{ name: "Crowd Mic", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_omni", gain: 30, phantom: true, hpf: true, hpfHz: 120, lrAssign: false, isRoomAmb: true, roleNote: "Broadcast crowd mic (OFF in PA)" },
				{ name: "Strings", cat: "inst", sourceId: "string_section", micId: "c414_cardioid", gain: 26, phantom: true, hpf: true, hpfHz: 100, roleNote: "Orchestral stem/pad" },
				{ name: "BGV 3", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(voxPoolFest), gain: 27, phantom: false, hpf: true, hpfHz: 115, roleNote: "Center BGV" },
				{ name: "Brass 2", cat: "inst", sourceId: "brass_stab", micId: "sm57", gain: 24, phantom: false, hpf: true, hpfHz: 110, pan: 0.4, roleNote: "Horn section 2" },
				{ name: "Stinger", cat: "fx", sourceId: "brass_stab", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 16, phantom: false, pad: true, hpf: true, hpfHz: 60, roleNote: "DJ changeover sting (closed-loop line)" }
			];
			for (var ef = 0; ef < extrasFest.length && rawSpecs.length < targetCount; ef++) {
				var fItem = extrasFest[ef];
				if (fItem.lrAssign === false) {
					fItem.sends = buildSends(busList, { MTX2: { db: -6, pre: false, assigned: true } });
				} else if (fItem.cat === "vox") {
					fItem.sends = buildSends(busList, { M1: { db: -14, pre: true, assigned: true }, M3: { db: -12, pre: true, assigned: true }, FX1: { db: -16, pre: false, assigned: true }, GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } });
				} else {
					fItem.sends = buildSends(busList, { M2: { db: -12, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } });
				}
				rawSpecs.push(fItem);
			}
		} else if (archId === "worship_broadcast") {
			var wLavPool = arch.lavMics;
			rawSpecs.push({ name: "Pastor Lav", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(wLavPool), gain: 26, phantom: true, hpf: true, hpfHz: 115, roleNote: "Primary speaker Shure lavalier", sends: buildSends(busList, { M3: { db: -18, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Podium", cat: "vox", sourceId: "vox_baritone_spoken", micId: "shure_mx418d", pushToTalk: true, gain: 26, phantom: true, hpf: true, hpfHz: 120, roleNote: "Shure MX418D pulpit gooseneck", sends: buildSends(busList, { M3: { db: -18, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Lead Vox", cat: "vox", sourceId: "vox_lead_soprano", micId: rng.pick(["shure_mx153", "beta58a", "sm58"]), gain: 28, phantom: true, hpf: true, hpfHz: 115, roleNote: "Worship leader vocal", sends: buildSends(busList, { M1: { db: -12, pre: true, assigned: true }, M2: { db: -14, pre: true, assigned: true }, FX1: { db: -16, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Choir", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_cardioid", gain: 30, phantom: true, hpf: true, hpfHz: 120, roleNote: "Sanctuary choir overhead", sends: buildSends(busList, { FX1: { db: -18, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -8, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Room Amb", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_omni", gain: 32, phantom: true, hpf: true, hpfHz: 130, lrAssign: false, isRoomAmb: true, roleNote: "Broadcast-only sanctuary room mic (OFF in PA)", sends: buildSends(busList, { MTX2: { db: -6, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "WalkIn", cat: "fx", sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 40, fader: -12, mute: false, roleNote: "Prelude / walk-in pad bed (closed-loop line)", sends: buildSends(busList, { MTX1: { db: -12, pre: false, assigned: true }, MTX2: { db: -10, pre: false, assigned: true } }) });

			var extrasWor = [
				{ name: "Ac Gtr", cat: "inst", sourceId: "acoustic_guitar_strum", micId: "km184", gain: 24, phantom: true, hpf: true, hpfHz: 100, pan: -0.25, roleNote: "Acoustic guitar" },
				{ name: "Piano", cat: "inst", sourceId: "piano_grand_chords", micId: "c414_cardioid", gain: 22, phantom: true, hpf: true, hpfHz: 60, pan: 0.25, roleNote: "Sanctuary piano" },
				{ name: "Bass", cat: "bass", sourceId: "bass_fingered", micId: "di_box", inputType: "di", closedLoop: true, gain: 24, phantom: false, hpf: true, hpfHz: 40, roleNote: "Worship bass DI (closed-loop)" },
				{ name: "Kick", cat: "drums", sourceId: "kick_punch", micId: "beta52a", gain: 20, phantom: false, hpf: true, hpfHz: 35, roleNote: "Cajon / kick mic" },
				{ name: "Snare", cat: "drums", sourceId: "snare_studio", micId: "sm57", gain: 22, phantom: false, hpf: true, hpfHz: 95, roleNote: "Snare mic" },
				{ name: "BGV 1", cat: "vox", sourceId: "vox_lead_tenor", micId: rng.pick(wLavPool), gain: 26, phantom: true, hpf: true, hpfHz: 115, pan: -0.2, roleNote: "Harmony vocalist 1" },
				{ name: "BGV 2", cat: "vox", sourceId: "vox_lead_soprano", micId: rng.pick(wLavPool), gain: 26, phantom: true, hpf: true, hpfHz: 120, pan: 0.2, roleNote: "Harmony vocalist 2" },
				{ name: "Pad Keys", cat: "inst", sourceId: "warm_pad_amaj7", micId: "di_box", inputType: "di", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 60, roleNote: "Atmospheric pad keys DI (closed-loop)" },
				{ name: "Strings", cat: "inst", sourceId: "string_section", micId: "km184", gain: 26, phantom: true, hpf: true, hpfHz: 100, roleNote: "Violin / strings" },
				{ name: "Host Lav", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(wLavPool), gain: 25, phantom: true, hpf: true, hpfHz: 110, roleNote: "Announcements lavalier" },
				{ name: "Choir R", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_cardioid", gain: 30, phantom: true, hpf: true, hpfHz: 120, pan: 0.35, roleNote: "Choir right condenser" },
				{ name: "Elec Gtr", cat: "inst", sourceId: "electric_guitar_crunch", micId: "r121", gain: 20, phantom: false, hpf: true, hpfHz: 85, pan: 0.3, roleNote: "Ambient electric guitar" },
				{ name: "Drum Bus", cat: "drums", sourceId: "drum_bus_groove", micId: "c414_cardioid", gain: 24, phantom: true, hpf: true, hpfHz: 70, roleNote: "Kit ambient condenser" },
				{ name: "Organ/EP", cat: "inst", sourceId: "keys_epiano", micId: "di_box", inputType: "di", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 50, roleNote: "Electric piano / organ DI (closed-loop)" }
			];
			for (var ew = 0; ew < extrasWor.length && rawSpecs.length < targetCount; ew++) {
				var wItem = extrasWor[ew];
				if (wItem.cat === "vox") {
					wItem.sends = buildSends(busList, { M1: { db: -14, pre: true, assigned: true }, FX1: { db: -18, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } });
				} else {
					wItem.sends = buildSends(busList, { M2: { db: -12, pre: true, assigned: true }, GRP2: { db: 0, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -6, pre: false, assigned: true } });
				}
				rawSpecs.push(wItem);
			}
		} else {
			// acoustic_theater
			var aVoxPool = arch.voxMics;
			rawSpecs.push({ name: "Lead Vox", cat: "vox", sourceId: rng.pick(["vox_lead_soprano", "vox_lead_tenor"]), micId: rng.pick(["shure_mx153", "u87_cardioid"]), gain: 28, phantom: true, hpf: true, hpfHz: 110, roleNote: "Featured vocalist earset/condenser", sends: buildSends(busList, { M1: { db: -16, pre: true, assigned: true }, FX1: { db: -16, pre: false, assigned: true }, MTX1: { db: -6, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Ac Gtr", cat: "inst", sourceId: "acoustic_guitar_strum", micId: "km184", gain: 26, phantom: true, hpf: true, hpfHz: 95, pan: -0.25, roleNote: "Acoustic guitar condenser", sends: buildSends(busList, { M1: { db: -14, pre: true, assigned: true }, M2: { db: -14, pre: true, assigned: true }, FX1: { db: -18, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Grand Pno", cat: "inst", sourceId: "piano_grand_chords", micId: "c414_cardioid", gain: 24, phantom: true, hpf: true, hpfHz: 55, pan: 0.2, roleNote: "Concert grand piano", sends: buildSends(busList, { M2: { db: -14, pre: true, assigned: true }, FX1: { db: -16, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Upright Bs", cat: "bass", sourceId: "upright_pizz", micId: "md421", gain: 26, phantom: false, hpf: true, hpfHz: 40, roleNote: "Double bass pizzicato", sends: buildSends(busList, { M2: { db: -12, pre: true, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "Strings", cat: "inst", sourceId: "string_section", micId: "km184", gain: 28, phantom: true, hpf: true, hpfHz: 110, pan: 0.35, roleNote: "Chamber string section", sends: buildSends(busList, { FX1: { db: -14, pre: false, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } }) });
			rawSpecs.push({ name: "WalkIn", cat: "fx", sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 40, fader: -12, mute: false, roleNote: "Theater house walk-in bed (closed-loop line)", sends: buildSends(busList, { MTX1: { db: -12, pre: false, assigned: true }, MTX2: { db: -12, pre: false, assigned: true } }) });

			var extrasAc = [
				{ name: "Host Vox", cat: "vox", sourceId: "vox_baritone_spoken", micId: rng.pick(aVoxPool), gain: 26, phantom: true, hpf: true, hpfHz: 115, roleNote: "Narrator / host mic" },
				{ name: "Room Amb", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_omni", gain: 30, phantom: true, hpf: true, hpfHz: 120, lrAssign: false, isRoomAmb: true, roleNote: "Archival hall mic (OFF in PA)" },
				{ name: "Harm Vox", cat: "vox", sourceId: rng.pick(voxSourcePool), micId: rng.pick(aVoxPool), gain: 27, phantom: true, hpf: true, hpfHz: 115, pan: -0.2, roleNote: "Harmony vocal" },
				{ name: "Piano Hi", cat: "inst", sourceId: "piano_grand_chords", micId: "km184", gain: 24, phantom: true, hpf: true, hpfHz: 80, pan: 0.35, roleNote: "Grand piano treble mic" },
				{ name: "Cello", cat: "inst", sourceId: "string_section", micId: "r121", gain: 26, phantom: false, hpf: true, hpfHz: 60, pan: 0.15, roleNote: "Solo cello ribbon mic" },
				{ name: "Ac Gtr 2", cat: "inst", sourceId: "acoustic_guitar_strum", micId: "c414_cardioid", gain: 26, phantom: true, hpf: true, hpfHz: 95, pan: -0.35, roleNote: "Second acoustic guitar" },
				{ name: "Choir", cat: "vox", sourceId: "vox_choir_ensemble", micId: "u87_cardioid", gain: 28, phantom: true, hpf: true, hpfHz: 110, roleNote: "Chamber ensemble vocal" },
				{ name: "EP Keys", cat: "inst", sourceId: "keys_epiano", micId: "di_box", inputType: "di", closedLoop: true, gain: 14, phantom: false, hpf: true, hpfHz: 50, roleNote: "Stage electric piano DI (closed-loop)" },
				{ name: "Brush Snr", cat: "drums", sourceId: "snare_piccolo", micId: "sm57", gain: 24, phantom: false, hpf: true, hpfHz: 100, roleNote: "Brush snare" },
				{ name: "Perc Ride", cat: "drums", sourceId: "ride_cymbal", micId: "km184", gain: 26, phantom: true, hpf: true, hpfHz: 160, roleNote: "Hand percussion / ride" },
				{ name: "Horn Solo", cat: "inst", sourceId: "brass_stab", micId: "md421", gain: 24, phantom: false, hpf: true, hpfHz: 110, roleNote: "Guest brass soloist" },
				{ name: "Guest Vox", cat: "vox", sourceId: "vox_lead_tenor", micId: "sm58", gain: 26, phantom: false, hpf: true, hpfHz: 110, roleNote: "Guest handheld vocal" },
				{ name: "Room R", cat: "vox", sourceId: "vox_choir_ensemble", micId: "c414_omni", gain: 30, phantom: true, hpf: true, hpfHz: 120, lrAssign: false, isRoomAmb: true, roleNote: "Archival hall right (OFF in PA)" },
				{ name: "Pad Bed", cat: "fx", sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true, gain: 12, phantom: false, hpf: true, hpfHz: 40, roleNote: "Intermission pad (closed-loop line)" }
			];
			for (var ea = 0; ea < extrasAc.length && rawSpecs.length < targetCount; ea++) {
				var aItem = extrasAc[ea];
				if (aItem.lrAssign === false) {
					aItem.sends = buildSends(busList, { MTX2: { db: -6, pre: false, assigned: true } });
				} else if (aItem.cat === "vox") {
					aItem.sends = buildSends(busList, { M1: { db: -16, pre: true, assigned: true }, FX1: { db: -16, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } });
				} else {
					aItem.sends = buildSends(busList, { M2: { db: -14, pre: true, assigned: true }, GRP1: { db: 0, pre: false, assigned: true }, MTX2: { db: -4, pre: false, assigned: true } });
				}
				rawSpecs.push(aItem);
			}
		}

		// Ensure exact channel count within requested bounds
		var selected = rawSpecs.slice(0, clamp(targetCount, 1, 24));
		var inputs = [];
		for (var si = 0; si < selected.length; si++) {
			inputs.push(makeInput(si, selected[si], stageGeo, si, selected.length));
		}
		return inputs;
	}

	function buildFromRigInspection(rig, fallbackOutputs, stageGeo) {
		var items = (rig && rig.sources && Array.isArray(rig.sources.items)) ? rig.sources.items : [];
		var inputs = [];
		var seenCh = {};
		var fallbackSrcByRole = {
			vox: "vox_baritone_spoken",
			drums: "drum_bus_groove",
			bass: "bass_fingered",
			inst: "keys_epiano",
			fx: "warm_pad_amaj7"
		};
		var fallbackMicByRole = {
			vox: "sm58",
			drums: "sm57",
			bass: "sm7b",
			inst: "km184",
			fx: "playback_stereo"
		};
		var presentBuses = (rig && rig.speakers && Array.isArray(rig.speakers.presentBuses)) ? rig.speakers.presentBuses : [];
		var busSet = { LR: true, M1: true, MTX1: true };
		for (var pb = 0; pb < presentBuses.length; pb++) {
			if (VALID_BUS_SET[presentBuses[pb]]) busSet[presentBuses[pb]] = true;
		}
		var outputs = [];
		var seenBus = {};
		function pushOut(outObj) {
			if (!outObj || !VALID_BUS_SET[outObj.bus] || seenBus[outObj.bus]) return;
			seenBus[outObj.bus] = true;
			outputs.push(outObj);
		}
		pushOut({ bus: "LR", label: "Main PA", fader: 0, mute: false });
		var delayMsByBus = (rig && rig.speakers && rig.speakers.delayMsByBus) || {};
		for (var bi = 0; bi < fallbackOutputs.length; bi++) {
			var fo = fallbackOutputs[bi];
			if (busSet[fo.bus]) {
				var cloneOut = deepClone(fo);
				if (cloneOut.bus === "MTX1" && isFiniteNum(delayMsByBus.MTX1) && delayMsByBus.MTX1 > 15) {
					cloneOut.delayEnabled = true;
					cloneOut.delayMs = round1(delayMsByBus.MTX1);
				}
				pushOut(cloneOut);
			}
		}
		if (!seenBus.M1) pushOut({ bus: "M1", label: "Stage Wedge", fader: -6, mute: false });
		if (!seenBus.MTX1) pushOut({ bus: "MTX1", label: "Delay Matrix", fader: -4, mute: false, delayEnabled: true, delayMs: 42 });

		for (var i = 0; i < items.length && inputs.length < 24; i++) {
			var it = items[i];
			if (!it || typeof it.ch !== "number" || !Number.isInteger(it.ch) || it.ch < 0 || it.ch > 23 || seenCh[it.ch]) continue;
			seenCh[it.ch] = true;
			var cat = (it.cat === "vox" || it.cat === "drums" || it.cat === "bass" || it.cat === "inst" || it.cat === "fx") ? it.cat : "inst";
			var srcId = getValidSourceId(it.sourceId, fallbackSrcByRole[cat]);
			var micId = getValidMicId(it.micId, cat === "fx" ? "pzm_boundary" : fallbackMicByRole[cat]);
			var xFrac = items.length <= 1 ? 0 : ((inputs.length / (items.length - 1)) * 2 - 1);
			var stagePos = (it.stagePos && isFiniteNum(it.stagePos.x)) ? deepClone(it.stagePos) : {
				x: round1(xFrac * stageGeo.halfSpanX),
				y: round1(stageGeo.stageY + (cat === "vox" ? 1.55 : 1.0)),
				z: round1(stageGeo.stageZ)
			};
			var sends = {};
			if (seenBus.M1 && cat !== "fx") sends.M1 = { db: -16, pre: true, assigned: true };
			if (seenBus.FX1 && cat === "vox") sends.FX1 = { db: -18, pre: false, assigned: true };
			if (seenBus.MTX1) sends.MTX1 = { db: -6, pre: false, assigned: true };
			var rigInp = {
				ch: it.ch,
				name: String(it.name || ("Ch " + (it.ch + 1))),
				cat: cat,
				color: CATEGORY_COLORS[cat] || CATEGORY_COLORS.inst,
				sourceId: srcId,
				micId: micId,
				gain: isFiniteNum(it.gain) ? it.gain : 24,
				phantom: Boolean(it.phantom),
				pad: Boolean(it.pad),
				hpf: it.hpf !== false,
				hpfHz: isFiniteNum(it.hpfHz) ? it.hpfHz : (cat === "vox" ? 110 : 80),
				pan: isFiniteNum(it.pan) ? it.pan : 0,
				lrAssign: it.lrAssign !== false,
				fader: isFiniteNum(it.fader) ? it.fader : (cat === "fx" ? -12 : -60),
				mute: Boolean(it.mute),
				stagePos: stagePos,
				roleNote: String(it.sourceName || it.name || ("Rig Ch " + (it.ch + 1))),
				sends: sends
			};
			var isClosedIt = Boolean(it.closedLoop === true || it.inputType === "line" || it.inputType === "di" || micId === "direct_line" || micId === "di_box" || micId === "playback_stereo");
			if (it.inputType) rigInp.inputType = it.inputType;
			else if (isClosedIt) rigInp.inputType = micId === "di_box" ? "di" : "line";
			if (typeof it.closedLoop === "boolean") rigInp.closedLoop = it.closedLoop;
			else if (isClosedIt) rigInp.closedLoop = true;
			inputs.push(rigInp);
		}
		if (inputs.length === 0) return null;
		return { inputs: inputs, outputs: outputs };
	}

	// ---------------- Complete 5-Phase Procedural Show Generator ----------------
	function generateProceduralShow(opts) {
		var o = opts || {};
		var seedStr = normalizeSeed(o.seed);
		var baseRng = createRng("show:" + seedStr);

		var archId = (o.archetype && o.archetype !== "random" && PROCEDURAL_ARCHETYPES[o.archetype])
			? o.archetype
			: baseRng.pick(ARCHETYPE_ORDER);
		var arch = PROCEDURAL_ARCHETYPES[archId];

		var diffId = (o.difficulty && PROCEDURAL_DIFFICULTIES[o.difficulty]) ? o.difficulty : "pro";
		var diff = PROCEDURAL_DIFFICULTIES[diffId];

		var rng = createRng("show:" + seedStr + ":" + archId + ":" + diffId);

		var rig = null;
		if (o.useCurrentRig && ns.show && typeof ns.show.inspectRigAndSources === "function") {
			try {
				rig = ns.show.inspectRigAndSources(o.ctx);
			} catch (e) {
				rig = null;
			}
		}

		var requestedRoom = o.roomPreset || (rig && rig.roomPreset ? rig.roomPreset : null);
		var roomPresetId = getValidRoomPresetId(requestedRoom, arch, rng);
		var roomObj = getRoomObj(roomPresetId);
		var audiencePct = rng.int(arch.audiencePctRange[0], arch.audiencePctRange[1]);
		roomObj.audiencePct = audiencePct;

		var fohSpeakerId = getValidSpeakerId(rng.pick(arch.fohSpeakers), "qsc_k12_2");
		var stageGeo = computeStageGeometry(roomObj, roomPresetId);
		var idealDelayMs = computeRoomDelayMs(roomObj);

		var outputs = deepClone(arch.outputs).map(function (outp) {
			if (outp.bus === "MTX1") {
				outp.delayEnabled = true;
				outp.delayMs = idealDelayMs;
			}
			return outp;
		});
		var busList = outputs.map(function (outp) { return outp.bus; });
		var hasBus = {};
		for (var hb = 0; hb < busList.length; hb++) hasBus[busList[hb]] = true;

		var targetChannels = isFiniteNum(o.channelCount)
			? clamp(Math.round(o.channelCount), 2, 24)
			: rng.int(diff.channelRange[0], diff.channelRange[1]);

		var inputs;
		if (rig) {
			var rigBuilt = buildFromRigInspection(rig, outputs, stageGeo);
			if (rigBuilt) {
				inputs = rigBuilt.inputs;
				outputs = rigBuilt.outputs;
				busList = outputs.map(function (outp) { return outp.bus; });
				hasBus = {};
				for (var hb2 = 0; hb2 < busList.length; hb2++) hasBus[busList[hb2]] = true;
			}
		}
		if (!inputs) {
			inputs = buildInputsForArchetype(archId, targetChannels, arch, busList, stageGeo, rng);
		}

		var name = rng.pick(arch.titlePrefixes) + " " + rng.pick(arch.titleNouns) + " (#" + seedStr + ")";
		var seedSlug = slugifySeed(seedStr);
		var tplId = "proc_" + archId + "_" + seedSlug;

		var minScen = diff.scenarioRange[0];
		var maxScen = diff.scenarioRange[1];
		var scenarioCount = isFiniteNum(o.scenarioCount)
			? clamp(Math.round(o.scenarioCount), 0, 8)
			: rng.int(minScen, maxScen);
		var showCueCount = Math.max(rng.int(3, 5), Math.min(8, scenarioCount));

		// Build listener coordinates matching room bounds
		var fohZ = round1(clamp(roomObj.l * 0.25, 3.0, 14.0));
		var wedgeZ = round1(stageGeo.stageZ + 1.8);
		var balconyZ = round1(clamp(roomObj.l * 0.42, 4.5, 22.0));
		var listeners = {
			foh: { x: 0, y: 1.65, z: fohZ, yaw: 0 },
			wedge: { x: 0, y: round1(stageGeo.stageY + 1.65), z: wedgeZ, yaw: Math.PI },
			balcony: { x: 0, y: round1(clamp(roomObj.h * 0.55, 2.5, 8.0)), z: balconyZ, yaw: 0 },
			custom: { x: round1(clamp(roomObj.w * 0.25, 1.5, 6.0)), y: 1.65, z: round1(fohZ + 2.0), yaw: 0.15 }
		};

		// Temporary template stub for deterministic scenario targeting
		var tplStub = { inputs: inputs, outputs: outputs, room: roomObj, roomPreset: roomPresetId, difficulty: diffId };

		// Generate unique procedural scenario specs
		var proceduralScenarios = [];
		var chosenFaults = rng.shuffle(FAULT_TYPE_ORDER);
		for (var scIdx = 0; scIdx < scenarioCount; scIdx++) {
			var fType = chosenFaults[scIdx % chosenFaults.length];
			var generated = generateProceduralScenario({
				seed: seedStr + ":" + archId + ":" + diffId,
				faultType: fType,
				template: tplStub,
				difficulty: diffId,
				idealDelayMs: idealDelayMs,
				ctx: o.ctx || null,
				index: scIdx
			});
			proceduralScenarios.push(generated.spec);
		}

		// Pick distinct show cue indices to carry the generated scenarios
		var cueSlotIndices = [];
		for (var si = 0; si < showCueCount; si++) cueSlotIndices.push(si);
		var scenSlots = rng.shuffle(cueSlotIndices).slice(0, proceduralScenarios.length).sort(function (a, b) { return a - b; });
		var scenByShowCueIdx = {};
		for (var ssi = 0; ssi < scenSlots.length; ssi++) {
			scenByShowCueIdx[scenSlots[ssi]] = proceduralScenarios[ssi];
		}

		var voxInputs = inputs.filter(function (inp) { return inp.cat === "vox" && !isRoomAmbienceInput(inp); });
		var stageInputs = inputs.filter(function (inp) { return !isWalkinInput(inp) && !isRoomAmbienceInput(inp); });
		var walkinInp = null;
		for (var wi = 0; wi < inputs.length; wi++) {
			if (isWalkinInput(inputs[wi])) {
				walkinInp = inputs[wi];
				break;
			}
		}

		var cues = [];
		var cursor = 0;

		// Phase 0: placement
		var placeDur = 45;
		var placeActions = [
			{ type: "scene", preset: roomPresetId, audiencePct: 0, listener: "foh" }
		];
		if (hasBus.FX1) placeActions.push({ type: "bus_mute", bus: "FX1", mute: true });
		for (var pm = 0; pm < Math.min(3, voxInputs.length); pm++) {
			placeActions.push({ type: "mute", ch: voxInputs[pm].ch, mute: true });
		}
		placeActions.push({ type: "marker", label: "Cue 0: Speaker & Mic Placement" });
		cues.push({
			id: "rig_placement",
			t: cursor,
			duration: placeDur,
			phase: "placement",
			ambienceProfile: "hvac_empty",
			title: "Phase 0: Speaker & Mic Placement",
			description: "Position FOH mains (" + fohSpeakerId + "), aim stage wedges away from vocal pickup nulls, and verify mic placement for the " + roomObj.name + " (" + diff.label + ").",
			narratorIntro: "Phase 0: Speaker & Mic Placement. Seed " + seedStr + " drops you into the " + roomObj.name + " (" + diff.label + " difficulty). Position FOH mains, aim wedges, and confirm mics before soundcheck.",
			narratorComplete: "Rig placement confirmed! Moving to timed pre-doors soundcheck.",
			objectives: [
				{ id: "proc_place_foh", text: "Select & position FOH mains for the " + roomObj.name, xp: 30, rule: "placement_foh_ready" },
				{ id: "proc_place_wedges", text: "Position & aim stage wedges into mic nulls", xp: 30, rule: "placement_wedges_ready" },
				{ id: "proc_place_mics", text: "Place & verify stage microphones", xp: 30, rule: "placement_mics_ready" }
			],
			actions: placeActions,
			checklist: [
				"Confirm FOH speaker (" + fohSpeakerId + ") splay and coverage",
				"Aim stage wedges toward vocal mic rejection nulls",
				"Verify mic positions and phantom power requirements"
			],
			coachTips: [
				"In " + roomObj.name + ", keeping wedges off-axis from cardioid/supercardioid mics boosts GBF",
				"Verify MTX1 delay matrix (" + idealDelayMs + " ms) before doors open"
			],
			targets: {
				maxFeedbackEvents: diff.maxFeedbackEvents,
				minGbfDb: diff.highNomGbfDb,
				maxClipCount: diff.maxClipCount,
				maxPeakDb: diff.maxPeakDb
			}
		});
		cursor += placeDur;

		// Phase 1: soundcheck
		var scDur = diff.soundcheckSec;
		var scActions = [
			{ type: "scene", preset: roomPresetId, audiencePct: 10, listener: "wedge" }
		];
		if (hasBus.FX1) scActions.push({ type: "bus_mute", bus: "FX1", mute: true });
		for (var scm = 0; scm < inputs.length; scm++) {
			scActions.push({ type: "mute", ch: inputs[scm].ch, mute: true });
		}
		for (var sch = 0; sch < voxInputs.length; sch++) {
			scActions.push({ type: "hpf", ch: voxInputs[sch].ch, enabled: true, hz: voxInputs[sch].hpfHz || 110 });
		}
		scActions.push({ type: "marker", label: "Cue 1: Pre-Doors Sound Check (" + scDur + "s)" });
		cues.push({
			id: "soundcheck",
			t: cursor,
			duration: scDur,
			phase: "soundcheck",
			timeLimitSec: scDur,
			ambienceProfile: "hvac_empty",
			title: "Pre-Doors Sound Check (" + scDur + "s)",
			description: "Line-check all active microphones within " + scDur + " seconds, engage HPF on vocal channels, verify healthy preamp gain and GBF margin, then park all mics muted.",
			narratorIntro: "Chapter 1: Pre-Doors Sound Check! You have " + scDur + " seconds to line-check every mic in the empty " + roomObj.name + " while holding GBF >= " + diff.minGbfDb + " dB.",
			narratorComplete: "Soundcheck locked! Preamp gain, HPF, and wedge margin verified.",
			objectives: [
				{ id: "proc_sc_read", text: "Read all stage mics before the " + scDur + "s timer expires", xp: 50, rule: "soundcheck_all_read" },
				{ id: "proc_sc_hpf", text: "Engage HPF on all vocal/speech mics", xp: 30, rule: "hpf_speech_engaged" },
				{ id: "proc_sc_gbf", text: "Maintain clean GBF margin", xp: 30, rule: "gbf_healthy" }
			],
			actions: scActions,
			checklist: [
				"Step through each mic one at a time (NOM = 1) before timer expires",
				"Confirm HPF (100–120 Hz) engaged on all vocal/lavalier inputs",
				"Park all stage mics muted once soundcheck finishes"
			],
			coachTips: [
				"Target " + diff.minGbfDb + " dB GBF headroom in the empty room before crowd damping changes",
				"Keep preamp gain safely below clipping (< 36 dB) on hot vocal/drum inputs"
			],
			targets: {
				requireMicCheck: true,
				maxFeedbackEvents: diff.maxFeedbackEvents,
				minGbfDb: diff.minGbfDb,
				maxClipCount: diff.maxClipCount,
				maxPeakDb: diff.maxPeakDb
			}
		});
		cursor += scDur;

		// Phase 2: doors
		var doorsDur = 45;
		var doorsActions = [
			{ type: "scene", preset: roomPresetId, audiencePct: Math.max(40, audiencePct - 10), listener: "foh" }
		];
		if (hasBus.FX1) doorsActions.push({ type: "bus_mute", bus: "FX1", mute: false });
		if (walkinInp) {
			doorsActions.push({ type: "fader", ch: walkinInp.ch, db: -12 });
			doorsActions.push({ type: "mute", ch: walkinInp.ch, mute: false });
		}
		for (var dm = 0; dm < inputs.length; dm++) {
			if (walkinInp && inputs[dm].ch === walkinInp.ch) continue;
			doorsActions.push({ type: "mute", ch: inputs[dm].ch, mute: true });
		}
		doorsActions.push({ type: "marker", label: "Cue 2: Doors & Walk-In Music" });
		var doorsObjectives = [];
		if (walkinInp) doorsObjectives.push({ id: "proc_doors_bed", text: "Hold WalkIn bed cleanly in Main LR", xp: 30, rule: "walkin_clean" });
		doorsObjectives.push({ id: "proc_doors_muted", text: "Keep all stage mics muted during doors", xp: 40, rule: "stage_mics_muted" });
		cues.push({
			id: "doors_walkin",
			t: cursor,
			duration: doorsDur,
			phase: "doors",
			ambienceProfile: "doors_murmur",
			title: "Doors & Walk-In Music",
			description: "Hold house walk-in music comfortably while guests fill the room. Keep all stage microphones muted and confirm delay alignment.",
			narratorIntro: "Doors open! Audience murmur rises across the " + roomObj.name + ". Keep walk-in music warm and every stage mic safely muted.",
			narratorComplete: "Crowd is settled and the stage is quiet. Stand by for Cue 1 of the live show!",
			objectives: doorsObjectives,
			actions: doorsActions,
			checklist: [
				"Confirm all stage mics remain muted during seating",
				"Check MTX1 delay (" + idealDelayMs + " ms) alignment",
				"Hold walk-in music between -18 and -6 dB"
			],
			coachTips: [
				"Watch out for accidentally open lavaliers or handhelds backstage",
				"Do final line checks in PAFL only"
			],
			targets: {
				faders: walkinInp ? [{ ch: walkinInp.ch, minDb: -12 - diff.faderTolDb, maxDb: -12 + diff.faderTolDb, label: walkinInp.name }] : [],
				muted: voxInputs.map(function (v) { return v.ch; }),
				unmuted: walkinInp ? [walkinInp.ch] : [],
				maxFeedbackEvents: diff.maxFeedbackEvents,
				minGbfDb: diff.minGbfDb,
				maxClipCount: diff.maxClipCount,
				maxPeakDb: diff.maxPeakDb,
				targetSplDb: [64, 82]
			}
		});
		cursor += doorsDur;

		// Phase 3: show (3–5 dynamic cues, or more if scenarioCount > 5)
		var leadVox = voxInputs[0] || inputs[0];
		for (var sh = 0; sh < showCueCount; sh++) {
			var cueDur = rng.int(45, 70);
			var scenSpec = scenByShowCueIdx[sh] || null;
			var showTitle = arch.cueTitles[sh % arch.cueTitles.length];
			if (sh >= arch.cueTitles.length) showTitle = "Live Segment " + (sh + 1);
			var cueId = "show_cue_" + (sh + 1);
			var isLively = sh >= Math.floor(showCueCount * 0.5);
			var actList = [];

			// Dip walk-in on first show cue, keep muted thereafter
			if (walkinInp) {
				if (sh === 0) {
					actList.push({ type: "fader", ch: walkinInp.ch, db: -24 });
					actList.push({ type: "mute", ch: walkinInp.ch, mute: true });
				} else {
					actList.push({ type: "mute", ch: walkinInp.ch, mute: true });
				}
			}

			// Decide featured active channels for this show cue
			var activeForCue = [];
			if (stageInputs.length > 0) {
				if (sh === 0 && leadVox) {
					activeForCue.push(leadVox);
				} else if (sh === showCueCount - 1) {
					activeForCue = stageInputs.slice(0, Math.min(stageInputs.length, 6));
				} else {
					var takeCnt = clamp(rng.int(2, Math.min(5, stageInputs.length)), 1, stageInputs.length);
					activeForCue = rng.shuffle(stageInputs).slice(0, takeCnt);
					if (leadVox && activeForCue.indexOf(leadVox) < 0 && sh % 2 === 1) {
						activeForCue[0] = leadVox;
					}
				}
			}
			var activeSet = {};
			for (var af = 0; af < activeForCue.length; af++) activeSet[activeForCue[af].ch] = true;

			var targetFaders = [];
			var unmutedIds = [];
			var mutedIds = [];
			for (var ai = 0; ai < stageInputs.length; ai++) {
				var stInp = stageInputs[ai];
				if (activeSet[stInp.ch]) {
					var tgtDb = stInp.cat === "vox" ? 0 : (stInp.cat === "drums" ? -2 : -4);
					actList.push({ type: "fader", ch: stInp.ch, db: tgtDb });
					actList.push({ type: "mute", ch: stInp.ch, mute: false });
					unmutedIds.push(stInp.ch);
					if (targetFaders.length < 4) {
						targetFaders.push({
							ch: stInp.ch,
							minDb: tgtDb - diff.faderTolDb,
							maxDb: tgtDb + diff.faderTolDb,
							label: stInp.name
						});
					}
				} else {
					actList.push({ type: "mute", ch: stInp.ch, mute: true });
					if (mutedIds.length < 4) mutedIds.push(stInp.ch);
				}
			}
			if (sh === 0) {
				actList.push({ type: "scene", preset: roomPresetId, audiencePct: audiencePct, listener: "foh" });
			}
			actList.push({ type: "marker", label: "Cue " + (sh + 3) + ": " + showTitle });

			var objList = [];
			if (unmutedIds.length > 0) {
				var featured = findInputMeta(tplStub, unmutedIds[0]);
				objList.push({
					id: cueId + "_live",
					text: "Bring up " + (featured ? featured.name : ("Ch " + (unmutedIds[0] + 1))) + " cleanly",
					xp: 35,
					rule: { type: "ch_unmuted", ch: unmutedIds[0] }
				});
			}
			if (scenSpec) {
				objList.push({
					id: cueId + "_scen",
					text: "Resolve live fault: " + scenSpec.title,
					xp: 45,
					rule: "scenarios_resolved"
				});
			} else {
				objList.push({
					id: cueId + "_gbf",
					text: "Maintain GBF margin & clean mix headroom",
					xp: 30,
					rule: "gbf_healthy"
				});
			}
			objList.push({ id: cueId + "_clip", text: "Keep mix free of clipping", xp: 25, rule: "no_clipping" });

			var cueObj = {
				id: cueId,
				t: cursor,
				duration: cueDur,
				phase: "show",
				ambienceProfile: isLively ? "show_lively" : "show_quiet",
				title: showTitle,
				description: (scenSpec
					? ("Live cue with injected fault — " + scenSpec.title + ". " + scenSpec.description)
					: ("Manage active channels (" + activeForCue.map(function (c) { return c.name; }).join(", ") + ") cleanly while maintaining GBF and headroom.")),
				narratorIntro: "Chapter " + (sh + 3) + ": " + showTitle + "." + (scenSpec ? (" Heads up — Stage Manager reports: " + scenSpec.title + "!") : (" Open " + activeForCue.map(function (c) { return c.name; }).join(", ") + " and ride dynamics cleanly.")),
				narratorComplete: showTitle + " wrapped cleanly!",
				objectives: objList,
				actions: actList,
				checklist: [
					"Confirm active channels sit inside target fader window",
					scenSpec ? ("Resolve fault: " + scenSpec.title) : "Watch open mic count (NOM <= " + diff.nomWarnCount + " preferred)",
					"Keep peak output <= " + diff.maxPeakDb + " dBFS"
				],
				coachTips: [
					"Keep unused mics muted to preserve GBF margin (-3 dB per doubling of open mics)",
					"Ride vocals subtly over instrument beds instead of pushing the master"
				],
				targets: {
					faders: targetFaders,
					muted: mutedIds,
					unmuted: unmutedIds.slice(0, 6),
					maxFeedbackEvents: diff.maxFeedbackEvents,
					minGbfDb: activeForCue.length >= diff.nomWarnCount ? diff.highNomGbfDb : diff.minGbfDb,
					maxClipCount: diff.maxClipCount,
					maxPeakDb: diff.maxPeakDb
				}
			};
			if (scenSpec) cueObj.scenarioId = scenSpec.id;
			cues.push(cueObj);
			cursor += cueDur;
		}

		// Phase 4: outro
		var outroDur = 45;
		var outroActions = [];
		for (var om = 0; om < inputs.length; om++) {
			if (walkinInp && inputs[om].ch === walkinInp.ch) continue;
			outroActions.push({ type: "mute", ch: inputs[om].ch, mute: true });
		}
		if (walkinInp) {
			outroActions.push({ type: "fader", ch: walkinInp.ch, db: -10 });
			outroActions.push({ type: "mute", ch: walkinInp.ch, mute: false });
		}
		outroActions.push({ type: "marker", label: "Outro: Closing & Walk-Out" });
		var outroObjectives = [
			{ id: "proc_outro_mute", text: "Mute all stage microphones cleanly", xp: 35, rule: "stage_mics_muted" }
		];
		if (walkinInp) {
			outroObjectives.push({ id: "proc_outro_bed", text: "Restore WalkIn music bed for house exit", xp: 30, rule: "walkin_clean" });
		} else {
			outroObjectives.push({ id: "proc_outro_gbf", text: "Keep room quiet and ring-free", xp: 25, rule: "gbf_healthy" });
		}
		cues.push({
			id: "closing_walkout",
			t: cursor,
			duration: outroDur,
			phase: "outro",
			ambienceProfile: "doors_murmur",
			title: "Closing & Walk-Out",
			description: "Mute all stage mics, restore house exit music, and complete the show report.",
			narratorIntro: "Final chapter! Mute every live stage mic, raise the walk-out music bed, and wrap the show cleanly.",
			narratorComplete: "Show wrapped! Excellent work on the " + arch.label + " desk.",
			objectives: outroObjectives,
			actions: outroActions,
			checklist: [
				"Verify all stage & podium mics are muted",
				"Hold walk-out bed cleanly until house clears",
				"Review final score report & resolved faults"
			],
			coachTips: [
				"Zero hot mics at walk-out prevents accidental backstage commentary over the PA"
			],
			targets: {
				faders: walkinInp ? [{ ch: walkinInp.ch, minDb: -10 - diff.faderTolDb, maxDb: -10 + diff.faderTolDb, label: walkinInp.name }] : [],
				muted: voxInputs.map(function (v) { return v.ch; }),
				unmuted: walkinInp ? [walkinInp.ch] : [],
				maxFeedbackEvents: diff.maxFeedbackEvents,
				minGbfDb: diff.minGbfDb,
				maxClipCount: diff.maxClipCount,
				maxPeakDb: diff.maxPeakDb
			}
		});

		var template = {
			id: tplId,
			name: name,
			procedural: true,
			seed: seedStr,
			archetype: archId,
			difficulty: diffId,
			category: arch.category,
			genre: arch.genre,
			genreTarget: arch.genre,
			description: arch.description + " [Seed " + seedStr + " · " + diff.label + "]",
			roomPreset: roomPresetId,
			room: roomObj,
			audiencePct: audiencePct,
			defaultListener: "foh",
			listeners: listeners,
			fohSpeakerId: fohSpeakerId,
			inputs: inputs,
			outputs: outputs,
			cues: cues,
			proceduralScenarios: proceduralScenarios
		};

		// Register generated scenarios so live runner cues resolve them immediately
		if (ns.show && ns.show.SCENARIOS && proceduralScenarios.length > 0) {
			hydrateTemplateScenarios(template);
		}

		return template;
	}

	// ---------------- Storage Cap & Orchestration Helpers ----------------
	function pruneStoredProceduralTemplates(keepIds) {
		if (!ns.show || typeof ns.show.listTemplates !== "function" || typeof ns.show.deleteCustomLayout !== "function") return 0;
		var keepSet = {};
		if (Array.isArray(keepIds)) {
			for (var ki = 0; ki < keepIds.length; ki++) {
				if (keepIds[ki]) keepSet[String(keepIds[ki])] = true;
			}
		}
		try {
			if (typeof ns.show.getRunner === "function") {
				var rState = ns.show.getRunner().getState();
				if (rState && rState.templateId) keepSet[rState.templateId] = true;
			}
		} catch (e) {}

		var procList = [];
		var all = ns.show.listTemplates();
		for (var i = 0; i < all.length; i++) {
			var t = all[i];
			if (!t || !t.id) continue;
			if (t.procedural === true || String(t.id).indexOf("proc_") === 0) {
				procList.push(t);
			}
		}
		if (procList.length <= MAX_STORED_PROCEDURAL_TEMPLATES) return 0;

		procList.sort(function (a, b) {
			var ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
			var tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
			if (!Number.isFinite(ta)) ta = 0;
			if (!Number.isFinite(tb)) tb = 0;
			return ta - tb;
		});

		var pruned = 0;
		var remaining = procList.length;
		for (var pi = 0; pi < procList.length && remaining > MAX_STORED_PROCEDURAL_TEMPLATES; pi++) {
			var cand = procList[pi];
			if (keepSet[cand.id]) continue;
			if (ns.show.deleteCustomLayout(cand.id)) {
				pruned++;
				remaining--;
			}
		}
		return pruned;
	}

	function generateAndLoadProceduralShow(opts, ctx) {
		if (!ns.show) throw new Error("SF.show is not available");
		var o = opts || {};
		var genOpts = Object.assign({}, o);
		if (ctx && !genOpts.ctx) genOpts.ctx = ctx;

		var template = generateProceduralShow(genOpts);
		var validation = typeof ns.show.validateTemplate === "function"
			? ns.show.validateTemplate(template)
			: { valid: true, errors: [], warnings: [] };

		var saved = typeof ns.show.saveCustomLayout === "function"
			? ns.show.saveCustomLayout(template)
			: template;

		pruneStoredProceduralTemplates([saved.id]);
		hydrateTemplateScenarios(saved);

		var runner = o.runner || (typeof ns.show.getRunner === "function" ? ns.show.getRunner() : null);
		var state = runner && typeof runner.load === "function"
			? runner.load(saved.id, { apply: true })
			: null;

		return {
			template: saved,
			validation: validation,
			state: state
		};
	}

	function triggerRandomProceduralScenario(opts, runner) {
		if (!ns.show || !ns.show.SCENARIOS) throw new Error("SF.show.SCENARIOS is not available");
		var o = opts || {};
		var r = runner || (typeof ns.show.getRunner === "function" ? ns.show.getRunner() : null);
		if (!r || typeof r.triggerScenario !== "function") {
			throw new Error("Active show runner not available");
		}
		var rState = typeof r.getState === "function" ? r.getState() : null;
		var tpl = o.template || (rState && rState.template) || null;
		var difficulty = o.difficulty || (tpl && tpl.difficulty) || "pro";

		var activeFaultTypes = Array.isArray(o.avoidFaultTypes) ? o.avoidFaultTypes.slice() : [];
		if (rState && rState.scenarios && Array.isArray(rState.scenarios.active)) {
			for (var i = 0; i < rState.scenarios.active.length; i++) {
				var act = rState.scenarios.active[i];
				if (!act) continue;
				var ft = act.faultType || (ns.show.SCENARIOS[act.id] && ns.show.SCENARIOS[act.id].faultType);
				if (ft && activeFaultTypes.indexOf(ft) < 0) activeFaultTypes.push(ft);
			}
		}

		var hasExplicitSeed = o.seed !== undefined && o.seed !== null && String(o.seed).trim() !== "";
		var seedStr = hasExplicitSeed ? String(o.seed).trim() : randomSeed();
		var uniqueSalt = hasExplicitSeed ? (o.uniqueSalt || undefined) : (Date.now().toString(36) + "_" + (++_dynamicSeq));

		var gen = generateProceduralScenario({
			seed: seedStr,
			faultType: o.faultType,
			template: tpl,
			difficulty: difficulty,
			avoidFaultTypes: activeFaultTypes,
			ctx: o.ctx || null,
			uniqueSalt: uniqueSalt
		});
		var scenario = registerProceduralScenario(gen.spec);
		var nextState = r.triggerScenario(scenario.id, o.triggerOpts);
		var entry = null;
		if (nextState && nextState.scenarios && Array.isArray(nextState.scenarios.active)) {
			for (var ei = 0; ei < nextState.scenarios.active.length; ei++) {
				if (nextState.scenarios.active[ei] && nextState.scenarios.active[ei].id === scenario.id) {
					entry = nextState.scenarios.active[ei];
					break;
				}
			}
		}
		return {
			scenario: scenario,
			entry: entry,
			state: nextState
		};
	}

	// ---------------- Public API & Mirror onto SF.show ----------------
	var api = {
		PROCEDURAL_ARCHETYPES: PROCEDURAL_ARCHETYPES,
		PROCEDURAL_DIFFICULTIES: PROCEDURAL_DIFFICULTIES,
		PROCEDURAL_FAULT_TYPES: PROCEDURAL_FAULT_TYPES,
		randomSeed: randomSeed,
		generateProceduralShow: generateProceduralShow,
		generateProceduralScenario: generateProceduralScenario,
		registerProceduralScenario: registerProceduralScenario,
		hydrateTemplateScenarios: hydrateTemplateScenarios,
		generateAndLoadProceduralShow: generateAndLoadProceduralShow,
		triggerRandomProceduralScenario: triggerRandomProceduralScenario
	};

	ns.procedural = api;
	if (ns.show && typeof ns.show === "object") {
		ns.show.PROCEDURAL_ARCHETYPES = PROCEDURAL_ARCHETYPES;
		ns.show.PROCEDURAL_DIFFICULTIES = PROCEDURAL_DIFFICULTIES;
		ns.show.PROCEDURAL_FAULT_TYPES = PROCEDURAL_FAULT_TYPES;
		ns.show.randomSeed = randomSeed;
		ns.show.generateProceduralShow = generateProceduralShow;
		ns.show.generateProceduralScenario = generateProceduralScenario;
		ns.show.registerProceduralScenario = registerProceduralScenario;
		ns.show.hydrateTemplateScenarios = hydrateTemplateScenarios;
		ns.show.generateAndLoadProceduralShow = generateAndLoadProceduralShow;
		ns.show.triggerRandomProceduralScenario = triggerRandomProceduralScenario;
	}

	hydrateStoredProceduralTemplates();
})(SF);
