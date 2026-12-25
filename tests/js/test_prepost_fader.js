// tests/js/test_prepost_fader.js
// Comprehensive audit & regression suite for Qu-24 pre-fader / post-fader routing,
// mixAssigns, Qu-24 channel Mute rule, PAFL independence, offline/realtime engine parity,
// acoustic feedback matrix & monitor SPL, protocol NRPN round-trips, SuperStrip UI, and scorecard.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks } = require("./harness");

const FULL_CHUNKS = [
	"01_quProtocol.js",
	"02_mixerState.js",
	"19_sfRegistry.js",
	"04_acoustics.js",
	"20_acousticsMaterials.js",
	"21_acousticsRoom.js",
	"22_acousticsTransducers.js",
	"23_acousticsField.js",
	"24_dspPrimitives.js",
	"25_sourceSynth.js",
	"05_webAudioEngine.js",
	"31_scorecard.js"
];

function loadStack(extraGlobals) {
	return loadChunks(FULL_CHUNKS, { require_client: () => ({}), ...(extraGlobals || {}) });
}

function makeSilentSnapshot(ctx) {
	const snap = ctx.createDefaultMixerSnapshot();
	snap.busMasters.LR.mute = false;
	snap.busMasters.LR.fader = 0;
	snap.busMasters.M1.mute = true;
	snap.busMasters.M1.fader = -60;
	snap.busMasters.MTX1.mute = true;
	snap.busMasters.MTX1.fader = -60;
	for (let i = 0; i < snap.strips.length; i++) {
		snap.strips[i].mute = true;
		snap.strips[i].fader = -60;
		snap.strips[i].gain = 28;
		snap.strips[i].pan = 0;
		snap.strips[i].lrAssign = true;
		snap.strips[i].pafl = false;
		snap.strips[i].hpf = false;
		snap.strips[i].peqEnabled = false;
		snap.strips[i].gateEnabled = false;
		snap.strips[i].compEnabled = false;
		snap.strips[i].delayEnabled = false;
	}
	return snap;
}

function makeToneSource(sr, durSec = 0.25, hz = 440, amp = 0.5) {
	const n = Math.round(sr * durSec);
	const buf = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		buf[i] = amp * Math.sin((2 * Math.PI * hz * i) / sr);
	}
	return { kind: "buffer", left: buf, right: buf, sampleRate: sr, loop: { enabled: false } };
}

function makeMockAudioContext(sampleRate = 48000) {
	const nodes = [];
	function makeParam(val = 0) {
		return {
			value: val,
			setTargetAtTime(v) { this.value = v; },
			setValueAtTime(v) { this.value = v; },
			linearRampToValueAtTime(v) { this.value = v; },
			cancelScheduledValues() {}
		};
	}
	function makeNode(kind) {
		const node = {
			kind,
			connections: [],
			gain: makeParam(1),
			pan: makeParam(0),
			delayTime: makeParam(0),
			frequency: makeParam(1000),
			Q: makeParam(1),
			threshold: makeParam(-24),
			ratio: makeParam(1),
			knee: makeParam(0),
			attack: makeParam(0.01),
			release: makeParam(0.2),
			type: "peaking",
			fftSize: 512,
			loop: false,
			playbackRate: makeParam(1),
			connect(dst) { this.connections.push(dst); return dst; },
			disconnect() {},
			start() {},
			stop() {}
		};
		nodes.push(node);
		return node;
	}
	const ctx = {
		sampleRate,
		currentTime: 0,
		state: "running",
		destination: makeNode("destination"),
		_nodes: nodes,
		resume() { return Promise.resolve(); },
		close() { this.state = "closed"; return Promise.resolve(); },
		createGain: () => makeNode("gain"),
		createBiquadFilter: () => makeNode("biquad"),
		createDynamicsCompressor: () => makeNode("comp"),
		createDelay: () => makeNode("delay"),
		createAnalyser: () => makeNode("analyser"),
		createStereoPanner: () => makeNode("panner"),
		createOscillator: () => makeNode("osc"),
		createConvolver: () => makeNode("convolver"),
		createChannelSplitter: () => makeNode("splitter"),
		createBufferSource: () => makeNode("bufferSource"),
		createBuffer: (ch, len, sr) => {
			const data = Array.from({ length: ch }, () => new Float32Array(len));
			return {
				numberOfChannels: ch,
				length: len,
				sampleRate: sr,
				duration: len / sr,
				getChannelData: (c) => data[c]
			};
		}
	};
	return ctx;
}

function makeMockOfflineAudioContext(recordedGains) {
	return class MockOfflineAudioContext {
		constructor(channels, length, sampleRate) {
			this.channels = channels;
			this.length = length;
			this.sampleRate = sampleRate;
			this.currentTime = 0;
			this.destination = { kind: "destination", connect() {} };
			this._gainNodes = [];
		}
		_makeNode(kind) {
			const node = {
				kind,
				connections: [],
				gain: { value: 1 },
				pan: { value: 0 },
				delayTime: { value: 0 },
				frequency: { value: 1000 },
				Q: { value: 1 },
				threshold: { value: -24 },
				ratio: { value: 1 },
				knee: { value: 0 },
				attack: { value: 0.01 },
				release: { value: 0.2 },
				type: "peaking",
				normalize: true,
				buffer: null,
				connect(dst) { this.connections.push(dst); return dst; },
				disconnect() {},
				start() {}
			};
			if (kind === "gain") this._gainNodes.push(node);
			return node;
		}
		createGain() { return this._makeNode("gain"); }
		createBiquadFilter() { return this._makeNode("biquad"); }
		createDynamicsCompressor() { return this._makeNode("comp"); }
		createDelay() { return this._makeNode("delay"); }
		createStereoPanner() { return this._makeNode("panner"); }
		createConvolver() { return this._makeNode("convolver"); }
		createBufferSource() { return this._makeNode("bufferSource"); }
		createBuffer(ch, len, sr) {
			const data = Array.from({ length: ch }, () => new Float32Array(len));
			return {
				numberOfChannels: ch,
				length: len,
				sampleRate: sr,
				duration: len / sr,
				getChannelData: (c) => data[c]
			};
		}
		startRendering() {
			if (recordedGains) {
				recordedGains.gains = this._gainNodes.map((g) => ({
					value: g.gain.value,
					targets: g.connections.map((c) => c.kind)
				}));
			}
			const out = this.createBuffer(2, this.length, this.sampleRate);
			return Promise.resolve(out);
		}
	};
}

function makeFakePatch(inactiveInputs, inactiveOutputs) {
	const inSet = new Set(inactiveInputs || []);
	const outSet = new Set(inactiveOutputs || []);
	return {
		isInputActive: (i) => !inSet.has(i),
		isOutputActive: (k) => !outSet.has(k)
	};
}

function makeReactSuperStripEnv(extraGlobals) {
	const stateStore = [];
	let hookIdx = 0;
	const reactStub = {
		useState(init) {
			const i = hookIdx++;
			if (!(i in stateStore)) stateStore[i] = typeof init === "function" ? init() : init;
			const setState = (val) => {
				stateStore[i] = typeof val === "function" ? val(stateStore[i]) : val;
			};
			return [stateStore[i], setState];
		},
		useRef(init) {
			const i = hookIdx++;
			if (!(i in stateStore)) stateStore[i] = { current: init };
			return stateStore[i];
		},
		useMemo(fn) { return fn(); },
		useEffect() {},
		useCallback(fn) { return fn; }
	};
	const jsx = (type, props, key) => ({ type, props: props || {}, key });
	const ctx = loadChunks(
		["01_quProtocol.js", "02_mixerState.js", "19_sfRegistry.js", "09_SuperStrip.js"],
		{
			import_react: reactStub,
			import_jsx_runtime: { jsx, jsxs: jsx, Fragment: "Fragment" },
			require_client: () => ({}),
			...(extraGlobals || {})
		}
	);
	return {
		ctx,
		render(props) {
			hookIdx = 0;
			return ctx.SuperStrip(props);
		}
	};
}

function findByTestId(node, testId) {
	if (!node || typeof node !== "object") return null;
	if (Array.isArray(node)) {
		for (const item of node) {
			const hit = findByTestId(item, testId);
			if (hit) return hit;
		}
		return null;
	}
	if (node.props && node.props["data-testid"] === testId) return node;
	if (node.props && node.props.children) return findByTestId(node.props.children, testId);
	return null;
}

// ---------------------------------------------------------------------------
// 1. Defaults & State Normalization (02_mixerState.js)
// ---------------------------------------------------------------------------

test("02_mixerState defaults: M1..M9_10 PRE & ON, FX1..4 POST & ON, GRP/MTX POST & OFF", () => {
	const ctx = loadStack();
	const snap = ctx.createDefaultMixerSnapshot();
	const s0 = snap.strips[0];

	for (const k of ["M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10"]) {
		assert.equal(s0.mixPrePost[k], true, `${k} should default PRE=true`);
		assert.equal(s0.mixAssigns[k], true, `${k} should default mixAssigns=true`);
	}
	for (const k of ["FX1", "FX2", "FX3", "FX4"]) {
		assert.equal(s0.mixPrePost[k], false, `${k} should default POST=false`);
		assert.equal(s0.mixAssigns[k], true, `${k} should default mixAssigns=true`);
	}
	for (const k of ["GRP1", "GRP2", "MTX1", "MTX2"]) {
		assert.equal(s0.mixPrePost[k], false, `${k} must default POST=false (not startsWith("M"))`);
		assert.equal(s0.mixAssigns[k], false, `${k} should default mixAssigns=false`);
	}

	// Normalization preserves explicit overrides
	const norm = ctx.normalizeMixerSnapshot({
		strips: [{ id: 0, mixPrePost: { M1: false, MTX1: true }, mixAssigns: { M1: false, MTX1: true } }]
	});
	assert.equal(norm.strips[0].mixPrePost.M1, false);
	assert.equal(norm.strips[0].mixPrePost.MTX1, true);
	assert.equal(norm.strips[0].mixAssigns.M1, false);
	assert.equal(norm.strips[0].mixAssigns.MTX1, true);
	assert.equal(norm.strips[0].mixPrePost.MTX2, false);
	assert.equal(norm.strips[0].mixPrePost.M2, true);
});

// ---------------------------------------------------------------------------
// 2. Engine Pure Helpers (05_webAudioEngine.js)
// ---------------------------------------------------------------------------

test("SF.engineHelpers: PRE vs POST, defaults, mixAssigns, Qu-24 mute rule, PAFL, scale constants", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	assert.ok(H, "SF.engineHelpers should be exposed");

	// Defaults when mixPrePost omitted
	assert.equal(H.isSendPre({}, "M1"), true);
	assert.equal(H.isSendPre({}, "M9_10"), true);
	assert.equal(H.isSendPre({}, "FX1"), false);
	assert.equal(H.isSendPre({}, "GRP1"), false);
	assert.equal(H.isSendPre({}, "MTX1"), false);
	assert.equal(H.isSendPre({}, "MTX2"), false);
	assert.equal(H.isSendPre({ mixPrePost: { M1: false, MTX1: true } }, "M1"), false);
	assert.equal(H.isSendPre({ mixPrePost: { M1: false, MTX1: true } }, "MTX1"), true);

	// Scale constants preserved at gain=28
	const unityStrip = { fader: 0, gain: 28, mute: false, pafl: false, sends: { M1: 0, MTX1: 0 }, mixPrePost: { M1: true, MTX1: false } };
	assert.ok(Math.abs(H.computeStripGainLin(unityStrip, false, 0.22) - 0.22) < 1e-6);
	assert.ok(Math.abs(H.computeSendGainLin(unityStrip, "M1", 0.14) - 0.14) < 1e-6);
	assert.ok(Math.abs(H.computeSendGainLin(unityStrip, "M1", 0.12) - 0.12) < 1e-6);

	// PRE send independent of channel fader (0, -12, -60)
	const preAt0 = { ...unityStrip, fader: 0 };
	const preAtM12 = { ...unityStrip, fader: -12 };
	const preAtInf = { ...unityStrip, fader: -60 };
	assert.equal(H.computeSendGainLin(preAt0, "M1", 0.14), H.computeSendGainLin(preAtM12, "M1", 0.14));
	assert.equal(H.computeSendGainLin(preAt0, "M1", 0.14), H.computeSendGainLin(preAtInf, "M1", 0.14));

	// POST send follows channel fader and shuts off at <= -59 even with sendDb=+10
	const postAt0 = { ...unityStrip, fader: 0, sends: { M1: 0 }, mixPrePost: { M1: false } };
	const postAtM12 = { ...postAt0, fader: -12 };
	const postAtInfHot = { ...postAt0, fader: -60, sends: { M1: 10 } };
	const ratio = H.computeSendGainLin(postAt0, "M1", 0.14) / H.computeSendGainLin(postAtM12, "M1", 0.14);
	assert.ok(Math.abs(20 * Math.log10(ratio) - 12) < 0.05, `Expected 12 dB drop, got ${20 * Math.log10(ratio)}`);
	assert.equal(H.computeSendGainLin(postAtInfHot, "M1", 0.14), 0, "POST send with fader=-60 and send=+10 must be 0");

	// mixAssigns honored for both PRE and POST
	assert.equal(H.computeSendGainLin({ ...preAt0, mixAssigns: { M1: false } }, "M1", 0.14), 0);
	assert.equal(H.computeSendGainLin({ ...postAt0, mixAssigns: { M1: false } }, "M1", 0.14), 0);

	// Qu-24 Mute Rule: channel Mute silences LR, PRE sends, AND POST sends
	const mutedPre = { ...preAt0, mute: true };
	const mutedPost = { ...postAt0, mute: true };
	assert.equal(H.computeStripGainLin(mutedPre, false, 0.22), 0);
	assert.equal(H.computeSendGainLin(mutedPre, "M1", 0.14), 0);
	assert.equal(H.computeSendGainLin(mutedPost, "M1", 0.14), 0);

	// PAFL solo filters LR only; PRE and POST sends are unaffected
	assert.equal(H.computeStripGainLin(preAt0, true, 0.22), 0);
	assert.ok(Math.abs(H.computeSendGainLin(preAt0, "M1", 0.14) - 0.14) < 1e-6);
	assert.ok(Math.abs(H.computeSendGainLin(postAt0, "M1", 0.14) - 0.14) < 1e-6);

	// Undefined/NaN safety
	assert.equal(H.computeStripGainLin({ fader: NaN, mute: false }, false, 0.22), 0);
	assert.equal(H.computeSendGainLin({ fader: undefined, mute: false, sends: { M1: 0 }, mixPrePost: { M1: false } }, "M1", 0.14), 0);
});

// ---------------------------------------------------------------------------
// 3. Real-Time Graph (WebAudioMixerEngine + mock AudioContext)
// ---------------------------------------------------------------------------

test("WebAudioMixerEngine realtime graph taps sends pre-faderGain and syncs PRE/POST/assign/mute/PAFL/patch", () => {
	const mockCtx = makeMockAudioContext(48000);
	const ctx = loadStack({ AudioContext: function () { return mockCtx; } });
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeSilentSnapshot(ctx);

	snap.busMasters.M1.mute = false;
	snap.busMasters.M1.fader = 0;
	snap.busMasters.MTX1.mute = false;
	snap.busMasters.MTX1.fader = 0;

	snap.strips[0].mute = false;
	snap.strips[0].fader = 0;
	snap.strips[0].lrAssign = true;
	snap.strips[0].sends.M1 = 0;
	snap.strips[0].mixAssigns.M1 = true;
	snap.strips[0].mixPrePost.M1 = true;
	snap.strips[0].sends.MTX1 = 0;
	snap.strips[0].mixAssigns.MTX1 = true;
	snap.strips[0].mixPrePost.MTX1 = false;

	eng.enabled = true;
	eng.initGraph(snap, 2500);
	const ch0 = eng.chains[0];

	// Verify graph topology: sends tapped from chDelay BEFORE faderGain / lrAssignGain / panner
	assert.ok(ch0.chDelay.connections.includes(ch0.m1SendGain), "m1SendGain must tap chDelay (pre-fader)");
	assert.ok(ch0.chDelay.connections.includes(ch0.mtx1SendGain), "mtx1SendGain must tap chDelay (pre-fader)");
	assert.ok(!ch0.faderGain.connections.includes(ch0.m1SendGain), "m1SendGain must NOT tap after faderGain");
	assert.ok(!ch0.faderGain.connections.includes(ch0.mtx1SendGain), "mtx1SendGain must NOT tap after faderGain");

	// Baseline sync at unity
	eng.sync(snap, 2500, 0.2);
	assert.ok(Math.abs(ch0.faderGain.gain.value - 0.14) < 1e-6);
	assert.ok(Math.abs(ch0.m1SendGain.gain.value - 0.12) < 1e-6);
	assert.ok(Math.abs(ch0.mtx1SendGain.gain.value - 0.12) < 1e-6);

	// Pull channel fader to -60: PRE M1 unchanged, POST MTX1 & LR drop to 0
	snap.strips[0].fader = -60;
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.faderGain.gain.value, 0);
	assert.ok(Math.abs(ch0.m1SendGain.gain.value - 0.12) < 1e-6, "PRE M1 must remain live at fader=-60");
	assert.equal(ch0.mtx1SendGain.gain.value, 0, "POST MTX1 must go silent at fader=-60");

	// Set M1 to POST and fader to -12: M1 follows fader (-12 dB)
	snap.strips[0].mixPrePost.M1 = false;
	snap.strips[0].fader = -12;
	eng.sync(snap, 2500, 0.2);
	const expectedM12 = 0.12 * Math.pow(10, -12 / 20);
	assert.ok(Math.abs(ch0.m1SendGain.gain.value - expectedM12) < 1e-5);
	assert.ok(Math.abs(ch0.mtx1SendGain.gain.value - expectedM12) < 1e-5);

	// lrAssign=false zeroes lrAssignGain while keeping M1/MTX1 sends live
	snap.strips[0].lrAssign = false;
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.lrAssignGain.gain.value, 0);
	assert.ok(Math.abs(ch0.m1SendGain.gain.value - expectedM12) < 1e-5);

	// PAFL on strip 1 silences strip 0 faderGain (LR) while leaving M1/MTX1 sends live
	snap.strips[0].lrAssign = true;
	snap.strips[1].pafl = true;
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.faderGain.gain.value, 0, "Non-PAFL strip LR fader silenced when another strip is PAFL'd");
	assert.ok(Math.abs(ch0.m1SendGain.gain.value - expectedM12) < 1e-5, "Sends stay live during PAFL");
	snap.strips[1].pafl = false;

	// mixAssigns=false zeroes M1 send
	snap.strips[0].mixAssigns.M1 = false;
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.m1SendGain.gain.value, 0);
	snap.strips[0].mixAssigns.M1 = true;

	// Qu-24 mute rule: muting strip zeroes LR, PRE M1, and POST MTX1
	snap.strips[0].mixPrePost.M1 = true;
	snap.strips[0].mute = true;
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.faderGain.gain.value, 0);
	assert.equal(ch0.m1SendGain.gain.value, 0);
	assert.equal(ch0.mtx1SendGain.gain.value, 0);
	snap.strips[0].mute = false;

	// SF.patch inactive input & output
	ctx.SF.patch = makeFakePatch([0], []);
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.faderGain.gain.value, 0);
	assert.equal(ch0.m1SendGain.gain.value, 0);
	assert.equal(ch0.mtx1SendGain.gain.value, 0);

	ctx.SF.patch = makeFakePatch([], ["M1"]);
	eng.sync(snap, 2500, 0.2);
	assert.equal(eng.m1MasterGain.gain.value, 0);
	assert.equal(ch0.m1SendGain.gain.value, 0);
	assert.ok(ch0.mtx1SendGain.gain.value > 0);
	eng.dispose();
});

// ---------------------------------------------------------------------------
// 4. Offline Renderer Parity (pure JS + mock OfflineAudioContext)
// ---------------------------------------------------------------------------

test("renderOffline (pure JS) matches realtime PRE/POST, MTX1, mixAssigns, mute, PAFL, and SF.patch rules", async () => {
	const ctx = loadStack();
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;
	const tone = makeToneSource(sr, 0.25, 440, 0.5);

	function makeBase() {
		const snap = makeSilentSnapshot(ctx);
		snap.busMasters.LR.mute = false;
		snap.busMasters.LR.fader = 0;
		snap.busMasters.M1.mute = false;
		snap.busMasters.M1.fader = 0;
		snap.strips[0].mute = false;
		snap.strips[0].lrAssign = false; // isolate bus sends
		snap.strips[0].fader = 0;
		snap.strips[0].sends.M1 = 0;
		snap.strips[0].mixAssigns.M1 = true;
		snap.strips[0].mixPrePost.M1 = true;
		return snap;
	}

	const opts = { durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, roomSimEnabled: false, forceJs: true };

	// PRE M1 identical at fader=0 vs fader=-60
	const pre0 = await eng.renderOffline({ ...opts, snapshot: makeBase() });
	const sPreInf = makeBase();
	sPreInf.strips[0].fader = -60;
	const preInf = await eng.renderOffline({ ...opts, snapshot: sPreInf });
	assert.ok(pre0.rmsDb > -45, `PRE M1 should be audible, got ${pre0.rmsDb}`);
	assert.ok(Math.abs(pre0.rmsDb - preInf.rmsDb) < 0.05, `PRE M1 must not change with fader: ${pre0.rmsDb} vs ${preInf.rmsDb}`);

	// POST M1 drops 12 dB at fader=-12 and goes silent at fader=-60 (even with send=+10)
	const sPost0 = makeBase();
	sPost0.strips[0].mixPrePost.M1 = false;
	const post0 = await eng.renderOffline({ ...opts, snapshot: sPost0 });

	const sPost12 = makeBase();
	sPost12.strips[0].mixPrePost.M1 = false;
	sPost12.strips[0].fader = -12;
	const post12 = await eng.renderOffline({ ...opts, snapshot: sPost12 });
	assert.ok(Math.abs((post0.rmsDb - post12.rmsDb) - 12) < 0.4, `Expected ~12 dB drop, got ${post0.rmsDb - post12.rmsDb}`);

	const sPostInf = makeBase();
	sPostInf.strips[0].mixPrePost.M1 = false;
	sPostInf.strips[0].fader = -60;
	sPostInf.strips[0].sends.M1 = 10;
	const postInf = await eng.renderOffline({ ...opts, snapshot: sPostInf });
	assert.ok(postInf.rmsDb < -100, `POST M1 at fader=-60 must be silent, got ${postInf.rmsDb}`);

	// MTX1 defaults POST (silent at fader=-60, active at fader=0 when assigned)
	const sMtx = makeBase();
	sMtx.busMasters.M1.mute = true;
	sMtx.busMasters.MTX1.mute = false;
	sMtx.busMasters.MTX1.fader = 0;
	sMtx.strips[0].sends.MTX1 = 0;
	sMtx.strips[0].mixAssigns.MTX1 = true;
	delete sMtx.strips[0].mixPrePost.MTX1;
	const mtxAt0 = await eng.renderOffline({ ...opts, snapshot: sMtx });
	assert.ok(mtxAt0.rmsDb > -45, `Assigned MTX1 at fader=0 should be audible, got ${mtxAt0.rmsDb}`);
	sMtx.strips[0].fader = -60;
	const mtxAtInf = await eng.renderOffline({ ...opts, snapshot: sMtx });
	assert.ok(mtxAtInf.rmsDb < -100, `MTX1 default POST must be silent at fader=-60, got ${mtxAtInf.rmsDb}`);

	// mixAssigns.M1 = false silences PRE send
	const sUnassign = makeBase();
	sUnassign.strips[0].mixAssigns.M1 = false;
	const resUnassign = await eng.renderOffline({ ...opts, snapshot: sUnassign });
	assert.ok(resUnassign.rmsDb < -100, `Unassigned M1 must be silent, got ${resUnassign.rmsDb}`);

	// Qu-24 Mute silences PRE send
	const sMuted = makeBase();
	sMuted.strips[0].mute = true;
	const resMuted = await eng.renderOffline({ ...opts, snapshot: sMuted });
	assert.ok(resMuted.rmsDb < -100, `Muted strip must silence PRE M1, got ${resMuted.rmsDb}`);

	// PAFL on strip 1 silences strip 0 LR, NOT strip 0 M1 send
	const sPaflLr = makeBase();
	sPaflLr.strips[0].lrAssign = true;
	sPaflLr.busMasters.M1.mute = true;
	sPaflLr.strips[1].pafl = true;
	const resPaflLr = await eng.renderOffline({ ...opts, snapshot: sPaflLr });
	assert.ok(resPaflLr.rmsDb < -100, "PAFL on strip 1 must silence strip 0 on LR");

	const sPaflSend = makeBase();
	sPaflSend.strips[1].pafl = true;
	const resPaflSend = await eng.renderOffline({ ...opts, snapshot: sPaflSend, paflSolo: false });
	assert.ok(Math.abs(resPaflSend.rmsDb - pre0.rmsDb) < 0.05, "PAFL on strip 1 must NOT alter strip 0 M1 send");

	// SF.patch inactive input / output silences offline render
	ctx.SF.patch = makeFakePatch([0], []);
	const resPatchIn = await eng.renderOffline({ ...opts, snapshot: makeBase() });
	assert.ok(resPatchIn.rmsDb < -100, "Inactive input in SF.patch must be silent");

	ctx.SF.patch = makeFakePatch([], ["M1"]);
	const resPatchOut = await eng.renderOffline({ ...opts, snapshot: makeBase() });
	assert.ok(resPatchOut.rmsDb < -100, "Inactive M1 in SF.patch must be silent");
});

test("renderOffline (mock OfflineAudioContext) honors PRE/POST, mixAssigns, and mute", async () => {
	const rec = {};
	const ctx = loadStack({ OfflineAudioContext: makeMockOfflineAudioContext(rec) });
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;
	const snap = makeSilentSnapshot(ctx);
	snap.busMasters.M1.mute = false;
	snap.busMasters.M1.fader = 0;
	snap.strips[0].mute = false;
	snap.strips[0].lrAssign = false;
	snap.strips[0].fader = -60;
	snap.strips[0].sends.M1 = 0;
	snap.strips[0].mixAssigns.M1 = true;
	snap.strips[0].mixPrePost.M1 = true;

	const resPre = await eng.renderOffline({ durationSec: 0.1, sampleRate: sr, snapshot: snap, roomSimEnabled: false });
	assert.equal(resPre.meta.backend, "offline_audio_context");
	assert.equal(resPre.meta.activeStrips, 1);
	assert.ok(rec.gains.some((g) => Math.abs(g.value - 0.14) < 1e-6), "Expected PRE M1 send gain node at 0.14");

	// Unassigned M1 produces 0 active strips
	snap.strips[0].mixAssigns.M1 = false;
	const resUn = await eng.renderOffline({ durationSec: 0.1, sampleRate: sr, snapshot: snap, roomSimEnabled: false });
	assert.equal(resUn.meta.activeStrips, 0);

	// Assigned POST M1 with fader=-60 and send=+10 produces 0 active strips
	snap.strips[0].mixAssigns.M1 = true;
	snap.strips[0].mixPrePost.M1 = false;
	snap.strips[0].sends.M1 = 10;
	const resPostInf = await eng.renderOffline({ durationSec: 0.1, sampleRate: sr, snapshot: snap, roomSimEnabled: false });
	assert.equal(resPostInf.meta.activeStrips, 0);
});

// ---------------------------------------------------------------------------
// 5. Acoustics Field Feedback Matrix & Monitor SPL (23_acousticsField.js)
// ---------------------------------------------------------------------------

test("23_acousticsField: PRE wedge ring persists when fader pulled down; POST clears; MTX/assign/mute/patch", () => {
	const ctx = loadStack();
	const A = ctx.SF.acoustics;

	function makeRig() {
		const snap = makeSilentSnapshot(ctx);
		snap.busMasters.LR.mute = true;
		snap.busMasters.M1.mute = false;
		snap.busMasters.M1.fader = 4;
		snap.strips[3].name = "Lead Vox";
		snap.strips[3].mute = false;
		snap.strips[3].fader = 0;
		snap.strips[3].sends.M1 = 6;
		snap.strips[3].mixAssigns.M1 = true;
		snap.strips[3].mixPrePost.M1 = true;
		return snap;
	}

	// Helpers
	assert.equal(A.isSendPre({}, "M1"), true);
	assert.equal(A.isSendPre({}, "MTX1"), false);
	assert.equal(A.isSendPre({}, "FX1"), false);
	assert.equal(A.isSendPre({}, "GRP1"), false);
	assert.equal(A.computeEffectiveBusSendDb({ mute: true, fader: 0, sends: { M1: 6 }, mixPrePost: { M1: true } }, "M1"), -Infinity);
	assert.equal(A.computeEffectiveBusSendDb({ mute: false, fader: -60, sends: { M1: 10 }, mixPrePost: { M1: false } }, "M1"), -Infinity);
	assert.equal(A.computeEffectiveBusSendDb({ mute: false, fader: 0, sends: { M1: 6 }, mixAssigns: { M1: false }, mixPrePost: { M1: true } }, "M1"), -Infinity);

	// PRE wedge: pulling channel fader from 0 to -60 does NOT stop feedback ring or lower wedgeSpl
	const sPre0 = makeRig();
	const sPreInf = makeRig();
	sPreInf.strips[3].fader = -60;
	const mPre0 = A.computeAcousticsV2({ strips: sPre0.strips, busMasters: sPre0.busMasters, ringDrillActive: true });
	const mPreInf = A.computeAcousticsV2({ strips: sPreInf.strips, busMasters: sPreInf.busMasters, ringDrillActive: true });
	assert.equal(mPre0.ringAlert, true, `Expected ringAlert on hot PRE wedge, got gbf=${mPre0.gbfDb}`);
	assert.equal(mPreInf.ringAlert, true, "Pulling channel fader down must NOT stop PRE-fader wedge feedback");
	assert.equal(mPreInf.loopGain, mPre0.loopGain);
	assert.equal(mPreInf.gbfDb, mPre0.gbfDb);
	assert.equal(mPreInf.wedgeSpl, mPre0.wedgeSpl);
	const m1EntryPre = mPre0.feedbackMatrix.entries.find((e) => e.bus === "M1" && e.stripId === 3);
	assert.equal(m1EntryPre.isPre, true);

	// POST wedge: pulling fader to -12 lowers loopGain and wedgeSpl; fader=-60 (even with send=+10) clears ring & drops wedgeSpl to 55
	const sPost0 = makeRig();
	sPost0.strips[3].mixPrePost.M1 = false;
	const sPost12 = makeRig();
	sPost12.strips[3].mixPrePost.M1 = false;
	sPost12.strips[3].fader = -12;
	const sPostInf = makeRig();
	sPostInf.strips[3].mixPrePost.M1 = false;
	sPostInf.strips[3].fader = -60;
	sPostInf.strips[3].sends.M1 = 10; // guards against 10 + (-60) = -50 > -58 leak!

	const mPost0 = A.computeAcousticsV2({ strips: sPost0.strips, busMasters: sPost0.busMasters, ringDrillActive: true });
	const mPost12 = A.computeAcousticsV2({ strips: sPost12.strips, busMasters: sPost12.busMasters, ringDrillActive: true });
	const mPostInf = A.computeAcousticsV2({ strips: sPostInf.strips, busMasters: sPostInf.busMasters, ringDrillActive: true });

	assert.ok(mPost12.loopGain < mPost0.loopGain, "POST fader -12 must reduce loopGain");
	assert.ok(mPost12.gbfDb > mPost0.gbfDb, "POST fader -12 must raise gbfDb");
	assert.ok(mPost12.wedgeSpl < mPost0.wedgeSpl - 8, `POST fader -12 must drop wedgeSpl significantly (${mPost0.wedgeSpl} -> ${mPost12.wedgeSpl})`);
	assert.equal(mPostInf.ringAlert, false, "POST fader=-60 must clear feedback ring even with send=+10");
	assert.equal(mPostInf.wedgeSpl, 55, "POST fader=-60 must drop wedgeSpl to noise floor 55");
	assert.equal(mPostInf.feedbackMatrix.entries.filter((e) => e.bus === "M1" && e.stripId === 3).length, 0);

	// mixAssigns.M1 = false skips wedge loop and drops wedgeSpl to 55
	const sUn = makeRig();
	sUn.strips[3].mixAssigns.M1 = false;
	const mUn = A.computeAcousticsV2({ strips: sUn.strips, busMasters: sUn.busMasters, ringDrillActive: true });
	assert.equal(mUn.ringAlert, false);
	assert.equal(mUn.wedgeSpl, 55);

	// Qu-24 Mute kills PRE wedge feedback and drops wedgeSpl to 55
	const sMut = makeRig();
	sMut.strips[3].mute = true;
	const mMut = A.computeAcousticsV2({ strips: sMut.strips, busMasters: sMut.busMasters, ringDrillActive: true });
	assert.equal(mMut.ringAlert, false);
	assert.equal(mMut.wedgeSpl, 55);

	// MTX1 speaker honors default POST, -60 no leak, explicit PRE override, and mixAssigns
	const customScene = A.createDefaultAcousticScene("club", sPre0.strips);
	customScene.speakers.push({
		id: "MTX1-Fill",
		speakerId: "wedge_coax12",
		pos: { x: 0, y: 0.4, z: -2.5 },
		aim: { az: 0, el: 35 },
		bus: "MTX1",
		powerW: 120
	});
	const sMtx = makeSilentSnapshot(ctx);
	sMtx.busMasters.LR.mute = true;
	sMtx.busMasters.M1.mute = true;
	sMtx.busMasters.MTX1.mute = false;
	sMtx.busMasters.MTX1.fader = 0;
	sMtx.strips[3].mute = false;
	sMtx.strips[3].fader = -60;
	sMtx.strips[3].sends.MTX1 = 10;
	sMtx.strips[3].mixAssigns.MTX1 = true;
	delete sMtx.strips[3].mixPrePost.MTX1;
	const fbMtxPostInf = A.computeFeedbackMatrix(customScene, sMtx.strips, sMtx.busMasters, false);
	assert.equal(fbMtxPostInf.entries.filter((e) => e.bus === "MTX1").length, 0, "MTX1 default POST with fader=-60 must not leak");

	sMtx.strips[3].mixPrePost.MTX1 = true;
	const fbMtxPreInf = A.computeFeedbackMatrix(customScene, sMtx.strips, sMtx.busMasters, false);
	const mtxEntry = fbMtxPreInf.entries.find((e) => e.bus === "MTX1" && e.stripId === 3);
	assert.ok(mtxEntry, "MTX1 explicit PRE must feed feedback matrix even at fader=-60");
	assert.equal(mtxEntry.isPre, true);

	sMtx.strips[3].mixAssigns.MTX1 = false;
	const fbMtxUn = A.computeFeedbackMatrix(customScene, sMtx.strips, sMtx.busMasters, false);
	assert.equal(fbMtxUn.entries.filter((e) => e.bus === "MTX1").length, 0, "MTX1 unassigned must be excluded");

	// SF.patch inactive input / output
	ctx.SF.patch = makeFakePatch([3], []);
	const mPatchIn = A.computeAcousticsV2({ strips: sPre0.strips, busMasters: sPre0.busMasters, ringDrillActive: true });
	assert.equal(mPatchIn.ringAlert, false);
	assert.equal(mPatchIn.wedgeSpl, 55);

	ctx.SF.patch = makeFakePatch([], ["M1"]);
	const mPatchOut = A.computeAcousticsV2({ strips: sPre0.strips, busMasters: sPre0.busMasters, ringDrillActive: true });
	assert.equal(mPatchOut.ringAlert, false);
	assert.equal(mPatchOut.wedgeSpl, 55);
});

// ---------------------------------------------------------------------------
// 6. Protocol NRPN Round-Trip & Reducer (01_quProtocol.js + 02_mixerState.js)
// ---------------------------------------------------------------------------

test("01_quProtocol encode/decode round-trip for mix_pre_post & mix_assign across all SEND_BUS_KEYS", () => {
	const ctx = loadStack();
	const keys = Array.from(ctx.SEND_BUS_KEYS);
	assert.equal(keys.length, 15);
	const plain = (v) => JSON.parse(JSON.stringify(v));
	const decode = (bytes) => {
		const parser = new ctx.QuMidiStreamParser("classic", null);
		const evs = parser.feed(bytes);
		return evs.length > 0 ? plain(evs[0].event || evs[0]) : null;
	};

	for (const bus of keys) {
		for (const pre of [true, false]) {
			const ev = { control: "mix_pre_post", ch: 3, bus, pre };
			const bytes = ctx.encodeQuControl(ev, 0, "classic");
			assert.ok(bytes.length > 0, `mix_pre_post ${bus} pre=${pre} produced empty bytes`);
			assert.deepEqual(decode(bytes), ev, `mix_pre_post round-trip mismatch for ${bus}`);
			const desc = ctx.describeQuEvent(ev);
			assert.ok(desc.summary.includes(pre ? "PRE" : "POST"));
		}
		for (const value of [true, false]) {
			const ev = { control: "mix_assign", ch: 3, bus, value };
			const bytes = ctx.encodeQuControl(ev, 0, "classic");
			assert.ok(bytes.length > 0, `mix_assign ${bus} value=${value} produced empty bytes`);
			assert.deepEqual(decode(bytes), ev, `mix_assign round-trip mismatch for ${bus}`);
			const desc = ctx.describeQuEvent(ev);
			assert.ok(desc.summary.includes(value ? "ON" : "OFF"));
		}
	}

	// LR mix_assign also round-trips cleanly
	const lrBytes = ctx.encodeQuControl({ control: "mix_assign", ch: 2, bus: "LR", value: false }, 0, "classic");
	assert.ok(lrBytes.length > 0);
	assert.deepEqual(decode(lrBytes), { control: "mix_assign", ch: 2, bus: "LR", value: false });

	// Reducer applies mix_pre_post and mix_assign without clobbering siblings
	let snap = ctx.createDefaultMixerSnapshot();
	snap = ctx.applyControlEventToSnapshot(snap, { control: "mix_pre_post", ch: 3, bus: "M1", pre: false });
	snap = ctx.applyControlEventToSnapshot(snap, { control: "mix_assign", ch: 3, bus: "M1", value: false });
	assert.equal(snap.strips[3].mixPrePost.M1, false);
	assert.equal(snap.strips[3].mixPrePost.M2, true);
	assert.equal(snap.strips[3].mixAssigns.M1, false);
	assert.equal(snap.strips[3].mixAssigns.M2, true);
});

// ---------------------------------------------------------------------------
// 7. SuperStrip UI Controls (09_SuperStrip.js)
// ---------------------------------------------------------------------------

test("09_SuperStrip exposes per-send ON assign, PRE/POST, level slider, and expandable All 15 Buses panel", () => {
	const env = makeReactSuperStripEnv();
	const dispatched = [];
	const plain = (v) => JSON.parse(JSON.stringify(v));
	const snap = env.ctx.createDefaultMixerSnapshot();
	const strip = snap.strips[3];
	strip.name = "Lead Vox";
	strip.fader = -60;
	strip.sends.M1 = -6;

	const onControl = (ev) => dispatched.push(plain(ev));
	let tree = env.render({ strip, liveGrDb: 0, liveInputDb: -18, onControl, ctx: { stripSources: {}, acousticScene: { mics: [] } } });

	// Quick 3 buses present by default
	const m1Assign = findByTestId(tree, "send-assign-M1-3");
	const m1PrePost = findByTestId(tree, "send-prepost-M1-3");
	const m1Level = findByTestId(tree, "send-level-M1-3");
	const fx1PrePost = findByTestId(tree, "send-prepost-FX1-3");
	const expandBtn = findByTestId(tree, "send-expand-all-3");

	assert.ok(m1Assign && m1PrePost && m1Level && fx1PrePost && expandBtn, "Expected Quick Bus Sends controls");
	assert.equal(m1Assign.props.children, "ON");
	assert.equal(m1PrePost.props.children, "PRE");
	assert.equal(fx1PrePost.props.children, "POST");

	// Click assign -> mix_assign value:false
	m1Assign.props.onClick();
	assert.deepEqual(dispatched.pop(), { control: "mix_assign", ch: 3, bus: "M1", value: false });

	// Click PRE/POST -> mix_pre_post pre:false on M1, pre:true on FX1
	m1PrePost.props.onClick();
	assert.deepEqual(dispatched.pop(), { control: "mix_pre_post", ch: 3, bus: "M1", pre: false });
	fx1PrePost.props.onClick();
	assert.deepEqual(dispatched.pop(), { control: "mix_pre_post", ch: 3, bus: "FX1", pre: true });

	// Move slider -> send
	m1Level.props.onChange({ target: { value: "2.5" } });
	assert.deepEqual(dispatched.pop(), { control: "send", ch: 3, bus: "M1", db: 2.5 });

	// Expand All 15 buses -> MTX1 visible and defaults POST & OFF
	assert.equal(findByTestId(tree, "send-prepost-MTX1-3"), null);
	expandBtn.props.onClick();
	tree = env.render({ strip, liveGrDb: 0, liveInputDb: -18, onControl, ctx: { stripSources: {}, acousticScene: { mics: [] } } });
	const mtxAssign = findByTestId(tree, "send-assign-MTX1-3");
	const mtxPrePost = findByTestId(tree, "send-prepost-MTX1-3");
	assert.ok(mtxAssign && mtxPrePost, "MTX1 controls should appear in expanded All Bus Sends view");
	assert.equal(mtxAssign.props.children, "OFF");
	assert.equal(mtxPrePost.props.children, "POST");
	mtxAssign.props.onClick();
	assert.deepEqual(dispatched.pop(), { control: "mix_assign", ch: 3, bus: "MTX1", value: true });
	mtxPrePost.props.onClick();
	assert.deepEqual(dispatched.pop(), { control: "mix_pre_post", ch: 3, bus: "MTX1", pre: true });
});

// ---------------------------------------------------------------------------
// 8. Scorecard Pre/Post Awareness (31_scorecard.js)
// ---------------------------------------------------------------------------

test("31_scorecard grades PRE-fader-only live vocal strip as active and credits mix_assign/mix_pre_post mitigation", () => {
	const ctx = loadStack();
	const snapPre = makeSilentSnapshot(ctx);
	snapPre.strips[3].name = "Lead Vox";
	snapPre.strips[3].cat = "vox";
	snapPre.strips[3].mute = false;
	snapPre.strips[3].fader = -60;
	snapPre.strips[3].hpf = false; // missing HPF!
	snapPre.strips[3].sends.M1 = 0;
	snapPre.strips[3].mixAssigns.M1 = true;
	snapPre.strips[3].mixPrePost.M1 = true;

	const baseRun = (snap, events) => ({
		id: "prepost-run",
		startedAt: 0,
		endedAt: 5000,
		samples: {
			cols: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
			rows: [
				[0, -18, -18, -20, -2, 92, 0.9, 0],
				[1000, -18, -18, -20, 4, 92, 0.9, 0]
			],
			grRows: []
		},
		events: events || [],
		snapshot: snap
	});

	const scPre = ctx.SF.score.gradeRun(baseRun(snapPre));
	assert.ok(scPre.categories.eqHygiene.score < 100, "Vocal strip live on PRE M1 without HPF must be flagged");

	const snapPost = JSON.parse(JSON.stringify(snapPre));
	snapPost.strips[3].mixPrePost.M1 = false;
	const scPost = ctx.SF.score.gradeRun(baseRun(snapPost));
	assert.equal(scPost.categories.eqHygiene.score, 100, "POST M1 with fader=-60 is silent and must not be flagged");

	const scMitigated = ctx.SF.score.gradeRun(baseRun(snapPre, [
		{ t: 0, kind: "incident", data: { kind: "feedback", severity: "critical", gbfDb: -2, detail: "Ring" } },
		{ t: 400, kind: "control", data: { event: { control: "mix_assign", ch: 3, bus: "M1", value: false } } }
	]));
	assert.ok(scMitigated.categories.reactions && scMitigated.categories.reactions.score >= 80, `mix_assign OFF should credit feedback reaction, got ${scMitigated.categories.reactions && scMitigated.categories.reactions.score}`);
});
