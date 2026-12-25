"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SRC_WEB = path.resolve(__dirname, "../../src_web");

function createMemoryStorage(initial) {
	const map = new Map();
	if (initial && typeof initial === "object") {
		for (const [k, v] of Object.entries(initial)) {
			map.set(String(k), String(v));
		}
	}
	return {
		get length() {
			return map.size;
		},
		key(index) {
			const keys = Array.from(map.keys());
			return index >= 0 && index < keys.length ? keys[index] : null;
		},
		getItem(key) {
			const k = String(key);
			return map.has(k) ? map.get(k) : null;
		},
		setItem(key, value) {
			map.set(String(key), String(value));
		},
		removeItem(key) {
			map.delete(String(key));
		},
		clear() {
			map.clear();
		}
	};
}

function createStubDocument() {
	const styles = [];
	const head = {
		children: styles,
		appendChild(el) {
			styles.push(el);
			return el;
		},
		querySelectorAll(selector) {
			if (selector === "style[data-sf-css]") {
				return styles.filter((el) => el.tagName === "STYLE" && el.getAttribute("data-sf-css") !== null);
			}
			return [];
		}
	};
	return {
		head,
		createElement(tag) {
			const attrs = new Map();
			return {
				tagName: String(tag).toUpperCase(),
				textContent: "",
				setAttribute(k, v) {
					attrs.set(String(k), String(v));
				},
				getAttribute(k) {
					const key = String(k);
					return attrs.has(key) ? attrs.get(key) : null;
				}
			};
		}
	};
}

function resolveChunkPath(name) {
	const fileName = name.endsWith(".js") ? name : `${name}.js`;
	return path.join(SRC_WEB, fileName);
}

/**
 * Load one or more flat src_web chunks into a fresh node:vm context.
 * Returns the VM context (containing SF and all chunk top-level declarations).
 */
function loadChunks(chunkNames, globals) {
	const opts = globals && typeof globals === "object" ? globals : {};
	const sandbox = {
		console,
		setTimeout,
		clearTimeout,
		setInterval,
		clearInterval,
		queueMicrotask,
		URL,
		URLSearchParams,
		TextEncoder,
		TextDecoder,
		performance: opts.performance || globalThis.performance || { now: () => Date.now() },
		localStorage: "localStorage" in opts ? opts.localStorage : createMemoryStorage()
	};
	if (typeof globalThis.crypto !== "undefined") {
		sandbox.crypto = globalThis.crypto;
	}
	if (typeof globalThis.structuredClone === "function") {
		sandbox.structuredClone = globalThis.structuredClone;
	}
	for (const [k, v] of Object.entries(opts)) {
		if (k === "localStorage" || k === "performance") continue;
		if (v !== undefined) sandbox[k] = v;
	}

	const ctx = vm.createContext(sandbox);
	ctx.globalThis = ctx;
	ctx.self = ctx;

	for (const name of chunkNames || []) {
		const fullPath = resolveChunkPath(name);
		const code = fs.readFileSync(fullPath, "utf8");
		const script = new vm.Script(code, { filename: fullPath });
		script.runInContext(ctx);
	}
	return ctx;
}

module.exports = {
	SRC_WEB,
	loadChunks,
	createMemoryStorage,
	createStubDocument
};
