// src/components/ProtocolDiagnostics.tsx
var FIXED_BUGS = [
	{
		title: "1. Official 13-Point Fader Taper (0.0 dB === 0x62, Not 0x6B)",
		cause: "Legacy bridges assumed linear scaling with 0.0 dB at 0x6B (107), causing motorized hardware faders to sit several dB off across every mix and send.",
		fix: "Implemented the official Allen & Heath Qu V1.9+ 13-point piecewise linear taper (-inf=0x00, -10 dB=0x3F, 0.0 dB=0x62, +10 dB=0x7F) in both directions."
	},
	{
		title: "2. Separate Send / Assign VX Index (M1=0x00, Not 0x60)",
		cause: "Sends previously reused QU_BUS_BYTE (0x60 for Mix 1) inside CC 38 instead of the official V1.9+ destination index (0x00..0x06, 0x08..0x09, 0x0C..0x0D, 0x10..0x13).",
		fix: "Split QU_BUS_BYTE (CH) from QU_SEND_VX / QU_VX_TO_BUS (CC 38) across SEND_LEVEL (0x20), MIX_ASSIGN (0x55), and MIX_PRE_POST (0x50)."
	},
	{
		title: "3. NRPN Parameter IDs, Booleans (0/1), Pan & Safe PAFL (0x51)",
		cause: "Legacy IDs used wrong CC 98 offsets, sent 0x7F for booleans, allowed Pan > 0x4A, and mapped PAFL to 0x5F — which is Remote Shutdown on real Qu hardware!",
		fix: "Updated all V1.9+ NRPN IDs (PEQ 0x01..0x11, HPF 0x13/0x14, Gate 0x41..0x46, Comp 0x61..0x68, GEQ 0x70/0x71), locked boolean TX to 0x00/0x01, clamped Pan to 0x00..0x4A, and moved PAFL to 0x51."
	},
	{
		title: "4. Per-Channel NRPN Parameter Latching & Running Status",
		cause: "Clearing NRPN MSB/LSB after CC 38 dropped consecutive fader sweep updates and multi-param dumps when real Qu desks omitted repeated CC 99/98 bytes.",
		fix: "QuMidiStreamParser maintains per-MIDI-channel NRPN state, clears ONLY Data MSB on CC 38 (keeping MSB & LSB latched until Null 127/127), strips 0xFE anywhere, and reassembles 1-byte TCP chunks."
	},
	{
		title: "5. All-Call SysEx Handshake, Names (0x01–0x03) & Meters (0x12/0x13)",
		cause: "Hardcoding MIDI Ch 1 silently failed when desks used Ch 2–16, scribble strips stayed blank, and no live hardware meters were decoded.",
		fix: "Sends official 12-byte All-Call (7F 10 01 F7), parses 14-byte BoxID/FW reply (0x11) + 0x14 End Sync to auto-lock MIDI Ch, syncs 6-char scribble names, and decodes packed 0x13 7Q8 meters."
	},
	{
		title: "6. Single-Slot TCP 51325 Serialization, dSNAKE & Echo-Guard",
		cause: "Unserialized socket writes, 60–120 Hz slider floods, and missing dSNAKE preamp routing (0x57–0x5D) caused dropped frames, wrong socket gain/48V, and contention hangs.",
		fix: "Uses one serialized TX loop with coalesced continuous NRPNs, FIFO discrete/SysEx ordering, Touch-Lockout Echo-Guard with bulk-sync bypass, dSNAKE socket routing, and contention/auto-reconnect recovery."
	}
];
var ProtocolDiagnostics = ({ family, midiChannel, onTriggerLiveHardwareCheck, downloadingKind, onDownloadBundle }) => {
	const [results, setResults] = import_react.useState(null);
	const runStressSuite = () => {
		const rows = [];
		const chN = midiChannel & 0x0F;
		const ccSt = 0xB0 | chN;
		// 1. All-Call SysEx (7F 10 01 F7) & 14-byte BoxID=02 Qu-24 reply + 0x14 End Sync
		const req = buildQuSysExStateRequest(midiChannel, "classic", 1);
		const reqOk = req.length === 12 && req[8] === 0x7F && req[9] === 0x10 && req[10] === 0x01 && req[11] === 0xF7;
		const pSys = new QuMidiStreamParser("classic", null);
		const fwReply = [0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00, 0x03, 0x11, 0x02, 0x01, 0x09, 0xF7];
		const endSync = [0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00, 0x03, 0x14, 0xF7];
		const sysParsed = pSys.feed([...fwReply, ...endSync]);
		const sysOk = reqOk && sysParsed.length === 2 && sysParsed[0].event.control === "sysex_firmware" && sysParsed[0].event.midiCh === 3 && sysParsed[0].event.modelName === "Qu-24" && sysParsed[0].event.version === "1.9" && sysParsed[1].event.control === "sysex_sync_complete";
		rows.push({
			id: "sysex",
			name: "1. All-Call SysEx (7F 10 01 F7) + BoxID=02 Qu-24 + 0x14 End Sync",
			passed: sysOk,
			detail: sysOk ? `12B All-Call OK; decoded ${sysParsed[0].event.modelName} V${sysParsed[0].event.version} on Ch ${sysParsed[0].event.midiCh + 1} + 0x14` : "SysEx handshake encode/decode mismatch"
		});
		// 2. 13-Point Fader Taper (0.0 dB === 0x62, -10 dB === 0x3F, +10 dB === 0x7F)
		const v0 = dbToQu7BitFader(0);
		const vm10 = dbToQu7BitFader(-10);
		const vp10 = dbToQu7BitFader(10);
		const fader0Bytes = encodeQuControl({ control: "fader", ch: 0, db: 0 }, midiChannel, "classic");
		const taperOk = v0 === 0x62 && vm10 === 0x3F && vp10 === 0x7F && dbToQu7BitFader(-60) === 0x00 && fader0Bytes[8] === 0x62 && fader0Bytes[11] === 0x07 && Math.abs(qu7BitFaderToDb(0x62)) < 0.01 && Math.abs(qu7BitFaderToDb(0x3F) + 10) < 0.01;
		rows.push({
			id: "taper",
			name: "2. 13-Point Fader Taper (0.0 dB === 0x62, -10 dB === 0x3F, +10 dB === 0x7F)",
			passed: taperOk,
			detail: `0dB=0x${v0.toString(16).toUpperCase()}, -10dB=0x${vm10.toString(16).toUpperCase()}, +10dB=0x${vp10.toString(16).toUpperCase()}, VX=0x0${fader0Bytes[11].toString(16)}`
		});
		// 3. Running Status + NRPN Parameter Latching + 1-byte TCP fragmentation + 0xFE
		const pLatch = new QuMidiStreamParser("classic", midiChannel);
		const rawLatch = [
			ccSt, 99, 0x23, 0xFE, 98, QU_PARAM.FADER,
			6, 0x3F, 0xFE, 38, 0x07,
			6, 0x4F, 38, 0x07,
			6, 0x62, 0xFE, 38, 0x07,
			0x90 | chN, 0x23, 0x7F, 0x90 | chN, 0x23, 0x00
		];
		const latchedOut = [];
		for (const byte of rawLatch) pLatch.feed([byte]).forEach((f) => latchedOut.push(f.event));
		const latchOk = latchedOut.length === 4 && latchedOut[0].db === -10 && latchedOut[1].db === -5 && latchedOut[2].db === 0 && latchedOut[3].control === "mute" && latchedOut[3].mute === true && pLatch.activeSenseCount === 3;
		rows.push({
			id: "latching",
			name: "3. Running Status + NRPN Latching + 1-Byte Frag + 0xFE + Mute Release",
			passed: latchOk,
			detail: `Decoded ${latchedOut.length}/4 events (3 latched faders -10/-5/0 dB + 1 mute, ${pLatch.activeSenseCount} 0xFE stripped)`
		});
		// 4. Official 4-Band PEQ (0x01..0x11, VX=0x00 on PEQ_IN, 0dB===0x40, LF/HF Type 0x00/0x06, LM/HM ignored)
		const peqInB = encodeQuControl({ control: "peq_in", ch: 1, enabled: true }, midiChannel, "classic");
		const peqG0B = encodeQuControl({ control: "peq_gain", ch: 1, band: 2, gain: 0 }, midiChannel, "classic");
		const peqLfShelf = encodeQuControl({ control: "peq_type", ch: 1, band: 0, filterType: "lowshelf" }, midiChannel, "classic");
		const peqHfBell = encodeQuControl({ control: "peq_type", ch: 1, band: 3, filterType: "peaking" }, midiChannel, "classic");
		const peqLmType = encodeQuControl({ control: "peq_type", ch: 1, band: 1, filterType: "lowshelf" }, midiChannel, "classic");
		const peqHmType = encodeQuControl({ control: "peq_type", ch: 1, band: 2, filterType: "highshelf" }, midiChannel, "classic");
		const peqRound = new QuMidiStreamParser("classic", midiChannel).feed([
			...encodeQuControl({ control: "peq_freq", ch: 1, band: 2, freq: 2500 }, midiChannel, "classic"),
			...encodeQuControl({ control: "peq_gain", ch: 1, band: 2, gain: -6.5 }, midiChannel, "classic"),
			...encodeQuControl({ control: "peq_q", ch: 1, band: 2, q: 4.5 }, midiChannel, "classic")
		]);
		const peqOk = peqInB[5] === 0x11 && peqInB[8] === 0x01 && peqInB[11] === 0x00 && peqG0B[5] === 0x09 && peqG0B[8] === 0x40 && peqLfShelf[5] === 0x04 && peqLfShelf[8] === 0x06 && peqHfBell[5] === 0x10 && peqHfBell[8] === 0x00 && peqLmType.length === 0 && peqHmType.length === 0 && peqRound.length === 3;
		rows.push({
			id: "peq",
			name: "4. Official 4-Band PEQ (0x01..0x11, 0dB=0x40, LF/HF Type, LM/HM Ignored)",
			passed: peqOk,
			detail: peqOk ? `PEQ_IN VX=0x00 VA=0x01, 0dB=0x40, LF Shelf=0x06, LM/HM=[], 3/3 round-trip` : "PEQ V1.9+ encoding mismatch"
		});
		// 5. HPF (0x13/0x14), Noise Gate (0x41..0x46), & Compressor (0x61..0x68, 2.6:1 === 0x50)
		const hpfInB = encodeQuControl({ control: "hpf_in", ch: 0, value: true }, midiChannel, "classic");
		const gateInB = encodeQuControl({ control: "gate_in", ch: 0, enabled: true }, midiChannel, "classic");
		const compRatioB = encodeQuControl({ control: "comp_ratio", ch: 0, ratio: 2.6 }, midiChannel, "classic");
		const dynEvents = [
			{ control: "hpf_in", ch: 0, value: true },
			{ control: "hpf_freq", ch: 0, hz: 120 },
			{ control: "gate_in", ch: 0, enabled: true },
			{ control: "gate_thresh", ch: 0, threshold: -36 },
			{ control: "gate_depth", ch: 0, depth: 24 },
			{ control: "gate_attack", ch: 0, attackMs: 2.0 },
			{ control: "gate_hold", ch: 0, holdMs: 80 },
			{ control: "gate_release", ch: 0, releaseMs: 250 },
			{ control: "comp_in", ch: 0, enabled: true },
			{ control: "comp_type", ch: 0, compType: 2 },
			{ control: "comp_knee", ch: 0, knee: 1 },
			{ control: "comp_thresh", ch: 0, threshold: -18 },
			{ control: "comp_ratio", ch: 0, ratio: 2.6 },
			{ control: "comp_attack", ch: 0, attackMs: 12 },
			{ control: "comp_release", ch: 0, releaseMs: 300 },
			{ control: "comp_makeup", ch: 0, makeupDb: 3.5 }
		];
		const dynOut = new QuMidiStreamParser("classic", midiChannel).feed(dynEvents.flatMap((e) => encodeQuControl(e, midiChannel, "classic")));
		const dynOk = hpfInB[5] === 0x14 && hpfInB[11] === 0x00 && gateInB[5] === 0x46 && gateInB[11] === 0x00 && compRatioB[5] === 0x65 && compRatioB[8] === 0x50 && dynOut.length === dynEvents.length;
		rows.push({
			id: "dyn",
			name: "5. HPF (0x13/0x14), Gate (0x41..0x46) & Comp (0x61..0x68, 2.6:1 === 0x50)",
			passed: dynOk,
			detail: `${dynOut.length}/${dynEvents.length} params OK; Ratio 2.6:1 = 0x${compRatioB[8].toString(16).toUpperCase()}`
		});
		// 6. Pan (0x00..0x25..0x4A), Polarity (0x6A), PAFL (0x51), Local/dSNAKE Preamp & +48V
		const panL = encodeQuControl({ control: "pan", ch: 0, pan: -100 }, midiChannel, "classic");
		const panC = encodeQuControl({ control: "pan", ch: 0, pan: 0 }, midiChannel, "classic");
		const panR = encodeQuControl({ control: "pan", ch: 0, pan: 100 }, midiChannel, "classic");
		const polB = encodeQuControl({ control: "polarity", ch: 0, value: true }, midiChannel, "classic");
		const paflB = encodeQuControl({ control: "pafl", ch: 0, value: true }, midiChannel, "classic");
		const locGainB = encodeQuControl({ control: "preamp_gain", ch: 0, gainDb: 30, source: "local" }, midiChannel, "classic");
		const loc48B = encodeQuControl({ control: "phantom", ch: 0, value: true, source: "local" }, midiChannel, "classic");
		const dsGainB = encodeQuControl({ control: "preamp_gain", ch: 1, gainDb: 32, source: "dsnake", socket: 5 }, midiChannel, "classic");
		const ds48B = encodeQuControl({ control: "phantom", ch: 1, value: true, source: "dsnake", socket: 5 }, midiChannel, "classic");
		const preOk = panL[8] === 0x00 && panC[8] === 0x25 && panR[8] === 0x4A && polB[5] === 0x6A && polB[8] === 0x01 && paflB[5] === 0x51 && paflB[8] === 0x01 && paflB[5] !== 0x5F && locGainB[5] === 0x19 && loc48B[5] === 0x69 && dsGainB[5] === 0x58 && dsGainB[11] === 5 && ds48B[5] === 0x5A && ds48B[11] === 5;
		rows.push({
			id: "preamp",
			name: "6. Pan (0x00/0x25/0x4A), Polarity (0x6A), PAFL (0x51) & Local/dSNAKE",
			passed: preOk,
			detail: preOk ? "Pan L/C/R=0x00/0x25/0x4A, PAFL=0x51 (safe), dSNAKE #6 0x58/0x5A VX=0x05" : "Preamp/Pan/PAFL wire error"
		});
		// 7. Sends-on-Faders SEND_VX & 28-Band GEQ (0x70, VX=0x00..0x1B, GEQ_IN=0x71)
		const sM1 = encodeQuControl({ control: "send", ch: 0, bus: "M1", db: 0 }, midiChannel, "classic");
		const sFx1 = encodeQuControl({ control: "send", ch: 0, bus: "FX1", db: -10 }, midiChannel, "classic");
		const sGrp1 = encodeQuControl({ control: "send", ch: 0, bus: "GRP1", db: 0 }, midiChannel, "classic");
		const sMtx1 = encodeQuControl({ control: "send", ch: 0, bus: "MTX1", db: 0 }, midiChannel, "classic");
		const geqBandB = encodeQuControl({ control: "geq_band", bus: "M1", bandIdx: 27, hz: 16e3, db: 0 }, midiChannel, "classic");
		const geqInB = encodeQuControl({ control: "geq_in", bus: "M1", enabled: true }, midiChannel, "classic");
		const sendGeqOk = sM1[11] === 0x00 && sM1[8] === 0x62 && sFx1[11] === 0x10 && sFx1[8] === 0x3F && sGrp1[11] === 0x08 && sMtx1[11] === 0x0C && geqBandB[2] === 0x60 && geqBandB[5] === 0x70 && geqBandB[8] === 0x40 && geqBandB[11] === 0x1B && geqInB[5] === 0x71 && geqInB[8] === 0x01 && geqInB[11] === 0x00;
		rows.push({
			id: "send_geq",
			name: "7. Sends SEND_VX (M1=0x00, FX1=0x10, GRP1=0x08, MTX1=0x0C) & 28-GEQ",
			passed: sendGeqOk,
			detail: sendGeqOk ? "M1=0x00, FX1=0x10, GRP1=0x08, MTX1=0x0C; GEQ 0x70 VX=0x00..0x1B, IN=0x71" : "SEND_VX or GEQ mismatch"
		});
		// 8. TX Coalescer + Echo-Guard bulk-sync bypass
		const dispatched = [];
		const coalescer = new QuTxCoalescer((i) => dispatched.push(i.event), 50);
		for (let k = 0; k < 25; k++) {
			const ev = { control: "fader", ch: 0, db: -30 + k, raw7: 0 };
			coalescer.enqueue(ev, encodeQuControl(ev, midiChannel, family), 1e3);
		}
		const gateToggle = { control: "gate_in", ch: 0, enabled: true };
		coalescer.enqueue(gateToggle, encodeQuControl(gateToggle, midiChannel, family), 1e3);
		const muteEv = { control: "mute", ch: 0, mute: true };
		coalescer.enqueue(muteEv, encodeQuControl(muteEv, midiChannel, family), 1e3);
		coalescer.flushAll();
		const guard = new EchoGuard();
		guard.markLocalTouch("gate_thresh:0", 250, 1e3);
		const guardOk = guard.shouldBlockRemote("gate_thresh:0", false, 1100) && !guard.shouldBlockRemote("gate_thresh:0", true, 1100);
		const gateIdx = dispatched.findIndex((e) => e.control === "gate_in");
		const muteIdx = dispatched.findIndex((e) => e.control === "mute");
		const lastFaderIdx = dispatched.map((e) => e.control).lastIndexOf("fader");
		const coalOk = coalescer.totalCoalesced >= 20 && gateIdx >= 0 && muteIdx > gateIdx && lastFaderIdx > muteIdx && dispatched[lastFaderIdx]?.db === -6 && guardOk;
		rows.push({
			id: "coalescer",
			name: "8. TX Burst Coalescer (Discrete FIFO) + Echo-Guard Bulk-Sync Bypass",
			passed: coalOk,
			detail: `Collapsed 25 fader ticks (${coalescer.totalCoalesced} coalesced), preserved Gate/Mute FIFO, bypassed lock on bulk sync`
		});
		setResults(rows);
		onTriggerLiveHardwareCheck();
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#2B4B6F] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "space-y-1 max-w-2xl",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
						className: "text-sm font-semibold text-[#E8EDF5]",
						children: "Standalone Local Desktop Application (macOS · Windows · Linux)"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "text-xs text-[#B8C4D8] leading-relaxed",
						children: [
							"Run SonicForge Qu Studio completely offline on your computer with direct LAN TCP 51325 access to your physical Allen & Heath Qu mixer. Includes a ready-to-launch macOS ",
							/* @__PURE__ */ import_jsx_runtime.jsx("code", { className: "font-mono text-[#E8EDF5]", children: ".app" }),
							" bundle, Windows ",
							/* @__PURE__ */ import_jsx_runtime.jsx("code", { className: "font-mono text-[#E8EDF5]", children: ".bat" }),
							" & Linux ",
							/* @__PURE__ */ import_jsx_runtime.jsx("code", { className: "font-mono text-[#E8EDF5]", children: ".sh" }),
							" launchers, pre-built UI/3D venue, and a zero-dependency Python 3 Qu-Net runtime."
						]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => onDownloadBundle("tgz"),
							disabled: downloadingKind !== null,
							className: "px-4 py-2 text-xs font-mono font-semibold rounded border bg-[#10B981] border-[#34D399] text-[#05140E] hover:bg-[#19C98E] transition-colors whitespace-nowrap disabled:opacity-60",
							children: downloadingKind === "tgz" ? "Verifying…" : "Download for Mac (.tar.gz)"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => onDownloadBundle("zip"),
							disabled: downloadingKind !== null,
							className: "px-4 py-2 text-xs font-mono font-semibold rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#08131D] hover:bg-[#3CB4F4] transition-colors whitespace-nowrap disabled:opacity-60",
							children: downloadingKind === "zip" ? "Verifying…" : "Download Standalone (.zip)"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => onDownloadBundle("python"),
							disabled: downloadingKind !== null,
							className: "px-3.5 py-2 text-xs font-mono font-semibold rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#10B981] transition-colors whitespace-nowrap disabled:opacity-60",
							children: downloadingKind === "python" ? "Verifying…" : "Python Bridge Only (.py)"
						})
					]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
					className: "text-sm font-semibold text-[#E8EDF5]",
					children: "Official Allen & Heath Qu-24 V1.9+ Compliance Suite (8 Checks)"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "text-xs text-[#8E9BB0] mt-0.5",
					children: "Validates All-Call SysEx, 13-point fader taper (0x62), NRPN latching, PEQ/HPF/Gate/Comp, Pan/PAFL/dSNAKE, SEND_VX/28-GEQ, and TX Coalescer + Echo-Guard."
				})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: runStressSuite,
					className: "px-3.5 py-2 text-xs font-mono font-semibold rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0] transition-colors whitespace-nowrap",
					children: "Run 8-Check V1.9+ Suite"
				})]
			}),
			results && /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				"data-testid": "stress-test-results",
				className: `bg-[#13171F] border rounded-lg p-4 space-y-2 ${results.every((r) => r.passed) ? "border-[#10B981]/50" : "border-[#E53935]/60"}`,
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-between text-xs font-mono",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: results.every((r) => r.passed) ? "font-semibold text-[#10B981]" : "font-semibold text-[#FCA5A5]",
						children: [
							"Compliance Complete: ",
							results.filter((r) => r.passed).length,
							"/",
							results.length,
							" Passed"
						]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "text-[#8E9BB0]",
						children: [
							"Profile: ",
							family === "qu96" ? "Qu-5/6/7 96kHz" : "Qu Classic V1.9+",
							" · MIDI Ch ",
							midiChannel + 1
						]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "divide-y divide-[#1F2636] font-mono text-xs",
					children: results.map((r) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "py-2 flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: r.passed ? "text-[#10B981] font-semibold mr-2" : "text-[#E53935] font-semibold mr-2",
							children: r.passed ? "PASS" : "FAIL"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "text-[#E8EDF5]",
							children: r.name
						})] }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "text-[#8E9BB0] text-[11px]",
							children: r.detail
						})]
					}, r.id))
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg p-4 space-y-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
					className: "text-xs font-mono font-semibold text-[#E8EDF5]",
					children: "Official Allen & Heath Qu-24 V1.9+ (ISS.2) Root Causes Fixed"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "grid grid-cols-1 md:grid-cols-2 gap-3",
					children: FIXED_BUGS.map((b) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#0D1017] border border-[#222938] rounded p-3 space-y-1.5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-xs font-semibold text-[#E8EDF5]", children: b.title }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "text-xs text-[#8E9BB0] leading-relaxed",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", { className: "text-[#F59E0B] font-medium", children: "Root Cause:" }), " ", b.cause]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "text-xs text-[#B8C4D8] leading-relaxed",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", { className: "text-[#10B981] font-medium", children: "Fix:" }), " ", b.fix]
							})
						]
					}, b.title))
				})]
			})
		]
	});
};
