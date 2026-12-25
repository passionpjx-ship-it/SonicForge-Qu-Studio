// src_web/29_LibraryPanel.js — SonicForge Qu Studio v2.2 Sound Library UI Panel
// Registers tab `library` (order 35). Uses SF.library, SF.injectCss, SF.icon, and lexical Lucide icons.
var SF = globalThis.SF = globalThis.SF || {};

(function initLibraryPanel(ns) {
	"use strict";

	var CSS_TEXT = [
		".sf-lib-card{background:#13171F;border:1px solid #242C3D;border-radius:10px;padding:12px}",
		".sf-lib-inset{background:#090B0F;border:1px solid #222938;border-radius:8px;padding:10px}",
		".sf-lib-input,.sf-lib-select{background:#090B0F;border:1px solid #2A3447;border-radius:6px;color:#E8EDF5;padding:5px 8px;font-size:12px;outline:none}",
		".sf-lib-input:focus,.sf-lib-select:focus{border-color:#22A7F0}",
		".sf-lib-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:6px;border:1px solid #2A3447;background:#1A2231;color:#E8EDF5;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s,opacity .15s}",
		".sf-lib-btn:hover:not(:disabled){border-color:#22A7F0;background:#212C40}",
		".sf-lib-btn:disabled{opacity:.45;cursor:not-allowed}",
		".sf-lib-btn-primary{background:#153048;border-color:#22A7F0;color:#BAE6FD}",
		".sf-lib-btn-ok{background:#102B22;border-color:#10B981;color:#A7F3D0}",
		".sf-lib-btn-warn{background:#2B200B;border-color:#F59E0B;color:#FDE68A}",
		".sf-lib-btn-danger{background:#2E1418;border-color:#E53935;color:#FECACA}",
		".sf-lib-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-lib-b-factory{background:rgba(34,167,240,.14);color:#7DD3FC;border:1px solid rgba(34,167,240,.35)}",
		".sf-lib-b-user{background:rgba(16,185,129,.16);color:#6EE7B7;border:1px solid rgba(16,185,129,.35)}",
		".sf-lib-b-offline{background:rgba(245,158,11,.16);color:#FCD34D;border:1px solid rgba(245,158,11,.4)}",
		".sf-lib-b-kind{background:#181E2B;color:#B8C4D8;border:1px solid #2A3447}",
		".sf-lib-drop{border:1.5px dashed #2E3A52;border-radius:8px;padding:12px;background:#0B0E14;transition:border-color .15s,background .15s}",
		".sf-lib-drop.is-over{border-color:#22A7F0;background:#0E1B2B}",
		".sf-lib-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(272px,1fr));gap:10px}",
		".sf-lib-item{background:#0E1219;border:1px solid #222938;border-radius:8px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;transition:border-color .15s}",
		".sf-lib-item:hover{border-color:#33415C}",
		".sf-lib-item.is-playing{border-color:#10B981;box-shadow:0 0 0 1px rgba(16,185,129,.3)}",
		".sf-lib-chip{padding:2px 8px;border-radius:999px;font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;border:1px solid #263044;background:#0B0E14;color:#9AA8BE;cursor:pointer}",
		".sf-lib-chip.is-active{background:#153048;border-color:#22A7F0;color:#E0F2FE}",
		".sf-lib-range{accent-color:#22A7F0;cursor:pointer}"
	].join("\n");

	if (typeof ns.injectCss === "function") {
		ns.injectCss("library", CSS_TEXT);
	}

	// Lexical references to bundled Lucide icons (safe in ES-module scope and Node VM).
	var ICONS = {
		Download: typeof Download !== "undefined" ? Download : null,
		Upload: typeof Upload !== "undefined" ? Upload : null,
		RefreshCw: typeof RefreshCw !== "undefined" ? RefreshCw : null,
		RotateCcw: typeof RotateCcw !== "undefined" ? RotateCcw : null,
		Volume2: typeof Volume2 !== "undefined" ? Volume2 : null
	};

	function renderLucide(name, cls) {
		var Comp = ICONS[name];
		if (!Comp || typeof import_jsx_runtime === "undefined") return null;
		return import_jsx_runtime.jsx(Comp, { className: cls || "w-3.5 h-3.5" });
	}

	function renderSfIcon(name, cls) {
		if (typeof ns.icon === "function") return ns.icon(name, cls || "w-3.5 h-3.5");
		return null;
	}

	var KIND_OPTIONS = [
		["all", "All Kinds"],
		["sample", "Samples"],
		["voice", "Voices"],
		["instrument", "Instruments"],
		["procedural", "Procedural"]
	];

	var CATEGORY_OPTIONS = [
		["all", "All Categories"],
		["vox", "Vocals"],
		["drums", "Drums"],
		["bass", "Bass"],
		["inst", "Instruments"],
		["fx", "FX"],
		["noise", "Noise"],
		["other", "Other"]
	];

	var USER_CATEGORIES = ["vox", "drums", "bass", "inst", "fx", "noise", "other"];
	var INST_ENGINES = [
		["custom", "Custom Harmonic Synth"],
		["warm_pad", "Warm Analog Pad"],
		["epiano", "Electric Piano"],
		["piano", "Grand Piano"],
		["bass", "Electric Bass"],
		["strings", "String Ensemble"],
		["brass", "Brass Stabs"],
		["ac_guitar", "Acoustic Guitar"],
		["eg_crunch", "Crunch Guitar"]
	];

	function formatBytes(n) {
		if (!n || n <= 0) return "";
		if (n < 1024) return n + " B";
		if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
		return (n / (1024 * 1024)).toFixed(2) + " MB";
	}

	function formatElapsed(sec) {
		var s = Math.max(0, Math.floor(sec || 0));
		return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
	}

	function pseudoWaveBars(seedText, count) {
		var str = String(seedText || "sf");
		var h = 2166136261;
		for (var i = 0; i < str.length; i++) {
			h ^= str.charCodeAt(i);
			h = Math.imul(h, 16777619);
		}
		var out = [];
		for (var j = 0; j < count; j++) {
			h ^= h << 13;
			h ^= h >>> 17;
			h ^= h << 5;
			var u = ((h >>> 0) % 1000) / 1000;
			var env = 0.25 + 0.75 * Math.sin((j / Math.max(1, count - 1)) * Math.PI);
			out.push(Math.round((0.12 + 0.85 * u * env) * 1000) / 1000);
		}
		return out;
	}

	function WaveformPreview(props) {
		var h = import_jsx_runtime.jsx;
		var item = props.item;
		var loop = item.loop || { enabled: false, start: 0, end: 1 };
		var hasRealPeaks = Array.isArray(item.peaks) && item.peaks.length > 0;
		var bars = hasRealPeaks ? item.peaks : pseudoWaveBars(item.id + ":" + (item.engine || ""), 48);
		var step = Math.max(1, Math.floor(bars.length / 48));
		var display = [];
		for (var i = 0; i < bars.length; i += step) {
			if (display.length >= 48) break;
			display.push(bars[i]);
		}
		var w = 240;
		var ht = 38;
		var barW = w / Math.max(1, display.length);
		var loopX0 = Math.max(0, Math.min(1, Number(loop.start) || 0)) * w;
		var loopX1 = Math.max(loopX0, Math.min(w, (loop.end > 0 ? Number(loop.end) : 1) * w));
		var strokeCol = item.isFactory ? "#22A7F0" : "#10B981";
		var children = [];
		if (loop.enabled && !item.isFactory) {
			children.push(h("rect", {
				x: loopX0,
				y: 0,
				width: Math.max(1, loopX1 - loopX0),
				height: ht,
				fill: "rgba(16,185,129,0.09)"
			}, "loop-bg"));
		}
		for (var b = 0; b < display.length; b++) {
			var amp = Math.max(0.06, Math.min(1, Number(display[b]) || 0));
			var bh = amp * (ht - 6);
			var y = (ht - bh) * 0.5;
			children.push(h("rect", {
				x: (b * barW + 0.6).toFixed(1),
				y: y.toFixed(1),
				width: Math.max(1.2, barW - 1.4).toFixed(1),
				height: bh.toFixed(1),
				rx: 1,
				fill: hasRealPeaks ? strokeCol : (item.isFactory ? "rgba(34,167,240,0.48)" : "rgba(16,185,129,0.52)")
			}, "b" + b));
		}
		return import_jsx_runtime.jsxs("div", {
			className: "bg-[#080A0E] border border-[#1D2433] rounded px-1.5 py-1",
			children: [
				h("svg", {
					viewBox: "0 0 " + w + " " + ht,
					className: "w-full h-9 block",
					"aria-hidden": "true",
					children: children
				}),
				item.profile10 && Array.isArray(item.profile10.bands) && item.profile10.bands.length > 0 && h("div", {
					className: "flex items-end gap-0.5 h-3.5 mt-0.5 px-0.5",
					title: "10-Band Audio Profile",
					children: item.profile10.bands.slice(0, 10).map(function (bVal, bi) {
						var db = typeof bVal === "number" ? bVal : (bVal && typeof bVal.db === "number" ? bVal.db : -30);
						var pct = Math.max(12, Math.min(100, Math.round(((db + 48) / 48) * 100)));
						return h("span", {
							className: "flex-1 rounded-t bg-[#22A7F0]/60",
							style: { height: pct + "%" }
						}, bi);
					})
				})
			]
		});
	}

	function LibraryPanel(props) {
		var h = import_jsx_runtime.jsx;
		var hs = import_jsx_runtime.jsxs;
		var ctx = props && props.ctx ? props.ctx : (typeof ns.getCtx === "function" ? ns.getCtx() : null);
		var lib = ns.library;

		var _vState = import_react.useState(0);
		var libVersion = _vState[0];
		var setLibVersion = _vState[1];

		var _searchState = import_react.useState("");
		var search = _searchState[0];
		var setSearch = _searchState[1];

		var _kindState = import_react.useState("all");
		var kindFilter = _kindState[0];
		var setKindFilter = _kindState[1];

		var _catState = import_react.useState("all");
		var catFilter = _catState[0];
		var setCatFilter = _catState[1];

		var _tagState = import_react.useState("");
		var tagFilter = _tagState[0];
		var setTagFilter = _tagState[1];

		var _noticeState = import_react.useState(null);
		var notice = _noticeState[0];
		var setNotice = _noticeState[1];

		var _playingState = import_react.useState(null);
		var playingId = _playingState[0];
		var setPlayingId = _playingState[1];

		var _dragOverState = import_react.useState(false);
		var dragOver = _dragOverState[0];
		var setDragOver = _dragOverState[1];

		var _uploadCatState = import_react.useState("inst");
		var uploadCat = _uploadCatState[0];
		var setUploadCat = _uploadCatState[1];

		var _uploadTagsState = import_react.useState("custom");
		var uploadTags = _uploadTagsState[0];
		var setUploadTags = _uploadTagsState[1];

		var _uploadLoopState = import_react.useState(true);
		var uploadLoop = _uploadLoopState[0];
		var setUploadLoop = _uploadLoopState[1];

		var _busyState = import_react.useState(false);
		var busy = _busyState[0];
		var setBusy = _busyState[1];

		// Per-item strip assignment targets
		var _stripTargetsState = import_react.useState({});
		var stripTargets = _stripTargetsState[0];
		var setStripTargets = _stripTargetsState[1];

		// Mic recorder state
		var _recState = import_react.useState(false);
		var isRecording = _recState[0];
		var setIsRecording = _recState[1];

		var _recSecState = import_react.useState(0);
		var recSec = _recSecState[0];
		var setRecSec = _recSecState[1];

		var _recNameState = import_react.useState("Mic Take");
		var recName = _recNameState[0];
		var setRecName = _recNameState[1];

		var _recCatState = import_react.useState("vox");
		var recCat = _recCatState[0];
		var setRecCat = _recCatState[1];

		var _recClipState = import_react.useState(null);
		var recClip = _recClipState[0];
		var setRecClip = _recClipState[1];

		var _recErrState = import_react.useState(null);
		var recErr = _recErrState[0];
		var setRecErr = _recErrState[1];

		// Voice designer panel
		var _voiceOpenState = import_react.useState(false);
		var voiceOpen = _voiceOpenState[0];
		var setVoiceOpen = _voiceOpenState[1];

		var _voiceFormState = import_react.useState({
			name: "Custom Formant Voice",
			category: "vox",
			vowels: "a,e,i,o,u",
			formantShift: 1.0,
			pitchHz: 220,
			vibratoHz: 5.2,
			breathiness: 0.16,
			spoken: false,
			tags: "voice,custom",
			gainDb: 0
		});
		var voiceForm = _voiceFormState[0];
		var setVoiceForm = _voiceFormState[1];

		// Instrument & multisample zone builder panel
		var _instOpenState = import_react.useState(false);
		var instOpen = _instOpenState[0];
		var setInstOpen = _instOpenState[1];

		var _instFormState = import_react.useState({
			name: "Custom Synth Lead",
			category: "inst",
			engine: "custom",
			rootNote: 60,
			waveform: "saw",
			cutoffHz: 3200,
			tags: "instrument,custom",
			gainDb: 0
		});
		var instForm = _instFormState[0];
		var setInstForm = _instFormState[1];

		var _zoneInstIdState = import_react.useState("");
		var zoneInstId = _zoneInstIdState[0];
		var setZoneInstId = _zoneInstIdState[1];

		var _zoneRangeState = import_react.useState({ rootNote: 60, noteLo: 48, noteHi: 72 });
		var zoneRange = _zoneRangeState[0];
		var setZoneRange = _zoneRangeState[1];

		// Expanded trim/loop editor for user items
		var _editingIdState = import_react.useState(null);
		var editingId = _editingIdState[0];
		var setEditingId = _editingIdState[1];

		var uploadRef = import_react.useRef(null);
		var zipInputRef = import_react.useRef(null);
		var zoneFileRef = import_react.useRef(null);

		function showNotice(kind, text) {
			setNotice({ kind: kind, text: text });
			if (ctx && typeof ctx.setStatusNotice === "function") {
				ctx.setStatusNotice(text);
			}
		}

		import_react.useEffect(function () {
			if (!lib) return;
			var unsubChanged = ns.bus && typeof ns.bus.on === "function"
				? ns.bus.on("library_changed", function () { setLibVersion(function (v) { return v + 1; }); })
				: function () {};
			var unsubAud = ns.bus && typeof ns.bus.on === "function"
				? ns.bus.on("library_audition", function (p) {
					setPlayingId(p && p.playing ? p.itemId : null);
				})
				: function () {};
			lib.refresh().catch(function () {});
			return function () {
				unsubChanged();
				unsubAud();
				try { lib.stopAudition(ctx && ctx.engine); } catch {}
			};
		}, []);

		import_react.useEffect(function () {
			if (!isRecording) return undefined;
			var t0 = Date.now();
			setRecSec(0);
			var timer = setInterval(function () {
				setRecSec((Date.now() - t0) / 1000);
			}, 250);
			return function () { clearInterval(timer); };
		}, [isRecording]);

		var allItems = import_react.useMemo(function () {
			if (!lib) return [];
			return lib.list({});
		}, [libVersion]);

		var filteredItems = import_react.useMemo(function () {
			if (!lib) return [];
			return lib.list({
				kind: kindFilter,
				category: catFilter,
				tag: tagFilter,
				q: search
			});
		}, [libVersion, kindFilter, catFilter, tagFilter, search]);

		var allTags = import_react.useMemo(function () {
			var counts = {};
			for (var i = 0; i < allItems.length; i++) {
				var tags = allItems[i].tags || [];
				for (var j = 0; j < tags.length; j++) {
					var tk = String(tags[j]).toLowerCase();
					if (!counts[tk]) counts[tk] = { label: tags[j], count: 0 };
					counts[tk].count += 1;
				}
			}
			return Object.keys(counts)
				.map(function (k) { return counts[k]; })
				.sort(function (a, b) { return b.count - a.count || a.label.localeCompare(b.label); })
				.slice(0, 14);
		}, [allItems]);

		var userInstruments = allItems.filter(function (it) { return !it.isFactory && it.kind === "instrument"; });
		var activeZoneInst = userInstruments.find(function (it) { return it.id === zoneInstId; }) || userInstruments[0] || null;
		var libState = lib && typeof lib.getState === "function" ? lib.getState() : { offline: false, userCount: 0, factoryCount: 0 };

		async function handleUploadFiles(fileList) {
			if (!lib || !fileList || fileList.length === 0) return;
			setBusy(true);
			var okCount = 0;
			var lastErr = null;
			for (var i = 0; i < fileList.length; i++) {
				var file = fileList[i];
				try {
					await lib.uploadAudioFile(file, {
						category: uploadCat,
						tags: uploadTags,
						loop: { enabled: uploadLoop, start: 0, end: 1 }
					});
					okCount += 1;
				} catch (err) {
					lastErr = err && err.message ? err.message : String(err);
				}
			}
			setBusy(false);
			if (okCount > 0 && !lastErr) {
				showNotice("ok", "Uploaded " + okCount + " audio file" + (okCount === 1 ? "" : "s") + (lib.getState().offline ? " (saved to local browser fallback)." : " to library."));
			} else if (lastErr) {
				showNotice("err", "Upload error: " + lastErr);
			}
		}

		async function handleToggleRec() {
			if (!lib) return;
			setRecErr(null);
			if (!isRecording) {
				try {
					await lib.startMicRecording();
					setRecClip(null);
					setIsRecording(true);
				} catch (err) {
					var msg = err && err.message ? err.message : String(err);
					setRecErr(msg);
					showNotice("warn", msg);
				}
			} else {
				try {
					var clip = await lib.stopMicRecording();
					setIsRecording(false);
					setRecClip(clip);
					showNotice("ok", "Captured " + (clip.durationSec || 0).toFixed(2) + "s WAV take. Click Save to Library to keep it.");
				} catch (err) {
					setIsRecording(false);
					var msgStop = err && err.message ? err.message : String(err);
					setRecErr(msgStop);
					showNotice("err", msgStop);
				}
			}
		}

		async function handleSaveRecClip() {
			if (!lib || !recClip) return;
			setBusy(true);
			try {
				await lib.uploadAudioFile(recClip.bytes, {
					name: recName || "Mic Take",
					kind: "sample",
					category: recCat,
					mime: recClip.mime || "audio/wav",
					tags: "mic,recording",
					loop: { enabled: true, start: 0, end: 1 }
				});
				setRecClip(null);
				showNotice("ok", "Saved microphone take \"" + (recName || "Mic Take") + "\" to library.");
			} catch (err) {
				showNotice("err", "Could not save recording: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBusy(false);
			}
		}

		async function handleSaveVoice(e) {
			if (e && e.preventDefault) e.preventDefault();
			if (!lib) return;
			setBusy(true);
			try {
				var created = await lib.createVoice({
					name: voiceForm.name,
					category: voiceForm.category,
					vowels: voiceForm.vowels,
					formantShift: Number(voiceForm.formantShift),
					pitchHz: Number(voiceForm.pitchHz),
					vibratoHz: Number(voiceForm.vibratoHz),
					breathiness: Number(voiceForm.breathiness),
					spoken: Boolean(voiceForm.spoken),
					tags: voiceForm.tags,
					gainDb: Number(voiceForm.gainDb)
				});
				showNotice("ok", "Created custom voice \"" + created.name + "\".");
			} catch (err) {
				showNotice("err", "Voice save failed: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBusy(false);
			}
		}

		async function handlePreviewVoice() {
			if (!lib) return;
			try {
				await lib.audition({
					id: "__voice_preview",
					name: voiceForm.name,
					kind: "voice",
					category: voiceForm.category,
					gainDb: Number(voiceForm.gainDb) || 0,
					procedural: {
						engine: "formant_voice",
						params: {
							vowels: String(voiceForm.vowels || "a,e,i,o,u").split(/[\s,]+/).filter(Boolean),
							formantShift: Number(voiceForm.formantShift) || 1.0,
							pitchHz: Number(voiceForm.pitchHz) || 220,
							vibratoHz: Number(voiceForm.vibratoHz) || 5.2,
							breathiness: Number(voiceForm.breathiness) || 0.16,
							spoken: Boolean(voiceForm.spoken)
						}
					}
				}, ctx && ctx.engine, { durationSec: 2.5 });
			} catch (err) {
				showNotice("warn", "Audio preview unavailable: " + (err && err.message ? err.message : String(err)));
			}
		}

		async function handleSaveInstrument(e) {
			if (e && e.preventDefault) e.preventDefault();
			if (!lib) return;
			setBusy(true);
			try {
				var created = await lib.createInstrument({
					name: instForm.name,
					category: instForm.category,
					engine: instForm.engine,
					rootNote: Number(instForm.rootNote),
					tags: instForm.tags,
					gainDb: Number(instForm.gainDb),
					params: {
						waveform: instForm.waveform,
						cutoffHz: Number(instForm.cutoffHz) || 3200
					}
				});
				setZoneInstId(created.id);
				showNotice("ok", "Created instrument \"" + created.name + "\". You can now attach multisample zones.");
			} catch (err) {
				showNotice("err", "Instrument save failed: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBusy(false);
			}
		}

		async function handleAddZoneFile(e) {
			var file = e.target.files && e.target.files[0];
			e.target.value = "";
			if (!file || !lib || !activeZoneInst) return;
			setBusy(true);
			try {
				await lib.addZone(activeZoneInst.id, file, {
					rootNote: Number(zoneRange.rootNote),
					noteLo: Number(zoneRange.noteLo),
					noteHi: Number(zoneRange.noteHi)
				});
				showNotice("ok", "Added multisample zone (MIDI " + zoneRange.noteLo + "–" + zoneRange.noteHi + ") to \"" + activeZoneInst.name + "\".");
			} catch (err) {
				showNotice("err", "Zone upload failed: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBusy(false);
			}
		}

		async function handleDeleteZone(instId, zoneId) {
			if (!lib) return;
			try {
				await lib.deleteZone(instId, zoneId);
				showNotice("ok", "Removed zone " + zoneId + ".");
			} catch (err) {
				showNotice("err", "Could not remove zone: " + (err && err.message ? err.message : String(err)));
			}
		}

		async function handleAuditionItem(item) {
			if (!lib) return;
			if (playingId === item.id) {
				lib.stopAudition(ctx && ctx.engine);
				return;
			}
			try {
				await lib.audition(item, ctx && ctx.engine);
			} catch (err) {
				showNotice("warn", "Preview failed: " + (err && err.message ? err.message : String(err)));
			}
		}

		async function handleAssign(item) {
			if (!lib) return;
			var targetCh = stripTargets[item.id] !== undefined
				? Number(stripTargets[item.id])
				: (ctx && typeof ctx.selectedCh === "number" ? ctx.selectedCh : 0);
			try {
				await lib.assignToStrip(targetCh, item, ctx);
				showNotice("ok", "Assigned \"" + item.name + "\" to CH " + String(targetCh + 1).padStart(2, "0") + ".");
			} catch (err) {
				showNotice("err", "Assign failed: " + (err && err.message ? err.message : String(err)));
			}
		}

		async function handleDeleteItem(item) {
			if (!lib || item.isFactory) return;
			try {
				if (playingId === item.id) lib.stopAudition(ctx && ctx.engine);
				await lib.deleteItem(item.id);
				showNotice("ok", "Deleted \"" + item.name + "\".");
			} catch (err) {
				showNotice("err", "Delete failed: " + (err && err.message ? err.message : String(err)));
			}
		}

		async function handleUpdateLoopGain(item, patch) {
			if (!lib || item.isFactory) return;
			try {
				await lib.updateItem(item.id, patch);
			} catch (err) {
				showNotice("err", "Update failed: " + (err && err.message ? err.message : String(err)));
			}
		}

		function handleLoadBand24() {
			if (!lib) return;
			var assigned = lib.loadLiveBand24(ctx);
			showNotice("ok", "Loaded 24-Ch Live Band Multitrack across CH 01–" + String(assigned.length).padStart(2, "0") + ".");
		}

		async function handleExportZip() {
			if (!lib) return;
			setBusy(true);
			try {
				var res = await lib.exportZip();
				showNotice("ok", "Exported library pack (" + formatBytes(res.bytes) + ").");
			} catch (err) {
				showNotice("err", "ZIP export failed: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBusy(false);
			}
		}

		async function handleImportZip(e) {
			var file = e.target.files && e.target.files[0];
			e.target.value = "";
			if (!file || !lib) return;
			setBusy(true);
			try {
				var res = await lib.importZip(file);
				showNotice("ok", "Imported " + (res && res.imported != null ? res.imported : 0) + " library item(s) from ZIP.");
			} catch (err) {
				showNotice("err", "ZIP import failed: " + (err && err.message ? err.message : String(err)));
			} finally {
				setBusy(false);
			}
		}

		var defaultSelectedCh = ctx && typeof ctx.selectedCh === "number" ? ctx.selectedCh : 0;

		return hs("div", {
			className: "sf-lib-root space-y-3",
			children: [
				// Top toolbar
				hs("section", {
					className: "sf-lib-card flex flex-wrap items-center justify-between gap-3",
					children: [
						hs("div", {
							className: "flex items-center gap-2.5 min-w-0",
							children: [
								h("div", {
									className: "w-8 h-8 rounded bg-[#142333] border border-[#244363] flex items-center justify-center text-[#22A7F0] shrink-0",
									children: renderSfIcon("library", "w-4 h-4")
								}),
								hs("div", {
									children: [
										hs("div", {
											className: "flex items-center gap-2",
											children: [
												h("h2", { className: "text-sm font-semibold text-[#E8EDF5]", children: "Sound & Instrument Library" }),
												h("span", {
													className: "sf-lib-badge " + (libState.offline ? "sf-lib-b-offline" : "sf-lib-b-user"),
													children: libState.offline ? "Offline Fallback" : "Persistent Disk"
												})
											]
										}),
										hs("p", {
											className: "text-[11px] font-mono text-[#8E9BB0] tabular-nums",
											children: [
												libState.factoryCount,
												" factory · ",
												libState.userCount,
												" user items · Assign directly to CH 01–24 strips"
											]
										})
									]
								})
							]
						}),
						hs("div", {
							className: "flex flex-wrap items-center gap-1.5",
							children: [
								hs("button", {
									type: "button",
									"data-testid": "library-load-band-24",
									onClick: handleLoadBand24,
									className: "sf-lib-btn sf-lib-btn-ok",
									children: [renderSfIcon("sparkles", "w-3.5 h-3.5"), h("span", { children: "Load 24-Ch Live Band" })]
								}),
								hs("button", {
									type: "button",
									"data-testid": "library-create-voice",
									onClick: function () { setVoiceOpen(function (v) { return !v; }); },
									className: "sf-lib-btn " + (voiceOpen ? "sf-lib-btn-primary" : ""),
									children: [renderSfIcon("mic", "w-3.5 h-3.5"), h("span", { children: "Voice Designer" })]
								}),
								hs("button", {
									type: "button",
									"data-testid": "library-create-instrument",
									onClick: function () { setInstOpen(function (v) { return !v; }); },
									className: "sf-lib-btn " + (instOpen ? "sf-lib-btn-primary" : ""),
									children: [renderSfIcon("speaker", "w-3.5 h-3.5"), h("span", { children: "Instrument Builder" })]
								}),
								hs("button", {
									type: "button",
									"data-testid": "library-export-zip",
									onClick: handleExportZip,
									disabled: busy,
									className: "sf-lib-btn",
									children: [renderLucide("Download", "w-3.5 h-3.5"), h("span", { children: "Export ZIP" })]
								}),
								hs("button", {
									type: "button",
									onClick: function () { if (zipInputRef.current) zipInputRef.current.click(); },
									disabled: busy,
									className: "sf-lib-btn",
									children: [renderLucide("Upload", "w-3.5 h-3.5"), h("span", { children: "Import ZIP" })]
								}),
								h("input", {
									ref: zipInputRef,
									type: "file",
									accept: ".zip,application/zip",
									"data-testid": "library-import-zip",
									className: "hidden",
									onChange: handleImportZip
								}),
								h("button", {
									type: "button",
									onClick: function () { if (lib) lib.refresh(); },
									title: "Refresh library from disk",
									className: "sf-lib-btn",
									children: renderLucide("RefreshCw", "w-3.5 h-3.5")
								})
							]
						})
					]
				}),

				notice && h("div", {
					className: "rounded border px-3 py-1.5 text-xs font-mono " + (
						notice.kind === "err"
							? "bg-[#2B1214] border-[#E53935] text-[#FECACA]"
							: notice.kind === "warn"
								? "bg-[#291F0C] border-[#F59E0B] text-[#FDE68A]"
								: "bg-[#10261F] border-[#10B981] text-[#A7F3D0]"
					),
					children: notice.text
				}),

				// Upload & Mic Recorder row
				hs("div", {
					className: "grid grid-cols-1 lg:grid-cols-12 gap-3",
					children: [
						hs("section", {
							className: "lg:col-span-7 sf-lib-card space-y-2.5",
							children: [
								hs("div", {
									className: "flex flex-wrap items-center justify-between gap-2",
									children: [
										h("h3", { className: "text-xs font-semibold text-[#E8EDF5] uppercase tracking-wider", children: "Upload Audio Samples" }),
										hs("div", {
											className: "flex flex-wrap items-center gap-2 text-[11px] font-mono",
											children: [
												h("select", {
													"aria-label": "Upload Category",
													value: uploadCat,
													onChange: function (e) { setUploadCat(e.target.value); },
													className: "sf-lib-select",
													children: USER_CATEGORIES.map(function (c) { return h("option", { value: c, children: c }, c); })
												}),
												h("input", {
													type: "text",
													"aria-label": "Upload Tags",
													value: uploadTags,
													onChange: function (e) { setUploadTags(e.target.value); },
													placeholder: "tags,comma,sep",
													className: "sf-lib-input w-32"
												}),
												hs("label", {
													className: "flex items-center gap-1 text-[#B8C4D8] cursor-pointer",
													children: [
														h("input", {
															type: "checkbox",
															checked: uploadLoop,
															onChange: function (e) { setUploadLoop(e.target.checked); }
														}),
														h("span", { children: "Loop" })
													]
												})
											]
										})
									]
								}),
								hs("div", {
									className: "sf-lib-drop flex flex-wrap items-center justify-between gap-3 " + (dragOver ? "is-over" : ""),
									onDragOver: function (e) { e.preventDefault(); setDragOver(true); },
									onDragLeave: function () { setDragOver(false); },
									onDrop: function (e) {
										e.preventDefault();
										setDragOver(false);
										handleUploadFiles(e.dataTransfer && e.dataTransfer.files);
									},
									children: [
										hs("div", {
											className: "space-y-0.5",
											children: [
												h("div", { className: "text-xs font-medium text-[#E8EDF5]", children: "Drag & drop WAV, MP3, OGG, FLAC, or M4A stems here" }),
												h("div", { className: "text-[11px] font-mono text-[#8E9BB0]", children: "Auto-decodes duration, sample rate, 128-bin waveform & 10-band EQ profile" })
											]
										}),
										hs("button", {
											type: "button",
											disabled: busy,
											onClick: function () { if (uploadRef.current) uploadRef.current.click(); },
											className: "sf-lib-btn sf-lib-btn-primary",
											children: [renderLucide("Upload", "w-3.5 h-3.5"), h("span", { children: busy ? "Working…" : "Choose Audio Files" })]
										}),
										h("input", {
											ref: uploadRef,
											type: "file",
											multiple: true,
											accept: "audio/*",
											"data-testid": "library-upload-input",
											className: "hidden",
											onChange: function (e) {
												handleUploadFiles(e.target.files);
												e.target.value = "";
											}
										})
									]
								})
							]
						}),

						hs("section", {
							className: "lg:col-span-5 sf-lib-card space-y-2.5",
							children: [
								hs("div", {
									className: "flex items-center justify-between gap-2",
									children: [
										h("h3", { className: "text-xs font-semibold text-[#E8EDF5] uppercase tracking-wider", children: "Mic / Input Recorder" }),
										h("span", {
											className: "text-[11px] font-mono tabular-nums " + (isRecording ? "text-[#FCA5A5] font-semibold" : "text-[#8E9BB0]"),
											children: isRecording ? ("REC " + formatElapsed(recSec)) : (recClip ? ((recClip.durationSec || 0).toFixed(2) + "s WAV ready") : "PCM16 WAV")
										})
									]
								}),
								hs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										h("input", {
											type: "text",
											"aria-label": "Recording Name",
											value: recName,
											onChange: function (e) { setRecName(e.target.value); },
											placeholder: "Sample name",
											className: "sf-lib-input flex-1 min-w-[110px]"
										}),
										h("select", {
											"aria-label": "Recording Category",
											value: recCat,
											onChange: function (e) { setRecCat(e.target.value); },
											className: "sf-lib-select",
											children: USER_CATEGORIES.map(function (c) { return h("option", { value: c, children: c }, c); })
										})
									]
								}),
								hs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										hs("button", {
											type: "button",
											onClick: handleToggleRec,
											className: "sf-lib-btn " + (isRecording ? "sf-lib-btn-danger" : "sf-lib-btn-warn"),
											children: [renderSfIcon(isRecording ? "stop" : "record", "w-3.5 h-3.5"), h("span", { children: isRecording ? "Stop Take" : "Record Mic" })]
										}),
										recClip && hs("button", {
											type: "button",
											disabled: busy,
											onClick: handleSaveRecClip,
											className: "sf-lib-btn sf-lib-btn-ok",
											children: [h("span", { children: "Save WAV to Library" })]
										})
									]
								}),
								recErr && h("div", { className: "text-[11px] font-mono text-[#FCD34D]", children: recErr })
							]
						})
					]
				}),

				// Custom Voice Designer panel
				voiceOpen && hs("form", {
					onSubmit: handleSaveVoice,
					className: "sf-lib-card space-y-2.5 border-[#2A4C6E]",
					children: [
						hs("div", {
							className: "flex items-center justify-between",
							children: [
								h("h3", { className: "text-xs font-semibold text-[#7DD3FC] uppercase tracking-wider", children: "Custom Formant Voice Designer" }),
								h("button", { type: "button", onClick: function () { setVoiceOpen(false); }, className: "text-[11px] font-mono text-[#8E9BB0] hover:text-white", children: "Close" })
							]
						}),
						hs("div", {
							className: "grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono",
							children: [
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Voice Name" }), h("input", { type: "text", required: true, value: voiceForm.name, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { name: e.target.value })); }, className: "sf-lib-input w-full" })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Vowels (a,e,i,o,u)" }), h("input", { type: "text", value: voiceForm.vowels, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { vowels: e.target.value })); }, className: "sf-lib-input w-full" })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Tags" }), h("input", { type: "text", value: voiceForm.tags, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { tags: e.target.value })); }, className: "sf-lib-input w-full" })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Category" }), h("select", { value: voiceForm.category, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { category: e.target.value })); }, className: "sf-lib-select w-full", children: USER_CATEGORIES.map(function (c) { return h("option", { value: c, children: c }, c); }) })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Pitch: " + voiceForm.pitchHz + " Hz" }), h("input", { type: "range", min: 65, max: 880, step: 1, value: voiceForm.pitchHz, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { pitchHz: Number(e.target.value) })); }, className: "sf-lib-range w-full" })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Formant Shift: " + Number(voiceForm.formantShift).toFixed(2) + "x" }), h("input", { type: "range", min: 0.65, max: 1.6, step: 0.01, value: voiceForm.formantShift, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { formantShift: Number(e.target.value) })); }, className: "sf-lib-range w-full" })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Vibrato: " + Number(voiceForm.vibratoHz).toFixed(1) + " Hz" }), h("input", { type: "range", min: 0, max: 9, step: 0.1, value: voiceForm.vibratoHz, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { vibratoHz: Number(e.target.value) })); }, className: "sf-lib-range w-full" })] }),
								hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Breathiness: " + Number(voiceForm.breathiness).toFixed(2) }), h("input", { type: "range", min: 0, max: 0.6, step: 0.01, value: voiceForm.breathiness, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { breathiness: Number(e.target.value) })); }, className: "sf-lib-range w-full" })] })
							]
						}),
						hs("div", {
							className: "flex flex-wrap items-center justify-between gap-2 pt-1",
							children: [
								hs("label", { className: "flex items-center gap-1.5 text-xs font-mono text-[#B8C4D8]", children: [h("input", { type: "checkbox", checked: voiceForm.spoken, onChange: function (e) { setVoiceForm(Object.assign({}, voiceForm, { spoken: e.target.checked })); } }), h("span", { children: "Spoken cadence" })] }),
								hs("div", {
									className: "flex items-center gap-2",
									children: [
										hs("button", { type: "button", onClick: handlePreviewVoice, className: "sf-lib-btn", children: [renderSfIcon("play", "w-3 h-3"), h("span", { children: "Preview Voice" })] }),
										h("button", { type: "submit", "data-testid": "library-voice-save", disabled: busy, className: "sf-lib-btn sf-lib-btn-primary", children: "Save Voice" })
									]
								})
							]
						})
					]
				}),

				// Custom Instrument & Multisample Zone Builder panel
				instOpen && hs("section", {
					className: "sf-lib-card space-y-3 border-[#2A5E4A]",
					children: [
						hs("div", {
							className: "flex items-center justify-between",
							children: [
								h("h3", { className: "text-xs font-semibold text-[#6EE7B7] uppercase tracking-wider", children: "Custom Instrument & Multisample Zone Builder" }),
								h("button", { type: "button", onClick: function () { setInstOpen(false); }, className: "text-[11px] font-mono text-[#8E9BB0] hover:text-white", children: "Close" })
							]
						}),
						hs("div", {
							className: "grid grid-cols-1 lg:grid-cols-2 gap-3",
							children: [
								hs("form", {
									onSubmit: handleSaveInstrument,
									className: "sf-lib-inset space-y-2",
									children: [
										h("div", { className: "text-[11px] font-semibold text-[#E8EDF5]", children: "1. Create Synth / Multisample Instrument" }),
										hs("div", {
											className: "grid grid-cols-2 gap-2 text-[11px] font-mono",
											children: [
												hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Name" }), h("input", { type: "text", required: true, value: instForm.name, onChange: function (e) { setInstForm(Object.assign({}, instForm, { name: e.target.value })); }, className: "sf-lib-input w-full" })] }),
												hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Engine" }), h("select", { value: instForm.engine, onChange: function (e) { setInstForm(Object.assign({}, instForm, { engine: e.target.value })); }, className: "sf-lib-select w-full", children: INST_ENGINES.map(function (pair) { return h("option", { value: pair[0], children: pair[1] }, pair[0]); }) })] }),
												hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Category" }), h("select", { value: instForm.category, onChange: function (e) { setInstForm(Object.assign({}, instForm, { category: e.target.value })); }, className: "sf-lib-select w-full", children: USER_CATEGORIES.map(function (c) { return h("option", { value: c, children: c }, c); }) })] }),
												hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Root MIDI (0–127)" }), h("input", { type: "number", min: 0, max: 127, value: instForm.rootNote, onChange: function (e) { setInstForm(Object.assign({}, instForm, { rootNote: Number(e.target.value) })); }, className: "sf-lib-input w-full" })] }),
												hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Waveform" }), h("select", { value: instForm.waveform, onChange: function (e) { setInstForm(Object.assign({}, instForm, { waveform: e.target.value })); }, className: "sf-lib-select w-full", children: ["saw", "sine", "triangle", "square"].map(function (wf) { return h("option", { value: wf, children: wf }, wf); }) })] }),
												hs("label", { className: "space-y-1", children: [h("span", { className: "text-[#8E9BB0] block", children: "Cutoff Hz" }), h("input", { type: "number", min: 100, max: 18000, value: instForm.cutoffHz, onChange: function (e) { setInstForm(Object.assign({}, instForm, { cutoffHz: Number(e.target.value) })); }, className: "sf-lib-input w-full" })] })
											]
										}),
										hs("div", {
											className: "flex items-center justify-between gap-2 pt-1",
											children: [
												h("input", { type: "text", value: instForm.tags, onChange: function (e) { setInstForm(Object.assign({}, instForm, { tags: e.target.value })); }, placeholder: "tags", className: "sf-lib-input flex-1" }),
												h("button", { type: "submit", "data-testid": "library-instrument-save", disabled: busy, className: "sf-lib-btn sf-lib-btn-ok", children: "Save Instrument" })
											]
										})
									]
								}),
								hs("div", {
									className: "sf-lib-inset space-y-2",
									children: [
										h("div", { className: "text-[11px] font-semibold text-[#E8EDF5]", children: "2. Attach Multisample Audio Zones" }),
										userInstruments.length === 0
											? h("p", { className: "text-[11px] font-mono text-[#8E9BB0]", children: "Save a custom instrument on the left to attach MIDI key-range WAV/audio zones." })
											: hs("div", {
												className: "space-y-2 text-[11px] font-mono",
												children: [
													h("select", {
														"aria-label": "Select Instrument for Zones",
														value: activeZoneInst ? activeZoneInst.id : "",
														onChange: function (e) { setZoneInstId(e.target.value); },
														className: "sf-lib-select w-full",
														children: userInstruments.map(function (it) {
															return h("option", { value: it.id, children: it.name + " (" + (it.zones ? it.zones.length : 0) + " zones)" }, it.id);
														})
													}),
													hs("div", {
														className: "grid grid-cols-3 gap-2",
														children: [
															hs("label", { className: "space-y-0.5", children: [h("span", { className: "text-[#8E9BB0] block", children: "Root" }), h("input", { type: "number", min: 0, max: 127, value: zoneRange.rootNote, onChange: function (e) { setZoneRange(Object.assign({}, zoneRange, { rootNote: Number(e.target.value) })); }, className: "sf-lib-input w-full" })] }),
															hs("label", { className: "space-y-0.5", children: [h("span", { className: "text-[#8E9BB0] block", children: "Low MIDI" }), h("input", { type: "number", min: 0, max: 127, value: zoneRange.noteLo, onChange: function (e) { setZoneRange(Object.assign({}, zoneRange, { noteLo: Number(e.target.value) })); }, className: "sf-lib-input w-full" })] }),
															hs("label", { className: "space-y-0.5", children: [h("span", { className: "text-[#8E9BB0] block", children: "High MIDI" }), h("input", { type: "number", min: 0, max: 127, value: zoneRange.noteHi, onChange: function (e) { setZoneRange(Object.assign({}, zoneRange, { noteHi: Number(e.target.value) })); }, className: "sf-lib-input w-full" })] })
														]
													}),
													hs("div", {
														className: "flex items-center gap-2",
														children: [
															hs("button", {
																type: "button",
																disabled: busy,
																onClick: function () { if (zoneFileRef.current) zoneFileRef.current.click(); },
																className: "sf-lib-btn sf-lib-btn-primary",
																children: [renderLucide("Upload", "w-3.5 h-3.5"), h("span", { children: "Add Zone Audio" })]
															}),
															h("input", {
																ref: zoneFileRef,
																type: "file",
																accept: "audio/*",
																"data-testid": "library-zone-upload",
																className: "hidden",
																onChange: handleAddZoneFile
															})
														]
													}),
													activeZoneInst && Array.isArray(activeZoneInst.zones) && activeZoneInst.zones.length > 0 && h("div", {
														className: "max-h-28 overflow-y-auto space-y-1 pt-1",
														children: activeZoneInst.zones.map(function (z) {
															return hs("div", {
																className: "flex items-center justify-between bg-[#13171F] border border-[#222938] rounded px-2 py-1",
																children: [
																	h("span", { className: "text-[#B8C4D8]", children: "MIDI " + z.noteLo + "–" + z.noteHi + " (root " + z.rootNote + ") · " + formatBytes(z.bytes) }),
																	h("button", {
																		type: "button",
																		onClick: function () { handleDeleteZone(activeZoneInst.id, z.id); },
																		className: "text-[#FCA5A5] hover:text-white",
																		children: "Remove"
																	})
																]
															}, z.id);
														})
													})
												]
											})
									]
								})
							]
						})
					]
				}),

				// Search & filter bar
				hs("section", {
					className: "sf-lib-card space-y-2",
					children: [
						hs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								h("input", {
									type: "search",
									"data-testid": "library-search",
									value: search,
									onChange: function (e) { setSearch(e.target.value); },
									placeholder: "Search sounds, engines, tags, instruments…",
									className: "sf-lib-input flex-1 min-w-[200px]"
								}),
								h("select", {
									"data-testid": "library-kind-filter",
									"aria-label": "Filter by Kind",
									value: kindFilter,
									onChange: function (e) { setKindFilter(e.target.value); },
									className: "sf-lib-select",
									children: KIND_OPTIONS.map(function (opt) { return h("option", { value: opt[0], children: opt[1] }, opt[0]); })
								}),
								h("select", {
									"aria-label": "Filter by Category",
									value: catFilter,
									onChange: function (e) { setCatFilter(e.target.value); },
									className: "sf-lib-select",
									children: CATEGORY_OPTIONS.map(function (opt) { return h("option", { value: opt[0], children: opt[1] }, opt[0]); })
								}),
								hs("span", {
									className: "text-[11px] font-mono text-[#8E9BB0] tabular-nums ml-auto",
									children: [filteredItems.length, " / ", allItems.length, " shown"]
								})
							]
						}),
						allTags.length > 0 && hs("div", {
							className: "flex flex-wrap items-center gap-1.5",
							children: [
								h("button", {
									type: "button",
									onClick: function () { setTagFilter(""); },
									className: "sf-lib-chip " + (!tagFilter ? "is-active" : ""),
									children: "All Tags"
								}),
								allTags.map(function (tg) {
									var active = tagFilter.toLowerCase() === String(tg.label).toLowerCase();
									return h("button", {
										type: "button",
										onClick: function () { setTagFilter(active ? "" : tg.label); },
										className: "sf-lib-chip " + (active ? "is-active" : ""),
										children: "#" + tg.label + " (" + tg.count + ")"
									}, tg.label);
								})
							]
						})
					]
				}),

				// Catalog grid
				filteredItems.length === 0
					? h("div", {
						className: "sf-lib-card text-center py-8 text-xs font-mono text-[#8E9BB0]",
						children: "No library items match the current search and filter criteria."
					})
					: h("div", {
						className: "sf-lib-grid",
						children: filteredItems.map(function (item) {
							var isPlaying = playingId === item.id;
							var isEditing = editingId === item.id;
							var targetCh = stripTargets[item.id] !== undefined ? Number(stripTargets[item.id]) : defaultSelectedCh;
							var loopCfg = item.loop || { enabled: false, start: 0, end: 1 };
							return hs("article", {
								"data-testid": "library-item-" + item.id,
								className: "sf-lib-item " + (isPlaying ? "is-playing" : ""),
								children: [
									hs("div", {
										className: "space-y-1.5",
										children: [
											hs("div", {
												className: "flex items-start justify-between gap-2",
												children: [
													hs("div", {
														className: "min-w-0",
														children: [
															h("div", { className: "text-xs font-semibold text-[#E8EDF5] truncate", title: item.name, children: item.name }),
															h("div", { className: "text-[10px] font-mono text-[#6E7C94] truncate", children: item.id })
														]
													}),
													h("span", {
														className: "sf-lib-badge shrink-0 " + (item.isFactory ? "sf-lib-b-factory" : (item.offlineOnly ? "sf-lib-b-offline" : "sf-lib-b-user")),
														children: item.isFactory ? "Factory" : (item.offlineOnly ? "Local" : "User")
													})
												]
											}),
											hs("div", {
												className: "flex flex-wrap items-center gap-1",
												children: [
													h("span", { className: "sf-lib-badge sf-lib-b-kind", children: item.kind }),
													h("span", { className: "sf-lib-badge sf-lib-b-kind", children: item.category }),
													item.zones && item.zones.length > 0 && h("span", { className: "sf-lib-badge sf-lib-b-user", children: item.zones.length + " zones" })
												]
											}),
											h(WaveformPreview, { item: item }),
											hs("div", {
												className: "text-[10.5px] font-mono text-[#8E9BB0] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums",
												children: [
													item.durationSec != null && h("span", { children: Number(item.durationSec).toFixed(2) + "s" }),
													item.sampleRate != null && h("span", { children: Math.round(item.sampleRate / 1000) + "kHz" }),
													item.channels != null && h("span", { children: item.channels === 2 ? "Stereo" : "Mono" }),
													item.bytes > 0 && h("span", { children: formatBytes(item.bytes) }),
													item.gainDb ? h("span", { children: (item.gainDb > 0 ? "+" : "") + item.gainDb + "dB" }) : null
												]
											}),
											item.description && h("p", { className: "text-[10.5px] text-[#7D8BA3] line-clamp-2", children: item.description }),
											!item.isFactory && isEditing && hs("div", {
												className: "bg-[#090B0F] border border-[#222938] rounded p-2 space-y-1.5 text-[10.5px] font-mono",
												children: [
													hs("label", {
														className: "flex items-center justify-between text-[#B8C4D8]",
														children: [
															h("span", { children: "Loop Playback" }),
															h("input", {
																type: "checkbox",
																checked: Boolean(loopCfg.enabled),
																onChange: function (e) {
																	handleUpdateLoopGain(item, { loop: Object.assign({}, loopCfg, { enabled: e.target.checked }) });
																}
															})
														]
													}),
													hs("label", {
														className: "block space-y-0.5",
														children: [
															h("span", { className: "text-[#8E9BB0]", children: "Trim Start: " + Math.round((Number(loopCfg.start) || 0) * 100) + "%" }),
															h("input", {
																type: "range", min: 0, max: 0.95, step: 0.01,
																value: Number(loopCfg.start) || 0,
																onChange: function (e) {
																	var sVal = Number(e.target.value);
																	var eVal = Math.max(sVal + 0.05, Number(loopCfg.end) || 1);
																	handleUpdateLoopGain(item, { loop: { enabled: loopCfg.enabled, start: sVal, end: Math.min(1, eVal) } });
																},
																className: "sf-lib-range w-full"
															})
														]
													}),
													hs("label", {
														className: "block space-y-0.5",
														children: [
															h("span", { className: "text-[#8E9BB0]", children: "Trim End: " + Math.round((loopCfg.end > 0 ? Number(loopCfg.end) : 1) * 100) + "%" }),
															h("input", {
																type: "range", min: 0.05, max: 1, step: 0.01,
																value: loopCfg.end > 0 ? Number(loopCfg.end) : 1,
																onChange: function (e) {
																	var eVal = Number(e.target.value);
																	var sVal = Math.min(eVal - 0.05, Number(loopCfg.start) || 0);
																	handleUpdateLoopGain(item, { loop: { enabled: loopCfg.enabled, start: Math.max(0, sVal), end: eVal } });
																},
																className: "sf-lib-range w-full"
															})
														]
													}),
													hs("label", {
														className: "block space-y-0.5",
														children: [
															h("span", { className: "text-[#8E9BB0]", children: "Gain: " + (Number(item.gainDb) || 0) + " dB" }),
															h("input", {
																type: "range", min: -24, max: 12, step: 0.5,
																value: Number(item.gainDb) || 0,
																onChange: function (e) {
																	handleUpdateLoopGain(item, { gainDb: Number(e.target.value) });
																},
																className: "sf-lib-range w-full"
															})
														]
													})
												]
											})
										]
									}),
									hs("div", {
										className: "space-y-1.5 pt-1 border-t border-[#1C2332]",
										children: [
											hs("div", {
												className: "flex items-center gap-1.5",
												children: [
													hs("button", {
														type: "button",
														onClick: function () { handleAuditionItem(item); },
														className: "sf-lib-btn " + (isPlaying ? "sf-lib-btn-ok" : ""),
														children: [renderSfIcon(isPlaying ? "stop" : "play", "w-3 h-3"), h("span", { children: isPlaying ? "Stop" : "Play" })]
													}),
													!item.isFactory && h("button", {
														type: "button",
														onClick: function () { setEditingId(isEditing ? null : item.id); },
														className: "sf-lib-btn text-[10.5px]",
														children: isEditing ? "Done" : "Trim"
													}),
													!item.isFactory && item.kind === "instrument" && h("button", {
														type: "button",
														onClick: function () { setZoneInstId(item.id); setInstOpen(true); },
														className: "sf-lib-btn text-[10.5px]",
														children: "Zones"
													}),
													!item.isFactory && h("button", {
														type: "button",
														onClick: function () { handleDeleteItem(item); },
														className: "sf-lib-btn sf-lib-btn-danger ml-auto text-[10.5px]",
														children: "Delete"
													})
												]
											}),
											hs("div", {
												className: "flex items-center gap-1.5",
												children: [
													h("select", {
														"aria-label": "Target strip for " + item.name,
														"data-testid": "library-strip-select-" + item.id,
														value: targetCh,
														onChange: function (e) {
															var val = Number(e.target.value);
															setStripTargets(function (prev) {
																var next = Object.assign({}, prev);
																next[item.id] = val;
																return next;
															});
														},
														className: "sf-lib-select text-[10.5px] font-mono flex-1 min-w-0",
														children: Array.from({ length: 24 }, function (_, ci) {
															return h("option", { value: ci, children: "CH " + String(ci + 1).padStart(2, "0") }, ci);
														})
													}),
													h("button", {
														type: "button",
														"data-testid": "library-assign-strip-" + item.id,
														onClick: function () { handleAssign(item); },
														className: "sf-lib-btn sf-lib-btn-primary text-[10.5px]",
														children: "Assign"
													})
												]
											})
										]
									})
								]
							}, item.id);
						})
					})
			]
		});
	}

	if (typeof ns.registerTab === "function") {
		ns.registerTab({
			id: "library",
			label: "Sound Library",
			order: 35,
			icon: "library",
			testId: "tab-library",
			Component: LibraryPanel
		});
	}
})(SF);
