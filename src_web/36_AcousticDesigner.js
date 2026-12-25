// src_web/36_AcousticDesigner.js — SonicForge Qu Studio v2.2 Acoustic Lab Designer
// Registers tab `acoustics` (order 55) with full room/materials/mic/speaker editing and 4 physics canvases.
var SF = globalThis.SF = globalThis.SF || {};

(function initAcousticDesigner(ns) {
	var CSS_TEXT = [
		".sf-ac-root{display:flex;flex-direction:column;gap:12px;color:#E8EDF5}",
		".sf-ac-card{background:#13171F;border:1px solid #242C3D;border-radius:10px;padding:13px;display:flex;flex-direction:column;gap:10px;min-width:0}",
		".sf-ac-inset{background:#090B0F;border:1px solid #202736;border-radius:7px;padding:9px;min-width:0}",
		".sf-ac-hdr{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid #202736;padding-bottom:8px}",
		".sf-ac-title{font-size:13px;font-weight:700;color:#F1F5FA;margin:0;display:inline-flex;align-items:center;gap:6px}",
		".sf-ac-sub{font-size:11px;color:#8E9BB0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin:0}",
		".sf-ac-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}",
		".sf-ac-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
		".sf-ac-grid-6{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
		"@media (max-width:1100px){.sf-ac-grid-2{grid-template-columns:1fr}.sf-ac-grid-6{grid-template-columns:repeat(2,minmax(0,1fr))}}",
		"@media (max-width:640px){.sf-ac-grid-3,.sf-ac-grid-6{grid-template-columns:1fr}}",
		".sf-ac-top-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,0.85fr);gap:12px}",
		"@media (max-width:1100px){.sf-ac-top-grid{grid-template-columns:1fr}}",
		".sf-ac-field{display:flex;flex-direction:column;gap:4px;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-ac-label{display:flex;justify-content:space-between;align-items:center;color:#8E9BB0;font-size:10px;text-transform:uppercase;letter-spacing:.04em}",
		".sf-ac-val{color:#E8EDF5;font-variant-numeric:tabular-nums}",
		".sf-ac-input,.sf-ac-select{width:100%;background:#0B0E14;border:1px solid #2A3447;border-radius:6px;color:#E8EDF5;padding:5px 7px;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;outline:none;box-sizing:border-box}",
		".sf-ac-input:focus,.sf-ac-select:focus{border-color:#22A7F0}",
		".sf-ac-input-sm{width:64px;padding:3px 5px;font-size:11px;text-align:right}",
		".sf-ac-select-sm{min-width:140px;padding:3px 5px;font-size:11px}",
		".sf-ac-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 10px;border-radius:6px;border:1px solid #2A3447;background:#1A2231;color:#E8EDF5;font-size:11px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s}",
		".sf-ac-btn:hover{border-color:#22A7F0;background:#222E44}",
		".sf-ac-btn.is-active{background:#15364F;border-color:#22A7F0;color:#BAE6FD}",
		".sf-ac-btn-danger{background:#2E1418;border-color:#E53935;color:#FECACA}",
		".sf-ac-btn-danger:hover{background:#401B20;border-color:#F87171}",
		".sf-ac-btn-primary{background:#22A7F0;border-color:#7DD3FC;color:#07131D;font-weight:700}",
		".sf-ac-btn-primary:hover{background:#3AB5F6}",
		".sf-ac-btn-ghost{background:#101520;border-color:#252F42;color:#94A3B8;padding:3px 7px;font-size:10px}",
		".sf-ac-swatch{display:inline-block;width:10px;height:10px;border-radius:2px;border:1px solid rgba(255,255,255,0.22);flex-shrink:0}",
		".sf-ac-kpi-row{display:flex;flex-wrap:wrap;gap:6px}",
		".sf-ac-kpi{background:#0B0E14;border:1px solid #202736;border-radius:6px;padding:5px 8px;display:flex;flex-direction:column;gap:1px;min-width:86px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-ac-kpi-k{font-size:9px;color:#8E9BB0;text-transform:uppercase;letter-spacing:.04em}",
		".sf-ac-kpi-v{font-size:12px;font-weight:700;color:#F1F5FA;font-variant-numeric:tabular-nums}",
		".sf-ac-canvas-wrap{position:relative;width:100%;background:#090B0F;border:1px solid #202736;border-radius:7px;overflow:hidden}",
		".sf-ac-canvas{display:block;width:100%;height:auto}",
		".sf-ac-table-wrap{max-height:330px;overflow:auto;border:1px solid #202736;border-radius:7px;background:#090B0F}",
		".sf-ac-table{width:100%;border-collapse:collapse;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-ac-table th{position:sticky;top:0;z-index:2;background:#101520;color:#8E9BB0;font-size:10px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:6px 7px;border-bottom:1px solid #242C3D;white-space:nowrap}",
		".sf-ac-table td{padding:5px 7px;border-bottom:1px solid #181F2E;vertical-align:middle;white-space:nowrap}",
		".sf-ac-row{cursor:pointer;transition:background .12s}",
		".sf-ac-row:hover{background:#121927}",
		".sf-ac-row.is-selected{background:#13263A}",
		".sf-ac-row.is-alert{background:#2A1417}",
		".sf-ac-modes{display:flex;flex-wrap:wrap;gap:4px;max-height:74px;overflow-y:auto}",
		".sf-ac-mode-pill{font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;padding:2px 6px;border-radius:4px;border:1px solid #253044;background:#0D121C;color:#B8C4D8;font-variant-numeric:tabular-nums}",
		".sf-ac-mode-pill.is-axial{border-color:#22A7F0;color:#BAE6FD;background:#102334}",
		".sf-ac-lst-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
		".sf-ac-lst-btn{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 10px;border-radius:7px;border:1px solid #263044;background:#0C1018;color:#E8EDF5;cursor:pointer;text-align:left;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;transition:border-color .15s,background .15s}",
		".sf-ac-lst-btn:hover{border-color:#22A7F0}",
		".sf-ac-lst-btn.is-active{border-color:#10B981;background:#0E261E;color:#ECFDF5}",
		".sf-ac-spl-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,0.8fr);gap:12px}",
		"@media (max-width:1100px){.sf-ac-spl-layout{grid-template-columns:1fr}}",
		".sf-ac-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-ac-badge-ok{background:rgba(16,185,129,0.16);color:#6EE7B7;border:1px solid rgba(16,185,129,0.35)}",
		".sf-ac-badge-warn{background:rgba(245,158,11,0.16);color:#FCD34D;border:1px solid rgba(245,158,11,0.35)}",
		".sf-ac-badge-crit{background:rgba(229,57,53,0.2);color:#FCA5A5;border:1px solid rgba(229,57,53,0.45)}"
	].join("\n");

	if (typeof ns.injectCss === "function") {
		ns.injectCss("acoustics", CSS_TEXT);
	}

	var SURFACES = [
		{ key: "floor", label: "Floor", testId: "acoustics-material-floor" },
		{ key: "ceiling", label: "Ceiling", testId: "acoustics-material-ceiling" },
		{ key: "front", label: "Front (Upstage)", testId: "acoustics-material-front" },
		{ key: "back", label: "Back (Rear)", testId: "acoustics-material-back" },
		{ key: "left", label: "Left Wall", testId: "acoustics-material-left" },
		{ key: "right", label: "Right Wall", testId: "acoustics-material-right" }
	];

	var DEFAULT_GEQ_LIST = [
		31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
		800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000
	];

	var DEFAULT_BUS_KEYS = [
		"LR", "M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10",
		"GRP1", "GRP2", "MTX1", "MTX2", "FX1", "FX2", "FX3", "FX4"
	];

	function clampNum(v, lo, hi, fallback) {
		var n = Number(v);
		return Number.isFinite(n) ? (n < lo ? lo : n > hi ? hi : n) : fallback;
	}

	function fmtHz(hz) {
		if (typeof formatHz === "function") return formatHz(hz);
		var n = Number(hz) || 0;
		return n >= 1000 ? (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + " kHz" : Math.round(n) + " Hz";
	}

	function getGeqFreqs() {
		if (typeof GEQ_FREQS !== "undefined" && Array.isArray(GEQ_FREQS)) return GEQ_FREQS;
		if (ns.acoustics && Array.isArray(ns.acoustics.GEQ_BANDS)) return ns.acoustics.GEQ_BANDS;
		return DEFAULT_GEQ_LIST;
	}

	function getBusOptions() {
		if (typeof MIX_BUS_DEFS !== "undefined" && Array.isArray(MIX_BUS_DEFS)) {
			return MIX_BUS_DEFS.map(function (b) { return { key: b.key, label: b.label || b.key }; });
		}
		return DEFAULT_BUS_KEYS.map(function (k) { return { key: k, label: k }; });
	}

	function nrcMid(mat) {
		if (!mat || !mat.alpha) return 0;
		var avg = ((mat.alpha[250] || 0) + (mat.alpha[500] || 0) + (mat.alpha[1000] || 0) + (mat.alpha[2000] || 0)) * 0.25;
		return avg.toFixed(2);
	}

	function splToRgb(spl, minDb, maxDb) {
		var span = Math.max(8, maxDb - minDb);
		var t = clampNum((spl - minDb) / span, 0, 1, 0);
		var stops = [
			[0.0, [16, 26, 58]],
			[0.25, [14, 116, 178]],
			[0.5, [16, 185, 129]],
			[0.75, [245, 158, 11]],
			[1.0, [229, 57, 53]]
		];
		for (var i = 0; i < stops.length - 1; i++) {
			var s0 = stops[i];
			var s1 = stops[i + 1];
			if (t >= s0[0] && t <= s1[0]) {
				var f = (t - s0[0]) / (s1[0] - s0[0]);
				return [
					Math.round(s0[1][0] + (s1[1][0] - s0[1][0]) * f),
					Math.round(s0[1][1] + (s1[1][1] - s0[1][1]) * f),
					Math.round(s0[1][2] + (s1[1][2] - s0[1][2]) * f)
				];
			}
		}
		return [229, 57, 53];
	}

	// Pure immutable scene editing helpers (exposed on SF.acousticsDesigner for tests)
	function ensureScene(scene, strips) {
		if (scene && scene.room && Array.isArray(scene.mics) && Array.isArray(scene.speakers)) {
			return scene;
		}
		if (ns.acoustics && typeof ns.acoustics.createDefaultAcousticScene === "function") {
			return ns.acoustics.createDefaultAcousticScene("club", strips);
		}
		return {
			room: { preset: "club", l: 18, w: 12, h: 5.5, surfaces: { floor: "concrete_bare", ceiling: "ceiling_tile_mineral", front: "curtain_heavy_velour", back: "acoustic_panel_50mm", left: "painted_brick", right: "painted_brick" }, audiencePct: 45, audienceType: "standing", tempC: 21, humidityPct: 45 },
			mics: [],
			speakers: [],
			listeners: { foh: { x: 0, y: 1.65, z: 5.4, yaw: 0 }, wedge: { x: 0, y: 2.55, z: -5.0, yaw: Math.PI }, balcony: { x: 0, y: 3.0, z: 7.2, yaw: 0 } }
		};
	}

	function applyRoomUpdate(scene, patch) {
		var base = ensureScene(scene);
		var nextRoom = { ...base.room, ...(patch || {}) };
		if (patch && patch.surfaces) {
			nextRoom.surfaces = { ...(base.room.surfaces || {}), ...patch.surfaces };
		}
		return { ...base, room: nextRoom };
	}

	function applyMaterialUpdate(scene, surface, materialId) {
		var base = ensureScene(scene);
		var nextSurfaces = { ...(base.room.surfaces || {}) };
		nextSurfaces[surface] = materialId;
		return { ...base, room: { ...base.room, surfaces: nextSurfaces } };
	}

	function applyMicUpdate(scene, stripId, patch) {
		var base = ensureScene(scene);
		var nextMics = base.mics.slice();
		var idx = nextMics.findIndex(function (m) { return m && (m.stripId === stripId || m.id === "mic-" + stripId); });
		if (idx < 0) return base;
		var cur = nextMics[idx];
		var nextPos = patch && patch.pos ? { ...cur.pos, ...patch.pos } : cur.pos;
		var nextAim = patch && patch.aim ? { ...cur.aim, ...patch.aim } : cur.aim;
		nextMics[idx] = { ...cur, ...(patch || {}), pos: nextPos, aim: nextAim };
		return { ...base, mics: nextMics };
	}

	function applySpeakerUpdate(scene, speakerIndex, patch) {
		var base = ensureScene(scene);
		if (speakerIndex < 0 || speakerIndex >= base.speakers.length) return base;
		var nextSpks = base.speakers.slice();
		var cur = nextSpks[speakerIndex];
		var nextPos = patch && patch.pos ? { ...cur.pos, ...patch.pos } : cur.pos;
		var nextAim = patch && patch.aim ? { ...cur.aim, ...patch.aim } : cur.aim;
		nextSpks[speakerIndex] = { ...cur, ...(patch || {}), pos: nextPos, aim: nextAim };
		return { ...base, speakers: nextSpks };
	}

	function addSpeaker(scene) {
		var base = ensureScene(scene);
		var n = base.speakers.length + 1;
		var l = base.room.l || 18;
		var spk = {
			id: "Fill-" + n,
			name: "Fill Speaker " + n,
			speakerId: "front_fill_8",
			bus: "LR",
			pos: { x: 0, y: 1.0, z: Number((-l * 0.5 + 5.8).toFixed(2)) },
			aim: { az: 0, el: -6 },
			powerW: 15,
			gainDb: 0
		};
		return { ...base, speakers: base.speakers.concat([spk]) };
	}

	function removeSpeaker(scene, speakerIndex) {
		var base = ensureScene(scene);
		if (base.speakers.length <= 1) return base;
		var nextSpks = base.speakers.filter(function (_, i) { return i !== speakerIndex; });
		return { ...base, speakers: nextSpks };
	}

	function findWorstFeedbackTarget(metrics, scene) {
		var m = metrics || {};
		var sc = ensureScene(scene);
		var fb = m.feedbackMatrix || {};
		var worstHz = Number(m.worstFeedbackHz || fb.worstFeedbackHz || 2500);
		var worstMicStripId = typeof m.worstMicStripId === "number" ? m.worstMicStripId : (typeof fb.worstMicStripId === "number" ? fb.worstMicStripId : 3);
		var worstSpeakerId = m.worstSpeakerId || fb.worstSpeakerId || "";
		var spk = sc.speakers.find(function (s) { return s.id === worstSpeakerId; });
		var topEntry = Array.isArray(fb.entries) && fb.entries.length > 0 ? fb.entries[0] : null;
		var bus = (spk && spk.bus) || (topEntry && topEntry.bus) || "M1";
		var geqFreqs = getGeqFreqs();
		var bestIdx = 0;
		var bestDiff = Infinity;
		for (var i = 0; i < geqFreqs.length; i++) {
			var diff = Math.abs(Math.log2(geqFreqs[i] / Math.max(20, worstHz)));
			if (diff < bestDiff) {
				bestDiff = diff;
				bestIdx = i;
			}
		}
		return {
			bus: bus,
			speakerId: worstSpeakerId || (spk && spk.id) || (topEntry && topEntry.speakerId) || "M1-Wedge1",
			stripId: worstMicStripId,
			hz: worstHz,
			geqBandIdx: bestIdx,
			geqHz: geqFreqs[bestIdx],
			delayMs: topEntry ? topEntry.delayMs : 0,
			peakGainDb: topEntry ? topEntry.peakGainDb : -(m.gbfDb || 0)
		};
	}

	ns.acousticsDesigner = {
		applyRoomUpdate: applyRoomUpdate,
		applyMaterialUpdate: applyMaterialUpdate,
		applyMicUpdate: applyMicUpdate,
		applySpeakerUpdate: applySpeakerUpdate,
		addSpeaker: addSpeaker,
		removeSpeaker: removeSpeaker,
		findWorstFeedbackTarget: findWorstFeedbackTarget
	};

	function prepareCanvas(canvas, cssW, cssH) {
		if (!canvas || typeof canvas.getContext !== "function") return null;
		var dpr = typeof window !== "undefined" ? Math.max(1, Math.min(2, window.devicePixelRatio || 1)) : 1;
		var w = Math.round(cssW * dpr);
		var h = Math.round(cssH * dpr);
		if (canvas.width !== w || canvas.height !== h) {
			canvas.width = w;
			canvas.height = h;
		}
		var ctx = canvas.getContext("2d");
		if (!ctx) return null;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		return { ctx: ctx, w: cssW, h: cssH };
	}

	function drawRt60Chart(canvas, roomInfo) {
		var p = prepareCanvas(canvas, 560, 235);
		if (!p || !roomInfo) return;
		var ctx = p.ctx, w = p.w, h = p.h;
		ctx.fillStyle = "#090B0F";
		ctx.fillRect(0, 0, w, h);

		var bands = (ns.acoustics && ns.acoustics.OCTAVE_BANDS) || [63, 125, 250, 500, 1000, 2000, 4000, 8000];
		var padL = 44, padR = 16, padT = 26, padB = 34;
		var pw = w - padL - padR;
		var ph = h - padT - padB;

		var maxVal = 0.8;
		bands.forEach(function (b) {
			maxVal = Math.max(maxVal, roomInfo.rt60Sabine[b] || 0, roomInfo.rt60Eyring[b] || 0, roomInfo.rt60Fitzroy[b] || 0, roomInfo.rt60[b] || 0);
		});
		maxVal = Math.ceil(maxVal * 1.18 * 4) / 4;

		// Grid
		ctx.strokeStyle = "#1E2534";
		ctx.lineWidth = 1;
		ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
		ctx.fillStyle = "#7D8B9F";
		ctx.textAlign = "right";
		ctx.textBaseline = "middle";
		for (var g = 0; g <= 4; g++) {
			var gv = (maxVal * g) / 4;
			var gy = padT + ph - (gv / maxVal) * ph;
			ctx.beginPath();
			ctx.moveTo(padL, gy);
			ctx.lineTo(padL + pw, gy);
			ctx.stroke();
			ctx.fillText(gv.toFixed(2) + "s", padL - 6, gy);
		}

		// Reference zone (0.6-1.0s club/vocal target)
		if (maxVal >= 1.0) {
			var yHi = padT + ph - (1.0 / maxVal) * ph;
			var yLo = padT + ph - (0.6 / maxVal) * ph;
			ctx.fillStyle = "rgba(16, 185, 129, 0.08)";
			ctx.fillRect(padL, yHi, pw, yLo - yHi);
		}

		var stepX = pw / bands.length;
		var barW = Math.min(34, stepX * 0.56);

		// Blended RT60 bars
		bands.forEach(function (b, idx) {
			var cx = padL + stepX * (idx + 0.5);
			var val = roomInfo.rt60[b] || 0;
			var bh = (val / maxVal) * ph;
			var by = padT + ph - bh;
			ctx.fillStyle = "rgba(34, 167, 240, 0.42)";
			ctx.strokeStyle = "#22A7F0";
			ctx.lineWidth = 1.2;
			ctx.fillRect(cx - barW * 0.5, by, barW, bh);
			ctx.strokeRect(cx - barW * 0.5, by, barW, bh);
			ctx.fillStyle = "#BAE6FD";
			ctx.textAlign = "center";
			ctx.textBaseline = "bottom";
			ctx.fillText(val.toFixed(2), cx, Math.max(padT + 10, by - 2));
			ctx.fillStyle = "#94A3B8";
			ctx.textBaseline = "top";
			ctx.fillText(b >= 1000 ? (b / 1000) + "k" : String(b), cx, padT + ph + 8);
		});

		// Series lines: Sabine, Eyring, Fitzroy
		var series = [
			{ map: roomInfo.rt60Sabine, color: "#F59E0B", label: "Sabine" },
			{ map: roomInfo.rt60Eyring, color: "#10B981", label: "Eyring" },
			{ map: roomInfo.rt60Fitzroy, color: "#A78BFA", label: "Fitzroy" }
		];
		series.forEach(function (sr) {
			ctx.strokeStyle = sr.color;
			ctx.lineWidth = 1.8;
			ctx.beginPath();
			bands.forEach(function (b, idx) {
				var cx = padL + stepX * (idx + 0.5);
				var val = sr.map[b] || 0;
				var py = padT + ph - (val / maxVal) * ph;
				if (idx === 0) ctx.moveTo(cx, py);
				else ctx.lineTo(cx, py);
			});
			ctx.stroke();
			ctx.fillStyle = sr.color;
			bands.forEach(function (b, idx) {
				var cx = padL + stepX * (idx + 0.5);
				var py = padT + ph - ((sr.map[b] || 0) / maxVal) * ph;
				ctx.beginPath();
				ctx.arc(cx, py, 2.5, 0, Math.PI * 2);
				ctx.fill();
			});
		});

		// Legend
		var lx = padL;
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
		var leg = [
			{ label: "Blended", color: "#22A7F0", box: true },
			{ label: "Sabine", color: "#F59E0B" },
			{ label: "Eyring", color: "#10B981" },
			{ label: "Fitzroy", color: "#A78BFA" }
		];
		leg.forEach(function (it) {
			ctx.fillStyle = it.color;
			if (it.box) ctx.fillRect(lx, 9, 9, 7);
			else ctx.fillRect(lx, 11.5, 10, 2);
			ctx.fillStyle = "#CBD5E1";
			ctx.fillText(it.label, lx + 13, 12);
			lx += 70;
		});
	}

	function drawIrChart(canvas, ir) {
		var p = prepareCanvas(canvas, 560, 235);
		if (!p || !ir || !ir.left) return;
		var ctx = p.ctx, w = p.w, h = p.h;
		ctx.fillStyle = "#090B0F";
		ctx.fillRect(0, 0, w, h);

		var left = ir.left;
		var right = ir.right || left;
		var n = left.length;
		var sr = (ir.meta && ir.meta.sampleRate) || 16000;
		var durMs = (n / sr) * 1000;

		var padL = 42, padR = 38, padT = 26, padB = 30;
		var pw = w - padL - padR;
		var ph = h - padT - padB;
		var midY = padT + ph * 0.5;

		// Grid
		ctx.strokeStyle = "#1E2534";
		ctx.lineWidth = 1;
		ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
		for (var i = 0; i <= 5; i++) {
			var gx = padL + (pw * i) / 5;
			ctx.beginPath();
			ctx.moveTo(gx, padT);
			ctx.lineTo(gx, padT + ph);
			ctx.stroke();
			ctx.fillStyle = "#7D8B9F";
			ctx.textAlign = "center";
			ctx.textBaseline = "top";
			ctx.fillText(Math.round((durMs * i) / 5) + "ms", gx, padT + ph + 7);
		}
		for (var dbTick = 0; dbTick >= -60; dbTick -= 15) {
			var dy = padT + (-dbTick / 60) * ph;
			ctx.strokeStyle = "#1B2230";
			ctx.beginPath();
			ctx.moveTo(padL, dy);
			ctx.lineTo(padL + pw, dy);
			ctx.stroke();
			ctx.fillStyle = "#F59E0B";
			ctx.textAlign = "left";
			ctx.textBaseline = "middle";
			ctx.fillText(dbTick + "dB", padL + pw + 4, dy);
		}

		// Zero line
		ctx.strokeStyle = "#2B364B";
		ctx.beginPath();
		ctx.moveTo(padL, midY);
		ctx.lineTo(padL + pw, midY);
		ctx.stroke();

		// Peak-binned waveform L (up cyan) & R (down emerald)
		var bins = Math.max(60, Math.floor(pw));
		var spp = Math.max(1, n / bins);
		ctx.strokeStyle = "rgba(34, 167, 240, 0.85)";
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (var bx = 0; bx < bins; bx++) {
			var s0 = Math.floor(bx * spp);
			var s1 = Math.min(n, Math.floor((bx + 1) * spp) + 1);
			var peakL = 0;
			for (var s = s0; s < s1; s++) {
				var al = Math.abs(left[s]);
				if (al > peakL) peakL = al;
			}
			var x = padL + (bx / bins) * pw;
			ctx.moveTo(x, midY);
			ctx.lineTo(x, midY - peakL * (ph * 0.48));
		}
		ctx.stroke();

		ctx.strokeStyle = "rgba(16, 185, 129, 0.72)";
		ctx.beginPath();
		for (var bx2 = 0; bx2 < bins; bx2++) {
			var r0 = Math.floor(bx2 * spp);
			var r1 = Math.min(n, Math.floor((bx2 + 1) * spp) + 1);
			var peakR = 0;
			for (var s2 = r0; s2 < r1; s2++) {
				var ar = Math.abs(right[s2]);
				if (ar > peakR) peakR = ar;
			}
			var x2 = padL + (bx2 / bins) * pw;
			ctx.moveTo(x2, midY);
			ctx.lineTo(x2, midY + peakR * (ph * 0.48));
		}
		ctx.stroke();

		// Early reflection ticks
		if (Array.isArray(ir.reflections)) {
			ctx.strokeStyle = "rgba(167, 139, 250, 0.7)";
			ctx.lineWidth = 1;
			ir.reflections.forEach(function (rf) {
				var rx = padL + clampNum(rf.delayMs / durMs, 0, 1, 0) * pw;
				ctx.beginPath();
				ctx.moveTo(rx, padT + ph - 2);
				ctx.lineTo(rx, padT + ph - 12 - rf.gain * 16);
				ctx.stroke();
			});
		}

		// Schroeder backward EDC curve
		var peakIdx = 0;
		var peakE = 0;
		var energy = new Float64Array(n);
		for (var ei = 0; ei < n; ei++) {
			var e = left[ei] * left[ei] + right[ei] * right[ei];
			energy[ei] = e;
			if (e > peakE) { peakE = e; peakIdx = ei; }
		}
		var edc = new Float64Array(n);
		var acc = 0;
		for (var k = n - 1; k >= 0; k--) {
			acc += energy[k];
			edc[k] = acc;
		}
		var totalE = Math.max(1e-18, edc[peakIdx] || edc[0]);
		ctx.strokeStyle = "#F59E0B";
		ctx.lineWidth = 2;
		ctx.beginPath();
		for (var px = 0; px < bins; px++) {
			var idx = Math.min(n - 1, Math.floor((px / bins) * n));
			var relDb = Math.max(-60, Math.min(0, 10 * Math.log10(Math.max(1e-12, edc[idx] / totalE))));
			var ex = padL + (px / bins) * pw;
			var ey = padT + (-relDb / 60) * ph;
			if (px === 0) ctx.moveTo(ex, ey);
			else ctx.lineTo(ex, ey);
		}
		ctx.stroke();

		// Legend & left axis label
		ctx.fillStyle = "#7D8B9F";
		ctx.textAlign = "right";
		ctx.textBaseline = "middle";
		ctx.fillText("+1.0", padL - 5, padT + 4);
		ctx.fillText("0.0", padL - 5, midY);
		ctx.fillText("-1.0", padL - 5, padT + ph - 4);

		ctx.textAlign = "left";
		var leg = [
			{ t: "IR L", c: "#22A7F0" },
			{ t: "IR R", c: "#10B981" },
			{ t: "Schroeder EDC", c: "#F59E0B" },
			{ t: "Early Ticks", c: "#A78BFA" }
		];
		var lx = padL;
		leg.forEach(function (it) {
			ctx.fillStyle = it.c;
			ctx.fillRect(lx, 10, 9, 3);
			ctx.fillStyle = "#CBD5E1";
			ctx.fillText(it.t, lx + 12, 12);
			lx += it.t.length * 6.5 + 24;
		});
	}

	function drawPolarAndProximity(canvas, micId, worstSpkAngleDeg) {
		var p = prepareCanvas(canvas, 580, 248);
		if (!p || !ns.acoustics || typeof ns.acoustics.micResponseDb !== "function") return;
		var ctx = p.ctx, w = p.w, h = p.h;
		ctx.fillStyle = "#090B0F";
		ctx.fillRect(0, 0, w, h);

		// Left half: 360-deg polar radar
		var cx = 128, cy = 132, radius = 84;
		var dbMin = -30;
		ctx.strokeStyle = "#1E2534";
		ctx.lineWidth = 1;
		[0, -6, -12, -18, -24].forEach(function (db) {
			var r = radius * (1 - db / dbMin);
			ctx.beginPath();
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
			ctx.stroke();
		});
		for (var aDeg = 0; aDeg < 360; aDeg += 30) {
			var aRad = ((aDeg - 90) * Math.PI) / 180;
			ctx.beginPath();
			ctx.moveTo(cx, cy);
			ctx.lineTo(cx + Math.cos(aRad) * radius, cy + Math.sin(aRad) * radius);
			ctx.stroke();
		}
		ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
		ctx.fillStyle = "#7D8B9F";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("0° Front", cx, cy - radius - 11);
		ctx.fillText("180° Rear", cx, cy + radius + 11);
		ctx.fillText("90°", cx + radius + 16, cy);
		ctx.fillText("270°", cx - radius - 18, cy);
		ctx.fillStyle = "#64748B";
		ctx.fillText("-12", cx + 10, cy - radius * 0.6 + 6);
		ctx.fillText("-24", cx + 10, cy - radius * 0.2 + 6);

		var freqs = [250, 1000, 4000];
		var colors = ["#F59E0B", "#22A7F0", "#F43F5E"];
		var refOnAxis = ns.acoustics.micResponseDb(micId, { angleDeg: 0, distanceM: 0.5, freqsHz: freqs });

		freqs.forEach(function (f, fIdx) {
			ctx.strokeStyle = colors[fIdx];
			ctx.lineWidth = fIdx === 1 ? 2.1 : 1.5;
			ctx.beginPath();
			for (var deg = 0; deg <= 360; deg += 4) {
				var rel = ns.acoustics.micResponseDb(micId, { angleDeg: deg, distanceM: 0.5, freqsHz: [f] })[0] - refOnAxis[fIdx];
				var norm = clampNum(1 - Math.max(dbMin, Math.min(0, rel)) / dbMin, 0.04, 1, 1);
				var rad = ((deg - 90) * Math.PI) / 180;
				var px = cx + Math.cos(rad) * radius * norm;
				var py = cy + Math.sin(rad) * radius * norm;
				if (deg === 0) ctx.moveTo(px, py);
				else ctx.lineTo(px, py);
			}
			ctx.closePath();
			ctx.stroke();
		});

		if (typeof worstSpkAngleDeg === "number" && Number.isFinite(worstSpkAngleDeg)) {
			var wr = ((worstSpkAngleDeg - 90) * Math.PI) / 180;
			ctx.strokeStyle = "#E53935";
			ctx.setLineDash([4, 3]);
			ctx.lineWidth = 1.6;
			ctx.beginPath();
			ctx.moveTo(cx, cy);
			ctx.lineTo(cx + Math.cos(wr) * (radius + 6), cy + Math.sin(wr) * (radius + 6));
			ctx.stroke();
			ctx.setLineDash([]);
		}

		ctx.textAlign = "left";
		var pxLeg = 16;
		["250 Hz", "1 kHz", "4 kHz"].forEach(function (lbl, idx) {
			ctx.fillStyle = colors[idx];
			ctx.fillRect(pxLeg, 12, 9, 2.5);
			ctx.fillStyle = "#CBD5E1";
			ctx.fillText(lbl, pxLeg + 12, 13);
			pxLeg += 66;
		});

		// Divider
		ctx.strokeStyle = "#202736";
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.moveTo(258, 12);
		ctx.lineTo(258, h - 12);
		ctx.stroke();

		// Right half: Proximity Effect & On-Axis FR (40 Hz - 16 kHz)
		var gL = 294, gR = 16, gT = 32, gB = 34;
		var gw = w - gL - gR;
		var gh = h - gT - gB;
		var fMin = 40, fMax = 16000;
		var minDb = -16, maxDb = 18;
		var logSpan = Math.log10(fMax / fMin);

		ctx.strokeStyle = "#1E2534";
		[-12, -6, 0, 6, 12, 18].forEach(function (db) {
			var y = gT + ((maxDb - db) / (maxDb - minDb)) * gh;
			ctx.strokeStyle = db === 0 ? "#334155" : "#1B2230";
			ctx.beginPath();
			ctx.moveTo(gL, y);
			ctx.lineTo(gL + gw, y);
			ctx.stroke();
			ctx.fillStyle = "#7D8B9F";
			ctx.textAlign = "right";
			ctx.textBaseline = "middle";
			ctx.fillText((db > 0 ? "+" : "") + db, gL - 5, y);
		});
		[50, 100, 250, 500, 1000, 2500, 5000, 10000].forEach(function (f) {
			var x = gL + (Math.log10(f / fMin) / logSpan) * gw;
			ctx.strokeStyle = "#1B2230";
			ctx.beginPath();
			ctx.moveTo(x, gT);
			ctx.lineTo(x, gT + gh);
			ctx.stroke();
			ctx.fillStyle = "#7D8B9F";
			ctx.textAlign = "center";
			ctx.textBaseline = "top";
			ctx.fillText(f >= 1000 ? (f / 1000) + "k" : String(f), x, gT + gh + 6);
		});

		var frFreqs = [];
		for (var fi = 0; fi <= 72; fi++) {
			frFreqs.push(fMin * Math.pow(fMax / fMin, fi / 72));
		}
		var distCurves = [
			{ d: 0.03, label: "3 cm", color: "#F59E0B", dash: [] },
			{ d: 0.15, label: "15 cm", color: "#10B981", dash: [] },
			{ d: 1.0, label: "1.0 m", color: "#22A7F0", dash: [4, 3] }
		];
		distCurves.forEach(function (dc) {
			var arr = ns.acoustics.micResponseDb(micId, { angleDeg: 0, distanceM: dc.d, freqsHz: frFreqs });
			ctx.strokeStyle = dc.color;
			ctx.setLineDash(dc.dash);
			ctx.lineWidth = 1.9;
			ctx.beginPath();
			for (var i = 0; i < frFreqs.length; i++) {
				var x = gL + (Math.log10(frFreqs[i] / fMin) / logSpan) * gw;
				var v = clampNum(arr[i], minDb, maxDb, 0);
				var y = gT + ((maxDb - v) / (maxDb - minDb)) * gh;
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.stroke();
		});
		ctx.setLineDash([]);

		ctx.textAlign = "left";
		var dxLeg = gL;
		distCurves.forEach(function (dc) {
			ctx.fillStyle = dc.color;
			ctx.fillRect(dxLeg, 12, 10, 2.5);
			ctx.fillStyle = "#CBD5E1";
			ctx.fillText(dc.label, dxLeg + 13, 13);
			dxLeg += 66;
		});
		ctx.fillStyle = "#8E9BB0";
		ctx.textAlign = "right";
		ctx.fillText("On-Axis FR + Proximity (dB)", w - 16, 13);
	}

	function drawSplHeatmap(canvas, splGrid, scene, listenerKey, worstTarget, ringAlert) {
		var p = prepareCanvas(canvas, 560, 290);
		if (!p || !splGrid || !Array.isArray(splGrid.grid)) return;
		var ctx = p.ctx, w = p.w, h = p.h;
		ctx.fillStyle = "#090B0F";
		ctx.fillRect(0, 0, w, h);

		var padL = 38, padR = 54, padT = 22, padB = 28;
		var pw = w - padL - padR;
		var ph = h - padT - padB;
		var rw = splGrid.width || 12;
		var rl = splGrid.length || 18;
		var rows = splGrid.rows;
		var cols = splGrid.cols;
		var grid = splGrid.grid;

		// Draw crisp heatmap pixels via ImageData
		var offW = Math.max(40, Math.round(pw));
		var offH = Math.max(40, Math.round(ph));
		var tmpCanvas = document.createElement("canvas");
		tmpCanvas.width = offW;
		tmpCanvas.height = offH;
		var tCtx = tmpCanvas.getContext("2d");
		if (tCtx) {
			var img = tCtx.createImageData(offW, offH);
			var d = img.data;
			for (var py = 0; py < offH; py++) {
				var gy = (py / Math.max(1, offH - 1)) * (rows - 1);
				var r0 = Math.floor(gy), r1 = Math.min(rows - 1, r0 + 1), fy = gy - r0;
				for (var px = 0; px < offW; px++) {
					var gx = (px / Math.max(1, offW - 1)) * (cols - 1);
					var c0 = Math.floor(gx), c1 = Math.min(cols - 1, c0 + 1), fx = gx - c0;
					var v = (grid[r0][c0] * (1 - fx) + grid[r0][c1] * fx) * (1 - fy) + (grid[r1][c0] * (1 - fx) + grid[r1][c1] * fx) * fy;
					var rgb = splToRgb(v, splGrid.minDb, splGrid.maxDb);
					var idx = (py * offW + px) * 4;
					d[idx] = rgb[0]; d[idx + 1] = rgb[1]; d[idx + 2] = rgb[2]; d[idx + 3] = 255;
				}
			}
			tCtx.putImageData(img, 0, 0);
			ctx.drawImage(tmpCanvas, padL, padT, pw, ph);
		}

		// Border + coordinate helpers
		ctx.strokeStyle = "#334155";
		ctx.lineWidth = 1;
		ctx.strokeRect(padL, padT, pw, ph);
		var toX = function (xm) { return padL + ((xm + rw * 0.5) / rw) * pw; };
		var toY = function (zm) { return padT + ((zm + rl * 0.5) / rl) * ph; };

		// Subtle stage band marker
		var stageY = toY(-rl * 0.5 + Math.min(5.8, rl * 0.34));
		ctx.strokeStyle = "rgba(255,255,255,0.28)";
		ctx.setLineDash([4, 3]);
		ctx.beginPath();
		ctx.moveTo(padL, stageY);
		ctx.lineTo(padL + pw, stageY);
		ctx.stroke();
		ctx.setLineDash([]);

		// Mics (24 stage dots)
		var sc = scene || {};
		var mics = Array.isArray(sc.mics) ? sc.mics : [];
		mics.forEach(function (m) {
			var mx = toX(m.pos.x);
			var my = toY(m.pos.z);
			var isWorst = ringAlert && worstTarget && m.stripId === worstTarget.stripId;
			ctx.fillStyle = isWorst ? "#FF5252" : "#E2E8F0";
			ctx.beginPath();
			ctx.arc(mx, my, isWorst ? 4.5 : 2.3, 0, Math.PI * 2);
			ctx.fill();
		});

		// Speakers + aim arrows
		var spks = Array.isArray(sc.speakers) ? sc.speakers : [];
		ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
		ctx.textAlign = "center";
		ctx.textBaseline = "bottom";
		spks.forEach(function (sp) {
			var sx = toX(sp.pos.x);
			var sy = toY(sp.pos.z);
			var azRad = (((sp.aim && sp.aim.az) || 0) * Math.PI) / 180;
			var isWorstS = ringAlert && worstTarget && sp.id === worstTarget.speakerId;
			ctx.strokeStyle = isWorstS ? "#FF5252" : "#FFFFFF";
			ctx.lineWidth = isWorstS ? 2 : 1.2;
			ctx.beginPath();
			ctx.moveTo(sx, sy);
			ctx.lineTo(sx + Math.sin(azRad) * 14, sy + Math.cos(azRad) * 14);
			ctx.stroke();
			ctx.fillStyle = isWorstS ? "#E53935" : sp.bus === "LR" ? "#22A7F0" : sp.bus.startsWith("MTX") ? "#10B981" : "#F59E0B";
			ctx.fillRect(sx - 4, sy - 4, 8, 8);
			ctx.fillStyle = "#F8FAFC";
			ctx.fillText(sp.bus, sx, sy - 5);
		});

		// Feedback path dashed line
		if (ringAlert && worstTarget) {
			var ws = spks.find(function (s) { return s.id === worstTarget.speakerId; });
			var wm = mics.find(function (m) { return m.stripId === worstTarget.stripId; });
			if (ws && wm) {
				ctx.strokeStyle = "#FF5252";
				ctx.lineWidth = 2;
				ctx.setLineDash([5, 3]);
				ctx.beginPath();
				ctx.moveTo(toX(ws.pos.x), toY(ws.pos.z));
				ctx.lineTo(toX(wm.pos.x), toY(wm.pos.z));
				ctx.stroke();
				ctx.setLineDash([]);
			}
		}

		// Listener crosshair
		var lst = (sc.listeners && sc.listeners[listenerKey]) || { x: 0, z: rl * 0.25 };
		var lx = toX(lst.x), ly = toY(lst.z);
		ctx.strokeStyle = "#A7F3D0";
		ctx.lineWidth = 1.6;
		ctx.beginPath();
		ctx.arc(lx, ly, 6, 0, Math.PI * 2);
		ctx.moveTo(lx - 9, ly); ctx.lineTo(lx + 9, ly);
		ctx.moveTo(lx, ly - 9); ctx.lineTo(lx, ly + 9);
		ctx.stroke();

		// Colorbar legend
		var barX = padL + pw + 10, barW = 12;
		for (var by = 0; by < ph; by++) {
			var val = splGrid.maxDb - (by / Math.max(1, ph - 1)) * (splGrid.maxDb - splGrid.minDb);
			var rgb2 = splToRgb(val, splGrid.minDb, splGrid.maxDb);
			ctx.fillStyle = "rgb(" + rgb2[0] + "," + rgb2[1] + "," + rgb2[2] + ")";
			ctx.fillRect(barX, padT + by, barW, 1.5);
		}
		ctx.strokeStyle = "#334155";
		ctx.strokeRect(barX, padT, barW, ph);
		ctx.fillStyle = "#CBD5E1";
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(splGrid.maxDb.toFixed(0), barX + 15, padT + 4);
		ctx.fillText(((splGrid.maxDb + splGrid.minDb) * 0.5).toFixed(0), barX + 15, padT + ph * 0.5);
		ctx.fillText(splGrid.minDb.toFixed(0), barX + 15, padT + ph - 4);

		// Axis labels
		ctx.fillStyle = "#8E9BB0";
		ctx.textAlign = "center";
		ctx.textBaseline = "top";
		ctx.fillText("Width X: -" + (rw * 0.5).toFixed(0) + " m  ←  Stage / Audience Floor (" + rw + " × " + rl + " m)  →  +" + (rw * 0.5).toFixed(0) + " m", padL + pw * 0.5, padT + ph + 8);
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText("Stage (-Z)", padL + 4, 11);
		ctx.textAlign = "right";
		ctx.fillText("Rear (+Z) · dB SPL", padL + pw, 11);
	}

	function drawBleedMatrix(canvas, bleedMatrix) {
		var p = prepareCanvas(canvas, 216, 216);
		if (!p || !Array.isArray(bleedMatrix)) return;
		var ctx = p.ctx;
		var cell = 216 / 24;
		ctx.fillStyle = "#090B0F";
		ctx.fillRect(0, 0, 216, 216);
		for (var r = 0; r < 24; r++) {
			var row = bleedMatrix[r] || [];
			for (var c = 0; c < 24; c++) {
				if (r === c) {
					ctx.fillStyle = "#1E293B";
				} else {
					var db = typeof row[c] === "number" ? row[c] : -72;
					var t = clampNum((db + 48) / 42, 0, 1, 0);
					var red = Math.round(18 + t * 222);
					var grn = Math.round(28 + (t < 0.5 ? t * 140 : (1 - t) * 180));
					var blu = Math.round(52 + (1 - t) * 90);
					ctx.fillStyle = "rgb(" + red + "," + grn + "," + blu + ")";
				}
				ctx.fillRect(c * cell + 0.5, r * cell + 0.5, cell - 1, cell - 1);
			}
		}
	}

	function AcousticDesigner(props) {
		var ctx = props && props.ctx ? props.ctx : (ns.getCtx ? ns.getCtx() : null);
		var ac = ns.acoustics || {};
		var snapshot = (ctx && ctx.snapshot) || { strips: [], busMasters: {} };
		var strips = Array.isArray(snapshot.strips) ? snapshot.strips : [];
		var busMasters = snapshot.busMasters || {};
		var activeListener = (ctx && ctx.listener) || "foh";

		var scene = ensureScene(ctx && ctx.acousticScene, strips);
		var room = scene.room;

		var [selectedMicIdx, setSelectedMicIdx] = import_react.useState(3);
		var [irSpeakerIdx, setIrSpeakerIdx] = import_react.useState(0);
		var [bleedHover, setBleedHover] = import_react.useState(null);

		var rt60CanvasRef = import_react.useRef(null);
		var irCanvasRef = import_react.useRef(null);
		var polarCanvasRef = import_react.useRef(null);
		var splCanvasRef = import_react.useRef(null);
		var bleedCanvasRef = import_react.useRef(null);

		var commitScene = import_react.useCallback(function (nextScene, syncRoomCrowd) {
			if (!ctx) return;
			if (typeof ctx.setAcousticScene === "function") ctx.setAcousticScene(nextScene);
			if (syncRoomCrowd && nextScene && nextScene.room) {
				if (typeof ctx.setRoom === "function") {
					ctx.setRoom({
						preset: nextScene.room.preset,
						l: nextScene.room.l,
						w: nextScene.room.w,
						h: nextScene.room.h
					});
				}
				if (typeof ctx.setCrowdPct === "function" && typeof nextScene.room.audiencePct === "number") {
					ctx.setCrowdPct(nextScene.room.audiencePct);
				}
			}
		}, [ctx]);

		var metrics = import_react.useMemo(function () {
			if (ctx && ctx.metrics && ctx.metrics.rt60Bands && ctx.metrics.feedbackMatrix) return ctx.metrics;
			if (typeof ac.computeAcousticsV2 === "function") {
				return ac.computeAcousticsV2({
					room: room,
					crowdPct: room.audiencePct,
					strips: strips,
					busMasters: busMasters,
					scene: scene,
					mtxDelayMs: (ctx && ctx.mtxDelayMs) || 0,
					feedbackHz: (ctx && ctx.feedbackHz) || 2500,
					ringDrillActive: Boolean(ctx && ctx.ringDrillActive)
				});
			}
			return null;
		}, [ctx && ctx.metrics, ac, room, strips, busMasters, scene, ctx && ctx.mtxDelayMs, ctx && ctx.feedbackHz, ctx && ctx.ringDrillActive]);

		var roomInfo = import_react.useMemo(function () {
			if (typeof ac.computeRoom === "function") return ac.computeRoom(room);
			return null;
		}, [ac, room]);

		var irSpeaker = scene.speakers[Math.min(irSpeakerIdx, Math.max(0, scene.speakers.length - 1))] || scene.speakers[0] || { pos: { x: 0, y: 3, z: -4 }, speakerId: "line_array_2x10", aim: { az: 0, el: -10 } };
		var activeListenerObj = (scene.listeners && scene.listeners[activeListener]) || (scene.listeners && scene.listeners.foh) || { x: 0, y: 1.65, z: 5, yaw: 0 };

		var irData = import_react.useMemo(function () {
			if (typeof ac.generateIR !== "function" || !roomInfo) return null;
			var dur = clampNum((roomInfo.rt60Mid || 0.7) * 1.25 + 0.18, 0.55, 2.4, 0.9);
			return ac.generateIR({
				room: room,
				source: { x: irSpeaker.pos.x, y: irSpeaker.pos.y, z: irSpeaker.pos.z, speakerId: irSpeaker.speakerId, aim: irSpeaker.aim },
				listener: activeListenerObj,
				sampleRate: 16000,
				maxOrder: 3,
				durationSec: dur,
				seed: 1337
			});
		}, [ac, room, roomInfo, irSpeaker, activeListenerObj]);

		var splGrid = import_react.useMemo(function () {
			if (typeof ac.computeSplFieldGrid !== "function") return null;
			return ac.computeSplFieldGrid(scene, busMasters, 36, 24);
		}, [ac, scene, busMasters]);

		var worstTarget = import_react.useMemo(function () {
			return findWorstFeedbackTarget(metrics, scene);
		}, [metrics, scene]);

		var selectedMicEntry = scene.mics.find(function (m) { return m.stripId === selectedMicIdx; }) || scene.mics[selectedMicIdx] || scene.mics[0] || { micId: "sm58", stripId: 0, pos: { x: 0, y: 1.5, z: -4 }, aim: { az: 180, el: 0 } };
		var selectedMicSpec = typeof ac.getMic === "function" ? ac.getMic(selectedMicEntry.micId) : { id: selectedMicEntry.micId, name: selectedMicEntry.micId, pattern: "cardioid", sensitivityMvPa: 1.85, selfNoiseDbA: 22, maxSplDb: 150 };

		var worstSpkAngleDeg = import_react.useMemo(function () {
			var spk = scene.speakers.find(function (s) { return s.id === worstTarget.speakerId; });
			if (!spk || !selectedMicEntry || typeof ac.vectorToAzElDeg !== "function") return null;
			var ang = ac.vectorToAzElDeg(
				spk.pos.x - selectedMicEntry.pos.x,
				spk.pos.y - selectedMicEntry.pos.y,
				spk.pos.z - selectedMicEntry.pos.z,
				selectedMicEntry.aim
			);
			return ang.azDeg;
		}, [scene.speakers, worstTarget.speakerId, selectedMicEntry, ac]);

		import_react.useEffect(function () { drawRt60Chart(rt60CanvasRef.current, roomInfo); }, [roomInfo]);
		import_react.useEffect(function () { drawIrChart(irCanvasRef.current, irData); }, [irData]);
		import_react.useEffect(function () { drawPolarAndProximity(polarCanvasRef.current, selectedMicEntry.micId, worstSpkAngleDeg); }, [selectedMicEntry.micId, worstSpkAngleDeg]);
		import_react.useEffect(function () { drawSplHeatmap(splCanvasRef.current, splGrid, scene, activeListener, worstTarget, Boolean(metrics && metrics.ringAlert)); }, [splGrid, scene, activeListener, worstTarget, metrics && metrics.ringAlert]);
		import_react.useEffect(function () { drawBleedMatrix(bleedCanvasRef.current, metrics && metrics.bleedMatrix); }, [metrics && metrics.bleedMatrix]);

		var handlePresetChange = function (presetId) {
			if (typeof ac.createDefaultAcousticScene === "function") {
				var nextScene = ac.createDefaultAcousticScene(presetId, strips);
				commitScene(nextScene, true);
			}
		};

		var handleNotchWorstBus = function () {
			if (!ctx || typeof ctx.applyControl !== "function") return;
			var t = worstTarget;
			var curBus = busMasters[t.bus];
			var curGeqDb = curBus && curBus.geqCuts && typeof curBus.geqCuts[t.geqHz] === "number" ? curBus.geqCuts[t.geqHz] : 0;
			var nextGeqDb = curGeqDb <= -6 ? Math.max(-12, curGeqDb - 3) : -9;
			ctx.applyControl({ control: "geq_in", bus: t.bus, enabled: true }, "ui");
			ctx.applyControl({ control: "geq_band", bus: t.bus, bandIdx: t.geqBandIdx, hz: t.geqHz, db: nextGeqDb }, "ui");
			ctx.applyControl({ control: "peq_in", ch: t.stripId, enabled: true }, "ui");
			ctx.applyControl({ control: "peq_freq", ch: t.stripId, band: 2, freq: t.hz }, "ui");
			ctx.applyControl({ control: "peq_q", ch: t.stripId, band: 2, q: 6.5 }, "ui");
			ctx.applyControl({ control: "peq_gain", ch: t.stripId, band: 2, gain: -9.5 }, "ui");
			if (typeof ctx.setFeedbackHz === "function") ctx.setFeedbackHz(t.hz);
			if (typeof ctx.setStatusNotice === "function") {
				ctx.setStatusNotice("Notched " + t.bus + " GEQ " + fmtHz(t.geqHz) + " (" + nextGeqDb + " dB) + CH " + String(t.stripId + 1).padStart(2, "0") + " PEQ against " + t.speakerId + ".");
			}
		};

		var presetsList = ac.ROOM_PRESETS ? Object.values(ac.ROOM_PRESETS) : [];
		var materialsList = ac.MATERIALS ? Object.values(ac.MATERIALS) : [];
		var micsList = ac.MICS ? Object.values(ac.MICS) : [];
		var speakersList = ac.SPEAKERS ? Object.values(ac.SPEAKERS) : [];
		var busOptions = getBusOptions();
		var perListener = (metrics && metrics.perListener) || {};
		var ringAlert = Boolean(metrics && metrics.ringAlert);
		var fbEntries = (metrics && metrics.feedbackMatrix && Array.isArray(metrics.feedbackMatrix.entries)) ? metrics.feedbackMatrix.entries.slice(0, 6) : [];

		return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			"data-testid": "acoustics-lab-view",
			className: "sf-ac-root",
			children: [
				/* Top header strip + quick venue/listener status */
				/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
					className: "sf-ac-card",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "sf-ac-hdr",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									style: { display: "flex", flexDirection: "column", gap: 3 },
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("h2", { className: "sf-ac-title", children: [typeof ns.icon === "function" ? ns.icon("acoustics", "w-4 h-4") : null, "Acoustic Lab — Room, Transducers & Feedback Solver"] }),
										/* @__PURE__ */ import_jsx_runtime.jsx("p", { className: "sf-ac-sub", children: "6-surface ISO 354 materials · Sabine/Eyring/Fitzroy RT60 · 3D image-source IR · 15 mics · 10 PA/wedge models · 24×24 bleed & bus-accurate feedback matrix" })
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									style: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" },
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "sf-ac-badge " + (ringAlert ? "sf-ac-badge-crit" : "sf-ac-badge-ok"),
											children: [ringAlert ? "RING ALERT " : "GBF ", metrics ? (metrics.gbfDb >= 0 ? "+" : "") + metrics.gbfDb.toFixed(1) + " dB" : "—"]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "acoustics-auto-notch",
											onClick: handleNotchWorstBus,
											className: "sf-ac-btn sf-ac-btn-primary",
											children: ["Notch ", worstTarget.bus, " GEQ @ ", fmtHz(worstTarget.hz)]
										})
									]
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "sf-ac-top-grid",
							children: [
								/* Room & Atmosphere Controls */
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-inset",
									style: { display: "flex", flexDirection: "column", gap: 10 },
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "sf-ac-grid-2",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "sf-ac-field",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-label", children: "Room Preset (8+ Spaces)" }),
														/* @__PURE__ */ import_jsx_runtime.jsx("select", {
															"data-testid": "acoustics-room-preset",
															value: room.preset || "club",
															onChange: function (e) { handlePresetChange(e.target.value); },
															className: "sf-ac-select",
															children: presetsList.map(function (pr) {
																return /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: pr.id, children: pr.name + " (" + pr.l + "×" + pr.w + "×" + pr.h + "m)" }, pr.id);
															})
														})
													]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "sf-ac-field",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-label", children: "Audience Seating Mode" }),
														/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 },
															children: ["standing", "seated"].map(function (mode) {
																return /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																	type: "button",
																	onClick: function () { commitScene(applyRoomUpdate(scene, { audienceType: mode }), false); },
																	className: "sf-ac-btn " + (room.audienceType === mode ? "is-active" : ""),
																	children: mode === "standing" ? "Standing" : "Seated"
																}, mode);
															})
														})
													]
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "sf-ac-grid-3",
											children: [
												["l", "Length L (m)", 4, 120, 0.5],
												["w", "Width W (m)", 4, 80, 0.5],
												["h", "Height H (m)", 2.5, 40, 0.2]
											].map(function (spec) {
												var key = spec[0], label = spec[1], lo = spec[2], hi = spec[3], step = spec[4];
												var val = Number(room[key] || 10);
												return /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "sf-ac-field",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-label", children: [label, /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-val", children: [val.toFixed(1), " m"] })] }),
														/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "range",
															min: lo,
															max: hi,
															step: step,
															value: val,
															onChange: function (e) { commitScene(applyRoomUpdate(scene, { [key]: Number(e.target.value) }), true); },
															className: "console-slider"
														})
													]
												}, key);
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "sf-ac-grid-3",
											children: [
												["audiencePct", "Crowd Density", 0, 100, 5, "%"],
												["tempC", "Temperature", -5, 45, 1, "°C"],
												["humidityPct", "Rel. Humidity", 5, 100, 1, "%"]
											].map(function (spec) {
												var key = spec[0], label = spec[1], lo = spec[2], hi = spec[3], step = spec[4], unit = spec[5];
												var val = Number(room[key] != null ? room[key] : (key === "tempC" ? 21 : 45));
												return /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "sf-ac-field",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-label", children: [label, /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-val", children: [val, unit] })] }),
														/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "range",
															min: lo,
															max: hi,
															step: step,
															value: val,
															onChange: function (e) { commitScene(applyRoomUpdate(scene, { [key]: Number(e.target.value) }), key === "audiencePct"); },
															className: "console-slider"
														})
													]
												}, key);
											})
										}),
										/* 6-Surface Material Selectors */
										/* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "sf-ac-grid-6",
											children: SURFACES.map(function (sf) {
												var matId = (room.surfaces && room.surfaces[sf.key]) || "drywall_double";
												var matObj = (ac.MATERIALS && ac.MATERIALS[matId]) || { color: "#475569" };
												return /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "sf-ac-field",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "sf-ac-label",
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 4 }, children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-swatch", style: { backgroundColor: matObj.color || "#475569" } }), sf.label] }),
																/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-val", children: ["α=", nrcMid(matObj)] })
															]
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("select", {
															"data-testid": sf.testId,
															value: matId,
															onChange: function (e) { commitScene(applyMaterialUpdate(scene, sf.key, e.target.value), false); },
															className: "sf-ac-select",
															children: materialsList.map(function (m) {
																return /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: m.id, children: m.name + " (α " + nrcMid(m) + ")" }, m.id);
															})
														})
													]
												}, sf.key);
											})
										})
									]
								}),
								/* Listener Position + Room Summary KPIs */
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-inset",
									style: { display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 },
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											style: { display: "flex", flexDirection: "column", gap: 6 },
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-label", children: "Active Listener Position (drives IR, Audio Engine & 3D Avatar)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "sf-ac-lst-grid",
													children: [
														{ id: "foh", label: "FOH", testId: "acoustics-listener-foh", info: perListener.foh },
														{ id: "wedge", label: "Stage Wedge", testId: "acoustics-listener-wedge", info: perListener.wedge },
														{ id: "balcony", label: "Balcony", testId: "acoustics-listener-balcony", info: perListener.balcony }
													].map(function (l) {
														var pos = (scene.listeners && scene.listeners[l.id]) || { x: 0, y: 1.65, z: 0 };
														return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
															type: "button",
															"data-testid": l.testId,
															onClick: function () { if (ctx && typeof ctx.setListener === "function") ctx.setListener(l.id); },
															className: "sf-ac-lst-btn " + (activeListener === l.id ? "is-active" : ""),
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { fontWeight: 700, fontSize: 12 }, children: l.label }),
																/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { fontSize: 10, color: "#94A3B8" }, children: l.info ? l.info.totalDb.toFixed(1) + " dB SPL" : "—" }),
																/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { fontSize: 9, color: "#64748B" }, children: "(" + pos.x.toFixed(1) + ", " + pos.y.toFixed(1) + ", " + pos.z.toFixed(1) + "m)" })
															]
														}, l.id);
													})
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "sf-ac-kpi-row",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Volume" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [roomInfo ? roomInfo.volume : "—", " m³"] })] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Surface" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [roomInfo ? roomInfo.surfaceArea : "—", " m²"] })] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Sound Speed" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [roomInfo ? roomInfo.speedOfSound : "—", " m/s"] })] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "RT60 Mid" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [roomInfo ? roomInfo.rt60Mid.toFixed(2) : "—", " s"] })] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Schroeder" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [roomInfo ? roomInfo.schroederHz : "—", " Hz"] })] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Crit. Dist" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [roomInfo ? roomInfo.criticalDistM : "—", " m"] })] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Est. STI" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-v", children: metrics && metrics.stiApprox != null ? metrics.stiApprox.toFixed(2) : "—" })] })
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											style: { display: "flex", flexDirection: "column", gap: 4 },
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-label", children: ["Room Eigenmodes (Axial highlighted · ", roomInfo && roomInfo.modes ? roomInfo.modes.length : 0, " below transition)"] }),
												/* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "sf-ac-modes",
													children: (roomInfo && Array.isArray(roomInfo.modes) && roomInfo.modes.length > 0)
														? roomInfo.modes.slice(0, 18).map(function (md, i) {
															return /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																className: "sf-ac-mode-pill " + (md.type === "axial" ? "is-axial" : ""),
																title: md.type + " " + (md.axis || ""),
																children: [md.hz, "Hz [", md.order.join(","), "]"]
															}, i);
														})
														: /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-sub", children: "Open-air free-field boundary — no standing room modes." })
												})
											]
										})
									]
								})
							]
						})
					]
				}),
				/* 4 Live Physics Plots (2x2 Grid) */
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "sf-ac-grid-2",
					children: [
						/* Plot 1: Octave-band RT60 */
						/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
							className: "sf-ac-card",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-hdr",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("h3", { className: "sf-ac-title", children: "1. Octave-Band RT60 (Sabine / Eyring / Fitzroy / Blended)" }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-sub", children: ["f_S = ", roomInfo ? roomInfo.schroederHz : 0, " Hz"] })
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "sf-ac-canvas-wrap",
									children: /* @__PURE__ */ import_jsx_runtime.jsx("canvas", { ref: rt60CanvasRef, "data-testid": "acoustics-rt60-canvas", className: "sf-ac-canvas", width: 560, height: 235 })
								})
							]
						}),
						/* Plot 2: Stereo Room Impulse Response + Schroeder EDC */
						/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
							className: "sf-ac-card",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-hdr",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("h3", { className: "sf-ac-title", children: "2. Stereo Room IR & Schroeder Backward Decay" }),
										/* @__PURE__ */ import_jsx_runtime.jsx("select", {
											"aria-label": "IR Source Speaker",
											value: irSpeakerIdx,
											onChange: function (e) { setIrSpeakerIdx(Number(e.target.value)); },
											className: "sf-ac-select sf-ac-select-sm",
											style: { width: "auto", minWidth: 110 },
											children: scene.speakers.map(function (sp, idx) {
												return /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: idx, children: sp.id + " (" + sp.bus + ")" }, sp.id + "-" + idx);
											})
										})
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "sf-ac-canvas-wrap",
									children: /* @__PURE__ */ import_jsx_runtime.jsx("canvas", { ref: irCanvasRef, "data-testid": "acoustics-ir-canvas", className: "sf-ac-canvas", width: 560, height: 235 })
								}),
								irData && irData.meta && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-kpi-row",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Direct" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [irData.meta.directMs, " ms"] })] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "EDT" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [irData.meta.edtMs, " ms"] })] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "C80" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [irData.meta.c80, " dB"] })] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "D50" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [Math.round(irData.meta.d50 * 100), "%"] })] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "IR STI" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-v", children: irData.meta.stiApprox != null ? irData.meta.stiApprox.toFixed(2) : "—" })] })
									]
								})
							]
						}),
						/* Plot 3: Polar Pattern Radar + Proximity FR */
						/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
							className: "sf-ac-card",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-hdr",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("h3", { className: "sf-ac-title", children: [typeof ns.icon === "function" ? ns.icon("mic", "w-3.5 h-3.5") : null, "3. Polar Radar & Proximity FR — CH ", String(selectedMicIdx + 1).padStart(2, "0")] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-sub", children: [selectedMicSpec.name, " (", selectedMicSpec.pattern, ")"] })
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "sf-ac-canvas-wrap",
									children: /* @__PURE__ */ import_jsx_runtime.jsx("canvas", { ref: polarCanvasRef, "data-testid": "acoustics-polar-canvas", className: "sf-ac-canvas", width: 580, height: 248 })
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-kpi-row",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Sensitivity" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [selectedMicSpec.sensitivityMvPa, " mV/Pa"] })] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Self-Noise" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [selectedMicSpec.selfNoiseDbA, " dBA"] })] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Max SPL" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [selectedMicSpec.maxSplDb, " dB"] })] }),
										worstSpkAngleDeg != null && /* @__PURE__ */ import_jsx_runtime.jsxs("div", { className: "sf-ac-kpi", children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-kpi-k", children: "Worst Spk Ang" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-kpi-v", children: [Math.round(worstSpkAngleDeg), "°"] })] })
									]
								})
							]
						}),
						/* Plot 4: 2D SPL Heatmap + Feedback & Bleed Matrix */
						/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
							className: "sf-ac-card",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-hdr",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("h3", { className: "sf-ac-title", children: "4. 2D SPL Coverage Heatmap & Feedback Risk" }),
										splGrid && /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-sub", children: [splGrid.minDb.toFixed(1), " – ", splGrid.maxDb.toFixed(1), " dB SPL"] })
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "sf-ac-canvas-wrap",
									children: /* @__PURE__ */ import_jsx_runtime.jsx("canvas", { ref: splCanvasRef, "data-testid": "acoustics-spl-canvas", className: "sf-ac-canvas", width: 560, height: 290 })
								})
							]
						})
					]
				}),
				/* Feedback Risk Table + Interactive 24x24 Source->Mic Bleed Matrix */
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "sf-ac-spl-layout",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
							className: "sf-ac-card",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-hdr",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("h3", { className: "sf-ac-title", children: "Speaker × Mic Closed-Loop Feedback Matrix" }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "sf-ac-badge " + (ringAlert ? "sf-ac-badge-crit" : "sf-ac-badge-ok"),
											children: ["Worst: CH ", String(worstTarget.stripId + 1).padStart(2, "0"), " ↔ ", worstTarget.speakerId, " (", worstTarget.bus, ") @ ", fmtHz(worstTarget.hz)]
										})
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "sf-ac-table-wrap",
									style: { maxHeight: 215 },
									children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
										className: "sf-ac-table",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("thead", {
												children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Speaker" }),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Bus" }),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Mic Strip" }),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Dist / Delay" }),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Peak Hz" }),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Loop Gain" })
													]
												})
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
												children: fbEntries.length > 0 ? fbEntries.map(function (en, idx) {
													var isCrit = en.peakGainDb >= -0.45;
													return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
														className: "sf-ac-row " + (isCrit ? "is-alert" : ""),
														onClick: function () { setSelectedMicIdx(en.stripId); },
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: en.speakerId }),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-badge sf-ac-badge-warn", children: en.bus }) }),
															/* @__PURE__ */ import_jsx_runtime.jsxs("td", { children: ["CH ", String(en.stripId + 1).padStart(2, "0"), " · ", en.micModel] }),
															/* @__PURE__ */ import_jsx_runtime.jsxs("td", { children: [en.distanceM, " m / ", en.delayMs, " ms"] }),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: fmtHz(en.peakHz) }),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																style: { color: isCrit ? "#FCA5A5" : en.peakGainDb > -6 ? "#FCD34D" : "#6EE7B7", fontWeight: 700 },
																children: (en.peakGainDb >= 0 ? "+" : "") + en.peakGainDb.toFixed(1) + " dB"
															})
														]
													}, idx);
												}) : /* @__PURE__ */ import_jsx_runtime.jsx("tr", {
													children: /* @__PURE__ */ import_jsx_runtime.jsx("td", { colSpan: 6, style: { color: "#8E9BB0", textAlign: "center", padding: 14 }, children: "All sends/masters muted or below -58 dB — raise a bus fader & channel send to evaluate feedback risk." })
												})
											})
										]
									})
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
							className: "sf-ac-card",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "sf-ac-hdr",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("h3", { className: "sf-ac-title", children: "24×24 Source → Mic Bleed Matrix" }),
										/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "sf-ac-sub", children: bleedHover ? "CH" + (bleedHover.src + 1) + "→CH" + (bleedHover.mic + 1) + ": " + bleedHover.db.toFixed(1) + " dB (" + bleedHover.ms.toFixed(1) + " ms)" : "Hover / click cell" })
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									style: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" },
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("canvas", {
											ref: bleedCanvasRef,
											width: 216,
											height: 216,
											style: { borderRadius: 6, border: "1px solid #263044", cursor: "crosshair", flexShrink: 0 },
											onMouseMove: function (e) {
												if (!metrics || !metrics.bleedMatrix) return;
												var rect = e.currentTarget.getBoundingClientRect();
												var c = Math.max(0, Math.min(23, Math.floor(((e.clientX - rect.left) / rect.width) * 24)));
												var r = Math.max(0, Math.min(23, Math.floor(((e.clientY - rect.top) / rect.height) * 24)));
												var db = metrics.bleedMatrix[r] && typeof metrics.bleedMatrix[r][c] === "number" ? metrics.bleedMatrix[r][c] : -72;
												var ms = metrics.bleedDelayMs && metrics.bleedDelayMs[r] ? (metrics.bleedDelayMs[r][c] || 0) : 0;
												setBleedHover({ src: r, mic: c, db: db, ms: ms });
											},
											onMouseLeave: function () { setBleedHover(null); },
											onClick: function (e) {
												var rect = e.currentTarget.getBoundingClientRect();
												var c = Math.max(0, Math.min(23, Math.floor(((e.clientX - rect.left) / rect.width) * 24)));
												setSelectedMicIdx(c);
											}
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											style: { flex: 1, minWidth: 130, display: "flex", flexDirection: "column", gap: 6, fontSize: 11, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", color: "#94A3B8" },
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("div", { children: "Rows = Acoustic Source (CH 1–24)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("div", { children: "Cols = Receiving Mic (CH 1–24)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("div", { style: { color: "#CBD5E1" }, children: "Bright red/amber indicates high stage bleed & comb-filter risk. Click any column to inspect that mic's polar pattern." })
											]
										})
									]
								})
							]
						})
					]
				}),
				/* Microphone Patch & Placement Table (All 24 Strips) */
				/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
					className: "sf-ac-card",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "sf-ac-hdr",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("h3", { className: "sf-ac-title", children: [typeof ns.icon === "function" ? ns.icon("mic", "w-3.5 h-3.5") : null, "Microphone Patch & Stage Placement (24 Channels)"] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-ac-sub", children: ["Click row to inspect polar/proximity · Selected: CH ", String(selectedMicIdx + 1).padStart(2, "0")] })
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "sf-ac-table-wrap",
							children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
								className: "sf-ac-table",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("thead", {
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "CH" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Source" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Mic Model" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "X (m)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Y (m)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Z (m)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Aim Az°" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Aim El°" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Prox / Bleed" })
											]
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
										children: Array.from({ length: 24 }, function (_, i) {
											var st = strips[i] || {};
											var me = scene.mics.find(function (m) { return m.stripId === i; }) || scene.mics[i] || { id: "mic-" + i, stripId: i, micId: "sm58", pos: { x: 0, y: 1.5, z: -4 }, aim: { az: 180, el: 0 } };
											var pm = metrics && Array.isArray(metrics.perMic) ? metrics.perMic[i] : null;
											var isSel = selectedMicIdx === i;
											var isWorst = ringAlert && worstTarget.stripId === i;
											return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
												className: "sf-ac-row " + (isWorst ? "is-alert" : isSel ? "is-selected" : ""),
												onClick: function () { setSelectedMicIdx(i); },
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("td", { style: { fontWeight: 700, color: isWorst ? "#FCA5A5" : "#E2E8F0" }, children: String(i + 1).padStart(2, "0") }),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", { style: { maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", color: "#94A3B8" }, children: st.name || ("Input " + (i + 1)) }),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														children: /* @__PURE__ */ import_jsx_runtime.jsx("select", {
															"data-testid": "acoustics-mic-select-" + i,
															value: me.micId,
															onClick: function (e) { e.stopPropagation(); },
															onChange: function (e) {
																var nextMicId = e.target.value;
																setSelectedMicIdx(i);
																commitScene(applyMicUpdate(scene, i, { micId: nextMicId }), false);
															},
															className: "sf-ac-select sf-ac-select-sm",
															children: micsList.map(function (mc) {
																return /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: mc.id, children: mc.name }, mc.id);
															})
														})
													}),
													["x", "y", "z"].map(function (axis) {
														return /* @__PURE__ */ import_jsx_runtime.jsx("td", {
															children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "number",
																step: 0.2,
																value: me.pos[axis],
																onClick: function (e) { e.stopPropagation(); },
																onChange: function (e) {
																	var v = Number(e.target.value);
																	if (!Number.isFinite(v)) return;
																	commitScene(applyMicUpdate(scene, i, { pos: { [axis]: v } }), false);
																},
																className: "sf-ac-input sf-ac-input-sm"
															})
														}, axis);
													}),
													["az", "el"].map(function (ang) {
														return /* @__PURE__ */ import_jsx_runtime.jsx("td", {
															children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "number",
																step: 5,
																value: me.aim[ang],
																onClick: function (e) { e.stopPropagation(); },
																onChange: function (e) {
																	var v = Number(e.target.value);
																	if (!Number.isFinite(v)) return;
																	commitScene(applyMicUpdate(scene, i, { aim: { [ang]: v } }), false);
																},
																className: "sf-ac-input sf-ac-input-sm"
															})
														}, ang);
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														style: { color: "#94A3B8" },
														children: pm ? ("+" + pm.proximityBoost80HzDb + " / " + pm.maxBleedInDb + " dB") : "—"
													})
												]
											}, i);
										})
									})
								]
							})
						})
					]
				}),
				/* PA & Stage Monitor Speakers Table */
				/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
					className: "sf-ac-card",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "sf-ac-hdr",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("h3", { className: "sf-ac-title", children: [typeof ns.icon === "function" ? ns.icon("speaker", "w-3.5 h-3.5") : null, "PA & Stage Monitor Speakers (", scene.speakers.length, " Cabinets)"] }),
								/* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: function () { commitScene(addSpeaker(scene), false); },
									className: "sf-ac-btn",
									children: "+ Add Speaker"
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "sf-ac-table-wrap",
							children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
								className: "sf-ac-table",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("thead", {
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "ID" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Cabinet Model" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Bus" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "X (m)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Y (m)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Z (m)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Az°" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "El°" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "Power (W)" }),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "" })
											]
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
										children: scene.speakers.map(function (sp, idx) {
											var isWorstS = ringAlert && worstTarget.speakerId === sp.id;
											return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
												className: "sf-ac-row " + (isWorstS ? "is-alert" : ""),
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("td", { style: { fontWeight: 700, color: isWorstS ? "#FCA5A5" : "#E2E8F0" }, children: sp.id }),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														children: /* @__PURE__ */ import_jsx_runtime.jsx("select", {
															"data-testid": "acoustics-speaker-select-" + idx,
															value: sp.speakerId,
															onChange: function (e) { commitScene(applySpeakerUpdate(scene, idx, { speakerId: e.target.value }), false); },
															className: "sf-ac-select sf-ac-select-sm",
															children: speakersList.map(function (sk) {
																return /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: sk.id, children: sk.name }, sk.id);
															})
														})
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														children: /* @__PURE__ */ import_jsx_runtime.jsx("select", {
															value: sp.bus,
															onChange: function (e) { commitScene(applySpeakerUpdate(scene, idx, { bus: e.target.value }), false); },
															className: "sf-ac-select",
															style: { width: 82, padding: "3px 5px" },
															children: busOptions.map(function (bo) {
																return /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: bo.key, children: bo.label }, bo.key);
															})
														})
													}),
													["x", "y", "z"].map(function (axis) {
														return /* @__PURE__ */ import_jsx_runtime.jsx("td", {
															children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "number",
																step: 0.25,
																value: sp.pos[axis],
																onChange: function (e) {
																	var v = Number(e.target.value);
																	if (!Number.isFinite(v)) return;
																	commitScene(applySpeakerUpdate(scene, idx, { pos: { [axis]: v } }), false);
																},
																className: "sf-ac-input sf-ac-input-sm"
															})
														}, axis);
													}),
													["az", "el"].map(function (ang) {
														return /* @__PURE__ */ import_jsx_runtime.jsx("td", {
															children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "number",
																step: 2,
																value: sp.aim[ang],
																onChange: function (e) {
																	var v = Number(e.target.value);
																	if (!Number.isFinite(v)) return;
																	commitScene(applySpeakerUpdate(scene, idx, { aim: { [ang]: v } }), false);
																},
																className: "sf-ac-input sf-ac-input-sm"
															})
														}, ang);
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "number",
															step: 5,
															min: 1,
															max: 5000,
															value: sp.powerW,
															onChange: function (e) {
																var v = clampNum(e.target.value, 1, 5000, sp.powerW);
																commitScene(applySpeakerUpdate(scene, idx, { powerW: v }), false);
															},
															className: "sf-ac-input sf-ac-input-sm"
														})
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														children: scene.speakers.length > 1 && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															onClick: function () { commitScene(removeSpeaker(scene, idx), false); },
															className: "sf-ac-btn sf-ac-btn-ghost",
															title: "Remove speaker",
															children: "×"
														})
													})
												]
											}, sp.id + "-" + idx);
										})
									})
								]
							})
						})
					]
				})
			]
		});
	}

	if (typeof ns.registerTab === "function") {
		ns.registerTab({
			id: "acoustics",
			label: "Acoustic Lab",
			order: 55,
			icon: "acoustics",
			testId: "tab-acoustics",
			Component: AcousticDesigner
		});
	}
})(SF);
