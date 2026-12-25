// src/App.tsx
var IO_PATCH_STORAGE_KEY = "sonicforge_qu_io_patch_v1";
var STRIP_SOURCES_STORAGE_KEY = "sonicforge_strip_sources_v1";
var ACOUSTIC_SCENE_STORAGE_KEY = "sonicforge_acoustic_scene_v1";
var ROOM_PRESETS = {
	club: { preset: "club", l: 18, w: 12, h: 5.5 },
	ballroom: { preset: "ballroom", l: 32, w: 22, h: 8.5 },
	theater: { preset: "theater", l: 26, w: 18, h: 11 }
};
var BUILTIN_TABS = [
	{ id: "link", label: "Link & Verify", order: 10, testId: "tab-link", iconName: "cable" },
	{ id: "iopatch", label: "I/O Patch", order: 20, testId: "tab-iopatch", iconName: "table" },
	{ id: "console", label: "Console", order: 30, testId: "tab-console", iconName: "sliders" },
	{ id: "dualdesk", label: "Dual-Desk Sim", order: 40, testId: "tab-dualdesk", iconName: "cpu" },
	{ id: "venue", label: "3D Venue", order: 50, testId: "tab-venue", iconName: "box" }
];
var FLOW_STEPS = [
	{ step: 1, label: "1. Mics & Sources", tab: "iopatch", testId: "flow-step-1" },
	{ step: 2, label: "2. Room & Materials", tab: "acoustics", testId: "flow-step-2" },
	{ step: 3, label: "3. 3D Place (Drag & Drop)", tab: "venue", testId: "flow-step-3", placementMode: true },
	{ step: 4, label: "4. Run of Show", tab: "show", testId: "flow-step-4" },
	{ step: 5, label: "5. Build Sounds", tab: "library", testId: "flow-step-5" },
	{ step: 6, label: "6. Lock Fullscreen Sim", tab: "venue", testId: "flow-step-6", fullscreen: true }
];
function isBusTargetControl(ctrl, ev) {
	if (typeof ctrl !== "string" || !ctrl) return false;
	if (
		ctrl === "bus_fader" ||
		ctrl === "bus_mute" ||
		ctrl === "bus_pafl" ||
		ctrl === "bus_sel" ||
		ctrl === "geq_band" ||
		ctrl === "geq_in" ||
		ctrl === "bus_name"
	) return true;
	return (ctrl === "delay_in" || ctrl === "delay_time") && Boolean(ev && ev.bus);
}
function isChannelTargetControl(ctrl, ev) {
	if (typeof ctrl !== "string" || !ctrl) return false;
	if (
		ctrl === "sel" ||
		ctrl === "pafl" ||
		ctrl === "fader" ||
		ctrl === "preamp_gain" ||
		ctrl === "mute" ||
		ctrl === "pan" ||
		ctrl === "phantom" ||
		ctrl === "pad" ||
		ctrl === "polarity" ||
		ctrl === "lr_assign" ||
		ctrl === "send" ||
		ctrl === "mix_assign" ||
		ctrl === "mix_pre_post" ||
		ctrl === "delay" ||
		ctrl === "preamp_source" ||
		ctrl === "dsnake_patch" ||
		ctrl === "channel_name"
	) return true;
	if ((ctrl === "delay_in" || ctrl === "delay_time") && !(ev && ev.bus)) return true;
	return ctrl.startsWith("peq_") || ctrl.startsWith("comp_") || ctrl.startsWith("gate_") || ctrl.startsWith("hpf_");
}
function renderTabIcon(item) {
	if (item.iconName === "cable") return /* @__PURE__ */ import_jsx_runtime.jsx(Cable, { className: "w-3.5 h-3.5" });
	if (item.iconName === "table") return /* @__PURE__ */ import_jsx_runtime.jsx(TableProperties, { className: "w-3.5 h-3.5" });
	if (item.iconName === "sliders") return /* @__PURE__ */ import_jsx_runtime.jsx(SlidersVertical, { className: "w-3.5 h-3.5" });
	if (item.iconName === "cpu") return /* @__PURE__ */ import_jsx_runtime.jsx(Cpu, { className: "w-3.5 h-3.5" });
	if (item.iconName === "box") return /* @__PURE__ */ import_jsx_runtime.jsx(Box, { className: "w-3.5 h-3.5" });
	if (typeof item.icon === "string" && typeof SF !== "undefined" && typeof SF.icon === "function") return SF.icon(item.icon, "w-3.5 h-3.5");
	if (typeof item.icon === "function") {
		const IconComp = item.icon;
		return /* @__PURE__ */ import_jsx_runtime.jsx(IconComp, { className: "w-3.5 h-3.5" });
	}
	return item.icon ?? null;
}
function bytesToHex(bytes) {
	return bytes.slice(0, 16).map((b) => (b & 255).toString(16).toUpperCase().padStart(2, "0")).join(" ");
}
function nowStamp() {
	const d = /* @__PURE__ */ new Date();
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}.${String(d.getMilliseconds()).padStart(3, "0")}`;
}
function meterDbToSegments(db) {
	if (typeof db !== "number" || !Number.isFinite(db)) return 0;
	return Math.max(0, Math.min(12, Math.round((db + 54) / 60 * 12)));
}
function approxSegmentsToDb(segs) {
	if (typeof segs !== "number" || !Number.isFinite(segs) || segs <= 0) return -60;
	return Number((-54 + Math.min(12, segs) / 12 * 60).toFixed(1));
}
function sanitizeSourceSpecForStorage(spec) {
	if (!spec || typeof spec !== "object") return null;
	const copy = { ...spec };
	if ("buffer" in copy) delete copy.buffer;
	return copy;
}
function loadInitialStripSources() {
	if (typeof SF !== "undefined" && SF.storage && typeof SF.storage.getJson === "function") {
		const saved = SF.storage.getJson(STRIP_SOURCES_STORAGE_KEY, {});
		return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
	}
	return {};
}
function persistStripSources(sources) {
	if (typeof SF === "undefined" || !SF.storage || typeof SF.storage.setJson !== "function") return;
	const out = {};
	if (sources && typeof sources === "object") {
		for (const key of Object.keys(sources)) {
			const clean = sanitizeSourceSpecForStorage(sources[key]);
			if (clean) out[key] = clean;
		}
	}
	SF.storage.setJson(STRIP_SOURCES_STORAGE_KEY, out);
}
function mapLegacyMicPatternId(pattern) {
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
function mapLegacyWedgeProfileId(profile) {
	return String(profile || "coax12").toLowerCase() === "horn15" ? "wedge_horn15" : "wedge_coax12";
}
function makeFallbackAcousticScene(roomObj) {
	const r = roomObj || ROOM_PRESETS.club;
	const l = r.l ?? 18;
	const w = r.w ?? 12;
	const h = r.h ?? 5.5;
	return {
		room: {
			preset: r.preset || "club",
			l,
			w,
			h,
			surfaces: {
				floor: "wood_floor_hard",
				ceiling: "acoustic_panel_50mm",
				front: "curtain_heavy_velour",
				back: "painted_brick",
				left: "painted_brick",
				right: "painted_brick"
			},
			audiencePct: 45,
			tempC: 21,
			humidityPct: 50
		},
		mics: [
			{ id: "mic-3", micId: "sm58", stripId: 3, pos: { x: 0, y: 1.55, z: -Math.max(2, l * .25) }, aim: { az: 180, el: 0 } }
		],
		speakers: [
			{ id: "LR-L", speakerId: "line_array_2x10", pos: { x: -Math.max(2.5, w * .38), y: Math.max(3, h * .65), z: -Math.max(2, l * .28) }, aim: { az: 8, el: -10 }, bus: "LR", powerW: 35 },
			{ id: "LR-R", speakerId: "line_array_2x10", pos: { x: Math.max(2.5, w * .38), y: Math.max(3, h * .65), z: -Math.max(2, l * .28) }, aim: { az: -8, el: -10 }, bus: "LR", powerW: 35 },
			{ id: "M1-Wedge1", speakerId: "wedge_coax12", pos: { x: 0, y: .35, z: -Math.max(1.2, l * .2) }, aim: { az: 0, el: 35 }, bus: "M1", powerW: 15 }
		],
		listeners: {
			foh: { x: 0, y: 1.65, z: l * .22, yaw: 180 },
			wedge: { x: 0, y: 1.6, z: -Math.max(2, l * .25), yaw: 0 },
			balcony: { x: 0, y: Math.max(3, h * .62), z: l * .42, yaw: 180 },
			custom: { x: 2.5, y: 1.65, z: l * .08, yaw: 195 }
		}
	};
}
function loadInitialAcousticScene(roomObj) {
	if (typeof SF !== "undefined" && SF.storage && typeof SF.storage.getJson === "function") {
		const saved = SF.storage.getJson(ACOUSTIC_SCENE_STORAGE_KEY, null);
		if (saved && typeof saved === "object" && saved.room && Array.isArray(saved.mics) && Array.isArray(saved.speakers)) {
			return saved;
		}
	}
	const created = typeof SF !== "undefined" && SF.acoustics && typeof SF.acoustics.createDefaultAcousticScene === "function"
		? SF.acoustics.createDefaultAcousticScene(roomObj?.preset || "club")
		: null;
	return created && typeof created === "object" ? created : makeFallbackAcousticScene(roomObj);
}
function persistAcousticScene(scene) {
	if (typeof SF === "undefined" || !SF.storage || typeof SF.storage.setJson !== "function") return;
	if (scene && typeof scene === "object") SF.storage.setJson(ACOUSTIC_SCENE_STORAGE_KEY, scene);
}
function loadInitialSnapshot() {
	const base = createDefaultMixerSnapshot();
	if (typeof window === "undefined") return base;
	try {
		const raw = window.localStorage.getItem(IO_PATCH_STORAGE_KEY);
		if (!raw) return base;
		const saved = JSON.parse(raw);
		if (Array.isArray(saved.strips)) saved.strips.forEach((s) => {
			if (typeof s.id === "number" && base.strips[s.id]) {
				if (typeof s.name === "string") base.strips[s.id].name = s.name;
				if (typeof s.sourceNote === "string") base.strips[s.id].sourceNote = s.sourceNote;
				if (s.cat) base.strips[s.id].cat = s.cat;
			}
		});
		if (Array.isArray(saved.stFxStrips)) saved.stFxStrips.forEach((st) => {
			const target = base.stFxStrips.find((x) => x.id === st.id);
			if (target) {
				if (typeof st.name === "string") target.name = st.name;
				if (st.cat) target.cat = st.cat;
			}
		});
		if (saved.busMasters && typeof saved.busMasters === "object") for (const b of MIX_BUS_DEFS) {
			const entry = saved.busMasters[b.key];
			if (entry) {
				if (typeof entry.label === "string") base.busMasters[b.key].label = entry.label;
				if (typeof entry.roleNote === "string") base.busMasters[b.key].roleNote = entry.roleNote;
			}
		}
	} catch {}
	return base;
}
function persistIoPatch(snap) {
	if (typeof window === "undefined") return;
	try {
		const payload = {
			strips: snap.strips.map((s) => ({ id: s.id, name: s.name, sourceNote: s.sourceNote ?? "", cat: s.cat })),
			stFxStrips: snap.stFxStrips.map((st) => ({ id: st.id, name: st.name, cat: st.cat })),
			busMasters: Object.fromEntries(MIX_BUS_DEFS.map((b) => [b.key, {
				label: snap.busMasters[b.key]?.label ?? "",
				roleNote: snap.busMasters[b.key]?.roleNote ?? ""
			}]))
		};
		window.localStorage.setItem(IO_PATCH_STORAGE_KEY, JSON.stringify(payload));
	} catch {}
}
function App() {
	const [activeTab, setActiveTab] = import_react.useState("link");
	const [selectedCh, setSelectedCh] = import_react.useState(0);
	const [faderBank, setFaderBank] = import_react.useState(0);
	const [deckDensity, setDeckDensity] = import_react.useState("bank12");
	const [busMode, setBusMode] = import_react.useState("LR");
	const [geqFlip, setGeqFlip] = import_react.useState(false);
	const [selectedTarget, setSelectedTarget] = import_react.useState({ kind: "ch", ch: 0, bus: "LR" });
	const [flowStep, setFlowStep] = import_react.useState(1);
	const [fullscreenShow, setFullscreenShow] = import_react.useState(false);
	const [flowCollapsed, setFlowCollapsed] = import_react.useState(false);
	const [quModalOpen, setQuModalOpen] = import_react.useState(false);
	const [snapshot, setSnapshot] = import_react.useState(() => loadInitialSnapshot());
	const [virtualDesk, setVirtualDesk] = import_react.useState(() => createDefaultMixerSnapshot());
	const [wsOpen, setWsOpen] = import_react.useState(false);
	const [bridgeConnected, setBridgeConnected] = import_react.useState(true);
	const [connMode, setConnMode] = import_react.useState("virtual");
	const [connectionState, setConnectionState] = import_react.useState("virtual");
	const [detectedModel, setDetectedModel] = import_react.useState(null);
	const [firmwareVersion, setFirmwareVersion] = import_react.useState(null);
	const [quIp, setQuIp] = import_react.useState("192.168.1.60");
	const [quPort, setQuPort] = import_react.useState(51325);
	const [family, setFamily] = import_react.useState("classic");
	const [midiChannel, setMidiChannel] = import_react.useState(0);
	const [autoMidiChannel, setAutoMidiChannel] = import_react.useState(true);
	const [liveMeters, setLiveMeters] = import_react.useState(false);
	const [rxOmni, setRxOmni] = import_react.useState(true);
	const [runningStatusEnabled, setRunningStatusEnabled] = import_react.useState(true);
	const [fragmentationEnabled, setFragmentationEnabled] = import_react.useState(false);
	const [statusNotice, setStatusNotice] = import_react.useState("Ready to connect & verify two-way Qu V1.9+ MIDI/NRPN communication");
	const [syncBanner, setSyncBanner] = import_react.useState(null);
	const [autoSyncOnFind, setAutoSyncOnFind] = import_react.useState(true);
	const [downloadingKind, setDownloadingKind] = import_react.useState(null);
	const [lanScan, setLanScan] = import_react.useState({
		scanning: false,
		pct: 0,
		subnets: [],
		scannedCount: 0,
		totalCount: 0,
		mixers: [],
		msg: ""
	});
	const [logEntries, setLogEntries] = import_react.useState([]);
	const [lastBoardRx, setLastBoardRx] = import_react.useState(null);
	const [lastHwActivity, setLastHwActivity] = import_react.useState(null);
	const [rawRx, setRawRx] = import_react.useState(null);
	const [txCount, setTxCount] = import_react.useState(0);
	const [rxCount, setRxCount] = import_react.useState(0);
	const [autoFollowBoard, setAutoFollowBoard] = import_react.useState(true);
	const [inspectorPaused, setInspectorPaused] = import_react.useState(false);
	const [echoBlockedCount, setEchoBlockedCount] = import_react.useState(0);
	const [coalescedCount, setCoalescedCount] = import_react.useState(0);
	const [feCount, setFeCount] = import_react.useState(0);
	const [audioEnabled, setAudioEnabled] = import_react.useState(false);
	const [room, setRoom] = import_react.useState(ROOM_PRESETS.club);
	const [crowdPct, setCrowdPct] = import_react.useState(45);
	const [micPattern, setMicPattern] = import_react.useState("cardioid");
	const [wedgeProfile, setWedgeProfile] = import_react.useState("coax12");
	const [mtxDelayMs, setMtxDelayMs] = import_react.useState(31);
	const [feedbackHz, setFeedbackHz] = import_react.useState(2500);
	const [ringDrillActive, setRingDrillActive] = import_react.useState(false);
	const [stripSources, setStripSourcesState] = import_react.useState(() => loadInitialStripSources());
	const [acousticScene, setAcousticScene] = import_react.useState(() => loadInitialAcousticScene(ROOM_PRESETS.club));
	const [listenerPos, setListenerPos] = import_react.useState("foh");
	const [registryVersion, setRegistryVersion] = import_react.useState(0);
	const [patchState, setPatchState] = import_react.useState(() => typeof SF !== "undefined" && SF.patch && typeof SF.patch.getState === "function" ? SF.patch.getState() : { activeInputs: Array.from({ length: 24 }, (_, i) => i), activeOutputs: MIX_BUS_DEFS.map((b) => b.key), maxInputs: 24, maxOutputs: MIX_BUS_DEFS.length, version: 1 });
	const [lastPatchUndo, setLastPatchUndo] = import_react.useState(null);
	const [meters, setMeters] = import_react.useState(() => Array(24).fill(0));
	const [masterMeters, setMasterMeters] = import_react.useState({ l: 0, r: 0 });
	const [selectedLiveMeter, setSelectedLiveMeter] = import_react.useState({ inputDb: -48, grDb: 0 });
	const wsRef = import_react.useRef(null);
	const snapshotRef = import_react.useRef(snapshot);
	const stripSourcesRef = import_react.useRef(stripSources);
	const acousticSceneRef = import_react.useRef(acousticScene);
	const busModeRef = import_react.useRef(busMode);
	const patchStateRef = import_react.useRef(patchState);
	const patchStashRef = import_react.useRef({ inputs: {}, outputs: {} });
	const familyRef = import_react.useRef(family);
	const midiChRef = import_react.useRef(midiChannel);
	const connModeRef = import_react.useRef(connMode);
	const bridgeConnectedRef = import_react.useRef(bridgeConnected);
	const liveMetersRef = import_react.useRef(liveMeters);
	const selectedChRef = import_react.useRef(selectedCh);
	const autoFollowRef = import_react.useRef(autoFollowBoard);
	const pausedRef = import_react.useRef(inspectorPaused);
	const deckDensityRef = import_react.useRef(deckDensity);
	const audioEnabledRef = import_react.useRef(audioEnabled);
	const sfCtxRef = import_react.useRef(null);
	const logIdRef = import_react.useRef(1);
	const echoGuardRef = import_react.useRef(new EchoGuard());
	const audioEngineRef = import_react.useRef(new WebAudioMixerEngine());
	const simTouchStepRef = import_react.useRef(0);
	const lastHwMeterAtRef = import_react.useRef(0);
	const nameDebounceRef = import_react.useRef(new Map());
	import_react.useEffect(() => { snapshotRef.current = snapshot; }, [snapshot]);
	import_react.useEffect(() => { stripSourcesRef.current = stripSources; }, [stripSources]);
	import_react.useEffect(() => { acousticSceneRef.current = acousticScene; }, [acousticScene]);
	import_react.useEffect(() => { busModeRef.current = busMode; }, [busMode]);
	import_react.useEffect(() => { patchStateRef.current = patchState; }, [patchState]);
	import_react.useEffect(() => { familyRef.current = family; }, [family]);
	import_react.useEffect(() => { midiChRef.current = midiChannel; }, [midiChannel]);
	import_react.useEffect(() => { connModeRef.current = connMode; }, [connMode]);
	import_react.useEffect(() => { bridgeConnectedRef.current = bridgeConnected; }, [bridgeConnected]);
	import_react.useEffect(() => { liveMetersRef.current = liveMeters; }, [liveMeters]);
	import_react.useEffect(() => { selectedChRef.current = selectedCh; }, [selectedCh]);
	import_react.useEffect(() => { autoFollowRef.current = autoFollowBoard; }, [autoFollowBoard]);
	import_react.useEffect(() => { pausedRef.current = inspectorPaused; }, [inspectorPaused]);
	import_react.useEffect(() => { deckDensityRef.current = deckDensity; }, [deckDensity]);
	import_react.useEffect(() => { audioEnabledRef.current = audioEnabled; }, [audioEnabled]);
	import_react.useEffect(() => { persistStripSources(stripSources); }, [stripSources]);
	import_react.useEffect(() => { persistAcousticScene(acousticScene); }, [acousticScene]);
	import_react.useEffect(() => {
		if (typeof SF === "undefined" || typeof SF.onRegistryChange !== "function") return;
		return SF.onRegistryChange(() => setRegistryVersion((v) => v + 1));
	}, []);
	import_react.useEffect(() => {
		if (typeof SF === "undefined" || !SF.bus || typeof SF.bus.on !== "function") return;
		return SF.bus.on("patch:changed", (evt) => {
			if (!evt || !evt.state) return;
			const nextState = evt.state;
			setPatchState(nextState);
			patchStateRef.current = nextState;
			const removedIn = Array.isArray(evt.removedInputs) ? evt.removedInputs : [];
			const addedIn = Array.isArray(evt.addedInputs) ? evt.addedInputs : [];
			const removedOut = Array.isArray(evt.removedOutputs) ? evt.removedOutputs : [];
			const addedOut = Array.isArray(evt.addedOutputs) ? evt.addedOutputs : [];

			if (removedIn.length > 0 && evt.cleanRemoved !== false) {
				const curSnap = snapshotRef.current;
				const curSources = stripSourcesRef.current;
				const curScene = acousticSceneRef.current;
				const removedSet = new Set(removedIn);
				const removedInfo = [];
				for (const ch of removedIn) {
					const st = curSnap.strips[ch];
					const src = curSources && curSources[ch] ? curSources[ch] : null;
					const mic = curScene && Array.isArray(curScene.mics) ? curScene.mics.find((m) => m && m.stripId === ch) ?? null : null;
					if (st) {
						patchStashRef.current.inputs[ch] = {
							strip: {
								...st,
								sends: { ...(st.sends || {}) },
								mixAssigns: { ...(st.mixAssigns || {}) },
								mixPrePost: { ...(st.mixPrePost || {}) },
								peqBands: Array.isArray(st.peqBands) ? st.peqBands.map((b) => ({ ...b })) : makeFlatPeqBands()
							},
							source: src,
							mic: mic ? { ...mic, pos: mic.pos ? { ...mic.pos } : undefined, aim: mic.aim ? { ...mic.aim } : undefined } : null
						};
						removedInfo.push({ ch, name: st.name || "", hasSource: Boolean(src), hasMic: Boolean(mic), hadMeta: Boolean(st.name.trim() || (st.sourceNote || "").trim() || st.cat !== "none") });
					}
					audioEngineRef.current.assignSource?.(ch, null);
				}
				setSnapshot((prev) => {
					const nextStrips = prev.strips.slice();
					let changed = false;
					for (const ch of removedIn) {
						const cur = nextStrips[ch];
						if (!cur) continue;
						changed = true;
						nextStrips[ch] = {
							...cur,
							name: "",
							sourceNote: "",
							cat: "none",
							mute: true,
							fader: -60,
							sends: makeDefaultSends(),
							mixAssigns: Object.fromEntries(SEND_BUS_KEYS.map((k) => [k, false]))
						};
					}
					if (!changed) return prev;
					const next = { ...prev, strips: nextStrips };
					persistIoPatch(next);
					return next;
				});
				setStripSourcesState((prev) => {
					let changed = false;
					const next = { ...prev };
					for (const ch of removedIn) {
						if (ch in next) { delete next[ch]; changed = true; }
					}
					return changed ? next : prev;
				});
				setAcousticScene((prev) => {
					if (!prev || !Array.isArray(prev.mics)) return prev;
					const nextMics = prev.mics.filter((m) => !m || !removedSet.has(m.stripId));
					return nextMics.length === prev.mics.length ? prev : { ...prev, mics: nextMics };
				});
				if (evt.action === "remove_input" && removedInfo.length === 1) {
					const info = removedInfo[0];
					const hadAssignment = info.hadMeta || info.hasSource || info.hasMic;
					const chLabel = `CH ${String(info.ch + 1).padStart(2, "0")}`;
					const details = [];
					if (info.name.trim()) details.push(`"${info.name.trim()}"`);
					if (info.hasSource) details.push("source");
					if (info.hasMic) details.push("mic");
					setLastPatchUndo({
						kind: "input",
						ch: info.ch,
						hadAssignment,
						message: hadAssignment
							? `${chLabel} deactivated & cleared (${details.join(", ")} stashed for restore).`
							: `${chLabel} deactivated (muted, fader −∞).`
					});
				}
			}

			if (addedIn.length > 0 && !evt.skipRestore) {
				const toRestore = addedIn.map((ch) => ({ ch, stash: patchStashRef.current.inputs[ch] })).filter((x) => Boolean(x.stash));
				if (toRestore.length > 0) {
					setSnapshot((prev) => {
						const nextStrips = prev.strips.slice();
						for (const item of toRestore) nextStrips[item.ch] = { ...prev.strips[item.ch], ...item.stash.strip, id: item.ch };
						const next = { ...prev, strips: nextStrips };
						persistIoPatch(next);
						return next;
					});
					setStripSourcesState((prev) => {
						let changed = false;
						const next = { ...prev };
						for (const item of toRestore) {
							if (item.stash.source) {
								next[item.ch] = item.stash.source;
								audioEngineRef.current.assignSource?.(item.ch, item.stash.source);
								changed = true;
							}
						}
						return changed ? next : prev;
					});
					setAcousticScene((prev) => {
						if (!prev || !Array.isArray(prev.mics)) return prev;
						const curMics = prev.mics.slice();
						let changed = false;
						for (const item of toRestore) {
							if (item.stash.mic && !curMics.some((m) => m && m.stripId === item.ch)) {
								curMics.push(item.stash.mic);
								changed = true;
							}
						}
						return changed ? { ...prev, mics: curMics } : prev;
					});
					for (const item of toRestore) delete patchStashRef.current.inputs[item.ch];
				}
				setLastPatchUndo((prev) => prev && prev.kind === "input" && addedIn.includes(prev.ch) ? null : prev);
			}

			if (removedOut.length > 0 && evt.cleanRemoved !== false) {
				const curSnap = snapshotRef.current;
				const removedInfo = [];
				for (const bus of removedOut) {
					if (bus === "LR") continue;
					const bm = curSnap.busMasters[bus];
					if (bm) {
						patchStashRef.current.outputs[bus] = {
							busMaster: { ...bm, geqCuts: { ...(bm.geqCuts || makeFlatGeqCuts()) } },
							sendsByStrip: curSnap.strips.map((s) => s.sends ? s.sends[bus] : -60),
							assignsByStrip: curSnap.strips.map((s) => s.mixAssigns ? Boolean(s.mixAssigns[bus]) : false)
						};
						removedInfo.push({ bus, label: bm.label || "", hadMeta: Boolean((bm.label || "").trim() || (bm.roleNote || "").trim()) });
					}
				}
				setSnapshot((prev) => {
					const nextBusMasters = { ...prev.busMasters };
					for (const bus of removedOut) {
						if (bus === "LR" || !nextBusMasters[bus]) continue;
						nextBusMasters[bus] = {
							...nextBusMasters[bus],
							label: "",
							roleNote: "",
							fader: -60,
							mute: true,
							geqEnabled: false,
							geqCuts: makeFlatGeqCuts()
						};
					}
					const nextStrips = prev.strips.map((s) => {
						const nextSends = { ...s.sends };
						const nextAssigns = { ...(s.mixAssigns || {}) };
						for (const bus of removedOut) {
							if (bus === "LR") continue;
							if (bus in nextSends) nextSends[bus] = -60;
							if (bus in nextAssigns) nextAssigns[bus] = false;
						}
						return { ...s, sends: nextSends, mixAssigns: nextAssigns };
					});
					const next = { ...prev, busMasters: nextBusMasters, strips: nextStrips };
					persistIoPatch(next);
					return next;
				});
				if (evt.action === "remove_output" && removedInfo.length === 1) {
					const info = removedInfo[0];
					setLastPatchUndo({
						kind: "output",
						bus: info.bus,
						hadAssignment: info.hadMeta,
						message: info.hadMeta
							? `Output ${info.bus} deactivated & cleared ("${info.label.trim()}" stashed for restore).`
							: `Output ${info.bus} deactivated (muted, master −∞).`
					});
				}
			}

			if (addedOut.length > 0 && !evt.skipRestore) {
				const toRestore = addedOut.map((bus) => ({ bus, stash: patchStashRef.current.outputs[bus] })).filter((x) => Boolean(x.stash));
				if (toRestore.length > 0) {
					setSnapshot((prev) => {
						const nextBusMasters = { ...prev.busMasters };
						for (const item of toRestore) nextBusMasters[item.bus] = { ...prev.busMasters[item.bus], ...item.stash.busMaster };
						const nextStrips = prev.strips.map((s, idx) => {
							const nextSends = { ...s.sends };
							const nextAssigns = { ...(s.mixAssigns || {}) };
							for (const item of toRestore) {
								if (Array.isArray(item.stash.sendsByStrip) && item.stash.sendsByStrip[idx] !== void 0) nextSends[item.bus] = item.stash.sendsByStrip[idx];
								if (Array.isArray(item.stash.assignsByStrip) && item.stash.assignsByStrip[idx] !== void 0) nextAssigns[item.bus] = item.stash.assignsByStrip[idx];
							}
							return { ...s, sends: nextSends, mixAssigns: nextAssigns };
						});
						const next = { ...prev, busMasters: nextBusMasters, strips: nextStrips };
						persistIoPatch(next);
						return next;
					});
					for (const item of toRestore) delete patchStashRef.current.outputs[item.bus];
				}
				setLastPatchUndo((prev) => prev && prev.kind === "output" && addedOut.includes(prev.bus) ? null : prev);
			}

			if (Array.isArray(nextState.activeInputs) && nextState.activeInputs.length > 0 && !nextState.activeInputs.includes(selectedChRef.current)) {
				const fallbackCh = nextState.activeInputs[0];
				setSelectedCh(fallbackCh);
				if (deckDensityRef.current === "bank12") setFaderBank(fallbackCh < 12 ? 0 : 1);
			}
			if (busModeRef.current !== "LR" && Array.isArray(nextState.activeOutputs) && !nextState.activeOutputs.includes(busModeRef.current)) {
				setBusMode("LR");
				setGeqFlip(false);
			}
		});
	}, []);
	const appendLog = import_react.useCallback((dir, ev, bytes) => {
		if (pausedRef.current) return;
		const desc = describeQuEvent(ev, (ch) => snapshotRef.current.strips[ch]?.name ?? "");
		const entry = {
			id: logIdRef.current++,
			time: nowStamp(),
			dir,
			category: desc.category,
			ch: desc.ch,
			summary: desc.summary,
			hex: bytesToHex(bytes)
		};
		if (dir === "RX") setLastBoardRx(entry);
		setLogEntries((prev) => [entry, ...prev].slice(0, 120));
	}, []);
	const sendWs = import_react.useCallback((payload) => {
		const ws = wsRef.current;
		if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
	}, []);
	const txCoalescerRef = import_react.useRef(null);
	if (!txCoalescerRef.current) txCoalescerRef.current = new QuTxCoalescer((item) => {
		const ws = wsRef.current;
		if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({
			cmd: "qu_tx",
			event: item.event,
			bytes: item.bytes
		}));
		setTxCount((c) => c + 1);
		setCoalescedCount(txCoalescerRef.current?.totalCoalesced ?? 0);
		appendLog("TX", item.event, item.bytes);
	}, 4);
	import_react.useEffect(() => {
		return () => {
			txCoalescerRef.current?.clear();
			nameDebounceRef.current.forEach((t) => clearTimeout(t));
			nameDebounceRef.current.clear();
			audioEngineRef.current?.dispose?.();
		};
	}, []);
	const applyServerConfig = import_react.useCallback((cfg, data) => {
		if (cfg) {
			if (cfg.mode) setConnMode(cfg.mode);
			if (cfg.quIp) setQuIp(cfg.quIp);
			if (typeof cfg.quPort === "number") setQuPort(cfg.quPort);
			if (cfg.family) setFamily(cfg.family);
			if (typeof cfg.midiChannel === "number") setMidiChannel(cfg.midiChannel);
			if (typeof cfg.autoMidiChannel === "boolean") setAutoMidiChannel(cfg.autoMidiChannel);
			if (typeof cfg.liveMeters === "boolean") setLiveMeters(cfg.liveMeters);
			if (typeof cfg.rxOmni === "boolean") setRxOmni(cfg.rxOmni);
			if (typeof cfg.simulateRunningStatus === "boolean") setRunningStatusEnabled(cfg.simulateRunningStatus);
			if (typeof cfg.simulateFragmentation === "boolean") setFragmentationEnabled(cfg.simulateFragmentation);
		}
		const model = cfg?.detectedModel !== void 0 ? cfg.detectedModel : data?.detectedModel;
		if (model !== void 0) setDetectedModel(model || null);
		const fw = cfg?.firmwareVersion !== void 0 ? cfg.firmwareVersion : data?.firmwareVersion;
		if (fw !== void 0) setFirmwareVersion(fw || null);
		const cState = cfg?.connectionState ?? data?.connectionState;
		if (typeof cState === "string") setConnectionState(cState);
		else if (cfg?.mode === "virtual") setConnectionState("virtual");
		else if (typeof data?.connected === "boolean") setConnectionState(data.connected ? "connected" : "offline");
	}, []);
	import_react.useEffect(() => {
		let alive = true;
		let reconnectTimer = null;
		const connect = () => {
			if (!alive) return;
			const url = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/qu`;
			const ws = new WebSocket(url);
			wsRef.current = ws;
			ws.onopen = () => {
				if (!alive) return;
				setWsOpen(true);
			};
			ws.onmessage = (msgEv) => {
				if (!alive) return;
				let data;
				try {
					data = JSON.parse(String(msgEv.data));
				} catch {
					return;
				}
				const type = data.type;
				if (type === "hello") {
					applyServerConfig(data.config, data);
					setBridgeConnected(Boolean(data.connected));
					if (data.virtualDesk) setVirtualDesk(normalizeMixerSnapshot(data.virtualDesk));
					if (data.config?.mode === "physical" && data.deskState) setSnapshot(normalizeMixerSnapshot(data.deskState));
					const stats = data.stats;
					if (typeof stats?.fe === "number") setFeCount(stats.fe);
					return;
				}
				if (type === "status") {
					setBridgeConnected(Boolean(data.connected));
					applyServerConfig(data.config, data);
					if ((data.config?.mode ?? connModeRef.current) === "physical" && data.deskState) setSnapshot(normalizeMixerSnapshot(data.deskState));
					if (typeof data.msg === "string") setStatusNotice(data.msg);
					return;
				}
				if (type === "active_sense") {
					if (typeof data.count === "number") setFeCount(data.count);
					return;
				}
				if (type === "qu_meters") {
					if (connModeRef.current === "physical" && liveMetersRef.current) {
						lastHwMeterAtRef.current = Date.now();
						const sArr = Array.isArray(data.strips) ? data.strips : [];
						const grArr = Array.isArray(data.gr) ? data.gr : [];
						const activeFn = (idx) => typeof SF !== "undefined" && SF.patch && typeof SF.patch.isInputActive === "function" ? SF.patch.isInputActive(idx) : true;
						const maskedStrips = Array.from({ length: 24 }, (_, idx) => activeFn(idx) && typeof sArr[idx] === "number" ? sArr[idx] : -60);
						const maskedGr = Array.from({ length: 24 }, (_, idx) => activeFn(idx) && typeof grArr[idx] === "number" ? Math.abs(grArr[idx]) : 0);
						const nextMeters = maskedStrips.map(meterDbToSegments);
						setMeters(nextMeters);
						setMasterMeters({
							l: meterDbToSegments(data.masterL),
							r: meterDbToSegments(data.masterR)
						});
						const sel = selectedChRef.current;
						setSelectedLiveMeter({
							inputDb: activeFn(sel) && typeof sArr[sel] === "number" ? sArr[sel] : -54,
							grDb: maskedGr[sel] ?? 0
						});
						if (typeof SF !== "undefined" && SF.bus) {
							SF.bus.emit("meters", {
								strips: maskedStrips,
								gr: maskedGr,
								masterL: typeof data.masterL === "number" ? data.masterL : -60,
								masterR: typeof data.masterR === "number" ? data.masterR : -60,
								t: Date.now()
							});
						}
					}
					return;
				}
				if (type === "raw_rx") {
					setRawRx({
						bytesReceived: Number(data.bytesReceived ?? 0),
						hexPreview: String(data.hexPreview ?? ""),
						detectedMidiChannel: typeof data.detectedMidiChannel === "number" ? data.detectedMidiChannel : null,
						decodedCount: Number(data.decodedCount ?? 0),
						timestamp: nowStamp()
					});
					return;
				}
				if (type === "virtual_desk_state") {
					if (data.virtualDesk) setVirtualDesk(normalizeMixerSnapshot(data.virtualDesk));
					return;
				}
				if (type === "qu_rx" && data.event) {
					const ev = data.event;
					const bytes = Array.isArray(data.bytes) ? data.bytes : [];
					const isSync = Boolean(data.isSync);
					if (data.virtualDesk) setVirtualDesk(normalizeMixerSnapshot(data.virtualDesk));
					if (ev.control === "sysex_firmware") {
						if (ev.modelName) setDetectedModel(ev.modelName);
						if (ev.version) setFirmwareVersion(ev.version);
					}
					const lockKey = getControlLockKey(ev);
					if (echoGuardRef.current.shouldBlockRemote(lockKey, isSync)) {
						setEchoBlockedCount(echoGuardRef.current.blockedEchoCount);
						return;
					}
					setRxCount((c) => c + 1);
					setSnapshot((prev) => applyControlEventToSnapshot(prev, ev));
					appendLog("RX", ev, bytes);
					if (typeof SF !== "undefined" && SF.bus) {
						SF.bus.emit("control", { event: ev, source: "desk", t: Date.now() });
						if (ev.control === "softkey") SF.bus.emit("show:softkey", ev);
					}
					if (ev.control === "softkey" && ev.action === "toggle_fullscreen") {
						setFullscreenShow((prev) => {
							const next = !prev;
							if (next) {
								setActiveTab("venue");
								setFlowStep(6);
							}
							return next;
						});
					}
					const actAt = Date.now();
					if (isBusTargetControl(ev.control, ev) && typeof ev.bus === "string" && ev.bus) {
						const busSel = { kind: "bus", ch: selectedChRef.current, bus: ev.bus, control: ev.control, source: "desk", at: actAt };
						setBusMode(ev.bus);
						setSelectedTarget(busSel);
						setLastHwActivity(busSel);
						if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("ui:sel", busSel);
					} else if (isChannelTargetControl(ev.control, ev) && "ch" in ev && typeof ev.ch === "number" && ev.ch >= 0 && ev.ch < 24) {
						const chIdx = ev.ch;
						const chActive = typeof SF !== "undefined" && SF.patch && typeof SF.patch.isInputActive === "function" ? SF.patch.isInputActive(chIdx) : true;
						if (chActive && (ev.control === "sel" || autoFollowRef.current)) {
							const chSel = { kind: "ch", ch: chIdx, bus: busModeRef.current, control: ev.control, source: "desk", at: actAt };
							setSelectedCh(chIdx);
							if (deckDensityRef.current === "bank12") setFaderBank(chIdx < 12 ? 0 : 1);
							setSelectedTarget(chSel);
							setLastHwActivity({ kind: "ch", ch: chIdx, bus: null, control: ev.control, source: "desk", at: actAt });
							if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("ui:sel", chSel);
						}
					}
					return;
				}
				if (type === "qu_rx_batch" && Array.isArray(data.frames)) {
					const frames = data.frames;
					setRxCount((c) => c + frames.length);
					setSnapshot((prev) => {
						let next = prev;
						for (const f of frames) next = applyControlEventToSnapshot(next, f.event);
						return next;
					});
					if (frames.length > 0) {
						const last = frames[frames.length - 1];
						appendLog("SYNC", last.event, last.bytes);
					}
					return;
				}
				if (type === "sync_progress") {
					const banner = {
						direction: data.direction === "pull" ? "pull" : "push",
						pct: Number(data.pct ?? 0),
						sent: Number(data.sent ?? 0),
						total: Number(data.total ?? 0),
						done: Boolean(data.done),
						msg: String(data.msg ?? "")
					};
					setSyncBanner(banner);
					if (data.virtualDesk) setVirtualDesk(normalizeMixerSnapshot(data.virtualDesk));
					if (banner.done) {
						setStatusNotice(banner.msg);
						setTimeout(() => {
							setSyncBanner((cur) => cur && cur.done && cur.msg === banner.msg ? null : cur);
						}, 3500);
					}
					return;
				}
				if (type === "lan_scan_progress" || type === "lan_scan_result") {
					const mixers = Array.isArray(data.mixers) ? data.mixers : [];
					const subnets = Array.isArray(data.subnets) ? data.subnets : [];
					const scanning = type === "lan_scan_progress" ? Boolean(data.scanning ?? true) : false;
					const msg = String(data.msg ?? "");
					setLanScan({
						scanning,
						pct: Number(data.pct ?? (scanning ? 0 : 100)),
						subnets,
						scannedCount: Number(data.scannedCount ?? 0),
						totalCount: Number(data.totalCount ?? 0),
						mixers,
						msg,
						lastScannedAt: type === "lan_scan_result" ? nowStamp() : void 0
					});
					if (type === "lan_scan_result") {
						if (mixers.length > 0) {
							setQuIp(mixers[0].ip);
							setQuPort(mixers[0].port);
						}
						if (msg) setStatusNotice(msg);
					}
				}
			};
			ws.onclose = () => {
				if (!alive) return;
				setWsOpen(false);
				reconnectTimer = setTimeout(connect, 1500);
			};
			ws.onerror = () => {
				ws.close();
			};
		};
		connect();
		return () => {
			alive = false;
			if (reconnectTimer) clearTimeout(reconnectTimer);
			wsRef.current?.close();
		};
	}, [appendLog, applyServerConfig]);
	const metrics = import_react.useMemo(() => {
		const m1GeqCuts = snapshot.busMasters?.M1?.geqCuts ?? snapshot.geqCuts;
		const params = {
			room, crowdPct, micPattern, wedgeProfile, mtxDelayMs, feedbackHz, ringDrillActive,
			strips: snapshot.strips,
			busMasters: snapshot.busMasters,
			geqCuts: m1GeqCuts,
			m1GeqCuts,
			scene: acousticScene,
			listenerPos
		};
		if (typeof SF !== "undefined" && SF.acoustics && typeof SF.acoustics.computeAcousticsV2 === "function") {
			return SF.acoustics.computeAcousticsV2(params);
		}
		return computeAcoustics(params);
	}, [room, crowdPct, micPattern, wedgeProfile, mtxDelayMs, feedbackHz, ringDrillActive, snapshot, acousticScene, listenerPos, patchState]);
	import_react.useEffect(() => {
		if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("snapshot", { snapshot, t: Date.now() });
	}, [snapshot]);
	import_react.useEffect(() => {
		if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("acoustics", { metrics, t: Date.now() });
	}, [metrics]);
	import_react.useEffect(() => {
		if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("audio_state", { enabled: audioEnabled, listener: listenerPos, t: Date.now() });
	}, [audioEnabled, listenerPos]);
	import_react.useEffect(() => {
		if (audioEnabled) {
			const liveFbHz = ringDrillActive ? feedbackHz : (metrics.worstFeedbackHz || feedbackHz);
			audioEngineRef.current.sync(snapshot, liveFbHz, metrics.loopGain, ringDrillActive ? { ...metrics, _ringDrillOverride: true } : metrics);
		}
	}, [audioEnabled, snapshot, feedbackHz, metrics, ringDrillActive, patchState]);
	import_react.useEffect(() => {
		if (audioEnabled) audioEngineRef.current.setScene?.(acousticScene);
	}, [audioEnabled, acousticScene]);
	import_react.useEffect(() => {
		if (audioEnabled) audioEngineRef.current.setListener?.(listenerPos);
	}, [audioEnabled, listenerPos]);
	import_react.useEffect(() => {
		if (audioEnabled) audioEngineRef.current.syncSources?.(stripSources);
	}, [audioEnabled, stripSources]);
	import_react.useEffect(() => {
		const startTs = performance.now();
		const timer = setInterval(() => {
			if (connModeRef.current === "physical" && liveMetersRef.current && Date.now() - lastHwMeterAtRef.current < 1500) return;
			const cur = snapshotRef.current;
			const activeFn = (idx) => typeof SF !== "undefined" && SF.patch && typeof SF.patch.isInputActive === "function" ? SF.patch.isInputActive(idx) : true;
			const eng = audioEngineRef.current;
			if (audioEnabledRef.current && eng && typeof eng.getMeters === "function") {
				const em = eng.getMeters();
				if (em && Array.isArray(em.strips) && em.strips.length > 0) {
					const stripsDb = Array.from({ length: 24 }, (_, i) => {
						if (!activeFn(i)) return -60;
						const v = em.strips[i];
						if (typeof v === "number" && Number.isFinite(v)) return v;
						if (v && typeof v.rmsDb === "number" && Number.isFinite(v.rmsDb)) return v.rmsDb;
						if (v && typeof v.peakDb === "number" && Number.isFinite(v.peakDb)) return v.peakDb;
						return -60;
					});
					const grArr = Array.from({ length: 24 }, (_, i) => {
						if (!activeFn(i)) return 0;
						if (Array.isArray(em.gr) && typeof em.gr[i] === "number" && Number.isFinite(em.gr[i])) return Math.abs(em.gr[i]);
						const st = cur.strips[i];
						const over = st && st.compEnabled ? Math.max(0, stripsDb[i] - st.compThresh) : 0;
						return over > 0 ? Math.min(18, over * (1 - 1 / Math.max(1, st.compRatio))) : 0;
					});
					const rawMasterL = em.master && typeof em.master.l === "number" ? em.master.l : typeof em.masterL === "number" ? em.masterL : -60;
					const rawMasterR = em.master && typeof em.master.r === "number" ? em.master.r : typeof em.masterR === "number" ? em.masterR : -60;
					const lufs = em.master && typeof em.master.lufs === "number" && Number.isFinite(em.master.lufs) ? em.master.lufs : typeof em.lufs === "number" && Number.isFinite(em.lufs) ? em.lufs : void 0;
					const nextMeters = stripsDb.map(meterDbToSegments);
					setMeters(nextMeters);
					setMasterMeters({ l: meterDbToSegments(rawMasterL), r: meterDbToSegments(rawMasterR) });
					const selIdx = selectedChRef.current;
					setSelectedLiveMeter({ inputDb: stripsDb[selIdx] ?? -60, grDb: grArr[selIdx] ?? 0 });
					if (typeof SF !== "undefined" && SF.bus) {
						const payload = { strips: stripsDb, gr: grArr, masterL: rawMasterL, masterR: rawMasterR, t: Date.now() };
						if (lufs !== void 0) payload.lufs = lufs;
						SF.bus.emit("meters", payload);
					}
					return;
				}
			}
			const t = (performance.now() - startTs) * .001;
			const nextMeters = new Array(24);
			const simStripsDb = new Array(24);
			const simGrDb = new Array(24);
			let lrSum = 0;
			for (let i = 0; i < cur.strips.length; i++) {
				const s = cur.strips[i];
				if (!activeFn(i) || s.mute || s.fader <= -58) {
					nextMeters[i] = 0;
					simStripsDb[i] = -60;
					simGrDb[i] = 0;
					continue;
				}
				const beat = s.cat === "drums" ? .55 + .45 * Math.pow(Math.max(0, Math.sin(t * 6.2 + i * 1.1)), 2) : s.cat === "vox" ? .62 + .32 * Math.sin(t * 2.8 + i * .7) * Math.cos(t * 1.3 + i) : .58 + .28 * Math.sin(t * 3.4 + i * .9);
				const preampDrive = (s.gain - 24) * .14;
				const faderNorm = Math.max(0, (s.fader + 48) / 58);
				const segs = Math.max(0, Math.min(12, Math.round(faderNorm * 10.5 * beat + preampDrive)));
				nextMeters[i] = segs;
				const chDb = approxSegmentsToDb(segs);
				simStripsDb[i] = chDb;
				const chOver = s.compEnabled ? Math.max(0, chDb - s.compThresh) : 0;
				simGrDb[i] = chOver > 0 ? Math.min(18, chOver * (1 - 1 / Math.max(1, s.compRatio))) : 0;
				lrSum += segs;
			}
			const lrMaster = cur.busMasters.LR;
			const lrScale = lrMaster.mute || lrMaster.fader <= -58 ? 0 : Math.max(0, (lrMaster.fader + 48) / 58);
			const baseMaster = Math.min(12, Math.round(lrSum / 11 * lrScale));
			const wobble = lrSum > 0 ? Math.round(Math.sin(t * 5.1) * .8) : 0;
			const nextMasterL = Math.max(0, Math.min(12, baseMaster + wobble));
			const nextMasterR = Math.max(0, Math.min(12, baseMaster - wobble));
			setMeters(nextMeters);
			setMasterMeters({
				l: nextMasterL,
				r: nextMasterR
			});
			const sel = cur.strips[selectedCh] ?? cur.strips[0];
			if (sel) {
				const inDb = sel.mute || sel.fader <= -58 && sel.gain <= 0 ? -54 : Math.max(-50, Math.min(6, -26 + (sel.gain - 20) * .55 + Math.sin(t * 3.7 + sel.id) * 5.5));
				const over = sel.compEnabled ? Math.max(0, inDb - sel.compThresh) : 0;
				const gr = over > 0 ? Math.min(18, over * (1 - 1 / Math.max(1, sel.compRatio))) : 0;
				setSelectedLiveMeter({ inputDb: inDb, grDb: gr });
			}
			if (typeof SF !== "undefined" && SF.bus) {
				SF.bus.emit("meters", {
					strips: simStripsDb,
					gr: simGrDb,
					masterL: approxSegmentsToDb(nextMasterL),
					masterR: approxSegmentsToDb(nextMasterR),
					t: Date.now()
				});
			}
		}, 120);
		return () => clearInterval(timer);
	}, [selectedCh]);
	const handleLocalControl = import_react.useCallback((ev, source) => {
		let enriched = ev;
		if ((ev.control === "preamp_gain" || ev.control === "phantom" || ev.control === "pad") && !ev.source) {
			const s = snapshotRef.current.strips[ev.ch];
			if (s && s.preampSource === "dsnake") enriched = { ...ev, source: "dsnake", socket: s.dsnakeSocket ?? s.id };
		}
		setSnapshot((prev) => applyControlEventToSnapshot(prev, enriched));
		const lockKey = getControlLockKey(enriched);
		echoGuardRef.current.markLocalTouch(lockKey, 240);
		const bytes = encodeQuControl(enriched, midiChRef.current, familyRef.current);
		if (bytes.length > 0 && txCoalescerRef.current) txCoalescerRef.current.enqueue(enriched, bytes);
		const src = typeof source === "string" ? source : "ui";
		const actAt = Date.now();
		const allowSelection = src !== "show" || enriched.control === "sel" || enriched.control === "bus_sel";
		if (allowSelection) {
			if (isBusTargetControl(enriched.control, enriched) && typeof enriched.bus === "string" && enriched.bus) {
				const busSel = { kind: "bus", ch: selectedChRef.current, bus: enriched.bus, control: enriched.control, source: src, at: actAt };
				setBusMode(enriched.bus);
				setSelectedTarget(busSel);
				if (src === "desk") setLastHwActivity(busSel);
				if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("ui:sel", busSel);
			} else if (isChannelTargetControl(enriched.control, enriched) && typeof enriched.ch === "number" && enriched.ch >= 0 && enriched.ch < 24) {
				const chSel = { kind: "ch", ch: enriched.ch, bus: busModeRef.current, control: enriched.control, source: src, at: actAt };
				setSelectedCh(enriched.ch);
				if (deckDensityRef.current === "bank12") setFaderBank(enriched.ch < 12 ? 0 : 1);
				setSelectedTarget(chSel);
				if (src === "desk") setLastHwActivity({ kind: "ch", ch: enriched.ch, bus: null, control: enriched.control, source: src, at: actAt });
				if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("ui:sel", chSel);
			}
		}
		if (enriched.control === "softkey" && enriched.action === "toggle_fullscreen") {
			setFullscreenShow((prev) => {
				const next = !prev;
				if (next) {
					setActiveTab("venue");
					setFlowStep(6);
				}
				return next;
			});
		}
		if (typeof SF !== "undefined" && SF.bus) {
			SF.bus.emit("control", { event: enriched, source: src, t: actAt });
			if (enriched.control === "softkey") SF.bus.emit("show:softkey", enriched);
		}
	}, []);
	const scheduleHardwareNameWrite = import_react.useCallback((key, ev) => {
		if (connModeRef.current !== "physical" || !bridgeConnectedRef.current) return;
		const existing = nameDebounceRef.current.get(key);
		if (existing) clearTimeout(existing);
		const t = setTimeout(() => {
			nameDebounceRef.current.delete(key);
			const bytes = encodeQuControl(ev, midiChRef.current, familyRef.current);
			if (bytes.length > 0 && txCoalescerRef.current) txCoalescerRef.current.enqueue(ev, bytes);
		}, 250);
		nameDebounceRef.current.set(key, t);
	}, []);
	const handleHardwareMove = import_react.useCallback((ev) => {
		sendWs({ cmd: "virtual_hardware_move", event: ev });
	}, [sendWs]);
	const handlePullDesk = import_react.useCallback(() => {
		setTxCount((c) => c + 1);
		setSyncBanner({ direction: "pull", pct: 5, sent: 0, total: 1, done: false, msg: "Sending All-Call SysEx (7F 10 01 F7) to Qu desk..." });
		sendWs({ cmd: "pull_desk_state" });
	}, [sendWs]);
	const handlePullChannelNames = import_react.useCallback(() => {
		setTxCount((c) => c + 1);
		setStatusNotice("Requesting hardware scribble strip names (SysEx 0x01)...");
		sendWs({ cmd: "pull_channel_names" });
	}, [sendWs]);
	const handlePushMix = import_react.useCallback(() => {
		const frames = buildFullSnapshotFrames(snapshotRef.current, midiChRef.current, familyRef.current);
		setTxCount((c) => c + frames.length);
		setSyncBanner({ direction: "push", pct: 5, sent: 0, total: frames.length, done: false, msg: `Queueing ${frames.length} paced V1.9+ MIDI/NRPN frames...` });
		sendWs({ cmd: "push_mix_snapshot", frames: frames.map((f) => f.bytes), paceMs: 3 });
	}, [sendWs]);
	const handleSimulateIncomingMove = import_react.useCallback((ch) => {
		const nextFader = (virtualDesk.strips[ch]?.fader ?? -60) < -15 ? -6 : -18;
		handleHardwareMove({ control: "fader", ch, db: nextFader, raw7: 0 });
	}, [handleHardwareMove, virtualDesk.strips]);
	const handleSimulateBoardTouch = import_react.useCallback(() => {
		const step = simTouchStepRef.current++;
		const patterns = [
			{ control: "fader", ch: 0, db: -6, raw7: 0 },
			{ control: "peq_gain", ch: 0, band: 2, gain: -4.5 },
			{ control: "mute", ch: 0, mute: !virtualDesk.strips[0]?.mute },
			{ control: "comp_thresh", ch: 0, threshold: -22 },
			{ control: "preamp_gain", ch: 1, gainDb: 30 },
			{ control: "send", ch: 0, bus: "M1", db: -8 }
		];
		handleHardwareMove(patterns[step % patterns.length]);
	}, [handleHardwareMove, virtualDesk.strips]);
	const handleUpdateInputMeta = import_react.useCallback((ch, patch) => {
		setSnapshot((prev) => {
			const nextStrips = prev.strips.slice();
			const cur = nextStrips[ch];
			if (!cur) return prev;
			nextStrips[ch] = {
				...cur,
				name: patch.name !== void 0 ? patch.name : cur.name,
				sourceNote: patch.sourceNote !== void 0 ? patch.sourceNote : cur.sourceNote,
				cat: patch.cat !== void 0 ? patch.cat : cur.cat
			};
			const next = { ...prev, strips: nextStrips };
			persistIoPatch(next);
			return next;
		});
		if (patch.name !== void 0) scheduleHardwareNameWrite(`ch:${ch}`, { control: "channel_name", ch, name: patch.name });
	}, [scheduleHardwareNameWrite]);
	const handleUpdateBusMeta = import_react.useCallback((bus, patch) => {
		setSnapshot((prev) => {
			const cur = prev.busMasters[bus];
			if (!cur) return prev;
			const next = {
				...prev,
				busMasters: {
					...prev.busMasters,
					[bus]: {
						...cur,
						label: patch.label !== void 0 ? patch.label : cur.label,
						roleNote: patch.roleNote !== void 0 ? patch.roleNote : cur.roleNote
					}
				}
			};
			persistIoPatch(next);
			return next;
		});
		if (patch.label !== void 0) scheduleHardwareNameWrite(`bus:${bus}`, { control: "bus_name", bus, name: patch.label });
	}, [scheduleHardwareNameWrite]);
	const handleUpdateStFxMeta = import_react.useCallback((stripId, patch) => {
		setSnapshot((prev) => {
			const nextStFx = prev.stFxStrips.map((st) => st.id === stripId ? {
				...st,
				name: patch.name !== void 0 ? patch.name : st.name,
				cat: patch.cat !== void 0 ? patch.cat : st.cat
			} : st);
			const next = { ...prev, stFxStrips: nextStFx };
			persistIoPatch(next);
			return next;
		});
		if (patch.name !== void 0) scheduleHardwareNameWrite(`stfx:${stripId}`, { control: "stfx_name", stripId, name: patch.name });
	}, [scheduleHardwareNameWrite]);
	const handleResetCleanSlate = import_react.useCallback(() => {
		patchStashRef.current = { inputs: {}, outputs: {} };
		setLastPatchUndo(null);
		if (typeof window !== "undefined") {
			window.localStorage.removeItem(IO_PATCH_STORAGE_KEY);
			if (typeof SF !== "undefined" && SF.patch && SF.patch.STORAGE_KEY) window.localStorage.removeItem(SF.patch.STORAGE_KEY);
		}
		setSnapshot(createDefaultMixerSnapshot());
		if (typeof SF !== "undefined" && SF.patch && typeof SF.patch.resetAllActive === "function") {
			SF.patch.resetAllActive({ source: "reset", skipRestore: true });
		}
		setStatusNotice("Cleared all custom input/output labels, restored all 24/16 active channels, and zeroed mixer state.");
	}, []);
	const handleImportSnapshot = import_react.useCallback((imported) => {
		patchStashRef.current = { inputs: {}, outputs: {} };
		setLastPatchUndo(null);
		const norm = normalizeMixerSnapshot(imported);
		setSnapshot(norm);
		persistIoPatch(norm);
		let patchSummary = "";
		if (typeof SF !== "undefined" && SF.patch && typeof SF.patch.applyImport === "function") {
			const res = SF.patch.applyImport(imported && imported.patchConfig ? imported.patchConfig : null, { source: "import" });
			if (res && res.state) {
				patchSummary = ` (${res.state.activeInputs.length}/24 in, ${res.state.activeOutputs.length}/${MIX_BUS_DEFS.length} out active)`;
			}
		}
		setStatusNotice(`Imported custom I/O patch JSON${patchSummary}.`);
	}, []);
	const handleUndoPatch = import_react.useCallback(() => {
		if (!lastPatchUndo || typeof SF === "undefined" || !SF.patch) return;
		if (lastPatchUndo.kind === "input") SF.patch.addInput(lastPatchUndo.ch, { source: "undo" });
		else if (lastPatchUndo.kind === "output") SF.patch.addOutput(lastPatchUndo.bus, { source: "undo" });
		setLastPatchUndo(null);
	}, [lastPatchUndo]);
	const handleUseVirtual = import_react.useCallback(() => {
		setDetectedModel(null);
		setFirmwareVersion(null);
		setConnectionState("virtual");
		sendWs({ cmd: "set_config", mode: "virtual" });
	}, [sendWs]);
	const handleConnectPhysical = import_react.useCallback((ip, port) => {
		setQuIp(ip);
		setQuPort(port);
		setConnectionState("connecting");
		sendWs({ cmd: "connect_physical", ip, port });
	}, [sendWs]);
	const handleDisconnectPhysical = import_react.useCallback(() => {
		setConnectionState("offline");
		sendWs({ cmd: "disconnect_physical" });
	}, [sendWs]);
	const handleScanLan = import_react.useCallback(() => {
		setLanScan((prev) => ({
			...prev,
			scanning: true,
			pct: 3,
			mixers: [],
			msg: `Scanning local LAN for Allen & Heath Qu mixers (UDP 51320 + TCP ${quPort})...`
		}));
		sendWs({ cmd: "discover_lan", port: quPort, autoSync: autoSyncOnFind });
	}, [sendWs, quPort, autoSyncOnFind]);
	const handleDownloadBundle = import_react.useCallback(async (kind) => {
		setDownloadingKind(kind);
		setStatusNotice(kind === "tgz" ? "Packaging verified macOS .tar.gz bundle..." : kind === "zip" ? "Packaging verified standalone .zip bundle..." : "Downloading standalone Python bridge...");
		const res = await downloadVerifiedBundle(kind);
		setDownloadingKind(null);
		if (res.ok) setStatusNotice(`Verified download ready: ${res.filename} (${Math.round(res.bytes / 1024)} KB).`);
		else setStatusNotice(`Download error: ${res.error}`);
	}, []);
	const handleChangeFamily = import_react.useCallback((nextFamily) => {
		setFamily(nextFamily);
		sendWs({ cmd: "set_config", family: nextFamily });
	}, [sendWs]);
	const handleChangeMidiChannel = import_react.useCallback((nextCh) => {
		setMidiChannel(nextCh);
		sendWs({ cmd: "set_config", midiChannel: nextCh });
	}, [sendWs]);
	const handleToggleAutoMidiChannel = import_react.useCallback(() => {
		const next = !autoMidiChannel;
		setAutoMidiChannel(next);
		sendWs({ cmd: "set_config", autoMidiChannel: next });
	}, [autoMidiChannel, sendWs]);
	const handleToggleLiveMeters = import_react.useCallback(() => {
		const next = !liveMeters;
		setLiveMeters(next);
		sendWs({ cmd: "set_config", liveMeters: next });
	}, [liveMeters, sendWs]);
	const handleToggleRxOmni = import_react.useCallback(() => {
		const next = !rxOmni;
		setRxOmni(next);
		sendWs({ cmd: "set_config", rxOmni: next });
	}, [rxOmni, sendWs]);
	const handleToggleRunningStatus = import_react.useCallback(() => {
		const next = !runningStatusEnabled;
		setRunningStatusEnabled(next);
		sendWs({ cmd: "set_config", simulateRunningStatus: next });
	}, [runningStatusEnabled, sendWs]);
	const handleToggleFragmentation = import_react.useCallback(() => {
		const next = !fragmentationEnabled;
		setFragmentationEnabled(next);
		sendWs({ cmd: "set_config", simulateFragmentation: next });
	}, [fragmentationEnabled, sendWs]);
	const handleToggleRingDrill = import_react.useCallback(() => {
		setRingDrillActive((prev) => {
			const next = !prev;
			const geqIdx = GEQ_FREQS.indexOf(feedbackHz);
			if (next) {
				handleLocalControl({ control: "bus_mute", bus: "M1", mute: false });
				handleLocalControl({ control: "bus_fader", bus: "M1", db: 0 });
				handleLocalControl({ control: "mute", ch: 3, mute: false });
				handleLocalControl({ control: "mix_assign", ch: 3, bus: "M1", value: true });
				handleLocalControl({ control: "peq_in", ch: 3, enabled: true });
				handleLocalControl({ control: "send", ch: 3, bus: "M1", db: 2 });
				handleLocalControl({ control: "peq_freq", ch: 3, band: 2, freq: feedbackHz });
				handleLocalControl({ control: "peq_gain", ch: 3, band: 2, gain: 4.5 });
				if (geqIdx >= 0) handleLocalControl({ control: "geq_band", bus: "M1", bandIdx: geqIdx, hz: feedbackHz, db: 0 });
			} else {
				handleLocalControl({ control: "send", ch: 3, bus: "M1", db: -10 });
				handleLocalControl({ control: "peq_gain", ch: 3, band: 2, gain: 0 });
			}
			return next;
		});
	}, [feedbackHz, handleLocalControl]);
	const handleAutoNotch = import_react.useCallback(() => {
		const geqIdx = GEQ_FREQS.indexOf(feedbackHz);
		handleLocalControl({ control: "peq_in", ch: 3, enabled: true });
		handleLocalControl({ control: "peq_freq", ch: 3, band: 2, freq: feedbackHz });
		handleLocalControl({ control: "peq_q", ch: 3, band: 2, q: 6.5 });
		handleLocalControl({ control: "peq_gain", ch: 3, band: 2, gain: -9.5 });
		if (geqIdx >= 0) handleLocalControl({ control: "geq_band", bus: "M1", bandIdx: geqIdx, hz: feedbackHz, db: -9 });
		setStatusNotice(`Auto-Notch applied at ${feedbackHz} Hz (CH 04 PEQ + Mix 1 GEQ synced to Qu desk).`);
	}, [feedbackHz, handleLocalControl]);
	const setStripSource = import_react.useCallback((ch, spec) => {
		setStripSourcesState((prev) => {
			const next = { ...prev };
			if (spec == null) delete next[ch];
			else next[ch] = spec;
			return next;
		});
		audioEngineRef.current.assignSource?.(ch, spec ?? null);
		if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("library_changed", { ch, spec: spec ?? null });
	}, []);
	const setStripSources = import_react.useCallback((nextOrFn) => {
		setStripSourcesState(nextOrFn);
		if (typeof SF !== "undefined" && SF.bus) SF.bus.emit("library_changed", {});
	}, []);
	const handleChangeRoomPreset = import_react.useCallback((preset) => {
		const nextRoom = ROOM_PRESETS[preset] || (typeof SF !== "undefined" && SF.acoustics?.ROOM_PRESETS?.[preset]) || ROOM_PRESETS.club;
		setRoom(nextRoom);
		const micId = mapLegacyMicPatternId(micPattern);
		const wedgeId = mapLegacyWedgeProfileId(wedgeProfile);
		setAcousticScene(() => {
			const created = typeof SF !== "undefined" && SF.acoustics && typeof SF.acoustics.createDefaultAcousticScene === "function"
				? SF.acoustics.createDefaultAcousticScene(nextRoom, snapshotRef.current.strips)
				: null;
			const nextScene = created && typeof created === "object" ? created : makeFallbackAcousticScene(nextRoom);
			return {
				...nextScene,
				room: nextScene.room ? { ...nextScene.room, audiencePct: crowdPct } : nextScene.room,
				mics: Array.isArray(nextScene.mics)
					? nextScene.mics.map((m) => m && m.stripId === 3 ? { ...m, micId } : m)
					: nextScene.mics,
				speakers: Array.isArray(nextScene.speakers)
					? nextScene.speakers.map((sp) => sp && (sp.id === "M1-Wedge1" || sp.id === "spk-m1-c") ? { ...sp, speakerId: wedgeId } : sp)
					: nextScene.speakers
			};
		});
	}, [crowdPct, micPattern, wedgeProfile]);
	const handleChangeCrowdPct = import_react.useCallback((pct) => {
		setCrowdPct(pct);
		setAcousticScene((prev) => {
			if (!prev || !prev.room) return prev;
			return { ...prev, room: { ...prev.room, audiencePct: pct } };
		});
	}, []);
	const handleChangeMicPattern = import_react.useCallback((pattern) => {
		setMicPattern(pattern);
		const micId = mapLegacyMicPatternId(pattern);
		setAcousticScene((prev) => {
			if (!prev || !Array.isArray(prev.mics)) return prev;
			return {
				...prev,
				mics: prev.mics.map((m) => m && m.stripId === 3 ? { ...m, micId } : m)
			};
		});
	}, []);
	const handleChangeWedgeProfile = import_react.useCallback((profile) => {
		setWedgeProfile(profile);
		const speakerId = mapLegacyWedgeProfileId(profile);
		setAcousticScene((prev) => {
			if (!prev || !Array.isArray(prev.speakers)) return prev;
			return {
				...prev,
				speakers: prev.speakers.map((sp) => sp && (sp.id === "M1-Wedge1" || sp.id === "spk-m1-c") ? { ...sp, speakerId } : sp)
			};
		});
	}, []);
	const handleToggleAudio = import_react.useCallback(() => {
		const liveFbHz = ringDrillActive ? feedbackHz : (metrics.worstFeedbackHz || feedbackHz);
		const enabled = audioEngineRef.current.toggle(snapshotRef.current, liveFbHz, metrics.loopGain);
		if (enabled) audioEngineRef.current.sync(snapshotRef.current, liveFbHz, metrics.loopGain, ringDrillActive ? { ...metrics, _ringDrillOverride: true } : metrics);
		setAudioEnabled(enabled);
	}, [feedbackHz, metrics, ringDrillActive]);
	const handleSelectChannel = import_react.useCallback((ch) => {
		setSelectedCh(ch);
		setSelectedTarget({ kind: "ch", ch, bus: busModeRef.current });
	}, []);
	const handleResetLr = import_react.useCallback(() => {
		setBusMode("LR");
		setGeqFlip(false);
		setSelectedTarget({ kind: "bus", ch: selectedChRef.current, bus: "LR" });
	}, []);
	const lockFullscreenShow = import_react.useCallback(() => {
		setFlowStep(6);
		setActiveTab("venue");
		setFullscreenShow(true);
	}, []);
	const exitFullscreenShow = import_react.useCallback(() => {
		setFullscreenShow(false);
	}, []);
	const handleSetFlowStep = import_react.useCallback((n) => {
		const step = Math.max(1, Math.min(6, Math.round(Number(n) || 1)));
		setFlowStep(step);
		if (step === 1) {
			setFullscreenShow(false);
			setActiveTab("iopatch");
		} else if (step === 2) {
			setFullscreenShow(false);
			setActiveTab("acoustics");
		} else if (step === 3) {
			setFullscreenShow(false);
			setActiveTab("venue");
		} else if (step === 4) {
			setFullscreenShow(false);
			setActiveTab("show");
		} else if (step === 5) {
			setFullscreenShow(false);
			setActiveTab("library");
		} else if (step === 6) {
			setActiveTab("venue");
			setFullscreenShow(true);
		}
		if (typeof SF !== "undefined" && SF.bus && typeof SF.bus.emit === "function") {
			SF.bus.emit("flow:step", { step, placementMode: step === 3 });
		}
	}, []);
	const flow = {
		step: flowStep,
		setStep: handleSetFlowStep,
		fullscreenShow,
		lockFullscreenShow,
		exitFullscreenShow
	};
	const sfCtx = {
		snapshot,
		applyControl: handleLocalControl,
		engine: audioEngineRef.current,
		metrics,
		listener: listenerPos,
		setListener: setListenerPos,
		connection: {
			mode: connMode,
			connectionState,
			connected: bridgeConnected,
			detectedModel,
			firmwareVersion
		},
		room,
		setRoom,
		crowdPct,
		setCrowdPct,
		micPattern,
		setMicPattern,
		wedgeProfile,
		setWedgeProfile,
		mtxDelayMs,
		setMtxDelayMs,
		feedbackHz,
		setFeedbackHz,
		ringDrillActive,
		setRingDrillActive,
		acousticScene,
		setAcousticScene,
		stripSources,
		setStripSource,
		setStripSources,
		activeTab,
		setActiveTab,
		selectedCh,
		setSelectedCh,
		selectedTarget,
		setSelectedTarget,
		lastHwActivity,
		flow,
		audioEnabled,
		log: logEntries,
		setStatusNotice,
		busMode,
		setBusMode,
		patch: patchState,
		updateInputMeta: handleUpdateInputMeta,
		updateBusMeta: handleUpdateBusMeta,
		toggleAudio: handleToggleAudio
	};
	sfCtxRef.current = sfCtx;
	if (typeof SF !== "undefined") {
		SF.ctx = sfCtx;
		SF.getCtx = () => sfCtxRef.current;
		SF.applyControl = (ev, source) => handleLocalControl(ev, source ?? "ui");
	}
	const navTabs = import_react.useMemo(() => {
		const extra = typeof SF !== "undefined" && typeof SF.getTabs === "function" ? SF.getTabs() : [];
		const byId = new Map();
		for (const t of BUILTIN_TABS) byId.set(t.id, { ...t, builtin: true });
		for (const t of extra) byId.set(t.id, { ...t, builtin: false });
		return Array.from(byId.values()).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
	}, [registryVersion]);
	const headerWidgets = import_react.useMemo(() => {
		return typeof SF !== "undefined" && typeof SF.getHeaderWidgets === "function" ? SF.getHeaderWidgets() : [];
	}, [registryVersion]);
	const activeRegisteredTab = navTabs.find((t) => t.id === activeTab && !t.builtin && t.Component);
	const selectedStrip = snapshot.strips[selectedCh] ?? snapshot.strips[0];
	const activeBusDef = MIX_BUS_DEFS.find((b) => b.key === busMode) ?? MIX_BUS_DEFS[0];
	const activeBusLabel = snapshot.busMasters[busMode]?.label?.trim() || activeBusDef.full;
	const quBadgeTitle = connMode === "virtual"
		? "Virtual Qu-24"
		: detectedModel
			? `${detectedModel}${firmwareVersion ? ` V${firmwareVersion}` : ""} · Ch ${midiChannel + 1}`
			: `Qu TCP ${quIp}:${quPort}`;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "min-h-screen bg-[#0D1017] text-[#E8EDF5] flex flex-col",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("header", {
				className: "sticky top-0 z-30 h-14 bg-[#11151E] border-b border-[#242B3A] px-4 flex items-center justify-between gap-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2.5 min-w-0",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "w-8 h-8 rounded bg-[#182233] border border-[#2A3C57] flex items-center justify-center shrink-0",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(SlidersVertical, { className: "w-4 h-4 text-[#22A7F0]" })
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "leading-tight truncate",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("h1", { className: "text-sm font-semibold tracking-tight text-[#F1F5FA] truncate", children: "SonicForge Qu Studio" }), /* @__PURE__ */ import_jsx_runtime.jsx("p", { className: "text-[11px] font-mono text-[#8E9BB0] hidden sm:block truncate", children: "Allen & Heath Qu V1.9+ Bidirectional Sync Engine" })]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("nav", {
						"aria-label": "Workspace Views",
						className: "flex items-center gap-1 bg-[#0B0E14] p-1 rounded border border-[#222938] overflow-x-auto",
						children: navTabs.map((item) => {
							const active = activeTab === item.id;
							return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								"data-testid": item.testId || `tab-${item.id}`,
								onClick: () => setActiveTab(item.id),
								className: `flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${active ? "bg-[#1D2A3F] text-[#F1F5FA] border border-[#2E4B70]" : "text-[#8E9BB0] hover:text-[#E8EDF5] border border-transparent"}`,
								children: [renderTabIcon(item), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: item.label })]
							}, item.id);
						})
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2 shrink-0",
						children: [
							headerWidgets.map((w) => {
								const WidgetComp = w.Component;
								return WidgetComp ? /* @__PURE__ */ import_jsx_runtime.jsx(WidgetComp, { ctx: sfCtx }, w.id) : null;
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: handleToggleAudio,
								className: `flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold border whitespace-nowrap transition-colors ${audioEnabled ? "bg-[#10B981] text-[#07130E] border-[#34D399]" : "bg-[#22A7F0] text-[#071018] border-[#5AC2FA] hover:bg-[#3CB4F4]"}`,
								children: [audioEnabled ? /* @__PURE__ */ import_jsx_runtime.jsx(Volume2, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ import_jsx_runtime.jsx(VolumeX, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: audioEnabled ? "Audio Active" : "Engage Audio" })]
							})
						]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				"data-testid": "flow-wizard-bar",
				className: "bg-[#0E131C] border-b border-[#222938] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-1.5 flex-wrap min-w-0",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => setFlowCollapsed((v) => !v),
								className: "px-2 py-0.5 rounded bg-[#161E2C] border border-[#283347] text-[10px] font-mono uppercase tracking-wider text-[#8E9BB0] hover:text-[#E8EDF5] shrink-0",
								title: flowCollapsed ? "Expand Production Flow" : "Collapse Production Flow",
								children: flowCollapsed ? "Flow ▸" : "Flow ▾"
							}),
							!flowCollapsed && FLOW_STEPS.map((fs) => {
								const isCurrent = flowStep === fs.step;
								const isDone = flowStep > fs.step;
								return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": fs.testId,
									onClick: () => handleSetFlowStep(fs.step),
									className: `flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors border ${isCurrent ? "bg-[#1A2D45] text-[#F1F5FA] border-[#22A7F0]" : isDone ? "bg-[#10231D] text-[#A7F3D0] border-[#1D5442]" : "bg-[#141924] text-[#8E9BB0] border-[#232B3B] hover:text-[#E8EDF5] hover:border-[#354159]"}`,
									children: [
										isDone ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-3 h-3 text-[#10B981] shrink-0" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Circle, { className: `w-3 h-3 shrink-0 ${isCurrent ? "text-[#22A7F0]" : "text-[#546178]"}` }),
										/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: fs.label })
									]
								}, fs.step);
							})
						]
					}),
					!flowCollapsed && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-1.5 shrink-0",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								"data-testid": "flow-next-step",
								onClick: () => handleSetFlowStep(flowStep < 6 ? flowStep + 1 : 6),
								className: "flex items-center gap-1 px-2.5 py-1 rounded bg-[#182233] border border-[#2D4566] text-[11px] font-semibold text-[#E8EDF5] hover:border-[#22A7F0] transition-colors whitespace-nowrap",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Next Step ->" }),
									/* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3 h-3 text-[#22A7F0]" })
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								"data-testid": "flow-lock-fullscreen",
								onClick: lockFullscreenShow,
								className: `px-2.5 py-1 rounded text-[11px] font-semibold border whitespace-nowrap transition-colors ${fullscreenShow ? "bg-[#10B981] text-[#07130E] border-[#34D399]" : "bg-[#1F2D42] text-[#93C5FD] border-[#2E4B70] hover:border-[#22A7F0] hover:text-white"}`,
								children: fullscreenShow ? "Fullscreen Sim Locked" : "Lock Fullscreen Show Sim"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "bg-[#121620] border-b border-[#222938] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2.5 min-w-0",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => setQuModalOpen(true),
						className: `flex items-center gap-1.5 px-2.5 py-1 rounded border text-[#E8EDF5] hover:border-[#22A7F0] transition-colors whitespace-nowrap ${connectionState === "contention" ? "bg-[#2B1214] border-[#E53935]" : connectionState === "reconnecting" ? "bg-[#291F0C] border-[#F59E0B]" : "bg-[#181E2B] border-[#2D374B]"}`,
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx(Radio, { className: `w-3.5 h-3.5 ${connectionState === "contention" ? "text-[#E53935]" : wsOpen && bridgeConnected ? "text-[#10B981]" : "text-[#F59E0B]"}` }),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: quBadgeTitle }),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#6E7C94]", children: "·" }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								className: "text-[#8E9BB0]",
								children: [
									family === "qu96" ? "Qu-5/6/7 96k" : "Qu V1.9+",
									!detectedModel ? ` · TX Ch ${midiChannel + 1}` : "",
									liveMeters ? " · Meters" : "",
									rxOmni ? " · RX Omni" : ""
								]
							})
						]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[11px] text-[#8E9BB0] hidden lg:inline truncate max-w-[440px]", children: statusNotice })]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-1.5 shrink-0",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => {
								if (activeTab !== "link") setActiveTab("link");
								handleScanLan();
							},
							disabled: lanScan.scanning || !wsOpen,
							className: "flex items-center gap-1 px-2.5 py-1 rounded bg-[#122620] border border-[#1E5643] text-[#A7F3D0] hover:border-[#10B981] transition-colors whitespace-nowrap disabled:opacity-60",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Radar, { className: `w-3.5 h-3.5 text-[#10B981] ${lanScan.scanning ? "animate-pulse" : ""}` }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: lanScan.scanning ? `Scanning ${lanScan.pct}%` : "Auto-Find Mixer" })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: handlePullDesk,
							className: "flex items-center gap-1 px-2.5 py-1 rounded bg-[#181E2B] border border-[#2D374B] text-[#E8EDF5] hover:border-[#10B981] transition-colors whitespace-nowrap",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowDownToLine, { className: "w-3.5 h-3.5 text-[#10B981]" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Pull from Desk" })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: handlePushMix,
							className: "flex items-center gap-1 px-2.5 py-1 rounded bg-[#181E2B] border border-[#2D374B] text-[#E8EDF5] hover:border-[#22A7F0] transition-colors whitespace-nowrap",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowUpFromLine, { className: "w-3.5 h-3.5 text-[#22A7F0]" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Push Global Mix" })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => handleDownloadBundle("zip"),
							disabled: downloadingKind !== null,
							className: "flex items-center gap-1 px-2.5 py-1 rounded bg-[#162231] border border-[#2B4B6F] text-[#E8EDF5] hover:border-[#22A7F0] transition-colors whitespace-nowrap disabled:opacity-60",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5 text-[#22A7F0]" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: downloadingKind === "zip" ? "Verifying…" : "Download App" })]
						})
					]
				})]
			}),
			syncBanner && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "bg-[#101926] border-b border-[#233854] px-4 py-1.5 flex items-center justify-between gap-4 text-xs font-mono",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-3 min-w-0 flex-1",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: `font-semibold uppercase shrink-0 ${syncBanner.direction === "pull" ? "text-[#10B981]" : "text-[#22A7F0]"}`, children: [syncBanner.direction === "pull" ? "DESK PULL" : "DESK PUSH", " ", syncBanner.pct, "%"] }),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "w-36 h-1.5 bg-[#090D14] rounded overflow-hidden shrink-0", children: /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: `h-full transition-all ${syncBanner.direction === "pull" ? "bg-[#10B981]" : "bg-[#22A7F0]"}`, style: { width: `${syncBanner.pct}%` } }) }),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#B8C4D8] truncate", children: syncBanner.msg })
					]
				}), syncBanner.done && /* @__PURE__ */ import_jsx_runtime.jsx("button", { type: "button", onClick: () => setSyncBanner(null), className: "text-[11px] text-[#8E9BB0] hover:text-white shrink-0", children: "Dismiss" })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("main", {
				className: "flex-1 w-full max-w-[1680px] mx-auto px-4 py-3 space-y-3",
				children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					"data-testid": `panel-${activeTab}`,
					className: "space-y-3",
					children: [
					activeTab === "link" && !activeRegisteredTab && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ import_jsx_runtime.jsx(MixerLinkVerify, {
							mode: connMode,
							quIp,
							quPort,
							family,
							midiChannel,
							rxOmni,
							autoMidiChannel,
							liveMeters,
							detectedModel,
							firmwareVersion,
							connectionState,
							connected: bridgeConnected,
							wsOpen,
							statusNotice,
							snapshot,
							txCount,
							rxCount,
							feCount,
							lastBoardRx,
							rawRx,
							lanScan,
							autoSyncOnFind,
							onToggleAutoSyncOnFind: () => setAutoSyncOnFind((v) => !v),
							onToggleAutoMidiChannel: handleToggleAutoMidiChannel,
							onToggleLiveMeters: handleToggleLiveMeters,
							onScanLan: handleScanLan,
							onConnectPhysical: handleConnectPhysical,
							onDisconnectPhysical: handleDisconnectPhysical,
							onUseVirtual: handleUseVirtual,
							onChangeFamily: handleChangeFamily,
							onChangeMidiChannel: handleChangeMidiChannel,
							onToggleRxOmni: handleToggleRxOmni,
							onSendTestControl: handleLocalControl,
							onPullDesk: handlePullDesk,
							onPullChannelNames: handlePullChannelNames,
							onSimulateIncomingMove: handleSimulateIncomingMove,
							onProceedToIoPatch: () => setActiveTab("iopatch"),
							onOpenConsole: () => setActiveTab("console"),
							downloadingKind,
							onDownloadBundle: handleDownloadBundle
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx(CommandInspector, {
							events: logEntries,
							lastBoardRx,
							autoFollowBoard,
							echoBlockedCount,
							coalescedCount,
							feCount,
							paused: inspectorPaused,
							onToggleAutoFollow: () => setAutoFollowBoard((v) => !v),
							onTogglePause: () => setInspectorPaused((v) => !v),
							onClear: () => setLogEntries([]),
							onSimulateBoardTouch: handleSimulateBoardTouch
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx(ProtocolDiagnostics, {
							family,
							midiChannel,
							onTriggerLiveHardwareCheck: handleSimulateBoardTouch,
							downloadingKind,
							onDownloadBundle: handleDownloadBundle
						})
					] }),
					activeTab === "iopatch" && !activeRegisteredTab && /* @__PURE__ */ import_jsx_runtime.jsx(IoPatchEditor, {
						snapshot,
						ctx: sfCtx,
						patchState,
						lastPatchUndo,
						onUndoPatch: handleUndoPatch,
						onDismissPatchUndo: () => setLastPatchUndo(null),
						onUpdateInputMeta: handleUpdateInputMeta,
						onUpdateBusMeta: handleUpdateBusMeta,
						onUpdateStFxMeta: handleUpdateStFxMeta,
						onControl: handleLocalControl,
						onResetCleanSlate: handleResetCleanSlate,
						onImportSnapshot: handleImportSnapshot,
						onOpenConsole: () => setActiveTab("console")
					}),
					activeTab === "console" && !activeRegisteredTab && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2 text-xs font-mono",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "flex items-center bg-[#0B0E14] rounded border border-[#232A3A] p-0.5",
										children: [
											{ label: "CH 1–12", bank: 0, density: "bank12" },
											{ label: "CH 13–24", bank: 1, density: "bank12" },
											{ label: "ST & FX", bank: 2, density: "bank12" },
											{ label: patchState.activeInputs.length === 24 ? "All 24" : `All ${patchState.activeInputs.length}`, bank: 0, density: "all24" }
										].map((opt) => {
											const isActive = opt.density === "all24" ? deckDensity === "all24" : deckDensity === "bank12" && faderBank === opt.bank;
											return /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => { setDeckDensity(opt.density); setFaderBank(opt.bank); },
												className: `px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap ${isActive ? "bg-[#22A7F0] text-[#071018] font-bold" : "text-[#8E9BB0] hover:text-[#E8EDF5]"}`,
												children: opt.label
											}, opt.label);
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("select", {
										"aria-label": "Select SuperStrip Channel",
										value: patchState.activeInputs.includes(selectedCh) ? selectedCh : (patchState.activeInputs[0] ?? 0),
										onChange: (e) => {
											const ch = Number(e.target.value);
											setSelectedCh(ch);
											setSelectedTarget({ kind: "ch", ch, bus: busModeRef.current });
											if (deckDensity === "bank12" && faderBank !== 2) setFaderBank(ch < 12 ? 0 : 1);
										},
										className: "bg-[#0B0E14] border border-[#262F42] rounded px-2 py-1 text-[11px] text-[#E8EDF5]",
										children: snapshot.strips.filter((s) => patchState.activeInputs.includes(s.id)).map((s) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", { value: s.id, children: ["CH ", String(s.id + 1).padStart(2, "0"), s.name.trim() ? ` · ${s.name.trim()}` : ""] }, s.id))
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#6E7C94] hidden md:inline", children: "|" }),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0] hidden md:inline", children: "FADER LAYER:" }),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: `font-semibold hidden md:inline ${geqFlip ? "text-[#F59E0B]" : busMode === "LR" ? "text-[#22A7F0]" : "text-[#10B981]"}`,
										children: geqFlip ? `28-Band GEQ (${activeBusLabel})` : `${activeBusLabel} (${activeBusDef.tag})`
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-[#8E9BB0] tabular-nums",
								children: ["GBF Margin: ", /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: metrics.ringAlert ? "text-[#E53935] font-semibold" : "text-[#10B981]", children: [metrics.gbfDb >= 0 ? "+" : "", metrics.gbfDb.toFixed(1), " dB"] }), " · FOH ", metrics.fohSpl, " dBA"]
							})]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx(SuperStrip, { strip: selectedStrip, liveGrDb: selectedLiveMeter.grDb, liveInputDb: selectedLiveMeter.inputDb, onControl: handleLocalControl, ctx: sfCtx }),
						/* @__PURE__ */ import_jsx_runtime.jsx(FaderDeck, {
							snapshot,
							patchState,
							selectedCh,
							faderBank,
							deckDensity,
							busMode,
							geqFlip,
							meters,
							masterMeterL: masterMeters.l,
							masterMeterR: masterMeters.r,
							onSelectChannel: handleSelectChannel,
							onSetBusMode: (b) => {
								setBusMode(b);
								setGeqFlip(false);
								setSelectedTarget({ kind: "bus", ch: selectedChRef.current, bus: b });
							},
							onToggleGeq: () => setGeqFlip((v) => !v),
							onResetLr: handleResetLr,
							onControl: handleLocalControl
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx(CommandInspector, {
							events: logEntries,
							lastBoardRx,
							autoFollowBoard,
							echoBlockedCount,
							coalescedCount,
							feCount,
							paused: inspectorPaused,
							onToggleAutoFollow: () => setAutoFollowBoard((v) => !v),
							onTogglePause: () => setInspectorPaused((v) => !v),
							onClear: () => setLogEntries([]),
							onSimulateBoardTouch: handleSimulateBoardTouch
						})
					] }),
					activeTab === "dualdesk" && !activeRegisteredTab && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(DualDeskSimulator, {
						appSnapshot: snapshot,
						virtualDesk,
						selectedCh,
						runningStatusEnabled,
						fragmentationEnabled,
						onSelectCh: handleSelectChannel,
						onHardwareMove: handleHardwareMove,
						onAppMove: handleLocalControl,
						onToggleRunningStatus: handleToggleRunningStatus,
						onToggleFragmentation: handleToggleFragmentation,
						onPullDesk: handlePullDesk,
						onPushMix: handlePushMix
					}), /* @__PURE__ */ import_jsx_runtime.jsx(CommandInspector, {
						events: logEntries,
						lastBoardRx,
						autoFollowBoard,
						echoBlockedCount,
						coalescedCount,
						feCount,
						paused: inspectorPaused,
						onToggleAutoFollow: () => setAutoFollowBoard((v) => !v),
						onTogglePause: () => setInspectorPaused((v) => !v),
						onClear: () => setLogEntries([]),
						onSimulateBoardTouch: handleSimulateBoardTouch
					})] }),
					activeTab === "venue" && !activeRegisteredTab && /* @__PURE__ */ import_jsx_runtime.jsx(Venue3D, {
						room,
						crowdPct,
						micPattern,
						wedgeProfile,
						mtxDelayMs,
						feedbackHz,
						ringDrillActive,
						metrics,
						ctx: sfCtx,
						onChangeRoomPreset: handleChangeRoomPreset,
						onChangeCrowdPct: handleChangeCrowdPct,
						onChangeMicPattern: handleChangeMicPattern,
						onChangeWedgeProfile: handleChangeWedgeProfile,
						onChangeMtxDelay: setMtxDelayMs,
						onToggleRingDrill: handleToggleRingDrill,
						onAutoNotch: handleAutoNotch
					}),
					activeRegisteredTab && /* @__PURE__ */ import_jsx_runtime.jsx(activeRegisteredTab.Component, { ctx: sfCtx })
				]
				})
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx(QuNetModal, {
				open: quModalOpen,
				mode: connMode,
				quIp,
				quPort,
				family,
				midiChannel,
				autoMidiChannel,
				liveMeters,
				detectedModel,
				firmwareVersion,
				connectionState,
				connected: bridgeConnected,
				lanScan,
				onScanLan: handleScanLan,
				downloadingKind,
				onDownloadBundle: handleDownloadBundle,
				onClose: () => setQuModalOpen(false),
				onUseVirtual: handleUseVirtual,
				onConnectPhysical: handleConnectPhysical,
				onDisconnectPhysical: handleDisconnectPhysical,
				onChangeFamily: handleChangeFamily,
				onChangeMidiChannel: handleChangeMidiChannel,
				onToggleAutoMidiChannel: handleToggleAutoMidiChannel,
				onToggleLiveMeters: handleToggleLiveMeters
			})
		]
	});
}
// src/main.tsx
import_client.createRoot(document.getElementById("root")).render(/* @__PURE__ */ import_jsx_runtime.jsx(App, {}));
