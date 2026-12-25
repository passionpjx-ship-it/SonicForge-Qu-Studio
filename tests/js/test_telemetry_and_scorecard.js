"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks, createMemoryStorage, createStubDocument } = require("./harness.js");

function makeMixerSnapshot(overrides) {
	const strips = Array.from({ length: 24 }, (_, i) => ({
		id: i,
		name: i === 0 ? "Kick" : i === 1 ? "Bass" : i === 3 ? "Lead Vox" : i === 4 ? "Guitar" : "",
		sourceNote: "",
		cat: i === 0 ? "drums" : i === 1 ? "bass" : i === 3 ? "vox" : i === 4 ? "inst" : "none",
		fader: i <= 4 ? -2 : -60,
		gain: i <= 4 ? 26 : 0,
		mute: i > 4,
		hpf: i === 3 || i === 4,
		hpfHz: i === 3 ? 100 : 80,
		peqEnabled: false,
		peqBands: [
			{ freq: 100, gain: 0, q: 1.4, type: "lowshelf" },
			{ freq: 400, gain: 0, q: 1.4, type: "peaking" },
			{ freq: 2500, gain: 0, q: 1.4, type: "peaking" },
			{ freq: 8000, gain: 0, q: 1.4, type: "highshelf" }
		],
		compEnabled: i === 3,
		compThresh: -18,
		compRatio: 3,
		sends: { M1: i === 3 ? -8 : -60 }
	}));
	const snap = {
		strips,
		busMasters: {
			LR: { fader: 0, mute: false, geqCuts: {} },
			M1: { fader: -2, mute: false, geqCuts: {} }
		}
	};
	if (typeof overrides === "function") overrides(snap);
	return snap;
}

function makeMockFetch(routes) {
	const calls = [];
	const fn = async function mockFetch(url, init) {
		const method = (init && init.method ? init.method : "GET").toUpperCase();
		const bodyText = init && typeof init.body === "string" ? init.body : null;
		let bodyJson = null;
		if (bodyText) {
			try { bodyJson = JSON.parse(bodyText); } catch {}
		}
		calls.push({ method, url: String(url), bodyText, bodyJson, headers: (init && init.headers) || {} });
		const res = routes({ method, url: String(url), bodyJson, bodyText, calls });
		const status = res.status || 200;
		const text = typeof res.body === "string" ? res.body : JSON.stringify(res.body);
		return {
			ok: status >= 200 && status < 300,
			status,
			statusText: status === 200 ? "OK" : "ERR",
			text: async () => text,
			json: async () => JSON.parse(text)
		};
	};
	fn.calls = calls;
	return fn;
}

function loadScoreChunks(extraGlobals) {
	return loadChunks(
		["19_sfRegistry", "30_telemetryRecorder", "31_scorecard"],
		extraGlobals
	);
}

describe("SF.score — weights, determinism & rubrics", () => {
	it("defines 9 weighted categories summing to exactly 1.0", () => {
		const ctx = loadScoreChunks();
		const W = ctx.SF.score.WEIGHTS;
		const keys = Object.keys(W);
		assert.equal(keys.length, 9);
		assert.deepEqual(keys.sort(), [
			"balance", "clipping", "dynamics", "ears",
			"eqHygiene", "feedback", "gainStaging", "reactions", "timing"
		]);
		const sum = keys.reduce((acc, k) => acc + W[k], 0);
		assert.ok(Math.abs(sum - 1.0) < 1e-12, `Expected sum 1.0, got ${sum}`);
	});

	it("gradeRun is strictly deterministic", () => {
		const ctx = loadScoreChunks();
		const run = {
			schema: "sonicforge.telemetry/1",
			id: "det_1",
			genreTarget: "Rock / Full Band",
			snapshotEnd: makeMixerSnapshot(),
			events: [
				{ t: 0, kind: "scene", data: { gbfDb: 9.5, fohSpl: 92, rt60: 0.9, idealDelayMs: 31, delayErrMs: 1 } },
				{ t: 500, kind: "drill", data: { mode: "sweep", octErr: 0.18, correct: true } }
			],
			samples: {
				hz: 10,
				cols: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
				rows: [
					[0, -10, -10.5, -14.2, 9.5, 92, 0.9, 0],
					[100, -8.5, -9, -13.8, 9.0, 93, 0.9, 0]
				],
				strips: {
					rms: [Array(24).fill(-18), Array(24).fill(-16)],
					gr: [Array(24).fill(3), Array(24).fill(4)]
				}
			}
		};
		const a = ctx.SF.score.gradeRun(run, { genreTarget: "Rock / Full Band" });
		const b = ctx.SF.score.gradeRun(run, { genreTarget: "Rock / Full Band" });
		assert.equal(JSON.stringify(a), JSON.stringify(b));
	});

	it("scores a clean show run >= 85 (A/B) with default ears baseline 80", () => {
		const ctx = loadScoreChunks();
		const cleanRun = {
			schema: "sonicforge.telemetry/1",
			id: "clean_run",
			genreTarget: "Pop / Hip-Hop",
			snapshotEnd: makeMixerSnapshot(),
			events: [
				{ t: 0, kind: "scene", data: { gbfDb: 9.2, fohSpl: 91, rt60: 0.85, idealDelayMs: 31, delayErrMs: 1 } }
			],
			samples: {
				hz: 10,
				cols: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
				rows: [
					[0, -11.0, -11.2, -15.0, 9.2, 91, 0.85, 0],
					[100, -9.5, -9.7, -14.2, 8.8, 92, 0.85, 0],
					[200, -8.4, -8.6, -13.5, 8.5, 92, 0.85, 0]
				],
				strips: {
					rms: Array(3).fill(Array(24).fill(-18)),
					gr: Array(3).fill(Array(24).fill(3.5))
				}
			},
			analysis: {
				corr: 0.82,
				widthPct: 50,
				crestDb: 9.0,
				bands: { 31: -1.5, 63: 2.2, 125: 0.8, 250: -1.0, 500: -1.2, 1000: 0.0, 2000: 0.5, 4000: 1.0, 8000: 1.6, 16000: 0.9 }
			}
		};
		const s = ctx.SF.score.gradeRun(cleanRun);
		assert.ok(s.overall >= 85, `Expected clean score >= 85, got ${s.overall}`);
		assert.ok(["A+", "A", "A-", "B+", "B", "B-"].includes(s.grade), `Unexpected grade ${s.grade}`);
		assert.equal(s.categories.ears.score, 80);
		assert.ok(s.categories.ears.findings.some((f) => f.includes("No drills yet")));
		assert.equal(s.incidents.length, 0);
	});

	it("scores a clipping/feedback/misaligned-delay/unfixed-ring run < 65 with exact incidents", () => {
		const ctx = loadScoreChunks();
		const badSnap = makeMixerSnapshot((snap) => {
			snap.strips[3].hpf = false;
			snap.strips[3].fader = 8;
			snap.strips[3].gain = 54;
			snap.strips[3].peqEnabled = true;
			snap.strips[3].peqBands[2] = { freq: 2500, gain: 10, q: 4.5, type: "peaking" };
			snap.strips[3].compEnabled = true;
			snap.strips[3].compRatio = 12;
			snap.strips[3].compThresh = -32;
			snap.busMasters.LR.fader = 6;
		});
		const badRun = {
			schema: "sonicforge.telemetry/1",
			id: "bad_run",
			genreTarget: "Pop / Hip-Hop",
			snapshotEnd: badSnap,
			events: [
				{ t: 0, kind: "scene", data: { gbfDb: -3.2, fohSpl: 109, rt60: 1.8, idealDelayMs: 31, delayErrMs: 18 } },
				{ t: 1000, kind: "scene", data: { gbfDb: -4.0, fohSpl: 110, rt60: 1.8, idealDelayMs: 31, delayErrMs: 18 } }
			],
			samples: {
				hz: 10,
				cols: ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
				rows: [
					[0, 1.2, 0.8, -6.2, -3.2, 109, 1.8, 2],
					[500, 0.5, 0.1, -6.8, -3.8, 108, 1.8, 4],
					[1200, 1.8, 1.4, -5.9, -4.0, 110, 1.8, 7]
				],
				strips: {
					rms: Array(3).fill(Array(24).fill(-2)),
					gr: Array(3).fill(Array(24).fill(15.5))
				}
			},
			analysis: {
				corr: 0.1,
				crestDb: 5.0,
				bands: { 31: -1.5, 63: 6.5, 125: 0.8, 250: 3.0, 500: -1.5, 1000: -0.2, 2000: 0.6, 4000: 4.0, 8000: 1.8, 16000: 1.0 }
			}
		};
		const s = ctx.SF.score.gradeRun(badRun);
		assert.ok(s.overall < 65, `Expected bad score < 65, got ${s.overall}`);
		const kinds = new Set(s.incidents.map((i) => i.kind));
		assert.ok(kinds.has("clip"), "Expected clip incident");
		assert.ok(kinds.has("feedback"), "Expected feedback incident");
		assert.ok(kinds.has("high_spl"), "Expected high_spl incident");
		assert.ok(kinds.has("over_compression"), "Expected over_compression incident");
		assert.ok(kinds.has("delay_error"), "Expected delay_error incident");
		assert.ok(s.categories.clipping.score < 50);
		assert.ok(s.categories.feedback.score < 50);
		assert.ok(s.categories.timing.score < 60);
		assert.ok(s.categories.balance.score < 70);
		assert.ok(s.categories.dynamics.score < 60);
		assert.ok(s.tips.length > 0);
	});

	it("applies ear trainer thresholds for sweep, unison, crest delta, corr & band dev", () => {
		const ctx = loadScoreChunks();
		const sGoodEars = ctx.SF.score.gradeRun({
			events: [
				{ t: 100, kind: "drill", data: { mode: "sweep", octErr: 0.2 } },
				{ t: 200, kind: "drill", data: { mode: "unison", centsErr: 10 } }
			]
		});
		assert.equal(sGoodEars.categories.ears.score, 100);

		const sBadEars = ctx.SF.score.gradeRun({
			events: [
				{ t: 100, kind: "drill", data: { mode: "sweep", octErr: 0.75 } },
				{ t: 200, kind: "drill", data: { mode: "unison", centsErr: 55 } }
			]
		});
		assert.equal(sBadEars.categories.ears.score, 20);

		const sBand = ctx.SF.score.gradeRun({
			genreTarget: "Acoustic / Vocal",
			analysis: {
				corr: 0.2,
				crestDb: 10.0, // target 13.2 -> delta -3.2 < -2.2
				bands: { 250: 3.0 } // target 0.8 -> delta +2.2 >= 1.6
			}
		});
		assert.ok(sBand.categories.dynamics.findings.some((f) => f.includes("-2.2")));
		assert.ok(sBand.categories.balance.findings.some((f) => f.includes("1.6 dB")));
		assert.ok(sBand.categories.balance.findings.some((f) => f.includes("0.25")));
	});

	it("createLiveGrader reacts to SF.bus events and emits score_update", () => {
		const ctx = loadScoreChunks();
		const updates = [];
		ctx.SF.bus.on("score_update", (p) => updates.push(p.score));

		const grader = ctx.SF.score.createLiveGrader({ genreTarget: "Pop / Hip-Hop" });
		const startScore = grader.getScore().overall;

		ctx.SF.bus.emit("snapshot", { snapshot: makeMixerSnapshot(), t: 100 });
		ctx.SF.bus.emit("acoustics", { metrics: { gbfDb: -2.5, fohSpl: 108, rt60: 1.5, idealDelayMs: 31, delayErrMs: 14, ringAlert: true }, t: 200 });
		ctx.SF.bus.emit("meters", { strips: Array(24).fill(-6), gr: Array(24).fill(14), masterL: 1.0, masterR: 0.9, t: 300 });
		ctx.SF.bus.emit("control", { event: { control: "mute", ch: 3, mute: true }, source: "ui", t: 600 });
		ctx.SF.bus.emit("coach_result", { mode: "sweep", octErr: 0.15, correct: true, t: 700 });

		assert.ok(updates.length >= 5, `Expected >= 5 score_update emissions, got ${updates.length}`);
		const afterBad = updates[2].overall;
		assert.ok(afterBad < startScore, `Expected live score drop on clip/ring (${afterBad} vs ${startScore})`);
		assert.equal(grader.getScore().categories.ears.score, 100);
		const preCfgCount = updates.length;
		const switched = grader.setConfig({ genreTarget: "Acoustic / Vocal" });
		assert.equal(switched.genreTarget, "Acoustic / Vocal");
		assert.equal(updates.length, preCfgCount + 1);
		grader.dispose();
		ctx.SF.bus.emit("coach_result", { mode: "quiz", correct: false, t: 900 });
		assert.equal(updates.length, preCfgCount + 1, "Disposed live grader should not emit further updates");
	});
});

describe("SF.telemetry — lifecycle, normalization, escaping & API flow", () => {
	it("records sonicforge.telemetry/1 run with events, markers, samples, feedback recovery & segment normalization", async () => {
		const storage = createMemoryStorage();
		const mockFetch = makeMockFetch(({ method, url }) => {
			if (method === "POST" && url === "/api/telemetry") return { status: 200, body: { ok: true, id: "run_test_1" } };
			return { status: 404, body: { ok: false, error: "not found" } };
		});
		const ctx = loadScoreChunks({ localStorage: storage, fetch: mockFetch });
		const stateEvents = [];
		ctx.SF.bus.on("telemetry_state", (p) => stateEvents.push(p));

		// Test segment normalization explicitly (11 -> +1.0 dBFS clip, 0 -> -60.0 dBFS)
		const normSeg = ctx.SF.telemetry.normalizeMeters({ masterL: 11, masterR: 8, strips: Array(24).fill(0) });
		assert.equal(normSeg.scale, "segments->dbfs");
		assert.equal(normSeg.masterL, 1.0);
		assert.equal(normSeg.masterR, -14.0);
		assert.equal(normSeg.strips[0], -60);

		const startRes = ctx.SF.telemetry.start({
			id: "run_test_1",
			name: "Soundcheck <Test>",
			genreTarget: "Rock / Full Band",
			snapshot: makeMixerSnapshot()
		});
		assert.equal(startRes.ok, true);
		assert.equal(ctx.SF.telemetry.isRecording(), true);

		ctx.SF.bus.emit("acoustics", { metrics: { gbfDb: -2.0, fohSpl: 95, rt60: 1.1, idealDelayMs: 31, delayErrMs: 2, ringAlert: true, worstFeedbackHz: 2500 }, t: 500 });
		ctx.SF.bus.emit("control", { event: { control: "geq_band", bus: "M1", hz: 2500, db: -8 }, source: "ui", t: 900 });
		ctx.SF.bus.emit("acoustics", { metrics: { gbfDb: 5.5, fohSpl: 94, rt60: 1.1, idealDelayMs: 31, delayErrMs: 2, ringAlert: false, worstFeedbackHz: 2500 }, t: 1400 });
		ctx.SF.bus.emit("meters", { strips: Array(24).fill(-18), gr: Array(24).fill(4), masterL: -9.5, masterR: -9.8, lufs: -14.1, t: 1600 });
		ctx.SF.bus.emit("coach_result", { mode: "unison", centsErr: 9, correct: true, t: 1800 });
		const marker = ctx.SF.telemetry.addMarker("Chorus Hit");
		assert.equal(marker.label, "Chorus Hit");

		const run = ctx.SF.telemetry.stop();
		await ctx.SF.telemetry.lastSavePromise;

		assert.equal(ctx.SF.telemetry.isRecording(), false);
		assert.equal(run.schema, "sonicforge.telemetry/1");
		assert.equal(run.id, "run_test_1");
		assert.equal(run.app.version, "2.2.0");
		assert.deepEqual(Array.from(run.samples.cols), ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"]);
		assert.ok(run.samples.rows.length >= 2);
		assert.equal(run.samples.strips.rms[0].length, 24);
		assert.equal(run.samples.strips.gr[0].length, 24);
		assert.ok(run.summary.controlMoves >= 1);
		assert.equal(run.summary.markerCount, 1);
		assert.equal(run.summary.feedbackEvents, 1);

		const normEng = ctx.SF.telemetry.normalizeMeters(
			{ masterL: -12, masterR: -12, strips: Array(24).fill(-20) },
			{ master: { l: -10, r: -10, lufs: -15.4 } }
		);
		assert.equal(normEng.lufs, -15.4, "Expected real LUFS from engine.getMeters() when payload omits lufs");

		const recEv = run.events.find((e) => e.kind === "incident" && e.data.kind === "feedback_recovery");
		assert.ok(recEv, "Expected feedback_recovery incident");
		assert.equal(recEv.data.recoveryMs, 900);

		assert.ok(stateEvents.some((e) => e.recording === true));
		assert.ok(stateEvents.some((e) => e.recording === false));

		// Persisted locally and posted to /api/telemetry
		const savedLocal = JSON.parse(storage.getItem("sonicforge_telemetry_runs_v1"));
		assert.equal(savedLocal.length, 1);
		assert.ok(mockFetch.calls.some((c) => c.method === "POST" && c.url === "/api/telemetry"));
	});

	it("escapes HTML/XSS (<script>) and CSV formula injection safely in client exports", () => {
		const ctx = loadScoreChunks();
		const evilRun = {
			schema: "sonicforge.telemetry/1",
			id: "xss_1",
			name: '<script>alert("xss")</script>',
			durationMs: 2500,
			mixer: { model: 'Qu-24"><img src=x onerror=alert(1)>', mode: "virtual" },
			samples: {
				cols: ["t", "masterL", "=cmd|'/C calc'!A0"],
				rows: [[0, -10, "+HYPERLINK(\"http://evil\")"]]
			},
			score: {
				overall: 50,
				grade: "F",
				categories: { clipping: { score: 50, weight: 0.15, findings: ["<script>bad()</script>"] } },
				incidents: [{ t: 100, kind: "clip", severity: "critical", detail: "<img src=x onerror=1>" }],
				tips: ["<b>tip</b> <script>x</script>"]
			},
			summary: { peakDb: 1, avgLufs: -10, clipEvents: 1, feedbackEvents: 0, controlMoves: 0 }
		};

		const htmlOut = ctx.SF.telemetry.formatRunHtml(evilRun);
		assert.ok(!htmlOut.includes('<script>alert("xss")</script>'), "Raw <script> leaked in HTML");
		assert.ok(!htmlOut.includes("<img src=x onerror="), "Raw <img> leaked in HTML");
		assert.ok(!htmlOut.includes("<script>bad()</script>"), "Raw finding <script> leaked");
		assert.ok(htmlOut.includes("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
		assert.ok(htmlOut.includes("\\u003cscript\\u003e"), "Embedded JSON script tag not escaped");

		const csvOut = ctx.SF.telemetry.formatRunCsv(evilRun);
		assert.ok(csvOut.includes("'=cmd|'/C calc'!A0"), "Formula header not neutralized");
		assert.ok(csvOut.includes("'+HYPERLINK"), "Formula cell not neutralized");
		assert.ok(csvOut.includes("0,-10,"), "Negative numeric cell should remain unprefixed");
	});

	it("handles mocked /api/telemetry list merge, import, delete, share & revoke + localStorage offline fallback", async () => {
		const storage = createMemoryStorage();
		const serverStore = new Map();
		const shares = new Map();

		const mockFetch = makeMockFetch(({ method, url, bodyJson }) => {
			if (method === "GET" && url === "/api/telemetry") {
				return {
					status: 200,
					body: {
						ok: true,
						runs: Array.from(serverStore.values()).map((r) => ({
							id: r.id,
							name: r.name,
							schema: r.schema,
							score: { overall: r.score.overall, grade: r.score.grade },
							shareToken: shares.get(r.id) || null,
							shareUrl: shares.has(r.id) ? `/share/${shares.get(r.id)}` : null,
							savedAt: "2026-12-19T22:00:00Z"
						}))
					}
				};
			}
			if (method === "POST" && (url === "/api/telemetry" || url === "/api/telemetry/import")) {
				serverStore.set(bodyJson.id, bodyJson);
				return { status: 200, body: { ok: true, id: bodyJson.id } };
			}
			const shareMatch = url.match(/^\/api\/telemetry\/([^/]+)\/share$/);
			if (shareMatch) {
				const id = decodeURIComponent(shareMatch[1]);
				if (method === "POST") {
					if (!serverStore.has(id)) return { status: 404, body: { ok: false, error: "not found" } };
					const tok = "tok_1234567890abcdef";
					shares.set(id, tok);
					return { status: 200, body: { ok: true, token: tok, url: `/share/${tok}` } };
				}
				if (method === "DELETE") {
					shares.delete(id);
					return { status: 200, body: { ok: true, revoked: 1 } };
				}
			}
			const itemMatch = url.match(/^\/api\/telemetry\/([^/]+)$/);
			if (itemMatch) {
				const id = decodeURIComponent(itemMatch[1]);
				if (method === "GET") {
					if (!serverStore.has(id)) return { status: 404, body: { ok: false, error: "not found" } };
					return { status: 200, body: { ok: true, run: serverStore.get(id), shareToken: shares.get(id) || null } };
				}
				if (method === "DELETE") {
					serverStore.delete(id);
					shares.delete(id);
					return { status: 200, body: { ok: true, id } };
				}
			}
			return { status: 404, body: { ok: false, error: "unhandled " + url } };
		});

		const ctx = loadScoreChunks({ localStorage: storage, fetch: mockFetch });

		// Seed a server-only run and import a second run
		serverStore.set("srv_only", {
			schema: "sonicforge.telemetry/1",
			id: "srv_only",
			name: "Server Run",
			score: { overall: 88, grade: "B+" }
		});
		const imported = await ctx.SF.telemetry.importRun({
			schema: "sonicforge.telemetry/1",
			id: "imp_run_1",
			name: "Imported Show",
			samples: { cols: ["t", "masterL", "masterR"], rows: [[0, -12, -12]] },
			events: []
		});
		assert.equal(imported.id, "imp_run_1");
		assert.ok(typeof imported.score.overall === "number");

		const merged = await ctx.SF.telemetry.listRuns();
		assert.equal(merged.length, 2);

		const share = await ctx.SF.telemetry.createShareLink("imp_run_1");
		assert.equal(share.url, "/share/tok_1234567890abcdef");

		const fetched = await ctx.SF.telemetry.getRun("imp_run_1");
		assert.equal(fetched.name, "Imported Show");
		assert.equal(fetched.shareToken, "tok_1234567890abcdef");

		await ctx.SF.telemetry.revokeShareLink("imp_run_1");
		assert.ok(!shares.has("imp_run_1"));

		await ctx.SF.telemetry.deleteRun("imp_run_1");
		assert.ok(!serverStore.has("imp_run_1"));

		assert.equal(ctx.SF.telemetry.exportUrl("srv_only", "csv"), "/api/telemetry/srv_only/export?format=csv");

		// Offline fallback: reject invalid schema, keep local runs when fetch fails
		await assert.rejects(() => ctx.SF.telemetry.importRun({ schema: "wrong/9" }), /Unsupported telemetry schema/);

		const offCtx = loadScoreChunks({
			localStorage: storage,
			fetch: async () => { throw new Error("network down"); }
		});
		offCtx.SF.telemetry.start({ id: "offline_1", name: "Offline Run" });
		const offRun = offCtx.SF.telemetry.stop();
		await offCtx.SF.telemetry.lastSavePromise;
		const offList = await offCtx.SF.telemetry.listRuns();
		assert.ok(offList.some((r) => r.id === offRun.id));
		const dl = await offCtx.SF.telemetry.downloadRun(offRun, "html");
		assert.equal(dl.offline, true);
		assert.ok(dl.content.includes("<!DOCTYPE html>"));
	});

	it("32_ScorecardPanel registers header widget, scorecard tab & injects CSS", () => {
		const doc = createStubDocument();
		const ctx = loadChunks(
			["19_sfRegistry", "30_telemetryRecorder", "31_scorecard", "32_ScorecardPanel"],
			{ document: doc }
		);
		const widgets = ctx.SF.getHeaderWidgets();
		assert.ok(widgets.some((w) => w.id === "telemetry-rec" && w.order === 10));
		const tabs = ctx.SF.getTabs();
		const scTab = tabs.find((t) => t.id === "scorecard");
		assert.ok(scTab, "Expected scorecard tab registered");
		assert.equal(scTab.order, 60);
		assert.equal(scTab.testId, "tab-scorecard");
		assert.equal(scTab.icon, "scorecard");
		assert.ok(doc.head.children.some((el) => el.getAttribute("data-sf-css") === "scorecard"));
	});
});
