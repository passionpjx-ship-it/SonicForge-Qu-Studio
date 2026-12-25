// src/components/IoPatchEditor.tsx
var CATEGORY_OPTIONS = [
	{
		value: "none",
		label: "Unassigned"
	},
	{
		value: "vox",
		label: "Vocals"
	},
	{
		value: "drums",
		label: "Drums / Perc"
	},
	{
		value: "bass",
		label: "Bass"
	},
	{
		value: "inst",
		label: "Instruments"
	},
	{
		value: "fx",
		label: "Playback / FX"
	}
];
var IoPatchEditor = ({ snapshot, ctx, patchState, lastPatchUndo, onUndoPatch, onDismissPatchUndo, onUpdateInputMeta, onUpdateBusMeta, onUpdateStFxMeta, onControl, onResetCleanSlate, onImportSnapshot, onOpenConsole }) => {
	const [section, setSection] = import_react.useState("inputs");
	const [importError, setImportError] = import_react.useState(null);
	const [libVer, setLibVer] = import_react.useState(0);
	const [patchVer, setPatchVer] = import_react.useState(0);
	const [showInactive, setShowInactive] = import_react.useState(true);
	const fileInputRef = import_react.useRef(null);
	import_react.useEffect(() => {
		if (typeof SF !== "undefined" && SF.bus && typeof SF.bus.on === "function") {
			const offLib = SF.bus.on("library_changed", () => setLibVer((v) => v + 1));
			const offPatch = SF.bus.on("patch:changed", () => setPatchVer((v) => v + 1));
			return () => { offLib(); offPatch(); };
		}
		return void 0;
	}, []);
	const effPatch = import_react.useMemo(() => {
		if (patchState && Array.isArray(patchState.activeInputs) && Array.isArray(patchState.activeOutputs)) {
			return patchState;
		}
		if (typeof SF !== "undefined" && SF.patch && typeof SF.patch.getState === "function") {
			return SF.patch.getState();
		}
		return {
			activeInputs: Array.from({ length: 24 }, (_, i) => i),
			activeOutputs: MIX_BUS_DEFS.map((b) => b.key),
			maxInputs: 24,
			maxOutputs: MIX_BUS_DEFS.length,
			version: 1
		};
	}, [patchState, patchVer]);
	const activeInputSet = import_react.useMemo(() => new Set(effPatch.activeInputs), [effPatch.activeInputs]);
	const activeOutputSet = import_react.useMemo(() => new Set(effPatch.activeOutputs), [effPatch.activeOutputs]);
	const inactiveInputCount = Math.max(0, 24 - effPatch.activeInputs.length);
	const inactiveOutputCount = Math.max(0, MIX_BUS_DEFS.length - effPatch.activeOutputs.length);
	const totalInactiveCount = section === "outputs" ? inactiveOutputCount : inactiveInputCount;
	const patchApi = typeof SF !== "undefined" && SF.patch ? SF.patch : null;
	const libraryItems = import_react.useMemo(() => {
		if (typeof SF !== "undefined" && SF.library && typeof SF.library.list === "function") return SF.library.list({});
		if (typeof SF !== "undefined" && SF.sources && Array.isArray(SF.sources.FACTORY)) {
			return SF.sources.FACTORY.map((f) => ({ ...f, isFactory: true }));
		}
		return [];
	}, [libVer]);
	const userLibraryItems = libraryItems.filter((it) => !it.isFactory);
	const factoryLibraryItems = libraryItems.filter((it) => it.isFactory);
	const micOptions = import_react.useMemo(() => {
		if (typeof SF !== "undefined" && SF.acoustics && SF.acoustics.MICS) return Object.values(SF.acoustics.MICS);
		return [];
	}, []);
	const micGroups = import_react.useMemo(() => {
		if (typeof SF === "undefined" || !SF.acoustics || !SF.acoustics.MICS || !SF.acoustics.MIC_CATEGORIES) return null;
		const mics = SF.acoustics.MICS;
		const groups = Object.values(SF.acoustics.MIC_CATEGORIES)
			.map((cat) => ({
				id: cat.id,
				label: cat.label,
				items: (Array.isArray(cat.ids) ? cat.ids : []).map((id) => mics[id]).filter(Boolean)
			}))
			.filter((g) => g.items.length > 0);
		return groups.length > 0 ? groups : null;
	}, []);
	const micByStrip = import_react.useMemo(() => {
		const map = {};
		const mics = ctx?.acousticScene?.mics;
		if (Array.isArray(mics)) {
			for (const m of mics) {
				if (m && typeof m.stripId === "number") map[m.stripId] = m.micId || "";
			}
		}
		return map;
	}, [ctx?.acousticScene]);
	const handleAssignStripSource = (stripId, sourceId) => {
		if (!ctx) return;
		if (!sourceId) {
			ctx.setStripSource?.(stripId, null);
			return;
		}
		const found = libraryItems.find((it) => it.id === sourceId);
		if (!found) return;
		if (typeof SF !== "undefined" && SF.library && typeof SF.library.assignToStrip === "function") {
			SF.library.assignToStrip(stripId, found, ctx).catch(() => {});
		} else {
			ctx.setStripSource?.(stripId, {
				id: found.id,
				name: found.name,
				kind: found.kind || "procedural",
				category: found.category,
				engine: found.engine || found.procedural?.engine,
				params: found.params || found.procedural?.params || {},
				gainDb: found.gainDb || 0
			});
		}
	};
	const handleAssignStripMic = (strip, micId) => {
		if (!ctx || typeof ctx.setAcousticScene !== "function") return;
		ctx.setAcousticScene((prev) => {
			if (!prev || typeof prev !== "object") return prev;
			const curMics = Array.isArray(prev.mics) ? prev.mics.slice() : [];
			const idx = curMics.findIndex((m) => m && m.stripId === strip.id);
			if (!micId) {
				if (idx >= 0) curMics.splice(idx, 1);
				return { ...prev, mics: curMics };
			}
			const micSpec = typeof SF !== "undefined" && SF.acoustics && SF.acoustics.MICS ? SF.acoustics.MICS[micId] : null;
			const talkerPos = { x: strip.stageX ?? 0, y: 0, z: strip.stageZ ?? -3.5 };
			const worn = micSpec && micSpec.worn && typeof SF !== "undefined" && SF.acoustics && typeof SF.acoustics.wornMicDefaults === "function"
				? SF.acoustics.wornMicDefaults(micId, talkerPos)
				: null;
			if (idx >= 0) {
				curMics[idx] = {
					...curMics[idx],
					micId,
					...(worn ? { worn: true, wornPosition: worn.wornPosition } : { worn: false })
				};
			} else {
				curMics.push({
					id: `mic-${strip.id}`,
					micId,
					stripId: strip.id,
					pos: worn && worn.pos ? worn.pos : { x: strip.stageX ?? 0, y: 1.55, z: strip.stageZ ?? -3.5 },
					aim: worn && worn.aim ? worn.aim : { az: 180, el: 0 },
					...(worn ? { worn: true, wornPosition: worn.wornPosition } : {})
				});
			}
			return { ...prev, mics: curMics };
		});
	};
	const namedInputCount = snapshot.strips.filter((s) => activeInputSet.has(s.id) && s.name.trim().length > 0).length;
	const namedBusCount = MIX_BUS_DEFS.filter((b) => activeOutputSet.has(b.key) && (snapshot.busMasters[b.key]?.label ?? "").trim().length > 0).length;
	const handleExportJson = () => {
		const exportPayload = {
			...snapshot,
			patchConfig: patchApi && typeof patchApi.getState === "function"
				? patchApi.getState()
				: {
					activeInputs: effPatch.activeInputs.slice(),
					activeOutputs: effPatch.activeOutputs.slice(),
					maxInputs: 24,
					maxOutputs: MIX_BUS_DEFS.length,
					version: 1
				}
		};
		const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = "sonicforge_qu_patch.json";
		a.click();
		URL.revokeObjectURL(url);
	};
	const handleFileChange = (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			try {
				const parsed = JSON.parse(String(reader.result));
				if (!parsed || !Array.isArray(parsed.strips) || parsed.strips.length !== 24 || !parsed.busMasters) {
					setImportError("Invalid patch file: expected 24 input channels and busMasters.");
					return;
				}
				if (parsed.patchConfig !== void 0 && (parsed.patchConfig === null || typeof parsed.patchConfig !== "object" || Array.isArray(parsed.patchConfig))) {
					setImportError("Invalid patchConfig field in patch file.");
					return;
				}
				setImportError(null);
				onImportSnapshot(parsed);
			} catch {
				setImportError("Could not parse JSON patch file.");
			}
		};
		reader.readAsText(file);
		e.target.value = "";
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg p-3.5 space-y-2.5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
							className: "text-sm font-semibold text-[#E8EDF5]",
							children: "Inputs, Sources & Outputs Patch Sheet"
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
							className: "text-xs text-[#8E9BB0] font-mono mt-0.5 tabular-nums",
							children: [
								"Inputs ",
								effPatch.activeInputs.length,
								"/24 (",
								namedInputCount,
								" named) · Outputs ",
								effPatch.activeOutputs.length,
								"/",
								MIX_BUS_DEFS.length,
								" (",
								namedBusCount,
								" labeled) · Qu-24 hardware: 24 in / ",
								MIX_BUS_DEFS.length,
								" buses"
							]
						})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2 text-xs font-mono",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "flex items-center bg-[#0B0E14] rounded border border-[#232A3A] p-0.5",
									children: [
										["inputs", `Inputs (${effPatch.activeInputs.length}/24)`],
										["outputs", `Output Buses (${effPatch.activeOutputs.length}/${MIX_BUS_DEFS.length})`],
										["returns", "ST / FX / DCA"]
									].map(([id, label]) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => setSection(id),
										className: `px-2.5 py-1 rounded text-[11px] transition-colors whitespace-nowrap ${section === id ? "bg-[#22A7F0] text-[#071018] font-bold" : "text-[#8E9BB0] hover:text-[#E8EDF5]"}`,
										children: label
									}, id))
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: handleExportJson,
									className: "flex items-center gap-1 px-2.5 py-1.5 rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Export JSON" })]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: () => fileInputRef.current?.click(),
									className: "flex items-center gap-1 px-2.5 py-1.5 rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Upload, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Import JSON" })]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									ref: fileInputRef,
									type: "file",
									accept: "application/json,.json",
									className: "hidden",
									onChange: handleFileChange
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: onResetCleanSlate,
									className: "flex items-center gap-1 px-2.5 py-1.5 rounded border bg-[#181D27] border-[#2C3447] text-[#FCA5A5] hover:border-[#E53935]",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Clear All" })]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: onOpenConsole,
									className: "flex items-center gap-1 px-3 py-1.5 rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#071018] font-semibold hover:bg-[#3CB4F4]",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Open Console" }), /* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3.5 h-3.5" })]
								})
							]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E2534] text-[11px] font-mono",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-1 bg-[#0B0E14] border border-[#232A3A] rounded px-2 py-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												"data-testid": "io-inputs-count",
												className: "text-[#8E9BB0] tabular-nums mr-1",
												children: ["Inputs ", effPatch.activeInputs.length, "/24"]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "io-remove-input",
												disabled: effPatch.activeInputs.length <= 1 || !patchApi,
												onClick: () => patchApi?.removeInput(),
												title: "Deactivate highest active input channel (stashed for undo)",
												className: "px-2 py-0.5 rounded border bg-[#181D27] border-[#2C3447] text-[#FCA5A5] hover:border-[#E53935] disabled:opacity-40 disabled:cursor-not-allowed",
												children: "− Remove Input"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "io-add-input",
												disabled: effPatch.activeInputs.length >= 24 || !patchApi,
												onClick: () => patchApi?.addInput(),
												title: "Activate next free input channel (max 24 on Qu-24)",
												className: "px-2 py-0.5 rounded border bg-[#122620] border-[#1E5643] text-[#A7F3D0] hover:border-[#10B981] disabled:opacity-40 disabled:cursor-not-allowed",
												children: "+ Add Input"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-1 bg-[#0B0E14] border border-[#232A3A] rounded px-2 py-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												"data-testid": "io-outputs-count",
												className: "text-[#8E9BB0] tabular-nums mr-1",
												children: ["Outputs ", effPatch.activeOutputs.length, "/", MIX_BUS_DEFS.length]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "io-remove-output",
												disabled: effPatch.activeOutputs.length <= 1 || !patchApi,
												onClick: () => patchApi?.removeOutput(),
												title: "Deactivate last active output bus (Main LR stays active)",
												className: "px-2 py-0.5 rounded border bg-[#181D27] border-[#2C3447] text-[#FCA5A5] hover:border-[#E53935] disabled:opacity-40 disabled:cursor-not-allowed",
												children: "− Remove Output"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "io-add-output",
												disabled: effPatch.activeOutputs.length >= MIX_BUS_DEFS.length || !patchApi,
												onClick: () => patchApi?.addOutput(),
												title: "Activate next free output bus (max 16 on Qu-24)",
												className: "px-2 py-0.5 rounded border bg-[#122620] border-[#1E5643] text-[#A7F3D0] hover:border-[#10B981] disabled:opacity-40 disabled:cursor-not-allowed",
												children: "+ Add Output"
											})
										]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center gap-2",
								children: [
									totalInactiveCount > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										"data-testid": "io-toggle-inactive",
										onClick: () => setShowInactive((v) => !v),
										className: "px-2 py-0.5 rounded border bg-[#181D27] border-[#2C3447] text-[#B8C4D8] hover:border-[#22A7F0]",
										children: [showInactive ? "Hide" : "Show", " inactive (", totalInactiveCount, ")"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-[10px] text-[#6E7C94] hidden sm:inline",
										children: "Saved locally · excluded from Qu-24 wire frames"
									})
								]
							})
						]
					})
				]
			}),
			lastPatchUndo && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				"data-testid": "io-undo-banner",
				className: `rounded px-3 py-2 text-xs font-mono flex flex-wrap items-center justify-between gap-2 border ${lastPatchUndo.hadAssignment ? "bg-[#291F0C] border-[#F59E0B] text-[#FDE68A]" : "bg-[#151C28] border-[#2D3A52] text-[#CBD5E1]"}`,
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: lastPatchUndo.message }),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2 shrink-0",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								"data-testid": "io-undo-remove",
								onClick: () => onUndoPatch?.(),
								className: "px-2.5 py-0.5 rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#071018] font-semibold hover:bg-[#3CB4F4]",
								children: "Undo"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => onDismissPatchUndo?.(),
								className: "px-1.5 py-0.5 text-[#8E9BB0] hover:text-white",
								"aria-label": "Dismiss undo banner",
								children: "×"
							})
						]
					})
				]
			}),
			importError && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "bg-[#2B1214] border border-[#E53935] rounded px-3 py-2 text-xs font-mono text-[#FCA5A5]",
				children: importError
			}),
			section === "inputs" && /* @__PURE__ */ import_jsx_runtime.jsx("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg overflow-hidden",
				children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
						className: "w-full text-left border-collapse font-mono text-xs",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
							className: "bg-[#0E1219] border-b border-[#222938] text-[11px] text-[#8E9BB0]",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-3 w-20",
									children: "Input"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-20",
									children: "Qu Hex"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[180px]",
									children: "Source Name"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-36",
									children: "Color / Group"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[170px]",
									children: "Mic / Stage / Patch Note"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[160px]",
									children: "Audio Source"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[150px]",
									children: "Mic Model"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-36 text-center",
									children: "Preamp Prep (Live TX)"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-3 w-28 text-right",
									children: "Current Fader"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-24 text-center",
									children: "Active"
								})
							]
						}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
							className: "divide-y divide-[#1C2230]",
							children: snapshot.strips.filter((s) => showInactive || activeInputSet.has(s.id)).map((s) => {
								const isActive = activeInputSet.has(s.id);
								const isLastActive = isActive && effPatch.activeInputs.length <= 1;
								const quHex = `0x${(32 + s.id).toString(16).toUpperCase().padStart(2, "0")}`;
								return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
									"data-testid": `io-input-row-${s.id}`,
									"data-inactive": isActive ? "false" : "true",
									className: isActive ? "hover:bg-[#171C27]" : "bg-[#0C0F16] opacity-50",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
											className: "py-1.5 px-3 font-semibold text-[#E8EDF5] tabular-nums",
											children: [
												"CH ",
												String(s.id + 1).padStart(2, "0"),
												!isActive && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "text-[9px] text-[#94A3B8] font-normal uppercase tracking-wide",
													children: "Inactive"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
											className: "py-1.5 px-2 text-[#6E7C94] tabular-nums",
											children: [
												quHex,
												s.preampSource === "dsnake" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "text-[9px] text-[#C4B5FD]",
													children: ["dS#", (s.dsnakeSocket ?? s.id) + 1]
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												"aria-label": `CH ${s.id + 1} Source Name`,
												value: s.name,
												disabled: !isActive,
												onChange: (e) => onUpdateInputMeta(s.id, { name: e.target.value }),
												placeholder: isActive ? `CH ${String(s.id + 1).padStart(2, "0")} (Qu LCD: 6 ch)` : "Inactive",
												className: "w-full bg-[#0B0E14] border border-[#242C3D] focus:border-[#22A7F0] outline-none rounded px-2 py-1 text-[#E8EDF5] placeholder:text-[#4E5A70] disabled:cursor-not-allowed"
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("select", {
												"aria-label": `CH ${s.id + 1} Category`,
												value: s.cat,
												disabled: !isActive,
												onChange: (e) => onUpdateInputMeta(s.id, { cat: e.target.value }),
												className: "w-full bg-[#0B0E14] border border-[#242C3D] rounded px-2 py-1 text-[#E8EDF5] disabled:cursor-not-allowed",
												children: CATEGORY_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsx("option", {
													value: opt.value,
													children: opt.label
												}, opt.value))
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												"aria-label": `CH ${s.id + 1} Patch Note`,
												value: s.sourceNote ?? "",
												disabled: !isActive,
												onChange: (e) => onUpdateInputMeta(s.id, { sourceNote: e.target.value }),
												placeholder: isActive ? "e.g. SM58, DI, AR2412 #1" : "Inactive",
												className: "w-full bg-[#0B0E14] border border-[#242C3D] focus:border-[#22A7F0] outline-none rounded px-2 py-1 text-[#B8C4D8] placeholder:text-[#475368] disabled:cursor-not-allowed"
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												"data-testid": `strip-source-select-${s.id}`,
												"aria-label": `CH ${s.id + 1} Audio Source`,
												value: ctx?.stripSources?.[s.id]?.id ?? "",
												onChange: (e) => handleAssignStripSource(s.id, e.target.value),
												disabled: !ctx || !isActive,
												className: "w-full bg-[#0B0E14] border border-[#242C3D] rounded px-1.5 py-1 text-[11px] text-[#E8EDF5] disabled:opacity-50",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "", children: "Default Source" }),
													userLibraryItems.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("optgroup", {
														label: "User Library",
														children: userLibraryItems.map((it) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: it.id, children: it.name }, it.id))
													}),
													factoryLibraryItems.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("optgroup", {
														label: "Factory Sources",
														children: factoryLibraryItems.map((it) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: it.id, children: it.name }, it.id))
													})
												]
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												"data-testid": `strip-mic-select-${s.id}`,
												"aria-label": `CH ${s.id + 1} Mic Model`,
												value: micByStrip[s.id] ?? "",
												onChange: (e) => handleAssignStripMic(s, e.target.value),
												disabled: !ctx || !isActive || micOptions.length === 0,
												className: "w-full bg-[#0B0E14] border border-[#242C3D] rounded px-1.5 py-1 text-[11px] text-[#E8EDF5] disabled:opacity-50",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "", children: "Default Mic" }),
													micGroups
														? micGroups.map((g) => /* @__PURE__ */ import_jsx_runtime.jsx("optgroup", {
															label: g.label,
															children: g.items.map((m) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: m.id, children: m.name }, m.id))
														}, g.id))
														: micOptions.map((m) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: m.id, children: m.name }, m.id))
												]
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center justify-center gap-1",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														disabled: !isActive,
														onClick: () => onControl({
															control: "phantom",
															ch: s.id,
															value: !s.phantom,
															source: s.preampSource === "dsnake" ? "dsnake" : "local",
															socket: s.dsnakeSocket ?? s.id
														}),
														className: `px-1.5 py-0.5 text-[10px] rounded border disabled:cursor-not-allowed ${s.phantom ? "bg-[#E53935] border-[#FF8A80] text-white font-semibold" : "bg-[#0B0E14] border-[#262E40] text-[#8E9BB0]"}`,
														children: "+48V"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														disabled: !isActive,
														onClick: () => onControl({
															control: "polarity",
															ch: s.id,
															value: !s.polarity
														}),
														className: `px-1.5 py-0.5 text-[10px] rounded border disabled:cursor-not-allowed ${s.polarity ? "bg-[#F59E0B] border-[#FDE68A] text-[#1A1102] font-semibold" : "bg-[#0B0E14] border-[#262E40] text-[#8E9BB0]"}`,
														children: "Ø"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														disabled: !isActive,
														onClick: () => onControl({
															control: "hpf_in",
															ch: s.id,
															value: !s.hpf
														}),
														className: `px-1.5 py-0.5 text-[10px] rounded border disabled:cursor-not-allowed ${s.hpf ? "bg-[#22A7F0] border-[#7DD3FC] text-[#071018] font-semibold" : "bg-[#0B0E14] border-[#262E40] text-[#8E9BB0]"}`,
														children: "HPF"
													})
												]
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-3 text-right tabular-nums text-[#B8C4D8]",
											children: isActive ? formatDb(s.fader) : "OFF"
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-1.5 px-2 text-center",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": `io-row-remove-${s.id}`,
												disabled: !patchApi || isLastActive,
												title: isActive ? (isLastActive ? "At least 1 input must remain active" : `Deactivate CH ${s.id + 1}`) : `Re-activate CH ${s.id + 1}`,
												onClick: () => {
													if (!patchApi) return;
													if (isActive) patchApi.removeInput(s.id);
													else patchApi.addInput(s.id);
												},
												className: isActive
													? "px-2 py-0.5 text-[10px] rounded border bg-[#181D27] border-[#2C3447] text-[#FCA5A5] hover:border-[#E53935] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
													: "px-2 py-0.5 text-[10px] rounded border bg-[#122620] border-[#1E5643] text-[#A7F3D0] hover:border-[#10B981] whitespace-nowrap",
												children: isActive ? "− Remove" : "+ Add"
											})
										})
									]
								}, s.id);
							})
						})]
					})
				})
			}),
			section === "outputs" && /* @__PURE__ */ import_jsx_runtime.jsx("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg overflow-hidden",
				children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
						className: "w-full text-left border-collapse font-mono text-xs",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
							className: "bg-[#0E1219] border-b border-[#222938] text-[11px] text-[#8E9BB0]",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-3 w-28",
									children: "Hardware Bus"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-20",
									children: "Qu Hex"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[200px]",
									children: "Your Output Label"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[200px]",
									children: "Destination / Speaker / Routing Note"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-3 w-28 text-right",
									children: "Master Level"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-24 text-center",
									children: "Active"
								})
							]
						}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
							className: "divide-y divide-[#1C2230]",
							children: MIX_BUS_DEFS.filter((b) => showInactive || activeOutputSet.has(b.key)).map((b) => {
								const st = snapshot.busMasters[b.key];
								const isActive = activeOutputSet.has(b.key);
								const isProtected = b.key === "LR";
								const hex = `0x${QU_BUS_BYTE[b.key].toString(16).toUpperCase().padStart(2, "0")}`;
								return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
									"data-testid": `io-output-row-${b.key}`,
									"data-inactive": isActive ? "false" : "true",
									className: isActive ? "hover:bg-[#171C27]" : "bg-[#0C0F16] opacity-50",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
											className: "py-2 px-3 font-semibold text-[#E8EDF5]",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													children: [
														b.label,
														" ",
														/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "text-[#6E7C94] font-normal",
															children: [
																"(",
																b.key,
																")"
															]
														})
													]
												}),
												!isActive && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "text-[9px] text-[#94A3B8] font-normal uppercase tracking-wide",
													children: "Inactive"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-2 px-2 text-[#6E7C94] tabular-nums",
											children: hex
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-2 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												"aria-label": `${b.label} Output Label`,
												value: st?.label ?? "",
												disabled: !isActive,
												onChange: (e) => onUpdateBusMeta(b.key, { label: e.target.value }),
												placeholder: isActive ? `e.g. ${b.full}` : "Inactive",
												className: "w-full bg-[#0B0E14] border border-[#242C3D] focus:border-[#22A7F0] outline-none rounded px-2 py-1 text-[#E8EDF5] placeholder:text-[#4E5A70] disabled:cursor-not-allowed"
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-2 px-2",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												"aria-label": `${b.label} Routing Note`,
												value: st?.roleNote ?? "",
												disabled: !isActive,
												onChange: (e) => onUpdateBusMeta(b.key, { roleNote: e.target.value }),
												placeholder: isActive ? "e.g. Stage Wedge L, IEM Pack 1, Main PA" : "Inactive",
												className: "w-full bg-[#0B0E14] border border-[#242C3D] focus:border-[#22A7F0] outline-none rounded px-2 py-1 text-[#B8C4D8] placeholder:text-[#475368] disabled:cursor-not-allowed"
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-2 px-3 text-right tabular-nums text-[#B8C4D8]",
											children: isActive ? formatDb(st?.fader ?? -60) : "OFF"
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "py-2 px-2 text-center",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": `io-row-remove-${b.key}`,
												disabled: !patchApi || isProtected,
												title: isProtected ? "Main LR is protected and always active" : isActive ? `Deactivate ${b.label}` : `Re-activate ${b.label}`,
												onClick: () => {
													if (!patchApi || isProtected) return;
													if (isActive) patchApi.removeOutput(b.key);
													else patchApi.addOutput(b.key);
												},
												className: isProtected
													? "px-2 py-0.5 text-[10px] rounded border bg-[#0E1624] border-[#243249] text-[#7DD3FC] opacity-70 cursor-not-allowed whitespace-nowrap"
													: isActive
														? "px-2 py-0.5 text-[10px] rounded border bg-[#181D27] border-[#2C3447] text-[#FCA5A5] hover:border-[#E53935] whitespace-nowrap"
														: "px-2 py-0.5 text-[10px] rounded border bg-[#122620] border-[#1E5643] text-[#A7F3D0] hover:border-[#10B981] whitespace-nowrap",
												children: isProtected ? "Main LR" : isActive ? "− Remove" : "+ Add"
											})
										})
									]
								}, b.key);
							})
						})]
					})
				})
			}),
			section === "returns" && /* @__PURE__ */ import_jsx_runtime.jsx("section", {
				className: "bg-[#13171F] border border-[#262D3D] rounded-lg overflow-hidden",
				children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
						className: "w-full text-left border-collapse font-mono text-xs",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
							className: "bg-[#0E1219] border-b border-[#222938] text-[11px] text-[#8E9BB0]",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-3 w-24",
									children: "Strip"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-20",
									children: "Qu Hex"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 min-w-[220px]",
									children: "Custom Name"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-2 w-40",
									children: "Color / Group"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 px-3 w-28 text-right",
									children: "Current Level"
								})
							]
						}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
							className: "divide-y divide-[#1C2230]",
							children: snapshot.stFxStrips.map((st) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "hover:bg-[#171C27]",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 px-3 font-semibold text-[#E8EDF5]",
										children: st.code
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
										className: "py-2 px-2 text-[#6E7C94] tabular-nums",
										children: ["0x", st.quChannelByte.toString(16).toUpperCase().padStart(2, "0")]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 px-2",
										children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											"aria-label": `${st.code} Custom Name`,
											value: st.name,
											onChange: (e) => onUpdateStFxMeta(st.id, { name: e.target.value }),
											placeholder: `Enter label for ${st.code}...`,
											className: "w-full bg-[#0B0E14] border border-[#242C3D] focus:border-[#22A7F0] outline-none rounded px-2 py-1 text-[#E8EDF5] placeholder:text-[#4E5A70]"
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 px-2",
										children: /* @__PURE__ */ import_jsx_runtime.jsx("select", {
											"aria-label": `${st.code} Category`,
											value: st.cat,
											onChange: (e) => onUpdateStFxMeta(st.id, { cat: e.target.value }),
											className: "w-full bg-[#0B0E14] border border-[#242C3D] rounded px-2 py-1 text-[#E8EDF5]",
											children: CATEGORY_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: opt.value,
												children: opt.label
											}, opt.value))
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 px-3 text-right tabular-nums text-[#B8C4D8]",
										children: formatDb(st.fader)
									})
								]
							}, st.id))
						})]
					})
				})
			})
		]
	});
};
