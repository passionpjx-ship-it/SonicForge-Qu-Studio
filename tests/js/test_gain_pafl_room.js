// tests/js/test_gain_pafl_room.js
// Wave 9 unit tests for real-board preamp gain staging, PAFL solo bus + room bypass,
// and room acoustics processing on all sources (including buffers & auditionSource).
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
	"05_webAudioEngine.js"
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

function makeToneSource(sr, durSec = 0.25, hz = 440, amp = 0.2) {
	const n = Math.round(sr * durSec);
	const buf = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		buf[i] = amp * Math.sin((2 * Math.PI * hz * i) / sr);
	}
	return { kind: "buffer", left: buf, right: buf, sampleRate: sr, loop: { enabled: false } };
}

function makeMockAudioContext(sampleRate = 48000, opts = {}) {
	const nodes = [];
	const withWaveShaper = opts.withWaveShaper !== false;
	const withCreateBuffer = opts.withCreateBuffer !== false;
	function makeParam(val = 0) {
		return {
			value: val,
			calls: [],
			setTargetAtTime(v, t, tc) { this.value = v; this.calls.push({ op: "setTargetAtTime", v, t, tc }); },
			setValueAtTime(v, t) { this.value = v; this.calls.push({ op: "setValueAtTime", v, t }); },
			linearRampToValueAtTime(v, t) { this.value = v; this.calls.push({ op: "linearRampToValueAtTime", v, t }); },
			cancelScheduledValues(t) { this.calls.push({ op: "cancelScheduledValues", t }); }
		};
	}
	function makeNode(kind) {
		const node = {
			kind,
			connections: [],
			stopped: false,
			disconnected: false,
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
			curve: null,
			oversample: "none",
			type: "peaking",
			fftSize: 512,
			frequencyBinCount: 256,
			loop: false,
			playbackRate: makeParam(1),
			connect(dst) { this.connections.push(dst); return dst; },
			disconnect() { this.disconnected = true; },
			start() {},
			stop() { this.stopped = true; },
			getFloatTimeDomainData(arr) { arr.fill(0); },
			getFloatFrequencyData(arr) { arr.fill(-100); }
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
		createBufferSource: () => makeNode("bufferSource")
	};
	if (withWaveShaper) ctx.createWaveShaper = () => makeNode("waveShaper");
	if (withCreateBuffer) {
		ctx.createBuffer = (ch, len, sr) => {
			const data = Array.from({ length: ch }, () => new Float32Array(len));
			return {
				numberOfChannels: ch,
				length: len,
				sampleRate: sr,
				duration: len / sr,
				getChannelData: (c) => data[c]
			};
		};
	}
	return ctx;
}

function makeMockOfflineAudioContext(recorded) {
	return class MockOfflineAudioContext {
		constructor(channels, length, sampleRate) {
			this.channels = channels;
			this.length = length;
			this.sampleRate = sampleRate;
			this.currentTime = 0;
			this.destination = { kind: "destination", connect() {} };
			this._gains = [];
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
			if (kind === "gain") this._gains.push(node);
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
			if (recorded) {
				recorded.gains = this._gains.map((g) => ({
					value: g.gain.value,
					targets: g.connections.map((c) => c.kind)
				}));
			}
			return Promise.resolve(this.createBuffer(2, this.length, this.sampleRate));
		}
	};
}

// ---------------------------------------------------------------------------
// 1. Preamp Gain vs Fader Helpers
// ---------------------------------------------------------------------------

test("computePreampGainLin & computePreampDeltaDb: true 1:1 dB gain staging and -20 dB pad", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	assert.equal(typeof H.computePreampDeltaDb, "function");
	assert.equal(typeof H.computePreampGainLin, "function");

	// Default gain=28 and undefined -> exact 1.0 (0 dB delta, bit-for-bit compat)
	assert.equal(H.computePreampDeltaDb({ gain: 28, pad: false }), 0);
	assert.equal(H.computePreampGainLin({ gain: 28 }), 1.0);
	assert.equal(H.computePreampGainLin({}), 1.0);
	assert.equal(H.computePreampGainLin(null), 1.0);

	// True 1:1 dB physics: gain=40 -> +12.0 dB (~3.981), gain=16 -> -12.0 dB (~0.251), pad -> -20.0 dB (0.100)
	const g28 = H.computePreampGainLin({ gain: 28, pad: false });
	const g40 = H.computePreampGainLin({ gain: 40, pad: false });
	const g16 = H.computePreampGainLin({ gain: 16, pad: false });
	const g28Pad = H.computePreampGainLin({ gain: 28, pad: true });
	const g40Pad = H.computePreampGainLin({ gain: 40, pad: true });
	assert.ok(Math.abs(g40 / g28 - Math.pow(10, 12 / 20)) < 1e-4, `Expected ~3.981x (+12 dB) from gain 28->40, got ${(g40 / g28).toFixed(4)}x`);
	assert.ok(Math.abs(20 * Math.log10(g40 / g28) - 12.0) < 0.01, `Expected +12.0 dB from gain 28->40`);
	assert.ok(Math.abs(g16 - Math.pow(10, -12 / 20)) < 1e-4, `Expected ~0.251x (-12 dB) at gain=16, got ${g16.toFixed(4)}`);
	assert.equal(H.computePreampDeltaDb({ gain: 28, pad: true }), -20);
	assert.ok(Math.abs(g28Pad - 0.1) < 1e-4, `Expected 0.100x (-20 dB) with pad=true, got ${g28Pad.toFixed(4)}`);
	assert.ok(Math.abs(g40Pad - Math.pow(10, -8 / 20)) < 1e-4, `Expected ~0.398x (-8 dB) at gain=40, pad=true, got ${g40Pad.toFixed(4)}`);
	assert.equal(H.computePreampGainLin({ gain: 0, pad: true }), 0.005);

	// computeStripGainLin is completely independent of s.gain
	const fAt0Gain10 = H.computeStripGainLin({ fader: 0, gain: 10, mute: false, pafl: false }, false, 0.22);
	const fAt0Gain28 = H.computeStripGainLin({ fader: 0, gain: 28, mute: false, pafl: false }, false, 0.22);
	const fAt0Gain55 = H.computeStripGainLin({ fader: 0, gain: 55, mute: false, pafl: false }, false, 0.22);
	assert.equal(fAt0Gain10, fAt0Gain28);
	assert.equal(fAt0Gain55, fAt0Gain28);
	assert.ok(Math.abs(fAt0Gain28 - 0.22) < 1e-9);
});

// ---------------------------------------------------------------------------
// 2. Offline JS: Preamp Gain Drives Comp & Pre-Fader Sends; Fader Only Scales LR
// ---------------------------------------------------------------------------

test("renderOffline (forceJs): gain drives output & compressor; fader=-60 keeps pre-fader send & PFL active", async () => {
	const ctx = loadStack();
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;
	const tone = makeToneSource(sr, 0.25, 440, 0.25);
	const cleanTone = makeToneSource(sr, 0.25, 440, 0.05);

	// A. Increasing s.gain from 28->40 (+12.0 dB) and 22->40 (+18.0 dB) produces exact 1:1 dB rise below clip knee
	const snap28 = makeSilentSnapshot(ctx);
	snap28.strips[0].mute = false;
	snap28.strips[0].fader = 0;
	snap28.strips[0].gain = 28;

	const snapLo = makeSilentSnapshot(ctx);
	snapLo.strips[0].mute = false;
	snapLo.strips[0].fader = 0;
	snapLo.strips[0].gain = 22;

	const snapHi = makeSilentSnapshot(ctx);
	snapHi.strips[0].mute = false;
	snapHi.strips[0].fader = 0;
	snapHi.strips[0].gain = 40;

	const out28 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: cleanTone }, snapshot: snap28, roomSimEnabled: false, forceJs: true });
	const outLo = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: cleanTone }, snapshot: snapLo, roomSimEnabled: false, forceJs: true });
	const outHi = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: cleanTone }, snapshot: snapHi, roomSimEnabled: false, forceJs: true });
	const out40 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: cleanTone }, snapshot: snapHi, roomSimEnabled: false, forceJs: true });
	assert.ok(Math.abs((outHi.rmsDb - outLo.rmsDb) - 18.0) < 0.25, `Expected +18.0 dB RMS rise from gain 22->40, got ${(outHi.rmsDb - outLo.rmsDb).toFixed(2)}`);
	assert.ok(Math.abs((out40.rmsDb - out28.rmsDb) - 12.0) < 0.25, `Expected +12.0 dB RMS rise from gain 28->40, got ${(out40.rmsDb - out28.rmsDb).toFixed(2)}`);
	assert.ok(Math.abs((out40.peakDb - out28.peakDb) - 12.0) < 0.25, `Expected +12.0 dB peak rise from gain 28->40, got ${(out40.peakDb - out28.peakDb).toFixed(2)}`);
	assert.deepEqual(Array.from(out40.meta.preampClippedStrips), []);

	// B. Increasing s.gain drives compressor harder (more gain reduction at gain=44 vs gain=28)
	function makeCompSnap(gainVal, compOn) {
		const sn = makeSilentSnapshot(ctx);
		sn.strips[0].mute = false;
		sn.strips[0].fader = 0;
		sn.strips[0].gain = gainVal;
		sn.strips[0].compEnabled = compOn;
		sn.strips[0].compThresh = -18;
		sn.strips[0].compRatio = 6;
		sn.strips[0].compAttackMs = 2;
		sn.strips[0].compReleaseMs = 100;
		return sn;
	}
	const uncomp28 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: makeCompSnap(28, false), roomSimEnabled: false, forceJs: true });
	const comp28 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: makeCompSnap(28, true), roomSimEnabled: false, forceJs: true });
	const uncomp44 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: makeCompSnap(44, false), roomSimEnabled: false, forceJs: true });
	const comp44 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: makeCompSnap(44, true), roomSimEnabled: false, forceJs: true });
	const grAt28 = uncomp28.rmsDb - comp28.rmsDb;
	const grAt44 = uncomp44.rmsDb - comp44.rmsDb;
	assert.ok(grAt44 > grAt28 + 3, `Higher preamp gain must drive compressor harder (GR@28=${grAt28.toFixed(2)}, GR@44=${grAt44.toFixed(2)})`);

	// C. Increasing s.fader increases LR without changing preamp/compressor GR
	const snapFader0 = makeCompSnap(34, true);
	snapFader0.strips[0].fader = -6;
	const snapFader6 = makeCompSnap(34, true);
	snapFader6.strips[0].fader = 0;
	const outF0 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: snapFader0, roomSimEnabled: false, forceJs: true });
	const outF6 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: snapFader6, roomSimEnabled: false, forceJs: true });
	assert.ok(Math.abs((outF6.rmsDb - outF0.rmsDb) - 6) < 0.25, `Fader -6->0 should scale LR by 6 dB without changing comp GR, got ${outF6.rmsDb - outF0.rmsDb}`);

	// D. fader=-60 keeps pre-fader M1 send active
	const snapPreM1 = makeSilentSnapshot(ctx);
	snapPreM1.busMasters.M1.mute = false;
	snapPreM1.busMasters.M1.fader = 0;
	snapPreM1.strips[0].mute = false;
	snapPreM1.strips[0].fader = -60;
	snapPreM1.strips[0].sends.M1 = 0;
	snapPreM1.strips[0].mixAssigns.M1 = true;
	snapPreM1.strips[0].mixPrePost.M1 = true;
	const outPreM1 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: snapPreM1, roomSimEnabled: false, forceJs: true });
	assert.ok(outPreM1.rmsDb > -45, `Pre-fader M1 send must stay active at fader=-60, got ${outPreM1.rmsDb}`);
});

// ---------------------------------------------------------------------------
// 3. PAFL Solo + Room Acoustics Bypass (Offline JS & Mocked OAC)
// ---------------------------------------------------------------------------

test("renderOffline (forceJs): PAFL solos Ch0 dry (even at fader=-60), mutes Ch1, and bypasses room acoustics", async () => {
	const ctx = loadStack();
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;
	const tone0 = makeToneSource(sr, 0.3, 440, 0.3);
	const tone1 = makeToneSource(sr, 0.3, 880, 0.4);

	const snap = makeSilentSnapshot(ctx);
	snap.strips[0].mute = false;
	snap.strips[0].fader = -60; // PFL is pre-fader!
	snap.strips[0].pafl = true;

	snap.strips[1].mute = false;
	snap.strips[1].fader = 0;
	snap.strips[1].pafl = false;

	const resRoomOn = await eng.renderOffline({
		durationSec: 0.3,
		sampleRate: sr,
		stripSources: { 0: tone0, 1: tone1 },
		snapshot: snap,
		roomSimEnabled: true,
		ambienceEnabled: true,
		forceJs: true
	});
	const resRoomOff = await eng.renderOffline({
		durationSec: 0.3,
		sampleRate: sr,
		stripSources: { 0: tone0, 1: tone1 },
		snapshot: snap,
		roomSimEnabled: false,
		ambienceEnabled: false,
		forceJs: true
	});

	assert.equal(resRoomOn.meta.paflActive, true);
	assert.equal(resRoomOn.meta.roomBypassedByPafl, true);
	assert.equal(resRoomOff.meta.paflActive, true);
	assert.equal(resRoomOff.meta.roomBypassedByPafl, true);
	assert.ok(resRoomOn.rmsDb > -40, `PFL must be audible even at fader=-60, got ${resRoomOn.rmsDb}`);

	// Room acoustics + ambience must be completely bypassed during PAFL (bit-for-bit identical)
	let maxDiff = 0;
	for (let i = 0; i < resRoomOn.left.length; i++) {
		const dl = Math.abs(resRoomOn.left[i] - resRoomOff.left[i]);
		const dr = Math.abs(resRoomOn.right[i] - resRoomOff.right[i]);
		if (dl > maxDiff) maxDiff = dl;
		if (dr > maxDiff) maxDiff = dr;
	}
	assert.equal(maxDiff, 0, "PAFL with roomSimEnabled:true vs false must produce identical dry audio");

	// Verify Ch 1 (880 Hz) is completely muted out by checking Goertzel / energy at 880 Hz vs 440 Hz
	const e440 = ctx.SF.dsp.goertzelDb(resRoomOn.left, 440, sr);
	const e880 = ctx.SF.dsp.goertzelDb(resRoomOn.left, 880, sr);
	assert.ok(e440 > e880 + 30, `Ch 0 (440 Hz) should dominate over soloed-out Ch 1 (880 Hz): ${e440} vs ${e880}`);
});

test("renderOffline (forceJs): uploaded buffer/stem (spec.kind === 'buffer') IS altered by room acoustics when PAFL is off", async () => {
	const ctx = loadStack();
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;
	const stemBuf = makeToneSource(sr, 0.35, 330, 0.35);

	const snap = makeSilentSnapshot(ctx);
	snap.strips[0].mute = false;
	snap.strips[0].fader = 0;
	snap.strips[0].pafl = false;

	const dry = await eng.renderOffline({
		durationSec: 0.35,
		sampleRate: sr,
		stripSources: { 0: stemBuf },
		snapshot: snap,
		roomSimEnabled: false,
		forceJs: true
	});
	const wet = await eng.renderOffline({
		durationSec: 0.35,
		sampleRate: sr,
		stripSources: { 0: stemBuf },
		snapshot: snap,
		roomSimEnabled: true,
		forceJs: true
	});

	assert.equal(wet.meta.paflActive, false);
	assert.equal(wet.meta.roomBypassedByPafl, false);
	let maxDiff = 0;
	for (let i = 0; i < dry.left.length; i++) {
		const d = Math.abs(wet.left[i] - dry.left[i]);
		if (d > maxDiff) maxDiff = d;
	}
	assert.ok(maxDiff > 1e-3, `Buffer source must be altered by room acoustics when PAFL is off (maxDiff=${maxDiff})`);
});

test("renderOffline (mock OfflineAudioContext): wires preampGain, paflBus, and reports PAFL meta", async () => {
	const rec = {};
	const ctx = loadStack({ OfflineAudioContext: makeMockOfflineAudioContext(rec) });
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;

	const snap = makeSilentSnapshot(ctx);
	snap.strips[0].mute = false;
	snap.strips[0].fader = -60;
	snap.strips[0].gain = 40;
	snap.strips[0].pafl = true;

	const res = await eng.renderOffline({
		durationSec: 0.25,
		sampleRate: sr,
		stripSources: { 0: makeToneSource(sr, 0.25, 440, 0.3) },
		snapshot: snap,
		roomSimEnabled: true
	});

	assert.equal(res.meta.backend, "offline_audio_context");
	assert.equal(res.meta.paflActive, true);
	assert.equal(res.meta.roomBypassedByPafl, true);
	// preampGain node with gain ~3.981 (+12.0 dB) and paflBus with gain 0.24 should be present
	assert.ok(rec.gains.some((g) => Math.abs(g.value - Math.pow(10, 12 / 20)) < 1e-3), "Expected preampGain node at +12.0 dB");
	assert.ok(rec.gains.some((g) => Math.abs(g.value - 0.24) < 1e-6), "Expected paflBus gain at 0.24");
});

// ---------------------------------------------------------------------------
// 4. Real-Time Graph: preampGain, paflBus, auditionSource -> roomInBus, getMeters
// ---------------------------------------------------------------------------

test("Realtime graph: preampGain vs faderGain, paflBus solo + room bypass, auditionSource roomInBus routing, getMeters flags", () => {
	const mockAc = makeMockAudioContext(48000);
	const ctx = loadStack({ AudioContext: function () { return mockAc; } });
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeSilentSnapshot(ctx);
	snap.strips[0].mute = false;
	snap.strips[0].fader = 0;
	snap.strips[0].gain = 28;
	snap.strips[1].mute = false;
	snap.strips[1].fader = 0;

	eng.toggle(snap, 2500, 0.1);
	assert.ok(eng.paflBus, "paflBus must be created in initGraph");
	assert.ok(eng.paflBus.connections.includes(eng.roomPostBus), "paflBus must connect directly to roomPostBus");
	assert.ok(eng.chains[0].preampGain, "preampGain must exist on strip chain");
	assert.ok(eng.chains[0].paflGain, "paflGain must exist on strip chain");
	assert.ok(eng.chains[0].chDelay.connections.includes(eng.chains[0].paflGain), "chDelay must feed paflGain");
	assert.ok(eng.chains[0].paflGain.connections.includes(eng.paflBus), "paflGain must connect to paflBus");

	// Preamp gain vs faderGain independence
	snap.strips[0].gain = 40;
	eng.sync(snap, 2500, 0.1);
	assert.ok(Math.abs(eng.chains[0].preampGain.gain.value - Math.pow(10, 12 / 20)) < 1e-3, "Expected preampGain ~3.981 (+12 dB) at gain=40");
	assert.ok(Math.abs(eng.chains[0].faderGain.gain.value - 0.14) < 1e-6, "faderGain must not depend on s.gain");

	// PAFL solo activates paflBus & mutes lrBus, m1MasterGain, mtx1MasterGain, feedbackGain, ambienceGain
	eng.setAmbience({ enabled: true, levelDb: -24 });
	snap.strips[0].pafl = true;
	snap.strips[0].fader = -60;
	eng.sync(snap, 2500, 1.1);
	assert.equal(eng.paflBus.gain.value, 0.24);
	assert.equal(eng.chains[0].paflGain.gain.value, 1.0);
	assert.equal(eng.chains[1].paflGain.gain.value, 0);
	assert.equal(eng.lrBus.gain.value, 0);
	assert.equal(eng.m1MasterGain.gain.value, 0);
	assert.equal(eng.mtx1MasterGain.gain.value, 0);
	assert.equal(eng.feedbackGain.gain.value, 0);
	assert.equal(eng._ambienceGain.gain.value, 0);

	const mPafl = eng.getMeters();
	assert.equal(mPafl.paflActive, true);
	assert.equal(mPafl.roomBypassedByPafl, true);

	// Turning PAFL off restores normal room/bus routing
	snap.strips[0].pafl = false;
	eng.sync(snap, 2500, 0.1);
	assert.equal(eng.paflBus.gain.value, 0);
	assert.ok(eng.lrBus.gain.value > 0);
	assert.ok(eng._ambienceGain.gain.value > 0);
	const mNorm = eng.getMeters();
	assert.equal(mNorm.paflActive, false);
	assert.equal(mNorm.roomBypassedByPafl, false);

	// auditionSource routes through roomInBus by default, and masterGain when bypassRoom:true
	eng.auditionSource(makeToneSource(48000, 0.2, 440, 0.3));
	assert.ok(eng._auditionGain.connections.includes(eng.roomInBus), "auditionSource must route through roomInBus by default");
	eng.auditionSource(makeToneSource(48000, 0.2, 440, 0.3), { bypassRoom: true });
	assert.ok(eng._auditionGain.connections.includes(eng.masterGain), "auditionSource with bypassRoom:true must bypass roomInBus");

	eng.dispose();
});

// ---------------------------------------------------------------------------
// 5. Physical Qu-24 SoftKey MIDI Decoding (MMC SysEx & Note On)
// ---------------------------------------------------------------------------

test("QuMidiStreamParser: decodes MMC SysEx and SoftKey Note On (0x70..0x79), encode/describe/lockKey", () => {
	const ctx = loadStack();
	const parser = new ctx.QuMidiStreamParser("classic", 3);

	const mmcCases = [
		[0x02, 1, "go_next"],
		[0x04, 2, "next_phase"],
		[0x05, 3, "prev_cue"],
		[0x01, 4, "toggle_pause"],
		[0x06, 5, "check_next"]
	];
	for (const [cmd, key, action] of mmcCases) {
		const res = parser.feed([0xF0, 0x7F, 0x7F, 0x06, cmd, 0xF7]);
		assert.equal(res.length, 1);
		assert.deepEqual(JSON.parse(JSON.stringify(res[0].event)), { control: "softkey", key, action, mmcCmd: cmd });
	}

	const noteActions = [
		"go_next", "next_phase", "prev_cue", "toggle_pause", "check_next",
		"toggle_ptt", "cycle_pov", "toggle_pafl", "apply_placement", "toggle_fullscreen"
	];
	for (let i = 0; i < 10; i++) {
		const note = 0x70 + i;
		const resOn = parser.feed([0x93, note, 0x7F]);
		assert.equal(resOn.length, 1);
		assert.deepEqual(JSON.parse(JSON.stringify(resOn[0].event)), { control: "softkey", key: i + 1, action: noteActions[i] });

		// Velocity < 0x40 (release) must be ignored
		const resRel = parser.feed([0x93, note, 0x3F]);
		assert.equal(resRel.length, 0);
	}

	// encodeQuControl, describeQuEvent, getControlLockKey
	assert.deepEqual(JSON.parse(JSON.stringify(ctx.encodeQuControl({ control: "softkey", key: 1, action: "go_next" }, 3, "classic"))), []);
	const desc = ctx.describeQuEvent({ control: "softkey", key: 1, action: "go_next" });
	assert.equal(desc.category, "SYS");
	assert.ok(desc.summary.includes("SoftKey 1"));
	assert.equal(ctx.getControlLockKey({ control: "softkey", key: 1, action: "go_next" }), null);
});

// ---------------------------------------------------------------------------
// 6. v3.0 DSP: Feedback Regimes, Soft-Clipping, Room Pickup, Multi-Mode Resonator
// ---------------------------------------------------------------------------

test("computeFeedbackRegime & makeSoftClipCurve: regime transitions and C1 tanh knee bounds", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	assert.equal(typeof H.computeFeedbackRegime, "function");
	assert.equal(typeof H.makeSoftClipCurve, "function");

	// clean (< 0.55)
	assert.deepEqual(JSON.parse(JSON.stringify(H.computeFeedbackRegime(0))), { regime: "clean", loopFeedbackGain: 0, q: 6, oscSeedAmp: 0 });
	assert.deepEqual(JSON.parse(JSON.stringify(H.computeFeedbackRegime(0.549))), { regime: "clean", loopFeedbackGain: 0, q: 6, oscSeedAmp: 0 });
	assert.deepEqual(JSON.parse(JSON.stringify(H.computeFeedbackRegime(NaN))), { regime: "clean", loopFeedbackGain: 0, q: 6, oscSeedAmp: 0 });

	// pre_ring [0.55, 0.96)
	const prLo = H.computeFeedbackRegime(0.55);
	const prMid = H.computeFeedbackRegime(0.755);
	const prHi = H.computeFeedbackRegime(0.959);
	assert.equal(prLo.regime, "pre_ring");
	assert.equal(prLo.loopFeedbackGain, 0.08);
	assert.equal(prLo.q, 6);
	assert.equal(prLo.oscSeedAmp, 0);
	assert.equal(prMid.regime, "pre_ring");
	assert.ok(Math.abs(prMid.loopFeedbackGain - 0.35) < 0.005);
	assert.ok(Math.abs(prMid.q - 15) < 0.1);
	assert.equal(prMid.oscSeedAmp, 0);
	assert.equal(prHi.regime, "pre_ring");
	assert.ok(prHi.loopFeedbackGain > prMid.loopFeedbackGain && prHi.loopFeedbackGain < 0.63);
	assert.ok(prHi.q > prMid.q && prHi.q <= 24);
	assert.equal(prHi.oscSeedAmp, 0);

	// howl (>= 0.96)
	const hwLo = H.computeFeedbackRegime(0.96);
	const hwTop = H.computeFeedbackRegime(1.45);
	const hwOver = H.computeFeedbackRegime(2.5);
	assert.equal(hwLo.regime, "howl");
	assert.equal(hwLo.loopFeedbackGain, 0.68);
	assert.equal(hwLo.q, 24);
	assert.equal(hwLo.oscSeedAmp, 0.015);
	assert.deepEqual(JSON.parse(JSON.stringify(hwTop)), { regime: "howl", loopFeedbackGain: 0.88, q: 34, oscSeedAmp: 0.11 });
	assert.deepEqual(JSON.parse(JSON.stringify(hwOver)), { regime: "howl", loopFeedbackGain: 0.88, q: 34, oscSeedAmp: 0.11 });

	// makeSoftClipCurve(0.85, 0.98)
	const curve = H.makeSoftClipCurve(0.85, 0.98);
	assert.equal(curve.length, 1025);
	assert.equal(curve[512], 0);
	for (let i = 0; i < curve.length; i++) {
		const x = (i - 512) / 512;
		if (Math.abs(x) <= 0.85) {
			assert.ok(Math.abs(curve[i] - x) < 1e-6, `Expected linear region at x=${x}`);
		} else {
			assert.ok(Math.abs(curve[i]) <= 0.98 + 1e-6, `Expected bounded <= 0.98 at x=${x}`);
			assert.ok(Math.abs(curve[i]) < Math.abs(x), `Expected soft compression at x=${x}`);
		}
		if (i > 0) assert.ok(curve[i] >= curve[i - 1], "Curve must be monotonically non-decreasing");
	}
});

test("renderOffline (forceJs): AnalogIQ preamp soft-clipping on gain=56 and -20 dB pad recovery", async () => {
	const ctx = loadStack();
	const eng = new ctx.WebAudioMixerEngine();
	const sr = 24000;

	// Normal -18 dBFS signal at gain=28: completely transparent, no clipping recorded
	const normSnap = makeSilentSnapshot(ctx);
	normSnap.strips[0].mute = false;
	normSnap.strips[0].fader = 0;
	normSnap.strips[0].gain = 28;
	const normOut = await eng.renderOffline({
		durationSec: 0.25,
		sampleRate: sr,
		stripSources: { 0: makeToneSource(sr, 0.25, 440, 0.125) },
		snapshot: normSnap,
		roomSimEnabled: false,
		forceJs: true
	});
	assert.deepEqual(Array.from(normOut.meta.preampClippedStrips), []);

	// Hot overdrive: amp=0.25 at gain=56 (+28 dB, 25.12x -> raw peak ~6.28 > 0.95)
	const hotTone = makeToneSource(sr, 0.25, 440, 0.25);
	const hotSnap = makeSilentSnapshot(ctx);
	hotSnap.strips[0].mute = false;
	hotSnap.strips[0].fader = 0;
	hotSnap.strips[0].gain = 56;
	hotSnap.strips[0].pad = false;
	const hotOut = await eng.renderOffline({
		durationSec: 0.25,
		sampleRate: sr,
		stripSources: { 0: hotTone },
		snapshot: hotSnap,
		roomSimEnabled: false,
		forceJs: true
	});
	assert.deepEqual(Array.from(hotOut.meta.preampClippedStrips), [0], "Strip 0 must be flagged in meta.preampClippedStrips");
	let maxAbsHot = 0;
	for (let i = 0; i < hotOut.left.length; i++) {
		const a = Math.max(Math.abs(hotOut.left[i]), Math.abs(hotOut.right[i]));
		if (a > maxAbsHot) maxAbsHot = a;
	}
	assert.ok(maxAbsHot <= 0.98 && maxAbsHot > 0.15, `Expected soft-clipped bounded output, got maxAbs=${maxAbsHot.toFixed(4)}`);

	// Engaging -20 dB pad brings +28 dB down to +8 dB (2.512x -> peak ~0.628 < 0.95), clearing overdrive
	const padSnap = makeSilentSnapshot(ctx);
	padSnap.strips[0].mute = false;
	padSnap.strips[0].fader = 0;
	padSnap.strips[0].gain = 56;
	padSnap.strips[0].pad = true;
	const padOut = await eng.renderOffline({
		durationSec: 0.25,
		sampleRate: sr,
		stripSources: { 0: hotTone },
		snapshot: padSnap,
		roomSimEnabled: false,
		forceJs: true
	});
	assert.deepEqual(Array.from(padOut.meta.preampClippedStrips), [], "Engaging -20 dB pad must clear preamp overdrive");
	assert.ok(padOut.rmsDb < hotOut.rmsDb - 3, `Pad should reduce overdriven RMS (pad=${padOut.rmsDb}, hot=${hotOut.rmsDb})`);
});

test("Realtime graph v3.0: preampClipper, roomPickupGain, multi-mode feedback resonator, acousticsV2 override, PAFL cut, dispose", () => {
	const mockAc = makeMockAudioContext(48000, { withWaveShaper: true, withCreateBuffer: true });
	const ctx = loadStack({ AudioContext: function () { return mockAc; } });
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeSilentSnapshot(ctx);
	snap.strips[0].mute = false;
	snap.strips[0].fader = 0;
	snap.strips[0].gain = 28;
	snap.strips[1].mute = true;

	eng.toggle(snap, 2500, 0.2);

	// 1. preampClipper inserted between preampGain and polarityGain
	const ch0 = eng.chains[0];
	assert.ok(ch0.preampClipper, "preampClipper must be created when createWaveShaper exists");
	assert.equal(ch0.preampClipper.curve.length, 1025);
	assert.ok(ch0.preampGain.connections.includes(ch0.preampClipper), "preampGain must feed preampClipper");
	assert.ok(ch0.preampClipper.connections.includes(ch0.polarityGain), "preampClipper must feed polarityGain");

	// 2. roomPickupSource -> roomPickupGain -> sourceInput (before preampGain & gate)
	assert.ok(eng._roomPickupSource, "_roomPickupSource must be created");
	assert.equal(eng._roomPickupSource.loop, true);
	assert.ok(ch0.roomPickupGain, "roomPickupGain must exist on strip chain");
	assert.ok(eng._roomPickupSource.connections.includes(ch0.roomPickupGain));
	assert.ok(ch0.roomPickupGain.connections.includes(ch0.sourceInput));
	assert.ok(ch0.roomPickupGain.gain.value > 0 && ch0.roomPickupGain.gain.value <= 0.0012, `Expected subtle room pickup floor, got ${ch0.roomPickupGain.gain.value}`);
	assert.equal(eng.chains[1].roomPickupGain.gain.value, 0, "Muted strip must mute roomPickupGain");

	// Omni mic (Q=1) has sqrt(3)x higher room pickup than cardioid (sm58, Q=3) and sqrt(3.7)x higher than supercardioid (Q=3.7)
	const origMic0 = eng.scene.mics[0];
	eng.scene.mics[0] = { ...origMic0, micId: "sm58" };
	eng.sync(snap, 2500, 0.2);
	const cardVal = ch0.roomPickupGain.gain.value;
	eng.scene.mics[0] = { ...origMic0, micId: "c414_omni" };
	eng.sync(snap, 2500, 0.2);
	const omniVal = ch0.roomPickupGain.gain.value;
	assert.ok(Math.abs(omniVal / cardVal - Math.sqrt(3)) < 1e-4, `Expected omni/cardioid room pickup sqrt(3) (got ${omniVal} / ${cardVal})`);
	eng.scene.mics[0] = { ...origMic0, micId: "beta52a" };
	eng.sync(snap, 2500, 0.2);
	const superVal = ch0.roomPickupGain.gain.value;
	assert.ok(Math.abs(omniVal / superVal - Math.sqrt(3.7)) < 1e-4, `Expected omni/supercardioid room pickup sqrt(3.7) (got ${omniVal} / ${superVal})`);
	eng.scene.mics[0] = origMic0;
	eng.sync(snap, 2500, 0.2);

	// Disabling roomSim or setting outdoor zeroes roomPickupGain
	eng.setRoomSimEnabled(false);
	assert.equal(ch0.roomPickupGain.gain.value, 0);
	eng.setRoomSimEnabled(true);
	assert.ok(ch0.roomPickupGain.gain.value > 0);
	const savedScene = eng.scene;
	eng.setScene({ ...savedScene, room: { ...savedScene.room, openAir: true } });
	eng.sync(snap, 2500, 0.2);
	assert.equal(ch0.roomPickupGain.gain.value, 0, "Outdoor scene must mute roomPickupGain");
	eng.setScene(savedScene);

	// 3. Multi-mode room-reflection feedback resonator wiring
	assert.ok(eng.fbDelay && eng.fbRes1 && eng.fbRes2 && eng.fbSoftClip && eng.fbLoopGain);
	assert.ok(eng.roomPostBus.connections.includes(eng.fbDelay));
	assert.ok(eng.feedbackGain.connections.includes(eng.fbDelay));
	assert.ok(eng.fbDelay.connections.includes(eng.fbRes1));
	assert.ok(eng.fbDelay.connections.includes(eng.fbRes2));
	assert.ok(eng.fbRes1.connections.includes(eng.fbSoftClip));
	assert.ok(eng.fbRes2.connections.includes(eng.fbSoftClip));
	assert.ok(eng.fbSoftClip.connections.includes(eng.fbLoopGain));
	assert.ok(eng.fbLoopGain.connections.includes(eng.roomInBus));

	// 4. sync with acousticsV2 drives topModes[0..1], delayTime, Q, loopFeedbackGain, and oscSeedAmp
	const fakeV2 = {
		worstFeedbackHz: 1850,
		loopGain: 0.755, // pre_ring midpoint
		feedbackMatrix: {
			topModes: [
				{ peakHz: 1850, roundTripDelayMs: 24 },
				{ peakHz: 920, roundTripDelayMs: 24 }
			]
		}
	};
	eng.sync(snap, 3200, undefined, fakeV2);
	assert.equal(eng.fbRes1.frequency.value, 1850);
	assert.equal(eng.fbRes2.frequency.value, 920);
	assert.ok(Math.abs(eng.fbDelay.delayTime.value - 0.024) < 1e-6);
	assert.equal(eng.feedbackOsc.frequency.value, 1850, "Must prefer v2.worstFeedbackHz when _ringDrillOverride is falsy");
	assert.ok(eng.fbLoopGain.gain.value > 0.3 && eng.fbLoopGain.gain.value < 0.4);
	assert.equal(eng.feedbackGain.gain.value, 0, "pre_ring must keep osc seed silent");
	assert.ok(Math.abs(eng.fbRes1.Q.value - 15) < 0.1);
	assert.ok(Math.abs(eng.fbRes2.Q.value - 15) < 0.1);

	// _ringDrillOverride honors explicit feedbackHz over v2.worstFeedbackHz
	eng.sync(snap, 3150, 1.2, { ...fakeV2, _ringDrillOverride: true });
	assert.equal(eng.feedbackOsc.frequency.value, 3150);
	assert.equal(eng.feedbackFilter.frequency.value, 3150);
	assert.ok(eng.fbLoopGain.gain.value > 0.7);
	assert.ok(eng.feedbackGain.gain.value > 0.04);

	// PAFL solo immediately zeroes fbLoopGain, feedbackGain, and roomPickupGain
	snap.strips[0].pafl = true;
	eng.sync(snap, 3150, 1.4, { ...fakeV2, _ringDrillOverride: true });
	assert.equal(eng.fbLoopGain.gain.value, 0);
	assert.equal(eng.feedbackGain.gain.value, 0);
	assert.equal(ch0.roomPickupGain.gain.value, 0);

	// Clean dispose stops/disconnects and nulls all new nodes
	const rpSrc = eng._roomPickupSource;
	const fbDelay = eng.fbDelay;
	const fbRes1 = eng.fbRes1;
	const fbRes2 = eng.fbRes2;
	const fbSoftClip = eng.fbSoftClip;
	const fbLoopGain = eng.fbLoopGain;
	const preampClip = ch0.preampClipper;
	const rpGain = ch0.roomPickupGain;
	eng.dispose();
	assert.equal(rpSrc.stopped, true);
	assert.equal(rpSrc.disconnected, true);
	assert.equal(eng._roomPickupSource, null);
	assert.equal(fbDelay.disconnected, true);
	assert.equal(fbRes1.disconnected, true);
	assert.equal(fbRes2.disconnected, true);
	assert.equal(fbSoftClip.disconnected, true);
	assert.equal(fbLoopGain.disconnected, true);
	assert.equal(preampClip.disconnected, true);
	assert.equal(rpGain.disconnected, true);
	assert.equal(eng.fbDelay, null);
	assert.equal(eng.fbRes1, null);
	assert.equal(eng.fbRes2, null);
	assert.equal(eng.fbSoftClip, null);
	assert.equal(eng.fbLoopGain, null);
});

test("Realtime graph: minimal mock AudioContext without createWaveShaper never throws", () => {
	const mockAc = makeMockAudioContext(48000, { withWaveShaper: false, withCreateBuffer: true });
	const ctx = loadStack({ AudioContext: function () { return mockAc; } });
	const eng = new ctx.WebAudioMixerEngine();
	const snap = makeSilentSnapshot(ctx);
	snap.strips[0].mute = false;
	snap.strips[0].fader = 0;
	eng.toggle(snap, 2500, 1.1);
	assert.equal(eng.fbDelay, null);
	assert.equal(eng.fbSoftClip, null);
	assert.equal(eng.chains[0].preampClipper, null);
	assert.ok(eng.feedbackGain.connections.includes(eng.roomInBus), "Fallback must wire feedbackGain directly to roomInBus");
	assert.ok(eng.feedbackGain.gain.value > 0);
	eng.sync(snap, 2500, 0.2);
	assert.equal(eng.feedbackGain.gain.value, 0);
	eng.dispose();
});

