// src_web/35_CoachPanel.js — SonicForge Qu Studio v2.2 Coach & Ear Trainer UI Panel.
// Flat JS chunk (no import/export). Registers tab `coach` (order 70, testId `tab-coach`).
// IMPORTANT: bundled with <script type="module">, so Lucide/React/JSX vars are accessed lexically, never via globalThis[].
var SF = globalThis.SF = globalThis.SF || {};

(function initCoachPanel(ns) {
	"use strict";

	var CSS_TEXT = [
		".sf-co-shell{display:flex;flex-direction:column;gap:12px;color:#E8EDF5}",
		".sf-co-card{background:#10141D;border:1px solid #242C3D;border-radius:10px;padding:13px}",
		".sf-co-inset{background:#080B11;border:1px solid #1E2636;border-radius:8px;padding:10px}",
		".sf-co-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}",
		".sf-co-between{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}",
		".sf-co-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:6px;border:1px solid #2A3447;background:#161E2C;color:#E8EDF5;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:border-color .14s,background .14s,opacity .14s}",
		".sf-co-btn:hover:not(:disabled){border-color:#22A7F0;background:#1E2A3F}",
		".sf-co-btn:disabled{opacity:.42;cursor:not-allowed}",
		".sf-co-btn.is-active{background:#14304A;border-color:#22A7F0;color:#E0F2FE}",
		".sf-co-btn.is-purple{background:#291942;border-color:#A855F7;color:#F3E8FF}",
		".sf-co-btn.is-ok{background:#102B22;border-color:#10B981;color:#A7F3D0}",
		".sf-co-btn.is-warn{background:#2F230E;border-color:#F59E0B;color:#FDE68A}",
		".sf-co-btn.is-bad{background:#2E1418;border-color:#E53935;color:#FECACA}",
		".sf-co-btn-lg{padding:9px 12px;font-size:12px;justify-content:space-between;text-align:left;width:100%}",
		".sf-co-select,.sf-co-input{background:#080B11;border:1px solid #2A3447;border-radius:6px;color:#E8EDF5;padding:5px 8px;font-size:11.5px;outline:none}",
		".sf-co-select:focus,.sf-co-input:focus{border-color:#22A7F0}",
		".sf-co-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;border:1px solid #2C3952;background:#131B2A;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;white-space:nowrap}",
		".sf-co-mode-bar{display:flex;flex-wrap:wrap;gap:6px;padding:6px;background:#090C13;border:1px solid #1E2636;border-radius:9px}",
		".sf-co-grid-2{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px}",
		".sf-co-grid-2-eq{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}",
		".sf-co-grid-5{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}",
		".sf-co-grid-6{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}",
		".sf-co-grid-side{display:grid;grid-template-columns:280px minmax(0,1fr);gap:12px}",
		"@media (max-width:980px){.sf-co-grid-2,.sf-co-grid-side{grid-template-columns:1fr}}",
		".sf-co-col{display:flex;flex-direction:column;gap:2px}",
		".sf-co-ans-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:8px}",
		".sf-co-ans-tile{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:10px 11px;border-radius:8px;border:1px solid #263146;background:#0D121B;color:#E8EDF5;text-align:left;cursor:pointer;transition:border-color .14s,background .14s}",
		".sf-co-ans-tile:hover:not(:disabled){border-color:#22A7F0;background:#141E2E}",
		".sf-co-ans-tile.is-target{border-color:#22A7F0;background:#112B42;color:#E0F2FE}",
		".sf-co-ans-tile.is-wrong{border-color:#A855F7;background:#2A1642;color:#F3E8FF}",
		".sf-co-ans-tile:disabled{cursor:default}",
		".sf-co-list-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 9px;border-radius:7px;border:1px solid #1F2839;background:#0A0E16;color:#CBD5E1;font-size:11.5px;text-align:left;cursor:pointer}",
		".sf-co-list-item:hover{border-color:#3B82F6;background:#121926}",
		".sf-co-list-item.is-active{border-color:#22A7F0;background:#12253A;color:#F8FAFC}",
		".sf-co-meter-rack{display:grid;grid-template-columns:minmax(0,1fr) 44px 128px 68px;gap:10px;align-items:center}",
		"@media (max-width:760px){.sf-co-meter-rack{grid-template-columns:minmax(0,1fr) 44px}}",
		".sf-co-gr-track{position:relative;width:16px;height:66px;border-radius:4px;background:#06080D;border:1px solid #222B3C;overflow:hidden;margin:0 auto}",
		".sf-co-gr-fill{position:absolute;top:0;left:0;right:0;background:linear-gradient(180deg,#A855F7,#6D28D9);transition:height .06s linear}",
		".sf-co-phase-track{position:relative;height:10px;border-radius:999px;background:#06080D;border:1px solid #222B3C;overflow:hidden}",
		".sf-co-phase-mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:#475569}",
		".sf-co-why{border:1px solid #6D28D9;background:linear-gradient(135deg,rgba(109,40,217,.16),rgba(34,167,240,.08));border-radius:8px;padding:10px 12px}",
		".sf-co-blind-box{display:flex;align-items:center;justify-content:center;min-height:66px;border:1px dashed #334155;border-radius:7px;background:#070A10;color:#94A3B8;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}",
		".sf-co-kbd{display:inline-block;padding:1px 5px;border-radius:4px;border:1px solid #334155;background:#0B1018;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;color:#94A3B8}",
		".sf-co-slider{width:100%;accent-color:#22A7F0;cursor:pointer}",
		".sf-co-muted{color:#94A3B8;font-size:11.5px}",
		".sf-co-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-co-title{font-size:13px;font-weight:700;color:#F8FAFC}",
		".sf-co-subhead{font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#94A3B8}"
	].join("\n");

	if (typeof ns.injectCss === "function") {
		ns.injectCss("coach", CSS_TEXT);
	}

	// Lexical Lucide references (ES-module safe — never globalThis[name])
	var LUCIDE = {
		Volume2: typeof Volume2 !== "undefined" ? Volume2 : null,
		VolumeX: typeof VolumeX !== "undefined" ? VolumeX : null,
		Upload: typeof Upload !== "undefined" ? Upload : null,
		RotateCcw: typeof RotateCcw !== "undefined" ? RotateCcw : null,
		RefreshCw: typeof RefreshCw !== "undefined" ? RefreshCw : null,
		CircleCheck: typeof CircleCheck !== "undefined" ? CircleCheck : null
	};

	function rIcon(name, cls) {
		if (typeof import_jsx_runtime === "undefined") return null;
		var comp = LUCIDE[name];
		if (comp) return import_jsx_runtime.jsx(comp, { className: cls || "w-3.5 h-3.5" });
		if (typeof ns.icon === "function") return ns.icon(name, cls || "w-3.5 h-3.5");
		return null;
	}

	function rJ(type, props, childrenOrKey, key) {
		var p = props ? Object.assign({}, props) : {};
		var k = key;
		if (p.children === undefined && childrenOrKey !== undefined) {
			if (Array.isArray(childrenOrKey)) p.children = childrenOrKey;
			else k = childrenOrKey;
		} else if (childrenOrKey !== undefined && key === undefined) {
			k = childrenOrKey;
		}
		return import_jsx_runtime.jsx(type, p, k);
	}
	function rJs(type, props, childrenOrKey, key) {
		var p = props ? Object.assign({}, props) : {};
		var k = key;
		if (p.children === undefined && childrenOrKey !== undefined) {
			if (Array.isArray(childrenOrKey)) p.children = childrenOrKey;
			else k = childrenOrKey;
		} else if (childrenOrKey !== undefined && key === undefined) {
			k = childrenOrKey;
		}
		return import_jsx_runtime.jsxs(type, p, k);
	}

	function evalRbjDb(type, freq, q, gainDb, testHz, sr) {
		if (ns.dsp && typeof ns.dsp.biquadCoeffs === "function" && typeof ns.dsp.biquadMagDb === "function") {
			return ns.dsp.biquadMagDb(ns.dsp.biquadCoeffs(type, freq, q, gainDb, sr), testHz, sr);
		}
		return 0;
	}

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function getCoach() {
		return ns.coach || {};
	}

	var SUBVIEWS = [
		{ id: "lessons", label: "EQ Lessons" },
		{ id: "sweep", label: "Sweep Hunter" },
		{ id: "pitch", label: "Pitch & Unison" },
		{ id: "quiz", label: "Blind Quizzes" },
		{ id: "refmatch", label: "Ref & Mix" },
		{ id: "ringhunt", label: "Live Ring-Out" }
	];

	var QUIZ_MODES = [
		{ id: "freq", label: "EQ Freq" },
		{ id: "level", label: "Gain & Mix" },
		{ id: "dynamics", label: "Dynamics" },
		{ id: "spatial", label: "Space & Stereo" },
		{ id: "artifacts", label: "Artifacts" },
		{ id: "note", label: "Pitch ID" }
	];

	var SPATIAL_FILTERS = [
		{ id: "all", label: "All (12)" },
		{ id: "pan", label: "Pan (4)" },
		{ id: "space", label: "Space (4)" },
		{ id: "phase", label: "Phase (4)" }
	];

	var BASE_SOURCES = [
		{ id: "mix", label: "4-Stem Mix" },
		{ id: "drums", label: "Drums" },
		{ id: "synth", label: "Warm Pad" },
		{ id: "pink", label: "Pink Noise" },
		{ id: "vox_lead_tenor", label: "Tenor Vox" }
	];

	var NOTE_TIMBRES = [
		{ id: "sine", label: "Sine" },
		{ id: "keys", label: "Keys" },
		{ id: "pluck", label: "Pluck" },
		{ id: "synth", label: "Warm Pad" }
	];

	// ---- Canvas Drawing Helpers ----
	function drawRtaCanvas(canvas, spec48, playing) {
		if (!canvas || typeof canvas.getContext !== "function") return;
		var ctx = canvas.getContext("2d");
		if (!ctx) return;
		var w = canvas.width;
		var h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = "#06090F";
		ctx.fillRect(0, 0, w, h);

		// Subtle frequency gridlines
		var gridFreqs = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
		ctx.strokeStyle = "rgba(148,163,184,0.12)";
		ctx.lineWidth = 1;
		for (var gi = 0; gi < gridFreqs.length; gi++) {
			var gx = (Math.log(gridFreqs[gi] / 25) / Math.log(20000 / 25)) * w;
			ctx.beginPath();
			ctx.moveTo(gx, 0);
			ctx.lineTo(gx, h);
			ctx.stroke();
		}

		var barW = w / 48;
		for (var i = 0; i < 48; i++) {
			var db = spec48 ? spec48[i] : -90;
			var norm = clamp((db + 72.0) / 64.0, 0, 1);
			var bh = Math.max(playing ? 2 : 1, norm * (h - 6));
			var x = i * barW + 1;
			var y = h - bh - 2;
			var grad = ctx.createLinearGradient(0, y, 0, h);
			if (norm > 0.78) {
				grad.addColorStop(0, "#A855F7");
				grad.addColorStop(1, "#22A7F0");
			} else {
				grad.addColorStop(0, "#38BDF8");
				grad.addColorStop(1, "#0369A1");
			}
			ctx.fillStyle = grad;
			ctx.fillRect(x, y, Math.max(1.5, barW - 2), bh);
		}
	}

	function drawSpeakerStageCanvas(canvas, freqHz, gainDb, isHpf) {
		if (!canvas || typeof canvas.getContext !== "function") return;
		var ctx = canvas.getContext("2d");
		if (!ctx) return;
		var w = canvas.width;
		var h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = "#070A12";
		ctx.fillRect(0, 0, w, h);

		// Vertical octaves guide
		var marks = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
		ctx.font = "10px ui-monospace, Menlo, monospace";
		ctx.textBaseline = "middle";
		for (var i = 0; i < marks.length; i++) {
			var ny = Math.log(marks[i] / 28.0) / Math.log(16500.0 / 28.0);
			var my = (h - 22) - ny * (h - 44);
			ctx.strokeStyle = "rgba(148,163,184,0.12)";
			ctx.beginPath();
			ctx.moveTo(46, my);
			ctx.lineTo(w - 16, my);
			ctx.stroke();
			ctx.fillStyle = "#64748B";
			ctx.fillText(marks[i] >= 1000 ? (marks[i] / 1000) + "k" : String(marks[i]), 8, my);
		}

		// Speaker enclosure silhouette
		ctx.strokeStyle = "#26334A";
		ctx.lineWidth = 1.5;
		ctx.strokeRect(52, 10, w - 72, h - 20);

		var fCur = clamp(Number(freqHz) || 1000, 28.0, 16500.0);
		var normY = Math.log(fCur / 28.0) / Math.log(16500.0 / 28.0);
		var cy = (h - 22) - normY * (h - 44);
		var cx = 52 + (w - 72) * 0.5;
		var rad = clamp(32 - normY * 20, 8, 34);

		var color = isHpf ? "#F59E0B" : (gainDb < 0 ? "#A855F7" : "#22A7F0");
		var glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad * 1.9);
		glow.addColorStop(0, isHpf ? "rgba(245,158,11,0.75)" : (gainDb < 0 ? "rgba(168,85,247,0.75)" : "rgba(34,167,240,0.75)"));
		glow.addColorStop(1, "rgba(0,0,0,0)");
		ctx.fillStyle = glow;
		ctx.beginPath();
		ctx.arc(cx, cy, rad * 1.9, 0, Math.PI * 2);
		ctx.fill();

		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(cx, cy, rad * 0.55, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = "#F8FAFC";
		ctx.lineWidth = 1.2;
		ctx.stroke();

		ctx.fillStyle = "#F8FAFC";
		ctx.font = "bold 11px ui-monospace, Menlo, monospace";
		ctx.fillText((fCur >= 1000 ? (fCur / 1000).toFixed(2) + " kHz" : Math.round(fCur) + " Hz") + (isHpf ? " HPF" : ""), cx + rad + 8, cy);
	}

	function drawSweepCurveCanvas(canvas, round) {
		if (!canvas || typeof canvas.getContext !== "function" || !round) return;
		var ctx = canvas.getContext("2d");
		if (!ctx) return;
		var w = canvas.width;
		var h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = "#06090F";
		ctx.fillRect(0, 0, w, h);

		var minHz = 25;
		var maxHz = 18000;
		var dbRange = 14;
		function fx(f) { return 36 + (Math.log(f / minHz) / Math.log(maxHz / minHz)) * (w - 48); }
		function fy(db) { return h * 0.5 - (clamp(db, -dbRange, dbRange) / dbRange) * (h * 0.42); }

		// Grid
		ctx.font = "10px ui-monospace, Menlo, monospace";
		ctx.strokeStyle = "rgba(148,163,184,0.14)";
		ctx.lineWidth = 1;
		[31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].forEach(function (f) {
			var x = fx(f);
			ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, h - 18); ctx.stroke();
			ctx.fillStyle = "#64748B";
			ctx.fillText(f >= 1000 ? (f / 1000) + "k" : String(f), x - 9, h - 5);
		});
		[-12, -6, 0, 6, 12].forEach(function (db) {
			var y = fy(db);
			ctx.strokeStyle = db === 0 ? "rgba(148,163,184,0.38)" : "rgba(148,163,184,0.1)";
			ctx.beginPath(); ctx.moveTo(36, y); ctx.lineTo(w - 12, y); ctx.stroke();
			ctx.fillStyle = "#64748B";
			ctx.fillText((db > 0 ? "+" : "") + db, 6, y + 3);
		});

		var sr = 44100;
		var steps = 160;

		// Culprit curve (purple) revealed after lock
		if (round.locked) {
			ctx.strokeStyle = "#A855F7";
			ctx.lineWidth = 2.2;
			ctx.beginPath();
			for (var i = 0; i <= steps; i++) {
				var f = minHz * Math.pow(maxHz / minHz, i / steps);
				var dbP = evalRbjDb("peaking", round.trueHz, round.problemQ, round.problemGainDb, f, sr);
				var x = fx(f);
				var y = fy(dbP);
				if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
			}
			ctx.stroke();
			var tx = fx(round.trueHz);
			ctx.setLineDash([4, 3]);
			ctx.strokeStyle = "#C084FC";
			ctx.beginPath(); ctx.moveTo(tx, 8); ctx.lineTo(tx, h - 18); ctx.stroke();
			ctx.setLineDash([]);
			ctx.fillStyle = "#E9D5FF";
			ctx.fillText("CULPRIT " + Math.round(round.trueHz) + " Hz", clamp(tx - 40, 40, w - 110), 18);
		}

		// User sweep bell (blue)
		var uGain = round.stage === "cut" ? round.cutDb : (round.stage === "problem_only" ? 0 : round.boostDb);
		ctx.strokeStyle = round.stage === "cut" ? "#10B981" : "#22A7F0";
		ctx.lineWidth = 2.4;
		ctx.beginPath();
		for (var j = 0; j <= steps; j++) {
			var fj = minHz * Math.pow(maxHz / minHz, j / steps);
			var dbU = evalRbjDb("peaking", round.userHz, round.userQ, uGain, fj, sr);
			var xj = fx(fj);
			var yj = fy(dbU);
			if (j === 0) ctx.moveTo(xj, yj); else ctx.lineTo(xj, yj);
		}
		ctx.stroke();
	}

	function drawPitchLadderCanvas(canvas, info) {
		if (!canvas || typeof canvas.getContext !== "function") return;
		var ctx = canvas.getContext("2d");
		if (!ctx) return;
		var w = canvas.width;
		var h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = "#06090F";
		ctx.fillRect(0, 0, w, h);

		var rootHz = info.rootHz || 261.63;
		var minHz = info.minHz || rootHz * 0.5;
		var maxHz = info.maxHz || rootHz * 2.0;
		function fy(f) {
			var t = Math.log(clamp(f, minHz, maxHz) / minHz) / Math.log(maxHz / minHz);
			return (h - 20) - t * (h - 40);
		}

		ctx.font = "10px ui-monospace, Menlo, monospace";
		// Horizontal semitone ticks
		var C = getCoach();
		var loMidi = Math.ceil(C.freqToMidi ? C.freqToMidi(minHz) : 50);
		var hiMidi = Math.floor(C.freqToMidi ? C.freqToMidi(maxHz) : 74);
		for (var m = loMidi; m <= hiMidi; m++) {
			var mf = 440 * Math.pow(2, (m - 69) / 12);
			var y = fy(mf);
			ctx.strokeStyle = "rgba(148,163,184,0.12)";
			ctx.beginPath(); ctx.moveTo(64, y); ctx.lineTo(w - 16, y); ctx.stroke();
			ctx.fillStyle = "#64748B";
			var lbl = (C.midiToNoteLabel ? C.midiToNoteLabel(m) : String(m)) + " " + Math.round(mf) + "Hz";
			ctx.fillText(lbl, 6, y + 3);
		}

		// Root anchor line
		var ry = fy(rootHz);
		ctx.strokeStyle = "rgba(56,189,248,0.5)";
		ctx.lineWidth = 1.5;
		ctx.beginPath(); ctx.moveTo(64, ry); ctx.lineTo(w - 16, ry); ctx.stroke();

		// Target marker (only shown if not hidden)
		if (info.showTarget && info.targetHz) {
			var ty = fy(info.targetHz);
			ctx.fillStyle = "#A855F7";
			ctx.beginPath(); ctx.arc(w * 0.62, ty, 7, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#F3E8FF";
			ctx.fillText("TARGET " + info.targetHz.toFixed(1) + " Hz", w * 0.62 + 12, ty + 3);
		}

		// User marker (for unison tuner)
		if (info.userHz) {
			var uy = fy(info.userHz);
			ctx.fillStyle = "#22A7F0";
			ctx.beginPath(); ctx.arc(w * 0.36, uy, 7, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#BAE6FD";
			ctx.fillText("YOU " + info.userHz.toFixed(1) + " Hz", w * 0.36 + 12, uy + 3);
		}
	}

	function drawRefMatchCanvas(canvas, wipProfile, targetProfile) {
		if (!canvas || typeof canvas.getContext !== "function") return;
		var ctx = canvas.getContext("2d");
		if (!ctx) return;
		var w = canvas.width;
		var h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = "#06090F";
		ctx.fillRect(0, 0, w, h);

		var bands = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
		function bx(idx) { return 38 + (idx / 9) * (w - 58); }
		function by(db) { return h * 0.5 - (clamp(db, -10, 10) / 10) * (h * 0.40); }

		ctx.font = "10px ui-monospace, Menlo, monospace";
		[-9, -6, -3, 0, 3, 6, 9].forEach(function (db) {
			var y = by(db);
			ctx.strokeStyle = db === 0 ? "rgba(148,163,184,0.38)" : "rgba(148,163,184,0.1)";
			ctx.beginPath(); ctx.moveTo(36, y); ctx.lineTo(w - 14, y); ctx.stroke();
			ctx.fillStyle = "#64748B";
			ctx.fillText((db > 0 ? "+" : "") + db, 6, y + 3);
		});
		bands.forEach(function (f, idx) {
			var x = bx(idx);
			ctx.strokeStyle = "rgba(148,163,184,0.1)";
			ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, h - 20); ctx.stroke();
			ctx.fillStyle = "#64748B";
			ctx.fillText(f >= 1000 ? (f / 1000) + "k" : String(f), x - 9, h - 6);
		});

		function plotCurve(profile, color, dashed) {
			if (!profile || !profile.bands) return;
			ctx.strokeStyle = color;
			ctx.lineWidth = 2.4;
			ctx.setLineDash(dashed ? [5, 4] : []);
			ctx.beginPath();
			bands.forEach(function (f, idx) {
				var v = Number(profile.bands[f] !== undefined ? profile.bands[f] : profile.bands[String(f)] || 0);
				var x = bx(idx);
				var y = by(v);
				if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
			});
			ctx.stroke();
			ctx.setLineDash([]);
			bands.forEach(function (f, idx) {
				var v = Number(profile.bands[f] !== undefined ? profile.bands[f] : profile.bands[String(f)] || 0);
				ctx.fillStyle = color;
				ctx.beginPath(); ctx.arc(bx(idx), by(v), 3.2, 0, Math.PI * 2); ctx.fill();
			});
		}

		plotCurve(targetProfile, "#A855F7", true);
		plotCurve(wipProfile, "#22A7F0", false);
	}

	function CoachPanel(props) {
		var ctx = props && props.ctx ? props.ctx : null;
		var C = getCoach();
		var curr = C.CURRICULUM || {};
		var lessons = curr.COACH_STRUCTURED_LESSONS || [];
		var gainModes = curr.COACH_GAIN_MODES || [];
		var sweepMissions = curr.SWEEP_MISSIONS || [];
		var pitchLessons = curr.COACH_PITCH_LESSONS || [];
		var isoBands = curr.ISO_BANDS || [];
		var rangePresets = curr.RANGE_FOCUS_PRESETS || [];
		var stemDefs = curr.STEM_DEFS || [];
		var dynProfiles = curr.DYNAMICS_PROFILES || [];
		var spatialOpts = curr.SPATIAL_OPTIONS || [];
		var artifactOpts = curr.ARTIFACT_OPTIONS || [];
		var chromNotes = curr.CHROMATIC_NOTES || [];
		var genreCurves = curr.GENRE_REF_CURVES || {};
		var ringFreqs = curr.RING_OUT_FREQS || [1000, 2000, 2500, 4000];

		var useState = import_react.useState;
		var useEffect = import_react.useEffect;
		var useRef = import_react.useRef;
		var useCallback = import_react.useCallback;

		var _sub = useState("lessons"); var subview = _sub[0]; var setSubview = _sub[1];
		var _quiz = useState("freq"); var quizMode = _quiz[0]; var setQuizMode = _quiz[1];
		var _diff = useState("pro"); var difficulty = _diff[0]; var setDifficulty = _diff[1];
		var _src = useState("mix"); var sourceId = _src[0]; var setSourceId = _src[1];
		var _timbre = useState("keys"); var noteTimbre = _timbre[0]; var setNoteTimbre = _timbre[1];
		var _vol = useState(-6); var volumeDb = _vol[0]; var setVolumeDb = _vol[1];
		var _play = useState(false); var isPlaying = _play[0]; var setIsPlaying = _play[1];
		var _byp = useState(false); var bypassed = _byp[0]; var setBypassed = _byp[1];
		var _blind = useState(false); var blindMode = _blind[0]; var setBlindMode = _blind[1];
		var _solo = useState(false); var soloMode = _solo[0]; var setSoloMode = _solo[1];
		var _notice = useState("Select a drill or press [Space] to listen."); var notice = _notice[0]; var setNotice = _notice[1];
		var _customClip = useState(null); var customClip = _customClip[0]; var setCustomClip = _customClip[1];
		var _libItems = useState([]); var libItems = _libItems[0]; var setLibItems = _libItems[1];

		var _prof = useState(function () { return C.defaultProfile ? C.defaultProfile() : { xp: 0, level: 1, streak: 0, bestStreak: 0, mastery: {}, missCounts: {}, total: 0, correct: 0, srs: {}, completedLessons: [], completedPitchLessons: [] }; });
		var profile = _prof[0]; var setProfile = _prof[1];
		var _syncTxt = useState(""); var syncStatus = _syncTxt[0]; var setSyncStatus = _syncTxt[1];

		// EQ Lessons state
		var _lesIdx = useState(0); var lessonIdx = _lesIdx[0]; var setLessonIdx = _lesIdx[1];
		var _tgtIdx = useState(0); var targetIdx = _tgtIdx[0]; var setTargetIdx = _tgtIdx[1];
		var _gMode = useState("boost12"); var gainMode = _gMode[0]; var setGainMode = _gMode[1];
		var _autoPulse = useState(false); var autoPulse = _autoPulse[0]; var setAutoPulse = _autoPulse[1];

		// Sweep Hunter state
		var _swRound = useState(function () { return C.createSweepRound ? C.createSweepRound(0, "pro") : { missionIdx: 0, mission: sweepMissions[0] || {}, trueHz: 300, userHz: 1500, userPos: 600, boostDb: 8, cutDb: -8, problemGainDb: 8, problemQ: 4.4, userQ: 3.2, stage: "boost", hintOpen: false, locked: false, result: null }; });
		var sweepRound = _swRound[0]; var setSweepRound = _swRound[1];

		// Pitch & Unison state
		var _keySemi = useState(9); var keySemi = _keySemi[0]; var setKeySemi = _keySemi[1];
		var _keyOct = useState(4); var keyOct = _keyOct[0]; var setKeyOct = _keyOct[1];
		var _pLesIdx = useState(0); var pitchLessonIdx = _pLesIdx[0]; var setPitchLessonIdx = _pLesIdx[1];
		var _pStepIdx = useState(0); var pitchStepIdx = _pStepIdx[0]; var setPitchStepIdx = _pStepIdx[1];
		var _pStyle = useState("melodic"); var pitchStyle = _pStyle[0]; var setPitchStyle = _pStyle[1];
		var _uniRound = useState(function () { return C.createUnisonRound ? C.createUnisonRound(9, 4, "pro") : { keySemi: 9, octave: 4, rootHz: 440, minHz: 311, maxHz: 622, targetHz: 440, userHz: 390, userPos: 320, hintOpen: false, locked: false, result: null }; });
		var unisonRound = _uniRound[0]; var setUnisonRound = _uniRound[1];

		// Blind Quizzes state
		var _rngFocus = useState("full"); var rangeFocus = _rngFocus[0]; var setRangeFocus = _rngFocus[1];
		var _lvlSub = useState("delta"); var levelSubmode = _lvlSub[0]; var setLevelSubmode = _lvlSub[1];
		var _spFocus = useState("all"); var spatialFocus = _spFocus[0]; var setSpatialFocus = _spFocus[1];
		var _challenge = useState(function () { return C.nextQuizItem ? C.nextQuizItem("freq", { difficulty: "pro", rangeFocus: "full", missCounts: {} }) : null; });
		var challenge = _challenge[0]; var setChallenge = _challenge[1];
		var _guess = useState(null); var lastGuess = _guess[0]; var setLastGuess = _guess[1];
		var _ans = useState(false); var answered = _ans[0]; var setAnswered = _ans[1];
		var _whyOpen = useState(false); var whyOpen = _whyOpen[0]; var setWhyOpen = _whyOpen[1];
		var _audMode = useState("target"); var auditionMode = _audMode[0]; var setAuditionMode = _audMode[1];

		// Ref & Mix Analyzer state
		var _refClips = useState([]); var refClips = _refClips[0]; var setRefClips = _refClips[1];
		var _activeRefIdx = useState(0); var activeRefIdx = _activeRefIdx[0]; var setActiveRefIdx = _activeRefIdx[1];
		var _genre = useState("Pop / Hip-Hop"); var genreTarget = _genre[0]; var setGenreTarget = _genre[1];
		var _wipClip = useState(null); var wipClip = _wipClip[0]; var setWipClip = _wipClip[1];
		var _lvlMatch = useState(true); var levelMatch = _lvlMatch[0]; var setLevelMatch = _lvlMatch[1];
		var _bouncing = useState(false); var bouncing = _bouncing[0]; var setBouncing = _bouncing[1];

		// Live Venue Ring-Out Hunt state
		var _rh = useState({ active: false, targetHz: 2500, startedAt: 0, elapsedSec: 0, locked: false, result: null });
		var ringHunt = _rh[0]; var setRingHunt = _rh[1];
		var _rhElapsed = useState(0); var rhElapsed = _rhElapsed[0]; var setRhElapsed = _rhElapsed[1];

		// Live meter DOM refs (updated directly from rAF for silky smooth 15fps meters without React thrash)
		var playerRef = useRef(null);
		var rtaCanvasRef = useRef(null);
		var stageCanvasRef = useRef(null);
		var sweepCanvasRef = useRef(null);
		var ladderCanvasRef = useRef(null);
		var refCanvasRef = useRef(null);
		var grBarRef = useRef(null);
		var grValRef = useRef(null);
		var phaseBarRef = useRef(null);
		var phaseValRef = useRef(null);
		var rmsValRef = useRef(null);
		var keyDebounceRef = useRef({});
		var pulseTimerRef = useRef(null);

		// Hydrate profile & optional custom library items once on mount
		useEffect(function () {
			var alive = true;
			if (C.loadProfile) {
				C.loadProfile().then(function (p) {
					if (!alive || !p) return;
					setProfile(p);
					if (p.settings && p.settings.difficulty && C.DIFFICULTY_CONFIG && C.DIFFICULTY_CONFIG[p.settings.difficulty]) {
						setDifficulty(p.settings.difficulty);
					}
				}).catch(function () {});
			}
			if (ns.api && typeof ns.api.json === "function") {
				ns.api.json("GET", "/api/library").then(function (res) {
					if (alive && res && Array.isArray(res.items)) {
						setLibItems(res.items.filter(function (it) { return it && it.kind !== "instrument"; }));
					}
				}).catch(function () {});
			}
			return function () { alive = false; };
		}, []);

		// Create/dispose coach audio player on mount/unmount
		useEffect(function () {
			if (!playerRef.current && C.createCoachPlayer) {
				playerRef.current = C.createCoachPlayer();
			}
			return function () {
				if (pulseTimerRef.current) {
					clearInterval(pulseTimerRef.current);
					pulseTimerRef.current = null;
				}
				if (playerRef.current) {
					playerRef.current.dispose();
					playerRef.current = null;
				}
			};
		}, []);

		useEffect(function () {
			if (playerRef.current) playerRef.current.setVolumeDb(volumeDb);
		}, [volumeDb]);

		// Persist progression helper
		var commitAttempt = useCallback(function (attempt) {
			if (!C.recordAttempt) return;
			setProfile(function (prev) {
				var next = C.recordAttempt(prev, attempt);
				if (C.saveProfile) {
					C.saveProfile(next).then(function (res) {
						setSyncStatus(res && res.synced ? "Saved" : "Local");
					}).catch(function () { setSyncStatus("Local"); });
				}
				if (C.logSession && (next.total % 5 === 0 || attempt.mode === "sweep" || attempt.mode === "unison" || attempt.mode === "ringout")) {
					C.logSession({
						mode: attempt.mode,
						skillKey: attempt.skillKey,
						correct: Boolean(attempt.correct),
						xp: next.xp,
						level: next.level,
						streak: next.streak,
						detail: attempt.detail || {}
					}).catch(function () {});
				}
				return next;
			});
		}, []);

		// Build current drill spec for SF.coach.renderDrill
		var buildCurrentDrillSpec = useCallback(function () {
			var srcBase = customClip ? { source: sourceId, customBuffer: customClip } : { source: sourceId };
			if (subview === "lessons") {
				var les = lessons[lessonIdx] || lessons[0] || { targets: [] };
				var tgt = (les.targets && les.targets[targetIdx]) || { freq: 1000, q: 2.2, mode: "peaking" };
				var gm = gainModes.find(function (m) { return m[0] === gainMode; }) || ["boost12", "", 12, false];
				return Object.assign({}, srcBase, {
					mode: "lesson",
					target: tgt,
					gainDb: gm[2],
					solo: Boolean(soloMode || gm[3]),
					bypassed: bypassed,
					durationSec: 2.4
				});
			}
			if (subview === "sweep") {
				return Object.assign({}, srcBase, {
					mode: "sweep",
					difficulty: difficulty,
					problemHz: sweepRound.trueHz,
					problemGainDb: sweepRound.problemGainDb,
					problemQ: sweepRound.problemQ,
					userHz: sweepRound.userHz,
					userQ: sweepRound.userQ,
					userBoostDb: sweepRound.boostDb,
					userCutDb: sweepRound.cutDb,
					stage: sweepRound.stage,
					solo: soloMode,
					bypassed: bypassed,
					durationSec: 2.4
				});
			}
			if (subview === "pitch") {
				var pLes = pitchLessons[pitchLessonIdx] || pitchLessons[0] || { steps: [] };
				var rootHz = C.noteToFreq ? C.noteToFreq(keySemi, keyOct) : 440;
				if (pLes.is_unison_lab) {
					return {
						mode: "pitch",
						style: "unison",
						rootHz: unisonRound.rootHz,
						targetHz: unisonRound.targetHz,
						userHz: unisonRound.userHz,
						timbre: noteTimbre,
						solo: soloMode,
						bypassed: bypassed,
						durationSec: 2.4
					};
				}
				var st = (pLes.steps && pLes.steps[pitchStepIdx]) || { semi: 0 };
				var tgtHz = rootHz * Math.pow(2, (st.semi || 0) / 12);
				return {
					mode: "pitch",
					style: pitchStyle,
					rootHz: rootHz,
					targetHz: tgtHz,
					timbre: noteTimbre,
					solo: soloMode,
					bypassed: bypassed,
					durationSec: 2.4
				};
			}
			if (subview === "quiz" && challenge) {
				if (quizMode === "freq") {
					return Object.assign({}, srcBase, {
						mode: "freq",
						targetFreq: challenge.targetFreq,
						gainDb: challenge.targetGainDb,
						q: challenge.targetQ,
						auditionMode: answered ? auditionMode : "target",
						guessHz: lastGuess,
						solo: soloMode,
						bypassed: bypassed,
						durationSec: 2.4
					});
				}
				if (quizMode === "level") {
					if (challenge.submode === "stem") {
						return {
							mode: "level",
							submode: "stem",
							targetStem: challenge.targetStem,
							targetStemDir: challenge.targetStemDir,
							stemDeltaDb: challenge.stemDeltaDb,
							auditionMode: answered ? auditionMode : "target",
							guessStem: Array.isArray(lastGuess) ? lastGuess[0] : null,
							guessStemDir: Array.isArray(lastGuess) ? lastGuess[1] : 1,
							solo: Boolean(soloMode && answered),
							bypassed: bypassed,
							durationSec: 2.4
						};
					}
					return Object.assign({}, srcBase, {
						mode: "level",
						submode: "delta",
						targetDeltaDb: challenge.targetDeltaDb,
						auditionMode: answered ? auditionMode : "target",
						guessDeltaDb: lastGuess,
						bypassed: bypassed,
						durationSec: 2.4
					});
				}
				if (quizMode === "dynamics") {
					return Object.assign({}, srcBase, {
						mode: "dynamics",
						source: customClip ? sourceId : "drums",
						targetDynId: challenge.targetDynId,
						auditionMode: answered ? auditionMode : "target",
						guessDynId: lastGuess,
						bypassed: bypassed,
						durationSec: 2.4
					});
				}
				if (quizMode === "spatial") {
					return Object.assign({}, srcBase, {
						mode: "spatial",
						targetSpatialId: challenge.targetSpatialId,
						auditionMode: answered ? auditionMode : "target",
						guessSpatialId: lastGuess,
						bypassed: bypassed,
						durationSec: 2.4
					});
				}
				if (quizMode === "artifacts") {
					return Object.assign({}, srcBase, {
						mode: "artifacts",
						targetArtifactId: challenge.targetArtifactId,
						snrDb: challenge.snrDb,
						auditionMode: answered ? auditionMode : "target",
						guessArtifactId: lastGuess,
						bypassed: bypassed,
						durationSec: 2.4
					});
				}
				var noteHz = (answered && auditionMode === "guess" && lastGuess !== null && C.noteToFreq)
					? C.noteToFreq(Number(lastGuess), challenge.targetNoteOctave || 4)
					: challenge.targetHz;
				return {
					mode: "note",
					freqHz: noteHz,
					timbre: noteTimbre,
					bypassed: bypassed,
					durationSec: 2.4
				};
			}
			if (subview === "refmatch") {
				return Object.assign({}, srcBase, {
					mode: "refmatch",
					wipClip: wipClip,
					refClips: refClips,
					activeRefIdx: activeRefIdx,
					showRef: bypassed,
					levelMatch: levelMatch,
					durationSec: 2.8
				});
			}
			return Object.assign({}, srcBase, { mode: "mix", durationSec: 2.4 });
		}, [
			subview, quizMode, difficulty, sourceId, noteTimbre, bypassed, soloMode, customClip,
			lessonIdx, targetIdx, gainMode, sweepRound, keySemi, keyOct, pitchLessonIdx, pitchStepIdx,
			pitchStyle, unisonRound, challenge, answered, auditionMode, lastGuess, wipClip, refClips,
			activeRefIdx, levelMatch, lessons, gainModes, pitchLessons
		]);

		// Re-render audio whenever drill parameters change while playing (debounced smoothly via microtask/effect)
		useEffect(function () {
			if (!isPlaying || subview === "ringhunt" || !playerRef.current || !C.renderDrill) return;
			var timer = setTimeout(function () {
				try {
					var rendered = C.renderDrill(buildCurrentDrillSpec(), { sampleRate: 44100, durationSec: 2.4, seed: 101 });
					if (playerRef.current) playerRef.current.update(rendered);
				} catch {}
			}, 45);
			return function () { clearTimeout(timer); };
		}, [isPlaying, subview, buildCurrentDrillSpec]);

		// Auto-Pulse A/B (1.6s) in EQ Lessons
		useEffect(function () {
			if (pulseTimerRef.current) {
				clearInterval(pulseTimerRef.current);
				pulseTimerRef.current = null;
			}
			if (autoPulse && subview === "lessons") {
				pulseTimerRef.current = setInterval(function () {
					setBypassed(function (b) { return !b; });
				}, 1600);
			}
			return function () {
				if (pulseTimerRef.current) {
					clearInterval(pulseTimerRef.current);
					pulseTimerRef.current = null;
				}
			};
		}, [autoPulse, subview]);

		// Live Ring-Out Hunt reaction timer
		useEffect(function () {
			if (!ringHunt.active || ringHunt.locked) return;
			var t = setInterval(function () {
				setRhElapsed(Math.max(0, (Date.now() - ringHunt.startedAt) / 1000));
			}, 200);
			return function () { clearInterval(t); };
		}, [ringHunt.active, ringHunt.locked, ringHunt.startedAt]);

		// Live meter loop (80 ms playing, 120 ms idle — zero synthetic jitter!)
		useEffect(function () {
			var timer = setInterval(function () {
				if (blindMode) return;
				var tel = playerRef.current ? playerRef.current.getTelemetry() : { playing: false, spectrum48: null, rmsDb: -90, grDb: 0, phaseCorr: 0 };
				drawRtaCanvas(rtaCanvasRef.current, tel.spectrum48, tel.playing);
				if (grBarRef.current) grBarRef.current.style.height = clamp((tel.grDb / 16.0) * 100, 0, 100) + "%";
				if (grValRef.current) grValRef.current.textContent = tel.grDb.toFixed(1) + " dB";
				if (phaseBarRef.current) {
					var corr = clamp(tel.phaseCorr, -1, 1);
					phaseBarRef.current.style.background = corr >= 0 ? "#22A7F0" : "#A855F7";
					phaseBarRef.current.style.left = (corr >= 0 ? 50 : (50 + corr * 50)) + "%";
					phaseBarRef.current.style.width = (Math.abs(corr) * 50) + "%";
				}
				if (phaseValRef.current) phaseValRef.current.textContent = (tel.phaseCorr >= 0 ? "+" : "") + tel.phaseCorr.toFixed(2);
				if (rmsValRef.current) rmsValRef.current.textContent = tel.rmsDb <= -80 ? "-∞ dB" : tel.rmsDb.toFixed(1) + " dB";
			}, isPlaying ? 80 : 120);
			return function () { clearInterval(timer); };
		}, [isPlaying, blindMode]);

		// Redraw sub-view canvases on state change
		var activeRefTarget = (function () {
			if (refClips.length > 0 && C.averageRefProfiles) {
				var avg = C.averageRefProfiles(refClips.map(function (c) { return c.profile; }));
				if (avg) return avg;
			}
			var g = genreCurves[genreTarget];
			return g ? Object.assign({ name: genreTarget }, g) : null;
		})();

		useEffect(function () {
			if (blindMode) return;
			if (subview === "lessons") {
				var les = lessons[lessonIdx] || lessons[0];
				var tgt = les && les.targets ? les.targets[targetIdx] : null;
				var gm = gainModes.find(function (m) { return m[0] === gainMode; }) || ["", "", 12, false];
				if (tgt) drawSpeakerStageCanvas(stageCanvasRef.current, tgt.freq, gm[2], tgt.mode === "highpass");
			} else if (subview === "sweep") {
				drawSweepCurveCanvas(sweepCanvasRef.current, sweepRound);
			} else if (subview === "pitch") {
				var pLes = pitchLessons[pitchLessonIdx] || pitchLessons[0];
				var rootHz = C.noteToFreq ? C.noteToFreq(keySemi, keyOct) : 440;
				if (pLes && pLes.is_unison_lab) {
					drawPitchLadderCanvas(ladderCanvasRef.current, {
						rootHz: unisonRound.rootHz,
						minHz: unisonRound.minHz,
						maxHz: unisonRound.maxHz,
						targetHz: unisonRound.targetHz,
						userHz: unisonRound.userHz,
						showTarget: unisonRound.locked
					});
				} else if (pLes) {
					var st = pLes.steps && pLes.steps[pitchStepIdx] ? pLes.steps[pitchStepIdx] : { semi: 0 };
					drawPitchLadderCanvas(ladderCanvasRef.current, {
						rootHz: rootHz,
						minHz: rootHz * 0.9,
						maxHz: rootHz * 2.15,
						targetHz: rootHz * Math.pow(2, (st.semi || 0) / 12),
						showTarget: true
					});
				}
			} else if (subview === "refmatch") {
				drawRefMatchCanvas(refCanvasRef.current, wipClip ? wipClip.profile : null, activeRefTarget);
			}
		}, [subview, blindMode, lessonIdx, targetIdx, gainMode, sweepRound, pitchLessonIdx, pitchStepIdx, keySemi, keyOct, unisonRound, wipClip, activeRefTarget, lessons, gainModes, pitchLessons]);

		// Actions
		var togglePlay = useCallback(function () {
			if (!playerRef.current || !C.renderDrill) return;
			if (isPlaying) {
				playerRef.current.stop();
				setIsPlaying(false);
				setAutoPulse(false);
			} else {
				try {
					var rendered = C.renderDrill(buildCurrentDrillSpec(), { sampleRate: 44100, durationSec: 2.4, seed: 101 });
					playerRef.current.setVolumeDb(volumeDb);
					playerRef.current.start(rendered);
					setIsPlaying(true);
				} catch (err) {
					setNotice("Audio render error: " + (err && err.message ? err.message : String(err)));
				}
			}
		}, [isPlaying, buildCurrentDrillSpec, volumeDb]);

		var handleDifficultyChange = useCallback(function (nextDiff) {
			setDifficulty(nextDiff);
			setProfile(function (prev) {
				var copy = C.normalizeProfile ? C.normalizeProfile(prev) : Object.assign({}, prev);
				copy.settings = Object.assign({}, copy.settings, { difficulty: nextDiff });
				if (C.saveProfile) C.saveProfile(copy).catch(function () {});
				return copy;
			});
			// Quirk #2 fixed: update sweep boost/cut immediately when changing difficulty!
			if (C.getSweepConfig) {
				var sc = C.getSweepConfig(nextDiff);
				setSweepRound(function (prev) {
					return Object.assign({}, prev, {
						boostDb: sc.boostDb,
						cutDb: sc.cutDb,
						problemGainDb: sc.problemGainDb,
						problemQ: sc.problemQ
					});
				});
			}
			if (subview === "quiz" && C.nextQuizItem) {
				setChallenge(C.nextQuizItem(quizMode, {
					difficulty: nextDiff,
					rangeFocus: rangeFocus,
					missCounts: profile.missCounts,
					levelSubmode: levelSubmode,
					spatialFocus: spatialFocus
				}));
				setLastGuess(null);
				setAnswered(false);
				setWhyOpen(false);
				setAuditionMode("target");
			}
		}, [subview, quizMode, rangeFocus, profile.missCounts, levelSubmode, spatialFocus]);

		var startNewQuizChallenge = useCallback(function (override) {
			if (!C.nextQuizItem) return;
			var o = override || {};
			var m = o.mode || quizMode;
			var item = C.nextQuizItem(m, {
				difficulty: o.difficulty || difficulty,
				rangeFocus: o.rangeFocus || rangeFocus,
				missCounts: profile.missCounts || {},
				levelSubmode: o.levelSubmode || levelSubmode,
				spatialFocus: o.spatialFocus || spatialFocus
			});
			setChallenge(item);
			setLastGuess(null);
			setAnswered(false);
			setWhyOpen(false);
			setAuditionMode("target");
			setBypassed(false);
			setSoloMode(false);
		}, [quizMode, difficulty, rangeFocus, profile.missCounts, levelSubmode, spatialFocus]);

		var handleQuizGuess = useCallback(function (guessVal) {
			if (!challenge || answered) return;
			var correct = C.isQuizGuessCorrect ? C.isQuizGuessCorrect(quizMode, challenge, guessVal) : false;
			setLastGuess(guessVal);
			setAnswered(true);
			setAuditionMode("target");
			var diag = C.buildWhyDiagnostic ? C.buildWhyDiagnostic(quizMode, challenge, guessVal) : { headline: correct ? "Correct!" : "Missed" };
			setNotice(diag.headline);
			commitAttempt({
				mode: quizMode,
				skillKey: challenge.skillKey || quizMode,
				correct: correct,
				bandFreq: challenge.targetFreq,
				detail: {
					targetFreq: challenge.targetFreq,
					guess: guessVal,
					headline: diag.headline
				}
			});
		}, [challenge, answered, quizMode, commitAttempt]);

		var handleLockSweep = useCallback(function () {
			// Quirk #3 duplicate-lock guard
			if (sweepRound.locked || !C.gradeSweep) return;
			var g = C.gradeSweep(sweepRound.userHz, sweepRound.trueHz, sweepRound.locked);
			setSweepRound(function (prev) { return Object.assign({}, prev, { locked: true, result: g }); });
			setNotice(g.label + " — Culprit was " + Math.round(g.trueHz) + " Hz (you: " + Math.round(g.userHz) + " Hz, " + g.octErr.toFixed(2) + " oct).");
			if (!g.duplicate) {
				commitAttempt({
					mode: "sweep",
					skillKey: "sweep:" + (sweepRound.mission ? sweepRound.mission.id : "full"),
					correct: g.correct,
					xpBonus: g.xpBonus,
					detail: { octErr: g.octErr, cents: g.cents, trueHz: g.trueHz, userHz: g.userHz }
				});
			}
		}, [sweepRound, commitAttempt]);

		var handleLockUnison = useCallback(function () {
			// Quirk #3 duplicate-lock guard
			if (unisonRound.locked || !C.gradeUnison) return;
			var g = C.gradeUnison(unisonRound.userHz, unisonRound.targetHz, unisonRound.locked);
			setUnisonRound(function (prev) { return Object.assign({}, prev, { locked: true, result: g }); });
			setNotice(g.label + " — " + g.centsErr.toFixed(1) + "¢ off (" + g.beatHz.toFixed(2) + " Hz beat).");
			if (!g.duplicate) {
				commitAttempt({
					mode: "unison",
					skillKey: "pitch:unison",
					correct: g.correct,
					xpBonus: g.xpBonus,
					detail: { centsErr: g.centsErr, beatHz: g.beatHz, trueHz: g.trueHz, userHz: g.userHz }
				});
			}
		}, [unisonRound, commitAttempt]);

		var markLessonComplete = useCallback(function (isPitch, idx) {
			setProfile(function (prev) {
				var p = C.normalizeProfile ? C.normalizeProfile(prev) : Object.assign({}, prev);
				var key = isPitch ? "completedPitchLessons" : "completedLessons";
				var list = Array.isArray(p[key]) ? p[key].slice() : [];
				if (list.indexOf(idx) < 0) {
					list.push(idx);
					p.xp = (p.xp || 0) + 15;
					p.level = C.computeLevelFromXp ? C.computeLevelFromXp(p.xp) : 1 + Math.floor(p.xp / 100);
				}
				p[key] = list;
				p.settings = Object.assign({}, p.settings, { [key]: list });
				if (C.saveProfile) C.saveProfile(p).catch(function () {});
				return p;
			});
			if (isPitch) setPitchLessonIdx(Math.min(pitchLessons.length - 1, idx + 1));
			else {
				setLessonIdx(Math.min(lessons.length - 1, idx + 1));
				setTargetIdx(0);
			}
		}, [lessons.length, pitchLessons.length]);

		var handleWhyAction = useCallback(function () {
			if (subview === "lessons") {
				var les = lessons[lessonIdx];
				var tgt = les && les.targets ? les.targets[targetIdx] : null;
				if (tgt) setNotice("★ WHY (" + tgt.label + "): " + tgt.cue);
				return;
			}
			if (subview === "sweep") {
				setSweepRound(function (prev) { return Object.assign({}, prev, { hintOpen: !prev.hintOpen }); });
				return;
			}
			if (subview === "pitch") {
				var pLes = pitchLessons[pitchLessonIdx];
				if (pLes && pLes.is_unison_lab) {
					setUnisonRound(function (prev) { return Object.assign({}, prev, { hintOpen: !prev.hintOpen }); });
				} else if (pLes && pLes.steps && pLes.steps[pitchStepIdx]) {
					var st = pLes.steps[pitchStepIdx];
					setNotice("★ PITCH WHY (" + st.label + "): " + st.cue);
				}
				return;
			}
			if (subview === "refmatch") {
				setNotice("★ See Mix Engineer Critique Notes on the right to compare your curve vs target.");
				return;
			}
			if (subview === "quiz") {
				if (!answered || lastGuess === null) {
					setNotice("★ Make a guess first — then press [W] ('Show Me Why') for Guess-vs-Actual audio!");
					return;
				}
				if (!whyOpen) {
					setWhyOpen(true);
					setAuditionMode("guess");
				} else {
					setAuditionMode(function (m) { return m === "guess" ? "target" : "guess"; });
				}
			}
		}, [subview, lessons, lessonIdx, targetIdx, pitchLessons, pitchLessonIdx, pitchStepIdx, answered, lastGuess, whyOpen]);

		// Ref & Custom File Upload (native decodeAudioData — fixes quirk #11 float32 WAV!)
		var handleUploadCustomSong = useCallback(async function (ev) {
			var file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
			if (!file || !C.decodeAudioFile) return;
			try {
				var aCtx = playerRef.current ? playerRef.current.getAudioContext() : null;
				var clip = await C.decodeAudioFile(file, aCtx);
				setCustomClip(clip);
				setNotice("Loaded custom track: " + clip.name + " (" + clip.durationSec.toFixed(1) + "s)");
			} catch (err) {
				setNotice("Decode failed: " + (err && err.message ? err.message : String(err)));
			}
			if (ev && ev.target) ev.target.value = "";
		}, []);

		var handleUploadRefs = useCallback(async function (ev) {
			var files = ev && ev.target && ev.target.files ? Array.from(ev.target.files) : [];
			if (files.length === 0 || !C.decodeAudioFile) return;
			try {
				var aCtx = playerRef.current ? playerRef.current.getAudioContext() : null;
				var loaded = [];
				for (var i = 0; i < files.length; i++) {
					loaded.push(await C.decodeAudioFile(files[i], aCtx));
				}
				setRefClips(function (prev) { return prev.concat(loaded); });
				setNotice("Added " + loaded.length + " reference track(s). Click any track chip to audition it on [B]!");
			} catch (err) {
				setNotice("Ref decode failed: " + (err && err.message ? err.message : String(err)));
			}
			if (ev && ev.target) ev.target.value = "";
		}, []);

		var handleUploadWip = useCallback(async function (ev) {
			var file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
			if (!file || !C.decodeAudioFile) return;
			try {
				var aCtx = playerRef.current ? playerRef.current.getAudioContext() : null;
				var clip = await C.decodeAudioFile(file, aCtx);
				setWipClip(clip);
				setNotice("Analyzed WIP mix: " + clip.name + " (" + clip.profile.rms_db + " dBFS, crest " + clip.profile.crest_db + " dB).");
			} catch (err) {
				setNotice("WIP decode failed: " + (err && err.message ? err.message : String(err)));
			}
			if (ev && ev.target) ev.target.value = "";
		}, []);

		var handleBounceConsoleMix = useCallback(async function () {
			if (!ctx || !ctx.engine || typeof ctx.engine.renderOffline !== "function") {
				setNotice("Console audio engine not available for offline bounce.");
				return;
			}
			setBouncing(true);
			try {
				var rendered = await ctx.engine.renderOffline({
					durationSec: 2.5,
					sampleRate: 44100,
					snapshot: ctx.snapshot,
					scene: ctx.acousticScene,
					listenerPos: ctx.listener || "foh",
					stripSources: ctx.stripSources || {},
					seed: 1337
				});
				var profileObj = C.analyzeClip ? C.analyzeClip(rendered.left, rendered.right, "Console 24-Ch Mix", rendered.sampleRate || 44100) : null;
				setWipClip({
					name: "Console 24-Ch Bounce (" + (ctx.listener || "foh").toUpperCase() + ")",
					left: rendered.left,
					right: rendered.right,
					sampleRate: rendered.sampleRate || 44100,
					durationSec: rendered.left.length / (rendered.sampleRate || 44100),
					profile: profileObj
				});
				setNotice("Bounced 24-channel console mix (" + (profileObj ? profileObj.rms_db + " dBFS" : "ready") + ") — comparing against " + (activeRefTarget ? activeRefTarget.name : "target") + "!");
			} catch (err) {
				setNotice("Console bounce failed: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBouncing(false);
			}
		}, [ctx, activeRefTarget]);

		// Live Venue Ring-Out Hunt actions
		var startRingOutDrill = useCallback(function () {
			if (!ctx || typeof ctx.applyControl !== "function") {
				setNotice("Mixer context unavailable.");
				return;
			}
			var hz = ringFreqs[Math.floor(Math.random() * ringFreqs.length)] || 2500;
			if (typeof ctx.setFeedbackHz === "function") ctx.setFeedbackHz(hz);
			if (typeof ctx.setRingDrillActive === "function") ctx.setRingDrillActive(true);
			ctx.applyControl({ control: "bus_mute", bus: "M1", mute: false }, "coach");
			ctx.applyControl({ control: "bus_fader", bus: "M1", db: 0 }, "coach");
			ctx.applyControl({ control: "mute", ch: 3, mute: false }, "coach");
			ctx.applyControl({ control: "send", ch: 3, bus: "M1", db: 2 }, "coach");
			ctx.applyControl({ control: "peq_in", ch: 3, enabled: true }, "coach");
			ctx.applyControl({ control: "peq_freq", ch: 3, band: 2, freq: hz }, "coach");
			ctx.applyControl({ control: "peq_gain", ch: 3, band: 2, gain: 4.5 }, "coach");
			ctx.applyControl({ control: "geq_in", bus: "M1", enabled: true }, "coach");
			var gIdx = typeof GEQ_FREQS !== "undefined" && Array.isArray(GEQ_FREQS) ? GEQ_FREQS.indexOf(hz) : -1;
			if (gIdx >= 0) ctx.applyControl({ control: "geq_band", bus: "M1", bandIdx: gIdx, hz: hz, db: 0 }, "coach");
			setRingHunt({ active: true, targetHz: hz, startedAt: Date.now(), elapsedSec: 0, locked: false, result: null });
			setRhElapsed(0);
			setNotice("LIVE RING-OUT ACTIVE! Hunt the ringing frequency and notch it on CH04 PEQ Band 2 or M1 GEQ.");
		}, [ctx, ringFreqs]);

		var checkRingOutDrill = useCallback(function () {
			if (!ringHunt.active || ringHunt.locked || !ctx || !ctx.snapshot) return;
			var strip = ctx.snapshot.strips && ctx.snapshot.strips[3];
			var band = strip && strip.peqBands ? strip.peqBands[2] : null;
			var m1Cuts = (ctx.snapshot.busMasters && ctx.snapshot.busMasters.M1 && ctx.snapshot.busMasters.M1.geqCuts) || {};
			// Find deepest M1 GEQ cut if user notched on GEQ instead of PEQ
			var bestGeqHz = band ? band.freq : 1000;
			var bestGeqDb = 0;
			Object.keys(m1Cuts).forEach(function (k) {
				var v = Number(m1Cuts[k]) || 0;
				if (v < bestGeqDb) {
					bestGeqDb = v;
					bestGeqHz = Number(k);
				}
			});
			var peqCut = band && strip.peqEnabled ? (Number(band.gain) || 0) : 0;
			var useGeq = bestGeqDb < peqCut;
			var guessHz = useGeq ? bestGeqHz : (band ? band.freq : 1000);
			var appliedCut = useGeq ? bestGeqDb : peqCut;
			var elapsed = Math.max(0, (Date.now() - ringHunt.startedAt) / 1000);
			var g = C.gradeRingOut ? C.gradeRingOut(guessHz, ringHunt.targetHz, appliedCut, elapsed, ringHunt.locked) : { correct: false, label: "Unavailable", octErr: 1, xpBonus: 0 };
			setRingHunt(function (prev) { return Object.assign({}, prev, { locked: true, elapsedSec: elapsed, result: g }); });
			setNotice(g.label + " — True ring: " + ringHunt.targetHz + " Hz | Your cut: " + Math.round(guessHz) + " Hz @ " + appliedCut.toFixed(1) + " dB (" + elapsed.toFixed(1) + "s)");
			if (typeof ctx.setRingDrillActive === "function") ctx.setRingDrillActive(false);
			if (!g.duplicate) {
				commitAttempt({
					mode: "ringout",
					skillKey: "ringout:" + ringHunt.targetHz,
					correct: g.correct,
					xpBonus: g.xpBonus,
					detail: { octErr: g.octErr, cutDb: appliedCut, elapsedSec: Number(elapsed.toFixed(1)), trueHz: ringHunt.targetHz, userHz: guessHz }
				});
			}
		}, [ringHunt, ctx, commitAttempt]);

		// Global scoped keyboard shortcuts (never hijack inputs or other tabs!)
		useEffect(function () {
			if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
			function onKeyDown(e) {
				if (ctx && ctx.activeTab && ctx.activeTab !== "coach") return;
				if (!e || e.metaKey || e.ctrlKey || e.altKey) return;
				var tgt = e.target;
				if (tgt && tgt.tagName) {
					var tn = tgt.tagName.toUpperCase();
					if (tn === "INPUT" || tn === "TEXTAREA" || tn === "SELECT" || tgt.isContentEditable) return;
				}
				var k = String(e.key || "").toLowerCase();
				var now = Date.now();
				if (now - (keyDebounceRef.current[k] || 0) < 120) return;
				keyDebounceRef.current[k] = now;

				if (e.code === "Space" || k === " ") {
					e.preventDefault();
					togglePlay();
				} else if (k === "b") {
					setAutoPulse(false);
					setBypassed(function (b) { return !b; });
				} else if (k === "h") {
					setBlindMode(function (b) { return !b; });
				} else if (k === "s") {
					setSoloMode(function (s) { return !s; });
				} else if (k === "w") {
					handleWhyAction();
				} else if (k === "enter") {
					if (subview === "sweep" && !sweepRound.locked) handleLockSweep();
					else if (subview === "pitch" && pitchLessons[pitchLessonIdx] && pitchLessons[pitchLessonIdx].is_unison_lab && !unisonRound.locked) handleLockUnison();
					else if (subview === "quiz" && answered) startNewQuizChallenge();
				}
			}
			window.addEventListener("keydown", onKeyDown);
			return function () { window.removeEventListener("keydown", onKeyDown); };
		}, [ctx, subview, sweepRound.locked, unisonRound.locked, pitchLessonIdx, pitchLessons, answered, togglePlay, handleWhyAction, handleLockSweep, handleLockUnison, startNewQuizChallenge]);

		// Derived displays
		var accPct = profile.total > 0 ? Math.round((profile.correct / profile.total) * 100) : 0;
		var isPitchContext = subview === "pitch" || (subview === "quiz" && quizMode === "note");
		var weakInfo = C.getActiveFreqPool ? C.getActiveFreqPool(rangeFocus, profile.missCounts) : { weakCount: 0 };
		var dueSkills = C.getDueSkills ? C.getDueSkills(profile) : [];

		// ---- Render Subviews ----
		function renderLessons() {
			var les = lessons[lessonIdx] || lessons[0] || { title: "", goal: "", targets: [] };
			var curT = (les.targets && les.targets[targetIdx]) || { freq: 1000, q: 2.2, mode: "peaking", label: "", cue: "" };
			var isHpf = curT.mode === "highpass";
			var completed = Array.isArray(profile.completedLessons) ? profile.completedLessons : [];
			return rJs("div", { className: "sf-co-grid-side" }, [
				rJs("div", { className: "sf-co-card space-y-2" }, [
					rJs("div", { className: "sf-co-between" }, [
						rJ("span", { className: "sf-co-subhead", children: "EQ Curriculum" }),
						rJ("span", { className: "sf-co-mono text-[11px] text-[#10B981]", children: completed.length + "/" + lessons.length + " DONE" })
					]),
					rJ("div", {
						className: "space-y-1.5",
						children: lessons.map(function (l, idx) {
							var done = completed.indexOf(idx) >= 0;
							return rJs("button", {
								type: "button",
								className: "sf-co-list-item" + (idx === lessonIdx ? " is-active" : ""),
								onClick: function () { setLessonIdx(idx); setTargetIdx(0); },
								children: [
									rJ("span", { className: "truncate", children: (done ? "✓ " : "") + l.title }),
									rJ("span", { className: "sf-co-mono text-[10px] text-[#64748B]", children: l.targets.length })
								]
							}, idx);
						})
					}),
					rJs("label", {
						className: "sf-co-btn w-full justify-center mt-2",
						children: [
							rIcon("Upload"),
							rJ("span", { children: customClip ? "Replace Custom Song" : "Load Custom Song" }),
							rJ("input", { type: "file", accept: "audio/*", style: { display: "none" }, onChange: handleUploadCustomSong })
						]
					}),
					customClip && rJs("div", { className: "sf-co-between text-[11px] text-[#7DD3FC]" }, [
						rJ("span", { className: "truncate", children: customClip.name }),
						rJ("button", { type: "button", className: "underline", onClick: function () { setCustomClip(null); }, children: "Clear" })
					])
				], "les-nav"),
				rJs("div", { className: "sf-co-card space-y-3" }, [
					rJs("div", { className: "sf-co-between" }, [
						rJs("div", {}, [
							rJ("div", { className: "sf-co-title", children: les.title }),
							rJ("div", { className: "sf-co-muted mt-0.5", children: les.goal })
						]),
						rJ("button", {
							type: "button",
							className: "sf-co-btn is-ok",
							onClick: function () { markLessonComplete(false, lessonIdx); },
							children: "Complete & Next"
						})
					]),
					rJ("div", {
						className: "sf-co-row",
						children: (les.targets || []).map(function (t, ti) {
							return rJ("button", {
								type: "button",
								className: "sf-co-btn" + (ti === targetIdx ? " is-active" : ""),
								onClick: function () { setTargetIdx(ti); },
								children: t.label
							}, ti);
						})
					}),
					rJs("div", { className: "sf-co-inset space-y-2" }, [
						rJs("div", { className: "sf-co-between" }, [
							rJ("span", { className: "sf-co-subhead", children: isHpf ? "High-Pass Filter Target (Quirk #13 Clean Mode)" : "Taste the Spice Gain Mode" }),
							isHpf && rJ("span", { className: "sf-co-pill text-[#FDE68A]", children: soloMode ? "SOLO: Removed Sub (<" + curT.freq + " Hz)" : "HPF Active: " + curT.freq + " Hz @ 12 dB/oct" })
						]),
						rJ("div", {
							className: "sf-co-row",
							children: gainModes.map(function (gm) {
								var disabledNonSolo = isHpf && !gm[3];
								var isSel = gainMode === gm[0] && (!gm[3] || soloMode);
								return rJ("button", {
									type: "button",
									disabled: disabledNonSolo,
									className: "sf-co-btn" + (isSel ? (gm[3] ? " is-purple" : " is-active") : ""),
									onClick: function () {
										setGainMode(gm[0]);
										setSoloMode(Boolean(gm[3]));
									},
									children: gm[1]
								}, gm[0]);
							})
						}),
						rJs("div", { className: "sf-co-row" }, [
							rJ("button", {
								type: "button",
								className: "sf-co-btn" + (autoPulse ? " is-warn" : ""),
								onClick: function () { setAutoPulse(function (v) { return !v; }); },
								children: autoPulse ? "Stop Auto-Pulse A/B (1.6s)" : "Start Auto-Pulse A/B (1.6s)"
							}),
							rJ("span", { className: "sf-co-muted", children: "Cue: " + curT.cue })
						])
					]),
					rJs("div", { className: "sf-co-inset" }, [
						rJ("div", { className: "sf-co-subhead mb-1.5", children: "2D Virtual Speaker Stage (Pitch = Height, Low = Larger Sphere)" }),
						blindMode
							? rJ("div", { className: "sf-co-blind-box", children: "BLIND LISTENING MODE [H]" })
							: rJ("canvas", { ref: stageCanvasRef, width: 640, height: 170, style: { width: "100%", height: "170px", borderRadius: "6px" } })
					])
				], "les-main")
			]);
		}

		function renderSweep() {
			var hint = C.getSweepHint ? C.getSweepHint(sweepRound.userHz, sweepRound.trueHz) : { text: "" };
			return rJs("div", { className: "sf-co-card space-y-3" }, [
				rJs("div", { className: "sf-co-between" }, [
					rJ("div", { className: "sf-co-row", children: sweepMissions.map(function (m, idx) {
						return rJ("button", {
							type: "button",
							className: "sf-co-btn" + (sweepRound.missionIdx === idx ? " is-active" : ""),
							onClick: function () {
								if (C.createSweepRound) setSweepRound(C.createSweepRound(idx, difficulty));
							},
							children: m.label
						}, m.id);
					}) }),
					rJ("button", {
						type: "button",
						className: "sf-co-btn",
						onClick: function () {
							if (C.createSweepRound) setSweepRound(C.createSweepRound(sweepRound.missionIdx, difficulty));
						},
						children: [rIcon("RefreshCw"), " New Round"]
					})
				]),
				rJ("div", { className: "sf-co-muted", children: (sweepRound.mission && sweepRound.mission.symptom) || "" }),
				rJs("div", { className: "sf-co-row" }, [
					rJ("button", {
						type: "button",
						className: "sf-co-btn" + (sweepRound.stage === "boost" ? " is-active" : ""),
						onClick: function () { setSweepRound(function (p) { return Object.assign({}, p, { stage: "boost" }); }); },
						children: "1. Boost & Sweep (+" + sweepRound.boostDb + " dB)"
					}),
					rJ("button", {
						type: "button",
						className: "sf-co-btn" + (sweepRound.stage === "cut" ? " is-ok" : ""),
						onClick: function () { setSweepRound(function (p) { return Object.assign({}, p, { stage: "cut" }); }); },
						children: "2. Flip to Cut (" + sweepRound.cutDb + " dB)"
					}),
					rJ("button", {
						type: "button",
						className: "sf-co-btn" + (sweepRound.stage === "problem_only" ? " is-purple" : ""),
						onClick: function () { setSweepRound(function (p) { return Object.assign({}, p, { stage: "problem_only" }); }); },
						children: "3. Problem Only"
					}),
					rJ("button", {
						type: "button",
						className: "sf-co-btn" + (sweepRound.hintOpen ? " is-warn" : ""),
						onClick: function () { setSweepRound(function (p) { return Object.assign({}, p, { hintOpen: !p.hintOpen }); }); },
						children: "Hint [W]"
					})
				]),
				rJs("div", { className: "sf-co-inset space-y-2" }, [
					rJs("div", { className: "sf-co-between" }, [
						rJ("span", { className: "sf-co-mono text-sm font-bold text-[#7DD3FC]", children: "Bell: " + (C.formatFreq ? C.formatFreq(sweepRound.userHz) : Math.round(sweepRound.userHz) + " Hz") }),
						rJ("span", { className: "sf-co-mono text-[11px] text-[#94A3B8]", children: "Tier Problem: +" + sweepRound.problemGainDb + " dB / Q=" + sweepRound.problemQ })
					]),
					rJ("input", {
						type: "range",
						min: 0,
						max: 1000,
						value: sweepRound.userPos,
						className: "sf-co-slider",
						"aria-label": "Sweep frequency",
						onChange: function (e) {
							var pos = Number(e.target.value);
							var hz = C.sliderPosToHz ? C.sliderPosToHz(pos, 35, 14000) : 1000;
							setSweepRound(function (p) { return Object.assign({}, p, { userPos: pos, userHz: Number(hz.toFixed(1)) }); });
						}
					}),
					sweepRound.hintOpen && rJ("div", { className: "sf-co-why text-xs", children: hint.text })
				]),
				blindMode && !sweepRound.locked
					? rJ("div", { className: "sf-co-blind-box", children: "CURVE MASKED IN BLIND MODE [H] — LOCK IN TO REVEAL" })
					: rJ("canvas", { ref: sweepCanvasRef, width: 760, height: 190, style: { width: "100%", height: "190px", borderRadius: "8px", border: "1px solid #1E2636" } }),
				rJs("div", { className: "sf-co-row" }, [
					rJ("button", {
						type: "button",
						"data-testid": "coach-sweep-lock",
						disabled: sweepRound.locked,
						className: "sf-co-btn is-ok",
						onClick: handleLockSweep,
						children: sweepRound.locked ? "Locked & Scored" : "Lock In & Check Sweep [Enter]"
					}),
					sweepRound.locked && rJ("button", {
						type: "button",
						className: "sf-co-btn is-purple",
						onClick: function () {
							var pos = C.hzToSliderPos ? C.hzToSliderPos(sweepRound.trueHz, 35, 14000) : 500;
							setSweepRound(function (p) { return Object.assign({}, p, { userHz: p.trueHz, userPos: pos, stage: "cut" }); });
						},
						children: "Snap to Exact Culprit"
					}),
					sweepRound.result && rJ("span", {
						className: "sf-co-pill",
						style: { borderColor: sweepRound.result.color, color: sweepRound.result.color },
						children: sweepRound.result.label + " · " + sweepRound.result.octErr.toFixed(2) + " oct (" + sweepRound.result.cents + "¢)"
					})
				])
			]);
		}

		function renderPitch() {
			var pLes = pitchLessons[pitchLessonIdx] || pitchLessons[0] || { steps: [] };
			var isUnison = Boolean(pLes.is_unison_lab);
			var completed = Array.isArray(profile.completedPitchLessons) ? profile.completedPitchLessons : [];
			var uniHint = C.getUnisonHint ? C.getUnisonHint(unisonRound.userHz, unisonRound.targetHz) : { text: "" };
			var rootHz = C.noteToFreq ? C.noteToFreq(keySemi, keyOct) : 440;

			return rJs("div", { className: "sf-co-grid-side" }, [
				rJs("div", { className: "sf-co-card space-y-2" }, [
					rJs("div", { className: "sf-co-between" }, [
						rJ("span", { className: "sf-co-subhead", children: "Pitch Lessons" }),
						rJ("span", { className: "sf-co-mono text-[11px] text-[#10B981]", children: completed.length + "/" + pitchLessons.length + " DONE" })
					]),
					rJ("div", {
						className: "space-y-1.5",
						children: pitchLessons.map(function (pl, idx) {
							var done = completed.indexOf(idx) >= 0;
							return rJ("button", {
								type: "button",
								className: "sf-co-list-item" + (idx === pitchLessonIdx ? " is-active" : ""),
								onClick: function () { setPitchLessonIdx(idx); setPitchStepIdx(0); },
								children: (done ? "✓ " : "") + pl.title
							}, pl.id);
						})
					}),
					rJs("div", { className: "sf-co-inset space-y-2 mt-2" }, [
						rJ("div", { className: "sf-co-subhead", children: "Key Center & Octave" }),
						rJ("div", {
							className: "sf-co-grid-6",
							children: chromNotes.map(function (cn) {
								return rJ("button", {
									type: "button",
									className: "sf-co-btn justify-center px-1" + (keySemi === cn.semi ? " is-active" : ""),
									onClick: function () {
										setKeySemi(cn.semi);
										if (C.createUnisonRound) setUnisonRound(C.createUnisonRound(cn.semi, keyOct, difficulty));
									},
									children: cn.short
								}, cn.semi);
							})
						}),
						rJ("div", { className: "sf-co-row" }, [3, 4].map(function (oct) {
							return rJ("button", {
								type: "button",
								className: "sf-co-btn" + (keyOct === oct ? " is-purple" : ""),
								onClick: function () {
									setKeyOct(oct);
									if (C.createUnisonRound) setUnisonRound(C.createUnisonRound(keySemi, oct, difficulty));
								},
								children: "OCT " + oct
							}, oct);
						}))
					])
				], "pitch-nav"),
				rJs("div", { className: "sf-co-card space-y-3" }, [
					rJs("div", { className: "sf-co-between" }, [
						rJs("div", {}, [
							rJ("div", { className: "sf-co-title", children: pLes.title }),
							rJ("div", { className: "sf-co-muted mt-0.5", children: pLes.goal })
						]),
						!isUnison && rJ("button", {
							type: "button",
							className: "sf-co-btn is-ok",
							onClick: function () { markLessonComplete(true, pitchLessonIdx); },
							children: "Complete & Next"
						})
					]),
					!isUnison ? rJs("div", { className: "space-y-3" }, [
						rJ("div", { className: "sf-co-row" }, (pLes.steps || []).map(function (st, si) {
							return rJ("button", {
								type: "button",
								className: "sf-co-btn" + (si === pitchStepIdx ? " is-active" : ""),
								onClick: function () { setPitchStepIdx(si); },
								children: st.label
							}, si);
						})),
						rJ("div", { className: "sf-co-row" }, [
							["melodic", "Melodic (Root→Target)"],
							["harmonic", "Harmonic (Stacked)"],
							["target_only", "Target Only [S]"]
						].map(function (pair) {
							return rJ("button", {
								type: "button",
								className: "sf-co-btn" + (pitchStyle === pair[0] ? " is-purple" : ""),
								onClick: function () { setPitchStyle(pair[0]); },
								children: pair[1]
							}, pair[0]);
						})),
						(pLes.steps && pLes.steps[pitchStepIdx]) && rJ("div", {
							className: "sf-co-inset sf-co-muted",
							children: "Cue (" + (rootHz * Math.pow(2, pLes.steps[pitchStepIdx].semi / 12)).toFixed(1) + " Hz): " + pLes.steps[pitchStepIdx].cue
						})
					]) : rJs("div", { className: "space-y-3" }, [
						rJs("div", { className: "sf-co-between" }, [
							rJ("span", { className: "sf-co-mono text-sm font-bold text-[#7DD3FC]", children: "Your Pitch: " + unisonRound.userHz.toFixed(1) + " Hz" }),
							rJs("div", { className: "sf-co-row" }, [
								rJ("button", {
									type: "button",
									className: "sf-co-btn" + (unisonRound.hintOpen ? " is-warn" : ""),
									onClick: function () { setUnisonRound(function (p) { return Object.assign({}, p, { hintOpen: !p.hintOpen }); }); },
									children: "Beat Hint [W]"
								}),
								rJ("button", {
									type: "button",
									className: "sf-co-btn",
									onClick: function () {
										if (C.createUnisonRound) setUnisonRound(C.createUnisonRound(keySemi, keyOct, difficulty));
									},
									children: "New Target"
								})
							])
						]),
						rJ("input", {
							type: "range",
							min: 0,
							max: 1000,
							value: unisonRound.userPos,
							className: "sf-co-slider",
							"aria-label": "Unison pitch tuner",
							onChange: function (e) {
								var pos = Number(e.target.value);
								var hz = C.sliderPosToHz ? C.sliderPosToHz(pos, unisonRound.minHz, unisonRound.maxHz) : unisonRound.rootHz;
								setUnisonRound(function (p) { return Object.assign({}, p, { userPos: pos, userHz: Number(hz.toFixed(2)) }); });
							}
						}),
						unisonRound.hintOpen && rJ("div", { className: "sf-co-why text-xs", children: uniHint.text }),
						rJs("div", { className: "sf-co-row" }, [
							rJ("button", {
								type: "button",
								"data-testid": "coach-unison-lock",
								disabled: unisonRound.locked,
								className: "sf-co-btn is-ok",
								onClick: handleLockUnison,
								children: unisonRound.locked ? "Locked & Scored" : "Lock In Unison [Enter]"
							}),
							unisonRound.locked && rJ("button", {
								type: "button",
								className: "sf-co-btn is-purple",
								onClick: function () {
									var pos = C.hzToSliderPos ? C.hzToSliderPos(unisonRound.targetHz, unisonRound.minHz, unisonRound.maxHz) : 500;
									setUnisonRound(function (p) { return Object.assign({}, p, { userHz: p.targetHz, userPos: pos }); });
								},
								children: "Snap to Exact Unison"
							}),
							unisonRound.result && rJ("span", {
								className: "sf-co-pill",
								style: { borderColor: unisonRound.result.color, color: unisonRound.result.color },
								children: unisonRound.result.label + " · " + unisonRound.result.centsErr.toFixed(1) + "¢"
							})
						])
					]),
					blindMode && isUnison && !unisonRound.locked
						? rJ("div", { className: "sf-co-blind-box", children: "LADDER MASKED IN BLIND MODE [H] — LOCK TO REVEAL" })
						: rJ("canvas", { ref: ladderCanvasRef, width: 640, height: 185, style: { width: "100%", height: "185px", borderRadius: "8px", border: "1px solid #1E2636" } })
				], "pitch-main")
			]);
		}

		function renderQuiz() {
			var options = [];
			if (quizMode === "freq") {
				var poolSet = challenge && Array.isArray(challenge.poolFreqs) ? challenge.poolFreqs : null;
				options = isoBands.map(function (b) {
					var misses = Number((profile.missCounts && (profile.missCounts[b.freq] || profile.missCounts[String(b.freq)])) || 0);
					var disabled = poolSet && poolSet.indexOf(b.freq) < 0 && !answered;
					return {
						value: b.freq,
						label: b.label + (misses > 0 ? " • " + misses + "x" : ""),
						sub: b.zone + " — " + b.vowel,
						isTarget: challenge && Number(challenge.targetFreq) === b.freq,
						isGuess: lastGuess !== null && Number(lastGuess) === b.freq,
						disabled: disabled
					};
				});
			} else if (quizMode === "level") {
				if (levelSubmode === "delta") {
					var dOpts = (challenge && challenge.options) || [-4, -2, -1, 1, 2, 4];
					options = dOpts.map(function (d) {
						return {
							value: d,
							label: (d > 0 ? "+" : "") + d.toFixed(1) + " dB",
							sub: d > 0 ? "Louder / Forward" : "Softer / Recessed",
							isTarget: challenge && Math.abs(Number(challenge.targetDeltaDb) - d) < 1e-4,
							isGuess: lastGuess !== null && Math.abs(Number(lastGuess) - d) < 1e-4
						};
					});
				} else {
					stemDefs.forEach(function (st) {
						[1, -1].forEach(function (dir) {
							options.push({
								value: [st[0], dir],
								label: st[1] + (dir > 0 ? " (+Forward)" : " (-Recessed)"),
								sub: dir > 0 ? "Boosted in mix" : "Pulled back in mix",
								isTarget: challenge && challenge.targetStem === st[0] && challenge.targetStemDir === dir,
								isGuess: Array.isArray(lastGuess) && lastGuess[0] === st[0] && lastGuess[1] === dir
							});
						});
					});
				}
			} else if (quizMode === "dynamics") {
				options = dynProfiles.map(function (p) {
					return {
						value: p.id,
						label: p.label,
						sub: p.tag,
						isTarget: challenge && challenge.targetDynId === p.id,
						isGuess: lastGuess === p.id
					};
				});
			} else if (quizMode === "spatial") {
				var spList = spatialFocus === "all" ? spatialOpts : spatialOpts.filter(function (o) { return o.cat === spatialFocus; });
				options = spList.map(function (o) {
					return {
						value: o.id,
						label: o.label,
						sub: o.sub,
						isTarget: challenge && challenge.targetSpatialId === o.id,
						isGuess: lastGuess === o.id
					};
				});
			} else if (quizMode === "artifacts") {
				options = artifactOpts.map(function (a) {
					return {
						value: a.id,
						label: a.label,
						sub: a.tag,
						isTarget: challenge && challenge.targetArtifactId === a.id,
						isGuess: lastGuess === a.id
					};
				});
			} else {
				options = chromNotes.map(function (cn) {
					var disabledNote = difficulty === "novice" && !cn.natural && !answered;
					return {
						value: cn.semi,
						label: cn.name,
						sub: difficulty === "master" ? "C3–B5" : "Oct 4",
						isTarget: challenge && Number(challenge.targetNoteSemi) === cn.semi,
						isGuess: lastGuess !== null && Number(lastGuess) === cn.semi,
						disabled: disabledNote
					};
				});
			}

			var whyDiag = (answered && whyOpen && C.buildWhyDiagnostic)
				? C.buildWhyDiagnostic(quizMode, challenge, lastGuess)
				: null;

			return rJs("div", { className: "sf-co-card space-y-3" }, [
				rJs("div", { className: "sf-co-between" }, [
					rJ("div", { className: "sf-co-row" }, QUIZ_MODES.map(function (qm) {
						return rJ("button", {
							type: "button",
							className: "sf-co-btn" + (quizMode === qm.id ? " is-active" : ""),
							onClick: function () {
								setQuizMode(qm.id);
								startNewQuizChallenge({ mode: qm.id });
							},
							children: qm.label
						}, qm.id);
					})),
					rJ("button", {
						type: "button",
						className: "sf-co-btn is-ok",
						onClick: function () { startNewQuizChallenge(); },
						children: answered ? "Next Challenge [Enter]" : "New Challenge"
					})
				]),
				quizMode === "freq" && rJ("div", { className: "sf-co-row" }, rangePresets.map(function (rp) {
					var lbl = rp[0] === "weak" ? "Weak Spots ★ (" + weakInfo.weakCount + ")" : rp[1];
					return rJ("button", {
						type: "button",
						className: "sf-co-btn" + (rangeFocus === rp[0] ? " is-purple" : ""),
						onClick: function () {
							setRangeFocus(rp[0]);
							startNewQuizChallenge({ mode: "freq", rangeFocus: rp[0] });
						},
						children: lbl
					}, rp[0]);
				})),
				quizMode === "level" && rJ("div", { className: "sf-co-row" }, [
					["delta", "Master Gain Shift (±dB)"],
					["stem", "4-Stem Mix Balance"]
				].map(function (sm) {
					return rJ("button", {
						type: "button",
						className: "sf-co-btn" + (levelSubmode === sm[0] ? " is-purple" : ""),
						onClick: function () {
							setLevelSubmode(sm[0]);
							startNewQuizChallenge({ mode: "level", levelSubmode: sm[0] });
						},
						children: sm[1]
					}, sm[0]);
				})),
				quizMode === "spatial" && rJ("div", { className: "sf-co-row" }, SPATIAL_FILTERS.map(function (sf) {
					return rJ("button", {
						type: "button",
						className: "sf-co-btn" + (spatialFocus === sf.id ? " is-purple" : ""),
						onClick: function () {
							setSpatialFocus(sf.id);
							startNewQuizChallenge({ mode: "spatial", spatialFocus: sf.id });
						},
						children: sf.label
					}, sf.id);
				})),
				quizMode === "dynamics" && rJ("div", { className: "sf-co-muted", children: "Auto Makeup Gain: ON — watch the purple GR bar bounce on drum hits (or press [H] to hide)." }),
				quizMode === "note" && rJ("div", { className: "sf-co-muted", children: "Press [B] anytime for A4 = 440 Hz reference pitch." }),
				rJ("div", {
					className: "sf-co-ans-grid",
					children: options.map(function (opt, idx) {
						var cls = "sf-co-ans-tile";
						if (answered) {
							if (opt.isTarget) cls += " is-target";
							else if (opt.isGuess) cls += " is-wrong";
						}
						return rJs("button", {
							type: "button",
							"data-testid": "coach-answer-" + idx,
							disabled: Boolean(answered || opt.disabled),
							className: cls,
							onClick: function () { handleQuizGuess(opt.value); },
							children: [
								rJ("span", { className: "text-xs font-bold", children: opt.label }),
								rJ("span", { className: "text-[10.5px] text-[#94A3B8]", children: opt.sub })
							]
						}, idx);
					})
				}),
				answered && rJs("div", { className: "sf-co-row" }, [
					rJ("button", {
						type: "button",
						className: "sf-co-btn is-purple",
						onClick: handleWhyAction,
						children: whyOpen ? "Flip Guess ↔ Actual Audio [W]" : "Show Me Why [W]"
					}),
					whyOpen && rJs("div", { className: "sf-co-row" }, [
						rJ("button", {
							type: "button",
							className: "sf-co-btn" + (auditionMode === "guess" ? " is-purple" : ""),
							onClick: function () { setAuditionMode("guess"); },
							children: "Audition YOUR GUESS"
						}),
						rJ("button", {
							type: "button",
							className: "sf-co-btn" + (auditionMode === "target" ? " is-active" : ""),
							onClick: function () { setAuditionMode("target"); },
							children: "Audition ACTUAL"
						})
					])
				]),
				whyDiag && rJs("div", { className: "sf-co-why space-y-1" }, [
					rJ("div", { className: "text-xs font-bold text-[#F3E8FF]", children: whyDiag.headline }),
					rJ("div", { className: "text-xs text-[#CBD5E1]", children: whyDiag.detail })
				])
			]);
		}

		function renderRefMatch() {
			var critique = (wipClip && activeRefTarget && C.buildRefCritique)
				? C.buildRefCritique(wipClip.profile, activeRefTarget)
				: { notes: [], bandDeltas: [], crestDelta: 0, widthDelta: 0, phaseWarning: false };

			return rJs("div", { className: "sf-co-grid-2" }, [
				rJs("div", { className: "sf-co-card space-y-3" }, [
					rJs("div", { className: "sf-co-between" }, [
						rJ("span", { className: "sf-co-title", children: "Reference & Mix Tonal Curve" }),
						rJ("button", {
							type: "button",
							className: "sf-co-btn" + (levelMatch ? " is-ok" : ""),
							onClick: function () { setLevelMatch(function (v) { return !v; }); },
							children: "Level Match 0.18 RMS: " + (levelMatch ? "ON" : "OFF")
						})
					]),
					rJs("div", { className: "sf-co-row" }, [
						rJs("label", {
							className: "sf-co-btn is-active",
							children: [
								rIcon("Upload"),
								rJ("span", { children: "Upload WIP Track" }),
								rJ("input", { type: "file", accept: "audio/*", style: { display: "none" }, onChange: handleUploadWip })
							]
						}),
						rJ("button", {
							type: "button",
							"data-testid": "coach-bounce-mix",
							disabled: bouncing,
							className: "sf-co-btn is-ok",
							onClick: handleBounceConsoleMix,
							children: bouncing ? "Bouncing 24-Ch…" : "Bounce Current 24-Ch Console Mix"
						}),
						rJs("label", {
							className: "sf-co-btn is-purple",
							children: [
								rIcon("Upload"),
								rJ("span", { children: "Add Ref Track(s)" }),
								rJ("input", { type: "file", multiple: true, accept: "audio/*", style: { display: "none" }, onChange: handleUploadRefs })
							]
						}),
						refClips.length > 0 && rJ("button", {
							type: "button",
							className: "sf-co-btn is-bad",
							onClick: function () { setRefClips([]); setActiveRefIdx(0); },
							children: "Clear Refs"
						})
					]),
					rJ("div", { className: "sf-co-row" }, Object.keys(genreCurves).map(function (gk) {
						return rJ("button", {
							type: "button",
							className: "sf-co-btn" + (refClips.length === 0 && genreTarget === gk ? " is-purple" : ""),
							onClick: function () { setRefClips([]); setGenreTarget(gk); },
							children: gk
						}, gk);
					})),
					refClips.length > 0 && rJs("div", { className: "sf-co-row" }, [
						rJ("span", { className: "sf-co-muted", children: "Audition Ref [B]:" }),
						refClips.map(function (rc, idx) {
							return rJ("button", {
								type: "button",
								className: "sf-co-btn" + (activeRefIdx === idx ? " is-purple" : ""),
								onClick: function () { setActiveRefIdx(idx); },
								children: (idx + 1) + ". " + rc.name
							}, idx);
						})
					]),
					blindMode
						? rJ("div", { className: "sf-co-blind-box", style: { minHeight: "200px" }, children: "TONAL CURVE MASKED IN BLIND MODE [H]" })
						: rJ("canvas", { ref: refCanvasRef, width: 640, height: 210, style: { width: "100%", height: "210px", borderRadius: "8px", border: "1px solid #1E2636" } }),
					rJs("div", { className: "sf-co-between text-[11px] sf-co-mono" }, [
						rJ("span", { className: "text-[#7DD3FC]", children: "━ WIP: " + (wipClip ? wipClip.name : "Upload or Bounce Mix") }),
						rJ("span", { className: "text-[#D8B4FE]", children: "┅ TARGET: " + (activeRefTarget ? activeRefTarget.name : "None") })
					])
				], "ref-left"),
				rJs("div", { className: "sf-co-card space-y-3" }, [
					rJ("div", { className: "sf-co-title", children: "Spatial Telemetry & Mix Engineer Notes" }),
					wipClip && wipClip.profile ? rJ("div", { className: "sf-co-grid-2-eq sf-co-mono text-[11px]" }, [
						["RMS", wipClip.profile.rms_db + " dBFS"],
						["Crest", wipClip.profile.crest_db + " dB"],
						["Stereo Width", wipClip.profile.width_pct + "%"],
						["Phase Corr", (wipClip.profile.corr >= 0 ? "+" : "") + wipClip.profile.corr]
					].map(function (kv) {
						return rJs("div", { className: "sf-co-inset sf-co-between" }, [
							rJ("span", { className: "text-[#94A3B8]", children: kv[0] }),
							rJ("span", { className: "font-bold text-[#F8FAFC]", children: kv[1] })
						], kv[0]);
					})) : rJ("div", { className: "sf-co-inset sf-co-muted", children: "Upload a WIP audio file (WAV float32/int, MP3, FLAC, M4A, OGG) or bounce the live 24-ch console mix." }),
					critique.notes.length > 0 ? rJ("div", { className: "space-y-2" }, critique.notes.map(function (n, idx) {
						return rJs("div", { className: "sf-co-why space-y-0.5" }, [
							rJ("div", { className: "text-xs font-bold text-[#F8FAFC]", children: (idx + 1) + ". " + n.headline }),
							rJ("div", { className: "text-[11.5px] text-[#CBD5E1]", children: n.tip })
						], idx);
					})) : (wipClip ? rJ("div", { className: "sf-co-inset text-xs text-[#A7F3D0]", children: "✓ Mix closely tracks the target tonal curve, crest factor, and stereo image!" }) : null)
				], "ref-right")
			]);
		}

		function renderRingHunt() {
			var strip = ctx && ctx.snapshot && ctx.snapshot.strips ? ctx.snapshot.strips[3] : null;
			var band = strip && strip.peqBands ? strip.peqBands[2] : { freq: 2000, q: 1.4, gain: 0 };
			var m1Geq = (ctx && ctx.snapshot && ctx.snapshot.busMasters && ctx.snapshot.busMasters.M1 && ctx.snapshot.busMasters.M1.geqCuts) || {};
			var gbf = ctx && ctx.metrics && typeof ctx.metrics.gbfDb === "number" ? ctx.metrics.gbfDb : 0;
			var ringAlert = Boolean(ctx && ctx.metrics && ctx.metrics.ringAlert);

			return rJs("div", { className: "sf-co-card space-y-3" }, [
				rJs("div", { className: "sf-co-between" }, [
					rJs("div", {}, [
						rJ("div", { className: "sf-co-title", children: "Live Venue Ring-Out Hunt (M1 Monitor Wedge / CH 04 Vocal)" }),
						rJ("div", { className: "sf-co-muted mt-0.5", children: "Spawns a real feedback frequency in the virtual venue. Sweep CH 04 PEQ Band 2 or notch Mix 1 GEQ to kill the ring and earn XP + Scorecard Ears credit!" })
					]),
					rJs("div", { className: "sf-co-row" }, [
						rJ("span", { className: "sf-co-pill " + (ringAlert ? "text-[#FCA5A5]" : "text-[#A7F3D0]"), children: "GBF " + (gbf >= 0 ? "+" : "") + gbf.toFixed(1) + " dB" + (ringAlert ? " · RING!" : "") }),
						ringHunt.active && !ringHunt.locked && rJ("span", { className: "sf-co-pill text-[#FDE68A]", children: rhElapsed.toFixed(1) + "s" })
					])
				]),
				rJs("div", { className: "sf-co-row" }, [
					rJ("button", {
						type: "button",
						className: "sf-co-btn is-bad",
						onClick: startRingOutDrill,
						children: ringHunt.active && !ringHunt.locked ? "Respawn Feedback Ring" : "Spawn Live Feedback Ring"
					}),
					rJ("button", {
						type: "button",
						disabled: !ringHunt.active || ringHunt.locked,
						className: "sf-co-btn is-ok",
						onClick: checkRingOutDrill,
						children: "Verify Notch & Stop Timer"
					}),
					ringHunt.result && rJ("span", {
						className: "sf-co-pill",
						style: { borderColor: ringHunt.result.correct ? "#10B981" : "#E53935", color: ringHunt.result.correct ? "#A7F3D0" : "#FCA5A5" },
						children: ringHunt.result.label
					})
				]),
				rJs("div", { className: "sf-co-grid-2" }, [
					rJs("div", { className: "sf-co-inset space-y-2.5" }, [
						rJ("div", { className: "sf-co-subhead", children: "CH 04 PEQ Band 2 (Synced to Console & Qu-24)" }),
						rJs("div", { className: "sf-co-between text-xs sf-co-mono" }, [
							rJ("span", { children: "Frequency" }),
							rJ("span", { className: "text-[#7DD3FC]", children: Math.round(band.freq) + " Hz" })
						]),
						rJ("input", {
							type: "range",
							min: 0,
							max: 1000,
							className: "sf-co-slider",
							value: C.hzToSliderPos ? C.hzToSliderPos(band.freq, 125, 10000) : 500,
							onChange: function (e) {
								if (!ctx || !ctx.applyControl) return;
								var hz = Math.round(C.sliderPosToHz ? C.sliderPosToHz(Number(e.target.value), 125, 10000) : 2000);
								ctx.applyControl({ control: "peq_in", ch: 3, enabled: true }, "coach");
								ctx.applyControl({ control: "peq_freq", ch: 3, band: 2, freq: hz }, "coach");
							}
						}),
						rJs("div", { className: "sf-co-between text-xs sf-co-mono" }, [
							rJ("span", { children: "Gain" }),
							rJ("span", { className: band.gain < 0 ? "text-[#A7F3D0]" : "text-[#FCA5A5]", children: (band.gain >= 0 ? "+" : "") + Number(band.gain).toFixed(1) + " dB" })
						]),
						rJ("input", {
							type: "range",
							min: -15,
							max: 15,
							step: 0.5,
							className: "sf-co-slider",
							value: Number(band.gain) || 0,
							onChange: function (e) {
								if (!ctx || !ctx.applyControl) return;
								ctx.applyControl({ control: "peq_in", ch: 3, enabled: true }, "coach");
								ctx.applyControl({ control: "peq_gain", ch: 3, band: 2, gain: Number(e.target.value) }, "coach");
							}
						}),
						rJs("div", { className: "sf-co-between text-xs sf-co-mono" }, [
							rJ("span", { children: "Q Width" }),
							rJ("span", { children: Number(band.q || 1.4).toFixed(1) })
						]),
						rJ("input", {
							type: "range",
							min: 0.5,
							max: 10,
							step: 0.5,
							className: "sf-co-slider",
							value: Number(band.q) || 1.4,
							onChange: function (e) {
								if (!ctx || !ctx.applyControl) return;
								ctx.applyControl({ control: "peq_q", ch: 3, band: 2, q: Number(e.target.value) }, "coach");
							}
						})
					], "rh-peq"),
					rJs("div", { className: "sf-co-inset space-y-2" }, [
						rJ("div", { className: "sf-co-subhead", children: "Mix 1 GEQ Quick Notch Bank" }),
						rJ("div", {
							className: "sf-co-grid-5",
							children: ringFreqs.map(function (hz) {
								var cutVal = Number(m1Geq[hz] || m1Geq[String(hz)] || 0);
								var isNotched = cutVal <= -3;
								return rJs("button", {
									type: "button",
									className: "sf-co-btn sf-co-col justify-center py-1.5" + (isNotched ? " is-ok" : ""),
									onClick: function () {
										if (!ctx || !ctx.applyControl) return;
										var gIdx = typeof GEQ_FREQS !== "undefined" && Array.isArray(GEQ_FREQS) ? GEQ_FREQS.indexOf(hz) : -1;
										if (gIdx < 0) return;
										var nextDb = isNotched ? 0 : -9;
										ctx.applyControl({ control: "geq_in", bus: "M1", enabled: true }, "coach");
										ctx.applyControl({ control: "geq_band", bus: "M1", bandIdx: gIdx, hz: hz, db: nextDb }, "coach");
									},
									children: [
										rJ("span", { className: "sf-co-mono text-[10.5px]", children: hz >= 1000 ? (hz / 1000).toFixed(hz % 1000 === 0 ? 0 : 2).replace(/0$/, "") + "k" : String(hz) }),
										rJ("span", { className: "sf-co-mono text-[9.5px] text-[#94A3B8]", children: cutVal + "dB" })
									]
								}, hz);
							})
						})
					], "rh-geq")
				])
			]);
		}

		// ---- Main HUD + Subview Router ----
		var srcOptions = isPitchContext
			? NOTE_TIMBRES
			: BASE_SOURCES.concat(libItems.slice(0, 8).map(function (it) { return { id: it.id, label: "★ " + it.name }; }));

		return rJs("div", { className: "sf-co-shell" }, [
			// Top HUD & Progression Card
			rJs("div", { className: "sf-co-card space-y-2.5" }, [
				rJs("div", { className: "sf-co-between" }, [
					rJs("div", { className: "sf-co-row" }, [
						rJ("span", { className: "sf-co-title", children: "Coach & Ear Trainer" }),
						rJs("span", {
							"data-testid": "coach-xp",
							className: "sf-co-pill text-[#FDE68A]",
							style: { borderColor: "#F59E0B55", background: "#241D0C" },
							children: [
								"LVL ", profile.level, " · ", profile.xp, " XP · ", profile.streak, " streak",
								profile.total > 0 ? " · " + profile.correct + "/" + profile.total + " (" + accPct + "%)" : ""
							]
						}),
						dueSkills.length > 0 && rJ("span", { className: "sf-co-pill text-[#D8B4FE]", children: dueSkills.length + " SRS Due" }),
						syncStatus && rJ("span", { className: "sf-co-mono text-[10px] text-[#64748B]", children: syncStatus })
					]),
					rJs("div", { className: "sf-co-row" }, [
						rJs("select", {
							"aria-label": "Coach Difficulty",
							className: "sf-co-select",
							value: difficulty,
							onChange: function (e) { handleDifficultyChange(e.target.value); },
							children: [
								rJ("option", { value: "novice", children: "Novice (+9dB / Wide)" }),
								rJ("option", { value: "pro", children: "Pro (±6dB / 0.5-Oct)" }),
								rJ("option", { value: "master", children: "Mastering (±3dB / 1/3-Oct)" })
							]
						}),
						rJ("select", {
							"aria-label": isPitchContext ? "Note Timbre" : "Signal Source",
							className: "sf-co-select",
							value: isPitchContext ? noteTimbre : sourceId,
							onChange: function (e) {
								if (isPitchContext) setNoteTimbre(e.target.value);
								else {
									setSourceId(e.target.value);
									setCustomClip(null);
								}
							},
							children: srcOptions.map(function (o) {
								return rJ("option", { value: o.id, children: o.label }, o.id);
							})
						}),
						rJs("div", { className: "sf-co-row gap-1.5" }, [
							rJ("span", { className: "sf-co-mono text-[10.5px] text-[#94A3B8]", children: "OUT " + volumeDb + "dB" }),
							rJ("input", {
								type: "range",
								min: -24,
								max: 0,
								step: 1,
								value: volumeDb,
								style: { width: "78px", accentColor: "#22A7F0" },
								onChange: function (e) { setVolumeDb(Number(e.target.value)); }
							})
						])
					])
				]),
				// Transport & Shortcut Row
				rJs("div", { className: "sf-co-between" }, [
					rJs("div", { className: "sf-co-row" }, [
						rJs("button", {
							type: "button",
							className: "sf-co-btn" + (isPlaying ? " is-ok" : " is-active"),
							onClick: togglePlay,
							children: [rIcon(isPlaying ? "Volume2" : "VolumeX"), isPlaying ? "Stop [Space]" : "Play [Space]"]
						}),
						rJ("button", {
							type: "button",
							className: "sf-co-btn" + (bypassed ? " is-warn" : ""),
							onClick: function () { setAutoPulse(false); setBypassed(function (v) { return !v; }); },
							children: bypassed ? (subview === "refmatch" ? "REF TRACK [B]" : "FLAT / BYPASS [B]") : "PROCESSED [B]"
						}),
						rJ("button", {
							type: "button",
							className: "sf-co-btn" + (blindMode ? " is-purple" : ""),
							onClick: function () { setBlindMode(function (v) { return !v; }); },
							children: blindMode ? "BLIND ON [H]" : "HIDE / BLIND [H]"
						}),
						rJ("button", {
							type: "button",
							className: "sf-co-btn" + (soloMode ? " is-purple" : ""),
							onClick: function () { setSoloMode(function (v) { return !v; }); },
							children: soloMode ? "SOLO ON [S]" : "SOLO [S]"
						}),
						rJ("button", {
							type: "button",
							className: "sf-co-btn",
							onClick: handleWhyAction,
							children: "Show Why / Hint [W]"
						})
					]),
					rJ("span", { className: "sf-co-muted truncate max-w-[420px]", children: notice })
				]),
				// Live Meter Rack (Real FFT RTA + Bouncing GR + Phase + dBFS; masked in Blind Mode)
				blindMode
					? rJ("div", { className: "sf-co-blind-box", children: "BLIND LISTENING MODE [H] — RTA / GR / PHASE / dBFS MASKED" })
					: rJs("div", { className: "sf-co-meter-rack sf-co-inset py-2" }, [
						rJ("canvas", { ref: rtaCanvasRef, width: 520, height: 66, style: { width: "100%", height: "66px", borderRadius: "5px" } }),
						rJs("div", { className: "text-center" }, [
							rJ("div", { className: "sf-co-gr-track", children: rJ("div", { ref: grBarRef, className: "sf-co-gr-fill", style: { height: "0%" } }) }),
							rJ("div", { ref: grValRef, className: "sf-co-mono text-[9.5px] text-[#C084FC] mt-0.5", children: "0.0 dB" })
						]),
						rJs("div", { className: "space-y-1" }, [
							rJ("div", { className: "sf-co-subhead", children: "Phase Corr" }),
							rJs("div", { className: "sf-co-phase-track", children: [
								rJ("div", { className: "sf-co-phase-mid" }),
								rJ("div", { ref: phaseBarRef, style: { position: "absolute", top: 0, bottom: 0, left: "50%", width: "0%", background: "#22A7F0" } })
							] }),
							rJ("div", { ref: phaseValRef, className: "sf-co-mono text-[10px] text-[#94A3B8]", children: "+0.00" })
						]),
						rJs("div", { className: "text-right" }, [
							rJ("div", { className: "sf-co-subhead", children: "RMS" }),
							rJ("div", { ref: rmsValRef, className: "sf-co-mono text-xs font-bold text-[#F8FAFC]", children: "-∞ dB" })
						])
					])
			]),
			// Sub-view Navigation Bar
			rJ("div", {
				className: "sf-co-mode-bar",
				children: SUBVIEWS.map(function (sv) {
					return rJ("button", {
						type: "button",
						"data-testid": "coach-mode-" + sv.id,
						className: "sf-co-btn" + (subview === sv.id ? " is-active" : ""),
						onClick: function () {
							setAutoPulse(false);
							setSubview(sv.id);
							setBypassed(false);
							setSoloMode(false);
						},
						children: sv.label
					}, sv.id);
				})
			}),
			// Active Sub-view Body
			subview === "lessons" && renderLessons(),
			subview === "sweep" && renderSweep(),
			subview === "pitch" && renderPitch(),
			subview === "quiz" && renderQuiz(),
			subview === "refmatch" && renderRefMatch(),
			subview === "ringhunt" && renderRingHunt()
		]);
	}

	if (typeof ns.registerTab === "function") {
		ns.registerTab({
			id: "coach",
			label: "Coach & Ear Trainer",
			order: 70,
			icon: "coach",
			testId: "tab-coach",
			Component: CoachPanel
		});
	}

	ns.CoachPanel = CoachPanel;
})(SF);
