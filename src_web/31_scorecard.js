// src_web/31_scorecard.js — SonicForge Qu Studio v2.2 Deterministic Scorecard & Live Grader
// Pure, deterministic grading engine across 9 weighted categories (sum = 100%).
// Incorporates exact thresholds ported from sonicforge_python_ear_trainer_(23).py (handoff §3.3–3.4).
var SF = globalThis.SF = globalThis.SF || {};
SF.modules = SF.modules || {};

(function initScorecard(ns) {
	var WEIGHTS = {
		gainStaging: 0.15,
		clipping: 0.15,
		feedback: 0.15,
		eqHygiene: 0.10,
		dynamics: 0.10,
		balance: 0.10,
		timing: 0.10,
		reactions: 0.10,
		ears: 0.05
	};

	var CATEGORY_ORDER = [
		"gainStaging",
		"clipping",
		"feedback",
		"eqHygiene",
		"dynamics",
		"balance",
		"timing",
		"reactions",
		"ears"
	];

	var CATEGORY_META = {
		gainStaging: { label: "Gain Staging", short: "Gain" },
		clipping: { label: "Clipping Control", short: "Clips" },
		feedback: { label: "Feedback / GBF", short: "GBF" },
		eqHygiene: { label: "EQ Hygiene", short: "EQ" },
		dynamics: { label: "Dynamics", short: "Dyn" },
		balance: { label: "Mix Balance", short: "Balance" },
		timing: { label: "Delay / Timing", short: "Timing" },
		reactions: { label: "Reaction Time", short: "React" },
		ears: { label: "Ears / Coaching", short: "Ears" }
	};

	var ISO_BAND_FREQS = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

	// Verbatim from spec_miner_ear_trainer/handoff.md §3.3 (GENRE_REF_CURVES)
	var GENRE_TARGETS = {
		"Pop / Hip-Hop": {
			name: "Pop / Hip-Hop",
			bands: { 31: -1.5, 63: 2.5, 125: 0.8, 250: -1.2, 500: -1.5, 1000: -0.2, 2000: 0.6, 4000: 1.2, 8000: 1.8, 16000: 1.0 },
			crestDb: 8.8,
			widthPct: 52.0,
			corr: 0.78
		},
		"Rock / Full Band": {
			name: "Rock / Full Band",
			bands: { 31: -4.0, 63: 1.2, 125: 1.5, 250: 0.2, 500: -0.6, 1000: 1.0, 2000: 1.6, 4000: 1.4, 8000: 0.6, 16000: -1.0 },
			crestDb: 10.5,
			widthPct: 46.0,
			corr: 0.82
		},
		"Acoustic / Vocal": {
			name: "Acoustic / Vocal",
			bands: { 31: -6.0, 63: -1.5, 125: 0.5, 250: 0.8, 500: 0.2, 1000: 0.6, 2000: 0.9, 4000: 0.8, 8000: 1.2, 16000: 1.4 },
			crestDb: 13.2,
			widthPct: 38.0,
			corr: 0.88
		}
	};

	var DEFAULT_GENRE = "Pop / Hip-Hop";

	function isFiniteNum(v) {
		return typeof v === "number" && Number.isFinite(v);
	}

	function clampScore(v) {
		if (!isFiniteNum(v)) return 0;
		return Math.max(0, Math.min(100, Math.round(v)));
	}

	function scoreToGrade(score) {
		var s = isFiniteNum(score) ? score : 0;
		if (s >= 97) return "A+";
		if (s >= 93) return "A";
		if (s >= 90) return "A-";
		if (s >= 87) return "B+";
		if (s >= 83) return "B";
		if (s >= 80) return "B-";
		if (s >= 77) return "C+";
		if (s >= 73) return "C";
		if (s >= 70) return "C-";
		if (s >= 67) return "D+";
		if (s >= 63) return "D";
		if (s >= 60) return "D-";
		return "F";
	}

	function resolveGenreTarget(cfg, run) {
		var requested = (cfg && cfg.genreTarget) || (run && run.genreTarget) || DEFAULT_GENRE;
		if (typeof requested === "string" && GENRE_TARGETS[requested]) {
			return GENRE_TARGETS[requested];
		}
		return GENRE_TARGETS[DEFAULT_GENRE];
	}

	function colIndexMap(cols) {
		var map = {};
		var list = Array.isArray(cols) && cols.length > 0
			? cols
			: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"];
		for (var i = 0; i < list.length; i++) {
			map[String(list[i])] = i;
		}
		return map;
	}

	function isBassOrKickStrip(strip) {
		if (!strip) return false;
		if (String(strip.cat || "").toLowerCase() === "bass") return true;
		var label = (String(strip.name || "") + " " + String(strip.sourceNote || "")).toLowerCase();
		return /\b(kick|kik|bd|bass|sub|808|low\s*end|floor\s*tom)\b/.test(label);
	}

	function isStripPreFaderSendActive(strip) {
		if (!strip || strip.mute || !strip.sends || typeof strip.sends !== "object") return false;
		var keys = Object.keys(strip.sends);
		for (var i = 0; i < keys.length; i++) {
			var k = keys[i];
			if (strip.mixAssigns && strip.mixAssigns[k] === false) continue;
			if (typeof SF !== "undefined" && SF.patch && typeof SF.patch.isOutputActive === "function" && !SF.patch.isOutputActive(k)) continue;
			var isPre = (strip.mixPrePost && typeof strip.mixPrePost[k] === "boolean")
				? strip.mixPrePost[k]
				: /^M\d/.test(k);
			if (!isPre) continue;
			var db = strip.sends[k];
			if (isFiniteNum(db) && db > -58) return true;
		}
		return false;
	}

	function isActiveStrip(strip) {
		if (!strip || strip.mute) return false;
		if (typeof strip.id === "number" && typeof SF !== "undefined" && SF.patch && typeof SF.patch.isInputActive === "function" && !SF.patch.isInputActive(strip.id)) return false;
		if (isFiniteNum(strip.fader) && strip.fader > -58 && strip.lrAssign !== false) return true;
		if (isStripPreFaderSendActive(strip)) return true;
		return false;
	}

	function isMitigatingControl(ev, inc) {
		if (!ev || ev.kind !== "control") return false;
		var data = ev.data && ev.data.event ? ev.data.event : ev.data;
		if (!data || !data.control) return false;
		var c = data.control;
		if (c === "mute" && data.mute === true) return true;
		if (c === "bus_mute" && data.mute === true) return true;
		if (c === "fader" && isFiniteNum(data.db) && data.db <= -3) return true;
		if (c === "bus_fader" && isFiniteNum(data.db) && data.db <= -3) return true;
		if (c === "preamp_gain" && isFiniteNum(data.gainDb) && data.gainDb <= 35) return true;
		if (inc && inc.kind === "feedback") {
			if (c === "send" && isFiniteNum(data.db) && data.db <= -6) return true;
			if (c === "mix_assign" && data.value === false) return true;
			if (c === "mix_pre_post" && data.pre === false) return true;
			if (c === "peq_gain" && isFiniteNum(data.gain) && data.gain <= -2) return true;
			if (c === "geq_band" && isFiniteNum(data.db) && data.db <= -2) return true;
		}
		return false;
	}

	function collectIncidents(run, colMap, rows, grRows, events) {
		var incidents = [];
		var seenKeys = {};

		function addInc(t, kind, severity, detail, extra) {
			var rt = Math.max(0, Math.round(isFiniteNum(t) ? t : 0));
			var bucket = Math.floor(rt / 250);
			var key = kind + "@" + bucket;
			if (seenKeys[key]) return;
			seenKeys[key] = true;
			var item = {
				t: rt,
				kind: String(kind),
				severity: String(severity || "warn"),
				detail: String(detail || kind)
			};
			if (extra && typeof extra === "object") {
				var ks = Object.keys(extra);
				for (var i = 0; i < ks.length; i++) item[ks[i]] = extra[ks[i]];
			}
			incidents.push(item);
		}

		// 1) Explicit incident events recorded during capture
		for (var i = 0; i < events.length; i++) {
			var ev = events[i];
			if (ev && ev.kind === "incident" && ev.data) {
				addInc(ev.t, ev.data.kind || "incident", ev.data.severity || "warn", ev.data.detail || ev.data.kind || "Incident", ev.data);
			}
		}

		// 2) Synthesize missing incidents directly from samples (for hand-built run fixtures)
		var tIdx = colMap.t !== undefined ? colMap.t : 0;
		var mlIdx = colMap.masterL;
		var mrIdx = colMap.masterR;
		var gbfIdx = colMap.gbfDb;
		var splIdx = colMap.fohSpl;
		var clipIdx = colMap.clipCount;
		var prevClip = 0;
		var synthInRing = false;
		var synthRingStart = 0;
		var lastSynthClipT = -99999;
		var lastSynthRingT = -99999;
		var lastSynthSplT = -99999;

		for (var ri = 0; ri < rows.length; ri++) {
			var row = rows[ri];
			if (!Array.isArray(row)) continue;
			var t = isFiniteNum(row[tIdx]) ? row[tIdx] : ri * 100;
			var ml = mlIdx !== undefined && isFiniteNum(row[mlIdx]) ? row[mlIdx] : -60;
			var mr = mrIdx !== undefined && isFiniteNum(row[mrIdx]) ? row[mrIdx] : -60;
			var cc = clipIdx !== undefined && isFiniteNum(row[clipIdx]) ? row[clipIdx] : prevClip;

			if (cc > prevClip || ml >= -0.3 || mr >= -0.3) {
				if (t - lastSynthClipT >= 1000) {
					lastSynthClipT = t;
					addInc(t, "clip", "critical", "Digital clipping detected (peak " + Math.max(ml, mr).toFixed(1) + " dBFS)", { peakDb: Math.max(ml, mr) });
				}
			}
			prevClip = Math.max(prevClip, cc);

			if (gbfIdx !== undefined && isFiniteNum(row[gbfIdx])) {
				var gbf = row[gbfIdx];
				if (gbf < 0) {
					if (!synthInRing || t - lastSynthRingT >= 2000) {
						if (!synthInRing) synthRingStart = t;
						synthInRing = true;
						lastSynthRingT = t;
						addInc(t, "feedback", "critical", "Feedback ring alert (GBF " + gbf.toFixed(1) + " dB)", { gbfDb: gbf });
					}
				} else if (synthInRing && gbf >= 3) {
					synthInRing = false;
					addInc(t, "feedback_recovery", "info", "Feedback recovered to +" + gbf.toFixed(1) + " dB GBF in " + Math.round(t - synthRingStart) + " ms", {
						recoveryMs: Math.max(0, Math.round(t - synthRingStart)),
						gbfDb: gbf
					});
				}
			}

			if (splIdx !== undefined && isFiniteNum(row[splIdx]) && row[splIdx] > 105 && t - lastSynthSplT >= 5000) {
				lastSynthSplT = t;
				addInc(t, "high_spl", "warn", "Excessive FOH SPL (" + row[splIdx].toFixed(1) + " dBA > 105 dBA)", { fohSpl: row[splIdx] });
			}
		}

		// Over-compression synthesis from strip GR matrix
		var lastOverByCh = {};
		for (var gi = 0; gi < grRows.length; gi++) {
			var gr = grRows[gi];
			if (!Array.isArray(gr)) continue;
			var gt = (rows[gi] && isFiniteNum(rows[gi][tIdx])) ? rows[gi][tIdx] : gi * 100;
			for (var ch = 0; ch < gr.length; ch++) {
				if (isFiniteNum(gr[ch]) && gr[ch] > 12) {
					if (lastOverByCh[ch] === undefined || gt - lastOverByCh[ch] >= 2000) {
						lastOverByCh[ch] = gt;
						addInc(gt, "over_compression", "warn", "CH " + String(ch + 1).padStart(2, "0") + " over-compressed (" + gr[ch].toFixed(1) + " dB GR)", { ch: ch, grDb: gr[ch] });
					}
				}
			}
		}

		// Delay tower error synthesis from scene events
		for (var ei = 0; ei < events.length; ei++) {
			var sev = events[ei];
			if (sev && sev.kind === "scene" && sev.data && isFiniteNum(sev.data.delayErrMs) && sev.data.delayErrMs > 8) {
				addInc(sev.t, "delay_error", "warn", "Delay tower misaligned by " + sev.data.delayErrMs.toFixed(1) + " ms (ideal " + (isFiniteNum(sev.data.idealDelayMs) ? sev.data.idealDelayMs.toFixed(0) : "?") + " ms)", {
					delayErrMs: sev.data.delayErrMs,
					idealDelayMs: sev.data.idealDelayMs
				});
			}
		}

		incidents.sort(function (a, b) {
			if (a.t !== b.t) return a.t - b.t;
			return a.kind.localeCompare(b.kind);
		});
		return incidents;
	}

	function gradeGainStaging(snap, peakDb, hasSignalRows) {
		var score = 100;
		var findings = [];
		var strips = (snap && Array.isArray(snap.strips)) ? snap.strips : [];
		var slammed = 0;
		var hotPre = 0;
		var lowPreHotFader = 0;
		var activeCount = 0;
		var faderSum = 0;

		for (var i = 0; i < strips.length; i++) {
			var s = strips[i];
			if (!isActiveStrip(s)) continue;
			activeCount += 1;
			faderSum += s.fader;
			if (s.fader > 5) {
				slammed += 1;
				score -= 8;
			} else if (s.fader > 1) {
				score -= 2;
			}
			if (isFiniteNum(s.gain)) {
				if (s.gain > 50) {
					hotPre += 1;
					score -= 6;
				} else if (s.gain >= 45) {
					score -= 2;
				} else if (s.gain < 6 && s.fader > -5) {
					lowPreHotFader += 1;
					score -= 4;
				}
			}
		}

		if (slammed > 0) findings.push(slammed + " active strip(s) slammed above +5 dB fader.");
		if (hotPre > 0) findings.push(hotPre + " active strip(s) running extreme preamp gain (> 50 dB).");
		if (lowPreHotFader > 0) findings.push(lowPreHotFader + " strip(s) show low preamp (< 6 dB) compensated with hot fader (> -5 dB).");

		var lr = snap && snap.busMasters && snap.busMasters.LR;
		if (lr && !lr.mute && isFiniteNum(lr.fader)) {
			if (lr.fader > 4) {
				score -= 12;
				findings.push("Main LR master fader pushed hot (+" + lr.fader.toFixed(1) + " dB).");
			} else if (activeCount > 0 && lr.fader < -20 && (faderSum / activeCount) > 0) {
				score -= 10;
				findings.push("Main LR master heavily pulled back while channel faders run above unity.");
			}
		}

		if (hasSignalRows) {
			if (peakDb > -0.3) {
				score -= 18;
				findings.push("Master peak exceeded -0.3 dBFS headroom ceiling (" + peakDb.toFixed(1) + " dBFS).");
			} else if (peakDb > -1.0) {
				score -= 8;
				findings.push("Tight master headroom (peak " + peakDb.toFixed(1) + " dBFS; aim for -6 to -3 dBFS).");
			} else if (peakDb < -42) {
				score -= 10;
				findings.push("Very low bus drive (peak " + peakDb.toFixed(1) + " dBFS).");
			}
		}

		if (findings.length === 0) {
			findings.push("Healthy preamp and fader headroom across active strips" + (hasSignalRows ? " (peak " + peakDb.toFixed(1) + " dBFS)." : "."));
		}
		return { score: clampScore(score), weight: WEIGHTS.gainStaging, findings: findings };
	}

	function gradeClipping(rows, colMap, incidents, peakDb) {
		var score = 100;
		var findings = [];
		var mlIdx = colMap.masterL;
		var mrIdx = colMap.masterR;
		var clipIdx = colMap.clipCount;
		var incidentClips = 0;
		for (var i = 0; i < incidents.length; i++) {
			if (incidents[i].kind === "clip") incidentClips += 1;
		}

		var firstClip = null;
		var maxClip = 0;
		var clipRows = 0;
		for (var ri = 0; ri < rows.length; ri++) {
			var r = rows[ri];
			if (!Array.isArray(r)) continue;
			var ml = mlIdx !== undefined && isFiniteNum(r[mlIdx]) ? r[mlIdx] : -60;
			var mr = mrIdx !== undefined && isFiniteNum(r[mrIdx]) ? r[mrIdx] : -60;
			var cc = clipIdx !== undefined && isFiniteNum(r[clipIdx]) ? r[clipIdx] : 0;
			if (firstClip === null) firstClip = cc;
			if (cc > maxClip) maxClip = cc;
			if (ml >= -0.3 || mr >= -0.3) clipRows += 1;
		}
		var sampleClipDelta = firstClip !== null ? Math.max(0, maxClip - firstClip) : 0;
		var totalClips = Math.max(incidentClips, sampleClipDelta, clipRows > 0 ? 1 : 0);
		if (rows.length > 0 && clipRows > 0 && maxClip > 0) {
			totalClips = Math.max(totalClips, maxClip);
		}

		if (totalClips === 0 && peakDb < -0.3) {
			findings.push("Zero digital clips detected (peak " + peakDb.toFixed(1) + " dBFS).");
			return { score: 100, weight: WEIGHTS.clipping, findings: findings };
		}

		var clipPct = rows.length > 0 ? (clipRows / rows.length) * 100 : (totalClips > 0 ? 20 : 0);
		score -= 28; // Zero-tolerance initial hit
		if (totalClips > 1) {
			score -= Math.min(45, (totalClips - 1) * 10);
		}
		score -= Math.min(27, clipPct * 0.5);

		findings.push(totalClips + " clip event(s) detected (peak " + peakDb.toFixed(1) + " dBFS).");
		if (clipRows > 0 && rows.length > 0) {
			findings.push(clipPct.toFixed(1) + "% of sampled run spent at or above -0.3 dBFS.");
		}
		return { score: clampScore(score), weight: WEIGHTS.clipping, findings: findings };
	}

	function detectNotchRelief(snap) {
		if (!snap) return false;
		var m1Cuts = snap.busMasters && snap.busMasters.M1 && snap.busMasters.M1.geqCuts;
		if (m1Cuts && typeof m1Cuts === "object") {
			var keys = Object.keys(m1Cuts);
			for (var i = 0; i < keys.length; i++) {
				if (isFiniteNum(m1Cuts[keys[i]]) && m1Cuts[keys[i]] <= -3) return true;
			}
		}
		var strips = Array.isArray(snap.strips) ? snap.strips : [];
		for (var si = 0; si < strips.length; si++) {
			var st = strips[si];
			if (!st || !st.peqEnabled || !Array.isArray(st.peqBands)) continue;
			for (var bi = 0; bi < st.peqBands.length; bi++) {
				var b = st.peqBands[bi];
				if (b && isFiniteNum(b.gain) && b.gain <= -3) return true;
			}
		}
		return false;
	}

	function gradeFeedback(rows, colMap, incidents, snap) {
		var score = 100;
		var findings = [];
		var gbfIdx = colMap.gbfDb;
		var minGbf = Infinity;
		var ringRows = 0;
		var tightRows = 0;

		for (var ri = 0; ri < rows.length; ri++) {
			var r = rows[ri];
			if (!Array.isArray(r) || gbfIdx === undefined || !isFiniteNum(r[gbfIdx])) continue;
			var g = r[gbfIdx];
			if (g < minGbf) minGbf = g;
			if (g < 0) ringRows += 1;
			else if (g < 3) tightRows += 1;
		}

		var ringIncidents = 0;
		var recoveryMs = null;
		for (var i = 0; i < incidents.length; i++) {
			var inc = incidents[i];
			if (inc.kind === "feedback") {
				ringIncidents += 1;
				if (isFiniteNum(inc.gbfDb) && inc.gbfDb < minGbf) minGbf = inc.gbfDb;
			} else if (inc.kind === "feedback_recovery" && isFiniteNum(inc.recoveryMs)) {
				recoveryMs = recoveryMs === null ? inc.recoveryMs : Math.max(recoveryMs, inc.recoveryMs);
			}
		}

		var hasNotch = detectNotchRelief(snap);
		var ringPct = rows.length > 0 ? (ringRows / rows.length) * 100 : (ringIncidents > 0 ? 20 : 0);

		if (ringRows > 0 || ringIncidents > 0) {
			score -= 22;
			if (ringIncidents > 1) score -= Math.min(24, (ringIncidents - 1) * 8);
			score -= Math.min(30, ringPct * 0.5);
			findings.push(Math.max(1, ringIncidents) + " feedback ring alert(s); min GBF " + (Number.isFinite(minGbf) ? minGbf.toFixed(1) : "<0") + " dB.");
			if (!hasNotch && minGbf < 0) {
				score -= 15;
				findings.push("Unfixed ring: apply a narrow notch on M1 GEQ or vocal PEQ.");
			} else if (hasNotch) {
				score = Math.min(85, score + 8);
				findings.push("Notch relief detected on M1 GEQ / channel PEQ.");
			}
			if (recoveryMs !== null) {
				findings.push("Recovered to >= +3 dB GBF in " + recoveryMs + " ms.");
			}
		} else if (Number.isFinite(minGbf) && minGbf < 3) {
			score -= 10;
			findings.push("Tight GBF margin (min +" + minGbf.toFixed(1) + " dB across " + tightRows + " sample(s)); consider gentle wedge notch.");
		} else {
			findings.push("Strong GBF margin" + (Number.isFinite(minGbf) ? " (min +" + minGbf.toFixed(1) + " dB)" : "") + ", no feedback alerts.");
		}

		return { score: clampScore(score), weight: WEIGHTS.feedback, findings: findings };
	}

	function gradeEqHygiene(snap) {
		var score = 100;
		var findings = [];
		var strips = (snap && Array.isArray(snap.strips)) ? snap.strips : [];
		var missingVoxHpf = 0;
		var missingInstHpf = 0;
		var highVoxHpf = 0;
		var extremeBoosts = 0;

		for (var i = 0; i < strips.length; i++) {
			var s = strips[i];
			if (!isActiveStrip(s)) continue;
			var bassKick = isBassOrKickStrip(s);
			var isVox = String(s.cat || "").toLowerCase() === "vox" || /\b(vox|vocal|mic|lead|bgv|speech|host)\b/i.test(String(s.name || ""));
			if (!bassKick && !s.hpf) {
				if (isVox) missingVoxHpf += 1;
				else missingInstHpf += 1;
			}
			if (isVox && s.hpf && isFiniteNum(s.hpfHz) && s.hpfHz > 220) {
				highVoxHpf += 1;
			}
			if (s.peqEnabled && Array.isArray(s.peqBands)) {
				for (var bi = 0; bi < s.peqBands.length; bi++) {
					var b = s.peqBands[bi];
					if (!b || !isFiniteNum(b.gain)) continue;
					var q = isFiniteNum(b.q) ? b.q : 1.4;
					if (b.gain >= 9 && q >= 3.5) {
						extremeBoosts += 1;
						score -= 12;
					} else if (b.gain >= 6 && q >= 2.5) {
						extremeBoosts += 1;
						score -= 6;
					} else if (b.gain >= 10) {
						extremeBoosts += 1;
						score -= 8;
					}
				}
			}
		}

		if (missingVoxHpf > 0) {
			score -= Math.min(30, missingVoxHpf * 10);
			findings.push(missingVoxHpf + " active vocal strip(s) missing HPF (engage 80–120 Hz).");
		}
		if (missingInstHpf > 0) {
			score -= Math.min(20, missingInstHpf * 5);
			findings.push(missingInstHpf + " non-bass/kick strip(s) missing HPF.");
		}
		if (highVoxHpf > 0) {
			score -= Math.min(12, highVoxHpf * 4);
			findings.push(highVoxHpf + " vocal strip(s) have HPF above 220 Hz (may sound thin).");
		}
		if (extremeBoosts > 0) {
			findings.push(extremeBoosts + " extreme or narrow PEQ boost(s) detected (cut resonances before boosting).");
		}
		if (findings.length === 0) {
			findings.push("HPF engaged on live vocal/instrument channels; no extreme narrow EQ boosts.");
		}
		return { score: clampScore(score), weight: WEIGHTS.eqHygiene, findings: findings };
	}

	function gradeDynamics(grRows, snap, incidents, run, cfg, target) {
		var score = 100;
		var findings = [];
		var totalCells = 0;
		var squashCells = 0;
		var maxGr = 0;

		for (var ri = 0; ri < grRows.length; ri++) {
			var gr = grRows[ri];
			if (!Array.isArray(gr)) continue;
			for (var ch = 0; ch < gr.length; ch++) {
				var v = gr[ch];
				if (!isFiniteNum(v)) continue;
				totalCells += 1;
				if (v > maxGr) maxGr = v;
				if (v > 12) squashCells += 1;
			}
		}

		if (maxGr > 12) {
			var squashPct = totalCells > 0 ? (squashCells / totalCells) * 100 : 10;
			score -= 12 + Math.min(45, squashPct * 1.5);
			if (maxGr > 15) score -= 10;
			findings.push("Over-compression detected (max " + maxGr.toFixed(1) + " dB GR; " + squashCells + " channel-samples > 12 dB).");
		}

		// Check snapshot compressor settings for extreme brick-wall setups
		var strips = (snap && Array.isArray(snap.strips)) ? snap.strips : [];
		var aggressiveComps = 0;
		for (var i = 0; i < strips.length; i++) {
			var s = strips[i];
			if (isActiveStrip(s) && s.compEnabled && isFiniteNum(s.compRatio) && isFiniteNum(s.compThresh)) {
				if (s.compRatio >= 10 && s.compThresh <= -28) aggressiveComps += 1;
			}
		}
		if (aggressiveComps > 0) {
			score -= Math.min(16, aggressiveComps * 8);
			findings.push(aggressiveComps + " active strip(s) set to aggressive limiting (>= 10:1 at <= -28 dB).");
		}

		// Crest factor delta per ear trainer RefMatch rubric (-2.2 / +2.5 dB)
		var crestDb = (cfg && isFiniteNum(cfg.crestDb))
			? cfg.crestDb
			: ((run && run.analysis && isFiniteNum(run.analysis.crestDb))
				? run.analysis.crestDb
				: (run && run.summary && isFiniteNum(run.summary.crestDb) ? run.summary.crestDb : null));
		if (crestDb !== null) {
			var crestDelta = crestDb - target.crestDb;
			if (crestDelta < -2.2) {
				score -= 20;
				findings.push("Crest factor delta " + crestDelta.toFixed(1) + " dB (< -2.2 dB vs " + target.name + " target " + target.crestDb.toFixed(1) + " dB): over-compressed.");
			} else if (crestDelta > 2.5) {
				score -= 10;
				findings.push("Crest factor delta +" + crestDelta.toFixed(1) + " dB (> +2.5 dB vs " + target.name + " target " + target.crestDb.toFixed(1) + " dB): peaks poke out.");
			}
		}

		var overInc = 0;
		for (var ii = 0; ii < incidents.length; ii++) {
			if (incidents[ii].kind === "over_compression") overInc += 1;
		}
		if (overInc > 0 && maxGr <= 12) {
			score -= Math.min(25, 10 + overInc * 4);
			findings.push(overInc + " over-compression incident(s) flagged (> 12 dB GR).");
		}

		if (findings.length === 0) {
			findings.push("Healthy gain reduction window" + (maxGr > 0 ? " (max " + maxGr.toFixed(1) + " dB GR)." : " and dynamic headroom."));
		}
		return { score: clampScore(score), weight: WEIGHTS.dynamics, findings: findings };
	}

	function gradeBalance(rows, colMap, incidents, run, cfg, target) {
		var score = 100;
		var findings = [];

		// 1) Tonal balance vs genre reference curve (ear trainer threshold: >= 1.6 dB)
		var bands = (cfg && cfg.bands && typeof cfg.bands === "object")
			? cfg.bands
			: ((run && run.analysis && run.analysis.bands && typeof run.analysis.bands === "object")
				? run.analysis.bands
				: (run && run.summary && run.summary.bands && typeof run.summary.bands === "object" ? run.summary.bands : null));

		if (bands) {
			var offBands = [];
			for (var bi = 0; bi < ISO_BAND_FREQS.length; bi++) {
				var hz = ISO_BAND_FREQS[bi];
				var val = isFiniteNum(bands[hz]) ? bands[hz] : (isFiniteNum(bands[String(hz)]) ? bands[String(hz)] : null);
				if (val === null) continue;
				var delta = val - target.bands[hz];
				if (Math.abs(delta) >= 1.6) {
					offBands.push({ hz: hz, delta: delta });
					score -= Math.abs(delta) >= 4.0 ? 7 : 4;
				}
			}
			if (offBands.length > 0) {
				offBands.sort(function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta); });
				var top = offBands.slice(0, 3).map(function (b) {
					return (b.hz >= 1000 ? (b.hz / 1000) + "kHz" : b.hz + "Hz") + " " + (b.delta >= 0 ? "+" : "") + b.delta.toFixed(1) + " dB";
				});
				findings.push(offBands.length + " band(s) >= 1.6 dB off " + target.name + " target: " + top.join(", ") + ".");
			}
		}

		// 2) Stereo phase correlation (ear trainer threshold: < 0.25)
		var corr = (cfg && isFiniteNum(cfg.corr))
			? cfg.corr
			: ((run && run.analysis && isFiniteNum(run.analysis.corr))
				? run.analysis.corr
				: (run && run.summary && isFiniteNum(run.summary.avgPhaseCorr) ? run.summary.avgPhaseCorr : null));
		if (corr === null) {
			for (var ii = 0; ii < incidents.length; ii++) {
				if (incidents[ii].kind === "phase_cancel" && isFiniteNum(incidents[ii].corr)) {
					corr = corr === null ? incidents[ii].corr : Math.min(corr, incidents[ii].corr);
				}
			}
		}
		if (corr !== null && corr < 0.25) {
			score -= corr < 0 ? 40 : 25;
			findings.push("Low stereo phase correlation (" + corr.toFixed(2) + " < 0.25): check polarity/comb filtering.");
		}

		// 3) Stereo width delta vs genre target (-14% / +18%)
		var widthPct = (cfg && isFiniteNum(cfg.widthPct))
			? cfg.widthPct
			: (run && run.analysis && isFiniteNum(run.analysis.widthPct) ? run.analysis.widthPct : null);
		if (widthPct !== null) {
			var wDelta = widthPct - target.widthPct;
			if (wDelta < -14.0) {
				score -= 6;
				findings.push("Narrow stereo image (" + widthPct.toFixed(0) + "% vs " + target.widthPct.toFixed(0) + "% target).");
			} else if (wDelta > 18.0) {
				score -= 6;
				findings.push("Super-wide stereo image (" + widthPct.toFixed(0) + "% vs " + target.widthPct.toFixed(0) + "% target); check mono fold-down.");
			}
		}

		// 4) Master L/R balance from sample rows
		var mlIdx = colMap.masterL;
		var mrIdx = colMap.masterR;
		var diffSum = 0;
		var diffCount = 0;
		for (var ri = 0; ri < rows.length; ri++) {
			var r = rows[ri];
			if (!Array.isArray(r) || mlIdx === undefined || mrIdx === undefined) continue;
			var ml = r[mlIdx];
			var mr = r[mrIdx];
			if (!isFiniteNum(ml) || !isFiniteNum(mr)) continue;
			if (ml <= -54 && mr <= -54) continue;
			diffSum += Math.abs(ml - mr);
			diffCount += 1;
		}
		if (diffCount > 0) {
			var avgDiff = diffSum / diffCount;
			if (avgDiff > 6) {
				score -= 20;
				findings.push("Severe L/R master imbalance (avg " + avgDiff.toFixed(1) + " dB skew).");
			} else if (avgDiff > 3) {
				score -= 10;
				findings.push("Noticeable L/R master imbalance (avg " + avgDiff.toFixed(1) + " dB skew).");
			}
		}

		if (findings.length === 0) {
			findings.push("Balanced L/R energy vs " + target.name + " target" + (corr !== null ? " (corr " + corr.toFixed(2) + ")." : "."));
		}
		return { score: clampScore(score), weight: WEIGHTS.balance, findings: findings };
	}

	function gradeTiming(events, incidents, run) {
		var maxErr = null;
		var idealMs = null;
		var errSamples = 0;
		var totalSceneSamples = 0;

		if (run && run.summary && isFiniteNum(run.summary.maxDelayErrMs) && run.summary.maxDelayErrMs > 0) {
			maxErr = run.summary.maxDelayErrMs;
		}
		if (run && run.metrics && isFiniteNum(run.metrics.delayErrMs)) {
			maxErr = maxErr === null ? run.metrics.delayErrMs : Math.max(maxErr, run.metrics.delayErrMs);
			if (isFiniteNum(run.metrics.idealDelayMs)) idealMs = run.metrics.idealDelayMs;
		}

		for (var i = 0; i < events.length; i++) {
			var ev = events[i];
			if (ev && ev.kind === "scene" && ev.data && isFiniteNum(ev.data.delayErrMs)) {
				totalSceneSamples += 1;
				if (ev.data.delayErrMs > 8) errSamples += 1;
				maxErr = maxErr === null ? ev.data.delayErrMs : Math.max(maxErr, ev.data.delayErrMs);
				if (isFiniteNum(ev.data.idealDelayMs)) idealMs = ev.data.idealDelayMs;
			}
		}
		for (var j = 0; j < incidents.length; j++) {
			var inc = incidents[j];
			if (inc.kind === "delay_error" && isFiniteNum(inc.delayErrMs)) {
				maxErr = maxErr === null ? inc.delayErrMs : Math.max(maxErr, inc.delayErrMs);
				if (isFiniteNum(inc.idealDelayMs)) idealMs = inc.idealDelayMs;
			}
		}

		if (maxErr === null) {
			return {
				score: 88,
				weight: WEIGHTS.timing,
				findings: ["No delay-tower telemetry recorded."]
			};
		}

		var score = 100;
		var findings = [];
		if (maxErr <= 2) {
			findings.push("Delay tower tightly aligned (" + maxErr.toFixed(1) + " ms error" + (idealMs !== null ? " vs ideal " + idealMs.toFixed(0) + " ms" : "") + ").");
		} else if (maxErr <= 8) {
			score -= (maxErr - 2) * 3;
			findings.push("Moderate delay offset (" + maxErr.toFixed(1) + " ms error; aim for <= 2 ms" + (idealMs !== null ? ", ideal " + idealMs.toFixed(0) + " ms" : "") + ").");
		} else {
			score -= 18 + Math.min(62, (maxErr - 8) * 3);
			if (totalSceneSamples > 0 && (errSamples / totalSceneSamples) > 0.5) score -= 10;
			findings.push("Delay tower misaligned by " + maxErr.toFixed(1) + " ms (> 8 ms threshold" + (idealMs !== null ? "; ideal " + idealMs.toFixed(0) + " ms" : "") + ").");
		}

		return { score: clampScore(score), weight: WEIGHTS.timing, findings: findings };
	}

	function gradeReactions(incidents, events) {
		var emergencies = [];
		var recoveries = [];
		for (var i = 0; i < incidents.length; i++) {
			var inc = incidents[i];
			if (inc.kind === "clip" || inc.kind === "feedback") emergencies.push(inc);
			else if (inc.kind === "feedback_recovery") recoveries.push(inc);
		}

		if (emergencies.length === 0) {
			return {
				score: 100,
				weight: WEIGHTS.reactions,
				findings: ["No clip or feedback emergencies occurred during the run."]
			};
		}

		var score = 100;
		var findings = [];
		var unresolved = 0;
		var totalPenalty = 0;

		for (var ei = 0; ei < emergencies.length; ei++) {
			var em = emergencies[ei];
			var resolvedMs = null;

			if (em.kind === "feedback") {
				for (var ri = 0; ri < recoveries.length; ri++) {
					if (recoveries[ri].t >= em.t && isFiniteNum(recoveries[ri].recoveryMs)) {
						var cand = Math.max(0, recoveries[ri].t - em.t);
						resolvedMs = resolvedMs === null ? cand : Math.min(resolvedMs, cand);
					}
				}
			}
			for (var ci = 0; ci < events.length; ci++) {
				var ev = events[ci];
				if (ev.t >= em.t && isMitigatingControl(ev, em)) {
					var lat = ev.t - em.t;
					resolvedMs = resolvedMs === null ? lat : Math.min(resolvedMs, lat);
					break;
				}
			}

			if (resolvedMs === null) {
				unresolved += 1;
				totalPenalty += 35;
			} else if (resolvedMs <= 1500) {
				findings.push("Fast reaction to " + em.kind + " at " + (em.t / 1000).toFixed(1) + "s (" + resolvedMs + " ms).");
			} else if (resolvedMs <= 3000) {
				totalPenalty += 8;
				findings.push("Moderate reaction to " + em.kind + " at " + (em.t / 1000).toFixed(1) + "s (" + resolvedMs + " ms).");
			} else if (resolvedMs <= 6000) {
				totalPenalty += 18;
				findings.push("Slow reaction to " + em.kind + " at " + (em.t / 1000).toFixed(1) + "s (" + resolvedMs + " ms).");
			} else {
				totalPenalty += 30;
				findings.push("Very slow reaction to " + em.kind + " at " + (em.t / 1000).toFixed(1) + "s (" + resolvedMs + " ms).");
			}
		}

		score -= Math.min(85, totalPenalty);
		if (unresolved > 0) {
			findings.unshift(unresolved + " unresolved clip/feedback incident(s) with no corrective action recorded.");
		}
		return { score: clampScore(score), weight: WEIGHTS.reactions, findings: findings.slice(0, 5) };
	}

	function gradeEars(events) {
		var drills = [];
		for (var i = 0; i < events.length; i++) {
			if (events[i] && events[i].kind === "drill" && events[i].data) {
				drills.push(events[i].data);
			}
		}
		if (drills.length === 0) {
			return {
				score: 80,
				weight: WEIGHTS.ears,
				findings: ["No drills yet"]
			};
		}

		var total = 0;
		var surgicalSweeps = 0;
		var beatlessUnisons = 0;
		var correctCount = 0;

		for (var di = 0; di < drills.length; di++) {
			var d = drills[di];
			var mode = String(d.mode || "").toLowerCase();
			var octErr = isFiniteNum(d.octErr) ? Math.abs(d.octErr) : (d.detail && isFiniteNum(d.detail.octErr) ? Math.abs(d.detail.octErr) : null);
			var centsErr = isFiniteNum(d.centsErr) ? Math.abs(d.centsErr) : (d.detail && isFiniteNum(d.detail.centsErr) ? Math.abs(d.detail.centsErr) : null);

			if ((mode === "sweep" || mode === "ringout") && octErr !== null) {
				if (octErr <= 0.25) {
					total += 100;
					surgicalSweeps += 1;
					correctCount += 1;
				} else if (octErr <= 0.50) {
					total += 75;
					correctCount += 1;
				} else {
					total += 20;
				}
			} else if (mode === "unison" && centsErr !== null) {
				if (centsErr <= 15.0) {
					total += 100;
					beatlessUnisons += 1;
					correctCount += 1;
				} else if (centsErr <= 35.0) {
					total += 75;
					correctCount += 1;
				} else {
					total += 20;
				}
			} else if (d.correct === true) {
				total += 100;
				correctCount += 1;
			} else if (isFiniteNum(d.accuracy)) {
				total += Math.max(0, Math.min(100, d.accuracy));
				if (d.accuracy >= 70) correctCount += 1;
			}
		}

		var avg = total / drills.length;
		var findings = [correctCount + "/" + drills.length + " ear-training drill(s) passed (" + Math.round(avg) + "% avg)."];
		if (surgicalSweeps > 0) findings.push(surgicalSweeps + " surgical sweep lock(s) (<= 0.25 oct).");
		if (beatlessUnisons > 0) findings.push(beatlessUnisons + " beatless unison lock(s) (<= 15c).");
		return { score: clampScore(avg), weight: WEIGHTS.ears, findings: findings };
	}

	function buildTips(categories, incidents) {
		var tips = [];
		var ranked = CATEGORY_ORDER.map(function (k) {
			return { key: k, score: categories[k].score, weight: categories[k].weight, impact: (100 - categories[k].score) * categories[k].weight };
		}).sort(function (a, b) {
			if (b.impact !== a.impact) return b.impact - a.impact;
			return a.key.localeCompare(b.key);
		});

		var tipText = {
			gainStaging: "Set preamp gains so peaks hit -12 to -6 dBFS with channel faders sitting near 0 dB unity.",
			clipping: "Pull back hot preamps or Master LR to maintain at least -1.0 dBFS true headroom; never clip digital buses.",
			feedback: "Sweep and notch ringing frequencies by 6–9 dB (Q 5–7) on M1 GEQ or vocal PEQ to restore +6 dB GBF.",
			eqHygiene: "Engage 80–120 Hz HPFs on vocal and non-bass/kick channels and prefer subtractive EQ cuts over narrow boosts.",
			dynamics: "Raise compressor thresholds or soften ratios to keep gain reduction inside 3–8 dB instead of squashing past 12 dB.",
			balance: "Compare 10-band balance against the selected genre curve (keep bands within ±1.6 dB) and verify phase corr >= 0.25.",
			timing: "Time-align Matrix delay towers to main LR acoustic arrival (error <= 2 ms) to avoid comb filtering at FOH.",
			reactions: "During clipping or feedback alerts, mute/pull back the offending strip or apply a quick notch within 1.5 seconds.",
			ears: "Run a quick Coach sweep or unison drill to calibrate listening accuracy for live EQ and feedback hunting."
		};

		for (var i = 0; i < ranked.length && tips.length < 5; i++) {
			if (ranked[i].score < 90 && tipText[ranked[i].key]) {
				tips.push(tipText[ranked[i].key]);
			}
		}

		for (var j = 0; j < incidents.length && tips.length < 6; j++) {
			var inc = incidents[j];
			if (inc.kind === "high_spl") {
				var splTip = "Master FOH SPL exceeded 105 dBA — consider pulling LR down 3–4 dB for audience ear safety.";
				if (tips.indexOf(splTip) < 0) tips.push(splTip);
			}
		}

		if (tips.length === 0) {
			tips.push("Clean mix fundamentals across every category — keep monitoring GBF and headroom as room energy changes.");
		}
		return tips;
	}

	function gradeRun(run, config) {
		var r = (run && typeof run === "object") ? run : {};
		var cfg = (config && typeof config === "object") ? config : {};
		var target = resolveGenreTarget(cfg, r);
		var snap = r.snapshotEnd || r.snapshotStart || r.snapshot || null;
		var events = Array.isArray(r.events) ? r.events : [];
		var samples = (r.samples && typeof r.samples === "object") ? r.samples : {};
		var colMap = colIndexMap(samples.cols);
		var rows = Array.isArray(samples.rows) ? samples.rows : [];
		var grRows = (samples.strips && Array.isArray(samples.strips.gr)) ? samples.strips.gr : [];

		var peakDb = (r.summary && isFiniteNum(r.summary.peakDb)) ? r.summary.peakDb : -60;
		var mlIdx = colMap.masterL;
		var mrIdx = colMap.masterR;
		var hasSignalRows = false;
		for (var ri = 0; ri < rows.length; ri++) {
			var row = rows[ri];
			if (!Array.isArray(row)) continue;
			if (mlIdx !== undefined && isFiniteNum(row[mlIdx])) {
				hasSignalRows = true;
				if (row[mlIdx] > peakDb) peakDb = row[mlIdx];
			}
			if (mrIdx !== undefined && isFiniteNum(row[mrIdx])) {
				hasSignalRows = true;
				if (row[mrIdx] > peakDb) peakDb = row[mrIdx];
			}
		}

		var incidents = collectIncidents(r, colMap, rows, grRows, events);

		var categories = {
			gainStaging: gradeGainStaging(snap, peakDb, hasSignalRows),
			clipping: gradeClipping(rows, colMap, incidents, peakDb),
			feedback: gradeFeedback(rows, colMap, incidents, snap),
			eqHygiene: gradeEqHygiene(snap),
			dynamics: gradeDynamics(grRows, snap, incidents, r, cfg, target),
			balance: gradeBalance(rows, colMap, incidents, r, cfg, target),
			timing: gradeTiming(events, incidents, r),
			reactions: gradeReactions(incidents, events),
			ears: gradeEars(events)
		};

		var weightedSum = 0;
		for (var ci = 0; ci < CATEGORY_ORDER.length; ci++) {
			var key = CATEGORY_ORDER[ci];
			weightedSum += categories[key].score * WEIGHTS[key];
		}
		var overall = clampScore(weightedSum);
		var grade = scoreToGrade(overall);
		var tips = buildTips(categories, incidents);

		return {
			overall: overall,
			grade: grade,
			genreTarget: target.name,
			categories: categories,
			incidents: incidents,
			tips: tips
		};
	}

	function createLiveGrader(initialConfig) {
		var cfg = {
			genreTarget: (initialConfig && initialConfig.genreTarget && GENRE_TARGETS[initialConfig.genreTarget])
				? initialConfig.genreTarget
				: DEFAULT_GENRE
		};
		var MAX_WINDOW = 600;
		var state = {
			snapshot: null,
			events: [],
			rows: [],
			rmsRows: [],
			grRows: [],
			metrics: null,
			seqT: 0,
			lastCorr: null,
			lastScore: null
		};
		var unsubs = [];

		function cloneSnap(s) {
			if (!s || typeof s !== "object") return null;
			try { return JSON.parse(JSON.stringify(s)); } catch (e) { return null; }
		}

		function nextT(payloadT) {
			if (isFiniteNum(payloadT) && payloadT < 1e11) {
				state.seqT = Math.max(state.seqT, Math.round(payloadT));
				return state.seqT;
			}
			state.seqT += 100;
			return state.seqT;
		}

		function buildRunView() {
			var runView = {
				schema: "sonicforge.telemetry/1",
				genreTarget: cfg.genreTarget,
				snapshotEnd: state.snapshot,
				events: state.events,
				metrics: state.metrics,
				samples: {
					hz: 10,
					cols: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
					rows: state.rows,
					strips: {
						rms: state.rmsRows,
						gr: state.grRows
					}
				}
			};
			if (state.lastCorr !== null) {
				runView.analysis = { corr: state.lastCorr };
			}
			return runView;
		}

		function recomputeAndEmit() {
			var s = gradeRun(buildRunView(), cfg);
			state.lastScore = s;
			if (ns.bus && typeof ns.bus.emit === "function") {
				ns.bus.emit("score_update", { score: s });
			}
			return s;
		}

		function trimArrays() {
			if (state.rows.length > MAX_WINDOW) {
				state.rows.splice(0, state.rows.length - MAX_WINDOW);
				state.rmsRows.splice(0, state.rmsRows.length - MAX_WINDOW);
				state.grRows.splice(0, state.grRows.length - MAX_WINDOW);
			}
			if (state.events.length > 500) {
				state.events.splice(0, state.events.length - 500);
			}
		}

		function onSnapshot(payload) {
			var snap = (payload && payload.snapshot) ? payload.snapshot : payload;
			if (!snap || !Array.isArray(snap.strips)) return;
			state.snapshot = cloneSnap(snap);
			recomputeAndEmit();
		}

		function onControl(payload) {
			if (!payload) return;
			var ev = payload.event || payload;
			if (state.snapshot && typeof applyControlEventToSnapshot === "function" && ev && ev.control) {
				try {
					state.snapshot = applyControlEventToSnapshot(state.snapshot, ev);
				} catch (err) {}
			}
			state.events.push({ t: nextT(payload.t), kind: "control", data: { event: ev, source: payload.source || "ui" } });
			trimArrays();
			recomputeAndEmit();
		}

		function onMeters(payload) {
			if (!payload) return;
			var t = nextT(payload.t);
			var norm = (ns.telemetry && typeof ns.telemetry.normalizeMeters === "function")
				? ns.telemetry.normalizeMeters(payload, null)
				: {
					strips: Array.isArray(payload.strips) ? payload.strips.slice(0, 24) : [],
					gr: Array.isArray(payload.gr) ? payload.gr.slice(0, 24) : [],
					masterL: isFiniteNum(payload.masterL) ? payload.masterL : -60,
					masterR: isFiniteNum(payload.masterR) ? payload.masterR : -60,
					lufs: isFiniteNum(payload.lufs) ? payload.lufs : -60,
					phaseCorr: isFiniteNum(payload.phaseCorr) ? payload.phaseCorr : (isFiniteNum(payload.corr) ? payload.corr : null),
					clipCount: isFiniteNum(payload.clipCount) ? payload.clipCount : 0
				};
			if (norm.phaseCorr !== null) state.lastCorr = norm.phaseCorr;
			var m = state.metrics || {};
			var cc = isFiniteNum(norm.clipCount) ? norm.clipCount : ((norm.masterL >= -0.3 || norm.masterR >= -0.3) ? 1 : 0);
			state.rows.push([
				t,
				norm.masterL,
				norm.masterR,
				norm.lufs,
				isFiniteNum(m.gbfDb) ? m.gbfDb : 12,
				isFiniteNum(m.fohSpl) ? m.fohSpl : 85,
				isFiniteNum(m.rt60) ? m.rt60 : 0.9,
				cc
			]);
			state.rmsRows.push(norm.strips);
			state.grRows.push(norm.gr);
			trimArrays();
			recomputeAndEmit();
		}

		function onAcoustics(payload) {
			var m = (payload && payload.metrics) ? payload.metrics : payload;
			if (!m || typeof m !== "object") return;
			state.metrics = Object.assign({}, state.metrics || {}, m);
			var t = nextT(payload && payload.t);
			state.events.push({
				t: t,
				kind: "scene",
				data: {
					gbfDb: m.gbfDb,
					fohSpl: m.fohSpl,
					rt60: m.rt60,
					idealDelayMs: m.idealDelayMs,
					delayErrMs: m.delayErrMs,
					ringAlert: m.ringAlert,
					worstFeedbackHz: m.worstFeedbackHz
				}
			});
			trimArrays();
			recomputeAndEmit();
		}

		function onCoachResult(payload) {
			if (!payload) return;
			state.events.push({ t: nextT(payload.t), kind: "drill", data: payload });
			trimArrays();
			recomputeAndEmit();
		}

		function attach() {
			dispose();
			if (!ns.bus || typeof ns.bus.on !== "function") return;
			unsubs.push(ns.bus.on("snapshot", onSnapshot));
			unsubs.push(ns.bus.on("control", onControl));
			unsubs.push(ns.bus.on("meters", onMeters));
			unsubs.push(ns.bus.on("acoustics", onAcoustics));
			unsubs.push(ns.bus.on("coach_result", onCoachResult));
		}

		function dispose() {
			for (var i = 0; i < unsubs.length; i++) {
				try { unsubs[i](); } catch (err) {}
			}
			unsubs = [];
		}

		function reset() {
			state.events = [];
			state.rows = [];
			state.rmsRows = [];
			state.grRows = [];
			state.metrics = null;
			state.seqT = 0;
			state.lastCorr = null;
			return recomputeAndEmit();
		}

		function setConfig(nextCfg) {
			if (nextCfg && typeof nextCfg === "object") {
				if (nextCfg.genreTarget && GENRE_TARGETS[nextCfg.genreTarget]) {
					cfg.genreTarget = nextCfg.genreTarget;
				}
			}
			return recomputeAndEmit();
		}

		var ctx = (typeof ns.getCtx === "function") ? ns.getCtx() : ns.ctx;
		if (ctx && ctx.snapshot) state.snapshot = cloneSnap(ctx.snapshot);
		if (ctx && ctx.metrics) state.metrics = Object.assign({}, ctx.metrics);

		attach();
		state.lastScore = gradeRun(buildRunView(), cfg);

		return {
			getScore: function () { return state.lastScore; },
			getConfig: function () { return Object.assign({}, cfg); },
			setConfig: setConfig,
			reset: reset,
			dispose: dispose
		};
	}

	var api = {
		WEIGHTS: WEIGHTS,
		CATEGORY_ORDER: CATEGORY_ORDER,
		CATEGORY_META: CATEGORY_META,
		GENRE_TARGETS: GENRE_TARGETS,
		ISO_BAND_FREQS: ISO_BAND_FREQS,
		scoreToGrade: scoreToGrade,
		gradeRun: gradeRun,
		createLiveGrader: createLiveGrader
	};

	ns.score = api;
	ns.modules.score = api;
})(SF);
