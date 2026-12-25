// tests/js/test_ambience_audio.js
// Unit tests for Wave 7 light background venue ambience DSP (05_webAudioEngine.js).
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks } = require("./harness");

const STACK_CHUNKS = [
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
	"05_webAudioEngine.js"
];

const EXPECTED_PROFILES = ["hvac_empty", "doors_murmur", "show_quiet", "show_lively"];

function loadStack(extraGlobals) {
	return loadChunks(STACK_CHUNKS, { require_client: () => ({}), ...(extraGlobals || {}) });
}

function makeSilentSnapshot(ctx) {
	const snap = ctx.createDefaultMixerSnapshot();
	snap.busMasters.LR.mute = true;
	snap.busMasters.LR.fader = -60;
	snap.busMasters.M1.mute = true;
	snap.busMasters.M1.fader = -60;
	snap.busMasters.MTX1.mute = true;
	snap.busMasters.MTX1.fader = -60;
	for (let i = 0; i < snap.strips.length; i++) {
		snap.strips[i].mute = true;
		snap.strips[i].fader = -60;
		snap.strips[i].hpf = false;
		snap.strips[i].peqEnabled = false;
		snap.strips[i].gateEnabled = false;
		snap.strips[i].compEnabled = false;
		snap.strips[i].delayEnabled = false;
	}
	return snap;
}

function bandEnergyDb(dsp, mono, sr, loHz, hiHz) {
	const fftSize = 8192;
	const n = Math.min(mono.length, fftSize);
	const re = new Float64Array(fftSize);
	const im = new Float64Array(fftSize);
	let totalPower = 0;
	const numFrames = Math.max(1, Math.floor(mono.length / fftSize));
	for (let f = 0; f < numFrames; f++) {
		re.fill(0);
		im.fill(0);
		const offset = f * fftSize;
		for (let i = 0; i < n && offset + i < mono.length; i++) {
			const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
			re[i] = mono[offset + i] * w;
		}
		dsp.fftRadix2(re, im, false);
		const binHz = sr / fftSize;
		const kLo = Math.max(1, Math.floor(loHz / binHz));
		const kHi = Math.min(fftSize / 2 - 1, Math.ceil(hiHz / binHz));
		for (let k = kLo; k <= kHi; k++) {
			totalPower += re[k] * re[k] + im[k] * im[k];
		}
	}
	const avgPower = totalPower / Math.max(1, numFrames);
	return 10 * Math.log10(Math.max(1e-18, avgPower));
}

function maxInternalStep(buf) {
	let maxStep = 0;
	let sumSq = 0;
	for (let i = 1; i < buf.length; i++) {
		const d = Math.abs(buf[i] - buf[i - 1]);
		if (d > maxStep) maxStep = d;
		sumSq += d * d;
	}
	return {
		maxStep,
		rmsStep: Math.sqrt(sumSq / Math.max(1, buf.length - 1))
	};
}

function makeMockAudioContext(sampleRate = 48000) {
	const nodes = [];
	const bufferSources = [];
	const gains = [];
	const biquads = [];
	const events = [];

	function makeParam(val, owner, name) {
		const calls = [];
		return {
			value: val,
			calls,
			setTargetAtTime(v, startTime, tc) {
				this.value = v;
				calls.push({ op: "setTargetAtTime", v, startTime, tc });
				events.push({ kind: owner.kind, name, op: "setTargetAtTime", v, startTime, tc });
			},
			setValueAtTime(v, t) {
				this.value = v;
				calls.push({ op: "setValueAtTime", v, t });
			},
			linearRampToValueAtTime(v, t) {
				this.value = v;
				calls.push({ op: "linearRampToValueAtTime", v, t });
			},
			cancelScheduledValues() {}
		};
	}

	function makeNode(kind) {
		const node = {
			kind,
			connections: [],
			disconnected: false,
			started: false,
			stopped: false,
			loop: false,
			buffer: null,
			type: "peaking",
			fftSize: 512,
			connect(dst) {
				this.connections.push(dst);
				return dst;
			},
			disconnect() {
				this.disconnected = true;
			},
			start() {
				this.started = true;
			},
			stop() {
				this.stopped = true;
			}
		};
		node.gain = makeParam(1, node, "gain");
		node.pan = makeParam(0, node, "pan");
		node.delayTime = makeParam(0, node, "delayTime");
		node.frequency = makeParam(1000, node, "frequency");
		node.Q = makeParam(1, node, "Q");
		node.threshold = makeParam(-24, node, "threshold");
		node.ratio = makeParam(1, node, "ratio");
		node.knee = makeParam(0, node, "knee");
		node.attack = makeParam(0.01, node, "attack");
		node.release = makeParam(0.2, node, "release");
		node.playbackRate = makeParam(1, node, "playbackRate");
		nodes.push(node);
		if (kind === "bufferSource") bufferSources.push(node);
		if (kind === "gain") gains.push(node);
		if (kind === "biquad") biquads.push(node);
		return node;
	}

	const ctx = {
		sampleRate,
		currentTime: 1.25,
		state: "running",
		destination: makeNode("destination"),
		_nodes: nodes,
		_bufferSources: bufferSources,
		_gains: gains,
		_biquads: biquads,
		_events: events,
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
	return function MockAudioContext() { return ctx; };
}

function makeMockOfflineAudioContext(rec) {
	rec.bufferSources = [];
	rec.biquads = [];
	rec.gains = [];
	rec.nodes = [];
	return function MockOfflineAudioContext(ch, len, sr) {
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
			const n = {
				kind,
				connections: [],
				loop: false,
				buffer: null,
				type: "peaking",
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
				connect(dst) { this.connections.push(dst); return dst; },
				disconnect() {},
				start() {}
			};
			rec.nodes.push(n);
			if (kind === "bufferSource") rec.bufferSources.push(n);
			if (kind === "biquad") rec.biquads.push(n);
			if (kind === "gain") rec.gains.push(n);
			return n;
		}
		return {
			sampleRate: sr,
			length: len,
			destination: makeNode("destination"),
			createGain: () => makeNode("gain"),
			createBiquadFilter: () => makeNode("biquad"),
			createDynamicsCompressor: () => makeNode("comp"),
			createDelay: () => makeNode("delay"),
			createStereoPanner: () => makeNode("panner"),
			createConvolver: () => makeNode("convolver"),
			createBufferSource: () => makeNode("bufferSource"),
			createBuffer: (c, l, r) => {
				const data = Array.from({ length: c }, () => new Float32Array(l));
				return {
					numberOfChannels: c,
					length: l,
					sampleRate: r,
					duration: l / r,
					getChannelData: (idx) => data[idx]
				};
			},
			async startRendering() {
				const data = Array.from({ length: ch }, () => new Float32Array(len));
				return {
					numberOfChannels: ch,
					length: len,
					sampleRate: sr,
					getChannelData: (idx) => data[idx]
				};
			}
		};
	};
}

test("SF.engineHelpers preserves legacy exports and exposes all 4 AMBIENCE_PROFILES", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	assert.ok(H, "SF.engineHelpers must exist");
	for (const fnName of ["isSendPre", "isSendAssigned", "computeStripGainLin", "computeSendGainLin", "synthesizeAmbienceStereo"]) {
		assert.equal(typeof H[fnName], "function", `SF.engineHelpers.${fnName} must be a function`);
	}
	assert.ok(H.AMBIENCE_PROFILES && typeof H.AMBIENCE_PROFILES === "object");
	for (const id of EXPECTED_PROFILES) {
		assert.ok(H.AMBIENCE_PROFILES[id], `Missing ambience profile ${id}`);
		assert.equal(H.AMBIENCE_PROFILES[id].id, id);
	}
});

test("synthesizeAmbienceStereo: all 4 profiles are deterministic, finite, non-clipping, < -18 dBFS at default -34 dB, and seamlessly loopable", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	const D = ctx.SF.dsp;
	const sr = 24000;
	const dur = 4.0;
	const expectedLen = Math.round(sr * dur);
	const defaultGainLin = D.dbToLinear(-34);
	const maxGainLin = D.dbToLinear(-18);
	const rmsByProfile = {};

	for (const profile of EXPECTED_PROFILES) {
		const a = H.synthesizeAmbienceStereo(sr, dur, profile, 12345);
		const b = H.synthesizeAmbienceStereo(sr, dur, profile, 12345);
		const c = H.synthesizeAmbienceStereo(sr, dur, profile, 99999);

		assert.equal(a.profile, profile);
		assert.equal(a.sampleRate, sr);
		assert.equal(a.left.length, expectedLen);
		assert.equal(a.right.length, expectedLen);
		assert.ok(ArrayBuffer.isView(a.left) && a.left.constructor.name === "Float32Array");
		assert.ok(ArrayBuffer.isView(a.right) && a.right.constructor.name === "Float32Array");

		// Determinism check
		assert.deepEqual(a.left, b.left, `${profile} left must be deterministic for same seed`);
		assert.deepEqual(a.right, b.right, `${profile} right must be deterministic for same seed`);
		assert.notDeepEqual(a.left, c.left, `${profile} must vary across different seeds`);

		// Finite & non-clipping check
		let peak = 0;
		for (let i = 0; i < expectedLen; i++) {
			const l = a.left[i];
			const r = a.right[i];
			assert.ok(Number.isFinite(l) && Number.isFinite(r), `${profile} contains non-finite sample at ${i}`);
			const al = Math.abs(l);
			const ar = Math.abs(r);
			if (al > peak) peak = al;
			if (ar > peak) peak = ar;
		}
		assert.ok(peak > 0.01 && peak <= 0.72, `${profile} raw peak (${peak}) should be audible and non-clipping`);

		const peakAtDefaultDb = D.linearToDb(peak * defaultGainLin);
		const peakAtMaxDb = D.linearToDb(peak * maxGainLin);
		assert.ok(peakAtDefaultDb < -18, `${profile} peak at -34 dB (${peakAtDefaultDb.toFixed(2)} dBFS) must be < -18 dBFS`);
		assert.ok(peakAtMaxDb < -18, `${profile} peak at max -18 dB (${peakAtMaxDb.toFixed(2)} dBFS) must be < -18 dBFS`);

		rmsByProfile[profile] = D.rmsDb(a.left, a.right);

		// Seamless boundary continuity (equal-power loop wrap has zero click)
		for (const [chName, buf] of [["L", a.left], ["R", a.right]]) {
			const wrapStep = Math.abs(buf[0] - buf[buf.length - 1]);
			const stats = maxInternalStep(buf);
			assert.ok(
				wrapStep <= stats.maxStep,
				`${profile}:${chName} wrap step ${wrapStep.toFixed(5)} exceeded max internal step ${stats.maxStep.toFixed(5)}`
			);
			assert.ok(
				wrapStep <= stats.rmsStep * 6.0,
				`${profile}:${chName} wrap step ${wrapStep.toFixed(5)} too large relative to rmsStep ${stats.rmsStep.toFixed(5)}`
			);
		}
	}

	assert.ok(rmsByProfile.hvac_empty < rmsByProfile.doors_murmur, "HVAC floor should sit quieter than doors murmur");
	assert.ok(rmsByProfile.show_quiet < rmsByProfile.doors_murmur, "show_quiet should sit quieter than doors murmur");
	assert.ok(rmsByProfile.show_quiet < rmsByProfile.show_lively, "show_quiet should sit quieter than show_lively");

	// Unknown profile falls back gracefully to show_quiet
	const fallback = H.synthesizeAmbienceStereo(sr, 0.5, "unknown_profile_xyz", 77);
	assert.equal(fallback.profile, "show_quiet");
	assert.equal(fallback.left.length, Math.round(sr * 0.5));
});

test("doors_murmur has diffuse stereo decorrelation, >3.5 kHz roll-off, and gentle amplitude breathing; hvac_empty is low-weighted", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	const D = ctx.SF.dsp;
	const sr = 48000;

	const murmur = H.synthesizeAmbienceStereo(sr, 4.0, "doors_murmur", 4242);
	const corr = D.phaseCorrelation(murmur.left, murmur.right);
	assert.ok(Math.abs(corr) < 0.5, `doors_murmur should be stereo-decorrelated (got corr=${corr.toFixed(3)})`);
	assert.notDeepEqual(murmur.left, murmur.right, "doors_murmur L and R must differ");

	const midBandDb = bandEnergyDb(D, murmur.left, sr, 250, 1500);
	const highBandDb = bandEnergyDb(D, murmur.left, sr, 3600, 12000);
	const rolloffDb = midBandDb - highBandDb;
	assert.ok(rolloffDb > 18, `doors_murmur should roll off strongly above 3.5 kHz (mid=${midBandDb.toFixed(1)}, hi=${highBandDb.toFixed(1)}, diff=${rolloffDb.toFixed(1)} dB)`);

	// Verify gentle amplitude breathing over 250 ms frames
	const frameLen = Math.round(sr * 0.25);
	const frameRms = [];
	for (let pos = 0; pos + frameLen <= murmur.left.length; pos += frameLen) {
		frameRms.push(D.rmsDb(murmur.left.subarray(pos, pos + frameLen)));
	}
	const spanDb = Math.max(...frameRms) - Math.min(...frameRms);
	assert.ok(spanDb >= 0.6 && spanDb <= 12.0, `doors_murmur breathing span should be gentle (got ${spanDb.toFixed(2)} dB)`);

	// Verify hvac_empty emphasizes low rumble/duct energy over bright hiss
	const hvac = H.synthesizeAmbienceStereo(sr, 4.0, "hvac_empty", 4101);
	const hvacLowDb = bandEnergyDb(D, hvac.left, sr, 35, 200);
	const hvacHiDb = bandEnergyDb(D, hvac.left, sr, 2500, 12000);
	assert.ok(hvacLowDb - hvacHiDb > 15, `hvac_empty should be low-frequency weighted (low=${hvacLowDb.toFixed(1)}, hi=${hvacHiDb.toFixed(1)})`);
});

test("setAmbience / getAmbience defaults, clamping, SF.bus events, and dispose() unsubscribe", () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;
	const eng = new ctx.WebAudioMixerEngine();

	const initial = eng.getAmbience();
	assert.deepEqual({ ...initial }, {
		enabled: false,
		profile: "show_quiet",
		levelDb: -34,
		effectiveGainLin: 0
	});

	const changedEvents = [];
	const unsub = ctx.SF.bus.on("ambience:changed", (payload) => changedEvents.push(payload));

	const r1 = eng.setAmbience({ enabled: true, profile: "doors_murmur", levelDb: -30 });
	assert.equal(r1.enabled, true);
	assert.equal(r1.profile, "doors_murmur");
	assert.equal(r1.levelDb, -30);
	assert.ok(Math.abs(r1.effectiveGainLin - D.dbToLinear(-30)) < 1e-6);
	assert.deepEqual({ ...eng.getAmbience() }, { ...r1 });
	assert.equal(changedEvents.length, 1);
	assert.deepEqual({ ...changedEvents[0] }, { ...r1 });

	// Clamping limits (-60..-18) and invalid inputs ignored
	const rLo = eng.setAmbience({ levelDb: -120, profile: "not_a_real_profile" });
	assert.equal(rLo.levelDb, -60);
	assert.equal(rLo.profile, "doors_murmur");

	const rHi = eng.setAmbience({ levelDb: 6 });
	assert.equal(rHi.levelDb, -18);
	assert.ok(Math.abs(rHi.effectiveGainLin - D.dbToLinear(-18)) < 1e-6);

	const rNaN = eng.setAmbience({ levelDb: NaN });
	assert.equal(rNaN.levelDb, -18);

	// show:ambience bus event updates engine state and emits ambience:changed
	ctx.SF.bus.emit("show:ambience", { enabled: true, profile: "show_lively", levelDb: -32 });
	const fromShow = eng.getAmbience();
	assert.equal(fromShow.enabled, true);
	assert.equal(fromShow.profile, "show_lively");
	assert.equal(fromShow.levelDb, -32);
	assert.equal(changedEvents[changedEvents.length - 1].profile, "show_lively");

	// Turning off sets effectiveGainLin = 0
	const rOff = eng.setAmbience({ enabled: false });
	assert.equal(rOff.enabled, false);
	assert.equal(rOff.effectiveGainLin, 0);

	// Dispose unsubscribes from show:ambience
	const countBeforeDispose = changedEvents.length;
	eng.dispose();
	ctx.SF.bus.emit("show:ambience", { enabled: true, profile: "hvac_empty", levelDb: -28 });
	assert.equal(eng.getAmbience().enabled, false, "Disposed engine must ignore show:ambience");
	assert.equal(changedEvents.length, countBeforeDispose, "Disposed engine must not emit ambience:changed");
	unsub();
});

test("WebAudioMixerEngine real-time graph wires ambience into roomInBus (bypassing strip analysers/gates) with 0.06s smoothing and clean dispose", () => {
	const MockAC = makeMockAudioContext(48000);
	const ctx = loadStack({ AudioContext: MockAC });
	const D = ctx.SF.dsp;
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeSilentSnapshot(ctx);

	eng.initGraph(snap, 2500);
	assert.ok(eng._ambienceFilter && eng._ambienceGain && eng.roomInBus);
	assert.ok(eng._ambienceFilter.connections.includes(eng._ambienceGain));
	assert.ok(eng._ambienceGain.connections.includes(eng.roomInBus));

	// Verify ambience path never enters any per-strip analyser, gateGain, or sourceInput
	const stripAnalysers = new Set(eng.chains.map((c) => c.stripAnalyser));
	const stripGates = new Set(eng.chains.map((c) => c.gateGain));
	const stripInputs = new Set(eng.chains.map((c) => c.sourceInput));
	for (const dst of eng._ambienceFilter.connections.concat(eng._ambienceGain.connections)) {
		assert.ok(!stripAnalysers.has(dst), "Ambience must not enter stripAnalyser");
		assert.ok(!stripGates.has(dst), "Ambience must not enter strip gate");
		assert.ok(!stripInputs.has(dst), "Ambience must not enter strip sourceInput");
	}

	// Default fresh boot keeps ambience disabled (no BufferSource started yet)
	assert.equal(eng._ambienceSource, null);

	// Enable audio playback + ambience -> starts looping BufferSource and ramps gain with tc=0.06
	eng.toggle(snap, 2500, 0);
	const st1 = eng.setAmbience({ enabled: true, profile: "doors_murmur", levelDb: -34 });
	const src1 = eng._ambienceSource;
	assert.ok(src1, "Expected ambience BufferSource to start");
	assert.equal(src1.loop, true);
	assert.equal(src1.started, true);
	assert.ok(src1.connections.includes(eng._ambienceFilter));

	const lastGainCall = eng._ambienceGain.gain.calls[eng._ambienceGain.gain.calls.length - 1];
	assert.equal(lastGainCall.op, "setTargetAtTime");
	assert.equal(lastGainCall.tc, 0.06);
	assert.ok(Math.abs(lastGainCall.v - st1.effectiveGainLin) < 1e-6);
	assert.ok(eng._ambienceFilter.frequency.value <= 3400, "doors_murmur filter cutoff must stay <= 3.4 kHz");

	// Switching scene updates room-aware filter without letting doors_murmur exceed 3.4 kHz
	eng.setScene({ room: { l: 40, w: 30, h: 12, openAir: true }, mics: [], speakers: [], listeners: {} });
	assert.ok(eng._ambienceFilter.frequency.value <= 3400, "doors_murmur outdoor cutoff must stay <= 3.4 kHz");

	// Switching profile stops and disconnects previous BufferSource and creates a new looping one
	eng.setAmbience({ profile: "show_lively", levelDb: -28 });
	const src2 = eng._ambienceSource;
	assert.notEqual(src2, src1);
	assert.equal(src1.stopped, true);
	assert.equal(src1.disconnected, true);
	assert.equal(src2.loop, true);
	assert.equal(src2.started, true);
	assert.ok(Math.abs(eng._ambienceGain.gain.value - D.dbToLinear(-28)) < 1e-6);

	// Disabling ramps gain smoothly to 0 with tc=0.06
	eng.setAmbience({ enabled: false });
	const offCall = eng._ambienceGain.gain.calls[eng._ambienceGain.gain.calls.length - 1];
	assert.equal(offCall.op, "setTargetAtTime");
	assert.equal(offCall.v, 0);
	assert.equal(offCall.tc, 0.06);

	// Dispose stops and disconnects ambience source cleanly
	eng.dispose();
	assert.equal(src2.stopped, true);
	assert.equal(src2.disconnected, true);
	assert.equal(eng._ambienceSource, null);
	assert.equal(eng._ambienceGain, null);
	assert.equal(eng._ambienceFilter, null);
});

test("renderOffline (pure JS): default-off parity even when live ambience is enabled; opt-in mixes light ambience into roomIn", async () => {
	const ctx = loadStack();
	const D = ctx.SF.dsp;
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeSilentSnapshot(ctx);
	snap.busMasters.LR.mute = false;
	snap.busMasters.LR.fader = 0;

	const baseOpts = {
		forceJs: true,
		durationSec: 0.4,
		sampleRate: 24000,
		seed: 1337,
		snapshot: snap,
		roomSimEnabled: true
	};

	const resOff1 = await eng.renderOffline(baseOpts);
	// Enable live engine ambience; renderOffline MUST still keep ambience OFF unless opts.ambienceEnabled === true
	eng.setAmbience({ enabled: true, profile: "show_lively", levelDb: -18 });
	const resOff2 = await eng.renderOffline(baseOpts);
	const resOffExplicit = await eng.renderOffline({ ...baseOpts, ambienceEnabled: false });

	assert.equal(resOff1.meta.ambienceEnabled, false);
	assert.equal(resOff2.meta.ambienceEnabled, false);
	assert.equal(resOffExplicit.meta.ambienceEnabled, false);
	assert.deepEqual(resOff1.left, resOff2.left, "Default renderOffline must ignore live engine ambience state");
	assert.deepEqual(resOff1.right, resOff2.right);
	assert.deepEqual(resOff1.left, resOffExplicit.left);
	assert.ok(resOff1.peakDb < -100, "Silent snapshot with ambience off must stay silent");

	// Opt-in at default level (-34 dB)
	const resAmbDef = await eng.renderOffline({
		...baseOpts,
		ambienceEnabled: true,
		ambienceProfile: "doors_murmur"
	});
	const resAmbDef2 = await eng.renderOffline({
		...baseOpts,
		ambienceEnabled: true,
		ambienceProfile: "doors_murmur"
	});
	assert.equal(resAmbDef.meta.ambienceEnabled, true);
	assert.equal(resAmbDef.meta.ambienceProfile, "doors_murmur");
	assert.equal(resAmbDef.meta.ambienceLevelDb, -34);
	assert.deepEqual(resAmbDef.left, resAmbDef2.left, "renderOffline with ambienceEnabled must be deterministic");
	assert.ok(resAmbDef.peakDb > -80 && resAmbDef.peakDb < -18, `Ambience bounce peak (${resAmbDef.peakDb} dBFS) must be audible light background < -18 dBFS`);

	// Level scaling works
	const resAmbQuiet = await eng.renderOffline({
		...baseOpts,
		ambienceEnabled: true,
		ambienceProfile: "doors_murmur",
		ambienceLevelDb: -50
	});
	const resAmbLouder = await eng.renderOffline({
		...baseOpts,
		ambienceEnabled: true,
		ambienceProfile: "doors_murmur",
		ambienceLevelDb: -18
	});
	assert.ok(resAmbQuiet.rmsDb < resAmbDef.rmsDb && resAmbDef.rmsDb < resAmbLouder.rmsDb);

	// Passes through room IR convolver (wet room differs from dry roomSimEnabled: false)
	const resAmbDry = await eng.renderOffline({
		...baseOpts,
		roomSimEnabled: false,
		ambienceEnabled: true,
		ambienceProfile: "doors_murmur"
	});
	assert.notDeepEqual(resAmbDef.left, resAmbDry.left, "Ambience must pass through the room IR convolver");

	// All 4 profiles produce distinct offline renders
	const sigs = [];
	for (const p of EXPECTED_PROFILES) {
		const r = await eng.renderOffline({
			...baseOpts,
			roomSimEnabled: false,
			ambienceEnabled: true,
			ambienceProfile: p
		});
		assert.ok(r.peakDb < -18, `${p} offline peak (${r.peakDb}) must be < -18 dBFS`);
		assert.ok(D.phaseCorrelation(r.left, r.right) < 0.99);
		sigs.push(r.left[1000].toFixed(7) + ":" + r.rmsDb.toFixed(2));
	}
	assert.equal(new Set(sigs).size, EXPECTED_PROFILES.length, "All 4 profiles must render distinct audio");
});

test("renderOffline (mock OfflineAudioContext): default-off adds no ambience source; opt-in wires looping source -> filter -> gain -> roomIn", async () => {
	const recOff = {};
	const ctxOff = loadStack({ OfflineAudioContext: makeMockOfflineAudioContext(recOff) });
	const engOff = new ctxOff.WebAudioMixerEngine();
	const snapOff = makeSilentSnapshot(ctxOff);
	const rOff = await engOff.renderOffline({ durationSec: 0.2, sampleRate: 24000, snapshot: snapOff, roomSimEnabled: false });
	assert.equal(rOff.meta.backend, "offline_audio_context");
	assert.equal(rOff.meta.ambienceEnabled, false);
	assert.equal(recOff.bufferSources.length, 0, "Default-off native offline render must not create ambience BufferSource");

	const recOn = {};
	const ctxOn = loadStack({ OfflineAudioContext: makeMockOfflineAudioContext(recOn) });
	const engOn = new ctxOn.WebAudioMixerEngine();
	const snapOn = makeSilentSnapshot(ctxOn);
	const rOn = await engOn.renderOffline({
		durationSec: 0.2,
		sampleRate: 24000,
		snapshot: snapOn,
		roomSimEnabled: false,
		ambienceEnabled: true,
		ambienceProfile: "doors_murmur",
		ambienceLevelDb: -32
	});
	assert.equal(rOn.meta.backend, "offline_audio_context");
	assert.equal(rOn.meta.ambienceEnabled, true);
	assert.equal(rOn.meta.ambienceProfile, "doors_murmur");
	assert.equal(rOn.meta.ambienceLevelDb, -32);
	assert.equal(recOn.bufferSources.length, 1);
	const ambSrc = recOn.bufferSources[0];
	assert.equal(ambSrc.loop, true);
	assert.equal(ambSrc.connections.length, 1);
	const ambFlt = ambSrc.connections[0];
	assert.equal(ambFlt.kind, "biquad");
	assert.equal(ambFlt.type, "lowpass");
	assert.ok(ambFlt.frequency.value <= 3400);
	const ambGain = ambFlt.connections[0];
	assert.equal(ambGain.kind, "gain");
	assert.ok(Math.abs(ambGain.gain.value - ctxOn.SF.dsp.dbToLinear(-32)) < 1e-6);
	assert.equal(ambGain.connections[0].kind, "gain", "ambGain should connect into roomIn");
});
