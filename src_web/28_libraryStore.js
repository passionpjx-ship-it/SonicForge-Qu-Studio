// src_web/28_libraryStore.js — SonicForge Qu Studio v2.2 Custom Sound Library Store
// Merges 28 procedural factory sources (SF.sources.FACTORY) with user-owned samples,
// custom formant voices, multisample instruments, mic recordings, templates, and ZIP packs.
// Pure JS (no React/JSX, no import/export); safe in Node VM tests and browser ES-module bundles.
var SF = globalThis.SF = globalThis.SF || {};
SF.modules = SF.modules || {};
SF.library = SF.library || {};

(function initLibraryStore(L) {
	"use strict";

	var FALLBACK_STORAGE_KEY = "sonicforge_library_fallback_v1";
	var ANALYSIS_STORAGE_KEY = "sonicforge_library_analysis_v1";
	var VALID_KINDS = ["sample", "voice", "instrument", "procedural"];
	var VALID_CATEGORIES = ["vox", "drums", "bass", "inst", "fx", "noise", "other"];

	// Realistic 24-channel live band template covering strips 0..23 using valid SF.sources.FACTORY IDs
	// and SF.acoustics.MICS IDs. Names stay <= 6 ASCII chars for Allen & Heath Qu scribble strips.
	var LIVE_BAND_24_TEMPLATE = [
		{ ch: 0, name: "KickIn", cat: "drums", sourceId: "kick_punch", micId: "beta52a" },
		{ ch: 1, name: "KickSb", cat: "drums", sourceId: "kick_sub808", micId: "beta52a" },
		{ ch: 2, name: "SnrTop", cat: "drums", sourceId: "snare_studio", micId: "sm57" },
		{ ch: 3, name: "SnrBot", cat: "drums", sourceId: "snare_piccolo", micId: "sm57" },
		{ ch: 4, name: "HiHat", cat: "drums", sourceId: "hihat_8ths", micId: "km184" },
		{ ch: 5, name: "TomRk", cat: "drums", sourceId: "tom_rack", micId: "e604" },
		{ ch: 6, name: "TomFlr", cat: "drums", sourceId: "tom_floor", micId: "md421" },
		{ ch: 7, name: "Ride", cat: "drums", sourceId: "ride_cymbal", micId: "km184" },
		{ ch: 8, name: "OHKit", cat: "drums", sourceId: "drum_bus_groove", micId: "c414_cardioid" },
		{ ch: 9, name: "BassDI", cat: "bass", sourceId: "bass_fingered", micId: "sm7b" },
		{ ch: 10, name: "RockBs", cat: "bass", sourceId: "bass_pick_rock", micId: "md421" },
		{ ch: 11, name: "SubBs", cat: "bass", sourceId: "bass_sub_synth", micId: "sm7b" },
		{ ch: 12, name: "UpBass", cat: "bass", sourceId: "upright_pizz", micId: "u87_cardioid" },
		{ ch: 13, name: "AcGtr", cat: "inst", sourceId: "acoustic_guitar_strum", micId: "km184" },
		{ ch: 14, name: "ElGtr", cat: "inst", sourceId: "electric_guitar_crunch", micId: "r121" },
		{ ch: 15, name: "EPiano", cat: "inst", sourceId: "keys_epiano", micId: "c414_cardioid" },
		{ ch: 16, name: "Piano", cat: "inst", sourceId: "piano_grand_chords", micId: "c414_omni" },
		{ ch: 17, name: "Pad", cat: "inst", sourceId: "warm_pad_amaj7", micId: "c414_cardioid" },
		{ ch: 18, name: "Brass", cat: "inst", sourceId: "brass_stab", micId: "r121" },
		{ ch: 19, name: "String", cat: "inst", sourceId: "string_section", micId: "c414_fig8" },
		{ ch: 20, name: "VoxLd", cat: "vox", sourceId: "vox_lead_tenor", micId: "sm58" },
		{ ch: 21, name: "VoxHi", cat: "vox", sourceId: "vox_lead_soprano", micId: "beta58a" },
		{ ch: 22, name: "VoxSpk", cat: "vox", sourceId: "vox_baritone_spoken", micId: "audix_om7" },
		{ ch: 23, name: "Choir", cat: "vox", sourceId: "vox_choir_ensemble", micId: "u87_cardioid" }
	];

	function emitChanged(payload) {
		if (SF.bus && typeof SF.bus.emit === "function") {
			SF.bus.emit("library_changed", payload || {});
		}
	}

	function storageGet(key, fallback) {
		if (SF.storage && typeof SF.storage.getJson === "function") {
			return SF.storage.getJson(key, fallback);
		}
		try {
			if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
				var raw = localStorage.getItem(key);
				if (raw == null || raw === "") return fallback;
				return JSON.parse(raw);
			}
		} catch {}
		return fallback;
	}

	function storageSet(key, val) {
		if (SF.storage && typeof SF.storage.setJson === "function") {
			return SF.storage.setJson(key, val);
		}
		try {
			if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.setItem === "function") {
				localStorage.setItem(key, JSON.stringify(val));
				return true;
			}
		} catch {}
		return false;
	}

	function normalizeKind(kind) {
		var k = String(kind || "sample").trim().toLowerCase();
		return VALID_KINDS.indexOf(k) >= 0 ? k : "sample";
	}

	function normalizeCategory(cat) {
		var c = String(cat || "other").trim().toLowerCase();
		if (c === "mix") return "other";
		if (c === "keys" || c === "guitar") return "inst";
		return VALID_CATEGORIES.indexOf(c) >= 0 ? c : "other";
	}

	function normalizeTags(raw) {
		var arr = [];
		if (Array.isArray(raw)) arr = raw;
		else if (typeof raw === "string") arr = raw.split(",");
		var out = [];
		var seen = {};
		for (var i = 0; i < arr.length; i++) {
			var t = String(arr[i] == null ? "" : arr[i]).trim().slice(0, 48);
			if (!t) continue;
			var low = t.toLowerCase();
			if (seen[low]) continue;
			seen[low] = true;
			out.push(t);
			if (out.length >= 32) break;
		}
		return out;
	}

	function normalizeLoop(raw) {
		if (!raw || typeof raw !== "object") return { enabled: false, start: 0, end: 1 };
		var start = Number(raw.start);
		var end = Number(raw.end);
		if (!Number.isFinite(start) || start < 0) start = 0;
		if (!Number.isFinite(end) || end < 0) end = 1;
		if (end > 0 && end < start) end = start;
		return { enabled: Boolean(raw.enabled), start: start, end: end };
	}

	function stripExt(filename) {
		var s = String(filename || "").trim();
		if (!s) return "";
		return s.replace(/\.[^.\/\\]+$/, "").trim();
	}

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function isFiniteNumber(v) {
		return typeof v === "number" && Number.isFinite(v);
	}

	function genLocalId(prefix) {
		var p = prefix || "local";
		var rnd = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, "0");
		return p + "_" + Date.now().toString(36) + "_" + rnd;
	}

	// Never persist AudioBuffer or raw sample arrays into JSON / localStorage.
	function sanitizeMeta(item) {
		if (!item || typeof item !== "object") return null;
		var copy = {};
		var keys = Object.keys(item);
		for (var i = 0; i < keys.length; i++) {
			var k = keys[i];
			if (k === "buffer" || k === "audioBuffer" || k === "_blob" || k === "_bytes" || k === "left" || k === "right") {
				continue;
			}
			var val = item[k];
			if (k === "zones" && Array.isArray(val)) {
				copy.zones = val.map(function (z) { return sanitizeMeta(z); }).filter(Boolean);
			} else if (val && typeof val === "object" && typeof val.getChannelData === "function") {
				continue;
			} else {
				copy[k] = val;
			}
		}
		return copy;
	}

	function computePeaks(left, right, bins) {
		var count = Math.max(8, Math.min(512, Math.round(bins || 128)));
		var chL = left;
		var chR = right;
		if (left && typeof left.getChannelData === "function") {
			chL = left.getChannelData(0);
			chR = left.numberOfChannels > 1 ? left.getChannelData(1) : null;
		}
		var out = new Array(count);
		var len = chL && typeof chL.length === "number" ? chL.length : 0;
		if (len <= 0) {
			for (var z = 0; z < count; z++) out[z] = 0;
			return out;
		}
		var step = len / count;
		for (var b = 0; b < count; b++) {
			var s0 = Math.floor(b * step);
			var s1 = Math.max(s0 + 1, Math.min(len, Math.floor((b + 1) * step)));
			var peak = 0;
			var stride = Math.max(1, Math.floor((s1 - s0) / 64));
			for (var i = s0; i < s1; i += stride) {
				var al = Math.abs(chL[i] || 0);
				if (al > peak) peak = al;
				if (chR && i < chR.length) {
					var ar = Math.abs(chR[i] || 0);
					if (ar > peak) peak = ar;
				}
			}
			out[b] = Math.round(clamp(peak, 0, 1) * 1000) / 1000;
		}
		return out;
	}

	// Pure JS RIFF/WAVE PCM16 encoder (mono when right is null/omitted, stereo when right provided).
	function encodeWavPcm16(left, right, sampleRate) {
		var chL = left || new Float32Array(0);
		var hasRight = right != null && typeof right.length === "number" && right.length > 0;
		var numChannels = hasRight ? 2 : 1;
		var numFrames = hasRight ? Math.min(chL.length, right.length) : chL.length;
		var sr = Math.max(8000, Math.round(Number(sampleRate) || 48000));
		var bytesPerSample = 2;
		var blockAlign = numChannels * bytesPerSample;
		var byteRate = sr * blockAlign;
		var dataSize = numFrames * blockAlign;

		var buffer = new ArrayBuffer(44 + dataSize);
		var view = new DataView(buffer);

		function writeAscii(offset, text) {
			for (var i = 0; i < text.length; i++) {
				view.setUint8(offset + i, text.charCodeAt(i) & 0xff);
			}
		}

		writeAscii(0, "RIFF");
		view.setUint32(4, 36 + dataSize, true);
		writeAscii(8, "WAVE");
		writeAscii(12, "fmt ");
		view.setUint32(16, 16, true);           // PCM chunk size
		view.setUint16(20, 1, true);            // AudioFormat = 1 (PCM)
		view.setUint16(22, numChannels, true);
		view.setUint32(24, sr, true);
		view.setUint32(28, byteRate, true);
		view.setUint16(32, blockAlign, true);
		view.setUint16(34, 16, true);           // BitsPerSample
		writeAscii(36, "data");
		view.setUint32(40, dataSize, true);

		var pos = 44;
		for (var f = 0; f < numFrames; f++) {
			var sl = clamp(Number(chL[f]) || 0, -1, 1);
			var il = sl < 0 ? Math.round(sl * 32768) : Math.round(sl * 32767);
			view.setInt16(pos, clamp(il, -32768, 32767), true);
			pos += 2;
			if (hasRight) {
				var srVal = clamp(Number(right[f]) || 0, -1, 1);
				var ir = srVal < 0 ? Math.round(srVal * 32768) : Math.round(srVal * 32767);
				view.setInt16(pos, clamp(ir, -32768, 32767), true);
				pos += 2;
			}
		}
		return new Uint8Array(buffer);
	}

	async function readRawBytes(fileOrBytes) {
		if (!fileOrBytes) throw new TypeError("No audio data provided");
		if (fileOrBytes instanceof Uint8Array) return fileOrBytes;
		if (fileOrBytes instanceof ArrayBuffer) return new Uint8Array(fileOrBytes);
		if (ArrayBuffer.isView(fileOrBytes)) {
			return new Uint8Array(fileOrBytes.buffer, fileOrBytes.byteOffset, fileOrBytes.byteLength);
		}
		if (typeof fileOrBytes.arrayBuffer === "function") {
			var ab = await fileOrBytes.arrayBuffer();
			return new Uint8Array(ab);
		}
		throw new TypeError("Unsupported file or byte buffer input");
	}

	function inferAudioMime(fileOrBytes, fallbackMime) {
		if (fallbackMime) return String(fallbackMime);
		if (fileOrBytes && typeof fileOrBytes.type === "string" && fileOrBytes.type.trim()) {
			return fileOrBytes.type.trim().toLowerCase();
		}
		var name = fileOrBytes && typeof fileOrBytes.name === "string" ? fileOrBytes.name.toLowerCase() : "";
		if (name.endsWith(".mp3")) return "audio/mpeg";
		if (name.endsWith(".ogg")) return "audio/ogg";
		if (name.endsWith(".flac")) return "audio/flac";
		if (name.endsWith(".m4a")) return "audio/mp4";
		if (name.endsWith(".aac")) return "audio/aac";
		if (name.endsWith(".webm")) return "audio/webm";
		if (name.endsWith(".aif") || name.endsWith(".aiff")) return "audio/aiff";
		return "audio/wav";
	}

	async function decodeBytesInBrowser(bytes) {
		var AC = (typeof AudioContext === "function" && AudioContext)
			|| (typeof webkitAudioContext === "function" && webkitAudioContext)
			|| (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext));
		if (!AC) return null;
		var ctx = null;
		try {
			ctx = new AC();
			if (!ctx || typeof ctx.decodeAudioData !== "function") return null;
			var copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
			var decoded = await ctx.decodeAudioData(copy);
			return decoded || null;
		} catch {
			return null;
		} finally {
			if (ctx && typeof ctx.close === "function") {
				try { ctx.close(); } catch {}
			}
		}
	}

	function analyzeDecodedBuffer(decoded, name) {
		if (!decoded) return null;
		var left = null;
		var right = null;
		var sr = 48000;
		var channels = 1;
		var durationSec = 0;

		if (typeof decoded.getChannelData === "function") {
			left = decoded.getChannelData(0);
			channels = decoded.numberOfChannels || 1;
			right = channels > 1 ? decoded.getChannelData(1) : left;
			sr = decoded.sampleRate || 48000;
			durationSec = isFiniteNumber(decoded.duration) ? decoded.duration : (left.length / sr);
		} else if (decoded.left) {
			left = decoded.left;
			right = decoded.right || decoded.left;
			channels = decoded.right ? 2 : 1;
			sr = decoded.sampleRate || 48000;
			durationSec = left.length / sr;
		} else {
			return null;
		}

		var out = {
			durationSec: Math.round(durationSec * 10000) / 10000,
			sampleRate: Math.round(sr),
			channels: channels,
			peaks: computePeaks(left, channels > 1 ? right : null, 128)
		};

		if (SF.dsp && typeof SF.dsp.analyzeAudioProfile === "function") {
			try {
				var prof = SF.dsp.analyzeAudioProfile(left, right, name || "sample", sr);
				if (prof && typeof prof === "object") {
					var cleanBands = Array.isArray(prof.bands) ? prof.bands : (Array.isArray(prof.bandDb) ? prof.bandDb : null);
					out.profile10 = {
						name: prof.name || name || "sample",
						lufs: isFiniteNumber(prof.lufs) ? Math.round(prof.lufs * 10) / 10 : undefined,
						crestDb: isFiniteNumber(prof.crestDb) ? Math.round(prof.crestDb * 10) / 10 : undefined,
						bands: cleanBands
					};
				}
			} catch {}
		}
		return out;
	}

	function parseWavHeaderBasic(bytes) {
		if (!bytes || bytes.length < 44) return null;
		try {
			var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
			var riff = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
			var wave = String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11));
			if (riff !== "RIFF" || wave !== "WAVE") return null;
			var pos = 12;
			var channels = 0;
			var sampleRate = 0;
			var byteRate = 0;
			var dataSize = 0;
			while (pos + 8 <= bytes.length) {
				var cid = String.fromCharCode(dv.getUint8(pos), dv.getUint8(pos + 1), dv.getUint8(pos + 2), dv.getUint8(pos + 3));
				var csz = dv.getUint32(pos + 4, true);
				if (cid === "fmt " && csz >= 16 && pos + 24 <= bytes.length) {
					channels = dv.getUint16(pos + 10, true);
					sampleRate = dv.getUint32(pos + 12, true);
					byteRate = dv.getUint32(pos + 16, true);
				} else if (cid === "data") {
					dataSize = Math.min(csz, Math.max(0, bytes.length - (pos + 8)));
				}
				pos += 8 + csz + (csz & 1);
			}
			if (sampleRate > 0 && channels > 0 && byteRate > 0) {
				return {
					sampleRate: sampleRate,
					channels: channels,
					durationSec: Math.round((dataSize / byteRate) * 10000) / 10000
				};
			}
		} catch {}
		return null;
	}

	function shouldFallbackOffline(err) {
		if (!err) return true;
		if (typeof err.status === "number") {
			return err.status >= 500 || err.status === 0;
		}
		return true;
	}

	// Internal reactive store state
	var _localBlobs = new Map();
	var _analysisById = storageGet(ANALYSIS_STORAGE_KEY, {});
	if (!_analysisById || typeof _analysisById !== "object" || Array.isArray(_analysisById)) {
		_analysisById = {};
	}
	var _initialFallback = storageGet(FALLBACK_STORAGE_KEY, []);
	var state = {
		userItems: Array.isArray(_initialFallback) ? _initialFallback.map(sanitizeMeta).filter(Boolean) : [],
		offline: false,
		loaded: false,
		loading: false,
		lastError: null
	};

	function persistFallback() {
		var clean = state.userItems.map(sanitizeMeta).filter(Boolean);
		storageSet(FALLBACK_STORAGE_KEY, clean);
	}

	function persistAnalysis() {
		var keys = Object.keys(_analysisById);
		if (keys.length > 200) {
			var keep = {};
			for (var i = keys.length - 200; i < keys.length; i++) keep[keys[i]] = _analysisById[keys[i]];
			_analysisById = keep;
		}
		storageSet(ANALYSIS_STORAGE_KEY, _analysisById);
	}

	function enrichUserItem(raw) {
		var clean = sanitizeMeta(raw);
		if (!clean) return null;
		clean.isFactory = false;
		clean.tags = Array.isArray(clean.tags) ? clean.tags : [];
		clean.zones = Array.isArray(clean.zones) ? clean.zones : [];
		if (clean.gainDb === undefined) clean.gainDb = 0;
		if (!clean.loop) clean.loop = { enabled: clean.kind === "sample", start: 0, end: 1 };
		var an = _analysisById[clean.id];
		if (an && typeof an === "object") {
			if (clean.durationSec === undefined && isFiniteNumber(an.durationSec)) clean.durationSec = an.durationSec;
			if (clean.sampleRate === undefined && isFiniteNumber(an.sampleRate)) clean.sampleRate = an.sampleRate;
			if (clean.channels === undefined && isFiniteNumber(an.channels)) clean.channels = an.channels;
			if (!clean.peaks && Array.isArray(an.peaks)) clean.peaks = an.peaks;
			if (!clean.profile10 && an.profile10) clean.profile10 = an.profile10;
		}
		return clean;
	}

	function saveAnalysis(id, info) {
		if (!id || !info) return;
		_analysisById[id] = {
			durationSec: info.durationSec,
			sampleRate: info.sampleRate,
			channels: info.channels,
			peaks: Array.isArray(info.peaks) ? info.peaks : undefined,
			profile10: info.profile10 || undefined
		};
		persistAnalysis();
	}

	function upsertUserItem(item) {
		var enriched = enrichUserItem(item);
		if (!enriched) return null;
		var idx = -1;
		for (var i = 0; i < state.userItems.length; i++) {
			if (state.userItems[i] && state.userItems[i].id === enriched.id) {
				idx = i;
				break;
			}
		}
		if (idx >= 0) state.userItems[idx] = enriched;
		else state.userItems.unshift(enriched);
		return enriched;
	}

	function getFactoryItems() {
		var rawList = (SF.sources && Array.isArray(SF.sources.FACTORY)) ? SF.sources.FACTORY : [];
		return rawList.map(function (f) {
			return {
				id: f.id,
				kind: f.kind || "procedural",
				name: f.name || f.id,
				category: f.category || "other",
				engine: f.engine,
				params: f.params || {},
				defaultNote: f.defaultNote,
				description: f.description || "",
				tags: [f.category || "other", f.engine || "procedural"].filter(Boolean),
				gainDb: 0,
				loop: { enabled: true, start: 0, end: 1 },
				zones: [],
				isFactory: true
			};
		});
	}

	function list(filter) {
		var f = filter && typeof filter === "object" ? filter : {};
		var includeUser = f.includeUser !== false;
		var includeFactory = f.includeFactory !== false;
		var kindF = String(f.kind || "").trim().toLowerCase();
		var catF = String(f.category || "").trim().toLowerCase();
		var tagF = String(f.tag || "").trim().toLowerCase();
		var qF = String(f.q || "").trim().toLowerCase();
		if (kindF === "all") kindF = "";
		if (catF === "all") catF = "";

		var merged = [];
		if (includeUser) {
			for (var u = 0; u < state.userItems.length; u++) {
				merged.push(enrichUserItem(state.userItems[u]));
			}
		}
		if (includeFactory) {
			var fac = getFactoryItems();
			for (var k = 0; k < fac.length; k++) merged.push(fac[k]);
		}

		return merged.filter(function (it) {
			if (!it) return false;
			if (kindF && String(it.kind || "").toLowerCase() !== kindF) return false;
			if (catF && String(it.category || "").toLowerCase() !== catF) return false;
			if (tagF) {
				var hasTag = Array.isArray(it.tags) && it.tags.some(function (t) {
					return String(t).toLowerCase() === tagF;
				});
				if (!hasTag) return false;
			}
			if (qF) {
				var hay = [
					it.name || "",
					it.id || "",
					it.kind || "",
					it.category || "",
					it.engine || "",
					it.description || "",
					Array.isArray(it.tags) ? it.tags.join(" ") : ""
				].join(" ").toLowerCase();
				if (hay.indexOf(qF) < 0) return false;
			}
			return true;
		});
	}

	function getItem(id) {
		if (!id) return null;
		var userFound = state.userItems.find(function (x) { return x && x.id === id; });
		if (userFound) return enrichUserItem(userFound);
		var fac = getFactoryItems().find(function (x) { return x && x.id === id; });
		return fac || null;
	}

	function getState() {
		return {
			offline: state.offline,
			loaded: state.loaded,
			loading: state.loading,
			lastError: state.lastError,
			userCount: state.userItems.length,
			factoryCount: getFactoryItems().length
		};
	}

	async function refresh() {
		state.loading = true;
		state.lastError = null;
		try {
			if (!SF.api || typeof SF.api.json !== "function") {
				throw new Error("SF.api unavailable");
			}
			var res = await SF.api.json("GET", "/api/library");
			var items = (res && Array.isArray(res.items)) ? res.items : [];
			state.userItems = items.map(enrichUserItem).filter(Boolean);
			state.offline = false;
			state.loaded = true;
			persistFallback();
			emitChanged({ offline: false, count: state.userItems.length });
			return list();
		} catch (err) {
			var fallback = storageGet(FALLBACK_STORAGE_KEY, []);
			state.userItems = Array.isArray(fallback) ? fallback.map(enrichUserItem).filter(Boolean) : [];
			state.offline = true;
			state.loaded = true;
			state.lastError = err && err.message ? err.message : String(err);
			emitChanged({ offline: true, count: state.userItems.length, error: state.lastError });
			return list();
		} finally {
			state.loading = false;
		}
	}

	async function uploadAudioFile(fileOrBytes, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var bytes = await readRawBytes(fileOrBytes);
		var mime = inferAudioMime(fileOrBytes, o.mime);
		var fileName = fileOrBytes && typeof fileOrBytes.name === "string" ? fileOrBytes.name : "";
		var name = String(o.name || stripExt(fileName) || "Uploaded Sample").trim().slice(0, 160);
		var kind = normalizeKind(o.kind || "sample");
		var category = normalizeCategory(o.category || "other");
		var tags = normalizeTags(o.tags);
		var gainDb = isFiniteNumber(Number(o.gainDb)) ? Number(o.gainDb) : 0;
		var rootNote = (o.rootNote !== undefined && o.rootNote !== null && o.rootNote !== "") ? clamp(Math.round(Number(o.rootNote)), 0, 127) : null;
		var loopCfg = o.loop ? normalizeLoop(o.loop) : null;

		var wavInfo = parseWavHeaderBasic(bytes);
		var decoded = await decodeBytesInBrowser(bytes);
		var analysis = analyzeDecodedBuffer(decoded, name);

		var headers = {
			"Content-Type": mime,
			"X-SF-Name": encodeURIComponent(name),
			"X-SF-Kind": kind,
			"X-SF-Category": category,
			"X-SF-Tags": encodeURIComponent(tags.join(",")),
			"X-SF-Gain-Db": String(gainDb)
		};
		if (rootNote !== null && Number.isFinite(rootNote)) {
			headers["X-SF-Root-Note"] = String(rootNote);
		}

		try {
			var res = await SF.api.upload("POST", "/api/library", bytes, headers);
			var item = res && res.item ? res.item : res;
			if (!item || !item.id) throw new Error("Server returned invalid library item");
			if (loopCfg) {
				try {
					var patched = await SF.api.json("PATCH", "/api/library/" + encodeURIComponent(item.id), { loop: loopCfg });
					if (patched && patched.item) item = patched.item;
					else item.loop = loopCfg;
				} catch {
					item.loop = loopCfg;
				}
			}
			if (analysis) saveAnalysis(item.id, analysis);
			else if (wavInfo) saveAnalysis(item.id, wavInfo);
			state.offline = false;
			state.lastError = null;
			var saved = upsertUserItem(item);
			persistFallback();
			emitChanged({ action: "upload", item: saved, offline: false });
			return saved;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			var now = new Date().toISOString();
			var localId = genLocalId("lib_local");
			var localItem = {
				id: localId,
				kind: kind,
				name: name,
				category: category,
				tags: tags,
				mime: mime,
				bytes: bytes.byteLength,
				gainDb: gainDb,
				loop: loopCfg || { enabled: true, start: 0, end: 1 },
				zones: [],
				createdAt: now,
				updatedAt: now,
				offlineOnly: true
			};
			if (rootNote !== null && Number.isFinite(rootNote)) localItem.rootNote = rootNote;
			if (analysis) {
				localItem.durationSec = analysis.durationSec;
				localItem.sampleRate = analysis.sampleRate;
				localItem.channels = analysis.channels;
				saveAnalysis(localId, analysis);
			} else if (wavInfo) {
				localItem.durationSec = wavInfo.durationSec;
				localItem.sampleRate = wavInfo.sampleRate;
				localItem.channels = wavInfo.channels;
				saveAnalysis(localId, wavInfo);
			}
			_localBlobs.set(localId, bytes);
			state.offline = true;
			state.lastError = err && err.message ? err.message : String(err);
			var savedLocal = upsertUserItem(localItem);
			persistFallback();
			emitChanged({ action: "upload", item: savedLocal, offline: true });
			return savedLocal;
		}
	}

	async function createVoice(spec) {
		var s = spec && typeof spec === "object" ? spec : {};
		var name = String(s.name || "Custom Voice").trim().slice(0, 160);
		var category = normalizeCategory(s.category || "vox");
		var tags = normalizeTags(s.tags || ["voice", "custom"]);
		var gainDb = isFiniteNumber(Number(s.gainDb)) ? Number(s.gainDb) : 0;
		var vowelsRaw = Array.isArray(s.vowels)
			? s.vowels
			: String(s.vowels || "a,e,i,o,u").split(/[\s,]+/);
		var vowels = vowelsRaw.map(function (v) { return String(v).trim().toLowerCase(); }).filter(function (v) {
			return v === "a" || v === "e" || v === "i" || v === "o" || v === "u";
		});
		if (vowels.length === 0) vowels = ["a", "e", "i", "o", "u"];
		var params = {
			vowels: vowels,
			formantShift: clamp(Number(s.formantShift) || 1.0, 0.5, 2.0),
			pitchHz: clamp(Number(s.pitchHz) || 220, 55, 1200),
			vibratoHz: clamp(s.vibratoHz != null ? Number(s.vibratoHz) : 5.2, 0, 12),
			vibratoCents: clamp(s.vibratoCents != null ? Number(s.vibratoCents) : 22, 0, 100),
			breathiness: clamp(s.breathiness != null ? Number(s.breathiness) : 0.16, 0, 0.8),
			melodySemis: Array.isArray(s.melodySemis) && s.melodySemis.length > 0 ? s.melodySemis.map(Number) : [0, 3, 5, 3, 0],
			spoken: Boolean(s.spoken)
		};
		var payload = {
			kind: "voice",
			name: name,
			category: category,
			tags: tags,
			gainDb: gainDb,
			mime: "application/json",
			loop: normalizeLoop(s.loop || { enabled: true, start: 0, end: 1 }),
			procedural: { engine: "formant_voice", params: params }
		};

		try {
			var res = await SF.api.json("POST", "/api/library", payload);
			var item = res && res.item ? res.item : res;
			state.offline = false;
			state.lastError = null;
			var saved = upsertUserItem(item);
			persistFallback();
			emitChanged({ action: "create_voice", item: saved, offline: false });
			return saved;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			var now = new Date().toISOString();
			var localItem = {
				...payload,
				id: genLocalId("vox_local"),
				bytes: 0,
				zones: [],
				createdAt: now,
				updatedAt: now,
				offlineOnly: true
			};
			state.offline = true;
			state.lastError = err && err.message ? err.message : String(err);
			var savedLocal = upsertUserItem(localItem);
			persistFallback();
			emitChanged({ action: "create_voice", item: savedLocal, offline: true });
			return savedLocal;
		}
	}

	async function createInstrument(spec) {
		var s = spec && typeof spec === "object" ? spec : {};
		var name = String(s.name || "Custom Instrument").trim().slice(0, 160);
		var category = normalizeCategory(s.category || "inst");
		var tags = normalizeTags(s.tags || ["instrument", "custom"]);
		var gainDb = isFiniteNumber(Number(s.gainDb)) ? Number(s.gainDb) : 0;
		var rootNote = clamp(Math.round(Number(s.rootNote != null ? s.rootNote : 60)), 0, 127);
		var engine = String(s.engine || "custom").trim() || "custom";
		var params = (s.params && typeof s.params === "object") ? s.params : {};
		var payload = {
			kind: "instrument",
			name: name,
			category: category,
			tags: tags,
			gainDb: gainDb,
			rootNote: rootNote,
			mime: "application/json",
			loop: normalizeLoop(s.loop || { enabled: false, start: 0, end: 1 }),
			procedural: { engine: engine, params: params }
		};

		try {
			var res = await SF.api.json("POST", "/api/library", payload);
			var item = res && res.item ? res.item : res;
			state.offline = false;
			state.lastError = null;
			var saved = upsertUserItem(item);
			persistFallback();
			emitChanged({ action: "create_instrument", item: saved, offline: false });
			return saved;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			var now = new Date().toISOString();
			var localItem = {
				...payload,
				id: genLocalId("inst_local"),
				bytes: 0,
				zones: [],
				createdAt: now,
				updatedAt: now,
				offlineOnly: true
			};
			state.offline = true;
			state.lastError = err && err.message ? err.message : String(err);
			var savedLocal = upsertUserItem(localItem);
			persistFallback();
			emitChanged({ action: "create_instrument", item: savedLocal, offline: true });
			return savedLocal;
		}
	}

	async function addZone(itemId, fileOrBytes, opts) {
		if (!itemId) throw new TypeError("addZone requires itemId");
		var o = opts && typeof opts === "object" ? opts : {};
		var bytes = await readRawBytes(fileOrBytes);
		var mime = inferAudioMime(fileOrBytes, o.mime);
		var rootNote = clamp(Math.round(Number(o.rootNote != null ? o.rootNote : 60)), 0, 127);
		var noteLo = clamp(Math.round(Number(o.noteLo != null ? o.noteLo : rootNote)), 0, 127);
		var noteHi = clamp(Math.round(Number(o.noteHi != null ? o.noteHi : rootNote)), 0, 127);
		if (noteLo > noteHi) {
			var tmp = noteLo; noteLo = noteHi; noteHi = tmp;
		}
		var headers = {
			"Content-Type": mime,
			"X-SF-Root-Note": String(rootNote),
			"X-SF-Note-Lo": String(noteLo),
			"X-SF-Note-Hi": String(noteHi)
		};

		try {
			var res = await SF.api.upload("POST", "/api/library/" + encodeURIComponent(itemId) + "/zone", bytes, headers);
			if (res && res.item) upsertUserItem(res.item);
			state.offline = false;
			state.lastError = null;
			persistFallback();
			emitChanged({ action: "add_zone", itemId: itemId, zone: res ? res.zone : null, offline: false });
			return res;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			var target = state.userItems.find(function (x) { return x && x.id === itemId; });
			if (!target) throw err;
			var zid = genLocalId("z_local");
			var zone = {
				id: zid,
				rootNote: rootNote,
				noteLo: noteLo,
				noteHi: noteHi,
				bytes: bytes.byteLength,
				mime: mime
			};
			target.zones = Array.isArray(target.zones) ? target.zones.concat([zone]) : [zone];
			target.updatedAt = new Date().toISOString();
			_localBlobs.set(zid, bytes);
			state.offline = true;
			state.lastError = err && err.message ? err.message : String(err);
			persistFallback();
			emitChanged({ action: "add_zone", itemId: itemId, zone: zone, offline: true });
			return { ok: true, zone: zone, item: enrichUserItem(target) };
		}
	}

	async function deleteZone(itemId, zoneId) {
		if (!itemId || !zoneId) throw new TypeError("deleteZone requires itemId and zoneId");
		try {
			var res = await SF.api.json(
				"DELETE",
				"/api/library/" + encodeURIComponent(itemId) + "/zone/" + encodeURIComponent(zoneId)
			);
			_localBlobs.delete(zoneId);
			if (res && res.item) upsertUserItem(res.item);
			state.offline = false;
			persistFallback();
			emitChanged({ action: "delete_zone", itemId: itemId, zoneId: zoneId, offline: false });
			return res;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			var target = state.userItems.find(function (x) { return x && x.id === itemId; });
			if (!target) throw err;
			target.zones = (target.zones || []).filter(function (z) { return z && z.id !== zoneId; });
			target.updatedAt = new Date().toISOString();
			_localBlobs.delete(zoneId);
			state.offline = true;
			persistFallback();
			emitChanged({ action: "delete_zone", itemId: itemId, zoneId: zoneId, offline: true });
			return { ok: true, id: itemId, zoneId: zoneId, item: enrichUserItem(target) };
		}
	}

	async function updateItem(id, patch) {
		if (!id) throw new TypeError("updateItem requires id");
		var cleanPatch = sanitizeMeta(patch) || {};
		delete cleanPatch.peaks;
		delete cleanPatch.profile10;
		delete cleanPatch.isFactory;
		delete cleanPatch.offlineOnly;
		if ("category" in cleanPatch) cleanPatch.category = normalizeCategory(cleanPatch.category);
		if ("kind" in cleanPatch) cleanPatch.kind = normalizeKind(cleanPatch.kind);
		if ("tags" in cleanPatch) cleanPatch.tags = normalizeTags(cleanPatch.tags);
		if ("loop" in cleanPatch && cleanPatch.loop !== null) cleanPatch.loop = normalizeLoop(cleanPatch.loop);

		try {
			var res = await SF.api.json("PATCH", "/api/library/" + encodeURIComponent(id), cleanPatch);
			var item = res && res.item ? res.item : res;
			state.offline = false;
			state.lastError = null;
			var saved = upsertUserItem(item);
			persistFallback();
			emitChanged({ action: "update", item: saved, offline: false });
			return saved;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			var target = state.userItems.find(function (x) { return x && x.id === id; });
			if (!target) throw err;
			var updated = Object.assign({}, target, cleanPatch, { updatedAt: new Date().toISOString() });
			state.offline = true;
			state.lastError = err && err.message ? err.message : String(err);
			var savedLocal = upsertUserItem(updated);
			persistFallback();
			emitChanged({ action: "update", item: savedLocal, offline: true });
			return savedLocal;
		}
	}

	async function deleteItem(id) {
		if (!id) throw new TypeError("deleteItem requires id");
		try {
			await SF.api.json("DELETE", "/api/library/" + encodeURIComponent(id));
			state.offline = false;
			state.lastError = null;
		} catch (err) {
			if (!shouldFallbackOffline(err)) throw err;
			state.offline = true;
			state.lastError = err && err.message ? err.message : String(err);
		}
		state.userItems = state.userItems.filter(function (x) { return x && x.id !== id; });
		delete _analysisById[id];
		_localBlobs.delete(id);
		persistAnalysis();
		persistFallback();
		emitChanged({ action: "delete", id: id, offline: state.offline });
		return { ok: true, id: id };
	}

	// ---- Microphone / Input sample recorder ----
	var _recSession = null;

	function concatFloat32(chunks) {
		var total = 0;
		for (var i = 0; i < chunks.length; i++) total += chunks[i].length;
		var out = new Float32Array(total);
		var off = 0;
		for (var j = 0; j < chunks.length; j++) {
			out.set(chunks[j], off);
			off += chunks[j].length;
		}
		return out;
	}

	function stopStreamTracks(stream) {
		if (!stream || typeof stream.getTracks !== "function") return;
		var tracks = stream.getTracks();
		for (var i = 0; i < tracks.length; i++) {
			try { tracks[i].stop(); } catch {}
		}
	}

	function isRecordingMic() {
		return Boolean(_recSession);
	}

	async function startMicRecording(opts) {
		if (_recSession) throw new Error("Microphone recording is already active.");
		if (typeof navigator === "undefined" || !navigator || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
			throw new Error("Microphone recording is unavailable in this browser or context (requires mediaDevices.getUserMedia).");
		}
		var stream;
		try {
			stream = await navigator.mediaDevices.getUserMedia({ audio: true });
		} catch (err) {
			var name = err && err.name ? err.name : "";
			if (name === "NotFoundError" || name === "DevicesNotFoundError") {
				throw new Error("No microphone or audio input device was detected.");
			}
			if (name === "NotAllowedError" || name === "PermissionDeniedError") {
				throw new Error("Microphone access permission was denied.");
			}
			throw new Error("Could not open microphone: " + (err && err.message ? err.message : String(err)));
		}

		var AC = (typeof AudioContext === "function" && AudioContext)
			|| (typeof webkitAudioContext === "function" && webkitAudioContext)
			|| (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext));

		if (AC) {
			try {
				var ctx = new AC();
				if (ctx.state === "suspended" && typeof ctx.resume === "function") {
					try { await ctx.resume(); } catch {}
				}
				if (typeof ctx.createMediaStreamSource === "function" && typeof ctx.createScriptProcessor === "function") {
					var src = ctx.createMediaStreamSource(stream);
					var wantStereo = Boolean(opts && opts.stereo);
					var proc = ctx.createScriptProcessor(4096, wantStereo ? 2 : 1, 1);
					var leftChunks = [];
					var rightChunks = [];
					proc.onaudioprocess = function (ev) {
						var ib = ev.inputBuffer;
						if (!ib) return;
						leftChunks.push(new Float32Array(ib.getChannelData(0)));
						if (wantStereo && ib.numberOfChannels > 1) {
							rightChunks.push(new Float32Array(ib.getChannelData(1)));
						}
					};
					var muteGain = ctx.createGain();
					muteGain.gain.value = 0;
					src.connect(proc);
					proc.connect(muteGain);
					muteGain.connect(ctx.destination);
					_recSession = {
						mode: "pcm",
						stream: stream,
						ctx: ctx,
						src: src,
						proc: proc,
						muteGain: muteGain,
						leftChunks: leftChunks,
						rightChunks: rightChunks,
						sampleRate: ctx.sampleRate || 48000,
						startedAt: Date.now()
					};
					return { ok: true, mode: "pcm", sampleRate: _recSession.sampleRate };
				}
				try { ctx.close(); } catch {}
			} catch {
				// Fall through to MediaRecorder
			}
		}

		if (typeof MediaRecorder === "function") {
			var chunks = [];
			var mr = new MediaRecorder(stream);
			mr.ondataavailable = function (ev) {
				if (ev && ev.data && ev.data.size > 0) chunks.push(ev.data);
			};
			mr.start();
			_recSession = {
				mode: "media_recorder",
				stream: stream,
				recorder: mr,
				chunks: chunks,
				startedAt: Date.now()
			};
			return { ok: true, mode: "media_recorder", mime: mr.mimeType || "audio/webm" };
		}

		stopStreamTracks(stream);
		throw new Error("Neither WebAudio capture nor MediaRecorder is supported in this browser.");
	}

	async function stopMicRecording() {
		var sess = _recSession;
		if (!sess) throw new Error("No active microphone recording.");
		_recSession = null;

		if (sess.mode === "pcm") {
			try { sess.proc.disconnect(); } catch {}
			try { sess.src.disconnect(); } catch {}
			try { sess.muteGain.disconnect(); } catch {}
			stopStreamTracks(sess.stream);
			if (sess.ctx && typeof sess.ctx.close === "function") {
				try { await sess.ctx.close(); } catch {}
			}
			var left = concatFloat32(sess.leftChunks);
			var right = sess.rightChunks.length > 0 ? concatFloat32(sess.rightChunks) : null;
			var bytes = encodeWavPcm16(left, right, sess.sampleRate);
			var analysis = analyzeDecodedBuffer({ left: left, right: right || undefined, sampleRate: sess.sampleRate }, "Mic Recording");
			return {
				bytes: bytes,
				mime: "audio/wav",
				sampleRate: sess.sampleRate,
				channels: right ? 2 : 1,
				durationSec: Math.round((left.length / sess.sampleRate) * 10000) / 10000,
				peaks: analysis ? analysis.peaks : computePeaks(left, right, 128),
				profile10: analysis ? analysis.profile10 : null,
				left: left,
				right: right
			};
		}

		var mr = sess.recorder;
		var blob = await new Promise(function (resolve, reject) {
			mr.onstop = function () {
				resolve(new Blob(sess.chunks, { type: mr.mimeType || "audio/webm" }));
			};
			mr.onerror = function (ev) {
				reject((ev && ev.error) || new Error("MediaRecorder failed"));
			};
			try { mr.stop(); } catch (err) { reject(err); }
		});
		stopStreamTracks(sess.stream);
		var rawBytes = new Uint8Array(await blob.arrayBuffer());
		var decoded = await decodeBytesInBrowser(rawBytes);
		if (decoded) {
			var dl = decoded.getChannelData(0);
			var dr = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
			var wavBytes = encodeWavPcm16(dl, dr, decoded.sampleRate);
			var decAnalysis = analyzeDecodedBuffer(decoded, "Mic Recording");
			return {
				bytes: wavBytes,
				mime: "audio/wav",
				sampleRate: decoded.sampleRate,
				channels: dr ? 2 : 1,
				durationSec: decAnalysis ? decAnalysis.durationSec : decoded.duration,
				peaks: decAnalysis ? decAnalysis.peaks : [],
				profile10: decAnalysis ? decAnalysis.profile10 : null
			};
		}
		return {
			bytes: rawBytes,
			mime: blob.type || "audio/webm",
			durationSec: Math.round(((Date.now() - sess.startedAt) / 1000) * 100) / 100,
			peaks: [],
			profile10: null
		};
	}

	// ---- Resolve, Audition & Strip Assignment ----
	function isProceduralDescriptor(item) {
		if (!item || typeof item !== "object") return false;
		if (item.kind === "procedural") return true;
		if (item.kind === "voice" && !item.bytes && (item.procedural || item.engine)) return true;
		if (item.kind === "instrument" && (!Array.isArray(item.zones) || item.zones.length === 0) && (item.procedural || item.engine)) {
			return true;
		}
		return false;
	}

	async function decodeLocalBytes(bytes, audioCtx) {
		var ctx = audioCtx;
		var created = false;
		var AC = (typeof AudioContext === "function" && AudioContext)
			|| (typeof webkitAudioContext === "function" && webkitAudioContext)
			|| (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext));
		if (!ctx && AC) {
			ctx = new AC();
			created = true;
		}
		if (ctx && typeof ctx.decodeAudioData === "function") {
			try {
				var copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
				return await ctx.decodeAudioData(copy);
			} finally {
				if (created && typeof ctx.close === "function") {
					try { ctx.close(); } catch {}
				}
			}
		}
		return null;
	}

	async function resolveToSourceSpec(item, opts) {
		if (!item || typeof item !== "object") throw new TypeError("Library item required");
		if (isProceduralDescriptor(item)) {
			var proc = item.procedural || {};
			return {
				id: item.id,
				name: item.name,
				kind: "procedural",
				category: item.category || "other",
				engine: proc.engine || item.engine || (item.kind === "voice" ? "formant_voice" : "warm_pad"),
				params: proc.params || item.params || {},
				gainDb: isFiniteNumber(item.gainDb) ? item.gainDb : 0,
				loop: normalizeLoop(item.loop || { enabled: true, start: 0, end: 1 })
			};
		}

		// Offline cached bytes fallback
		if (item.offlineOnly && _localBlobs.has(item.id)) {
			var decodedLocal = await decodeLocalBytes(_localBlobs.get(item.id), opts && opts.audioContext);
			return {
				id: item.id,
				name: item.name,
				kind: "buffer",
				category: item.category || "other",
				buffer: decodedLocal || undefined,
				sampleRate: decodedLocal ? decodedLocal.sampleRate : (item.sampleRate || 48000),
				rootNote: item.rootNote,
				loop: normalizeLoop(item.loop || { enabled: true, start: 0, end: 1 }),
				gainDb: isFiniteNumber(item.gainDb) ? item.gainDb : 0
			};
		}

		if (item.kind === "instrument" && Array.isArray(item.zones) && item.zones.length > 0 && item.offlineOnly) {
			var localZones = [];
			for (var zi = 0; zi < item.zones.length; zi++) {
				var z = item.zones[zi];
				if (!_localBlobs.has(z.id)) continue;
				var zBuf = await decodeLocalBytes(_localBlobs.get(z.id), opts && opts.audioContext);
				if (zBuf) {
					localZones.push({
						id: z.id,
						rootNote: z.rootNote != null ? z.rootNote : 60,
						noteLo: z.noteLo != null ? z.noteLo : 0,
						noteHi: z.noteHi != null ? z.noteHi : 127,
						buffer: zBuf,
						sampleRate: zBuf.sampleRate
					});
				}
			}
			return {
				id: item.id,
				name: item.name,
				kind: "instrument",
				category: item.category || "inst",
				zones: localZones,
				loop: normalizeLoop(item.loop),
				gainDb: isFiniteNumber(item.gainDb) ? item.gainDb : 0
			};
		}

		if (SF.sources && typeof SF.sources.resolve === "function") {
			var resolved = await SF.sources.resolve(item, undefined, opts);
			if (resolved && item.loop) resolved.loop = normalizeLoop(item.loop);
			return resolved;
		}
		throw new Error("SF.sources.resolve unavailable");
	}

	var _auditionCtx = null;
	var _auditionNode = null;
	var _auditionItemId = null;

	function stopAudition(engine) {
		if (engine && engine._auditionNode) {
			try { engine._auditionNode.stop(); } catch {}
			try { engine._auditionNode.disconnect(); } catch {}
			engine._auditionNode = null;
		}
		if (_auditionNode) {
			try { _auditionNode.stop(); } catch {}
			try { _auditionNode.disconnect(); } catch {}
			_auditionNode = null;
		}
		var prevId = _auditionItemId;
		_auditionItemId = null;
		if (SF.bus && typeof SF.bus.emit === "function") {
			SF.bus.emit("library_audition", { playing: false, itemId: prevId });
		}
	}

	async function audition(item, engine, opts) {
		if (!item) return null;
		stopAudition(engine);
		var o = opts && typeof opts === "object" ? opts : {};
		var spec = await resolveToSourceSpec(item, { audioContext: engine && engine.ctx ? engine.ctx : _auditionCtx });
		if (engine && typeof engine.auditionSource === "function") {
			var node = engine.auditionSource(spec, {
				durationSec: o.durationSec || Math.min(8, Math.max(1.5, item.durationSec || 2.5)),
				loop: o.loop !== undefined ? Boolean(o.loop) : Boolean(item.loop && item.loop.enabled),
				gainDb: isFiniteNumber(item.gainDb) ? item.gainDb : 0,
				seed: o.seed || 777
			});
			_auditionItemId = item.id;
			if (node && typeof node === "object") {
				var origEnded = node.onended;
				node.onended = function (ev) {
					if (_auditionItemId === item.id) {
						_auditionItemId = null;
						if (SF.bus && typeof SF.bus.emit === "function") {
							SF.bus.emit("library_audition", { playing: false, itemId: item.id });
						}
					}
					if (typeof origEnded === "function") origEnded(ev);
				};
			}
			if (SF.bus && typeof SF.bus.emit === "function") {
				SF.bus.emit("library_audition", { playing: true, itemId: item.id });
			}
			return node;
		}

		// Standalone AudioContext fallback
		var AC = (typeof AudioContext === "function" && AudioContext)
			|| (typeof webkitAudioContext === "function" && webkitAudioContext)
			|| (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext));
		if (!AC) return null;
		if (!_auditionCtx) _auditionCtx = new AC();
		if (_auditionCtx.state === "suspended" && typeof _auditionCtx.resume === "function") {
			try { await _auditionCtx.resume(); } catch {}
		}

		var buf = spec.buffer || null;
		if (!buf && SF.sources && typeof SF.sources.renderSync === "function") {
			var rendered = SF.sources.renderSync(spec, {
				durationSec: o.durationSec || 2.5,
				sampleRate: _auditionCtx.sampleRate || 48000,
				seed: o.seed || 777,
				note: item.rootNote || item.defaultNote
			});
			buf = _auditionCtx.createBuffer(2, rendered.left.length, rendered.sampleRate);
			buf.getChannelData(0).set(rendered.left);
			buf.getChannelData(1).set(rendered.right);
		}
		if (!buf) return null;

		var srcNode = _auditionCtx.createBufferSource();
		srcNode.buffer = buf;
		srcNode.loop = Boolean(o.loop !== undefined ? o.loop : (item.loop && item.loop.enabled));
		var gainNode = _auditionCtx.createGain();
		var lin = Math.pow(10, (isFiniteNumber(item.gainDb) ? item.gainDb : 0) / 20);
		gainNode.gain.value = clamp(lin * 0.45, 0, 1.0);
		srcNode.connect(gainNode);
		gainNode.connect(_auditionCtx.destination);
		srcNode.onended = function () {
			if (_auditionNode === srcNode) {
				_auditionNode = null;
				_auditionItemId = null;
				if (SF.bus && typeof SF.bus.emit === "function") {
					SF.bus.emit("library_audition", { playing: false, itemId: item.id });
				}
			}
		};
		_auditionNode = srcNode;
		_auditionItemId = item.id;
		srcNode.start();
		if (SF.bus && typeof SF.bus.emit === "function") {
			SF.bus.emit("library_audition", { playing: true, itemId: item.id });
		}
		return srcNode;
	}

	async function assignToStrip(stripId, item, ctx) {
		var ch = Math.round(Number(stripId));
		if (!Number.isFinite(ch) || ch < 0 || ch >= 24) {
			throw new RangeError("stripId must be between 0 and 23");
		}
		var targetCtx = ctx || (typeof SF.getCtx === "function" ? SF.getCtx() : SF.ctx);
		if (item == null) {
			if (targetCtx && typeof targetCtx.setStripSource === "function") {
				targetCtx.setStripSource(ch, null);
			}
			return null;
		}
		var resolved = typeof item === "string" ? getItem(item) : item;
		if (!resolved) throw new Error("Library item not found: " + String(item));
		var spec = await resolveToSourceSpec(resolved, {
			audioContext: targetCtx && targetCtx.engine ? targetCtx.engine.ctx : null
		});
		if (targetCtx && typeof targetCtx.setStripSource === "function") {
			targetCtx.setStripSource(ch, spec);
		}
		return spec;
	}

	function loadLiveBand24(ctx) {
		var targetCtx = ctx || (typeof SF.getCtx === "function" ? SF.getCtx() : SF.ctx);
		var assigned = [];
		var factoryMap = {};
		var fac = getFactoryItems();
		for (var fi = 0; fi < fac.length; fi++) factoryMap[fac[fi].id] = fac[fi];

		var micUpdates = [];
		for (var i = 0; i < LIVE_BAND_24_TEMPLATE.length; i++) {
			var entry = LIVE_BAND_24_TEMPLATE[i];
			var srcItem = factoryMap[entry.sourceId];
			if (!srcItem) continue;
			var spec = {
				id: srcItem.id,
				name: srcItem.name,
				kind: "procedural",
				category: srcItem.category,
				engine: srcItem.engine,
				params: srcItem.params || {},
				gainDb: 0,
				loop: { enabled: true, start: 0, end: 1 }
			};
			if (targetCtx && typeof targetCtx.setStripSource === "function") {
				targetCtx.setStripSource(entry.ch, spec);
			}
			if (targetCtx && typeof targetCtx.updateInputMeta === "function") {
				targetCtx.updateInputMeta(entry.ch, { name: entry.name, cat: entry.cat });
			} else if (targetCtx && typeof targetCtx.applyControl === "function") {
				targetCtx.applyControl({ control: "channel_name", ch: entry.ch, name: entry.name }, "ui");
			}
			if (SF.acoustics && SF.acoustics.MICS && SF.acoustics.MICS[entry.micId]) {
				micUpdates.push({ ch: entry.ch, micId: entry.micId });
			}
			assigned.push({ ch: entry.ch, name: entry.name, cat: entry.cat, sourceId: entry.sourceId, micId: entry.micId });
		}

		if (micUpdates.length > 0 && targetCtx && typeof targetCtx.setAcousticScene === "function") {
			targetCtx.setAcousticScene(function (prev) {
				if (!prev || typeof prev !== "object") return prev;
				var existing = Array.isArray(prev.mics) ? prev.mics.slice() : [];
				var byStrip = {};
				for (var m = 0; m < existing.length; m++) {
					if (existing[m] && typeof existing[m].stripId === "number") {
						byStrip[existing[m].stripId] = m;
					}
				}
				for (var u = 0; u < micUpdates.length; u++) {
					var mu = micUpdates[u];
					var s = targetCtx.snapshot && targetCtx.snapshot.strips && targetCtx.snapshot.strips[mu.ch];
					if (byStrip[mu.ch] !== undefined) {
						existing[byStrip[mu.ch]] = Object.assign({}, existing[byStrip[mu.ch]], { micId: mu.micId });
					} else {
						existing.push({
							id: "mic-" + mu.ch,
							micId: mu.micId,
							stripId: mu.ch,
							pos: { x: s && isFiniteNumber(s.stageX) ? s.stageX : ((mu.ch % 8 - 3.5) * 1.4), y: 1.55, z: s && isFiniteNumber(s.stageZ) ? s.stageZ : (-3.8 + Math.floor(mu.ch / 8) * 1.1) },
							aim: { az: 180, el: 0 }
						});
					}
				}
				return Object.assign({}, prev, { mics: existing });
			});
		}

		if (targetCtx && typeof targetCtx.setStatusNotice === "function") {
			targetCtx.setStatusNotice("Loaded 24-Ch Live Band Multitrack template across CH 01–24.");
		}
		emitChanged({ action: "load_live_band_24", count: assigned.length });
		return assigned;
	}

	// ---- Library ZIP Export / Import ----
	async function exportZip() {
		var res = await SF.api.blob("GET", "/api/library/export");
		var blob = typeof res.blob === "function" ? await res.blob() : new Blob([await res.arrayBuffer()], { type: "application/zip" });
		var filename = "sonicforge_library.zip";
		if (
			typeof document !== "undefined" &&
			document &&
			typeof document.createElement === "function" &&
			typeof URL !== "undefined" &&
			typeof URL.createObjectURL === "function"
		) {
			var url = URL.createObjectURL(blob);
			var a = document.createElement("a");
			a.href = url;
			a.download = filename;
			if (document.body && typeof document.body.appendChild === "function") {
				document.body.appendChild(a);
				if (typeof a.click === "function") a.click();
				if (typeof a.remove === "function") a.remove();
			} else if (typeof a.click === "function") {
				a.click();
			}
			setTimeout(function () {
				try { URL.revokeObjectURL(url); } catch {}
			}, 1000);
		}
		return { ok: true, blob: blob, filename: filename, bytes: blob && typeof blob.size === "number" ? blob.size : 0 };
	}

	async function importZip(fileOrBytes) {
		var bytes = await readRawBytes(fileOrBytes);
		var res = await SF.api.upload("POST", "/api/library/import", bytes, { "Content-Type": "application/zip" });
		await refresh();
		emitChanged({ action: "import_zip", imported: res && res.imported ? res.imported : 0 });
		return res;
	}

	L.FALLBACK_STORAGE_KEY = FALLBACK_STORAGE_KEY;
	L.ANALYSIS_STORAGE_KEY = ANALYSIS_STORAGE_KEY;
	L.VALID_KINDS = VALID_KINDS;
	L.VALID_CATEGORIES = VALID_CATEGORIES;
	L.LIVE_BAND_24_TEMPLATE = LIVE_BAND_24_TEMPLATE;

	L.encodeWavPcm16 = encodeWavPcm16;
	L.computePeaks = computePeaks;
	L.sanitizeMeta = sanitizeMeta;
	L.getFactoryItems = getFactoryItems;
	L.getState = getState;
	L.list = list;
	L.getItem = getItem;
	L.refresh = refresh;
	L.uploadAudioFile = uploadAudioFile;
	L.createVoice = createVoice;
	L.createInstrument = createInstrument;
	L.addZone = addZone;
	L.deleteZone = deleteZone;
	L.updateItem = updateItem;
	L.deleteItem = deleteItem;
	L.startMicRecording = startMicRecording;
	L.stopMicRecording = stopMicRecording;
	L.isRecordingMic = isRecordingMic;
	L.resolveToSourceSpec = resolveToSourceSpec;
	L.audition = audition;
	L.stopAudition = stopAudition;
	L.assignToStrip = assignToStrip;
	L.loadLiveBand24 = loadLiveBand24;
	L.exportZip = exportZip;
	L.importZip = importZip;

	SF.modules.library = L;
})(SF.library);
