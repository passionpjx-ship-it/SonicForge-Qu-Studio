"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SRC_WEB, loadChunks, createStubDocument } = require("./harness.js");

const VENUE_FILE = path.join(SRC_WEB, "14_Venue3D.js");
const DESIGNER_FILE = path.join(SRC_WEB, "36_AcousticDesigner.js");

const BANNED_THREE_GLOBALS = [
	"ConeGeometry",
	"RingGeometry",
	"CircleGeometry",
	"OrbitControls",
	"Raycaster",
	"Sprite",
	"Points",
	"SpotLight",
	"AmbientLight",
	"DoubleSide",
	"BackSide",
	"AdditiveBlending",
	"ACESFilmicToneMapping",
	"PCFSoftShadowMap",
	"FrontSide",
	"NormalBlending",
	"NoToneMapping",
	"LatheGeometry",
	"TubeGeometry",
	"CatmullRomCurve3",
	"SpriteMaterial",
	"PointsMaterial"
];

const BUNDLED_LUCIDE = [
	"ArrowDownToLine", "ArrowRight", "ArrowUpFromLine", "Box", "Cable",
	"CircleCheck", "Circle", "Cpu", "Download", "Radar", "Radio",
	"RefreshCw", "RotateCcw", "Send", "SlidersVertical", "TableProperties",
	"Upload", "Volume2", "VolumeX", "Wifi"
];

// Common unbundled Lucide names to catch accidentally introduced icons
const COMMON_UNBUNDLED_LUCIDE = [
	"Mic", "Mic2", "Speaker", "Settings", "Sliders", "Activity", "AlertTriangle",
	"Info", "Check", "X", "Plus", "Minus", "Trash", "Trash2", "Eye", "EyeOff",
	"Play", "Pause", "Square", "Headphones", "Music", "Layers", "Compass",
	"Maximize2", "Minimize2", "Zap", "TrendingUp", "BarChart2", "Gauge"
];

test("static safety: zero import/export, zero unexported Three.js globals, zero ES-module globalThis lookups", () => {
	for (const [label, filePath] of [["14_Venue3D.js", VENUE_FILE], ["36_AcousticDesigner.js", DESIGNER_FILE]]) {
		const src = fs.readFileSync(filePath, "utf8");

		// No ES module import/export statements
		assert.equal(/^\s*(import|export)\s/m.test(src), false, `${label} must not contain import/export`);

		// No unexported Three.js globals
		for (const sym of BANNED_THREE_GLOBALS) {
			const re = new RegExp(`\\b${sym}\\b`);
			assert.equal(re.test(src), false, `${label} must not reference unexported Three.js symbol: ${sym}`);
		}

		// No unbundled Lucide icons referenced as identifiers or JSX components
		for (const icon of COMMON_UNBUNDLED_LUCIDE) {
			const re = new RegExp(`createElement\\(\\s*${icon}\\b|\\.jsx\\(\\s*${icon}\\b|\\.jsxs\\(\\s*${icon}\\b`);
			assert.equal(re.test(src), false, `${label} must not render unbundled Lucide icon: ${icon}`);
		}

		// No globalThis[...] / window[...] lookups for module-scoped React/Lucide/Three vars
		for (const ident of [...BUNDLED_LUCIDE, "import_react", "import_jsx_runtime", "GEQ_FREQS", "MIX_BUS_DEFS", "Scene", "WebGLRenderer"]) {
			const re = new RegExp(`\\b(?:globalThis|window)(?:\\.${ident}\\b|\\[\\s*["']${ident}["']\\s*\\])`);
			assert.equal(re.test(src), false, `${label} must not access module-scoped var via globalThis/window: ${ident}`);
		}
	}
});

test("static safety: 14_Venue3D.js uses numeric enum literals and disposes resources on rebuild and unmount", () => {
	const src = fs.readFileSync(VENUE_FILE, "utf8");
	assert.match(src, /renderer\.toneMapping\s*=\s*4/, "toneMapping must use numeric literal 4");
	assert.match(src, /renderer\.shadowMap\.type\s*=\s*2/, "shadowMap.type must use numeric literal 2");
	assert.match(src, /side:\s*2/, "dispersion cones/walls must use numeric literal side: 2");
	assert.match(src, /blending:\s*2/, "dispersion cones must use numeric literal blending: 2");
	assert.match(src, /new\s+CylinderGeometry\(/, "dispersion cones must use CylinderGeometry");
	assert.match(src, /new\s+InstancedMesh\(/, "audience should use InstancedMesh");
	assert.match(src, /tmpWireBox\.dispose\(\)/, "temporary BoxGeometry for EdgesGeometry must be disposed immediately");
	assert.match(src, /v3dDisposeObjectTree\(roomGroup,\s*protectedTextures\)/, "rebuildRoom and unmount must dispose room object tree immediately");
	assert.match(src, /envTarget\.dispose\(\)/, "PMREM environment texture target must be disposed on unmount");
	assert.match(src, /floorGridTex\.dispose\(\)/, "floorGridTex must be disposed on unmount");
	assert.match(src, /renderer\.dispose\(\)/, "renderer must be disposed on unmount");
	assert.equal(/geometriesToDispose\.push/.test(src), false, "must not accumulate geometries in unbounded arrays");
	assert.equal(/materialsToDispose\.push/.test(src), false, "must not accumulate materials in unbounded arrays");
	assert.match(src, /data-testid":\s*"venue-3d-mount"/, "must keep venue-3d-mount testid");
	assert.match(src, /data-testid":\s*"acoustic-status"/, "must keep acoustic-status testid");
});

test("static safety: 36_AcousticDesigner.js contains all required testids without duplicating panel-acoustics", () => {
	const src = fs.readFileSync(DESIGNER_FILE, "utf8");
	const required = [
		"acoustics-room-preset",
		"acoustics-listener-foh",
		"acoustics-listener-wedge",
		"acoustics-listener-balcony",
		"acoustics-mic-select-",
		"acoustics-speaker-select-",
		"acoustics-material-",
		"acoustics-spl-canvas",
		"acoustics-rt60-canvas",
		"acoustics-ir-canvas",
		"acoustics-polar-canvas",
		"acoustics-auto-notch"
	];
	for (const tid of required) {
		assert.ok(src.includes(tid), `36_AcousticDesigner.js missing testid substring: ${tid}`);
	}
	assert.equal(src.includes('"panel-acoustics"'), false, "panel-acoustics is owned by 18_App_main.js wrapper (avoid duplicate strict-mode testid)");
	// Confirm all 6 surface material keys exist
	for (const sf of ["floor", "ceiling", "front", "back", "left", "right"]) {
		assert.match(src, new RegExp(`key:\\s*"${sf}"`), `missing surface selector key: ${sf}`);
	}
});

test("tab registration & pure acoustic scene editing propagate through computeRoom and computeAcousticsV2", () => {
	const doc = createStubDocument();
	const ctx = loadChunks(
		[
			"19_sfRegistry.js",
			"20_acousticsMaterials.js",
			"21_acousticsRoom.js",
			"22_acousticsTransducers.js",
			"23_acousticsField.js",
			"04_acoustics.js",
			"14_Venue3D.js",
			"36_AcousticDesigner.js"
		],
		{ document: doc }
	);

	// 1. Verify tab registration
	const tabs = ctx.SF.getTabs();
	const acTab = tabs.find((t) => t.id === "acoustics");
	assert.ok(acTab, "acoustics tab must be registered");
	assert.equal(acTab.label, "Acoustic Lab");
	assert.equal(acTab.order, 55);
	assert.equal(acTab.icon, "acoustics");
	assert.equal(acTab.testId, "tab-acoustics");
	assert.equal(typeof acTab.Component, "function");

	// CSS injection verified for both chunks
	assert.ok(doc.head.children.some((el) => el.getAttribute("data-sf-css") === "acoustics"));
	assert.ok(doc.head.children.some((el) => el.getAttribute("data-sf-css") === "venue3d"));

	const A = ctx.SF.acoustics;
	const D = ctx.SF.acousticsDesigner;
	assert.ok(Object.keys(A.ROOM_PRESETS).length >= 8, "expected >= 8 room presets");
	assert.ok(Object.keys(A.MATERIALS).length >= 20, "expected >= 20 materials");
	assert.ok(Object.keys(A.MICS).length >= 10, "expected >= 10 mic models");
	assert.ok(Object.keys(A.SPEAKERS).length >= 8, "expected >= 8 speaker models");

	// Build 24 synthetic strips with vocal ch 3 routed to M1 & LR
	const strips = Array.from({ length: 24 }, (_, i) => ({
		id: i,
		name: i === 3 ? "Lead Vox" : `Ch ${i + 1}`,
		cat: i === 3 ? "vox" : "inst",
		fader: i === 3 ? 0 : -12,
		mute: false,
		lrAssign: true,
		sends: { M1: i === 3 ? 0 : -24, M2: i === 4 ? 0 : -30, MTX1: -12 },
		mixPrePost: { M1: true, M2: true },
		stageX: ((i % 8) - 3.5) * 1.2,
		stageZ: -5.2 + Math.floor(i / 8) * 1.0,
		hpf: false,
		hpfHz: 80,
		peqEnabled: false,
		peqBands: []
	}));
	const busMasters = {
		LR: { fader: 0, mute: false, geqCuts: {} },
		M1: { fader: 0, mute: false, geqCuts: {} },
		M2: { fader: 0, mute: false, geqCuts: {} },
		MTX1: { fader: -4, mute: false, geqCuts: {} }
	};

	// 2. Material change changes RT60 dramatically
	const baseScene = A.createDefaultAcousticScene("club", strips);
	assert.equal(baseScene.mics.length, 24);

	let liveScene = baseScene;
	for (const surf of ["floor", "ceiling", "front", "back", "left", "right"]) {
		liveScene = D.applyMaterialUpdate(liveScene, surf, "concrete_terrazzo");
	}
	let deadScene = baseScene;
	for (const surf of ["floor", "ceiling", "front", "back", "left", "right"]) {
		deadScene = D.applyMaterialUpdate(deadScene, surf, "acoustic_panel_100mm");
	}
	const liveRoom = A.computeRoom(liveScene.room);
	const deadRoom = A.computeRoom(deadScene.room);
	assert.ok(liveRoom.rt60Mid > deadRoom.rt60Mid * 2.5, `Expected terrazzo RT60 (${liveRoom.rt60Mid}) >> absorber RT60 (${deadRoom.rt60Mid})`);
	// Original scene remained immutable
	assert.equal(baseScene.room.surfaces.left, "painted_brick");

	// 3. Mic change alters polar rejection, proximity boost, and GBF
	const sceneCardioid = D.applyMicUpdate(baseScene, 3, { micId: "sm58" });
	const sceneOmni = D.applyMicUpdate(baseScene, 3, { micId: "c414_omni" });
	const sceneRibbon = D.applyMicUpdate(baseScene, 3, { micId: "r121" });

	const mCard = A.computeAcousticsV2({ scene: sceneCardioid, strips, busMasters, ringDrillActive: true });
	const mOmni = A.computeAcousticsV2({ scene: sceneOmni, strips, busMasters, ringDrillActive: true });
	const mRibbon = A.computeAcousticsV2({ scene: sceneRibbon, strips, busMasters, ringDrillActive: true });

	assert.ok(mCard.gbfDb > mOmni.gbfDb, `Cardioid GBF (${mCard.gbfDb}) should beat Omni (${mOmni.gbfDb}) facing away from wedge`);
	assert.ok(mRibbon.perMic[3].proximityBoost80HzDb > mOmni.perMic[3].proximityBoost80HzDb, "Ribbon mic must show strong proximity boost vs Omni 0 dB");
	assert.equal(mOmni.perMic[3].proximityBoost80HzDb, 0);

	// 4. Listener switch changes directMs and C80 in generateIR
	const spk0 = baseScene.speakers[0];
	const irFoh = A.generateIR({
		room: baseScene.room,
		source: { x: spk0.pos.x, y: spk0.pos.y, z: spk0.pos.z, speakerId: spk0.speakerId, aim: spk0.aim },
		listener: baseScene.listeners.foh,
		sampleRate: 16000,
		maxOrder: 2,
		durationSec: 0.7,
		seed: 1337
	});
	const irWedge = A.generateIR({
		room: baseScene.room,
		source: { x: spk0.pos.x, y: spk0.pos.y, z: spk0.pos.z, speakerId: spk0.speakerId, aim: spk0.aim },
		listener: baseScene.listeners.wedge,
		sampleRate: 16000,
		maxOrder: 2,
		durationSec: 0.7,
		seed: 1337
	});
	const irBalcony = A.generateIR({
		room: baseScene.room,
		source: { x: spk0.pos.x, y: spk0.pos.y, z: spk0.pos.z, speakerId: spk0.speakerId, aim: spk0.aim },
		listener: baseScene.listeners.balcony,
		sampleRate: 16000,
		maxOrder: 2,
		durationSec: 0.7,
		seed: 1337
	});
	assert.notEqual(irFoh.meta.directMs, irWedge.meta.directMs);
	assert.ok(irBalcony.meta.directMs > irWedge.meta.directMs, "Balcony must have longer direct arrival time than stage wedge");
	assert.notEqual(irWedge.meta.c80, irBalcony.meta.c80);

	// 5. findWorstFeedbackTarget resolves actual bus feeding worst speaker (not hardcoded M1!)
	const customM2Scene = D.applySpeakerUpdate(baseScene, 5, { bus: "M2", powerW: 600 });
	const m2Res = A.computeAcousticsV2({
		scene: customM2Scene,
		strips: strips.map((s, idx) => idx === 4 ? { ...s, sends: { ...s.sends, M2: 8 }, fader: 5 } : { ...s, sends: { ...s.sends, M1: -60 }, fader: -60 }),
		busMasters: { ...busMasters, M1: { fader: -60, mute: true, geqCuts: {} }, M2: { fader: 6, mute: false, geqCuts: {} } }
	});
	const target = D.findWorstFeedbackTarget(m2Res, customM2Scene);
	assert.equal(target.bus, "M2", "auto-notch target must resolve actual bus M2 feeding worst speaker");
	assert.ok(target.geqBandIdx >= 0 && target.geqBandIdx < 28);

	// 6. addSpeaker / removeSpeaker update SPL grid cleanly
	const added = D.addSpeaker(baseScene);
	assert.equal(added.speakers.length, baseScene.speakers.length + 1);
	const removed = D.removeSpeaker(added, added.speakers.length - 1);
	assert.equal(removed.speakers.length, baseScene.speakers.length);
	const grid = A.computeSplFieldGrid(added, busMasters, 12, 8);
	assert.equal(grid.rows, 8);
	assert.equal(grid.cols, 12);
	assert.ok(grid.maxDb >= grid.minDb);
});

test("Three.js symbol safety: every Three.js constructor referenced in 14_Venue3D.js exists in 13_vendor_three.js", () => {
	const venueSrc = fs.readFileSync(VENUE_FILE, "utf8");
	const threeSrc = fs.readFileSync(path.join(SRC_WEB, "13_vendor_three.js"), "utf8");
	const threeExports = new Set();
	for (const m of threeSrc.matchAll(/^(?:var|let|const|function|class)\s+([A-Za-z0-9_]+)/gm)) {
		threeExports.add(m[1]);
	}
	const JS_BUILTINS = new Set([
		"Array", "Boolean", "Date", "Error", "Float32Array", "Float64Array",
		"Int32Array", "Map", "Number", "Object", "Promise", "RegExp", "Set",
		"String", "Uint8Array", "Uint16Array", "Uint32Array", "WeakMap", "WeakSet"
	]);
	const referenced = new Set();
	for (const m of venueSrc.matchAll(/\bnew\s+([A-Z][A-Za-z0-9_]*)\s*\(/g)) {
		if (!JS_BUILTINS.has(m[1])) referenced.add(m[1]);
	}
	assert.ok(referenced.size >= 15, `expected >= 15 Three.js constructors, found ${referenced.size}`);
	for (const sym of referenced) {
		assert.ok(threeExports.has(sym), `14_Venue3D.js references constructor "${sym}" missing from 13_vendor_three.js`);
	}
	// Verify allowed Wave 7 constructors only (no unexpected Three.js additions)
	const APPROVED_THREE = new Set([
		"BoxGeometry", "BufferGeometry", "CanvasTexture", "Color", "CylinderGeometry",
		"DirectionalLight", "EdgesGeometry", "Float32BufferAttribute", "FogExp2", "Group",
		"HemisphereLight", "InstancedMesh", "Line", "LineBasicMaterial", "LineSegments",
		"Matrix4", "Mesh", "MeshBasicMaterial", "MeshStandardMaterial", "PMREMGenerator",
		"PerspectiveCamera", "PlaneGeometry", "RoomEnvironment", "Scene", "SphereGeometry",
		"TorusGeometry", "Vector3", "WebGLRenderer"
	]);
	for (const sym of referenced) {
		assert.ok(APPROVED_THREE.has(sym), `14_Venue3D.js introduced unapproved Three.js constructor: ${sym}`);
	}
});

test("Wave 7 Venue3D show HUD testids, soundcheck beacon colors, phase hooks, and 18_App_main.js sfCtx callbacks", () => {
	const venueSrc = fs.readFileSync(VENUE_FILE, "utf8");
	const requiredTestIds = [
		"venue-show-hud",
		"venue-show-template-select",
		"venue-load-show",
		"venue-build-show",
		"venue-show-go",
		"venue-show-pause",
		"venue-read-next-mic",
		"venue-mic-chip-",
		"venue-ambience-toggle",
		"venue-ambience-level",
		"venue-3d-mount",
		"acoustic-status"
	];
	for (const tid of requiredTestIds) {
		assert.ok(venueSrc.includes(tid), `14_Venue3D.js missing required testid: ${tid}`);
	}
	assert.match(venueSrc, /SF\.show\.getRunner/, "must guard/use SF.show.getRunner");
	assert.match(venueSrc, /patch:changed/, "must subscribe to SF.bus patch:changed");
	assert.match(venueSrc, /0xf59e0b/, "must use amber beacon color 0xf59e0b for unread soundcheck mics");
	assert.match(venueSrc, /0x10b981/, "must use emerald beacon color 0x10b981 for verified soundcheck mics");
	assert.match(venueSrc, /micList\.find\(\(m\)\s*=>\s*m\s*&&\s*m\.stripId\s*===\s*stripIdx\)/, "must match mics by stripId");
	assert.match(venueSrc, /active · Speakers:/, "bottom chip must report active mic count");
	assert.match(venueSrc, /Mics Read/, "must display soundcheck X/Y Mics Read readiness");

	const appMainSrc = fs.readFileSync(path.join(SRC_WEB, "18_App_main.js"), "utf8");
	assert.match(appMainSrc, /updateInputMeta:\s*handleUpdateInputMeta/, "sfCtx missing updateInputMeta");
	assert.match(appMainSrc, /updateBusMeta:\s*handleUpdateBusMeta/, "sfCtx missing updateBusMeta");
	assert.match(appMainSrc, /toggleAudio:\s*handleToggleAudio/, "sfCtx missing toggleAudio");
});

test("Wave 7 SF.venue3d helpers: active-mic filtering, stripId lookup, worn lav indicator, and phase lighting", () => {
	// 1. Standalone without SF.patch -> defaults to all 24 inputs active
	const docNoPatch = createStubDocument();
	const ctxNoPatch = loadChunks(
		["19_sfRegistry.js", "20_acousticsMaterials.js", "21_acousticsRoom.js", "22_acousticsTransducers.js", "23_acousticsField.js", "04_acoustics.js", "14_Venue3D.js"],
		{ document: docNoPatch }
	);
	assert.equal(ctxNoPatch.SF.venue3d.getActiveInputIndices().length, 24);

	// 2. With sparse SF.patch mock -> filters strictly to active inputs
	ctxNoPatch.SF.patch = {
		getActiveInputs: () => [0, 3, 7, 11],
		isInputActive: (i) => [0, 3, 7, 11].includes(i)
	};
	assert.deepEqual(Array.from(ctxNoPatch.SF.venue3d.getActiveInputIndices()), [0, 3, 7, 11]);

	// 3. stripId mic lookup on shuffled/sparse micList
	const sparseMics = [
		{ id: "m-b", stripId: 7, micId: "shure_mx153" },
		{ id: "m-a", stripId: 0, micId: "shure_mx150" },
		{ id: "m-c", stripId: 11, micId: "sm58" }
	];
	assert.equal(ctxNoPatch.SF.venue3d.findMicEntry(sparseMics, 0).micId, "shure_mx150");
	assert.equal(ctxNoPatch.SF.venue3d.findMicEntry(sparseMics, 7).micId, "shure_mx153");
	assert.equal(ctxNoPatch.SF.venue3d.findMicEntry(sparseMics, 1), null);

	// 4. Worn Shure lav indicator & performer silhouette gating
	assert.equal(ctxNoPatch.SF.venue3d.isWornMic("shure_mx150"), true);
	assert.equal(ctxNoPatch.SF.venue3d.getWornPosition("shure_mx150"), "chest");
	assert.equal(ctxNoPatch.SF.venue3d.isWornMic("shure_mx153"), true);
	assert.equal(ctxNoPatch.SF.venue3d.getWornPosition("shure_mx153"), "ear");
	assert.equal(ctxNoPatch.SF.venue3d.isWornMic("shure_tl45"), true);
	assert.equal(ctxNoPatch.SF.venue3d.getWornPosition("shure_tl45"), "forehead");
	assert.equal(ctxNoPatch.SF.venue3d.isWornMic("sm58"), false);
	assert.equal(ctxNoPatch.SF.venue3d.getWornPosition("sm58"), null);
	assert.equal(ctxNoPatch.SF.venue3d.shouldRenderPerformer("vox", "sm58"), true);
	assert.equal(ctxNoPatch.SF.venue3d.shouldRenderPerformer("fx", "shure_wl185"), true);
	assert.equal(ctxNoPatch.SF.venue3d.shouldRenderPerformer("inst", "pzm_boundary"), false);
	assert.equal(ctxNoPatch.SF.venue3d.shouldRenderPerformer("drums", "beta52a"), false);

	// 5. Show phase resolution, labels, lighting contrast, and countdown formatting
	assert.equal(ctxNoPatch.SF.venue3d.resolveShowPhase(null), "idle");
	assert.equal(ctxNoPatch.SF.venue3d.resolveShowPhase({ phase: "soundcheck" }), "soundcheck");
	assert.equal(ctxNoPatch.SF.venue3d.resolveShowPhase({ currentCue: { phase: "doors" }, status: "running" }), "doors");
	assert.equal(ctxNoPatch.SF.venue3d.getPhaseMeta("soundcheck").label, "SOUND CHECK");
	assert.equal(ctxNoPatch.SF.venue3d.getPhaseMeta("doors").label, "DOORS OPEN");
	assert.equal(ctxNoPatch.SF.venue3d.getPhaseMeta("show").label, "LIVE CUE");
	assert.equal(ctxNoPatch.SF.venue3d.getPhaseMeta("outro").label, "OUTRO");
	assert.equal(ctxNoPatch.SF.venue3d.formatCountdown(75.9), "01:15");
	assert.equal(ctxNoPatch.SF.venue3d.formatCountdown(-5), "00:00");

	const ltSc = ctxNoPatch.SF.venue3d.getPhaseLighting("soundcheck");
	const ltDoors = ctxNoPatch.SF.venue3d.getPhaseLighting("doors");
	const ltShow = ctxNoPatch.SF.venue3d.getPhaseLighting("show");
	const ltOutro = ctxNoPatch.SF.venue3d.getPhaseLighting("outro");
	assert.ok(ltSc.hemiIntensity > ltShow.hemiIntensity, "soundcheck work lights must be brighter than live show dimmed house");
	assert.ok(ltSc.keyIntensity > ltShow.keyIntensity, "soundcheck key light must be brighter than live show");
	assert.ok(ltDoors.hemiSky !== ltSc.hemiSky, "doors warm house wash must differ from cool soundcheck lights");
	assert.ok(ltShow.beamIntensity > ltDoors.beamIntensity, "live show stage spotlight beams must be brighter than doors wash");
	assert.ok(ltOutro.beamIntensity > 0 && ltSc.beamIntensity === 0, "outro keeps soft stage beams while soundcheck leaves beams off");
});

test("Wave 9 Venue3D FP mini console, roaming/seating crowdAgents, and 3D problem-scenario visuals", () => {
	const venueSrc = fs.readFileSync(VENUE_FILE, "utf8");
	for (const tid of ["venue-fp-console", "venue-fp-toggle", "venue-fp-strip-", "venue-scenario-alert"]) {
		assert.ok(venueSrc.includes(tid), `14_Venue3D.js missing Wave 9 testid: ${tid}`);
	}
	assert.match(venueSrc, /show:scenario/, "must subscribe to SF.bus show:scenario");

	const doc = createStubDocument();
	const ctx = loadChunks(
		["19_sfRegistry.js", "20_acousticsMaterials.js", "21_acousticsRoom.js", "22_acousticsTransducers.js", "23_acousticsField.js", "04_acoustics.js", "14_Venue3D.js"],
		{ document: doc }
	);
	const V = ctx.SF.venue3d;

	// 1. First-person preset detection
	assert.equal(V.isFirstPersonPreset("foh"), true);
	assert.equal(V.isFirstPersonPreset("wedge"), true);
	assert.equal(V.isFirstPersonPreset("balcony"), true);
	assert.equal(V.isFirstPersonPreset("aerial"), false);
	assert.equal(V.isFirstPersonPreset(""), false);
	assert.equal(V.isFirstPersonPreset(null), false);

	// 2. Crowd agents roam from door -> seat and settle into seated posture during doors phase
	const slots = [[-2.0, 2.0], [2.0, 2.0], [-2.0, 4.0], [2.0, 4.0]];
	const doors = [{ x: -3.5, z: 7.5 }, { x: 3.5, z: 7.5 }];
	const agents = V.createCrowdAgents(slots, doors, { seatedAudience: true, stagger: false, startSeated: false });
	assert.equal(agents.length, 4);
	assert.equal(agents[0].seated, false);
	assert.equal(agents[0].progress, 0);
	const startZ = agents[0].pos.z;

	// Step mid-walk
	V.stepCrowdAgents(agents, 0.25, "doors", { seatedAudience: true });
	assert.ok(agents[0].progress > 0 && agents[0].progress < 1, "agent must advance along aisle");
	assert.equal(agents[0].seated, false);
	assert.ok(agents[0].pos.z < startZ, "agent must move forward from rear door toward seat");

	// Step until all seated
	for (let s = 0; s < 30; s++) {
		V.stepCrowdAgents(agents, 0.25, "doors", { seatedAudience: true });
	}
	for (const ag of agents) {
		assert.equal(ag.seated, true, "agent must reach seated state after walking from door");
		assert.equal(ag.progress, 1);
		assert.ok(Math.abs(ag.pos.x - ag.seatPos.x) < 1e-6);
		assert.ok(Math.abs(ag.pos.z - ag.seatPos.z) < 1e-6);
		assert.ok(Math.abs(ag.pos.y - 1.18 * 0.5) < 1e-6, "seated height must be 1.18 * 0.5");
	}

	// Soundcheck puts crew in room unseated; show keeps audience seated & swaying
	V.stepCrowdAgents(agents, 0.1, "soundcheck", { seatedAudience: true, time: 1.0 });
	assert.equal(agents[0].seated, false);
	V.stepCrowdAgents(agents, 0.1, "show", { seatedAudience: true, energy: 0.8, time: 1.0 });
	assert.equal(agents[0].seated, true);

	// 3. Problem-scenario highlight resolution
	const hlWedge = V.getActiveScenarioHighlight({ active: [{ id: "feedback_wedge_ring", title: "Wedge Ring", ch: 2, bus: "M1" }] });
	assert.equal(hlWedge.primary.id, "feedback_wedge_ring");
	assert.equal(hlWedge.offendingChs.has(2), true);
	assert.equal(hlWedge.offendingBuses.has("M1"), true);

	const hlDelay = V.getActiveScenarioHighlight(null, { id: "delay_tower_echo", title: "Delay Echo" });
	assert.equal(hlDelay.primary.id, "delay_tower_echo");
	assert.equal(hlDelay.offendingBuses.has("MTX1"), true);
});

test("Wave 15 Venue3D drag-drop placement, fullscreen lock, softkey bar, and FP processing rect (channel vs bus)", () => {
	const venueSrc = fs.readFileSync(VENUE_FILE, "utf8");
	const requiredWave15Ids = [
		"venue-sim-root",
		"venue-fullscreen-btn",
		"sf-v3d-fullscreen",
		"venue-drag-mode",
		"venue-drag-status",
		"venue-softkey-bar",
		"venue-softkey-",
		"venue-fp-console",
		"venue-fp-processing-rect",
		"venue-fp-bus-master",
		"venue-fp-strip-"
	];
	for (const tid of requiredWave15Ids) {
		assert.ok(venueSrc.includes(tid), `14_Venue3D.js missing Wave 15 identifier/testid: ${tid}`);
	}
	for (const skLabel of ["SK1 GO", "SK2 Next Phase", "SK3 Prev", "SK4 Pause", "SK5 Place/Check", "SK6 PTT"]) {
		assert.ok(venueSrc.includes(skLabel), `14_Venue3D.js missing SoftKey label: ${skLabel}`);
	}
	assert.match(venueSrc, /show:softkey/, "14_Venue3D.js must emit/subscribe to show:softkey");
	assert.match(venueSrc, /selectedTarget/, "14_Venue3D.js must inspect ctx.selectedTarget for channel vs bus mode");

	const doc = createStubDocument();
	const ctx = loadChunks(
		["19_sfRegistry.js", "20_acousticsMaterials.js", "21_acousticsRoom.js", "22_acousticsTransducers.js", "23_acousticsField.js", "04_acoustics.js", "14_Venue3D.js"],
		{ document: doc }
	);
	const V = ctx.SF.venue3d;
	assert.equal(typeof V.pickAndDragTarget, "function", "SF.venue3d.pickAndDragTarget must be exported");

	// 1. Deterministic pick & drag on mic and speaker
	const scene = {
		room: { l: 18, w: 12, h: 5.5 },
		mics: [
			{ id: "mic-0", stripId: 0, micId: "sm58", pos: { x: -1.5, y: 1.5, z: -4.0 } },
			{ id: "mic-1", stripId: 1, micId: "sm58", pos: { x: 2.0, y: 1.5, z: -4.0 } }
		],
		speakers: [
			{ id: "M1-Wedge1", name: "Wedge 1", bus: "M1", pos: { x: 0.0, y: 0.25, z: -2.5 } }
		]
	};

	// Ray pointing straight down at mic-0
	const pickedMic = V.pickAndDragTarget({
		rayOrigin: { x: -1.4, y: 8.0, z: -4.0 },
		rayDir: { x: 0, y: -1, z: 0 },
		scene,
		activeInputIndices: [0, 1]
	});
	assert.ok(pickedMic, "must pick mic-0 near ray");
	assert.equal(pickedMic.kind, "mic");
	assert.equal(pickedMic.stripId, 0);

	// Ray filtered to activeInputIndices [1] skips mic-0
	const skippedMic = V.pickAndDragTarget({
		rayOrigin: { x: -1.4, y: 8.0, z: -4.0 },
		rayDir: { x: 0, y: -1, z: 0 },
		scene,
		activeInputIndices: [1]
	});
	assert.equal(skippedMic, null, "must ignore inactive mic when activeInputIndices excludes it");

	// Drag mic-0 to new stage coordinates (clamped inside room)
	const draggedMic = V.pickAndDragTarget({
		rayOrigin: { x: 1.25, y: 8.0, z: -3.2 },
		rayDir: { x: 0, y: -1, z: 0 },
		scene,
		target: pickedMic
	});
	assert.deepEqual({ x: draggedMic.pos.x, y: draggedMic.pos.y, z: draggedMic.pos.z }, { x: 1.25, y: 1.5, z: -3.2 });
	assert.equal(draggedMic.scene.mics[0].pos.x, 1.25);
	assert.equal(scene.mics[0].pos.x, -1.5, "original scene must remain immutable");

	// Pick & drag speaker clamped to room bounds
	const pickedSpk = V.pickAndDragTarget({
		rayOrigin: { x: 0.1, y: 6.0, z: -2.5 },
		rayDir: { x: 0, y: -1, z: 0 },
		scene
	});
	assert.ok(pickedSpk);
	assert.equal(pickedSpk.kind, "speaker");
	assert.equal(pickedSpk.id, "M1-Wedge1");

	const clampedSpk = V.pickAndDragTarget({
		rayOrigin: { x: 99, y: 6.0, z: -99 },
		rayDir: { x: 0, y: -1, z: 0 },
		scene,
		target: pickedSpk
	});
	assert.equal(clampedSpk.pos.x, 5.65, "speaker X must clamp to halfW - 0.35");
	assert.equal(clampedSpk.pos.z, -8.65, "speaker Z must clamp to -(halfL - 0.35)");
	assert.equal(clampedSpk.scene.speakers[0].pos.x, 5.65);

	// 2. Verify Venue3D component is defined and renders FP processing rect in channel vs bus mode
	assert.equal(typeof ctx.Venue3D, "function", "Venue3D component must be defined");
	assert.match(venueSrc, /isBusTarget[\s\S]*BUS[\s\S]*MASTER[\s\S]*DELAY[\s\S]*GEQ/, "venue-fp-processing-rect must render Bus Name, Master Fader, Mute, Delay, and GEQ cuts in bus mode");
	assert.match(venueSrc, /\+48V[\s\S]*PAD[\s\S]*HPF[\s\S]*PEQ[\s\S]*COMP/, "venue-fp-processing-rect must render Gain, +48V, Pad, HPF, PEQ, Comp, and Sends in channel mode");
});

test("v3.0 FP Mini Console & Virtual Touchscreen: testids, fader taper helpers, and RBJ PEQ SVG curve path", () => {
	const venueSrc = fs.readFileSync(VENUE_FILE, "utf8");
	const requiredFpTestIds = [
		"venue-fp-console",
		"venue-fp-toggle",
		"venue-fp-screen-toggle",
		"venue-fp-fader-bank",
		"venue-fp-strip-",
		"venue-fp-sel-",
		"venue-fp-bus-master",
		"venue-fp-bus-sel",
		"venue-fp-processing-rect",
		"venue-fp-gbf-badge",
		"venue-fp-screen-tab-overview",
		"venue-fp-screen-tab-preamp",
		"venue-fp-screen-tab-peq",
		"venue-fp-screen-tab-dyn",
		"venue-fp-screen-tab-sends",
		"venue-fp-proc-gain",
		"venue-fp-peq-svg"
	];
	for (const tid of requiredFpTestIds) {
		assert.ok(venueSrc.includes(tid), `14_Venue3D.js missing FP mini console testid: ${tid}`);
	}
	assert.match(venueSrc, /ui:sel/, "14_Venue3D.js must subscribe to SF.bus ui:sel");
	assert.match(venueSrc, /lastHwActivity/, "14_Venue3D.js must react to ctx.lastHwActivity");
	assert.match(venueSrc, /is-hw-moving/, "14_Venue3D.js must apply .is-hw-moving glow class");
	assert.match(venueSrc, /setPointerCapture/, "14_Venue3D.js faders must support pointer capture dragging");
	assert.match(venueSrc, /grid-template-columns:minmax\(0,1\.38fr\) minmax\(260px,1fr\)/, "must define side-by-side FP deck CSS grid");

	const doc = createStubDocument();
	const ctx = loadChunks(
		["19_sfRegistry.js", "20_acousticsMaterials.js", "21_acousticsRoom.js", "22_acousticsTransducers.js", "23_acousticsField.js", "04_acoustics.js", "14_Venue3D.js"],
		{ document: doc }
	);
	const V = ctx.SF.venue3d;
	assert.equal(typeof V.v3dDbToFaderPct, "function");
	assert.equal(typeof V.v3dFaderRatioToDb, "function");
	assert.equal(typeof V.v3dBuildPeqCurvePath, "function");

	// 1. Fader taper clamps, unity point, strict monotonicity, and round-trip inverse
	assert.equal(V.v3dDbToFaderPct(-80), 0);
	assert.equal(V.v3dDbToFaderPct(-60), 0);
	assert.equal(V.v3dDbToFaderPct(0), 75);
	assert.equal(V.v3dDbToFaderPct(10), 100);
	assert.equal(V.v3dDbToFaderPct(24), 100);
	assert.equal(V.v3dDbToFaderPct(NaN), 0);

	assert.equal(V.v3dFaderRatioToDb(-0.5), -60);
	assert.equal(V.v3dFaderRatioToDb(0), -60);
	assert.equal(V.v3dFaderRatioToDb(0.75), 0);
	assert.equal(V.v3dFaderRatioToDb(1), 10);
	assert.equal(V.v3dFaderRatioToDb(1.4), 10);

	const samples = [-60, -40, -30, -20, -15, -10, -6, -3, 0, 3, 6, 10];
	let prevPct = -1;
	for (const db of samples) {
		const pct = V.v3dDbToFaderPct(db);
		assert.ok(pct > prevPct, `v3dDbToFaderPct must be strictly monotonic at ${db} dB (${pct} <= ${prevPct})`);
		prevPct = pct;
		const back = V.v3dFaderRatioToDb(pct / 100);
		assert.ok(Math.abs(back - db) <= 0.1, `round-trip fader law mismatch at ${db} dB -> ${pct}% -> ${back} dB`);
	}

	// 2. RBJ PEQ SVG curve path parsing helper
	const parsePts = (d) => Array.from(d.matchAll(/[ML]\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)).map((m) => ({
		x: Number(m[1]),
		y: Number(m[2])
	}));

	const flatNull = parsePts(V.v3dBuildPeqCurvePath(null, 200, 58));
	assert.equal(flatNull.length, 40, "PEQ curve must sample 40 log-spaced points");
	assert.ok(flatNull.every((p) => p.y === 29), "null strip must produce exact flat midline y=29");

	const flatByp = parsePts(V.v3dBuildPeqCurvePath({
		hpf: false,
		hpfHz: 80,
		peqEnabled: false,
		peqBands: [{ freq: 1000, gain: 12, q: 1.5, type: "peaking" }]
	}, 200, 58));
	assert.equal(flatByp.length, 40);
	assert.ok(flatByp.every((p) => p.y === 29), "peqEnabled:false & hpf:false must produce flat midline even with non-zero band gain");

	const boostPath = parsePts(V.v3dBuildPeqCurvePath({
		hpf: false,
		hpfHz: 80,
		peqEnabled: true,
		peqBands: [{ freq: 1000, gain: 9, q: 1.4, type: "peaking" }]
	}, 200, 58));
	const minBoostY = Math.min(...boostPath.map((p) => p.y));
	assert.ok(minBoostY < 20, `expected +9 dB peaking boost to deflect SVG upward (minY=${minBoostY} < 20)`);

	const cutPath = parsePts(V.v3dBuildPeqCurvePath({
		hpf: false,
		hpfHz: 80,
		peqEnabled: true,
		peqBands: [{ freq: 2500, gain: -9, q: 2.0, type: "peaking" }]
	}, 200, 58));
	const maxCutY = Math.max(...cutPath.map((p) => p.y));
	assert.ok(maxCutY > 38, `expected -9 dB peaking cut to deflect SVG downward (maxY=${maxCutY} > 38)`);

	const hpfPath = parsePts(V.v3dBuildPeqCurvePath({
		hpf: true,
		hpfHz: 150,
		peqEnabled: false,
		peqBands: []
	}, 200, 58));
	assert.ok(hpfPath[0].y > 40, `expected HPF at 150 Hz to attenuate 20 Hz downward (y0=${hpfPath[0].y} > 40)`);
	assert.ok(Math.abs(hpfPath[39].y - 29) < 1.5, `expected HPF at 150 Hz to leave 20 kHz near flat midline (y39=${hpfPath[39].y})`);

	// 3. Graceful flat fallback when computeStripEqAtHz is absent
	const docNoEq = createStubDocument();
	const ctxNoEq = loadChunks(["19_sfRegistry.js", "14_Venue3D.js"], { document: docNoEq });
	const fallbackPts = parsePts(ctxNoEq.SF.venue3d.v3dBuildPeqCurvePath({
		hpf: true,
		hpfHz: 150,
		peqEnabled: true,
		peqBands: [{ freq: 1000, gain: 12, q: 1.4, type: "peaking" }]
	}, 200, 58));
	assert.equal(fallbackPts.length, 40);
	assert.ok(fallbackPts.every((p) => p.y === 29), "missing computeStripEqAtHz must gracefully fall back to flat midline");
});

test("v3.1 FP Objectives/Narrator popup, Visual Phase Countdown, Closed-Loop badge, and ShowPanel manual/countdown controls", () => {
	const venueSrc = fs.readFileSync(VENUE_FILE, "utf8");
	const showPanelFile = path.join(SRC_WEB, "38_ShowPanel.js");
	const showPanelSrc = fs.readFileSync(showPanelFile, "utf8");

	const requiredVenueStrings = [
		"venue-fp-objectives-popup",
		"venue-fp-narrator-line",
		"venue-fp-objectives-toggle",
		"venue-phase-countdown",
		"venue-countdown-number",
		"venue-countdown-prep",
		"venue-countdown-skip",
		"LINE / DI · NO FEEDBACK",
		"Closed-Loop Line/DI — Immune to Acoustic Feedback",
		"Standby — Press GO or SK1 to begin. Faders stay under your manual control.",
		"is-closed-loop",
		"isClosedLoopInput",
		"show:rpg",
		"show:countdown",
		"skipCountdown",
		"cancelCountdown",
		"advancePhase",
		"z-index:25",
		"z-index:35"
	];
	for (const needle of requiredVenueStrings) {
		assert.ok(venueSrc.includes(needle), `14_Venue3D.js missing v3.1 requirement: ${needle}`);
	}
	assert.match(venueSrc, /isFbkLed\s*=\s*!isStripClosedLoop\s*&&/, "must suppress amber FBK dot on closed-loop fader strips");
	assert.match(venueSrc, /fpIsRinging\s*=\s*!isFpSelClosedLoop\s*&&/, "must suppress ringing badge on closed-loop selected channel");
	assert.match(venueSrc, /fpShowFbMarker\s*=\s*!isFpSelClosedLoop\s*&&/, "must suppress PEQ red feedback marker on closed-loop selected channel");

	const requiredShowPanelStrings = [
		"show-manual-mix-toggle",
		"show-countdown-toggle",
		"show-countdown-audio-toggle",
		"show-phase-countdown",
		"setManualMixMode",
		"setPhaseCountdownConfig",
		"skipCountdown",
		"cancelCountdown",
		"fullscreenShow",
		"rpg-objective-popup"
	];
	for (const needle of requiredShowPanelStrings) {
		assert.ok(showPanelSrc.includes(needle), `38_ShowPanel.js missing v3.1 requirement: ${needle}`);
	}
	assert.match(showPanelSrc, /!isFullscreenShow\s*&&[\s\S]{0,80}"rpg-objective-popup"/, "ShowRpgOverlay must hide rpg-objective-popup when flow.fullscreenShow is true");

	// Static safety on 38_ShowPanel.js (flat concatenation, no confirm, no globalThis Lucide lookups)
	assert.equal(/^\s*(import|export)\s/m.test(showPanelSrc), false, "38_ShowPanel.js must not contain import/export");
	assert.equal(/\bwindow\.confirm\s*\(/.test(showPanelSrc), false, "38_ShowPanel.js must not use window.confirm()");
	assert.equal(/\bglobalThis\s*\[/.test(showPanelSrc), false, "38_ShowPanel.js must not use globalThis[ dynamic lookups");
	assert.equal(/\bwindow\.confirm\s*\(/.test(venueSrc), false, "14_Venue3D.js must not use window.confirm()");
	assert.equal(/\bglobalThis\s*\[/.test(venueSrc), false, "14_Venue3D.js must not use globalThis[ dynamic lookups");
});

