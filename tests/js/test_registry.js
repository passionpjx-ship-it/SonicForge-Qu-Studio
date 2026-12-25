"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadChunks, createMemoryStorage, createStubDocument } = require("./harness");

describe("19_sfRegistry", () => {
	it("initializes SF namespace defaults", () => {
		const ctx = loadChunks(["19_sfRegistry.js"]);
		assert.equal(ctx.SF.version, "2.2.0");
		assert.equal(typeof ctx.SF.modules, "object");
		assert.equal(typeof ctx.SF.bus.on, "function");
		assert.equal(typeof ctx.SF.bus.once, "function");
		assert.equal(typeof ctx.SF.bus.off, "function");
		assert.equal(typeof ctx.SF.bus.emit, "function");
		assert.equal(typeof ctx.SF.registerTab, "function");
		assert.equal(typeof ctx.SF.getTabs, "function");
		assert.equal(typeof ctx.SF.registerHeaderWidget, "function");
		assert.equal(typeof ctx.SF.getHeaderWidgets, "function");
		assert.equal(typeof ctx.SF.onRegistryChange, "function");
		assert.equal(typeof ctx.SF.injectCss, "function");
		assert.equal(typeof ctx.SF.api.json, "function");
		assert.equal(typeof ctx.SF.api.blob, "function");
		assert.equal(typeof ctx.SF.api.upload, "function");
		assert.equal(typeof ctx.SF.storage.getJson, "function");
		assert.equal(typeof ctx.SF.storage.setJson, "function");
		assert.equal(typeof ctx.SF.storage.remove, "function");
		assert.equal(ctx.SF.icon("library"), null);
	});

	it("handles SF.bus on/off/once/unsub and isolates listener errors", () => {
		const silentConsole = { error() {}, warn() {}, log() {} };
		const ctx = loadChunks(["19_sfRegistry.js"], { console: silentConsole });
		const { bus } = ctx.SF;
		const seen = [];

		const unsub1 = bus.on("ping", (p) => seen.push(`a:${p.n}`));
		bus.on("ping", () => {
			seen.push("boom");
			throw new Error("faulty listener");
		});
		const removable = (p) => seen.push(`b:${p.n}`);
		bus.on("ping", removable);
		bus.once("ping", (p) => seen.push(`once:${p.n}`));

		const onceCanceled = (p) => seen.push(`canceled:${p.n}`);
		bus.once("ping", onceCanceled);
		bus.off("ping", onceCanceled);

		bus.emit("ping", { n: 1 });
		assert.deepEqual(seen, ["a:1", "boom", "b:1", "once:1"]);

		unsub1();
		bus.off("ping", removable);
		seen.length = 0;
		bus.emit("ping", { n: 2 });
		assert.deepEqual(seen, ["boom"]);
	});

	it("registers, sorts, updates, unregisters tabs & header widgets with change events", () => {
		const ctx = loadChunks(["19_sfRegistry.js"]);
		const { SF } = ctx;
		let changes = 0;
		const unsub = SF.onRegistryChange(() => { changes++; });

		const Dummy = () => null;
		const unsubLib = SF.registerTab({ id: "library", label: "Library", order: 35, Component: Dummy, icon: "library" });
		SF.registerTab({ id: "coach", label: "Coach", order: 70, Component: Dummy, testId: "tab-coach-custom" });
		SF.registerTab({ id: "scorecard", label: "Scorecard", order: 60, Component: Dummy });
		SF.registerTab({ id: "acoustics", label: "Acoustics", order: 55, Component: Dummy });

		assert.deepEqual(
			Array.from(SF.getTabs(), (t) => t.id),
			["library", "acoustics", "scorecard", "coach"]
		);
		assert.equal(SF.getTabs()[0].testId, "tab-library");
		assert.equal(SF.getTabs()[3].testId, "tab-coach-custom");
		assert.equal(changes, 4);

		// Upsert replaces without duplicating.
		SF.registerTab({ id: "scorecard", label: "Live Score", order: 25, Component: Dummy });
		assert.deepEqual(
			Array.from(SF.getTabs(), (t) => `${t.id}:${t.label}`),
			["scorecard:Live Score", "library:Library", "acoustics:Acoustics", "coach:Coach"]
		);
		assert.equal(changes, 5);

		SF.registerHeaderWidget({ id: "score", order: 20, Component: Dummy });
		SF.registerHeaderWidget({ id: "rec", order: 10, Component: Dummy });
		assert.deepEqual(Array.from(SF.getHeaderWidgets(), (w) => w.id), ["rec", "score"]);
		assert.equal(changes, 7);

		unsubLib();
		assert.deepEqual(
			Array.from(SF.getTabs(), (t) => t.id),
			["scorecard", "acoustics", "coach"]
		);
		assert.equal(changes, 8);

		unsub();
		SF.registerHeaderWidget({ id: "extra", order: 30, Component: Dummy });
		assert.equal(changes, 8);
	});

	it("wraps localStorage safely in SF.storage", () => {
		const storage = createMemoryStorage();
		const ctx = loadChunks(["19_sfRegistry.js"], { localStorage: storage });
		const { SF } = ctx;

		assert.equal(SF.storage.getJson("missing", "fallback"), "fallback");
		assert.equal(SF.storage.setJson("k1", { a: 1, arr: [2, 3] }), true);
		assert.equal(JSON.stringify(SF.storage.getJson("k1", null)), JSON.stringify({ a: 1, arr: [2, 3] }));

		storage.setItem("corrupt", "{bad json");
		assert.equal(SF.storage.getJson("corrupt", 42), 42);
		assert.equal(SF.storage.remove("k1"), true);
		assert.equal(SF.storage.getJson("k1", null), null);

		const throwingStorage = {
			getItem() { throw new Error("SecurityError"); },
			setItem() { throw new Error("QuotaExceededError"); },
			removeItem() { throw new Error("SecurityError"); }
		};
		const ctxErr = loadChunks(["19_sfRegistry.js"], { localStorage: throwingStorage });
		assert.equal(ctxErr.SF.storage.getJson("x", "safe"), "safe");
		assert.equal(ctxErr.SF.storage.setJson("x", { v: 1 }), false);
		assert.equal(ctxErr.SF.storage.remove("x"), false);
	});

	it("is a safe no-op for SF.injectCss without document and replaces style by id when present", () => {
		const ctxNoDom = loadChunks(["19_sfRegistry.js"]);
		assert.equal(ctxNoDom.SF.injectCss("m2", ".x { color: red; }"), null);

		const stubDoc = createStubDocument();
		const ctxDom = loadChunks(["19_sfRegistry.js"], { document: stubDoc });
		const el1 = ctxDom.SF.injectCss("m4-lib", ".a { color: #fff; }");
		assert.ok(el1);
		assert.equal(stubDoc.head.children.length, 1);
		assert.equal(el1.getAttribute("data-sf-css"), "m4-lib");
		assert.equal(el1.textContent, ".a { color: #fff; }");

		const el2 = ctxDom.SF.injectCss("m4-lib", ".a { color: #22A7F0; }");
		assert.equal(el2, el1);
		assert.equal(stubDoc.head.children.length, 1);
		assert.equal(el1.textContent, ".a { color: #22A7F0; }");

		ctxDom.SF.injectCss('quote"test', ".b {}");
		assert.equal(stubDoc.head.children.length, 2);
	});

	it("handles SF.api json/blob/upload URL, methods, headers, and error responses", async () => {
		const calls = [];
		const mockFetch = async (url, init) => {
			calls.push({ url, init });
			if (url.endsWith("/api/fail")) {
				return {
					ok: false,
					status: 400,
					statusText: "Bad Request",
					async text() { return JSON.stringify({ ok: false, error: "bad payload" }); }
				};
			}
			if (url.endsWith("/api/blob")) {
				return {
					ok: true,
					status: 200,
					statusText: "OK",
					headers: { get: () => "audio/wav" },
					async arrayBuffer() { return new Uint8Array([82, 73, 70, 70]).buffer; }
				};
			}
			if (url.endsWith("/api/upload")) {
				return {
					ok: true,
					status: 201,
					statusText: "Created",
					async text() { return JSON.stringify({ ok: true, id: "smp_1" }); }
				};
			}
			return {
				ok: true,
				status: 200,
				statusText: "OK",
				async text() { return JSON.stringify({ ok: true, items: [] }); }
			};
		};

		const ctx = loadChunks(["19_sfRegistry.js"], { fetch: mockFetch });
		ctx.SF.api.base = "http://127.0.0.1:9999/";

		const listRes = await ctx.SF.api.json("get", "/api/library");
		assert.equal(JSON.stringify(listRes), JSON.stringify({ ok: true, items: [] }));
		assert.equal(calls[0].url, "http://127.0.0.1:9999/api/library");
		assert.equal(calls[0].init.method, "GET");
		assert.equal(calls[0].init.body, undefined);

		await ctx.SF.api.json("POST", "api/telemetry", { schema: "sonicforge.telemetry/1" });
		assert.equal(calls[1].url, "http://127.0.0.1:9999/api/telemetry");
		assert.equal(calls[1].init.method, "POST");
		assert.equal(calls[1].init.headers["Content-Type"], "application/json");
		assert.equal(calls[1].init.body, JSON.stringify({ schema: "sonicforge.telemetry/1" }));

		const blobRes = await ctx.SF.api.blob("GET", "/api/blob", undefined, { Range: "bytes=0-3" });
		assert.equal(blobRes.status, 200);
		assert.equal(calls[2].init.headers.Range, "bytes=0-3");

		const rawBytes = new Uint8Array([1, 2, 3, 4]);
		const upRes = await ctx.SF.api.upload("POST", "/api/upload", rawBytes, {
			"X-SF-Name": "Kick",
			"Content-Type": "audio/wav"
		});
		assert.equal(JSON.stringify(upRes), JSON.stringify({ ok: true, id: "smp_1" }));
		assert.equal(calls[3].init.body, rawBytes);
		assert.equal(calls[3].init.headers["X-SF-Name"], "Kick");
		assert.equal(calls[3].init.headers["Content-Type"], "audio/wav");

		await assert.rejects(
			() => ctx.SF.api.json("POST", "/api/fail", { x: 1 }),
			(err) => err.status === 400 && err.message.includes("bad payload")
		);
	});

	it("renders all 12 inline SVG icons when import_jsx_runtime is present", () => {
		const ctx = loadChunks(["19_sfRegistry.js"], {
			import_jsx_runtime: { jsx: (type, props, key) => ({ type, props, key }) }
		});
		const expected = [
			"library", "scorecard", "coach", "acoustics", "mic", "speaker",
			"play", "stop", "record", "share", "award", "sparkles"
		];
		for (const name of expected) {
			const el = ctx.SF.icon(name, "w-4 h-4");
			assert.equal(el.type, "svg");
			assert.equal(el.props.className, "w-4 h-4");
			assert.ok(Array.isArray(el.props.children) && el.props.children.length > 0);
		}
		assert.equal(ctx.SF.icon("nonexistent"), null);
	});
});
