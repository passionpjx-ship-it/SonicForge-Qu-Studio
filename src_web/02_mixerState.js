// src/protocol/mixerState.ts
var MIX_BUS_DEFS = [
	{ key: "LR", label: "LR", full: "Main LR", tag: "FOH PA", role: "lr" },
	{ key: "M1", label: "Mix 1", full: "Mix 1", tag: "MON 1", role: "mix" },
	{ key: "M2", label: "Mix 2", full: "Mix 2", tag: "MON 2", role: "mix" },
	{ key: "M3", label: "Mix 3", full: "Mix 3", tag: "MON 3", role: "mix" },
	{ key: "M4", label: "Mix 4", full: "Mix 4", tag: "MON 4", role: "mix" },
	{ key: "M5_6", label: "Mix 5-6", full: "Stereo Mix 5-6", tag: "ST 5-6", role: "mix" },
	{ key: "M7_8", label: "Mix 7-8", full: "Stereo Mix 7-8", tag: "ST 7-8", role: "mix" },
	{ key: "M9_10", label: "Mix 9-10", full: "Stereo Mix 9-10", tag: "ST 9-10", role: "mix" },
	{ key: "FX1", label: "FX 1", full: "FX 1 Send", tag: "RACK 1", role: "fx" },
	{ key: "FX2", label: "FX 2", full: "FX 2 Send", tag: "RACK 2", role: "fx" },
	{ key: "FX3", label: "FX 3", full: "FX 3 Send", tag: "RACK 3", role: "fx" },
	{ key: "FX4", label: "FX 4", full: "FX 4 Send", tag: "RACK 4", role: "fx" },
	{ key: "GRP1", label: "Grp 1-2", full: "Group 1-2", tag: "GRP 1-2", role: "mix" },
	{ key: "GRP2", label: "Grp 3-4", full: "Group 3-4", tag: "GRP 3-4", role: "mix" },
	{ key: "MTX1", label: "MTX 1-2", full: "Matrix 1-2", tag: "MTX 1-2", role: "fx" },
	{ key: "MTX2", label: "MTX 3-4", full: "Matrix 3-4", tag: "MTX 3-4", role: "fx" }
];
var SEND_BUS_KEYS = MIX_BUS_DEFS.filter((b) => b.key !== "LR").map((b) => b.key);
function makeFlatGeqCuts() {
	return Object.fromEntries(GEQ_FREQS.map((hz) => [hz, 0]));
}
function makeDefaultSends() {
	return Object.fromEntries(SEND_BUS_KEYS.map((k) => [k, -60]));
}
function makeFlatPeqBands() {
	return [
		{ freq: 100, gain: 0, q: 1.4, type: "lowshelf" },
		{ freq: 400, gain: 0, q: 1.4, type: "peaking" },
		{ freq: 2e3, gain: 0, q: 1.4, type: "peaking" },
		{ freq: 8e3, gain: 0, q: 1.4, type: "highshelf" }
	];
}
/**
* Clean-slate zeroed console snapshot covering full Qu-24 buses and V1.9+ processing fields.
*/
function createDefaultMixerSnapshot() {
	return {
		strips: Array.from({ length: 24 }, (_, i) => ({
			id: i,
			name: "",
			sourceNote: "",
			cat: "none",
			baseHz: 110 + i * 28,
			fader: -60,
			pan: 0,
			lrAssign: true,
			sends: makeDefaultSends(),
			mixAssigns: Object.fromEntries(SEND_BUS_KEYS.map((k) => [k, /^M\d|^FX/.test(k)])),
			mixPrePost: Object.fromEntries(SEND_BUS_KEYS.map((k) => [k, /^M\d/.test(k)])),
			preampSource: "local",
			dsnakeSocket: i,
			pad: false,
			gain: 0,
			pafl: false,
			phantom: false,
			polarity: false,
			hpf: false,
			hpfHz: 80,
			peqEnabled: false,
			peqBands: makeFlatPeqBands(),
			gateEnabled: false,
			gateThresh: -40,
			gateDepth: 20,
			gateAttackMs: 5,
			gateHoldMs: 50,
			gateReleaseMs: 200,
			compEnabled: false,
			compType: 0,
			compKnee: 0,
			compThresh: 0,
			compRatio: 2,
			compAttackMs: 10,
			compReleaseMs: 200,
			compMakeupDb: 0,
			delayEnabled: false,
			delayMs: 0,
			mute: false,
			stageX: Number(((i % 8 - 3.5) * 1.4).toFixed(1)),
			stageZ: Number((-3.8 + Math.floor(i / 8) * 1.1).toFixed(1))
		})),
		stFxStrips: [
			"ST1",
			"ST2",
			"ST3",
			"FX1",
			"FX2",
			"FX3",
			"FX4",
			"DCA1",
			"DCA2",
			"DCA3",
			"DCA4",
			"MTX3"
		].map((code, idx) => ({
			id: 24 + idx,
			code,
			name: "",
			cat: "none",
			quChannelByte: QU_STFX_BYTES[idx],
			fader: -60,
			mute: false,
			pafl: false
		})),
		busMasters: Object.fromEntries(MIX_BUS_DEFS.map((b) => [b.key, {
			fader: -60,
			mute: false,
			pafl: false,
			label: "",
			roleNote: "",
			geqEnabled: false,
			geqCuts: makeFlatGeqCuts(),
			delayEnabled: false,
			delayMs: 0
		}])),
		geqCuts: makeFlatGeqCuts()
	};
}
/**
* Ensures imported JSON or backend deskState snapshots always carry every new Qu-24 field.
*/
function normalizeMixerSnapshot(incoming) {
	const base = createDefaultMixerSnapshot();
	if (!incoming || typeof incoming !== "object") return base;
	if (Array.isArray(incoming.strips)) {
		incoming.strips.forEach((s, idx) => {
			if (!s || typeof s !== "object" || idx >= base.strips.length) return;
			const def = base.strips[idx];
			base.strips[idx] = {
				...def,
				...s,
				id: idx,
				sends: { ...def.sends, ...(s.sends && typeof s.sends === "object" ? s.sends : {}) },
				mixAssigns: { ...def.mixAssigns, ...(s.mixAssigns && typeof s.mixAssigns === "object" ? s.mixAssigns : {}) },
				mixPrePost: { ...def.mixPrePost, ...(s.mixPrePost && typeof s.mixPrePost === "object" ? s.mixPrePost : {}) },
				peqBands: Array.isArray(s.peqBands) && s.peqBands.length === 4 ? s.peqBands.map((b, bi) => ({ ...def.peqBands[bi], ...b })) : def.peqBands
			};
		});
	}
	if (Array.isArray(incoming.stFxStrips)) {
		incoming.stFxStrips.forEach((st) => {
			if (!st || typeof st !== "object") return;
			const idx = base.stFxStrips.findIndex((x) => x.id === st.id);
			if (idx >= 0) base.stFxStrips[idx] = { ...base.stFxStrips[idx], ...st };
		});
	}
	if (incoming.geqCuts && typeof incoming.geqCuts === "object") {
		base.geqCuts = { ...base.geqCuts, ...incoming.geqCuts };
	}
	if (incoming.busMasters && typeof incoming.busMasters === "object") {
		for (const b of MIX_BUS_DEFS) {
			const bm = incoming.busMasters[b.key];
			const def = base.busMasters[b.key];
			if (bm && typeof bm === "object") {
				base.busMasters[b.key] = {
					...def,
					...bm,
					geqCuts: {
						...def.geqCuts,
						...(b.key === "LR" ? base.geqCuts : {}),
						...(bm.geqCuts && typeof bm.geqCuts === "object" ? bm.geqCuts : {})
					}
				};
			} else if (b.key === "LR") {
				base.busMasters.LR.geqCuts = { ...base.geqCuts };
			}
		}
	}
	return base;
}
/**
* Pure immutable reducer applying any decoded QuControlEvent to a MixerSnapshot.
*/
function applyControlEventToSnapshot(prev, ev) {
	const updateStrip = (ch, fn) => {
		if (ch < 0 || ch >= prev.strips.length) return prev;
		const nextStrips = prev.strips.slice();
		nextStrips[ch] = fn(prev.strips[ch]);
		return { ...prev, strips: nextStrips };
	};
	const updateBus = (bus, fn) => {
		if (!bus || !prev.busMasters[bus]) return prev;
		return {
			...prev,
			busMasters: {
				...prev.busMasters,
				[bus]: fn(prev.busMasters[bus])
			}
		};
	};
	switch (ev.control) {
		case "fader": return updateStrip(ev.ch, (s) => ({ ...s, fader: ev.db }));
		case "mute": return updateStrip(ev.ch, (s) => ({ ...s, mute: ev.mute }));
		case "lr_assign": return updateStrip(ev.ch, (s) => ({ ...s, lrAssign: ev.value }));
		case "pafl": return updateStrip(ev.ch, (s) => ({ ...s, pafl: ev.value }));
		case "channel_name": return updateStrip(ev.ch, (s) => ({ ...s, name: ev.name }));
		case "preamp_source": return updateStrip(ev.ch, (s) => ({ ...s, preampSource: ev.source === "dsnake" ? "dsnake" : "local" }));
		case "dsnake_patch": return updateStrip(ev.ch, (s) => ({ ...s, dsnakeSocket: ev.socket }));
		case "preamp_gain": return updateStrip(ev.ch, (s) => ({
			...s,
			gain: ev.gainDb,
			...(ev.source === "dsnake" && typeof ev.socket === "number" ? { dsnakeSocket: ev.socket } : {})
		}));
		case "pad": return updateStrip(ev.ch, (s) => ({
			...s,
			pad: ev.value,
			...(ev.source === "dsnake" && typeof ev.socket === "number" ? { dsnakeSocket: ev.socket } : {})
		}));
		case "phantom": return updateStrip(ev.ch, (s) => ({
			...s,
			phantom: ev.value,
			...(ev.source === "dsnake" && typeof ev.socket === "number" ? { dsnakeSocket: ev.socket } : {})
		}));
		case "polarity": return updateStrip(ev.ch, (s) => ({ ...s, polarity: ev.value }));
		case "hpf_in": return updateStrip(ev.ch, (s) => ({ ...s, hpf: ev.value }));
		case "hpf_freq": return updateStrip(ev.ch, (s) => ({ ...s, hpfHz: ev.hz }));
		case "pan": return updateStrip(ev.ch, (s) => ({ ...s, pan: ev.pan }));
		case "peq_in": return updateStrip(ev.ch, (s) => ({ ...s, peqEnabled: ev.enabled }));
		case "peq_freq": return updateStrip(ev.ch, (s) => ({
			...s,
			peqBands: s.peqBands.map((b, i) => i === ev.band ? { ...b, freq: ev.freq } : b)
		}));
		case "peq_gain": return updateStrip(ev.ch, (s) => ({
			...s,
			peqBands: s.peqBands.map((b, i) => i === ev.band ? { ...b, gain: ev.gain } : b)
		}));
		case "peq_q": return updateStrip(ev.ch, (s) => ({
			...s,
			peqBands: s.peqBands.map((b, i) => i === ev.band ? { ...b, q: ev.q } : b)
		}));
		case "peq_type": return updateStrip(ev.ch, (s) => ({
			...s,
			peqBands: s.peqBands.map((b, i) => i === ev.band ? { ...b, type: ev.filterType } : b)
		}));
		case "gate_in": return updateStrip(ev.ch, (s) => ({ ...s, gateEnabled: ev.enabled }));
		case "gate_thresh": return updateStrip(ev.ch, (s) => ({ ...s, gateThresh: ev.threshold }));
		case "gate_depth": return updateStrip(ev.ch, (s) => ({ ...s, gateDepth: ev.depth }));
		case "gate_attack": return updateStrip(ev.ch, (s) => ({ ...s, gateAttackMs: ev.attackMs }));
		case "gate_hold": return updateStrip(ev.ch, (s) => ({ ...s, gateHoldMs: ev.holdMs }));
		case "gate_release": return updateStrip(ev.ch, (s) => ({ ...s, gateReleaseMs: ev.releaseMs }));
		case "comp_in": return updateStrip(ev.ch, (s) => ({ ...s, compEnabled: ev.enabled }));
		case "comp_type": return updateStrip(ev.ch, (s) => ({ ...s, compType: ev.compType }));
		case "comp_knee": return updateStrip(ev.ch, (s) => ({ ...s, compKnee: ev.knee }));
		case "comp_thresh": return updateStrip(ev.ch, (s) => ({ ...s, compThresh: ev.threshold }));
		case "comp_ratio": return updateStrip(ev.ch, (s) => ({ ...s, compRatio: ev.ratio }));
		case "comp_attack": return updateStrip(ev.ch, (s) => ({ ...s, compAttackMs: ev.attackMs }));
		case "comp_release": return updateStrip(ev.ch, (s) => ({ ...s, compReleaseMs: ev.releaseMs }));
		case "comp_makeup": return updateStrip(ev.ch, (s) => ({ ...s, compMakeupDb: ev.makeupDb }));
		case "delay_in": return ev.bus ? updateBus(ev.bus, (bm) => ({ ...bm, delayEnabled: ev.enabled })) : updateStrip(ev.ch, (s) => ({ ...s, delayEnabled: ev.enabled }));
		case "delay_time": return ev.bus ? updateBus(ev.bus, (bm) => ({ ...bm, delayMs: ev.delayMs })) : updateStrip(ev.ch, (s) => ({ ...s, delayMs: ev.delayMs }));
		case "send": return updateStrip(ev.ch, (s) => ({
			...s,
			sends: { ...s.sends, [ev.bus]: ev.db }
		}));
		case "mix_assign": return updateStrip(ev.ch, (s) => ({
			...s,
			mixAssigns: { ...(s.mixAssigns || {}), [ev.bus]: ev.value }
		}));
		case "mix_pre_post": return updateStrip(ev.ch, (s) => ({
			...s,
			mixPrePost: { ...(s.mixPrePost || {}), [ev.bus]: ev.pre }
		}));
		case "geq_band": {
			const targetBus = ev.bus || "LR";
			const nextBus = prev.busMasters[targetBus] ? {
				...prev.busMasters,
				[targetBus]: {
					...prev.busMasters[targetBus],
					geqCuts: {
						...(prev.busMasters[targetBus].geqCuts || {}),
						[ev.hz]: ev.db
					}
				}
			} : prev.busMasters;
			return {
				...prev,
				busMasters: nextBus,
				geqCuts: targetBus === "LR" ? { ...prev.geqCuts, [ev.hz]: ev.db } : prev.geqCuts
			};
		}
		case "geq_in": return updateBus(ev.bus || "LR", (bm) => ({ ...bm, geqEnabled: ev.enabled }));
		case "bus_fader": return updateBus(ev.bus, (bm) => ({ ...bm, fader: ev.db }));
		case "bus_mute": return updateBus(ev.bus, (bm) => ({ ...bm, mute: ev.mute }));
		case "bus_pafl": return updateBus(ev.bus, (bm) => ({ ...bm, pafl: ev.value }));
		case "bus_name": return updateBus(ev.bus, (bm) => ({ ...bm, label: ev.name }));
		case "stfx_fader": {
			const idx = ev.stripId - 24;
			if (idx < 0 || idx >= prev.stFxStrips.length) return prev;
			const next = prev.stFxStrips.slice();
			next[idx] = { ...next[idx], fader: ev.db };
			return { ...prev, stFxStrips: next };
		}
		case "stfx_mute": {
			const idx = ev.stripId - 24;
			if (idx < 0 || idx >= prev.stFxStrips.length) return prev;
			const next = prev.stFxStrips.slice();
			next[idx] = { ...next[idx], mute: ev.mute };
			return { ...prev, stFxStrips: next };
		}
		case "stfx_name": {
			const idx = ev.stripId - 24;
			if (idx < 0 || idx >= prev.stFxStrips.length) return prev;
			const next = prev.stFxStrips.slice();
			next[idx] = { ...next[idx], name: ev.name };
			return { ...prev, stFxStrips: next };
		}
		default: return prev;
	}
}
/**
* Serializes the full 24-channel mixer state into V1.9+-compliant Allen & Heath MIDI/NRPN frames.
* Never emits peq_type for bands 1 & 2, respects dSNAKE preamp routing, and skips duplicate MTX3/0x6D.
*/
function buildFullSnapshotFrames(snap, midiChannel = 0, family = "classic") {
	const events = [];
	for (const s of snap.strips) {
		const isDsnake = s.preampSource === "dsnake";
		const sock = typeof s.dsnakeSocket === "number" ? s.dsnakeSocket : s.id;
		events.push({ control: "mute", ch: s.id, mute: s.mute });
		events.push({ control: "fader", ch: s.id, db: s.fader, raw7: 0 });
		events.push({ control: "lr_assign", ch: s.id, value: s.lrAssign !== false });
		events.push({ control: "pafl", ch: s.id, value: s.pafl });
		events.push({ control: "preamp_source", ch: s.id, source: isDsnake ? "dsnake" : "local" });
		if (isDsnake) {
			events.push({ control: "dsnake_patch", ch: s.id, socket: sock });
			events.push({ control: "preamp_gain", ch: s.id, gainDb: s.gain, source: "dsnake", socket: sock });
			events.push({ control: "pad", ch: s.id, value: Boolean(s.pad), source: "dsnake", socket: sock });
			events.push({ control: "phantom", ch: s.id, value: s.phantom, source: "dsnake", socket: sock });
		} else {
			events.push({ control: "preamp_gain", ch: s.id, gainDb: s.gain, source: "local" });
			events.push({ control: "phantom", ch: s.id, value: s.phantom, source: "local" });
		}
		events.push({ control: "polarity", ch: s.id, value: s.polarity });
		events.push({ control: "hpf_in", ch: s.id, value: s.hpf });
		events.push({ control: "hpf_freq", ch: s.id, hz: s.hpfHz });
		events.push({ control: "pan", ch: s.id, pan: s.pan });
		events.push({ control: "peq_in", ch: s.id, enabled: s.peqEnabled });
		for (let bi = 0; bi < 4; bi++) {
			const b = s.peqBands[bi];
			if (bi === 0 || bi === 3) events.push({ control: "peq_type", ch: s.id, band: bi, filterType: b.type });
			events.push({ control: "peq_freq", ch: s.id, band: bi, freq: b.freq });
			events.push({ control: "peq_gain", ch: s.id, band: bi, gain: b.gain });
			events.push({ control: "peq_q", ch: s.id, band: bi, q: b.q });
		}
		events.push({ control: "gate_in", ch: s.id, enabled: Boolean(s.gateEnabled) });
		events.push({ control: "gate_thresh", ch: s.id, threshold: s.gateThresh ?? -40 });
		events.push({ control: "gate_depth", ch: s.id, depth: s.gateDepth ?? 20 });
		events.push({ control: "gate_attack", ch: s.id, attackMs: s.gateAttackMs ?? 5 });
		events.push({ control: "gate_hold", ch: s.id, holdMs: s.gateHoldMs ?? 50 });
		events.push({ control: "gate_release", ch: s.id, releaseMs: s.gateReleaseMs ?? 200 });
		events.push({ control: "comp_in", ch: s.id, enabled: s.compEnabled });
		events.push({ control: "comp_type", ch: s.id, compType: s.compType ?? 0 });
		events.push({ control: "comp_knee", ch: s.id, knee: s.compKnee ?? 0 });
		events.push({ control: "comp_thresh", ch: s.id, threshold: s.compThresh });
		events.push({ control: "comp_ratio", ch: s.id, ratio: s.compRatio });
		events.push({ control: "comp_attack", ch: s.id, attackMs: s.compAttackMs });
		events.push({ control: "comp_release", ch: s.id, releaseMs: s.compReleaseMs });
		events.push({ control: "comp_makeup", ch: s.id, makeupDb: s.compMakeupDb });
		for (const bus of SEND_BUS_KEYS) {
			if (s.sends && s.sends[bus] !== void 0) events.push({ control: "send", ch: s.id, bus, db: s.sends[bus] });
		}
	}
	for (const st of snap.stFxStrips) {
		if (st.quChannelByte === QU_BUS_BYTE.MTX2) continue;
		events.push({ control: "stfx_mute", stripId: st.id, mute: st.mute });
		events.push({ control: "stfx_fader", stripId: st.id, db: st.fader });
	}
	for (const b of MIX_BUS_DEFS) {
		const bm = snap.busMasters[b.key];
		if (!bm) continue;
		events.push({ control: "bus_mute", bus: b.key, mute: bm.mute });
		events.push({ control: "bus_fader", bus: b.key, db: bm.fader });
		events.push({ control: "bus_pafl", bus: b.key, value: bm.pafl });
		events.push({ control: "geq_in", bus: b.key, enabled: Boolean(bm.geqEnabled) });
		const geqMap = bm.geqCuts || (b.key === "LR" ? snap.geqCuts : null);
		if (geqMap) {
			for (let gi = 0; gi < GEQ_FREQS.length; gi++) {
				const hz = GEQ_FREQS[gi];
				const db = geqMap[hz] ?? (b.key === "LR" ? snap.geqCuts[hz] ?? 0 : 0);
				if (b.key === "LR" || db !== 0) events.push({ control: "geq_band", bus: b.key, bandIdx: gi, hz, db });
			}
		}
	}
	return events.map((event) => ({
		event,
		bytes: encodeQuControl(event, midiChannel, family)
	})).filter((f) => f.bytes.length > 0);
}
// Additive frontend-only active I/O patch config layer (never emitted on Qu-24 wire frames).
var SF = globalThis.SF = globalThis.SF || {};
(function initSfPatch(ns) {
	var STORAGE_KEY = "sonicforge_qu_patch_config_v1";
	var MAX_INPUTS = 24;
	var ALL_INPUT_IDS = Array.from({ length: MAX_INPUTS }, (_, i) => i);
	var ALL_OUTPUT_KEYS = MIX_BUS_DEFS.map((b) => b.key);
	var MAX_OUTPUTS = ALL_OUTPUT_KEYS.length;
	var VALID_OUTPUT_SET = new Set(ALL_OUTPUT_KEYS);

	function getStorage() {
		try {
			if (typeof globalThis !== "undefined" && globalThis.localStorage && typeof globalThis.localStorage.getItem === "function") {
				return globalThis.localStorage;
			}
			if (typeof window !== "undefined" && window.localStorage && typeof window.localStorage.getItem === "function") {
				return window.localStorage;
			}
		} catch {}
		return null;
	}

	function readStoredRaw() {
		try {
			if (ns.storage && typeof ns.storage.getJson === "function") {
				var val = ns.storage.getJson(STORAGE_KEY, null);
				return val && typeof val === "object" ? val : null;
			}
			var ls = getStorage();
			if (!ls) return null;
			var raw = ls.getItem(STORAGE_KEY);
			if (!raw) return null;
			var parsed = JSON.parse(raw);
			return parsed && typeof parsed === "object" ? parsed : null;
		} catch {
			return null;
		}
	}

	function writeStored(payload) {
		try {
			if (ns.storage && typeof ns.storage.setJson === "function") {
				ns.storage.setJson(STORAGE_KEY, payload);
				return true;
			}
			var ls = getStorage();
			if (!ls) return false;
			ls.setItem(STORAGE_KEY, JSON.stringify(payload));
			return true;
		} catch {
			return false;
		}
	}

	function normalizeInputs(arr) {
		if (!Array.isArray(arr)) return ALL_INPUT_IDS.slice();
		var seen = new Set();
		for (var i = 0; i < arr.length; i++) {
			var n = arr[i];
			if (typeof n === "number" && Number.isInteger(n) && n >= 0 && n < MAX_INPUTS) {
				seen.add(n);
			}
		}
		var out = Array.from(seen).sort((a, b) => a - b);
		return out.length > 0 ? out : [0];
	}

	function normalizeOutputs(arr) {
		if (!Array.isArray(arr)) return ALL_OUTPUT_KEYS.slice();
		var seen = new Set(["LR"]);
		for (var i = 0; i < arr.length; i++) {
			var k = arr[i];
			if (typeof k === "string" && VALID_OUTPUT_SET.has(k)) seen.add(k);
		}
		return ALL_OUTPUT_KEYS.filter((k) => seen.has(k));
	}

	function normalizeConfig(raw) {
		if (!raw || typeof raw !== "object") {
			return {
				activeInputs: ALL_INPUT_IDS.slice(),
				activeOutputs: ALL_OUTPUT_KEYS.slice()
			};
		}
		return {
			activeInputs: normalizeInputs(raw.activeInputs),
			activeOutputs: normalizeOutputs(raw.activeOutputs)
		};
	}

	function arraysEqual(a, b) {
		if (a.length !== b.length) return false;
		for (var i = 0; i < a.length; i++) {
			if (a[i] !== b[i]) return false;
		}
		return true;
	}

	var current = normalizeConfig(readStoredRaw());
	var activeInputSet = new Set(current.activeInputs);
	var activeOutputSet = new Set(current.activeOutputs);

	function rebuildSets() {
		activeInputSet = new Set(current.activeInputs);
		activeOutputSet = new Set(current.activeOutputs);
	}

	function snapshotState() {
		return {
			activeInputs: current.activeInputs.slice(),
			activeOutputs: current.activeOutputs.slice(),
			maxInputs: MAX_INPUTS,
			maxOutputs: MAX_OUTPUTS,
			version: 1
		};
	}

	function saveToStorage() {
		return writeStored({
			version: 1,
			activeInputs: current.activeInputs.slice(),
			activeOutputs: current.activeOutputs.slice()
		});
	}

	function commit(nextInputs, nextOutputs, meta) {
		var prevIn = current.activeInputs;
		var prevOut = current.activeOutputs;
		var prevInSet = activeInputSet;
		var prevOutSet = activeOutputSet;
		var nextInSet = new Set(nextInputs);
		var nextOutSet = new Set(nextOutputs);
		var addedInputs = nextInputs.filter((id) => !prevInSet.has(id));
		var removedInputs = prevIn.filter((id) => !nextInSet.has(id));
		var addedOutputs = nextOutputs.filter((k) => !prevOutSet.has(k));
		var removedOutputs = prevOut.filter((k) => !nextOutSet.has(k));
		var changed = !arraysEqual(prevIn, nextInputs) || !arraysEqual(prevOut, nextOutputs);

		current = {
			activeInputs: nextInputs.slice(),
			activeOutputs: nextOutputs.slice()
		};
		rebuildSets();
		if (!meta || meta.persist !== false) saveToStorage();

		var snap = snapshotState();
		if (changed && ns.bus && typeof ns.bus.emit === "function") {
			ns.bus.emit("patch:changed", {
				activeInputs: snap.activeInputs,
				activeOutputs: snap.activeOutputs,
				maxInputs: MAX_INPUTS,
				maxOutputs: MAX_OUTPUTS,
				version: 1,
				action: (meta && meta.action) || "update",
				addedInputs,
				removedInputs,
				addedOutputs,
				removedOutputs,
				ch: meta && typeof meta.ch === "number" ? meta.ch : null,
				bus: meta && typeof meta.bus === "string" ? meta.bus : null,
				source: (meta && meta.source) || "ui",
				skipRestore: Boolean(meta && meta.skipRestore),
				cleanRemoved: !meta || meta.cleanRemoved !== false,
				state: snap,
				t: Date.now()
			});
		}
		return { changed, state: snap };
	}

	ns.patch = {
		STORAGE_KEY,
		MAX_INPUTS,
		MAX_OUTPUTS,
		getState() {
			return snapshotState();
		},
		isInputActive(idx) {
			return typeof idx === "number" && Number.isInteger(idx) && activeInputSet.has(idx);
		},
		isOutputActive(busKey) {
			return typeof busKey === "string" && activeOutputSet.has(busKey);
		},
		getActiveInputs() {
			return current.activeInputs.slice();
		},
		getActiveOutputs() {
			return current.activeOutputs.slice();
		},
		addInput(idx, opts) {
			var target = null;
			if (typeof idx === "number") {
				if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_INPUTS) {
					return { ok: false, ch: null, reason: "invalid_input", state: snapshotState() };
				}
				if (activeInputSet.has(idx)) {
					return { ok: false, ch: idx, reason: "already_active", state: snapshotState() };
				}
				target = idx;
			} else {
				for (var i = 0; i < MAX_INPUTS; i++) {
					if (!activeInputSet.has(i)) {
						target = i;
						break;
					}
				}
				if (target === null) {
					return { ok: false, ch: null, reason: "max_inputs", state: snapshotState() };
				}
			}
			var next = current.activeInputs.concat([target]).sort((a, b) => a - b);
			var res = commit(next, current.activeOutputs, {
				action: "add_input",
				ch: target,
				source: (opts && opts.source) || "ui",
				skipRestore: Boolean(opts && opts.skipRestore),
				persist: !opts || opts.persist !== false
			});
			return { ok: true, ch: target, state: res.state };
		},
		removeInput(idx, opts) {
			if (current.activeInputs.length <= 1) {
				return { ok: false, ch: null, reason: "min_inputs", state: snapshotState() };
			}
			var target = null;
			if (typeof idx === "number") {
				if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_INPUTS) {
					return { ok: false, ch: null, reason: "invalid_input", state: snapshotState() };
				}
				if (!activeInputSet.has(idx)) {
					return { ok: false, ch: idx, reason: "already_inactive", state: snapshotState() };
				}
				target = idx;
			} else {
				target = current.activeInputs[current.activeInputs.length - 1];
			}
			var next = current.activeInputs.filter((id) => id !== target);
			var res = commit(next, current.activeOutputs, {
				action: "remove_input",
				ch: target,
				source: (opts && opts.source) || "ui",
				cleanRemoved: !opts || opts.cleanRemoved !== false,
				persist: !opts || opts.persist !== false
			});
			return { ok: true, ch: target, state: res.state };
		},
		addOutput(busKey, opts) {
			var target = null;
			if (typeof busKey === "string" && busKey.length > 0) {
				if (!VALID_OUTPUT_SET.has(busKey)) {
					return { ok: false, bus: null, reason: "invalid_output", state: snapshotState() };
				}
				if (activeOutputSet.has(busKey)) {
					return { ok: false, bus: busKey, reason: "already_active", state: snapshotState() };
				}
				target = busKey;
			} else {
				for (var i = 0; i < ALL_OUTPUT_KEYS.length; i++) {
					if (!activeOutputSet.has(ALL_OUTPUT_KEYS[i])) {
						target = ALL_OUTPUT_KEYS[i];
						break;
					}
				}
				if (target === null) {
					return { ok: false, bus: null, reason: "max_outputs", state: snapshotState() };
				}
			}
			var nextSet = new Set(current.activeOutputs);
			nextSet.add(target);
			var next = ALL_OUTPUT_KEYS.filter((k) => nextSet.has(k));
			var res = commit(current.activeInputs, next, {
				action: "add_output",
				bus: target,
				source: (opts && opts.source) || "ui",
				skipRestore: Boolean(opts && opts.skipRestore),
				persist: !opts || opts.persist !== false
			});
			return { ok: true, bus: target, state: res.state };
		},
		removeOutput(busKey, opts) {
			var target = null;
			if (typeof busKey === "string" && busKey.length > 0) {
				if (busKey === "LR") {
					return { ok: false, bus: "LR", reason: "protected_lr", state: snapshotState() };
				}
				if (!VALID_OUTPUT_SET.has(busKey)) {
					return { ok: false, bus: null, reason: "invalid_output", state: snapshotState() };
				}
				if (!activeOutputSet.has(busKey)) {
					return { ok: false, bus: busKey, reason: "already_inactive", state: snapshotState() };
				}
				target = busKey;
			} else {
				for (var i = current.activeOutputs.length - 1; i >= 0; i--) {
					if (current.activeOutputs[i] !== "LR") {
						target = current.activeOutputs[i];
						break;
					}
				}
				if (target === null) {
					return { ok: false, bus: null, reason: "min_outputs", state: snapshotState() };
				}
			}
			var next = current.activeOutputs.filter((k) => k !== target);
			var res = commit(current.activeInputs, next, {
				action: "remove_output",
				bus: target,
				source: (opts && opts.source) || "ui",
				cleanRemoved: !opts || opts.cleanRemoved !== false,
				persist: !opts || opts.persist !== false
			});
			return { ok: true, bus: target, state: res.state };
		},
		setActiveInputs(countOrArray, opts) {
			var next;
			if (typeof countOrArray === "number") {
				if (!Number.isFinite(countOrArray)) {
					return { ok: false, reason: "invalid_input", state: snapshotState() };
				}
				var count = Math.max(1, Math.min(MAX_INPUTS, Math.floor(countOrArray)));
				next = Array.from({ length: count }, (_, i) => i);
			} else if (Array.isArray(countOrArray)) {
				var seen = new Set();
				for (var i = 0; i < countOrArray.length; i++) {
					var n = countOrArray[i];
					if (typeof n === "number" && Number.isInteger(n) && n >= 0 && n < MAX_INPUTS) {
						seen.add(n);
					}
				}
				next = Array.from(seen).sort((a, b) => a - b);
				if (next.length === 0) {
					return { ok: false, reason: "min_inputs", state: snapshotState() };
				}
			} else {
				return { ok: false, reason: "invalid_input", state: snapshotState() };
			}
			var res = commit(next, current.activeOutputs, {
				action: (opts && opts.action) || "set_inputs",
				source: (opts && opts.source) || "api",
				skipRestore: Boolean(opts && opts.skipRestore),
				cleanRemoved: !opts || opts.cleanRemoved !== false,
				persist: !opts || opts.persist !== false
			});
			return { ok: true, changed: res.changed, state: res.state };
		},
		setActiveOutputs(keysArray, opts) {
			if (!Array.isArray(keysArray)) {
				return { ok: false, reason: "invalid_output", state: snapshotState() };
			}
			var next = normalizeOutputs(keysArray);
			var res = commit(current.activeInputs, next, {
				action: (opts && opts.action) || "set_outputs",
				source: (opts && opts.source) || "api",
				skipRestore: Boolean(opts && opts.skipRestore),
				cleanRemoved: !opts || opts.cleanRemoved !== false,
				persist: !opts || opts.persist !== false
			});
			return { ok: true, changed: res.changed, state: res.state };
		},
		resetAllActive(opts) {
			var res = commit(ALL_INPUT_IDS.slice(), ALL_OUTPUT_KEYS.slice(), {
				action: "reset_all",
				source: (opts && opts.source) || "ui",
				skipRestore: Boolean(opts && opts.skipRestore),
				cleanRemoved: false,
				persist: !opts || opts.persist !== false
			});
			if (!opts || opts.persist !== false) saveToStorage();
			return { ok: true, changed: res.changed, state: res.state };
		},
		applyImport(raw, opts) {
			var norm = normalizeConfig(raw);
			var res = commit(norm.activeInputs, norm.activeOutputs, {
				action: "import",
				source: (opts && opts.source) || "import",
				skipRestore: true,
				cleanRemoved: false,
				persist: !opts || opts.persist !== false
			});
			return { ok: true, changed: res.changed, state: res.state };
		},
		normalizeConfig,
		loadFromStorage(opts) {
			var norm = normalizeConfig(readStoredRaw());
			if (opts && opts.emit) {
				commit(norm.activeInputs, norm.activeOutputs, {
					action: "reload",
					source: "storage",
					skipRestore: true,
					cleanRemoved: false,
					persist: false
				});
			} else {
				current = norm;
				rebuildSets();
			}
			return snapshotState();
		},
		saveToStorage
	};
})(SF);

