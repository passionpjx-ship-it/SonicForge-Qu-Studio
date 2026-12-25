// src/components/QuNetModal.tsx
var QuNetModal = ({ open, mode, quIp, quPort, family, midiChannel, autoMidiChannel = true, liveMeters = false, detectedModel = null, firmwareVersion = null, connectionState = "virtual", connected, lanScan, onScanLan, downloadingKind, onDownloadBundle, onClose, onUseVirtual, onConnectPhysical, onDisconnectPhysical, onChangeFamily, onChangeMidiChannel, onToggleAutoMidiChannel, onToggleLiveMeters }) => {
	const [ipInput, setIpInput] = import_react.useState(quIp);
	const [portInput, setPortInput] = import_react.useState(String(quPort));
	import_react.useEffect(() => {
		setIpInput(quIp);
	}, [quIp]);
	import_react.useEffect(() => {
		setPortInput(String(quPort));
	}, [quPort]);
	if (!open) return null;
	const modelBadge = detectedModel ? `${detectedModel}${firmwareVersion ? ` V${firmwareVersion}` : ""}` : null;
	return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
		className: "fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4",
		onClick: (e) => {
			if (e.target === e.currentTarget) onClose();
		},
		children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			role: "dialog",
			"aria-modal": "true",
			"aria-label": "Qu-Net Hardware Connection Settings",
			className: "w-full max-w-xl bg-[#13171F] border border-[#2D364A] rounded-lg p-5 space-y-4",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-between border-b border-[#222938] pb-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", { className: "text-sm font-semibold text-[#E8EDF5]", children: "Allen & Heath Qu-Net Connection (TCP 51325)" }), modelBadge && /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "px-1.5 py-0.5 rounded bg-[#10B981]/20 border border-[#10B981]/60 text-[#A7F3D0] text-[10px] font-mono", children: modelBadge })]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "text-xs text-[#8E9BB0] font-mono mt-0.5",
						children: ["Active Mode: ", mode === "virtual" ? "Built-In Virtual Qu-24" : `Physical TCP ${quIp}:${quPort}`, " · ", connected ? "Linked" : connectionState === "contention" ? "TCP Slot Busy" : connectionState === "reconnecting" ? "Reconnecting…" : "Offline"]
					})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: onClose,
						"aria-label": "Close Qu-Net settings",
						className: "px-2.5 py-1 text-xs font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#B8C4D8] hover:text-white",
						children: "Close"
					})]
				}),
				(connectionState === "contention" || connectionState === "reconnecting") && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: `rounded border px-3 py-2 text-[11px] font-mono ${connectionState === "contention" ? "bg-[#2B1214] border-[#E53935] text-[#FCA5A5]" : "bg-[#291F0C] border-[#F59E0B] text-[#FDE68A]"}`,
					children: connectionState === "contention"
						? "Single TCP 51325 client slot is busy. Disconnect Qu-Pad / Mixing Station / other clients on the LAN and retry."
						: `Reconnecting to ${quIp}:${quPort}…`
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
						className: "space-y-1",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Protocol Family" }), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
							value: family,
							onChange: (e) => onChangeFamily(e.target.value),
							className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "classic", children: "Qu-16 / Qu-24 / Qu-32 / Pac / SB (Classic V1.9+)" }), /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "qu96", children: "Qu-5 / Qu-6 / Qu-7 (96kHz XCVI 14-Bit)" })]
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
						className: "space-y-1",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Qu MIDI Channel (Setup > Control > MIDI)" }), /* @__PURE__ */ import_jsx_runtime.jsx("select", {
							value: midiChannel,
							onChange: (e) => onChangeMidiChannel(Number(e.target.value)),
							className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
							children: Array.from({ length: 16 }, (_, i) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", { value: i, children: ["MIDI Channel ", i + 1, " (0xB", i.toString(16).toUpperCase(), " / 0x9", i.toString(16).toUpperCase(), ")"] }, i))
						})]
					})]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center justify-between bg-[#0D1017] border border-[#222938] rounded px-2.5 py-2 gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#E8EDF5]", children: "Auto-Lock MIDI Ch" }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: onToggleAutoMidiChannel,
								className: `px-2 py-0.5 rounded border text-[11px] font-semibold ${autoMidiChannel ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
								children: autoMidiChannel ? "ON" : "OFF"
							})]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center justify-between bg-[#0D1017] border border-[#222938] rounded px-2.5 py-2 gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#E8EDF5]", children: "Live HW Meters (0x12)" }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: onToggleLiveMeters,
								className: `px-2 py-0.5 rounded border text-[11px] font-semibold ${liveMeters ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#BAE6FD]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
								children: liveMeters ? "ON" : "OFF"
							})]
						})
					]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "bg-[#0D1017] border border-[#222938] rounded p-3 space-y-3",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-xs font-semibold text-[#E8EDF5]", children: "Physical Mixer Network Target" }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: onScanLan,
								disabled: lanScan.scanning,
								className: "flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono font-semibold bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0] hover:bg-[#10B981]/30 disabled:opacity-60",
								children: lanScan.scanning ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: "w-3 h-3 animate-spin" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["Scanning ", lanScan.pct, "%…"] })] }) : /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(Radar, { className: "w-3 h-3" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Auto-Find on LAN" })] })
							})]
						}),
						lanScan.msg && /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[11px] font-mono text-[#8E9BB0]", children: lanScan.msg }),
						lanScan.mixers.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "space-y-1.5",
							children: lanScan.mixers.map((m) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "bg-[#13171F] border border-[#263850] rounded px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs font-mono",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#E8EDF5] truncate", children: [m.name, " · ", /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#7DD3FC]", children: [m.ip, ":", m.port] })] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: () => {
										setIpInput(m.ip);
										setPortInput(String(m.port));
										onConnectPhysical(m.ip, m.port);
									},
									className: "px-2 py-0.5 rounded bg-[#22A7F0] text-[#071018] font-semibold text-[11px]",
									children: "Connect"
								})]
							}, `${m.ip}:${m.port}`))
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-1 sm:grid-cols-[1fr_100px_auto] gap-2 items-end font-mono text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", { className: "space-y-1", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Qu Mixer IPv4 Address" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "text",
									value: ipInput,
									onChange: (e) => setIpInput(e.target.value),
									placeholder: "192.168.1.60",
									className: "w-full bg-[#13171F] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]"
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("label", { className: "space-y-1", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "TCP Port" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									value: portInput,
									onChange: (e) => setPortInput(e.target.value),
									className: "w-full bg-[#13171F] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]"
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: () => onConnectPhysical(ipInput.trim() || "192.168.1.60", Number(portInput) || 51325),
									className: "px-3.5 py-2 rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#08131D] font-semibold",
									children: "Connect TCP"
								})
							]
						})
					]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center justify-between gap-2 pt-1",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => {
									onUseVirtual();
									onClose();
								},
								className: "px-3 py-1.5 text-xs font-mono font-semibold rounded border bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]",
								children: "Use Virtual Qu-24"
							}),
							mode === "physical" && onDisconnectPhysical && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: onDisconnectPhysical,
								className: "px-3 py-1.5 text-xs font-mono font-semibold rounded border bg-[#181D27] border-[#E53935]/70 text-[#FCA5A5]",
								children: "Disconnect"
							})
						]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center gap-2.5 text-xs font-mono",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("button", { type: "button", onClick: () => onDownloadBundle("tgz"), disabled: downloadingKind !== null, className: "text-[#10B981] font-semibold hover:underline disabled:opacity-60", children: downloadingKind === "tgz" ? "Verifying…" : "Mac (.tar.gz)" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#3C465C]", children: "·" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("button", { type: "button", onClick: () => onDownloadBundle("zip"), disabled: downloadingKind !== null, className: "text-[#22A7F0] font-semibold hover:underline disabled:opacity-60", children: downloadingKind === "zip" ? "Verifying…" : "Mac / Win (.zip)" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#3C465C]", children: "·" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("button", { type: "button", onClick: () => onDownloadBundle("python"), disabled: downloadingKind !== null, className: "text-[#8E9BB0] hover:text-[#E8EDF5] hover:underline disabled:opacity-60", children: "Bridge (.py)" })
						]
					})]
				})
			]
		})
	});
};
