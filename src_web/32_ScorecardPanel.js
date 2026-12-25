// src_web/32_ScorecardPanel.js — SonicForge Qu Studio v2.2 Scorecard & Telemetry UI
// Registers header widget `telemetry-rec` (order 10) and tab `scorecard` (order 60).
var SF = globalThis.SF = globalThis.SF || {};

(function initScorecardPanel(ns) {
	var CSS_TEXT = [
		"@keyframes sfRecPulse{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(229,57,53,0.65)}50%{opacity:.55;box-shadow:0 0 0 5px rgba(229,57,53,0)}}",
		".sf-rec-dot{width:8px;height:8px;border-radius:999px;display:inline-block;background:#64748B;flex-shrink:0}",
		".sf-rec-dot.is-rec{background:#E53935;animation:sfRecPulse 1.2s ease-in-out infinite}",
		".sf-hdr-pill-group{display:inline-flex;align-items:center;gap:6px}",
		".sf-hdr-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:6px;border:1px solid #2A3447;background:#141923;color:#E8EDF5;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap;cursor:pointer;transition:border-color .15s,background .15s}",
		".sf-hdr-pill:hover{border-color:#22A7F0;background:#192232}",
		".sf-hdr-pill.is-rec{border-color:#E53935;background:#2A1417;color:#FECACA}",
		".sf-sc-card{background:#13171F;border:1px solid #242C3D;border-radius:10px;padding:14px}",
		".sf-sc-inset{background:#090B0F;border:1px solid #222938;border-radius:8px;padding:10px}",
		".sf-sc-input,.sf-sc-select{background:#090B0F;border:1px solid #2A3447;border-radius:6px;color:#E8EDF5;padding:6px 9px;font-size:12px;outline:none}",
		".sf-sc-input:focus,.sf-sc-select:focus{border-color:#22A7F0}",
		".sf-sc-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:6px;border:1px solid #2A3447;background:#1A2231;color:#E8EDF5;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s,opacity .15s}",
		".sf-sc-btn:hover:not(:disabled){border-color:#22A7F0;background:#212C40}",
		".sf-sc-btn:disabled{opacity:.45;cursor:not-allowed}",
		".sf-sc-btn-rec{background:#2E1418;border-color:#E53935;color:#FECACA}",
		".sf-sc-btn-rec:hover:not(:disabled){background:#3F1A20;border-color:#F87171}",
		".sf-sc-btn-stop{background:#1F2937;border-color:#F59E0B;color:#FDE68A}",
		".sf-sc-btn-primary{background:#153048;border-color:#22A7F0;color:#BAE6FD}",
		".sf-sc-btn-ok{background:#102B22;border-color:#10B981;color:#A7F3D0}",
		".sf-sc-bar-track{height:7px;border-radius:999px;background:#1B2230;overflow:hidden}",
		".sf-sc-bar-fill{height:100%;border-radius:999px;transition:width .2s ease}",
		".sf-sc-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}",
		".sf-sev-crit{background:rgba(229,57,53,.2);color:#FCA5A5;border:1px solid rgba(229,57,53,.45)}",
		".sf-sev-warn{background:rgba(245,158,11,.18);color:#FCD34D;border:1px solid rgba(245,158,11,.4)}",
		".sf-sev-info{background:rgba(34,167,240,.16);color:#7DD3FC;border:1px solid rgba(34,167,240,.35)}",
		".sf-sc-cat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}",
		".sf-sc-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px}",
		".sf-sc-review-grid{display:grid;grid-template-columns:300px minmax(0,1fr);gap:12px}",
		"@media (max-width:960px){.sf-sc-review-grid{grid-template-columns:1fr}}",
		".sf-sc-run-item{width:100%;text-align:left;background:#0D1118;border:1px solid #222938;border-radius:7px;padding:8px 10px;transition:border-color .15s,background .15s;cursor:pointer}",
		".sf-sc-run-item:hover{border-color:#3B82F6;background:#131A26}",
		".sf-sc-run-item.is-selected{border-color:#22A7F0;background:#142133}",
		".sf-sc-table{width:100%;border-collapse:collapse;font-size:12px}",
		".sf-sc-table th,.sf-sc-table td{padding:7px 9px;border-bottom:1px solid #1E2534;text-align:left}",
		".sf-sc-table th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#8E9BB0}",
		".sf-sc-scroll{max-height:310px;overflow-y:auto}"
	].join("\n");

	if (typeof ns.injectCss === "function") {
		ns.injectCss("scorecard", CSS_TEXT);
	}

	var GENRE_OPTIONS = ["Pop / Hip-Hop", "Rock / Full Band", "Acoustic / Vocal"];
	var DEFAULT_CAT_ORDER = [
		"gainStaging", "clipping", "feedback", "eqHygiene",
		"dynamics", "balance", "timing", "reactions", "ears"
	];
	var DEFAULT_CAT_LABELS = {
		gainStaging: "Gain Staging",
		clipping: "Clipping Control",
		feedback: "Feedback / GBF",
		eqHygiene: "EQ Hygiene",
		dynamics: "Dynamics",
		balance: "Mix Balance",
		timing: "Delay / Timing",
		reactions: "Reaction Time",
		ears: "Ears / Coaching"
	};

	function ensureLiveGrader() {
		if (!ns.liveGrader && ns.score && typeof ns.score.createLiveGrader === "function") {
			ns.liveGrader = ns.score.createLiveGrader({ genreTarget: "Pop / Hip-Hop" });
		}
		return ns.liveGrader || null;
	}

	function formatElapsed(ms) {
		var totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
		var mins = Math.floor(totalSec / 60);
		var secs = totalSec % 60;
		return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
	}

	function scoreColor(val) {
		if (typeof val !== "number" || !Number.isFinite(val)) return "#64748B";
		if (val >= 85) return "#10B981";
		if (val >= 70) return "#22A7F0";
		if (val >= 50) return "#F59E0B";
		return "#E53935";
	}

	function severityClass(sev) {
		var s = String(sev || "info").toLowerCase();
		if (s === "critical" || s === "high" || s === "error") return "sf-sev-crit";
		if (s === "warn" || s === "warning" || s === "medium") return "sf-sev-warn";
		return "sf-sev-info";
	}

	function getRunColMap(run) {
		var cols = (run && run.samples && Array.isArray(run.samples.cols))
			? run.samples.cols
			: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"];
		var map = {};
		for (var i = 0; i < cols.length; i++) map[String(cols[i])] = i;
		return map;
	}

	var LUCIDE_ICONS = {
		Download: typeof Download !== "undefined" ? Download : null,
		Upload: typeof Upload !== "undefined" ? Upload : null,
		RefreshCw: typeof RefreshCw !== "undefined" ? RefreshCw : null,
		RotateCcw: typeof RotateCcw !== "undefined" ? RotateCcw : null
	};

	function renderLucide(iconName, cls) {
		var comp = LUCIDE_ICONS[iconName];
		if (!comp || typeof import_jsx_runtime === "undefined") return null;
		return import_jsx_runtime.jsx(comp, { className: cls || "w-3.5 h-3.5" });
	}

	function renderSfIcon(name, cls) {
		if (typeof ns.icon === "function") return ns.icon(name, cls || "w-3.5 h-3.5");
		return null;
	}

	// ---------------- Header Widget: REC Indicator + Live Score Pill ----------------
	function TelemetryHeaderWidget(props) {
		var ctx = props && props.ctx;
		var initialRec = ns.telemetry && typeof ns.telemetry.getState === "function"
			? ns.telemetry.getState()
			: { recording: false, elapsedMs: 0 };
		var grader = ensureLiveGrader();
		var initialScore = grader ? grader.getScore() : null;

		var recStateHook = import_react.useState({
			recording: Boolean(initialRec.recording),
			elapsedMs: Number(initialRec.elapsedMs || 0)
		});
		var recState = recStateHook[0];
		var setRecState = recStateHook[1];

		var liveScoreHook = import_react.useState(initialScore);
		var liveScore = liveScoreHook[0];
		var setLiveScore = liveScoreHook[1];

		import_react.useEffect(function () {
			ensureLiveGrader();
			var unsubs = [];
			if (ns.bus && typeof ns.bus.on === "function") {
				unsubs.push(ns.bus.on("telemetry_state", function (p) {
					setRecState({
						recording: Boolean(p && p.recording),
						elapsedMs: Number((p && p.elapsedMs) || 0)
					});
				}));
				unsubs.push(ns.bus.on("score_update", function (p) {
					if (p && p.score) setLiveScore(p.score);
				}));
			}
			return function () {
				for (var i = 0; i < unsubs.length; i++) {
					try { unsubs[i](); } catch (e) {}
				}
			};
		}, []);

		import_react.useEffect(function () {
			if (!recState.recording) return;
			var timer = setInterval(function () {
				if (ns.telemetry && typeof ns.telemetry.getState === "function") {
					var st = ns.telemetry.getState();
					setRecState({ recording: Boolean(st.recording), elapsedMs: Number(st.elapsedMs || 0) });
				}
			}, 500);
			return function () { clearInterval(timer); };
		}, [recState.recording]);

		var jumpToScorecard = function () {
			if (ctx && typeof ctx.setActiveTab === "function") {
				ctx.setActiveTab("scorecard");
			}
		};

		var overallVal = liveScore && typeof liveScore.overall === "number" ? Math.round(liveScore.overall) : null;
		var gradeText = liveScore && liveScore.grade ? liveScore.grade : "—";
		var sColor = scoreColor(overallVal);

		return import_jsx_runtime.jsxs("div", {
			className: "sf-hdr-pill-group",
			children: [
				import_jsx_runtime.jsxs("button", {
					type: "button",
					"data-testid": "rec-indicator",
					onClick: jumpToScorecard,
					title: recState.recording ? "Recording telemetry — click to open Scorecard" : "Open Scorecard & Telemetry recorder",
					className: "sf-hdr-pill" + (recState.recording ? " is-rec" : ""),
					children: [
						import_jsx_runtime.jsx("span", { className: "sf-rec-dot" + (recState.recording ? " is-rec" : "") }),
						import_jsx_runtime.jsx("span", {
							children: recState.recording ? ("REC " + formatElapsed(recState.elapsedMs)) : "REC"
						})
					]
				}),
				import_jsx_runtime.jsxs("button", {
					type: "button",
					"data-testid": "live-score",
					onClick: jumpToScorecard,
					title: "Live Mix Scorecard — click to view breakdown",
					className: "sf-hdr-pill",
					style: { borderColor: overallVal !== null ? sColor + "80" : undefined },
					children: [
						import_jsx_runtime.jsx("span", {
							style: { color: sColor, fontWeight: 800 },
							children: gradeText
						}),
						import_jsx_runtime.jsx("span", {
							className: "tabular-nums",
							children: overallVal !== null ? overallVal : "--"
						})
					]
				})
			]
		});
	}

	// ---------------- Multi-Trace Telemetry Canvas Chart ----------------
	function TelemetryCanvasChart(props) {
		var run = props.run;
		var playheadIdx = props.playheadIdx;
		var canvasRef = import_react.useRef(null);
		var wrapRef = import_react.useRef(null);
		var widthHook = import_react.useState(760);
		var chartWidth = widthHook[0];
		var setChartWidth = widthHook[1];

		import_react.useEffect(function () {
			var el = wrapRef.current;
			if (!el) return;
			var updateW = function () {
				var w = Math.floor(el.clientWidth || 760);
				if (w >= 240) setChartWidth(w);
			};
			updateW();
			if (typeof ResizeObserver === "function") {
				var ro = new ResizeObserver(updateW);
				ro.observe(el);
				return function () { ro.disconnect(); };
			}
		}, []);

		import_react.useEffect(function () {
			var canvas = canvasRef.current;
			if (!canvas || typeof canvas.getContext !== "function") return;
			var ctx = canvas.getContext("2d");
			if (!ctx) return;

			var height = 230;
			var dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? Math.min(2, window.devicePixelRatio) : 1;
			canvas.width = Math.max(1, Math.floor(chartWidth * dpr));
			canvas.height = Math.floor(height * dpr);
			canvas.style.width = chartWidth + "px";
			canvas.style.height = height + "px";
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

			// Background
			ctx.fillStyle = "#090B0F";
			ctx.fillRect(0, 0, chartWidth, height);

			var padL = 46, padR = 46, padT = 18, padB = 26;
			var pw = Math.max(10, chartWidth - padL - padR);
			var ph = Math.max(10, height - padT - padB);

			ctx.strokeStyle = "#1B2230";
			ctx.lineWidth = 1;
			ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
			for (var g = 0; g <= 4; g++) {
				var gy = padT + (g / 4) * ph;
				ctx.beginPath();
				ctx.moveTo(padL, gy);
				ctx.lineTo(padL + pw, gy);
				ctx.stroke();

				// Left axis: dBFS (-60..+6)
				var dbLbl = Math.round(6 - (g / 4) * 66);
				ctx.fillStyle = "#6E7C94";
				ctx.textAlign = "right";
				ctx.fillText(dbLbl + "dB", padL - 6, gy + 3);

				// Right axis: SPL (50..120)
				var splLbl = Math.round(120 - (g / 4) * 70);
				ctx.textAlign = "left";
				ctx.fillText(splLbl + "", padL + pw + 6, gy + 3);
			}

			var rows = (run && run.samples && Array.isArray(run.samples.rows)) ? run.samples.rows : [];
			if (rows.length === 0) {
				ctx.fillStyle = "#8E9BB0";
				ctx.textAlign = "center";
				ctx.font = "12px system-ui, -apple-system, sans-serif";
				ctx.fillText("Record a run or select a saved run to inspect time-series telemetry.", padL + pw / 2, padT + ph / 2);
				return;
			}

			var colMap = getRunColMap(run);
			var tIdx = colMap.t !== undefined ? colMap.t : 0;
			var tMin = Number(rows[0][tIdx]) || 0;
			var tMax = Number(rows[rows.length - 1][tIdx]) || tMin + 1000;
			var tSpan = Math.max(100, tMax - tMin);

			var xForT = function (t) {
				return padL + Math.max(0, Math.min(1, (t - tMin) / tSpan)) * pw;
			};

			// Time labels
			ctx.fillStyle = "#6E7C94";
			ctx.textAlign = "center";
			for (var tg = 0; tg <= 4; tg++) {
				var frac = tg / 4;
				var tx = padL + frac * pw;
				var tv = (tMin + frac * tSpan) / 1000;
				ctx.fillText(tv.toFixed(1) + "s", tx, height - 8);
			}

			var traces = [
				{ key: "masterL", color: "#22A7F0", min: -60, max: 6, width: 1.8 },
				{ key: "masterR", color: "#38BDF8", min: -60, max: 6, width: 1.3 },
				{ key: "gbfDb", color: "#F59E0B", min: -12, max: 24, width: 1.6 },
				{ key: "fohSpl", color: "#10B981", min: 50, max: 120, width: 1.5 },
				{ key: "rt60", color: "#A855F7", min: 0, max: 3.5, width: 1.4 }
			];

			for (var ti = 0; ti < traces.length; ti++) {
				var tr = traces[ti];
				var ci = colMap[tr.key];
				if (ci === undefined) continue;
				ctx.strokeStyle = tr.color;
				ctx.lineWidth = tr.width;
				ctx.beginPath();
				var started = false;
				for (var ri = 0; ri < rows.length; ri++) {
					var row = rows[ri];
					var v = row[ci];
					if (typeof v !== "number" || !Number.isFinite(v)) continue;
					var x = rows.length === 1 ? (padL + pw * 0.5) : xForT(Number(row[tIdx]) || 0);
					var norm = Math.max(0, Math.min(1, (v - tr.min) / (tr.max - tr.min)));
					var y = padT + (1 - norm) * ph;
					if (!started) { ctx.moveTo(x, y); started = true; }
					else ctx.lineTo(x, y);
				}
				if (started) ctx.stroke();
			}

			// Overlay Cue Markers (dashed teal vertical lines)
			var events = Array.isArray(run.events) ? run.events : [];
			ctx.save();
			ctx.setLineDash([4, 3]);
			for (var ei = 0; ei < events.length; ei++) {
				var ev = events[ei];
				if (!ev || ev.kind !== "marker") continue;
				var mx = xForT(Number(ev.t) || 0);
				ctx.strokeStyle = "#2DD4BF";
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.moveTo(mx, padT);
				ctx.lineTo(mx, padT + ph);
				ctx.stroke();
			}
			ctx.restore();

			// Overlay Incidents (top marker triangles/dots)
			var incs = (run.score && Array.isArray(run.score.incidents)) ? run.score.incidents : [];
			for (var ii = 0; ii < incs.length; ii++) {
				var inc = incs[ii];
				if (!inc || inc.kind === "feedback_recovery") continue;
				var ix = xForT(Number(inc.t) || 0);
				var sev = String(inc.severity || "warn").toLowerCase();
				ctx.fillStyle = (sev === "critical" || sev === "high") ? "#E53935" : "#F59E0B";
				ctx.beginPath();
				ctx.arc(ix, padT + 6, 3.5, 0, Math.PI * 2);
				ctx.fill();
			}

			// Playhead cursor
			var idx = Math.max(0, Math.min(rows.length - 1, Number(playheadIdx) || 0));
			var pt = Number(rows[idx][tIdx]) || 0;
			var px = rows.length === 1 ? (padL + pw * 0.5) : xForT(pt);
			ctx.strokeStyle = "#F8FAFC";
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.moveTo(px, padT);
			ctx.lineTo(px, padT + ph);
			ctx.stroke();

			ctx.strokeStyle = "#222938";
			ctx.lineWidth = 1;
			ctx.strokeRect(padL, padT, pw, ph);
		}, [run, playheadIdx, chartWidth]);

		return import_jsx_runtime.jsxs("div", {
			ref: wrapRef,
			className: "space-y-2",
			children: [
				import_jsx_runtime.jsx("canvas", {
					ref: canvasRef,
					"data-testid": "telemetry-chart",
					className: "w-full rounded border border-[#222938] block"
				}),
				import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#8E9BB0]",
					children: [
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-3 h-0.5 bg-[#22A7F0]" }), "Master L"] }),
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-3 h-0.5 bg-[#38BDF8]" }), "Master R"] }),
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-3 h-0.5 bg-[#F59E0B]" }), "GBF dB"] }),
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-3 h-0.5 bg-[#10B981]" }), "FOH SPL"] }),
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-3 h-0.5 bg-[#A855F7]" }), "RT60"] }),
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-2 h-2 rounded-full bg-[#E53935]" }), "Incident"] }),
						import_jsx_runtime.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [import_jsx_runtime.jsx("i", { className: "inline-block w-3 h-0 border-t border-dashed border-[#2DD4BF]" }), "Marker"] })
					]
				})
			]
		});
	}

	// ---------------- Main Scorecard & Telemetry Tab Panel ----------------
	function ScorecardPanel(props) {
		var ctx = props && props.ctx;
		var grader = ensureLiveGrader();

		var runNameHook = import_react.useState("");
		var runName = runNameHook[0];
		var setRunName = runNameHook[1];

		var genreHook = import_react.useState((grader && grader.getConfig().genreTarget) || "Pop / Hip-Hop");
		var genreTarget = genreHook[0];
		var setGenreTarget = genreHook[1];

		var markerTextHook = import_react.useState("");
		var markerText = markerTextHook[0];
		var setMarkerText = markerTextHook[1];

		var recHook = import_react.useState(function () {
			return ns.telemetry ? ns.telemetry.getState() : { recording: false, elapsedMs: 0, sampleCount: 0, eventCount: 0, markerCount: 0, incidentCount: 0 };
		});
		var recInfo = recHook[0];
		var setRecInfo = recHook[1];

		var liveScoreHook = import_react.useState(function () {
			return grader ? grader.getScore() : (ns.score ? ns.score.gradeRun({}, { genreTarget: "Pop / Hip-Hop" }) : null);
		});
		var liveScore = liveScoreHook[0];
		var setLiveScore = liveScoreHook[1];

		var runsListHook = import_react.useState([]);
		var runsList = runsListHook[0];
		var setRunsList = runsListHook[1];

		var selectedRunHook = import_react.useState(null);
		var selectedRun = selectedRunHook[0];
		var setSelectedRun = selectedRunHook[1];

		var playheadHook = import_react.useState(0);
		var playheadIdx = playheadHook[0];
		var setPlayheadIdx = playheadHook[1];

		var compareAHook = import_react.useState("");
		var compareAId = compareAHook[0];
		var setCompareAId = compareAHook[1];

		var compareBHook = import_react.useState("");
		var compareBId = compareBHook[0];
		var setCompareBId = compareBHook[1];

		var compareDataHook = import_react.useState({ a: null, b: null });
		var compareData = compareDataHook[0];
		var setCompareData = compareDataHook[1];

		var shareHook = import_react.useState({ url: "", token: "", busy: false });
		var shareState = shareHook[0];
		var setShareState = shareHook[1];

		var noticeHook = import_react.useState(null);
		var notice = noticeHook[0];
		var setNotice = noticeHook[1];

		var fileInputRef = import_react.useRef(null);

		var showNotice = import_react.useCallback(function (text, kind) {
			setNotice({ text: text, kind: kind || "info" });
		}, []);

		var refreshRuns = import_react.useCallback(function () {
			if (!ns.telemetry || typeof ns.telemetry.listRuns !== "function") return;
			ns.telemetry.listRuns().then(function (list) {
				var arr = Array.isArray(list) ? list : [];
				setRunsList(arr);
				setCompareAId(function (prev) { return prev || (arr[0] ? arr[0].id : ""); });
				setCompareBId(function (prev) { return prev || (arr[1] ? arr[1].id : (arr[0] ? arr[0].id : "")); });
			});
		}, []);

		import_react.useEffect(function () {
			ensureLiveGrader();
			refreshRuns();
			var unsubs = [];
			if (ns.bus && typeof ns.bus.on === "function") {
				unsubs.push(ns.bus.on("telemetry_state", function () {
					if (ns.telemetry) setRecInfo(ns.telemetry.getState());
				}));
				unsubs.push(ns.bus.on("score_update", function (p) {
					if (p && p.score) setLiveScore(p.score);
				}));
				unsubs.push(ns.bus.on("telemetry_runs_changed", function () {
					refreshRuns();
				}));
			}
			return function () {
				for (var i = 0; i < unsubs.length; i++) {
					try { unsubs[i](); } catch (e) {}
				}
			};
		}, [refreshRuns]);

		// Keep elapsed & live run chart updated while recording
		import_react.useEffect(function () {
			if (!recInfo.recording) return;
			var timer = setInterval(function () {
				if (ns.telemetry) {
					setRecInfo(ns.telemetry.getState());
				}
			}, 400);
			return function () { clearInterval(timer); };
		}, [recInfo.recording]);

		// Load full runs for comparison when compare dropdown IDs change
		import_react.useEffect(function () {
			if (!ns.telemetry) return;
			var active = true;
			var loadOne = function (id) {
				if (!id) return Promise.resolve(null);
				if (selectedRun && selectedRun.id === id) return Promise.resolve(selectedRun);
				return ns.telemetry.getRun(id);
			};
			Promise.all([loadOne(compareAId), loadOne(compareBId)]).then(function (pair) {
				if (active) setCompareData({ a: pair[0], b: pair[1] });
			});
			return function () { active = false; };
		}, [compareAId, compareBId, selectedRun]);

		var handleSelectRun = function (id) {
			if (!ns.telemetry) return;
			ns.telemetry.getRun(id).then(function (run) {
				if (!run) {
					showNotice("Could not load run " + id, "error");
					return;
				}
				setSelectedRun(run);
				setPlayheadIdx(0);
				setShareState({
					url: run.shareUrl || (run.shareToken ? "/share/" + run.shareToken : ""),
					token: run.shareToken || "",
					busy: false
				});
			});
		};

		var handleStartRec = function () {
			if (!ns.telemetry) return;
			var res = ns.telemetry.start({
				name: runName.trim() || undefined,
				genreTarget: genreTarget,
				snapshot: ctx && ctx.snapshot,
				scene: ctx && ctx.acousticScene
			});
			setSelectedRun(null);
			setShareState({ url: "", token: "", busy: false });
			setRecInfo(ns.telemetry.getState());
			showNotice("Recording started: " + (res.name || res.id), "ok");
		};

		var handleStopRec = function () {
			if (!ns.telemetry) return;
			var finalized = ns.telemetry.stop();
			setRecInfo(ns.telemetry.getState());
			if (finalized) {
				setSelectedRun(finalized);
				setPlayheadIdx(0);
				setShareState({ url: "", token: "", busy: false });
				setCompareAId(finalized.id);
				showNotice("Saved run \"" + finalized.name + "\" (" + (finalized.score ? finalized.score.grade + " " + finalized.score.overall : "scored") + ").", "ok");
				refreshRuns();
			}
		};

		var handleAddMarker = function () {
			if (!ns.telemetry || !recInfo.recording) return;
			var lbl = markerText.trim() || "Cue Marker";
			var m = ns.telemetry.addMarker(lbl);
			if (m) {
				setMarkerText("");
				setRecInfo(ns.telemetry.getState());
				showNotice("Marker added at " + (m.t / 1000).toFixed(1) + "s: " + m.label, "info");
			}
		};

		var handleGenreChange = function (e) {
			var nextGenre = e.target.value;
			setGenreTarget(nextGenre);
			var g = ensureLiveGrader();
			if (g) setLiveScore(g.setConfig({ genreTarget: nextGenre }));
			if (selectedRun && ns.score) {
				var regraded = ns.score.gradeRun(selectedRun, { genreTarget: nextGenre });
				setSelectedRun(Object.assign({}, selectedRun, { genreTarget: nextGenre, score: regraded }));
			}
		};

		var handleDeleteRun = function (id, ev) {
			if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
			if (!ns.telemetry) return;
			ns.telemetry.deleteRun(id).then(function () {
				if (selectedRun && selectedRun.id === id) {
					setSelectedRun(null);
					setShareState({ url: "", token: "", busy: false });
				}
				showNotice("Deleted run " + id, "info");
				refreshRuns();
			});
		};

		var handleDownload = function (fmt) {
			if (!ns.telemetry) return;
			var target = selectedRun || (recInfo.recording ? ns.telemetry.getCurrentRun() : null);
			if (!target) {
				showNotice("Select or record a run before exporting.", "warn");
				return;
			}
			ns.telemetry.downloadRun(target, fmt).then(function (res) {
				if (res && res.ok) {
					showNotice("Exported " + res.filename + (res.offline ? " (offline Blob)" : "") + ".", "ok");
				} else {
					showNotice("Export failed: " + ((res && res.error) || "unknown error"), "error");
				}
			});
		};

		var handleImportFile = function (e) {
			var file = e.target && e.target.files && e.target.files[0];
			if (!file || !ns.telemetry) return;
			var reader = new FileReader();
			reader.onload = function () {
				ns.telemetry.importRun(String(reader.result || "")).then(function (run) {
					setSelectedRun(run);
					setPlayheadIdx(0);
					setShareState({ url: "", token: "", busy: false });
					showNotice("Imported run \"" + run.name + "\".", "ok");
					refreshRuns();
				}).catch(function (err) {
					showNotice("Import failed: " + (err && err.message ? err.message : String(err)), "error");
				});
			};
			reader.onerror = function () {
				showNotice("Could not read selected file.", "error");
			};
			reader.readAsText(file);
			e.target.value = "";
		};

		var handleCreateShare = function () {
			if (!ns.telemetry) return;
			if (!selectedRun || !selectedRun.id) {
				showNotice("Select a saved run to generate a share link.", "warn");
				return;
			}
			setShareState(function (prev) { return Object.assign({}, prev, { busy: true }); });
			ns.telemetry.createShareLink(selectedRun.id).then(function (res) {
				var fullUrl = res.url || "";
				setShareState({ url: fullUrl, token: res.token || "", busy: false });
				setSelectedRun(function (prev) {
					return prev && prev.id === selectedRun.id ? Object.assign({}, prev, { shareToken: res.token, shareUrl: fullUrl }) : prev;
				});
				showNotice("Share link created: " + fullUrl, "ok");
				refreshRuns();
			}).catch(function (err) {
				setShareState(function (prev) { return Object.assign({}, prev, { busy: false }); });
				showNotice("Share failed: " + (err && err.message ? err.message : String(err)), "error");
			});
		};

		var handleRevokeShare = function () {
			if (!ns.telemetry || !selectedRun || !selectedRun.id) return;
			ns.telemetry.revokeShareLink(selectedRun.id).then(function () {
				setShareState({ url: "", token: "", busy: false });
				setSelectedRun(function (prev) {
					return prev && prev.id === selectedRun.id ? Object.assign({}, prev, { shareToken: null, shareUrl: null }) : prev;
				});
				showNotice("Share link revoked.", "info");
				refreshRuns();
			}).catch(function (err) {
				showNotice("Revoke failed: " + (err && err.message ? err.message : String(err)), "error");
			});
		};

		var activeScore = (selectedRun && selectedRun.score) ? selectedRun.score : liveScore;
		var displayedRun = selectedRun || (recInfo.recording && ns.telemetry ? ns.telemetry.getCurrentRun() : null);
		var displaySummary = (displayedRun && displayedRun.summary) ? displayedRun.summary : {};
		var overallNum = activeScore && typeof activeScore.overall === "number" ? Math.round(activeScore.overall) : 0;
		var gradeLbl = (activeScore && activeScore.grade) ? activeScore.grade : "—";
		var cats = (activeScore && activeScore.categories) ? activeScore.categories : {};
		var catOrder = (ns.score && Array.isArray(ns.score.CATEGORY_ORDER)) ? ns.score.CATEGORY_ORDER : DEFAULT_CAT_ORDER;
		var catMeta = (ns.score && ns.score.CATEGORY_META) ? ns.score.CATEGORY_META : {};
		var incidents = (activeScore && Array.isArray(activeScore.incidents)) ? activeScore.incidents : [];
		var tips = (activeScore && Array.isArray(activeScore.tips)) ? activeScore.tips : [];

		// Playhead readout calculations
		var rows = (displayedRun && displayedRun.samples && Array.isArray(displayedRun.samples.rows)) ? displayedRun.samples.rows : [];
		var colMap = getRunColMap(displayedRun);
		var safeIdx = rows.length > 0 ? Math.max(0, Math.min(rows.length - 1, playheadIdx)) : 0;
		var curRow = rows.length > 0 ? rows[safeIdx] : null;
		var tIdx = colMap.t !== undefined ? colMap.t : 0;
		var curT = curRow ? (Number(curRow[tIdx]) || 0) : 0;
		var nearEvents = import_react.useMemo(function () {
			if (!displayedRun || !Array.isArray(displayedRun.events) || rows.length === 0) return [];
			return displayedRun.events.filter(function (ev) {
				return ev && Math.abs((Number(ev.t) || 0) - curT) <= 1000;
			}).slice(0, 6);
		}, [displayedRun, curT, rows.length]);

		var jumpToTimeMs = function (targetMs) {
			if (rows.length === 0) return;
			var best = 0, bestDiff = Infinity;
			for (var i = 0; i < rows.length; i++) {
				var d = Math.abs((Number(rows[i][tIdx]) || 0) - targetMs);
				if (d < bestDiff) { bestDiff = d; best = i; }
			}
			setPlayheadIdx(best);
		};

		var shareHref = shareState.url
			? (shareState.url.indexOf("http") === 0 ? shareState.url : ((ns.api && ns.api.base) || "") + shareState.url)
			: "";

		return import_jsx_runtime.jsxs("div", {
			className: "space-y-3",
			children: [
				// 1. Recording Transport Bar
				import_jsx_runtime.jsxs("section", {
					className: "sf-sc-card space-y-2.5",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [
										renderSfIcon("scorecard", "w-4 h-4 text-[#22A7F0]"),
										import_jsx_runtime.jsx("h2", { className: "text-sm font-semibold text-[#F1F5FA]", children: "Show Telemetry Recorder & Active Scorecard" }),
										import_jsx_runtime.jsx("span", {
											className: "sf-sc-badge " + (recInfo.recording ? "sf-sev-crit" : "sf-sev-info"),
											children: recInfo.recording ? ("REC · " + formatElapsed(recInfo.elapsedMs)) : "READY"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#8E9BB0]",
									children: [
										import_jsx_runtime.jsxs("span", { children: ["Samples: ", import_jsx_runtime.jsx("b", { className: "text-[#E8EDF5]", children: recInfo.sampleCount || 0 })] }),
										import_jsx_runtime.jsxs("span", { children: ["Events: ", import_jsx_runtime.jsx("b", { className: "text-[#E8EDF5]", children: recInfo.eventCount || 0 })] }),
										import_jsx_runtime.jsxs("span", { children: ["Markers: ", import_jsx_runtime.jsx("b", { className: "text-[#E8EDF5]", children: recInfo.markerCount || 0 })] }),
										import_jsx_runtime.jsxs("span", { children: ["Incidents: ", import_jsx_runtime.jsx("b", { className: (recInfo.incidentCount > 0 ? "text-[#FCA5A5]" : "text-[#10B981]"), children: recInfo.incidentCount || 0 })] })
									]
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								import_jsx_runtime.jsx("input", {
									type: "text",
									"data-testid": "rec-name-input",
									value: runName,
									onChange: function (e) { setRunName(e.target.value); },
									placeholder: "Run name (e.g. Friday Soundcheck)",
									className: "sf-sc-input flex-1 min-w-[180px]"
								}),
								import_jsx_runtime.jsx("select", {
									"aria-label": "Genre Target Curve",
									"data-testid": "genre-target-select",
									value: genreTarget,
									onChange: handleGenreChange,
									className: "sf-sc-select",
									children: GENRE_OPTIONS.map(function (g) {
										return import_jsx_runtime.jsx("option", { value: g, children: g }, g);
									})
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "rec-start",
									disabled: recInfo.recording,
									onClick: handleStartRec,
									className: "sf-sc-btn sf-sc-btn-rec",
									children: [renderSfIcon("record", "w-3.5 h-3.5"), "Start Recording"]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "rec-stop",
									disabled: !recInfo.recording,
									onClick: handleStopRec,
									className: "sf-sc-btn sf-sc-btn-stop",
									children: [renderSfIcon("stop", "w-3.5 h-3.5"), "Stop & Score"]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-1.5",
									children: [
										import_jsx_runtime.jsx("input", {
											type: "text",
											"data-testid": "rec-marker-input",
											value: markerText,
											onChange: function (e) { setMarkerText(e.target.value); },
											onKeyDown: function (e) { if (e.key === "Enter") handleAddMarker(); },
											placeholder: "Cue marker label…",
											disabled: !recInfo.recording,
											className: "sf-sc-input w-40"
										}),
										import_jsx_runtime.jsx("button", {
											type: "button",
											"data-testid": "rec-marker-btn",
											disabled: !recInfo.recording,
											onClick: handleAddMarker,
											className: "sf-sc-btn",
											children: "+ Marker"
										})
									]
								})
							]
						}),
						notice && import_jsx_runtime.jsxs("div", {
							className: "text-[11px] font-mono px-2.5 py-1.5 rounded border flex items-center justify-between gap-2 " + (
								notice.kind === "error" ? "bg-[#2B1214] border-[#E53935]/60 text-[#FCA5A5]"
									: notice.kind === "warn" ? "bg-[#291F0C] border-[#F59E0B]/50 text-[#FCD34D]"
										: notice.kind === "ok" ? "bg-[#0F241C] border-[#10B981]/50 text-[#A7F3D0]"
											: "bg-[#111B2B] border-[#22A7F0]/40 text-[#BAE6FD]"
							),
							children: [
								import_jsx_runtime.jsx("span", { children: notice.text }),
								import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: function () { setNotice(null); },
									className: "text-[10px] opacity-75 hover:opacity-100",
									children: "Dismiss"
								})
							]
						})
					]
				}),

				// 2. Active / Selected Run Scorecard
				import_jsx_runtime.jsxs("section", {
					className: "sf-sc-card space-y-3",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-3",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-3",
									children: [
										import_jsx_runtime.jsxs("div", {
											"data-testid": "score-overall",
											className: "sf-sc-inset flex items-center gap-3 px-4 py-2",
											style: { borderColor: scoreColor(overallNum) + "80" },
											children: [
												import_jsx_runtime.jsx("span", {
													className: "text-3xl font-extrabold leading-none",
													style: { color: scoreColor(overallNum) },
													children: gradeLbl
												}),
												import_jsx_runtime.jsxs("div", {
													className: "leading-tight",
													children: [
														import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase tracking-wider text-[#8E9BB0]", children: selectedRun ? "Run Score" : "Live Score" }),
														import_jsx_runtime.jsxs("div", {
															className: "text-lg font-bold font-mono tabular-nums text-[#F1F5FA]",
															children: [overallNum, import_jsx_runtime.jsx("span", { className: "text-xs font-normal text-[#8E9BB0]", children: " / 100" })]
														})
													]
												})
											]
										}),
										import_jsx_runtime.jsxs("div", {
											className: "space-y-0.5",
											children: [
												import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-2",
													children: [
														import_jsx_runtime.jsx("span", { className: "text-sm font-semibold text-[#E8EDF5]", children: selectedRun ? selectedRun.name : "Live Console Telemetry" }),
														import_jsx_runtime.jsx("span", {
															className: "sf-sc-badge " + (selectedRun ? "sf-sev-info" : "sf-sev-warn"),
															children: selectedRun ? "REVIEW" : "LIVE"
														})
													]
												}),
												import_jsx_runtime.jsxs("div", {
													className: "text-[11px] font-mono text-[#8E9BB0]",
													children: [
														"Target: ", (activeScore && activeScore.genreTarget) || genreTarget,
														selectedRun && selectedRun.durationMs ? (" · Duration: " + (selectedRun.durationMs / 1000).toFixed(1) + "s") : "",
														selectedRun && selectedRun.id ? (" · ID: " + selectedRun.id) : ""
													]
												})
											]
										})
									]
								}),
								selectedRun && import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: function () { setSelectedRun(null); setShareState({ url: "", token: "", busy: false }); },
									className: "sf-sc-btn",
									children: [renderLucide("RotateCcw", "w-3.5 h-3.5"), "Back to Live"]
								})
							]
						}),

						// Summary KPIs
						import_jsx_runtime.jsxs("div", {
							className: "sf-sc-kpi-grid",
							children: [
								import_jsx_runtime.jsxs("div", { className: "sf-sc-inset", children: [import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Peak dBFS" }), import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-bold tabular-nums", children: displaySummary.peakDb !== undefined ? displaySummary.peakDb.toFixed(1) : "—" })] }),
								import_jsx_runtime.jsxs("div", { className: "sf-sc-inset", children: [import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Avg LUFS" }), import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-bold tabular-nums", children: displaySummary.avgLufs !== undefined ? displaySummary.avgLufs.toFixed(1) : "—" })] }),
								import_jsx_runtime.jsxs("div", { className: "sf-sc-inset", children: [import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Clip Events" }), import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-bold tabular-nums " + ((displaySummary.clipEvents || 0) > 0 ? "text-[#FCA5A5]" : "text-[#10B981]"), children: displaySummary.clipEvents || 0 })] }),
								import_jsx_runtime.jsxs("div", { className: "sf-sc-inset", children: [import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Feedback" }), import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-bold tabular-nums " + ((displaySummary.feedbackEvents || 0) > 0 ? "text-[#FCA5A5]" : "text-[#10B981]"), children: displaySummary.feedbackEvents || 0 })] }),
								import_jsx_runtime.jsxs("div", { className: "sf-sc-inset", children: [import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Min GBF" }), import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-bold tabular-nums", children: displaySummary.minGbfDb !== undefined ? ((displaySummary.minGbfDb >= 0 ? "+" : "") + displaySummary.minGbfDb.toFixed(1) + " dB") : "—" })] }),
								import_jsx_runtime.jsxs("div", { className: "sf-sc-inset", children: [import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Control Moves" }), import_jsx_runtime.jsx("div", { className: "text-sm font-mono font-bold tabular-nums", children: displaySummary.controlMoves || 0 })] })
							]
						}),

						// 9 Weighted Categories
						import_jsx_runtime.jsx("div", {
							className: "sf-sc-cat-grid",
							children: catOrder.map(function (ck) {
								var entry = cats[ck] || { score: 0, weight: 0, findings: [] };
								var sc = typeof entry.score === "number" ? Math.round(entry.score) : 0;
								var wtPct = Math.round((entry.weight || 0) * 100);
								var cColor = scoreColor(sc);
								var lbl = (catMeta[ck] && catMeta[ck].label) || DEFAULT_CAT_LABELS[ck] || ck;
								var findings = Array.isArray(entry.findings) ? entry.findings : [];
								return import_jsx_runtime.jsxs("div", {
									"data-testid": "score-cat-" + ck,
									className: "sf-sc-inset space-y-1.5",
									children: [
										import_jsx_runtime.jsxs("div", {
											className: "flex items-center justify-between gap-2 text-xs",
											children: [
												import_jsx_runtime.jsxs("span", { className: "font-semibold text-[#E8EDF5] truncate", children: [lbl, " ", import_jsx_runtime.jsxs("span", { className: "text-[10px] font-mono text-[#6E7C94]", children: ["(", wtPct, "%)"] })] }),
												import_jsx_runtime.jsx("span", { className: "font-mono font-bold tabular-nums", style: { color: cColor }, children: sc })
											]
										}),
										import_jsx_runtime.jsx("div", {
											className: "sf-sc-bar-track",
											children: import_jsx_runtime.jsx("div", {
												className: "sf-sc-bar-fill",
												style: { width: Math.max(0, Math.min(100, sc)) + "%", backgroundColor: cColor }
											})
										}),
										findings.length > 0 && import_jsx_runtime.jsx("ul", {
											className: "text-[11px] text-[#94A3B8] space-y-0.5 leading-snug",
											children: findings.slice(0, 2).map(function (f, fi) {
												return import_jsx_runtime.jsxs("li", { children: ["• ", f] }, fi);
											})
										})
									]
								}, ck);
							})
						}),

						// Incidents & Coaching Tips
						import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-1 lg:grid-cols-2 gap-3",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "sf-sc-inset space-y-2",
									children: [
										import_jsx_runtime.jsxs("div", {
											className: "flex items-center justify-between text-xs font-semibold text-[#B8C4D8] uppercase tracking-wider",
											children: [
												import_jsx_runtime.jsxs("span", { children: ["Incidents (", incidents.length, ")"] }),
												rows.length > 0 && import_jsx_runtime.jsx("span", { className: "text-[10px] font-normal text-[#6E7C94] normal-case", children: "Click badge to scrub" })
											]
										}),
										incidents.length === 0
											? import_jsx_runtime.jsx("div", { className: "text-xs text-[#6E7C94]", children: "No incidents flagged." })
											: import_jsx_runtime.jsx("div", {
												className: "flex flex-wrap gap-1.5 max-h-36 overflow-y-auto",
												children: incidents.slice(0, 40).map(function (inc, idx) {
													return import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: function () { jumpToTimeMs(Number(inc.t) || 0); },
														className: "sf-sc-badge " + severityClass(inc.severity) + " cursor-pointer",
														title: inc.detail,
														children: [
															((Number(inc.t) || 0) / 1000).toFixed(1) + "s ",
															inc.kind,
															": ",
															String(inc.detail || "").slice(0, 42)
														]
													}, idx);
												})
											})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "sf-sc-inset space-y-2",
									children: [
										import_jsx_runtime.jsxs("div", {
											className: "flex items-center gap-1.5 text-xs font-semibold text-[#B8C4D8] uppercase tracking-wider",
											children: [renderSfIcon("sparkles", "w-3.5 h-3.5 text-[#22A7F0]"), "Coaching Tips"]
										}),
										tips.length === 0
											? import_jsx_runtime.jsx("div", { className: "text-xs text-[#6E7C94]", children: "No coaching tips yet." })
											: import_jsx_runtime.jsx("ul", {
												className: "space-y-1 text-xs text-[#CBD5E1]",
												children: tips.slice(0, 5).map(function (tip, ti) {
													return import_jsx_runtime.jsxs("li", { children: ["→ ", tip] }, ti);
												})
											})
									]
								})
							]
						})
					]
				}),

				// 3. Run Review & Multi-Trace Timeline Scrubber
				import_jsx_runtime.jsxs("section", {
					className: "sf-sc-card space-y-3",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsx("h3", { className: "text-xs font-semibold uppercase tracking-wider text-[#B8C4D8]", children: "Saved Runs & Timeline Review" }),
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-1.5",
									children: [
										import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: refreshRuns,
											className: "sf-sc-btn",
											children: [renderLucide("RefreshCw", "w-3.5 h-3.5"), "Refresh"]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "run-download-json",
											onClick: function () { handleDownload("json"); },
											className: "sf-sc-btn",
											children: [renderLucide("Download", "w-3.5 h-3.5"), "JSON"]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "run-download-csv",
											onClick: function () { handleDownload("csv"); },
											className: "sf-sc-btn",
											children: [renderLucide("Download", "w-3.5 h-3.5"), "CSV"]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "run-download-html",
											onClick: function () { handleDownload("html"); },
											className: "sf-sc-btn",
											children: [renderLucide("Download", "w-3.5 h-3.5"), "HTML"]
										}),
										import_jsx_runtime.jsxs("label", {
											className: "sf-sc-btn cursor-pointer",
											children: [
												renderLucide("Upload", "w-3.5 h-3.5"),
												"Import JSON",
												import_jsx_runtime.jsx("input", {
													ref: fileInputRef,
													type: "file",
													accept: ".json,application/json",
													"data-testid": "run-import-input",
													onChange: handleImportFile,
													className: "sr-only"
												})
											]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "run-share",
											disabled: !selectedRun || shareState.busy,
											onClick: handleCreateShare,
											className: "sf-sc-btn sf-sc-btn-primary",
											children: [renderSfIcon("share", "w-3.5 h-3.5"), shareState.busy ? "Sharing…" : "Share Link"]
										})
									]
								})
							]
						}),

						// Share URL Bar
						shareState.url && import_jsx_runtime.jsxs("div", {
							className: "sf-sc-inset flex flex-wrap items-center gap-2 text-xs font-mono",
							children: [
								import_jsx_runtime.jsx("span", { className: "text-[#10B981] font-semibold", children: "SHARE URL:" }),
								import_jsx_runtime.jsx("input", {
									type: "text",
									readOnly: true,
									"data-testid": "run-share-url",
									value: shareState.url,
									className: "sf-sc-input flex-1 min-w-[200px]"
								}),
								import_jsx_runtime.jsx("button", {
									type: "button",
									className: "sf-sc-btn",
									onClick: function () {
										if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
											navigator.clipboard.writeText(shareHref || shareState.url).then(function () {
												showNotice("Copied share link to clipboard.", "ok");
											}).catch(function () {
												showNotice("Copy manually from the Share URL box.", "info");
											});
										} else {
											showNotice("Copy manually from the Share URL box.", "info");
										}
									},
									children: "Copy"
								}),
								import_jsx_runtime.jsx("a", {
									href: shareHref || shareState.url,
									target: "_blank",
									rel: "noopener noreferrer",
									className: "sf-sc-btn sf-sc-btn-ok",
									children: "Open"
								}),
								import_jsx_runtime.jsx("button", {
									type: "button",
									"data-testid": "run-share-revoke",
									onClick: handleRevokeShare,
									className: "sf-sc-btn sf-sc-btn-rec",
									children: "Revoke"
								})
							]
						}),

						import_jsx_runtime.jsxs("div", {
							className: "sf-sc-review-grid",
							children: [
								// Run List
								import_jsx_runtime.jsx("div", {
									"data-testid": "run-list",
									className: "sf-sc-inset sf-sc-scroll space-y-1.5",
									children: runsList.length === 0
										? import_jsx_runtime.jsx("div", { className: "text-xs text-[#6E7C94] p-2", children: "No saved runs yet. Click Start Recording above to capture your first show run." })
										: runsList.map(function (r) {
											var isSel = selectedRun && selectedRun.id === r.id;
											var rScore = r.score && typeof r.score.overall === "number" ? Math.round(r.score.overall) : null;
											var rGrade = (r.score && r.score.grade) || "—";
											return import_jsx_runtime.jsxs("div", {
												role: "button",
												tabIndex: 0,
												onClick: function () { handleSelectRun(r.id); },
												onKeyDown: function (e) { if (e.key === "Enter" || e.key === " ") handleSelectRun(r.id); },
												className: "sf-sc-run-item" + (isSel ? " is-selected" : ""),
												children: [
													import_jsx_runtime.jsxs("div", {
														className: "flex items-center justify-between gap-2",
														children: [
															import_jsx_runtime.jsx("span", { className: "text-xs font-semibold text-[#E8EDF5] truncate", children: r.name || r.id }),
															import_jsx_runtime.jsxs("span", {
																className: "text-[11px] font-mono font-bold shrink-0",
																style: { color: scoreColor(rScore) },
																children: [rGrade, " ", rScore !== null ? rScore : "—"]
															})
														]
													}),
													import_jsx_runtime.jsxs("div", {
														className: "flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-[#6E7C94]",
														children: [
															import_jsx_runtime.jsxs("span", {
																children: [
																	((Number(r.durationMs) || 0) / 1000).toFixed(1), "s · ",
																	r.sampleCount || 0, " pts",
																	r.shareUrl ? " · shared" : ""
																]
															}),
															import_jsx_runtime.jsx("button", {
																type: "button",
																"data-testid": "run-delete-" + r.id,
																onClick: function (ev) { handleDeleteRun(r.id, ev); },
																className: "text-[#94A3B8] hover:text-[#FCA5A5]",
																children: "Delete"
															})
														]
													})
												]
											}, r.id);
										})
								}),

								// Canvas Chart & Scrubber
								import_jsx_runtime.jsxs("div", {
									className: "space-y-2.5 min-w-0",
									children: [
										import_jsx_runtime.jsx(TelemetryCanvasChart, { run: displayedRun, playheadIdx: safeIdx }),
										import_jsx_runtime.jsxs("div", {
											className: "sf-sc-inset space-y-2",
											children: [
												import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-3",
													children: [
														import_jsx_runtime.jsx("span", { className: "text-[10px] uppercase font-mono text-[#8E9BB0] shrink-0", children: "Playhead" }),
														import_jsx_runtime.jsx("input", {
															type: "range",
															"data-testid": "timeline-scrubber",
															min: 0,
															max: Math.max(0, rows.length - 1),
															value: safeIdx,
															disabled: rows.length <= 1,
															onChange: function (e) { setPlayheadIdx(Number(e.target.value)); },
															className: "flex-1 accent-[#22A7F0]"
														}),
														import_jsx_runtime.jsx("span", {
															className: "text-xs font-mono tabular-nums text-[#E8EDF5] w-14 text-right",
															children: (curT / 1000).toFixed(2) + "s"
														})
													]
												}),
												curRow ? import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap gap-3 text-[11px] font-mono text-[#CBD5E1]",
													children: [
														import_jsx_runtime.jsxs("span", { children: ["L: ", import_jsx_runtime.jsx("b", { className: "text-[#22A7F0]", children: (colMap.masterL !== undefined ? curRow[colMap.masterL] : "—") }), " dB"] }),
														import_jsx_runtime.jsxs("span", { children: ["R: ", import_jsx_runtime.jsx("b", { className: "text-[#38BDF8]", children: (colMap.masterR !== undefined ? curRow[colMap.masterR] : "—") }), " dB"] }),
														import_jsx_runtime.jsxs("span", { children: ["LUFS: ", import_jsx_runtime.jsx("b", { className: "text-[#E8EDF5]", children: (colMap.lufs !== undefined ? curRow[colMap.lufs] : "—") })] }),
														import_jsx_runtime.jsxs("span", { children: ["GBF: ", import_jsx_runtime.jsx("b", { className: "text-[#F59E0B]", children: (colMap.gbfDb !== undefined ? curRow[colMap.gbfDb] : "—") }), " dB"] }),
														import_jsx_runtime.jsxs("span", { children: ["FOH: ", import_jsx_runtime.jsx("b", { className: "text-[#10B981]", children: (colMap.fohSpl !== undefined ? curRow[colMap.fohSpl] : "—") }), " dBA"] }),
														import_jsx_runtime.jsxs("span", { children: ["RT60: ", import_jsx_runtime.jsx("b", { className: "text-[#A855F7]", children: (colMap.rt60 !== undefined ? curRow[colMap.rt60] : "—") }), " s"] }),
														import_jsx_runtime.jsxs("span", { children: ["Clips: ", import_jsx_runtime.jsx("b", { className: "text-[#FCA5A5]", children: (colMap.clipCount !== undefined ? curRow[colMap.clipCount] : 0) })] })
													]
												}) : import_jsx_runtime.jsx("div", { className: "text-[11px] text-[#6E7C94]", children: "No playhead sample selected." }),
												nearEvents.length > 0 && import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap gap-1.5 pt-1 border-t border-[#1C2331]",
													children: nearEvents.map(function (ev, ei) {
														var lbl = ev.kind === "marker" ? ("MARKER: " + (ev.data && ev.data.label))
															: ev.kind === "incident" ? ((ev.data && ev.data.kind) + ": " + (ev.data && ev.data.detail))
																: ev.kind === "control" ? ("CTRL: " + (ev.data && ev.data.event && ev.data.event.control))
																	: ev.kind === "drill" ? ("COACH: " + (ev.data && ev.data.mode))
																		: ev.kind;
														return import_jsx_runtime.jsxs("span", {
															className: "sf-sc-badge " + (ev.kind === "incident" ? severityClass(ev.data && ev.data.severity) : "sf-sev-info"),
															children: [((Number(ev.t) || 0) / 1000).toFixed(1), "s · ", String(lbl).slice(0, 48)]
														}, ei);
													})
												})
											]
										})
									]
								})
							]
						})
					]
				}),

				// 4. Compare Runs (A vs B)
				runsList.length > 0 && import_jsx_runtime.jsxs("section", {
					className: "sf-sc-card space-y-2.5",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsx("h3", { className: "text-xs font-semibold uppercase tracking-wider text-[#B8C4D8]", children: "Compare Runs (A vs B)" }),
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2 text-xs",
									children: [
										import_jsx_runtime.jsx("select", {
											"aria-label": "Compare Run A",
											"data-testid": "compare-run-a",
											value: compareAId,
											onChange: function (e) { setCompareAId(e.target.value); },
											className: "sf-sc-select",
											children: runsList.map(function (r) {
												return import_jsx_runtime.jsx("option", { value: r.id, children: "A: " + (r.name || r.id) }, r.id);
											})
										}),
										import_jsx_runtime.jsx("span", { className: "text-[#6E7C94] font-mono", children: "vs" }),
										import_jsx_runtime.jsx("select", {
											"aria-label": "Compare Run B",
											"data-testid": "compare-run-b",
											value: compareBId,
											onChange: function (e) { setCompareBId(e.target.value); },
											className: "sf-sc-select",
											children: runsList.map(function (r) {
												return import_jsx_runtime.jsx("option", { value: r.id, children: "B: " + (r.name || r.id) }, r.id);
											})
										})
									]
								})
							]
						}),
						(compareData.a && compareData.b) && import_jsx_runtime.jsx("div", {
							className: "overflow-x-auto",
							children: import_jsx_runtime.jsxs("table", {
								className: "sf-sc-table",
								children: [
									import_jsx_runtime.jsx("thead", {
										children: import_jsx_runtime.jsxs("tr", {
											children: [
												import_jsx_runtime.jsx("th", { children: "Metric / Category" }),
												import_jsx_runtime.jsx("th", { children: "Run A" }),
												import_jsx_runtime.jsx("th", { children: "Run B" }),
												import_jsx_runtime.jsx("th", { children: "Delta (A − B)" })
											]
										})
									}),
									import_jsx_runtime.jsxs("tbody", {
										children: [
											(function () {
												var sa = compareData.a.score && typeof compareData.a.score.overall === "number" ? Math.round(compareData.a.score.overall) : 0;
												var sb = compareData.b.score && typeof compareData.b.score.overall === "number" ? Math.round(compareData.b.score.overall) : 0;
												var d = sa - sb;
												return import_jsx_runtime.jsxs("tr", {
													className: "font-semibold",
													children: [
														import_jsx_runtime.jsx("td", { children: "Overall Score" }),
														import_jsx_runtime.jsxs("td", { className: "font-mono tabular-nums", children: [sa, " (", (compareData.a.score && compareData.a.score.grade) || "—", ")"] }),
														import_jsx_runtime.jsxs("td", { className: "font-mono tabular-nums", children: [sb, " (", (compareData.b.score && compareData.b.score.grade) || "—", ")"] }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums " + (d > 0 ? "text-[#10B981]" : d < 0 ? "text-[#FCA5A5]" : "text-[#8E9BB0]"), children: (d > 0 ? "+" : "") + d })
													]
												});
											})(),
											catOrder.map(function (ck) {
												var va = compareData.a.score && compareData.a.score.categories && compareData.a.score.categories[ck] ? Math.round(compareData.a.score.categories[ck].score) : 0;
												var vb = compareData.b.score && compareData.b.score.categories && compareData.b.score.categories[ck] ? Math.round(compareData.b.score.categories[ck].score) : 0;
												var d = va - vb;
												return import_jsx_runtime.jsxs("tr", {
													children: [
														import_jsx_runtime.jsx("td", { children: (catMeta[ck] && catMeta[ck].label) || DEFAULT_CAT_LABELS[ck] || ck }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums", children: va }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums", children: vb }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums " + (d > 0 ? "text-[#10B981]" : d < 0 ? "text-[#FCA5A5]" : "text-[#8E9BB0]"), children: (d > 0 ? "+" : "") + d })
													]
												}, ck);
											}),
											["peakDb", "avgLufs", "clipEvents", "feedbackEvents", "controlMoves"].map(function (sk) {
												var va = compareData.a.summary && typeof compareData.a.summary[sk] === "number" ? compareData.a.summary[sk] : 0;
												var vb = compareData.b.summary && typeof compareData.b.summary[sk] === "number" ? compareData.b.summary[sk] : 0;
												var d = Number((va - vb).toFixed(1));
												return import_jsx_runtime.jsxs("tr", {
													children: [
														import_jsx_runtime.jsx("td", { className: "text-[#8E9BB0]", children: "Summary: " + sk }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums", children: va }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums", children: vb }),
														import_jsx_runtime.jsx("td", { className: "font-mono tabular-nums text-[#8E9BB0]", children: (d > 0 ? "+" : "") + d })
													]
												}, sk);
											})
										]
									})
								]
							})
						})
					]
				})
			]
		});
	}

	if (typeof ns.registerHeaderWidget === "function") {
		ns.registerHeaderWidget({
			id: "telemetry-rec",
			order: 10,
			Component: TelemetryHeaderWidget
		});
	}

	if (typeof ns.registerTab === "function") {
		ns.registerTab({
			id: "scorecard",
			label: "Scorecard & Telemetry",
			order: 60,
			icon: "scorecard",
			testId: "tab-scorecard",
			Component: ScorecardPanel
		});
	}
})(SF);
