// src/components/SuperStrip.tsx
var BAND_COLORS = [
	"#E53935",
	"#F59E0B",
	"#22A7F0",
	"#10B981"
];
function freqToSlider(hz, bandIdx) {
	const r = PEQ_BAND_RANGES[bandIdx] ?? { min: 20, max: 2e4 };
	const c = Math.max(r.min, Math.min(r.max, hz));
	return Math.round(Math.log(c / r.min) / Math.log(r.max / r.min) * 1e3);
}
function sliderToFreq(pos, bandIdx) {
	const r = PEQ_BAND_RANGES[bandIdx] ?? { min: 20, max: 2e4 };
	const t = Math.max(0, Math.min(1, pos / 1e3));
	return Math.round(r.min * Math.pow(r.max / r.min, t));
}
function logValToSlider(val, minV, maxV) {
	const c = Math.max(minV, Math.min(maxV, val));
	return Math.round(Math.log(c / minV) / Math.log(maxV / minV) * 1e3);
}
function sliderToLogVal(pos, minV, maxV, decimals = 1) {
	const t = Math.max(0, Math.min(1, pos / 1e3));
	const raw = minV * Math.pow(maxV / minV, t);
	const scale = Math.pow(10, decimals);
	return Math.round(raw * scale) / scale;
}
var SuperStrip = ({ strip, liveGrDb, liveInputDb, onControl, ctx }) => {
	const [activeBand, setActiveBand] = import_react.useState(2);
	const [dynTab, setDynTab] = import_react.useState("comp");
	const [showAllSends, setShowAllSends] = import_react.useState(false);
	const [libVer, setLibVer] = import_react.useState(0);
	const peqCanvasRef = import_react.useRef(null);
	const compCanvasRef = import_react.useRef(null);
	const dragBandRef = import_react.useRef(-1);
	const compDragRef = import_react.useRef(false);
	import_react.useEffect(() => {
		if (typeof SF !== "undefined" && SF.bus && typeof SF.bus.on === "function") {
			return SF.bus.on("library_changed", () => setLibVer((v) => v + 1));
		}
		return void 0;
	}, []);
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
	const assignedSourceId = ctx?.stripSources?.[strip.id]?.id ?? "";
	const assignedMicId = import_react.useMemo(() => {
		const mics = ctx?.acousticScene?.mics;
		if (!Array.isArray(mics)) return "";
		const hit = mics.find((m) => m && m.stripId === strip.id);
		return hit ? (hit.micId || "") : "";
	}, [ctx?.acousticScene, strip.id]);
	const handleStripSourceChange = (sourceId) => {
		if (!ctx) return;
		if (!sourceId) {
			ctx.setStripSource?.(strip.id, null);
			return;
		}
		const found = libraryItems.find((it) => it.id === sourceId);
		if (!found) return;
		if (typeof SF !== "undefined" && SF.library && typeof SF.library.assignToStrip === "function") {
			SF.library.assignToStrip(strip.id, found, ctx).catch(() => {});
		} else {
			ctx.setStripSource?.(strip.id, {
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
	const handleStripMicChange = (micId) => {
		if (!ctx || typeof ctx.setAcousticScene !== "function") return;
		ctx.setAcousticScene((prev) => {
			if (!prev || typeof prev !== "object") return prev;
			const curMics = Array.isArray(prev.mics) ? prev.mics.slice() : [];
			const idx = curMics.findIndex((m) => m && m.stripId === strip.id);
			if (!micId) {
				if (idx >= 0) curMics.splice(idx, 1);
				return { ...prev, mics: curMics };
			}
			if (idx >= 0) {
				curMics[idx] = { ...curMics[idx], micId };
			} else {
				curMics.push({
					id: `mic-${strip.id}`,
					micId,
					stripId: strip.id,
					pos: { x: strip.stageX ?? 0, y: 1.55, z: strip.stageZ ?? -3.5 },
					aim: { az: 180, el: 0 }
				});
			}
			return { ...prev, mics: curMics };
		});
	};
	const band = strip.peqBands[activeBand];
	const isDsnake = strip.preampSource === "dsnake";
	const lrAssigned = strip.lrAssign !== false;
	const gateEnabled = Boolean(strip.gateEnabled);
	const gateThresh = strip.gateThresh ?? -40;
	const gateDepth = strip.gateDepth ?? 20;
	const gateAttackMs = strip.gateAttackMs ?? 5;
	const gateHoldMs = strip.gateHoldMs ?? 50;
	const gateReleaseMs = strip.gateReleaseMs ?? 200;
	const compType = strip.compType ?? 0;
	const compKnee = strip.compKnee ?? 0;
	const delayEnabled = Boolean(strip.delayEnabled);
	const delayMs = Number(strip.delayMs ?? 0);
	import_react.useEffect(() => {
		const cv = peqCanvasRef.current;
		if (!cv) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const w = Math.max(260, cv.clientWidth);
		const h = Math.max(132, cv.clientHeight);
		if (cv.width !== Math.floor(w * dpr) || cv.height !== Math.floor(h * dpr)) {
			cv.width = Math.floor(w * dpr);
			cv.height = Math.floor(h * dpr);
		}
		const ctx = cv.getContext("2d");
		if (!ctx) return;
		ctx.save();
		ctx.scale(dpr, dpr);
		ctx.clearRect(0, 0, w, h);
		const minLog = Math.log10(20);
		const maxLog = Math.log10(2e4);
		const hzToX = (hz) => (Math.log10(Math.max(20, Math.min(2e4, hz))) - minLog) / (maxLog - minLog) * w;
		const dbToY = (db) => h * .5 - Math.max(-18, Math.min(18, db)) / 18 * (h * .43);
		ctx.lineWidth = 1;
		for (const f of [50, 100, 250, 500, 1e3, 2500, 5e3, 1e4]) {
			const gx = hzToX(f);
			ctx.strokeStyle = "#1B2130";
			ctx.beginPath();
			ctx.moveTo(gx, 0);
			ctx.lineTo(gx, h);
			ctx.stroke();
		}
		for (const db of [-12, -6, 0, 6, 12]) {
			const gy = dbToY(db);
			ctx.strokeStyle = db === 0 ? "#2E374B" : "#171C28";
			ctx.beginPath();
			ctx.moveTo(0, gy);
			ctx.lineTo(w, gy);
			ctx.stroke();
		}
		ctx.fillStyle = "#6B7890";
		ctx.font = "10px \"JetBrains Mono\", monospace";
		ctx.fillText("100", hzToX(100) + 3, h - 5);
		ctx.fillText("1k", hzToX(1e3) + 3, h - 5);
		ctx.fillText("10k", hzToX(1e4) + 3, h - 5);
		ctx.beginPath();
		for (let px = 0; px <= w; px += 2) {
			const y = dbToY(computeStripEqAtHz(strip, Math.pow(10, minLog + px / w * (maxLog - minLog))));
			if (px === 0) ctx.moveTo(px, y);
			else ctx.lineTo(px, y);
		}
		ctx.strokeStyle = strip.peqEnabled ? "#22A7F0" : "#64748B";
		ctx.lineWidth = 2;
		ctx.stroke();
		ctx.lineTo(w, dbToY(0));
		ctx.lineTo(0, dbToY(0));
		ctx.closePath();
		ctx.fillStyle = strip.peqEnabled ? "rgba(34, 167, 240, 0.11)" : "rgba(100, 116, 139, 0.06)";
		ctx.fill();
		strip.peqBands.forEach((b, bi) => {
			const bx = hzToX(b.freq);
			const by = dbToY(strip.peqEnabled ? b.gain : 0);
			const isAct = bi === activeBand;
			ctx.fillStyle = BAND_COLORS[bi];
			ctx.beginPath();
			ctx.arc(bx, by, isAct ? 6 : 4.5, 0, Math.PI * 2);
			ctx.fill();
			if (isAct) {
				ctx.strokeStyle = "#FFFFFF";
				ctx.lineWidth = 1.8;
				ctx.stroke();
			}
			ctx.fillStyle = "#D5DEE9";
			ctx.font = "bold 9.5px \"JetBrains Mono\", monospace";
			ctx.fillText(PEQ_BAND_NAMES[bi], Math.min(w - 18, Math.max(4, bx - 7)), Math.max(11, by - 9));
		});
		ctx.restore();
	}, [strip, activeBand]);
	import_react.useEffect(() => {
		const cv = compCanvasRef.current;
		if (!cv) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const w = Math.max(110, cv.clientWidth);
		const h = Math.max(110, cv.clientHeight);
		if (cv.width !== Math.floor(w * dpr) || cv.height !== Math.floor(h * dpr)) {
			cv.width = Math.floor(w * dpr);
			cv.height = Math.floor(h * dpr);
		}
		const ctx = cv.getContext("2d");
		if (!ctx) return;
		ctx.save();
		ctx.scale(dpr, dpr);
		ctx.clearRect(0, 0, w, h);
		const minDb = dynTab === "gate" ? -78 : -54;
		const maxDb = 18;
		const span = maxDb - minDb;
		const mapX = (db) => (db - minDb) / span * w;
		const mapY = (db) => h - (db - minDb) / span * h;
		ctx.strokeStyle = "#1B2130";
		ctx.lineWidth = 1;
		for (const g of dynTab === "gate" ? [-60, -36, -12] : [-36, -18, 0]) {
			const gx = mapX(g);
			const gy = mapY(g);
			ctx.beginPath();
			ctx.moveTo(gx, 0);
			ctx.lineTo(gx, h);
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(0, gy);
			ctx.lineTo(w, gy);
			ctx.stroke();
		}
		ctx.strokeStyle = "#2E374B";
		ctx.setLineDash([3, 3]);
		ctx.beginPath();
		ctx.moveTo(mapX(minDb), mapY(minDb));
		ctx.lineTo(mapX(maxDb), mapY(maxDb));
		ctx.stroke();
		ctx.setLineDash([]);
		if (dynTab === "gate") {
			ctx.beginPath();
			for (let db = minDb; db <= maxDb; db += 1.5) {
				const out = !gateEnabled || db >= gateThresh ? db : Math.max(minDb, db - gateDepth);
				const x = mapX(db);
				const y = mapY(out);
				if (db === minDb) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.strokeStyle = gateEnabled ? "#10B981" : "#64748B";
			ctx.lineWidth = 2;
			ctx.stroke();
			ctx.fillStyle = "#10B981";
			ctx.beginPath();
			ctx.arc(mapX(gateThresh), mapY(gateThresh), 4.5, 0, Math.PI * 2);
			ctx.fill();
		} else {
			ctx.beginPath();
			for (let db = minDb; db <= maxDb; db += 1.5) {
				const out = computeCompressorOutputDb(db, strip.compThresh, strip.compRatio, strip.compMakeupDb, strip.compEnabled);
				const x = mapX(db);
				const y = mapY(out);
				if (db === minDb) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.strokeStyle = strip.compEnabled ? "#F59E0B" : "#64748B";
			ctx.lineWidth = 2;
			ctx.stroke();
			const kneeY = computeCompressorOutputDb(strip.compThresh, strip.compThresh, strip.compRatio, strip.compMakeupDb, strip.compEnabled);
			ctx.fillStyle = "#E53935";
			ctx.beginPath();
			ctx.arc(mapX(strip.compThresh), mapY(kneeY), 4.5, 0, Math.PI * 2);
			ctx.fill();
			const clampedIn = Math.max(minDb, Math.min(maxDb, liveInputDb));
			const liveOut = computeCompressorOutputDb(clampedIn, strip.compThresh, strip.compRatio, strip.compMakeupDb, strip.compEnabled);
			ctx.fillStyle = "#22A7F0";
			ctx.beginPath();
			ctx.arc(mapX(clampedIn), mapY(liveOut), 3.6, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.restore();
	}, [strip, liveInputDb, dynTab, gateEnabled, gateThresh, gateDepth]);
	const handlePeqPointerDown = (e) => {
		const cv = peqCanvasRef.current;
		if (!cv) return;
		const rect = cv.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const y = e.clientY - rect.top;
		const w = Math.max(1, rect.width);
		const h = Math.max(1, rect.height);
		const minLog = Math.log10(20);
		const maxLog = Math.log10(2e4);
		let bestIdx = activeBand;
		let bestDist = Infinity;
		strip.peqBands.forEach((b, bi) => {
			const bx = (Math.log10(Math.max(20, b.freq)) - minLog) / (maxLog - minLog) * w;
			const by = h * .5 - b.gain / 18 * (h * .43);
			const d = Math.hypot(x - bx, y - by);
			if (d < bestDist) {
				bestDist = d;
				bestIdx = bi;
			}
		});
		dragBandRef.current = bestIdx;
		setActiveBand(bestIdx);
		cv.setPointerCapture(e.pointerId);
	};
	const handlePeqPointerMove = (e) => {
		const bi = dragBandRef.current;
		if (bi < 0) return;
		const cv = peqCanvasRef.current;
		if (!cv) return;
		const rect = cv.getBoundingClientRect();
		const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
		const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
		const minLog = Math.log10(20);
		const maxLog = Math.log10(2e4);
		const r = PEQ_BAND_RANGES[bi] ?? { min: 20, max: 2e4 };
		const freq = Math.round(Math.max(r.min, Math.min(r.max, Math.pow(10, minLog + x / Math.max(1, rect.width) * (maxLog - minLog)))));
		const gain = Math.round(Math.max(-15, Math.min(15, (rect.height * .5 - y) / (rect.height * .43) * 18)) * 2) / 2;
		onControl({ control: "peq_freq", ch: strip.id, band: bi, freq });
		onControl({ control: "peq_gain", ch: strip.id, band: bi, gain });
	};
	const handlePeqWheel = (e) => {
		e.preventDefault();
		const nextQ = Math.round(Math.max(0.9, Math.min(13.0, band.q + (e.deltaY < 0 ? 0.2 : -0.2))) * 10) / 10;
		onControl({ control: "peq_q", ch: strip.id, band: activeBand, q: nextQ });
	};
	const updateCompFromPtr = (e) => {
		const cv = compCanvasRef.current;
		if (!cv) return;
		const rect = cv.getBoundingClientRect();
		const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
		const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
		if (dynTab === "gate") {
			const threshold = Math.round(-72 + nx * 90);
			const depth = Math.round((1 - ny) * 60);
			onControl({ control: "gate_thresh", ch: strip.id, threshold });
			onControl({ control: "gate_depth", ch: strip.id, depth });
		} else {
			const threshold = Math.round(-46 + nx * 64);
			const ratio = Math.round((1 + (1 - ny) * 19) * 2) / 2;
			onControl({ control: "comp_thresh", ch: strip.id, threshold });
			onControl({ control: "comp_ratio", ch: strip.id, ratio });
		}
	};
	const grLit = Math.min(8, Math.round(liveGrDb / 14 * 8));
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-1 lg:grid-cols-12 gap-3 mb-3",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "lg:col-span-3 bg-[#13171F] border border-[#262D3D] rounded-lg p-3 flex flex-col justify-between gap-2.5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-1.5 border-b border-[#222938] pb-2",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center justify-between gap-1",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "text-xs font-semibold text-[#E8EDF5] font-mono tabular-nums truncate",
										children: [
											"CH ",
											String(strip.id + 1).padStart(2, "0"),
											strip.name.trim() ? ` · ${strip.name.trim()}` : ""
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: `px-1.5 py-0.5 text-[9.5px] font-mono rounded border shrink-0 ${isDsnake ? "bg-[#1A1530] border-[#8B5CF6]/70 text-[#DDD6FE]" : "bg-[#181D27] border-[#2C3447] text-[#9AA8BE]"}`,
										children: isDsnake ? `dSNAKE #${(strip.dsnakeSocket ?? strip.id) + 1}` : "Local"
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center gap-1 shrink-0",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "phantom",
											ch: strip.id,
											value: !strip.phantom,
											source: isDsnake ? "dsnake" : "local",
											socket: strip.dsnakeSocket ?? strip.id
										}),
										className: `px-2 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.phantom ? "bg-[#E53935] border-[#FF7976] text-white" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0] hover:text-white"}`,
										children: "+48V"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "polarity",
											ch: strip.id,
											value: !strip.polarity
										}),
										"aria-label": "Toggle Polarity",
										className: `px-2 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.polarity ? "bg-[#F59E0B] border-[#FCD34D] text-[#0C0E12]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0] hover:text-white"}`,
										children: "Ø"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "lr_assign",
											ch: strip.id,
											value: !lrAssigned
										}),
										"aria-label": "Toggle Main LR Assign",
										className: `px-2 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${lrAssigned ? "bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0] hover:text-white"}`,
										children: lrAssigned ? "+LR" : "No LR"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "pafl",
											ch: strip.id,
											value: !strip.pafl
										}),
										className: `px-2 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.pafl ? "bg-[#F59E0B] border-[#FCD34D] text-[#0C0E12]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0] hover:text-white"}`,
										children: "PAFL"
									}),
									isDsnake && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "pad",
											ch: strip.id,
											value: !strip.pad,
											source: "dsnake",
											socket: strip.dsnakeSocket ?? strip.id
										}),
										className: `px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.pad ? "bg-[#8B5CF6] border-[#C4B5FD] text-white" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0] hover:text-white"}`,
										children: "PAD"
									})
								]
							}),
							ctx && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-2 gap-1.5 pt-1 text-[10px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "space-y-0.5 min-w-0",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0] block", children: "Source" }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												"data-testid": `superstrip-source-select-${strip.id}`,
												"aria-label": `CH ${strip.id + 1} Audio Source`,
												value: assignedSourceId,
												onChange: (e) => handleStripSourceChange(e.target.value),
												className: "w-full bg-[#0B0E14] border border-[#242C3D] rounded px-1 py-0.5 text-[10px] text-[#E8EDF5] truncate",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "", children: "Default" }),
													userLibraryItems.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("optgroup", {
														label: "User Library",
														children: userLibraryItems.map((it) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: it.id, children: it.name }, it.id))
													}),
													factoryLibraryItems.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("optgroup", {
														label: "Factory",
														children: factoryLibraryItems.map((it) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: it.id, children: it.name }, it.id))
													})
												]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "space-y-0.5 min-w-0",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0] block", children: "Mic" }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												"data-testid": `superstrip-mic-select-${strip.id}`,
												"aria-label": `CH ${strip.id + 1} Mic Model`,
												value: assignedMicId,
												onChange: (e) => handleStripMicChange(e.target.value),
												disabled: micOptions.length === 0,
												className: "w-full bg-[#0B0E14] border border-[#242C3D] rounded px-1 py-0.5 text-[10px] text-[#E8EDF5] truncate disabled:opacity-50",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "", children: "Default" }),
													micOptions.map((m) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: m.id, children: m.name }, m.id))
												]
											})
										]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-2",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-[62px_1fr_56px] items-center gap-2 text-[11px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("label", {
										htmlFor: "super-pre-gain",
										className: "text-[#8E9BB0]",
										children: "Preamp"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										id: "super-pre-gain",
										type: "range",
										min: isDsnake ? 5 : -5,
										max: 60,
										step: 1,
										value: Math.max(isDsnake ? 5 : -5, strip.gain),
										onChange: (e) => onControl({
											control: "preamp_gain",
											ch: strip.id,
											gainDb: Number(e.target.value),
											source: isDsnake ? "dsnake" : "local",
											socket: strip.dsnakeSocket ?? strip.id
										}),
										className: "console-slider accent-crimson"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "text-right tabular-nums text-[#E8EDF5]",
										children: [strip.gain >= 0 ? `+${strip.gain}` : strip.gain, " dB"]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-[62px_1fr_56px] items-center gap-2 text-[11px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "hpf_in",
											ch: strip.id,
											value: !strip.hpf
										}),
										className: `px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.hpf ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#E8EDF5]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
										children: strip.hpf ? "HPF In" : "HPF Out"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "HPF Frequency",
										type: "range",
										min: 0,
										max: 1e3,
										step: 1,
										value: logValToSlider(strip.hpfHz, 20, 2e3),
										onChange: (e) => onControl({
											control: "hpf_freq",
											ch: strip.id,
											hz: Math.round(sliderToLogVal(Number(e.target.value), 20, 2e3, 0))
										}),
										className: "console-slider"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-right tabular-nums text-[#E8EDF5]",
										children: formatHz(strip.hpfHz)
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-[62px_1fr_56px] items-center gap-2 text-[11px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => onControl({
											control: "pan",
											ch: strip.id,
											pan: 0
										}),
										title: "Reset Pan to Center",
										className: "text-left text-[#8E9BB0] hover:text-white transition-colors",
										children: "Pan ↺"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"aria-label": "Channel Pan",
										type: "range",
										min: -100,
										max: 100,
										step: 2,
										value: strip.pan,
										onChange: (e) => onControl({
											control: "pan",
											ch: strip.id,
											pan: Number(e.target.value)
										}),
										className: "console-slider"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-right tabular-nums text-[#E8EDF5]",
										children: formatPan(strip.pan)
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-[62px_1fr_56px] items-center gap-2 text-[11px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										"data-testid": `superstrip-delay-toggle-${strip.id}`,
										onClick: () => onControl({
											control: "delay_in",
											ch: strip.id,
											enabled: !delayEnabled
										}),
										className: `px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${delayEnabled ? "bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
										children: delayEnabled ? "Dly In" : "Delay"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										"data-testid": `superstrip-delay-ms-${strip.id}`,
										"aria-label": "Channel Delay ms",
										type: "range",
										min: 0,
										max: 85,
										step: 0.5,
										value: Math.max(0, Math.min(85, delayMs)),
										onChange: (e) => onControl({
											control: "delay_time",
											ch: strip.id,
											delayMs: Number(e.target.value)
										}),
										className: "console-slider accent-amber"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "text-right tabular-nums text-[#E8EDF5]",
										children: [Math.max(0, Math.min(85, delayMs)).toFixed(1), " ms"]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#0D1017] border border-[#222938] rounded p-2 space-y-1.5",
						"data-testid": `superstrip-sends-${strip.id}`,
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center justify-between text-[10px] font-mono text-[#8E9BB0]",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "flex items-center gap-1.5",
										children: [
											showAllSends ? "All Bus Sends" : "Quick Bus Sends",
											strip.mute ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "px-1 py-px rounded bg-[#E53935]/20 border border-[#E53935]/60 text-[#FCA5A5] text-[9px]",
												title: "Qu-24: Channel Mute silences LR, PRE-fader sends, and POST-fader sends",
												children: "CH MUTED"
											}) : null
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										"data-testid": `send-expand-all-${strip.id}`,
										onClick: () => setShowAllSends((v) => !v),
										className: "px-1.5 py-0.5 text-[9px] font-mono rounded border border-[#2C3447] bg-[#181D27] text-[#9AA8BE] hover:text-white transition-colors",
										children: showAllSends ? "Quick 3" : `All ${(typeof SEND_BUS_KEYS !== "undefined" && Array.isArray(SEND_BUS_KEYS) ? SEND_BUS_KEYS.length : 15)}`
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: showAllSends ? "space-y-1.5 max-h-48 overflow-y-auto pr-0.5" : "space-y-1.5",
								children: (showAllSends
									? ((typeof SEND_BUS_KEYS !== "undefined" && Array.isArray(SEND_BUS_KEYS))
										? SEND_BUS_KEYS
										: ["M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10", "FX1", "FX2", "FX3", "FX4", "GRP1", "GRP2", "MTX1", "MTX2"])
									: ["M1", "M2", "FX1"]
								).map((bKey) => {
									const isAssigned = (strip.mixAssigns && typeof strip.mixAssigns[bKey] === "boolean")
										? strip.mixAssigns[bKey]
										: /^M\d|^FX/.test(bKey);
									const isPre = (strip.mixPrePost && typeof strip.mixPrePost[bKey] === "boolean")
										? strip.mixPrePost[bKey]
										: /^M\d/.test(bKey);
									const busActive = !(typeof SF !== "undefined" && SF.patch && typeof SF.patch.isOutputActive === "function") || Boolean(SF.patch.isOutputActive(bKey));
									const busDef = (typeof MIX_BUS_DEFS !== "undefined" && Array.isArray(MIX_BUS_DEFS)) ? MIX_BUS_DEFS.find((b) => b.key === bKey) : null;
									const busLabel = busDef ? busDef.label : (bKey === "M1" ? "Mix 1" : bKey === "M2" ? "Mix 2" : bKey === "FX1" ? "FX 1" : bKey);
									const sendDb = strip.sends?.[bKey] ?? -60;
									const postSilenced = !isPre && (strip.fader ?? -60) <= -59;
									const sendTitle = !busActive
										? `${busLabel} inactive in I/O Patch`
										: strip.mute
											? "Channel muted: Qu-24 mutes both PRE and POST sends"
											: !isAssigned
												? `${busLabel} send unassigned`
												: postSilenced
													? "POST-fader: channel fader is at -inf (send silenced)"
													: `${busLabel} ${isPre ? "PRE-fader (independent of channel fader)" : "POST-fader (follows channel fader)"}`;
									return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: `grid grid-cols-[44px_28px_36px_1fr_42px] items-center gap-1 text-[10px] font-mono ${!busActive ? "opacity-40" : !isAssigned ? "opacity-65" : ""}`,
										title: sendTitle,
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-[#9AA8BE] truncate",
												children: busLabel
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": `send-assign-${bKey}-${strip.id}`,
												"aria-pressed": isAssigned,
												title: isAssigned ? `Unassign ${busLabel} send` : `Assign ${busLabel} send`,
												onClick: () => onControl({
													control: "mix_assign",
													ch: strip.id,
													bus: bKey,
													value: !isAssigned
												}),
												className: `px-1 py-0.5 text-[9px] font-mono font-semibold rounded border transition-colors ${isAssigned ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#7DD3FC]" : "bg-[#181D27] border-[#2C3447] text-[#64748B]"}`,
												children: isAssigned ? "ON" : "OFF"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": `send-prepost-${bKey}-${strip.id}`,
												"aria-pressed": isPre,
												title: isPre ? `${busLabel}: PRE-fader (click for POST)` : `${busLabel}: POST-fader (click for PRE)`,
												onClick: () => onControl({
													control: "mix_pre_post",
													ch: strip.id,
													bus: bKey,
													pre: !isPre
												}),
												className: `px-1 py-0.5 text-[9px] font-mono font-semibold rounded border transition-colors ${isPre ? "bg-[#10B981]/20 border-[#10B981] text-[#6EE7B7]" : "bg-[#F59E0B]/20 border-[#F59E0B] text-[#FCD34D]"}`,
												children: isPre ? "PRE" : "POST"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"data-testid": `send-level-${bKey}-${strip.id}`,
												"aria-label": `${bKey} Send`,
												type: "range",
												min: -60,
												max: 10,
												step: .5,
												value: sendDb,
												onChange: (e) => onControl({
													control: "send",
													ch: strip.id,
													bus: bKey,
													db: Number(e.target.value)
												}),
												className: `console-slider ${isPre ? "" : "accent-amber"}`
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: `text-right tabular-nums text-[10px] ${postSilenced ? "text-[#64748B]" : "text-[#D5DEE9]"}`,
												children: formatDb(sendDb)
											})
										]
									}, bKey);
								})
							})
						]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "lg:col-span-5 bg-[#13171F] border border-[#262D3D] rounded-lg p-3 flex flex-col justify-between gap-2",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between border-b border-[#222938] pb-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "text-xs font-semibold text-[#E8EDF5]",
							children: "4-Band Parametric EQ (20 Hz–20 kHz)"
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-1.5",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => onControl({
									control: "peq_in",
									ch: strip.id,
									enabled: !strip.peqEnabled
								}),
								className: `px-2.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.peqEnabled ? "bg-[#22A7F0] border-[#7DD3FC] text-[#08131D]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
								children: strip.peqEnabled ? "PEQ In" : "Bypass"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => {
									for (let bi = 0; bi < 4; bi++) onControl({
										control: "peq_gain",
										ch: strip.id,
										band: bi,
										gain: 0
									});
								},
								className: "px-2 py-0.5 text-[10px] font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#B8C4D8] hover:text-white",
								children: "Flat 0 dB"
							})]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "h-[140px] bg-[#090B0F] border border-[#222938] rounded overflow-hidden touch-none",
						children: /* @__PURE__ */ import_jsx_runtime.jsx("canvas", {
							ref: peqCanvasRef,
							"data-testid": "peq-canvas",
							className: "w-full h-full block cursor-crosshair",
							onPointerDown: handlePeqPointerDown,
							onPointerMove: handlePeqPointerMove,
							onPointerUp: () => { dragBandRef.current = -1; },
							onPointerCancel: () => { dragBandRef.current = -1; },
							onWheel: handlePeqWheel
						})
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "grid grid-cols-4 gap-1.5",
						children: PEQ_BAND_NAMES.map((name, idx) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => setActiveBand(idx),
							className: `py-1 px-2 text-[10px] font-mono font-semibold rounded border transition-colors ${activeBand === idx ? "bg-[#1D2433] border-[#22A7F0] text-white" : "bg-[#0F131B] border-[#232A38] text-[#8E9BB0] hover:text-white"}`,
							children: [idx + 1, " · ", name]
						}, name))
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2.5 items-center pt-0.5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex justify-between text-[10px] font-mono",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Freq" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#E8EDF5] tabular-nums", children: formatHz(band.freq) })]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									"aria-label": "PEQ Band Frequency",
									type: "range",
									min: 0,
									max: 1e3,
									step: 1,
									value: freqToSlider(band.freq, activeBand),
									onChange: (e) => onControl({
										control: "peq_freq",
										ch: strip.id,
										band: activeBand,
										freq: sliderToFreq(Number(e.target.value), activeBand)
									}),
									className: "console-slider"
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex justify-between text-[10px] font-mono",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Gain" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#E8EDF5] tabular-nums", children: formatDb(band.gain) })]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									"aria-label": "PEQ Band Gain",
									type: "range",
									min: -15,
									max: 15,
									step: .5,
									value: band.gain,
									onChange: (e) => onControl({
										control: "peq_gain",
										ch: strip.id,
										band: activeBand,
										gain: Number(e.target.value)
									}),
									className: "console-slider accent-crimson"
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex justify-between text-[10px] font-mono",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Width (Q)" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#E8EDF5] tabular-nums", children: band.q.toFixed(1) })]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									"aria-label": "PEQ Band Width Q",
									type: "range",
									min: 0.9,
									max: 13.0,
									step: .1,
									value: Math.max(0.9, Math.min(13.0, band.q)),
									onChange: (e) => onControl({
										control: "peq_q",
										ch: strip.id,
										band: activeBand,
										q: Number(e.target.value)
									}),
									className: "console-slider accent-amber"
								})]
							}),
							activeBand === 0 || activeBand === 3 ? /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => {
									const nextType = activeBand === 0 ? (band.type === "lowshelf" ? "peaking" : "lowshelf") : (band.type === "highshelf" ? "peaking" : "highshelf");
									onControl({
										control: "peq_type",
										ch: strip.id,
										band: activeBand,
										filterType: nextType
									});
								},
								className: "px-2.5 py-1.5 text-[10px] font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
								children: activeBand === 0 ? (band.type === "lowshelf" ? "Lo-Shelf" : "Bell") : (band.type === "highshelf" ? "Hi-Shelf" : "Bell")
							}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "px-2.5 py-1.5 text-[10px] font-mono rounded border bg-[#0E1219] border-[#202736] text-[#8E9BB0] select-none",
								title: "LM and HM bands are fixed Bell filters in Qu V1.9+",
								children: "Bell"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "lg:col-span-4 bg-[#13171F] border border-[#262D3D] rounded-lg p-3 flex flex-col justify-between gap-2",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between border-b border-[#222938] pb-2 gap-2",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "flex items-center bg-[#0B0E14] p-0.5 rounded border border-[#222938] text-[10px] font-mono",
								children: [["gate", "Gate"], ["comp", "Comp"]].map(([id, label]) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: () => setDynTab(id),
									className: `px-2.5 py-0.5 rounded font-semibold transition-colors ${dynTab === id ? (id === "gate" ? "bg-[#10B981] text-[#05140E]" : "bg-[#F59E0B] text-[#0C0E12]") : "text-[#8E9BB0] hover:text-white"}`,
									children: label
								}, id))
							}),
							dynTab === "gate" ? /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => onControl({
									control: "gate_in",
									ch: strip.id,
									enabled: !gateEnabled
								}),
								className: `px-2.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${gateEnabled ? "bg-[#10B981] border-[#34D399] text-[#05140E]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
								children: gateEnabled ? "Gate In" : "Bypass"
							}) : /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => onControl({
									control: "comp_in",
									ch: strip.id,
									enabled: !strip.compEnabled
								}),
								className: `px-2.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors ${strip.compEnabled ? "bg-[#F59E0B] border-[#FCD34D] text-[#0C0E12]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
								children: strip.compEnabled ? "Comp In" : "Bypass"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between gap-2 bg-[#090B0F] border border-[#222938] rounded px-2.5 py-1.5 font-mono text-[10px]",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: dynTab === "gate" ? "text-[#10B981] font-semibold" : "text-[#F59E0B] font-semibold",
								children: dynTab === "gate" ? "GATE" : "GR"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "flex flex-row-reverse gap-1 flex-1 justify-start",
								children: Array.from({ length: 8 }, (_, seg) => /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: `w-2.5 h-2 rounded-[2px] ${dynTab === "gate" ? (gateEnabled && liveInputDb < gateThresh && seg < 4 ? "bg-[#10B981]" : "bg-[#1C2230]") : (seg < grLit ? (seg >= 5 ? "bg-[#E53935]" : "bg-[#F59E0B]") : "bg-[#1C2230]")}` }, seg))
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "tabular-nums text-[#E8EDF5] min-w-[46px] text-right",
								children: dynTab === "gate" ? (gateEnabled && liveInputDb < gateThresh ? `-${gateDepth} dB` : "OPEN") : (liveGrDb > .15 ? `-${liveGrDb.toFixed(1)} dB` : "0.0 dB")
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-[112px_1fr] gap-2.5 items-stretch",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "h-[132px] bg-[#090B0F] border border-[#222938] rounded overflow-hidden touch-none",
								children: /* @__PURE__ */ import_jsx_runtime.jsx("canvas", {
									ref: compCanvasRef,
									"data-testid": "comp-canvas",
									className: "w-full h-full block cursor-pointer",
									onPointerDown: (e) => {
										compDragRef.current = true;
										e.currentTarget.setPointerCapture(e.pointerId);
										updateCompFromPtr(e);
									},
									onPointerMove: (e) => {
										if (compDragRef.current) updateCompFromPtr(e);
									},
									onPointerUp: () => { compDragRef.current = false; },
									onPointerCancel: () => { compDragRef.current = false; }
								})
							}),
							dynTab === "gate" ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-col justify-between gap-1 text-[10.5px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Thr" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Gate Threshold",
												type: "range",
												min: -72,
												max: 18,
												step: 1,
												value: gateThresh,
												onChange: (e) => onControl({ control: "gate_thresh", ch: strip.id, threshold: Number(e.target.value) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [gateThresh > 0 ? `+${gateThresh}` : gateThresh, "dB"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Depth" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Gate Depth",
												type: "range",
												min: 0,
												max: 60,
												step: 1,
												value: gateDepth,
												onChange: (e) => onControl({ control: "gate_depth", ch: strip.id, depth: Number(e.target.value) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [gateDepth, "dB"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Atk" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Gate Attack",
												type: "range",
												min: 0,
												max: 1e3,
												step: 1,
												value: logValToSlider(gateAttackMs, 0.05, 300),
												onChange: (e) => onControl({ control: "gate_attack", ch: strip.id, attackMs: sliderToLogVal(Number(e.target.value), 0.05, 300, 2) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [gateAttackMs < 10 ? gateAttackMs.toFixed(1) : Math.round(gateAttackMs), "ms"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Hold" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Gate Hold",
												type: "range",
												min: 0,
												max: 1e3,
												step: 1,
												value: logValToSlider(gateHoldMs, 10, 5e3),
												onChange: (e) => onControl({ control: "gate_hold", ch: strip.id, holdMs: Math.round(sliderToLogVal(Number(e.target.value), 10, 5e3, 0)) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [Math.round(gateHoldMs), "ms"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Rel" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Gate Release",
												type: "range",
												min: 0,
												max: 1e3,
												step: 1,
												value: logValToSlider(gateReleaseMs, 10, 1e3),
												onChange: (e) => onControl({ control: "gate_release", ch: strip.id, releaseMs: Math.round(sliderToLogVal(Number(e.target.value), 10, 1e3, 0)) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [Math.round(gateReleaseMs), "ms"] })
										]
									})
								]
							}) : /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-col justify-between gap-1 text-[10.5px] font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("select", {
												"aria-label": "Compressor Type",
												value: compType,
												onChange: (e) => onControl({ control: "comp_type", ch: strip.id, compType: Number(e.target.value) }),
												className: "flex-1 min-w-0 bg-[#0D1017] border border-[#2B3345] rounded px-1.5 py-0.5 text-[10px] text-[#E8EDF5]",
												children: COMP_TYPE_NAMES.map((lbl, idx) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: idx, children: lbl }, idx))
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => onControl({ control: "comp_knee", ch: strip.id, knee: compKnee ? 0 : 1 }),
												className: `px-1.5 py-0.5 text-[9.5px] rounded border font-semibold shrink-0 ${compKnee ? "bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]" : "bg-[#181D27] border-[#2C3447] text-[#9AA8BE]"}`,
												children: compKnee ? "Soft" : "Hard"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Thr" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Compressor Threshold",
												type: "range",
												min: -46,
												max: 18,
												step: 1,
												value: strip.compThresh,
												onChange: (e) => onControl({ control: "comp_thresh", ch: strip.id, threshold: Number(e.target.value) }),
												className: "console-slider accent-crimson"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [strip.compThresh > 0 ? `+${strip.compThresh}` : strip.compThresh, "dB"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Ratio" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Compressor Ratio",
												type: "range",
												min: 1,
												max: 20,
												step: .5,
												value: strip.compRatio,
												onChange: (e) => onControl({ control: "comp_ratio", ch: strip.id, ratio: Number(e.target.value) }),
												className: "console-slider accent-amber"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [strip.compRatio.toFixed(1), ":1"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Atk" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Compressor Attack",
												type: "range",
												min: 0,
												max: 1e3,
												step: 1,
												value: logValToSlider(strip.compAttackMs, 0.3, 300),
												onChange: (e) => onControl({ control: "comp_attack", ch: strip.id, attackMs: sliderToLogVal(Number(e.target.value), 0.3, 300, 1) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [strip.compAttackMs < 10 ? strip.compAttackMs.toFixed(1) : Math.round(strip.compAttackMs), "ms"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Rel" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Compressor Release",
												type: "range",
												min: 0,
												max: 1e3,
												step: 1,
												value: logValToSlider(strip.compReleaseMs, 100, 2e3),
												onChange: (e) => onControl({ control: "comp_release", ch: strip.id, releaseMs: Math.round(sliderToLogVal(Number(e.target.value), 100, 2e3, 0)) }),
												className: "console-slider"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: [Math.round(strip.compReleaseMs), "ms"] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-[38px_1fr_48px] items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Gain" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												"aria-label": "Compressor Makeup Gain",
												type: "range",
												min: 0,
												max: 18,
												step: .5,
												value: strip.compMakeupDb,
												onChange: (e) => onControl({ control: "comp_makeup", ch: strip.id, makeupDb: Number(e.target.value) }),
												className: "console-slider accent-amber"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-right tabular-nums text-[#E8EDF5]", children: ["+", strip.compMakeupDb.toFixed(1), "dB"] })
										]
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
