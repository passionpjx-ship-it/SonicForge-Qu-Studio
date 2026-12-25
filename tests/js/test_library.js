"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks, createMemoryStorage, createStubDocument } = require("./harness");

function createMockResponse(body, init) {
	const opts = init || {};
	const status = opts.status != null ? opts.status : 200;
	const ok = status >= 200 && status < 300;
	const bytes = body instanceof Uint8Array
		? body
		: (body instanceof ArrayBuffer ? new Uint8Array(body) : null);
	const textPayload = bytes ? "" : (typeof body === "string" ? body : JSON.stringify(body));
	return {
		ok,
		status,
		statusText: opts.statusText || (ok ? "OK" : "Error"),
		headers: opts.headers || {},
		async text() {
			return textPayload;
		},
		async json() {
			return JSON.parse(textPayload);
		},
		async arrayBuffer() {
			if (bytes) return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
			return new TextEncoder().encode(textPayload).buffer;
		},
		async blob() {
			const ab = await this.arrayBuffer();
			return new Blob([ab], { type: opts.contentType || "application/octet-stream" });
		}
	};
}

function makeTestContext(fetchFn, extraGlobals) {
	const storage = createMemoryStorage();
	const doc = createStubDocument();
	const globals = Object.assign({
		localStorage: storage,
		document: doc,
		Blob,
		fetch: fetchFn,
		require_client: () => ({})
	}, extraGlobals || {});
	const ctx = loadChunks([
		"01_quProtocol",
		"02_mixerState",
		"19_sfRegistry",
		"20_acousticsMaterials",
		"21_acousticsRoom",
		"22_acousticsTransducers",
		"23_acousticsField",
		"24_dspPrimitives",
		"25_sourceSynth",
		"28_libraryStore",
		"29_LibraryPanel"
	], globals);
	return { ctx, SF: ctx.SF, storage, doc };
}

describe("SF.library store & WAV encoder", () => {
	it("merges 28 factory sources with user items and supports search/filter by kind, category, tag, and query", async () => {
		const userItems = [
			{ id: "u_vox_1", kind: "voice", name: "Robot Choir Lead", category: "vox", tags: ["robot", "hero"], gainDb: -1.5, bytes: 0, zones: [] },
			{ id: "u_smp_1", kind: "sample", name: "Vinyl Kick Loop", category: "drums", tags: ["vinyl", "lofi"], gainDb: 0, bytes: 2048, durationSec: 1.5, sampleRate: 48000, channels: 2, zones: [] },
			{ id: "u_inst_1", kind: "instrument", name: "Brass Keygroup", category: "inst", tags: ["brass", "hero"], gainDb: 0, bytes: 0, zones: [{ id: "z1", rootNote: 60, noteLo: 48, noteHi: 72, bytes: 1024, mime: "audio/wav" }] }
		];
		const calls = [];
		const { SF } = makeTestContext(async (url, init) => {
			calls.push({ url, method: (init && init.method) || "GET" });
			if (url === "/api/library") return createMockResponse({ ok: true, items: userItems });
			return createMockResponse({ ok: false, error: "Not found" }, { status: 404 });
		});

		assert.equal(SF.sources.FACTORY.length, 28);
		const merged = await SF.library.refresh();
		assert.equal(calls.length, 1);
		assert.equal(calls[0].url, "/api/library");
		assert.equal(merged.length, 28 + 3);

		// Kind filter
		const voices = SF.library.list({ kind: "voice" });
		assert.equal(voices.length, 1);
		assert.equal(voices[0].id, "u_vox_1");

		// Category filter
		const drums = SF.library.list({ category: "drums" });
		assert.ok(drums.some((x) => x.id === "u_smp_1"));
		assert.ok(drums.some((x) => x.id === "kick_punch"));
		assert.ok(drums.every((x) => x.category === "drums"));

		// Tag filter
		const heroItems = SF.library.list({ tag: "hero" });
		assert.deepEqual(Array.from(heroItems.map((x) => x.id)).sort(), ["u_inst_1", "u_vox_1"]);

		// Query search across user & factory items
		const found = SF.library.list({ q: "vinyl kick" });
		assert.equal(found.length, 1);
		assert.equal(found[0].id, "u_smp_1");

		const factorySearch = SF.library.list({ q: "amaj7" });
		assert.ok(factorySearch.some((x) => x.id === "warm_pad_amaj7"));

		// Tab registration check (no React needed at load time)
		const libTab = SF.getTabs().find((t) => t.id === "library");
		assert.ok(libTab, "library tab should be registered");
		assert.equal(libTab.testId, "tab-library");
		assert.equal(libTab.order, 35);
	});

	it("encodeWavPcm16 emits valid mono and stereo RIFF/WAVE PCM16 bytes with clamping", () => {
		const { SF } = makeTestContext(async () => createMockResponse({ ok: true, items: [] }));

		// Mono test: 100 samples at 44100 Hz
		const mono = new Float32Array(100);
		mono[0] = -1.5; // clamp to -1 -> -32768
		mono[1] = 0;
		mono[2] = 1.5;  // clamp to +1 -> +32767
		const wavMono = SF.library.encodeWavPcm16(mono, null, 44100);
		assert.ok(ArrayBuffer.isView(wavMono) && wavMono.BYTES_PER_ELEMENT === 1);
		assert.equal(wavMono.byteLength, 44 + 100 * 2);

		const dvM = new DataView(wavMono.buffer, wavMono.byteOffset, wavMono.byteLength);
		const ascii = (dv, off, len) => String.fromCharCode(...Array.from({ length: len }, (_, i) => dv.getUint8(off + i)));
		assert.equal(ascii(dvM, 0, 4), "RIFF");
		assert.equal(dvM.getUint32(4, true), 36 + 200);
		assert.equal(ascii(dvM, 8, 4), "WAVE");
		assert.equal(ascii(dvM, 12, 4), "fmt ");
		assert.equal(dvM.getUint32(16, true), 16);
		assert.equal(dvM.getUint16(20, true), 1);     // PCM
		assert.equal(dvM.getUint16(22, true), 1);     // mono
		assert.equal(dvM.getUint32(24, true), 44100); // SR
		assert.equal(dvM.getUint32(28, true), 44100 * 2);
		assert.equal(dvM.getUint16(32, true), 2);     // blockAlign
		assert.equal(dvM.getUint16(34, true), 16);    // bit depth
		assert.equal(ascii(dvM, 36, 4), "data");
		assert.equal(dvM.getUint32(40, true), 200);
		assert.equal(dvM.getInt16(44, true), -32768);
		assert.equal(dvM.getInt16(46, true), 0);
		assert.equal(dvM.getInt16(48, true), 32767);

		// Stereo test: 64 frames at 48000 Hz
		const L = new Float32Array(64).fill(0.5);
		const R = new Float32Array(64).fill(-0.5);
		const wavStereo = SF.library.encodeWavPcm16(L, R, 48000);
		assert.equal(wavStereo.byteLength, 44 + 64 * 4);
		const dvS = new DataView(wavStereo.buffer, wavStereo.byteOffset, wavStereo.byteLength);
		assert.equal(dvS.getUint16(22, true), 2);          // stereo
		assert.equal(dvS.getUint32(24, true), 48000);      // SR
		assert.equal(dvS.getUint32(28, true), 48000 * 4);  // byteRate
		assert.equal(dvS.getUint16(32, true), 4);          // blockAlign
		assert.equal(dvS.getUint32(40, true), 256);        // data size
		assert.equal(dvS.getInt16(44, true), 16384);       // ~0.5 * 32767 = 16384
		assert.equal(dvS.getInt16(46, true), -16384);      // -0.5 * 32768 = -16384
	});

	it("supports uploadAudioFile, createVoice, createInstrument, addZone, deleteZone, updateItem, and deleteItem via mocked fetch", async () => {
		const serverItems = new Map();
		const requests = [];
		const { SF, storage } = makeTestContext(async (url, init) => {
			const method = (init && init.method) || "GET";
			const headers = (init && init.headers) || {};
			requests.push({ url, method, headers, body: init && init.body });

			if (url === "/api/library" && method === "GET") {
				return createMockResponse({ ok: true, items: Array.from(serverItems.values()) });
			}
			if (url === "/api/library" && method === "POST") {
				const ct = String(headers["Content-Type"] || "");
				if (ct.includes("application/json")) {
					const payload = JSON.parse(init.body);
					const id = payload.kind === "voice" ? "vox_1" : "inst_1";
					const item = Object.assign({ id, bytes: 0, zones: [] }, payload);
					serverItems.set(id, item);
					return createMockResponse({ ok: true, item }, { status: 201 });
				}
				const item = {
					id: "smp_1",
					kind: headers["X-SF-Kind"],
					name: decodeURIComponent(headers["X-SF-Name"]),
					category: headers["X-SF-Category"],
					tags: decodeURIComponent(headers["X-SF-Tags"] || "").split(",").filter(Boolean),
					mime: ct,
					bytes: init.body.byteLength,
					gainDb: Number(headers["X-SF-Gain-Db"] || 0),
					zones: []
				};
				serverItems.set(item.id, item);
				return createMockResponse({ ok: true, item }, { status: 201 });
			}
			if (url === "/api/library/inst_1/zone" && method === "POST") {
				const inst = serverItems.get("inst_1");
				const zone = {
					id: "z_1",
					rootNote: Number(headers["X-SF-Root-Note"]),
					noteLo: Number(headers["X-SF-Note-Lo"]),
					noteHi: Number(headers["X-SF-Note-Hi"]),
					bytes: init.body.byteLength,
					mime: headers["Content-Type"]
				};
				inst.zones.push(zone);
				return createMockResponse({ ok: true, zone, item: inst }, { status: 201 });
			}
			if (url === "/api/library/inst_1/zone/z_1" && method === "DELETE") {
				const inst = serverItems.get("inst_1");
				inst.zones = inst.zones.filter((z) => z.id !== "z_1");
				return createMockResponse({ ok: true, id: "inst_1", zoneId: "z_1", item: inst });
			}
			if (url.startsWith("/api/library/") && method === "PATCH") {
				const id = url.split("/").pop();
				const patch = JSON.parse(init.body);
				const next = Object.assign({}, serverItems.get(id), patch);
				serverItems.set(id, next);
				return createMockResponse({ ok: true, item: next });
			}
			if (url.startsWith("/api/library/") && method === "DELETE") {
				const id = url.split("/").pop();
				serverItems.delete(id);
				return createMockResponse({ ok: true, id });
			}
			return createMockResponse({ ok: false, error: "unexpected" }, { status: 500 });
		});

		const wavBytes = SF.library.encodeWavPcm16(new Float32Array(480), null, 48000);
		const uploaded = await SF.library.uploadAudioFile(wavBytes, {
			name: "Snare Hit",
			category: "drums",
			tags: ["punch", "dry"],
			loop: { enabled: true, start: 0.1, end: 0.9 }
		});
		assert.equal(uploaded.id, "smp_1");
		assert.equal(uploaded.name, "Snare Hit");
		assert.equal(uploaded.category, "drums");
		assert.equal(uploaded.sampleRate, 48000);
		assert.equal(uploaded.channels, 1);
		assert.deepEqual(JSON.parse(JSON.stringify(uploaded.loop)), { enabled: true, start: 0.1, end: 0.9 });

		const uploadReq = requests.find((r) => r.url === "/api/library" && r.method === "POST");
		assert.equal(uploadReq.headers["X-SF-Kind"], "sample");
		assert.equal(uploadReq.headers["X-SF-Category"], "drums");
		assert.equal(decodeURIComponent(uploadReq.headers["X-SF-Name"]), "Snare Hit");
		assert.equal(decodeURIComponent(uploadReq.headers["X-SF-Tags"]), "punch,dry");
		assert.equal(uploadReq.headers["Content-Type"], "audio/wav");

		// Custom Voice
		const voice = await SF.library.createVoice({
			name: "Alto Lead",
			vowels: ["a", "o", "u"],
			formantShift: 1.12,
			pitchHz: 293.66,
			vibratoHz: 5.5,
			breathiness: 0.2,
			tags: ["alto", "lead"]
		});
		assert.equal(voice.id, "vox_1");
		assert.equal(voice.kind, "voice");
		assert.equal(voice.procedural.engine, "formant_voice");
		assert.deepEqual(JSON.parse(JSON.stringify(voice.procedural.params.vowels)), ["a", "o", "u"]);

		// Voice resolves directly as procedural without hitting /blob
		const assigned = [];
		const mockCtx = { setStripSource(ch, spec) { assigned.push({ ch, spec }); } };
		const spec = await SF.library.assignToStrip(4, voice, mockCtx);
		assert.equal(spec.kind, "procedural");
		assert.equal(spec.engine, "formant_voice");
		assert.equal(assigned.length, 1);
		assert.equal(assigned[0].ch, 4);

		// Custom Instrument + Zone
		const inst = await SF.library.createInstrument({
			name: "Keys Stack",
			category: "inst",
			engine: "warm_pad",
			rootNote: 60,
			tags: ["pad"]
		});
		assert.equal(inst.id, "inst_1");
		const zoneRes = await SF.library.addZone(inst.id, wavBytes, { rootNote: 60, noteLo: 48, noteHi: 72 });
		assert.equal(zoneRes.zone.id, "z_1");
		const zoneReq = requests.find((r) => r.url === "/api/library/inst_1/zone");
		assert.equal(zoneReq.headers["X-SF-Root-Note"], "60");
		assert.equal(zoneReq.headers["X-SF-Note-Lo"], "48");
		assert.equal(zoneReq.headers["X-SF-Note-Hi"], "72");

		// Update & delete zone & delete item
		const patched = await SF.library.updateItem(voice.id, { gainDb: -3, name: "Alto Lead v2" });
		assert.equal(patched.gainDb, -3);
		assert.equal(patched.name, "Alto Lead v2");

		await SF.library.deleteZone(inst.id, "z_1");
		assert.equal(SF.library.getItem(inst.id).zones.length, 0);

		await SF.library.deleteItem(uploaded.id);
		assert.equal(SF.library.getItem(uploaded.id), null);

		// Ensure fallback JSON never contains AudioBuffer keys
		const fallbackRaw = storage.getItem(SF.library.FALLBACK_STORAGE_KEY);
		assert.ok(fallbackRaw);
		assert.equal(fallbackRaw.includes('"buffer"'), false);
	});

	it("falls back to localStorage sonicforge_library_fallback_v1 when backend is unreachable, but throws on 400", async () => {
		let failMode = "network";
		const { SF, storage } = makeTestContext(async () => {
			if (failMode === "network") throw new TypeError("Failed to fetch");
			return createMockResponse({ ok: false, error: "Invalid category" }, { status: 400 });
		});

		const refreshed = await SF.library.refresh();
		assert.equal(SF.library.getState().offline, true);
		assert.equal(refreshed.length, 28); // factory items still listed

		const v = await SF.library.createVoice({ name: "Offline Vox", vowels: ["e", "i"], pitchHz: 261.6 });
		assert.equal(v.offlineOnly, true);
		assert.equal(SF.library.getState().offline, true);

		const savedRaw = JSON.parse(storage.getItem(SF.library.FALLBACK_STORAGE_KEY));
		assert.equal(savedRaw.length, 1);
		assert.equal(savedRaw[0].name, "Offline Vox");

		// Updating offline item persists to localStorage
		await SF.library.updateItem(v.id, { gainDb: -2 });
		const savedAfterPatch = JSON.parse(storage.getItem(SF.library.FALLBACK_STORAGE_KEY));
		assert.equal(savedAfterPatch[0].gainDb, -2);

		// 4xx error is NOT masked by offline fallback
		failMode = "400";
		await assert.rejects(() => SF.library.createVoice({ name: "Bad Request" }), /Invalid category/);
	});

	it("LIVE_BAND_24_TEMPLATE covers strips 0..23 with valid factory source and mic IDs", () => {
		const { SF } = makeTestContext(async () => createMockResponse({ ok: true, items: [] }));
		const tpl = SF.library.LIVE_BAND_24_TEMPLATE;
		assert.equal(tpl.length, 24);

		const factoryIds = new Set(SF.sources.FACTORY.map((f) => f.id));
		const seenCh = new Set();
		for (const entry of tpl) {
			assert.ok(entry.ch >= 0 && entry.ch < 24);
			assert.equal(seenCh.has(entry.ch), false, "duplicate strip ch " + entry.ch);
			seenCh.add(entry.ch);
			assert.ok(factoryIds.has(entry.sourceId), "invalid factory sourceId: " + entry.sourceId);
			assert.ok(SF.acoustics.MICS[entry.micId], "invalid micId: " + entry.micId);
			assert.ok(entry.name.length > 0 && entry.name.length <= 6, "scribble name <= 6 chars: " + entry.name);
		}

		const sourceMap = {};
		const metaUpdates = [];
		let scene = { room: { l: 18, w: 12, h: 5.5 }, mics: [], speakers: [], listeners: {} };
		const mockCtx = {
			snapshot: createDefaultSnapshotHelper(SF),
			setStripSource(ch, spec) { sourceMap[ch] = spec; },
			updateInputMeta(ch, patch) { metaUpdates.push({ ch, patch }); },
			setAcousticScene(fn) { scene = fn(scene); },
			setStatusNotice() {}
		};

		const result = SF.library.loadLiveBand24(mockCtx);
		assert.equal(result.length, 24);
		assert.equal(Object.keys(sourceMap).length, 24);
		assert.equal(metaUpdates.length, 24);
		assert.equal(scene.mics.length, 24);
		assert.equal(sourceMap[0].id, "kick_punch");
		assert.equal(sourceMap[23].id, "vox_choir_ensemble");
	});

	it("exports and imports library ZIP packs via REST endpoints", async () => {
		const calls = [];
		const fakeZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);
		const { SF } = makeTestContext(async (url, init) => {
			const method = (init && init.method) || "GET";
			calls.push({ url, method, headers: (init && init.headers) || {}, body: init && init.body });
			if (url === "/api/library/export" && method === "GET") {
				return createMockResponse(fakeZip, { contentType: "application/zip" });
			}
			if (url === "/api/library/import" && method === "POST") {
				return createMockResponse({ ok: true, imported: 2, ids: ["imp_1", "imp_2"] });
			}
			if (url === "/api/library" && method === "GET") {
				return createMockResponse({ ok: true, items: [{ id: "imp_1", kind: "sample", name: "Imported Kick", category: "drums", tags: [], zones: [] }] });
			}
			return createMockResponse({ ok: false }, { status: 404 });
		});

		const exp = await SF.library.exportZip();
		assert.equal(exp.ok, true);
		assert.equal(exp.filename, "sonicforge_library.zip");
		assert.equal(exp.bytes, fakeZip.byteLength);

		const imp = await SF.library.importZip(fakeZip);
		assert.equal(imp.ok, true);
		assert.equal(imp.imported, 2);
		const impReq = calls.find((c) => c.url === "/api/library/import");
		assert.equal(impReq.method, "POST");
		assert.equal(impReq.headers["Content-Type"], "application/zip");
		assert.ok(SF.library.getItem("imp_1"), "refresh after import should populate catalog");
	});

	it("returns a clear error when mic recording is attempted without mediaDevices and verifies Qu delay encoding", async () => {
		const { ctx, SF } = makeTestContext(async () => createMockResponse({ ok: true, items: [] }));
		await assert.rejects(() => SF.library.startMicRecording(), /unavailable|not available/i);
		assert.equal(SF.library.isRecordingMic(), false);

		// Confirm exact Qu V1.9+ control shapes emitted by SuperStrip delay UI
		const dlyInBytes = ctx.encodeQuControl({ control: "delay_in", ch: 0, enabled: true }, 0, "classic");
		const dlyTimeBytes = ctx.encodeQuControl({ control: "delay_time", ch: 0, delayMs: 42.5 }, 0, "classic");
		assert.ok(dlyInBytes.length > 0);
		assert.ok(dlyTimeBytes.length > 0);
		// 42.5 ms is exactly half of 85 ms -> value byte 0x20 (32)
		assert.equal(dlyTimeBytes[8], 0x20);
	});
});

function createDefaultSnapshotHelper(SF) {
	return {
		strips: Array.from({ length: 24 }, (_, i) => ({
			id: i,
			name: "",
			cat: "none",
			stageX: Number(((i % 8 - 3.5) * 1.4).toFixed(1)),
			stageZ: Number((-3.8 + Math.floor(i / 8) * 1.1).toFixed(1))
		}))
	};
}
