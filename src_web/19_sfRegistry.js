// src/sf/sfRegistry.js — SonicForge Qu Studio v2.2 Shared Namespace, Bus, Registry & Helpers
var SF = globalThis.SF = globalThis.SF || {};
SF.version = "2.2.0";
SF.modules = SF.modules || {};
SF.ctx = SF.ctx || null;
if (typeof SF.getCtx !== "function") SF.getCtx = function() { return SF.ctx; };
if (typeof SF.applyControl !== "function") SF.applyControl = function() {};

(function initSfRegistry(ns) {
	// Event bus with per-listener error isolation and safe once/off semantics.
	if (!ns.bus || typeof ns.bus.emit !== "function") {
		const listeners = new Map();
		const getList = (evt) => {
			let list = listeners.get(evt);
			if (!list) {
				list = [];
				listeners.set(evt, list);
			}
			return list;
		};
		const removeMatching = (evt, fn) => {
			const list = listeners.get(evt);
			if (!list) return;
			for (let i = list.length - 1; i >= 0; i--) {
				if (list[i].raw === fn || list[i].fn === fn) list.splice(i, 1);
			}
			if (list.length === 0) listeners.delete(evt);
		};
		ns.bus = {
			on(evt, fn) {
				if (typeof evt !== "string" || !evt || typeof fn !== "function") return () => {};
				const list = getList(evt);
				const entry = { raw: fn, fn, once: false };
				list.push(entry);
				return () => {
					const cur = listeners.get(evt);
					if (!cur) return;
					const idx = cur.indexOf(entry);
					if (idx >= 0) cur.splice(idx, 1);
					if (cur.length === 0) listeners.delete(evt);
				};
			},
			once(evt, fn) {
				if (typeof evt !== "string" || !evt || typeof fn !== "function") return () => {};
				const list = getList(evt);
				const entry = { raw: fn, fn: null, once: true };
				entry.fn = (payload) => {
					const cur = listeners.get(evt);
					if (cur) {
						const idx = cur.indexOf(entry);
						if (idx >= 0) cur.splice(idx, 1);
						if (cur.length === 0) listeners.delete(evt);
					}
					return fn(payload);
				};
				list.push(entry);
				return () => {
					const cur = listeners.get(evt);
					if (!cur) return;
					const idx = cur.indexOf(entry);
					if (idx >= 0) cur.splice(idx, 1);
					if (cur.length === 0) listeners.delete(evt);
				};
			},
			off(evt, fn) {
				if (typeof evt !== "string" || !evt || typeof fn !== "function") return;
				removeMatching(evt, fn);
			},
			emit(evt, payload) {
				const list = listeners.get(evt);
				if (!list || list.length === 0) return;
				const snapshot = list.slice();
				for (let i = 0; i < snapshot.length; i++) {
					const entry = snapshot[i];
					try {
						entry.fn(payload);
					} catch (err) {
						if (typeof console !== "undefined" && console && typeof console.error === "function") {
							console.error(`[SF.bus] listener error for "${evt}":`, err);
						}
					}
				}
			}
		};
	}

	// Tab & Header Widget registries.
	const tabs = new Map();
	const headerWidgets = new Map();
	const registryListeners = [];
	let regSeq = 0;

	const notifyRegistryChange = () => {
		const snapshot = registryListeners.slice();
		for (let i = 0; i < snapshot.length; i++) {
			try {
				snapshot[i]();
			} catch (err) {
				if (typeof console !== "undefined" && console && typeof console.error === "function") {
					console.error("[SF.registry] change listener error:", err);
				}
			}
		}
	};

	const compareByOrder = (a, b) => {
		if (a.order !== b.order) return a.order - b.order;
		return a._seq - b._seq;
	};

	const stripSeq = (item) => {
		const out = { ...item };
		delete out._seq;
		return out;
	};

	ns.registerTab = function registerTab(def) {
		if (!def || typeof def.id !== "string" || !def.id.trim()) {
			throw new TypeError("SF.registerTab requires a non-empty string id");
		}
		const id = def.id.trim();
		const prev = tabs.get(id);
		const order = typeof def.order === "number" && Number.isFinite(def.order) ? def.order : 100;
		const entry = {
			id,
			label: typeof def.label === "string" && def.label ? def.label : id,
			order,
			Component: def.Component || null,
			icon: def.icon,
			testId: typeof def.testId === "string" && def.testId ? def.testId : `tab-${id}`,
			_seq: prev ? prev._seq : ++regSeq
		};
		tabs.set(id, entry);
		notifyRegistryChange();
		return () => {
			if (tabs.get(id) === entry) {
				tabs.delete(id);
				notifyRegistryChange();
			}
		};
	};

	ns.getTabs = function getTabs() {
		return Array.from(tabs.values()).sort(compareByOrder).map(stripSeq);
	};

	ns.registerHeaderWidget = function registerHeaderWidget(def) {
		if (!def || typeof def.id !== "string" || !def.id.trim()) {
			throw new TypeError("SF.registerHeaderWidget requires a non-empty string id");
		}
		const id = def.id.trim();
		const prev = headerWidgets.get(id);
		const order = typeof def.order === "number" && Number.isFinite(def.order) ? def.order : 100;
		const entry = {
			id,
			order,
			Component: def.Component || null,
			_seq: prev ? prev._seq : ++regSeq
		};
		headerWidgets.set(id, entry);
		notifyRegistryChange();
		return () => {
			if (headerWidgets.get(id) === entry) {
				headerWidgets.delete(id);
				notifyRegistryChange();
			}
		};
	};

	ns.getHeaderWidgets = function getHeaderWidgets() {
		return Array.from(headerWidgets.values()).sort(compareByOrder).map(stripSeq);
	};

	ns.onRegistryChange = function onRegistryChange(fn) {
		if (typeof fn !== "function") return () => {};
		registryListeners.push(fn);
		return () => {
			const idx = registryListeners.indexOf(fn);
			if (idx >= 0) registryListeners.splice(idx, 1);
		};
	};

	// Dynamic CSS injector (safe no-op when document/head is absent, e.g. Node VM tests).
	ns.injectCss = function injectCss(id, cssText) {
		if (typeof document === "undefined" || !document || !document.head || typeof document.createElement !== "function") {
			return null;
		}
		const key = String(id || "default");
		let el = null;
		const existing = typeof document.head.querySelectorAll === "function"
			? document.head.querySelectorAll("style[data-sf-css]")
			: [];
		for (let i = 0; i < existing.length; i++) {
			const node = existing[i];
			if (node && typeof node.getAttribute === "function" && node.getAttribute("data-sf-css") === key) {
				el = node;
				break;
			}
		}
		if (!el) {
			el = document.createElement("style");
			if (typeof el.setAttribute === "function") el.setAttribute("data-sf-css", key);
			document.head.appendChild(el);
		}
		el.textContent = String(cssText == null ? "" : cssText);
		return el;
	};

	// REST API helper using global fetch and SF.api.base dynamically.
	const parseResponseBody = async (res, method, url) => {
		const text = typeof res.text === "function" ? await res.text() : "";
		let data = null;
		if (text) {
			try {
				data = JSON.parse(text);
			} catch (err) {
				if (res.ok) {
					const parseErr = new Error(`${method} ${url} returned invalid JSON: ${err && err.message ? err.message : String(err)}`);
					parseErr.status = res.status;
					parseErr.rawText = text;
					throw parseErr;
				}
			}
		}
		if (!res.ok) {
			const msg = (data && (data.error || data.message))
				? String(data.error || data.message)
				: (text && text.length < 300 ? text.trim() : `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}`);
			const httpErr = new Error(`${method} ${url} failed (${res.status}): ${msg}`);
			httpErr.status = res.status;
			httpErr.data = data;
			httpErr.response = res;
			throw httpErr;
		}
		return data;
	};

	const buildApiUrl = (path) => {
		const base = (ns.api && typeof ns.api.base === "string") ? ns.api.base : "";
		const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
		const p = String(path || "");
		if (/^https?:\/\//i.test(p)) return p;
		return `${cleanBase}${p.startsWith("/") ? p : `/${p}`}`;
	};

	const ensureFetch = () => {
		if (typeof fetch !== "function") {
			throw new Error("SF.api requires global fetch()");
		}
		return fetch;
	};

	const isPlainJsonObject = (val) => {
		if (!val || typeof val !== "object") return false;
		const proto = Object.getPrototypeOf(val);
		return proto === Object.prototype || proto === null;
	};

	ns.api = {
		base: (ns.api && typeof ns.api.base === "string") ? ns.api.base : "",
		async json(method, path, body) {
			const m = String(method || "GET").toUpperCase();
			const url = buildApiUrl(path);
			const headers = { Accept: "application/json" };
			const init = { method: m, headers };
			if (body !== undefined && m !== "GET" && m !== "HEAD") {
				headers["Content-Type"] = "application/json";
				init.body = typeof body === "string" ? body : JSON.stringify(body);
			}
			const res = await ensureFetch()(url, init);
			return parseResponseBody(res, m, url);
		},
		async blob(method, path, body, headers) {
			const m = String(method || "GET").toUpperCase();
			const url = buildApiUrl(path);
			const hdrs = { ...(headers && typeof headers === "object" ? headers : {}) };
			const init = { method: m, headers: hdrs };
			if (body !== undefined && m !== "GET" && m !== "HEAD") {
				if (isPlainJsonObject(body) || Array.isArray(body)) {
					if (!Object.keys(hdrs).some((k) => k.toLowerCase() === "content-type")) {
						hdrs["Content-Type"] = "application/json";
					}
					init.body = JSON.stringify(body);
				} else {
					init.body = body;
				}
			}
			const res = await ensureFetch()(url, init);
			if (!res.ok) {
				await parseResponseBody(res, m, url);
			}
			return res;
		},
		async upload(method, path, rawBody, headers) {
			const m = String(method || "POST").toUpperCase();
			const url = buildApiUrl(path);
			const hdrs = { Accept: "application/json", ...(headers && typeof headers === "object" ? headers : {}) };
			const init = { method: m, headers: hdrs };
			if (rawBody !== undefined && m !== "GET" && m !== "HEAD") {
				init.body = rawBody;
			}
			const res = await ensureFetch()(url, init);
			return parseResponseBody(res, m, url);
		}
	};

	// Safe JSON localStorage wrapper.
	const getStorage = () => {
		try {
			if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
				return localStorage;
			}
		} catch {}
		return null;
	};

	ns.storage = {
		getJson(key, fallback) {
			const st = getStorage();
			if (!st) return fallback;
			try {
				const raw = st.getItem(String(key));
				if (raw == null || raw === "") return fallback;
				return JSON.parse(raw);
			} catch {
				return fallback;
			}
		},
		setJson(key, value) {
			const st = getStorage();
			if (!st) return false;
			try {
				st.setItem(String(key), JSON.stringify(value));
				return true;
			} catch {
				return false;
			}
		},
		remove(key) {
			const st = getStorage();
			if (!st) return false;
			try {
				st.removeItem(String(key));
				return true;
			} catch {
				return false;
			}
		}
	};

	// Inline SVG icon helper (12 icons for v2.2 modules; returns null if JSX runtime absent).
	const ICON_NODES = {
		library: [
			["path", { d: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20" }],
			["path", { d: "M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" }],
			["path", { d: "M12 7v6" }],
			["circle", { cx: "10.5", cy: "13", r: "1.5" }]
		],
		scorecard: [
			["rect", { x: "4", y: "3", width: "16", height: "18", rx: "2" }],
			["path", { d: "M8 8h8" }],
			["path", { d: "M8 12h4" }],
			["path", { d: "M14 15l1.5 1.5L18 13.5" }],
			["path", { d: "M8 16h3" }]
		],
		coach: [
			["path", { d: "M3 18v-6a9 9 0 0 1 18 0v6" }],
			["path", { d: "M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z" }],
			["path", { d: "M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" }]
		],
		acoustics: [
			["path", { d: "M2 12h2" }],
			["path", { d: "M6 8v8" }],
			["path", { d: "M10 4v16" }],
			["path", { d: "M14 7v10" }],
			["path", { d: "M18 9v6" }],
			["path", { d: "M22 12h-2" }]
		],
		mic: [
			["rect", { x: "9", y: "2", width: "6", height: "11", rx: "3" }],
			["path", { d: "M5 10a7 7 0 0 0 14 0" }],
			["line", { x1: "12", y1: "17", x2: "12", y2: "22" }],
			["line", { x1: "8", y1: "22", x2: "16", y2: "22" }]
		],
		speaker: [
			["rect", { x: "4", y: "2", width: "16", height: "20", rx: "2" }],
			["circle", { cx: "12", cy: "14", r: "4" }],
			["circle", { cx: "12", cy: "6.5", r: "1.2" }]
		],
		play: [
			["polygon", { points: "6 4 20 12 6 20 6 4", fill: "currentColor", stroke: "none" }]
		],
		stop: [
			["rect", { x: "5", y: "5", width: "14", height: "14", rx: "2", fill: "currentColor", stroke: "none" }]
		],
		record: [
			["circle", { cx: "12", cy: "12", r: "9" }],
			["circle", { cx: "12", cy: "12", r: "4.5", fill: "currentColor", stroke: "none" }]
		],
		share: [
			["circle", { cx: "18", cy: "5", r: "3" }],
			["circle", { cx: "6", cy: "12", r: "3" }],
			["circle", { cx: "18", cy: "19", r: "3" }],
			["line", { x1: "8.6", y1: "13.5", x2: "15.4", y2: "17.5" }],
			["line", { x1: "15.4", y1: "6.5", x2: "8.6", y2: "10.5" }]
		],
		award: [
			["circle", { cx: "12", cy: "8", r: "5.5" }],
			["path", { d: "M15.4 12.6L16.5 22l-4.5-2.5L7.5 22l1.1-9.4" }]
		],
		sparkles: [
			["path", { d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" }],
			["path", { d: "M19 3l.7 1.8L21.5 5.5l-1.8.7L19 8l-.7-1.8L16.5 5.5l1.8-.7L19 3z" }],
			["path", { d: "M5 17l.6 1.4L7 19l-1.4.6L5 21l-.6-1.4L3 19l1.4-.6L5 17z" }]
		]
	};

	ns.icon = function icon(name, className) {
		if (typeof import_jsx_runtime === "undefined" || !import_jsx_runtime || typeof import_jsx_runtime.jsx !== "function") {
			return null;
		}
		const nodes = ICON_NODES[name];
		if (!nodes) return null;
		const children = nodes.map((spec, idx) => import_jsx_runtime.jsx(spec[0], spec[1], idx));
		return import_jsx_runtime.jsx("svg", {
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: 2,
			strokeLinecap: "round",
			strokeLinejoin: "round",
			className: className || "w-3.5 h-3.5",
			"aria-hidden": "true",
			children
		});
	};
})(SF);
