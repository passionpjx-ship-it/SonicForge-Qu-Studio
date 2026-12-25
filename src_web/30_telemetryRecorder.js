// src_web/30_telemetryRecorder.js — SonicForge Qu Studio v2.2 Telemetry Recorder
// Schema: sonicforge.telemetry/1 (Contract C5)
//
// Meter scale normalization:
//   `18_App_main.js` emits `SF.bus.emit("meters", { strips[24], gr[24], masterL, masterR, lufs?, t })`
//   where simulated/hardware/engine strips & masterL/R are normally dBFS (-60..+6).
//   If an upstream caller emits legacy 0..12 LED segment integers (or sets `scale:"segments"`),
//   we convert using the exact `approxSegmentsToDb` curve from `18_App_main.js`:
//     seg <= 0  -> -60.0 dBFS
//     seg >  0  -> -54 + (min(12, seg) / 12) * 60   (10 -> -4 dB, 11 -> +1 dB, 12 -> +6 dB)
//   When `engine.getMeters()` is available and provides finite dBFS/LUFS, those values are preferred
//   if the bus payload omits `lufs` or real dBFS precision.
var SF = globalThis.SF = globalThis.SF || {};
SF.modules = SF.modules || {};

(function initTelemetryRecorder(ns) {
	var SCHEMA_VERSION = "sonicforge.telemetry/1";
	var APP_VERSION = (ns.version && typeof ns.version === "string") ? ns.version : "2.2.0";
	var STORAGE_KEY = "sonicforge_telemetry_runs_v1";
	var MAX_LOCAL_RUNS = 40;
	var SAMPLE_HZ = 10;
	var SAMPLE_INTERVAL_MS = 100;
	var STATE_EMIT_INTERVAL_MS = 500;
	var SAMPLE_COLS = ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"];
	var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
	var DEFAULT_GENRE = "Pop / Hip-Hop";
	var VALID_GENRES = ["Pop / Hip-Hop", "Rock / Full Band", "Acoustic / Vocal"];

	var activeRun = null;
	var lastCompletedRun = null;
	var runStartEpochMs = 0;
	var lastEventRelT = 0;
	var lastSampleRelT = -1;
	var sampleTimer = null;
	var stateTimer = null;
	var busUnsubs = [];
	var emittingMarker = false;
	var lastSavePromise = null;
	var idCounter = 0;

	// Live cached state from SF.bus (available before & during runs)
	var cachedSnapshot = null;
	var cachedScene = null;
	var cachedMeters = {
		strips: makeFilledArray(24, -60),
		gr: makeFilledArray(24, 0),
		masterL: -60,
		masterR: -60,
		lufs: -60,
		phaseCorr: null,
		clipCount: 0,
		peakDb: -60
	};
	var cachedMetrics = {
		gbfDb: 12,
		fohSpl: 85,
		rt60: 0.9,
		idealDelayMs: 31,
		delayErrMs: 0,
		ringAlert: false,
		loopGain: 0.2,
		worstFeedbackHz: 2500,
		worstMicStripId: 3
	};

	// Incident state tracking during an active run
	var incState = createEmptyIncState();

	function makeFilledArray(len, val) {
		var out = new Array(len);
		for (var i = 0; i < len; i++) out[i] = val;
		return out;
	}

	function createEmptyIncState() {
		return {
			clipCount: 0,
			lastRawClipCount: 0,
			inClip: false,
			clipStartT: 0,
			lastClipEmitT: -99999,
			inRing: false,
			ringStartT: 0,
			ringWorstHz: 2500,
			ringPeakNegGbf: 0,
			lastRingEmitT: -99999,
			lastSplEmitT: -99999,
			inHighSpl: false,
			lastDelayEmitT: -99999,
			inDelayErr: false,
			lastDelayErrVal: 0,
			lastPhaseEmitT: -99999,
			inPhaseBad: false,
			lastOverCompByStrip: {},
			lastAcousticsKey: ""
		};
	}

	function isFiniteNum(v) {
		return typeof v === "number" && Number.isFinite(v);
	}

	function round1(v) {
		return isFiniteNum(v) ? Number(v.toFixed(1)) : 0;
	}

	function round2(v) {
		return isFiniteNum(v) ? Number(v.toFixed(2)) : 0;
	}

	function deepClone(val) {
		if (val == null || typeof val !== "object") return val;
		try {
			return JSON.parse(JSON.stringify(val));
		} catch (err) {
			return null;
		}
	}

	function sanitizeId(raw) {
		var s = String(raw || "").trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
		if (!s || !ID_RE.test(s)) {
			idCounter += 1;
			return "run_" + Date.now().toString(36) + "_" + idCounter.toString(36);
		}
		return s;
	}

	function makeRunId() {
		idCounter += 1;
		var rand = Math.floor((Date.now() * 17 + idCounter * 997) % 1679616).toString(36);
		return sanitizeId("run_" + Date.now().toString(36) + "_" + rand + "_" + idCounter);
	}

	function sanitizeGenre(g) {
		if (typeof g === "string" && VALID_GENRES.indexOf(g) >= 0) return g;
		return DEFAULT_GENRE;
	}

	function approxSegmentsToDb(segs) {
		if (!isFiniteNum(segs) || segs <= 0) return -60;
		return Number((-54 + (Math.min(12, segs) / 12) * 60).toFixed(1));
	}

	function estimateLufsFromStereoDb(lDb, rDb) {
		var pL = Math.pow(10, Math.max(-96, lDb) / 10);
		var pR = Math.pow(10, Math.max(-96, rDb) / 10);
		var avgP = (pL + pR) * 0.5;
		if (!(avgP > 0)) return -70;
		var db = 10 * Math.log10(Math.max(1e-8, avgP)) - 0.691;
		return round1(Math.max(-70, Math.min(6, db)));
	}

	function readEngineMetersIfAvailable() {
		var ctx = (typeof ns.getCtx === "function") ? ns.getCtx() : ns.ctx;
		var eng = (ctx && ctx.engine) ? ctx.engine : ns.engine;
		if (!eng || typeof eng.getMeters !== "function") return null;
		try {
			var em = eng.getMeters();
			return (em && typeof em === "object") ? em : null;
		} catch (err) {
			return null;
		}
	}

	function detectIsSegmentScale(payload) {
		if (!payload || typeof payload !== "object") return false;
		var explicit = String(payload.scale || payload.unit || "").toLowerCase();
		if (explicit === "segments" || explicit === "led") return true;
		if (explicit === "dbfs" || explicit === "db") return false;
		if (isFiniteNum(payload.lufs)) return false;

		var vals = [];
		if (isFiniteNum(payload.masterL)) vals.push(payload.masterL);
		if (isFiniteNum(payload.masterR)) vals.push(payload.masterR);
		if (Array.isArray(payload.strips)) {
			for (var i = 0; i < payload.strips.length; i++) {
				var sv = payload.strips[i];
				if (isFiniteNum(sv)) vals.push(sv);
			}
		}
		if (vals.length === 0) return false;
		var hasPositive = false;
		for (var j = 0; j < vals.length; j++) {
			var x = vals[j];
			if (x < 0 || x > 12) return false;
			if (!Number.isInteger(x)) return false;
			if (x > 0) hasPositive = true;
		}
		return hasPositive || (Array.isArray(payload.strips) && payload.strips.length === 24 && vals.every(function (v) { return v === 0; }));
	}

	function normalizeMeters(payload, engineMeters) {
		var p = (payload && typeof payload === "object") ? payload : {};
		var em = (engineMeters && typeof engineMeters === "object") ? engineMeters : null;
		var isSeg = detectIsSegmentScale(p);
		var stripsOut = makeFilledArray(24, -60);
		var grOut = makeFilledArray(24, 0);

		for (var i = 0; i < 24; i++) {
			var sv = Array.isArray(p.strips) ? p.strips[i] : undefined;
			if (isFiniteNum(sv)) {
				stripsOut[i] = isSeg ? approxSegmentsToDb(sv) : round1(sv);
			} else if (sv && typeof sv === "object" && isFiniteNum(sv.rmsDb)) {
				stripsOut[i] = round1(sv.rmsDb);
			} else if (em && Array.isArray(em.strips) && em.strips[i] != null) {
				var ev = em.strips[i];
				if (isFiniteNum(ev)) stripsOut[i] = round1(ev);
				else if (typeof ev === "object" && isFiniteNum(ev.rmsDb)) stripsOut[i] = round1(ev.rmsDb);
			}
			var gv = Array.isArray(p.gr) ? p.gr[i] : undefined;
			if (isFiniteNum(gv)) grOut[i] = round1(Math.abs(gv));
			else if (em && Array.isArray(em.gr) && isFiniteNum(em.gr[i])) grOut[i] = round1(Math.abs(em.gr[i]));
		}

		var mL = isFiniteNum(p.masterL)
			? (isSeg ? approxSegmentsToDb(p.masterL) : round1(p.masterL))
			: (em && em.master && isFiniteNum(em.master.l) ? round1(em.master.l) : -60);
		var mR = isFiniteNum(p.masterR)
			? (isSeg ? approxSegmentsToDb(p.masterR) : round1(p.masterR))
			: (em && em.master && isFiniteNum(em.master.r) ? round1(em.master.r) : -60);

		var lufs = isFiniteNum(p.lufs)
			? round1(p.lufs)
			: (em && em.master && isFiniteNum(em.master.lufs)
				? round1(em.master.lufs)
				: (em && isFiniteNum(em.lufs) ? round1(em.lufs) : estimateLufsFromStereoDb(mL, mR)));

		var peakDb = Math.max(mL, mR);
		if (isFiniteNum(p.peakDb)) peakDb = Math.max(peakDb, round1(p.peakDb));
		for (var k = 0; k < 24; k++) {
			if (stripsOut[k] > peakDb) peakDb = stripsOut[k];
		}

		var phaseCorr = isFiniteNum(p.phaseCorr)
			? p.phaseCorr
			: (isFiniteNum(p.corr) ? p.corr : (em && em.master && isFiniteNum(em.master.phaseCorr) ? em.master.phaseCorr : null));

		var clipCount = isFiniteNum(p.clipCount) ? Math.max(0, Math.floor(p.clipCount)) : null;

		return {
			strips: stripsOut,
			gr: grOut,
			masterL: mL,
			masterR: mR,
			lufs: lufs,
			peakDb: round1(peakDb),
			phaseCorr: phaseCorr != null ? round2(phaseCorr) : null,
			clipCount: clipCount,
			scale: isSeg ? "segments->dbfs" : "dbfs"
		};
	}

	function resolveRelT(payloadT) {
		if (!activeRun) return 0;
		var rel;
		if (isFiniteNum(payloadT)) {
			if (payloadT >= 1e11) {
				rel = Math.max(0, Math.round(payloadT - runStartEpochMs));
			} else {
				rel = Math.max(0, Math.round(payloadT));
			}
		} else {
			rel = Math.max(0, Date.now() - runStartEpochMs);
		}
		if (rel > lastEventRelT) lastEventRelT = rel;
		return rel;
	}

	function pushEvent(t, kind, data) {
		if (!activeRun) return;
		activeRun.events.push({
			t: Math.max(0, Math.round(t)),
			kind: String(kind || "control"),
			data: data === undefined ? {} : deepClone(data)
		});
	}

	function pushIncident(t, incKind, severity, detail, extra) {
		if (!activeRun) return;
		var data = {
			kind: incKind,
			severity: severity || "warn",
			detail: String(detail || incKind)
		};
		if (extra && typeof extra === "object") {
			var keys = Object.keys(extra);
			for (var i = 0; i < keys.length; i++) {
				data[keys[i]] = extra[keys[i]];
			}
		}
		activeRun.events.push({
			t: Math.max(0, Math.round(t)),
			kind: "incident",
			data: data
		});
	}

	function appendSampleRow(t, force) {
		if (!activeRun) return;
		var rt = Math.max(0, Math.round(t));
		if (!force && activeRun.samples.rows.length > 0 && rt - lastSampleRelT < 80) {
			return;
		}
		lastSampleRelT = rt;
		var row = [
			rt,
			round1(cachedMeters.masterL),
			round1(cachedMeters.masterR),
			round1(cachedMeters.lufs),
			round1(cachedMetrics.gbfDb),
			round1(cachedMetrics.fohSpl),
			round2(cachedMetrics.rt60),
			Math.max(0, Math.floor(incState.clipCount))
		];
		activeRun.samples.rows.push(row);
		activeRun.samples.strips.rms.push(cachedMeters.strips.slice(0, 24));
		activeRun.samples.strips.gr.push(cachedMeters.gr.slice(0, 24));
	}

	function detectMeterIncidents(t, norm) {
		if (!activeRun) return false;
		var changed = false;

		var explicitInc = false;
		if (norm.clipCount !== null && norm.clipCount > incState.lastRawClipCount) {
			incState.clipCount += (norm.clipCount - incState.lastRawClipCount);
			incState.lastRawClipCount = norm.clipCount;
			explicitInc = true;
		}

		var isClipping = explicitInc || norm.peakDb >= -0.3 || norm.masterL >= -0.3 || norm.masterR >= -0.3;
		if (isClipping) {
			if (!explicitInc) incState.clipCount += 1;
			if (!incState.inClip || (t - incState.lastClipEmitT) >= 1000) {
				if (!incState.inClip) incState.clipStartT = t;
				incState.inClip = true;
				incState.lastClipEmitT = t;
				pushIncident(
					t,
					"clip",
					"critical",
					"Digital clipping detected (peak " + norm.peakDb.toFixed(1) + " dBFS)",
					{ peakDb: norm.peakDb, clipCount: incState.clipCount }
				);
				changed = true;
			}
		} else if (incState.inClip && norm.peakDb < -1.0) {
			incState.inClip = false;
			changed = true;
		}

		// Over-compression check (> 12 dB GR on any strip)
		for (var i = 0; i < 24; i++) {
			var grVal = norm.gr[i] || 0;
			if (grVal > 12) {
				var lastT = incState.lastOverCompByStrip[i];
				if (lastT === undefined || (t - lastT) >= 2000) {
					incState.lastOverCompByStrip[i] = t;
					pushIncident(
						t,
						"over_compression",
						"warn",
						"CH " + String(i + 1).padStart(2, "0") + " over-compressed (" + grVal.toFixed(1) + " dB GR)",
						{ ch: i, grDb: grVal }
					);
					changed = true;
				}
			}
		}

		// Phase cancellation check (correlation < 0.25)
		if (isFiniteNum(norm.phaseCorr) && norm.phaseCorr < 0.25) {
			if (!incState.inPhaseBad || (t - incState.lastPhaseEmitT) >= 2000) {
				incState.inPhaseBad = true;
				incState.lastPhaseEmitT = t;
				pushIncident(
					t,
					"phase_cancel",
					norm.phaseCorr < 0 ? "critical" : "warn",
					"Low stereo phase correlation (" + norm.phaseCorr.toFixed(2) + " < 0.25)",
					{ corr: norm.phaseCorr }
				);
				changed = true;
			}
		} else if (isFiniteNum(norm.phaseCorr) && norm.phaseCorr >= 0.35) {
			incState.inPhaseBad = false;
		}

		return changed;
	}

	function detectAcousticsIncidents(t, m) {
		if (!activeRun || !m) return false;
		var changed = false;
		var gbf = isFiniteNum(m.gbfDb) ? m.gbfDb : 12;
		var ring = Boolean(m.ringAlert) || gbf < 0;
		var worstHz = isFiniteNum(m.worstFeedbackHz) ? m.worstFeedbackHz : (isFiniteNum(m.feedbackHz) ? m.feedbackHz : 2500);

		if (ring) {
			if (!incState.inRing) {
				incState.inRing = true;
				incState.ringStartT = t;
				incState.ringWorstHz = worstHz;
				incState.ringPeakNegGbf = gbf;
				incState.lastRingEmitT = t;
				pushIncident(
					t,
					"feedback",
					"critical",
					"Feedback ring alert near " + Math.round(worstHz) + " Hz (GBF " + gbf.toFixed(1) + " dB)",
					{ gbfDb: round1(gbf), ringHz: Math.round(worstHz) }
				);
				changed = true;
			} else {
				if (gbf < incState.ringPeakNegGbf) incState.ringPeakNegGbf = gbf;
				if ((t - incState.lastRingEmitT) >= 2000) {
					incState.lastRingEmitT = t;
					pushIncident(
						t,
						"feedback",
						"critical",
						"Sustained feedback ring near " + Math.round(worstHz) + " Hz (GBF " + gbf.toFixed(1) + " dB)",
						{ gbfDb: round1(gbf), ringHz: Math.round(worstHz) }
					);
					changed = true;
				}
			}
		} else if (incState.inRing && gbf >= 3 && !m.ringAlert) {
			var recoveryMs = Math.max(0, Math.round(t - incState.ringStartT));
			incState.inRing = false;
			pushIncident(
				t,
				"feedback_recovery",
				"info",
				"Feedback recovered to +" + gbf.toFixed(1) + " dB GBF in " + recoveryMs + " ms",
				{ recoveryMs: recoveryMs, gbfDb: round1(gbf), ringHz: Math.round(incState.ringWorstHz) }
			);
			changed = true;
		}

		// Excessive FOH SPL (> 105 dBA)
		var foh = isFiniteNum(m.fohSpl) ? m.fohSpl : 85;
		if (foh > 105) {
			if (!incState.inHighSpl || (t - incState.lastSplEmitT) >= 5000) {
				incState.inHighSpl = true;
				incState.lastSplEmitT = t;
				pushIncident(
					t,
					"high_spl",
					"warn",
					"Excessive FOH SPL (" + round1(foh) + " dBA > 105 dBA)",
					{ fohSpl: round1(foh) }
				);
				changed = true;
			}
		} else if (foh <= 103) {
			incState.inHighSpl = false;
		}

		// Delay tower alignment error (> 8 ms)
		var derr = isFiniteNum(m.delayErrMs) ? m.delayErrMs : 0;
		var idealD = isFiniteNum(m.idealDelayMs) ? m.idealDelayMs : 0;
		if (derr > 8) {
			if (!incState.inDelayErr || Math.abs(derr - incState.lastDelayErrVal) >= 2 || (t - incState.lastDelayEmitT) >= 5000) {
				incState.inDelayErr = true;
				incState.lastDelayErrVal = derr;
				incState.lastDelayEmitT = t;
				pushIncident(
					t,
					"delay_error",
					"warn",
					"Delay tower misaligned by " + round1(derr) + " ms (ideal " + round1(idealD) + " ms)",
					{ delayErrMs: round1(derr), idealDelayMs: round1(idealD) }
				);
				changed = true;
			}
		} else if (derr <= 6) {
			incState.inDelayErr = false;
		}

		return changed;
	}

	function computeSummary(run) {
		var rows = (run && run.samples && Array.isArray(run.samples.rows)) ? run.samples.rows : [];
		var grRows = (run && run.samples && run.samples.strips && Array.isArray(run.samples.strips.gr))
			? run.samples.strips.gr : [];
		var events = (run && Array.isArray(run.events)) ? run.events : [];

		var peakDb = -60;
		var lufsSum = 0;
		var lufsCount = 0;
		var minGbfDb = Infinity;
		var maxFohSpl = 0;
		var lastClipCount = 0;
		for (var i = 0; i < rows.length; i++) {
			var r = rows[i];
			if (!Array.isArray(r)) continue;
			if (isFiniteNum(r[1]) && r[1] > peakDb) peakDb = r[1];
			if (isFiniteNum(r[2]) && r[2] > peakDb) peakDb = r[2];
			if (isFiniteNum(r[3])) { lufsSum += r[3]; lufsCount += 1; }
			if (isFiniteNum(r[4]) && r[4] < minGbfDb) minGbfDb = r[4];
			if (isFiniteNum(r[5]) && r[5] > maxFohSpl) maxFohSpl = r[5];
			if (isFiniteNum(r[7]) && r[7] > lastClipCount) lastClipCount = r[7];
		}

		var maxGrDb = 0;
		for (var gi = 0; gi < grRows.length; gi++) {
			var gr = grRows[gi];
			if (!Array.isArray(gr)) continue;
			for (var ch = 0; ch < gr.length; ch++) {
				if (isFiniteNum(gr[ch]) && gr[ch] > maxGrDb) maxGrDb = gr[ch];
			}
		}

		var clipIncidents = 0;
		var feedbackEvents = 0;
		var controlMoves = 0;
		var markerCount = 0;
		var incidentCount = 0;
		var maxDelayErrMs = 0;
		var corrSum = 0;
		var corrCount = 0;
		for (var ei = 0; ei < events.length; ei++) {
			var ev = events[ei];
			if (!ev) continue;
			if (ev.kind === "control" || ev.kind === "rx") controlMoves += 1;
			else if (ev.kind === "marker") markerCount += 1;
			else if (ev.kind === "scene" && ev.data && isFiniteNum(ev.data.delayErrMs)) {
				if (ev.data.delayErrMs > maxDelayErrMs) maxDelayErrMs = ev.data.delayErrMs;
			} else if (ev.kind === "incident" && ev.data) {
				var ik = ev.data.kind;
				if (ik !== "feedback_recovery") incidentCount += 1;
				if (ik === "clip") clipIncidents += 1;
				if (ik === "feedback") feedbackEvents += 1;
				if (ik === "delay_error" && isFiniteNum(ev.data.delayErrMs) && ev.data.delayErrMs > maxDelayErrMs) {
					maxDelayErrMs = ev.data.delayErrMs;
				}
				if (isFiniteNum(ev.data.corr)) { corrSum += ev.data.corr; corrCount += 1; }
				if (isFiniteNum(ev.data.peakDb) && ev.data.peakDb > peakDb) peakDb = ev.data.peakDb;
			}
		}

		var out = {
			peakDb: rows.length > 0 || peakDb > -60 ? round1(peakDb) : -60,
			avgLufs: lufsCount > 0 ? round1(lufsSum / lufsCount) : -60,
			clipEvents: Math.max(clipIncidents, lastClipCount),
			feedbackEvents: feedbackEvents,
			controlMoves: controlMoves,
			markerCount: markerCount,
			incidentCount: incidentCount,
			maxGrDb: round1(maxGrDb),
			minGbfDb: Number.isFinite(minGbfDb) ? round1(minGbfDb) : round1(cachedMetrics.gbfDb),
			maxDelayErrMs: round1(maxDelayErrMs),
			maxFohSpl: round1(maxFohSpl)
		};
		if (corrCount > 0) out.avgPhaseCorr = round2(corrSum / corrCount);
		return out;
	}

	function emitTelemetryState(extra) {
		if (!ns.bus || typeof ns.bus.emit !== "function") return;
		var elapsed = activeRun ? Math.max(0, Date.now() - runStartEpochMs, lastEventRelT) : (extra && extra.elapsedMs) || 0;
		var payload = {
			recording: Boolean(activeRun),
			runId: activeRun ? activeRun.id : (extra && extra.runId ? extra.runId : (lastCompletedRun ? lastCompletedRun.id : null)),
			elapsedMs: Math.round(elapsed),
			t: Date.now()
		};
		ns.bus.emit("telemetry_state", payload);
	}

	function readLocalRuns() {
		if (ns.storage && typeof ns.storage.getJson === "function") {
			var arr = ns.storage.getJson(STORAGE_KEY, []);
			return Array.isArray(arr) ? arr : [];
		}
		return [];
	}

	function writeLocalRuns(runs) {
		if (!ns.storage || typeof ns.storage.setJson !== "function") return false;
		var trimmed = Array.isArray(runs) ? runs.slice(0, MAX_LOCAL_RUNS) : [];
		if (ns.storage.setJson(STORAGE_KEY, trimmed)) return true;
		// Retry with fewer entries if localStorage quota is tight
		while (trimmed.length > 1) {
			trimmed.pop();
			if (ns.storage.setJson(STORAGE_KEY, trimmed)) return true;
		}
		return false;
	}

	function upsertLocalRun(run) {
		var runs = readLocalRuns().filter(function (r) { return r && r.id !== run.id; });
		runs.unshift(deepClone(run));
		writeLocalRuns(runs);
	}

	function removeLocalRun(id) {
		var runs = readLocalRuns().filter(function (r) { return r && r.id !== id; });
		writeLocalRuns(runs);
	}

	function getLocalRun(id) {
		var runs = readLocalRuns();
		for (var i = 0; i < runs.length; i++) {
			if (runs[i] && runs[i].id === id) return deepClone(runs[i]);
		}
		return null;
	}

	function buildRunSummaryFromFull(run) {
		var rows = (run.samples && Array.isArray(run.samples.rows)) ? run.samples.rows : [];
		var evs = Array.isArray(run.events) ? run.events : [];
		var score = run.score && typeof run.score === "object" ? run.score : {};
		return {
			id: run.id,
			schema: run.schema || SCHEMA_VERSION,
			name: run.name || run.id,
			startedAt: run.startedAt || null,
			endedAt: run.endedAt || null,
			durationMs: run.durationMs || 0,
			genreTarget: run.genreTarget || DEFAULT_GENRE,
			mixer: run.mixer || { model: "Qu-24", mode: "virtual" },
			score: {
				overall: isFiniteNum(score.overall) ? score.overall : null,
				grade: score.grade || "—"
			},
			summary: run.summary || computeSummary(run),
			shareToken: run.shareToken || null,
			shareUrl: run.shareUrl || (run.shareToken ? "/share/" + run.shareToken : null),
			eventCount: evs.length,
			sampleCount: rows.length,
			savedAt: run.endedAt || run.startedAt || null,
			_source: "local"
		};
	}

	function getMixerMeta(overrideMixer) {
		if (overrideMixer && typeof overrideMixer === "object") {
			return {
				model: String(overrideMixer.model || "Qu-24"),
				mode: String(overrideMixer.mode || "virtual")
			};
		}
		var ctx = (typeof ns.getCtx === "function") ? ns.getCtx() : ns.ctx;
		var conn = ctx && ctx.connection ? ctx.connection : {};
		return {
			model: conn.detectedModel ? String(conn.detectedModel) : "Qu-24",
			mode: conn.mode ? String(conn.mode) : "virtual"
		};
	}

	function gradeRunSafe(run, cfg) {
		if (ns.score && typeof ns.score.gradeRun === "function") {
			return ns.score.gradeRun(run, cfg || { genreTarget: run.genreTarget || DEFAULT_GENRE });
		}
		return {
			overall: 80,
			grade: "B-",
			genreTarget: (cfg && cfg.genreTarget) || run.genreTarget || DEFAULT_GENRE,
			categories: {},
			incidents: [],
			tips: []
		};
	}

	function persistRunServer(run, endpoint) {
		if (!ns.api || typeof ns.api.json !== "function") {
			return Promise.resolve({ ok: false, offline: true });
		}
		var path = endpoint || "/api/telemetry";
		var payload = deepClone(run);
		delete payload._source;
		delete payload.shareToken;
		delete payload.shareUrl;
		var p = ns.api.json("POST", path, payload).then(function (resp) {
			if (ns.bus && typeof ns.bus.emit === "function") {
				ns.bus.emit("telemetry_runs_changed", { id: run.id, action: "saved" });
			}
			return resp || { ok: true, id: run.id };
		}).catch(function (err) {
			return { ok: false, error: err && err.message ? err.message : String(err), status: err && err.status };
		});
		lastSavePromise = p;
		return p;
	}

	function handleBusControl(payload) {
		if (!payload) return;
		var ev = payload.event || payload;
		var src = payload.source || "ui";
		if (cachedSnapshot && typeof applyControlEventToSnapshot === "function" && ev && ev.control) {
			try {
				cachedSnapshot = applyControlEventToSnapshot(cachedSnapshot, ev);
			} catch (err) {
				// Ignore non-applicable event shapes
			}
		}
		if (!activeRun) return;
		var t = resolveRelT(payload.t);
		pushEvent(t, "control", { event: ev, source: src });
		if (cachedSnapshot) activeRun.snapshotEnd = deepClone(cachedSnapshot);
	}

	function handleBusRx(payload) {
		if (!activeRun || !payload) return;
		var t = resolveRelT(payload.t);
		pushEvent(t, "rx", payload);
	}

	function handleBusMeters(payload) {
		var em = readEngineMetersIfAvailable();
		var norm = normalizeMeters(payload, em);
		cachedMeters.strips = norm.strips;
		cachedMeters.gr = norm.gr;
		cachedMeters.masterL = norm.masterL;
		cachedMeters.masterR = norm.masterR;
		cachedMeters.lufs = norm.lufs;
		cachedMeters.peakDb = norm.peakDb;
		cachedMeters.phaseCorr = norm.phaseCorr;

		if (!activeRun) return;
		var t = resolveRelT(payload && payload.t);
		var incChanged = detectMeterIncidents(t, norm);
		appendSampleRow(t, incChanged || activeRun.samples.rows.length === 0);
	}

	function handleBusAcoustics(payload) {
		var m = (payload && payload.metrics && typeof payload.metrics === "object") ? payload.metrics : payload;
		if (!m || typeof m !== "object") return;
		if (isFiniteNum(m.gbfDb)) cachedMetrics.gbfDb = m.gbfDb;
		if (isFiniteNum(m.fohSpl)) cachedMetrics.fohSpl = m.fohSpl;
		if (isFiniteNum(m.rt60)) cachedMetrics.rt60 = m.rt60;
		if (isFiniteNum(m.idealDelayMs)) cachedMetrics.idealDelayMs = m.idealDelayMs;
		if (isFiniteNum(m.delayErrMs)) cachedMetrics.delayErrMs = m.delayErrMs;
		if (typeof m.ringAlert === "boolean") cachedMetrics.ringAlert = m.ringAlert;
		if (isFiniteNum(m.loopGain)) cachedMetrics.loopGain = m.loopGain;
		if (isFiniteNum(m.worstFeedbackHz)) cachedMetrics.worstFeedbackHz = m.worstFeedbackHz;
		if (isFiniteNum(m.worstMicStripId)) cachedMetrics.worstMicStripId = m.worstMicStripId;

		if (!activeRun) return;
		var t = resolveRelT(payload && payload.t);
		var key = [
			round1(cachedMetrics.gbfDb),
			round1(cachedMetrics.fohSpl),
			round2(cachedMetrics.rt60),
			round1(cachedMetrics.idealDelayMs),
			round1(cachedMetrics.delayErrMs),
			cachedMetrics.ringAlert ? 1 : 0,
			Math.round(cachedMetrics.worstFeedbackHz)
		].join("|");
		var incChanged = detectAcousticsIncidents(t, cachedMetrics);
		if (key !== incState.lastAcousticsKey) {
			incState.lastAcousticsKey = key;
			pushEvent(t, "scene", {
				gbfDb: round1(cachedMetrics.gbfDb),
				fohSpl: round1(cachedMetrics.fohSpl),
				rt60: round2(cachedMetrics.rt60),
				idealDelayMs: round1(cachedMetrics.idealDelayMs),
				delayErrMs: round1(cachedMetrics.delayErrMs),
				ringAlert: Boolean(cachedMetrics.ringAlert),
				worstFeedbackHz: Math.round(cachedMetrics.worstFeedbackHz)
			});
			appendSampleRow(t, incChanged || activeRun.samples.rows.length === 0);
		}
	}

	function handleBusCoachResult(payload) {
		if (!activeRun || !payload) return;
		var t = resolveRelT(payload.t);
		pushEvent(t, "drill", payload);
	}

	function handleBusMarker(payload) {
		if (emittingMarker || !activeRun) return;
		var label = (typeof payload === "string") ? payload : (payload && payload.label ? String(payload.label) : "Cue Marker");
		var t = resolveRelT(payload && payload.t);
		pushEvent(t, "marker", { label: label });
	}

	function handleBusSnapshot(payload) {
		var snap = (payload && payload.snapshot && typeof payload.snapshot === "object") ? payload.snapshot : payload;
		if (!snap || typeof snap !== "object" || !Array.isArray(snap.strips)) return;
		cachedSnapshot = deepClone(snap);
		if (activeRun) activeRun.snapshotEnd = deepClone(snap);
	}

	function handleBusScene(payload) {
		var sc = (payload && payload.scene && typeof payload.scene === "object") ? payload.scene : payload;
		if (!sc || typeof sc !== "object") return;
		cachedScene = deepClone(sc);
		if (activeRun) {
			var t = resolveRelT(payload && payload.t);
			activeRun.scene = deepClone(sc);
			pushEvent(t, "scene", { room: sc.room || null, type: "scene_update" });
		}
	}

	function handleBusAudioState(payload) {
		if (!activeRun || !payload) return;
		var t = resolveRelT(payload.t);
		pushEvent(t, "audio", payload);
	}

	function detachBus() {
		for (var i = 0; i < busUnsubs.length; i++) {
			try { busUnsubs[i](); } catch (err) {}
		}
		busUnsubs = [];
	}

	function attachBus() {
		detachBus();
		if (!ns.bus || typeof ns.bus.on !== "function") return;
		busUnsubs.push(ns.bus.on("control", handleBusControl));
		busUnsubs.push(ns.bus.on("rx", handleBusRx));
		busUnsubs.push(ns.bus.on("meters", handleBusMeters));
		busUnsubs.push(ns.bus.on("acoustics", handleBusAcoustics));
		busUnsubs.push(ns.bus.on("coach_result", handleBusCoachResult));
		busUnsubs.push(ns.bus.on("marker", handleBusMarker));
		busUnsubs.push(ns.bus.on("snapshot", handleBusSnapshot));
		busUnsubs.push(ns.bus.on("scene", handleBusScene));
		busUnsubs.push(ns.bus.on("audio_state", handleBusAudioState));
	}

	function clearTimers() {
		if (sampleTimer !== null) {
			clearInterval(sampleTimer);
			sampleTimer = null;
		}
		if (stateTimer !== null) {
			clearInterval(stateTimer);
			stateTimer = null;
		}
	}

	function start(opts) {
		var o = (opts && typeof opts === "object") ? opts : {};
		if (activeRun && !o.restart) {
			return {
				ok: true,
				alreadyRecording: true,
				id: activeRun.id,
				name: activeRun.name,
				startedAt: activeRun.startedAt,
				genreTarget: activeRun.genreTarget
			};
		}
		if (activeRun && o.restart) {
			stop();
		}

		// Re-ensure bus taps are attached in case SF.bus was replaced in a test
		if (busUnsubs.length === 0) attachBus();

		var ctx = (typeof ns.getCtx === "function") ? ns.getCtx() : ns.ctx;
		if (o.snapshot) cachedSnapshot = deepClone(o.snapshot);
		else if (ctx && ctx.snapshot) cachedSnapshot = deepClone(ctx.snapshot);
		if (o.scene) cachedScene = deepClone(o.scene);
		else if (ctx && ctx.acousticScene) cachedScene = deepClone(ctx.acousticScene);
		if (ctx && ctx.metrics) {
			if (isFiniteNum(ctx.metrics.gbfDb)) cachedMetrics.gbfDb = ctx.metrics.gbfDb;
			if (isFiniteNum(ctx.metrics.fohSpl)) cachedMetrics.fohSpl = ctx.metrics.fohSpl;
			if (isFiniteNum(ctx.metrics.rt60)) cachedMetrics.rt60 = ctx.metrics.rt60;
			if (isFiniteNum(ctx.metrics.idealDelayMs)) cachedMetrics.idealDelayMs = ctx.metrics.idealDelayMs;
			if (isFiniteNum(ctx.metrics.delayErrMs)) cachedMetrics.delayErrMs = ctx.metrics.delayErrMs;
			if (typeof ctx.metrics.ringAlert === "boolean") cachedMetrics.ringAlert = ctx.metrics.ringAlert;
		}

		runStartEpochMs = Date.now();
		lastEventRelT = 0;
		lastSampleRelT = -1;
		incState = createEmptyIncState();

		var id = o.id ? sanitizeId(o.id) : makeRunId();
		var startedAt = new Date(runStartEpochMs).toISOString();
		var defaultName = "Show Run " + startedAt.slice(0, 16).replace("T", " ");
		var name = (typeof o.name === "string" && o.name.trim()) ? o.name.trim().slice(0, 120) : defaultName;
		var genreTarget = sanitizeGenre(o.genreTarget);

		activeRun = {
			schema: SCHEMA_VERSION,
			id: id,
			name: name,
			startedAt: startedAt,
			endedAt: null,
			durationMs: 0,
			app: { version: APP_VERSION },
			mixer: getMixerMeta(o.mixer),
			genreTarget: genreTarget,
			scene: deepClone(cachedScene),
			snapshotStart: deepClone(cachedSnapshot),
			snapshotEnd: deepClone(cachedSnapshot),
			events: [],
			samples: {
				hz: SAMPLE_HZ,
				cols: SAMPLE_COLS.slice(),
				rows: [],
				strips: {
					rms: [],
					gr: []
				}
			},
			score: null,
			summary: null
		};

		// Record baseline acoustics context at t=0 if known
		pushEvent(0, "scene", {
			gbfDb: round1(cachedMetrics.gbfDb),
			fohSpl: round1(cachedMetrics.fohSpl),
			rt60: round2(cachedMetrics.rt60),
			idealDelayMs: round1(cachedMetrics.idealDelayMs),
			delayErrMs: round1(cachedMetrics.delayErrMs),
			ringAlert: Boolean(cachedMetrics.ringAlert),
			worstFeedbackHz: Math.round(cachedMetrics.worstFeedbackHz)
		});
		appendSampleRow(0, true);

		clearTimers();
		sampleTimer = setInterval(function () {
			if (!activeRun) return;
			var t = Math.max(0, Date.now() - runStartEpochMs);
			if (t > lastEventRelT) lastEventRelT = t;
			// Refresh from audio engine if active
			var em = readEngineMetersIfAvailable();
			if (em) {
				var norm = normalizeMeters(null, em);
				cachedMeters.strips = norm.strips;
				cachedMeters.gr = norm.gr;
				cachedMeters.masterL = norm.masterL;
				cachedMeters.masterR = norm.masterR;
				cachedMeters.lufs = norm.lufs;
				cachedMeters.peakDb = norm.peakDb;
				cachedMeters.phaseCorr = norm.phaseCorr;
				detectMeterIncidents(t, norm);
			}
			appendSampleRow(t, false);
		}, SAMPLE_INTERVAL_MS);

		stateTimer = setInterval(function () {
			if (!activeRun) return;
			emitTelemetryState();
		}, STATE_EMIT_INTERVAL_MS);

		emitTelemetryState({ runId: id, elapsedMs: 0 });
		return {
			ok: true,
			id: id,
			name: name,
			startedAt: startedAt,
			genreTarget: genreTarget
		};
	}

	function stop() {
		if (!activeRun) return null;
		clearTimers();

		var endEpoch = Date.now();
		var durationMs = Math.max(0, endEpoch - runStartEpochMs, lastEventRelT);
		activeRun.endedAt = new Date(runStartEpochMs + durationMs).toISOString();
		activeRun.durationMs = Math.round(durationMs);
		if (cachedSnapshot) activeRun.snapshotEnd = deepClone(cachedSnapshot);
		if (cachedScene) activeRun.scene = deepClone(cachedScene);
		if (activeRun.samples.rows.length === 0) appendSampleRow(0, true);

		var finalized = deepClone(activeRun);
		activeRun = null;

		finalized.summary = computeSummary(finalized);
		finalized.score = gradeRunSafe(finalized, { genreTarget: finalized.genreTarget || DEFAULT_GENRE });
		lastCompletedRun = finalized;

		// Persist locally immediately so offline/instant reload works
		upsertLocalRun(finalized);

		// Kick off server backup asynchronously (fetch starts synchronously inside SF.api)
		persistRunServer(finalized, "/api/telemetry");

		emitTelemetryState({ runId: finalized.id, elapsedMs: finalized.durationMs });
		if (ns.bus && typeof ns.bus.emit === "function") {
			ns.bus.emit("score_update", { score: finalized.score, runId: finalized.id });
			ns.bus.emit("telemetry_runs_changed", { id: finalized.id, action: "created" });
		}
		return deepClone(finalized);
	}

	function addMarker(label) {
		if (!activeRun) return null;
		var clean = String(label || "Cue Marker").trim().slice(0, 120) || "Cue Marker";
		var t = resolveRelT();
		pushEvent(t, "marker", { label: clean });
		if (ns.bus && typeof ns.bus.emit === "function") {
			emittingMarker = true;
			try {
				ns.bus.emit("marker", { label: clean, t: t });
			} finally {
				emittingMarker = false;
			}
		}
		return { t: t, label: clean };
	}

	function isRecording() {
		return Boolean(activeRun);
	}

	function getState() {
		if (!activeRun) {
			return {
				recording: false,
				runId: lastCompletedRun ? lastCompletedRun.id : null,
				name: lastCompletedRun ? lastCompletedRun.name : "",
				genreTarget: lastCompletedRun ? (lastCompletedRun.genreTarget || DEFAULT_GENRE) : DEFAULT_GENRE,
				elapsedMs: lastCompletedRun ? lastCompletedRun.durationMs : 0,
				sampleCount: lastCompletedRun && lastCompletedRun.samples ? lastCompletedRun.samples.rows.length : 0,
				eventCount: lastCompletedRun && Array.isArray(lastCompletedRun.events) ? lastCompletedRun.events.length : 0,
				markerCount: lastCompletedRun && lastCompletedRun.summary ? (lastCompletedRun.summary.markerCount || 0) : 0,
				incidentCount: lastCompletedRun && lastCompletedRun.summary ? (lastCompletedRun.summary.incidentCount || 0) : 0,
				lastScore: lastCompletedRun ? lastCompletedRun.score : null
			};
		}
		var elapsed = Math.max(0, Date.now() - runStartEpochMs, lastEventRelT);
		var markers = 0;
		var incidents = 0;
		for (var i = 0; i < activeRun.events.length; i++) {
			var ev = activeRun.events[i];
			if (ev.kind === "marker") markers += 1;
			else if (ev.kind === "incident" && ev.data && ev.data.kind !== "feedback_recovery") incidents += 1;
		}
		return {
			recording: true,
			runId: activeRun.id,
			name: activeRun.name,
			genreTarget: activeRun.genreTarget,
			elapsedMs: Math.round(elapsed),
			sampleCount: activeRun.samples.rows.length,
			eventCount: activeRun.events.length,
			markerCount: markers,
			incidentCount: incidents,
			lastScore: null
		};
	}

	function getCurrentRun() {
		if (!activeRun) return null;
		var copy = deepClone(activeRun);
		copy.durationMs = Math.max(0, Date.now() - runStartEpochMs, lastEventRelT);
		copy.summary = computeSummary(copy);
		copy.score = gradeRunSafe(copy, { genreTarget: copy.genreTarget || DEFAULT_GENRE });
		return copy;
	}

	function getLastRun() {
		return lastCompletedRun ? deepClone(lastCompletedRun) : null;
	}

	function listRuns() {
		var localRuns = readLocalRuns();
		var byId = new Map();
		for (var i = 0; i < localRuns.length; i++) {
			var lr = localRuns[i];
			if (lr && lr.id) byId.set(lr.id, buildRunSummaryFromFull(lr));
		}

		if (!ns.api || typeof ns.api.json !== "function") {
			return Promise.resolve(sortSummaries(Array.from(byId.values())));
		}

		return ns.api.json("GET", "/api/telemetry").then(function (resp) {
			var serverList = (resp && Array.isArray(resp.runs)) ? resp.runs : [];
			for (var j = 0; j < serverList.length; j++) {
				var sr = serverList[j];
				if (!sr || !sr.id) continue;
				var prev = byId.get(sr.id);
				var merged = {};
				if (prev) {
					var pk = Object.keys(prev);
					for (var a = 0; a < pk.length; a++) merged[pk[a]] = prev[pk[a]];
				}
				var sk = Object.keys(sr);
				for (var b = 0; b < sk.length; b++) merged[sk[b]] = sr[sk[b]];
				merged._source = "server";
				byId.set(sr.id, merged);
			}
			return sortSummaries(Array.from(byId.values()));
		}).catch(function () {
			return sortSummaries(Array.from(byId.values()));
		});
	}

	function sortSummaries(arr) {
		arr.sort(function (a, b) {
			var ta = String(a.savedAt || a.endedAt || a.startedAt || "");
			var tb = String(b.savedAt || b.endedAt || b.startedAt || "");
			if (ta !== tb) return tb.localeCompare(ta);
			return String(b.id || "").localeCompare(String(a.id || ""));
		});
		return arr;
	}

	function getRun(id) {
		var cleanId = sanitizeId(id);
		if (!ns.api || typeof ns.api.json !== "function") {
			return Promise.resolve(getLocalRun(cleanId));
		}
		return ns.api.json("GET", "/api/telemetry/" + encodeURIComponent(cleanId)).then(function (resp) {
			if (resp && resp.run && typeof resp.run === "object") {
				var run = deepClone(resp.run);
				if (resp.shareToken) run.shareToken = resp.shareToken;
				if (resp.shareUrl) run.shareUrl = resp.shareUrl;
				upsertLocalRun(run);
				return run;
			}
			return getLocalRun(cleanId);
		}).catch(function () {
			return getLocalRun(cleanId);
		});
	}

	function deleteRun(id) {
		var cleanId = sanitizeId(id);
		removeLocalRun(cleanId);
		if (lastCompletedRun && lastCompletedRun.id === cleanId) lastCompletedRun = null;

		var finish = function () {
			if (ns.bus && typeof ns.bus.emit === "function") {
				ns.bus.emit("telemetry_runs_changed", { id: cleanId, action: "deleted" });
			}
			return { ok: true, id: cleanId };
		};

		if (!ns.api || typeof ns.api.json !== "function") {
			return Promise.resolve(finish());
		}
		return ns.api.json("DELETE", "/api/telemetry/" + encodeURIComponent(cleanId))
			.then(finish)
			.catch(finish);
	}

	function importRun(jsonInput) {
		var parsed = jsonInput;
		if (typeof jsonInput === "string") {
			try {
				parsed = JSON.parse(jsonInput);
			} catch (err) {
				return Promise.reject(new Error("Invalid JSON file: " + (err && err.message ? err.message : String(err))));
			}
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return Promise.reject(new Error("Telemetry import must be a JSON object"));
		}
		if (parsed.schema !== SCHEMA_VERSION) {
			return Promise.reject(new Error("Unsupported telemetry schema: expected '" + SCHEMA_VERSION + "'"));
		}
		var run = deepClone(parsed);
		run.id = sanitizeId(run.id || makeRunId());
		run.name = String(run.name || run.id).slice(0, 120);
		run.genreTarget = sanitizeGenre(run.genreTarget);
		if (!Array.isArray(run.events)) run.events = [];
		if (!run.samples || typeof run.samples !== "object") {
			run.samples = { hz: SAMPLE_HZ, cols: SAMPLE_COLS.slice(), rows: [], strips: { rms: [], gr: [] } };
		}
		if (!Array.isArray(run.samples.cols) || run.samples.cols.length === 0) run.samples.cols = SAMPLE_COLS.slice();
		if (!Array.isArray(run.samples.rows)) run.samples.rows = [];
		run.summary = run.summary && typeof run.summary === "object" ? run.summary : computeSummary(run);
		if (!run.score || typeof run.score !== "object" || !isFiniteNum(run.score.overall)) {
			run.score = gradeRunSafe(run, { genreTarget: run.genreTarget });
		}
		upsertLocalRun(run);
		return persistRunServer(run, "/api/telemetry/import").then(function () {
			if (ns.bus && typeof ns.bus.emit === "function") {
				ns.bus.emit("telemetry_runs_changed", { id: run.id, action: "imported" });
			}
			return run;
		});
	}

	function exportUrl(id, format) {
		var fmt = String(format || "json").toLowerCase();
		if (fmt !== "json" && fmt !== "csv" && fmt !== "html") fmt = "json";
		var base = (ns.api && typeof ns.api.base === "string") ? ns.api.base.replace(/\/+$/, "") : "";
		return base + "/api/telemetry/" + encodeURIComponent(sanitizeId(id)) + "/export?format=" + encodeURIComponent(fmt);
	}

	// RFC-4180 CSV encoder with spreadsheet formula injection neutralization
	function csvSafeCell(val) {
		if (val == null) return "";
		var s;
		if (typeof val === "boolean") s = val ? "true" : "false";
		else if (typeof val === "number") s = Number.isFinite(val) ? String(val) : "";
		else if (typeof val === "object") s = JSON.stringify(val);
		else s = String(val);

		if (s.length > 0 && (s[0] === "=" || s[0] === "+" || s[0] === "-" || s[0] === "@" || s[0] === "\t" || s[0] === "\r")) {
			if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) {
				s = "'" + s;
			}
		}
		if (/[",\r\n]/.test(s)) {
			return '"' + s.replace(/"/g, '""') + '"';
		}
		return s;
	}

	function formatRunCsv(run) {
		var r = (run && typeof run === "object") ? run : {};
		var samples = (r.samples && typeof r.samples === "object") ? r.samples : {};
		var cols = (Array.isArray(samples.cols) && samples.cols.length > 0) ? samples.cols : SAMPLE_COLS;
		var rows = Array.isArray(samples.rows) ? samples.rows : [];
		var lines = [cols.map(csvSafeCell).join(",")];
		for (var i = 0; i < rows.length; i++) {
			var row = rows[i];
			if (!Array.isArray(row)) continue;
			var cells = [];
			for (var c = 0; c < cols.length; c++) {
				cells.push(csvSafeCell(c < row.length ? row[c] : ""));
			}
			lines.push(cells.join(","));
		}
		return lines.join("\r\n") + "\r\n";
	}

	function escapeHtml(val) {
		return String(val == null ? "" : val)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	function jsonForScriptTag(obj) {
		return JSON.stringify(obj)
			.replace(/&/g, "\\u0026")
			.replace(/</g, "\\u003c")
			.replace(/>/g, "\\u003e")
			.replace(/<\//g, "<\\/")
			.replace(/\u2028/g, "\\u2028")
			.replace(/\u2029/g, "\\u2029");
	}

	function scoreColor(val) {
		if (!isFiniteNum(val)) return "#64748B";
		if (val >= 85) return "#10B981";
		if (val >= 70) return "#22A7F0";
		if (val >= 50) return "#F59E0B";
		return "#E53935";
	}

	function buildSvgChart(samples) {
		var cols = (samples && Array.isArray(samples.cols)) ? samples.cols : SAMPLE_COLS;
		var rows = (samples && Array.isArray(samples.rows)) ? samples.rows : [];
		if (rows.length === 0) return '<div class="sf-empty">No telemetry samples recorded.</div>';

		var idxMap = {};
		for (var i = 0; i < cols.length; i++) idxMap[String(cols[i])] = i;
		var series = [
			["masterL", "Master L", "#22A7F0"],
			["masterR", "Master R", "#38BDF8"],
			["gbfDb", "GBF dB", "#F59E0B"],
			["fohSpl", "FOH SPL", "#10B981"]
		].filter(function (s) { return idxMap[s[0]] !== undefined; });
		if (series.length === 0) return '<div class="sf-empty">No chartable columns.</div>';

		var tIdx = idxMap.t !== undefined ? idxMap.t : 0;
		var step = Math.max(1, Math.floor(rows.length / 360));
		var sampled = [];
		for (var ri = 0; ri < rows.length; ri++) {
			if (ri % step === 0 || ri === rows.length - 1) sampled.push(rows[ri]);
		}
		var tMin = Infinity, tMax = -Infinity, yMin = Infinity, yMax = -Infinity;
		for (var si = 0; si < sampled.length; si++) {
			var r = sampled[si];
			var tv = isFiniteNum(r[tIdx]) ? r[tIdx] : si * 100;
			if (tv < tMin) tMin = tv;
			if (tv > tMax) tMax = tv;
			for (var k = 0; k < series.length; k++) {
				var yv = r[idxMap[series[k][0]]];
				if (isFiniteNum(yv)) {
					if (yv < yMin) yMin = yv;
					if (yv > yMax) yMax = yv;
				}
			}
		}
		if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) return '<div class="sf-empty">No numeric samples.</div>';
		yMin = Math.floor(yMin / 5) * 5;
		yMax = Math.ceil(yMax / 5) * 5;
		if (yMax <= yMin) yMax = yMin + 10;
		var tSpan = Math.max(1, tMax - tMin);
		var ySpan = yMax - yMin;

		var w = 880, h = 240, padL = 48, padR = 16, padT = 16, padB = 28;
		var pw = w - padL - padR, ph = h - padT - padB;
		var parts = [
			'<svg viewBox="0 0 ' + w + " " + h + '" class="sf-chart" role="img" aria-label="Telemetry chart">',
			'<rect x="' + padL + '" y="' + padT + '" width="' + pw + '" height="' + ph + '" fill="#090B0F" stroke="#222938" rx="4"/>'
		];
		for (var g = 0; g <= 4; g++) {
			var frac = g / 4;
			var py = padT + frac * ph;
			var val = yMax - frac * ySpan;
			parts.push('<line x1="' + padL + '" y1="' + py.toFixed(1) + '" x2="' + (w - padR) + '" y2="' + py.toFixed(1) + '" stroke="#1C2230"/>');
			parts.push('<text x="' + (padL - 6) + '" y="' + (py + 4).toFixed(1) + '" text-anchor="end" fill="#8E9BB0" font-size="11" font-family="ui-monospace,monospace">' + val.toFixed(0) + "</text>");
		}
		var legend = [];
		for (var s = 0; s < series.length; s++) {
			var colIdx = idxMap[series[s][0]];
			var pts = [];
			for (var pi = 0; pi < sampled.length; pi++) {
				var row = sampled[pi];
				var pv = row[colIdx];
				if (!isFiniteNum(pv)) continue;
				var ptv = isFiniteNum(row[tIdx]) ? row[tIdx] : pi * 100;
				var px = padL + ((ptv - tMin) / tSpan) * pw;
				var py2 = padT + (1 - (pv - yMin) / ySpan) * ph;
				pts.push(px.toFixed(1) + "," + py2.toFixed(1));
			}
			if (pts.length > 0) {
				parts.push('<polyline fill="none" stroke="' + series[s][2] + '" stroke-width="2" points="' + pts.join(" ") + '"/>');
				legend.push('<span class="sf-leg"><i style="background:' + series[s][2] + '"></i>' + escapeHtml(series[s][1]) + "</span>");
			}
		}
		parts.push("</svg>");
		return parts.join("") + '<div class="sf-legend">' + legend.join("") + "</div>";
	}

	function formatRunHtml(run) {
		var r = (run && typeof run === "object") ? run : {};
		var runId = sanitizeId(r.id || "run");
		var name = String(r.name || runId);
		var score = (r.score && typeof r.score === "object") ? r.score : {};
		var overall = isFiniteNum(score.overall) ? Math.round(score.overall) : null;
		var grade = String(score.grade || "—");
		var gColor = scoreColor(overall);
		var summary = (r.summary && typeof r.summary === "object") ? r.summary : computeSummary(r);
		var mixer = (r.mixer && typeof r.mixer === "object") ? r.mixer : { model: "Qu-24", mode: "virtual" };
		var durSec = (isFiniteNum(r.durationMs) ? r.durationMs : 0) / 1000;

		var cats = (score.categories && typeof score.categories === "object") ? score.categories : {};
		var catKeys = Object.keys(cats);
		var catHtml = catKeys.map(function (ck) {
			var c = cats[ck] || {};
			var sc = isFiniteNum(c.score) ? Math.max(0, Math.min(100, c.score)) : 0;
			var wt = isFiniteNum(c.weight) ? Math.round(c.weight * 100) + "%" : "";
			var findings = Array.isArray(c.findings) ? c.findings : [];
			var fHtml = findings.length
				? "<ul>" + findings.map(function (f) { return "<li>" + escapeHtml(f) + "</li>"; }).join("") + "</ul>"
				: "";
			return '<div class="sf-cat"><div class="sf-cat-h"><span>' + escapeHtml(ck) + (wt ? " (" + escapeHtml(wt) + ")" : "") +
				'</span><strong style="color:' + scoreColor(sc) + '">' + Math.round(sc) + "</strong></div>" +
				'<div class="sf-bar"><div style="width:' + sc.toFixed(1) + "%;background:" + scoreColor(sc) + '"></div></div>' + fHtml + "</div>";
		}).join("");

		var incs = Array.isArray(score.incidents) ? score.incidents : [];
		var incHtml = incs.length
			? '<table class="sf-tbl"><thead><tr><th>Time</th><th>Type</th><th>Severity</th><th>Detail</th></tr></thead><tbody>' +
				incs.slice(0, 200).map(function (inc) {
					var ts = ((isFiniteNum(inc.t) ? inc.t : 0) / 1000).toFixed(2) + "s";
					return "<tr><td>" + escapeHtml(ts) + "</td><td>" + escapeHtml(inc.kind) + "</td><td>" + escapeHtml(inc.severity) + "</td><td>" + escapeHtml(inc.detail) + "</td></tr>";
				}).join("") + "</tbody></table>"
			: '<div class="sf-empty">No incidents recorded.</div>';

		var tips = Array.isArray(score.tips) ? score.tips : [];
		var tipsHtml = tips.length
			? "<ul>" + tips.map(function (t) { return "<li>" + escapeHtml(t) + "</li>"; }).join("") + "</ul>"
			: '<div class="sf-empty">No coaching tips.</div>';

		return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
			"<title>" + escapeHtml(name) + " — SonicForge Qu Studio Report</title>" +
			"<style>" +
			"body{margin:0;padding:24px;background:#0D1017;color:#E8EDF5;font-family:system-ui,-apple-system,sans-serif;line-height:1.45}" +
			".w{max-width:960px;margin:0 auto;display:flex;flex-direction:column;gap:16px}" +
			".card{background:#13171F;border:1px solid #222938;border-radius:10px;padding:18px}" +
			".hdr{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}" +
			".meta{color:#8E9BB0;font-size:13px}.grade{font-size:34px;font-weight:800}" +
			".kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}" +
			".kpi{background:#090B0F;border:1px solid #222938;border-radius:8px;padding:12px}" +
			".kpi b{display:block;font-size:19px;margin-top:4px;font-family:ui-monospace,monospace}" +
			".cats{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}" +
			".sf-cat{background:#090B0F;border:1px solid #222938;border-radius:8px;padding:12px}" +
			".sf-cat-h{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}" +
			".sf-bar{height:7px;background:#1B2230;border-radius:99px;overflow:hidden}.sf-bar div{height:100%}" +
			".sf-cat ul{margin:8px 0 0 16px;padding:0;font-size:12px;color:#8E9BB0}" +
			".sf-chart{width:100%;height:auto;display:block}.sf-legend{display:flex;gap:14px;margin-top:8px;font-size:12px;color:#8E9BB0}" +
			".sf-leg i{display:inline-block;width:10px;height:3px;margin-right:6px;vertical-align:middle}" +
			".sf-tbl{width:100%;border-collapse:collapse;font-size:13px}.sf-tbl th,.sf-tbl td{padding:8px;border-bottom:1px solid #222938;text-align:left}" +
			".sf-empty{color:#8E9BB0;font-size:13px}</style></head><body><div class=\"w\">" +
			'<div class="card hdr"><div><h1 style="margin:0 0 6px">' + escapeHtml(name) + '</h1><div class="meta">ID: ' + escapeHtml(runId) +
			" &middot; " + escapeHtml(mixer.model) + " (" + escapeHtml(mixer.mode) + ") &middot; " + durSec.toFixed(1) + "s</div></div>" +
			'<div style="text-align:right"><span class="grade" style="color:' + gColor + '">' + escapeHtml(grade) + "</span><div>" +
			(overall !== null ? overall : "—") + " / 100</div></div></div>" +
			'<div class="kpis">' +
			'<div class="kpi"><span class="meta">Peak dBFS</span><b>' + escapeHtml(summary.peakDb) + "</b></div>" +
			'<div class="kpi"><span class="meta">Avg LUFS</span><b>' + escapeHtml(summary.avgLufs) + "</b></div>" +
			'<div class="kpi"><span class="meta">Clip Events</span><b>' + escapeHtml(summary.clipEvents) + "</b></div>" +
			'<div class="kpi"><span class="meta">Feedback Events</span><b>' + escapeHtml(summary.feedbackEvents) + "</b></div>" +
			'<div class="kpi"><span class="meta">Control Moves</span><b>' + escapeHtml(summary.controlMoves) + "</b></div>" +
			"</div>" +
			'<div class="card"><h2 style="margin-top:0">Scorecard Categories</h2><div class="cats">' + catHtml + "</div></div>" +
			'<div class="card"><h2 style="margin-top:0">Telemetry Chart</h2>' + buildSvgChart(r.samples) + "</div>" +
			'<div class="card"><h2 style="margin-top:0">Incidents</h2>' + incHtml + "</div>" +
			'<div class="card"><h2 style="margin-top:0">Coaching Tips</h2>' + tipsHtml + "</div>" +
			"</div>" +
			'<script type="application/json" id="sf-run-data">' + jsonForScriptTag(r) + "</script></body></html>";
	}

	function triggerBlobDownload(content, mime, filename) {
		if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function" || typeof document === "undefined") {
			return false;
		}
		var blob = new Blob([content], { type: mime });
		var url = URL.createObjectURL(blob);
		var a = document.createElement("a");
		a.href = url;
		a.download = filename;
		if (document.body && typeof document.body.appendChild === "function") document.body.appendChild(a);
		if (typeof a.click === "function") a.click();
		setTimeout(function () {
			try { URL.revokeObjectURL(url); } catch (e) {}
			try { if (a.remove) a.remove(); } catch (e) {}
		}, 500);
		return true;
	}

	function downloadRun(run, format) {
		var r = (run && typeof run === "object") ? run : lastCompletedRun;
		if (!r) return Promise.resolve({ ok: false, error: "No run selected" });
		var fmt = String(format || "json").toLowerCase();
		if (fmt !== "json" && fmt !== "csv" && fmt !== "html") fmt = "json";
		var safeFn = sanitizeId(r.id || "run").slice(0, 48);
		var filename = "sonicforge_run_" + safeFn + "." + fmt;

		var offlineFallback = function () {
			var content, mime;
			if (fmt === "csv") {
				content = formatRunCsv(r);
				mime = "text/csv;charset=utf-8";
			} else if (fmt === "html") {
				content = formatRunHtml(r);
				mime = "text/html;charset=utf-8";
			} else {
				content = JSON.stringify(r, null, 2);
				mime = "application/json;charset=utf-8";
			}
			var downloaded = triggerBlobDownload(content, mime, filename);
			return { ok: true, offline: true, downloaded: downloaded, filename: filename, mime: mime, content: content };
		};

		// Prefer server export if available and run is persisted, else fallback cleanly to Blob
		if (r.id && ns.api && typeof ns.api.blob === "function" && r._source !== "local" && !activeRun) {
			return ns.api.blob("GET", exportUrl(r.id, fmt)).then(function (res) {
				return res.text().then(function (txt) {
					var mime = fmt === "csv" ? "text/csv;charset=utf-8" : (fmt === "html" ? "text/html;charset=utf-8" : "application/json;charset=utf-8");
					var downloaded = triggerBlobDownload(txt, mime, filename);
					return { ok: true, offline: false, downloaded: downloaded, filename: filename, mime: mime, content: txt };
				});
			}).catch(offlineFallback);
		}
		return Promise.resolve(offlineFallback());
	}

	function updateLocalShare(id, token, url) {
		var runs = readLocalRuns();
		var changed = false;
		for (var i = 0; i < runs.length; i++) {
			if (runs[i] && runs[i].id === id) {
				runs[i].shareToken = token || null;
				runs[i].shareUrl = url || null;
				changed = true;
				break;
			}
		}
		if (changed) writeLocalRuns(runs);
	}

	function createShareLink(id) {
		var cleanId = sanitizeId(id);
		if (!ns.api || typeof ns.api.json !== "function") {
			return Promise.reject(new Error("Share links require the SonicForge server API"));
		}
		var ensureSaved = lastSavePromise
			? lastSavePromise.catch(function () { return null; })
			: Promise.resolve(null);

		return ensureSaved.then(function () {
			return ns.api.json("POST", "/api/telemetry/" + encodeURIComponent(cleanId) + "/share").catch(function (err) {
				if (err && err.status === 404) {
					var local = getLocalRun(cleanId);
					if (!local) throw err;
					return persistRunServer(local, "/api/telemetry").then(function () {
						return ns.api.json("POST", "/api/telemetry/" + encodeURIComponent(cleanId) + "/share");
					});
				}
				throw err;
			});
		}).then(function (resp) {
			var token = resp && resp.token ? String(resp.token) : null;
			var url = resp && resp.url ? String(resp.url) : (token ? "/share/" + token : null);
			updateLocalShare(cleanId, token, url);
			if (ns.bus && typeof ns.bus.emit === "function") {
				ns.bus.emit("telemetry_runs_changed", { id: cleanId, action: "shared", shareUrl: url });
			}
			return { ok: true, token: token, url: url, shareUrl: url };
		});
	}

	function revokeShareLink(id) {
		var cleanId = sanitizeId(id);
		if (!ns.api || typeof ns.api.json !== "function") {
			updateLocalShare(cleanId, null, null);
			return Promise.resolve({ ok: true, revoked: 0 });
		}
		return ns.api.json("DELETE", "/api/telemetry/" + encodeURIComponent(cleanId) + "/share").then(function (resp) {
			updateLocalShare(cleanId, null, null);
			if (ns.bus && typeof ns.bus.emit === "function") {
				ns.bus.emit("telemetry_runs_changed", { id: cleanId, action: "unshared" });
			}
			return resp || { ok: true, revoked: 1 };
		});
	}

	// Attach bus listeners immediately so live state is cached before start()
	attachBus();

	var api = {
		SCHEMA: SCHEMA_VERSION,
		STORAGE_KEY: STORAGE_KEY,
		SAMPLE_COLS: SAMPLE_COLS,
		SAMPLE_HZ: SAMPLE_HZ,
		start: start,
		stop: stop,
		addMarker: addMarker,
		isRecording: isRecording,
		getState: getState,
		getCurrentRun: getCurrentRun,
		getLastRun: getLastRun,
		listRuns: listRuns,
		getRun: getRun,
		deleteRun: deleteRun,
		importRun: importRun,
		exportUrl: exportUrl,
		downloadRun: downloadRun,
		formatRunCsv: formatRunCsv,
		formatRunHtml: formatRunHtml,
		createShareLink: createShareLink,
		revokeShareLink: revokeShareLink,
		normalizeMeters: normalizeMeters,
		computeSummary: computeSummary,
		sanitizeId: sanitizeId,
		attachBus: attachBus,
		detachBus: detachBus
	};
	Object.defineProperty(api, "lastSavePromise", {
		enumerable: true,
		get: function () { return lastSavePromise; }
	});

	ns.telemetry = api;
	ns.modules.telemetry = api;
})(SF);
