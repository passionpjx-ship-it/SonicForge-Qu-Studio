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
			frequencyBinCount: 256,
			loop: false,
			playbackRate: makeParam(1),
			connect(dst) { this.connections.push(dst); return dst; },
			disconnect() {},
			start() {},
			stop() {},
			getFloatTimeDomainData(arr) { arr.fill(0); },
			getFloatFrequencyData(arr) { arr.fill(-100); }
		};
		nodes.push(node);
		return node;
	}
	return {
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

test("computePreampGainLin & computeStripGainLin: real-board gain staging math", () => {
	const ctx = loadStack();
	const H = ctx.SF.engineHelpers;
	assert.equal(typeof H.computePreampGainLin, "function");

	// Default gain=28 and undefined -> exact 1.0 (bit-for-bit compat)
	assert.equal(H.computePreampGainLin({ gain: 28 }), 1.0);
	assert.equal(H.computePreampGainLin({}), 1.0);
	assert.equal(H.computePreampGainLin(null), 1.0);

	// gain=40 (+12*1.45 = +17.4 dB above 28) -> ~7.41 (> 7.0); gain=16 (-17.4 dB) -> ~0.135 (< 0.2)
	const g28 = H.computePreampGainLin({ gain: 28 });
	const g40 = H.computePreampGainLin({ gain: 40 });
	assert.ok(g40 / g28 > 7.0, `Expected >7x boost from gain 28->40, got ${(g40 / g28).toFixed(3)}x`);
	assert.ok(20 * Math.log10(g40 / g28) > 17.0, `Expected >17 dB boost from gain 28->40`);
	assert.ok(H.computePreampGainLin({ gain: 16 }) < 0.2);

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

	// A. Increasing s.gain from 28 to 40 boosts offline RMS and peak by >17 dB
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

	const out28 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: makeToneSource(sr, 0.25, 440, 0.05) }, snapshot: snap28, roomSimEnabled: false, forceJs: true });
	const outLo = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: snapLo, roomSimEnabled: false, forceJs: true });
	const outHi = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: tone }, snapshot: snapHi, roomSimEnabled: false, forceJs: true });
	const out40 = await eng.renderOffline({ durationSec: 0.25, sampleRate: sr, stripSources: { 0: makeToneSource(sr, 0.25, 440, 0.05) }, snapshot: snapHi, roomSimEnabled: false, forceJs: true });
	assert.ok(outHi.rmsDb - outLo.rmsDb > 17, `Expected >17 dB rise from gain 22->40, got ${outHi.rmsDb - outLo.rmsDb}`);
	assert.ok(out40.rmsDb - out28.rmsDb > 17, `Expected >17 dB RMS rise from gain 28->40, got ${out40.rmsDb - out28.rmsDb}`);
	assert.ok(out40.peakDb - out28.peakDb > 17, `Expected >17 dB peak rise from gain 28->40, got ${out40.peakDb - out28.peakDb}`);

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
	// preampGain node with gain ~7.413 (+17.4 dB) and paflBus with gain 0.24 should be present
	assert.ok(rec.gains.some((g) => Math.abs(g.value - Math.pow(10, (12 * 1.45) / 20)) < 1e-3), "Expected preampGain node at +17.4 dB");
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
	assert.ok(eng.chains[0].preampGain.gain.value > 7.0);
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
