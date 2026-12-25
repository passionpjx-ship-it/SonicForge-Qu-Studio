// src_web/25_sourceSynth.js
// Deterministic procedural source synthesizer, multisample instrument renderer,
// formant vocal engine, note-timbre synth (incl. true warm_pad), and library resolver
// for SonicForge Qu Studio v2.2 (Contract C3).
var SF = globalThis.SF = globalThis.SF || {};
SF.sources = SF.sources || {};
SF.modules = SF.modules || {};

(function (S) {
	"use strict";

	var TWO_PI = Math.PI * 2;
	var NOTE_NAMES = {
		c: 0, "c#": 1, db: 1, d: 2, "d#": 3, eb: 3, e: 4, f: 5,
		"f#": 6, gb: 6, g: 7, "g#": 8, ab: 8, a: 9, "a#": 10, bb: 10, b: 11
	};

	// Standard vowel formant tables: [F1, F2, F3, F4] Hz and [BW1..BW4] Hz, [G1..G4] linear
	var VOWELS = {
		a: { f: [730, 1090, 2440, 3400], bw: [80, 90, 120, 160], g: [1.0, 0.72, 0.32, 0.16] },
		e: { f: [530, 1840, 2480, 3500], bw: [70, 95, 125, 165], g: [0.95, 0.65, 0.35, 0.18] },
		i: { f: [270, 2290, 3010, 3600], bw: [60, 100, 140, 180], g: [0.95, 0.50, 0.34, 0.18] },
		o: { f: [570, 840, 2410, 3300], bw: [75, 85, 115, 160], g: [1.0, 0.62, 0.25, 0.14] },
		u: { f: [300, 870, 2240, 3250], bw: [65, 80, 110, 155], g: [1.0, 0.45, 0.22, 0.12] }
	};

	// Deterministic 4096-pt sine table with linear interpolation (~-130 dB error, ~15x faster than Math.sin in VM/browser)
	var LUT_SIZE = 4096;
	var LUT_MASK = LUT_SIZE - 1;
	var LUT_SCALE = LUT_SIZE / TWO_PI;
	var SIN_LUT = new Float64Array(LUT_SIZE);
	for (var _li = 0; _li < LUT_SIZE; _li++) {
		SIN_LUT[_li] = Math.sin((_li * TWO_PI) / LUT_SIZE);
	}
	function fastSin(phase) {
		var p = phase * LUT_SCALE;
		var i = p >= 0 ? (p | 0) : ((p | 0) - 1);
		var frac = p - i;
		var idx = i & LUT_MASK;
		var s0 = SIN_LUT[idx];
		return s0 + (SIN_LUT[(idx + 1) & LUT_MASK] - s0) * frac;
	}

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function getDsp() {
		return SF.dsp || {};
	}

	function makeRng(seed) {
		var D = getDsp();
		if (typeof D.mulberry32 === "function") return D.mulberry32(seed);
		var t = (seed >>> 0) || 1;
		return function () {
			t = (t + 0x6D2B79F5) >>> 0;
			var r = Math.imul(t ^ (t >>> 15), 1 | t);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	}

	function dbToLin(db) {
		var D = getDsp();
		if (typeof D.dbToLinear === "function") return D.dbToLinear(db);
		return Math.pow(10, (Number(db) || 0) / 20);
	}

	function whiteBuf(n, seed) {
		var D = getDsp();
		if (typeof D.whiteNoise === "function") return D.whiteNoise(n, seed);
		var out = new Float32Array(n);
		var rng = makeRng(seed);
		for (var i = 0; i < n; i++) out[i] = rng() * 2 - 1;
		return out;
	}

	function pinkBuf(n, seed) {
		var D = getDsp();
		if (typeof D.pinkNoise === "function") return D.pinkNoise(n, seed);
		return whiteBuf(n, seed);
	}

	function applyLp(buf, cutoffHz, sr) {
		var D = getDsp();
		if (typeof D.biquadCoeffs === "function" && typeof D.applyBiquadInPlace === "function") {
			D.applyBiquadInPlace(buf, D.biquadCoeffs("lowpass", cutoffHz, Math.SQRT1_2, 0, sr));
			return buf;
		}
		var a = Math.exp((-TWO_PI * clamp(cutoffHz, 20, sr * 0.45)) / sr);
		var y = 0;
		for (var i = 0; i < buf.length; i++) {
			y = (1 - a) * buf[i] + a * y;
			buf[i] = y;
		}
		return buf;
	}

	function applyHp(buf, cutoffHz, sr) {
		var D = getDsp();
		if (typeof D.biquadCoeffs === "function" && typeof D.applyBiquadInPlace === "function") {
			D.applyBiquadInPlace(buf, D.biquadCoeffs("highpass", cutoffHz, Math.SQRT1_2, 0, sr));
			return buf;
		}
		var prevX = 0;
		var prevY = 0;
		var rc = 1 / (TWO_PI * Math.max(20, cutoffHz));
		var dt = 1 / sr;
		var a = rc / (rc + dt);
		for (var i = 0; i < buf.length; i++) {
			var x = buf[i];
			prevY = a * (prevY + x - prevX);
			prevX = x;
			buf[i] = prevY;
		}
		return buf;
	}

	function applyBp(buf, centerHz, q, sr) {
		var D = getDsp();
		if (typeof D.biquadCoeffs === "function" && typeof D.applyBiquadInPlace === "function") {
			D.applyBiquadInPlace(buf, D.biquadCoeffs("bandpass", centerHz, q, 0, sr));
		}
		return buf;
	}

	function softEdgeFade(left, right, sr, fadeMs) {
		var n = left.length;
		var fade = Math.min(Math.floor(n * 0.15), Math.max(8, Math.round((fadeMs || 5) * 0.001 * sr)));
		for (var i = 0; i < fade; i++) {
			var g = Math.sin((i / fade) * Math.PI * 0.5);
			left[i] *= g;
			right[i] *= g;
			left[n - 1 - i] *= g;
			right[n - 1 - i] *= g;
		}
	}

	function crossfadeLoop(left, right, fadeSamples) {
		var D = getDsp();
		if (typeof D.circularCrossfadeStereo === "function") {
			return D.circularCrossfadeStereo(left, right, fadeSamples);
		}
		var n = left.length;
		var f = Math.min(Math.floor(n / 4), fadeSamples || 0);
		if (f <= 0) return { left: left, right: right };
		var body = n - f;
		var ol = new Float32Array(body);
		var or = new Float32Array(body);
		for (var i = 0; i < f; i++) {
			var th = (i / f) * Math.PI * 0.5;
			ol[i] = left[body + i] * Math.cos(th) + left[i] * Math.sin(th);
			or[i] = right[body + i] * Math.cos(th) + right[i] * Math.sin(th);
		}
		for (var j = f; j < body; j++) {
			ol[j] = left[j];
			or[j] = right[j];
		}
		return { left: ol, right: or };
	}

	function midiToHz(midi) {
		return 440 * Math.pow(2, (midi - 69) / 12);
	}

	function parseNoteToMidi(note, fallbackMidi) {
		if (typeof note === "number" && Number.isFinite(note)) return clamp(note, 0, 127);
		if (typeof note === "string") {
			var m = note.trim().toLowerCase().match(/^([a-g][#b]?)(-?\d)$/);
			if (m && Object.prototype.hasOwnProperty.call(NOTE_NAMES, m[1])) {
				var semi = NOTE_NAMES[m[1]];
				var oct = parseInt(m[2], 10);
				return clamp((oct + 1) * 12 + semi, 0, 127);
			}
		}
		return fallbackMidi != null ? fallbackMidi : 60;
	}

	function hzToMidi(hz) {
		return 69 + 12 * Math.log2(Math.max(20, hz) / 440);
	}

	function resolvePitchHz(params, opts, fallbackHz) {
		if (opts && typeof opts.freqHz === "number" && opts.freqHz > 10) return opts.freqHz;
		if (opts && opts.note !== undefined) return midiToHz(parseNoteToMidi(opts.note, hzToMidi(fallbackHz)));
		if (params && typeof params.pitchHz === "number" && params.pitchHz > 10) return params.pitchHz;
		return fallbackHz;
	}

	// 28 deterministic procedural factory sources
	var FACTORY = [
		// Drums (9)
		{ id: "kick_punch", kind: "procedural", name: "Punchy Club Kick", category: "drums", engine: "kick", defaultNote: 36, params: { baseHz: 48, sweepHz: 125, sweepDecay: 34, bodyDecay: 10.5, clickAmp: 0.28, clickHz: 2400, drive: 1.25, pattern: [0, 0.5, 1.0, 1.5] }, description: "Tight live kick drum with 170 Hz beater transient and focused 48 Hz sub." },
		{ id: "kick_sub808", kind: "procedural", name: "808 Sub Boom", category: "drums", engine: "kick", defaultNote: 33, params: { baseHz: 42, sweepHz: 78, sweepDecay: 20, bodyDecay: 3.1, clickAmp: 0.08, clickHz: 950, drive: 1.45, pattern: [0, 0.75, 1.25] }, description: "Sustained tuned 808 sub-bass kick with gentle harmonic saturation." },
		{ id: "snare_studio", kind: "procedural", name: "Studio Birch Snare", category: "drums", engine: "snare", defaultNote: 38, params: { bodyHz: 182, bodyDrop: 105, bodyDecay: 16, wireDecay: 12.5, wireHpHz: 1800, wireAmp: 0.36, pattern: [0.5, 1.5] }, description: "Balanced birch snare drum with crisp stereo wire tail." },
		{ id: "snare_piccolo", kind: "procedural", name: "Piccolo Crack Snare", category: "drums", engine: "snare", defaultNote: 40, params: { bodyHz: 285, bodyDrop: 165, bodyDecay: 24, wireDecay: 19, wireHpHz: 2800, wireAmp: 0.42, pattern: [0.5, 1.5, 1.75] }, description: "High-tuned tight piccolo snare with snappy upper-mid rim crack." },
		{ id: "hihat_8ths", kind: "procedural", name: "Hi-Hat 8ths Groove", category: "drums", engine: "hihat", defaultNote: 42, params: { bpm: 112, openEvery: 8, toneHz: 7600, brightAmp: 0.24 }, description: "Metallic 6-oscillator + highpass noise 8th-note closed/open hi-hat pattern." },
		{ id: "ride_cymbal", kind: "procedural", name: "Ride Cymbal Wash", category: "drums", engine: "ride", defaultNote: 51, params: { bpm: 112, bellHz: 3420, washHpHz: 4200 }, description: "Pingy ride bell articulation riding over warm metallic shimmer." },
		{ id: "tom_rack", kind: "procedural", name: "Rack Tom 12\"", category: "drums", engine: "tom", defaultNote: 48, params: { baseHz: 132, sweepHz: 68, decay: 7.2, hitRate: 0.55 }, description: "Resonant pitched 12-inch rack tom with head attack drop." },
		{ id: "tom_floor", kind: "procedural", name: "Floor Tom 16\"", category: "drums", engine: "tom", defaultNote: 41, params: { baseHz: 82, sweepHz: 46, decay: 5.0, hitRate: 0.55 }, description: "Deep booming 16-inch floor tom with controlled low-mid ring." },
		{ id: "drum_bus_groove", kind: "procedural", name: "Full Drum Kit Groove", category: "drums", engine: "drum_bus", defaultNote: 36, params: { bpm: 110 }, description: "Complete 2-bar 110 BPM acoustic drum kit groove without kick/snare collision." },
		// Bass (4)
		{ id: "bass_fingered", kind: "procedural", name: "Fingered Electric Bass", category: "bass", engine: "bass", defaultNote: 33, params: { style: "fingered", cutoffHz: 780, drive: 1.15 }, description: "Warm rounded fingerstyle bass groove rooted in A1 (55 Hz)." },
		{ id: "bass_pick_rock", kind: "procedural", name: "Picked Rock Bass", category: "bass", engine: "bass", defaultNote: 33, params: { style: "pick", cutoffHz: 2400, drive: 1.65 }, description: "Aggressive picked bass with 1.5–2.5 kHz articulation and grit." },
		{ id: "bass_sub_synth", kind: "procedural", name: "Analog Sub Synth Bass", category: "bass", engine: "bass", defaultNote: 33, params: { style: "synth", cutoffHz: 1400, drive: 1.45 }, description: "Detuned saw/sub mono synth bass with resonant filter envelope." },
		{ id: "upright_pizz", kind: "procedural", name: "Upright Bass Pizzicato", category: "bass", engine: "bass", defaultNote: 33, params: { style: "upright", cutoffHz: 620, drive: 1.05 }, description: "Woody acoustic double-bass pluck with fingerboard thump." },
		// Formant Voices (4)
		{ id: "vox_lead_tenor", kind: "procedural", name: "Lead Vocal — Tenor", category: "vox", engine: "formant_voice", defaultNote: 57, params: { pitchHz: 220, vowels: ["a", "e", "i", "o", "u"], formantShift: 1.0, vibratoHz: 5.4, vibratoCents: 24, breathiness: 0.14, melodySemis: [0, 3, 5, 3, 0] }, description: "Parallel F1–F4 formant tenor vocal singing natural vowel phrases with vibrato." },
		{ id: "vox_lead_soprano", kind: "procedural", name: "Lead Vocal — Soprano", category: "vox", engine: "formant_voice", defaultNote: 69, params: { pitchHz: 440, vowels: ["a", "i", "e", "a", "o"], formantShift: 1.18, vibratoHz: 5.9, vibratoCents: 30, breathiness: 0.18, melodySemis: [0, 4, 7, 4, 2] }, description: "Bright F1–F4 shifted soprano vocal melody with airy breath component." },
		{ id: "vox_baritone_spoken", kind: "procedural", name: "Baritone Spoken Phrase", category: "vox", engine: "formant_voice", defaultNote: 50, params: { pitchHz: 146.83, vowels: ["o", "a", "e", "u", "a"], formantShift: 0.87, vibratoHz: 4.1, vibratoCents: 10, breathiness: 0.22, melodySemis: [0, -2, 1, -3, -1], spoken: true }, description: "Low chest-resonant spoken cadence ideal for vocal HPF/clarity/feedback checks." },
		{ id: "vox_choir_ensemble", kind: "procedural", name: "Choir Vowel Ensemble", category: "vox", engine: "choir", defaultNote: 57, params: { pitchHz: 220, vowels: ["a", "o", "u", "a"], formantShift: 1.02, vibratoHz: 5.0, breathiness: 0.24 }, description: "Four-voice detuned stereo formant choir pad singing smooth vowel swells." },
		// Instruments (7)
		{ id: "keys_epiano", kind: "procedural", name: "Electric Piano (Tines)", category: "inst", engine: "epiano", defaultNote: 60, params: { bpm: 108 }, description: "Warm FM-tine electric piano chord progression with subtle stereo tremolo." },
		{ id: "warm_pad_amaj7", kind: "procedural", name: "Warm Pad (Amaj7)", category: "inst", engine: "warm_pad", defaultNote: 57, params: { chordFreqs: [110.0, 164.81, 220.0, 277.18, 329.63, 415.30], harmonics: 15, detune: 0.0007 }, description: "True 15-harmonic detuned stereo A-major-7 analog pad (ear trainer quirk #1 fix)." },
		{ id: "acoustic_guitar_strum", kind: "procedural", name: "Acoustic Guitar Strum", category: "inst", engine: "ac_guitar", defaultNote: 57, params: { bpm: 108 }, description: "Six-string strummed acoustic guitar chord progression with woody body resonance." },
		{ id: "electric_guitar_crunch", kind: "procedural", name: "Electric Guitar Crunch", category: "inst", engine: "eg_crunch", defaultNote: 45, params: { bpm: 112, drive: 4.2 }, description: "Power-chord crunch guitar with asymmetric overdrive and 4×12 cabinet lowpass." },
		{ id: "brass_stab", kind: "procedural", name: "Brass Section Stabs", category: "inst", engine: "brass", defaultNote: 57, params: { bpm: 110 }, description: "Punchy detuned horn ensemble stabs with bright brass filter bloom." },
		{ id: "string_section", kind: "procedural", name: "String Ensemble Swell", category: "inst", engine: "strings", defaultNote: 57, params: { pitchHz: 220 }, description: "Detuned bowed orchestral string chord with slow attack swell and body warmth." },
		{ id: "piano_grand_chords", kind: "procedural", name: "Grand Piano Chords", category: "inst", engine: "piano", defaultNote: 60, params: { bpm: 104 }, description: "Rich harmonic grand piano chords with hammer transient and natural HF decay." },
		// Multi-stem & Calibration (4)
		{ id: "ear_trainer_4stem_mix", kind: "procedural", name: "Ear Trainer 4-Stem Mix", category: "mix", engine: "ear_trainer_mix", defaultNote: 57, params: { bpm: 110 }, description: "2-bar 110 BPM full mix loop with separable kick, snare, hats, bass, and keys stems." },
		{ id: "pink_noise_cal", kind: "procedural", name: "Pink Noise (Cal)", category: "noise", engine: "pink", params: { gain: 0.9 }, description: "Decorrelated stereo Paul Kellet 7-state pink noise for EQ & room calibration." },
		{ id: "white_noise_cal", kind: "procedural", name: "White Noise (Cal)", category: "noise", engine: "white", params: { gain: 0.22 }, description: "Decorrelated stereo flat-spectrum white noise for impulse/filter testing." },
		{ id: "log_sine_sweep", kind: "procedural", name: "Log Sine Sweep (20–20k)", category: "fx", engine: "sweep", params: { startHz: 20, endHz: 20000, gain: 0.48 }, description: "Smooth logarithmic 20 Hz to 20 kHz sine sweep for analyzer verification." }
	];

	var FACTORY_BY_ID = {};
	for (var fi = 0; fi < FACTORY.length; fi++) {
		FACTORY_BY_ID[FACTORY[fi].id] = FACTORY[fi];
	}

	function getFactory(id) {
		return (typeof id === "string" && FACTORY_BY_ID[id]) ? FACTORY_BY_ID[id] : null;
	}

	function defaultSourceIdForStrip(strip, index) {
		var s = strip || {};
		var name = String(s.name || "").toLowerCase();
		var cat = String(s.cat || "").toLowerCase();
		var idx = typeof index === "number" ? index : (typeof s.id === "number" ? s.id : 0);

		if (name.indexOf("kick") >= 0 || name.indexOf("bd") >= 0) return name.indexOf("808") >= 0 ? "kick_sub808" : "kick_punch";
		if (name.indexOf("snare") >= 0 || name.indexOf("snr") >= 0) return "snare_studio";
		if (name.indexOf("hat") >= 0 || name.indexOf("hh") >= 0) return "hihat_8ths";
		if (name.indexOf("ride") >= 0 || name.indexOf("oh") >= 0) return "ride_cymbal";
		if (name.indexOf("floor") >= 0) return "tom_floor";
		if (name.indexOf("tom") >= 0) return "tom_rack";
		if (name.indexOf("bass") >= 0) return name.indexOf("pick") >= 0 ? "bass_pick_rock" : "bass_fingered";
		if (name.indexOf("vox") >= 0 || name.indexOf("vocal") >= 0) return idx % 2 === 0 ? "vox_lead_soprano" : "vox_lead_tenor";
		if (name.indexOf("choir") >= 0) return "vox_choir_ensemble";
		if (name.indexOf("key") >= 0 || name.indexOf("ep") >= 0) return "keys_epiano";
		if (name.indexOf("piano") >= 0) return "piano_grand_chords";
		if (name.indexOf("pad") >= 0) return "warm_pad_amaj7";
		if (name.indexOf("acoust") >= 0 || name.indexOf("agtr") >= 0) return "acoustic_guitar_strum";
		if (name.indexOf("gtr") >= 0 || name.indexOf("guit") >= 0) return "electric_guitar_crunch";
		if (name.indexOf("brass") >= 0 || name.indexOf("horn") >= 0) return "brass_stab";
		if (name.indexOf("str") >= 0) return "string_section";

		if (cat === "drums") {
			var drumCycle = ["kick_punch", "snare_studio", "hihat_8ths", "tom_rack", "tom_floor", "ride_cymbal"];
			return drumCycle[idx % drumCycle.length];
		}
		if (cat === "bass") return idx % 2 === 0 ? "bass_fingered" : "bass_pick_rock";
		if (cat === "vox") {
			var voxCycle = ["vox_lead_tenor", "vox_lead_soprano", "vox_baritone_spoken", "vox_choir_ensemble"];
			return voxCycle[idx % voxCycle.length];
		}
		if (cat === "inst" || cat === "keys" || cat === "guitar") {
			var instCycle = ["keys_epiano", "acoustic_guitar_strum", "electric_guitar_crunch", "warm_pad_amaj7", "piano_grand_chords", "brass_stab", "string_section"];
			return instCycle[idx % instCycle.length];
		}
		// Realistic default band stage layout when strips are unnamed / cat='none'
		var bandMap = [
			"kick_punch", "snare_studio", "hihat_8ths", "vox_lead_tenor",
			"vox_lead_soprano", "vox_baritone_spoken", "tom_rack", "tom_floor",
			"ride_cymbal", "drum_bus_groove", "bass_fingered", "bass_pick_rock",
			"electric_guitar_crunch", "acoustic_guitar_strum", "keys_epiano", "warm_pad_amaj7",
			"piano_grand_chords", "brass_stab", "string_section", "vox_choir_ensemble",
			"upright_pizz", "bass_sub_synth", "ear_trainer_4stem_mix", "pink_noise_cal"
		];
		return bandMap[Math.abs(idx) % bandMap.length];
	}

	// ---- Individual DSP Synth Engines ----
	function addKickHit(L, R, startSamp, sr, p, amp) {
		var dur = Math.min(L.length - startSamp, Math.round(0.45 * sr));
		if (dur <= 0) return;
		var phase = 0;
		var baseHz = p.baseHz || 48;
		var sweepHz = p.sweepHz || 110;
		var sweepDecay = p.sweepDecay || 34;
		var bodyDecay = p.bodyDecay || 10.5;
		var clickAmp = p.clickAmp != null ? p.clickAmp : 0.24;
		var clickHz = p.clickHz || 2400;
		var drive = p.drive || 1.2;
		for (var i = 0; i < dur; i++) {
			var t = i / sr;
			var f = baseHz + sweepHz * Math.exp(-sweepDecay * t);
			phase += (TWO_PI * f) / sr;
			var body = 0.62 * Math.exp(-bodyDecay * t) * Math.sin(phase);
			var click = clickAmp * Math.exp(-145 * t) * Math.sin(TWO_PI * clickHz * t);
			var sig = Math.tanh((body + click) * drive) * amp * 0.85;
			L[startSamp + i] += sig;
			R[startSamp + i] += sig;
		}
	}

	function addSnareHit(L, R, startSamp, sr, p, noiseBufL, noiseBufR, amp) {
		var dur = Math.min(L.length - startSamp, Math.round(0.32 * sr));
		if (dur <= 0) return;
		var phase = 0;
		var bodyHz = p.bodyHz || 180;
		var bodyDrop = p.bodyDrop || 100;
		var bodyDecay = p.bodyDecay || 16.5;
		var wireDecay = p.wireDecay || 13.0;
		var wireAmp = p.wireAmp != null ? p.wireAmp : 0.34;
		var nLen = noiseBufL.length;
		var prevL = 0;
		var prevR = 0;
		for (var i = 0; i < dur; i++) {
			var t = i / sr;
			var f = bodyHz + bodyDrop * Math.exp(-28 * t);
			phase += (TWO_PI * f) / sr;
			var body = 0.36 * Math.exp(-bodyDecay * t) * Math.sin(phase);
			var nl = noiseBufL[i % nLen];
			var nr = noiseBufR[(i + 97) % nLen];
			var hpL = nl - 0.65 * prevL;
			var hpR = nr - 0.65 * prevR;
			prevL = nl;
			prevR = nr;
			var envW = wireAmp * Math.exp(-wireDecay * t);
			L[startSamp + i] += (body + hpL * envW) * amp;
			R[startSamp + i] += (body + hpR * envW) * amp;
		}
	}

	function addHatHit(L, R, startSamp, sr, durSec, noiseBuf, amp, open) {
		var dur = Math.min(L.length - startSamp, Math.round(durSec * sr));
		if (dur <= 0) return;
		var decay = open ? 11.5 : 56.0;
		var nLen = noiseBuf.length;
		var freqs = [317, 463, 622, 871, 1189, 1613];
		var prev = 0;
		for (var i = 0; i < dur; i++) {
			var t = i / sr;
			var metal = 0;
			for (var k = 0; k < freqs.length; k++) {
				metal += Math.sin(TWO_PI * freqs[k] * 4.2 * t) > 0 ? 0.08 : -0.08;
			}
			var raw = noiseBuf[i % nLen] * 0.72 + metal * 0.45;
			var hp = raw - 0.88 * prev;
			prev = raw;
			var hv = amp * Math.exp(-decay * t) * hp;
			L[startSamp + i] += hv * 0.76;
			R[startSamp + i] += hv * 1.06;
		}
	}

	function addBassNote(L, R, startSamp, durSec, sr, hz, style, amp) {
		var dur = Math.min(L.length - startSamp, Math.max(64, Math.round(durSec * sr)));
		var atk = Math.min(dur, Math.round(0.004 * sr));
		var rel = Math.min(dur, Math.round(0.012 * sr));
		for (var i = 0; i < dur; i++) {
			var t = i / sr;
			var env = Math.exp(-(style === "upright" ? 4.4 : style === "synth" ? 1.8 : 3.0) * t);
			if (i < atk) env *= i / Math.max(1, atk);
			if (i >= dur - rel) env *= (dur - i) / Math.max(1, rel);
			var s = 0;
			if (style === "pick") {
				s = 0.30 * Math.sin(TWO_PI * hz * t)
					+ 0.24 * Math.sin(TWO_PI * hz * 2 * t + 0.3)
					+ 0.16 * Math.sin(TWO_PI * hz * 3 * t + 0.8)
					+ 0.10 * Math.sin(TWO_PI * hz * 4 * t + 1.2)
					+ 0.06 * Math.sin(TWO_PI * hz * 5 * t);
				s += 0.12 * Math.exp(-45 * t) * Math.sin(TWO_PI * 1900 * t);
			} else if (style === "synth") {
				var p1 = (hz * t) % 1;
				var p2 = (hz * 1.004 * t) % 1;
				var saw = (p1 * 2 - 1) * 0.5 + (p2 * 2 - 1) * 0.5;
				s = 0.36 * Math.sin(TWO_PI * hz * 0.5 * t) + 0.28 * saw;
			} else if (style === "upright") {
				s = 0.42 * Math.sin(TWO_PI * hz * t)
					+ 0.18 * Math.exp(-5 * t) * Math.sin(TWO_PI * hz * 2 * t + 0.5)
					+ 0.07 * Math.exp(-12 * t) * Math.sin(TWO_PI * hz * 3 * t)
					+ 0.09 * Math.exp(-65 * t) * Math.sin(TWO_PI * 480 * t);
			} else {
				// fingered
				s = 0.36 * Math.sin(TWO_PI * hz * t)
					+ 0.22 * Math.sin(TWO_PI * hz * 2 * t + 0.4)
					+ 0.11 * Math.sin(TWO_PI * hz * 3 * t + 0.9)
					+ 0.045 * Math.sin(TWO_PI * hz * 4 * t);
			}
			var val = s * env * amp;
			L[startSamp + i] += val;
			R[startSamp + i] += val;
		}
	}

	function renderWarmPad(n, sr, p, amp) {
		var L = new Float32Array(n);
		var R = new Float32Array(n);
		var chord = p.chordFreqs || [110.0, 164.81, 220.0, 277.18, 329.63, 415.30];
		var maxH = p.harmonics || 15;
		var det = p.detune != null ? p.detune : 0.0007;
		var fMin = 1 - det;
		var fMax = 1 + det;
		var maxF = Math.min(14500, sr * 0.44);
		for (var ci = 0; ci < chord.length; ci++) {
			var f0 = chord[ci];
			for (var h = 1; h <= maxH; h++) {
				var fh = f0 * h;
				if (fh > maxF) break;
				var hAmp = (0.12 / Math.pow(h, 0.88)) * Math.exp(-fh / 8500.0) * amp;
				var stepL = (fh * fMin * LUT_SIZE) / sr;
				var stepR = (fh * fMax * LUT_SIZE) / sr;
				var pL = ((0.7 * h + ci * 0.41) * LUT_SCALE) % LUT_SIZE;
				var pR = ((1.3 * h + ci * 0.83) * LUT_SCALE) % LUT_SIZE;
				if (pL < 0) pL += LUT_SIZE;
				if (pR < 0) pR += LUT_SIZE;
				for (var i = 0; i < n; i++) {
					var iL = pL | 0;
					var iR = pR | 0;
					L[i] += hAmp * SIN_LUT[iL];
					R[i] += hAmp * SIN_LUT[iR];
					pL += stepL;
					if (pL >= LUT_SIZE) pL -= LUT_SIZE;
					pR += stepR;
					if (pR >= LUT_SIZE) pR -= LUT_SIZE;
				}
			}
		}
		// Subtle warm breathing amplitude modulation
		var modStep = (0.35 * TWO_PI) / sr;
		for (var j = 0; j < n; j++) {
			var mod = (0.92 + 0.08 * fastSin(modStep * j)) * 0.85;
			L[j] *= mod;
			R[j] *= mod;
		}
		return { left: L, right: R };
	}

	// Parallel 4-formant resonant vocal tract filter bank with smooth vowel morphing
	function renderFormantVoice(n, sr, p, seed, amp, pan) {
		var rng = makeRng(seed);
		var breathNoise = whiteBuf(n, seed + 71);
		var basePitch = p.pitchHz || 220;
		var vowels = Array.isArray(p.vowels) && p.vowels.length > 0 ? p.vowels : ["a", "e", "i", "o", "u"];
		var fShift = p.formantShift || 1.0;
		var vibHz = p.vibratoHz != null ? p.vibratoHz : 5.4;
		var vibCents = p.vibratoCents != null ? p.vibratoCents : 22;
		var breath = p.breathiness != null ? p.breathiness : 0.14;
		var melody = Array.isArray(p.melodySemis) && p.melodySemis.length > 0 ? p.melodySemis : [0];
		var spoken = Boolean(p.spoken);

		// 4 parallel 2-pole resonators state (control-rate coeff update every 8 samples)
		var y1_0 = 0, y1_1 = 0, y1_2 = 0, y1_3 = 0;
		var y2_0 = 0, y2_1 = 0, y2_2 = 0, y2_3 = 0;
		var fCur = [600, 1200, 2500, 3400];
		var bwCur = [80, 90, 120, 160];
		var gCur = [1.0, 0.6, 0.3, 0.15];
		var rC = [0.99, 0.99, 0.99, 0.99];
		var a1C = [0, 0, 0, 0];
		var a2C = [0, 0, 0, 0];
		var glotPhase = rng();

		var L = new Float32Array(n);
		var R = new Float32Array(n);
		var panRad = ((clamp(pan || 0, -1, 1) + 1) * Math.PI) / 4;
		var gl = Math.cos(panRad) * Math.SQRT2 * 0.7;
		var gr = Math.sin(panRad) * Math.SQRT2 * 0.7;
		var segLen = Math.max(1, n / vowels.length);
		var CTRL = 8;
		var smooth = 1 - Math.exp(-CTRL / (0.045 * sr));
		var pitch = basePitch;
		var syllEnv = 1;
		var invSr = 1 / sr;
		var vibScale = vibCents / 1200;

		for (var i = 0; i < n; i++) {
			if ((i & 7) === 0) {
				var t = i * invSr;
				var vPos = i / segLen;
				var vIdx = Math.min(vowels.length - 1, vPos | 0);
				var vFrac = vPos - vIdx;
				var vSpec = VOWELS[String(vowels[vIdx] || "a").toLowerCase()] || VOWELS.a;
				var mIdx = Math.min(melody.length - 1, ((i / n) * melody.length) | 0);
				var semi = melody[mIdx] || 0;
				var spokenContour = spoken ? (-2.0 * vFrac + 0.6 * fastSin(TWO_PI * 1.4 * t)) : 0;
				var vib = vibScale * fastSin(TWO_PI * vibHz * t);
				pitch = basePitch * Math.pow(2, (semi + spokenContour) / 12 + vib);
				syllEnv = spoken
					? Math.min(1, vFrac / 0.08) * Math.min(1, (1 - vFrac) / 0.14)
					: 0.72 + 0.28 * fastSin(Math.PI * clamp(vFrac, 0.02, 0.98));
				for (var k = 0; k < 4; k++) {
					var targetF = clamp(vSpec.f[k] * fShift, 120, sr * 0.42);
					fCur[k] += (targetF - fCur[k]) * smooth;
					bwCur[k] += (vSpec.bw[k] - bwCur[k]) * smooth;
					gCur[k] += (vSpec.g[k] - gCur[k]) * smooth;
					var rVal = Math.exp((-Math.PI * bwCur[k]) * invSr);
					rC[k] = rVal;
					a1C[k] = -2 * rVal * Math.cos(TWO_PI * fCur[k] * invSr);
					a2C[k] = rVal * rVal;
				}
			}

			glotPhase += pitch * invSr;
			if (glotPhase >= 1) glotPhase -= 1;

			var u = glotPhase;
			var glot;
			if (u < 0.42) {
				glot = 0.5 * (1 - fastSin(Math.PI * 0.5 + (Math.PI * u) / 0.42));
			} else if (u < 0.60) {
				glot = fastSin(Math.PI * 0.5 + (Math.PI * (u - 0.42)) / 0.36);
			} else {
				glot = 0;
			}
			var exc = (glot - 0.35) * 1.6 + breathNoise[i] * breath * (0.4 + 0.6 * (glot < 0 ? -glot : glot));

			var y0 = (1 - rC[0]) * exc - a1C[0] * y1_0 - a2C[0] * y2_0; y2_0 = y1_0; y1_0 = y0;
			var y1v = (1 - rC[1]) * exc - a1C[1] * y1_1 - a2C[1] * y2_1; y2_1 = y1_1; y1_1 = y1v;
			var y2v = (1 - rC[2]) * exc - a1C[2] * y1_2 - a2C[2] * y2_2; y2_2 = y1_2; y1_2 = y2v;
			var y3v = (1 - rC[3]) * exc - a1C[3] * y1_3 - a2C[3] * y2_3; y2_3 = y1_3; y1_3 = y3v;
			var sig = y0 * gCur[0] + y1v * gCur[1] + y2v * gCur[2] + y3v * gCur[3];
			var out = Math.tanh(sig * 0.85) * syllEnv * amp * 0.72;
			L[i] = out * gl;
			R[i] = out * gr;
		}
		return { left: L, right: R };
	}

	// Ear trainer 2-bar 110 BPM separable stems (fixes quirk #16: no kick+snare collision, hats separate!)
	function renderEarTrainerStems(opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var sr = Math.max(8000, Math.round(o.sampleRate || 48000));
		var bpm = Number(o.bpm) || 110;
		var seed = o.seed === undefined ? 101 : o.seed;
		var includePad = o.includePad !== false;
		var stepSec = (60 / bpm) * 0.5; // 8th note
		var defaultLoopSec = stepSec * 16; // 2 bars
		var targetDur = Math.max(0.25, Number(o.durationSec) || defaultLoopSec);
		var targetN = Math.round(targetDur * sr);
		var fadeN = Math.min(Math.floor(targetN * 0.12), Math.round(0.05 * sr));
		var rawN = targetN + fadeN;

		var pinkL = includePad ? pinkBuf(rawN, seed) : new Float32Array(rawN);
		var pinkR = includePad ? pinkBuf(rawN, seed + 500) : new Float32Array(rawN);
		var padRaw = includePad
			? renderWarmPad(rawN, sr, { chordFreqs: [110.0, 164.81, 220.0, 277.18, 329.63, 415.30], harmonics: 15, detune: 0.0007 }, 1.0)
			: { left: new Float32Array(rawN), right: new Float32Array(rawN) };

		var kickL = new Float32Array(rawN), kickR = new Float32Array(rawN);
		var snareL = new Float32Array(rawN), snareR = new Float32Array(rawN);
		var hatsL = new Float32Array(rawN), hatsR = new Float32Array(rawN);
		var bassL = new Float32Array(rawN), bassR = new Float32Array(rawN);
		var keysL = new Float32Array(rawN), keysR = new Float32Array(rawN);

		var noiseL = whiteBuf(Math.round(sr * 0.4), seed + 201);
		var noiseR = whiteBuf(Math.round(sr * 0.4), seed + 301);
		var hatNoise = whiteBuf(Math.round(sr * 0.2), seed + 401);

		var totalSteps = Math.max(1, Math.ceil(rawN / (stepSec * sr)));
		for (var step = 0; step < totalSteps; step++) {
			var start = Math.round(step * stepSec * sr);
			if (start >= rawN) break;
			var sMod = step % 8;
			// Quirk #16 fix: kick on beats 1, 2&, 3 (0, 3, 4); snare on beats 2, 4 (2, 6) — zero overlap!
			if (sMod === 0 || sMod === 3 || sMod === 4) {
				addKickHit(kickL, kickR, start, sr, { baseHz: 42, sweepHz: 105, sweepDecay: 34, bodyDecay: 11.5, clickAmp: 0.22 }, 0.92);
			}
			if (sMod === 2 || sMod === 6) {
				addSnareHit(snareL, snareR, start, sr, { bodyHz: 105, bodyDrop: 90, bodyDecay: 17, wireDecay: 14.5, wireAmp: 0.30 }, noiseL, noiseR, 0.92);
			}
			addHatHit(hatsL, hatsR, start, sr, sMod === 7 ? 0.14 : 0.065, hatNoise, sMod % 2 === 0 ? 0.16 : 0.10, sMod === 7);
		}

		if (includePad) {
			var bassEvents = [
				[0, 55.0, 0.42], [3, 55.0, 0.22], [4, 82.41, 0.42], [7, 73.42, 0.22],
				[8, 55.0, 0.42], [11, 55.0, 0.22], [12, 65.41, 0.42], [14, 82.41, 0.35]
			];
			var totalBars2 = Math.max(1, Math.ceil(totalSteps / 16));
			for (var rep = 0; rep < totalBars2; rep++) {
				for (var bi = 0; bi < bassEvents.length; bi++) {
					var ev = bassEvents[bi];
					var bStart = Math.round((rep * 16 + ev[0]) * stepSec * sr);
					if (bStart < rawN) addBassNote(bassL, bassR, bStart, ev[2], sr, ev[1], "fingered", 0.92);
				}
			}
			for (var i = 0; i < rawN; i++) {
				keysL[i] = padRaw.left[i] * 0.46;
				keysR[i] = padRaw.right[i] * 0.46;
			}
		}

		function finish(l, r) {
			return crossfadeLoop(l, r, fadeN);
		}
		var kick = finish(kickL, kickR);
		var snare = finish(snareL, snareR);
		var hats = finish(hatsL, hatsR);
		var bass = finish(bassL, bassR);
		var keys = finish(keysL, keysR);
		var pink = finish(pinkL, pinkR);
		var synth = finish(padRaw.left, padRaw.right);

		var n = kick.left.length;
		var drumsL = new Float32Array(n), drumsR = new Float32Array(n);
		var mixL = new Float32Array(n), mixR = new Float32Array(n);
		for (var j = 0; j < n; j++) {
			drumsL[j] = kick.left[j] + snare.left[j] + hats.left[j];
			drumsR[j] = kick.right[j] + snare.right[j] + hats.right[j];
			mixL[j] = (drumsL[j] + bass.left[j] + keys.left[j]) * 0.72;
			mixR[j] = (drumsR[j] + bass.right[j] + keys.right[j]) * 0.72;
		}

		return {
			kick: kick,
			snare: snare,
			hats: hats,
			bass: bass,
			keys: keys,
			drums: { left: drumsL, right: drumsR },
			mix: { left: mixL, right: mixR },
			pink: pink,
			synth: synth,
			sampleRate: sr,
			durationSec: n / sr
		};
	}

	function renderCustomSynth(n, sr, p, seed, amp) {
		var L = new Float32Array(n);
		var R = new Float32Array(n);
		var wave = String(p.waveform || "saw").toLowerCase();
		var f0 = p.pitchHz || 220;
		var harms = Array.isArray(p.harmonics) ? p.harmonics : [1, 0.5, 0.25, 0.125];
		var atk = Math.max(0.001, (p.attackMs || 12) * 0.001);
		var dec = Math.max(0.005, (p.decayMs || 180) * 0.001);
		var sus = clamp(p.sustain != null ? p.sustain : 0.65, 0, 1);
		var rel = Math.max(0.01, (p.releaseMs || 160) * 0.001);
		var pat = Array.isArray(p.pattern) && p.pattern.length > 0 ? p.pattern : [0];
		var noteDur = Math.max(0.15, n / sr / pat.length);
		var rng = makeRng(seed);
		var det = 0.0025;

		for (var pi = 0; pi < pat.length; pi++) {
			var start = Math.floor(pi * noteDur * sr);
			var len = Math.min(n - start, Math.round(noteDur * sr));
			var semi = Number(pat[pi]) || 0;
			var f = f0 * Math.pow(2, semi / 12);
			var phOff = rng() * TWO_PI;
			for (var i = 0; i < len; i++) {
				var t = i / sr;
				var env;
				if (t < atk) env = t / atk;
				else if (t < atk + dec) env = 1 - (1 - sus) * ((t - atk) / dec);
				else if (t < noteDur - rel) env = sus;
				else env = sus * Math.max(0, (noteDur - t) / rel);

				var sL = 0, sR = 0;
				if (wave === "sine") {
					sL = Math.sin(TWO_PI * f * t + phOff);
					sR = Math.sin(TWO_PI * f * (1 + det * 0.3) * t + phOff + 0.15);
				} else if (wave === "square") {
					sL = Math.sin(TWO_PI * f * t) >= 0 ? 0.55 : -0.55;
					sR = Math.sin(TWO_PI * f * (1 + det) * t + 0.2) >= 0 ? 0.55 : -0.55;
				} else if (wave === "triangle") {
					sL = (2 / Math.PI) * Math.asin(Math.sin(TWO_PI * f * t));
					sR = (2 / Math.PI) * Math.asin(Math.sin(TWO_PI * f * (1 + det) * t + 0.15));
				} else {
					for (var h = 0; h < harms.length; h++) {
						var fh = f * (h + 1);
						if (fh >= sr * 0.44) break;
						var ha = Number(harms[h]) || 0;
						sL += ha * Math.sin(TWO_PI * fh * (1 - det * 0.5) * t + h * 0.4);
						sR += ha * Math.sin(TWO_PI * fh * (1 + det * 0.5) * t + h * 0.9);
					}
					sL *= 0.48;
					sR *= 0.48;
				}
				L[start + i] += sL * env * amp * 0.5;
				R[start + i] += sR * env * amp * 0.5;
			}
		}
		var cut = Number(p.cutoffHz) || 4800;
		applyLp(L, cut, sr);
		applyLp(R, cut, sr);
		return { left: L, right: R };
	}

	function renderProcedural(spec, n, sr, seed, opts) {
		var p = spec.params || {};
		var eng = spec.engine || "warm_pad";
		var vel = clamp(opts && typeof opts.velocity === "number" ? opts.velocity : 0.85, 0.05, 1.5);
		var L = new Float32Array(n);
		var R = new Float32Array(n);
		var durSec = n / sr;

		if (eng === "ear_trainer_mix") {
			var stems = renderEarTrainerStems({ durationSec: durSec, sampleRate: sr, seed: seed, bpm: p.bpm || 110 });
			var len = Math.min(n, stems.mix.left.length);
			for (var ei = 0; ei < len; ei++) {
				L[ei] = stems.mix.left[ei] * vel;
				R[ei] = stems.mix.right[ei] * vel;
			}
			return { left: L, right: R };
		}

		if (eng === "drum_bus") {
			var ds = renderEarTrainerStems({ durationSec: durSec, sampleRate: sr, seed: seed, bpm: p.bpm || 110, includePad: false });
			var dLen = Math.min(n, ds.drums.left.length);
			for (var di = 0; di < dLen; di++) {
				L[di] = ds.drums.left[di] * vel;
				R[di] = ds.drums.right[di] * vel;
			}
			return { left: L, right: R };
		}

		if (eng === "kick") {
			var pat = p.pattern || [0, 0.5, 1.0, 1.5];
			var kCycle = Math.max(2.0, pat[pat.length - 1] + 0.5);
			var kBase = resolvePitchHz(p, opts, p.baseHz || 48);
			for (var kt = 0; kt < durSec; kt += kCycle) {
				for (var ki = 0; ki < pat.length; ki++) {
					var ks = Math.round((kt + pat[ki]) * sr);
					if (ks < n) addKickHit(L, R, ks, sr, { ...p, baseHz: kBase }, vel);
				}
			}
			softEdgeFade(L, R, sr, 4);
			return { left: L, right: R };
		}

		if (eng === "snare") {
			var sPat = p.pattern || [0.5, 1.5];
			var sCycle = Math.max(2.0, sPat[sPat.length - 1] + 0.5);
			var snL = whiteBuf(Math.round(sr * 0.35), seed + 19);
			var snR = whiteBuf(Math.round(sr * 0.35), seed + 119);
			for (var st = 0; st < durSec; st += sCycle) {
				for (var si = 0; si < sPat.length; si++) {
					var ss = Math.round((st + sPat[si]) * sr);
					if (ss < n) addSnareHit(L, R, ss, sr, p, snL, snR, vel);
				}
			}
			softEdgeFade(L, R, sr, 4);
			return { left: L, right: R };
		}

		if (eng === "hihat") {
			var hStep = (60 / (p.bpm || 112)) * 0.5;
			var hn = whiteBuf(Math.round(sr * 0.2), seed + 37);
			for (var hs = 0; hs * hStep < durSec; hs++) {
				var hStart = Math.round(hs * hStep * sr);
				var open = p.openEvery ? (hs % p.openEvery === p.openEvery - 1) : false;
				addHatHit(L, R, hStart, sr, open ? 0.16 : 0.065, hn, (hs % 2 === 0 ? p.brightAmp || 0.24 : (p.brightAmp || 0.24) * 0.62) * vel, open);
			}
			applyHp(L, 3800, sr);
			applyHp(R, 3800, sr);
			softEdgeFade(L, R, sr, 4);
			return { left: L, right: R };
		}

		if (eng === "ride") {
			var rStep = 60 / (p.bpm || 112);
			var rn = whiteBuf(Math.round(sr * 0.5), seed + 53);
			var bellHz = p.bellHz || 3420;
			for (var rs = 0; rs * rStep < durSec; rs++) {
				var rStart = Math.round(rs * rStep * sr);
				var rDur = Math.min(n - rStart, Math.round(0.75 * sr));
				for (var ri = 0; ri < rDur; ri++) {
					var rt = ri / sr;
					var ping = Math.exp(-9.5 * rt) * (0.22 * Math.sin(TWO_PI * bellHz * rt) + 0.14 * Math.sin(TWO_PI * bellHz * 1.49 * rt) + 0.08 * Math.sin(TWO_PI * bellHz * 2.13 * rt));
					var wash = Math.exp(-4.2 * rt) * 0.18 * rn[ri % rn.length];
					L[rStart + ri] += (ping * 0.9 + wash * 0.85) * vel;
					R[rStart + ri] += (ping * 1.05 + wash * 1.1) * vel;
				}
			}
			applyHp(L, p.washHpHz || 4200, sr);
			applyHp(R, p.washHpHz || 4200, sr);
			softEdgeFade(L, R, sr, 4);
			return { left: L, right: R };
		}

		if (eng === "tom") {
			var tStep = p.hitRate || 0.55;
			var tBase = resolvePitchHz(p, opts, p.baseHz || 110);
			for (var ts = 0; ts * tStep < durSec; ts++) {
				var tStart = Math.round(ts * tStep * sr);
				var tDur = Math.min(n - tStart, Math.round(0.6 * sr));
				var tPh = 0;
				var hitAmp = (ts % 2 === 0 ? 0.72 : 0.52) * vel;
				for (var ti = 0; ti < tDur; ti++) {
					var tt = ti / sr;
					var tf = tBase + (p.sweepHz || 55) * Math.exp(-22 * tt);
					tPh += (TWO_PI * tf) / sr;
					var sig = hitAmp * Math.exp(-(p.decay || 6.0) * tt) * (Math.sin(tPh) + 0.22 * Math.sin(tPh * 1.58) * Math.exp(-10 * tt));
					L[tStart + ti] += sig * (ts % 2 === 0 ? 0.9 : 1.0);
					R[tStart + ti] += sig * (ts % 2 === 0 ? 1.0 : 0.9);
				}
			}
			softEdgeFade(L, R, sr, 4);
			return { left: L, right: R };
		}

		if (eng === "bass") {
			var bStyle = p.style || "fingered";
			var root = resolvePitchHz(p, opts, 55.0);
			var bStep = (60 / 110) * 0.5;
			var bLine = [[0, 1.0, 0.42], [3, 1.0, 0.22], [4, 1.498, 0.42], [7, 1.335, 0.22], [8, 1.0, 0.42], [11, 1.0, 0.22], [12, 1.189, 0.42], [14, 1.498, 0.35]];
			var bTot = Math.ceil(durSec / (bStep * 16));
			for (var br = 0; br < bTot; br++) {
				for (var bi = 0; bi < bLine.length; bi++) {
					var ev = bLine[bi];
					var bs = Math.round((br * 16 + ev[0]) * bStep * sr);
					if (bs < n) addBassNote(L, R, bs, ev[2], sr, root * ev[1], bStyle, vel);
				}
			}
			var cutHz = p.cutoffHz || 900;
			applyLp(L, cutHz, sr);
			applyLp(R, cutHz, sr);
			if (p.drive && p.drive > 1.05) {
				var drv = p.drive;
				for (var bv = 0; bv < n; bv++) {
					L[bv] = Math.tanh(L[bv] * drv) / drv * 1.35;
					R[bv] = Math.tanh(R[bv] * drv) / drv * 1.35;
				}
			}
			softEdgeFade(L, R, sr, 5);
			return { left: L, right: R };
		}

		if (eng === "formant_voice" || eng === "voice") {
			var vPitch = resolvePitchHz(p, opts, p.pitchHz || 220);
			var vRes = renderFormantVoice(n, sr, { ...p, pitchHz: vPitch }, seed, vel, 0);
			softEdgeFade(vRes.left, vRes.right, sr, 10);
			return vRes;
		}

		if (eng === "choir") {
			var cRoot = resolvePitchHz(p, opts, p.pitchHz || 220);
			var chord = [1.0, 1.2599, 1.4983, 1.8877]; // maj7 voicing
			var pans = [-0.75, -0.25, 0.25, 0.75];
			var shifts = [0.94, 1.02, 1.08, 1.16];
			for (var cv = 0; cv < chord.length; cv++) {
				var vr = renderFormantVoice(n, sr, {
					pitchHz: cRoot * chord[cv] * (1 + (cv - 1.5) * 0.0025),
					vowels: p.vowels || ["a", "o", "u", "a"],
					formantShift: (p.formantShift || 1.0) * shifts[cv],
					vibratoHz: (p.vibratoHz || 5.0) + cv * 0.22,
					vibratoCents: 18,
					breathiness: p.breathiness || 0.24,
					melodySemis: [0]
				}, seed + cv * 31, vel * 0.42, pans[cv]);
				for (var ci = 0; ci < n; ci++) {
					L[ci] += vr.left[ci];
					R[ci] += vr.right[ci];
				}
			}
			softEdgeFade(L, R, sr, 25);
			return { left: L, right: R };
		}

		if (eng === "warm_pad") {
			var wp = renderWarmPad(n, sr, p, vel);
			softEdgeFade(wp.left, wp.right, sr, 18);
			return wp;
		}

		if (eng === "epiano" || eng === "piano") {
			var isEp = eng === "epiano";
			var stepS = 60 / (p.bpm || (isEp ? 108 : 104)) * 2;
			var chords = [
				[220.0, 277.18, 329.63, 415.30], // Amaj7
				[196.0, 246.94, 293.66, 369.99], // Gmaj7
				[174.61, 220.0, 261.63, 329.63], // Fmaj7
				[164.81, 207.65, 246.94, 329.63] // E7-ish
			];
			var atkSamp = Math.max(1, Math.round((isEp ? 0.008 : 0.004) * sr));
			var d1 = Math.exp(-1.4 / sr), d2 = Math.exp(-2.8 / sr), d3 = Math.exp(-4.6 / sr), d4 = Math.exp(-6.8 / sr);
			var dEp = Math.exp(-1.5 / sr), dEp2 = Math.exp(-3.5 / sr), dTine = Math.exp(-9.5 / sr);
			var tremStep = (TWO_PI * 4.2) / sr;
			for (var cp = 0; cp * stepS < durSec; cp++) {
				var cStart = Math.round(cp * stepS * sr);
				var cLen = Math.min(n - cStart, Math.round(stepS * sr));
				var notes = chords[cp % chords.length];
				for (var ni = 0; ni < notes.length; ni++) {
					var f = notes[ni];
					var panC = (ni / (notes.length - 1)) * 0.7 - 0.35;
					var gl = Math.cos(((panC + 1) * Math.PI) / 4) * vel;
					var gr = Math.sin(((panC + 1) * Math.PI) / 4) * vel;
					var w1 = (TWO_PI * f) / sr;
					var w2 = w1 * 2, w3 = w1 * 3, w4 = w1 * 4;
					if (isEp) {
						var eMain = 1, eH2 = 0.09, eTn = 0.25;
						for (var i = 0; i < cLen; i++) {
							var atk = i < atkSamp ? i / atkSamp : 1;
							var tine = fastSin(w3 * i) * eTn;
							var trem = 0.85 + 0.15 * fastSin(tremStep * (cStart + i));
							var val = (fastSin(w1 * i + tine) * 0.28 + fastSin(w2 * i) * eH2) * eMain * atk * trem;
							eMain *= dEp; eH2 *= dEp2; eTn *= dTine;
							L[cStart + i] += val * gl;
							R[cStart + i] += val * gr;
						}
					} else {
						var p1 = 0.24, p2 = 0.12, p3 = 0.06, p4 = 0.03;
						for (var j = 0; j < cLen; j++) {
							var atkP = j < atkSamp ? j / atkSamp : 1;
							var valP = (p1 * fastSin(w1 * j) + p2 * fastSin(w2 * j) + p3 * fastSin(w3 * j) + p4 * fastSin(w4 * j)) * atkP;
							p1 *= d1; p2 *= d2; p3 *= d3; p4 *= d4;
							L[cStart + j] += valP * gl;
							R[cStart + j] += valP * gr;
						}
					}
				}
			}
			softEdgeFade(L, R, sr, 8);
			return { left: L, right: R };
		}

		if (eng === "ac_guitar") {
			var gStep = 60 / (p.bpm || 108);
			var gChords = [
				[110.0, 164.81, 220.0, 277.18, 329.63, 440.0],
				[146.83, 220.0, 293.66, 369.99, 440.0],
				[164.81, 207.65, 246.94, 329.63, 415.30]
			];
			var rngG = makeRng(seed + 13);
			var gMaxF = sr * 0.42;
			var gAtkS = Math.max(1, Math.round(0.0025 * sr));
			for (var gs = 0; gs * gStep < durSec; gs++) {
				var gNotes = gChords[Math.floor(gs / 2) % gChords.length];
				var gBase = Math.round(gs * gStep * sr);
				for (var gi = 0; gi < gNotes.length; gi++) {
					var sStart = gBase + Math.round(gi * 0.014 * sr);
					if (sStart >= n) continue;
					var sLen = Math.min(n - sStart, Math.round(0.95 * sr));
					var gf = gNotes[gi];
					var ph0 = rngG() * 0.5;
					var strAmp = (gs % 2 === 0 ? 0.14 : 0.10) * vel;
					var gainL = strAmp * (0.9 + (gi % 2) * 0.15);
					var gainR = strAmp * (1.05 - (gi % 2) * 0.15);
					for (var h = 1; h <= 6; h++) {
						var hf = gf * h;
						if (hf > gMaxF) break;
						var hAmp = 1 / Math.pow(h, 1.05);
						var dStep = Math.exp(-(2.1 + h * 1.45) / sr);
						var pStep = (hf * LUT_SIZE) / sr;
						var pos = (ph0 * h * LUT_SCALE) % LUT_SIZE;
						if (pos < 0) pos += LUT_SIZE;
						var env = hAmp;
						for (var j = 0; j < sLen; j++) {
							var atkG = j < gAtkS ? (j / gAtkS) : 1;
							var sv = SIN_LUT[pos | 0] * env * atkG;
							L[sStart + j] += sv * gainL;
							R[sStart + j] += sv * gainR;
							env *= dStep;
							pos += pStep;
							if (pos >= LUT_SIZE) pos -= LUT_SIZE;
						}
					}
				}
			}
			applyLp(L, 6200, sr);
			applyLp(R, 6200, sr);
			softEdgeFade(L, R, sr, 6);
			return { left: L, right: R };
		}

		if (eng === "eg_crunch") {
			var eStep = 60 / (p.bpm || 112);
			var riffs = [110.0, 110.0, 130.81, 146.83, 110.0, 110.0, 164.81, 146.83];
			var drv = p.drive || 4.2;
			var biasT = Math.tanh(0.15);
			for (var es = 0; es * eStep < durSec; es++) {
				var eStart = Math.round(es * eStep * sr);
				var eLen = Math.min(n - eStart, Math.round(eStep * 0.92 * sr));
				var ef = riffs[es % riffs.length];
				var eAtk = Math.max(1, Math.round(0.004 * sr));
				var eDec = Math.exp(-2.8 / sr);
				var eEnv = 1;
				for (var ei = 0; ei < eLen; ei++) {
					var et = ei / sr;
					var env = (ei < eAtk ? ei / eAtk : 1) * eEnv;
					eEnv *= eDec;
					var rawL = (((ef * 0.9985 * et) % 1) * 2 - 1 + ((ef * 1.4983 * 0.9985 * et) % 1) * 2 - 1 + ((ef * 2 * 0.9985 * et) % 1) * 2 - 1) * 0.25;
					var rawR = (((ef * 1.0015 * et) % 1) * 2 - 1 + ((ef * 1.4983 * 1.0015 * et) % 1) * 2 - 1 + ((ef * 2 * 1.0015 * et) % 1) * 2 - 1) * 0.25;
					L[eStart + ei] += (Math.tanh(rawL * drv + 0.15) - biasT) * 0.42 * env * vel;
					R[eStart + ei] += (Math.tanh(rawR * drv + 0.15) - biasT) * 0.42 * env * vel;
				}
			}
			applyHp(L, 110, sr);
			applyHp(R, 110, sr);
			applyLp(L, 3800, sr);
			applyLp(R, 3800, sr);
			softEdgeFade(L, R, sr, 6);
			return { left: L, right: R };
		}

		if (eng === "brass") {
			var brStep = (60 / (p.bpm || 110)) * 2;
			var brChord = [220.0, 277.18, 329.63, 440.0];
			var brMaxF = sr * 0.42;
			for (var bs2 = 0; bs2 * brStep < durSec; bs2++) {
				var bSt = Math.round(bs2 * brStep * sr);
				var bLn = Math.min(n - bSt, Math.round(0.45 * sr));
				var vBufL = new Float32Array(bLn);
				var vBufR = new Float32Array(bLn);
				for (var k = 0; k < brChord.length; k++) {
					var bf = brChord[k];
					for (var h = 1; h <= 8; h++) {
						if (bf * h > brMaxF) break;
						var bAmp = Math.exp(-h * 0.22) / h;
						var pStepL = (bf * 0.998 * h * LUT_SIZE) / sr;
						var pStepR = (bf * 1.002 * h * LUT_SIZE) / sr;
						var posL = (k * LUT_SCALE) % LUT_SIZE;
						var posR = (k * 1.3 * LUT_SCALE) % LUT_SIZE;
						for (var bi2 = 0; bi2 < bLn; bi2++) {
							vBufL[bi2] += bAmp * SIN_LUT[posL | 0];
							vBufR[bi2] += bAmp * SIN_LUT[posR | 0];
							posL += pStepL; if (posL >= LUT_SIZE) posL -= LUT_SIZE;
							posR += pStepR; if (posR >= LUT_SIZE) posR -= LUT_SIZE;
						}
					}
				}
				var brAtk = Math.max(1, Math.round(0.025 * sr));
				var brBloom = Math.max(1, Math.round(0.06 * sr));
				var brDec = Math.exp(-3.6 / sr);
				var brEnv = 1;
				for (var bi3 = 0; bi3 < bLn; bi3++) {
					var env = (bi3 < brAtk ? bi3 / brAtk : 1) * brEnv;
					var bloom = bi3 < brBloom ? bi3 / brBloom : 1;
					brEnv *= brDec;
					L[bSt + bi3] += Math.tanh(vBufL[bi3] * bloom * 0.22) * env * vel * 0.7;
					R[bSt + bi3] += Math.tanh(vBufR[bi3] * bloom * 0.22) * env * vel * 0.7;
				}
			}
			applyLp(L, 4200, sr);
			applyLp(R, 4200, sr);
			softEdgeFade(L, R, sr, 6);
			return { left: L, right: R };
		}

		if (eng === "strings") {
			var stRoot = resolvePitchHz(p, opts, p.pitchHz || 220);
			var stNotes = [stRoot * 0.5, stRoot, stRoot * 1.1892, stRoot * 1.4983];
			var stMaxF = sr * 0.42;
			var swellEnv = new Float32Array(n);
			var swAtk = Math.max(1, Math.round(0.35 * sr));
			for (var swj = 0; swj < n; swj++) {
				swellEnv[swj] = (swj < swAtk ? swj / swAtk : 1) * (0.9 + 0.1 * fastSin((TWO_PI * 0.5 * swj) / sr));
			}
			for (var sn = 0; sn < stNotes.length; sn++) {
				var sf = stNotes[sn];
				for (var dv = -1; dv <= 1; dv++) {
					var dDet = 1 + dv * 0.0038;
					var doL = dv <= 0;
					var doR = dv >= 0;
					for (var h = 1; h <= 9; h++) {
						var shf = sf * dDet * h;
						if (sf * h > stMaxF) break;
						var hA = (0.045 / Math.pow(h, 1.05)) * vel;
						var pStepS = (shf * LUT_SIZE) / sr;
						var posS = (((sn * 3 + dv + h) * 0.73) * LUT_SCALE) % LUT_SIZE;
						if (posS < 0) posS += LUT_SIZE;
						var vibStep = (5.2 + sn * 0.2) * TWO_PI / sr;
						var vibMod = shf * 0.00004 * LUT_SIZE / sr;
						for (var i = 0; i < n; i++) {
							var val = hA * swellEnv[i] * SIN_LUT[posS | 0];
							if (doL) L[i] += val;
							if (doR) R[i] += val;
							posS += pStepS + vibMod * fastSin(vibStep * i);
							if (posS >= LUT_SIZE) posS -= LUT_SIZE;
							else if (posS < 0) posS += LUT_SIZE;
						}
					}
				}
			}
			applyLp(L, 5200, sr);
			applyLp(R, 5200, sr);
			softEdgeFade(L, R, sr, 35);
			return { left: L, right: R };
		}

		if (eng === "pink") {
			var pL = pinkBuf(n, seed);
			var pR = pinkBuf(n, seed + 500);
			var pGain = (p.gain != null ? p.gain : 0.9) * vel;
			for (var pi = 0; pi < n; pi++) {
				L[pi] = pL[pi] * pGain;
				R[pi] = pR[pi] * pGain;
			}
			softEdgeFade(L, R, sr, 6);
			return { left: L, right: R };
		}

		if (eng === "white") {
			var wL = whiteBuf(n, seed);
			var wR = whiteBuf(n, seed + 500);
			var wGain = (p.gain != null ? p.gain : 0.22) * vel;
			for (var wi = 0; wi < n; wi++) {
				L[wi] = wL[wi] * wGain;
				R[wi] = wR[wi] * wGain;
			}
			softEdgeFade(L, R, sr, 6);
			return { left: L, right: R };
		}

		if (eng === "sweep") {
			var f1 = Math.max(10, p.startHz || 20);
			var f2 = Math.min(sr * 0.46, p.endHz || 20000);
			var sGain = (p.gain != null ? p.gain : 0.48) * vel;
			var T = Math.max(0.05, n / sr);
			var kLog = Math.log(f2 / f1);
			for (var swi = 0; swi < n; swi++) {
				var ts2 = swi / sr;
				var ph2 = TWO_PI * f1 * T * (Math.exp((kLog * ts2) / T) - 1) / kLog;
				var sv = Math.sin(ph2) * sGain;
				L[swi] = sv;
				R[swi] = sv;
			}
			softEdgeFade(L, R, sr, 6);
			return { left: L, right: R };
		}

		// Default custom synth engine
		return renderCustomSynth(n, sr, p, seed, vel);
	}

	function resampleLinearStereo(srcL, srcR, outN, rate, loopCfg) {
		var sLen = srcL.length;
		var outL = new Float32Array(outN);
		var outR = new Float32Array(outN);
		if (sLen === 0) return { left: outL, right: outR };
		var loopEnabled = Boolean(loopCfg && loopCfg.enabled);
		var loopStart = loopEnabled ? clamp(Math.round((loopCfg.start || 0) * sLen), 0, Math.max(0, sLen - 2)) : 0;
		var loopEnd = loopEnabled ? clamp(Math.round((loopCfg.end != null ? loopCfg.end : 1) * sLen), loopStart + 1, sLen) : sLen;
		var loopLen = Math.max(1, loopEnd - loopStart);

		for (var i = 0; i < outN; i++) {
			var pos = i * rate;
			if (loopEnabled && pos >= loopEnd) {
				pos = loopStart + ((pos - loopStart) % loopLen);
			}
			if (pos >= sLen - 1) {
				if (!loopEnabled) break;
				pos = pos % sLen;
			}
			var i0 = Math.floor(pos);
			var i1 = Math.min(sLen - 1, i0 + 1);
			var frac = pos - i0;
			outL[i] = srcL[i0] + (srcL[i1] - srcL[i0]) * frac;
			outR[i] = srcR[i0] + (srcR[i1] - srcR[i0]) * frac;
		}
		return { left: outL, right: outR };
	}

	function extractStereoBuffer(spec) {
		if (spec.left && spec.right) return { left: spec.left, right: spec.right, sr: spec.sampleRate || 48000 };
		if (spec.left) return { left: spec.left, right: spec.left, sr: spec.sampleRate || 48000 };
		var buf = spec.buffer;
		if (buf && typeof buf.getChannelData === "function") {
			var ch0 = buf.getChannelData(0);
			var ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
			return { left: ch0, right: ch1, sr: buf.sampleRate || 48000 };
		}
		if (buf && buf.left) {
			return { left: buf.left, right: buf.right || buf.left, sr: buf.sampleRate || spec.sampleRate || 48000 };
		}
		return null;
	}

	function renderBufferSpec(spec, targetN, targetSr, opts) {
		var ext = extractStereoBuffer(spec);
		if (!ext) {
			return { left: new Float32Array(targetN), right: new Float32Array(targetN) };
		}
		var baseRate = (ext.sr / targetSr) * (typeof spec.rate === "number" && spec.rate > 0 ? spec.rate : 1.0);
		if (opts && opts.note !== undefined && typeof spec.rootNote === "number") {
			var targetMidi = parseNoteToMidi(opts.note, spec.rootNote);
			baseRate *= Math.pow(2, (targetMidi - spec.rootNote) / 12);
		}
		var res = resampleLinearStereo(ext.left, ext.right, targetN, Math.max(0.05, Math.min(8, baseRate)), spec.loop);
		var g = dbToLin(spec.gainDb || 0) * clamp(opts && typeof opts.velocity === "number" ? opts.velocity : 1.0, 0, 2);
		if (Math.abs(g - 1) > 1e-4) {
			for (var i = 0; i < targetN; i++) {
				res.left[i] *= g;
				res.right[i] *= g;
			}
		}
		return res;
	}

	function selectInstrumentZone(zones, targetMidi) {
		if (!Array.isArray(zones) || zones.length === 0) return null;
		// Prefer zone whose [noteLo, noteHi] covers targetMidi; tie-break by nearest rootNote.
		var matching = zones.filter(function (z) {
			var lo = z.noteLo != null ? z.noteLo : 0;
			var hi = z.noteHi != null ? z.noteHi : 127;
			return targetMidi >= lo && targetMidi <= hi;
		});
		var pool = matching.length > 0 ? matching : zones;
		var best = pool[0];
		var bestDist = Infinity;
		for (var i = 0; i < pool.length; i++) {
			var z = pool[i];
			var root = z.rootNote != null ? z.rootNote : 60;
			var d = Math.abs(targetMidi - root);
			if (d < bestDist) {
				bestDist = d;
				best = z;
			}
		}
		return best;
	}

	function renderInstrumentSpec(spec, targetN, targetSr, opts) {
		var zones = spec.zones || [];
		var targetMidi = parseNoteToMidi(opts && opts.note !== undefined ? opts.note : spec.defaultNote, 60);
		var zone = selectInstrumentZone(zones, targetMidi);
		if (!zone) {
			return { left: new Float32Array(targetN), right: new Float32Array(targetN) };
		}
		var ext = extractStereoBuffer(zone);
		if (!ext) {
			return { left: new Float32Array(targetN), right: new Float32Array(targetN) };
		}
		var root = zone.rootNote != null ? zone.rootNote : 60;
		var pitchRatio = Math.pow(2, (targetMidi - root) / 12);
		var rate = (ext.sr / targetSr) * pitchRatio;
		var res = resampleLinearStereo(ext.left, ext.right, targetN, clamp(rate, 0.0625, 16), zone.loop || spec.loop);

		// ADSR envelope
		var atk = Math.max(0.001, (spec.attackMs || 5) * 0.001);
		var dec = Math.max(0.005, (spec.decayMs || 150) * 0.001);
		var sus = clamp(spec.sustain != null ? spec.sustain : 0.85, 0, 1);
		var rel = Math.max(0.005, (spec.releaseMs || 80) * 0.001);
		var durSec = targetN / targetSr;
		var gain = dbToLin(spec.gainDb || 0) * clamp(opts && typeof opts.velocity === "number" ? opts.velocity : 0.85, 0, 2);

		for (var i = 0; i < targetN; i++) {
			var t = i / targetSr;
			var env;
			if (t < atk) env = t / atk;
			else if (t < atk + dec) env = 1 - (1 - sus) * ((t - atk) / dec);
			else if (t < durSec - rel) env = sus;
			else env = sus * Math.max(0, (durSec - t) / rel);
			res.left[i] *= env * gain;
			res.right[i] *= env * gain;
		}
		return res;
	}

	function renderSync(specOrId, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var sr = Math.max(8000, Math.round(o.sampleRate || 48000));
		var durSec = Math.max(0.05, Number(o.durationSec) || 2.5);
		var targetN = Math.max(64, Math.round(durSec * sr));
		var seed = o.seed === undefined ? 101 : o.seed;

		var spec = typeof specOrId === "string"
			? (getFactory(specOrId) || { kind: "procedural", engine: "warm_pad", params: {} })
			: (specOrId || getFactory("warm_pad_amaj7"));

		// Resolve procedural library wrapper if present
		if (spec.kind === "procedural" && spec.procedural && !spec.engine) {
			spec = { ...spec, engine: spec.procedural.engine, params: spec.procedural.params || {} };
		}

		var out;
		if (spec.kind === "buffer") {
			out = renderBufferSpec(spec, targetN, sr, o);
		} else if (spec.kind === "instrument") {
			out = renderInstrumentSpec(spec, targetN, sr, o);
		} else {
			out = renderProcedural(spec, targetN, sr, seed, o);
		}

		return {
			left: out.left,
			right: out.right,
			sampleRate: sr,
			durationSec: out.left.length / sr
		};
	}

	function render(specOrId, opts) {
		return Promise.resolve().then(function () {
			return renderSync(specOrId, opts);
		});
	}

	// Note timbre synthesizer for Coach Wave 3: sine, keys, pluck, AND true warm_pad/synth (fixes quirk #1!)
	function renderNoteTimbre(freqHz, timbre, opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var sr = Math.max(8000, Math.round(o.sampleRate || 48000));
		var durSec = Math.max(0.2, Number(o.durationSec) || 2.4);
		var fadeN = Math.min(Math.round(0.05 * sr), Math.floor(durSec * sr * 0.12));
		var rawN = Math.round(durSec * sr) + fadeN;
		var f = clamp(Number(freqHz) || 440, 20, sr * 0.42);
		var mode = String(timbre || "keys").toLowerCase();
		var L = new Float32Array(rawN);
		var R = new Float32Array(rawN);

		if (mode === "sine") {
			for (var si = 0; si < rawN; si++) {
				var sv = 0.36 * Math.sin((TWO_PI * f * si) / sr);
				L[si] = sv;
				R[si] = sv;
			}
		} else if (mode === "pluck") {
			var repLen = Math.max(128, Math.round(1.2 * sr));
			var atkS = Math.min(110, Math.floor(repLen * 0.1));
			var relS = Math.min(260, Math.floor(repLen * 0.2));
			var pHarms = [[1, 0.34, 2.4], [2, 0.16, 3.8], [3, 0.09, 5.2], [4, 0.04, 7.0]];
			for (var pi = 0; pi < rawN; pi++) {
				var pos = pi % repLen;
				var tp = pos / sr;
				var envP = 1;
				if (pos < atkS) envP = pos / Math.max(1, atkS);
				else if (pos >= repLen - relS) envP = (repLen - pos) / Math.max(1, relS);
				var pv = 0;
				for (var ph = 0; ph < pHarms.length; ph++) {
					var hf = f * pHarms[ph][0];
					if (hf > Math.min(15000, sr * 0.44)) break;
					pv += pHarms[ph][1] * Math.exp(-pHarms[ph][2] * tp) * Math.sin(TWO_PI * hf * tp);
				}
				L[pi] = pv * envP;
				R[pi] = pv * envP;
			}
		} else if (mode === "synth" || mode === "pad" || mode === "warm_pad") {
			// True 15-harmonic detuned stereo pad tone (fixes ear trainer quirk #1!)
			for (var h = 1; h <= 15; h++) {
				var fh = f * h;
				if (fh > Math.min(14500, sr * 0.44)) break;
				var amp = (0.16 / Math.pow(h, 0.85)) * Math.exp(-fh / 8500.0);
				var wL = (TWO_PI * fh * 0.9988) / sr;
				var wR = (TWO_PI * fh * 1.0012) / sr;
				var phL = 0.7 * h;
				var phR = 1.3 * h;
				for (var i = 0; i < rawN; i++) {
					L[i] += amp * Math.sin(phL + wL * i);
					R[i] += amp * Math.sin(phR + wR * i);
				}
			}
			for (var j = 0; j < rawN; j++) {
				var mod = 0.88 + 0.12 * Math.sin(TWO_PI * 0.65 * (j / sr));
				L[j] *= mod * 0.72;
				R[j] *= mod * 0.72;
			}
		} else {
			// keys
			var kHarms = [[1, 0.30], [2, 0.14], [3, 0.06], [4, 0.03], [5, 0.015]];
			for (var kh = 0; kh < kHarms.length; kh++) {
				var kf = f * kHarms[kh][0];
				if (kf > Math.min(15000, sr * 0.44)) break;
				var ka = kHarms[kh][1];
				for (var ki = 0; ki < rawN; ki++) {
					var kt = ki / sr;
					L[ki] += ka * Math.sin(TWO_PI * kf * 0.9995 * kt);
					R[ki] += ka * Math.sin(TWO_PI * kf * 1.0005 * kt + 0.3);
				}
			}
		}

		var out = crossfadeLoop(L, R, fadeN);
		return { left: out.left, right: out.right, sampleRate: sr, durationSec: out.left.length / sr };
	}

	// Fetch + decode library items from /api/library/<id>/blob (and zones for multisample instruments).
	async function decodeArrayBuffer(ab, audioCtx) {
		var ctx = audioCtx;
		var created = false;
		if (!ctx && typeof AudioContext === "function") {
			ctx = new AudioContext();
			created = true;
		} else if (!ctx && typeof webkitAudioContext === "function") {
			ctx = new webkitAudioContext();
			created = true;
		}
		if (ctx && typeof ctx.decodeAudioData === "function") {
			try {
				var copy = ab.slice(0);
				return await ctx.decodeAudioData(copy);
			} finally {
				if (created && typeof ctx.close === "function") {
					try { ctx.close(); } catch {}
				}
			}
		}
		throw new Error("decodeAudioData unavailable in this runtime");
	}

	async function resolve(libraryItem, apiBase, opts) {
		if (!libraryItem || typeof libraryItem !== "object") {
			throw new TypeError("SF.sources.resolve requires a libraryItem object");
		}
		if (libraryItem.kind === "procedural") {
			var p = libraryItem.procedural || { engine: libraryItem.engine || "warm_pad", params: libraryItem.params || {} };
			return {
				id: libraryItem.id,
				name: libraryItem.name,
				kind: "procedural",
				category: libraryItem.category,
				engine: p.engine || "warm_pad",
				params: p.params || {},
				gainDb: libraryItem.gainDb || 0
			};
		}
		if (typeof fetch !== "function") {
			throw new Error("SF.sources.resolve requires global fetch()");
		}
		var base = typeof apiBase === "string"
			? apiBase
			: ((SF.api && typeof SF.api.base === "string") ? SF.api.base : "");
		base = base.endsWith("/") ? base.slice(0, -1) : base;
		var audioCtx = opts && opts.audioContext ? opts.audioContext : null;

		if (libraryItem.kind === "instrument" && Array.isArray(libraryItem.zones)) {
			var resolvedZones = [];
			for (var i = 0; i < libraryItem.zones.length; i++) {
				var z = libraryItem.zones[i];
				var zUrl = base + "/api/library/" + encodeURIComponent(libraryItem.id) + "/zone/" + encodeURIComponent(z.id) + "/blob";
				var zRes = await fetch(zUrl);
				if (!zRes.ok) throw new Error("Failed to fetch zone " + z.id + " (" + zRes.status + ")");
				var zBuf = await decodeArrayBuffer(await zRes.arrayBuffer(), audioCtx);
				resolvedZones.push({
					id: z.id,
					rootNote: z.rootNote != null ? z.rootNote : 60,
					noteLo: z.noteLo != null ? z.noteLo : 0,
					noteHi: z.noteHi != null ? z.noteHi : 127,
					buffer: zBuf,
					sampleRate: zBuf.sampleRate
				});
			}
			return {
				id: libraryItem.id,
				name: libraryItem.name,
				kind: "instrument",
				category: libraryItem.category,
				zones: resolvedZones,
				loop: libraryItem.loop || { enabled: false, start: 0, end: 1 },
				gainDb: libraryItem.gainDb || 0
			};
		}

		var url = base + "/api/library/" + encodeURIComponent(libraryItem.id) + "/blob";
		var res = await fetch(url);
		if (!res.ok) throw new Error("Failed to fetch library item " + libraryItem.id + " (" + res.status + ")");
		var decoded = await decodeArrayBuffer(await res.arrayBuffer(), audioCtx);
		return {
			id: libraryItem.id,
			name: libraryItem.name,
			kind: "buffer",
			category: libraryItem.category,
			buffer: decoded,
			sampleRate: decoded.sampleRate,
			rootNote: libraryItem.rootNote,
			loop: libraryItem.loop || { enabled: true, start: 0, end: 1 },
			gainDb: libraryItem.gainDb || 0
		};
	}

	S.VOWELS = VOWELS;
	S.FACTORY = FACTORY;
	S.getFactory = getFactory;
	S.defaultSourceIdForStrip = defaultSourceIdForStrip;
	S.selectInstrumentZone = selectInstrumentZone;
	S.renderEarTrainerStems = renderEarTrainerStems;
	S.renderNoteTimbre = renderNoteTimbre;
	S.renderSync = renderSync;
	S.render = render;
	S.resolve = resolve;

	SF.modules.sources = S;
})(SF.sources);
