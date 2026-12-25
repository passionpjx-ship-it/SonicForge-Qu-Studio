// src/utils/downloadArtifact.ts
var SPECS = {
	zip: {
		url: "/api/download-standalone",
		filename: "SonicForge_Qu_Studio_Standalone.zip",
		mimeType: "application/zip",
		verify: (b) => b.length > 64 && b[0] === 80 && b[1] === 75 && b[2] === 3 && b[3] === 4,
		label: "ZIP archive"
	},
	tgz: {
		url: "/api/download-standalone-tgz",
		filename: "SonicForge_Qu_Studio_macOS.tar.gz",
		mimeType: "application/gzip",
		verify: (b) => b.length > 64 && b[0] === 31 && b[1] === 139,
		label: "macOS tar.gz archive"
	},
	python: {
		url: "/api/download-python-bridge",
		filename: "allen_heath_qu_bridge_v2.py",
		mimeType: "text/x-python; charset=utf-8",
		verify: (b) => b.length > 32 && b[0] === 35 && b[1] === 33,
		label: "Python bridge script"
	}
};
/**
* Fetches the standalone bundle via the authenticated app session, validates the exact binary
* header bytes before saving, and triggers a clean client-side Blob download so browsers/proxies
* never save an HTML redirect or corrupted response under a `.zip` filename.
*/
async function downloadVerifiedBundle(kind) {
	const spec = SPECS[kind];
	try {
		const res = await fetch(`${spec.url}?v=${Date.now()}`, {
			method: "GET",
			credentials: "include",
			cache: "no-store"
		});
		if (!res.ok) return {
			ok: false,
			error: `Download server returned HTTP ${res.status} while building ${spec.label}.`
		};
		const arrayBuf = await res.arrayBuffer();
		const bytes = new Uint8Array(arrayBuf);
		if (!spec.verify(bytes)) {
			const preview = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 80)).replace(/\s+/g, " ").trim();
			return {
				ok: false,
				error: `Received invalid ${spec.label} payload (${bytes.length} B: "${preview.slice(0, 48)}"). Try opening the app in a standalone browser tab and downloading again.`
			};
		}
		const blob = new Blob([bytes], { type: spec.mimeType });
		const blobUrl = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = blobUrl;
		a.download = spec.filename;
		a.rel = "noopener";
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(blobUrl), 6e4);
		return {
			ok: true,
			bytes: bytes.length,
			filename: spec.filename
		};
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Network error during download"
		};
	}
}
