var MixerLinkVerify = ({ mode, quIp, quPort, family, midiChannel, rxOmni, autoMidiChannel = true, liveMeters = false, detectedModel = null, firmwareVersion = null, connectionState = "virtual", connected, wsOpen, statusNotice, snapshot, txCount, rxCount, feCount, lastBoardRx, rawRx, lanScan, autoSyncOnFind, onToggleAutoSyncOnFind, onToggleAutoMidiChannel, onToggleLiveMeters, onScanLan, onConnectPhysical, onDisconnectPhysical, onUseVirtual, onChangeFamily, onChangeMidiChannel, onToggleRxOmni, onSendTestControl, onPullDesk, onPullChannelNames, onSimulateIncomingMove, onProceedToIoPatch, onOpenConsole, downloadingKind, onDownloadBundle }) => {
	const [ipInput, setIpInput] = import_react.useState(quIp);
	const [portInput, setPortInput] = import_react.useState(String(quPort));
	const [testCh, setTestCh] = import_react.useState(0);
	import_react.useEffect(() => {
		setIpInput(quIp);
	}, [quIp]);
	import_react.useEffect(() => {
		setPortInput(String(quPort));
	}, [quPort]);
	const isLocalHost = typeof window !== "undefined" && ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
	const testStrip = snapshot.strips[testCh] ?? snapshot.strips[0];
	const linkVerified = wsOpen && connected;
	const rxVerified = rxCount > 0 || rawRx !== null && rawRx.bytesReceived > 0;
	const txVerified = txCount > 0;
	const detectedMismatch = rawRx !== null && rawRx.detectedMidiChannel !== null && rawRx.detectedMidiChannel !== midiChannel;
	const modelBadge = detectedModel ? `${detectedModel}${firmwareVersion ? ` V${firmwareVersion}` : ""}` : null;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [
			(connectionState === "contention" || connectionState === "reconnecting") && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: `rounded-lg border px-3.5 py-2.5 text-xs font-mono flex flex-wrap items-center justify-between gap-2 ${connectionState === "contention" ? "bg-[#2B1214] border-[#E53935] text-[#FCA5A5]" : "bg-[#291F0C] border-[#F59E0B] text-[#FDE68A]"}`,
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						children: connectionState === "contention"
							? "TCP 51325 Contention Detected — Allen & Heath Qu-24 consoles only allow ONE active TCP client at a time. Close Qu-Pad, Mixing Station, or another SonicForge window and retry."
							: `Reconnecting to Qu TCP ${quIp}:${quPort} with exponential backoff…`
					}),
					onDisconnectPhysical && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: onDisconnectPhysical,
						className: "px-2.5 py-1 rounded border border-current text-[11px] font-semibold hover:bg-white/10",
						children: "Stop / Disconnect"
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-4 text-xs font-mono",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-2",
							children: [linkVerified ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 text-[#10B981] shrink-0" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Circle, { className: "w-4 h-4 text-[#F59E0B] shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-[#E8EDF5] font-semibold flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										children: [
											"1. Mixer Link: ",
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: linkVerified ? "text-[#10B981]" : connectionState === "contention" ? "text-[#FCA5A5]" : "text-[#F59E0B]",
												children: mode === "physical" ? connected ? `TCP ${quIp}:${quPort} Connected` : connectionState === "connecting" ? "Connecting…" : connectionState === "reconnecting" ? "Reconnecting…" : connectionState === "contention" ? "Slot Busy (Contention)" : `TCP ${quIp}:${quPort} Offline` : "Virtual Loopback Active"
											})
										]
									}),
									modelBadge && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "px-1.5 py-0.5 rounded bg-[#10B981]/20 border border-[#10B981]/60 text-[#A7F3D0] text-[10px]",
										children: modelBadge
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "text-[11px] text-[#8E9BB0] truncate max-w-[300px]",
								title: statusNotice,
								children: statusNotice
							})] })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "hidden xl:block h-7 w-px bg-[#242B3A]" }),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-2",
							children: [rxVerified ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 text-[#10B981] shrink-0" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Circle, { className: "w-4 h-4 text-[#64748B] shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-[#E8EDF5] font-semibold",
								children: ["2. Mixer → App (RX): ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: rxVerified ? "text-[#10B981]" : "text-[#8E9BB0]",
									children: rxVerified ? `${rxCount} decoded` : "Waiting for mixer"
								})]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-[11px] text-[#8E9BB0] tabular-nums",
								children: ["Raw RX: ", rawRx?.bytesReceived ?? 0, " bytes · 0xFE: ", feCount]
							})] })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "hidden xl:block h-7 w-px bg-[#242B3A]" }),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-2",
							children: [txVerified ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 text-[#10B981] shrink-0" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Circle, { className: "w-4 h-4 text-[#64748B] shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-[#E8EDF5] font-semibold",
								children: ["3. App → Mixer (TX): ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: txVerified ? "text-[#10B981]" : "text-[#8E9BB0]",
									children: txVerified ? `${txCount} sent` : "Ready to test"
								})]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-[11px] text-[#8E9BB0]",
								children: ["TX Ch ", midiChannel + 1, " · ", family === "qu96" ? "Qu-5/6/7 14-bit" : "Qu Classic V1.9+"]
							})] })]
						})
					]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "flex items-center gap-2",
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: onProceedToIoPatch,
						className: "flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-mono font-semibold bg-[#22A7F0] border border-[#7DD3FC] text-[#071018] hover:bg-[#3CB4F4] transition-colors whitespace-nowrap",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Next: Inputs & Outputs" }), /* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3.5 h-3.5" })]
					})
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-3",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
						className: "lg:col-span-5 bg-[#13171F] border border-[#262D3D] rounded-lg p-4 space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center justify-between border-b border-[#222938] pb-2.5",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Wifi, { className: "w-4 h-4 text-[#22A7F0]" }), /* @__PURE__ */ import_jsx_runtime.jsx("h2", {
										className: "text-sm font-semibold text-[#E8EDF5]",
										children: "Step 1 · Connect Allen & Heath Qu Mixer"
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "text-[11px] font-mono text-[#8E9BB0]",
									children: "TCP 51325"
								})]
							}),
							!isLocalHost && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "bg-[#162030] border border-[#2B4B6F] rounded p-3 flex flex-wrap items-center justify-between gap-2 text-xs",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "text-[#CBD5E1] leading-relaxed",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", { className: "text-[#E8EDF5]", children: "Connecting to a local mixer?" }), " A cloud browser cannot reach private ", /* @__PURE__ */ import_jsx_runtime.jsx("code", { className: "font-mono text-[#7DD3FC]", children: "192.168.x.x" }), " LAN IPs directly. Run the standalone Mac/Win app locally to talk directly to your Qu desk."]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-1.5",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: () => onDownloadBundle("tgz"),
										disabled: downloadingKind !== null,
										className: "flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#10B981] text-[#05140E] font-mono font-semibold text-[11px] whitespace-nowrap disabled:opacity-60",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: downloadingKind === "tgz" ? "Verifying…" : "Download Mac (.tar.gz)" })]
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: () => onDownloadBundle("zip"),
										disabled: downloadingKind !== null,
										className: "flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#22A7F0] text-[#071018] font-mono font-semibold text-[11px] whitespace-nowrap disabled:opacity-60",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: downloadingKind === "zip" ? "Verifying…" : "Mac / Win (.zip)" })]
									})]
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "bg-[#0D1017] border border-[#22324A] rounded-lg p-3 space-y-2.5 text-xs font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex items-center gap-1.5 text-[#E8EDF5] font-semibold",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Radar, { className: "w-3.5 h-3.5 text-[#10B981]" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["LAN Auto-Discovery (UDP 51320 + TCP ", quPort, ")"] })]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: onToggleAutoSyncOnFind,
											className: `px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors ${autoSyncOnFind ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
											children: ["Auto-Sync: ", autoSyncOnFind ? "ON" : "OFF"]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: onScanLan,
										disabled: lanScan.scanning || !wsOpen,
										className: `w-full py-2 px-3 rounded border font-semibold flex items-center justify-center gap-2 transition-colors ${lanScan.scanning ? "bg-[#16273B] border-[#22A7F0] text-[#7DD3FC] cursor-wait" : "bg-[#10B981] border-[#34D399] text-[#05140E] hover:bg-[#19C98E] disabled:opacity-50"}`,
										children: lanScan.scanning ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: "w-3.5 h-3.5 animate-spin" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["Scanning LAN (", lanScan.pct, "%)…"] })] }) : /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(Radar, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Auto-Find & Sync Mixer on LAN" })] })
									}),
									lanScan.scanning && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "w-full h-1.5 bg-[#151B26] rounded overflow-hidden",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-full bg-[#10B981] transition-all duration-150", style: { width: `${Math.max(4, lanScan.pct)}%` } })
										}), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[11px] text-[#8E9BB0] truncate", children: lanScan.msg })]
									}),
									!lanScan.scanning && lanScan.msg && /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: `text-[11px] leading-relaxed ${lanScan.mixers.length > 0 ? "text-[#A7F3D0]" : "text-[#8E9BB0]"}`, children: lanScan.msg }),
									lanScan.mixers.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "space-y-1.5 pt-0.5",
										children: lanScan.mixers.map((m) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "bg-[#13171F] border border-[#263850] rounded px-2.5 py-2 flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#F1F5FA] font-semibold truncate", children: m.name }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "text-[11px] text-[#8E9BB0] tabular-nums", children: [m.ip, ":", m.port, " · ", m.method === "udp+tcp" ? "UDP 51320 + TCP" : m.method === "udp_51320" ? "UDP 51320" : "TCP 51325", " · ", m.latencyMs, " ms"] })]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													setIpInput(m.ip);
													setPortInput(String(m.port));
													onConnectPhysical(m.ip, m.port);
												},
												className: "px-2.5 py-1 rounded bg-[#22A7F0] text-[#071018] font-semibold text-[11px] hover:bg-[#3CB4F4] whitespace-nowrap",
												children: "Connect & Sync"
											})]
										}, `${m.ip}:${m.port}`))
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-2.5 text-xs font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-[1fr_104px] gap-2.5",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "space-y-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Qu Mixer IPv4 (Setup → Control → Network)" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												"aria-label": "Qu Mixer IPv4 Address",
												value: ipInput,
												onChange: (e) => setIpInput(e.target.value),
												placeholder: "192.168.1.60",
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]"
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "space-y-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "TCP Port" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "number",
												"aria-label": "Qu Mixer TCP Port",
												value: portInput,
												onChange: (e) => setPortInput(e.target.value),
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]"
											})]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "space-y-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "block text-[#8E9BB0] truncate", children: "Qu Console Series" }), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												"aria-label": "Qu Console Series",
												value: family,
												onChange: (e) => onChangeFamily(e.target.value),
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "classic", children: "Qu-16/24/32/Pac/SB (V1.9+)" }), /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "qu96", children: "Qu-5/6/7 (96kHz 14-Bit)" })]
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "space-y-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "block text-[#8E9BB0] truncate", children: "TX MIDI Channel (Desk MIDI)" }), /* @__PURE__ */ import_jsx_runtime.jsx("select", {
												"aria-label": "TX MIDI Channel",
												value: midiChannel,
												onChange: (e) => onChangeMidiChannel(Number(e.target.value)),
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
												children: Array.from({ length: 16 }, (_, i) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", { value: i, children: ["MIDI Ch ", i + 1, " (0xB", i.toString(16).toUpperCase(), ")"] }, i))
											})]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center justify-between bg-[#0D1017] border border-[#222938] rounded px-2.5 py-2 gap-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "min-w-0", children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#E8EDF5] truncate", children: "Auto-Lock MIDI Ch" }), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] truncate", children: "Locks onto 0x11 reply" })] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: onToggleAutoMidiChannel,
													className: `px-2 py-0.5 rounded border text-[10.5px] font-semibold shrink-0 ${autoMidiChannel ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
													children: autoMidiChannel ? "ON" : "OFF"
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center justify-between bg-[#0D1017] border border-[#222938] rounded px-2.5 py-2 gap-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "min-w-0", children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#E8EDF5] truncate", children: "Live HW Meters (0x12)" }), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] truncate", children: "Streams 0x13 7Q8 dB" })] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: onToggleLiveMeters,
													className: `px-2 py-0.5 rounded border text-[10.5px] font-semibold shrink-0 ${liveMeters ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#BAE6FD]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
													children: liveMeters ? "ON" : "OFF"
												})]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center justify-between bg-[#0D1017] border border-[#222938] rounded px-3 py-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#E8EDF5]", children: "RX Omni Auto-Detect (All 16 MIDI Ch)" }), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[10.5px] text-[#8E9BB0]", children: "Keeps incoming traffic visible while verifying." })] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: onToggleRxOmni,
											className: `px-2.5 py-1 rounded border text-[11px] font-semibold shrink-0 ${rxOmni ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
											children: rxOmni ? "Omni ON" : `Ch ${midiChannel + 1} Only`
										})]
									}),
									detectedMismatch && rawRx?.detectedMidiChannel !== null && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "bg-[#291F0C] border border-[#F59E0B] rounded px-3 py-2 flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#FDE68A]", children: ["Mixer is transmitting on ", /* @__PURE__ */ import_jsx_runtime.jsxs("strong", { children: ["MIDI Ch ", rawRx.detectedMidiChannel + 1] }), " (TX is set to Ch ", midiChannel + 1, ")."] }), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => onChangeMidiChannel(rawRx.detectedMidiChannel),
											className: "px-2.5 py-1 rounded bg-[#F59E0B] text-[#1A1102] font-semibold whitespace-nowrap",
											children: ["Match Ch ", rawRx.detectedMidiChannel + 1]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onConnectPhysical(ipInput.trim() || "192.168.1.60", Number(portInput) || 51325),
												className: "py-2.5 px-3 rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#071018] font-semibold hover:bg-[#3CB4F4] transition-colors",
												children: "Connect Physical Qu (TCP)"
											}),
											mode === "physical" && onDisconnectPhysical ? /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: onDisconnectPhysical,
												className: "py-2.5 px-3 rounded border bg-[#181D27] border-[#E53935]/70 text-[#FCA5A5] font-semibold hover:bg-[#2B1214] transition-colors",
												children: "Disconnect Physical TCP"
											}) : /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: onUseVirtual,
												className: `py-2.5 px-3 rounded border font-semibold transition-colors ${mode === "virtual" ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#10B981]"}`,
												children: mode === "virtual" ? "Virtual Loopback Active" : "Switch to Virtual Loopback"
											})
										]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
						className: "lg:col-span-7 bg-[#13171F] border border-[#262D3D] rounded-lg p-4 space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center justify-between gap-2 border-b border-[#222938] pb-2.5",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Radio, { className: "w-4 h-4 text-[#10B981]" }), /* @__PURE__ */ import_jsx_runtime.jsx("h2", { className: "text-sm font-semibold text-[#E8EDF5]", children: "Step 2 · Verify Two-Way Send (TX) & Receive (RX)" })]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2 text-xs font-mono",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Test Channel:" }), /* @__PURE__ */ import_jsx_runtime.jsx("select", {
										"aria-label": "Verification Test Channel",
										value: testCh,
										onChange: (e) => setTestCh(Number(e.target.value)),
										className: "bg-[#0D1017] border border-[#2B3345] rounded px-2 py-1 text-[#E8EDF5]",
										children: snapshot.strips.map((s) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", { value: s.id, children: ["CH ", String(s.id + 1).padStart(2, "0"), s.name ? ` · ${s.name}` : ""] }, s.id))
									})]
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "bg-[#0D1017] border border-[#222938] rounded-lg p-3.5 space-y-2.5",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-xs font-mono font-semibold text-[#10B981]", children: "INCOMING FROM MIXER (RX PROOF)" }), mode === "virtual" && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => onSimulateIncomingMove(testCh),
											className: "px-2.5 py-1 text-[11px] font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#10B981]",
											children: ["Simulate Incoming CH ", String(testCh + 1).padStart(2, "0"), " Move"]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "bg-[#13171F] border border-[#242B3A] rounded px-3 py-2.5 flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-semibold text-[#F1F5FA]", children: lastBoardRx ? lastBoardRx.summary : "Move any fader, mute, or knob on your Qu desk to confirm RX..." }), /* @__PURE__ */ import_jsx_runtime.jsx("code", { className: "text-xs font-mono text-[#7DD3FC] tabular-nums", children: lastBoardRx ? lastBoardRx.hex : "-- -- --" })]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "bg-[#13171F] border border-[#1F2636] rounded px-2.5 py-1.5", children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#8E9BB0]", children: "Raw TCP Bytes RX" }), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#E8EDF5] font-semibold tabular-nums mt-0.5", children: rawRx ? `${rawRx.bytesReceived} B` : "0 B" })] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "bg-[#13171F] border border-[#1F2636] rounded px-2.5 py-1.5", children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#8E9BB0]", children: "Detected MIDI Channel" }), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#E8EDF5] font-semibold tabular-nums mt-0.5", children: rawRx && rawRx.detectedMidiChannel !== null ? `Channel ${rawRx.detectedMidiChannel + 1}` : "Not seen yet" })] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "bg-[#13171F] border border-[#1F2636] rounded px-2.5 py-1.5", children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#8E9BB0]", children: "Latest Raw Hex" }), /* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "text-[#A7F3D0] truncate tabular-nums mt-0.5", children: rawRx ? rawRx.hexPreview : "--" })] })
										]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "bg-[#0D1017] border border-[#222938] rounded-lg p-3.5 space-y-2.5",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-2 text-xs font-mono",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "font-semibold text-[#22A7F0] flex items-center gap-1.5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Send, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["SEND TO MIXER (TX HARDWARE TESTS · CH ", String(testCh + 1).padStart(2, "0"), ")"] })]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "text-[#8E9BB0] tabular-nums",
											children: ["Fader: ", formatDb(testStrip.fader), " · ", testStrip.mute ? "MUTED" : "OPEN", " · PAFL: ", testStrip.pafl ? "ON" : "OFF"]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: onPullDesk,
												className: "py-2 px-2.5 rounded border bg-[#122620] border-[#1E5643] text-[#A7F3D0] font-semibold hover:border-[#10B981]",
												children: "Pull Full Qu-24 State (All-Call 0x7F 0x10)"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: onPullChannelNames || onPullDesk,
												className: "py-2 px-2.5 rounded border bg-[#182233] border-[#2B4B6F] text-[#BAE6FD] font-semibold hover:border-[#22A7F0]",
												children: "Sync Scribble Names (0x01)"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "fader", ch: testCh, db: -10, raw7: 0x3F }),
												className: "py-2 px-2.5 rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
												children: "Fader → -10 dB [0x3F]"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "fader", ch: testCh, db: 0, raw7: 0x62 }),
												className: "py-2 px-2.5 rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
												children: "Fader → 0.0 dB [0x62]"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "fader", ch: testCh, db: -60, raw7: 0x00 }),
												className: "py-2 px-2.5 rounded border bg-[#181D27] border-[#2C3447] text-[#B8C4D8] hover:text-white",
												children: "Fader → -inf [0x00]"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "mute", ch: testCh, mute: !testStrip.mute }),
												className: `py-2 px-2.5 rounded border font-semibold ${testStrip.mute ? "bg-[#E53935] border-[#FF8A80] text-white" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#E53935]"}`,
												children: ["CH ", String(testCh + 1).padStart(2, "0"), " Mute"]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "pafl", ch: testCh, value: !testStrip.pafl }),
												className: `py-2 px-2.5 rounded border font-semibold ${testStrip.pafl ? "bg-[#F59E0B] border-[#FDE68A] text-[#1A1102]" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#F59E0B]"}`,
												children: ["PAFL [0x51]: ", testStrip.pafl ? "ON" : "OFF"]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "peq_in", ch: testCh, enabled: !testStrip.peqEnabled }),
												className: `py-2 px-2.5 rounded border font-semibold ${testStrip.peqEnabled ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#BAE6FD]" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5]"}`,
												children: testStrip.peqEnabled ? "PEQ Bypass [0x11]" : "PEQ In [0x11]"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													onSendTestControl({ control: "peq_in", ch: testCh, enabled: true });
													onSendTestControl({ control: "peq_freq", ch: testCh, band: 2, freq: 2500 });
													onSendTestControl({ control: "peq_gain", ch: testCh, band: 2, gain: testStrip.peqBands[2]?.gain > 1 ? 0 : 4.5 });
												},
												className: "py-2 px-2.5 rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
												children: "PEQ HM Boost Test"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													onSendTestControl({ control: "hpf_in", ch: testCh, value: !testStrip.hpf });
													if (!testStrip.hpf) onSendTestControl({ control: "hpf_freq", ch: testCh, hz: 100 });
												},
												className: `py-2 px-2.5 rounded border font-semibold ${testStrip.hpf ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#BAE6FD]" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5]"}`,
												children: testStrip.hpf ? "HPF Out [0x14]" : "HPF 100Hz [0x14]"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onSendTestControl({ control: "comp_in", ch: testCh, enabled: !testStrip.compEnabled }),
												className: `py-2 px-2.5 rounded border font-semibold ${testStrip.compEnabled ? "bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5]"}`,
												children: testStrip.compEnabled ? "Comp Byp [0x68]" : "Comp In [0x68]"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[#8E9BB0]",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["Watch CH ", String(testCh + 1).padStart(2, "0"), " on your physical Qu desk — MUTE, PAFL (0x51), PEQ/HPF/Comp LEDs, and motorized fader (0x62 = 0.0 dB) respond immediately."] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: onOpenConsole,
											className: "text-[#22A7F0] hover:underline whitespace-nowrap",
											children: "Open Full Console →"
										})]
									})
								]
							})
						]
					})
				]
			})
		]
	});
};
