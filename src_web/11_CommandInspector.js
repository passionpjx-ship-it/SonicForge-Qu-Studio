// src/components/CommandInspector.tsx
var CommandInspector = ({ events, lastBoardRx, autoFollowBoard, echoBlockedCount, coalescedCount, feCount, paused, onToggleAutoFollow, onTogglePause, onClear, onSimulateBoardTouch }) => {
	const [filter, setFilter] = import_react.useState("ALL");
	const filtered = events.filter((ev) => {
		if (filter === "ALL") return true;
		if (filter === "RX") return ev.dir === "RX";
		return ev.category === filter;
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
		className: "bg-[#13171F] border border-[#262D3D] rounded-lg p-3 space-y-2.5",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-2",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-3 text-xs font-mono",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "font-semibold text-[#E8EDF5]",
						children: "Qu-Net MIDI / NRPN Inspector"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "text-[#8E9BB0] tabular-nums",
						children: [
							"0xFE Keepalive: ",
							feCount,
							" · Echo-Guard: ",
							echoBlockedCount,
							" blocked · Coalesced: ",
							coalescedCount
						]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-1.5",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: onToggleAutoFollow,
							className: `px-2.5 py-1 text-[11px] font-mono rounded border transition-colors ${autoFollowBoard ? "bg-[#22A7F0]/20 border-[#22A7F0] text-[#E8EDF5]" : "bg-[#181D27] border-[#2C3447] text-[#8E9BB0]"}`,
							children: ["Auto-Follow: ", autoFollowBoard ? "On" : "Off"]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onSimulateBoardTouch,
							className: "px-2.5 py-1 text-[11px] font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#22A7F0]",
							children: "Simulate Board Move"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onTogglePause,
							className: "px-2.5 py-1 text-[11px] font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#B8C4D8] hover:text-white",
							children: paused ? "Resume" : "Pause"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onClear,
							className: "px-2.5 py-1 text-[11px] font-mono rounded border bg-[#181D27] border-[#2C3447] text-[#B8C4D8] hover:text-white",
							children: "Clear"
						})
					]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-2 bg-[#0D1017] border border-[#262E3F] rounded px-3 py-2 font-mono text-xs",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-2.5 min-w-0",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-[10px] font-semibold text-[#10B981] shrink-0",
						children: "LAST BOARD RX"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-[#E8EDF5] truncate",
						"data-testid": "last-board-rx",
						children: lastBoardRx ? lastBoardRx.summary : "Move a fader or knob on the Virtual Qu-24 (or physical desk) to inspect live decoded NRPN bytes"
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-2 shrink-0 text-[11px] text-[#8E9BB0] tabular-nums",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("code", {
						className: "bg-[#080A0E] border border-[#222938] rounded px-1.5 py-0.5 text-[#BAE6FD]",
						children: lastBoardRx?.hex || "-- -- --"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: lastBoardRx?.time || "--:--:--" })]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-2",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "flex flex-wrap items-center gap-1 bg-[#0C0E12] p-1 rounded border border-[#222938]",
					children: [
						["ALL", "All"],
						["RX", "Board RX"],
						["FADERS", "Faders & Sends"],
						["EQ_COMP", "EQ / Comp / Pre"],
						["MUTES_PAFL", "Mutes / PAFL"]
					].map(([key, label]) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => setFilter(key),
						className: `px-2.5 py-1 text-[11px] font-mono rounded transition-colors ${filter === key ? "bg-[#22A7F0] text-[#08131D] font-semibold" : "text-[#8E9BB0] hover:text-white"}`,
						children: label
					}, key))
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
					className: "text-[11px] font-mono text-[#8E9BB0] tabular-nums",
					children: [
						filtered.length,
						" / ",
						events.length,
						" frames"
					]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "h-[156px] overflow-y-auto bg-[#090B0F] border border-[#222938] rounded p-2 space-y-1 font-mono text-[11px]",
				children: filtered.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "h-full flex items-center justify-center text-[#6B7890]",
					children: "No matching MIDI/NRPN frames recorded yet."
				}) : filtered.slice(-80).reverse().map((ev) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded bg-[#12161F] border border-[#1E2534]",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2 min-w-0",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "text-[#6B7890] tabular-nums shrink-0",
								children: ev.time
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: `font-semibold shrink-0 ${ev.dir === "RX" ? "text-[#10B981]" : ev.dir === "TX" ? "text-[#22A7F0]" : "text-[#F59E0B]"}`,
								children: ev.dir === "RX" ? "BOARD -> APP" : ev.dir === "TX" ? "APP -> BOARD" : "SYNC"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "text-[#E8EDF5] truncate",
								children: ev.summary
							})
						]
					}), ev.hex && /* @__PURE__ */ import_jsx_runtime.jsx("code", {
						className: "text-[10px] text-[#9AA8BE] bg-[#080A0E] border border-[#202736] rounded px-1.5 py-0.5 tabular-nums shrink-0",
						children: ev.hex
					})]
				}, ev.id))
			})
		]
	});
};
