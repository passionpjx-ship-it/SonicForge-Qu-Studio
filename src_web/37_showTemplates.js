// src_web/37_showTemplates.js — SonicForge Qu Studio v2.2 Practice Show Templates & Run of Show Runner
// Flat-concatenated script (NO import/export). Registers SF.show.
var SF = globalThis.SF = globalThis.SF || {};

(function initShowTemplates(ns) {
	var STORAGE_KEY = "sonicforge_show_state_v1";
	var CUSTOM_LAYOUTS_STORAGE_KEY = "sonicforge_show_custom_layouts_v1";
	var DEFAULT_TICK_MS = 250;
	var SCHEMA_VERSION = "sonicforge.show/1";

	var VALID_BUS_KEYS = [
		"LR", "M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10",
		"FX1", "FX2", "FX3", "FX4", "GRP1", "GRP2", "MTX1", "MTX2"
	];
	var VALID_BUS_SET = {};
	for (var bi = 0; bi < VALID_BUS_KEYS.length; bi++) VALID_BUS_SET[VALID_BUS_KEYS[bi]] = true;

	var VALID_ACTION_TYPES = {
		fader: true,
		mute: true,
		bus_fader: true,
		bus_mute: true,
		send: true,
		hpf: true,
		peq: true,
		comp: true,
		pan: true,
		lr_assign: true,
		source: true,
		scene: true,
		marker: true
	};

	// Nearest existing transducer fallback when Shure lav IDs aren't loaded yet.
	var MIC_FALLBACKS = {
		shure_mx150: "c414_omni",
		shure_mx150c: "sm58",
		shure_mx153: "km184",
		shure_wl93: "km184",
		shure_wl183: "c414_omni",
		shure_wl184: "beta58a",
		shure_wl185: "sm58",
		shure_tl47: "c414_omni",
		shure_tl48: "c414_omni",
		shure_tl45: "c414_omni",
		shure_mx412d: "sm58",
		shure_mx418d: "beta58a",
		direct_line: "pzm_boundary",
		di_box: "pzm_boundary",
		playback_stereo: "pzm_boundary"
	};

	var CATEGORY_COLORS = {
		vox: "#F59E0B",
		drums: "#22A7F0",
		bass: "#8B5CF6",
		inst: "#10B981",
		fx: "#94A3B8",
		none: "#64748B"
	};

	var DEFAULT_GENRE = "Acoustic / Vocal";
	var CUSTOM_RIG_TEMPLATE_ID = "current_rig_custom";
	var DEFAULT_AMBIENCE_LEVEL_DB = -34;
	var AMBIENCE_PROFILES = ["hvac_empty", "doors_murmur", "show_quiet", "show_lively"];
	var VALID_AMBIENCE_SET = {
		hvac_empty: true,
		doors_murmur: true,
		show_quiet: true,
		show_lively: true
	};
	var VALID_PHASE_SET = {
		placement: true,
		soundcheck: true,
		doors: true,
		show: true,
		outro: true
	};
	var PHASE_META = {
		idle: { label: "PROLOGUE: STANDBY", order: 0 },
		placement: { label: "PHASE 0: SPEAKER & MIC PLACEMENT", order: 0 },
		soundcheck: { label: "PHASE 1: SOUND CHECK", order: 1 },
		doors: { label: "PHASE 2: DOORS OPEN", order: 2 },
		show: { label: "PHASE 3: LIVE SHOW", order: 3 },
		outro: { label: "PHASE 4: OUTRO", order: 4 },
		completed: { label: "EPILOGUE", order: 5 }
	};
	var SPEAKER_FALLBACKS = {
		qsc_k12_2: "point_12_2way",
		qsc_kla12: "line_array_2x10",
		qsc_ks118: "sub_18",
		jbl_srx815p: "point_12_2way",
		jbl_vtx_a8: "line_array_2x10",
		jbl_eon712: "point_12_2way",
		jbl_srx828sp: "sub_dual18",
		jbl_prx912_wedge: "wedge_coax12"
	};
	var MONITOR_BUS_SET = {
		M1: true,
		M2: true,
		M3: true,
		M4: true,
		M5_6: true,
		M7_8: true,
		M9_10: true
	};
	var DELAY_FILL_BUS_SET = {
		MTX1: true,
		MTX2: true,
		GRP1: true,
		GRP2: true
	};
	var customTemplates = {};

	function isFiniteNum(v) {
		return typeof v === "number" && Number.isFinite(v);
	}

	function clamp(v, lo, hi) {
		return Math.max(lo, Math.min(hi, v));
	}

	function deepClone(val) {
		if (val == null || typeof val !== "object") return val;
		try {
			return JSON.parse(JSON.stringify(val));
		} catch (e) {
			return val;
		}
	}

	function round1(v) {
		return Math.round((Number(v) || 0) * 10) / 10;
	}

	function normalizeAmbienceProfile(profile, fallback) {
		var p = String(profile || "");
		if (VALID_AMBIENCE_SET[p]) return p;
		var fb = String(fallback || "hvac_empty");
		return VALID_AMBIENCE_SET[fb] ? fb : "hvac_empty";
	}

	function normalizeAmbienceLevel(levelDb, fallback) {
		var raw = isFiniteNum(levelDb) ? levelDb : (isFiniteNum(fallback) ? fallback : DEFAULT_AMBIENCE_LEVEL_DB);
		return clamp(round1(raw), -60, -18);
	}

	function defaultAmbienceForPhase(phase) {
		if (phase === "placement" || phase === "soundcheck") return "hvac_empty";
		if (phase === "doors" || phase === "outro") return "doors_murmur";
		return "show_quiet";
	}

	function formatTime(sec) {
		var s = Math.max(0, Math.floor(Number(sec) || 0));
		var mins = Math.floor(s / 60);
		var rem = s % 60;
		return String(mins).padStart(2, "0") + ":" + String(rem).padStart(2, "0");
	}

	function escapeHtml(str) {
		return String(str == null ? "" : str)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	function escapeCsvCell(val) {
		var s = String(val == null ? "" : val);
		if (/[",\r\n]/.test(s)) {
			return '"' + s.replace(/"/g, '""') + '"';
		}
		return s;
	}

	function scoreToGradeLocal(score) {
		if (ns.score && typeof ns.score.scoreToGrade === "function") {
			return ns.score.scoreToGrade(score);
		}
		var n = clamp(Number(score) || 0, 0, 100);
		if (n >= 97) return "A+";
		if (n >= 93) return "A";
		if (n >= 90) return "A-";
		if (n >= 87) return "B+";
		if (n >= 83) return "B";
		if (n >= 80) return "B-";
		if (n >= 77) return "C+";
		if (n >= 73) return "C";
		if (n >= 70) return "C-";
		if (n >= 60) return "D";
		return "F";
	}

	function getCtxSafe(explicitCtx) {
		if (explicitCtx) return explicitCtx;
		if (typeof ns.getCtx === "function") return ns.getCtx();
		return ns.ctx || null;
	}

	function getStorage(explicitStorage) {
		if (explicitStorage) return explicitStorage;
		if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
			return localStorage;
		}
		return null;
	}

	function readPersistedState(explicitStorage) {
		var st = getStorage(explicitStorage);
		if (!st) return null;
		try {
			var raw = st.getItem(STORAGE_KEY);
			if (!raw) return null;
			var parsed = JSON.parse(raw);
			return (parsed && typeof parsed === "object") ? parsed : null;
		} catch (e) {
			return null;
		}
	}

	function writePersistedState(data, explicitStorage) {
		var st = getStorage(explicitStorage);
		if (!st) return false;
		try {
			st.setItem(STORAGE_KEY, JSON.stringify(data));
			return true;
		} catch (e) {
			return false;
		}
	}

	function readCustomLayouts(explicitStorage) {
		var st = getStorage(explicitStorage);
		if (!st) return {};
		try {
			var raw = st.getItem(CUSTOM_LAYOUTS_STORAGE_KEY);
			if (!raw) return {};
			var parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) {
				var map = {};
				for (var i = 0; i < parsed.length; i++) {
					if (parsed[i] && parsed[i].id) map[parsed[i].id] = parsed[i];
				}
				return map;
			}
			return (parsed && typeof parsed === "object") ? parsed : {};
		} catch (e) {
			return {};
		}
	}

	function writeCustomLayouts(layoutsMap, explicitStorage) {
		var st = getStorage(explicitStorage);
		if (!st) return false;
		try {
			st.setItem(CUSTOM_LAYOUTS_STORAGE_KEY, JSON.stringify(layoutsMap || {}));
			return true;
		} catch (e) {
			return false;
		}
	}

	function syncCustomLayoutsFromStorage(explicitStorage) {
		var loaded = readCustomLayouts(explicitStorage);
		for (var id in loaded) {
			if (Object.prototype.hasOwnProperty.call(loaded, id) && loaded[id] && loaded[id].id) {
				customTemplates[id] = loaded[id];
			}
		}
	}

	function getMicsDb() {
		return (ns.acoustics && ns.acoustics.MICS && typeof ns.acoustics.MICS === "object")
			? ns.acoustics.MICS
			: null;
	}

	function resolveMicMeta(micId) {
		var requested = String(micId || "sm58");
		var mics = getMicsDb();
		if (mics && mics[requested]) {
			return { requestedId: requested, resolvedId: requested, usedFallback: false, mic: mics[requested] };
		}
		var fb = MIC_FALLBACKS[requested] || "sm58";
		if (mics && mics[fb]) {
			return { requestedId: requested, resolvedId: fb, usedFallback: true, mic: mics[fb] };
		}
		if (mics && mics.sm58) {
			return { requestedId: requested, resolvedId: "sm58", usedFallback: requested !== "sm58", mic: mics.sm58 };
		}
		if (mics && mics.km184) {
			return { requestedId: requested, resolvedId: "km184", usedFallback: requested !== "km184", mic: mics.km184 };
		}
		return { requestedId: requested, resolvedId: fb, usedFallback: requested !== fb, mic: null };
	}

	function resolveMicId(micId) {
		return resolveMicMeta(micId).resolvedId;
	}

	function getFactorySource(sourceId) {
		if (!ns.sources) return null;
		if (typeof ns.sources.getFactory === "function") {
			var found = ns.sources.getFactory(sourceId);
			if (found) return found;
		}
		if (Array.isArray(ns.sources.FACTORY)) {
			for (var i = 0; i < ns.sources.FACTORY.length; i++) {
				if (ns.sources.FACTORY[i] && ns.sources.FACTORY[i].id === sourceId) {
					return ns.sources.FACTORY[i];
				}
			}
		}
		return null;
	}

	function getLibraryItem(sourceId) {
		if (!ns.library || !sourceId) return null;
		if (typeof ns.library.getItem === "function") {
			var item = ns.library.getItem(sourceId);
			if (item) return item;
		}
		if (typeof ns.library.list === "function") {
			try {
				var all = ns.library.list({ includeUser: true, includeFactory: true });
				if (Array.isArray(all)) {
					for (var i = 0; i < all.length; i++) {
						if (all[i] && all[i].id === sourceId) return all[i];
					}
				}
			} catch (e) {}
		}
		return null;
	}

	function getCustomLibraryItems() {
		if (!ns.library || typeof ns.library.list !== "function") return [];
		try {
			var items = ns.library.list({ includeUser: true, includeFactory: false });
			return Array.isArray(items) ? items.filter(function (it) { return it && it.id && it.isFactory !== true; }) : [];
		} catch (e) {
			return [];
		}
	}

	function buildSyncSpecFromLibraryItem(item) {
		if (!item || typeof item !== "object") return null;
		var proc = (item.procedural && typeof item.procedural === "object") ? item.procedural : null;
		var isProc = Boolean(proc || item.engine || item.kind === "procedural" || item.kind === "voice");
		if (isProc) {
			return {
				id: item.id,
				name: item.name || item.id,
				kind: "procedural",
				category: item.category || "other",
				engine: (proc && proc.engine) || item.engine || (item.kind === "voice" ? "formant_voice" : "warm_pad"),
				params: deepClone((proc && proc.params) || item.params || {}),
				gainDb: isFiniteNum(item.gainDb) ? item.gainDb : 0,
				loop: deepClone(item.loop || { enabled: true, start: 0, end: 1 }),
				isFactory: Boolean(item.isFactory)
			};
		}
		return {
			id: item.id,
			name: item.name || item.id,
			kind: item.kind === "instrument" ? "instrument" : "buffer",
			category: item.category || "other",
			libraryId: item.id,
			sampleRate: item.sampleRate || 48000,
			rootNote: item.rootNote,
			gainDb: isFiniteNum(item.gainDb) ? item.gainDb : 0,
			loop: deepClone(item.loop || { enabled: true, start: 0, end: 1 }),
			isFactory: false
		};
	}

	function resolveSource(sourceIdOrSpec) {
		if (sourceIdOrSpec && typeof sourceIdOrSpec === "object") {
			var directId = String(sourceIdOrSpec.id || sourceIdOrSpec.libraryId || "direct_source");
			var directFactory = getFactorySource(directId);
			var directIsCustom = sourceIdOrSpec.isFactory === false || !directFactory;
			return {
				requestedId: directId,
				resolvedId: directId,
				found: true,
				isCustom: directIsCustom,
				origin: directFactory && sourceIdOrSpec.isFactory !== false ? "factory" : "direct",
				source: sourceIdOrSpec,
				libraryItem: sourceIdOrSpec.libraryId ? getLibraryItem(sourceIdOrSpec.libraryId) : null,
				spec: deepClone(sourceIdOrSpec)
			};
		}
		var requested = String(sourceIdOrSpec || "");
		if (!requested) {
			return { requestedId: "", resolvedId: "", found: false, isCustom: false, origin: "missing", source: null, libraryItem: null, spec: null };
		}
		// Check SF.library first for user/custom items so overrides & custom uploads take priority
		var libItem = getLibraryItem(requested);
		if (libItem && libItem.isFactory === false) {
			return {
				requestedId: requested,
				resolvedId: libItem.id,
				found: true,
				isCustom: true,
				origin: "library",
				source: libItem,
				libraryItem: libItem,
				spec: buildSyncSpecFromLibraryItem(libItem)
			};
		}
		var src = getFactorySource(requested);
		if (src) {
			return {
				requestedId: requested,
				resolvedId: src.id,
				found: true,
				isCustom: false,
				origin: "factory",
				source: src,
				libraryItem: libItem || null,
				spec: {
					id: src.id,
					name: src.name,
					kind: src.kind || "procedural",
					category: src.category || "other",
					engine: src.engine || "warm_pad",
					params: deepClone(src.params || {}),
					gainDb: 0,
					loop: { enabled: true, start: 0, end: 1 }
				}
			};
		}
		if (libItem) {
			return {
				requestedId: requested,
				resolvedId: libItem.id,
				found: true,
				isCustom: libItem.isFactory !== true,
				origin: libItem.isFactory === true ? "factory" : "library",
				source: libItem,
				libraryItem: libItem,
				spec: buildSyncSpecFromLibraryItem(libItem)
			};
		}
		return {
			requestedId: requested,
			resolvedId: requested,
			found: false,
			isCustom: false,
			origin: "missing",
			source: null,
			libraryItem: null,
			spec: null
		};
	}

	function applyResolvedSourceToStrip(ctx, ch, sourceIdOrSpec) {
		var srcMeta = resolveSource(sourceIdOrSpec);
		if (ctx && typeof ctx.setStripSource === "function" && srcMeta.spec) {
			ctx.setStripSource(ch, srcMeta.spec);
			if (srcMeta.origin === "library" && srcMeta.libraryItem && ns.library && typeof ns.library.resolveToSourceSpec === "function") {
				try {
					var maybePromise = ns.library.resolveToSourceSpec(srcMeta.libraryItem, {
						audioContext: ctx.engine && ctx.engine.ctx ? ctx.engine.ctx : undefined
					});
					if (maybePromise && typeof maybePromise.then === "function") {
						maybePromise.then(function (resolvedSpec) {
							if (resolvedSpec && typeof ctx.setStripSource === "function") {
								ctx.setStripSource(ch, resolvedSpec);
							}
						}).catch(function () {});
					}
				} catch (e) {}
			}
		}
		return srcMeta;
	}

	// ---------------- Template Definitions ----------------
	var TEMPLATES = {
		corporate_conference: {
			id: "corporate_conference",
			name: "Corporate Keynote & Panel",
			category: "corporate",
			genreTarget: "Acoustic / Vocal",
			description: "Hotel ballroom conference with MC lav & backup handheld, keynote earset + video roll-in, 4-mic executive panel with mix-minus, live Q&A runner/audience mics, awards sting, and closing walk-out.",
			roomPreset: "ballroom",
			audiencePct: 75,
			defaultListener: "foh",
			listeners: {
				foh: { x: 0, y: 1.65, z: 7.5, yaw: 0 },
				wedge: { x: 0, y: 2.55, z: -11.9, yaw: Math.PI },
				balcony: { x: 0, y: 5.2, z: 13.8, yaw: 0 },
				custom: { x: 5.5, y: 1.65, z: 11.2, yaw: 0.15 }
			},
			inputs: [
				{
					ch: 0, name: "MC Lav", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_baritone_spoken", micId: "shure_mx150",
					gain: 24, phantom: true, pad: false, hpf: true, hpfHz: 110, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -1.8, y: 1.65, z: -11.7 },
					roleNote: "Primary MC omni headset/lav (chest/collar)",
					sends: {
						M1: { db: -20, pre: true, assigned: true },
						M2: { db: -12, pre: true, assigned: true },
						M3: { db: -22, pre: true, assigned: true },
						FX1: { db: -24, pre: false, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: -8, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 1, name: "Podium", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_baritone_spoken", micId: "shure_mx412d", pushToTalk: true,
					gain: 26, phantom: true, pad: false, hpf: true, hpfHz: 120, pan: 0, lrAssign: true,
					fader: -6, mute: true, stagePos: { x: -1.2, y: 1.35, z: -11.4 },
					roleNote: "Shure MX412D/C Push-to-Talk podium gooseneck mic",
					sends: {
						M1: { db: -18, pre: true, assigned: true },
						M2: { db: -12, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 2, name: "Keynote", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_soprano", micId: "shure_mx153",
					gain: 26, phantom: true, pad: false, hpf: true, hpfHz: 120, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 0, y: 1.65, z: -11.7 },
					roleNote: "Keynote presenter earset omni",
					sends: {
						M1: { db: -22, pre: true, assigned: true },
						M2: { db: -12, pre: true, assigned: true },
						M3: { db: -16, pre: true, assigned: true },
						FX1: { db: -22, pre: false, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 3, name: "Panel 1", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_tenor", micId: "shure_wl185",
					gain: 28, phantom: true, pad: false, hpf: true, hpfHz: 110, pan: -0.35, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -3.0, y: 1.35, z: -12.0 },
					roleNote: "Panelist 1 cardioid lavalier",
					sends: {
						M4: { db: -10, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 4, name: "Panel 2", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_soprano", micId: "shure_wl184",
					gain: 27, phantom: true, pad: false, hpf: true, hpfHz: 120, pan: -0.12, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -1.0, y: 1.35, z: -12.0 },
					roleNote: "Panelist 2 supercardioid lavalier",
					sends: {
						M4: { db: -10, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 5, name: "Panel 3", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_baritone_spoken", micId: "shure_tl47",
					gain: 26, phantom: true, pad: false, hpf: true, hpfHz: 100, pan: 0.12, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 1.0, y: 1.35, z: -12.0 },
					roleNote: "Panelist 3 TwinPlex omni lav",
					sends: {
						M4: { db: -10, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 6, name: "Panel 4", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_tenor", micId: "shure_wl93",
					gain: 28, phantom: true, pad: false, hpf: true, hpfHz: 115, pan: 0.35, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 3.0, y: 1.35, z: -12.0 },
					roleNote: "Panelist 4 sub-mini omni lav",
					sends: {
						M4: { db: -10, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 7, name: "QA Run", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_baritone_spoken", micId: "sm58",
					gain: 26, phantom: false, pad: false, hpf: true, hpfHz: 100, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 4.5, y: 1.55, z: 2.0 },
					roleNote: "Audience handheld runner mic",
					sends: {
						M1: { db: -24, pre: true, assigned: true },
						M4: { db: -12, pre: true, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 8, name: "Aud Mic", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_choir_ensemble", micId: "c414_cardioid",
					gain: 30, phantom: true, pad: false, hpf: true, hpfHz: 120, pan: 0, lrAssign: false,
					fader: -60, mute: true, stagePos: { x: -4.0, y: 2.4, z: 3.5 },
					roleNote: "Stream/record room ambiance mic (OFF in PA!)",
					sends: {
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 9, name: "WalkIn", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true,
					gain: 14, phantom: false, pad: false, hpf: true, hpfHz: 40, pan: 0, lrAssign: true,
					fader: -12, mute: false, stagePos: { x: 6.5, y: 1.0, z: -12.5 },
					roleNote: "House walk-in & walk-out music bed (closed-loop line)",
					sends: {
						M2: { db: -18, pre: true, assigned: true },
						GRP2: { db: 0, pre: false, assigned: true },
						MTX1: { db: -12, pre: false, assigned: true },
						MTX2: { db: -12, pre: false, assigned: true }
					}
				},
				{
					ch: 10, name: "Laptop", cat: "fx", color: CATEGORY_COLORS.fx,
					sourceId: "keys_epiano", micId: "direct_line", inputType: "line", closedLoop: true,
					gain: 12, phantom: false, pad: true, hpf: true, hpfHz: 40, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 6.5, y: 1.0, z: -11.5 },
					roleNote: "Keynote laptop / video roll-in DI (closed-loop line)",
					sends: {
						M1: { db: -14, pre: true, assigned: true },
						M2: { db: -14, pre: true, assigned: true },
						GRP2: { db: 0, pre: false, assigned: true },
						MTX1: { db: -6, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 11, name: "Sting", cat: "fx", color: CATEGORY_COLORS.fx,
					sourceId: "brass_stab", micId: "playback_stereo", inputType: "line", closedLoop: true,
					gain: 16, phantom: false, pad: true, hpf: true, hpfHz: 60, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 6.5, y: 1.0, z: -10.5 },
					roleNote: "Awards playback sting / fanfare (closed-loop line)",
					sends: {
						M1: { db: -16, pre: true, assigned: true },
						GRP2: { db: 0, pre: false, assigned: true },
						MTX1: { db: -8, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				}
			],
			outputs: [
				{ bus: "LR", label: "Main Ballroom PA", fader: -2, mute: false },
				{ bus: "M1", label: "Stage Wedge", fader: -6, mute: false },
				{ bus: "M2", label: "Greenroom Feed", fader: -4, mute: false },
				{ bus: "M3", label: "Podium Mon", fader: -8, mute: false },
				{ bus: "M4", label: "Panel Mix-Minus", fader: -4, mute: false },
				{ bus: "FX1", label: "Subtle Plate", fader: -14, mute: false },
				{ bus: "GRP1", label: "Vox Group", fader: 0, mute: false },
				{ bus: "GRP2", label: "Playback Grp", fader: 0, mute: false },
				{ bus: "MTX1", label: "Overflow / Delay", fader: -4, mute: false, delayEnabled: true, delayMs: 42 },
				{ bus: "MTX2", label: "Stream / Rec", fader: 0, mute: false }
			],
			cues: [
				{
					id: "rig_placement",
					t: 0,
					duration: 45,
					phase: "placement",
					ambienceProfile: "hvac_empty",
					title: "Phase 0: Speaker & Mic Placement",
					description: "Select and position FOH mains (QSC K12.2 / KS118), aim stage wedges away from podium/lav pickup, and verify worn lav & Shure MX412D podium mic placement before soundcheck.",
					narratorIntro: "Phase 0: Speaker & Mic Placement. Position your FOH mains, aim stage wedges, and verify worn lav & podium mic placements before soundcheck begins.",
					narratorComplete: "Rig placement locked in! FOH mains, stage wedges, and presenter mics are positioned cleanly for soundcheck.",
					objectives: [
						{ id: "corp_place_foh", text: "Select & position FOH mains and subs for the ballroom", xp: 30, rule: "placement_foh_ready" },
						{ id: "corp_place_wedges", text: "Position & aim stage wedges away from podium/lav nulls", xp: 30, rule: "placement_wedges_ready" },
						{ id: "corp_place_mics", text: "Place & verify worn lavaliers and Shure PTT podium mic", xp: 30, rule: "placement_mics_ready" }
					],
					actions: [
						{ type: "scene", preset: "ballroom", audiencePct: 0, listener: "foh" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "marker", label: "Cue 0: Speaker & Mic Placement" }
					],
					checklist: [
						"Select FOH speaker model (QSC K12.2 or JBL) & verify splay/aim",
						"Aim M1/M3 stage wedges toward presenter null",
						"Confirm worn lavalier chest/earset and podium gooseneck positions"
					],
					coachTips: [
						"Aim stage wedges into the cardioid/supercardioid null of the podium mic to maximize GBF",
						"Use Apply Recommended Placement or adjust individual speakers/mics in the Placement Card"
					],
					targets: {
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "soundcheck",
					t: 45,
					duration: 75,
					phase: "soundcheck",
					timeLimitSec: 75,
					ambienceProfile: "hvac_empty",
					title: "Pre-Doors Sound Check (Timed)",
					description: "Limited-time 75s check before doors open. Read each vocal/presenter mic one at a time in the empty ballroom (check HPF, preamp gain & GBF margin), then park all stage mics safely muted.",
					narratorIntro: "Chapter 1 begins in the empty ballroom. Stage Manager calls 75 seconds to doors! Line-check every speech and podium mic one by one, engage HPF on all vocals, and guard your GBF margin.",
					narratorComplete: "Soundcheck complete! Every presenter mic is rung out, HPF is locked, and the stage is parked safely muted.",
					objectives: [
						{ id: "sc_read_all", text: "Read all stage mics before the 75s clock expires", xp: 50, rule: "soundcheck_all_read" },
						{ id: "sc_hpf_vox", text: "Engage HPF on all speech & lavalier channels", xp: 30, rule: "hpf_speech_engaged" },
						{ id: "sc_gbf_ok", text: "Keep GBF margin healthy (no ring alert)", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "scene", preset: "ballroom", audiencePct: 10, listener: "wedge" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "mute", ch: 9, mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ id: "mute_podium", type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 6, mute: true },
						{ type: "mute", ch: 7, mute: true },
						{ type: "mute", ch: 8, mute: true },
						{ type: "mute", ch: 10, mute: true },
						{ type: "mute", ch: 11, mute: true },
						{ type: "hpf", ch: 0, enabled: true, hz: 110 },
						{ type: "hpf", ch: 1, enabled: true, hz: 120 },
						{ type: "hpf", ch: 2, enabled: true, hz: 120 },
						{ type: "hpf", ch: 3, enabled: true, hz: 110 },
						{ type: "hpf", ch: 4, enabled: true, hz: 120 },
						{ type: "hpf", ch: 5, enabled: true, hz: 100 },
						{ type: "hpf", ch: 6, enabled: true, hz: 115 },
						{ type: "hpf", ch: 7, enabled: true, hz: 100 },
						{ type: "hpf", ch: 8, enabled: true, hz: 120 },
						{ type: "marker", label: "Cue 1: Pre-Doors Sound Check (75s)" }
					],
					checklist: [
						"Read every vocal/presenter mic one at a time before the 75s clock expires",
						"Verify HPF (100–120 Hz) is engaged on all speech & lavalier channels",
						"Confirm zero feedback ring against M1/M3 wedges and mute all mics before doors"
					],
					coachTips: [
						"Mute the previous talker before opening the next mic to keep NOM = 1 during check",
						"An empty ballroom has longer RT60 than showtime — don't over-cut warmth at 250 Hz"
					],
					targets: {
						requireMicCheck: true,
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "doors_walkin",
					t: 120,
					duration: 45,
					phase: "doors",
					ambienceProfile: "doors_murmur",
					title: "Doors & Walk-In Music",
					description: "Hold warm walk-in music bed while guests seat. Keep all speech mics muted and verify delay matrix alignment and stream feed.",
					narratorIntro: "House doors swing wide! Guests file into the ballroom. Hold the walk-in bed cleanly while keeping every stage mic muted.",
					narratorComplete: "Ballroom is seated and warm. Ready to hand the floor to our MC!",
					objectives: [
						{ id: "doors_bed", text: "Hold WalkIn music bed cleanly in Main LR", xp: 30, rule: "walkin_clean" },
						{ id: "doors_muted", text: "Keep all stage & podium mics muted during doors", xp: 40, rule: "stage_mics_muted" }
					],
					actions: [
						{ type: "scene", preset: "ballroom", audiencePct: 70, listener: "foh" },
						{ type: "bus_mute", bus: "FX1", mute: false },
						{ type: "fader", ch: 9, db: -12 },
						{ type: "mute", ch: 9, mute: false },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 6, mute: true },
						{ type: "mute", ch: 7, mute: true },
						{ type: "mute", ch: 8, mute: true },
						{ type: "mute", ch: 10, mute: true },
						{ type: "mute", ch: 11, mute: true },
						{ type: "marker", label: "Cue 2: Doors & Walk-In Music" }
					],
					checklist: [
						"Confirm all 9 vocal/audience mics are muted at doors",
						"Check MTX1 overflow delay (42 ms) matches ballroom back row",
						"Verify greenroom feed (M2) and stream matrix (MTX2) receive music bed"
					],
					coachTips: [
						"Keep walk-in around 70–75 dB SPL so attendees can converse easily",
						"Do a silent RF/line-check in PAFL before unmuting the MC"
					],
					targets: {
						faders: [{ ch: 9, minDb: -18, maxDb: -6, label: "WalkIn" }],
						muted: [0, 2, 3, 4, 5, 6],
						unmuted: [9],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5,
						targetSplDb: [64, 82]
					}
				},
				{
					id: "welcome_mc",
					t: 165,
					duration: 50,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Welcome & MC Intro",
					description: "Fade walk-in bed down cleanly and open the MC Shure MX150 omni lav/headset. Keep Podium PTT mic ready.",
					narratorIntro: "Showtime! House lights dim. Dip the walk-in bed, open the MC Lav, and keep the Shure MX412D Podium PTT mic ready for announcements.",
					narratorComplete: "MC welcome landed crisply over the dipped bed. Keynote presenter approaches the stage.",
					objectives: [
						{ id: "mc_live", text: "Unmute MC Lav (Ch 1) for opening welcome", xp: 35, rule: { type: "ch_unmuted", ch: 0 } },
						{ id: "mc_dip_walkin", text: "Dip WalkIn bed below -18 dB or mute", xp: 30, rule: "walkin_dipped" },
						{ id: "mc_gbf", text: "Maintain clean GBF margin", xp: 25, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "fader", ch: 9, db: -26 },
						{ type: "hpf", ch: 0, enabled: true, hz: 110 },
						{ type: "fader", ch: 0, db: 0 },
						{ type: "mute", ch: 0, mute: false },
						{ type: "send", ch: 0, bus: "M1", db: -20, pre: true, assigned: true },
						{ type: "send", ch: 0, bus: "FX1", db: -26, pre: false, assigned: true },
						{ type: "fader", ch: 1, db: -6 },
						{ type: "mute", ch: 1, mute: true },
						{ type: "marker", label: "Cue 3: Welcome & MC Intro" }
					],
					checklist: [
						"Confirm MC MX150 lav sits centered with minimal clothing rustle",
						"Ride walk-in music smoothly under first sentence",
						"Verify Podium PTT mic (Ch 2) is phantom-powered and ready"
					],
					coachTips: [
						"Omni lavs have zero proximity effect, so chest bump sits at 150–300 Hz",
						"Avoid over-sends to stage wedge (M1) on omni lavs — GBF drops quickly"
					],
					targets: {
						faders: [
							{ ch: 0, minDb: -5, maxDb: 4, label: "MC Lav" },
							{ ch: 9, minDb: -40, maxDb: -18, label: "WalkIn" }
						],
						muted: [1],
						unmuted: [0],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5,
						sends: [{ ch: 0, bus: "M1", pre: true }, { ch: 0, bus: "FX1", pre: false }]
					}
				},
				{
					id: "keynote_open",
					t: 215,
					duration: 70,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Keynote Address",
					description: "Hand off from MC to keynote presenter on MX153 omni earset. Mute MC lav, ride keynote dynamically for clear speech intelligibility.",
					narratorIntro: "Keynote presenter takes the stage! Mute the MC Lav, open the MX153 earset, and keep the Shure MX412D Podium PTT mic ready for Q&A or lectern notes.",
					narratorComplete: "Keynote opening remarks delivered with crystal clarity.",
					objectives: [
						{ id: "keynote_live", text: "Open Keynote earset (Ch 3) with MC Lav muted", xp: 35, rule: { type: "ch_unmuted", ch: 2 } },
						{ id: "keynote_gbf", text: "Keep Keynote GBF healthy against M3 Podium Mon", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "mute", ch: 9, mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "hpf", ch: 2, enabled: true, hz: 120 },
						{ type: "fader", ch: 2, db: 1 },
						{ type: "mute", ch: 2, mute: false },
						{ type: "send", ch: 2, bus: "M3", db: -16, pre: true, assigned: true },
						{ type: "send", ch: 2, bus: "FX1", db: -24, pre: false, assigned: true },
						{ type: "scene", preset: "ballroom", audiencePct: 80, listener: "foh" },
						{ type: "marker", label: "Cue 4: Keynote Address" }
					],
					checklist: [
						"Mute MC lav as soon as MC clears the lectern",
						"Check earset gain-before-feedback at podium monitor (M3)",
						"Monitor keynote fader riding for soft vs emphatic phrases"
					],
					coachTips: [
						"Earset sits close to the mouth, giving higher SNR than chest lavs",
						"Use a 120 Hz HPF on speech earsets to clear footfall and HVAC rumble"
					],
					targets: {
						faders: [{ ch: 2, minDb: -4, maxDb: 5, label: "Keynote" }],
						muted: [0, 9],
						unmuted: [2],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5,
						targetSplDb: [70, 86]
					}
				},
				{
					id: "keynote_video",
					t: 285,
					duration: 45,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Video Roll-In & Laptop Playback",
					description: "Dip keynote earset while video plays from Laptop DI. Keep playback full in PA and stream matrix without overloading stage wedge.",
					narratorIntro: "Cue video roll-in! Dip the Keynote earset and bring up the Laptop DI cleanly in Main LR and stream.",
					narratorComplete: "Video roll-in hit its mark with zero clipping.",
					objectives: [
						{ id: "video_laptop_live", text: "Unmute Laptop DI (Ch 11) for video playback", xp: 30, rule: { type: "ch_unmuted", ch: 10 } },
						{ id: "video_no_clip", text: "Keep playback free of clipping", xp: 25, rule: "no_clipping" }
					],
					actions: [
						{ type: "fader", ch: 2, db: -14 },
						{ type: "fader", ch: 10, db: -2 },
						{ type: "mute", ch: 10, mute: false },
						{ type: "send", ch: 10, bus: "M1", db: -12, pre: true, assigned: true },
						{ type: "send", ch: 10, bus: "MTX2", db: -6, pre: false, assigned: true },
						{ type: "marker", label: "Cue 5: Video Roll-In & Playback" }
					],
					checklist: [
						"Check pad is engaged on Laptop DI to avoid clipping hot output",
						"Confirm presenter can hear cue audio lightly in M1 wedge",
						"Be ready to bring keynote back up immediately at video outro"
					],
					coachTips: [
						"Dip (don't mute) the presenter mic during short roll-ins if they talk over the tail",
						"Keep post-fader FX dry on laptop video so dialogue stays crisp"
					],
					targets: {
						faders: [
							{ ch: 10, minDb: -8, maxDb: 3, label: "Laptop" },
							{ ch: 2, minDb: -24, maxDb: -8, label: "Keynote" }
						],
						unmuted: [10],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "panel_setup",
					t: 330,
					duration: 85,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Executive Panel (4 Lavs + Mix-Minus)",
					description: "Transition to 4 seated panelists wearing WL185, WL184, TL47, and WL93 lavs. Four open mics cost ~6 dB in GBF (NOM effect) — actively duck unused talkers and verify M4 mix-minus.",
					narratorIntro: "Four executives take the armchairs! Manage the 4-lav NOM penalty, keep M4 mix-minus clean, and watch for any chest mud or feedback.",
					narratorComplete: "Executive panel managed smoothly with all 4 lavs balanced and feedback-free.",
					objectives: [
						{ id: "panel_nom_ok", text: "Manage 4-lav NOM panel cleanly with healthy GBF", xp: 45, rule: "panel_nom_managed" },
						{ id: "panel_hpf", text: "Keep HPF engaged across all speech lavs", xp: 25, rule: "hpf_speech_engaged" },
						{ id: "panel_scenarios", text: "Resolve any active problem scenario", xp: 40, rule: "scenarios_resolved" }
					],
					actions: [
						{ type: "mute", ch: 10, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "fader", ch: 3, db: -2 },
						{ type: "fader", ch: 4, db: -2 },
						{ type: "fader", ch: 5, db: -2 },
						{ type: "fader", ch: 6, db: -2 },
						{ type: "mute", ch: 3, mute: false },
						{ type: "mute", ch: 4, mute: false },
						{ type: "mute", ch: 5, mute: false },
						{ type: "mute", ch: 6, mute: false },
						{ type: "send", ch: 3, bus: "M4", db: -10, pre: true, assigned: true },
						{ type: "send", ch: 4, bus: "M4", db: -10, pre: true, assigned: true },
						{ type: "send", ch: 5, bus: "M4", db: -10, pre: true, assigned: true },
						{ type: "send", ch: 6, bus: "M4", db: -10, pre: true, assigned: true },
						{ type: "scene", preset: "ballroom", audiencePct: 80, listener: "wedge" },
						{ type: "marker", label: "Cue 6: Executive Panel (4 Open Lavs)" }
					],
					checklist: [
						"Watch GBF margin — 4 open lavs incur -6 dB NOM loss",
						"Verify M4 mix-minus stays pre-fader without feeding back to PA",
						"Compare omni (TL47/WL93) vs directional (WL185/WL184) chest coloring"
					],
					coachTips: [
						"Ride inactive panelists down 8–12 dB instead of hard-muting mid-banter",
						"Supercardioid WL184 gives tighter rejection; omni TL47/WL93 stays natural off-axis"
					],
					targets: {
						faders: [
							{ ch: 3, minDb: -8, maxDb: 3, label: "Panel 1" },
							{ ch: 4, minDb: -8, maxDb: 3, label: "Panel 2" },
							{ ch: 5, minDb: -8, maxDb: 3, label: "Panel 3" },
							{ ch: 6, minDb: -8, maxDb: 3, label: "Panel 4" }
						],
						muted: [2, 10],
						unmuted: [3, 4, 5, 6],
						maxFeedbackEvents: 0,
						minGbfDb: 3,
						maxClipCount: 0,
						maxPeakDb: -0.5,
						sends: [{ ch: 3, bus: "M4", pre: true }, { ch: 5, bus: "M4", pre: true }]
					}
				},
				{
					id: "live_qa",
					t: 415,
					duration: 65,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Live Audience Q&A",
					description: "Bring up the handheld runner mic (SM58) and stream-only audience ambiance condenser (C414). Confirm Aud Mic stays unassigned from Main LR to prevent room howl.",
					narratorIntro: "Floor opens for Audience Q&A! Bring up the QA Runner SM58 and keep Aud Mic routed ONLY to MTX2 stream.",
					narratorComplete: "Audience Q&A wrapped without a single squeal.",
					objectives: [
						{ id: "qa_runner_live", text: "Open QA Run handheld (Ch 8) for audience questions", xp: 35, rule: { type: "ch_unmuted", ch: 7 } },
						{ id: "qa_gbf", text: "Prevent feedback while runner roams the room", xp: 35, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "fader", ch: 3, db: -6 },
						{ type: "fader", ch: 4, db: -6 },
						{ type: "fader", ch: 5, db: -6 },
						{ type: "fader", ch: 6, db: -6 },
						{ type: "fader", ch: 7, db: 0 },
						{ type: "mute", ch: 7, mute: false },
						{ type: "lr_assign", ch: 8, value: false },
						{ type: "fader", ch: 8, db: -8 },
						{ type: "mute", ch: 8, mute: false },
						{ type: "send", ch: 8, bus: "MTX2", db: -8, pre: false, assigned: true },
						{ type: "scene", preset: "ballroom", audiencePct: 80, listener: "foh" },
						{ type: "marker", label: "Cue 7: Live Audience Q&A" }
					],
					checklist: [
						"Double-check Aud Mic (ch 9) has Main LR OFF so it only feeds MTX2 stream",
						"Remind mic runner to hold SM58 2–3 inches from attendee mouth",
						"Tuck panel lavs down 4–6 dB while audience asks question"
					],
					coachTips: [
						"Never put room ambiance condensers into the main PA or wedges",
						"Handheld runner mics walking in front of mains are prime feedback hazards"
					],
					targets: {
						faders: [
							{ ch: 7, minDb: -5, maxDb: 4, label: "QA Run" },
							{ ch: 8, minDb: -16, maxDb: -2, label: "Aud Mic" }
						],
						unmuted: [7, 8],
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "awards_sting",
					t: 480,
					duration: 45,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Awards & Music Sting",
					description: "Mute panel & Q&A mics, return MC lav for award call, and trigger the brass fanfare sting at -4 dB cleanly in PA and stream.",
					narratorIntro: "Trophy time! Mute the panel, fire the Brass Sting, and key the Podium PTT or MC Lav for the award announcement.",
					narratorComplete: "Award sting hit right on cue with clean broadcast headroom!",
					objectives: [
						{ id: "awards_sting_live", text: "Fire Sting playback (Ch 12) cleanly", xp: 30, rule: { type: "ch_unmuted", ch: 11 } },
						{ id: "awards_no_clip", text: "Keep Sting & MC mix free of clipping", xp: 30, rule: "no_clipping" }
					],
					actions: [
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 6, mute: true },
						{ type: "mute", ch: 7, mute: true },
						{ type: "mute", ch: 8, mute: true },
						{ type: "fader", ch: 0, db: 0 },
						{ type: "mute", ch: 0, mute: false },
						{ type: "fader", ch: 11, db: -4 },
						{ type: "mute", ch: 11, mute: false },
						{ type: "marker", label: "Cue 8: Awards & Music Sting" }
					],
					checklist: [
						"Keep sting peaking below -3 dBFS so broadcast limiter stays relaxed",
						"Cleanly mute audience Q&A and panel lavs before walk-up applause",
						"Keep MC lav clear over the tail of the sting"
					],
					coachTips: [
						"Hit stings decisively at target level, then dip quickly once presenter speaks"
					],
					targets: {
						faders: [
							{ ch: 11, minDb: -10, maxDb: 1, label: "Sting" },
							{ ch: 0, minDb: -5, maxDb: 4, label: "MC Lav" }
						],
						muted: [3, 4, 5, 6, 7],
						unmuted: [0, 11],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "closing_walkout",
					t: 525,
					duration: 45,
					phase: "outro",
					ambienceProfile: "doors_murmur",
					title: "Closing Remarks & Walk-Out",
					description: "Duck sting, bring walk-in music back to -10 dB as MC wraps, then mute all microphones cleanly for house exit.",
					narratorIntro: "Final chapter! Mute all hot stage and podium mics, restore the WalkIn bed for audience exit, and complete the show.",
					narratorComplete: "All hot mics muted and walk-out music rolling. Another flawless conference in the books!",
					objectives: [
						{ id: "outro_mics_muted", text: "Mute all hot stage & podium mics for exit", xp: 40, rule: "hot_mics_muted" },
						{ id: "outro_walkout_bed", text: "Restore WalkIn music bed for house exit", xp: 30, rule: "walkin_clean" }
					],
					actions: [
						{ type: "mute", ch: 11, mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "fader", ch: 9, db: -10 },
						{ type: "mute", ch: 9, mute: false },
						{ type: "marker", label: "Cue 9: Closing & Walk-Out" }
					],
					checklist: [
						"Confirm all open vocal channels are muted before house lights rise",
						"Bring walk-out bed to comfortable exit energy (-10 dB)",
						"Stop telemetry recording and save Show Report"
					],
					coachTips: [
						"Never leave lavaliers live after the closing thank-you — backstage hot-mic rule!"
					],
					targets: {
						faders: [{ ch: 9, minDb: -16, maxDb: -4, label: "WalkIn" }],
						muted: [0, 1, 2, 3, 4, 5, 6, 7, 8, 11],
						unmuted: [9],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				}
			]
		},

		music_performance: {
			id: "music_performance",
			name: "Full Band Live Music Set",
			category: "music",
			genreTarget: "Rock / Full Band",
			description: "16-channel club live band with drum kit, bass DI, electric & acoustic guitars, keys, pad/strings, 3 vocals, pre-fader wedge & stereo IEM mixes, post-fader reverb/delay FX, and a full 9-cue set list from timed pre-doors soundcheck & doors walk-in to encore.",
			roomPreset: "club",
			audiencePct: 80,
			defaultListener: "foh",
			listeners: {
				foh: { x: 0, y: 1.65, z: 4.5, yaw: 0 },
				wedge: { x: 0, y: 2.55, z: -5.0, yaw: Math.PI },
				balcony: { x: 0, y: 3.1, z: 7.2, yaw: 0 },
				custom: { x: 4.2, y: 2.4, z: -5.2, yaw: -1.4 }
			},
			inputs: [
				{
					ch: 0, name: "Kick", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "kick_punch", micId: "beta52a",
					gain: 22, phantom: false, pad: false, hpf: true, hpfHz: 35, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 0, y: 0.45, z: -6.8 },
					roleNote: "Kick inside dynamic mic",
					sends: {
						M2: { db: -6, pre: true, assigned: true },
						M5_6: { db: -14, pre: true, assigned: true },
						M7_8: { db: -10, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -4, pre: false, assigned: true }
					}
				},
				{
					ch: 1, name: "Snare", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "snare_studio", micId: "sm57",
					gain: 26, phantom: false, pad: false, hpf: true, hpfHz: 90, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -0.4, y: 0.9, z: -6.6 },
					roleNote: "Snare top close dynamic",
					sends: {
						M2: { db: -8, pre: true, assigned: true },
						M7_8: { db: -12, pre: true, assigned: true },
						FX1: { db: -18, pre: false, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -4, pre: false, assigned: true }
					}
				},
				{
					ch: 2, name: "HiHat", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "hihat_8ths", micId: "km184",
					gain: 20, phantom: true, pad: false, hpf: true, hpfHz: 320, pan: -0.35, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -0.8, y: 1.2, z: -6.5 },
					roleNote: "Small-diaphragm condenser on hats",
					sends: {
						M7_8: { db: -18, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 3, name: "Tom Rk", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "tom_rack", micId: "e604",
					gain: 24, phantom: false, pad: false, hpf: true, hpfHz: 80, pan: -0.25, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -0.2, y: 1.1, z: -6.9 },
					roleNote: "Rack tom clip-on dynamic",
					sends: {
						M2: { db: -12, pre: true, assigned: true },
						FX1: { db: -20, pre: false, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 4, name: "Tom Fl", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "tom_floor", micId: "e604",
					gain: 24, phantom: false, pad: false, hpf: true, hpfHz: 60, pan: 0.3, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 0.55, y: 0.85, z: -6.7 },
					roleNote: "Floor tom clip-on dynamic",
					sends: {
						M2: { db: -12, pre: true, assigned: true },
						FX1: { db: -20, pre: false, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 5, name: "OH L", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "ride_cymbal", micId: "c414_cardioid",
					gain: 20, phantom: true, pad: true, hpf: true, hpfHz: 250, pan: -0.65, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -1.1, y: 2.2, z: -6.9 },
					roleNote: "Drum overhead left",
					sends: {
						M7_8: { db: -18, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 6, name: "OH R", cat: "drums", color: CATEGORY_COLORS.drums,
					sourceId: "drum_bus_groove", micId: "c414_cardioid",
					gain: 20, phantom: true, pad: true, hpf: true, hpfHz: 250, pan: 0.65, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 1.1, y: 2.2, z: -6.9 },
					roleNote: "Drum overhead right",
					sends: {
						M7_8: { db: -18, pre: true, assigned: true },
						GRP1: { db: 0, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 7, name: "Bass DI", cat: "bass", color: CATEGORY_COLORS.bass,
					sourceId: "bass_fingered", micId: "di_box", inputType: "di", closedLoop: true,
					gain: 24, phantom: false, pad: false, hpf: true, hpfHz: 40, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -2.2, y: 1.1, z: -6.0 },
					roleNote: "Electric bass DI (closed-loop)",
					sends: {
						M2: { db: -10, pre: true, assigned: true },
						M3: { db: -14, pre: true, assigned: true },
						M5_6: { db: -10, pre: true, assigned: true },
						M7_8: { db: -6, pre: true, assigned: true },
						MTX1: { db: -4, pre: false, assigned: true },
						MTX2: { db: -4, pre: false, assigned: true }
					}
				},
				{
					ch: 8, name: "El Gtr", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "electric_guitar_crunch", micId: "r121",
					gain: 22, phantom: false, pad: false, hpf: true, hpfHz: 95, pan: -0.45, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -3.2, y: 0.7, z: -5.4 },
					roleNote: "Electric guitar cab ribbon mic",
					sends: {
						M1: { db: -16, pre: true, assigned: true },
						M3: { db: -4, pre: true, assigned: true },
						M5_6: { db: -14, pre: true, assigned: true },
						M7_8: { db: -10, pre: true, assigned: true },
						FX1: { db: -24, pre: false, assigned: true },
						FX2: { db: -26, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 9, name: "Ac Gtr", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "acoustic_guitar_strum", micId: "km184",
					gain: 24, phantom: true, pad: false, hpf: true, hpfHz: 100, pan: 0.4, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 0.8, y: 1.15, z: -4.9 },
					roleNote: "Acoustic guitar stereo/DI blend",
					sends: {
						M1: { db: -12, pre: true, assigned: true },
						M4: { db: -14, pre: true, assigned: true },
						M5_6: { db: -10, pre: true, assigned: true },
						M7_8: { db: -10, pre: true, assigned: true },
						FX1: { db: -20, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 10, name: "Keys", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "keys_epiano", micId: "di_box", inputType: "di", closedLoop: true,
					gain: 18, phantom: false, pad: true, hpf: true, hpfHz: 65, pan: 0.35, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 3.1, y: 1.1, z: -5.5 },
					roleNote: "Stage keys EP/piano DI (closed-loop)",
					sends: {
						M1: { db: -14, pre: true, assigned: true },
						M4: { db: -4, pre: true, assigned: true },
						M5_6: { db: -12, pre: true, assigned: true },
						M7_8: { db: -8, pre: true, assigned: true },
						FX1: { db: -22, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 11, name: "Pad/Str", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "string_section", micId: "direct_line", inputType: "line", closedLoop: true,
					gain: 18, phantom: false, pad: true, hpf: true, hpfHz: 80, pan: 0.15, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 3.6, y: 1.1, z: -5.9 },
					roleNote: "Synth pad & string swells (closed-loop line)",
					sends: {
						M4: { db: -8, pre: true, assigned: true },
						M5_6: { db: -16, pre: true, assigned: true },
						FX1: { db: -16, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 12, name: "Ld Vox", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_tenor", micId: "beta58a",
					gain: 28, phantom: false, pad: false, hpf: true, hpfHz: 100, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 0, y: 1.6, z: -4.7 },
					roleNote: "Lead vocal supercardioid handheld",
					sends: {
						M1: { db: -4, pre: true, assigned: true },
						M2: { db: -12, pre: true, assigned: true },
						M3: { db: -12, pre: true, assigned: true },
						M4: { db: -12, pre: true, assigned: true },
						M5_6: { db: -2, pre: true, assigned: true },
						M7_8: { db: -10, pre: true, assigned: true },
						FX1: { db: -14, pre: false, assigned: true },
						FX2: { db: -18, pre: false, assigned: true },
						GRP2: { db: 0, pre: false, assigned: true },
						MTX2: { db: -4, pre: false, assigned: true }
					}
				},
				{
					ch: 13, name: "BGV 1", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_soprano", micId: "sm58",
					gain: 28, phantom: false, pad: false, hpf: true, hpfHz: 120, pan: -0.25, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -2.1, y: 1.55, z: -4.7 },
					roleNote: "Harmony vocal stage right",
					sends: {
						M1: { db: -12, pre: true, assigned: true },
						M3: { db: -6, pre: true, assigned: true },
						M5_6: { db: -12, pre: true, assigned: true },
						M7_8: { db: -8, pre: true, assigned: true },
						FX1: { db: -16, pre: false, assigned: true },
						GRP2: { db: 0, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 14, name: "BGV 2", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_baritone_spoken", micId: "sm58",
					gain: 28, phantom: false, pad: false, hpf: true, hpfHz: 110, pan: 0.25, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 2.1, y: 1.55, z: -4.7 },
					roleNote: "Harmony vocal stage left",
					sends: {
						M1: { db: -12, pre: true, assigned: true },
						M4: { db: -6, pre: true, assigned: true },
						M5_6: { db: -12, pre: true, assigned: true },
						M7_8: { db: -8, pre: true, assigned: true },
						FX1: { db: -16, pre: false, assigned: true },
						GRP2: { db: 0, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 15, name: "BreakMus", cat: "fx", color: CATEGORY_COLORS.fx,
					sourceId: "warm_pad_amaj7", micId: "playback_stereo", inputType: "line", closedLoop: true,
					gain: 14, phantom: false, pad: false, hpf: true, hpfHz: 40, pan: 0, lrAssign: true,
					fader: -10, mute: false, stagePos: { x: 5.0, y: 1.0, z: -6.0 },
					roleNote: "House break music playback (closed-loop line)",
					sends: {
						MTX2: { db: -14, pre: false, assigned: true }
					}
				}
			],
			outputs: [
				{ bus: "LR", label: "Main Club PA", fader: 0, mute: false },
				{ bus: "M1", label: "Lead Vox Wedge", fader: -4, mute: false },
				{ bus: "M2", label: "Drum Wedge", fader: -2, mute: false },
				{ bus: "M3", label: "Guitar Wedge", fader: -4, mute: false },
				{ bus: "M4", label: "Keys Wedge", fader: -4, mute: false },
				{ bus: "M5_6", label: "Vox IEM (ST)", fader: -2, mute: false },
				{ bus: "M7_8", label: "Band IEM (ST)", fader: -4, mute: false },
				{ bus: "FX1", label: "Plate Reverb", fader: -10, mute: false },
				{ bus: "FX2", label: "Slap Delay", fader: -14, mute: false },
				{ bus: "GRP1", label: "Drum Bus", fader: 0, mute: false },
				{ bus: "GRP2", label: "Vocal Bus", fader: 0, mute: false },
				{ bus: "MTX1", label: "Sub / Front Fill", fader: -2, mute: false },
				{ bus: "MTX2", label: "Live Recording", fader: 0, mute: false }
			],
			cues: [
				{
					id: "rig_placement",
					t: 0,
					duration: 45,
					phase: "placement",
					ambienceProfile: "hvac_empty",
					title: "Phase 0: Speaker & Mic Placement",
					description: "Deploy FOH line arrays & dual-18 subs (JBL VTX A8 / SRX828SP), aim M1-M4 stage wedges into vocal mic nulls, and verify drum/amp/vocal mic placement before soundcheck.",
					narratorIntro: "Phase 0: Speaker & Mic Placement. Hang FOH mains, aim stage wedges M1-M4, and verify vocal & instrument mic positions before band soundcheck.",
					narratorComplete: "Club rig placement locked in! Mains, subs, wedges, and band mics are positioned for soundcheck.",
					objectives: [
						{ id: "music_place_foh", text: "Deploy & aim FOH mains and subs for the club", xp: 30, rule: "placement_foh_ready" },
						{ id: "music_place_wedges", text: "Position & aim M1-M4 stage wedges into mic nulls", xp: 30, rule: "placement_wedges_ready" },
						{ id: "music_place_mics", text: "Place & verify vocal and instrument mics on stage", xp: 30, rule: "placement_mics_ready" }
					],
					actions: [
						{ type: "scene", preset: "club", audiencePct: 0, listener: "foh" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "bus_mute", bus: "FX2", mute: true },
						{ type: "mute", ch: 12, mute: true },
						{ type: "mute", ch: 13, mute: true },
						{ type: "mute", ch: 14, mute: true },
						{ type: "marker", label: "Cue 0: Speaker & Mic Placement" }
					],
					checklist: [
						"Select FOH mains (JBL VTX A8 / QSC KLA12) & verify splay/aim",
						"Aim M1-M4 wedges into vocal cardioid/supercardioid nulls",
						"Verify vocal, drum, and instrument mic placement on stage"
					],
					coachTips: [
						"Supercardioid vocal mics (Beta58A) have nulls at ~120 deg — angle wedges slightly off-axis",
						"Use Apply Recommended Placement or adjust individual speakers/mics in the Placement Card"
					],
					targets: {
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "soundcheck",
					t: 45,
					duration: 90,
					phase: "soundcheck",
					timeLimitSec: 90,
					ambienceProfile: "hvac_empty",
					title: "Pre-Doors Line Check & Ring-Out (Timed)",
					description: "Limited-time 90s check before doors open. Read drums, bass, guitars, keys, and vocals one at a time into pre-fader wedges (M1–M4) and IEMs (M5_6/M7_8) with FX returns muted, then park all stage mics safely muted.",
					narratorIntro: "Chapter 1: Club Line Check! 90 seconds on the clock. Read every drum, bass, guitar, keys, and vocal channel into pre-fader wedges and guard GBF.",
					narratorComplete: "Line check locked! Every wedge is rung out and stage mics are parked muted for doors.",
					objectives: [
						{ id: "music_sc_read", text: "Read all 15 stage mics/lines before 90s expires", xp: 50, rule: "soundcheck_all_read" },
						{ id: "music_sc_hpf", text: "Engage HPF on vocal channels", xp: 30, rule: "hpf_speech_engaged" },
						{ id: "music_sc_gbf", text: "Keep monitor GBF healthy", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "scene", preset: "club", audiencePct: 15, listener: "wedge" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "bus_mute", bus: "FX2", mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 6, mute: true },
						{ type: "mute", ch: 7, mute: true },
						{ type: "mute", ch: 8, mute: true },
						{ type: "mute", ch: 9, mute: true },
						{ type: "mute", ch: 10, mute: true },
						{ type: "mute", ch: 11, mute: true },
						{ type: "mute", ch: 12, mute: true },
						{ type: "mute", ch: 13, mute: true },
						{ type: "mute", ch: 14, mute: true },
						{ type: "mute", ch: 15, mute: true },
						{ type: "hpf", ch: 12, enabled: true, hz: 100 },
						{ type: "hpf", ch: 13, enabled: true, hz: 120 },
						{ type: "hpf", ch: 14, enabled: true, hz: 110 },
						{ type: "send", ch: 12, bus: "M1", db: -4, pre: true, assigned: true },
						{ type: "send", ch: 12, bus: "M5_6", db: -2, pre: true, assigned: true },
						{ type: "marker", label: "Cue 1: Pre-Doors Sound Check (90s)" }
					],
					checklist: [
						"Read all 15 stage mics/lines before the 90s clock expires",
						"Confirm wedges (M1–M4) and IEMs (M5_6/M7_8) are PRE-fader",
						"Keep FX1/FX2 muted during monitor ring-out and park stage mics muted for doors"
					],
					coachTips: [
						"Empty rooms have longer RT60 — notch offending frequencies gently before doors",
						"Pre-fader monitor mixes protect performers when you ride FOH faders"
					],
					targets: {
						requireMicCheck: true,
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5,
						sends: [{ ch: 12, bus: "M1", pre: true }, { ch: 12, bus: "M5_6", pre: true }]
					}
				},
				{
					id: "doors_walkin",
					t: 135,
					duration: 40,
					phase: "doors",
					ambienceProfile: "doors_murmur",
					title: "Doors Open & Walk-In Music",
					description: "Open doors to the crowd with house walk-in music (BreakMus ch 16) rolling at -10 dB. Keep all band & vocal mics safely muted until walk-on.",
					narratorIntro: "Club doors open! Hold BreakMus at conversational energy while keeping all 15 band and vocal mics muted.",
					narratorComplete: "Floor is packed and warmed up. Band is waiting in the wings!",
					objectives: [
						{ id: "music_doors_bed", text: "Hold BreakMus (Ch 16) cleanly in Main LR", xp: 30, rule: { type: "ch_unmuted", ch: 15 } },
						{ id: "music_doors_muted", text: "Keep all band & vocal mics muted during doors", xp: 40, rule: "stage_mics_muted" }
					],
					actions: [
						{ type: "scene", preset: "club", audiencePct: 65, listener: "foh" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "bus_mute", bus: "FX2", mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 6, mute: true },
						{ type: "mute", ch: 7, mute: true },
						{ type: "mute", ch: 8, mute: true },
						{ type: "mute", ch: 9, mute: true },
						{ type: "mute", ch: 10, mute: true },
						{ type: "mute", ch: 11, mute: true },
						{ type: "mute", ch: 12, mute: true },
						{ type: "mute", ch: 13, mute: true },
						{ type: "mute", ch: 14, mute: true },
						{ type: "fader", ch: 15, db: -10 },
						{ type: "mute", ch: 15, mute: false },
						{ type: "marker", label: "Cue 2: Doors Open & Walk-In Music" }
					],
					checklist: [
						"Confirm all 15 band & vocal channels are muted during doors",
						"Hold BreakMus playback at conversational energy (-10 dB)",
						"Monitor room RT60 tightening as audience reaches 65%"
					],
					coachTips: [
						"Leaving FX returns muted during break music keeps announcements and tracks punchy",
						"Crowd absorption softens harshness you heard in the empty-room check"
					],
					targets: {
						faders: [{ ch: 15, minDb: -16, maxDb: -4, label: "BreakMus" }],
						muted: [0, 1, 7, 8, 12, 13, 14],
						unmuted: [15],
						maxFeedbackEvents: 0,
						minGbfDb: 5,
						maxClipCount: 0,
						maxPeakDb: -0.5,
						targetSplDb: [66, 84]
					}
				},
				{
					id: "walkon_intro",
					t: 175,
					duration: 40,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "House Down & Band Walk-On",
					description: "Fade break music out smoothly, unmute FX returns, and swell ambient pad intro as the band takes the stage.",
					narratorIntro: "House lights drop! Mute BreakMus, unmute FX1/FX2 returns, and swell Pad/Strings as the band hits the stage.",
					narratorComplete: "Crowd roars as the band straps in for the downbeat!",
					objectives: [
						{ id: "music_walkon_pad", text: "Unmute Pad/Str intro (Ch 12) with BreakMus muted", xp: 30, rule: { type: "ch_unmuted", ch: 11 } },
						{ id: "music_walkon_gbf", text: "Keep stage GBF clean", xp: 25, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "scene", preset: "club", audiencePct: 80, listener: "foh" },
						{ type: "fader", ch: 15, db: -32 },
						{ type: "mute", ch: 15, mute: true },
						{ type: "bus_mute", bus: "FX1", mute: false },
						{ type: "bus_mute", bus: "FX2", mute: false },
						{ type: "fader", ch: 11, db: -8 },
						{ type: "mute", ch: 11, mute: false },
						{ type: "marker", label: "Cue 3: Walk-On Intro" }
					],
					checklist: [
						"Fade house music before house lights snap down",
						"Unmute FX1 Plate and FX2 Slap returns",
						"Keep drum & vocal channels ready for downbeat"
					],
					coachTips: [
						"Crowd absorption (80%) damps upper-mid reverb compared to soundcheck"
					],
					targets: {
						faders: [{ ch: 11, minDb: -16, maxDb: -2, label: "Pad/Str" }],
						muted: [15],
						unmuted: [11],
						maxFeedbackEvents: 0,
						minGbfDb: 5,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "song1_opener",
					t: 215,
					duration: 65,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Song 1 — High-Energy Opener",
					description: "Full rock mix engaged: drums balanced under unity, bass anchored, crunch guitar upfront, lead vocal cutting through at +2 dB with post-fader FX.",
					narratorIntro: "Downbeat! Bring up Kick, Bass, Guitar, and Lead Vocal into a punchy rock opener without clipping Main LR.",
					narratorComplete: "Song 1 opener slammed cleanly with zero clips and rock-solid vocal presence.",
					objectives: [
						{ id: "music_s1_vox", text: "Keep Lead Vox (Ch 13) unmuted above guitar wall", xp: 35, rule: { type: "ch_unmuted", ch: 12 } },
						{ id: "music_s1_clip", text: "Keep full band mix free of clipping", xp: 30, rule: "no_clipping" }
					],
					actions: [
						{ type: "fader", ch: 0, db: 0 },
						{ type: "fader", ch: 1, db: -1 },
						{ type: "fader", ch: 2, db: -8 },
						{ type: "fader", ch: 3, db: -5 },
						{ type: "fader", ch: 4, db: -4 },
						{ type: "fader", ch: 5, db: -7 },
						{ type: "fader", ch: 6, db: -7 },
						{ type: "fader", ch: 7, db: -1 },
						{ type: "fader", ch: 8, db: -2 },
						{ type: "fader", ch: 10, db: -7 },
						{ type: "fader", ch: 12, db: 2 },
						{ type: "mute", ch: 0, mute: false },
						{ type: "mute", ch: 1, mute: false },
						{ type: "mute", ch: 2, mute: false },
						{ type: "mute", ch: 3, mute: false },
						{ type: "mute", ch: 4, mute: false },
						{ type: "mute", ch: 5, mute: false },
						{ type: "mute", ch: 6, mute: false },
						{ type: "mute", ch: 7, mute: false },
						{ type: "mute", ch: 8, mute: false },
						{ type: "mute", ch: 10, mute: false },
						{ type: "mute", ch: 12, mute: false },
						{ type: "send", ch: 12, bus: "FX1", db: -14, pre: false, assigned: true },
						{ type: "send", ch: 12, bus: "FX2", db: -18, pre: false, assigned: true },
						{ type: "marker", label: "Cue 4: Song 1 Opener" }
					],
					checklist: [
						"Confirm Kick/Bass low-end lock without clipping LR bus",
						"Verify post-fader FX sends drop cleanly when vocal fader dips",
						"Ride Lead Vox clearly above crunch guitar wall"
					],
					coachTips: [
						"HPF guitars at 95–110 Hz to give kick and bass breathing room",
						"Aim for 92–100 dB SPL in a live rock club without losing headroom"
					],
					targets: {
						faders: [
							{ ch: 0, minDb: -4, maxDb: 4, label: "Kick" },
							{ ch: 8, minDb: -6, maxDb: 2, label: "El Gtr" },
							{ ch: 12, minDb: -2, maxDb: 5, label: "Ld Vox" }
						],
						unmuted: [0, 1, 7, 8, 12],
						maxFeedbackEvents: 0,
						minGbfDb: 3,
						maxClipCount: 0,
						maxPeakDb: -0.3,
						targetSplDb: [82, 102],
						sends: [{ ch: 12, bus: "FX1", pre: false }, { ch: 12, bus: "FX2", pre: false }]
					}
				},
				{
					id: "song2_groove",
					t: 280,
					duration: 60,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Song 2 — Tight Groove & Harmonies",
					description: "Bring in BGV 1 & BGV 2 harmonies, feature electric piano forward, pull crunch guitar back 4 dB for pocket groove.",
					narratorIntro: "Into Song 2! Bring in BGV 1 & 2 harmonies and feature Keys forward while tucking crunch guitar back.",
					narratorComplete: "Pocket groove locked in with lush 3-part harmonies!",
					objectives: [
						{ id: "music_s2_bgv", text: "Unmute BGV 1 & 2 harmonies cleanly", xp: 35, rule: { type: "ch_unmuted", ch: 13 } },
						{ id: "music_s2_gbf", text: "Keep 3 open vocal mics feedback-free", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "fader", ch: 8, db: -6 },
						{ type: "fader", ch: 10, db: -2 },
						{ type: "fader", ch: 13, db: -2 },
						{ type: "fader", ch: 14, db: -3 },
						{ type: "mute", ch: 13, mute: false },
						{ type: "mute", ch: 14, mute: false },
						{ type: "bus_fader", bus: "FX1", db: -12 },
						{ type: "marker", label: "Cue 5: Song 2 Groove & BGVs" }
					],
					checklist: [
						"Blend BGV 1/2 harmonies slightly beneath Lead Vox",
						"Check pan spread on keys (+35%) vs guitar (-45%)",
						"Verify drum bus maintains transient punch"
					],
					coachTips: [
						"Pan backing vocals ±25% to frame the centered lead vocal naturally"
					],
					targets: {
						faders: [
							{ ch: 10, minDb: -6, maxDb: 2, label: "Keys" },
							{ ch: 13, minDb: -7, maxDb: 2, label: "BGV 1" },
							{ ch: 14, minDb: -8, maxDb: 2, label: "BGV 2" }
						],
						unmuted: [10, 12, 13, 14],
						maxFeedbackEvents: 0,
						minGbfDb: 3,
						maxClipCount: 0,
						maxPeakDb: -0.3
					}
				},
				{
					id: "song3_ballad",
					t: 340,
					duration: 65,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Song 3 — Acoustic Ballad",
					description: "Strip back crunch guitar, bring acoustic guitar and strings/pad forward, and bloom the plate reverb return for intimate ballad depth.",
					narratorIntro: "Tempo drops for the Acoustic Ballad. Mute electric guitar, feature Acoustic Guitar & Pad, and bloom FX1 Plate.",
					narratorComplete: "Intimate ballad shimmered across the room with zero ring.",
					objectives: [
						{ id: "music_s3_ac", text: "Bring Acoustic Guitar (Ch 10) forward", xp: 30, rule: { type: "ch_unmuted", ch: 9 } },
						{ id: "music_s3_gbf", text: "Guard vocal GBF in quiet room", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "mute", ch: 8, mute: true },
						{ type: "fader", ch: 0, db: -6 },
						{ type: "fader", ch: 1, db: -6 },
						{ type: "fader", ch: 9, db: 0 },
						{ type: "mute", ch: 9, mute: false },
						{ type: "fader", ch: 11, db: -3 },
						{ type: "mute", ch: 11, mute: false },
						{ type: "fader", ch: 12, db: 1.5 },
						{ type: "bus_fader", bus: "FX1", db: -7 },
						{ type: "send", ch: 12, bus: "FX1", db: -9, pre: false, assigned: true },
						{ type: "marker", label: "Cue 6: Song 3 Acoustic Ballad" }
					],
					checklist: [
						"Confirm acoustic guitar avoids boominess around 180–250 Hz",
						"Raise FX1 plate return smoothly for lush tail",
						"Monitor GBF as vocal level rises over quiet dynamics"
					],
					coachTips: [
						"Pulling down drums by 5–6 dB creates contrast that makes the chorus feel huge later"
					],
					targets: {
						faders: [
							{ ch: 9, minDb: -4, maxDb: 4, label: "Ac Gtr" },
							{ ch: 11, minDb: -8, maxDb: 2, label: "Pad/Str" },
							{ ch: 12, minDb: -3, maxDb: 5, label: "Ld Vox" }
						],
						muted: [8],
						unmuted: [9, 11, 12],
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "solo_spot",
					t: 405,
					duration: 55,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Guitar & Keys Solo Spot",
					description: "Unmute electric guitar for lead solo boost (+3.5 dB), lift keys (+2 dB), pull lead vocal back 4 dB, and bump slap delay for drama.",
					narratorIntro: "Solo spotlight! Push Electric Guitar and Keys forward with slap delay while guarding Master LR headroom.",
					narratorComplete: "Dual solo spot soared cleanly without clipping!",
					objectives: [
						{ id: "music_solo_gtr", text: "Unmute Electric Guitar (Ch 9) for solo", xp: 30, rule: { type: "ch_unmuted", ch: 8 } },
						{ id: "music_solo_clip", text: "Keep dual solo boost free of clipping", xp: 30, rule: "no_clipping" }
					],
					actions: [
						{ type: "mute", ch: 8, mute: false },
						{ type: "fader", ch: 8, db: 3.5 },
						{ type: "fader", ch: 10, db: 2 },
						{ type: "fader", ch: 12, db: -4 },
						{ type: "send", ch: 8, bus: "FX2", db: -14, pre: false, assigned: true },
						{ type: "bus_fader", bus: "FX2", db: -10 },
						{ type: "marker", label: "Cue 7: Guitar & Keys Solo Spot" }
					],
					checklist: [
						"Snap guitar fader back down immediately after last solo bar",
						"Keep master peak below -0.3 dBFS during dual solo boost",
						"Confirm lead vocal wedge stays untouched (pre-fader M1)"
					],
					coachTips: [
						"Always note your unity return mark before pushing a solo +3.5 dB"
					],
					targets: {
						faders: [
							{ ch: 8, minDb: 0, maxDb: 7, label: "El Gtr" },
							{ ch: 10, minDb: -2, maxDb: 6, label: "Keys" },
							{ ch: 12, minDb: -10, maxDb: 0, label: "Ld Vox" }
						],
						unmuted: [8, 10],
						maxFeedbackEvents: 0,
						minGbfDb: 3,
						maxClipCount: 0,
						maxPeakDb: -0.3
					}
				},
				{
					id: "encore",
					t: 460,
					duration: 85,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Encore — Full Ensemble Finale",
					description: "All instruments and 3-part harmonies live at peak show energy. Guard LR headroom and feedback margin carefully.",
					narratorIntro: "Encore finale! Every instrument and 3-part harmony is live at 90% crowd energy. Guard headroom and GBF!",
					narratorComplete: "Encore brought the house down with zero feedback and clean headroom!",
					objectives: [
						{ id: "music_enc_gbf", text: "Keep full ensemble GBF healthy", xp: 40, rule: "gbf_healthy" },
						{ id: "music_enc_clip", text: "Keep finale peak free of clipping", xp: 35, rule: "no_clipping" }
					],
					actions: [
						{ type: "fader", ch: 0, db: 1 },
						{ type: "fader", ch: 1, db: 0 },
						{ type: "fader", ch: 7, db: 0 },
						{ type: "fader", ch: 8, db: 0 },
						{ type: "fader", ch: 9, db: -4 },
						{ type: "fader", ch: 10, db: -3 },
						{ type: "fader", ch: 11, db: -4 },
						{ type: "fader", ch: 12, db: 2.5 },
						{ type: "fader", ch: 13, db: -1 },
						{ type: "fader", ch: 14, db: -1.5 },
						{ type: "bus_fader", bus: "FX1", db: -10 },
						{ type: "bus_fader", bus: "FX2", db: -12 },
						{ type: "scene", preset: "club", audiencePct: 90, listener: "foh" },
						{ type: "marker", label: "Cue 8: Encore Finale" }
					],
					checklist: [
						"Watch LR bus meters for zero clipping at peak chorus",
						"Verify all 3 vocals remain intelligible over full guitars/drums",
						"Keep feedback events at 0 as stage energy peaks"
					],
					coachTips: [
						"Resist pushing everything past +3 dB — pull masking instruments back instead"
					],
					targets: {
						faders: [
							{ ch: 0, minDb: -3, maxDb: 5, label: "Kick" },
							{ ch: 12, minDb: -1, maxDb: 6, label: "Ld Vox" },
							{ ch: 13, minDb: -6, maxDb: 3, label: "BGV 1" }
						],
						unmuted: [0, 1, 7, 8, 9, 10, 12, 13, 14],
						maxFeedbackEvents: 0,
						minGbfDb: 2.5,
						maxClipCount: 0,
						maxPeakDb: -0.2
					}
				},
				{
					id: "outro_house",
					t: 545,
					duration: 50,
					phase: "outro",
					ambienceProfile: "doors_murmur",
					title: "Outro & House Walk-Out",
					description: "Keep lead vocal open briefly for thank-you bow, mute band & FX tails cleanly, and return house break music to -10 dB.",
					narratorIntro: "Final bow! Mute the band channels, restore BreakMus for walk-out, and mute Lead Vox once the band clears the stage.",
					narratorComplete: "Stage cleared, hot mics muted, walk-out rolling. Great gig!",
					objectives: [
						{ id: "music_outro_bed", text: "Restore BreakMus (Ch 16) for house walk-out", xp: 30, rule: { type: "ch_unmuted", ch: 15 } },
						{ id: "music_outro_muted", text: "Mute hot stage & vocal mics for wrap", xp: 40, rule: "hot_mics_muted" }
					],
					actions: [
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 6, mute: true },
						{ type: "mute", ch: 7, mute: true },
						{ type: "mute", ch: 8, mute: true },
						{ type: "mute", ch: 9, mute: true },
						{ type: "mute", ch: 10, mute: true },
						{ type: "mute", ch: 11, mute: true },
						{ type: "mute", ch: 13, mute: true },
						{ type: "mute", ch: 14, mute: true },
						{ type: "fader", ch: 12, db: -2 },
						{ type: "mute", ch: 12, mute: false },
						{ type: "fader", ch: 15, db: -10 },
						{ type: "mute", ch: 15, mute: false },
						{ type: "marker", label: "Cue 9: Outro & House Walk-Out" }
					],
					checklist: [
						"Mute instrument channels cleanly once final chord rings out",
						"Bring house break music back smoothly",
						"Stop telemetry recording to generate final Show Report"
					],
					coachTips: [
						"Mute Lead Vox as soon as the band exits the stage"
					],
					targets: {
						faders: [{ ch: 15, minDb: -16, maxDb: -4, label: "BreakMus" }],
						muted: [0, 1, 7, 8, 9, 10, 13, 14],
						unmuted: [15],
						maxFeedbackEvents: 0,
						minGbfDb: 5,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				}
			]
		},

		corporate_awards_gala: {
			id: "corporate_awards_gala",
			name: "Awards Gala Dinner & Show",
			category: "corporate",
			genreTarget: "Acoustic / Vocal",
			description: "Performing arts theater awards gala featuring TwinPlex lavaliers (TL48/TL45), MX150 host headset, grand piano dinner set, brass fanfare stings, and speech/music handoffs.",
			roomPreset: "theater",
			audiencePct: 85,
			defaultListener: "foh",
			listeners: {
				foh: { x: 0, y: 1.65, z: 6.2, yaw: 0 },
				wedge: { x: 0, y: 2.55, z: -8.6, yaw: Math.PI },
				balcony: { x: 0, y: 6.0, z: 10.8, yaw: 0 },
				custom: { x: -4.0, y: 1.65, z: 4.0, yaw: 0.2 }
			},
			inputs: [
				{
					ch: 0, name: "Host Lav", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_soprano", micId: "shure_tl48",
					gain: 25, phantom: true, pad: false, hpf: true, hpfHz: 115, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 0, y: 1.65, z: -8.5 },
					roleNote: "TwinPlex TL48 dialogue-presence lav",
					sends: {
						M1: { db: -20, pre: true, assigned: true },
						FX1: { db: -22, pre: false, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 1, name: "Winner 1", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_baritone_spoken", micId: "shure_tl45",
					gain: 26, phantom: true, pad: false, hpf: true, hpfHz: 105, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: -1.4, y: 1.65, z: -8.5 },
					roleNote: "TwinPlex TL45 discreet lav",
					sends: {
						M1: { db: -22, pre: true, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 2, name: "Podium", cat: "vox", color: CATEGORY_COLORS.vox,
					sourceId: "vox_lead_tenor", micId: "shure_mx412d", pushToTalk: true,
					gain: 26, phantom: true, pad: false, hpf: true, hpfHz: 120, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 1.4, y: 1.35, z: -8.5 },
					roleNote: "Shure MX412D/C Push-to-Talk podium gooseneck mic",
					sends: {
						M1: { db: -22, pre: true, assigned: true },
						MTX2: { db: -6, pre: false, assigned: true }
					}
				},
				{
					ch: 3, name: "Piano", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "piano_grand_chords", micId: "u87_cardioid",
					gain: 22, phantom: true, pad: false, hpf: true, hpfHz: 55, pan: -0.2, lrAssign: true,
					fader: -10, mute: false, stagePos: { x: -3.2, y: 1.2, z: -9.5 },
					roleNote: "Grand piano dinner underscore",
					sends: {
						FX1: { db: -18, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 4, name: "Strings", cat: "inst", color: CATEGORY_COLORS.inst,
					sourceId: "string_section", micId: "km184",
					gain: 20, phantom: true, pad: false, hpf: true, hpfHz: 75, pan: 0.2, lrAssign: true,
					fader: -16, mute: true, stagePos: { x: 3.2, y: 1.2, z: -9.5 },
					roleNote: "Chamber string swell",
					sends: {
						FX1: { db: -16, pre: false, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				},
				{
					ch: 5, name: "Fanfare", cat: "fx", color: CATEGORY_COLORS.fx,
					sourceId: "brass_stab", micId: "playback_stereo", inputType: "line", closedLoop: true,
					gain: 16, phantom: false, pad: true, hpf: true, hpfHz: 60, pan: 0, lrAssign: true,
					fader: -60, mute: true, stagePos: { x: 4.5, y: 1.0, z: -9.5 },
					roleNote: "Walk-up award fanfare playback (closed-loop line)",
					sends: {
						M1: { db: -16, pre: true, assigned: true },
						MTX2: { db: -8, pre: false, assigned: true }
					}
				}
			],
			outputs: [
				{ bus: "LR", label: "Main Theater PA", fader: -2, mute: false },
				{ bus: "M1", label: "Stage Wedge", fader: -8, mute: false },
				{ bus: "FX1", label: "Concert Hall", fader: -12, mute: false },
				{ bus: "MTX2", label: "Broadcast Mix", fader: 0, mute: false }
			],
			cues: [
				{
					id: "rig_placement",
					t: 0,
					duration: 45,
					phase: "placement",
					ambienceProfile: "hvac_empty",
					title: "Phase 0: Speaker & Mic Placement",
					description: "Position theater FOH mains (QSC K12.2 / KS118), aim the stage wedge away from podium/lavs, and verify Host TwinPlex TL48, Winner TL45 & Shure MX412D podium placement.",
					narratorIntro: "Phase 0: Speaker & Mic Placement. Position theater FOH mains, aim the stage wedge, and verify worn lav & podium mic placements before soundcheck.",
					narratorComplete: "Theater placement locked in! FOH mains, wedge, lavs, and podium mic are ready for soundcheck.",
					objectives: [
						{ id: "gala_place_foh", text: "Position theater FOH mains and subs", xp: 30, rule: "placement_foh_ready" },
						{ id: "gala_place_wedges", text: "Aim M1 stage wedge away from podium & lavs", xp: 30, rule: "placement_wedges_ready" },
						{ id: "gala_place_mics", text: "Verify worn TwinPlex lavs & Shure MX412D podium mic", xp: 30, rule: "placement_mics_ready" }
					],
					actions: [
						{ type: "scene", preset: "theater", audiencePct: 0, listener: "foh" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "marker", label: "Cue 0: Speaker & Mic Placement" }
					],
					checklist: [
						"Select FOH speaker model (QSC K12.2 or JBL) & verify aim",
						"Aim M1 wedge away from Host/Winner lavs and podium",
						"Confirm TwinPlex TL48/TL45 chest placement & podium gooseneck"
					],
					coachTips: [
						"Theater balconies reflect off the back wall — keep FOH tilt aimed at the main seating rake"
					],
					targets: {
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "soundcheck",
					t: 45,
					duration: 60,
					phase: "soundcheck",
					timeLimitSec: 60,
					ambienceProfile: "hvac_empty",
					title: "Pre-Doors Gala Sound Check (Timed)",
					description: "Limited-time 60s check in the empty theater before dinner doors. Read Host TL48, Winner TL45, Podium MX412D, Piano, and Strings one at a time, verify HPF/GBF margin, and park mics muted.",
					narratorIntro: "Chapter 1: Theater Gala Soundcheck. You have 60 seconds before dinner doors! Read Host TL48, Winner TL45, Podium MX412D, Piano, and Strings one by one.",
					narratorComplete: "Gala soundcheck cleared! All theater mics are rung out and safely muted.",
					objectives: [
						{ id: "gala_sc_read", text: "Read all 5 gala mics before the 60s clock expires", xp: 50, rule: "soundcheck_all_read" },
						{ id: "gala_sc_hpf", text: "Engage HPF on all speech & lav channels", xp: 30, rule: "hpf_speech_engaged" },
						{ id: "gala_sc_gbf", text: "Keep GBF margin healthy", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "scene", preset: "theater", audiencePct: 15, listener: "wedge" },
						{ type: "bus_mute", bus: "FX1", mute: true },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "mute", ch: 3, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "mute", ch: 5, mute: true },
						{ type: "hpf", ch: 0, enabled: true, hz: 115 },
						{ type: "hpf", ch: 1, enabled: true, hz: 105 },
						{ type: "hpf", ch: 2, enabled: true, hz: 120 },
						{ type: "marker", label: "Cue 1: Pre-Doors Sound Check (60s)" }
					],
					checklist: [
						"Read all 5 stage mics/lines before the 60s countdown ends",
						"Confirm HPF is engaged on TL48/TL45/MX412D mics",
						"Keep all speech mics parked muted ready for dinner doors"
					],
					coachTips: [
						"Omni TwinPlex lavs read clean against M1 wedge when kept under -18 dB send"
					],
					targets: {
						requireMicCheck: true,
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "dinner_underscore",
					t: 105,
					duration: 60,
					phase: "doors",
					ambienceProfile: "doors_murmur",
					title: "Dinner Underscore",
					description: "Grand piano soft underscore while guests dine. All speech mics muted.",
					narratorIntro: "Doors open for gala dinner! Hold the Grand Piano underscore softly while keeping all speech mics muted.",
					narratorComplete: "Dinner service complete. Theater lights dim for the Host.",
					objectives: [
						{ id: "gala_dinner_piano", text: "Hold Piano underscore cleanly in LR", xp: 30, rule: { type: "ch_unmuted", ch: 3 } },
						{ id: "gala_dinner_muted", text: "Keep all speech & podium mics muted", xp: 40, rule: "stage_mics_muted" }
					],
					actions: [
						{ type: "scene", preset: "theater", audiencePct: 85, listener: "foh" },
						{ type: "bus_mute", bus: "FX1", mute: false },
						{ type: "fader", ch: 3, db: -10 },
						{ type: "mute", ch: 3, mute: false },
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "marker", label: "Cue 2: Dinner Underscore" }
					],
					checklist: ["Verify piano sits gently behind table conversation"],
					coachTips: ["Theater RT60 carries mid-low frequencies — keep HPF around 55 Hz"],
					targets: {
						faders: [{ ch: 3, minDb: -16, maxDb: -4, label: "Piano" }],
						muted: [0, 1, 2],
						unmuted: [3],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "host_open",
					t: 165,
					duration: 50,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Host Opening Monologue",
					description: "Dip piano underscore, open Host TL48 lav.",
					narratorIntro: "Showtime in the theater! Dip the piano underscore and bring up Host TL48 cleanly.",
					narratorComplete: "Host monologue landed with crisp balcony intelligibility.",
					objectives: [
						{ id: "gala_host_live", text: "Unmute Host Lav (Ch 1) for opening", xp: 35, rule: { type: "ch_unmuted", ch: 0 } },
						{ id: "gala_host_gbf", text: "Maintain clean GBF margin", xp: 25, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "fader", ch: 3, db: -24 },
						{ type: "fader", ch: 0, db: 0 },
						{ type: "mute", ch: 0, mute: false },
						{ type: "marker", label: "Cue 3: Host Opening" }
					],
					checklist: ["Confirm TL48 presence keeps articulation crisp in balcony"],
					coachTips: ["TL48 has a slight speech-optimized lift for dramatic clarity"],
					targets: {
						faders: [{ ch: 0, minDb: -5, maxDb: 4, label: "Host Lav" }],
						unmuted: [0],
						maxFeedbackEvents: 0,
						minGbfDb: 5,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "award_walkup",
					t: 215,
					duration: 40,
					phase: "show",
					ambienceProfile: "show_lively",
					title: "Award Fanfare & Walk-Up",
					description: "Fire brass fanfare and bring up string swell as recipient walks on.",
					narratorIntro: "Envelope opened! Fire the Brass Fanfare and Strings swell as the winner walks to the lectern.",
					narratorComplete: "Walk-up fanfare peaked cleanly without clipping.",
					objectives: [
						{ id: "gala_fanfare_live", text: "Fire Fanfare playback (Ch 6) cleanly", xp: 30, rule: { type: "ch_unmuted", ch: 5 } },
						{ id: "gala_fanfare_clip", text: "Keep brass fanfare free of clipping", xp: 25, rule: "no_clipping" }
					],
					actions: [
						{ type: "mute", ch: 0, mute: true },
						{ type: "fader", ch: 5, db: -4 },
						{ type: "mute", ch: 5, mute: false },
						{ type: "fader", ch: 4, db: -12 },
						{ type: "mute", ch: 4, mute: false },
						{ type: "marker", label: "Cue 4: Award Walk-Up" }
					],
					checklist: ["Watch fanfare peak headroom below -3 dBFS"],
					coachTips: ["Dip fanfare quickly once winner reaches the podium"],
					targets: {
						faders: [{ ch: 5, minDb: -10, maxDb: 1, label: "Fanfare" }],
						unmuted: [5],
						maxFeedbackEvents: 0,
						minGbfDb: 5,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "acceptance_speech",
					t: 255,
					duration: 60,
					phase: "show",
					ambienceProfile: "show_quiet",
					title: "Acceptance Speech",
					description: "Open Winner TL45 & Podium MX412D PTT mic cleanly while ducking fanfare.",
					narratorIntro: "Winner reaches the lectern! Duck the fanfare, open Winner TL45, and key the Shure MX412D Podium PTT mic.",
					narratorComplete: "Acceptance speech captured clearly at the podium.",
					objectives: [
						{ id: "gala_ptt_live", text: "Key Podium PTT mic (Ch 3) live", xp: 40, rule: { type: "ch_unmuted", ch: 2 } },
						{ id: "gala_speech_gbf", text: "Keep speech GBF healthy", xp: 30, rule: "gbf_healthy" }
					],
					actions: [
						{ type: "mute", ch: 5, mute: true },
						{ type: "mute", ch: 4, mute: true },
						{ type: "fader", ch: 1, db: 0 },
						{ type: "mute", ch: 1, mute: false },
						{ type: "fader", ch: 2, db: -4 },
						{ type: "mute", ch: 2, mute: false },
						{ type: "marker", label: "Cue 5: Acceptance Speech" }
					],
					checklist: ["Confirm cardioid MX412D rejects podium bounce"],
					coachTips: ["Don't run two adjacent mics at identical level — phase comb-filters speech"],
					targets: {
						faders: [
							{ ch: 1, minDb: -5, maxDb: 4, label: "Winner 1" },
							{ ch: 2, minDb: -10, maxDb: 2, label: "Podium" }
						],
						muted: [5],
						unmuted: [1, 2],
						maxFeedbackEvents: 0,
						minGbfDb: 4,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				},
				{
					id: "gala_finale",
					t: 315,
					duration: 45,
					phase: "outro",
					ambienceProfile: "doors_murmur",
					title: "Gala Closing & Exit",
					description: "Mute speech mics and restore grand piano & strings for exit.",
					narratorIntro: "Final curtain! Mute all hot speech and podium mics, and restore Piano & Strings for the exit.",
					narratorComplete: "All wireless and podium mics muted. Gala finale complete!",
					objectives: [
						{ id: "gala_outro_muted", text: "Mute all hot speech & podium mics", xp: 40, rule: "hot_mics_muted" },
						{ id: "gala_outro_music", text: "Restore Piano exit music cleanly", xp: 30, rule: { type: "ch_unmuted", ch: 3 } }
					],
					actions: [
						{ type: "mute", ch: 0, mute: true },
						{ type: "mute", ch: 1, mute: true },
						{ type: "mute", ch: 2, mute: true },
						{ type: "fader", ch: 3, db: -8 },
						{ type: "mute", ch: 3, mute: false },
						{ type: "fader", ch: 4, db: -12 },
						{ type: "mute", ch: 4, mute: false },
						{ type: "marker", label: "Cue 6: Gala Closing" }
					],
					checklist: ["Mute all wireless mics before final curtain"],
					coachTips: ["Bring hall reverb slightly down if crowd exit noise rises"],
					targets: {
						faders: [{ ch: 3, minDb: -14, maxDb: -2, label: "Piano" }],
						muted: [0, 1, 2],
						unmuted: [3, 4],
						maxFeedbackEvents: 0,
						minGbfDb: 6,
						maxClipCount: 0,
						maxPeakDb: -0.5
					}
				}
			]
		}
	};

	var TEMPLATE_ORDER = ["corporate_conference", "music_performance", "corporate_awards_gala"];
	var _customLayoutsHydrated = false;

	function hydrateCustomLayoutsOnce(explicitStorage) {
		if (_customLayoutsHydrated && !explicitStorage) return;
		syncCustomLayoutsFromStorage(explicitStorage);
		_customLayoutsHydrated = true;
	}

	function getTemplate(id) {
		if (typeof id !== "string" || !id) return null;
		hydrateCustomLayoutsOnce();
		if (customTemplates[id]) return customTemplates[id];
		if (TEMPLATES[id]) return TEMPLATES[id];
		return null;
	}

	function registerCustomTemplate(tpl) {
		if (!tpl || !tpl.id) return null;
		customTemplates[tpl.id] = tpl;
		return tpl;
	}

	function listTemplates() {
		hydrateCustomLayoutsOnce();
		var out = [];
		var seen = {};
		for (var i = 0; i < TEMPLATE_ORDER.length; i++) {
			var tid = TEMPLATE_ORDER[i];
			var t = customTemplates[tid] || TEMPLATES[tid];
			if (t) {
				out.push(t);
				seen[tid] = true;
			}
		}
		for (var k in TEMPLATES) {
			if (Object.prototype.hasOwnProperty.call(TEMPLATES, k) && !seen[k]) {
				out.push(customTemplates[k] || TEMPLATES[k]);
				seen[k] = true;
			}
		}
		for (var ck in customTemplates) {
			if (Object.prototype.hasOwnProperty.call(customTemplates, ck) && customTemplates[ck] && !seen[ck]) {
				out.push(customTemplates[ck]);
				seen[ck] = true;
			}
		}
		return out;
	}

	function recomputeCueTimings(cues) {
		if (!Array.isArray(cues)) return [];
		var cursor = 0;
		for (var i = 0; i < cues.length; i++) {
			var c = cues[i];
			if (!c || typeof c !== "object") continue;
			var dur = isFiniteNum(c.duration) && c.duration > 0 ? Math.round(c.duration) : 45;
			c.t = cursor;
			c.duration = dur;
			var ph = VALID_PHASE_SET[c.phase] ? c.phase : "show";
			c.phase = ph;
			c.ambienceProfile = normalizeAmbienceProfile(c.ambienceProfile, defaultAmbienceForPhase(ph));
			if (!Array.isArray(c.actions)) c.actions = [];
			if (!Array.isArray(c.checklist)) c.checklist = [];
			if (!Array.isArray(c.coachTips)) c.coachTips = [];
			cursor += dur;
		}
		return cues;
	}

	function saveCustomLayout(tpl, opts) {
		if (!tpl || typeof tpl !== "object") throw new Error("Template object required");
		var o = opts || {};
		var clone = deepClone(tpl);
		if (!clone.id || typeof clone.id !== "string") {
			clone.id = "custom_show_" + Date.now();
		}
		if (!clone.name || typeof clone.name !== "string") {
			clone.name = clone.id;
		}
		if (!Array.isArray(clone.inputs) || clone.inputs.length === 0) {
			clone.inputs = [{
				ch: 0, name: "Ch 1", cat: "vox", color: CATEGORY_COLORS.vox,
				sourceId: "vox_lead_soprano", micId: "sm58", gain: 24,
				phantom: false, pad: false, hpf: true, hpfHz: 100, pan: 0,
				lrAssign: true, fader: 0, mute: false, sends: {}
			}];
		}
		if (!Array.isArray(clone.outputs) || clone.outputs.length === 0) {
			clone.outputs = [{ bus: "LR", label: "Main PA", fader: 0, mute: false }];
		}
		if (!Array.isArray(clone.cues) || clone.cues.length === 0) {
			clone.cues = [{
				id: "scene_1", t: 0, duration: 45, phase: "show",
				ambienceProfile: "show_quiet", title: "Scene 1",
				description: "Custom show scene", actions: [], checklist: [], coachTips: []
			}];
		}
		recomputeCueTimings(clone.cues);
		clone.isCustom = true;
		clone.updatedAt = new Date().toISOString();
		customTemplates[clone.id] = clone;
		var stored = readCustomLayouts(o.storage);
		stored[clone.id] = clone;
		writeCustomLayouts(stored, o.storage);
		if (defaultRunner) {
			try {
				var drState = defaultRunner.getState();
				if (drState && drState.templateId === clone.id && typeof defaultRunner.syncTemplate === "function") {
					defaultRunner.syncTemplate(clone);
				}
			} catch (e) {}
		}
		return deepClone(clone);
	}

	function deleteCustomLayout(id, opts) {
		if (typeof id !== "string" || !id) return false;
		var o = opts || {};
		var existed = Boolean(customTemplates[id]);
		delete customTemplates[id];
		var stored = readCustomLayouts(o.storage);
		if (stored && Object.prototype.hasOwnProperty.call(stored, id)) {
			delete stored[id];
			writeCustomLayouts(stored, o.storage);
			existed = true;
		}
		if (existed && defaultRunner) {
			try {
				var drState = defaultRunner.getState();
				if (drState && drState.templateId === id && typeof defaultRunner.syncTemplate === "function") {
					var fallback = getTemplate(id) || listTemplates()[0];
					if (fallback) defaultRunner.syncTemplate(fallback);
				}
			} catch (e) {}
		}
		return existed;
	}

	function ensureEditableTemplate(tplId, opts) {
		var base = getTemplate(tplId);
		if (!base) throw new Error("Unknown show template: " + String(tplId));
		var clone = deepClone(base);
		if (opts && opts.asNewId) clone.id = String(opts.asNewId);
		return clone;
	}

	function normalizeCueObject(cue, tpl, idx) {
		var c = deepClone(cue && typeof cue === "object" ? cue : {});
		var existingIds = {};
		if (tpl && Array.isArray(tpl.cues)) {
			for (var i = 0; i < tpl.cues.length; i++) {
				if (tpl.cues[i] && tpl.cues[i].id) existingIds[tpl.cues[i].id] = true;
			}
		}
		var baseId = (c.id && typeof c.id === "string") ? c.id.trim() : ("scene_" + (idx + 1));
		if (!baseId) baseId = "scene_" + (idx + 1);
		var uniqueId = baseId;
		var suffix = 2;
		while (existingIds[uniqueId]) {
			uniqueId = baseId + "_" + suffix++;
		}
		c.id = uniqueId;
		c.title = (c.title && typeof c.title === "string") ? c.title : ("Scene " + (idx + 1));
		c.phase = VALID_PHASE_SET[c.phase] ? c.phase : "show";
		c.duration = isFiniteNum(c.duration) && c.duration > 0 ? Math.round(c.duration) : 45;
		c.ambienceProfile = normalizeAmbienceProfile(c.ambienceProfile, defaultAmbienceForPhase(c.phase));
		c.description = typeof c.description === "string" ? c.description : "";
		c.actions = Array.isArray(c.actions) ? c.actions : [];
		c.checklist = Array.isArray(c.checklist) ? c.checklist : [];
		c.coachTips = Array.isArray(c.coachTips) ? c.coachTips : [];
		if (c.roomPreset !== undefined || c.audiencePct !== undefined || c.listener !== undefined) {
			var hasSceneAct = false;
			for (var ai = 0; ai < c.actions.length; ai++) {
				if (c.actions[ai] && c.actions[ai].type === "scene") {
					if (c.roomPreset !== undefined) c.actions[ai].preset = c.roomPreset;
					if (isFiniteNum(c.audiencePct)) c.actions[ai].audiencePct = clamp(c.audiencePct, 0, 100);
					if (c.listener !== undefined) c.actions[ai].listener = c.listener;
					hasSceneAct = true;
					break;
				}
			}
			if (!hasSceneAct) {
				c.actions.unshift({
					type: "scene",
					preset: c.roomPreset || (tpl && tpl.roomPreset) || "ballroom",
					audiencePct: isFiniteNum(c.audiencePct) ? clamp(c.audiencePct, 0, 100) : ((tpl && isFiniteNum(tpl.audiencePct)) ? tpl.audiencePct : 70),
					listener: c.listener || "foh"
				});
			}
		}
		return c;
	}

	function addCueToTemplate(tplId, cue, index, opts) {
		var tpl = ensureEditableTemplate(tplId, opts);
		var cues = Array.isArray(tpl.cues) ? tpl.cues : (tpl.cues = []);
		var insertAt = (typeof index === "number" && Number.isInteger(index))
			? clamp(index, 0, cues.length)
			: cues.length;
		var newCue = normalizeCueObject(cue, tpl, insertAt);
		cues.splice(insertAt, 0, newCue);
		recomputeCueTimings(cues);
		return saveCustomLayout(tpl, opts);
	}

	function updateCueInTemplate(tplId, cueId, patch, opts) {
		var tpl = ensureEditableTemplate(tplId, opts);
		var cues = Array.isArray(tpl.cues) ? tpl.cues : [];
		var idx = -1;
		for (var i = 0; i < cues.length; i++) {
			if (cues[i] && (cues[i].id === cueId || (typeof cueId === "number" && i === cueId))) {
				idx = i;
				break;
			}
		}
		if (idx < 0) return null;
		var c = cues[idx];
		var p = (patch && typeof patch === "object") ? patch : {};
		if (typeof p.title === "string" && p.title.trim()) c.title = p.title.trim();
		if (typeof p.description === "string") c.description = p.description;
		if (p.phase !== undefined && VALID_PHASE_SET[p.phase]) c.phase = p.phase;
		if (isFiniteNum(p.duration) && p.duration > 0) c.duration = Math.round(p.duration);
		if (p.ambienceProfile !== undefined && VALID_AMBIENCE_SET[p.ambienceProfile]) c.ambienceProfile = p.ambienceProfile;
		if (p.scenarioId !== undefined) c.scenarioId = p.scenarioId || undefined;
		if (Array.isArray(p.actions)) c.actions = deepClone(p.actions);
		if (Array.isArray(p.checklist)) c.checklist = p.checklist.slice();
		if (Array.isArray(p.coachTips)) c.coachTips = p.coachTips.slice();
		if (p.roomPreset !== undefined || p.audiencePct !== undefined || p.listener !== undefined) {
			if (!Array.isArray(c.actions)) c.actions = [];
			var foundScene = false;
			for (var ai = 0; ai < c.actions.length; ai++) {
				if (c.actions[ai] && c.actions[ai].type === "scene") {
					if (p.roomPreset !== undefined) c.actions[ai].preset = p.roomPreset;
					if (isFiniteNum(p.audiencePct)) c.actions[ai].audiencePct = clamp(p.audiencePct, 0, 100);
					if (p.listener !== undefined) c.actions[ai].listener = p.listener;
					foundScene = true;
					break;
				}
			}
			if (!foundScene) {
				c.actions.unshift({
					type: "scene",
					preset: p.roomPreset || tpl.roomPreset || "ballroom",
					audiencePct: isFiniteNum(p.audiencePct) ? clamp(p.audiencePct, 0, 100) : (isFiniteNum(tpl.audiencePct) ? tpl.audiencePct : 70),
					listener: p.listener || "foh"
				});
			}
		}
		if (typeof p.moveToIndex === "number" && Number.isInteger(p.moveToIndex)) {
			var targetIdx = clamp(p.moveToIndex, 0, cues.length - 1);
			if (targetIdx !== idx) {
				cues.splice(idx, 1);
				cues.splice(targetIdx, 0, c);
			}
		}
		recomputeCueTimings(cues);
		return saveCustomLayout(tpl, opts);
	}

	function removeCueFromTemplate(tplId, cueId, opts) {
		var tpl = ensureEditableTemplate(tplId, opts);
		var cues = Array.isArray(tpl.cues) ? tpl.cues : [];
		if (cues.length <= 1) return saveCustomLayout(tpl, opts);
		var next = [];
		for (var i = 0; i < cues.length; i++) {
			if (cues[i] && cues[i].id !== cueId) next.push(cues[i]);
		}
		if (next.length === 0) return saveCustomLayout(tpl, opts);
		tpl.cues = next;
		recomputeCueTimings(tpl.cues);
		return saveCustomLayout(tpl, opts);
	}

	function upsertCueChannelAction(actions, ch, type, payload, matchBus) {
		for (var i = 0; i < actions.length; i++) {
			var a = actions[i];
			if (!a || a.type !== type || a.ch !== ch) continue;
			if (matchBus !== undefined && a.bus !== matchBus) continue;
			for (var k in payload) {
				if (Object.prototype.hasOwnProperty.call(payload, k)) a[k] = payload[k];
			}
			return actions;
		}
		actions.push(Object.assign({ type: type, ch: ch }, payload));
		return actions;
	}

	function assignAudioToCue(tplId, cueId, ch, opts) {
		var chIdx = Number(ch);
		if (!Number.isInteger(chIdx) || chIdx < 0 || chIdx > 23) {
			throw new Error("Invalid channel index: " + ch);
		}
		var o = opts || {};
		var tpl = ensureEditableTemplate(tplId, o);
		var cue = null;
		for (var i = 0; i < tpl.cues.length; i++) {
			if (tpl.cues[i] && tpl.cues[i].id === cueId) {
				cue = tpl.cues[i];
				break;
			}
		}
		if (!cue) throw new Error("Unknown cueId: " + String(cueId));
		if (!Array.isArray(cue.actions)) cue.actions = [];

		// Ensure channel exists in tpl.inputs
		var inp = null;
		for (var ii = 0; ii < tpl.inputs.length; ii++) {
			if (tpl.inputs[ii] && tpl.inputs[ii].ch === chIdx) {
				inp = tpl.inputs[ii];
				break;
			}
		}
		if (!inp && !o.remove) {
			var srcInfo = o.sourceId ? resolveSource(o.sourceId) : null;
			var cat = (o.category || (srcInfo && srcInfo.source && srcInfo.source.category) || "inst");
			inp = {
				ch: chIdx,
				name: o.name || (srcInfo && srcInfo.source && srcInfo.source.name) || ("Ch " + (chIdx + 1)),
				cat: cat,
				color: CATEGORY_COLORS[cat] || CATEGORY_COLORS.inst,
				sourceId: o.sourceId || "warm_pad_amaj7",
				micId: "direct_line",
				inputType: "line",
				closedLoop: true,
				gain: 18,
				phantom: false,
				pad: false,
				hpf: false,
				hpfHz: 80,
				pan: 0,
				lrAssign: true,
				fader: isFiniteNum(o.faderDb) ? o.faderDb : 0,
				mute: typeof o.mute === "boolean" ? o.mute : false,
				sends: {}
			};
			tpl.inputs.push(inp);
			tpl.inputs.sort(function (a, b) { return a.ch - b.ch; });
		}

		if (o.remove) {
			cue.actions = cue.actions.filter(function (a) {
				if (!a || a.ch !== chIdx) return true;
				return !(a.type === "source" || a.type === "fader" || a.type === "mute" || a.type === "send");
			});
		} else {
			if (o.sourceId !== undefined && o.sourceId !== null && o.sourceId !== "") {
				upsertCueChannelAction(cue.actions, chIdx, "source", { sourceId: o.sourceId });
				if (inp && !inp.sourceId) inp.sourceId = o.sourceId;
			}
			if (isFiniteNum(o.faderDb)) {
				upsertCueChannelAction(cue.actions, chIdx, "fader", { db: clamp(round1(o.faderDb), -60, 10) });
			}
			if (typeof o.mute === "boolean") {
				upsertCueChannelAction(cue.actions, chIdx, "mute", { mute: o.mute });
			}
			if (o.sends && typeof o.sends === "object") {
				var sKeys = Object.keys(o.sends);
				for (var sk = 0; sk < sKeys.length; sk++) {
					var bk = sKeys[sk];
					if (!VALID_BUS_SET[bk]) continue;
					var sv = o.sends[bk];
					var sDb = isFiniteNum(sv) ? sv : (sv && isFiniteNum(sv.db) ? sv.db : -12);
					var sPre = (sv && typeof sv.pre === "boolean") ? sv.pre : Boolean(MONITOR_BUS_SET[bk]);
					var sAss = (sv && typeof sv.assigned === "boolean") ? sv.assigned : true;
					upsertCueChannelAction(cue.actions, chIdx, "send", {
						bus: bk,
						db: clamp(round1(sDb), -60, 10),
						pre: sPre,
						assigned: sAss
					}, bk);
				}
			}
		}
		return saveCustomLayout(tpl, o);
	}

	function insertStemsIntoShow(tplId, stemEntries, opts) {
		var o = opts || {};
		var entries = Array.isArray(stemEntries) ? stemEntries : (stemEntries ? [stemEntries] : []);
		if (entries.length === 0) throw new Error("At least one stem entry is required");
		var tpl = ensureEditableTemplate(tplId, o);
		var ctx = getCtxSafe(o.ctx);

		// Determine target cue IDs
		var targetCueIds = [];
		if (Array.isArray(o.cueIds) && o.cueIds.length > 0) {
			targetCueIds = o.cueIds.slice();
		} else if (o.cueId) {
			targetCueIds = [o.cueId];
		} else if (tpl.cues.length > 0) {
			var defaultCue = tpl.cues[0];
			for (var ci = 0; ci < tpl.cues.length; ci++) {
				if (tpl.cues[ci] && tpl.cues[ci].phase !== "soundcheck") {
					defaultCue = tpl.cues[ci];
					break;
				}
			}
			if (defaultCue) targetCueIds = [defaultCue.id];
		}
		var targetSet = {};
		for (var ti = 0; ti < targetCueIds.length; ti++) targetSet[targetCueIds[ti]] = true;

		var usedCh = {};
		for (var ui = 0; ui < tpl.inputs.length; ui++) {
			if (tpl.inputs[ui]) usedCh[tpl.inputs[ui].ch] = true;
		}
		var startCh = isFiniteNum(o.startCh) ? clamp(Math.floor(o.startCh), 0, 23) : 0;
		var muteOthers = o.muteInOtherCues !== false;
		var mapped = [];

		for (var si = 0; si < entries.length; si++) {
			var raw = entries[si];
			var item = (typeof raw === "string") ? { sourceId: raw } : (raw || {});
			var sourceId = item.sourceId || item.id;
			if (!sourceId) continue;
			var srcMeta = resolveSource(sourceId);
			var chIdx = (typeof item.ch === "number" && Number.isInteger(item.ch) && item.ch >= 0 && item.ch <= 23) ? item.ch : -1;
			if (chIdx < 0) {
				for (var cand = startCh; cand < 24; cand++) {
					if (!usedCh[cand]) { chIdx = cand; break; }
				}
				if (chIdx < 0) {
					for (var cand2 = 0; cand2 < 24; cand2++) {
						if (!usedCh[cand2]) { chIdx = cand2; break; }
					}
				}
				if (chIdx < 0) chIdx = clamp(si, 0, 23);
			}
			usedCh[chIdx] = true;

			var cat = item.category || (srcMeta.source && srcMeta.source.category) || "inst";
			if (!CATEGORY_COLORS[cat]) cat = "inst";
			var stemName = String(item.name || (srcMeta.source && srcMeta.source.name) || ("Stem " + (chIdx + 1))).slice(0, 24);
			var faderDb = isFiniteNum(item.faderDb) ? clamp(round1(item.faderDb), -60, 10) : (isFiniteNum(o.faderDb) ? clamp(round1(o.faderDb), -60, 10) : 0);
			var sends = item.sends || o.sends || null;

			// Upsert into tpl.inputs
			var existingInp = null;
			for (var ei = 0; ei < tpl.inputs.length; ei++) {
				if (tpl.inputs[ei] && tpl.inputs[ei].ch === chIdx) {
					existingInp = tpl.inputs[ei];
					break;
				}
			}
			if (existingInp) {
				existingInp.name = stemName;
				existingInp.cat = cat;
				existingInp.color = CATEGORY_COLORS[cat];
				existingInp.sourceId = sourceId;
				existingInp.lrAssign = true;
			} else {
				tpl.inputs.push({
					ch: chIdx,
					name: stemName,
					cat: cat,
					color: CATEGORY_COLORS[cat],
					sourceId: sourceId,
					micId: "playback_stereo",
					inputType: "line",
					closedLoop: true,
					gain: 18,
					phantom: false,
					pad: false,
					hpf: cat === "vox",
					hpfHz: cat === "vox" ? 100 : 40,
					pan: 0,
					lrAssign: true,
					fader: faderDb,
					mute: true,
					sends: sends ? deepClone(sends) : {}
				});
			}
			tpl.inputs.sort(function (a, b) { return a.ch - b.ch; });

			// Insert cue actions
			for (var qi = 0; qi < tpl.cues.length; qi++) {
				var q = tpl.cues[qi];
				if (!q) continue;
				if (!Array.isArray(q.actions)) q.actions = [];
				if (targetSet[q.id]) {
					upsertCueChannelAction(q.actions, chIdx, "source", { sourceId: sourceId });
					upsertCueChannelAction(q.actions, chIdx, "mute", { mute: false });
					upsertCueChannelAction(q.actions, chIdx, "fader", { db: faderDb });
					if (sends && typeof sends === "object") {
						var sbKeys = Object.keys(sends);
						for (var sb = 0; sb < sbKeys.length; sb++) {
							var bk = sbKeys[sb];
							if (!VALID_BUS_SET[bk]) continue;
							var sv = sends[bk];
							upsertCueChannelAction(q.actions, chIdx, "send", {
								bus: bk,
								db: isFiniteNum(sv) ? sv : (sv && isFiniteNum(sv.db) ? sv.db : -12),
								pre: (sv && typeof sv.pre === "boolean") ? sv.pre : Boolean(MONITOR_BUS_SET[bk]),
								assigned: (sv && typeof sv.assigned === "boolean") ? sv.assigned : true
							}, bk);
						}
					}
				} else if (muteOthers) {
					var hasMute = q.actions.some(function (a) { return a && a.type === "mute" && a.ch === chIdx; });
					if (!hasMute) {
						q.actions.push({ type: "mute", ch: chIdx, mute: true });
					}
				}
			}

			// Sync live ctx strip source & metadata
			if (ctx) {
				if (typeof ctx.updateInputMeta === "function") {
					try { ctx.updateInputMeta(chIdx, { name: stemName, cat: cat }); } catch (e) {}
				}
				applyControlSafe(ctx, { control: "channel_name", ch: chIdx, name: stemName });
				applyControlSafe(ctx, { control: "lr_assign", ch: chIdx, value: true });
				applyResolvedSourceToStrip(ctx, chIdx, sourceId);
			}

			mapped.push({ ch: chIdx, sourceId: sourceId, name: stemName, cat: cat, cueIds: targetCueIds.slice() });
		}

		// Activate SF.patch inputs
		if (ns.patch && typeof ns.patch.setActiveInputs === "function") {
			try {
				ns.patch.setActiveInputs(tpl.inputs.map(function (inp) { return inp.ch; }));
			} catch (e) {}
		}

		var saved = saveCustomLayout(tpl, o);
		return { ok: true, template: saved, mapped: mapped };
	}

	function getTotalDurationSec(template) {
		if (!template || !Array.isArray(template.cues) || template.cues.length === 0) return 0;
		var maxEnd = 0;
		for (var i = 0; i < template.cues.length; i++) {
			var c = template.cues[i];
			var end = (Number(c.t) || 0) + Math.max(0, Number(c.duration) || 0);
			if (end > maxEnd) maxEnd = end;
		}
		return maxEnd;
	}

	// ---------------- Template Validation ----------------
	function validateTemplate(template) {
		var errors = [];
		var warnings = [];
		if (!template || typeof template !== "object") {
			return { valid: false, errors: ["Template must be an object"], warnings: [] };
		}
		if (!template.id || typeof template.id !== "string") errors.push("Missing template.id");
		if (!template.name || typeof template.name !== "string") errors.push("Missing template.name");

		var inputs = Array.isArray(template.inputs) ? template.inputs : [];
		if (inputs.length === 0) errors.push("Template must define at least 1 input");
		if (inputs.length > 24) errors.push("Template exceeds 24 Qu-24 input channels (" + inputs.length + ")");

		var seenCh = {};
		var micsDb = getMicsDb();
		var hasSources = Boolean(ns.sources && (typeof ns.sources.getFactory === "function" || Array.isArray(ns.sources.FACTORY)));

		for (var i = 0; i < inputs.length; i++) {
			var inp = inputs[i];
			if (!inp || typeof inp !== "object") {
				errors.push("Input[" + i + "] invalid");
				continue;
			}
			var ch = inp.ch;
			if (typeof ch !== "number" || !Number.isInteger(ch) || ch < 0 || ch > 23) {
				errors.push("Input[" + i + "] invalid ch: " + ch);
			} else if (seenCh[ch]) {
				errors.push("Duplicate input channel index: " + ch);
			} else {
				seenCh[ch] = true;
			}
			if (inp.sourceId && (hasSources || ns.library)) {
				var resolvedSrc = resolveSource(inp.sourceId);
				if (!resolvedSrc.found) {
					errors.push("Input ch " + ch + " references unknown sourceId: " + inp.sourceId);
				}
			}
			if (inp.micId && micsDb) {
				var resolved = resolveMicMeta(inp.micId);
				if (!micsDb[resolved.resolvedId]) {
					errors.push("Input ch " + ch + " micId failed to resolve: " + inp.micId);
				} else if (resolved.usedFallback) {
					warnings.push("Input ch " + ch + " micId '" + inp.micId + "' using fallback '" + resolved.resolvedId + "'");
				}
			}
			if (inp.sends && typeof inp.sends === "object") {
				var sKeys = Object.keys(inp.sends);
				for (var sk = 0; sk < sKeys.length; sk++) {
					if (!VALID_BUS_SET[sKeys[sk]]) {
						errors.push("Input ch " + ch + " references unknown send bus: " + sKeys[sk]);
					}
				}
			}
		}

		var outputs = Array.isArray(template.outputs) ? template.outputs : [];
		var seenBus = {};
		for (var oi = 0; oi < outputs.length; oi++) {
			var outp = outputs[oi];
			if (!outp || !VALID_BUS_SET[outp.bus]) {
				errors.push("Output[" + oi + "] invalid bus: " + (outp && outp.bus));
			} else if (seenBus[outp.bus]) {
				errors.push("Duplicate output bus: " + outp.bus);
			} else {
				seenBus[outp.bus] = true;
			}
		}

		var cues = Array.isArray(template.cues) ? template.cues : [];
		if (cues.length === 0) errors.push("Template must define at least 1 cue");
		var seenCue = {};
		var prevT = -Infinity;
		for (var ci = 0; ci < cues.length; ci++) {
			var cue = cues[ci];
			if (!cue || typeof cue !== "object") {
				errors.push("Cue[" + ci + "] invalid");
				continue;
			}
			if (!cue.id || typeof cue.id !== "string") errors.push("Cue[" + ci + "] missing id");
			else if (seenCue[cue.id]) errors.push("Duplicate cue id: " + cue.id);
			else seenCue[cue.id] = true;

			if (!isFiniteNum(cue.t) || cue.t < 0) {
				errors.push("Cue '" + cue.id + "' invalid t: " + cue.t);
			} else if (cue.t < prevT) {
				errors.push("Cue '" + cue.id + "' time " + cue.t + " is out of order (< " + prevT + ")");
			} else {
				prevT = cue.t;
			}
			if (!isFiniteNum(cue.duration) || cue.duration <= 0) {
				errors.push("Cue '" + cue.id + "' invalid duration: " + cue.duration);
			}
			if (cue.phase !== undefined && !VALID_PHASE_SET[cue.phase]) {
				errors.push("Cue '" + cue.id + "' invalid phase: " + cue.phase);
			}
			if (cue.ambienceProfile !== undefined && !VALID_AMBIENCE_SET[cue.ambienceProfile]) {
				errors.push("Cue '" + cue.id + "' invalid ambienceProfile: " + cue.ambienceProfile);
			}
			if (cue.timeLimitSec !== undefined && (!isFiniteNum(cue.timeLimitSec) || cue.timeLimitSec <= 0)) {
				errors.push("Cue '" + cue.id + "' invalid timeLimitSec: " + cue.timeLimitSec);
			}
			var acts = Array.isArray(cue.actions) ? cue.actions : [];
			for (var ai = 0; ai < acts.length; ai++) {
				var act = acts[ai];
				if (!act || !VALID_ACTION_TYPES[act.type]) {
					errors.push("Cue '" + cue.id + "' invalid action type: " + (act && act.type));
				}
				if (act && act.type === "source" && (hasSources || ns.library) && !resolveSource(act.sourceId).found) {
					errors.push("Cue '" + cue.id + "' unknown sourceId: " + act.sourceId);
				}
			}
		}

		return {
			valid: errors.length === 0,
			errors: errors,
			warnings: warnings
		};
	}

	// ---------------- Rig Inspection, Speaker Builder & Adaptation ----------------
	function getSpeakersDb() {
		return (ns.acoustics && ns.acoustics.SPEAKERS && typeof ns.acoustics.SPEAKERS === "object")
			? ns.acoustics.SPEAKERS
			: null;
	}

	function resolveSpeakerId(id, fallbackId) {
		var db = getSpeakersDb();
		var raw = String(id || "");
		if (db) {
			if (raw && db[raw]) return raw;
			var fb = SPEAKER_FALLBACKS[raw] || fallbackId || "point_12_2way";
			if (db[fb]) return fb;
			if (db.point_12_2way) return "point_12_2way";
			var keys = Object.keys(db);
			if (keys.length > 0) return keys[0];
		}
		return SPEAKER_FALLBACKS[raw] || fallbackId || raw || "point_12_2way";
	}

	function speedOfSoundMs(room) {
		var tempC = (room && isFiniteNum(room.tempC)) ? room.tempC : 20;
		if (ns.acoustics && typeof ns.acoustics.speedOfSound === "function") {
			return ns.acoustics.speedOfSound(tempC);
		}
		return 331.3 + 0.606 * tempC;
	}

	function dist3(a, b) {
		var ax = (a && isFiniteNum(a.x)) ? a.x : 0;
		var ay = (a && isFiniteNum(a.y)) ? a.y : 0;
		var az = (a && isFiniteNum(a.z)) ? a.z : 0;
		var bx = (b && isFiniteNum(b.x)) ? b.x : 0;
		var by = (b && isFiniteNum(b.y)) ? b.y : 0;
		var bz = (b && isFiniteNum(b.z)) ? b.z : 0;
		var dx = ax - bx;
		var dy = ay - by;
		var dz = az - bz;
		return Math.sqrt(dx * dx + dy * dy + dz * dz);
	}

	function inferRole(strip, assignedSrc, libItem) {
		var cat = (strip && strip.cat && strip.cat !== "none") ? String(strip.cat).toLowerCase() : "";
		if (!cat && assignedSrc && assignedSrc.category && assignedSrc.category !== "other") {
			cat = String(assignedSrc.category).toLowerCase();
		}
		if (!cat && libItem && libItem.category && libItem.category !== "other") {
			cat = String(libItem.category).toLowerCase();
		}
		var nameOnly = strip && strip.name ? String(strip.name).toLowerCase() : "";
		var hint = [
			nameOnly,
			assignedSrc && assignedSrc.name ? assignedSrc.name : "",
			assignedSrc && assignedSrc.id ? assignedSrc.id : "",
			assignedSrc && assignedSrc.engine ? assignedSrc.engine : "",
			libItem && libItem.name ? libItem.name : ""
		].join(" ").toLowerCase();

		// Playback/walk-in beds override generic inst/fx labels by strip name
		if (/walk.?in|break.?mus|\bbgm\b|playback|laptop|sting|fanfare|house.?mus|\bdj\b/.test(nameOnly)) return "fx";
		// Trust explicit strip/library/source categories when present
		if (cat === "vox") return "vox";
		if (cat === "drums") return "drums";
		if (cat === "bass") return "bass";
		if (cat === "noise" || cat === "fx") return "fx";
		if (cat === "inst" || cat === "keys" || cat === "guitar") return "inst";

		// Infer from word-bounded hints when category is missing/other
		if (/\b(walk.?in|break.?mus|bgm|playback|laptop|sting|fanfare|dj|pink|white|sweep|noise)\b/.test(hint)) return "fx";
		if (/\b(vox|vocal|mc|host|keynote|panel|lav|mic|speech|podium|winner|qa|choir|talk)\b/.test(hint)) return "vox";
		if (/\b(kick|snare|hihat|hat|tom|cymbal|ride|oh|overhead|drum|perc)\b/.test(hint)) return "drums";
		if (/\b(bass|sub.?bs|upright)\b/.test(hint)) return "bass";
		if (/\b(gtr|guitar|key|keys|piano|epiano|organ|pad|str|strings|brass|horn|synth)\b/.test(hint)) return "inst";
		return cat || "inst";
	}

	function defaultSourceForRole(role, name) {
		var n = String(name || "").toLowerCase();
		if (role === "vox") {
			if (/soprano|hi|bgv 1|host/.test(n)) return "vox_lead_soprano";
			if (/tenor|lead|ld|keynote|panel 2|panel 4/.test(n)) return "vox_lead_tenor";
			if (/choir|aud/.test(n)) return "vox_choir_ensemble";
			return "vox_baritone_spoken";
		}
		if (role === "drums") {
			if (/kick/.test(n)) return "kick_punch";
			if (/snare|snr/.test(n)) return "snare_studio";
			if (/hat|hh/.test(n)) return "hihat_8ths";
			if (/floor|fl/.test(n)) return "tom_floor";
			if (/tom/.test(n)) return "tom_rack";
			if (/ride|oh/.test(n)) return "ride_cymbal";
			return "drum_bus_groove";
		}
		if (role === "bass") return "bass_fingered";
		if (role === "fx") {
			if (/sting|fanfare|brass/.test(n)) return "brass_stab";
			if (/laptop|video/.test(n)) return "keys_epiano";
			return "warm_pad_amaj7";
		}
		if (/ac.*gtr|acoustic/.test(n)) return "acoustic_guitar_strum";
		if (/el.*gtr|elec|crunch/.test(n)) return "electric_guitar_crunch";
		if (/piano|grand/.test(n)) return "piano_grand_chords";
		if (/str|string/.test(n)) return "string_section";
		if (/pad/.test(n)) return "warm_pad_amaj7";
		if (/brass|horn/.test(n)) return "brass_stab";
		return "keys_epiano";
	}

	function defaultMicForRole(role, name) {
		var n = String(name || "").toLowerCase();
		if (role === "vox") {
			if (/lav|panel|host|winner/.test(n)) return resolveMicId("shure_mx150");
			if (/earset|keynote/.test(n)) return resolveMicId("shure_mx153");
			return "sm58";
		}
		if (role === "drums") {
			if (/kick/.test(n)) return "beta52a";
			if (/snare|snr/.test(n)) return "sm57";
			if (/tom/.test(n)) return "e604";
			if (/hat|ride/.test(n)) return "km184";
			return "c414_cardioid";
		}
		if (role === "bass") return /\bdi\b/.test(n) ? resolveMicId("di_box") : "sm7b";
		if (role === "fx") return /laptop|video/.test(n) ? resolveMicId("direct_line") : resolveMicId("playback_stereo");
		if (/ac.*gtr|acoustic/.test(n)) return "km184";
		if (/el.*gtr|guitar/.test(n)) return "r121";
		return "c414_cardioid";
	}

	function isClosedLoopMicId(micId) {
		return micId === "direct_line" || micId === "di_box" || micId === "playback_stereo";
	}

	function isCheckableMicEntry(inp) {
		if (!inp) return false;
		var cat = String(inp.cat || "").toLowerCase();
		var name = String(inp.name || "").toLowerCase();
		if (/walk.?in|break.?mus|laptop|sting|fanfare|playback|bgm|dj/.test(name)) return false;
		if (cat === "noise") return false;
		if (cat === "fx" && (!inp.micId || inp.micId === "pzm_boundary" || isClosedLoopMicId(inp.micId) || inp.closedLoop === true)) return false;
		return cat === "vox" || cat === "drums" || cat === "bass" || cat === "inst" || Boolean(inp.micId);
	}

	function inspectRigAndSources(explicitCtx) {
		var ctx = getCtxSafe(explicitCtx);
		var scene = (ctx && ctx.acousticScene && typeof ctx.acousticScene === "object") ? ctx.acousticScene : null;
		var room = (scene && scene.room) || (ctx && ctx.room) || {};
		var roomPreset = String(room.preset || "club");
		var speakersRaw = (scene && Array.isArray(scene.speakers)) ? scene.speakers : [];
		var spkDb = getSpeakersDb();
		var micsDb = getMicsDb();
		var cMs = speedOfSoundMs(room);

		var fohMains = [];
		var subs = [];
		var stageMonitors = [];
		var delayAndFills = [];
		var presentBusSet = {};
		var monitorBusSet = {};
		var delayBusSet = {};
		var warnings = [];

		for (var i = 0; i < speakersRaw.length; i++) {
			var sp = speakersRaw[i];
			if (!sp || typeof sp !== "object") continue;
			var model = (spkDb && sp.speakerId && spkDb[sp.speakerId]) ? spkDb[sp.speakerId] : null;
			var kind = model && model.kind ? String(model.kind).toLowerCase() : "";
			var bus = String(sp.bus || "LR");
			var textHint = [sp.speakerId || "", sp.id || "", sp.name || ""].join(" ").toLowerCase();
			var entry = {
				id: sp.id || ("spk-" + i),
				name: sp.name || (model && model.name) || sp.speakerId || ("Speaker " + (i + 1)),
				speakerId: sp.speakerId || "point_12_2way",
				kind: kind || "point",
				bus: bus,
				pos: sp.pos ? deepClone(sp.pos) : { x: 0, y: 2.5, z: -5 },
				aim: sp.aim ? deepClone(sp.aim) : { az: 0, el: 0 },
				powerW: isFiniteNum(sp.powerW) ? sp.powerW : (model && isFiniteNum(model.powerW) ? model.powerW : 25)
			};
			if (VALID_BUS_SET[bus]) presentBusSet[bus] = true;

			if (kind === "sub" || /\bsub\b|subwoofer|dual18/.test(textHint)) {
				subs.push(entry);
			} else if (MONITOR_BUS_SET[bus] || kind === "wedge" || /wedge|stage.?mon/.test(textHint)) {
				stageMonitors.push(entry);
				if (VALID_BUS_SET[bus] && bus !== "LR") monitorBusSet[bus] = true;
			} else if (DELAY_FILL_BUS_SET[bus] || kind === "fill" || /delay|fill|balcony|overflow|tower/.test(textHint)) {
				delayAndFills.push(entry);
				if (VALID_BUS_SET[bus] && bus !== "LR") delayBusSet[bus] = true;
			} else {
				fohMains.push(entry);
			}
		}

		// Compute ideal delay ms for delay/fill speakers relative to nearest FOH main
		var refMains = fohMains.length > 0 ? fohMains : [{ pos: { x: 0, y: 3.0, z: -5.0 } }];
		var delayMsByBus = {};
		for (var di = 0; di < delayAndFills.length; di++) {
			var df = delayAndFills[di];
			var minDist = Infinity;
			for (var mi = 0; mi < refMains.length; mi++) {
				var d = dist3(df.pos, refMains[mi].pos);
				if (d < minDist) minDist = d;
			}
			var idealMs = Number.isFinite(minDist) ? round1((minDist / cMs) * 1000) : 0;
			df.idealDelayMs = idealMs;
			df.distanceFromMainM = Number.isFinite(minDist) ? round1(minDist) : 0;
			if (!isFiniteNum(delayMsByBus[df.bus]) || idealMs > delayMsByBus[df.bus]) {
				delayMsByBus[df.bus] = idealMs;
			}
		}

		var presentBuses = VALID_BUS_KEYS.filter(function (bk) { return Boolean(presentBusSet[bk]); });
		var monitorBuses = VALID_BUS_KEYS.filter(function (bk) { return Boolean(monitorBusSet[bk]); });
		var delayBuses = VALID_BUS_KEYS.filter(function (bk) { return Boolean(delayBusSet[bk]); });

		// Sources inspection via SF.patch, ctx.stripSources, ctx.snapshot.strips, ctx.acousticScene.mics & SF.library
		var activeInputs = [];
		if (ns.patch && typeof ns.patch.getActiveInputs === "function") {
			var rawAct = ns.patch.getActiveInputs();
			if (Array.isArray(rawAct)) {
				activeInputs = rawAct.filter(function (n) { return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < 24; });
				activeInputs.sort(function (a, b) { return a - b; });
			}
		}
		var strips = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips : [];
		if (activeInputs.length === 0) {
			var stripCount = strips.length > 0 ? Math.min(24, strips.length) : 12;
			for (var ai = 0; ai < stripCount; ai++) activeInputs.push(ai);
		}
		var stripSources = (ctx && ctx.stripSources && typeof ctx.stripSources === "object") ? ctx.stripSources : {};
		var sceneMics = (scene && Array.isArray(scene.mics)) ? scene.mics : [];
		var customLibItems = getCustomLibraryItems();
		var customLibById = {};
		for (var li = 0; li < customLibItems.length; li++) {
			customLibById[customLibItems[li].id] = customLibItems[li];
		}

		var byRole = { vox: 0, drums: 0, bass: 0, inst: 0, fx: 0 };
		var items = [];
		var customLibraryCount = 0;
		var factoryCount = 0;
		var unassignedCount = 0;
		var voxNoHpf = 0;
		var wornCount = 0;

		for (var idx = 0; idx < activeInputs.length; idx++) {
			var ch = activeInputs[idx];
			var strip = strips[ch] || null;
			var assigned = stripSources[ch] || null;
			var micEntry = null;
			for (var sm = 0; sm < sceneMics.length; sm++) {
				if (sceneMics[sm] && sceneMics[sm].stripId === ch) {
					micEntry = sceneMics[sm];
					break;
				}
			}
			var srcId = assigned && assigned.id ? String(assigned.id) : (assigned && assigned.libraryId ? String(assigned.libraryId) : "");
			var libItem = srcId ? (customLibById[srcId] || getLibraryItem(srcId)) : null;
			var facSrc = srcId ? getFactorySource(srcId) : null;
			var isCustom = Boolean(
				assigned && (
					assigned.isFactory === false ||
					assigned.libraryId ||
					assigned.kind === "buffer" ||
					assigned.kind === "instrument" ||
					(srcId && customLibById[srcId]) ||
					(srcId && !facSrc)
				)
			);
			var isFactory = Boolean(!isCustom && facSrc);
			if (isCustom) customLibraryCount++;
			else if (isFactory) factoryCount++;
			else unassignedCount++;

			var role = inferRole(strip, assigned, libItem);
			byRole[role] = (byRole[role] || 0) + 1;

			var micId = (micEntry && micEntry.micId) || (strip && strip.micId) || defaultMicForRole(role, strip && strip.name);
			var micInfo = resolveMicMeta(micId);
			var isWorn = Boolean((micInfo.mic && micInfo.mic.worn) || (micsDb && micsDb[micInfo.resolvedId] && micsDb[micInfo.resolvedId].worn));
			if (isWorn) wornCount++;
			if (role === "vox" && strip && strip.hpf === false) voxNoHpf++;

			var itemIsClosed = Boolean(
				(ns.acoustics && typeof ns.acoustics.isClosedLoopInput === "function" && ns.acoustics.isClosedLoopInput(micInfo.resolvedId, strip)) ||
				isClosedLoopMicId(micInfo.resolvedId) ||
				(strip && (strip.closedLoop === true || strip.inputType === "line" || strip.inputType === "di")) ||
				(micEntry && (micEntry.closedLoop === true || micEntry.inputType === "line" || micEntry.inputType === "di"))
			);
			var itemInputType = (strip && strip.inputType) || (micEntry && micEntry.inputType) || (micInfo.resolvedId === "di_box" ? "di" : (itemIsClosed ? "line" : "mic"));

			items.push({
				ch: ch,
				name: (strip && strip.name) ? strip.name : ((assigned && assigned.name) ? String(assigned.name).slice(0, 12) : ("Ch " + (ch + 1))),
				cat: role,
				micId: micInfo.resolvedId,
				micName: (micInfo.mic && micInfo.mic.name) || micInfo.resolvedId,
				inputType: itemInputType,
				closedLoop: itemIsClosed,
				worn: isWorn,
				sourceId: srcId || null,
				sourceName: (assigned && assigned.name) || (facSrc && facSrc.name) || (libItem && libItem.name) || null,
				origin: isCustom ? (customLibById[srcId] || (assigned && assigned.libraryId) ? "library" : "direct") : (isFactory ? "factory" : "none"),
				isCustom: isCustom,
				stagePos: micEntry && micEntry.pos ? deepClone(micEntry.pos) : null,
				lrAssign: strip ? strip.lrAssign !== false : true,
				fader: strip && isFiniteNum(strip.fader) ? strip.fader : 0,
				mute: strip ? Boolean(strip.mute) : false,
				hpf: strip ? Boolean(strip.hpf) : false,
				hpfHz: strip && isFiniteNum(strip.hpfHz) ? strip.hpfHz : 80,
				gain: strip && isFiniteNum(strip.gain) ? strip.gain : 20,
				phantom: strip ? Boolean(strip.phantom) : false,
				pad: strip ? Boolean(strip.pad) : false,
				pan: strip && isFiniteNum(strip.pan) ? strip.pan : 0
			});
		}

		// Populate actionable rig warnings
		if (speakersRaw.length === 0) warnings.push("No 3D speakers configured in venue scene.");
		else if (fohMains.length === 0) warnings.push("No FOH LR main speakers detected in 3D rig.");
		if (speakersRaw.length > 0 && stageMonitors.length === 0) warnings.push("No stage monitor wedges in 3D rig — wedge sends will be skipped or omitted.");
		if (speakersRaw.length > 0 && subs.length === 0) warnings.push("No subwoofer cabinets detected in 3D rig.");
		if (unassignedCount > 0) warnings.push(unassignedCount + " active input(s) have no sound source assigned.");
		if (voxNoHpf > 0) warnings.push(voxNoHpf + " active vocal channel(s) have HPF disabled.");
		if (wornCount > 0 && stageMonitors.length > 0) warnings.push(wornCount + " worn lav/earset mic(s) paired with stage wedge(s) — watch GBF margin.");
		if (ctx && ctx.snapshot && ctx.snapshot.busMasters) {
			for (var db = 0; db < delayBuses.length; db++) {
				var dbus = delayBuses[db];
				var bm = ctx.snapshot.busMasters[dbus];
				var ideal = delayMsByBus[dbus];
				if (bm && isFiniteNum(ideal) && ideal > 1) {
					if (!bm.delayEnabled || Math.abs((Number(bm.delayMs) || 0) - ideal) > 5) {
						warnings.push(dbus + " delay alignment: ideal " + ideal + " ms from main PA.");
					}
				}
			}
		}

		return {
			roomPreset: roomPreset,
			speakers: {
				total: speakersRaw.length,
				fohMains: fohMains,
				subs: subs,
				stageMonitors: stageMonitors,
				delayAndFills: delayAndFills,
				presentBuses: presentBuses,
				monitorBuses: monitorBuses,
				delayBuses: delayBuses,
				delayMsByBus: delayMsByBus
			},
			sources: {
				activeInputs: activeInputs,
				patchedCount: activeInputs.length,
				customLibraryCount: customLibraryCount,
				factoryCount: factoryCount,
				availableLibraryCount: customLibItems.length,
				byRole: byRole,
				items: items
			},
			warnings: warnings,
			adapted: false
		};
	}

	function buildTemplateSpeakers(template, room) {
		var r = room && typeof room === "object" ? room : {};
		var l = isFiniteNum(r.l) ? r.l : (template && template.roomPreset === "ballroom" ? 28 : (template && template.roomPreset === "theater" ? 22 : 16));
		var w = isFiniteNum(r.w) ? r.w : (template && template.roomPreset === "ballroom" ? 18 : (template && template.roomPreset === "theater" ? 16 : 12));
		var h = isFiniteNum(r.h) ? r.h : (template && template.roomPreset === "ballroom" ? 7 : (template && template.roomPreset === "theater" ? 9 : 5));
		var preset = String(r.preset || (template && template.roomPreset) || "club");
		var isSmallRoom = preset === "studio_live" || preset === "rehearsal_box" || l <= 12;
		var stageY = isSmallRoom ? 0.0 : 0.9;
		var stageZ = -l * 0.5 + (isSmallRoom ? 2.4 : 3.2);
		var arrayX = round1(Math.max(2.6, w * 0.39));
		var arrayY = round1(Math.min(h - 1.1, Math.max(3.2, h * 0.58)));
		var arrayZ = round1(stageZ + 1.4);
		var wedgeZ = round1(stageZ + 2.15);

		var outputsByBus = {};
		var outs = (template && Array.isArray(template.outputs)) ? template.outputs : [];
		for (var i = 0; i < outs.length; i++) {
			if (outs[i] && outs[i].bus) outputsByBus[outs[i].bus] = outs[i];
		}

		var isMusic = Boolean(template && template.category === "music");
		var defaultMainId = (template && template.fohSpeakerId)
			? resolveSpeakerId(template.fohSpeakerId, isSmallRoom ? "point_12_2way" : "line_array_2x10")
			: (isMusic
				? resolveSpeakerId(isSmallRoom ? "jbl_eon712" : "jbl_vtx_a8", isSmallRoom ? "point_12_2way" : "line_array_2x10")
				: resolveSpeakerId("qsc_k12_2", "point_12_2way"));
		var defaultSubId = isMusic
			? resolveSpeakerId("jbl_srx828sp", "sub_dual18")
			: resolveSpeakerId("qsc_ks118", "sub_18");
		var defaultWedgeId = resolveSpeakerId("jbl_prx912_wedge", "wedge_coax12");

		var speakers = [
			{
				id: "LR-L",
				name: "Main Left PA",
				speakerId: defaultMainId,
				bus: "LR",
				pos: { x: -arrayX, y: arrayY, z: arrayZ },
				aim: { az: 8, el: -10 },
				powerW: isSmallRoom ? 18 : 35,
				gainDb: 0
			},
			{
				id: "LR-R",
				name: "Main Right PA",
				speakerId: defaultMainId,
				bus: "LR",
				pos: { x: arrayX, y: arrayY, z: arrayZ },
				aim: { az: -8, el: -10 },
				powerW: isSmallRoom ? 18 : 35,
				gainDb: 0
			},
			{
				id: "Sub-L",
				name: "Subwoofer Left",
				speakerId: defaultSubId,
				bus: "LR",
				pos: { x: -arrayX, y: 0.6, z: round1(arrayZ + 0.2) },
				aim: { az: 0, el: 0 },
				powerW: isSmallRoom ? 20 : 40,
				gainDb: 0
			},
			{
				id: "Sub-R",
				name: "Subwoofer Right",
				speakerId: defaultSubId,
				bus: "LR",
				pos: { x: arrayX, y: 0.6, z: round1(arrayZ + 0.2) },
				aim: { az: 0, el: 0 },
				powerW: isSmallRoom ? 20 : 40,
				gainDb: 0
			}
		];

		if (outputsByBus.M1) {
			speakers.push({
				id: "M1-Wedge1",
				name: outputsByBus.M1.label || "Mix 1 Stage Wedge",
				speakerId: defaultWedgeId,
				bus: "M1",
				pos: { x: 0, y: round1(stageY + 0.25), z: wedgeZ },
				aim: { az: 180, el: 38 },
				powerW: 25,
				gainDb: 0
			});
		}
		if (outputsByBus.M2) {
			var isDrumMon = /drum/i.test(outputsByBus.M2.label || "");
			speakers.push({
				id: "M2-Wedge2",
				name: outputsByBus.M2.label || "Mix 2 Stage Wedge",
				speakerId: defaultWedgeId,
				bus: "M2",
				pos: isDrumMon
					? { x: -1.1, y: round1(stageY + 0.35), z: round1(stageZ - 0.6) }
					: { x: round1(-Math.min(2.6, w * 0.22)), y: round1(stageY + 0.25), z: wedgeZ },
				aim: { az: isDrumMon ? 210 : 180, el: 38 },
				powerW: 20,
				gainDb: 0
			});
		}
		if (outputsByBus.M3) {
			speakers.push({
				id: "M3-Wedge3",
				name: outputsByBus.M3.label || "Mix 3 Stage Wedge",
				speakerId: defaultWedgeId,
				bus: "M3",
				pos: { x: round1(Math.min(2.6, w * 0.22)), y: round1(stageY + 0.25), z: wedgeZ },
				aim: { az: 180, el: 38 },
				powerW: 20,
				gainDb: 0
			});
		}
		if (outputsByBus.M4 && ((template && template.category === "music") || /wedge|mon/i.test(outputsByBus.M4.label || ""))) {
			speakers.push({
				id: "M4-Wedge4",
				name: outputsByBus.M4.label || "Mix 4 Stage Wedge",
				speakerId: defaultWedgeId,
				bus: "M4",
				pos: { x: round1(Math.min(3.8, w * 0.30)), y: round1(stageY + 0.25), z: round1(stageZ + 1.55) },
				aim: { az: 200, el: 38 },
				powerW: 18,
				gainDb: 0
			});
		}
		if (outputsByBus.MTX1) {
			var isFill = /front\s*fill|sub/i.test(outputsByBus.MTX1.label || "");
			if (isFill) {
				speakers.push({
					id: "Fill-L",
					name: "Front Fill Left",
					speakerId: "front_fill_8",
					bus: "MTX1",
					pos: { x: -1.8, y: round1(stageY + 0.1), z: round1(stageZ + 2.45) },
					aim: { az: 0, el: -6 },
					powerW: 15,
					gainDb: 0
				});
				speakers.push({
					id: "Fill-R",
					name: "Front Fill Right",
					speakerId: "front_fill_8",
					bus: "MTX1",
					pos: { x: 1.8, y: round1(stageY + 0.1), z: round1(stageZ + 2.45) },
					aim: { az: 0, el: -6 },
					powerW: 15,
					gainDb: 0
				});
			} else {
				var delayZ = round1(-l * 0.5 + l * 0.6);
				var delayX = round1(w * 0.32);
				var delayY = round1(Math.min(h - 1.0, Math.max(2.8, h * 0.52)));
				speakers.push({
					id: "Delay-L",
					name: "Overflow / Delay Left",
					speakerId: "delay_tower_10",
					bus: "MTX1",
					pos: { x: -delayX, y: delayY, z: delayZ },
					aim: { az: 5, el: -12 },
					powerW: 18,
					gainDb: 0
				});
				speakers.push({
					id: "Delay-R",
					name: "Overflow / Delay Right",
					speakerId: "delay_tower_10",
					bus: "MTX1",
					pos: { x: delayX, y: delayY, z: delayZ },
					aim: { az: -5, el: -12 },
					powerW: 18,
					gainDb: 0
				});
			}
		}
		return speakers;
	}

	function adaptTemplateToRig(templateOrId, explicitCtx, opts) {
		var base = typeof templateOrId === "string" ? getTemplate(templateOrId) : templateOrId;
		if (!base) return null;
		var o = opts || {};
		var ctx = getCtxSafe(explicitCtx);
		var rig = inspectRigAndSources(ctx);
		var tpl = deepClone(base);
		var presentSet = {};
		for (var pb = 0; pb < rig.speakers.presentBuses.length; pb++) {
			presentSet[rig.speakers.presentBuses[pb]] = true;
		}
		var monBuses = rig.speakers.monitorBuses;
		var delBuses = rig.speakers.delayBuses;
		var busMap = {};
		var droppedBuses = {};

		// Decide bus mapping for every output in template
		var origOutputs = Array.isArray(tpl.outputs) ? tpl.outputs : [];
		var nextOutputs = [];
		var addedOutSet = {};
		var monAssignIdx = 0;
		for (var oi = 0; oi < origOutputs.length; oi++) {
			var out = origOutputs[oi];
			if (!out || !out.bus) continue;
			var bus = out.bus;
			var targetBus = bus;
			if (bus === "LR" || bus.indexOf("FX") === 0 || bus.indexOf("GRP") === 0) {
				targetBus = bus;
			} else if (bus === "MTX2" && !delBuses.length && /stream|rec|broadcast/i.test(out.label || "")) {
				targetBus = bus;
			} else if (MONITOR_BUS_SET[bus]) {
				if (presentSet[bus]) {
					targetBus = bus;
				} else if (monBuses.length > 0) {
					targetBus = monBuses[monAssignIdx % monBuses.length];
					monAssignIdx++;
				} else {
					targetBus = null;
					droppedBuses[bus] = true;
				}
			} else if (bus === "MTX1" || delBuses.indexOf(bus) >= 0) {
				if (presentSet[bus]) {
					targetBus = bus;
				} else if (delBuses.length > 0) {
					targetBus = delBuses[0];
				} else {
					targetBus = null;
					droppedBuses[bus] = true;
				}
			}
			if (targetBus) {
				busMap[bus] = targetBus;
				if (!addedOutSet[targetBus]) {
					addedOutSet[targetBus] = true;
					var mappedOut = deepClone(out);
					mappedOut.bus = targetBus;
					if (rig.speakers.delayMsByBus && isFiniteNum(rig.speakers.delayMsByBus[targetBus]) && delBuses.indexOf(targetBus) >= 0) {
						mappedOut.delayEnabled = true;
						mappedOut.delayMs = rig.speakers.delayMsByBus[targetBus];
					}
					nextOutputs.push(mappedOut);
				}
			}
		}
		if (!addedOutSet.LR) {
			nextOutputs.unshift({ bus: "LR", label: "Main PA", fader: -2, mute: false });
		}
		tpl.outputs = nextOutputs;

		// Remap custom SF.library items onto matching roles when enabled
		var mappedSources = [];
		var customItems = o.mapCustomSources !== false ? getCustomLibraryItems() : [];
		var usedCustomIds = {};
		var stripSources = (ctx && ctx.stripSources && typeof ctx.stripSources === "object") ? ctx.stripSources : {};

		for (var ii = 0; ii < tpl.inputs.length; ii++) {
			var inp = tpl.inputs[ii];
			// Remap sends onto present speaker buses + FX/GRP/stream
			if (inp.sends && typeof inp.sends === "object") {
				var remappedSends = {};
				var sKeys = Object.keys(inp.sends);
				for (var sk = 0; sk < sKeys.length; sk++) {
					var origBus = sKeys[sk];
					if (droppedBuses[origBus]) continue;
					var mappedBus = busMap[origBus] || (presentSet[origBus] || origBus.indexOf("FX") === 0 || origBus.indexOf("GRP") === 0 || origBus === "MTX2" ? origBus : null);
					if (!mappedBus) continue;
					var sCfg = deepClone(inp.sends[origBus]);
					if (!remappedSends[mappedBus] || (isFiniteNum(sCfg.db) && (!isFiniteNum(remappedSends[mappedBus].db) || sCfg.db > remappedSends[mappedBus].db))) {
						remappedSends[mappedBus] = sCfg;
					}
				}
				inp.sends = remappedSends;
			}
			// Prefer existing custom stripSource on this channel or map matching category item from SF.library
			if (o.preferStripSources !== false && stripSources[inp.ch] && stripSources[inp.ch].id) {
				var curSrc = resolveSource(stripSources[inp.ch]);
				if (curSrc.found && curSrc.isCustom) {
					inp.sourceId = curSrc.resolvedId;
					mappedSources.push({ ch: inp.ch, sourceId: curSrc.resolvedId, origin: curSrc.origin });
					continue;
				}
			}
			if (customItems.length > 0 && o.mapCustomSources !== false) {
				for (var ci = 0; ci < customItems.length; ci++) {
					var libIt = customItems[ci];
					if (usedCustomIds[libIt.id]) continue;
					if (String(libIt.category || "").toLowerCase() === String(inp.cat || "").toLowerCase()) {
						inp.sourceId = libIt.id;
						usedCustomIds[libIt.id] = true;
						mappedSources.push({ ch: inp.ch, sourceId: libIt.id, origin: "library" });
						break;
					}
				}
			}
		}

		// Keep room intact in cue actions and remap send / bus_fader / bus_mute / target sends
		tpl.roomPreset = rig.roomPreset;
		if (ctx && ctx.acousticScene && ctx.acousticScene.room && isFiniteNum(ctx.acousticScene.room.audiencePct)) {
			tpl.audiencePct = ctx.acousticScene.room.audiencePct;
		}
		for (var qi = 0; qi < tpl.cues.length; qi++) {
			var cue = tpl.cues[qi];
			if (Array.isArray(cue.actions)) {
				var nextActs = [];
				for (var ai = 0; ai < cue.actions.length; ai++) {
					var act = cue.actions[ai];
					if (!act) continue;
					if (act.type === "scene") {
						var scAct = deepClone(act);
						scAct.preset = rig.roomPreset;
						nextActs.push(scAct);
						continue;
					}
					if ((act.type === "send" || act.type === "bus_fader" || act.type === "bus_mute") && act.bus) {
						if (droppedBuses[act.bus]) continue;
						var mb = busMap[act.bus] || act.bus;
						if (MONITOR_BUS_SET[mb] && !presentSet[mb]) continue;
						var mappedAct = deepClone(act);
						mappedAct.bus = mb;
						nextActs.push(mappedAct);
						continue;
					}
					nextActs.push(act);
				}
				cue.actions = nextActs;
			}
			if (cue.targets && Array.isArray(cue.targets.sends)) {
				var nextTgts = [];
				for (var ti = 0; ti < cue.targets.sends.length; ti++) {
					var st = cue.targets.sends[ti];
					if (!st || droppedBuses[st.bus]) continue;
					var mt = busMap[st.bus] || st.bus;
					if (MONITOR_BUS_SET[mt] && !presentSet[mt]) continue;
					nextTgts.push(Object.assign({}, st, { bus: mt }));
				}
				cue.targets.sends = nextTgts;
			}
		}

		rig.adapted = true;
		tpl.adapted = true;
		tpl.adaptedFrom = base.id;
		tpl.busMap = busMap;
		tpl.mappedSources = mappedSources;
		tpl.rigSnapshot = rig;
		return tpl;
	}

	function buildPracticeShowFromRig(explicitCtx, opts) {
		var ctx = getCtxSafe(explicitCtx);
		var o = opts || {};
		var rig = inspectRigAndSources(ctx);
		var scene = (ctx && ctx.acousticScene && typeof ctx.acousticScene === "object") ? ctx.acousticScene : null;
		var audiencePct = (scene && scene.room && isFiniteNum(scene.room.audiencePct)) ? scene.room.audiencePct : 75;
		var listeners = (scene && scene.listeners) ? deepClone(scene.listeners) : {
			foh: { x: 0, y: 1.65, z: 5.0, yaw: 0 },
			wedge: { x: 0, y: 2.55, z: -5.0, yaw: Math.PI },
			balcony: { x: 0, y: 4.0, z: 8.5, yaw: 0 }
		};

		var items = rig.sources.items.slice();
		if (items.length === 0) {
			items = [
				{ ch: 0, name: "Vox 1", cat: "vox", micId: "sm58", sourceId: "vox_lead_tenor", gain: 26, phantom: false, pad: false, hpf: true, hpfHz: 110, pan: 0, lrAssign: true, stagePos: { x: 0, y: 1.6, z: -4.8 } },
				{ ch: 1, name: "Keys", cat: "inst", micId: "di_box", inputType: "di", closedLoop: true, sourceId: "keys_epiano", gain: 18, phantom: false, pad: true, hpf: true, hpfHz: 65, pan: 0, lrAssign: true, stagePos: { x: 2.5, y: 1.1, z: -5.5 } }
			];
		}

		var monBuses = rig.speakers.monitorBuses;
		var delBuses = rig.speakers.delayBuses;
		var delayMsByBus = rig.speakers.delayMsByBus || {};

		// Build outputs strictly matching present speaker buses + FX1
		var outputs = [{ bus: "LR", label: "Main PA", fader: -2, mute: false }];
		for (var mbi = 0; mbi < monBuses.length; mbi++) {
			var mb = monBuses[mbi];
			var monSpk = rig.speakers.stageMonitors.find(function (s) { return s.bus === mb; });
			outputs.push({ bus: mb, label: (monSpk && monSpk.name) ? monSpk.name.slice(0, 18) : ("Monitor " + mb), fader: -4, mute: false });
		}
		for (var dbi = 0; dbi < delBuses.length; dbi++) {
			var db = delBuses[dbi];
			var delSpk = rig.speakers.delayAndFills.find(function (s) { return s.bus === db; });
			outputs.push({
				bus: db,
				label: (delSpk && delSpk.name) ? delSpk.name.slice(0, 18) : ("Delay / Fill " + db),
				fader: -4,
				mute: false,
				delayEnabled: true,
				delayMs: isFiniteNum(delayMsByBus[db]) ? delayMsByBus[db] : 0
			});
		}
		outputs.push({ bus: "FX1", label: "Room Plate", fader: -12, mute: false });

		var voxChs = [];
		var drumChs = [];
		var bassChs = [];
		var instChs = [];
		var playbackChs = [];
		var inputs = [];

		for (var i = 0; i < items.length; i++) {
			var it = items[i];
			var role = it.cat || "inst";
			var srcId = it.sourceId || defaultSourceForRole(role, it.name);
			var sends = {};
			if (monBuses.length > 0 && role !== "fx") {
				var targetMon = monBuses[role === "vox" ? 0 : (role === "drums" && monBuses.length > 1 ? 1 : (role === "inst" && monBuses.length > 2 ? 2 : 0))];
				sends[targetMon] = { db: role === "vox" ? -12 : -14, pre: true, assigned: true };
			}
			for (var di = 0; di < delBuses.length; di++) {
				sends[delBuses[di]] = { db: -6, pre: false, assigned: true };
			}
			if (role === "vox" || role === "inst") {
				sends.FX1 = { db: role === "vox" ? -18 : -22, pre: false, assigned: true };
			}
			if (role === "vox") voxChs.push(it.ch);
			else if (role === "drums") drumChs.push(it.ch);
			else if (role === "bass") bassChs.push(it.ch);
			else if (role === "fx") playbackChs.push(it.ch);
			else instChs.push(it.ch);

			var rigInputObj = {
				ch: it.ch,
				name: it.name || ("Ch " + (it.ch + 1)),
				cat: role,
				color: CATEGORY_COLORS[role] || CATEGORY_COLORS.inst,
				sourceId: srcId,
				micId: it.micId || defaultMicForRole(role, it.name),
				gain: isFiniteNum(it.gain) ? it.gain : (role === "vox" ? 26 : 20),
				phantom: Boolean(it.phantom),
				pad: Boolean(it.pad),
				hpf: role === "vox" ? true : Boolean(it.hpf),
				hpfHz: role === "vox" ? Math.max(100, isFiniteNum(it.hpfHz) ? it.hpfHz : 110) : (isFiniteNum(it.hpfHz) ? it.hpfHz : 60),
				pan: isFiniteNum(it.pan) ? it.pan : 0,
				lrAssign: it.lrAssign !== false,
				fader: -60,
				mute: true,
				stagePos: it.stagePos ? deepClone(it.stagePos) : { x: round1((i - items.length / 2) * 1.1), y: role === "vox" ? 1.6 : 1.1, z: -5.0 },
				roleNote: (it.isCustom ? "Custom source: " : "Current rig: ") + (it.sourceName || srcId),
				sends: sends
			};
			if (it.inputType) rigInputObj.inputType = it.inputType;
			if (typeof it.closedLoop === "boolean") rigInputObj.closedLoop = it.closedLoop;
			inputs.push(rigInputObj);
		}

		var allChs = inputs.map(function (inp) { return inp.ch; });
		var stageChs = inputs.filter(isCheckableMicEntry).map(function (inp) { return inp.ch; });
		var musicBedCh = playbackChs.length > 0 ? playbackChs[0] : null;
		var scLimit = clamp(25 + stageChs.length * 8, 45, 120);
		var cues = [];
		var tCursor = 0;

		function pushCue(c) {
			c.t = tCursor;
			tCursor += c.duration;
			cues.push(c);
		}

		// Cue 0: Phase 0 Speaker & Mic Placement
		var placeActions = [
			{ type: "scene", preset: rig.roomPreset, audiencePct: 0, listener: "foh" },
			{ type: "bus_mute", bus: "FX1", mute: true }
		];
		for (var p0 = 0; p0 < allChs.length; p0++) placeActions.push({ type: "mute", ch: allChs[p0], mute: true });
		placeActions.push({ type: "marker", label: "Cue 0: Speaker & Mic Placement" });
		pushCue({
			id: "rig_placement",
			duration: 45,
			phase: "placement",
			ambienceProfile: "hvac_empty",
			title: "Phase 0: Speaker & Mic Placement",
			description: "Verify FOH mains, stage wedges (" + (monBuses.length ? monBuses.join("/") : "none") + "), and stage mic/lav positions for your " + rig.roomPreset + " rig before soundcheck.",
			narratorIntro: "Phase 0: Speaker & Mic Placement. Position FOH mains, aim stage wedges, and verify mic placement on your custom " + rig.roomPreset + " rig.",
			narratorComplete: "Custom rig placement verified! Moving to pre-doors soundcheck.",
			objectives: [
				{ id: "rig_place_foh", text: "Position & verify FOH mains for " + rig.roomPreset, xp: 30, rule: "placement_foh_ready" },
				{ id: "rig_place_wedges", text: "Aim stage wedges into vocal mic nulls", xp: 30, rule: "placement_wedges_ready" },
				{ id: "rig_place_mics", text: "Verify stage & worn mic placement", xp: 30, rule: "placement_mics_ready" }
			],
			actions: placeActions,
			checklist: [
				"Confirm FOH speaker model & splay/aim for " + rig.roomPreset,
				"Aim stage wedges away from vocal/podium pickup",
				"Verify all active stage mic & lavalier positions"
			],
			coachTips: [
				"Use Apply Recommended Placement or adjust speakers/mics before opening channels for soundcheck"
			],
			targets: {
				maxFeedbackEvents: 0,
				minGbfDb: 4,
				maxClipCount: 0,
				maxPeakDb: -0.5
			}
		});

		// Cue 1: Timed Pre-Doors Sound Check
		var scActions = [
			{ type: "scene", preset: rig.roomPreset, audiencePct: Math.min(20, audiencePct), listener: "wedge" },
			{ type: "bus_mute", bus: "FX1", mute: true }
		];
		for (var a0 = 0; a0 < allChs.length; a0++) scActions.push({ type: "mute", ch: allChs[a0], mute: true });
		for (var hv = 0; hv < voxChs.length; hv++) scActions.push({ type: "hpf", ch: voxChs[hv], enabled: true, hz: 110 });
		scActions.push({ type: "marker", label: "Cue 1: Pre-Doors Sound Check (" + scLimit + "s)" });
		pushCue({
			id: "soundcheck",
			duration: scLimit,
			phase: "soundcheck",
			timeLimitSec: scLimit,
			ambienceProfile: "hvac_empty",
			title: "Pre-Doors Sound Check (Custom Rig)",
			description: "Read all " + stageChs.length + " active stage mic/line channel(s) against your current 3D rig (" + rig.roomPreset + ", " + rig.speakers.total + " speakers) within " + scLimit + "s, then park them muted for doors.",
			narratorIntro: "Chapter 1: Custom Rig Soundcheck (" + rig.roomPreset + "). Read all " + stageChs.length + " active stage channels before the " + scLimit + "s clock expires!",
			narratorComplete: "Custom rig soundcheck complete! All channels verified and parked muted.",
			objectives: [
				{ id: "rig_sc_read", text: "Read all active stage mics before countdown expires", xp: 50, rule: "soundcheck_all_read" },
				{ id: "rig_sc_hpf", text: "Engage HPF on speech/vocal channels", xp: 30, rule: "hpf_speech_engaged" },
				{ id: "rig_sc_gbf", text: "Keep GBF margin healthy", xp: 30, rule: "gbf_healthy" }
			],
			actions: scActions,
			checklist: [
				"Read every active stage mic (" + stageChs.length + ") before countdown expires",
				"Confirm HPF on vocal channels & monitor sends on " + (monBuses.length ? monBuses.join("/") : "FOH only"),
				"Keep zero feedback ring against your custom 3D speaker layout"
			],
			coachTips: [
				"All sends are automatically limited to buses that exist on your current 3D rig (" + rig.speakers.presentBuses.join(", ") + ")"
			],
			targets: {
				requireMicCheck: true,
				maxFeedbackEvents: 0,
				minGbfDb: 4,
				maxClipCount: 0,
				maxPeakDb: -0.5
			}
		});

		// Cue 1: Doors Open & Walk-In
		var doorActions = [
			{ type: "scene", preset: rig.roomPreset, audiencePct: Math.max(55, audiencePct - 10), listener: "foh" },
			{ type: "bus_mute", bus: "FX1", mute: true }
		];
		for (var dm = 0; dm < stageChs.length; dm++) doorActions.push({ type: "mute", ch: stageChs[dm], mute: true });
		if (musicBedCh !== null) {
			doorActions.push({ type: "fader", ch: musicBedCh, db: -12 });
			doorActions.push({ type: "mute", ch: musicBedCh, mute: false });
		}
		doorActions.push({ type: "marker", label: "Cue 2: Doors Open & Walk-In" });
		pushCue({
			id: "doors_walkin",
			duration: 40,
			phase: "doors",
			ambienceProfile: "doors_murmur",
			title: "Doors Open & Room Fill",
			description: "Keep live stage mics muted as the audience fills the " + rig.roomPreset + "." + (musicBedCh !== null ? " Roll walk-in bed at -12 dB." : ""),
			narratorIntro: "Doors open into your " + rig.roomPreset + "! Hold the room cleanly while keeping all stage mics muted.",
			narratorComplete: "Audience is seated and the room is ready for showtime.",
			objectives: [
				{ id: "rig_doors_muted", text: "Keep all live stage mics muted during doors", xp: 40, rule: "stage_mics_muted" },
				{ id: "rig_doors_gbf", text: "Maintain healthy GBF margin", xp: 25, rule: "gbf_healthy" }
			],
			actions: doorActions,
			checklist: [
				"Verify all live stage mics remain muted at doors",
				delBuses.length ? ("Verify " + delBuses.join("/") + " delay time matches 3D speaker distance") : "Verify FOH stereo image across room"
			],
			coachTips: [
				"Audience arrival tightens RT60 compared to the empty-room check"
			],
			targets: {
				faders: musicBedCh !== null ? [{ ch: musicBedCh, minDb: -18, maxDb: -6, label: "WalkIn" }] : [],
				muted: stageChs.slice(0, 6),
				unmuted: musicBedCh !== null ? [musicBedCh] : [],
				maxFeedbackEvents: 0,
				minGbfDb: 5,
				maxClipCount: 0,
				maxPeakDb: -0.5
			}
		});

		// Role-driven live cues
		var cueIdxNum = 3;
		if (drumChs.length > 0 || bassChs.length > 0) {
			var rbChs = drumChs.concat(bassChs);
			var rbActs = [
				{ type: "scene", preset: rig.roomPreset, audiencePct: audiencePct, listener: "foh" },
				{ type: "bus_mute", bus: "FX1", mute: false }
			];
			if (musicBedCh !== null) rbActs.push({ type: "mute", ch: musicBedCh, mute: true });
			for (var rbi = 0; rbi < rbChs.length; rbi++) {
				rbActs.push({ type: "fader", ch: rbChs[rbi], db: -1 });
				rbActs.push({ type: "mute", ch: rbChs[rbi], mute: false });
			}
			rbActs.push({ type: "marker", label: "Cue " + cueIdxNum + ": Rhythm Section Foundation" });
			cueIdxNum++;
			pushCue({
				id: "rhythm_foundation",
				duration: 50,
				phase: "show",
				ambienceProfile: "show_lively",
				title: "Rhythm Section Foundation",
				description: "Bring up active drum and bass channels cleanly with headroom below unity.",
				narratorIntro: "Rhythm section cue! Bring up drums and bass with tight low-end headroom and zero clipping.",
				narratorComplete: "Rhythm foundation locked in cleanly.",
				objectives: [
					{ id: "rig_rb_live", text: "Unmute active rhythm channels", xp: 30, rule: { type: "ch_unmuted", ch: rbChs[0] } },
					{ id: "rig_rb_clip", text: "Keep low-end free of clipping", xp: 25, rule: "no_clipping" }
				],
				actions: rbActs,
				checklist: ["Lock low-end balance without clipping Main LR", "Confirm HPF clears rumble off non-sub channels"],
				coachTips: ["Use subtle panning on overheads/toms to leave center open for kick, bass & lead vox"],
				targets: {
					faders: rbChs.slice(0, 3).map(function (c) { return { ch: c, minDb: -6, maxDb: 4, label: "Ch " + (c + 1) }; }),
					unmuted: rbChs,
					maxFeedbackEvents: 0,
					minGbfDb: 3,
					maxClipCount: 0,
					maxPeakDb: -0.5
				}
			});
		}

		if (instChs.length > 0) {
			var inActs = [{ type: "bus_mute", bus: "FX1", mute: false }];
			if (musicBedCh !== null) inActs.push({ type: "mute", ch: musicBedCh, mute: true });
			for (var ini = 0; ini < instChs.length; ini++) {
				inActs.push({ type: "fader", ch: instChs[ini], db: -3 });
				inActs.push({ type: "mute", ch: instChs[ini], mute: false });
			}
			inActs.push({ type: "marker", label: "Cue " + cueIdxNum + ": Instruments & Texture" });
			cueIdxNum++;
			pushCue({
				id: "instruments_blend",
				duration: 50,
				phase: "show",
				ambienceProfile: voxChs.length > 0 ? "show_quiet" : "show_lively",
				title: "Instruments & Texture Blend",
				description: "Introduce active instrument channels balanced gently beneath unity with subtle room reverb.",
				narratorIntro: "Texture cue! Blend your instrument channels across the stereo image with subtle FX1 reverb.",
				narratorComplete: "Instrument blend sits smoothly in the room.",
				objectives: [
					{ id: "rig_inst_live", text: "Unmute active instrument channels", xp: 30, rule: { type: "ch_unmuted", ch: instChs[0] } },
					{ id: "rig_inst_gbf", text: "Maintain clean GBF margin", xp: 25, rule: "gbf_healthy" }
				],
				actions: inActs,
				checklist: ["Balance instruments cleanly across stereo panorama", "Check FX1 return does not muddy low-mids"],
				coachTips: ["Keep harmonic instruments carved gently around 2–4 kHz when vocals enter"],
				targets: {
					faders: instChs.slice(0, 3).map(function (c) { return { ch: c, minDb: -9, maxDb: 3, label: "Ch " + (c + 1) }; }),
					unmuted: instChs,
					maxFeedbackEvents: 0,
					minGbfDb: 4,
					maxClipCount: 0,
					maxPeakDb: -0.5
				}
			});
		}

		if (voxChs.length > 0) {
			var vxActs = [{ type: "bus_mute", bus: "FX1", mute: false }];
			if (musicBedCh !== null) vxActs.push({ type: "mute", ch: musicBedCh, mute: true });
			for (var vi = 0; vi < voxChs.length; vi++) {
				var vch = voxChs[vi];
				vxActs.push({ type: "hpf", ch: vch, enabled: true, hz: 110 });
				vxActs.push({ type: "fader", ch: vch, db: vi === 0 ? 1 : -2 });
				vxActs.push({ type: "mute", ch: vch, mute: false });
				if (monBuses.length > 0) {
					vxActs.push({ type: "send", ch: vch, bus: monBuses[0], db: -12, pre: true, assigned: true });
				}
				vxActs.push({ type: "send", ch: vch, bus: "FX1", db: -18, pre: false, assigned: true });
			}
			vxActs.push({ type: "marker", label: "Cue " + cueIdxNum + ": Vocals Feature" });
			cueIdxNum++;
			pushCue({
				id: "vocals_feature",
				duration: 55,
				phase: "show",
				ambienceProfile: "show_quiet",
				title: "Vocals & Speech Focus",
				description: "Bring active vocal mic(s) forward cleanly with HPF engaged and GBF margin guarded against present stage monitors.",
				narratorIntro: "Vocals spotlight! Bring vocal mics forward with HPF engaged and guard GBF against stage wedges.",
				narratorComplete: "Vocals cut through cleanly with zero feedback.",
				objectives: [
					{ id: "rig_vox_live", text: "Unmute lead vocal/speech mic", xp: 35, rule: { type: "ch_unmuted", ch: voxChs[0] } },
					{ id: "rig_vox_hpf", text: "Keep HPF engaged on vocal channels", xp: 25, rule: "hpf_speech_engaged" },
					{ id: "rig_vox_gbf", text: "Keep GBF margin healthy", xp: 30, rule: "gbf_healthy" }
				],
				actions: vxActs,
				checklist: [
					"Verify vocal intelligibility above accompaniment",
					monBuses.length ? ("Check pre-fader send to " + monBuses[0] + " stays feedback-free") : "Guard FOH vocal headroom"
				],
				coachTips: [
					voxChs.length > 1 ? "Multiple open vocal mics reduce GBF by ~3 dB per doubling (NOM effect)" : "Ride vocal fader gently for natural dynamics"
				],
				targets: {
					faders: voxChs.slice(0, 3).map(function (c, ix) { return { ch: c, minDb: -6, maxDb: 5, label: ix === 0 ? "Lead Vox" : ("Vox " + (ix + 1)) }; }),
					unmuted: voxChs,
					sends: monBuses.length > 0 ? [{ ch: voxChs[0], bus: monBuses[0], pre: true }] : [],
					maxFeedbackEvents: 0,
					minGbfDb: 4,
					maxClipCount: 0,
					maxPeakDb: -0.5
				}
			});
		}

		// Full Show Peak cue (guarantees at least one live ensemble cue even for minimal rigs)
		var peakChs = stageChs.length > 0 ? stageChs : allChs;
		var peakActs = [
			{ type: "scene", preset: rig.roomPreset, audiencePct: Math.min(95, audiencePct + 5), listener: "foh" },
			{ type: "bus_mute", bus: "FX1", mute: false }
		];
		if (musicBedCh !== null) peakActs.push({ type: "mute", ch: musicBedCh, mute: true });
		for (var pi = 0; pi < peakChs.length; pi++) {
			peakActs.push({ type: "fader", ch: peakChs[pi], db: voxChs.indexOf(peakChs[pi]) >= 0 ? 1 : -1 });
			peakActs.push({ type: "mute", ch: peakChs[pi], mute: false });
		}
		peakActs.push({ type: "marker", label: "Cue " + cueIdxNum + ": Full Rig Show Peak" });
		cueIdxNum++;
		pushCue({
			id: "full_show",
			duration: 60,
			phase: "show",
			ambienceProfile: "show_lively",
			title: "Full Rig Show Peak",
			description: "Run all active performance sources together across your 3D rig with zero clipping and clean GBF margin.",
			narratorIntro: "Peak show energy! All active sources are live across your 3D rig. Guard Main LR headroom and GBF!",
			narratorComplete: "Full rig peak delivered cleanly without a single clip or ring!",
			objectives: [
				{ id: "rig_peak_gbf", text: "Keep full ensemble GBF healthy", xp: 35, rule: "gbf_healthy" },
				{ id: "rig_peak_clip", text: "Keep Main LR free of clipping", xp: 30, rule: "no_clipping" }
			],
			actions: peakActs,
			checklist: ["Confirm zero LR clipping at full ensemble energy", "Check 0 feedback events across all open mics"],
			coachTips: ["Pull masking channels down 2–3 dB before pushing the master bus"],
			targets: {
				faders: peakChs.slice(0, 3).map(function (c) { return { ch: c, minDb: -6, maxDb: 5, label: "Ch " + (c + 1) }; }),
				unmuted: peakChs.slice(0, 6),
				maxFeedbackEvents: 0,
				minGbfDb: 3,
				maxClipCount: 0,
				maxPeakDb: -0.3
			}
		});

		// Final Cue: Closing & Outro
		var outActs = [];
		for (var oc = 0; oc < stageChs.length; oc++) outActs.push({ type: "mute", ch: stageChs[oc], mute: true });
		if (musicBedCh !== null) {
			outActs.push({ type: "fader", ch: musicBedCh, db: -10 });
			outActs.push({ type: "mute", ch: musicBedCh, mute: false });
		}
		outActs.push({ type: "marker", label: "Cue " + cueIdxNum + ": Closing & Walk-Out" });
		pushCue({
			id: "closing_outro",
			duration: 40,
			phase: "outro",
			ambienceProfile: "doors_murmur",
			title: "Closing & Walk-Out",
			description: "Mute all active stage microphones cleanly for audience exit." + (musicBedCh !== null ? " Restore walk-out music to -10 dB." : ""),
			narratorIntro: "Final curtain! Mute all hot stage microphones cleanly and wrap the show.",
			narratorComplete: "All hot mics muted! Custom rig show complete.",
			objectives: [
				{ id: "rig_outro_muted", text: "Mute all hot stage mics for exit", xp: 40, rule: "hot_mics_muted" }
			],
			actions: outActs,
			checklist: ["Confirm every live mic is muted before house lights rise", "Save telemetry run and review Show Report"],
			coachTips: ["Always mute open mics before tearing down or announcing walk-out"],
			targets: {
				muted: stageChs,
				unmuted: musicBedCh !== null ? [musicBedCh] : [],
				maxFeedbackEvents: 0,
				minGbfDb: 5,
				maxClipCount: 0,
				maxPeakDb: -0.5
			}
		});

		var genre = (drumChs.length > 0 && (instChs.length > 0 || bassChs.length > 0)) ? "Rock / Full Band" : DEFAULT_GENRE;
		rig.adapted = true;
		var customTpl = {
			id: CUSTOM_RIG_TEMPLATE_ID,
			name: (o.name && String(o.name).trim()) || ("Custom Rig Show (" + rig.roomPreset + " · " + inputs.length + " ch)"),
			category: "custom",
			genreTarget: genre,
			description: "Dynamically built from your active 3D venue rig (" + rig.speakers.total + " speakers, " + rig.speakers.presentBuses.join("/") + ") and " + inputs.length + " patched source(s) including " + rig.sources.customLibraryCount + " custom library source(s).",
			roomPreset: rig.roomPreset,
			audiencePct: audiencePct,
			defaultListener: "foh",
			listeners: listeners,
			inputs: inputs,
			outputs: outputs,
			cues: cues,
			isCustomRig: true,
			preserveRig: true,
			rigSnapshot: rig
		};
		registerCustomTemplate(customTpl);
		return customTpl;
	}

	function applyAmbience(ctx, ambState) {
		var enabled = Boolean(ambState && ambState.enabled);
		var profile = normalizeAmbienceProfile(ambState && ambState.profile, "hvac_empty");
		var levelDb = normalizeAmbienceLevel(ambState && ambState.levelDb, DEFAULT_AMBIENCE_LEVEL_DB);
		var payload = { enabled: enabled, profile: profile, levelDb: levelDb };
		if (ctx && ctx.engine && typeof ctx.engine.setAmbience === "function") {
			try {
				ctx.engine.setAmbience(payload);
			} catch (e) {}
		}
		if (ns.bus && typeof ns.bus.emit === "function") {
			ns.bus.emit("show:ambience", payload);
		}
		return payload;
	}

	// ---------------- Mixer / Scene Application ----------------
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

	function applySceneUpdate(ctx, opts) {
		var o = opts || {};
		var preserveRig = Boolean(o.preserveRig || o.adaptToRig);
		var preset = o.preset;
		var audiencePct = isFiniteNum(o.audiencePct) ? o.audiencePct : null;
		var listener = o.listener || null;
		var listeners = o.listeners || null;
		var micUpdates = Array.isArray(o.micUpdates) ? o.micUpdates : null;
		var template = o.template || null;

		if (!preserveRig && preset && ctx && typeof ctx.setRoom === "function") {
			var roomObj = (ns.acoustics && typeof ns.acoustics.getRoomPreset === "function")
				? ns.acoustics.getRoomPreset(preset)
				: { preset: preset };
			ctx.setRoom(roomObj);
		}
		if (audiencePct !== null && ctx && typeof ctx.setCrowdPct === "function") {
			ctx.setCrowdPct(audiencePct);
		}
		if (listener && ctx && typeof ctx.setListener === "function") {
			ctx.setListener(listener);
		}
		if (ctx && typeof ctx.setAcousticScene === "function") {
			ctx.setAcousticScene(function (prev) {
				var base = null;
				if (preserveRig && prev && typeof prev === "object") {
					base = deepClone(prev);
				} else {
					if (preset && ns.acoustics && typeof ns.acoustics.createDefaultAcousticScene === "function") {
						var strips = (ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips : undefined;
						base = ns.acoustics.createDefaultAcousticScene(preset, strips);
					}
					if (!base || typeof base !== "object") {
						base = (prev && typeof prev === "object") ? deepClone(prev) : { room: {}, mics: [], speakers: [], listeners: {} };
					}
					// Populate realistic 3D speakers matching template.outputs when preserveRig is false
					if (template && Array.isArray(template.outputs)) {
						base.speakers = buildTemplateSpeakers(template, base.room);
					}
				}
				if (audiencePct !== null) {
					base.room = Object.assign({}, base.room || {}, { audiencePct: audiencePct });
				} else if (!preserveRig && prev && prev.room && isFiniteNum(prev.room.audiencePct) && !o.forceRoomDefaults) {
					base.room = Object.assign({}, base.room || {}, { audiencePct: prev.room.audiencePct });
				}
				if (listeners && typeof listeners === "object" && !preserveRig) {
					base.listeners = Object.assign({}, base.listeners || {}, deepClone(listeners));
				} else if (listeners && typeof listeners === "object" && (!base.listeners || Object.keys(base.listeners).length === 0)) {
					base.listeners = deepClone(listeners);
				}
				if (micUpdates && micUpdates.length > 0 && !(preserveRig && o.preserveMics)) {
					var mics = Array.isArray(base.mics) ? base.mics.slice() : [];
					var byStrip = {};
					for (var m = 0; m < mics.length; m++) {
						if (mics[m] && typeof mics[m].stripId === "number") byStrip[mics[m].stripId] = m;
					}
					for (var u = 0; u < micUpdates.length; u++) {
						var mu = micUpdates[u];
						if (preserveRig && byStrip[mu.ch] !== undefined) {
							// Keep user's placed mic position/aim when adapting rig
							continue;
						}
						var pos = mu.stagePos ? deepClone(mu.stagePos) : { x: 0, y: 1.55, z: -5 };
						var aim = { az: 180, el: 0 };
						// Use @shure-lavs wornMicDefaults helper when available for worn mics
						var sourceDistM = (mu.mic && mu.mic.worn) ? 0.14 : 0.1;
						if (mu.mic && mu.mic.worn && ns.acoustics && typeof ns.acoustics.wornMicDefaults === "function") {
							try {
								var wd = ns.acoustics.wornMicDefaults(mu.resolvedId, pos);
								if (wd && wd.position) pos = wd.position;
								if (wd && wd.aim && typeof wd.aim === "object") aim = deepClone(wd.aim);
								else if (wd && typeof wd.aimDeg === "number") aim = { az: 180, el: wd.aimDeg };
								if (wd && isFiniteNum(wd.sourceDistM)) sourceDistM = wd.sourceDistM;
							} catch (e) {}
						}
						var micEntryPatch = {
							micId: mu.resolvedId,
							pos: pos,
							aim: aim,
							sourceDistM: sourceDistM
						};
						if (mu.inputType) micEntryPatch.inputType = mu.inputType;
						if (typeof mu.closedLoop === "boolean") {
							micEntryPatch.closedLoop = mu.closedLoop;
							micEntryPatch.acousticPickup = !mu.closedLoop;
						}
						if (byStrip[mu.ch] !== undefined) {
							mics[byStrip[mu.ch]] = Object.assign({}, mics[byStrip[mu.ch]], micEntryPatch);
						} else {
							mics.push(Object.assign({
								id: "mic-" + mu.ch,
								stripId: mu.ch
							}, micEntryPatch));
						}
					}
					base.mics = mics;
				}
				return base;
			});
		}
	}

	function applyTemplate(templateOrId, explicitCtx, opts) {
		var rawTemplate = typeof templateOrId === "string" ? getTemplate(templateOrId) : templateOrId;
		if (!rawTemplate) throw new Error("Unknown show template: " + String(templateOrId));
		var o = opts || {};
		var ctx = getCtxSafe(explicitCtx);
		var preserveRig = Boolean(o.preserveRig || rawTemplate.preserveRig);
		var adaptToRig = Boolean(o.adaptToRig);
		var template = adaptToRig ? adaptTemplateToRig(rawTemplate, ctx, o) : rawTemplate;
		var resolvedMics = {};
		var resolvedSources = {};
		var micUpdates = [];

		var activeInputs = [];
		var activeInputSet = {};
		for (var i = 0; i < template.inputs.length; i++) {
			activeInputs.push(template.inputs[i].ch);
			activeInputSet[template.inputs[i].ch] = true;
		}
		activeInputs.sort(function (a, b) { return a - b; });

		var activeOutputs = [];
		for (var oi = 0; oi < template.outputs.length; oi++) {
			activeOutputs.push(template.outputs[oi].bus);
		}
		if (activeOutputs.indexOf("LR") < 0) activeOutputs.unshift("LR");

		// Integrate with @io-patch-ui SF.patch if available; degrade gracefully otherwise.
		var patchApplied = false;
		if (ns.patch && o.applyPatch !== false) {
			try {
				if (typeof ns.patch.setActiveInputs === "function") {
					ns.patch.setActiveInputs(activeInputs, { source: "show" });
					patchApplied = true;
				}
				if (typeof ns.patch.setActiveOutputs === "function") {
					ns.patch.setActiveOutputs(activeOutputs, { source: "show" });
					patchApplied = true;
				}
			} catch (e) {}
		}

		// Configure active inputs
		for (var ii = 0; ii < template.inputs.length; ii++) {
			var inp = template.inputs[ii];
			var ch = inp.ch;
			var micMeta = resolveMicMeta(inp.micId || "sm58");
			var resolvedMicId = micMeta.resolvedId;
			var isClosed = Boolean(
				inp.closedLoop === true ||
				inp.inputType === "line" ||
				inp.inputType === "di" ||
				isClosedLoopMicId(inp.micId) ||
				isClosedLoopMicId(resolvedMicId) ||
				(micMeta.mic && (micMeta.mic.acousticPickup === false || micMeta.mic.isMicrophone === false || micMeta.mic.type === "line" || micMeta.mic.type === "di" || micMeta.mic.pattern === "direct"))
			);
			var resolvedInputType = inp.inputType || (resolvedMicId === "di_box" || inp.micId === "di_box" ? "di" : (isClosed ? "line" : "mic"));
			resolvedMics[ch] = micMeta;
			micUpdates.push({
				ch: ch,
				resolvedId: resolvedMicId,
				mic: micMeta.mic,
				stagePos: inp.stagePos,
				inputType: resolvedInputType,
				closedLoop: isClosed
			});

			applyControlSafe(ctx, { control: "channel_name", ch: ch, name: inp.name });
			if (ctx && typeof ctx.updateInputMeta === "function") {
				ctx.updateInputMeta(ch, {
					name: inp.name,
					cat: inp.cat || "none",
					sourceNote: inp.roleNote || "",
					inputType: resolvedInputType,
					closedLoop: isClosed,
					micId: resolvedMicId
				});
			}
			if (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips) && ctx.snapshot.strips[ch]) {
				ctx.snapshot.strips[ch].inputType = resolvedInputType;
				ctx.snapshot.strips[ch].closedLoop = isClosed;
				ctx.snapshot.strips[ch].micId = resolvedMicId;
			}
			if (isFiniteNum(inp.gain)) applyControlSafe(ctx, { control: "preamp_gain", ch: ch, gainDb: inp.gain });
			if (typeof inp.phantom === "boolean") applyControlSafe(ctx, { control: "phantom", ch: ch, value: inp.phantom });
			if (typeof inp.pad === "boolean") applyControlSafe(ctx, { control: "pad", ch: ch, value: inp.pad });
			if (typeof inp.hpf === "boolean") applyControlSafe(ctx, { control: "hpf_in", ch: ch, value: inp.hpf });
			if (isFiniteNum(inp.hpfHz)) applyControlSafe(ctx, { control: "hpf_freq", ch: ch, hz: inp.hpfHz });
			if (isFiniteNum(inp.pan)) applyControlSafe(ctx, { control: "pan", ch: ch, pan: inp.pan });
			if (typeof inp.lrAssign === "boolean") applyControlSafe(ctx, { control: "lr_assign", ch: ch, value: inp.lrAssign });
			if (isFiniteNum(inp.fader)) applyControlSafe(ctx, { control: "fader", ch: ch, db: inp.fader });
			if (typeof inp.mute === "boolean") applyControlSafe(ctx, { control: "mute", ch: ch, mute: inp.mute });

			if (inp.sends && typeof inp.sends === "object") {
				var sendKeys = Object.keys(inp.sends);
				for (var sk = 0; sk < sendKeys.length; sk++) {
					var busKey = sendKeys[sk];
					var sCfg = inp.sends[busKey];
					if (!sCfg || typeof sCfg !== "object") continue;
					// Note: 01_quProtocol.js and 02_mixerState.js use `value` for mix_assign, `pre` for mix_pre_post
					applyControlSafe(ctx, { control: "mix_assign", ch: ch, bus: busKey, value: sCfg.assigned !== false });
					if (typeof sCfg.pre === "boolean") {
						applyControlSafe(ctx, { control: "mix_pre_post", ch: ch, bus: busKey, pre: sCfg.pre });
					}
					if (isFiniteNum(sCfg.db)) {
						applyControlSafe(ctx, { control: "send", ch: ch, bus: busKey, db: sCfg.db });
					}
				}
			}

			if (inp.sourceId) {
				resolvedSources[ch] = applyResolvedSourceToStrip(ctx, ch, inp.sourceId);
			}
		}

		// Optionally mute & zero unused input channels
		if (o.muteUnused !== false) {
			for (var u = 0; u < 24; u++) {
				if (activeInputSet[u]) continue;
				applyControlSafe(ctx, { control: "fader", ch: u, db: -60 });
				applyControlSafe(ctx, { control: "mute", ch: u, mute: true });
			}
		}

		// Configure output bus labels & levels
		for (var ob = 0; ob < template.outputs.length; ob++) {
			var out = template.outputs[ob];
			if (out.label) applyControlSafe(ctx, { control: "bus_name", bus: out.bus, name: out.label });
			if (isFiniteNum(out.fader)) applyControlSafe(ctx, { control: "bus_fader", bus: out.bus, db: out.fader });
			if (typeof out.mute === "boolean") applyControlSafe(ctx, { control: "bus_mute", bus: out.bus, mute: out.mute });
			if (typeof out.delayEnabled === "boolean") applyControlSafe(ctx, { control: "delay_in", bus: out.bus, enabled: out.delayEnabled });
			if (isFiniteNum(out.delayMs)) applyControlSafe(ctx, { control: "delay_time", bus: out.bus, delayMs: out.delayMs });
		}

		// Configure acoustic scene / room / template-matched speakers / worn mic positions / listeners
		applySceneUpdate(ctx, {
			preset: template.roomPreset,
			audiencePct: template.audiencePct,
			listener: template.defaultListener || "foh",
			listeners: template.listeners,
			micUpdates: micUpdates,
			forceRoomDefaults: !preserveRig && !adaptToRig,
			preserveRig: preserveRig || adaptToRig,
			preserveMics: preserveRig,
			template: template
		});

		if (ns.bus && typeof ns.bus.emit === "function") {
			ns.bus.emit("show:template_loaded", {
				templateId: template.id,
				activeInputs: activeInputs,
				activeOutputs: activeOutputs,
				patchApplied: patchApplied,
				adapted: adaptToRig || Boolean(template.adapted),
				preserveRig: preserveRig || adaptToRig,
				resolvedMics: resolvedMics,
				resolvedSources: resolvedSources
			});
		}

		return {
			ok: true,
			templateId: template.id,
			template: template,
			activeInputs: activeInputs,
			activeOutputs: activeOutputs,
			patchApplied: patchApplied,
			adapted: adaptToRig || Boolean(template.adapted),
			preserveRig: preserveRig || adaptToRig,
			resolvedMics: resolvedMics,
			resolvedSources: resolvedSources
		};
	}

	function formatDbLabel(db) {
		var n = round1(db);
		return (n > 0 ? "+" : "") + n + " dB";
	}

	function buildCueManualInstructions(cue, tpl) {
		if (!cue || typeof cue !== "object") {
			return { summary: "", steps: [] };
		}
		var inputByCh = {};
		if (tpl && Array.isArray(tpl.inputs)) {
			for (var ii = 0; ii < tpl.inputs.length; ii++) {
				var inp = tpl.inputs[ii];
				if (inp && typeof inp.ch === "number") inputByCh[inp.ch] = inp;
			}
		}
		var outputByBus = {};
		if (tpl && Array.isArray(tpl.outputs)) {
			for (var oi = 0; oi < tpl.outputs.length; oi++) {
				var outp = tpl.outputs[oi];
				if (outp && outp.bus) outputByBus[outp.bus] = outp;
			}
		}
		function chLabel(ch) {
			var info = inputByCh[ch];
			var chNum = "CH " + String(ch + 1).padStart(2, "0");
			return info && info.name ? (info.name + " (" + chNum + ")") : chNum;
		}
		function busLabel(bus) {
			var info = outputByBus[bus];
			return (info && info.label) ? (info.label + " (" + bus + ")") : String(bus);
		}

		var chOrder = [];
		var chPlan = {};
		var busOrder = [];
		var busPlan = {};
		var sendSteps = [];

		var acts = Array.isArray(cue.actions) ? cue.actions : [];
		for (var ai = 0; ai < acts.length; ai++) {
			var act = acts[ai];
			if (!act || !act.type) continue;
			if (act.type === "fader" && typeof act.ch === "number" && isFiniteNum(act.db)) {
				if (!chPlan[act.ch]) { chPlan[act.ch] = { ch: act.ch, hasFader: false, db: null, hasMute: false, mute: null }; chOrder.push(act.ch); }
				chPlan[act.ch].hasFader = true;
				chPlan[act.ch].db = act.db;
			} else if (act.type === "mute" && typeof act.ch === "number") {
				if (!chPlan[act.ch]) { chPlan[act.ch] = { ch: act.ch, hasFader: false, db: null, hasMute: false, mute: null }; chOrder.push(act.ch); }
				chPlan[act.ch].hasMute = true;
				chPlan[act.ch].mute = Boolean(act.mute);
			} else if (act.type === "bus_fader" && act.bus && isFiniteNum(act.db)) {
				if (!busPlan[act.bus]) { busPlan[act.bus] = { bus: act.bus, hasFader: false, db: null, hasMute: false, mute: null }; busOrder.push(act.bus); }
				busPlan[act.bus].hasFader = true;
				busPlan[act.bus].db = act.db;
			} else if (act.type === "bus_mute" && act.bus) {
				if (!busPlan[act.bus]) { busPlan[act.bus] = { bus: act.bus, hasFader: false, db: null, hasMute: false, mute: null }; busOrder.push(act.bus); }
				busPlan[act.bus].hasMute = true;
				busPlan[act.bus].mute = Boolean(act.mute);
			} else if (act.type === "send" && typeof act.ch === "number" && act.bus && isFiniteNum(act.db)) {
				var modeTag = act.pre === true ? " (PRE)" : (act.pre === false ? " (POST)" : "");
				sendSteps.push({
					text: "Set " + chLabel(act.ch) + " \u2192 " + act.bus + " send to " + formatDbLabel(act.db) + modeTag,
					ch: act.ch,
					bus: act.bus,
					targetDb: round1(act.db),
					mute: null,
					kind: "send"
				});
			}
		}

		var activeSteps = [];
		var faderOnlySteps = [];
		var muteOnlySteps = [];
		var busSteps = [];
		var isHoldPhase = cue.phase === "doors" || cue.phase === "placement" || cue.phase === "soundcheck";

		for (var ci = 0; ci < chOrder.length; ci++) {
			var cp = chPlan[chOrder[ci]];
			var lbl = chLabel(cp.ch);
			if (cp.hasFader && cp.hasMute) {
				if (cp.mute === false) {
					var verb = cp.db <= -18 ? "Dip " : "Raise ";
					activeSteps.push({
						text: verb + lbl + " fader to " + formatDbLabel(cp.db) + " & unmute",
						ch: cp.ch,
						bus: "LR",
						targetDb: round1(cp.db),
						mute: false,
						kind: "fader_unmute"
					});
				} else {
					var mVerb = cp.db <= -55 ? "Pull " : "Set ";
					faderOnlySteps.push({
						text: mVerb + lbl + " fader to " + formatDbLabel(cp.db) + " & mute",
						ch: cp.ch,
						bus: "LR",
						targetDb: round1(cp.db),
						mute: true,
						kind: "fader_mute"
					});
				}
			} else if (cp.hasFader) {
				var fVerb = cp.db <= -18 ? "Dip " : "Set ";
				faderOnlySteps.push({
					text: fVerb + lbl + " fader to " + formatDbLabel(cp.db),
					ch: cp.ch,
					bus: "LR",
					targetDb: round1(cp.db),
					mute: null,
					kind: "fader"
				});
			} else if (cp.hasMute) {
				if (cp.mute === false) {
					activeSteps.push({
						text: "Unmute " + lbl,
						ch: cp.ch,
						bus: "LR",
						targetDb: null,
						mute: false,
						kind: "mute"
					});
				} else {
					muteOnlySteps.push({
						text: (isHoldPhase ? "Keep " : "Mute ") + lbl + (isHoldPhase ? " muted" : ""),
						ch: cp.ch,
						bus: "LR",
						targetDb: null,
						mute: true,
						kind: "mute"
					});
				}
			}
		}

		for (var bi = 0; bi < busOrder.length; bi++) {
			var bp = busPlan[busOrder[bi]];
			var blbl = busLabel(bp.bus);
			if (bp.hasFader && bp.hasMute) {
				busSteps.push({
					text: (bp.mute ? "Mute " : "Set ") + blbl + " to " + formatDbLabel(bp.db) + (bp.mute ? "" : " & unmute"),
					ch: null,
					bus: bp.bus,
					targetDb: round1(bp.db),
					mute: bp.mute,
					kind: "bus_fader"
				});
			} else if (bp.hasFader) {
				busSteps.push({
					text: "Set " + blbl + " fader to " + formatDbLabel(bp.db),
					ch: null,
					bus: bp.bus,
					targetDb: round1(bp.db),
					mute: null,
					kind: "bus_fader"
				});
			} else if (bp.hasMute) {
				busSteps.push({
					text: (bp.mute ? "Mute " : "Unmute ") + blbl,
					ch: null,
					bus: bp.bus,
					targetDb: null,
					mute: bp.mute,
					kind: "bus_mute"
				});
			}
		}

		// Add target faders that were not already listed via explicit fader actions
		var targetSteps = [];
		var fTargets = (cue.targets && Array.isArray(cue.targets.faders)) ? cue.targets.faders : [];
		for (var ti = 0; ti < fTargets.length; ti++) {
			var ft = fTargets[ti];
			if (!ft || typeof ft.ch !== "number") continue;
			if (chPlan[ft.ch] && chPlan[ft.ch].hasFader) continue;
			var tlbl = ft.label ? (ft.label + " (CH " + String(ft.ch + 1).padStart(2, "0") + ")") : chLabel(ft.ch);
			var midDb = (isFiniteNum(ft.minDb) && isFiniteNum(ft.maxDb)) ? round1((ft.minDb + ft.maxDb) / 2) : null;
			targetSteps.push({
				text: "Set " + tlbl + " fader to " + (isFiniteNum(ft.minDb) && isFiniteNum(ft.maxDb) ? (formatDbLabel(ft.minDb) + ".." + formatDbLabel(ft.maxDb)) : "target level"),
				ch: ft.ch,
				bus: "LR",
				targetDb: midDb,
				mute: null,
				kind: "target_fader"
			});
		}

		var steps = activeSteps.concat(faderOnlySteps, targetSteps, busSteps, sendSteps, muteOnlySteps);

		// Fallback to objectives when cue has no explicit fader/mute/bus/send actions
		if (steps.length === 0 && Array.isArray(cue.objectives) && cue.objectives.length > 0) {
			for (var obi = 0; obi < cue.objectives.length; obi++) {
				var obj = cue.objectives[obi];
				if (obj && obj.text) {
					steps.push({
						text: String(obj.text),
						ch: null,
						bus: null,
						targetDb: null,
						mute: null,
						kind: "objective"
					});
				}
			}
		}

		// Compose concise summary prioritizing live moves, then summarizing grouped mutes
		var summaryParts = [];
		var nonMuteSteps = activeSteps.concat(faderOnlySteps, targetSteps, busSteps, sendSteps);
		for (var sp = 0; sp < nonMuteSteps.length && summaryParts.length < 3; sp++) {
			summaryParts.push(nonMuteSteps[sp].text);
		}
		if (muteOnlySteps.length === 1) {
			summaryParts.push(muteOnlySteps[0].text);
		} else if (muteOnlySteps.length === 2 && summaryParts.length <= 2) {
			summaryParts.push(muteOnlySteps[0].text);
			summaryParts.push(muteOnlySteps[1].text);
		} else if (muteOnlySteps.length >= 2) {
			var firstLbl = chLabel(muteOnlySteps[0].ch);
			summaryParts.push((isHoldPhase ? "Keep " : "Mute ") + firstLbl + " +" + (muteOnlySteps.length - 1) + " more muted");
		}
		if (summaryParts.length === 0 && steps.length > 0) {
			for (var fs = 0; fs < steps.length && summaryParts.length < 3; fs++) {
				summaryParts.push(steps[fs].text);
			}
		}

		return {
			summary: summaryParts.length > 0 ? summaryParts.join(" \u00b7 ") : "No manual fader or mute changes required.",
			steps: steps
		};
	}

	function applyCueActions(cue, explicitCtx, opts) {
		if (!cue || !Array.isArray(cue.actions)) return [];
		var o = opts || {};
		var manualMix = Boolean(o.manualMixMode === true);
		var ctx = getCtxSafe(explicitCtx);
		var tel = o.telemetry || ns.telemetry || null;
		var applied = [];

		for (var i = 0; i < cue.actions.length; i++) {
			var act = cue.actions[i];
			if (!act || !act.type) continue;
			if (act.type === "fader") {
				if (manualMix) continue;
				applyControlSafe(ctx, { control: "fader", ch: act.ch, db: act.db });
				applied.push(act);
			} else if (act.type === "mute") {
				if (manualMix) continue;
				applyControlSafe(ctx, { control: "mute", ch: act.ch, mute: Boolean(act.mute) });
				applied.push(act);
			} else if (act.type === "bus_fader") {
				if (manualMix) continue;
				applyControlSafe(ctx, { control: "bus_fader", bus: act.bus, db: act.db });
				applied.push(act);
			} else if (act.type === "bus_mute") {
				if (manualMix) continue;
				applyControlSafe(ctx, { control: "bus_mute", bus: act.bus, mute: Boolean(act.mute) });
				applied.push(act);
			} else if (act.type === "lr_assign") {
				applyControlSafe(ctx, { control: "lr_assign", ch: act.ch, value: Boolean(act.value) });
				applied.push(act);
			} else if (act.type === "pan") {
				applyControlSafe(ctx, { control: "pan", ch: act.ch, pan: act.pan });
				applied.push(act);
			} else if (act.type === "hpf") {
				if (typeof act.enabled === "boolean") applyControlSafe(ctx, { control: "hpf_in", ch: act.ch, value: act.enabled });
				if (isFiniteNum(act.hz)) applyControlSafe(ctx, { control: "hpf_freq", ch: act.ch, hz: act.hz });
				applied.push(act);
			} else if (act.type === "peq") {
				if (typeof act.enabled === "boolean") applyControlSafe(ctx, { control: "peq_in", ch: act.ch, enabled: act.enabled });
				if (typeof act.band === "number") {
					if (isFiniteNum(act.freq)) applyControlSafe(ctx, { control: "peq_freq", ch: act.ch, band: act.band, freq: act.freq });
					if (isFiniteNum(act.gain)) applyControlSafe(ctx, { control: "peq_gain", ch: act.ch, band: act.band, gain: act.gain });
					if (isFiniteNum(act.q)) applyControlSafe(ctx, { control: "peq_q", ch: act.ch, band: act.band, q: act.q });
				}
				applied.push(act);
			} else if (act.type === "comp") {
				if (typeof act.enabled === "boolean") applyControlSafe(ctx, { control: "comp_in", ch: act.ch, enabled: act.enabled });
				if (isFiniteNum(act.threshold)) applyControlSafe(ctx, { control: "comp_thresh", ch: act.ch, threshold: act.threshold });
				if (isFiniteNum(act.ratio)) applyControlSafe(ctx, { control: "comp_ratio", ch: act.ch, ratio: act.ratio });
				applied.push(act);
			} else if (act.type === "send") {
				if (typeof act.assigned === "boolean") {
					applyControlSafe(ctx, { control: "mix_assign", ch: act.ch, bus: act.bus, value: act.assigned });
				}
				if (typeof act.pre === "boolean") {
					applyControlSafe(ctx, { control: "mix_pre_post", ch: act.ch, bus: act.bus, pre: act.pre });
				}
				if (!manualMix && isFiniteNum(act.db)) {
					applyControlSafe(ctx, { control: "send", ch: act.ch, bus: act.bus, db: act.db });
				}
				if (!manualMix || typeof act.assigned === "boolean" || typeof act.pre === "boolean") {
					applied.push(act);
				}
			} else if (act.type === "source") {
				applyResolvedSourceToStrip(ctx, act.ch, act.sourceId);
				applied.push(act);
			} else if (act.type === "scene") {
				applySceneUpdate(ctx, {
					preset: act.preset,
					audiencePct: act.audiencePct,
					listener: act.listener,
					preserveRig: Boolean(o.preserveRig),
					preserveMics: Boolean(o.preserveRig),
					template: o.template || null
				});
				applied.push(act);
			} else if (act.type === "marker") {
				var label = act.label || cue.title || cue.id;
				if (!o.skipActionMarkers && tel && typeof tel.addMarker === "function") {
					tel.addMarker(label);
				}
				if (ns.bus && typeof ns.bus.emit === "function") {
					ns.bus.emit("show:marker", { cueId: cue.id, label: label });
				}
				applied.push(act);
			}
		}
		return applied;
	}

	// ---------------- Per-Cue Grading & Show Report ----------------
	function gradeCue(cue, observation) {
		var obs = (observation && typeof observation === "object") ? observation : {};
		var snap = obs.snapshot || null;
		var targets = (cue && cue.targets) ? cue.targets : {};
		var checks = [];
		var tips = [];

		// 1. Fader target windows (weight 35)
		var faderScore = 100;
		var faderTargets = Array.isArray(targets.faders) ? targets.faders : [];
		if (faderTargets.length > 0) {
			if (snap && Array.isArray(snap.strips)) {
				var fSum = 0;
				for (var fi = 0; fi < faderTargets.length; fi++) {
					var ft = faderTargets[fi];
					var strip = snap.strips[ft.ch];
					var val = strip && isFiniteNum(strip.fader) ? strip.fader : -60;
					var ok = val >= ft.minDb && val <= ft.maxDb;
					var miss = ok ? 0 : (val < ft.minDb ? ft.minDb - val : val - ft.maxDb);
					var itemScore = ok ? 100 : clamp(Math.round(100 - (miss / 15) * 100), 0, 100);
					fSum += itemScore;
					var lbl = ft.label || ("Ch " + (ft.ch + 1));
					checks.push({
						category: "fader",
						name: lbl + " fader",
						passed: ok,
						score: itemScore,
						detail: round1(val) + " dB (target " + ft.minDb + ".." + ft.maxDb + " dB)"
					});
					if (!ok) {
						tips.push("Set " + lbl + " inside " + ft.minDb + " to " + ft.maxDb + " dB (was " + round1(val) + " dB).");
					}
				}
				faderScore = Math.round(fSum / faderTargets.length);
			} else {
				faderScore = 70;
				checks.push({
					category: "fader",
					name: "Fader targets",
					passed: true,
					score: 70,
					detail: "No mixer snapshot captured"
				});
			}
		}

		// 2. Mute & send pre/post routing compliance (weight 15)
		var routingScore = 100;
		var routingChecks = 0;
		var routingSum = 0;
		if (snap && Array.isArray(snap.strips)) {
			var mutedList = Array.isArray(targets.muted) ? targets.muted : [];
			for (var mi = 0; mi < mutedList.length; mi++) {
				var mch = mutedList[mi];
				var ms = snap.strips[mch];
				var mOk = !ms || ms.mute === true || (isFiniteNum(ms.fader) && ms.fader <= -55);
				routingChecks++;
				routingSum += mOk ? 100 : 0;
				if (!mOk) {
					checks.push({
						category: "routing",
						name: "Ch " + (mch + 1) + " muted",
						passed: false,
						score: 0,
						detail: "Expected muted/off, got " + round1(ms.fader) + " dB unmuted"
					});
					tips.push("Mute Ch " + (mch + 1) + " (" + ((ms && ms.name) || "unused") + ") during " + cue.title + ".");
				}
			}
			var unmutedList = Array.isArray(targets.unmuted) ? targets.unmuted : [];
			for (var ui = 0; ui < unmutedList.length; ui++) {
				var uch = unmutedList[ui];
				var us = snap.strips[uch];
				var uOk = Boolean(us && us.mute !== true);
				routingChecks++;
				routingSum += uOk ? 100 : 0;
				if (!uOk) {
					checks.push({
						category: "routing",
						name: "Ch " + (uch + 1) + " live",
						passed: false,
						score: 0,
						detail: "Expected unmuted"
					});
					tips.push("Unmute Ch " + (uch + 1) + " (" + ((us && us.name) || "active") + ") for " + cue.title + ".");
				}
			}
			var sendTargets = Array.isArray(targets.sends) ? targets.sends : [];
			for (var si = 0; si < sendTargets.length; si++) {
				var stgt = sendTargets[si];
				var ss = snap.strips[stgt.ch];
				var actualPre = Boolean(ss && ss.mixPrePost && ss.mixPrePost[stgt.bus]);
				var sOk = actualPre === Boolean(stgt.pre);
				routingChecks++;
				routingSum += sOk ? 100 : 0;
				checks.push({
					category: "routing",
					name: "Ch " + (stgt.ch + 1) + " -> " + stgt.bus + " mode",
					passed: sOk,
					score: sOk ? 100 : 0,
					detail: (actualPre ? "PRE" : "POST") + " (expected " + (stgt.pre ? "PRE" : "POST") + ")"
				});
				if (!sOk) {
					tips.push("Switch Ch " + (stgt.ch + 1) + " send to " + stgt.bus + " to " + (stgt.pre ? "PRE-fader" : "POST-fader") + ".");
				}
			}
			if (routingChecks > 0) routingScore = Math.round(routingSum / routingChecks);
		}

		// 3. Feedback & GBF margin (weight 25)
		var fbEvents = Math.max(0, Math.round(Number(obs.feedbackEvents) || 0));
		var maxFb = isFiniteNum(targets.maxFeedbackEvents) ? targets.maxFeedbackEvents : 0;
		var fbScore = fbEvents <= maxFb ? 100 : clamp(100 - (fbEvents - maxFb) * 30, 0, 100);
		checks.push({
			category: "feedback",
			name: "Feedback events",
			passed: fbEvents <= maxFb,
			score: fbScore,
			detail: fbEvents + " event(s) (max " + maxFb + ")"
		});
		if (fbEvents > maxFb) {
			tips.push("Reduce monitor send or notch ringing frequency (" + fbEvents + " feedback event(s)).");
		}
		if (isFiniteNum(targets.minGbfDb) && isFiniteNum(obs.minGbfDb)) {
			var gbfOk = obs.minGbfDb >= targets.minGbfDb;
			var gbfScore = gbfOk ? 100 : clamp(Math.round(100 - (targets.minGbfDb - obs.minGbfDb) * 12), 0, 100);
			fbScore = Math.round((fbScore + gbfScore) * 0.5);
			checks.push({
				category: "feedback",
				name: "GBF margin",
				passed: gbfOk,
				score: gbfScore,
				detail: round1(obs.minGbfDb) + " dB (min " + targets.minGbfDb + " dB)"
			});
			if (!gbfOk) {
				tips.push("GBF dropped to " + round1(obs.minGbfDb) + " dB — keep at least " + targets.minGbfDb + " dB headroom.");
			}
		}

		// 4. Level / clipping / SPL compliance (weight 25)
		var clipCount = Math.max(0, Math.round(Number(obs.clipCount) || 0));
		var maxClips = isFiniteNum(targets.maxClipCount) ? targets.maxClipCount : 0;
		var levelScore = clipCount <= maxClips ? 100 : clamp(100 - (clipCount - maxClips) * 20, 0, 100);
		var levelParts = 1;
		var levelSum = levelScore;
		if (clipCount > maxClips) {
			checks.push({
				category: "level",
				name: "Clipping",
				passed: false,
				score: levelScore,
				detail: clipCount + " clip(s)"
			});
			tips.push("Trim preamp/fader level to eliminate clipping (" + clipCount + " clip(s)).");
		}
		if (isFiniteNum(targets.maxPeakDb) && isFiniteNum(obs.peakDb)) {
			var peakOk = obs.peakDb <= targets.maxPeakDb;
			var pkScore = peakOk ? 100 : clamp(Math.round(100 - (obs.peakDb - targets.maxPeakDb) * 25), 0, 100);
			levelParts++;
			levelSum += pkScore;
			checks.push({
				category: "level",
				name: "Peak ceiling",
				passed: peakOk,
				score: pkScore,
				detail: round1(obs.peakDb) + " dBFS (max " + targets.maxPeakDb + " dBFS)"
			});
		}
		if (Array.isArray(targets.targetSplDb) && targets.targetSplDb.length === 2 && isFiniteNum(obs.avgSplDb)) {
			var loSpl = targets.targetSplDb[0];
			var hiSpl = targets.targetSplDb[1];
			var splOk = obs.avgSplDb >= loSpl && obs.avgSplDb <= hiSpl;
			var splMiss = splOk ? 0 : (obs.avgSplDb < loSpl ? loSpl - obs.avgSplDb : obs.avgSplDb - hiSpl);
			var splScore = splOk ? 100 : clamp(Math.round(100 - splMiss * 6), 0, 100);
			levelParts++;
			levelSum += splScore;
			checks.push({
				category: "level",
				name: "FOH SPL target",
				passed: splOk,
				score: splScore,
				detail: round1(obs.avgSplDb) + " dB (target " + loSpl + ".." + hiSpl + " dB)"
			});
		}
		levelScore = Math.round(levelSum / levelParts);

		var checklistTotal = Array.isArray(cue && cue.checklist) ? cue.checklist.length : 0;
		var checklistDone = Math.max(0, Math.min(checklistTotal, Number(obs.checklistDone) || 0));
		var checklistPct = checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 100;

		// 5. Optional Pre-Doors Sound Check mic-read grading
		var isSoundcheckCue = Boolean(cue && (cue.phase === "soundcheck" || (targets && targets.requireMicCheck)));
		var soundcheckScore = null;
		if (isSoundcheckCue && obs.soundcheck && typeof obs.soundcheck === "object" && obs.soundcheck.totalMics > 0) {
			var sc = obs.soundcheck;
			var scChannels = sc.channels && typeof sc.channels === "object" ? sc.channels : {};
			var scKeys = Object.keys(scChannels);
			var totalMics = sc.totalMics;
			var onTimeReads = 0;
			var lateReads = 0;
			var hpfOkCnt = 0;
			var gbfOkCnt = 0;
			var checkedCnt = 0;
			for (var sci = 0; sci < scKeys.length; sci++) {
				var entry = scChannels[scKeys[sci]];
				if (!entry || !entry.isMic) continue;
				if (entry.read) onTimeReads++;
				else if (entry.late) lateReads++;
				if (entry.read || entry.late) {
					checkedCnt++;
					if (entry.hpfOk !== false) hpfOkCnt++;
					if (entry.gbfOk !== false) gbfOkCnt++;
				}
			}
			var readRatio = clamp(onTimeReads / Math.max(1, totalMics), 0, 1);
			var hpfPct = checkedCnt > 0 ? (hpfOkCnt / checkedCnt) : 0;
			var gbfPct = checkedCnt > 0 ? (gbfOkCnt / checkedCnt) : 0;
			soundcheckScore = clamp(Math.round(readRatio * 70 + hpfPct * 15 + gbfPct * 15), 0, 100);
			var scPassed = onTimeReads >= totalMics && !sc.expired && hpfOkCnt === checkedCnt && gbfOkCnt === checkedCnt;
			checks.push({
				category: "soundcheck",
				name: "Pre-doors mic check",
				passed: scPassed,
				score: soundcheckScore,
				detail: onTimeReads + "/" + totalMics + " read on time" +
					(lateReads > 0 ? " (" + lateReads + " late)" : "") +
					(sc.expired ? " · EXPIRED" : "") +
					" · HPF " + hpfOkCnt + "/" + Math.max(checkedCnt, totalMics) +
					" · GBF " + gbfOkCnt + "/" + Math.max(checkedCnt, totalMics)
			});
			if (onTimeReads < totalMics) {
				tips.push("Read all " + totalMics + " stage mics before the pre-doors timer expires (" + onTimeReads + "/" + totalMics + " completed on time).");
			}
			if (lateReads > 0 || sc.expired) {
				tips.push("Pre-doors sound check ran past its time limit — keep NOM = 1 and step swiftly between channels.");
			}
			if (checkedCnt > 0 && hpfOkCnt < checkedCnt) {
				tips.push("Engage HPF on vocal/lavalier mics before finishing sound check.");
			}
			if (checkedCnt > 0 && gbfOkCnt < checkedCnt) {
				tips.push("Resolve feedback ring / low GBF margin spotted during sound check.");
			}
		} else if (isSoundcheckCue && targets.requireMicCheck) {
			soundcheckScore = 0;
			checks.push({
				category: "soundcheck",
				name: "Pre-doors mic check",
				passed: false,
				score: 0,
				detail: "0 mics read"
			});
			tips.push("Use Read Next Unchecked Mic (or unmute/check each mic) during pre-doors sound check.");
		}

		var score;
		if (soundcheckScore !== null) {
			if (faderTargets.length > 0) {
				score = clamp(Math.round(
					soundcheckScore * 0.40 +
					faderScore * 0.20 +
					routingScore * 0.10 +
					fbScore * 0.15 +
					levelScore * 0.15
				), 0, 100);
			} else {
				score = clamp(Math.round(
					soundcheckScore * 0.50 +
					routingScore * 0.10 +
					fbScore * 0.20 +
					levelScore * 0.20
				), 0, 100);
			}
		} else {
			score = clamp(Math.round(
				faderScore * 0.35 +
				routingScore * 0.15 +
				fbScore * 0.25 +
				levelScore * 0.25
			), 0, 100);
		}

		var breakdown = {
			fader: faderScore,
			routing: routingScore,
			feedback: fbScore,
			level: levelScore
		};
		if (soundcheckScore !== null) breakdown.soundcheck = soundcheckScore;

		return {
			cueId: cue ? cue.id : "",
			title: cue ? cue.title : "",
			phase: (cue && cue.phase) || "show",
			score: score,
			grade: scoreToGradeLocal(score),
			breakdown: breakdown,
			checklistDone: checklistDone,
			checklistTotal: checklistTotal,
			checklistPct: checklistPct,
			feedbackEvents: fbEvents,
			clipCount: clipCount,
			checks: checks,
			tips: tips,
			skipped: Boolean(obs.skipped)
		};
	}

	function buildShowReport(stateOrInput, opts) {
		var s = stateOrInput || {};
		var o = opts || {};
		var template = s.template || getTemplate(s.templateId);
		if (!template) return null;
		var observations = s.cueObservations || {};
		var checkedMap = s.checked || {};
		var cueGrades = [];
		var scoreSum = 0;
		var totalFeedback = 0;
		var totalClips = 0;
		var visitedCount = 0;
		var summaryTips = [];
		var soundcheckSummary = null;

		for (var i = 0; i < template.cues.length; i++) {
			var cue = template.cues[i];
			var obs = observations[cue.id] || null;
			var chState = checkedMap[cue.id] || {};
			var doneCnt = 0;
			var listLen = Array.isArray(cue.checklist) ? cue.checklist.length : 0;
			for (var ci = 0; ci < listLen; ci++) {
				if (chState[ci]) doneCnt++;
			}
			var graded;
			if (!obs) {
				graded = {
					cueId: cue.id,
					title: cue.title,
					phase: cue.phase || "show",
					score: 0,
					grade: "N/A",
					breakdown: { fader: 0, routing: 0, feedback: 0, level: 0 },
					checklistDone: doneCnt,
					checklistTotal: listLen,
					checklistPct: listLen > 0 ? Math.round((doneCnt / listLen) * 100) : 100,
					feedbackEvents: 0,
					clipCount: 0,
					checks: [{ category: "status", name: "Cue visited", passed: false, score: 0, detail: "Skipped" }],
					tips: ["Cue '" + cue.title + "' was skipped."],
					skipped: true
				};
			} else {
				visitedCount++;
				var effObs = Object.assign({}, obs, { checklistDone: doneCnt });
				if (cue.phase === "soundcheck" && !effObs.soundcheck && s.soundcheck) {
					effObs.soundcheck = s.soundcheck;
				}
				graded = gradeCue(cue, effObs);
				if (cue.phase === "soundcheck") {
					var scData = effObs.soundcheck || s.soundcheck || null;
					var lateMics = 0;
					if (scData && scData.channels) {
						var kArr = Object.keys(scData.channels);
						for (var ki = 0; ki < kArr.length; ki++) {
							var ce = scData.channels[kArr[ki]];
							if (ce && ce.late && !ce.read) lateMics++;
						}
					}
					soundcheckSummary = {
						totalMics: scData ? (scData.totalMics || 0) : 0,
						readMics: scData ? (scData.readMics || 0) : 0,
						lateMics: lateMics,
						allRead: Boolean(scData && scData.allRead),
						expired: Boolean(scData && scData.expired),
						limitSec: scData ? (scData.limitSec || cue.timeLimitSec || cue.duration) : (cue.timeLimitSec || cue.duration),
						score: graded.breakdown.soundcheck !== undefined ? graded.breakdown.soundcheck : graded.score
					};
				}
				scoreSum += graded.score;
				totalFeedback += graded.feedbackEvents;
				totalClips += graded.clipCount;
				for (var ti = 0; ti < graded.tips.length && summaryTips.length < 8; ti++) {
					if (summaryTips.indexOf(graded.tips[ti]) < 0) summaryTips.push(graded.tips[ti]);
				}
			}
			cueGrades.push(graded);
		}

		var avgCueScore = visitedCount > 0 ? Math.round(scoreSum / visitedCount) : 0;

		// Blend with SF.score.gradeRun if a telemetry run was produced
		var scorecard = null;
		var scoreMod = o.score || ns.score || null;
		var telemetryRun = o.telemetryRun || s.lastTelemetryRun || null;
		if (telemetryRun && scoreMod && typeof scoreMod.gradeRun === "function") {
			try {
				scorecard = scoreMod.gradeRun(telemetryRun, { genreTarget: template.genreTarget || DEFAULT_GENRE });
			} catch (e) {}
		} else if (telemetryRun && telemetryRun.score && typeof telemetryRun.score.overall === "number") {
			scorecard = telemetryRun.score;
		}

		var scenState = (s.scenarios && typeof s.scenarios === "object") ? s.scenarios : null;
		var scenActive = scenState && Array.isArray(scenState.active) ? scenState.active.slice() : [];
		var scenResolved = scenState && Array.isArray(scenState.resolved) ? scenState.resolved.slice() : [];
		var scenBonus = scenState && isFiniteNum(scenState.scoreBonus) ? scenState.scoreBonus : 0;
		var scenTotal = scenActive.length + scenResolved.length;
		if (scenActive.length > 0) {
			summaryTips.push("Resolve remaining active scenario(s): " + scenActive.map(function (sc) { return sc.title || sc.id; }).join(", ") + ".");
		}

		var overallScore = avgCueScore;
		if (scorecard && isFiniteNum(scorecard.overall)) {
			overallScore = Math.round(avgCueScore * 0.7 + scorecard.overall * 0.3);
		}
		if (visitedCount > 0 && scenBonus > 0) {
			overallScore = clamp(overallScore + Math.min(15, Math.round(scenBonus)), 0, 100);
		}

		var rpgInput = (s.rpg && typeof s.rpg === "object") ? s.rpg : null;
		var rpgXp = rpgInput && isFiniteNum(rpgInput.xpEarned) ? rpgInput.xpEarned : 0;
		var rpgLevel = rpgInput && isFiniteNum(rpgInput.level) ? rpgInput.level : (1 + Math.floor(rpgXp / 100));
		var rpgObjTotal = 0;
		for (var ri = 0; ri < template.cues.length; ri++) {
			var rc = template.cues[ri];
			if (rc && Array.isArray(rc.objectives)) rpgObjTotal += rc.objectives.length;
			else rpgObjTotal += 1;
		}
		if (rpgInput && isFiniteNum(rpgInput.objectivesTotal) && rpgInput.objectivesTotal > 0) {
			rpgObjTotal = rpgInput.objectivesTotal;
		}
		var rpgObjDone = rpgInput && isFiniteNum(rpgInput.objectivesCompleted) ? rpgInput.objectivesCompleted : 0;

		return {
			schema: SCHEMA_VERSION,
			templateId: template.id,
			templateName: template.name,
			mode: s.mode || "rehearsal",
			generatedAt: new Date().toISOString(),
			totalDurationSec: getTotalDurationSec(template),
			elapsedSec: round1(s.elapsedSec || 0),
			cueCount: template.cues.length,
			visitedCount: visitedCount,
			overallScore: overallScore,
			overallGrade: visitedCount > 0 ? scoreToGradeLocal(overallScore) : "N/A",
			avgCueScore: avgCueScore,
			scorecardOverall: scorecard && isFiniteNum(scorecard.overall) ? scorecard.overall : null,
			scorecardGrade: scorecard && scorecard.grade ? scorecard.grade : null,
			telemetryRunId: (telemetryRun && telemetryRun.id) || s.telemetryRunId || null,
			totalFeedbackEvents: totalFeedback,
			totalClipCount: totalClips,
			soundcheckSummary: soundcheckSummary,
			scenariosSummary: {
				totalTriggered: scenTotal,
				activeCount: scenActive.length,
				resolvedCount: scenResolved.length,
				scoreBonus: scenBonus,
				active: scenActive,
				resolved: scenResolved
			},
			rpgSummary: {
				xpEarned: rpgXp,
				level: rpgLevel,
				objectivesCompleted: rpgObjDone,
				objectivesTotal: rpgObjTotal
			},
			cueGrades: cueGrades,
			summaryTips: summaryTips
		};
	}

	// ---------------- Export Formatters ----------------
	function exportJson(templateOrId, report) {
		var template = typeof templateOrId === "string" ? getTemplate(templateOrId) : templateOrId;
		if (!template) throw new Error("Template required for JSON export");
		return JSON.stringify({
			schema: SCHEMA_VERSION,
			exportedAt: new Date().toISOString(),
			template: template,
			report: report || null
		}, null, 2);
	}

	function exportCsv(templateOrId, report) {
		var template = typeof templateOrId === "string" ? getTemplate(templateOrId) : templateOrId;
		if (!template) throw new Error("Template required for CSV export");
		var gradeById = {};
		if (report && Array.isArray(report.cueGrades)) {
			for (var g = 0; g < report.cueGrades.length; g++) {
				gradeById[report.cueGrades[g].cueId] = report.cueGrades[g];
			}
		}
		var header = [
			"Cue #", "ID", "Time", "Offset (s)", "Duration (s)", "Title",
			"Description", "Actions", "Checklist", "Coach Tips", "Score", "Grade"
		];
		var lines = [header.map(escapeCsvCell).join(",")];
		for (var i = 0; i < template.cues.length; i++) {
			var c = template.cues[i];
			var gr = gradeById[c.id];
			lines.push([
				i + 1,
				c.id,
				formatTime(c.t),
				c.t,
				c.duration,
				c.title,
				c.description || "",
				Array.isArray(c.actions) ? c.actions.length : 0,
				Array.isArray(c.checklist) ? c.checklist.join(" | ") : "",
				Array.isArray(c.coachTips) ? c.coachTips.join(" | ") : "",
				gr && !gr.skipped ? gr.score : "",
				gr ? gr.grade : ""
			].map(escapeCsvCell).join(","));
		}
		return lines.join("\n") + "\n";
	}

	function exportHtml(templateOrId, report) {
		var template = typeof templateOrId === "string" ? getTemplate(templateOrId) : templateOrId;
		if (!template) throw new Error("Template required for HTML export");
		var gradeById = {};
		if (report && Array.isArray(report.cueGrades)) {
			for (var g = 0; g < report.cueGrades.length; g++) {
				gradeById[report.cueGrades[g].cueId] = report.cueGrades[g];
			}
		}

		var inputRows = template.inputs.map(function (inp) {
			var meta = resolveMicMeta(inp.micId);
			var srcMeta = resolveSource(inp.sourceId);
			var sends = inp.sends ? Object.keys(inp.sends).map(function (bk) {
				var sc = inp.sends[bk];
				return bk + ":" + sc.db + "dB(" + (sc.pre ? "PRE" : "POST") + ")";
			}).join(", ") : "—";
			return "<tr>" +
				"<td>" + (inp.ch + 1) + "</td>" +
				"<td><strong>" + escapeHtml(inp.name) + "</strong></td>" +
				"<td>" + escapeHtml(inp.cat) + "</td>" +
				"<td>" + escapeHtml(meta.resolvedId + (meta.usedFallback ? " (fallback for " + meta.requestedId + ")" : "")) + "</td>" +
				"<td>" + escapeHtml(srcMeta && srcMeta.source && srcMeta.source.name ? srcMeta.source.name : inp.sourceId) + "</td>" +
				"<td>" + (isFiniteNum(inp.gain) ? inp.gain + " dB" : "—") + (inp.phantom ? " +48V" : "") + (inp.hpf ? " HPF " + inp.hpfHz + "Hz" : "") + "</td>" +
				"<td>" + escapeHtml(sends) + "</td>" +
				"</tr>";
		}).join("\n");

		var cueRows = template.cues.map(function (c, idx) {
			var gr = gradeById[c.id];
			var cl = Array.isArray(c.checklist) ? c.checklist.map(function (x) { return "<li>&#9744; " + escapeHtml(x) + "</li>"; }).join("") : "";
			return "<tr>" +
				"<td>" + (idx + 1) + "</td>" +
				"<td>" + escapeHtml(formatTime(c.t)) + "</td>" +
				"<td>" + c.duration + "s</td>" +
				"<td><strong>" + escapeHtml(c.title) + "</strong><br><small>" + escapeHtml(c.description || "") + "</small></td>" +
				"<td><ul>" + cl + "</ul></td>" +
				"<td>" + (gr ? (gr.skipped ? "Skipped" : gr.score + " (" + escapeHtml(gr.grade) + ")") : "—") + "</td>" +
				"</tr>";
		}).join("\n");

		var reportSection = report ? (
			"<section class=\"box\"><h2>Show Report</h2>" +
			"<p><strong>Overall:</strong> " + report.overallScore + "/100 (" + escapeHtml(report.overallGrade) + ")" +
			" &middot; <strong>Cues Visited:</strong> " + report.visitedCount + "/" + report.cueCount +
			" &middot; <strong>Feedback Events:</strong> " + report.totalFeedbackEvents +
			" &middot; <strong>Clips:</strong> " + report.totalClipCount + "</p></section>"
		) : "";

		return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
			"<title>" + escapeHtml(template.name) + " — Run of Show</title>" +
			"<style>" +
			"body{font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#111;margin:24px;line-height:1.4}" +
			"h1{margin:0 0 4px}h2{margin:20px 0 8px;border-bottom:2px solid #222;padding-bottom:4px}" +
			".meta{color:#444;font-size:13px;margin-bottom:16px}" +
			".box{background:#f5f7fa;border:1px solid #cbd5e1;border-radius:6px;padding:12px;margin:12px 0}" +
			"table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}" +
			"th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}" +
			"th{background:#e2e8f0;font-weight:700}ul{margin:0;padding-left:16px}" +
			"@media print{body{margin:10px}.box{break-inside:avoid}}" +
			"</style></head><body>" +
			"<h1>" + escapeHtml(template.name) + "</h1>" +
			"<div class=\"meta\">Room: " + escapeHtml(template.roomPreset) + " (" + template.audiencePct + "% crowd) &middot; " +
			"Inputs: " + template.inputs.length + " &middot; Outputs: " + template.outputs.length + " &middot; " +
			"Duration: " + escapeHtml(formatTime(getTotalDurationSec(template))) + "</div>" +
			reportSection +
			"<h2>Input Patch Sheet</h2><table><thead><tr><th>Ch</th><th>Name</th><th>Cat</th><th>Mic</th><th>Source</th><th>Preamp / HPF</th><th>Bus Sends</th></tr></thead><tbody>" +
			inputRows + "</tbody></table>" +
			"<h2>Run of Show</h2><table><thead><tr><th>#</th><th>Time</th><th>Dur</th><th>Cue</th><th>Checklist</th><th>Grade</th></tr></thead><tbody>" +
			cueRows + "</tbody></table></body></html>";
	}

	function downloadExport(format, templateOrId, report) {
		var fmt = String(format || "json").toLowerCase();
		var template = typeof templateOrId === "string" ? getTemplate(templateOrId) : templateOrId;
		if (!template) return { ok: false, error: "Template not found" };
		var content = fmt === "csv" ? exportCsv(template, report) : (fmt === "html" ? exportHtml(template, report) : exportJson(template, report));
		var mime = fmt === "csv" ? "text/csv;charset=utf-8" : (fmt === "html" ? "text/html;charset=utf-8" : "application/json;charset=utf-8");
		var filename = template.id + "_run_of_show." + fmt;
		var downloaded = false;
		if (typeof document !== "undefined" && typeof Blob !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
			try {
				var blob = new Blob([content], { type: mime });
				var url = URL.createObjectURL(blob);
				var a = document.createElement("a");
				a.href = url;
				a.download = filename;
				a.rel = "noopener";
				document.body.appendChild(a);
				a.click();
				a.remove();
				setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 10000);
				downloaded = true;
			} catch (e) {}
		}
		return { ok: true, format: fmt, filename: filename, mime: mime, downloaded: downloaded, content: content };
	}

	// ---------------- Engineer Problem-Solving Scenarios ----------------
	function pickScenarioChannel(tpl, predicate, fallbackCh) {
		var inputs = (tpl && Array.isArray(tpl.inputs)) ? tpl.inputs : [];
		for (var i = 0; i < inputs.length; i++) {
			if (inputs[i] && predicate(inputs[i])) return inputs[i].ch;
		}
		if (inputs.length > 0) return inputs[0].ch;
		return typeof fallbackCh === "number" ? fallbackCh : 0;
	}

	var SCENARIOS = {
		feedback_wedge_ring: {
			id: "feedback_wedge_ring",
			title: "M1 Wedge Feedback Ring (2.5 kHz)",
			description: "M1 stage wedge is ringing at 2.5 kHz on a live vocal/lav mic. Pull down the M1 send or notch 2.5 kHz on PEQ until GBF >= 3 dB and ring clears.",
			category: "feedback",
			points: 10,
			trigger: function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = (typeof o.ch === "number") ? o.ch : pickScenarioChannel(tpl, function (inp) {
					return inp.cat === "vox";
				}, 0);
				applyControlSafe(ctx, { control: "mute", ch: ch, mute: false });
				applyControlSafe(ctx, { control: "mix_assign", ch: ch, bus: "M1", value: true });
				applyControlSafe(ctx, { control: "mix_pre_post", ch: ch, bus: "M1", pre: true });
				applyControlSafe(ctx, { control: "send", ch: ch, bus: "M1", db: 2 });
				applyControlSafe(ctx, { control: "peq_in", ch: ch, enabled: true });
				applyControlSafe(ctx, { control: "peq_freq", ch: ch, band: 2, freq: 2500 });
				applyControlSafe(ctx, { control: "peq_gain", ch: ch, band: 2, gain: 8 });
				applyControlSafe(ctx, { control: "peq_q", ch: ch, band: 2, q: 4.0 });
				return { ch: ch, bus: "M1", targetHz: 2500 };
			},
			check: function (ctx, tpl, entry) {
				var ch = entry && typeof entry.ch === "number" ? entry.ch : 0;
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				var metrics = ctx && ctx.metrics ? ctx.metrics : null;
				if (metrics && metrics.ringAlert === true) {
					return { resolved: false, detail: "Feedback ringAlert still active" };
				}
				if (metrics && isFiniteNum(metrics.gbfDb) && metrics.gbfDb < 3) {
					return { resolved: false, detail: "GBF margin " + round1(metrics.gbfDb) + " dB (< 3 dB)" };
				}
				if (!strip) return { resolved: Boolean(metrics && !metrics.ringAlert), detail: "Ring cleared" };
				var m1Send = (strip.sends && isFiniteNum(strip.sends.M1)) ? strip.sends.M1 : -60;
				var m1Assigned = !(strip.mixAssigns && strip.mixAssigns.M1 === false);
				var band2 = (Array.isArray(strip.peqBands) && strip.peqBands[2]) ? strip.peqBands[2] : null;
				var peqNotched = !strip.peqEnabled || (band2 && band2.gain <= 0);
				var sendCut = !m1Assigned || m1Send <= -4;
				var muted = strip.mute === true;
				var fixed = muted || sendCut || peqNotched;
				return {
					resolved: fixed,
					detail: fixed ? "Wedge ring tamed (GBF >= 3 dB)" : "M1 send hot / 2.5 kHz boost still active"
				};
			}
		},
		gain_staging_clip: {
			id: "gain_staging_clip",
			title: "Hot Preamp Clipping",
			description: "Preamp gain is overloaded (>= 48 dB) causing input clipping. Trim preamp gain to <= 36 dB.",
			category: "gainStaging",
			points: 10,
			trigger: function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = (typeof o.ch === "number") ? o.ch : pickScenarioChannel(tpl, function (inp) {
					return inp.cat === "vox" || inp.cat === "drums";
				}, 0);
				applyControlSafe(ctx, { control: "preamp_gain", ch: ch, gainDb: 52 });
				return { ch: ch };
			},
			check: function (ctx, tpl, entry) {
				var ch = entry && typeof entry.ch === "number" ? entry.ch : 0;
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = isFiniteNum(strip.gain) && strip.gain <= 36;
				return {
					resolved: ok,
					detail: ok ? ("Preamp trimmed to " + round1(strip.gain) + " dB") : ("Preamp still hot at " + round1(strip.gain) + " dB")
				};
			}
		},
		lav_chest_mud: {
			id: "lav_chest_mud",
			title: "Lav Chest Mud (200 Hz / HPF Off)",
			description: "Shure lavalier has HPF bypassed and +6 dB mud at 200 Hz. Engage HPF (>= 90 Hz) or cut 200 Hz low-mid.",
			category: "eqHygiene",
			points: 10,
			trigger: function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = (typeof o.ch === "number") ? o.ch : pickScenarioChannel(tpl, function (inp) {
					return String(inp.micId || "").indexOf("shure_") === 0 || inp.cat === "vox";
				}, 0);
				applyControlSafe(ctx, { control: "hpf_in", ch: ch, value: false });
				applyControlSafe(ctx, { control: "peq_in", ch: ch, enabled: true });
				applyControlSafe(ctx, { control: "peq_freq", ch: ch, band: 1, freq: 200 });
				applyControlSafe(ctx, { control: "peq_gain", ch: ch, band: 1, gain: 6 });
				applyControlSafe(ctx, { control: "peq_q", ch: ch, band: 1, q: 1.8 });
				return { ch: ch };
			},
			check: function (ctx, tpl, entry) {
				var ch = entry && typeof entry.ch === "number" ? entry.ch : 0;
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var hpfOk = Boolean(strip.hpf) && (!isFiniteNum(strip.hpfHz) || strip.hpfHz >= 90);
				var lowMidCut = Boolean(strip.peqEnabled) && Array.isArray(strip.peqBands) && strip.peqBands.some(function (b) {
					return b && isFiniteNum(b.freq) && b.freq >= 120 && b.freq <= 320 && isFiniteNum(b.gain) && b.gain <= 0;
				});
				var ok = hpfOk || lowMidCut;
				return {
					resolved: ok,
					detail: ok ? (hpfOk ? ("HPF engaged @ " + strip.hpfHz + " Hz") : "200 Hz low-mid cut applied") : "HPF off and 200 Hz mud still boosted"
				};
			}
		},
		delay_tower_echo: {
			id: "delay_tower_echo",
			title: "Delay Tower Echo (MTX1 Misaligned)",
			description: "MTX1 delay tower time dropped to 0 ms causing slap-back echo. Align MTX1 delay within +/-8 ms of ideal acoustic delay.",
			category: "timing",
			points: 10,
			trigger: function (ctx, tpl, opts) {
				var o = opts || {};
				var idealDelayMs = isFiniteNum(o.idealDelayMs) && o.idealDelayMs > 15 ? o.idealDelayMs : null;
				if (idealDelayMs === null) {
					try {
						var rig = inspectRigAndSources(ctx);
						if (rig && rig.speakers && Array.isArray(rig.speakers.delayAndFills) && rig.speakers.delayAndFills.length > 0) {
							var cand = rig.speakers.delayAndFills[0].idealDelayMs;
							if (isFiniteNum(cand) && cand > 15) idealDelayMs = cand;
						}
					} catch (e) {}
				}
				if (idealDelayMs === null && tpl && Array.isArray(tpl.outputs)) {
					for (var i = 0; i < tpl.outputs.length; i++) {
						if (tpl.outputs[i] && tpl.outputs[i].bus === "MTX1" && isFiniteNum(tpl.outputs[i].delayMs) && tpl.outputs[i].delayMs > 15) {
							idealDelayMs = tpl.outputs[i].delayMs;
							break;
						}
					}
				}
				if (idealDelayMs === null) idealDelayMs = 42;
				applyControlSafe(ctx, { control: "delay_in", bus: "MTX1", enabled: false });
				applyControlSafe(ctx, { control: "delay_time", bus: "MTX1", delayMs: 0 });
				return { bus: "MTX1", idealDelayMs: round1(idealDelayMs) };
			},
			check: function (ctx, tpl, entry) {
				var ideal = entry && isFiniteNum(entry.idealDelayMs) ? entry.idealDelayMs : 42;
				var bm = (ctx && ctx.snapshot && ctx.snapshot.busMasters) ? ctx.snapshot.busMasters.MTX1 : null;
				if (!bm) return { resolved: false, detail: "MTX1 bus master missing" };
				var curDelay = isFiniteNum(bm.delayMs) ? bm.delayMs : 0;
				var diff = Math.abs(curDelay - ideal);
				var ok = diff <= 8 && bm.delayEnabled !== false;
				return {
					resolved: ok,
					detail: ok ? ("MTX1 aligned to " + round1(curDelay) + " ms (ideal " + round1(ideal) + " ms)") : ("MTX1 at " + round1(curDelay) + " ms (ideal " + round1(ideal) + " ms)")
				};
			}
		},
		hot_mic_backstage: {
			id: "hot_mic_backstage",
			title: "Hot Mic Left Open Backstage",
			description: "An unused stage/backstage mic was left unmuted during doors/walkout. Mute the channel or pull fader <= -55 dB.",
			category: "routing",
			points: 10,
			trigger: function (ctx, tpl, opts) {
				var o = opts || {};
				var ch = (typeof o.ch === "number") ? o.ch : pickScenarioChannel(tpl, function (inp) {
					return inp.cat === "vox" && inp.ch > 0;
				}, 1);
				applyControlSafe(ctx, { control: "mute", ch: ch, mute: false });
				applyControlSafe(ctx, { control: "fader", ch: ch, db: -4 });
				return { ch: ch };
			},
			check: function (ctx, tpl, entry) {
				var ch = entry && typeof entry.ch === "number" ? entry.ch : 1;
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ch] : null;
				if (!strip) return { resolved: false, detail: "No strip state" };
				var ok = strip.mute === true || (isFiniteNum(strip.fader) && strip.fader <= -55);
				return {
					resolved: ok,
					detail: ok ? ("Ch " + (ch + 1) + " safely muted/down") : ("Ch " + (ch + 1) + " still live at " + round1(strip.fader) + " dB")
				};
			}
		}
	};

	// ---------------- Run of Show Runner State Machine ----------------
	function createRunner(opts) {
		var o = opts || {};
		var getCtx = typeof o.getCtx === "function" ? o.getCtx : function () { return getCtxSafe(o.ctx); };
		var nowFn = typeof o.now === "function" ? o.now : function () { return Date.now(); };
		var setIntervalFn = typeof o.setInterval === "function" ? o.setInterval : function (fn, ms) { return setInterval(fn, ms); };
		var clearIntervalFn = typeof o.clearInterval === "function" ? o.clearInterval : function (id) { return clearInterval(id); };
		var setTimeoutFn = typeof o.setTimeout === "function"
			? o.setTimeout
			: (typeof setTimeout === "function" ? function (fn, ms) { return setTimeout(fn, ms); } : null);
		var clearTimeoutFn = typeof o.clearTimeout === "function"
			? o.clearTimeout
			: (typeof clearTimeout === "function" ? function (id) { return clearTimeout(id); } : null);
		var storage = o.storage || null;
		var tel = o.telemetry !== undefined ? o.telemetry : (ns.telemetry || null);
		var scoreMod = o.score !== undefined ? o.score : (ns.score || null);
		var bus = o.bus !== undefined ? o.bus : (ns.bus || null);
		var autoRecord = o.autoRecord !== false;
		var tickMs = isFiniteNum(o.tickMs) && o.tickMs > 0 ? o.tickMs : DEFAULT_TICK_MS;

		var persisted = readPersistedState(storage) || {};
		if (persisted.customTemplate && persisted.customTemplate.id === CUSTOM_RIG_TEMPLATE_ID) {
			registerCustomTemplate(persisted.customTemplate);
		}
		var initialTplId = (o.templateId && getTemplate(o.templateId))
			? o.templateId
			: ((persisted.lastTemplateId && getTemplate(persisted.lastTemplateId)) ? persisted.lastTemplateId : TEMPLATE_ORDER[0]);
		var initialTpl = getTemplate(initialTplId);

		function buildSoundcheckChannels(tpl) {
			var channels = {};
			if (!tpl || !Array.isArray(tpl.inputs)) return channels;
			for (var i = 0; i < tpl.inputs.length; i++) {
				var inp = tpl.inputs[i];
				if (!inp || !isCheckableMicEntry(inp)) continue;
				channels[inp.ch] = {
					ch: inp.ch,
					name: inp.name || ("Ch " + (inp.ch + 1)),
					micId: resolveMicId(inp.micId || "sm58"),
					cat: inp.cat || "inst",
					isMic: true,
					read: false,
					late: false,
					gainOk: true,
					hpfOk: inp.cat !== "vox" || inp.hpf !== false,
					gbfOk: true,
					signalDb: -60,
					readAtSec: null
				};
			}
			return channels;
		}

		function findSoundcheckCue(tpl) {
			if (!tpl || !Array.isArray(tpl.cues)) return null;
			for (var i = 0; i < tpl.cues.length; i++) {
				if (tpl.cues[i] && tpl.cues[i].phase === "soundcheck") return tpl.cues[i];
			}
			return null;
		}

		function createSoundcheckState(tpl) {
			var scCue = findSoundcheckCue(tpl);
			var limitSec = scCue ? (isFiniteNum(scCue.timeLimitSec) ? scCue.timeLimitSec : (isFiniteNum(scCue.duration) ? scCue.duration : 60)) : 0;
			var channels = buildSoundcheckChannels(tpl);
			var totalMics = Object.keys(channels).length;
			return {
				active: false,
				limitSec: limitSec,
				remainingSec: limitSec,
				expired: false,
				totalMics: totalMics,
				readMics: 0,
				lateMics: 0,
				allRead: false,
				activeTestCh: null,
				channels: channels
			};
		}

		function computePhase(status, curCue) {
			if (status === "idle") return "idle";
			if (status === "completed") return "completed";
			if (curCue && VALID_PHASE_SET[curCue.phase]) return curCue.phase;
			return "show";
		}

		var RPG_PHASE_LABELS = {
			idle: "PROLOGUE: STANDBY",
			placement: "PHASE 0: SPEAKER & MIC PLACEMENT",
			soundcheck: "PHASE 1: SOUND CHECK",
			doors: "PHASE 2: DOORS OPEN",
			show: "PHASE 3: LIVE SHOW",
			outro: "PHASE 4: OUTRO",
			completed: "EPILOGUE"
		};

		function phaseToRpgLabel(ph) {
			return RPG_PHASE_LABELS[ph] || "PHASE 3: LIVE SHOW";
		}

		function countTemplateObjectives(tpl) {
			if (!tpl || !Array.isArray(tpl.cues)) return 0;
			var total = 0;
			for (var i = 0; i < tpl.cues.length; i++) {
				var c = tpl.cues[i];
				if (c && Array.isArray(c.objectives) && c.objectives.length > 0) total += c.objectives.length;
				else total += 1;
			}
			return total;
		}

		function getCueObjectivesList(cue) {
			if (!cue) return [];
			if (Array.isArray(cue.objectives) && cue.objectives.length > 0) return cue.objectives;
			return [
				{ id: (cue.id || "cue") + "_clean", text: "Run '" + (cue.title || "Cue") + "' with healthy GBF & zero clipping", xp: 30, rule: "gbf_healthy" }
			];
		}

		function createIdlePhaseCountdown(totalSec) {
			return {
				active: false,
				secondsLeft: 0,
				totalSec: clamp(Math.round(Number(totalSec) || 3), 1, 10),
				targetCueIdx: null,
				fromPhase: null,
				toPhase: null,
				toPhaseLabel: "",
				prepSummary: "",
				prepSteps: [],
				narratorPrep: "",
				isGo: false
			};
		}

		function createRpgState(tpl) {
			var firstPrep = (tpl && Array.isArray(tpl.cues) && tpl.cues[0]) ? buildCueManualInstructions(tpl.cues[0], tpl) : { summary: "", steps: [] };
			return {
				chapter: 0,
				phase: "idle",
				phaseLabel: phaseToRpgLabel("idle"),
				narratorLine: "Standby in the FOH booth. Press GO to begin " + (tpl ? tpl.name : "the show") + ". Faders remain under your manual control.",
				narratorHistory: [],
				objectives: [],
				toastQueue: [],
				xpEarned: 0,
				level: 1,
				statusText: "Standby \u2014 Press GO to start",
				completedKeys: {},
				objectivesCompleted: 0,
				objectivesTotal: countTemplateObjectives(tpl),
				lastPhase: "idle",
				nextPrepSummary: firstPrep.summary,
				nextPrepSteps: firstPrep.steps
			};
		}

		var _rpgSeq = 0;

		function getPttChannels(tpl, ctx) {
			var out = [];
			if (!tpl || !Array.isArray(tpl.inputs)) return out;
			var strips = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips : null;
			for (var i = 0; i < tpl.inputs.length; i++) {
				var inp = tpl.inputs[i];
				if (!inp) continue;
				var meta = resolveMicMeta(inp.micId || "");
				var isPtt = Boolean(
					inp.pushToTalk === true ||
					inp.micId === "shure_mx412d" ||
					inp.micId === "shure_mx418d" ||
					(meta && meta.mic && meta.mic.pushToTalk === true)
				);
				if (!isPtt) continue;
				var strip = strips ? strips[inp.ch] : null;
				var keyed = strip ? (strip.mute === false) : (inp.mute === false);
				out.push({
					ch: inp.ch,
					name: inp.name || ("Ch " + (inp.ch + 1)),
					micId: inp.micId || "shure_mx412d",
					keyed: keyed
				});
			}
			return out;
		}

		function createPlacementState(tpl, ctx) {
			var fohId = null;
			var scene = (ctx && ctx.acousticScene && typeof ctx.acousticScene === "object") ? ctx.acousticScene : null;
			if (scene && Array.isArray(scene.speakers)) {
				for (var si = 0; si < scene.speakers.length; si++) {
					var sp = scene.speakers[si];
					if (sp && sp.bus === "LR" && !/^sub/i.test(String(sp.id || "")) && sp.speakerId) {
						fohId = sp.speakerId;
						break;
					}
				}
			}
			if (!fohId) {
				var isMusic = Boolean(tpl && tpl.category === "music");
				fohId = isMusic ? resolveSpeakerId("jbl_vtx_a8", "line_array_2x10") : resolveSpeakerId("qsc_k12_2", "point_12_2way");
			}
			return {
				fohPlaced: false,
				wedgesPlaced: false,
				micsPlaced: false,
				fohSpeakerId: fohId,
				lastUpdatedAt: 0
			};
		}

		var persistedAmb = (persisted.ambience && typeof persisted.ambience === "object") ? persisted.ambience : {};
		var persistedCountdown = (persisted.countdownConfig && typeof persisted.countdownConfig === "object") ? persisted.countdownConfig : {};
		var initCountdownConfig = {
			enabled: (typeof o.phaseCountdownEnabled === "boolean")
				? o.phaseCountdownEnabled
				: (typeof persistedCountdown.enabled === "boolean" ? persistedCountdown.enabled : (typeof window !== "undefined")),
			seconds: clamp(Math.round(Number(o.phaseCountdownSec !== undefined ? o.phaseCountdownSec : persistedCountdown.seconds) || 3), 1, 10),
			audioEnabled: o.phaseCountdownAudio !== undefined
				? (o.phaseCountdownAudio !== false)
				: (persistedCountdown.audioEnabled !== undefined ? persistedCountdown.audioEnabled !== false : true),
			voiceEnabled: o.phaseCountdownVoice !== undefined
				? Boolean(o.phaseCountdownVoice)
				: Boolean(persistedCountdown.voiceEnabled)
		};
		var state = {
			templateId: initialTplId,
			template: initialTpl,
			status: "idle", // idle | running | paused | completed
			mode: (o.mode === "practice" || persisted.mode === "practice") ? "practice" : "rehearsal",
			manualMixMode: (o.manualMixMode !== undefined)
				? Boolean(o.manualMixMode)
				: (typeof persisted.manualMixMode === "boolean" ? persisted.manualMixMode : true),
			countdownConfig: initCountdownConfig,
			phaseCountdown: createIdlePhaseCountdown(initCountdownConfig.seconds),
			currentIndex: -1,
			elapsedSec: 0,
			cueElapsedSec: 0,
			checked: (persisted.checked && typeof persisted.checked === "object") ? deepClone(persisted.checked) : {},
			cueObservations: {},
			markers: [],
			telemetryRunId: null,
			lastTelemetryRun: null,
			report: persisted.lastReport && persisted.lastReport.templateId === initialTplId ? deepClone(persisted.lastReport) : null,
			startedAt: null,
			endedAt: null,
			lastPatchResult: null,
			soundcheck: createSoundcheckState(initialTpl),
			placement: createPlacementState(initialTpl, getCtx()),
			rigInspection: inspectRigAndSources(getCtx()),
			scenarios: { active: [], resolved: [], scoreBonus: 0 },
			rpg: createRpgState(initialTpl),
			ambience: {
				enabled: false,
				profile: "hvac_empty",
				levelDb: normalizeAmbienceLevel(persistedAmb.levelDb, DEFAULT_AMBIENCE_LEVEL_DB),
				auto: persistedAmb.auto !== false
			},
			preserveRigSession: Boolean(initialTpl && initialTpl.preserveRig)
		};

		var timerId = null;
		var countdownIntervalId = null;
		var goClearTimerId = null;
		var lastTickMs = null;
		var listeners = [];
		var busUnsubs = [];
		var _inReadMic = false;

		function recountSoundcheck() {
			var sc = state.soundcheck;
			var keys = Object.keys(sc.channels || {});
			var total = 0;
			var read = 0;
			var late = 0;
			for (var i = 0; i < keys.length; i++) {
				var entry = sc.channels[keys[i]];
				if (!entry || !entry.isMic) continue;
				total++;
				if (entry.read) read++;
				else if (entry.late) late++;
			}
			sc.totalMics = total;
			sc.readMics = read;
			sc.lateMics = late;
			sc.allRead = total > 0 && read === total;
		}

		function snapshotSoundcheck() {
			recountSoundcheck();
			return {
				active: Boolean(state.soundcheck.active),
				limitSec: state.soundcheck.limitSec,
				remainingSec: round1(Math.max(0, state.soundcheck.remainingSec)),
				expired: Boolean(state.soundcheck.expired),
				totalMics: state.soundcheck.totalMics,
				readMics: state.soundcheck.readMics,
				lateMics: state.soundcheck.lateMics,
				allRead: Boolean(state.soundcheck.allRead),
				activeTestCh: state.soundcheck.activeTestCh,
				channels: deepClone(state.soundcheck.channels || {})
			};
		}

		function snapshotRpg() {
			var r = state.rpg || createRpgState(state.template);
			var ctx = getCtx();
			return {
				chapter: r.chapter,
				phase: r.phase,
				phaseLabel: r.phaseLabel,
				narratorLine: r.narratorLine,
				narratorHistory: deepClone(r.narratorHistory || []),
				objectives: deepClone(r.objectives || []),
				toastQueue: deepClone(r.toastQueue || []),
				xpEarned: r.xpEarned,
				level: r.level,
				statusText: r.statusText,
				objectivesCompleted: r.objectivesCompleted,
				objectivesTotal: r.objectivesTotal,
				pttChannels: getPttChannels(state.template, ctx),
				nextPrepSummary: String(r.nextPrepSummary || ""),
				nextPrepSteps: deepClone(r.nextPrepSteps || [])
			};
		}

		function emitRpg() {
			if (bus && typeof bus.emit === "function") {
				bus.emit("show:rpg", snapshotRpg());
			}
		}

		function pushNarrator(speaker, text, kind, phaseOverride) {
			if (!text) return;
			var r = state.rpg;
			var ph = phaseOverride || r.phase || "idle";
			r.narratorLine = String(text);
			r.narratorHistory.push({
				id: "nar_" + (++_rpgSeq),
				t: round1(state.elapsedSec),
				phase: ph,
				speaker: speaker || "Narrator",
				text: String(text),
				kind: kind || "cue"
			});
			if (r.narratorHistory.length > 80) {
				r.narratorHistory = r.narratorHistory.slice(r.narratorHistory.length - 80);
			}
		}

		function pushToast(kind, title, text, xp) {
			var r = state.rpg;
			r.toastQueue.push({
				id: "toast_" + (++_rpgSeq),
				kind: kind || "phase",
				title: String(title || "Show Update"),
				text: String(text || ""),
				xp: isFiniteNum(xp) ? xp : 0,
				createdAt: nowFn()
			});
			if (r.toastQueue.length > 12) {
				r.toastQueue = r.toastQueue.slice(r.toastQueue.length - 12);
			}
		}

		function findWalkinCh(tpl) {
			if (!tpl || !Array.isArray(tpl.inputs)) return null;
			for (var i = 0; i < tpl.inputs.length; i++) {
				var inp = tpl.inputs[i];
				if (!inp) continue;
				var nm = String(inp.name || "").toLowerCase();
				if (nm.indexOf("walkin") >= 0 || nm.indexOf("breakmus") >= 0 || nm.indexOf("walk-in") >= 0) return inp.ch;
			}
			return null;
		}

		function evaluateObjectiveRule(obj, ctx, curCue) {
			if (!obj) return false;
			if (typeof obj.check === "function") {
				try { return Boolean(obj.check(ctx, state)); } catch (e) { return false; }
			}
			var rule = obj.rule;
			var strips = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips : null;
			var tplInputs = (state.template && Array.isArray(state.template.inputs)) ? state.template.inputs : [];

			if (rule && typeof rule === "object") {
				if (rule.type === "ch_unmuted" && typeof rule.ch === "number") {
					var su = strips ? strips[rule.ch] : null;
					return Boolean(su && su.mute === false && (!isFiniteNum(su.fader) || su.fader > -45));
				}
				if (rule.type === "ch_muted" && typeof rule.ch === "number") {
					var sm = strips ? strips[rule.ch] : null;
					return Boolean(sm && sm.mute === true);
				}
				return false;
			}

			if (rule === "soundcheck_all_read") {
				return Boolean(state.soundcheck && state.soundcheck.allRead && !state.soundcheck.expired);
			}
			if (rule === "hpf_speech_engaged") {
				if (!strips) return false;
				var foundVox = false;
				for (var hi = 0; hi < tplInputs.length; hi++) {
					var hiInp = tplInputs[hi];
					if (!hiInp || hiInp.cat !== "vox") continue;
					foundVox = true;
					var hs = strips[hiInp.ch];
					if (!hs || hs.hpf === false) return false;
				}
				return foundVox;
			}
			if (rule === "gbf_healthy") {
				if (ctx && ctx.metrics && ctx.metrics.ringAlert) return false;
				if (ctx && ctx.metrics && isFiniteNum(ctx.metrics.gbfDb) && ctx.metrics.gbfDb < 3) return false;
				return true;
			}
			if (rule === "walkin_clean") {
				if (!strips) return false;
				var wCh = findWalkinCh(state.template);
				if (wCh === null) return true;
				var ws = strips[wCh];
				return Boolean(ws && ws.mute === false && (!isFiniteNum(ws.fader) || ws.fader > -30));
			}
			if (rule === "walkin_dipped") {
				if (!strips) return false;
				var wdCh = findWalkinCh(state.template);
				if (wdCh === null) return true;
				var wds = strips[wdCh];
				return Boolean(wds && (wds.mute === true || (isFiniteNum(wds.fader) && wds.fader <= -18)));
			}
			if (rule === "stage_mics_muted" || rule === "hot_mics_muted") {
				if (!strips) return false;
				var anyVox = false;
				for (var vi = 0; vi < tplInputs.length; vi++) {
					var vInp = tplInputs[vi];
					if (!vInp || vInp.cat !== "vox") continue;
					anyVox = true;
					var vs = strips[vInp.ch];
					if (!vs || vs.mute !== true) return false;
				}
				return anyVox;
			}
			if (rule === "panel_nom_managed") {
				if (ctx && ctx.metrics && ctx.metrics.ringAlert) return false;
				if (ctx && ctx.metrics && isFiniteNum(ctx.metrics.gbfDb) && ctx.metrics.gbfDb < 3) return false;
				if (curCue && curCue.targets && Array.isArray(curCue.targets.unmuted) && strips) {
					for (var pi = 0; pi < curCue.targets.unmuted.length; pi++) {
						var ps = strips[curCue.targets.unmuted[pi]];
						if (!ps || ps.mute !== false) return false;
					}
				}
				return true;
			}
			if (rule === "scenarios_resolved") {
				var activeLen = (state.scenarios && Array.isArray(state.scenarios.active)) ? state.scenarios.active.length : 0;
				if (activeLen > 0) return false;
				if (curCue && curCue.scenarioId) {
					var resList = (state.scenarios && Array.isArray(state.scenarios.resolved)) ? state.scenarios.resolved : [];
					return resList.some(function (x) { return x && x.id === curCue.scenarioId; });
				}
				return true;
			}
			if (rule === "placement_foh_ready") {
				return Boolean(state.placement && state.placement.fohPlaced);
			}
			if (rule === "placement_wedges_ready") {
				return Boolean(state.placement && state.placement.wedgesPlaced);
			}
			if (rule === "placement_mics_ready") {
				return Boolean(state.placement && state.placement.micsPlaced);
			}
			if (rule === "no_clipping") {
				var obs = curCue ? state.cueObservations[curCue.id] : null;
				return !obs || (obs.clipCount || 0) === 0;
			}
			return false;
		}

		function updateRpgStatusText() {
			var r = state.rpg;
			if (state.status === "idle") {
				r.statusText = "Standby — Press GO to start";
				return;
			}
			if (state.status === "completed") {
				r.statusText = "Epilogue · " + r.objectivesCompleted + "/" + r.objectivesTotal + " quests · " + r.xpEarned + " XP (Lv " + r.level + ")";
				return;
			}
			var doneNow = 0;
			for (var i = 0; i < r.objectives.length; i++) {
				if (r.objectives[i] && r.objectives[i].done) doneNow++;
			}
			r.statusText = r.phaseLabel + " · Ch " + r.chapter + " · " + doneNow + "/" + r.objectives.length + " obj · " + r.xpEarned + " XP (Lv " + r.level + ")";
		}

		function evaluateRpgObjectives(evalOpts) {
			var eo = evalOpts || {};
			var r = state.rpg;
			var curCue = getCurrentCue();
			if (!curCue || state.status === "idle") {
				updateRpgStatusText();
				if (eo.forceEmit) emitRpg();
				return false;
			}
			var ctx = getCtx();
			var list = getCueObjectivesList(curCue);
			var nextObjs = [];
			var changed = false;

			for (var i = 0; i < list.length; i++) {
				var def = list[i];
				var key = curCue.id + ":" + def.id;
				var wasDone = Boolean(r.completedKeys[key]);
				var isDone = wasDone;
				if (!wasDone && state.status === "running") {
					isDone = evaluateObjectiveRule(def, ctx, curCue);
					if (isDone) {
						r.completedKeys[key] = true;
						r.objectivesCompleted = Object.keys(r.completedKeys).length;
						var xpGain = isFiniteNum(def.xp) ? def.xp : 25;
						r.xpEarned += xpGain;
						r.level = 1 + Math.floor(r.xpEarned / 100);
						pushNarrator("System", "Objective Complete: " + def.text + " (+" + xpGain + " XP)", "objective");
						pushToast("objective", "Objective Complete", def.text, xpGain);
						changed = true;
					}
				}
				nextObjs.push({
					id: def.id,
					text: def.text,
					done: isDone,
					xp: isFiniteNum(def.xp) ? def.xp : 25
				});
			}

			if (nextObjs.length !== r.objectives.length) changed = true;
			r.objectives = nextObjs;
			updateRpgStatusText();
			if (changed || eo.forceEmit) {
				emitRpg();
			}
			return changed;
		}

		function refreshPrepInstructions() {
			var r = state.rpg;
			if (!r) return { summary: "", steps: [] };
			if (state.status === "completed" || !state.manualMixMode) {
				r.nextPrepSummary = "";
				r.nextPrepSteps = [];
				return { summary: "", steps: [] };
			}
			var targetCue = (state.status === "idle")
				? ((state.template && Array.isArray(state.template.cues) && state.template.cues[0]) || null)
				: getCurrentCue();
			if (!targetCue) {
				r.nextPrepSummary = "";
				r.nextPrepSteps = [];
				return { summary: "", steps: [] };
			}
			var prep = buildCueManualInstructions(targetCue, state.template);
			var nextCue = (state.status !== "idle") ? getNextCue() : null;
			var summary = prep.summary;
			if (nextCue && nextCue.phase !== targetCue.phase) {
				summary = summary + " \u00b7 Next (" + phaseToRpgLabel(nextCue.phase) + "): " + (nextCue.title || nextCue.id);
			}
			r.nextPrepSummary = summary;
			r.nextPrepSteps = prep.steps;
			return prep;
		}

		function persist() {
			writePersistedState({
				lastTemplateId: state.templateId,
				mode: state.mode,
				manualMixMode: Boolean(state.manualMixMode),
				countdownConfig: deepClone(state.countdownConfig),
				currentIndex: state.currentIndex,
				status: state.status === "running" ? "paused" : state.status,
				checked: state.checked,
				lastReport: state.report,
				ambience: {
					auto: Boolean(state.ambience.auto),
					levelDb: state.ambience.levelDb
				},
				customTemplate: customTemplates[CUSTOM_RIG_TEMPLATE_ID] || null
			}, storage);
		}

		function getCurrentCue() {
			if (!state.template || state.currentIndex < 0 || state.currentIndex >= state.template.cues.length) return null;
			return state.template.cues[state.currentIndex];
		}

		function getNextCue() {
			if (!state.template) return null;
			var ni = state.currentIndex + 1;
			return (ni >= 0 && ni < state.template.cues.length) ? state.template.cues[ni] : null;
		}

		function getDerivedState() {
			var curCue = getCurrentCue();
			var totalDur = getTotalDurationSec(state.template);
			var countdownSec = curCue ? Math.max(0, round1(curCue.duration - state.cueElapsedSec)) : 0;
			var cueProgressPct = curCue && curCue.duration > 0 ? clamp(Math.round((state.cueElapsedSec / curCue.duration) * 100), 0, 100) : 0;
			var progressPct = 0;
			if (state.status === "completed") {
				progressPct = 100;
			} else if (curCue && state.template && state.template.cues.length > 0) {
				var frac = curCue.duration > 0 ? clamp(state.cueElapsedSec / curCue.duration, 0, 1) : 0;
				progressPct = clamp(Math.round(((state.currentIndex + frac) / state.template.cues.length) * 100), 0, 100);
			}
			var cueGrades = {};
			if (state.template) {
				var checkedForTpl = state.checked[state.templateId] || {};
				for (var i = 0; i < state.template.cues.length; i++) {
					var c = state.template.cues[i];
					var obs = state.cueObservations[c.id];
					if (!obs) continue;
					var chObj = checkedForTpl[c.id] || {};
					var doneCnt = 0;
					var clLen = Array.isArray(c.checklist) ? c.checklist.length : 0;
					for (var k = 0; k < clLen; k++) if (chObj[k]) doneCnt++;
					var effObs = Object.assign({}, obs, { checklistDone: doneCnt });
					if (c.phase === "soundcheck" && !effObs.soundcheck) {
						effObs.soundcheck = snapshotSoundcheck();
					}
					cueGrades[c.id] = gradeCue(c, effObs);
				}
			}
			return {
				templateId: state.templateId,
				template: state.template,
				status: state.status,
				phase: computePhase(state.status, curCue),
				mode: state.mode,
				manualMixMode: Boolean(state.manualMixMode),
				countdownConfig: deepClone(state.countdownConfig),
				phaseCountdown: deepClone(state.phaseCountdown),
				currentIndex: state.currentIndex,
				currentCue: curCue,
				nextCue: getNextCue(),
				totalDurationSec: totalDur,
				elapsedSec: round1(state.elapsedSec),
				cueElapsedSec: round1(state.cueElapsedSec),
				countdownSec: countdownSec,
				cueProgressPct: cueProgressPct,
				progressPct: progressPct,
				checked: deepClone((state.checked && state.checked[state.templateId]) || {}),
				markers: state.markers.slice(),
				cueGrades: cueGrades,
				telemetryRunId: state.telemetryRunId,
				report: state.report,
				startedAt: state.startedAt,
				endedAt: state.endedAt,
				lastPatchResult: state.lastPatchResult,
				soundcheck: snapshotSoundcheck(),
				placement: deepClone(state.placement),
				rigInspection: deepClone(state.rigInspection),
				scenarios: deepClone(state.scenarios),
				rpg: snapshotRpg(),
				ambience: {
					enabled: Boolean(state.ambience.enabled),
					profile: state.ambience.profile,
					levelDb: state.ambience.levelDb,
					auto: Boolean(state.ambience.auto)
				}
			};
		}

		function notify(eventName) {
			var snap = getDerivedState();
			for (var i = 0; i < listeners.length; i++) {
				try { listeners[i](snap); } catch (e) {}
			}
			if (eventName && bus && typeof bus.emit === "function") {
				bus.emit(eventName, snap);
			}
		}

		function ensureObservation(cueId) {
			if (!cueId) return null;
			if (!state.cueObservations[cueId]) {
				state.cueObservations[cueId] = {
					snapshot: null,
					feedbackEvents: 0,
					wasRingAlert: false,
					minGbfDb: null,
					avgSplDb: null,
					splSum: 0,
					splCount: 0,
					clipCount: 0,
					peakDb: null,
					soundcheck: null
				};
			}
			return state.cueObservations[cueId];
		}

		function syncSoundcheckObservation() {
			var cur = getCurrentCue();
			var scCue = (cur && cur.phase === "soundcheck") ? cur : findSoundcheckCue(state.template);
			if (scCue) {
				ensureObservation(scCue.id).soundcheck = snapshotSoundcheck();
			}
		}

		function captureCtxSample(cueId) {
			var obs = ensureObservation(cueId);
			if (!obs) return;
			var ctx = getCtx();
			if (!ctx) return;
			if (ctx.snapshot) obs.snapshot = deepClone(ctx.snapshot);
			if (ctx.metrics) {
				if (isFiniteNum(ctx.metrics.gbfDb)) {
					if (obs.minGbfDb === null || ctx.metrics.gbfDb < obs.minGbfDb) obs.minGbfDb = ctx.metrics.gbfDb;
				}
				if (isFiniteNum(ctx.metrics.fohSpl)) {
					obs.splSum += ctx.metrics.fohSpl;
					obs.splCount += 1;
					obs.avgSplDb = obs.splSum / obs.splCount;
				}
				if (ctx.metrics.ringAlert) {
					if (!obs.wasRingAlert) obs.feedbackEvents += 1;
					obs.wasRingAlert = true;
				} else {
					obs.wasRingAlert = false;
				}
			}
			var cur = getCurrentCue();
			if (cur && cur.id === cueId && cur.phase === "soundcheck") {
				obs.soundcheck = snapshotSoundcheck();
			}
		}

		function evaluateChannelHealth(ctx, entry, strip, explicitSignalDb) {
			var gainOk = !strip || !isFiniteNum(strip.gain) || (strip.gain >= 8 && strip.gain <= 55);
			var hpfOk = entry.cat !== "vox" || !strip || Boolean(strip.hpf);
			var gbfOk = !(ctx && ctx.metrics && ctx.metrics.ringAlert) && (!ctx || !ctx.metrics || !isFiniteNum(ctx.metrics.gbfDb) || ctx.metrics.gbfDb >= 3);
			var sig = isFiniteNum(explicitSignalDb)
				? round1(explicitSignalDb)
				: (strip && isFiniteNum(strip.fader) && strip.mute !== true ? round1(clamp(-18 + strip.fader * 0.6, -42, -3)) : -18);
			return { gainOk: gainOk, hpfOk: hpfOk, gbfOk: gbfOk, signalDb: sig };
		}

		function readMic(ch, readOpts) {
			var ro = readOpts || {};
			var chIdx = Number(ch);
			if (!Number.isInteger(chIdx) || chIdx < 0 || chIdx > 23) return getDerivedState();
			var sc = state.soundcheck;
			var entry = sc.channels[chIdx];
			var tplInp = null;
			if (state.template && Array.isArray(state.template.inputs)) {
				for (var i = 0; i < state.template.inputs.length; i++) {
					if (state.template.inputs[i].ch === chIdx) {
						tplInp = state.template.inputs[i];
						break;
					}
				}
			}
			if (!entry) {
				if (!tplInp) return getDerivedState();
				entry = {
					ch: chIdx,
					name: tplInp.name || ("Ch " + (chIdx + 1)),
					micId: resolveMicId(tplInp.micId || "sm58"),
					cat: tplInp.cat || "inst",
					isMic: true,
					read: false,
					late: false,
					gainOk: true,
					hpfOk: true,
					gbfOk: true,
					signalDb: -60,
					readAtSec: null
				};
				sc.channels[chIdx] = entry;
			}

			var ctx = getCtx();
			var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[chIdx] : null;
			sc.activeTestCh = chIdx;

			_inReadMic = true;
			try {
				if (!ro.skipControl && ctx) {
					if (strip && (!isFiniteNum(strip.gain) || strip.gain < 8)) {
						applyControlSafe(ctx, { control: "preamp_gain", ch: chIdx, gainDb: (tplInp && isFiniteNum(tplInp.gain)) ? tplInp.gain : 22 });
					}
					if (entry.cat === "vox" && strip && !strip.hpf) {
						applyControlSafe(ctx, { control: "hpf_in", ch: chIdx, value: true });
						applyControlSafe(ctx, { control: "hpf_freq", ch: chIdx, hz: (tplInp && isFiniteNum(tplInp.hpfHz)) ? tplInp.hpfHz : 110 });
					}
					if (ro.unmute !== false) {
						if (strip && (!isFiniteNum(strip.fader) || strip.fader <= -55)) {
							applyControlSafe(ctx, { control: "fader", ch: chIdx, db: -6 });
						}
						applyControlSafe(ctx, { control: "mute", ch: chIdx, mute: false });
					}
				}
			} finally {
				_inReadMic = false;
			}

			strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[chIdx] : strip;
			var health = evaluateChannelHealth(ctx, entry, strip, ro.signalDb);
			entry.gainOk = health.gainOk;
			entry.hpfOk = health.hpfOk;
			entry.gbfOk = health.gbfOk;
			entry.signalDb = health.signalDb;

			if (!sc.expired) {
				entry.read = true;
				entry.late = false;
			} else if (!entry.read) {
				entry.late = true;
			}
			entry.readAtSec = round1(state.cueElapsedSec);

			recountSoundcheck();
			syncSoundcheckObservation();
			evaluateRpgObjectives({ forceEmit: true });
			if (bus && typeof bus.emit === "function") {
				bus.emit("show:soundcheck", snapshotSoundcheck());
			}
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function muteAllSoundcheckMics(ctx) {
			var keys = Object.keys(state.soundcheck.channels || {});
			_inReadMic = true;
			try {
				for (var i = 0; i < keys.length; i++) {
					var entry = state.soundcheck.channels[keys[i]];
					if (entry && entry.isMic) {
						applyControlSafe(ctx, { control: "mute", ch: entry.ch, mute: true });
					}
				}
			} finally {
				_inReadMic = false;
			}
		}

		function readNextMic() {
			var sc = state.soundcheck;
			var ctx = getCtx();
			var keys = Object.keys(sc.channels || {}).map(Number).sort(function (a, b) { return a - b; });
			var nextCh = null;
			for (var i = 0; i < keys.length; i++) {
				var e = sc.channels[keys[i]];
				if (e && e.isMic && !e.read && !e.late) {
					nextCh = e.ch;
					break;
				}
			}
			var prevCh = sc.activeTestCh;
			if (nextCh === null) {
				muteAllSoundcheckMics(ctx);
				sc.activeTestCh = null;
				syncSoundcheckObservation();
				if (bus && typeof bus.emit === "function") {
					bus.emit("show:soundcheck", snapshotSoundcheck());
				}
				notify("show:state");
				return getDerivedState();
			}
			if (prevCh !== null && prevCh !== nextCh) {
				_inReadMic = true;
				try {
					applyControlSafe(ctx, { control: "mute", ch: prevCh, mute: true });
				} finally {
					_inReadMic = false;
				}
			}
			readMic(nextCh);

			// When the last unread mic is read, park all stage mics safely muted ready for Doors Open!
			var anyUnreadLeft = false;
			for (var j = 0; j < keys.length; j++) {
				var ej = sc.channels[keys[j]];
				if (ej && ej.isMic && !ej.read && !ej.late) {
					anyUnreadLeft = true;
					break;
				}
			}
			if (!anyUnreadLeft) {
				muteAllSoundcheckMics(ctx);
				sc.activeTestCh = null;
				syncSoundcheckObservation();
				if (bus && typeof bus.emit === "function") {
					bus.emit("show:soundcheck", snapshotSoundcheck());
				}
				notify("show:state");
			}
			return getDerivedState();
		}

		function attachBusListeners() {
			detachBusListeners();
			if (!bus || typeof bus.on !== "function") return;
			busUnsubs.push(bus.on("acoustics", function (payload) {
				if (state.scenarios && state.scenarios.active.length > 0) {
					checkScenarios();
				}
				if (state.status !== "running") return;
				var cur = getCurrentCue();
				if (!cur) return;
				var obs = ensureObservation(cur.id);
				var m = (payload && payload.metrics) ? payload.metrics : payload;
				if (!m) return;
				if (isFiniteNum(m.gbfDb)) {
					if (obs.minGbfDb === null || m.gbfDb < obs.minGbfDb) obs.minGbfDb = m.gbfDb;
				}
				if (isFiniteNum(m.fohSpl)) {
					obs.splSum += m.fohSpl;
					obs.splCount += 1;
					obs.avgSplDb = obs.splSum / obs.splCount;
				}
				if (m.ringAlert) {
					if (!obs.wasRingAlert) obs.feedbackEvents += 1;
					obs.wasRingAlert = true;
				} else {
					obs.wasRingAlert = false;
				}
				evaluateRpgObjectives();
			}));
			busUnsubs.push(bus.on("meters", function (payload) {
				if (state.status !== "running" || !payload) return;
				var cur = getCurrentCue();
				if (!cur) return;
				var obs = ensureObservation(cur.id);
				if (isFiniteNum(payload.clipCount) && payload.clipCount > 0) {
					obs.clipCount += payload.clipCount;
				}
				var pk = Math.max(
					isFiniteNum(payload.masterL) ? payload.masterL : -60,
					isFiniteNum(payload.masterR) ? payload.masterR : -60
				);
				if (obs.peakDb === null || pk > obs.peakDb) obs.peakDb = pk;
			}));
			busUnsubs.push(bus.on("control", function (payload) {
				if (state.scenarios && state.scenarios.active.length > 0) {
					checkScenarios();
				}
				if (state.status !== "running" && state.status !== "paused") return;
				var cur = getCurrentCue();
				if (!cur) return;
				var ctx = getCtx();
				if (ctx && ctx.snapshot) ensureObservation(cur.id).snapshot = deepClone(ctx.snapshot);
				if (state.status === "running") {
					evaluateRpgObjectives();
				}

				// Auto-mark channel read during active non-expired soundcheck when operator unmutes/adjusts with healthy HPF & no ring
				if (_inReadMic || state.status !== "running") return;
				if (cur.phase !== "soundcheck" || !state.soundcheck.active || state.soundcheck.expired) return;
				var ev = (payload && payload.event) ? payload.event : payload;
				if (!ev || typeof ev.ch !== "number") return;
				var entry = state.soundcheck.channels[ev.ch];
				if (!entry || !entry.isMic) return;
				var ctrl = String(ev.control || "");
				var isUnmute = ctrl === "mute" && ev.mute === false;
				var isAdjust = ctrl === "fader" || ctrl === "preamp_gain" || ctrl === "hpf_in" || ctrl === "hpf_freq";
				if (!isUnmute && !isAdjust) return;
				var strip = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips[ev.ch] : null;
				if (!isUnmute && ctrl === "hpf_in" && strip && strip.mute === true) return;
				if (!isUnmute && ctrl === "hpf_freq" && strip && strip.mute === true) return;
				var health = evaluateChannelHealth(ctx, entry, strip);
				entry.gainOk = health.gainOk;
				entry.hpfOk = health.hpfOk;
				entry.gbfOk = health.gbfOk;
				entry.signalDb = health.signalDb;
				if (health.hpfOk && health.gbfOk) {
					entry.read = true;
					entry.late = false;
					entry.readAtSec = round1(state.cueElapsedSec);
					state.soundcheck.activeTestCh = ev.ch;
					syncSoundcheckObservation();
					if (bus && typeof bus.emit === "function") {
						bus.emit("show:soundcheck", snapshotSoundcheck());
					}
					notify("show:state");
				}
			}));
		}

		function detachBusListeners() {
			for (var i = 0; i < busUnsubs.length; i++) {
				try { busUnsubs[i](); } catch (e) {}
			}
			busUnsubs = [];
		}

		function triggerCountdownAudio(step, label) {
			if (!state.countdownConfig.audioEnabled) return;
			if (ns.audio && typeof ns.audio.playCountdownCue === "function") {
				try {
					ns.audio.playCountdownCue(step, label, {
						voiceEnabled: Boolean(state.countdownConfig.voiceEnabled)
					});
				} catch (e) {}
			}
		}

		function clearCountdownTimers() {
			if (countdownIntervalId !== null) {
				clearIntervalFn(countdownIntervalId);
				countdownIntervalId = null;
			}
			if (goClearTimerId !== null) {
				if (clearTimeoutFn) clearTimeoutFn(goClearTimerId);
				goClearTimerId = null;
			}
		}

		function stopTimer() {
			if (timerId !== null) {
				clearIntervalFn(timerId);
				timerId = null;
			}
			clearCountdownTimers();
			lastTickMs = null;
		}

		function startTimer() {
			if (timerId !== null) return;
			lastTickMs = nowFn();
			timerId = setIntervalFn(function () {
				var tNow = nowFn();
				var dt = (lastTickMs !== null) ? (tNow - lastTickMs) / 1000 : (tickMs / 1000);
				lastTickMs = tNow;
				if (dt <= 0) dt = tickMs / 1000;
				tick(Math.min(3600, dt));
			}, tickMs);
		}

		function startTelemetryIfNeeded() {
			if (!autoRecord || !tel || typeof tel.start !== "function") return;
			if (typeof tel.isRecording === "function" && tel.isRecording()) return;
			var ctx = getCtx();
			try {
				var res = tel.start({
					name: (state.template ? state.template.name : "Show Run") + " (" + state.mode + ")",
					genreTarget: (state.template && state.template.genreTarget) || DEFAULT_GENRE,
					snapshot: ctx && ctx.snapshot,
					scene: ctx && ctx.acousticScene
				});
				if (res && res.id) state.telemetryRunId = res.id;
			} catch (e) {}
		}

		function stopTelemetryIfActive() {
			if (!tel || typeof tel.stop !== "function") return null;
			if (typeof tel.isRecording === "function" && !tel.isRecording()) return null;
			try {
				var finished = tel.stop();
				if (finished) {
					state.lastTelemetryRun = finished;
					if (finished.id) state.telemetryRunId = finished.id;
				}
				return finished;
			} catch (e) {
				return null;
			}
		}

		function dropCueMarker(cue, idx) {
			var label = "Cue " + (idx + 1) + ": " + cue.title;
			if (tel && typeof tel.addMarker === "function") {
				try { tel.addMarker(label); } catch (e) {}
			}
			state.markers.push({ cueId: cue.id, index: idx, label: label, t: round1(state.elapsedSec) });
			if (bus && typeof bus.emit === "function") {
				bus.emit("show:marker", { cueId: cue.id, index: idx, label: label, t: round1(state.elapsedSec) });
			}
		}

		function triggerScenario(scenarioId, scenOpts) {
			var def = SCENARIOS[scenarioId];
			if (!def) throw new Error("Unknown scenario: " + String(scenarioId));
			if (busUnsubs.length === 0) attachBusListeners();
			var so = scenOpts || {};
			var ctx = getCtx();
			var meta = def.trigger(ctx, state.template, so) || {};
			var cur = getCurrentCue();
			var entry = Object.assign({
				id: def.id,
				title: def.title,
				description: def.description,
				category: def.category || "general",
				points: def.points || 10,
				triggeredAtSec: round1(state.elapsedSec),
				cueId: so.cueId || (cur ? cur.id : null)
			}, meta);
			// Replace existing active entry with same id, or append
			state.scenarios.active = state.scenarios.active.filter(function (a) { return a && a.id !== def.id; });
			state.scenarios.active.push(entry);
			if (tel && typeof tel.addMarker === "function") {
				try { tel.addMarker("Scenario: " + def.title); } catch (e) {}
			}
			pushNarrator("Stage Manager", "ALERT: " + def.title + " — " + def.description, "scenario");
			pushToast("scenario", "Scenario: " + def.title, def.description, 0);
			if (bus && typeof bus.emit === "function") {
				bus.emit("show:scenario", {
					action: "triggered",
					scenario: deepClone(entry),
					scenarios: deepClone(state.scenarios)
				});
			}
			evaluateRpgObjectives({ forceEmit: true });
			if (!so.silentNotify) notify("show:state");
			return getDerivedState();
		}

		function checkScenarios() {
			if (!state.scenarios || state.scenarios.active.length === 0) {
				return deepClone(state.scenarios || { active: [], resolved: [], scoreBonus: 0 });
			}
			var ctx = getCtx();
			var stillActive = [];
			var newlyResolved = [];
			for (var i = 0; i < state.scenarios.active.length; i++) {
				var entry = state.scenarios.active[i];
				if (!entry) continue;
				var def = SCENARIOS[entry.id];
				if (!def || typeof def.check !== "function") {
					stillActive.push(entry);
					continue;
				}
				var res = null;
				try { res = def.check(ctx, state.template, entry); } catch (e) { res = { resolved: false }; }
				if (res && res.resolved) {
					var resolvedEntry = Object.assign({}, entry, {
						resolvedAtSec: round1(state.elapsedSec),
						detail: res.detail || "Resolved"
					});
					state.scenarios.resolved.push(resolvedEntry);
					state.scenarios.scoreBonus += (entry.points || 10);
					newlyResolved.push(resolvedEntry);
				} else {
					stillActive.push(entry);
				}
			}
			state.scenarios.active = stillActive;
			if (newlyResolved.length > 0) {
				for (var ni2 = 0; ni2 < newlyResolved.length; ni2++) {
					pushNarrator("Narrator", "Scenario Resolved: " + (newlyResolved[ni2].title || newlyResolved[ni2].id) + " (" + (newlyResolved[ni2].detail || "Resolved") + ")", "scenario");
				}
				if (bus && typeof bus.emit === "function") {
					for (var ni = 0; ni < newlyResolved.length; ni++) {
						bus.emit("show:scenario", {
							action: "resolved",
							scenario: deepClone(newlyResolved[ni]),
							scenarios: deepClone(state.scenarios)
						});
					}
				}
				evaluateRpgObjectives({ forceEmit: true });
				notify("show:state");
			}
			return deepClone(state.scenarios);
		}

		function syncTemplate(nextTpl) {
			if (!nextTpl || !nextTpl.id) return getDerivedState();
			state.templateId = nextTpl.id;
			state.template = nextTpl;
			if (state.currentIndex >= nextTpl.cues.length) {
				state.currentIndex = nextTpl.cues.length - 1;
			}
			state.soundcheck = createSoundcheckState(nextTpl);
			state.rigInspection = inspectRigAndSources(getCtx());
			state.rpg.objectivesTotal = countTemplateObjectives(nextTpl);
			evaluateRpgObjectives({ forceEmit: true });
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function activateCue(idx) {
			if (!state.template || idx < 0 || idx >= state.template.cues.length) return null;
			var prevCue = getCurrentCue();
			if (prevCue && state.status !== "idle") {
				captureCtxSample(prevCue.id);
				if (prevCue.narratorComplete) {
					pushNarrator("Narrator", prevCue.narratorComplete, "cue");
				}
			}
			state.currentIndex = idx;
			state.cueElapsedSec = 0;
			var cue = state.template.cues[idx];
			var ctx = getCtx();
			if (cue.phase === "soundcheck") {
				var limit = isFiniteNum(cue.timeLimitSec) ? cue.timeLimitSec : (isFiniteNum(cue.duration) ? cue.duration : 60);
				state.soundcheck.active = true;
				state.soundcheck.limitSec = limit;
				state.soundcheck.remainingSec = limit;
				state.soundcheck.expired = false;
				state.soundcheck.activeTestCh = null;
			} else {
				state.soundcheck.active = false;
				state.soundcheck.activeTestCh = null;
			}
			applyCueActions(cue, ctx, {
				telemetry: tel,
				skipActionMarkers: true,
				manualMixMode: Boolean(state.manualMixMode),
				preserveRig: Boolean(state.preserveRigSession || (state.template && (state.template.preserveRig || state.template.adapted))),
				template: state.template
			});

			// Update RPG chapter, phase, narrator & phase toast before scenario triggers
			var nextPhase = computePhase(state.status, cue);
			var prevPhase = state.rpg.lastPhase;
			state.rpg.chapter = idx + 1;
			state.rpg.phase = nextPhase;
			state.rpg.phaseLabel = phaseToRpgLabel(nextPhase);
			state.rpg.lastPhase = nextPhase;
			if (nextPhase !== prevPhase || idx === 0) {
				pushToast("phase", state.rpg.phaseLabel, cue.title || ("Chapter " + (idx + 1)), 0);
			}
			var cuePrep = refreshPrepInstructions();
			var introLine = cue.narratorIntro || cue.description || ("Chapter " + (idx + 1) + ": " + (cue.title || ""));
			if (state.manualMixMode && cuePrep && cuePrep.steps && cuePrep.steps.length > 0 && cuePrep.summary) {
				introLine = introLine + " \u2014 Manual faders: " + cuePrep.summary;
			}
			pushNarrator("Narrator", introLine, "cue", nextPhase);

			if (cue.scenarioId && SCENARIOS[cue.scenarioId]) {
				triggerScenario(cue.scenarioId, { cueId: cue.id, silentNotify: true });
			}
			if (state.ambience.auto) {
				state.ambience.profile = normalizeAmbienceProfile(cue.ambienceProfile, defaultAmbienceForPhase(cue.phase));
				state.ambience.enabled = true;
				applyAmbience(ctx, state.ambience);
			}
			captureCtxSample(cue.id);
			if (cue.phase === "soundcheck" && bus && typeof bus.emit === "function") {
				bus.emit("show:soundcheck", snapshotSoundcheck());
			}
			evaluateRpgObjectives({ forceEmit: true });
			dropCueMarker(cue, idx);
			persist();
			return cue;
		}

		function inspectRig() {
			var rig = inspectRigAndSources(getCtx());
			rig.adapted = Boolean(state.preserveRigSession || (state.template && (state.template.adapted || state.template.preserveRig)));
			state.rigInspection = rig;
			notify("show:state");
			return deepClone(state.rigInspection);
		}

		function setAmbience(patch) {
			var p = (patch && typeof patch === "object") ? patch : {};
			if (typeof p.auto === "boolean") state.ambience.auto = p.auto;
			if (typeof p.enabled === "boolean") state.ambience.enabled = p.enabled;
			if (p.profile !== undefined) state.ambience.profile = normalizeAmbienceProfile(p.profile, state.ambience.profile);
			if (p.levelDb !== undefined) state.ambience.levelDb = normalizeAmbienceLevel(Number(p.levelDb), state.ambience.levelDb);
			applyAmbience(getCtx(), state.ambience);
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function load(templateId, loadOpts) {
			var tpl = getTemplate(templateId);
			if (!tpl) throw new Error("Unknown show template: " + String(templateId));
			var lo = loadOpts || {};
			stopTimer();
			stopTelemetryIfActive();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			state.templateId = tpl.id;
			state.template = tpl;
			state.status = "idle";
			state.currentIndex = -1;
			state.elapsedSec = 0;
			state.cueElapsedSec = 0;
			state.cueObservations = {};
			state.markers = [];
			state.scenarios = { active: [], resolved: [], scoreBonus: 0 };
			state.telemetryRunId = null;
			state.lastTelemetryRun = null;
			state.report = null;
			state.startedAt = null;
			state.endedAt = null;
			state.preserveRigSession = Boolean(lo.preserveRig || lo.adaptToRig || tpl.preserveRig);
			if (lo.apply !== false) {
				var applyRes = applyTemplate(tpl, getCtx(), lo);
				state.lastPatchResult = applyRes;
				if (applyRes && applyRes.template) state.template = applyRes.template;
			}
			state.soundcheck = createSoundcheckState(state.template);
			state.placement = createPlacementState(state.template, getCtx());
			state.rigInspection = inspectRigAndSources(getCtx());
			state.rigInspection.adapted = Boolean(lo.adaptToRig || state.template.adapted || state.preserveRigSession);
			state.rpg = createRpgState(state.template);
			refreshPrepInstructions();
			state.ambience.enabled = false;
			state.ambience.profile = "hvac_empty";
			applyAmbience(getCtx(), state.ambience);
			emitRpg();
			persist();
			notify("show:countdown");
			notify("show:state");
			return getDerivedState();
		}

		function buildFromCurrentRig(buildOpts) {
			var built = buildPracticeShowFromRig(getCtx(), buildOpts);
			return load(built.id, Object.assign({ apply: true, preserveRig: true }, buildOpts || {}));
		}

		function complete() {
			var cur = getCurrentCue();
			if (cur) {
				captureCtxSample(cur.id);
				if (cur.narratorComplete) {
					pushNarrator("Narrator", cur.narratorComplete, "cue");
				}
			}
			evaluateRpgObjectives();
			state.soundcheck.active = false;
			state.soundcheck.activeTestCh = null;
			stopTimer();
			var hadCountdown = Boolean(state.phaseCountdown.active || state.phaseCountdown.isGo);
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			var finishedRun = stopTelemetryIfActive();
			state.status = "completed";
			state.endedAt = new Date(nowFn()).toISOString();
			state.ambience.enabled = false;
			applyAmbience(getCtx(), state.ambience);

			state.rpg.phase = "completed";
			state.rpg.phaseLabel = phaseToRpgLabel("completed");
			state.rpg.lastPhase = "completed";
			state.rpg.nextPrepSummary = "";
			state.rpg.nextPrepSteps = [];
			var epilogueText = "Epilogue: Show complete! Earned " + state.rpg.xpEarned + " XP (Level " + state.rpg.level + ") with " + state.rpg.objectivesCompleted + "/" + state.rpg.objectivesTotal + " objectives.";
			pushNarrator("Narrator", epilogueText, "epilogue", "completed");
			pushToast("epilogue", "EPILOGUE \u2014 Show Complete", epilogueText, 0);
			updateRpgStatusText();
			emitRpg();

			state.report = buildShowReport({
				templateId: state.templateId,
				template: state.template,
				mode: state.mode,
				elapsedSec: state.elapsedSec,
				cueObservations: state.cueObservations,
				checked: (state.checked && state.checked[state.templateId]) || {},
				soundcheck: snapshotSoundcheck(),
				scenarios: deepClone(state.scenarios),
				rpg: snapshotRpg(),
				telemetryRunId: state.telemetryRunId,
				lastTelemetryRun: finishedRun || state.lastTelemetryRun
			}, { score: scoreMod, telemetryRun: finishedRun || state.lastTelemetryRun });
			persist();
			if (hadCountdown) notify("show:countdown");
			notify("show:completed");
			return getDerivedState();
		}

		function setManualMixMode(enabled) {
			state.manualMixMode = Boolean(enabled);
			refreshPrepInstructions();
			emitRpg();
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function setPhaseCountdownConfig(patch) {
			var p = (patch && typeof patch === "object") ? patch : {};
			var cfg = state.countdownConfig;
			if (typeof p.enabled === "boolean") cfg.enabled = p.enabled;
			if (p.seconds !== undefined && isFiniteNum(Number(p.seconds))) {
				cfg.seconds = clamp(Math.round(Number(p.seconds)), 1, 10);
			}
			if (typeof p.audioEnabled === "boolean") cfg.audioEnabled = p.audioEnabled;
			if (typeof p.voiceEnabled === "boolean") cfg.voiceEnabled = p.voiceEnabled;
			if (!cfg.enabled && state.phaseCountdown.active) {
				clearCountdownTimers();
				state.phaseCountdown = createIdlePhaseCountdown(cfg.seconds);
			} else if (!state.phaseCountdown.active && !state.phaseCountdown.isGo) {
				state.phaseCountdown.totalSec = cfg.seconds;
			}
			persist();
			notify("show:countdown");
			notify("show:state");
			return getDerivedState();
		}

		function commitCountdownGo(showBriefGo) {
			var pc = state.phaseCountdown;
			var targetIdx = pc.targetCueIdx;
			var toPhaseLabel = pc.toPhaseLabel;
			var fromPhase = pc.fromPhase;
			var toPhase = pc.toPhase;
			var totalSec = pc.totalSec;
			var prepSummary = pc.prepSummary;
			var prepSteps = pc.prepSteps;
			var narratorPrep = pc.narratorPrep;
			clearCountdownTimers();

			triggerCountdownAudio(0, toPhaseLabel);
			if (showBriefGo) {
				state.phaseCountdown = {
					active: false,
					secondsLeft: 0,
					totalSec: totalSec,
					targetCueIdx: null,
					fromPhase: fromPhase,
					toPhase: toPhase,
					toPhaseLabel: toPhaseLabel,
					prepSummary: prepSummary,
					prepSteps: prepSteps,
					narratorPrep: narratorPrep,
					isGo: true
				};
			} else {
				state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			}

			if (targetIdx !== null && state.template && targetIdx >= 0 && targetIdx < state.template.cues.length) {
				if (state.status === "paused") {
					state.status = "running";
					startTimer();
				} else if (state.status === "idle" || state.status === "completed") {
					state.status = "running";
					attachBusListeners();
					startTelemetryIfNeeded();
					startTimer();
				}
				activateCue(targetIdx);
			}
			notify("show:countdown");
			notify("show:cue");

			if (showBriefGo && setTimeoutFn) {
				goClearTimerId = setTimeoutFn(function () {
					goClearTimerId = null;
					if (state.phaseCountdown.isGo) {
						state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
						notify("show:countdown");
					}
				}, 600);
				if (goClearTimerId && typeof goClearTimerId.unref === "function") {
					goClearTimerId.unref();
				}
			}
		}

		function startPhaseCountdown(targetCueIdx, cdOpts) {
			if (!state.template || !Array.isArray(state.template.cues) || typeof targetCueIdx !== "number" || !Number.isInteger(targetCueIdx) || targetCueIdx < 0 || targetCueIdx >= state.template.cues.length) {
				return getDerivedState();
			}
			clearCountdownTimers();
			var co = (cdOpts && typeof cdOpts === "object") ? cdOpts : {};
			var sec = isFiniteNum(co.seconds) ? clamp(Math.round(co.seconds), 1, 10) : state.countdownConfig.seconds;
			var curCue = getCurrentCue();
			var targetCue = state.template.cues[targetCueIdx];
			var fromPhase = computePhase(state.status, curCue);
			var toPhase = (targetCue && VALID_PHASE_SET[targetCue.phase]) ? targetCue.phase : "show";
			var toPhaseLabel = phaseToRpgLabel(toPhase);
			var prep = buildCueManualInstructions(targetCue, state.template);
			var narratorPrep = "Standby for " + toPhaseLabel + " in " + sec + "s" + (prep.summary ? (" \u2014 " + prep.summary) : "");

			state.phaseCountdown = {
				active: true,
				secondsLeft: sec,
				totalSec: sec,
				targetCueIdx: targetCueIdx,
				fromPhase: fromPhase,
				toPhase: toPhase,
				toPhaseLabel: toPhaseLabel,
				prepSummary: prep.summary,
				prepSteps: prep.steps,
				narratorPrep: narratorPrep,
				isGo: false
			};
			state.rpg.nextPrepSummary = prep.summary;
			state.rpg.nextPrepSteps = prep.steps;
			pushNarrator("Stage Manager", narratorPrep, "countdown", toPhase);
			emitRpg();
			triggerCountdownAudio(sec, toPhaseLabel);
			notify("show:countdown");

			countdownIntervalId = setIntervalFn(function () {
				if (!state.phaseCountdown.active) {
					clearCountdownTimers();
					return;
				}
				var nextLeft = state.phaseCountdown.secondsLeft - 1;
				if (nextLeft > 0) {
					state.phaseCountdown.secondsLeft = nextLeft;
					triggerCountdownAudio(nextLeft, state.phaseCountdown.toPhaseLabel);
					notify("show:countdown");
					return;
				}
				commitCountdownGo(true);
			}, 1000);
			return getDerivedState();
		}

		function skipCountdown() {
			if (!state.phaseCountdown.active) return getDerivedState();
			commitCountdownGo(false);
			return getDerivedState();
		}

		function cancelCountdown() {
			var wasActive = Boolean(state.phaseCountdown.active || state.phaseCountdown.isGo);
			clearCountdownTimers();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			if (wasActive) {
				refreshPrepInstructions();
				emitRpg();
			}
			notify("show:countdown");
			return getDerivedState();
		}

		function go(goOpts) {
			var goOptions = (goOpts && typeof goOpts === "object") ? goOpts : {};
			if (!state.template || state.template.cues.length === 0) return getDerivedState();
			if (state.phaseCountdown.active && !goOptions.immediate) {
				return skipCountdown();
			}
			if (state.status === "idle" || state.status === "completed") {
				clearCountdownTimers();
				state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
				state.cueObservations = {};
				state.markers = [];
				state.scenarios = { active: [], resolved: [], scoreBonus: 0 };
				state.report = null;
				state.elapsedSec = 0;
				state.cueElapsedSec = 0;
				state.soundcheck = createSoundcheckState(state.template);
				state.rpg = createRpgState(state.template);
				state.startedAt = new Date(nowFn()).toISOString();
				state.endedAt = null;
				state.status = "running";
				attachBusListeners();
				startTelemetryIfNeeded();
				activateCue(0);
				startTimer();
				notify("show:cue");
				return getDerivedState();
			}
			var nextIdx = state.currentIndex + 1;
			if (nextIdx >= state.template.cues.length) {
				clearCountdownTimers();
				state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
				return complete();
			}
			var curCue = getCurrentCue();
			var curPhase = (curCue && curCue.phase) || computePhase(state.status, curCue);
			var targetCue = state.template.cues[nextIdx];
			var targetPhase = (targetCue && targetCue.phase) || "show";
			if (state.countdownConfig.enabled && !goOptions.immediate && targetPhase !== curPhase) {
				return startPhaseCountdown(nextIdx);
			}
			clearCountdownTimers();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			// If paused or running: advance to next cue, or finish on last cue
			if (state.status === "paused") {
				state.status = "running";
				startTimer();
			}
			activateCue(nextIdx);
			notify("show:cue");
			return getDerivedState();
		}

		function prev() {
			if (!state.template || state.currentIndex < 0) return getDerivedState();
			var hadCountdown = Boolean(state.phaseCountdown.active || state.phaseCountdown.isGo);
			clearCountdownTimers();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			var targetIdx = Math.max(0, state.currentIndex - 1);
			if (state.status === "completed") {
				state.status = "running";
				startTimer();
			}
			activateCue(targetIdx);
			if (hadCountdown) notify("show:countdown");
			notify("show:cue");
			return getDerivedState();
		}

		function pause() {
			if (state.status !== "running") return getDerivedState();
			var cur = getCurrentCue();
			if (cur) captureCtxSample(cur.id);
			var hadCountdown = Boolean(state.phaseCountdown.active || state.phaseCountdown.isGo);
			stopTimer();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			state.status = "paused";
			refreshPrepInstructions();
			updateRpgStatusText();
			emitRpg();
			persist();
			if (hadCountdown) notify("show:countdown");
			notify("show:state");
			return getDerivedState();
		}

		function resume() {
			if (state.status !== "paused") return getDerivedState();
			state.status = "running";
			startTimer();
			updateRpgStatusText();
			emitRpg();
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function togglePause() {
			if (state.status === "running") return pause();
			if (state.status === "paused") return resume();
			return getDerivedState();
		}

		var PHASE_SEQUENCE = ["placement", "soundcheck", "doors", "show", "outro"];

		function advancePhase(advOpts) {
			var ao = (advOpts && typeof advOpts === "object") ? advOpts : {};
			if (!state.template || !Array.isArray(state.template.cues) || state.template.cues.length === 0) {
				return getDerivedState();
			}
			if (state.phaseCountdown.active && !ao.immediate) {
				return skipCountdown();
			}
			if (state.status === "idle" || state.status === "completed") {
				return go(ao);
			}
			var cur = getCurrentCue();
			var curPhase = (cur && cur.phase) || computePhase(state.status, cur);
			var curPhaseIdx = PHASE_SEQUENCE.indexOf(curPhase);
			var cues = state.template.cues;
			for (var p = curPhaseIdx + 1; p < PHASE_SEQUENCE.length; p++) {
				var targetPhase = PHASE_SEQUENCE[p];
				for (var i = Math.max(0, state.currentIndex + 1); i < cues.length; i++) {
					if (cues[i] && cues[i].phase === targetPhase) {
						if (state.countdownConfig.enabled && !ao.immediate && targetPhase !== curPhase) {
							return startPhaseCountdown(i);
						}
						return jumpTo(i);
					}
				}
			}
			return complete();
		}

		function handleSoftKey(ev) {
			if (ev == null) return getDerivedState();
			if (typeof ev === "object" && ev.pressed === false) return getDerivedState();
			var action = "";
			var keyNum = null;
			if (typeof ev === "string") {
				action = ev;
			} else if (typeof ev === "number") {
				keyNum = ev;
			} else if (typeof ev === "object") {
				action = String(ev.action || ev.command || ev.id || "");
				if (isFiniteNum(ev.key)) keyNum = ev.key;
				else if (isFiniteNum(ev.softkey)) keyNum = ev.softkey;
				else if (isFiniteNum(ev.index)) keyNum = ev.index;
			}
			var a = action.toLowerCase();
			if (a === "go_next" || a === "go" || keyNum === 1) return go();
			if (a === "next_phase" || a === "advance_phase" || keyNum === 2) return advancePhase();
			if (a === "prev_cue" || a === "prev" || keyNum === 3) return prev();
			if (a === "toggle_pause" || a === "pause" || keyNum === 4) return togglePause();
			if (a === "check_next" || keyNum === 5) {
				var derived = getDerivedState();
				var curPhase = derived.phase || (derived.currentCue && derived.currentCue.phase) || "";
				if (curPhase === "placement") return applyRecommendedPlacement();
				if (curPhase === "soundcheck") return readNextMic();
				return go();
			}
			if (a === "toggle_ptt" || a === "ptt" || keyNum === 6) return togglePtt();
			return getDerivedState();
		}

		function jumpTo(cueIdOrIndex) {
			if (!state.template) return getDerivedState();
			var idx = -1;
			if (typeof cueIdOrIndex === "number" && Number.isInteger(cueIdOrIndex)) {
				idx = cueIdOrIndex;
			} else {
				for (var i = 0; i < state.template.cues.length; i++) {
					if (state.template.cues[i].id === cueIdOrIndex) {
						idx = i;
						break;
					}
				}
			}
			if (idx < 0 || idx >= state.template.cues.length) return getDerivedState();
			var hadCountdown = Boolean(state.phaseCountdown.active || state.phaseCountdown.isGo);
			clearCountdownTimers();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			if (state.status === "idle" || state.status === "completed") {
				state.soundcheck = createSoundcheckState(state.template);
				state.rpg = createRpgState(state.template);
				state.startedAt = state.startedAt || new Date(nowFn()).toISOString();
				state.endedAt = null;
				state.report = null;
				attachBusListeners();
				startTelemetryIfNeeded();
			}
			state.status = "running";
			activateCue(idx);
			startTimer();
			if (hadCountdown) notify("show:countdown");
			notify("show:cue");
			return getDerivedState();
		}

		function restart(restartOpts) {
			var ro = restartOpts || {};
			stopTimer();
			stopTelemetryIfActive();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			state.status = "idle";
			state.currentIndex = -1;
			state.elapsedSec = 0;
			state.cueElapsedSec = 0;
			state.cueObservations = {};
			state.markers = [];
			state.scenarios = { active: [], resolved: [], scoreBonus: 0 };
			state.telemetryRunId = null;
			state.lastTelemetryRun = null;
			state.report = null;
			state.startedAt = null;
			state.endedAt = null;
			state.soundcheck = createSoundcheckState(state.template);
			state.rpg = createRpgState(state.template);
			refreshPrepInstructions();
			state.ambience.enabled = false;
			state.ambience.profile = "hvac_empty";
			applyAmbience(getCtx(), state.ambience);
			if (ro.reapplyTemplate !== false && state.template) {
				state.lastPatchResult = applyTemplate(state.template, getCtx(), Object.assign({ preserveRig: state.preserveRigSession }, ro));
			}
			state.rigInspection = inspectRigAndSources(getCtx());
			state.rigInspection.adapted = Boolean(state.preserveRigSession || (state.template && state.template.adapted));
			emitRpg();
			persist();
			notify("show:countdown");
			notify("show:state");
			return getDerivedState();
		}

		function setMode(nextMode) {
			state.mode = nextMode === "practice" ? "practice" : "rehearsal";
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function toggleChecklist(cueId, itemIdx) {
			if (!state.checked[state.templateId]) state.checked[state.templateId] = {};
			if (!state.checked[state.templateId][cueId]) state.checked[state.templateId][cueId] = {};
			var cur = Boolean(state.checked[state.templateId][cueId][itemIdx]);
			state.checked[state.templateId][cueId][itemIdx] = !cur;
			persist();
			notify("show:state");
			return getDerivedState();
		}

		function togglePtt(ch, force) {
			var ctx = getCtx();
			var ptts = getPttChannels(state.template, ctx);
			var target = null;
			if (typeof ch === "number" && Number.isInteger(ch)) {
				for (var i = 0; i < ptts.length; i++) {
					if (ptts[i].ch === ch) { target = ptts[i]; break; }
				}
				if (!target && ch >= 0 && ch <= 23) {
					var strips = (ctx && ctx.snapshot && Array.isArray(ctx.snapshot.strips)) ? ctx.snapshot.strips : null;
					var st = strips ? strips[ch] : null;
					target = { ch: ch, name: (st && st.name) || ("Ch " + (ch + 1)), micId: "shure_mx412d", keyed: st ? (st.mute === false) : false };
				}
			} else if (ptts.length > 0) {
				target = ptts[0];
			}
			if (!target) return getDerivedState();
			var nextKeyed = typeof force === "boolean" ? force : !target.keyed;
			if (ctx) {
				applyControlSafe(ctx, { control: "mute", ch: target.ch, mute: !nextKeyed });
			}
			pushNarrator(
				"Podium PTT",
				target.name + " (Ch " + (target.ch + 1) + ") " + (nextKeyed ? "KEYED LIVE (unmuted)" : "RELEASED (muted)"),
				"ptt"
			);
			evaluateRpgObjectives({ forceEmit: true });
			notify("show:state");
			return getDerivedState();
		}

		function dismissToast(id) {
			var r = state.rpg;
			if (!r || !Array.isArray(r.toastQueue)) return getDerivedState();
			if (!id || id === "all") {
				r.toastQueue = [];
			} else {
				r.toastQueue = r.toastQueue.filter(function (t) { return t && t.id !== id; });
			}
			emitRpg();
			notify("show:state");
			return getDerivedState();
		}

		function tick(dtSec) {
			if (state.status !== "running") return getDerivedState();
			var dt = isFiniteNum(dtSec) && dtSec > 0 ? dtSec : (tickMs / 1000);
			state.elapsedSec += dt;
			state.cueElapsedSec += dt;
			if (state.scenarios && state.scenarios.active.length > 0) {
				checkScenarios();
			}
			var cur = getCurrentCue();
			if (cur) {
				if (cur.phase === "soundcheck") {
					var sc = state.soundcheck;
					var limit = sc.limitSec > 0 ? sc.limitSec : cur.duration;
					var rem = Math.max(0, round1(limit - state.cueElapsedSec));
					sc.remainingSec = rem;
					if (state.cueElapsedSec >= limit || rem <= 0) {
						if (!sc.expired) {
							sc.expired = true;
							sc.remainingSec = 0;
							syncSoundcheckObservation();
							if (bus && typeof bus.emit === "function") {
								bus.emit("show:soundcheck", snapshotSoundcheck());
							}
						}
						captureCtxSample(cur.id);
						evaluateRpgObjectives();
						if (state.mode === "practice") {
							var scNext = state.currentIndex + 1;
							if (scNext >= state.template.cues.length) {
								return complete();
							}
							if (state.phaseCountdown.active && state.phaseCountdown.targetCueIdx === scNext) {
								notify("show:tick");
								return getDerivedState();
							}
							activateCue(scNext);
							notify("show:cue");
							return getDerivedState();
						}
						// Rehearsal mode: expired flips true at 0s without auto-advancing
						notify("show:tick");
						return getDerivedState();
					} else if (state.mode === "practice" && state.countdownConfig.enabled && !state.phaseCountdown.active && !state.phaseCountdown.isGo) {
						var scUpcoming = state.currentIndex + 1;
						var scNextCue = (state.template && state.template.cues) ? state.template.cues[scUpcoming] : null;
						if (scNextCue && scNextCue.phase !== cur.phase && rem > 0 && rem <= state.countdownConfig.seconds) {
							startPhaseCountdown(scUpcoming);
						}
					}
				}
				captureCtxSample(cur.id);
				evaluateRpgObjectives();
				if (state.mode === "practice") {
					var nextIdx = state.currentIndex + 1;
					var nextCueObj = (state.template && state.template.cues) ? state.template.cues[nextIdx] : null;
					var remCur = cur.duration - state.cueElapsedSec;
					if (nextCueObj && nextCueObj.phase !== cur.phase && state.countdownConfig.enabled && !state.phaseCountdown.active && !state.phaseCountdown.isGo && remCur > 0 && remCur <= state.countdownConfig.seconds) {
						startPhaseCountdown(nextIdx);
					}
					if (state.cueElapsedSec >= cur.duration) {
						if (nextIdx >= state.template.cues.length) {
							return complete();
						}
						if (state.phaseCountdown.active && state.phaseCountdown.targetCueIdx === nextIdx) {
							notify("show:tick");
							return getDerivedState();
						}
						activateCue(nextIdx);
						notify("show:cue");
						return getDerivedState();
					}
				}
			}
			notify("show:tick");
			return getDerivedState();
		}

		function updateAcousticSceneWith(ctx, mutator) {
			if (!ctx) return null;
			var nextScene = null;
			if (typeof ctx.setAcousticScene === "function") {
				ctx.setAcousticScene(function (prev) {
					var base = (prev && typeof prev === "object") ? deepClone(prev) : { room: {}, mics: [], speakers: [], listeners: {} };
					if (!Array.isArray(base.speakers)) base.speakers = [];
					if (!Array.isArray(base.mics)) base.mics = [];
					return mutator(base) || base;
				});
				if (ctx.acousticScene && typeof ctx.acousticScene === "object") {
					var previewBase = deepClone(ctx.acousticScene);
					if (!Array.isArray(previewBase.speakers)) previewBase.speakers = [];
					if (!Array.isArray(previewBase.mics)) previewBase.mics = [];
					nextScene = mutator(previewBase) || previewBase;
				} else {
					var emptyBase = { room: {}, mics: [], speakers: [], listeners: {} };
					nextScene = mutator(emptyBase) || emptyBase;
				}
			} else {
				if (!ctx.acousticScene || typeof ctx.acousticScene !== "object") {
					ctx.acousticScene = { room: {}, mics: [], speakers: [], listeners: {} };
				}
				if (!Array.isArray(ctx.acousticScene.speakers)) ctx.acousticScene.speakers = [];
				if (!Array.isArray(ctx.acousticScene.mics)) ctx.acousticScene.mics = [];
				nextScene = mutator(ctx.acousticScene) || ctx.acousticScene;
			}
			if (nextScene && ctx.engine && typeof ctx.engine.setScene === "function") {
				try {
					ctx.engine.setScene(nextScene);
				} catch (e) {}
			}
			return nextScene;
		}

		function emitPlacement(snap) {
			if (bus && typeof bus.emit === "function") {
				bus.emit("show:placement", {
					placement: deepClone(state.placement),
					state: snap
				});
			}
		}

		function placeSpeaker(speakerId, patch) {
			var ctx = getCtx();
			var p = (patch && typeof patch === "object") ? patch : {};
			var targetKey = String(speakerId || "");
			var updatedFoh = false;
			var updatedWedge = false;
			var swappedFohModel = null;

			// Determine placement flags and FOH speaker model synchronously before/outside
			// setAcousticScene (React queues updater callbacks asynchronously).
			var curSpeakers = (ctx && ctx.acousticScene && Array.isArray(ctx.acousticScene.speakers))
				? ctx.acousticScene.speakers
				: [];
			var matchedAnySync = false;
			for (var ci = 0; ci < curSpeakers.length; ci++) {
				var csp = curSpeakers[ci];
				if (!csp) continue;
				var cIsSub = /^sub/i.test(String(csp.id || ""));
				var cIsMatch = (csp.id === targetKey) ||
					(csp.speakerId === targetKey) ||
					(csp.bus === targetKey && !(targetKey === "LR" && cIsSub));
				if (!cIsMatch) continue;
				matchedAnySync = true;
				var nextSpkId = (p.speakerId !== undefined) ? resolveSpeakerId(p.speakerId, csp.speakerId) : csp.speakerId;
				if (csp.bus === "LR") {
					updatedFoh = true;
					if (!cIsSub && nextSpkId) swappedFohModel = nextSpkId;
				}
				if (MONITOR_BUS_SET[csp.bus] || /wedge/i.test(String(csp.id || ""))) {
					updatedWedge = true;
				}
			}
			if (!matchedAnySync && targetKey) {
				var syncBus = p.bus || (MONITOR_BUS_SET[targetKey] ? targetKey : "LR");
				var syncModel = resolveSpeakerId(p.speakerId || targetKey);
				if (syncBus === "LR") {
					updatedFoh = true;
					swappedFohModel = syncModel;
				} else if (MONITOR_BUS_SET[syncBus] || /wedge/i.test(targetKey)) {
					updatedWedge = true;
				}
			}
			if (p.speakerId !== undefined && !swappedFohModel && (targetKey === "LR" || updatedFoh)) {
				swappedFohModel = resolveSpeakerId(p.speakerId);
			}

			var nextScene = updateAcousticSceneWith(ctx, function (scene) {
				var speakers = scene.speakers;
				var matchedAny = false;
				for (var i = 0; i < speakers.length; i++) {
					var sp = speakers[i];
					if (!sp) continue;
					var isSub = /^sub/i.test(String(sp.id || ""));
					var isMatch = (sp.id === targetKey) ||
						(sp.speakerId === targetKey) ||
						(sp.bus === targetKey && !(targetKey === "LR" && isSub));
					if (!isMatch) continue;
					matchedAny = true;
					if (p.speakerId !== undefined) {
						sp.speakerId = resolveSpeakerId(p.speakerId, sp.speakerId);
					}
					if (p.pos && typeof p.pos === "object") {
						sp.pos = Object.assign({}, sp.pos || {}, deepClone(p.pos));
					}
					if (p.aim && typeof p.aim === "object") {
						sp.aim = Object.assign({}, sp.aim || {}, deepClone(p.aim));
					}
					if (isFiniteNum(p.powerW)) sp.powerW = p.powerW;
					if (isFiniteNum(p.gainDb)) sp.gainDb = p.gainDb;
				}
				if (!matchedAny && targetKey) {
					var newBus = p.bus || (MONITOR_BUS_SET[targetKey] ? targetKey : "LR");
					var resolvedModel = resolveSpeakerId(p.speakerId || targetKey);
					speakers.push({
						id: targetKey,
						name: p.name || targetKey,
						speakerId: resolvedModel,
						bus: newBus,
						pos: p.pos ? deepClone(p.pos) : { x: 0, y: 2.5, z: -4 },
						aim: p.aim ? deepClone(p.aim) : { az: 0, el: -10 },
						powerW: isFiniteNum(p.powerW) ? p.powerW : 25,
						gainDb: isFiniteNum(p.gainDb) ? p.gainDb : 0
					});
				}
				return scene;
			});

			if (updatedFoh) state.placement.fohPlaced = true;
			if (updatedWedge) state.placement.wedgesPlaced = true;
			if (swappedFohModel) state.placement.fohSpeakerId = swappedFohModel;
			state.placement.lastUpdatedAt = nowFn();
			var inspectCtx = (nextScene && ctx) ? Object.assign({}, ctx, { acousticScene: nextScene }) : ctx;
			state.rigInspection = inspectRigAndSources(inspectCtx);
			evaluateRpgObjectives({ forceEmit: true });
			var snap = getDerivedState();
			emitPlacement(snap);
			notify("show:placement");
			return snap;
		}

		function placeMic(stripId, patch) {
			var ctx = getCtx();
			var p = (patch && typeof patch === "object") ? patch : {};
			updateAcousticSceneWith(ctx, function (scene) {
				var mics = scene.mics;
				var found = null;
				for (var i = 0; i < mics.length; i++) {
					var m = mics[i];
					if (!m) continue;
					if ((typeof stripId === "number" && m.stripId === stripId) || (typeof stripId === "string" && m.id === stripId)) {
						found = m;
						break;
					}
				}
				if (!found) {
					var numCh = typeof stripId === "number" ? stripId : 0;
					found = {
						id: typeof stripId === "string" ? stripId : ("mic-" + numCh),
						micId: resolveMicId(p.micId || "sm58"),
						stripId: numCh,
						pos: { x: 0, y: 1.55, z: -5 },
						aim: { az: 180, el: 0 },
						sourceDistM: 0.1
					};
					mics.push(found);
				}
				if (p.micId !== undefined) found.micId = resolveMicId(p.micId);
				if (p.pos && typeof p.pos === "object") found.pos = Object.assign({}, found.pos || {}, deepClone(p.pos));
				if (p.aim && typeof p.aim === "object") found.aim = Object.assign({}, found.aim || {}, deepClone(p.aim));
				if (p.wornPosition !== undefined) found.wornPosition = p.wornPosition;
				if (isFiniteNum(p.sourceDistM)) found.sourceDistM = p.sourceDistM;
				return scene;
			});

			state.placement.micsPlaced = true;
			state.placement.lastUpdatedAt = nowFn();
			evaluateRpgObjectives({ forceEmit: true });
			var snap = getDerivedState();
			emitPlacement(snap);
			notify("show:placement");
			return snap;
		}

		function applyRecommendedPlacement(opts) {
			var o = (opts && typeof opts === "object") ? opts : {};
			var ctx = getCtx();
			var tpl = state.template;
			var requestedFoh = o.fohSpeakerId ? resolveSpeakerId(o.fohSpeakerId) : null;
			var tplWithFoh = requestedFoh && tpl ? Object.assign({}, tpl, { fohSpeakerId: requestedFoh }) : tpl;
			var finalFohId = requestedFoh;
			if (!finalFohId) {
				var previewRoom = (ctx && ctx.acousticScene && ctx.acousticScene.room) || (ctx && ctx.room) || {};
				var previewSpeakers = buildTemplateSpeakers(tplWithFoh, previewRoom);
				for (var sj = 0; sj < previewSpeakers.length; sj++) {
					if (previewSpeakers[sj] && previewSpeakers[sj].bus === "LR" && !/^sub/i.test(String(previewSpeakers[sj].id || ""))) {
						finalFohId = previewSpeakers[sj].speakerId;
						break;
					}
				}
			}

			var nextScene = updateAcousticSceneWith(ctx, function (scene) {
				var recSpeakers = buildTemplateSpeakers(tplWithFoh, scene.room);
				if (requestedFoh) {
					for (var si = 0; si < recSpeakers.length; si++) {
						if (recSpeakers[si] && recSpeakers[si].bus === "LR" && !/^sub/i.test(String(recSpeakers[si].id || ""))) {
							recSpeakers[si].speakerId = requestedFoh;
						}
					}
				}
				scene.speakers = recSpeakers;

				if (tpl && Array.isArray(tpl.inputs)) {
					var byStrip = {};
					for (var mi = 0; mi < scene.mics.length; mi++) {
						if (scene.mics[mi] && typeof scene.mics[mi].stripId === "number") {
							byStrip[scene.mics[mi].stripId] = mi;
						}
					}
					for (var ii = 0; ii < tpl.inputs.length; ii++) {
						var inp = tpl.inputs[ii];
						if (!inp) continue;
						var meta = resolveMicMeta(inp.micId || "");
						var pos = inp.stagePos ? deepClone(inp.stagePos) : { x: 0, y: 1.55, z: -5 };
						var aim = inp.pushToTalk ? { az: 180, el: -15 } : { az: 180, el: 0 };
						var sourceDistM = (meta.mic && meta.mic.worn) ? 0.14 : 0.1;
						var wornPosition = (meta.mic && meta.mic.worn) ? "chest" : undefined;
						if (meta.mic && meta.mic.worn && ns.acoustics && typeof ns.acoustics.wornMicDefaults === "function") {
							try {
								var wd = ns.acoustics.wornMicDefaults(meta.resolvedId, pos);
								if (wd && wd.position) pos = wd.position;
								if (wd && wd.aim && typeof wd.aim === "object") aim = deepClone(wd.aim);
								if (wd && isFiniteNum(wd.sourceDistM)) sourceDistM = wd.sourceDistM;
							} catch (e) {}
						}
						var micPatch = {
							id: "mic-" + inp.ch,
							micId: meta.resolvedId,
							stripId: inp.ch,
							pos: pos,
							aim: aim,
							sourceDistM: sourceDistM
						};
						if (wornPosition) micPatch.wornPosition = wornPosition;
						if (byStrip[inp.ch] !== undefined) {
							scene.mics[byStrip[inp.ch]] = Object.assign({}, scene.mics[byStrip[inp.ch]], micPatch);
						} else {
							scene.mics.push(micPatch);
						}
					}
				}
				return scene;
			});

			state.placement.fohPlaced = true;
			state.placement.wedgesPlaced = true;
			state.placement.micsPlaced = true;
			if (finalFohId) state.placement.fohSpeakerId = finalFohId;
			state.placement.lastUpdatedAt = nowFn();
			var inspectCtx = (nextScene && ctx) ? Object.assign({}, ctx, { acousticScene: nextScene }) : ctx;
			state.rigInspection = inspectRigAndSources(inspectCtx);

			pushNarrator("Narrator", "Recommended placement applied" + (finalFohId ? (" (FOH Mains: " + finalFohId + ")") : "") + ". FOH speakers, stage wedges, and active mics are positioned for soundcheck.", "placement");
			evaluateRpgObjectives({ forceEmit: true });
			var snap = getDerivedState();
			emitPlacement(snap);
			notify("show:placement");
			return snap;
		}

		function subscribe(fn) {
			if (typeof fn !== "function") return function () {};
			listeners.push(fn);
			return function () {
				var idx = listeners.indexOf(fn);
				if (idx >= 0) listeners.splice(idx, 1);
			};
		}

		var softkeyUnsub = null;
		function attachSoftKeyListener() {
			if (softkeyUnsub) {
				try { softkeyUnsub(); } catch (e) {}
				softkeyUnsub = null;
			}
			if (bus && typeof bus.on === "function") {
				softkeyUnsub = bus.on("show:softkey", function (payload) {
					handleSoftKey(payload);
				});
			}
		}
		function detachSoftKeyListener() {
			if (softkeyUnsub) {
				try { softkeyUnsub(); } catch (e) {}
				softkeyUnsub = null;
			}
		}
		attachSoftKeyListener();

		function dispose() {
			stopTimer();
			state.phaseCountdown = createIdlePhaseCountdown(state.countdownConfig.seconds);
			detachBusListeners();
			detachSoftKeyListener();
			listeners = [];
		}

		return {
			getState: getDerivedState,
			load: load,
			start: go,
			go: go,
			next: go,
			prev: prev,
			pause: pause,
			resume: resume,
			togglePause: togglePause,
			advancePhase: advancePhase,
			handleSoftKey: handleSoftKey,
			jumpTo: jumpTo,
			restart: restart,
			complete: complete,
			setMode: setMode,
			setManualMixMode: setManualMixMode,
			setPhaseCountdownConfig: setPhaseCountdownConfig,
			startPhaseCountdown: startPhaseCountdown,
			skipCountdown: skipCountdown,
			cancelCountdown: cancelCountdown,
			toggleChecklist: toggleChecklist,
			readMic: readMic,
			readNextMic: readNextMic,
			togglePtt: togglePtt,
			placeSpeaker: placeSpeaker,
			placeMic: placeMic,
			applyRecommendedPlacement: applyRecommendedPlacement,
			dismissToast: dismissToast,
			inspectRig: inspectRig,
			buildFromCurrentRig: buildFromCurrentRig,
			setAmbience: setAmbience,
			triggerScenario: triggerScenario,
			checkScenarios: checkScenarios,
			syncTemplate: syncTemplate,
			tick: tick,
			subscribe: subscribe,
			dispose: dispose
		};
	}

	var defaultRunner = null;
	function getRunner() {
		if (!defaultRunner) defaultRunner = createRunner();
		return defaultRunner;
	}

	var api = {
		SCHEMA: SCHEMA_VERSION,
		STORAGE_KEY: STORAGE_KEY,
		CUSTOM_LAYOUTS_STORAGE_KEY: CUSTOM_LAYOUTS_STORAGE_KEY,
		CUSTOM_RIG_TEMPLATE_ID: CUSTOM_RIG_TEMPLATE_ID,
		AMBIENCE_PROFILES: AMBIENCE_PROFILES,
		DEFAULT_AMBIENCE_LEVEL_DB: DEFAULT_AMBIENCE_LEVEL_DB,
		PHASE_META: PHASE_META,
		MIC_FALLBACKS: MIC_FALLBACKS,
		SPEAKER_FALLBACKS: SPEAKER_FALLBACKS,
		TEMPLATES: TEMPLATES,
		TEMPLATE_ORDER: TEMPLATE_ORDER,
		SCENARIOS: SCENARIOS,
		getTemplate: getTemplate,
		listTemplates: listTemplates,
		saveCustomLayout: saveCustomLayout,
		deleteCustomLayout: deleteCustomLayout,
		addCueToTemplate: addCueToTemplate,
		updateCueInTemplate: updateCueInTemplate,
		removeCueFromTemplate: removeCueFromTemplate,
		assignAudioToCue: assignAudioToCue,
		insertStemsIntoShow: insertStemsIntoShow,
		getTotalDurationSec: getTotalDurationSec,
		validateTemplate: validateTemplate,
		resolveMicId: resolveMicId,
		resolveMicMeta: resolveMicMeta,
		resolveSpeakerId: resolveSpeakerId,
		resolveSource: resolveSource,
		inspectRigAndSources: inspectRigAndSources,
		buildPracticeShowFromRig: buildPracticeShowFromRig,
		adaptTemplateToRig: adaptTemplateToRig,
		applyTemplate: applyTemplate,
		buildCueManualInstructions: buildCueManualInstructions,
		applyCueActions: applyCueActions,
		gradeCue: gradeCue,
		buildShowReport: buildShowReport,
		createRunner: createRunner,
		getRunner: getRunner,
		exportJson: exportJson,
		exportCsv: exportCsv,
		exportHtml: exportHtml,
		downloadExport: downloadExport,
		formatTime: formatTime
	};
	Object.defineProperty(api, "runner", {
		enumerable: true,
		get: getRunner
	});

	ns.show = api;
	ns.modules = ns.modules || {};
	ns.modules.show = api;
})(SF);
