// src/protocol/quProtocol.ts
var import_client = require_client();
/**
* Official Allen & Heath Qu Series MIDI Protocol Firmware V1.9+ (ISS.2) & Qu-5/6/7 (96kHz) Codec
*
* Implements the authoritative V1.9+ wire specification:
*  1. Channel address map: Mono Inputs 1..24 = 0x20..0x37 (accepts 0x20..0x3F on RX without error),
*     ST1..ST3 = 0x40..0x42, FX Ret 1..4 = 0x08..0x0B, DCA 1..4 = 0x10..0x13, Mute Grp 1..4 = 0x50..0x53,
*     Buses: LR=0x67, M1..M4=0x60..0x63, M5_6..M9_10=0x64..0x66, GRP1..2=0x68..0x69,
*     MTX1..2=0x6C..0x6D, FX1..4=0x00..0x03.
*  2. Separate Send / Mix Assign / Pre-Post destination VX index (CC 38):
*     M1..M4=0x00..0x03, M5_6..M9_10=0x04..0x06, LR=0x07, GRP1..2=0x08..0x09, MTX1..2=0x0C..0x0D, FX1..4=0x10..0x13.
*  3. Official 13-point piecewise linear fader/send taper (0.0 dB === 0x62 / 98).
*  4. Exact V1.9+ NRPN parameter IDs (CC 98), boolean TX 0x01/0x00 (RX va >= 1),
*     Pan 0x00..0x25..0x4A, PAFL 0x51 (never 0x5F), PEQ Width octave law, Comp Ratio 0x50 = 2.6:1,
*     Noise Gate, Local/dSNAKE preamp routing, Delay, 28-band GEQ (0x70/0x71), and SysEx All-Call/Names/Meters.
*  5. Per-MIDI-channel stateful MIDI 1.0 Running-Status + NRPN Parameter Latching + 1-byte TCP fragmentation
*     + interleaved 0xFE Active Sensing + SysEx stream parser (`QuMidiStreamParser`).
*/
var GEQ_FREQS = [
	31,
	40,
	50,
	63,
	80,
	100,
	125,
	160,
	200,
	250,
	315,
	400,
	500,
	630,
	800,
	1e3,
	1250,
	1600,
	2e3,
	2500,
	3150,
	4e3,
	5e3,
	6300,
	8e3,
	1e4,
	12500,
	16e3
];
var PEQ_BAND_RANGES = [
	{ min: 20, max: 2e4 },
	{ min: 20, max: 2e4 },
	{ min: 20, max: 2e4 },
	{ min: 20, max: 2e4 }
];
var PEQ_BAND_NAMES = [
	"LF",
	"LM",
	"HM",
	"HF"
];
var QU_MODEL_NAMES = {
	1: "Qu-16",
	2: "Qu-24",
	3: "Qu-32",
	4: "Qu-Pac",
	5: "Qu-SB"
};
var QU_BUS_BYTE = {
	LR: 0x67,
	M1: 0x60,
	M2: 0x61,
	M3: 0x62,
	M4: 0x63,
	M5_6: 0x64,
	M7_8: 0x65,
	M9_10: 0x66,
	GRP1: 0x68,
	GRP2: 0x69,
	MTX1: 0x6C,
	MTX2: 0x6D,
	FX1: 0x00,
	FX2: 0x01,
	FX3: 0x02,
	FX4: 0x03
};
var QU_BYTE_TO_BUS = Object.fromEntries(Object.entries(QU_BUS_BYTE).map(([k, v]) => [v, k]));
var QU_SEND_VX = {
	M1: 0x00,
	M2: 0x01,
	M3: 0x02,
	M4: 0x03,
	M5_6: 0x04,
	M7_8: 0x05,
	M9_10: 0x06,
	LR: 0x07,
	GRP1: 0x08,
	GRP2: 0x09,
	MTX1: 0x0C,
	MTX2: 0x0D,
	FX1: 0x10,
	FX2: 0x11,
	FX3: 0x12,
	FX4: 0x13
};
var QU_VX_TO_BUS = Object.fromEntries(Object.entries(QU_SEND_VX).map(([k, v]) => [v, k]));
var QU_STFX_BYTES = [
	0x40,
	0x41,
	0x42,
	0x08,
	0x09,
	0x0A,
	0x0B,
	0x10,
	0x11,
	0x12,
	0x13,
	0x6D
];
var QU_MUTE_GRP_BYTES = [
	0x50,
	0x51,
	0x52,
	0x53
];
var QU_PEQ_BAND_BASES = [
	0x01,
	0x05,
	0x09,
	0x0D
];
var QU_PEQ_TYPE_PARAM = {
	0: 0x04,
	3: 0x10
};
var QU_PARAM = {
	PEQ_BAND_BASE: 0x01,
	PEQ_LF_TYPE: 0x04,
	PEQ_HF_TYPE: 0x10,
	PEQ_IN: 0x11,
	HPF_FREQ: 0x13,
	HPF_IN: 0x14,
	PAN: 0x16,
	FADER: 0x17,
	LR_ASSIGN: 0x18,
	PREAMP_GAIN: 0x19,
	SEND_LEVEL: 0x20,
	GATE_ATTACK: 0x41,
	GATE_RELEASE: 0x42,
	GATE_HOLD: 0x43,
	GATE_THRESH: 0x44,
	GATE_DEPTH: 0x45,
	GATE_IN: 0x46,
	MIX_PRE_POST: 0x50,
	PAFL: 0x51,
	USB_TRIM: 0x52,
	ST_TRIM: 0x54,
	MIX_ASSIGN: 0x55,
	PREAMP_SOURCE: 0x57,
	DSNAKE_GAIN: 0x58,
	DSNAKE_PAD: 0x59,
	DSNAKE_48V: 0x5A,
	DSNAKE_PATCH: 0x5D,
	COMP_TYPE: 0x61,
	COMP_ATTACK: 0x62,
	COMP_RELEASE: 0x63,
	COMP_KNEE: 0x64,
	COMP_RATIO: 0x65,
	COMP_THRESH: 0x66,
	COMP_MAKEUP: 0x67,
	COMP_IN: 0x68,
	PHANTOM_48V: 0x69,
	POLARITY: 0x6A,
	DELAY_TIME: 0x6C,
	DELAY_IN: 0x6D,
	GEQ_GAIN: 0x70,
	GEQ_IN: 0x71
};
var QU_FADER_POINTS = [
	[-60, 0x00],
	[-45, 0x0C],
	[-40, 0x10],
	[-35, 0x17],
	[-30, 0x1F],
	[-25, 0x27],
	[-20, 0x2F],
	[-15, 0x36],
	[-10, 0x3F],
	[-5, 0x4F],
	[0, 0x62],
	[5, 0x72],
	[10, 0x7F]
];
var PEQ_MAX_OCT = 1.5;
var PEQ_MIN_OCT = 1 / 9;
var COMP_TYPE_NAMES = ["Manual RMS", "Manual Peak", "Opto", "Punch"];
var QU_SOFTKEY_ACTIONS = {
	1: "go_next",
	2: "next_phase",
	3: "prev_cue",
	4: "toggle_pause",
	5: "check_next",
	6: "toggle_ptt",
	7: "cycle_pov",
	8: "toggle_pafl",
	9: "apply_placement",
	10: "toggle_fullscreen"
};
var QU_MMC_SOFTKEY_MAP = {
	0x02: { key: 1, action: "go_next" },
	0x04: { key: 2, action: "next_phase" },
	0x05: { key: 3, action: "prev_cue" },
	0x01: { key: 4, action: "toggle_pause" },
	0x06: { key: 5, action: "check_next" }
};
function clamp$1(val, min, max) {
	return Math.max(min, Math.min(max, val));
}
function roundHalf(val) {
	return Math.round(val * 2) / 2;
}
/**
* Official Allen & Heath Qu V1.9+ 13-point piecewise linear fader/send taper:
* -inf (-60 dB) -> 0x00, -10 dB -> 0x3F, 0.0 dB unity -> 0x62 (98), +10.0 dB -> 0x7F (127).
*/
function dbToQu7BitFader(db) {
	const c = clamp$1(Number(db), -60, 10);
	if (c <= -59.9) return 0;
	for (let i = 0; i < QU_FADER_POINTS.length - 1; i++) {
		const [db0, v0] = QU_FADER_POINTS[i];
		const [db1, v1] = QU_FADER_POINTS[i + 1];
		if (c <= db1) {
			const t = (c - db0) / (db1 - db0);
			return clamp$1(Math.round(v0 + t * (v1 - v0)), 0, 127);
		}
	}
	return 0x7F;
}
function qu7BitFaderToDb(val7) {
	const v = clamp$1(Math.round(val7), 0, 127);
	if (v === 0) return -60;
	for (let i = 0; i < QU_FADER_POINTS.length - 1; i++) {
		const [db0, v0] = QU_FADER_POINTS[i];
		const [db1, v1] = QU_FADER_POINTS[i + 1];
		if (v <= v1) {
			const t = (v - v0) / (v1 - v0);
			return roundHalf(db0 + t * (db1 - db0));
		}
	}
	return 10;
}
/** 14-bit high-resolution fader law for Qu-5/6/7 (96kHz XCVI) */
function dbTo14BitFader(db) {
	const c = clamp$1(db, -60, 10);
	const val14 = clamp$1(Math.round((c + 60) / 70 * 16383), 0, 16383);
	return {
		msb: val14 >> 7 & 127,
		lsb: val14 & 127,
		val14
	};
}
function fader14BitToDb(val14) {
	return roundHalf(-60 + clamp$1(val14, 0, 16383) / 16383 * 70);
}
function linearTo7Bit(val, min, max) {
	return clamp$1(Math.round((clamp$1(val, min, max) - min) / (max - min) * 127), 0, 127);
}
function sevenBitToLinear(v7, min, max, step = 1) {
	const raw = min + clamp$1(v7, 0, 127) / 127 * (max - min);
	return Math.round(raw / step) * step;
}
function centeredTo7Bit(val, min, max, center = 0x40) {
	const c = clamp$1(val, min, max);
	if (c <= 0) return clamp$1(Math.round(((c - min) / (0 - min)) * center), 0, center);
	return clamp$1(Math.round(center + (c / max) * (127 - center)), center, 127);
}
function sevenBitToCentered(v7, min, max, center = 0x40, step = 0.5) {
	const v = clamp$1(Math.round(v7), 0, 127);
	const raw = v <= center ? min + (v / center) * (0 - min) : ((v - center) / (127 - center)) * max;
	return Math.round(raw / step) * step;
}
function logFreqTo7Bit(hz, minHz, maxHz) {
	const c = clamp$1(hz, minHz, maxHz);
	const norm = Math.log(c / minHz) / Math.log(maxHz / minHz);
	return clamp$1(Math.round(norm * 127), 0, 127);
}
function sevenBitToLogFreq(v7, minHz, maxHz) {
	const norm = clamp$1(v7, 0, 127) / 127;
	return Math.round(minHz * Math.pow(maxHz / minHz, norm));
}
function sevenBitToLogFloat(v7, minVal, maxVal, decimals = 2) {
	const norm = clamp$1(v7, 0, 127) / 127;
	const raw = minVal * Math.pow(maxVal / minVal, norm);
	const scale = Math.pow(10, decimals);
	return Math.round(raw * scale) / scale;
}
function qToBwOct(q) {
	const qc = clamp$1(q, 0.9, 13.0);
	return (2 / Math.LN2) * Math.asinh(1 / (2 * qc));
}
function bwOctToQ(bw) {
	const b = Math.max(PEQ_MIN_OCT, bw);
	const q = 1 / (2 * Math.sinh((Math.LN2 / 2) * b));
	return clamp$1(Math.round(q * 10) / 10, 0.9, 13.0);
}
function peqQTo7Bit(q) {
	const bw = clamp$1(qToBwOct(q), PEQ_MIN_OCT, PEQ_MAX_OCT);
	const norm = Math.log(bw / PEQ_MAX_OCT) / Math.log(PEQ_MIN_OCT / PEQ_MAX_OCT);
	return clamp$1(Math.round(norm * 127), 0, 127);
}
function sevenBitToPeqQ(v7) {
	const norm = clamp$1(v7, 0, 127) / 127;
	const bw = PEQ_MAX_OCT * Math.pow(PEQ_MIN_OCT / PEQ_MAX_OCT, norm);
	return bwOctToQ(bw);
}
function panToQu7Bit(pan) {
	const c = clamp$1(pan, -100, 100);
	if (c <= 0) return clamp$1(Math.round(((c + 100) / 100) * 0x25), 0, 0x25);
	return clamp$1(0x25 + Math.round((c / 100) * 0x25), 0x25, 0x4A);
}
function qu7BitToPan(v7) {
	const v = clamp$1(Math.round(v7), 0, 0x4A);
	if (v <= 0x25) return Math.round((v / 0x25) * 100 - 100);
	return Math.round(((v - 0x25) / 0x25) * 100);
}
function compRatioToQu7Bit(ratio) {
	const r = clamp$1(ratio, 1.0, 20.0);
	if (r <= 2.6) return clamp$1(Math.round(((r - 1.0) / 1.6) * 0x50), 0, 0x50);
	return clamp$1(0x50 + Math.round(((r - 2.6) / 17.4) * (127 - 0x50)), 0x50, 127);
}
function qu7BitToCompRatio(v7) {
	const v = clamp$1(Math.round(v7), 0, 127);
	if (v <= 0x50) return Math.round((1.0 + (v / 0x50) * 1.6) * 10) / 10;
	return Math.round((2.6 + ((v - 0x50) / (127 - 0x50)) * 17.4) * 10) / 10;
}
function inputChToQuByte(chIdx) {
	return 0x20 + clamp$1(Math.floor(chIdx), 0, 23);
}
function quByteToInputCh(chByte) {
	if (chByte >= 0x20 && chByte <= 0x37) return chByte - 0x20;
	return null;
}
function sanitizeScribbleName(name) {
	return String(name ?? "").replace(/[^\x20-\x7E]/g, "").slice(0, 6);
}
function buildQuSysExStateRequest(midiChannel = 0, family = "classic", ipadFlag = 1) {
	if (family === "qu96") {
		const cc = 0xB0 | (clamp$1(midiChannel, 0, 15) & 0x0F);
		return [cc, 99, 64, cc, 98, 0, cc, 96, 127];
	}
	return [
		0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00,
		0x7F, 0x10, ipadFlag ? 0x01 : 0x00, 0xF7
	];
}
function buildQuSysExGetName(midiChannel = 0, chByte = 0x20) {
	return [
		0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00,
		midiChannel & 0x0F, 0x01, chByte & 0x7F, 0xF7
	];
}
function buildQuSysExSetName(midiChannel = 0, chByte = 0x20, name = "") {
	const clean = sanitizeScribbleName(name);
	const ascii = [];
	for (let i = 0; i < clean.length; i++) ascii.push(clean.charCodeAt(i) & 0x7F);
	return [
		0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00,
		midiChannel & 0x0F, 0x03, chByte & 0x7F, ...ascii, 0xF7
	];
}
function buildQuSysExMetersRequest(midiChannel = 0, enabled = true) {
	return [
		0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00,
		midiChannel & 0x0F, 0x12, enabled ? 0x01 : 0x00, 0xF7
	];
}
function buildQuNrpn(midiChannel, chByte, paramId, valMsb, valLsb = 0x07) {
	const cc = 0xB0 | (midiChannel & 0x0F);
	return [
		cc, 99, chByte & 0x7F,
		cc, 98, paramId & 0x7F,
		cc, 6, valMsb & 0x7F,
		cc, 38, valLsb & 0x7F
	];
}
/**
* Encodes any high-level QuControlEvent into wire-ready Allen & Heath MIDI/NRPN/SysEx bytes.
*/
function encodeQuControl(ev, midiChannel = 0, family = "classic") {
	const chN = midiChannel & 0x0F;
	const noteOn = 0x90 | chN;
	const ccStatus = 0xB0 | chN;
	switch (ev.control) {
		case "fader": {
			const quCh = inputChToQuByte(ev.ch);
			if (family === "qu96") {
				const { msb, lsb } = dbTo14BitFader(ev.db);
				return buildQuNrpn(chN, 64, ev.ch & 0x7F, msb, lsb);
			}
			return buildQuNrpn(chN, quCh, QU_PARAM.FADER, dbToQu7BitFader(ev.db), 0x07);
		}
		case "mute": {
			const quCh = inputChToQuByte(ev.ch);
			return [noteOn, quCh, ev.mute ? 0x7F : 0x3F, noteOn, quCh, 0x00];
		}
		case "lr_assign": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.LR_ASSIGN, ev.value ? 1 : 0, 0x07);
		case "pafl": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.PAFL, ev.value ? 1 : 0, 0x07);
		case "sel": return [];
		case "preamp_source": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.PREAMP_SOURCE, ev.source === "dsnake" ? 1 : 0, 0x00);
		case "dsnake_patch": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.DSNAKE_PATCH, clamp$1(Math.round(ev.socket ?? 0), 0, 39), 0x00);
		case "preamp_gain": {
			if (ev.source === "dsnake") {
				const sock = clamp$1(Math.round(ev.socket ?? ev.ch ?? 0), 0, 39);
				return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.DSNAKE_GAIN, linearTo7Bit(ev.gainDb, 5, 60), sock);
			}
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.PREAMP_GAIN, linearTo7Bit(ev.gainDb, -5, 60), 0x07);
		}
		case "pad": {
			if (ev.source === "dsnake") {
				const sock = clamp$1(Math.round(ev.socket ?? ev.ch ?? 0), 0, 39);
				return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.DSNAKE_PAD, ev.value ? 1 : 0, sock);
			}
			return [];
		}
		case "phantom": {
			if (ev.source === "dsnake") {
				const sock = clamp$1(Math.round(ev.socket ?? ev.ch ?? 0), 0, 39);
				return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.DSNAKE_48V, ev.value ? 1 : 0, sock);
			}
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.PHANTOM_48V, ev.value ? 1 : 0, 0x07);
		}
		case "polarity": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.POLARITY, ev.value ? 1 : 0, 0x07);
		case "hpf_in": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.HPF_IN, ev.value ? 1 : 0, 0x00);
		case "hpf_freq": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.HPF_FREQ, logFreqTo7Bit(ev.hz, 20, 2e4), 0x07);
		case "pan": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.PAN, panToQu7Bit(ev.pan), 0x07);
		case "peq_in": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.PEQ_IN, ev.enabled ? 1 : 0, 0x00);
		case "peq_gain": {
			const b = clamp$1(ev.band, 0, 3);
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PEQ_BAND_BASES[b], centeredTo7Bit(ev.gain, -15, 15, 0x40), 0x07);
		}
		case "peq_freq": {
			const b = clamp$1(ev.band, 0, 3);
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PEQ_BAND_BASES[b] + 1, logFreqTo7Bit(ev.freq, 20, 2e4), 0x07);
		}
		case "peq_q": {
			const b = clamp$1(ev.band, 0, 3);
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PEQ_BAND_BASES[b] + 2, peqQTo7Bit(ev.q), 0x07);
		}
		case "peq_type": {
			const b = clamp$1(ev.band, 0, 3);
			const typeParam = QU_PEQ_TYPE_PARAM[b];
			if (typeParam === void 0) return [];
			const isShelf = ev.filterType === "lowshelf" || ev.filterType === "highshelf" || ev.filterType === "shelf";
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), typeParam, isShelf ? 0x06 : 0x00, 0x07);
		}
		case "gate_in": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.GATE_IN, ev.enabled ? 1 : 0, 0x00);
		case "gate_attack": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.GATE_ATTACK, logFreqTo7Bit(Math.max(0.05, ev.attackMs), 0.05, 300), 0x07);
		case "gate_release": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.GATE_RELEASE, logFreqTo7Bit(Math.max(10, ev.releaseMs), 10, 1e3), 0x07);
		case "gate_hold": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.GATE_HOLD, logFreqTo7Bit(Math.max(10, ev.holdMs), 10, 5e3), 0x07);
		case "gate_thresh": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.GATE_THRESH, linearTo7Bit(ev.threshold, -72, 18), 0x07);
		case "gate_depth": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.GATE_DEPTH, linearTo7Bit(ev.depth, 0, 60), 0x07);
		case "comp_in": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_IN, ev.enabled ? 1 : 0, 0x00);
		case "comp_type": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_TYPE, clamp$1(Math.round(ev.compType ?? 0), 0, 3), 0x07);
		case "comp_knee": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_KNEE, ev.knee ? 1 : 0, 0x07);
		case "comp_thresh": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_THRESH, linearTo7Bit(ev.threshold, -46, 18), 0x07);
		case "comp_ratio": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_RATIO, compRatioToQu7Bit(ev.ratio), 0x07);
		case "comp_attack": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_ATTACK, logFreqTo7Bit(Math.max(0.3, ev.attackMs), 0.3, 300), 0x07);
		case "comp_release": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_RELEASE, logFreqTo7Bit(Math.max(100, ev.releaseMs), 100, 2e3), 0x07);
		case "comp_makeup": return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.COMP_MAKEUP, linearTo7Bit(ev.makeupDb, 0, 18), 0x07);
		case "delay_in": {
			const chByte = ev.bus ? (QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR) : inputChToQuByte(ev.ch);
			return buildQuNrpn(chN, chByte, QU_PARAM.DELAY_IN, ev.enabled ? 1 : 0, 0x00);
		}
		case "delay_time": {
			if (ev.bus) {
				const busByte = QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR;
				return buildQuNrpn(chN, busByte, QU_PARAM.DELAY_TIME, clamp$1(Math.round((clamp$1(ev.delayMs, 0, 170) / 170) * 127), 0, 127), 0x07);
			}
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.DELAY_TIME, clamp$1(Math.round((clamp$1(ev.delayMs, 0, 85) / 85) * 0x40), 0, 0x40), 0x07);
		}
		case "send": {
			const destVx = QU_SEND_VX[ev.bus];
			if (destVx === void 0 || ev.bus === "LR") return [];
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.SEND_LEVEL, dbToQu7BitFader(ev.db), destVx);
		}
		case "mix_assign": {
			const destVx = QU_SEND_VX[ev.bus];
			if (destVx === void 0) return [];
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.MIX_ASSIGN, ev.value ? 1 : 0, destVx);
		}
		case "mix_pre_post": {
			const destVx = QU_SEND_VX[ev.bus];
			if (destVx === void 0) return [];
			return buildQuNrpn(chN, inputChToQuByte(ev.ch), QU_PARAM.MIX_PRE_POST, ev.pre ? 1 : 0, destVx);
		}
		case "geq_band": {
			const busByte = QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR;
			const bandIdx = clamp$1(ev.bandIdx, 0, GEQ_FREQS.length - 1);
			return buildQuNrpn(chN, busByte, QU_PARAM.GEQ_GAIN, centeredTo7Bit(ev.db, -12, 12, 0x40), bandIdx);
		}
		case "geq_in": {
			const busByte = QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR;
			return buildQuNrpn(chN, busByte, QU_PARAM.GEQ_IN, ev.enabled ? 1 : 0, 0x00);
		}
		case "bus_fader": {
			const busByte = QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR;
			if (family === "qu96") {
				const { msb, lsb } = dbTo14BitFader(ev.db);
				return buildQuNrpn(chN, 65, busByte, msb, lsb);
			}
			return buildQuNrpn(chN, busByte, QU_PARAM.FADER, dbToQu7BitFader(ev.db), 0x07);
		}
		case "bus_mute": {
			const busByte = QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR;
			return [noteOn, busByte, ev.mute ? 0x7F : 0x3F, noteOn, busByte, 0x00];
		}
		case "bus_pafl": return buildQuNrpn(chN, QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR, QU_PARAM.PAFL, ev.value ? 1 : 0, 0x07);
		case "stfx_fader": {
			const qByte = QU_STFX_BYTES[clamp$1(ev.stripId - 24, 0, QU_STFX_BYTES.length - 1)];
			return buildQuNrpn(chN, qByte, QU_PARAM.FADER, dbToQu7BitFader(ev.db), 0x07);
		}
		case "stfx_mute": {
			const qByte = QU_STFX_BYTES[clamp$1(ev.stripId - 24, 0, QU_STFX_BYTES.length - 1)];
			return [noteOn, qByte, ev.mute ? 0x7F : 0x3F, noteOn, qByte, 0x00];
		}
		case "channel_name": return buildQuSysExSetName(chN, inputChToQuByte(ev.ch), ev.name);
		case "bus_name": return buildQuSysExSetName(chN, QU_BUS_BYTE[ev.bus] ?? QU_BUS_BYTE.LR, ev.name);
		case "stfx_name": {
			const qByte = QU_STFX_BYTES[clamp$1(ev.stripId - 24, 0, QU_STFX_BYTES.length - 1)];
			return buildQuSysExSetName(chN, qByte, ev.name);
		}
		case "scene_recall": {
			const sceneIdx = clamp$1(Math.round((ev.scene ?? 1) - 1), 0, 0x63);
			return [ccStatus, 0x00, 0x00, ccStatus, 0x20, 0x00, 0xC0 | chN, sceneIdx];
		}
		case "sysex_state_request": return buildQuSysExStateRequest(ev.midiCh ?? chN, family, ev.ipadFlag ?? 1);
		case "sysex_get_name": return buildQuSysExGetName(chN, ev.chByte ?? inputChToQuByte(ev.ch ?? 0));
		case "sysex_meters_toggle": return buildQuSysExMetersRequest(chN, Boolean(ev.enabled));
		case "sysex_firmware": return [
			0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00,
			chN, 0x11, 0x02, 0x01, 0x09, 0xF7
		];
		case "softkey": return [];
		default: return [];
	}
}
/**
* Fully stateful MIDI 1.0 + Allen & Heath Qu V1.9+ NRPN/SysEx stream parser.
* Handles:
*  - Per-MIDI-channel NRPN state (MSB/LSB/Data MSB/trace)
*  - NRPN Parameter Latching (CC 38 clears ONLY Data MSB; MSB & LSB stay latched until changed or Null 127/127)
*  - Arbitrary TCP chunk fragmentation (down to 1 byte per chunk)
*  - MIDI Running Status
*  - Interleaved 0xFE Active Sensing and real-time bytes (0xF8..0xFF) anywhere in the stream
*  - Complete SysEx envelopes (0xF0 ... 0xF7): 0x11 firmware/model, 0x14 end sync, 0x02 names, 0x12 meters
*  - Mute Note On velocity >= 0x40 (ON) vs 0x01..0x3F (OFF), ignoring 0x8N and vel === 0
*/
var QuMidiStreamParser = class {
	constructor(family = "classic", filterMidiChannel = null, acceptDawStrips = false, knownQuMidiCh = null) {
		this.runningStatus = 0;
		this.inSysEx = false;
		this.sysExBuf = [];
		this.dataBuf = [];
		this.expectedDataLen = 0;
		this.channelStates = this._createChannelStates();
		this.activeSenseCount = 0;
		this.lastDetectedMidiChannel = null;
		this.family = family;
		this.filterMidiChannel = filterMidiChannel;
		this.acceptDawStrips = Boolean(acceptDawStrips);
		this.knownQuMidiCh = typeof knownQuMidiCh === "number" && Number.isFinite(knownQuMidiCh) ? (knownQuMidiCh & 0x0F) : null;
	}
	_createChannelStates() {
		return Array.from({ length: 16 }, () => ({
			nrpnMsb: -1,
			nrpnLsb: -1,
			nrpnDataMsb: -1,
			nrpnTrace: [],
			bankMsb: -1,
			bankLsb: -1
		}));
	}
	setConfig(family, filterMidiChannel = null, opts = null) {
		this.family = family;
		this.filterMidiChannel = filterMidiChannel;
		if (opts && typeof opts === "object") {
			if (typeof opts.acceptDawStrips === "boolean") this.acceptDawStrips = opts.acceptDawStrips;
			if (opts.knownQuMidiCh === null) this.knownQuMidiCh = null;
			else if (typeof opts.knownQuMidiCh === "number" && Number.isFinite(opts.knownQuMidiCh)) this.knownQuMidiCh = opts.knownQuMidiCh & 0x0F;
		}
	}
	reset() {
		this.runningStatus = 0;
		this.inSysEx = false;
		this.sysExBuf = [];
		this.dataBuf = [];
		this.expectedDataLen = 0;
		this.channelStates = this._createChannelStates();
	}
	_isDawStripMsgRange(st, d1) {
		const hi = st & 0xF0;
		const chN = st & 0x0F;
		const cs = this.channelStates[chN];
		if (hi === 0x90) {
			const note = d1 & 0x7F;
			return (note >= 0x00 && note <= 0x17) || (note >= 0x20 && note <= 0x37) || (note >= 0x40 && note <= 0x57) || (note >= 0x60 && note <= 0x69);
		}
		if (hi === 0xB0) {
			return cs.nrpnMsb < 0 && cs.nrpnLsb < 0 && d1 >= 0x00 && d1 <= 0x17;
		}
		return false;
	}
	handleDawStripMessage(st, d1, d2) {
		const hi = st & 0xF0;
		const chN = st & 0x0F;
		const cs = this.channelStates[chN];
		if (hi === 0x80) return null;
		if (hi === 0x90) {
			if (d2 === 0x00) return null;
			const note = d1 & 0x7F;
			if (note >= 0x00 && note <= 0x17) {
				return { event: { control: "mute", ch: note, mute: d2 >= 0x40, source: "daw_strip" }, bytes: [st, d1, d2] };
			}
			if (note >= 0x20 && note <= 0x37) {
				if (d2 >= 0x40) return { event: { control: "sel", ch: note - 0x20, source: "daw_strip" }, bytes: [st, d1, d2] };
				return null;
			}
			if (note >= 0x40 && note <= 0x57) {
				return { event: { control: "pafl", ch: note - 0x40, value: d2 >= 0x40, source: "daw_strip" }, bytes: [st, d1, d2] };
			}
			if (note >= 0x60 && note <= 0x69) {
				if (d2 >= 0x40) {
					const key = (note - 0x60) + 1;
					return { event: { control: "softkey", key, action: QU_SOFTKEY_ACTIONS[key], source: "daw_strip" }, bytes: [st, d1, d2] };
				}
				return null;
			}
			return null;
		}
		if (hi === 0xB0 && cs.nrpnMsb < 0 && cs.nrpnLsb < 0 && d1 >= 0x00 && d1 <= 0x17) {
			return { event: { control: "fader", ch: d1, db: qu7BitFaderToDb(d2), raw7: d2, source: "daw_strip" }, bytes: [st, d1, d2] };
		}
		return null;
	}
	feed(chunk) {
		const out = [];
		for (let i = 0; i < chunk.length; i++) {
			const b = chunk[i] & 0xFF;
			if (b >= 0xF8) {
				if (b === 0xFE) this.activeSenseCount += 1;
				continue;
			}
			if (b === 0xF0) {
				this.inSysEx = true;
				this.sysExBuf = [0xF0];
				this.runningStatus = 0;
				this.dataBuf = [];
				continue;
			}
			if (b === 0xF7) {
				if (this.inSysEx) {
					this.sysExBuf.push(0xF7);
					const ev = this.decodeSysEx(this.sysExBuf);
					if (ev) out.push({ event: ev, bytes: [...this.sysExBuf] });
					this.inSysEx = false;
					this.sysExBuf = [];
				}
				continue;
			}
			if (this.inSysEx) {
				if (b & 0x80) {
					this.inSysEx = false;
					this.sysExBuf = [];
				} else {
					this.sysExBuf.push(b);
					continue;
				}
			}
			if (b & 0x80) {
				if (b >= 0xF0) {
					this.runningStatus = 0;
					this.dataBuf = [];
					this.expectedDataLen = 0;
				} else {
					this.runningStatus = b;
					this.dataBuf = [];
					const hi = b & 0xF0;
					this.expectedDataLen = hi === 0xC0 || hi === 0xD0 ? 1 : 2;
				}
				continue;
			}
			if (this.runningStatus === 0 || this.expectedDataLen === 0) continue;
			this.dataBuf.push(b);
			if (this.dataBuf.length === this.expectedDataLen) {
				const st = this.runningStatus;
				const d1 = this.dataBuf[0];
				const d2 = this.expectedDataLen === 2 ? this.dataBuf[1] : 0;
				this.dataBuf = [];
				const chN = st & 0x0F;
				if (this.acceptDawStrips && this.knownQuMidiCh !== null && chN === ((this.knownQuMidiCh + 1) & 0x0F)) {
					const dawParsed = this.handleDawStripMessage(st, d1, d2);
					if (dawParsed) {
						out.push(dawParsed);
						continue;
					}
					if (this.filterMidiChannel !== null || this._isDawStripMsgRange(st, d1)) continue;
				}
				if (this.filterMidiChannel !== null && chN !== this.filterMidiChannel) continue;
				const parsed = this.handleChannelMessage(st, d1, d2);
				if (parsed) {
					if (!parsed.event || parsed.event.source !== "daw_strip") this.lastDetectedMidiChannel = chN;
					out.push(parsed);
				}
			}
		}
		return out;
	}
	decodeSysEx(buf) {
		if (buf.length >= 6 && buf[1] === 0x7F && buf[3] === 0x06) {
			const mmcCmd = buf[4] & 0x7F;
			const mmcEntry = QU_MMC_SOFTKEY_MAP[mmcCmd];
			if (mmcEntry) {
				return { control: "softkey", key: mmcEntry.key, action: mmcEntry.action, mmcCmd };
			}
			return null;
		}
		if (buf.length < 11) return null;
		if (buf[1] !== 0x00 || buf[2] !== 0x00 || buf[3] !== 0x1A || buf[4] !== 0x50 || buf[5] !== 0x11 || buf[6] !== 0x01 || buf[7] !== 0x00) return null;
		const midiCh = buf[8] & 0x0F;
		const cmd = buf[9];
		if (cmd === 0x10) {
			return {
				control: "sysex_state_request",
				midiCh,
				ipadFlag: buf.length >= 12 ? buf[10] : 0
			};
		}
		if (cmd === 0x11 && buf.length >= 14) {
			const boxId = buf[10];
			return {
				control: "sysex_firmware",
				midiCh,
				boxId,
				modelName: QU_MODEL_NAMES[boxId] || `Qu(${boxId})`,
				version: `${buf[11]}.${buf[12]}`
			};
		}
		if (cmd === 0x11 && buf.length >= 13) {
			return {
				control: "sysex_firmware",
				midiCh,
				boxId: 0,
				modelName: "Qu",
				version: `${buf[10]}.${buf[11]}`
			};
		}
		if (cmd === 0x14) {
			return {
				control: "sysex_sync_complete",
				midiCh
			};
		}
		if (cmd === 0x01 && buf.length >= 12) {
			return {
				control: "sysex_get_name",
				midiCh,
				chByte: buf[10]
			};
		}
		if (cmd === 0x02 && buf.length >= 12) {
			const chByte = buf[10];
			const name = buf.slice(11, -1).map((c) => (c >= 0x20 && c <= 0x7E ? String.fromCharCode(c) : "")).join("").trimEnd();
			const inputCh = quByteToInputCh(chByte);
			if (inputCh !== null) return { control: "channel_name", ch: inputCh, name };
			const busKey = QU_BYTE_TO_BUS[chByte];
			if (busKey) return { control: "bus_name", bus: busKey, name };
			const stfxIdx = QU_STFX_BYTES.indexOf(chByte);
			if (stfxIdx >= 0) return { control: "stfx_name", stripId: 24 + stfxIdx, name };
			return null;
		}
		if (cmd === 0x12 && buf.length >= 12) {
			return {
				control: "sysex_meters_toggle",
				midiCh,
				enabled: buf[10] >= 1
			};
		}
		return null;
	}
	handleChannelMessage(st, d1, d2) {
		const hi = st & 0xF0;
		const chN = st & 0x0F;
		const cs = this.channelStates[chN];
		if (hi === 0x80) return null;
		if (hi === 0xC0) {
			if (d1 <= 0x63) return { event: { control: "scene_recall", scene: d1 + 1 }, bytes: [st, d1] };
			return null;
		}
		if (hi === 0x90) {
			if (d2 === 0) return null;
			const mute = d2 >= 0x40;
			const note = d1 & 0x7F;
			const inputCh = quByteToInputCh(note);
			if (inputCh !== null) return { event: { control: "mute", ch: inputCh, mute }, bytes: [st, d1, d2] };
			const busKey = QU_BYTE_TO_BUS[note];
			if (busKey) return { event: { control: "bus_mute", bus: busKey, mute }, bytes: [st, d1, d2] };
			const stfxIdx = QU_STFX_BYTES.indexOf(note);
			if (stfxIdx >= 0) return { event: { control: "stfx_mute", stripId: 24 + stfxIdx, mute }, bytes: [st, d1, d2] };
			if (note >= 0x70 && note <= 0x79) {
				if (!mute) return null;
				const key = (note - 0x70) + 1;
				return { event: { control: "softkey", key, action: QU_SOFTKEY_ACTIONS[key] }, bytes: [st, d1, d2] };
			}
			return null;
		}
		if (hi === 0xB0) {
			const cc = d1 & 0x7F;
			const val = d2 & 0x7F;
			const ccSt = 0xB0 | chN;
			if (cc === 0) {
				cs.bankMsb = val;
				return null;
			}
			if (cc === 32) {
				cs.bankLsb = val;
				return null;
			}
			if (cc === 101 || cc === 100) {
				if (val === 127) {
					cs.nrpnMsb = -1;
					cs.nrpnLsb = -1;
					cs.nrpnDataMsb = -1;
					cs.nrpnTrace = [];
				}
				return null;
			}
			if (cc === 99) {
				cs.nrpnMsb = val;
				cs.nrpnDataMsb = -1;
				cs.nrpnTrace = [st, d1, d2];
				if (cs.nrpnMsb === 127 && cs.nrpnLsb === 127) {
					cs.nrpnMsb = -1;
					cs.nrpnLsb = -1;
					cs.nrpnTrace = [];
				}
				return null;
			}
			if (cc === 98) {
				cs.nrpnLsb = val;
				cs.nrpnDataMsb = -1;
				if (cs.nrpnMsb === 127 && cs.nrpnLsb === 127) {
					cs.nrpnMsb = -1;
					cs.nrpnLsb = -1;
					cs.nrpnTrace = [];
					return null;
				}
				if (cs.nrpnTrace.length >= 3 && cs.nrpnTrace[1] === 99) cs.nrpnTrace = [...cs.nrpnTrace.slice(0, 3), st, d1, d2];
				else if (cs.nrpnMsb >= 0) cs.nrpnTrace = [ccSt, 99, cs.nrpnMsb, st, d1, d2];
				else cs.nrpnTrace = [st, d1, d2];
				return null;
			}
			if (cc === 6) {
				cs.nrpnDataMsb = val;
				if (cs.nrpnTrace.length >= 6) cs.nrpnTrace = [...cs.nrpnTrace.slice(0, 6), st, d1, d2];
				else if (cs.nrpnMsb >= 0 && cs.nrpnLsb >= 0) cs.nrpnTrace = [ccSt, 99, cs.nrpnMsb, ccSt, 98, cs.nrpnLsb, st, d1, d2];
				else cs.nrpnTrace.push(st, d1, d2);
				return null;
			}
			if (cc === 38) {
				if (cs.nrpnMsb < 0 || cs.nrpnLsb < 0 || cs.nrpnDataMsb < 0) return null;
				const baseTrace = cs.nrpnTrace.length >= 9 ? cs.nrpnTrace.slice(0, 9) : [ccSt, 99, cs.nrpnMsb, ccSt, 98, cs.nrpnLsb, ccSt, 6, cs.nrpnDataMsb];
				const trace = [...baseTrace, st, d1, d2];
				const chByte = cs.nrpnMsb;
				const paramId = cs.nrpnLsb;
				const va = cs.nrpnDataMsb;
				const vx = val;
				// Latching: clear ONLY Data MSB so repeated CC 06 / CC 38 sweeps reuse MSB & LSB.
				cs.nrpnDataMsb = -1;
				cs.nrpnTrace = [];
				const ev = this.decodeNrpn(chByte, paramId, va, vx);
				if (ev) return { event: ev, bytes: trace };
			}
		}
		return null;
	}
	decodeNrpn(chByte, paramId, va, vx) {
		if (this.family === "qu96" && chByte === 64 && paramId >= 0 && paramId < 24) {
			const val14 = (va << 7) | vx;
			return { control: "fader", ch: paramId, db: fader14BitToDb(val14), raw7: va, raw14: val14 };
		}
		if (this.family === "qu96" && chByte === 65) {
			const busKey = QU_BYTE_TO_BUS[paramId];
			if (busKey) return { control: "bus_fader", bus: busKey, db: fader14BitToDb((va << 7) | vx) };
		}
		const busKey = QU_BYTE_TO_BUS[chByte];
		if (busKey) {
			if (paramId === QU_PARAM.FADER) return { control: "bus_fader", bus: busKey, db: qu7BitFaderToDb(va) };
			if (paramId === QU_PARAM.PAFL) return { control: "bus_pafl", bus: busKey, value: va >= 1 };
			if (paramId === QU_PARAM.GEQ_GAIN && vx >= 0 && vx < GEQ_FREQS.length) {
				return {
					control: "geq_band",
					bus: busKey,
					bandIdx: vx,
					hz: GEQ_FREQS[vx],
					db: roundHalf(sevenBitToCentered(va, -12, 12, 0x40, 0.5))
				};
			}
			if (paramId === QU_PARAM.GEQ_IN) return { control: "geq_in", bus: busKey, enabled: va >= 1 };
			if (paramId === QU_PARAM.DELAY_IN) return { control: "delay_in", bus: busKey, enabled: va >= 1 };
			if (paramId === QU_PARAM.DELAY_TIME) {
				return { control: "delay_time", bus: busKey, delayMs: roundHalf(sevenBitToLinear(va, 0, 170, 0.5)) };
			}
		}
		const stfxIdx = QU_STFX_BYTES.indexOf(chByte);
		if (stfxIdx >= 0 && chByte !== QU_BUS_BYTE.MTX2 && paramId === QU_PARAM.FADER) {
			return { control: "stfx_fader", stripId: 24 + stfxIdx, db: qu7BitFaderToDb(va) };
		}
		const ch = quByteToInputCh(chByte);
		if (ch === null) return null;
		switch (paramId) {
			case QU_PARAM.FADER: return { control: "fader", ch, db: qu7BitFaderToDb(va), raw7: va };
			case QU_PARAM.LR_ASSIGN: return { control: "lr_assign", ch, value: va >= 1 };
			case QU_PARAM.PREAMP_SOURCE: return { control: "preamp_source", ch, source: va >= 1 ? "dsnake" : "local" };
			case QU_PARAM.DSNAKE_PATCH: return { control: "dsnake_patch", ch, socket: va };
			case QU_PARAM.PREAMP_GAIN: return { control: "preamp_gain", ch, gainDb: Math.round(sevenBitToLinear(va, -5, 60, 1)), source: "local" };
			case QU_PARAM.DSNAKE_GAIN: return { control: "preamp_gain", ch, gainDb: Math.round(sevenBitToLinear(va, 5, 60, 1)), source: "dsnake", socket: vx };
			case QU_PARAM.DSNAKE_PAD: return { control: "pad", ch, value: va >= 1, source: "dsnake", socket: vx };
			case QU_PARAM.DSNAKE_48V: return { control: "phantom", ch, value: va >= 1, source: "dsnake", socket: vx };
			case QU_PARAM.PHANTOM_48V: return { control: "phantom", ch, value: va >= 1, source: "local" };
			case QU_PARAM.POLARITY: return { control: "polarity", ch, value: va >= 1 };
			case QU_PARAM.HPF_IN: return { control: "hpf_in", ch, value: va >= 1 };
			case QU_PARAM.HPF_FREQ: return { control: "hpf_freq", ch, hz: sevenBitToLogFreq(va, 20, 2e4) };
			case QU_PARAM.PAN: return { control: "pan", ch, pan: qu7BitToPan(va) };
			case QU_PARAM.PEQ_IN: return { control: "peq_in", ch, enabled: va >= 1 };
			case QU_PARAM.PEQ_LF_TYPE: return { control: "peq_type", ch, band: 0, filterType: va === 0x06 ? "lowshelf" : "peaking" };
			case QU_PARAM.PEQ_HF_TYPE: return { control: "peq_type", ch, band: 3, filterType: va === 0x06 ? "highshelf" : "peaking" };
			case QU_PARAM.GATE_IN: return { control: "gate_in", ch, enabled: va >= 1 };
			case QU_PARAM.GATE_ATTACK: return { control: "gate_attack", ch, attackMs: sevenBitToLogFloat(va, 0.05, 300, 2) };
			case QU_PARAM.GATE_RELEASE: return { control: "gate_release", ch, releaseMs: Math.round(sevenBitToLogFloat(va, 10, 1e3, 0)) };
			case QU_PARAM.GATE_HOLD: return { control: "gate_hold", ch, holdMs: Math.round(sevenBitToLogFloat(va, 10, 5e3, 0)) };
			case QU_PARAM.GATE_THRESH: return { control: "gate_thresh", ch, threshold: Math.round(sevenBitToLinear(va, -72, 18, 1)) };
			case QU_PARAM.GATE_DEPTH: return { control: "gate_depth", ch, depth: Math.round(sevenBitToLinear(va, 0, 60, 1)) };
			case QU_PARAM.COMP_IN: return { control: "comp_in", ch, enabled: va >= 1 };
			case QU_PARAM.COMP_TYPE: return { control: "comp_type", ch, compType: clamp$1(va, 0, 3) };
			case QU_PARAM.COMP_KNEE: return { control: "comp_knee", ch, knee: va >= 1 ? 1 : 0 };
			case QU_PARAM.COMP_THRESH: return { control: "comp_thresh", ch, threshold: Math.round(sevenBitToLinear(va, -46, 18, 1)) };
			case QU_PARAM.COMP_RATIO: return { control: "comp_ratio", ch, ratio: qu7BitToCompRatio(va) };
			case QU_PARAM.COMP_ATTACK: return { control: "comp_attack", ch, attackMs: sevenBitToLogFloat(va, 0.3, 300, 1) };
			case QU_PARAM.COMP_RELEASE: return { control: "comp_release", ch, releaseMs: Math.round(sevenBitToLogFloat(va, 100, 2e3, 0)) };
			case QU_PARAM.COMP_MAKEUP: return { control: "comp_makeup", ch, makeupDb: roundHalf(sevenBitToLinear(va, 0, 18, 0.5)) };
			case QU_PARAM.DELAY_IN: return { control: "delay_in", ch, enabled: va >= 1 };
			case QU_PARAM.DELAY_TIME: return { control: "delay_time", ch, delayMs: roundHalf(clamp$1(va, 0, 0x40) / 0x40 * 85) };
			case QU_PARAM.PAFL: return { control: "pafl", ch, value: va >= 1 };
			case QU_PARAM.SEND_LEVEL: {
				const destBus = QU_VX_TO_BUS[vx];
				if (!destBus || destBus === "LR") return null;
				return { control: "send", ch, bus: destBus, db: qu7BitFaderToDb(va) };
			}
			case QU_PARAM.MIX_ASSIGN: {
				const destBus = QU_VX_TO_BUS[vx];
				if (!destBus) return null;
				return { control: "mix_assign", ch, bus: destBus, value: va >= 1 };
			}
			case QU_PARAM.MIX_PRE_POST: {
				const destBus = QU_VX_TO_BUS[vx];
				if (!destBus) return null;
				return { control: "mix_pre_post", ch, bus: destBus, pre: va >= 1 };
			}
			default: {
				for (let band = 0; band < 4; band++) {
					const base = QU_PEQ_BAND_BASES[band];
					if (paramId === base) return { control: "peq_gain", ch, band, gain: roundHalf(sevenBitToCentered(va, -15, 15, 0x40, 0.5)) };
					if (paramId === base + 1) return { control: "peq_freq", ch, band, freq: sevenBitToLogFreq(va, 20, 2e4) };
					if (paramId === base + 2) return { control: "peq_q", ch, band, q: sevenBitToPeqQ(va) };
				}
				return null;
			}
		}
	}
};
function formatHz(hz) {
	return hz >= 1e3 ? `${(hz / 1e3).toFixed(2)} kHz` : `${Math.round(hz)} Hz`;
}
function formatDb(db) {
	if (db <= -59.5) return "-inf";
	return `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;
}
function formatPan(pan) {
	if (Math.abs(pan) <= 2) return "C";
	return pan < 0 ? `L${Math.abs(Math.round(pan))}` : `R${Math.round(pan)}`;
}
function describeQuEvent(ev, getChannelName) {
	const chLabel = (ch) => {
		const n = getChannelName ? getChannelName(ch).trim() : "";
		const code = `CH ${String(ch + 1).padStart(2, "0")}`;
		return n ? `${code} (${n})` : code;
	};
	switch (ev.control) {
		case "fader": return { category: "FADERS", ch: ev.ch, summary: `${chLabel(ev.ch)} Fader -> ${formatDb(ev.db)}` };
		case "send": return { category: "FADERS", ch: ev.ch, summary: `${chLabel(ev.ch)} Send [${ev.bus}] -> ${formatDb(ev.db)}` };
		case "bus_fader": return { category: "FADERS", ch: null, summary: `Bus [${ev.bus}] Master -> ${formatDb(ev.db)}` };
		case "stfx_fader": return { category: "FADERS", ch: null, summary: `Layer 3 Strip #${ev.stripId - 23} -> ${formatDb(ev.db)}` };
		case "mute": return { category: "MUTES_PAFL", ch: ev.ch, summary: `${chLabel(ev.ch)} Mute -> ${ev.mute ? "ON" : "OFF"}` };
		case "bus_mute": return { category: "MUTES_PAFL", ch: null, summary: `Bus [${ev.bus}] Mute -> ${ev.mute ? "ON" : "OFF"}` };
		case "stfx_mute": return { category: "MUTES_PAFL", ch: null, summary: `Layer 3 Strip #${ev.stripId - 23} Mute -> ${ev.mute ? "ON" : "OFF"}` };
		case "lr_assign": return { category: "MUTES_PAFL", ch: ev.ch, summary: `${chLabel(ev.ch)} LR Assign -> ${ev.value ? "ON" : "OFF"}` };
		case "mix_assign": return { category: "MUTES_PAFL", ch: ev.ch, summary: `${chLabel(ev.ch)} Mix [${ev.bus}] Assign -> ${ev.value ? "ON" : "OFF"}` };
		case "mix_pre_post": return { category: "MUTES_PAFL", ch: ev.ch, summary: `${chLabel(ev.ch)} Mix [${ev.bus}] -> ${ev.pre ? "PRE" : "POST"}` };
		case "pafl": return { category: "MUTES_PAFL", ch: ev.ch, summary: `${chLabel(ev.ch)} PAFL -> ${ev.value ? "ON" : "OFF"}` };
		case "bus_pafl": return { category: "MUTES_PAFL", ch: null, summary: `Bus [${ev.bus}] PAFL -> ${ev.value ? "ON" : "OFF"}` };
		case "sel": return { category: "MUTES_PAFL", ch: ev.ch, summary: `${chLabel(ev.ch)} Selected` };
		case "preamp_source": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Preamp Source -> ${ev.source === "dsnake" ? "dSNAKE" : "Local"}` };
		case "dsnake_patch": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} dSNAKE Patch -> Socket #${(ev.socket ?? 0) + 1}` };
		case "preamp_gain": return {
			category: "EQ_COMP",
			ch: ev.ch,
			summary: `${chLabel(ev.ch)} ${ev.source === "dsnake" ? `dSNAKE #${(ev.socket ?? 0) + 1} ` : ""}Preamp Gain -> ${ev.gainDb >= 0 ? "+" : ""}${ev.gainDb} dB`
		};
		case "pad": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Pad -> ${ev.value ? "ON (-20 dB)" : "OFF"}` };
		case "phantom": return {
			category: "EQ_COMP",
			ch: ev.ch,
			summary: `${chLabel(ev.ch)} ${ev.source === "dsnake" ? `dSNAKE #${(ev.socket ?? 0) + 1} ` : ""}+48V Phantom -> ${ev.value ? "ON" : "OFF"}`
		};
		case "polarity": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Polarity -> ${ev.value ? "180° INV" : "NORM"}` };
		case "hpf_in": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} HPF -> ${ev.value ? "IN" : "OUT"}` };
		case "hpf_freq": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} HPF Cutoff -> ${Math.round(ev.hz)} Hz` };
		case "pan": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Pan -> ${formatPan(ev.pan)}` };
		case "peq_in": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} 4-Band PEQ -> ${ev.enabled ? "IN" : "BYPASS"}` };
		case "peq_freq": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} PEQ ${PEQ_BAND_NAMES[ev.band]} Freq -> ${formatHz(ev.freq)}` };
		case "peq_gain": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} PEQ ${PEQ_BAND_NAMES[ev.band]} Gain -> ${formatDb(ev.gain)}` };
		case "peq_q": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} PEQ ${PEQ_BAND_NAMES[ev.band]} Width (Q) -> ${ev.q.toFixed(1)}` };
		case "peq_type": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} PEQ ${PEQ_BAND_NAMES[ev.band]} Shape -> ${ev.filterType}` };
		case "gate_in": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Noise Gate -> ${ev.enabled ? "IN" : "BYPASS"}` };
		case "gate_thresh": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Gate Thresh -> ${ev.threshold} dB` };
		case "gate_depth": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Gate Depth -> ${ev.depth} dB` };
		case "gate_attack": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Gate Attack -> ${ev.attackMs} ms` };
		case "gate_hold": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Gate Hold -> ${ev.holdMs} ms` };
		case "gate_release": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Gate Release -> ${ev.releaseMs} ms` };
		case "comp_in": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Compressor -> ${ev.enabled ? "IN" : "BYPASS"}` };
		case "comp_type": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Type -> ${COMP_TYPE_NAMES[ev.compType] ?? `Type ${ev.compType}`}` };
		case "comp_knee": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Knee -> ${ev.knee ? "Soft" : "Hard"}` };
		case "comp_thresh": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Thresh -> ${ev.threshold} dB` };
		case "comp_ratio": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Ratio -> ${ev.ratio.toFixed(1)}:1` };
		case "comp_attack": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Attack -> ${ev.attackMs} ms` };
		case "comp_release": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Release -> ${ev.releaseMs} ms` };
		case "comp_makeup": return { category: "EQ_COMP", ch: ev.ch, summary: `${chLabel(ev.ch)} Comp Makeup -> +${ev.makeupDb.toFixed(1)} dB` };
		case "delay_in": return { category: "EQ_COMP", ch: ev.bus ? null : ev.ch, summary: `${ev.bus ? `Bus [${ev.bus}]` : chLabel(ev.ch)} Delay -> ${ev.enabled ? "IN" : "BYPASS"}` };
		case "delay_time": return { category: "EQ_COMP", ch: ev.bus ? null : ev.ch, summary: `${ev.bus ? `Bus [${ev.bus}]` : chLabel(ev.ch)} Delay Time -> ${ev.delayMs} ms` };
		case "geq_band": return { category: "EQ_COMP", ch: null, summary: `GEQ [${ev.bus}] ${formatHz(ev.hz)} -> ${formatDb(ev.db)}` };
		case "geq_in": return { category: "EQ_COMP", ch: null, summary: `GEQ [${ev.bus}] -> ${ev.enabled ? "IN" : "BYPASS"}` };
		case "channel_name": return { category: "SYS", ch: ev.ch, summary: `CH ${String(ev.ch + 1).padStart(2, "0")} Name -> "${ev.name}"` };
		case "bus_name": return { category: "SYS", ch: null, summary: `Bus [${ev.bus}] Name -> "${ev.name}"` };
		case "stfx_name": return { category: "SYS", ch: null, summary: `Layer 3 Strip #${ev.stripId - 23} Name -> "${ev.name}"` };
		case "scene_recall": return { category: "SYS", ch: null, summary: `Scene Recall -> Scene ${ev.scene}` };
		case "sysex_state_request": return { category: "SYS", ch: null, summary: `SysEx All-Call State Dump Request (${ev.ipadFlag ? "iPad Flag=1" : "Flag=0"})` };
		case "sysex_firmware": return { category: "SYS", ch: null, summary: `${ev.modelName || "Qu"} Handshake OK (V${ev.version}${typeof ev.midiCh === "number" ? `, Ch ${ev.midiCh + 1}` : ""})` };
		case "sysex_sync_complete": return { category: "SYS", ch: null, summary: `SysEx End Sync Complete (0x14, MIDI Ch ${ev.midiCh + 1})` };
		case "sysex_get_name": return { category: "SYS", ch: null, summary: `SysEx Get Name (0x01, 0x${(ev.chByte ?? 0).toString(16).toUpperCase()})` };
		case "sysex_meters_toggle": return { category: "SYS", ch: null, summary: `SysEx Meters Stream (0x12) -> ${ev.enabled ? "ON" : "OFF"}` };
		case "softkey": return { category: "SYS", ch: null, summary: `SoftKey ${ev.key ?? "?"}${ev.action ? ` (${ev.action})` : ""}` };
		default: return { category: "SYS", ch: null, summary: `${ev.control || "unknown"}` };
	}
}
function getControlLockKey(ev) {
	switch (ev.control) {
		case "fader": return `fader:${ev.ch}`;
		case "send": return `send:${ev.ch}:${ev.bus}`;
		case "bus_fader": return `bus_fader:${ev.bus}`;
		case "stfx_fader": return `stfx_fader:${ev.stripId}`;
		case "preamp_gain": return `preamp_gain:${ev.ch}`;
		case "hpf_freq": return `hpf_freq:${ev.ch}`;
		case "pan": return `pan:${ev.ch}`;
		case "peq_freq":
		case "peq_gain":
		case "peq_q": return `${ev.control}:${ev.ch}:${ev.band}`;
		case "gate_thresh":
		case "gate_depth":
		case "gate_attack":
		case "gate_hold":
		case "gate_release":
		case "comp_thresh":
		case "comp_ratio":
		case "comp_attack":
		case "comp_release":
		case "comp_makeup": return `${ev.control}:${ev.ch}`;
		case "delay_time": return ev.bus ? `delay_time:bus:${ev.bus}` : `delay_time:${ev.ch}`;
		case "geq_band": return `geq:${ev.bus}:${ev.bandIdx}`;
		case "softkey": return null;
		default: return null;
	}
}
