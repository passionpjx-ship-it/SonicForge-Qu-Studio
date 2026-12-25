// src/components/FaderDeck.tsx
var CAT_LCD_ACCENT = {
	none: "border-[#2D3546] bg-[#12161F] text-[#94A3B8]",
	drums: "border-[#22A7F0]/60 bg-[#0D2133] text-[#BAE6FD]",
	bass: "border-[#8B5CF6]/60 bg-[#1B1533] text-[#DDD6FE]",
	inst: "border-[#10B981]/50 bg-[#0D241E] text-[#A7F3D0]",
	vox: "border-[#F59E0B]/60 bg-[#291F0C] text-[#FDE68A]",
	fx: "border-[#64748B]/60 bg-[#181E2B] text-[#CBD5E1]"
};
var LedLadder = ({ lit, heightClass = "h-[126px]" }) => /* @__PURE__ */ import_jsx_runtime.jsx("div", {
	className: `flex flex-col-reverse justify-between w-2 ${heightClass} py-0.5 bg-[#06070A] rounded-[2px]`,
	children: Array.from({ length: 12 }, (_, seg) => {
		return /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: `w-1.5 h-1.5 mx-auto rounded-[1px] ${!(seg < lit) ? "bg-[#171C26]" : seg >= 10 ? "bg-[#E53935]" : seg >= 7 ? "bg-[#F59E0B]" : "bg-[#10B981]"}` }, seg);
	})
});
var FaderDeck = ({ snapshot, patchState, selectedCh, faderBank, deckDensity, busMode, geqFlip, meters, masterMeterL, masterMeterR, onSelectChannel, onSetBusMode, onToggleGeq, onResetLr, onControl }) => {
	const effPatch = patchState && Array.isArray(patchState.activeInputs) && Array.isArray(patchState.activeOutputs)
		? patchState
		: typeof SF !== "undefined" && SF.patch && typeof SF.patch.getState === "function"
			? SF.patch.getState()
			: null;
	const isInputActive = (id) => effPatch ? effPatch.activeInputs.includes(id) : true;
	const isOutputActive = (key) => key === "LR" || (effPatch ? effPatch.activeOutputs.includes(key) : true);
	const effBusMode = isOutputActive(busMode) ? busMode : "LR";
	const activeBusList = MIX_BUS_DEFS.filter((b) => isOutputActive(b.key));
	const showAll24 = deckDensity === "all24" && !geqFlip;
	const activeBusDef = MIX_BUS_DEFS.find((b) => b.key === effBusMode) ?? MIX_BUS_DEFS[0];
	const activeBusMaster = snapshot.busMasters[effBusMode] ?? snapshot.busMasters.LR;
	const renderInputChannels = () => {
		const offset = showAll24 ? 0 : faderBank * 12;
		const bankStrips = showAll24 ? snapshot.strips : snapshot.strips.slice(offset, offset + 12);
		const strips = geqFlip ? bankStrips : bankStrips.filter((s) => isInputActive(s.id));
		if (!geqFlip && strips.length === 0) {
			const bankStart = showAll24 ? 1 : offset + 1;
			const bankEnd = showAll24 ? 24 : offset + 12;
			return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				"data-testid": "faderdeck-empty-bank",
				className: "bg-[#13171F] border border-dashed border-[#2B3345] rounded-lg p-6 text-center text-xs font-mono text-[#8E9BB0]",
				children: ["No active input channels in CH ", bankStart, "–", bankEnd, ". Re-enable channels in the I/O Patch tab."]
			});
		}
		const gridClass = showAll24 && strips.length === 24
			? "grid grid-cols-12 xl:grid-cols-24 gap-1 overflow-x-auto pb-1"
			: "grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12 gap-1.5";
		const compactFaders = showAll24 && strips.length > 12;
		return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
			className: gridClass,
			children: strips.map((s, localIdx) => {
				const isSelected = s.id === selectedCh;
				const isSend = !geqFlip && effBusMode !== "LR";
				const isAssigned = isSend ? (s.mixAssigns && s.mixAssigns[effBusMode] !== void 0 ? Boolean(s.mixAssigns[effBusMode]) : /^M\d|^FX/.test(effBusMode)) : true;
				const isPre = isSend ? (s.mixPrePost && s.mixPrePost[effBusMode] !== void 0 ? Boolean(s.mixPrePost[effBusMode]) : /^M\d/.test(effBusMode)) : false;
				const geqIdx = (offset + localIdx) % GEQ_FREQS.length;
				const geqHz = GEQ_FREQS[geqIdx];
				const currentVal = geqFlip ? (snapshot.busMasters[effBusMode]?.geqCuts?.[geqHz] ?? (effBusMode === "LR" ? snapshot.geqCuts[geqHz] ?? 0 : 0)) : isSend ? (s.sends[effBusMode] ?? -60) : s.fader;
				return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					"data-testid": `channel-strip-${s.id + 1}`,
					className: `bg-[#13171F] border rounded-lg p-1.5 flex flex-col justify-between gap-1.5 transition-colors ${isSelected ? "border-[#22A7F0] bg-[#171E2B]" : "border-[#252C3B]"} ${isSend && !isAssigned ? "opacity-60" : ""}`,
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => onSelectChannel(s.id),
							className: `w-full text-left rounded border px-1.5 py-1 font-mono transition-colors ${geqFlip ? "border-[#F59E0B]/60 bg-[#261B0A] text-[#FDE68A]" : CAT_LCD_ACCENT[s.cat]}`,
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex justify-between text-[9px] tabular-nums opacity-90",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: geqFlip ? `GEQ` : `CH${String(s.id + 1).padStart(2, "0")}` }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									"data-testid": `ch-${s.id + 1}-db`,
									children: formatDb(currentVal)
								})]
							}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: `text-[10px] font-semibold truncate mt-0.5 ${geqFlip || s.name.trim() ? "text-white" : "text-[#64748B] italic"}`,
								children: geqFlip ? formatHz(geqHz) : isSend ? `${s.name.trim() || `CH${String(s.id + 1).padStart(2, "0")}`} -> ${effBusMode}` : s.name.trim() || "Unassigned"
							})]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-2 gap-1",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => {
									onSelectChannel(s.id);
									onControl({
										control: "sel",
										ch: s.id
									});
								},
								className: `py-0.5 text-[9px] font-mono font-semibold rounded border transition-colors ${isSelected ? "bg-[#22A7F0] border-[#7DD3FC] text-[#08131D]" : "bg-[#181D27] border-[#2A3244] text-[#8E9BB0] hover:text-white"}`,
								children: "SEL"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => onControl({
									control: "pafl",
									ch: s.id,
									value: !s.pafl
								}),
								className: `py-0.5 text-[9px] font-mono font-semibold rounded border transition-colors ${s.pafl ? "bg-[#F59E0B] border-[#FCD34D] text-[#0C0E12]" : "bg-[#181D27] border-[#2A3244] text-[#8E9BB0] hover:text-white"}`,
								children: "PAFL"
							})]
						}),
						isSend && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-2 gap-1",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								"data-testid": `deck-send-assign-${effBusMode}-${s.id}`,
								onClick: () => onControl({
									control: "mix_assign",
									ch: s.id,
									bus: effBusMode,
									value: !isAssigned
								}),
								className: `py-0.5 text-[8.5px] font-mono font-semibold rounded border transition-colors ${isAssigned ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2A3244] text-[#6E7C94]"}`,
								children: isAssigned ? "ON" : "OFF"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								"data-testid": `deck-send-prepost-${effBusMode}-${s.id}`,
								onClick: () => onControl({
									control: "mix_pre_post",
									ch: s.id,
									bus: effBusMode,
									pre: !isPre
								}),
								className: `py-0.5 text-[8.5px] font-mono font-semibold rounded border transition-colors ${isPre ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#BAE6FD]" : "bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]"}`,
								children: isPre ? "PRE" : "PST"
							})]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center justify-center gap-1 bg-[#090B0F] border border-[#212736] rounded py-2 px-1",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								"aria-label": geqFlip ? `GEQ ${effBusMode} ${formatHz(geqHz)} fader` : isSend ? `CH ${s.id + 1} ${effBusMode} send` : `CH ${s.id + 1} ${s.name.trim() || "Unassigned"} fader`,
								type: "range",
								min: geqFlip ? -12 : -60,
								max: geqFlip ? 12 : 10,
								step: .5,
								value: currentVal,
								onChange: (e) => {
									const nv = Number(e.target.value);
									if (geqFlip) onControl({
										control: "geq_band",
										bus: effBusMode,
										bandIdx: geqIdx,
										hz: geqHz,
										db: nv
									});
									else if (isSend) onControl({
										control: "send",
										ch: s.id,
										bus: effBusMode,
										db: nv
									});
									else onControl({
										control: "fader",
										ch: s.id,
										db: nv,
										raw7: 0
									});
								},
								className: `vertical-fader ${compactFaders ? "compact-fader" : ""} ${isSend || geqFlip ? "send-fader" : ""}`
							}), !compactFaders && /* @__PURE__ */ import_jsx_runtime.jsx(LedLadder, { lit: meters[s.id] ?? 0 })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							"data-testid": `ch-${s.id + 1}-mute`,
							onClick: () => onControl({
								control: "mute",
								ch: s.id,
								mute: !s.mute
							}),
							className: `w-full py-1 text-[10px] font-mono font-semibold rounded border transition-colors ${s.mute ? "bg-[#E53935] border-[#FF8A80] text-white" : "bg-[#181D27] border-[#2A3244] text-[#9AA8BE] hover:text-white"}`,
							children: s.mute ? "MUTED" : "MUTE"
						})
					]
				}, s.id);
			})
		});
	};
	const renderStFxLayer = () => /* @__PURE__ */ import_jsx_runtime.jsx("div", {
		className: "grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12 gap-1.5",
		children: snapshot.stFxStrips.map((st) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "bg-[#13171F] border border-[#252C3B] rounded-lg p-1.5 flex flex-col justify-between gap-1.5",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: `rounded border px-1.5 py-1 font-mono ${CAT_LCD_ACCENT[st.cat]}`,
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex justify-between text-[9px] tabular-nums",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: st.code }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: formatDb(st.fader) })]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: `text-[10px] font-semibold truncate mt-0.5 ${st.name.trim() ? "text-white" : "text-[#64748B] italic"}`,
						children: st.name.trim() || st.code
					})]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "flex items-center justify-center bg-[#090B0F] border border-[#212736] rounded py-2 px-1",
					children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
						"aria-label": `${st.name.trim() || st.code} fader`,
						type: "range",
						min: -60,
						max: 10,
						step: .5,
						value: st.fader,
						onChange: (e) => onControl({
							control: "stfx_fader",
							stripId: st.id,
							db: Number(e.target.value)
						}),
						className: "vertical-fader"
					})
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => onControl({
						control: "stfx_mute",
						stripId: st.id,
						mute: !st.mute
					}),
					className: `w-full py-1 text-[10px] font-mono font-semibold rounded border transition-colors ${st.mute ? "bg-[#E53935] border-[#FF8A80] text-white" : "bg-[#181D27] border-[#2A3244] text-[#9AA8BE] hover:text-white"}`,
					children: st.mute ? "MUTED" : "MUTE"
				})
			]
		}, st.id))
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_248px] gap-3 items-stretch",
		children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { children: !showAll24 && !geqFlip && faderBank === 2 ? renderStFxLayer() : renderInputChannels() }), /* @__PURE__ */ import_jsx_runtime.jsxs("aside", {
			className: "bg-[#13171F] border border-[#2B3345] rounded-lg p-2.5 grid grid-cols-[106px_1fr] gap-2",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-col justify-between gap-1",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "text-[10px] font-mono font-semibold text-[#8E9BB0] text-center border-b border-[#222938] pb-1",
						children: "Mix Select"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "flex flex-col gap-1 max-h-[192px] overflow-y-auto pr-0.5",
						children: activeBusList.map((b) => {
							const active = effBusMode === b.key;
							return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => onSetBusMode(b.key),
								className: `w-full px-2 py-1 text-[10px] font-mono font-semibold rounded border text-left flex items-center justify-between transition-colors shrink-0 ${active ? b.role === "lr" ? "bg-[#22A7F0] border-[#7DD3FC] text-[#08131D]" : "bg-[#1D283A] border-[#22A7F0] text-white" : "bg-[#181D27] border-[#262E3F] text-[#9AA8BE] hover:text-white"}`,
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "truncate",
									children: snapshot.busMasters[b.key]?.label?.trim() || b.label
								}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "text-[8px] opacity-80 shrink-0 ml-1",
									children: active ? "●" : ""
								})]
							}, b.key);
						})
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-col gap-1 mt-1",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: onToggleGeq,
								className: `w-full py-1.5 text-[10px] font-mono font-semibold rounded border transition-colors ${geqFlip ? "bg-[#F59E0B] border-[#FCD34D] text-[#0C0E12]" : "bg-[#181D27] border-[#2E374B] text-[#E8EDF5] hover:border-[#F59E0B]"}`,
								children: "GEQ Flip"
							}),
							geqFlip && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => onControl({
									control: "geq_in",
									bus: effBusMode,
									enabled: !activeBusMaster.geqEnabled
								}),
								className: `w-full py-1 text-[9.5px] font-mono font-semibold rounded border transition-colors ${activeBusMaster.geqEnabled ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2E374B] text-[#8E9BB0]"}`,
								children: activeBusMaster.geqEnabled ? "GEQ In" : "GEQ Bypass"
							})
						]
					})
				]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "bg-[#0F131B] border border-[#283142] rounded-lg p-2 flex flex-col justify-between gap-1.5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded border border-[#22A7F0]/50 bg-[#0D2133] px-1.5 py-1 font-mono",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex justify-between text-[9px] text-[#BAE6FD] tabular-nums",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: geqFlip ? "28-GEQ" : activeBusDef.tag }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								"data-testid": "master-bus-db",
								children: formatDb(activeBusMaster.fader)
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "text-[10px] font-semibold text-white truncate mt-0.5",
							children: activeBusMaster.label?.trim() || activeBusDef.full
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-2 gap-1",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onResetLr,
							className: `py-0.5 text-[9px] font-mono font-semibold rounded border ${effBusMode === "LR" && !geqFlip ? "bg-[#22A7F0] border-[#7DD3FC] text-[#08131D]" : "bg-[#181D27] border-[#2A3244] text-[#8E9BB0]"}`,
							children: "LR"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => onControl({
								control: "bus_pafl",
								bus: effBusMode,
								value: !activeBusMaster.pafl
							}),
							className: `py-0.5 text-[9px] font-mono font-semibold rounded border ${activeBusMaster.pafl ? "bg-[#F59E0B] border-[#FCD34D] text-[#0C0E12]" : "bg-[#181D27] border-[#2A3244] text-[#8E9BB0]"}`,
							children: "PAFL"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex-1 flex items-center justify-center gap-2 bg-[#090B0F] border border-[#212736] rounded py-2 px-1",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
							"aria-label": `${activeBusMaster.label?.trim() || activeBusDef.full} master fader`,
							type: "range",
							min: -60,
							max: 10,
							step: .5,
							value: activeBusMaster.fader,
							onChange: (e) => onControl({
								control: "bus_fader",
								bus: effBusMode,
								db: Number(e.target.value)
							}),
							className: "vertical-fader master-fader"
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex gap-1",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(LedLadder, {
								lit: masterMeterL,
								heightClass: "h-[132px]"
							}), /* @__PURE__ */ import_jsx_runtime.jsx(LedLadder, {
								lit: masterMeterR,
								heightClass: "h-[132px]"
							})]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => onControl({
							control: "bus_mute",
							bus: effBusMode,
							mute: !activeBusMaster.mute
						}),
						className: `w-full py-1 text-[10px] font-mono font-semibold rounded border ${activeBusMaster.mute ? "bg-[#E53935] border-[#FF8A80] text-white" : "bg-[#181D27] border-[#2A3244] text-[#9AA8BE] hover:text-white"}`,
						children: activeBusMaster.mute ? "MUTED" : "MUTE"
					})
				]
			})]
		})]
	});
};
