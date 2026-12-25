// src/components/DualDeskSimulator.tsx
var DualDeskSimulator = ({ appSnapshot, virtualDesk, selectedCh, runningStatusEnabled, fragmentationEnabled, onSelectCh, onHardwareMove, onAppMove, onToggleRunningStatus, onToggleFragmentation, onPullDesk, onPushMix }) => {
	const [sweeping, setSweeping] = import_react.useState(false);
	const hwStrip = virtualDesk.strips[selectedCh] ?? virtualDesk.strips[0];
	const appStrip = appSnapshot.strips[selectedCh] ?? appSnapshot.strips[0];
	const runMotorizedSweep = () => {
		if (sweeping) return;
		setSweeping(true);
		const steps = [
			-24,
			-18,
			-12,
			-6,
			-3,
			0,
			-4.5
		];
		steps.forEach((db, idx) => {
			setTimeout(() => {
				onHardwareMove({
					control: "fader",
					ch: selectedCh,
					db,
					raw7: 0
				});
				if (idx === 2) onHardwareMove({
					control: "peq_gain",
					ch: selectedCh,
					band: 2,
					gain: -5.5
				});
				if (idx === 4) onHardwareMove({
					control: "comp_thresh",
					ch: selectedCh,
					threshold: -22
				});
				if (idx === steps.length - 1) setSweeping(false);
			}, idx * 55);
		});
	};
	const checks = [
		{
			label: "Channel Fader",
			hw: formatDb(hwStrip.fader),
			app: formatDb(appStrip.fader),
			ok: Math.abs(hwStrip.fader - appStrip.fader) <= .6
		},
		{
			label: "Mute Switch",
			hw: hwStrip.mute ? "MUTED" : "OPEN",
			app: appStrip.mute ? "MUTED" : "OPEN",
			ok: hwStrip.mute === appStrip.mute
		},
		{
			label: "Preamp Gain",
			hw: `${hwStrip.gain >= 0 ? "+" : ""}${hwStrip.gain} dB`,
			app: `${appStrip.gain >= 0 ? "+" : ""}${appStrip.gain} dB`,
			ok: Math.abs(hwStrip.gain - appStrip.gain) <= 1
		},
		{
			label: "HPF Cutoff / In",
			hw: `${hwStrip.hpf ? "IN" : "OUT"} · ${Math.round(hwStrip.hpfHz)} Hz`,
			app: `${appStrip.hpf ? "IN" : "OUT"} · ${Math.round(appStrip.hpfHz)} Hz`,
			ok: hwStrip.hpf === appStrip.hpf && Math.abs(hwStrip.hpfHz - appStrip.hpfHz) <= 8
		},
		{
			label: "PEQ HM (Band 3)",
			hw: `${formatHz(hwStrip.peqBands[2].freq)} · ${formatDb(hwStrip.peqBands[2].gain)} · Q${hwStrip.peqBands[2].q.toFixed(1)}`,
			app: `${formatHz(appStrip.peqBands[2].freq)} · ${formatDb(appStrip.peqBands[2].gain)} · Q${appStrip.peqBands[2].q.toFixed(1)}`,
			ok: Math.abs(hwStrip.peqBands[2].gain - appStrip.peqBands[2].gain) <= .6 && Math.abs(hwStrip.peqBands[2].q - appStrip.peqBands[2].q) <= .25
		},
		{
			label: "Noise Gate",
			hw: `${hwStrip.gateEnabled ? "IN" : "BYP"} · ${hwStrip.gateThresh ?? -40}dB · ${hwStrip.gateDepth ?? 20}dB`,
			app: `${appStrip.gateEnabled ? "IN" : "BYP"} · ${appStrip.gateThresh ?? -40}dB · ${appStrip.gateDepth ?? 20}dB`,
			ok: Boolean(hwStrip.gateEnabled) === Boolean(appStrip.gateEnabled) && Math.abs((hwStrip.gateThresh ?? -40) - (appStrip.gateThresh ?? -40)) <= 1
		},
		{
			label: "Compressor",
			hw: `${hwStrip.compEnabled ? "IN" : "BYP"} · ${hwStrip.compThresh}dB · ${hwStrip.compRatio.toFixed(1)}:1`,
			app: `${appStrip.compEnabled ? "IN" : "BYP"} · ${appStrip.compThresh}dB · ${appStrip.compRatio.toFixed(1)}:1`,
			ok: hwStrip.compEnabled === appStrip.compEnabled && Math.abs(hwStrip.compThresh - appStrip.compThresh) <= 1 && Math.abs(hwStrip.compRatio - appStrip.compRatio) <= .5
		},
		{
			label: "Mix 1 Send",
			hw: formatDb(hwStrip.sends.M1 ?? -60),
			app: formatDb(appStrip.sends.M1 ?? -60),
			ok: Math.abs((hwStrip.sends.M1 ?? -60) - (appStrip.sends.M1 ?? -60)) <= .6
		},
		{
			label: "Main LR Master",
			hw: formatDb(virtualDesk.busMasters.LR.fader),
			app: formatDb(appSnapshot.busMasters.LR.fader),
			ok: Math.abs(virtualDesk.busMasters.LR.fader - appSnapshot.busMasters.LR.fader) <= .6
		}
	];
	const syncedCount = checks.filter((c) => c.ok).length;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "bg-[#13171F] border border-[#262D3D] rounded-lg p-3 flex flex-wrap items-center justify-between gap-3",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
				className: "text-sm font-semibold text-[#E8EDF5]",
				children: "Bidirectional Dual-Desk Hardware Simulator"
			}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
				className: "text-xs text-[#8E9BB0] mt-0.5",
				children: "Controls on the left emulate physical Allen & Heath Qu-24 hardware transmitting raw MIDI/NRPN bytes; controls on the right drive the desk from the app."
			})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: onToggleRunningStatus,
						className: `px-2.5 py-1.5 text-xs font-mono rounded border transition-colors ${runningStatusEnabled ? "bg-[#22A7F0]/15 border-[#22A7F0] text-[#E8EDF5]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
						children: ["Running Status: ", runningStatusEnabled ? "On" : "Off"]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: onToggleFragmentation,
						className: `px-2.5 py-1.5 text-xs font-mono rounded border transition-colors ${fragmentationEnabled ? "bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
						children: ["1-Byte TCP Split: ", fragmentationEnabled ? "On" : "Off"]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						disabled: sweeping,
						onClick: runMotorizedSweep,
						className: "px-3 py-1.5 text-xs font-mono font-semibold rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#08131D] disabled:opacity-50",
						children: sweeping ? "Sweeping..." : "Test Rapid Hardware Sweep"
					})
				]
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "grid grid-cols-1 xl:grid-cols-2 gap-3 items-stretch",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#2B3345] rounded-lg p-4 space-y-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between border-b border-[#222938] pb-2.5",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "text-xs font-mono font-semibold text-[#10B981]",
							children: "VIRTUAL PHYSICAL ALLEN & HEATH QU-24"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-[11px] text-[#8E9BB0]",
							children: "Emits real Qu MIDI/NRPN wire packets (BOARD -> APP)"
						})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onPullDesk,
							className: "px-2.5 py-1 text-xs font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#10B981]",
							children: "Emit SysEx Pull Dump"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "grid grid-cols-4 sm:grid-cols-8 gap-1.5",
						children: virtualDesk.strips.slice(0, 8).map((s) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: `bg-[#0E1219] border rounded p-1.5 flex flex-col items-center gap-1.5 ${s.id === selectedCh ? "border-[#10B981]" : "border-[#232A38]"}`,
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: () => onSelectCh(s.id),
									className: "w-full text-center font-mono text-[9.5px] text-[#D5DEE9] truncate",
									children: ["CH", String(s.id + 1).padStart(2, "0")]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									"data-testid": `hw-ch-${s.id + 1}-db`,
									className: "font-mono text-[9.5px] text-[#10B981] tabular-nums",
									children: formatDb(s.fader)
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									"aria-label": `Hardware CH ${s.id + 1} fader`,
									type: "range",
									min: -60,
									max: 10,
									step: .5,
									value: s.fader,
									onChange: (e) => onHardwareMove({
										control: "fader",
										ch: s.id,
										db: Number(e.target.value),
										raw7: 0
									}),
									className: "vertical-fader compact-fader"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									"data-testid": `hw-ch-${s.id + 1}-mute`,
									onClick: () => onHardwareMove({
										control: "mute",
										ch: s.id,
										mute: !s.mute
									}),
									className: `w-full py-0.5 text-[9px] font-mono font-semibold rounded border ${s.mute ? "bg-[#E53935] border-[#FF8A80] text-white" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
									children: s.mute ? "MUTED" : "MUTE"
								})
							]
						}, s.id))
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#0D1017] border border-[#222938] rounded p-3 space-y-2.5",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center justify-between text-xs font-mono",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								className: "text-[#E8EDF5] font-semibold",
								children: [
									"Hardware Processing Knobs · CH ",
									String(hwStrip.id + 1).padStart(2, "0"),
									hwStrip.name.trim() ? ` (${hwStrip.name.trim()})` : ""
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								className: "text-[#8E9BB0]",
								children: ["CH 0x", (0x20 + hwStrip.id).toString(16).toUpperCase().padStart(2, "0")]
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] font-mono",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "space-y-1",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-[#8E9BB0]",
											children: "HW Preamp Gain"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "tabular-nums text-[#E8EDF5]",
											children: [
												hwStrip.gain >= 0 ? "+" : "",
												hwStrip.gain,
												" dB"
											]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Hardware Preamp Gain",
										type: "range",
										min: -5,
										max: 60,
										step: 1,
										value: hwStrip.gain,
										onChange: (e) => onHardwareMove({
											control: "preamp_gain",
											ch: hwStrip.id,
											gainDb: Number(e.target.value)
										}),
										className: "console-slider accent-crimson"
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "space-y-1",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-[#8E9BB0]",
											children: "HW HPF Cutoff"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "tabular-nums text-[#E8EDF5]",
											children: [Math.round(hwStrip.hpfHz), " Hz"]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Hardware HPF Cutoff",
										type: "range",
										min: 20,
										max: 2e3,
										step: 5,
										value: Math.min(2e3, hwStrip.hpfHz),
										onChange: (e) => onHardwareMove({
											control: "hpf_freq",
											ch: hwStrip.id,
											hz: Number(e.target.value)
										}),
										className: "console-slider"
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "space-y-1",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "text-[#8E9BB0]",
											children: [
												"HW PEQ ",
												PEQ_BAND_NAMES[2],
												" Gain"
											]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "tabular-nums text-[#E8EDF5]",
											children: formatDb(hwStrip.peqBands[2].gain)
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Hardware PEQ HM Gain",
										type: "range",
										min: -15,
										max: 15,
										step: .5,
										value: hwStrip.peqBands[2].gain,
										onChange: (e) => onHardwareMove({
											control: "peq_gain",
											ch: hwStrip.id,
											band: 2,
											gain: Number(e.target.value)
										}),
										className: "console-slider accent-crimson"
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "space-y-1",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-[#8E9BB0]",
											children: "HW Comp Threshold"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "tabular-nums text-[#E8EDF5]",
											children: [hwStrip.compThresh, " dB"]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Hardware Compressor Threshold",
										type: "range",
										min: -46,
										max: 18,
										step: 1,
										value: hwStrip.compThresh,
										onChange: (e) => onHardwareMove({
											control: "comp_thresh",
											ch: hwStrip.id,
											threshold: Number(e.target.value)
										}),
										className: "console-slider accent-amber"
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "space-y-1",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-[#8E9BB0]",
											children: "HW Mix 1 Send"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "tabular-nums text-[#E8EDF5]",
											children: formatDb(hwStrip.sends.M1)
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Hardware Mix 1 Send",
										type: "range",
										min: -60,
										max: 10,
										step: .5,
										value: hwStrip.sends.M1,
										onChange: (e) => onHardwareMove({
											control: "send",
											ch: hwStrip.id,
											bus: "M1",
											db: Number(e.target.value)
										}),
										className: "console-slider"
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "space-y-1",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-[#8E9BB0]",
											children: "HW Comp Ratio"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "tabular-nums text-[#E8EDF5]",
											children: [hwStrip.compRatio.toFixed(1), ":1"]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Hardware Compressor Ratio",
										type: "range",
										min: 1,
										max: 20,
										step: .5,
										value: hwStrip.compRatio,
										onChange: (e) => onHardwareMove({
											control: "comp_ratio",
											ch: hwStrip.id,
											ratio: Number(e.target.value)
										}),
										className: "console-slider accent-amber"
									})]
								})
							]
						})]
					})
				]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#2B3345] rounded-lg p-4 flex flex-col justify-between gap-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between border-b border-[#222938] pb-2.5",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "text-xs font-mono font-semibold text-[#22A7F0]",
							children: "SONICFORGE APP CONTROL SURFACE & SYNC PARITY"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-[11px] text-[#8E9BB0]",
							children: "Sends coalesced 3ms-paced MIDI/NRPN packets (APP -> BOARD)"
						})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onPushMix,
							className: "px-2.5 py-1 text-xs font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
							children: "Push Full Mix"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#0D1017] border border-[#222938] rounded p-3 space-y-2.5",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center justify-between text-xs font-mono",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								className: "text-[#E8EDF5] font-semibold",
								children: [
									"Drive Desk from App · CH ",
									String(appStrip.id + 1).padStart(2, "0"),
									appStrip.name.trim() ? ` (${appStrip.name.trim()})` : ""
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								"data-testid": "sync-parity-summary",
								className: syncedCount === checks.length ? "text-[#10B981]" : "text-[#F59E0B]",
								children: [
									syncedCount,
									"/",
									checks.length,
									" Synced"
								]
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] font-mono",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-[#8E9BB0]",
										children: "App Channel Fader"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "tabular-nums text-[#22A7F0]",
										children: formatDb(appStrip.fader)
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									"aria-label": "App Channel Fader",
									type: "range",
									min: -60,
									max: 10,
									step: .5,
									value: appStrip.fader,
									onChange: (e) => onAppMove({
										control: "fader",
										ch: appStrip.id,
										db: Number(e.target.value),
										raw7: 0
									}),
									className: "console-slider"
								})]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-[#8E9BB0]",
										children: "App Preamp Gain"
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "tabular-nums text-[#22A7F0]",
										children: [
											"+",
											appStrip.gain,
											" dB"
										]
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									"aria-label": "App Preamp Gain",
									type: "range",
									min: -5,
									max: 60,
									step: 1,
									value: appStrip.gain,
									onChange: (e) => onAppMove({
										control: "preamp_gain",
										ch: appStrip.id,
										gainDb: Number(e.target.value)
									}),
									className: "console-slider accent-crimson"
								})]
							})]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
							className: "w-full text-left border-collapse font-mono text-[11px]",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "border-b border-[#242C3D] text-[#8E9BB0]",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-1.5 pr-2 font-medium",
										children: "Parameter"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-1.5 px-2 font-medium",
										children: "Virtual Qu-24"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-1.5 px-2 font-medium",
										children: "SonicForge App"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-1.5 pl-2 text-right font-medium",
										children: "State"
									})
								]
							}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
								className: "divide-y divide-[#1C2230]",
								children: checks.map((row) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-1.5 pr-2 text-[#D5DEE9]",
										children: row.label
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-1.5 px-2 text-[#10B981] tabular-nums",
										children: row.hw
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-1.5 px-2 text-[#22A7F0] tabular-nums",
										children: row.app
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: `py-1.5 pl-2 text-right font-semibold ${row.ok ? "text-[#10B981]" : "text-[#F59E0B]"}`,
										children: row.ok ? "Locked" : "Drift"
									})
								] }, row.label))
							})]
						})
					})
				]
			})]
		})]
	});
};
