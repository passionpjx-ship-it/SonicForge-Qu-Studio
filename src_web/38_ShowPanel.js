// src_web/38_ShowPanel.js — SonicForge Qu Studio v2.2 Practice Show Templates & Run of Show UI
// Registers tab `show` (order 45, testId `show-tab`). Flat-concatenated (NO import/export).
var SF = globalThis.SF = globalThis.SF || {};

(function initShowPanel(ns) {
	var CSS_TEXT = [
		".sf-show-root{display:flex;flex-direction:column;gap:12px;color:#E8EDF5}",
		".sf-show-card{background:#13171F;border:1px solid #242C3D;border-radius:10px;padding:14px}",
		".sf-show-inset{background:#090B0F;border:1px solid #222938;border-radius:8px;padding:10px}",
		".sf-show-select{background:#090B0F;border:1px solid #2A3447;border-radius:6px;color:#E8EDF5;padding:6px 10px;font-size:12px;outline:none;min-width:220px}",
		".sf-show-select:focus{border-color:#22A7F0}",
		".sf-show-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:6px;border:1px solid #2A3447;background:#1A2231;color:#E8EDF5;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s,opacity .15s}",
		".sf-show-btn:hover:not(:disabled){border-color:#22A7F0;background:#212C40}",
		".sf-show-btn:disabled{opacity:.45;cursor:not-allowed}",
		".sf-show-btn-go{background:#0F3428;border-color:#10B981;color:#A7F3D0;font-size:13px;padding:7px 16px}",
		".sf-show-btn-go:hover:not(:disabled){background:#144636;border-color:#34D399}",
		".sf-show-btn-primary{background:#153048;border-color:#22A7F0;color:#BAE6FD}",
		".sf-show-btn-warn{background:#2F230D;border-color:#F59E0B;color:#FDE68A}",
		".sf-show-btn-active{background:#153048;border-color:#22A7F0;color:#E0F2FE}",
		".sf-show-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.03em;border:1px solid #2A3447;background:#0F141D;color:#94A3B8;white-space:nowrap}",
		".sf-show-pill-ok{background:rgba(16,185,129,.14);border-color:rgba(16,185,129,.4);color:#6EE7B7}",
		".sf-show-pill-blue{background:rgba(34,167,240,.14);border-color:rgba(34,167,240,.4);color:#7DD3FC}",
		".sf-show-pill-amber{background:rgba(245,158,11,.14);border-color:rgba(245,158,11,.4);color:#FCD34D}",
		".sf-show-pill-red{background:rgba(229,57,53,.16);border-color:rgba(229,57,53,.45);color:#FCA5A5}",
		".sf-show-pill-purple{background:rgba(139,92,246,.16);border-color:rgba(139,92,246,.45);color:#DDD6FE}",
		".sf-show-track{height:8px;border-radius:999px;background:#1B2230;overflow:hidden}",
		".sf-show-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#22A7F0,#10B981);transition:width .2s ease}",
		".sf-show-grid{display:grid;grid-template-columns:360px minmax(0,1fr);gap:12px}",
		"@media (max-width:980px){.sf-show-grid{grid-template-columns:1fr}}",
		".sf-show-cue-list{display:flex;flex-direction:column;gap:6px;max-height:520px;overflow-y:auto;padding-right:2px}",
		".sf-show-cue-row{width:100%;text-align:left;background:#0C1017;border:1px solid #222938;border-radius:8px;padding:9px 11px;cursor:pointer;transition:border-color .15s,background .15s;color:#E8EDF5}",
		".sf-show-cue-row:hover{border-color:#3B82F6;background:#121926}",
		".sf-show-cue-row.is-active{border-color:#10B981;background:#0F211C;box-shadow:inset 3px 0 0 #10B981}",
		".sf-show-cue-row.is-done{border-color:#264059;background:#0F1722}",
		".sf-show-check-row{display:flex;align-items:flex-start;gap:8px;padding:6px 8px;border-radius:6px;background:#0D121A;border:1px solid #1E2534;cursor:pointer;font-size:12px;transition:border-color .15s}",
		".sf-show-check-row:hover{border-color:#22A7F0}",
		".sf-show-check-row.is-checked{background:#0D1F19;border-color:#1E4E3D;color:#A7F3D0}",
		".sf-show-table{width:100%;border-collapse:collapse;font-size:11.5px}",
		".sf-show-table th,.sf-show-table td{padding:6px 8px;border-bottom:1px solid #1E2534;text-align:left;vertical-align:top}",
		".sf-show-table th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#8E9BB0;background:#0D1118}",
		".sf-show-scroll{max-height:300px;overflow:auto}",
		".sf-show-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-show-kpi{background:#090B0F;border:1px solid #222938;border-radius:8px;padding:10px 12px;text-align:center}",
		".sf-show-rig-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}",
		".sf-show-sc-bar{background:linear-gradient(90deg,rgba(245,158,11,.08),rgba(15,23,34,.95));border:1px solid rgba(245,158,11,.35);border-radius:10px;padding:12px}",
		".sf-show-sc-bar.is-expired{background:linear-gradient(90deg,rgba(229,57,53,.14),rgba(15,23,34,.95));border-color:rgba(229,57,53,.55)}",
		".sf-show-sc-bar.is-done{background:linear-gradient(90deg,rgba(16,185,129,.12),rgba(15,23,34,.95));border-color:rgba(16,185,129,.45)}",
		".sf-show-mic-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid #2A3447;background:#0D121A;color:#CBD5E1;cursor:pointer;transition:border-color .15s,background .15s}",
		".sf-show-mic-pill:hover{border-color:#22A7F0}",
		".sf-show-mic-pill.is-testing{border-color:#F59E0B;background:rgba(245,158,11,.22);color:#FEF3C7;box-shadow:0 0 0 2px rgba(245,158,11,.2)}",
		".sf-show-mic-pill.is-read{border-color:rgba(16,185,129,.55);background:rgba(16,185,129,.16);color:#A7F3D0}",
		".sf-show-mic-pill.is-late{border-color:rgba(229,57,53,.6);background:rgba(229,57,53,.18);color:#FECACA}",
		".sf-show-toggle{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:6px;border:1px solid #2A3447;background:#0D121A;color:#CBD5E1;font-size:11.5px;font-weight:600;cursor:pointer}",
		".sf-show-toggle.is-on{border-color:#10B981;background:rgba(16,185,129,.14);color:#A7F3D0}",
		".sf-show-range{accent-color:#22A7F0;cursor:pointer;width:110px}",
		".sf-show-input{background:#090B0F;border:1px solid #2A3447;border-radius:6px;color:#E8EDF5;padding:5px 8px;font-size:12px;outline:none}",
		".sf-show-input:focus{border-color:#22A7F0}",
		".sf-show-scenario-bar{background:linear-gradient(90deg,rgba(229,57,53,.09),rgba(15,23,34,.95));border:1px solid rgba(229,57,53,.35);border-radius:10px;padding:12px}",
		".sf-show-scenario-bar.is-clear{background:linear-gradient(90deg,rgba(34,167,240,.08),rgba(15,23,34,.95));border-color:rgba(34,167,240,.35)}",
		".sf-rpg-card{background:linear-gradient(135deg,rgba(19,23,31,.98),rgba(15,24,38,.98));border:1px solid #2A3B56;border-radius:10px;padding:14px;box-shadow:0 4px 18px rgba(0,0,0,.28)}",
		".sf-rpg-log{background:#090B0F;border:1px solid #1E293B;border-radius:8px;padding:8px 10px;max-height:150px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;font-size:11.5px}",
		".sf-rpg-obj{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:6px;background:#0D121A;border:1px solid #1E2534;font-size:11.5px}",
		".sf-rpg-obj.is-done{background:#0D1F19;border-color:#1E4E3D;color:#A7F3D0}",
		".sf-rpg-ptt-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:1px solid #3B82F6;background:#10223B;color:#BFDBFE;font-size:12px;font-weight:700;cursor:pointer}",
		".sf-rpg-ptt-btn.is-live{border-color:#10B981;background:#0F3428;color:#A7F3D0;box-shadow:0 0 0 2px rgba(16,185,129,.25)}",
		".sf-rpg-overlay{position:fixed;top:60px;right:16px;z-index:60;width:340px;max-width:calc(100vw - 32px);background:rgba(13,17,24,.96);border:1px solid #2A3B56;border-radius:10px;padding:11px 12px;box-shadow:0 12px 32px rgba(0,0,0,.55);color:#E8EDF5;backdrop-filter:blur(8px)}",
		".sf-show-proc-card{background:linear-gradient(90deg,rgba(139,92,246,.11),rgba(19,23,31,.98));border:1px solid rgba(139,92,246,.42);border-radius:10px;padding:12px 14px}",
		".sf-show-btn-proc{background:#23173A;border-color:#8B5CF6;color:#DDD6FE}",
		".sf-show-btn-proc:hover:not(:disabled){background:#312052;border-color:#A78BFA;color:#F5F3FF}",
		".sf-show-proc-notice{font-size:11px;border-radius:6px;padding:6px 10px;border:1px solid rgba(139,92,246,.35);background:rgba(17,12,30,.75);color:#DDD6FE}",
		".sf-show-proc-notice.is-err{border-color:rgba(229,57,53,.5);background:rgba(45,14,18,.75);color:#FECACA}",
		".sf-show-countdown-banner{background:linear-gradient(90deg,rgba(245,158,11,.18),rgba(15,23,34,.96));border:1px solid rgba(245,158,11,.68);border-radius:10px;padding:10px 12px;box-shadow:0 0 0 2px rgba(245,158,11,.14)}",
		".sf-show-countdown-banner.is-go{background:linear-gradient(90deg,rgba(16,185,129,.22),rgba(15,23,34,.96));border-color:#10B981;box-shadow:0 0 0 2px rgba(16,185,129,.2)}",
		".sf-show-countdown-num{display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:44px;padding:0 8px;border-radius:999px;border:2px solid #F59E0B;background:rgba(245,158,11,.18);color:#FEF3C7;font-size:20px;font-weight:900;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-show-countdown-num.is-go{border-color:#10B981;background:rgba(16,185,129,.24);color:#A7F3D0;font-size:16px}"
	].join("\n");

	if (typeof ns.injectCss === "function") {
		ns.injectCss("show-templates", CSS_TEXT);
	}

	var ICONS = {
		ArrowRight: typeof ArrowRight !== "undefined" ? ArrowRight : null,
		Box: typeof Box !== "undefined" ? Box : null,
		CircleCheck: typeof CircleCheck !== "undefined" ? CircleCheck : null,
		Circle: typeof Circle !== "undefined" ? Circle : null,
		Download: typeof Download !== "undefined" ? Download : null,
		Radio: typeof Radio !== "undefined" ? Radio : null,
		RefreshCw: typeof RefreshCw !== "undefined" ? RefreshCw : null,
		RotateCcw: typeof RotateCcw !== "undefined" ? RotateCcw : null,
		SlidersVertical: typeof SlidersVertical !== "undefined" ? SlidersVertical : null,
		Upload: typeof Upload !== "undefined" ? Upload : null,
		Volume2: typeof Volume2 !== "undefined" ? Volume2 : null,
		VolumeX: typeof VolumeX !== "undefined" ? VolumeX : null,
		Send: typeof Send !== "undefined" ? Send : null
	};

	function renderLucide(name, cls) {
		var comp = ICONS[name];
		if (!comp || typeof import_jsx_runtime === "undefined") return null;
		return import_jsx_runtime.jsx(comp, { className: cls || "w-3.5 h-3.5" });
	}

	function renderSfIcon(name, cls) {
		if (typeof ns.icon === "function") return ns.icon(name, cls || "w-3.5 h-3.5");
		return null;
	}

	function fmtTime(sec) {
		if (ns.show && typeof ns.show.formatTime === "function") return ns.show.formatTime(sec);
		var s = Math.max(0, Math.floor(Number(sec) || 0));
		return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
	}

	function scoreTone(score) {
		if (typeof score !== "number" || !Number.isFinite(score)) return "#94A3B8";
		if (score >= 85) return "#10B981";
		if (score >= 70) return "#22A7F0";
		if (score >= 55) return "#F59E0B";
		return "#E53935";
	}

	function gradePillClass(score, skipped) {
		if (skipped) return "sf-show-pill";
		if (score >= 85) return "sf-show-pill sf-show-pill-ok";
		if (score >= 70) return "sf-show-pill sf-show-pill-blue";
		if (score >= 55) return "sf-show-pill sf-show-pill-amber";
		return "sf-show-pill sf-show-pill-red";
	}

	function catPillClass(cat) {
		if (cat === "vox") return "sf-show-pill sf-show-pill-amber";
		if (cat === "drums") return "sf-show-pill sf-show-pill-blue";
		if (cat === "bass") return "sf-show-pill sf-show-pill-purple";
		if (cat === "inst") return "sf-show-pill sf-show-pill-ok";
		return "sf-show-pill";
	}

	function phaseLabel(phase) {
		if (phase === "placement") return "PLACEMENT";
		if (phase === "soundcheck") return "SOUND CHECK";
		if (phase === "doors") return "DOORS OPEN";
		if (phase === "outro") return "OUTRO";
		if (phase === "completed") return "COMPLETED";
		if (phase === "idle") return "STANDBY";
		return "LIVE SHOW";
	}

	function phasePillClass(phase) {
		if (phase === "placement") return "sf-show-pill sf-show-pill-purple";
		if (phase === "soundcheck") return "sf-show-pill sf-show-pill-amber";
		if (phase === "doors") return "sf-show-pill sf-show-pill-blue";
		if (phase === "show") return "sf-show-pill sf-show-pill-ok";
		if (phase === "outro") return "sf-show-pill sf-show-pill-purple";
		if (phase === "completed") return "sf-show-pill sf-show-pill-blue";
		return "sf-show-pill";
	}

	function ambienceLabel(profile) {
		if (profile === "hvac_empty") return "Empty Room HVAC";
		if (profile === "doors_murmur") return "Doors Crowd Murmur";
		if (profile === "show_lively") return "Lively Show Crowd";
		return "Quiet Seated Show";
	}

	function summarizeAction(act, inputsByCh) {
		var chName = (typeof act.ch === "number" && inputsByCh[act.ch]) ? inputsByCh[act.ch].name : ("Ch " + ((act.ch || 0) + 1));
		if (act.type === "fader") return chName + " → " + act.db + " dB";
		if (act.type === "mute") return chName + (act.mute ? " MUTE" : " LIVE");
		if (act.type === "bus_fader") return act.bus + " Master → " + act.db + " dB";
		if (act.type === "bus_mute") return act.bus + (act.mute ? " MUTE" : " ON");
		if (act.type === "send") return chName + " → " + act.bus + " " + (act.db !== undefined ? act.db + "dB " : "") + (act.pre === true ? "PRE" : (act.pre === false ? "POST" : ""));
		if (act.type === "hpf") return chName + " HPF " + (act.enabled === false ? "OFF" : (act.hz + "Hz"));
		if (act.type === "lr_assign") return chName + " LR " + (act.value ? "ON" : "OFF");
		if (act.type === "pan") return chName + " Pan " + Math.round((act.pan || 0) * 100);
		if (act.type === "source") return chName + " Src " + act.sourceId;
		if (act.type === "scene") return "Scene: " + (act.preset || "") + (act.audiencePct != null ? " " + act.audiencePct + "%" : "") + (act.listener ? " @ " + act.listener : "");
		if (act.type === "marker") return "Marker: " + (act.label || "");
		return act.type;
	}

	function ShowPanel(props) {
		var ctx = (props && props.ctx) || (typeof ns.getCtx === "function" ? ns.getCtx() : ns.ctx);
		var showMod = ns.show;
		var runner = showMod ? showMod.getRunner() : null;
		var templates = showMod ? showMod.listTemplates() : [];

		var initialState = runner ? runner.getState() : null;
		var stateHook = import_react.useState(initialState);
		var runState = stateHook[0];
		var setRunState = stateHook[1];

		var selectedHook = import_react.useState(initialState ? initialState.templateId : (templates[0] ? templates[0].id : "corporate_conference"));
		var selectedTplId = selectedHook[0];
		var setSelectedTplId = selectedHook[1];

		var noticeHook = import_react.useState("");
		var notice = noticeHook[0];
		var setNotice = noticeHook[1];

		var patchOpenHook = import_react.useState(true);
		var patchOpen = patchOpenHook[0];
		var setPatchOpen = patchOpenHook[1];

		var adaptRigHook = import_react.useState(false);
		var adaptRig = adaptRigHook[0];
		var setAdaptRig = adaptRigHook[1];

		var recHook = import_react.useState(Boolean(ns.telemetry && typeof ns.telemetry.isRecording === "function" && ns.telemetry.isRecording()));
		var isRecording = recHook[0];
		var setIsRecording = recHook[1];

		var scenarioSelHook = import_react.useState("feedback_wedge_ring");
		var selectedScenarioId = scenarioSelHook[0];
		var setSelectedScenarioId = scenarioSelHook[1];

		var builderOpenHook = import_react.useState(true);
		var builderOpen = builderOpenHook[0];
		var setBuilderOpen = builderOpenHook[1];

		var editCueHook = import_react.useState("");
		var editCueId = editCueHook[0];
		var setEditCueId = editCueHook[1];

		var newCueTitleHook = import_react.useState("Custom Scene");
		var newCueTitle = newCueTitleHook[0];
		var setNewCueTitle = newCueTitleHook[1];

		var newCuePhaseHook = import_react.useState("show");
		var newCuePhase = newCuePhaseHook[0];
		var setNewCuePhase = newCuePhaseHook[1];

		var newCueDurHook = import_react.useState(45);
		var newCueDur = newCueDurHook[0];
		var setNewCueDur = newCueDurHook[1];

		var newCueRoomHook = import_react.useState("ballroom");
		var newCueRoom = newCueRoomHook[0];
		var setNewCueRoom = newCueRoomHook[1];

		var newCueAudHook = import_react.useState(75);
		var newCueAud = newCueAudHook[0];
		var setNewCueAud = newCueAudHook[1];

		var assignChHook = import_react.useState(0);
		var assignCh = assignChHook[0];
		var setAssignCh = assignChHook[1];

		var assignSrcHook = import_react.useState("");
		var assignSourceId = assignSrcHook[0];
		var setAssignSourceId = assignSrcHook[1];

		var assignFaderHook = import_react.useState(0);
		var assignFaderDb = assignFaderHook[0];
		var setAssignFaderDb = assignFaderHook[1];

		var assignMuteHook = import_react.useState(false);
		var assignMute = assignMuteHook[0];
		var setAssignMute = assignMuteHook[1];

		var assignM1Hook = import_react.useState(-12);
		var assignM1Db = assignM1Hook[0];
		var setAssignM1Db = assignM1Hook[1];

		var stemSelHook = import_react.useState("");
		var selectedStemId = stemSelHook[0];
		var setSelectedStemId = stemSelHook[1];

		var bounceHook = import_react.useState("");
		var bounceStatus = bounceHook[0];
		var setBounceStatus = bounceHook[1];

		var placementOpenHook = import_react.useState(true);
		var placementOpen = placementOpenHook[0];
		var setPlacementOpen = placementOpenHook[1];

		var fohModelHook = import_react.useState((initialState && initialState.placement && initialState.placement.fohSpeakerId) || "qsc_k12_2");
		var selectedFohModel = fohModelHook[0];
		var setSelectedFohModel = fohModelHook[1];

		var procArchHook = import_react.useState("random");
		var procArchetype = procArchHook[0];
		var setProcArchetype = procArchHook[1];

		var procDiffHook = import_react.useState("pro");
		var procDifficulty = procDiffHook[0];
		var setProcDifficulty = procDiffHook[1];

		var procSeedHook = import_react.useState("");
		var procSeed = procSeedHook[0];
		var setProcSeed = procSeedHook[1];

		var procNoticeHook = import_react.useState(null);
		var procNotice = procNoticeHook[0];
		var setProcNotice = procNoticeHook[1];

		import_react.useEffect(function () {
			if (!runner) return;
			setRunState(runner.getState());
			var unsub = runner.subscribe(function (next) {
				setRunState(next);
			});
			var busUnsub = null;
			if (ns.bus && typeof ns.bus.on === "function") {
				busUnsub = ns.bus.on("telemetry_state", function (p) {
					setIsRecording(Boolean(p && p.recording));
				});
			}
			return function () {
				unsub();
				if (busUnsub) busUnsub();
			};
		}, [runner]);

		if (!showMod || !runner || !runState) {
			return import_jsx_runtime.jsx("div", {
				className: "sf-show-card",
				children: "SF.show module is not loaded."
			});
		}

		// Re-read template list so dynamically built "current_rig_custom" appears immediately
		templates = showMod.listTemplates();

		var tpl = runState.template || showMod.getTemplate(selectedTplId) || templates[0];
		var cues = tpl && Array.isArray(tpl.cues) ? tpl.cues : [];
		var inputsByCh = {};
		if (tpl && Array.isArray(tpl.inputs)) {
			for (var ii = 0; ii < tpl.inputs.length; ii++) inputsByCh[tpl.inputs[ii].ch] = tpl.inputs[ii];
		}
		var activeCue = runState.currentCue;
		var phase = runState.phase || (runState.status === "idle" ? "idle" : (runState.status === "completed" ? "completed" : "show"));
		var soundcheck = runState.soundcheck || { active: false, limitSec: 0, remainingSec: 0, expired: false, totalMics: 0, readMics: 0, lateMics: 0, allRead: false, activeTestCh: null, channels: {} };
		var rig = runState.rigInspection || (showMod.inspectRigAndSources ? showMod.inspectRigAndSources(ctx) : null);
		var ambience = runState.ambience || { enabled: false, profile: "hvac_empty", levelDb: -34, auto: true };
		var scChKeys = Object.keys(soundcheck.channels || {}).map(Number).sort(function (a, b) { return a - b; });
		var isIdle = runState.status === "idle";
		var isRunning = runState.status === "running";
		var isPaused = runState.status === "paused";
		var isCompleted = runState.status === "completed";
		var isLastCue = runState.currentIndex >= 0 && runState.currentIndex === cues.length - 1;
		var hasPatchApi = Boolean(ns.patch && typeof ns.patch.setActiveInputs === "function");

		var handleLoad = function () {
			try {
				var next = runner.load(selectedTplId, {
					apply: true,
					adaptToRig: Boolean(adaptRig),
					preserveRig: Boolean(adaptRig)
				});
				var loadedTpl = next.template;
				var patchMsg = next.lastPatchResult && next.lastPatchResult.patchApplied
					? " (I/O patch trimmed to " + loadedTpl.inputs.length + " in / " + loadedTpl.outputs.length + " out)"
					: " (mixer, sources & acoustic scene applied)";
				var adaptMsg = adaptRig ? " · Adapted to current 3D rig" : "";
				setNotice("Loaded " + loadedTpl.name + patchMsg + adaptMsg);
			} catch (err) {
				setNotice("Load failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleBuildFromRig = function () {
			try {
				var next = runner.buildFromCurrentRig();
				if (next && next.templateId) setSelectedTplId(next.templateId);
				var built = next && next.template;
				setNotice("Built custom show '" + (built ? built.name : "current_rig_custom") + "' around current 3D speakers & sources (" + (built ? built.cues.length : 0) + " cues).");
			} catch (err) {
				setNotice("Build failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleInspectRig = function () {
			try {
				var nextRig = runner.inspectRig();
				setNotice("Rig checked: " + nextRig.roomPreset + " · " + nextRig.speakers.total + " speakers · " + nextRig.sources.patchedCount + " active inputs (" + nextRig.sources.customLibraryCount + " custom).");
			} catch (err) {
				setNotice("Rig check failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleExport = function (fmt) {
			try {
				var res = showMod.downloadExport(fmt, tpl, runState.report || null);
				if (res && res.ok) {
					setNotice("Exported " + res.filename + (res.downloaded ? " (downloaded)" : " (ready)"));
				}
			} catch (err) {
				setNotice("Export failed: " + String(err && err.message ? err.message : err));
			}
		};

		var procMod = ns.procedural || ns.show;
		var getProcFn = function (name) {
			if (ns.procedural && typeof ns.procedural[name] === "function") return { api: ns.procedural, fn: ns.procedural[name] };
			if (ns.show && typeof ns.show[name] === "function") return { api: ns.show, fn: ns.show[name] };
			return null;
		};
		var hasProcGen = Boolean(procMod && getProcFn("generateAndLoadProceduralShow"));
		var hasProcRoll = Boolean(procMod && getProcFn("triggerRandomProceduralScenario"));
		var hasProcSeed = Boolean(procMod && getProcFn("randomSeed"));

		var handleRandomizeSeed = function () {
			var found = getProcFn("randomSeed");
			if (!found) {
				setProcNotice({ ok: false, text: "Procedural generator API (randomSeed) is unavailable." });
				return;
			}
			try {
				var nextSeed = String(found.fn.call(found.api));
				setProcSeed(nextSeed);
				setProcNotice({ ok: true, text: "Randomized seed #" + nextSeed });
			} catch (err) {
				setProcNotice({ ok: false, text: "Seed randomize failed: " + String(err && err.message ? err.message : err) });
			}
		};

		var handleGenerateProceduralShow = function () {
			var found = getProcFn("generateAndLoadProceduralShow");
			if (!found) {
				var unavailMsg = "Procedural show generator unavailable (SF.procedural not loaded).";
				setProcNotice({ ok: false, text: unavailMsg });
				setNotice(unavailMsg);
				return;
			}
			try {
				var trimmedSeed = String(procSeed || "").trim();
				var res = found.fn.call(found.api, {
					archetype: procArchetype || "random",
					difficulty: procDifficulty || "pro",
					seed: trimmedSeed || undefined
				});
				var genTpl = res && res.template;
				if (!genTpl || !genTpl.id) {
					var badMsg = "Procedural generator returned no valid template.";
					setProcNotice({ ok: false, text: badMsg });
					setNotice(badMsg);
					return;
				}
				setSelectedTplId(genTpl.id);
				templates = showMod.listTemplates();
				if (res.state) setRunState(res.state);
				var chCount = Array.isArray(genTpl.inputs) ? genTpl.inputs.length : 0;
				var scCount = Array.isArray(genTpl.proceduralScenarios) ? genTpl.proceduralScenarios.length : 0;
				var valNote = (res.validation && res.validation.valid === false) ? " · Validation warning" : "";
				var okMsg = "Generated '" + (genTpl.name || genTpl.id) + "' · Seed #" + (genTpl.seed != null ? genTpl.seed : "auto") + " · " + chCount + " ch · " + scCount + " scenario" + (scCount === 1 ? "" : "s") + valNote;
				setProcNotice({ ok: !(res.validation && res.validation.valid === false), text: okMsg });
				setNotice(okMsg);
			} catch (err) {
				var errMsg = "Procedural generate failed: " + String(err && err.message ? err.message : err);
				setProcNotice({ ok: false, text: errMsg });
				setNotice(errMsg);
			}
		};

		var handleRollProceduralScenario = function () {
			var found = getProcFn("triggerRandomProceduralScenario");
			if (!found) {
				var unavailMsg = "Procedural scenario roller unavailable (SF.procedural not loaded).";
				setProcNotice({ ok: false, text: unavailMsg });
				setNotice(unavailMsg);
				return;
			}
			try {
				var res = found.fn.call(found.api, { difficulty: procDifficulty || "pro" }, runner);
				var scObj = (res && (res.scenario || res.entry)) || null;
				var scTitle = (scObj && (scObj.title || scObj.id)) || "Procedural Scenario";
				if (scObj && scObj.id && showMod.SCENARIOS && showMod.SCENARIOS[scObj.id]) {
					setSelectedScenarioId(scObj.id);
				}
				if (res && res.state) setRunState(res.state);
				var catTag = (scObj && scObj.category) ? (" [" + scObj.category + "]") : "";
				var seedTag = (scObj && scObj.seed != null && String(scObj.seed) !== "") ? (" · Seed #" + scObj.seed) : "";
				var okMsg = "Rolled scenario: " + scTitle + catTag + seedTag;
				setProcNotice({ ok: true, text: okMsg });
				setNotice(okMsg);
			} catch (err) {
				var errMsg = "Roll scenario failed: " + String(err && err.message ? err.message : err);
				setProcNotice({ ok: false, text: errMsg });
				setNotice(errMsg);
			}
		};

		var scenariosMap = showMod.SCENARIOS || {};
		var scenarioList = Object.keys(scenariosMap).map(function (k) { return scenariosMap[k]; });
		var scenarioState = runState.scenarios || { active: [], resolved: [], scoreBonus: 0 };

		var availableSources = [];
		var seenSrcIds = {};
		if (ns.library && typeof ns.library.list === "function") {
			try {
				var libItems = ns.library.list({ includeUser: true, includeFactory: true }) || [];
				for (var li = 0; li < libItems.length; li++) {
					var lItem = libItems[li];
					if (lItem && lItem.id && !seenSrcIds[lItem.id]) {
						availableSources.push({ id: lItem.id, name: lItem.name || lItem.id, category: lItem.category || "other", isCustom: lItem.isFactory !== true });
						seenSrcIds[lItem.id] = true;
					}
				}
			} catch (e) {}
		}
		if (ns.sources && Array.isArray(ns.sources.FACTORY)) {
			for (var fi = 0; fi < ns.sources.FACTORY.length; fi++) {
				var fItem = ns.sources.FACTORY[fi];
				if (fItem && fItem.id && !seenSrcIds[fItem.id]) {
					availableSources.push({ id: fItem.id, name: fItem.name || fItem.id, category: fItem.category || "other", isCustom: false });
					seenSrcIds[fItem.id] = true;
				}
			}
		}

		var targetCueId = editCueId || (activeCue ? activeCue.id : (cues[0] ? cues[0].id : ""));
		var targetCueIdx = -1;
		var targetCue = null;
		for (var tci = 0; tci < cues.length; tci++) {
			if (cues[tci] && cues[tci].id === targetCueId) {
				targetCueIdx = tci;
				targetCue = cues[tci];
				break;
			}
		}
		if (!targetCue && cues.length > 0) {
			targetCue = cues[0];
			targetCueIdx = 0;
			targetCueId = targetCue.id;
		}

		var handleTriggerScenario = function () {
			try {
				var next = runner.triggerScenario(selectedScenarioId);
				var activeArr = (next && next.scenarios && next.scenarios.active) || [];
				var lastSc = activeArr[activeArr.length - 1];
				setNotice("Scenario triggered: " + (lastSc ? lastSc.title : selectedScenarioId));
			} catch (err) {
				setNotice("Scenario trigger failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleCheckScenarios = function () {
			try {
				var res = runner.checkScenarios();
				setNotice("Scenarios checked: " + res.resolved.length + " resolved · " + res.active.length + " active (Bonus +" + res.scoreBonus + ")");
			} catch (err) {
				setNotice("Scenario check failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleAddCue = function () {
			if (!tpl) return;
			try {
				var updated = showMod.addCueToTemplate(tpl.id, {
					title: newCueTitle || "New Scene",
					phase: newCuePhase || "show",
					duration: Math.max(5, Number(newCueDur) || 45),
					roomPreset: newCueRoom || tpl.roomPreset || "ballroom",
					audiencePct: Number(newCueAud) || 70
				});
				if (updated && typeof runner.syncTemplate === "function") runner.syncTemplate(updated);
				var added = updated.cues[updated.cues.length - 1];
				if (added) setEditCueId(added.id);
				setNotice("Added scene '" + (added ? added.title : newCueTitle) + "' (" + updated.cues.length + " cues).");
			} catch (err) {
				setNotice("Add cue failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleUpdateTargetCue = function (patch) {
			if (!tpl || !targetCue) return;
			try {
				var updated = showMod.updateCueInTemplate(tpl.id, targetCue.id, patch);
				if (updated && typeof runner.syncTemplate === "function") runner.syncTemplate(updated);
				setNotice("Updated cue '" + targetCue.title + "'.");
			} catch (err) {
				setNotice("Update cue failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleRemoveTargetCue = function () {
			if (!tpl || !targetCue) return;
			try {
				var updated = showMod.removeCueFromTemplate(tpl.id, targetCue.id);
				if (updated && typeof runner.syncTemplate === "function") runner.syncTemplate(updated);
				setEditCueId(updated.cues[0] ? updated.cues[0].id : "");
				setNotice("Removed cue '" + targetCue.title + "'.");
			} catch (err) {
				setNotice("Remove cue failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleAssignAudio = function (removeFlag) {
			if (!tpl || !targetCue) return;
			try {
				var chNum = Number(assignCh) || 0;
				var updated = showMod.assignAudioToCue(tpl.id, targetCue.id, chNum, removeFlag ? { remove: true } : {
					sourceId: assignSourceId || undefined,
					faderDb: Number(assignFaderDb),
					mute: Boolean(assignMute),
					sends: { M1: { db: Number(assignM1Db), pre: true, assigned: true } }
				});
				if (updated && typeof runner.syncTemplate === "function") runner.syncTemplate(updated);
				setNotice((removeFlag ? "Removed audio actions" : "Assigned audio") + " on Ch " + (chNum + 1) + " for '" + targetCue.title + "'.");
			} catch (err) {
				setNotice("Assign audio failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleStemFiles = function (e) {
			if (!tpl || !e || !e.target || !e.target.files || e.target.files.length === 0) return;
			var files = Array.prototype.slice.call(e.target.files);
			Promise.all(files.map(function (file) {
				var baseName = String(file.name || "stem").replace(/\.[^.]+$/, "");
				if (ns.library && typeof ns.library.uploadAudioFile === "function") {
					return Promise.resolve(ns.library.uploadAudioFile(file, { name: baseName, kind: "sample", category: "inst" }))
						.then(function (res) {
							var item = (res && res.item) ? res.item : res;
							if (item && item.id) return { sourceId: item.id, name: item.name || baseName, category: item.category || "inst" };
							return null;
						})
						.catch(function () { return null; });
				}
				return Promise.resolve(null);
			})).then(function (uploaded) {
				var stems = uploaded.filter(Boolean);
				if (stems.length === 0 && ns.library && typeof ns.library.list === "function") {
					var fallbackItems = ns.library.list({ includeUser: true, includeFactory: true }) || [];
					for (var fi2 = 0; fi2 < Math.min(files.length, fallbackItems.length); fi2++) {
						stems.push({ sourceId: fallbackItems[fi2].id, name: fallbackItems[fi2].name || files[fi2].name, category: fallbackItems[fi2].category || "inst" });
					}
				}
				if (stems.length === 0 && availableSources.length > 0) {
					for (var fi3 = 0; fi3 < Math.min(files.length, availableSources.length); fi3++) {
						stems.push({ sourceId: availableSources[fi3].id, name: files[fi3].name, category: availableSources[fi3].category || "inst" });
					}
				}
				if (stems.length === 0) {
					setNotice("No audio stems could be uploaded or resolved.");
					return;
				}
				var res = showMod.insertStemsIntoShow(tpl.id, stems, { cueId: targetCueId, ctx: ctx });
				if (res && res.template && typeof runner.syncTemplate === "function") runner.syncTemplate(res.template);
				setNotice("Inserted " + res.mapped.length + " stem(s) into '" + targetCueId + "' and synced strip sources.");
			}).catch(function (err) {
				setNotice("Stem upload failed: " + String(err && err.message ? err.message : err));
			});
		};

		var handleAssignLibraryStem = function () {
			if (!tpl) return;
			var stemId = selectedStemId || (availableSources[0] ? availableSources[0].id : "");
			if (!stemId) {
				setNotice("No library or factory stem selected.");
				return;
			}
			try {
				var res = showMod.insertStemsIntoShow(tpl.id, [{ sourceId: stemId }], { cueId: targetCueId, ctx: ctx });
				if (res && res.template && typeof runner.syncTemplate === "function") runner.syncTemplate(res.template);
				setNotice("Inserted stem '" + stemId + "' -> Ch " + (res.mapped[0].ch + 1) + " in cue '" + targetCueId + "'.");
			} catch (err) {
				setNotice("Stem insert failed: " + String(err && err.message ? err.message : err));
			}
		};

		var handleStemBounce = function () {
			if (!ctx || !ctx.engine || typeof ctx.engine.renderOffline !== "function") {
				setBounceStatus("Offline room bounce unavailable (no WebAudio engine / OfflineAudioContext).");
				setNotice("Stem Mix & Room Bounce unavailable: engine offline renderer not active.");
				return;
			}
			setBounceStatus("Rendering 3.0s room-acoustic bounce...");
			try {
				Promise.resolve(ctx.engine.renderOffline({
					snapshot: ctx.snapshot,
					scene: ctx.acousticScene,
					stripSources: ctx.stripSources,
					roomSimEnabled: true,
					durationSec: 3.0
				})).then(function (buf) {
					if (!buf || !buf.left) {
						setBounceStatus("Bounce completed (empty buffer).");
						return;
					}
					var peak = 0;
					for (var i = 0; i < buf.left.length; i++) {
						var al = Math.abs(buf.left[i]);
						var ar = buf.right ? Math.abs(buf.right[i]) : 0;
						if (al > peak) peak = al;
						if (ar > peak) peak = ar;
					}
					var peakDb = peak > 1e-6 ? (Math.round(20 * Math.log10(peak) * 10) / 10) : -120;
					var msg = "Bounced 3.0s @ " + (buf.sampleRate || 48000) + " Hz · Peak " + peakDb + " dBFS · Room Sim ON";
					setBounceStatus(msg);
					setNotice(msg);
				}).catch(function (err) {
					var msg = "Room bounce failed: " + String(err && err.message ? err.message : err);
					setBounceStatus(msg);
					setNotice(msg);
				});
			} catch (err) {
				var msg2 = "Room bounce error: " + String(err && err.message ? err.message : err);
				setBounceStatus(msg2);
				setNotice(msg2);
			}
		};

		var goLabel = (isIdle || isCompleted)
			? "GO — Start Show"
			: (isLastCue ? "Finish Show" : "GO — Next Cue");

		var liveCueChecked = (activeCue && runState.checked && runState.checked[activeCue.id]) || {};
		var report = runState.report;
		var liveCueCount = Object.keys(runState.cueGrades || {}).length;

		var fallbackMicCount = 0;
		if (tpl && Array.isArray(tpl.inputs)) {
			for (var fm = 0; fm < tpl.inputs.length; fm++) {
				if (showMod.resolveMicMeta(tpl.inputs[fm].micId).usedFallback) fallbackMicCount++;
			}
		}

		var shureCount = 0;
		if (tpl && Array.isArray(tpl.inputs)) {
			for (var sc = 0; sc < tpl.inputs.length; sc++) {
				if (String(tpl.inputs[sc].micId || "").indexOf("shure_") === 0) shureCount++;
			}
		}

		return import_jsx_runtime.jsxs("div", {
			className: "sf-show-root",
			children: [
				// 1. Template Selector & Mode Header
				import_jsx_runtime.jsxs("div", {
					className: "sf-show-card flex flex-col gap-3",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-3",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										renderSfIcon("play", "w-4 h-4 text-[#10B981]"),
										import_jsx_runtime.jsx("h2", {
											className: "text-sm font-bold text-[#E8EDF5] m-0",
											children: "Practice Show Templates & Run of Show"
										}),
										import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-blue",
											children: (tpl ? tpl.inputs.length : 0) + " IN / " + (tpl ? tpl.outputs.length : 0) + " OUT"
										}),
										import_jsx_runtime.jsx("span", {
											className: "sf-show-pill",
											children: "Room: " + (tpl ? tpl.roomPreset : "—")
										}),
										tpl && tpl.procedural === true && import_jsx_runtime.jsx("span", {
											"data-testid": "show-procedural-badge",
											className: "sf-show-pill sf-show-pill-purple",
											children: "PROCEDURAL"
										}),
										tpl && tpl.procedural === true && tpl.seed != null && String(tpl.seed) !== "" && import_jsx_runtime.jsx("span", {
											"data-testid": "show-procedural-seed-badge",
											className: "sf-show-pill sf-show-pill-purple sf-show-mono",
											children: "Seed #" + tpl.seed
										}),
										shureCount > 0 && import_jsx_runtime.jsx("span", {
											className: fallbackMicCount > 0 ? "sf-show-pill sf-show-pill-amber" : "sf-show-pill sf-show-pill-ok",
											children: fallbackMicCount > 0
												? (shureCount + " Shure Lav (" + fallbackMicCount + " fallback)")
												: (shureCount + " Shure Lav Ready")
										}),
										hasPatchApi && import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-ok",
											children: "SF.patch Linked"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [
										import_jsx_runtime.jsxs("span", {
											className: isRecording ? "sf-show-pill sf-show-pill-red" : "sf-show-pill",
											children: [
												renderSfIcon("record", "w-3 h-3"),
												isRecording ? "REC ACTIVE" : "REC STANDBY"
											]
										}),
										import_jsx_runtime.jsx("button", {
											type: "button",
											"data-testid": "show-mode-rehearsal",
											onClick: function () { runner.setMode("rehearsal"); },
											className: "sf-show-btn " + (runState.mode === "rehearsal" ? "sf-show-btn-active" : ""),
											children: "Rehearsal (Manual GO)"
										}),
										import_jsx_runtime.jsx("button", {
											type: "button",
											"data-testid": "show-mode-practice",
											onClick: function () { runner.setMode("practice"); },
											className: "sf-show-btn " + (runState.mode === "practice" ? "sf-show-btn-active" : ""),
											children: "Practice (Auto Timer)"
										})
									]
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								import_jsx_runtime.jsx("select", {
									"data-testid": "show-template-select",
									className: "sf-show-select",
									value: selectedTplId,
									onChange: function (e) { setSelectedTplId(e.target.value); },
									children: templates.map(function (t) {
										var procTag = t.procedural === true
											? (" [PROC" + (t.seed != null && String(t.seed) !== "" ? " #" + t.seed : "") + "]")
											: "";
										return import_jsx_runtime.jsx("option", {
											value: t.id,
											children: t.name + procTag + " (" + t.inputs.length + " ch · " + t.cues.length + " cues · " + fmtTime(showMod.getTotalDurationSec(t)) + ")"
										}, t.id);
									})
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-load",
									onClick: handleLoad,
									className: "sf-show-btn sf-show-btn-primary",
									children: [
										renderLucide("RefreshCw", "w-3.5 h-3.5"),
										"Load Show Template"
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-build-from-rig",
									onClick: handleBuildFromRig,
									className: "sf-show-btn",
									title: "Inspect current 3D venue speakers, active I/O patch, and custom library sources to build a custom practice show",
									children: [
										renderSfIcon("sparkles", "w-3.5 h-3.5 text-[#F59E0B]"),
										"Build Show Around Current Rig"
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-open-venue3d",
									onClick: function () { if (ctx && typeof ctx.setActiveTab === "function") ctx.setActiveTab("venue"); },
									className: "sf-show-btn",
									title: "Open 3D Space Simulator with live show runner HUD",
									children: [
										renderLucide("Box", "w-3.5 h-3.5 text-[#22A7F0]"),
										"Enter 3D Show Simulator"
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-1.5 ml-auto",
									children: [
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-export-html",
											onClick: function () { handleExport("html"); },
											className: "sf-show-btn",
											children: [renderLucide("Download", "w-3.5 h-3.5"), "Print / HTML"]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-export-csv",
											onClick: function () { handleExport("csv"); },
											className: "sf-show-btn",
											children: [renderLucide("Download", "w-3.5 h-3.5"), "CSV"]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-export-json",
											onClick: function () { handleExport("json"); },
											className: "sf-show-btn",
											children: [renderLucide("Download", "w-3.5 h-3.5"), "JSON"]
										})
									]
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-3",
							children: [
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-adapt-rig",
									"aria-pressed": Boolean(adaptRig),
									onClick: function () { setAdaptRig(!adaptRig); },
									className: "sf-show-toggle" + (adaptRig ? " is-on" : ""),
									children: [
										adaptRig ? renderLucide("CircleCheck", "w-3.5 h-3.5 text-[#10B981]") : renderLucide("Circle", "w-3.5 h-3.5 text-[#64748B]"),
										"Adapt to Current 3D Speakers & Sources"
									]
								}),
								import_jsx_runtime.jsx("span", {
									className: phasePillClass(phase),
									children: phaseLabel(phase)
								}),
								runState.rigInspection && runState.rigInspection.adapted && import_jsx_runtime.jsx("span", {
									className: "sf-show-pill sf-show-pill-ok",
									children: "Rig Adapted"
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							"data-testid": "show-flow-strip",
							className: "sf-show-inset flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]",
									children: [
										import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-blue",
											children: (ctx && ctx.flow && ctx.flow.step) ? ("FLOW STEP " + ctx.flow.step) : "SHOW FLOW"
										}),
										import_jsx_runtime.jsx("span", {
											children: "Next: build/assign custom sounds or lock into Fullscreen 3D Show Simulator."
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-flow-next-sounds",
											onClick: function () {
												if (ctx && ctx.flow) {
													if (typeof ctx.flow.goToStep === "function") { ctx.flow.goToStep(5); return; }
													if (typeof ctx.flow.setStep === "function") { ctx.flow.setStep(5); return; }
												}
												if (ctx && typeof ctx.setActiveTab === "function") ctx.setActiveTab("library");
											},
											className: "sf-show-btn sf-show-btn-primary",
											children: [
												renderLucide("ArrowRight", "w-3.5 h-3.5"),
												"Continue to 5. Build Sounds"
											]
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-lock-fullscreen-sim",
											onClick: function () {
												if (ctx && ctx.flow) {
													if (typeof ctx.flow.lockFullscreenShow === "function") { ctx.flow.lockFullscreenShow(); return; }
													if (typeof ctx.flow.setFullscreenShow === "function") ctx.flow.setFullscreenShow(true);
													else if (typeof ctx.flow.toggleFullscreenShow === "function") ctx.flow.toggleFullscreenShow(true);
													if (typeof ctx.flow.goToStep === "function") { ctx.flow.goToStep(6); return; }
													if (typeof ctx.flow.setStep === "function") { ctx.flow.setStep(6); return; }
												}
												if (ctx && typeof ctx.setActiveTab === "function") ctx.setActiveTab("venue");
											},
											className: "sf-show-btn sf-show-btn-go",
											children: [
												renderLucide("Box", "w-3.5 h-3.5"),
												"Lock Fullscreen Show Sim"
											]
										})
									]
								})
							]
						}),
						notice && import_jsx_runtime.jsx("div", {
							className: "text-[11px] sf-show-mono text-[#7DD3FC] bg-[#0B1928] border border-[#1E3B57] rounded px-2.5 py-1.5",
							children: notice
						})
					]
				}),

				// 1a. Procedural Show & Scenario Generator
				import_jsx_runtime.jsxs("div", {
					"data-testid": "show-procedural-panel",
					className: "sf-show-proc-card flex flex-col gap-2.5",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										renderSfIcon("sparkles", "w-4 h-4 text-[#A78BFA]"),
										import_jsx_runtime.jsx("h3", {
											className: "text-xs font-bold uppercase tracking-wider text-[#E8EDF5] m-0",
											children: "Procedural Show & Scenario Generator"
										}),
										import_jsx_runtime.jsx("span", {
											className: (hasProcGen && hasProcRoll) ? "sf-show-pill sf-show-pill-purple" : "sf-show-pill sf-show-pill-amber",
											children: (hasProcGen && hasProcRoll) ? "V2.9 SEEDED" : "GEN OFFLINE"
										}),
										tpl && tpl.procedural === true && import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-purple sf-show-mono",
											children: "Active: " + (tpl.archetype || "custom") + (tpl.difficulty ? (" · " + tpl.difficulty.toUpperCase()) : "") + (tpl.seed != null && String(tpl.seed) !== "" ? (" · #" + tpl.seed) : "")
										})
									]
								}),
								import_jsx_runtime.jsx("span", {
									className: "text-[10.5px] sf-show-mono text-[#C4B5FD]",
									children: hasProcSeed ? "Deterministic seeded patch, cues & live faults" : "Awaiting SF.procedural module"
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								import_jsx_runtime.jsx("select", {
									"data-testid": "proc-archetype-select",
									"aria-label": "Procedural Show Archetype",
									className: "sf-show-select",
									style: { minWidth: "175px" },
									value: procArchetype,
									onChange: function (e) { setProcArchetype(e.target.value); },
									children: [
										import_jsx_runtime.jsx("option", { value: "random", children: "Random Archetype" }, "random"),
										import_jsx_runtime.jsx("option", { value: "corporate_summit", children: "Corporate Summit" }, "corporate_summit"),
										import_jsx_runtime.jsx("option", { value: "club_band_night", children: "Club Band Night" }, "club_band_night"),
										import_jsx_runtime.jsx("option", { value: "festival_showcase", children: "Festival Showcase" }, "festival_showcase"),
										import_jsx_runtime.jsx("option", { value: "worship_broadcast", children: "Worship & Broadcast" }, "worship_broadcast"),
										import_jsx_runtime.jsx("option", { value: "acoustic_theater", children: "Acoustic Theater" }, "acoustic_theater")
									]
								}),
								import_jsx_runtime.jsx("select", {
									"data-testid": "proc-difficulty-select",
									"aria-label": "Procedural Difficulty",
									className: "sf-show-select",
									style: { minWidth: "105px" },
									value: procDifficulty,
									onChange: function (e) { setProcDifficulty(e.target.value); },
									children: [
										import_jsx_runtime.jsx("option", { value: "rookie", children: "Rookie" }, "rookie"),
										import_jsx_runtime.jsx("option", { value: "pro", children: "Pro" }, "pro"),
										import_jsx_runtime.jsx("option", { value: "chaos", children: "Chaos" }, "chaos")
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-1.5",
									children: [
										import_jsx_runtime.jsx("input", {
											type: "text",
											"data-testid": "proc-seed-input",
											"aria-label": "Procedural Seed",
											className: "sf-show-input sf-show-mono w-28",
											placeholder: "Auto seed",
											value: procSeed,
											onChange: function (e) { setProcSeed(e.target.value); }
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "proc-seed-random",
											onClick: handleRandomizeSeed,
											className: "sf-show-btn",
											title: "Generate a random 6-digit seed",
											children: [
												renderLucide("RefreshCw", "w-3.5 h-3.5"),
												"Randomize"
											]
										})
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "proc-generate-show",
									onClick: handleGenerateProceduralShow,
									className: "sf-show-btn sf-show-btn-proc",
									children: [
										renderSfIcon("sparkles", "w-3.5 h-3.5"),
										"Generate & Load Procedural Show"
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "proc-roll-scenario",
									onClick: handleRollProceduralScenario,
									className: "sf-show-btn sf-show-btn-warn",
									children: [
										renderLucide("Radio", "w-3.5 h-3.5"),
										"Roll Procedural Scenario"
									]
								})
							]
						}),
						procNotice && import_jsx_runtime.jsx("div", {
							"data-testid": "proc-status-notice",
							className: "sf-show-proc-notice sf-show-mono" + (procNotice.ok ? "" : " is-err"),
							children: procNotice.text
						})
					]
				}),

				// 1b. Venue Rig & Sound Source Check Card
				import_jsx_runtime.jsxs("div", {
					"data-testid": "show-rig-audit",
					className: "sf-show-card flex flex-col gap-2.5",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										renderSfIcon("speaker", "w-4 h-4 text-[#22A7F0]"),
										import_jsx_runtime.jsx("h3", {
											className: "text-xs font-bold uppercase tracking-wider text-[#E8EDF5] m-0",
											children: "Venue Rig & Sound Source Check"
										}),
										rig && import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-blue sf-show-mono",
											children: "Room: " + rig.roomPreset
										}),
										rig && import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-mono",
											children: "Buses: " + (rig.speakers.presentBuses.length ? rig.speakers.presentBuses.join(", ") : "none")
										})
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: handleInspectRig,
									className: "sf-show-btn",
									children: [
										renderLucide("RefreshCw", "w-3.5 h-3.5"),
										"Refresh Audit"
									]
								})
							]
						}),
						rig && import_jsx_runtime.jsxs("div", {
							className: "sf-show-rig-grid",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset",
									children: [
										import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "FOH Mains / Subs" }),
										import_jsx_runtime.jsx("div", {
											className: "text-sm font-bold sf-show-mono text-[#E8EDF5]",
											children: rig.speakers.fohMains.length + " mains · " + rig.speakers.subs.length + " subs"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset",
									children: [
										import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Stage Monitors" }),
										import_jsx_runtime.jsx("div", {
											className: "text-sm font-bold sf-show-mono text-[#E8EDF5]",
											children: rig.speakers.stageMonitors.length + " (" + (rig.speakers.monitorBuses.length ? rig.speakers.monitorBuses.join("/") : "none") + ")"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset",
									children: [
										import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Delay / Fills" }),
										import_jsx_runtime.jsx("div", {
											className: "text-sm font-bold sf-show-mono text-[#E8EDF5]",
											children: rig.speakers.delayAndFills.length + " (" + (rig.speakers.delayBuses.length ? rig.speakers.delayBuses.join("/") : "none") + ")"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset",
									children: [
										import_jsx_runtime.jsx("div", { className: "text-[10px] uppercase text-[#8E9BB0]", children: "Patched Sources" }),
										import_jsx_runtime.jsx("div", {
											className: "text-sm font-bold sf-show-mono text-[#E8EDF5]",
											children: rig.sources.patchedCount + " ch (" + rig.sources.customLibraryCount + " custom · " + rig.sources.factoryCount + " factory)"
										})
									]
								})
							]
						}),
						rig && Array.isArray(rig.warnings) && rig.warnings.length > 0 && import_jsx_runtime.jsx("div", {
							className: "flex flex-wrap gap-1.5",
							children: rig.warnings.map(function (w, wi) {
								return import_jsx_runtime.jsx("span", {
									className: "sf-show-pill sf-show-pill-amber",
									children: w
								}, wi);
							})
						})
					]
				}),

				// 1b-rpg. RPG Narrator & Quest Log
				(function renderRpgCard() {
					var rpg = (runState && runState.rpg) ? runState.rpg : {
						chapter: 0,
						phase: "idle",
						phaseLabel: "PROLOGUE: STANDBY",
						narratorLine: "Standby — Press GO to start the show.",
						narratorHistory: [],
						objectives: [],
						toastQueue: [],
						xpEarned: 0,
						level: 1,
						statusText: "Standby",
						objectivesCompleted: 0,
						objectivesTotal: 0,
						pttChannels: []
					};
					var pttCh = (Array.isArray(rpg.pttChannels) && rpg.pttChannels.length > 0) ? rpg.pttChannels[0] : null;
					var xpIntoLevel = (rpg.xpEarned || 0) % 100;
					return import_jsx_runtime.jsxs("div", {
						"data-testid": "rpg-narrator-box",
						className: "sf-rpg-card flex flex-col gap-2.5",
						children: [
							import_jsx_runtime.jsxs("div", {
								"data-testid": "rpg-status-hud",
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [
									import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											import_jsx_runtime.jsx("span", {
												className: phasePillClass(rpg.phase || phase),
												children: rpg.phaseLabel || "PROLOGUE: STANDBY"
											}),
											import_jsx_runtime.jsx("span", {
												className: "sf-show-pill sf-show-pill-purple sf-show-mono",
												children: "LV " + (rpg.level || 1) + " · " + (rpg.xpEarned || 0) + " XP"
											}),
											import_jsx_runtime.jsx("span", {
												className: "text-[11px] sf-show-mono text-[#94A3B8]",
												children: rpg.statusText || ""
											})
										]
									}),
									import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-2",
										children: [
											pttCh && import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "rpg-podium-ptt-btn",
												onClick: function () { if (runner && typeof runner.togglePtt === "function") runner.togglePtt(pttCh.ch); },
												className: "sf-rpg-ptt-btn" + (pttCh.keyed ? " is-live" : ""),
												title: "Toggle Shure " + pttCh.micId + " Push-to-Talk Podium mic (Ch " + (pttCh.ch + 1) + ")",
												children: [
													renderLucide("Radio", "w-3.5 h-3.5"),
													pttCh.name + " PTT: " + (pttCh.keyed ? "LIVE" : "MUTED")
												]
											}),
											import_jsx_runtime.jsx("div", {
												className: "w-24 sf-show-track",
												title: xpIntoLevel + "/100 XP to next level",
												children: import_jsx_runtime.jsx("div", {
													className: "sf-show-fill",
													style: { width: xpIntoLevel + "%" }
												})
											})
										]
									})
								]
							}),
							import_jsx_runtime.jsxs("div", {
								className: "sf-show-inset flex flex-col gap-1",
								children: [
									import_jsx_runtime.jsx("div", {
										className: "text-[10px] font-bold uppercase tracking-wider text-[#7DD3FC]",
										children: "Narrator"
									}),
									import_jsx_runtime.jsx("div", {
										className: "text-xs text-[#E8EDF5] leading-relaxed",
										children: rpg.narratorLine || "Standby in the FOH booth."
									})
								]
							}),
							import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-1 md:grid-cols-2 gap-2.5",
								children: [
									import_jsx_runtime.jsxs("div", {
										"data-testid": "rpg-objectives-list",
										className: "flex flex-col gap-1.5",
										children: [
											import_jsx_runtime.jsx("div", {
												className: "text-[10px] font-bold uppercase tracking-wider text-[#8E9BB0]",
												children: "Active Quests / Objectives (" + (rpg.objectives ? rpg.objectives.filter(function (o) { return o.done; }).length : 0) + "/" + (rpg.objectives ? rpg.objectives.length : 0) + ")"
											}),
											(rpg.objectives && rpg.objectives.length > 0)
												? rpg.objectives.map(function (obj) {
													return import_jsx_runtime.jsxs("div", {
														className: "sf-rpg-obj" + (obj.done ? " is-done" : ""),
														children: [
															import_jsx_runtime.jsxs("span", {
																className: "flex items-center gap-1.5",
																children: [
																	obj.done ? renderLucide("CircleCheck", "w-3.5 h-3.5 text-[#10B981]") : renderLucide("Circle", "w-3.5 h-3.5 text-[#64748B]"),
																	import_jsx_runtime.jsx("span", { children: obj.text })
																]
															}),
															import_jsx_runtime.jsx("span", {
																className: "sf-show-pill sf-show-mono " + (obj.done ? "sf-show-pill-ok" : "sf-show-pill-amber"),
																children: "+" + (obj.xp || 0) + " XP"
															})
														]
													}, obj.id);
												})
												: import_jsx_runtime.jsx("div", {
													className: "text-[11px] text-[#64748B] italic",
													children: "Press GO to receive chapter objectives."
												})
										]
									}),
									import_jsx_runtime.jsxs("div", {
										className: "flex flex-col gap-1",
										children: [
											import_jsx_runtime.jsx("div", {
												className: "text-[10px] font-bold uppercase tracking-wider text-[#8E9BB0]",
												children: "Narrator Log (" + (rpg.narratorHistory ? rpg.narratorHistory.length : 0) + ")"
											}),
											import_jsx_runtime.jsx("div", {
												className: "sf-rpg-log",
												children: (rpg.narratorHistory && rpg.narratorHistory.length > 0)
													? rpg.narratorHistory.slice().reverse().slice(0, 12).map(function (entry) {
														return import_jsx_runtime.jsxs("div", {
															className: "flex items-start gap-1.5 text-[#CBD5E1]",
															children: [
																import_jsx_runtime.jsx("span", {
																	className: "sf-show-mono text-[10px] text-[#64748B] shrink-0",
																	children: fmtTime(entry.t)
																}),
																import_jsx_runtime.jsx("span", {
																	className: "font-semibold text-[#7DD3FC] shrink-0",
																	children: "[" + entry.speaker + "]"
																}),
																import_jsx_runtime.jsx("span", { children: entry.text })
															]
														}, entry.id);
													})
													: import_jsx_runtime.jsx("div", {
														className: "text-[11px] text-[#64748B] italic",
														children: "No narrator events logged yet."
													})
											})
										]
									})
								]
							})
						]
					});
				})(),

				// 1b-2. Phase 0: Speaker & Mic Placement Card
				(function renderPlacementCard() {
					var placement = runState.placement || {};
					var speakersDb = (ns.acoustics && ns.acoustics.SPEAKERS && typeof ns.acoustics.SPEAKERS === "object") ? ns.acoustics.SPEAKERS : {};
					var spkKeys = Object.keys(speakersDb);
					var fohOptions = spkKeys.filter(function (k) {
						var sp = speakersDb[k];
						return sp && sp.kind !== "sub" && sp.kind !== "wedge";
					});
					if (fohOptions.length === 0) fohOptions = spkKeys;
					var currentFoh = placement.fohSpeakerId || selectedFohModel || (fohOptions[0] || "point_12_2way");
					var allPlaced = Boolean(placement.fohPlaced && placement.wedgesPlaced && placement.micsPlaced);
					var isPlacementPhase = runState.phase === "placement" || runState.phase === "idle";
					return import_jsx_runtime.jsxs("div", {
						"data-testid": "show-placement-panel",
						className: "sf-show-card flex flex-col gap-2.5",
						style: { borderColor: allPlaced ? "rgba(16,185,129,.45)" : (isPlacementPhase ? "rgba(139,92,246,.5)" : "#242C3D") },
						children: [
							import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [
									import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											renderSfIcon("speaker", "w-4 h-4 text-[#A78BFA]"),
											import_jsx_runtime.jsx("h3", {
												className: "text-xs font-bold uppercase tracking-wider text-[#E8EDF5] m-0",
												children: "Phase 0: Speaker & Mic Placement"
											}),
											import_jsx_runtime.jsx("span", {
												className: placement.fohPlaced ? "sf-show-pill sf-show-pill-ok" : "sf-show-pill",
												children: placement.fohPlaced ? "FOH ✓" : "FOH Pending"
											}),
											import_jsx_runtime.jsx("span", {
												className: placement.wedgesPlaced ? "sf-show-pill sf-show-pill-ok" : "sf-show-pill",
												children: placement.wedgesPlaced ? "Wedges ✓" : "Wedges Pending"
											}),
											import_jsx_runtime.jsx("span", {
												className: placement.micsPlaced ? "sf-show-pill sf-show-pill-ok" : "sf-show-pill",
												children: placement.micsPlaced ? "Mics ✓" : "Mics Pending"
											})
										]
									}),
									import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: function () { setPlacementOpen(!placementOpen); },
										className: "sf-show-btn text-[11px]",
										children: placementOpen ? "Hide" : "Show"
									})
								]
							}),
							placementOpen && import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center justify-between gap-2 pt-1",
								children: [
									import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											import_jsx_runtime.jsx("span", {
												className: "text-[11px] font-semibold text-[#94A3B8]",
												children: "FOH Mains:"
											}),
											import_jsx_runtime.jsx("select", {
												"data-testid": "show-speaker-model-select",
												className: "sf-show-select",
												value: currentFoh,
												onChange: function (e) {
													var nextId = e.target.value;
													setSelectedFohModel(nextId);
													runner.placeSpeaker("LR", { speakerId: nextId });
													setNotice("FOH mains swapped to " + nextId);
												},
												children: fohOptions.map(function (id) {
													var sp = speakersDb[id];
													return import_jsx_runtime.jsx("option", {
														value: id,
														children: (sp && sp.name ? sp.name : id) + (sp && sp.maxSplDb ? (" (" + sp.maxSplDb + " dB)") : "")
													}, id);
												})
											})
										]
									}),
									import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: function () {
													runner.placeSpeaker("M1-Wedge1", { aim: { az: 180, el: 38 } });
													setNotice("Stage wedges aimed toward mic nulls");
												},
												className: "sf-show-btn",
												children: [
													renderLucide("SlidersVertical", "w-3.5 h-3.5"),
													"Aim Wedges"
												]
											}),
											import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: function () {
													runner.placeMic(0, { wornPosition: "chest" });
													setNotice("Worn lav & podium mics verified");
												},
												className: "sf-show-btn",
												children: [
													renderSfIcon("mic", "w-3.5 h-3.5"),
													"Verify Mics"
												]
											}),
											import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "show-apply-placement",
												onClick: function () {
													runner.applyRecommendedPlacement({ fohSpeakerId: currentFoh });
													setNotice("Applied recommended speaker & mic placement (" + currentFoh + ")");
												},
												className: "sf-show-btn sf-show-btn-primary",
												children: [
													renderLucide("CircleCheck", "w-3.5 h-3.5"),
													"Apply Recommended Placement"
												]
											})
										]
									})
								]
							})
						]
					});
				})(),

				// 1c. Pre-Doors Timed Sound Check Bar
				import_jsx_runtime.jsxs("div", {
					"data-testid": "show-soundcheck-panel",
					className: "sf-show-sc-bar flex flex-col gap-2.5" + (soundcheck.expired && !soundcheck.allRead ? " is-expired" : (soundcheck.allRead ? " is-done" : "")),
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										renderSfIcon("mic", "w-4 h-4 text-[#F59E0B]"),
										import_jsx_runtime.jsx("h3", {
											className: "text-xs font-bold uppercase tracking-wider text-[#E8EDF5] m-0",
											children: "Pre-Doors Sound Check"
										}),
										import_jsx_runtime.jsx("span", {
											className: soundcheck.expired && !soundcheck.allRead ? "sf-show-pill sf-show-pill-red sf-show-mono" : (soundcheck.allRead ? "sf-show-pill sf-show-pill-ok sf-show-mono" : "sf-show-pill sf-show-pill-amber sf-show-mono"),
											children: soundcheck.expired ? "EXPIRED 00:00" : ("Clock " + fmtTime(soundcheck.remainingSec) + " / " + fmtTime(soundcheck.limitSec))
										}),
										import_jsx_runtime.jsx("span", {
											className: soundcheck.allRead ? "sf-show-pill sf-show-pill-ok sf-show-mono" : "sf-show-pill sf-show-mono",
											children: "Mics Read " + soundcheck.readMics + "/" + soundcheck.totalMics + (soundcheck.lateMics > 0 ? " (" + soundcheck.lateMics + " late)" : "")
										})
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-read-next-mic",
									onClick: function () { runner.readNextMic(); },
									disabled: scChKeys.length === 0,
									className: "sf-show-btn sf-show-btn-warn",
									children: [
										renderSfIcon("mic", "w-3.5 h-3.5"),
										soundcheck.allRead ? "All Mics Read — Re-Park Muted" : "Read Next Unchecked Mic"
									]
								})
							]
						}),
						import_jsx_runtime.jsx("div", {
							className: "flex flex-wrap gap-1.5",
							children: scChKeys.map(function (chNum) {
								var entry = soundcheck.channels[chNum];
								if (!entry) return null;
								var isTesting = soundcheck.activeTestCh === chNum;
								var pillCls = "sf-show-mic-pill" + (isTesting ? " is-testing" : (entry.read ? " is-read" : (entry.late ? " is-late" : "")));
								var statusMark = entry.read ? "✓" : (entry.late ? "!" : (isTesting ? "●" : "○"));
								return import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-read-mic-" + chNum,
									onClick: function () { runner.readMic(chNum); },
									className: pillCls,
									title: entry.micId + " · HPF " + (entry.hpfOk ? "OK" : "OFF") + " · GBF " + (entry.gbfOk ? "OK" : "RING"),
									children: [
										import_jsx_runtime.jsx("span", { className: "sf-show-mono", children: statusMark }),
										import_jsx_runtime.jsx("span", { children: "Ch " + (chNum + 1) + " " + entry.name }),
										entry.late && import_jsx_runtime.jsx("span", { className: "text-[9px] uppercase", children: "LATE" })
									]
								}, chNum);
							})
						})
					]
				}),

				// 1d. Engineer Problem-Solving Scenarios Bar
				import_jsx_runtime.jsxs("div", {
					"data-testid": "show-scenario-panel",
					className: "sf-show-scenario-bar flex flex-col gap-2" + (scenarioState.active.length === 0 ? " is-clear" : ""),
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										renderLucide("SlidersVertical", "w-4 h-4 text-[#FCA5A5]"),
										import_jsx_runtime.jsx("h3", {
											className: "text-xs font-bold uppercase tracking-wider text-[#E8EDF5] m-0",
											children: "Engineer Problem-Solving Scenarios"
										}),
										import_jsx_runtime.jsx("span", {
											className: scenarioState.active.length > 0 ? "sf-show-pill sf-show-pill-red sf-show-mono" : "sf-show-pill sf-show-pill-ok sf-show-mono",
											children: scenarioState.active.length + " Active · " + scenarioState.resolved.length + " Resolved"
										}),
										scenarioState.scoreBonus > 0 && import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-ok sf-show-mono",
											children: "+" + scenarioState.scoreBonus + " Bonus"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										import_jsx_runtime.jsx("select", {
											"data-testid": "show-scenario-select",
											className: "sf-show-select",
											value: selectedScenarioId,
											onChange: function (e) { setSelectedScenarioId(e.target.value); },
											children: scenarioList.map(function (scItem) {
												return import_jsx_runtime.jsx("option", {
													value: scItem.id,
													children: scItem.title
												}, scItem.id);
											})
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-trigger-scenario",
											onClick: handleTriggerScenario,
											className: "sf-show-btn sf-show-btn-warn",
											children: [renderSfIcon("sparkles", "w-3.5 h-3.5"), "Trigger Scenario"]
										}),
										scenarioState.active.length > 0 && import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: handleCheckScenarios,
											className: "sf-show-btn sf-show-btn-primary",
											children: "Verify Fixes"
										})
									]
								})
							]
						}),
						scenarioState.active.length > 0 && import_jsx_runtime.jsx("div", {
							className: "flex flex-col gap-1.5",
							children: scenarioState.active.map(function (actSc) {
								var scDef = (actSc && actSc.id && scenariosMap[actSc.id]) || {};
								var isProcSc = Boolean((actSc && actSc.procedural) || scDef.procedural);
								var scTitle = (actSc && actSc.title) || scDef.title || (actSc && actSc.id) || "Active Scenario";
								var scDesc = (actSc && actSc.description) || scDef.description || "";
								var scCat = (actSc && actSc.category) || scDef.category || "";
								return import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset flex flex-wrap items-center justify-between gap-2 text-xs",
									children: [
										import_jsx_runtime.jsxs("div", {
											className: "flex flex-col gap-0.5",
											children: [
												import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap items-center gap-1.5",
													children: [
														isProcSc && import_jsx_runtime.jsx("span", {
															className: "sf-show-pill sf-show-pill-purple sf-show-mono",
															children: "PROC"
														}),
														import_jsx_runtime.jsx("strong", { className: "text-[#FCA5A5]", children: scTitle }),
														scCat && import_jsx_runtime.jsx("span", {
															className: "sf-show-pill sf-show-mono",
															children: scCat
														})
													]
												}),
												scDesc && import_jsx_runtime.jsx("span", { className: "text-[#CBD5E1]", children: scDesc })
											]
										}),
										import_jsx_runtime.jsx("span", { className: "sf-show-pill sf-show-pill-red sf-show-mono", children: "ACTIVE" })
									]
								}, actSc.id);
							})
						})
					]
				}),

				// 2. Transport Controls & Progress Bar
				import_jsx_runtime.jsxs("div", {
					className: "sf-show-card flex flex-col gap-3",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-prev",
									onClick: function () { runner.prev(); },
									disabled: runState.currentIndex <= 0,
									className: "sf-show-btn",
									children: ["← Prev Cue"]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-go",
									onClick: function () { runner.go(); },
									className: "sf-show-btn sf-show-btn-go",
									children: [
										renderLucide("ArrowRight", "w-4 h-4"),
										goLabel
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-pause",
									onClick: function () { runner.togglePause(); },
									disabled: !isRunning && !isPaused,
									className: "sf-show-btn " + (isPaused ? "sf-show-btn-warn" : ""),
									children: [isPaused ? "Resume" : "Pause"]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-advance-phase",
									onClick: function () { if (typeof runner.advancePhase === "function") runner.advancePhase(); },
									className: "sf-show-btn sf-show-btn-primary",
									title: "Advance directly to the next show phase (SoftKey 2)",
									children: [
										renderLucide("ArrowRight", "w-3.5 h-3.5"),
										"Next Phase"
									]
								}),
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-restart",
									onClick: function () { runner.restart(); },
									className: "sf-show-btn",
									children: [
										renderLucide("RotateCcw", "w-3.5 h-3.5"),
										"Restart"
									]
								}),
								(function () {
									var manualMixMode = (typeof runState.manualMixMode === "boolean") ? runState.manualMixMode : true;
									var cdCfg = runState.countdownConfig || { enabled: true, seconds: 3, audioEnabled: true, voiceEnabled: false };
									var cdEnabled = cdCfg.enabled !== false;
									var cdSeconds = Number(cdCfg.seconds) || 3;
									var cdAudio = cdCfg.audioEnabled !== false;
									return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, {
										children: [
											import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "show-manual-mix-toggle",
												"aria-pressed": manualMixMode,
												onClick: function () {
													if (typeof runner.setManualMixMode === "function") runner.setManualMixMode(!manualMixMode);
												},
												className: "sf-show-toggle" + (manualMixMode ? " is-on" : ""),
												title: "When ON, phase/cue transitions leave faders & mutes under your manual control while the Narrator coaches each move",
												children: [
													renderLucide("SlidersVertical", "w-3.5 h-3.5"),
													manualMixMode ? "Manual Faders" : "Auto Faders"
												]
											}),
											import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "show-countdown-toggle",
												onClick: function () {
													if (typeof runner.setPhaseCountdownConfig !== "function") return;
													if (!cdEnabled) runner.setPhaseCountdownConfig({ enabled: true, seconds: 3 });
													else if (cdSeconds <= 3) runner.setPhaseCountdownConfig({ enabled: true, seconds: 5 });
													else runner.setPhaseCountdownConfig({ enabled: false });
												},
												className: "sf-show-toggle" + (cdEnabled ? " is-on" : ""),
												title: "Cycle phase transition countdown (3s / 5s / Off)",
												children: "Countdown: " + (cdEnabled ? (cdSeconds + "s") : "Off")
											}),
											import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "show-countdown-audio-toggle",
												"aria-pressed": cdAudio,
												onClick: function () {
													if (typeof runner.setPhaseCountdownConfig === "function") {
														runner.setPhaseCountdownConfig({ audioEnabled: !cdAudio });
													}
												},
												className: "sf-show-toggle" + (cdAudio ? " is-on" : ""),
												title: "Toggle audible countdown cue pips & GO chime",
												children: [
													renderLucide(cdAudio ? "Volume2" : "VolumeX", "w-3.5 h-3.5"),
													"Audio Cue"
												]
											})
										]
									});
								})(),
								import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-3 ml-auto sf-show-mono text-xs",
									children: [
										import_jsx_runtime.jsxs("div", {
											children: [
												import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "STATUS " }),
												import_jsx_runtime.jsx("span", {
													className: isRunning ? "text-[#10B981] font-bold" : (isPaused ? "text-[#F59E0B] font-bold" : (isCompleted ? "text-[#22A7F0] font-bold" : "text-[#CBD5E1] font-bold")),
													children: runState.status.toUpperCase()
												})
											]
										}),
										import_jsx_runtime.jsxs("div", {
											children: [
												import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "ELAPSED " }),
												import_jsx_runtime.jsx("span", {
													className: "text-[#E8EDF5] font-bold",
													children: fmtTime(runState.elapsedSec) + " / " + fmtTime(runState.totalDurationSec)
												})
											]
										}),
										activeCue && import_jsx_runtime.jsxs("div", {
											children: [
												import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "NEXT IN " }),
												import_jsx_runtime.jsx("span", {
													className: runState.countdownSec <= 10 ? "text-[#F59E0B] font-bold" : "text-[#7DD3FC] font-bold",
													children: fmtTime(runState.countdownSec)
												})
											]
										})
									]
								})
							]
						}),
						(function () {
							var pc = runState.phaseCountdown || null;
							if (!pc || !pc.active) return null;
							var isGo = Boolean(pc.isGo || Number(pc.secondsLeft) <= 0);
							var steps = Array.isArray(pc.prepSteps) ? pc.prepSteps : [];
							var fromLbl = phaseLabel(pc.fromPhase || phase);
							var toLbl = pc.toPhaseLabel || phaseLabel(pc.toPhase);
							return import_jsx_runtime.jsxs("div", {
								"data-testid": "show-phase-countdown",
								className: "sf-show-countdown-banner flex flex-wrap items-center justify-between gap-3" + (isGo ? " is-go" : ""),
								children: [
									import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-3 min-w-0 flex-1",
										children: [
											import_jsx_runtime.jsx("div", {
												className: "sf-show-countdown-num shrink-0" + (isGo ? " is-go" : ""),
												children: isGo ? "GO!" : String(Math.max(1, Math.ceil(Number(pc.secondsLeft) || 1)))
											}),
											import_jsx_runtime.jsxs("div", {
												className: "flex flex-col gap-1 min-w-0",
												children: [
													import_jsx_runtime.jsx("div", {
														className: "text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]",
														children: fromLbl + " → " + toLbl
													}),
													(pc.narratorPrep || pc.prepSummary) && import_jsx_runtime.jsx("div", {
														className: "text-xs text-[#E0F2FE] leading-snug",
														children: pc.narratorPrep || pc.prepSummary
													}),
													steps.length > 0 && import_jsx_runtime.jsx("div", {
														className: "flex flex-wrap gap-1",
														children: steps.slice(0, 6).map(function (st, si) {
															return import_jsx_runtime.jsx("span", {
																className: "sf-show-pill sf-show-pill-amber sf-show-mono",
																children: (st && st.text) ? st.text : String(st || "")
															}, si);
														})
													})
												]
											})
										]
									}),
									import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-2 shrink-0",
										children: [
											import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: function () { if (typeof runner.skipCountdown === "function") runner.skipCountdown(); },
												className: "sf-show-btn sf-show-btn-go",
												children: "GO Now"
											}),
											import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: function () { if (typeof runner.cancelCountdown === "function") runner.cancelCountdown(); },
												className: "sf-show-btn",
												children: "Cancel"
											})
										]
									})
								]
							});
						})(),
						import_jsx_runtime.jsxs("div", {
							"data-testid": "show-softkey-legend",
							className: "sf-show-inset flex flex-wrap items-center gap-1.5 text-[11px]",
							children: [
								import_jsx_runtime.jsx("span", {
									className: "text-[#8E9BB0] font-bold uppercase tracking-wider mr-1",
									children: "Qu-24 SoftKeys:"
								}),
								[
									{ key: 1, action: "go_next", label: "SK1 GO" },
									{ key: 2, action: "next_phase", label: "SK2 Next Phase" },
									{ key: 3, action: "prev_cue", label: "SK3 Prev" },
									{ key: 4, action: "toggle_pause", label: "SK4 Pause" },
									{ key: 5, action: "check_next", label: "SK5 Place/Check Mic" },
									{ key: 6, action: "toggle_ptt", label: "SK6 Podium PTT" }
								].map(function (sk) {
									return import_jsx_runtime.jsx("button", {
										type: "button",
										"data-testid": "show-softkey-btn-" + sk.key,
										onClick: function () {
											if (typeof runner.handleSoftKey === "function") {
												runner.handleSoftKey({ key: sk.key, action: sk.action });
											}
										},
										className: "sf-show-pill sf-show-mono cursor-pointer hover:border-[#22A7F0]",
										children: sk.label
									}, sk.key);
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							"data-testid": "show-progress",
							className: "flex flex-col gap-1",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex justify-between text-[11px] sf-show-mono text-[#8E9BB0]",
									children: [
										import_jsx_runtime.jsx("span", {
											children: activeCue
												? ("Cue " + (runState.currentIndex + 1) + " of " + cues.length + " — " + activeCue.title)
												: (isCompleted ? "Show complete — review report below" : "Ready — click GO to begin cue 1 & auto-start telemetry")
										}),
										import_jsx_runtime.jsx("span", { children: runState.progressPct + "%" })
									]
								}),
								import_jsx_runtime.jsx("div", {
									className: "sf-show-track",
									children: import_jsx_runtime.jsx("div", {
										className: "sf-show-fill",
										style: { width: runState.progressPct + "%" }
									})
								})
							]
						}),
						import_jsx_runtime.jsxs("div", {
							className: "sf-show-inset flex flex-wrap items-center gap-3",
							children: [
								import_jsx_runtime.jsxs("button", {
									type: "button",
									"data-testid": "show-ambience-toggle",
									"aria-pressed": Boolean(ambience.enabled),
									onClick: function () { runner.setAmbience({ enabled: !ambience.enabled }); },
									className: "sf-show-toggle" + (ambience.enabled ? " is-on" : ""),
									children: [
										ambience.enabled ? renderLucide("Volume2", "w-3.5 h-3.5 text-[#10B981]") : renderLucide("VolumeX", "w-3.5 h-3.5 text-[#64748B]"),
										ambience.enabled ? "Venue Ambience ON" : "Venue Ambience OFF"
									]
								}),
								import_jsx_runtime.jsx("span", {
									className: "sf-show-pill sf-show-pill-blue sf-show-mono",
									children: ambienceLabel(ambience.profile) + " (" + ambience.profile + ")"
								}),
								import_jsx_runtime.jsxs("label", {
									className: "flex items-center gap-2 text-[11px] sf-show-mono text-[#CBD5E1]",
									children: [
										import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "LEVEL" }),
										import_jsx_runtime.jsx("input", {
											type: "range",
											"data-testid": "show-ambience-level",
											className: "sf-show-range",
											min: -60,
											max: -18,
											step: 1,
											value: ambience.levelDb,
											onChange: function (e) { runner.setAmbience({ levelDb: Number(e.target.value) }); }
										}),
										import_jsx_runtime.jsx("span", {
											className: "min-w-[44px] text-right",
											children: ambience.levelDb + " dB"
										})
									]
								}),
								import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: function () { runner.setAmbience({ auto: !ambience.auto }); },
									className: "sf-show-pill ml-auto cursor-pointer " + (ambience.auto ? "sf-show-pill-ok" : ""),
									children: ambience.auto ? "Auto-Switch ON" : "Auto-Switch OFF"
								})
							]
						})
					]
				}),

				// 3. Main 2-Column Workspace: Cue Timeline + Live Cue Card
				import_jsx_runtime.jsxs("div", {
					className: "sf-show-grid",
					children: [
						// Left: Run of Show timeline
						import_jsx_runtime.jsxs("div", {
							className: "sf-show-card flex flex-col gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center justify-between",
									children: [
										import_jsx_runtime.jsx("div", {
											className: "text-xs font-bold uppercase tracking-wider text-[#8E9BB0]",
											children: "Run of Show (" + cues.length + " Cues)"
										}),
										import_jsx_runtime.jsx("span", {
											className: "text-[10px] text-[#64748B] sf-show-mono",
											children: "Click cue to jump"
										})
									]
								}),
								import_jsx_runtime.jsx("div", {
									className: "sf-show-cue-list",
									children: cues.map(function (cue, idx) {
										var isActive = idx === runState.currentIndex && !isCompleted;
										var isDone = isCompleted || (runState.currentIndex > idx);
										var cueGrade = runState.cueGrades && runState.cueGrades[cue.id];
										return import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-cue-" + cue.id,
											onClick: function () { runner.jumpTo(cue.id); },
											className: "sf-show-cue-row" + (isActive ? " is-active" : (isDone ? " is-done" : "")),
											children: [
												import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-2 mb-1",
													children: [
														import_jsx_runtime.jsxs("div", {
															className: "flex items-center gap-1.5 min-w-0",
															children: [
																isDone
																	? renderLucide("CircleCheck", "w-3.5 h-3.5 text-[#10B981] shrink-0")
																	: renderLucide("Circle", "w-3.5 h-3.5 shrink-0 " + (isActive ? "text-[#10B981]" : "text-[#475569]")),
																import_jsx_runtime.jsx("span", {
																	className: "sf-show-mono text-[10px] text-[#8E9BB0]",
																	children: fmtTime(cue.t)
																}),
																import_jsx_runtime.jsx("span", {
																	className: "text-xs font-bold truncate text-[#E8EDF5]",
																	children: (idx + 1) + ". " + cue.title
																})
															]
														}),
														cueGrade
															? import_jsx_runtime.jsx("span", {
																className: gradePillClass(cueGrade.score, cueGrade.skipped),
																children: cueGrade.grade + " " + cueGrade.score
															})
															: import_jsx_runtime.jsx("span", {
																className: "text-[10px] sf-show-mono text-[#64748B]",
																children: cue.duration + "s"
															})
													]
												}),
												import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap items-center gap-1 pl-5",
													children: [
														cue.phase && import_jsx_runtime.jsx("span", {
															className: phasePillClass(cue.phase),
															children: phaseLabel(cue.phase)
														}),
														import_jsx_runtime.jsx("span", {
															className: "text-[10px] text-[#64748B]",
															children: (Array.isArray(cue.actions) ? cue.actions.length : 0) + " actions · " + (Array.isArray(cue.checklist) ? cue.checklist.length : 0) + " checks"
														}),
														isActive && import_jsx_runtime.jsx("span", {
															className: "sf-show-pill sf-show-pill-ok ml-auto",
															children: "LIVE"
														})
													]
												})
											]
										}, cue.id);
									})
								})
							]
						}),

						// Right: Live Cue Card
						import_jsx_runtime.jsx("div", {
							className: "sf-show-card flex flex-col gap-3",
							children: activeCue
								? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, {
									children: [
										import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-start justify-between gap-2 border-b border-[#222938] pb-2.5",
											children: [
												import_jsx_runtime.jsxs("div", {
													children: [
														import_jsx_runtime.jsxs("div", {
															className: "flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-wider sf-show-mono text-[#10B981] font-bold",
															children: [
																import_jsx_runtime.jsx("span", {
																	className: phasePillClass(activeCue.phase || phase),
																	children: phaseLabel(activeCue.phase || phase)
																}),
																import_jsx_runtime.jsx("span", {
																	children: "Cue " + (runState.currentIndex + 1) + " / " + cues.length + " · T+" + fmtTime(activeCue.t) + " · Duration " + activeCue.duration + "s"
																}),
																activeCue.ambienceProfile && import_jsx_runtime.jsx("span", {
																	className: "sf-show-pill",
																	children: activeCue.ambienceProfile
																})
															]
														}),
														import_jsx_runtime.jsx("h3", {
															className: "text-base font-bold text-[#E8EDF5] mt-0.5 m-0",
															children: activeCue.title
														})
													]
												}),
												import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-2",
													children: [
														import_jsx_runtime.jsx("span", {
															className: "sf-show-pill sf-show-pill-blue sf-show-mono",
															children: "Cue " + runState.cueProgressPct + "%"
														}),
														runState.cueGrades[activeCue.id] && import_jsx_runtime.jsx("span", {
															className: gradePillClass(runState.cueGrades[activeCue.id].score, false),
															children: "Live " + runState.cueGrades[activeCue.id].grade + " (" + runState.cueGrades[activeCue.id].score + ")"
														})
													]
												})
											]
										}),
										import_jsx_runtime.jsx("p", {
											className: "text-xs text-[#CBD5E1] leading-relaxed m-0",
											children: activeCue.description
										}),
										// Checklist
										import_jsx_runtime.jsxs("div", {
											className: "flex flex-col gap-1.5",
											children: [
												import_jsx_runtime.jsx("div", {
													className: "text-[10px] font-bold uppercase tracking-wider text-[#8E9BB0]",
													children: "Operator Checklist"
												}),
												(activeCue.checklist || []).map(function (item, cIdx) {
													var checked = Boolean(liveCueChecked[cIdx]);
													return import_jsx_runtime.jsxs("button", {
														type: "button",
														"data-testid": "show-checklist-" + activeCue.id + "-" + cIdx,
														onClick: function () { runner.toggleChecklist(activeCue.id, cIdx); },
														className: "sf-show-check-row" + (checked ? " is-checked" : ""),
														children: [
															checked
																? renderLucide("CircleCheck", "w-4 h-4 text-[#10B981] shrink-0 mt-0.5")
																: renderLucide("Circle", "w-4 h-4 text-[#64748B] shrink-0 mt-0.5"),
															import_jsx_runtime.jsx("span", { className: "text-left", children: item })
														]
													}, cIdx);
												})
											]
										}),
										// Coach Tips
										Array.isArray(activeCue.coachTips) && activeCue.coachTips.length > 0 && import_jsx_runtime.jsxs("div", {
											className: "sf-show-inset flex flex-col gap-1",
											children: [
												import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]",
													children: [
														renderSfIcon("sparkles", "w-3.5 h-3.5"),
														"Coach Tips"
													]
												}),
												import_jsx_runtime.jsx("ul", {
													className: "m-0 pl-4 text-xs text-[#E2E8F0] flex flex-col gap-1",
													children: activeCue.coachTips.map(function (tip, ti) {
														return import_jsx_runtime.jsx("li", { children: tip }, ti);
													})
												})
											]
										}),
										// Actions applied
										import_jsx_runtime.jsxs("div", {
											className: "flex flex-col gap-1.5",
											children: [
												import_jsx_runtime.jsx("div", {
													className: "text-[10px] font-bold uppercase tracking-wider text-[#8E9BB0]",
													children: "Cue Automation Actions (" + (activeCue.actions ? activeCue.actions.length : 0) + ")"
												}),
												import_jsx_runtime.jsx("div", {
													className: "flex flex-wrap gap-1.5",
													children: (activeCue.actions || []).map(function (act, ai) {
														return import_jsx_runtime.jsx("span", {
															className: "sf-show-pill sf-show-mono " + (act.type === "marker" ? "sf-show-pill-purple" : (act.type === "scene" ? "sf-show-pill-blue" : (act.type === "send" ? "sf-show-pill-amber" : ""))),
															children: summarizeAction(act, inputsByCh)
														}, ai);
													})
												})
											]
										})
									]
								})
								: import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset flex flex-col gap-2 py-6 items-center text-center",
									children: [
										renderSfIcon("award", "w-8 h-8 text-[#22A7F0]"),
										import_jsx_runtime.jsx("div", {
											className: "text-sm font-bold text-[#E8EDF5]",
											children: tpl ? tpl.name : "Select a show template"
										}),
										import_jsx_runtime.jsx("p", {
											className: "text-xs text-[#94A3B8] max-w-lg m-0",
											children: tpl ? tpl.description : ""
										}),
										import_jsx_runtime.jsx("p", {
											className: "text-[11px] text-[#64748B] sf-show-mono m-0",
											children: "Click 'Load Show Template' to patch channels, sources, PRE/POST sends, and room acoustics — then press 'GO — Start Show' to run cues with automatic telemetry markers."
										})
									]
								})
						})
					]
				}),

				// 4. Show Report (always mounted for testability via data-testid="show-report")
				import_jsx_runtime.jsxs("div", {
					"data-testid": "show-report",
					className: "sf-show-card flex flex-col gap-3",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [
										renderSfIcon("scorecard", "w-4 h-4 text-[#22A7F0]"),
										import_jsx_runtime.jsx("h3", {
											className: "text-xs font-bold uppercase tracking-wider text-[#E8EDF5] m-0",
											children: report ? "Final Show Report" : "Show Report & Live Grading"
										}),
										report && import_jsx_runtime.jsx("span", {
											className: gradePillClass(report.overallScore, report.visitedCount === 0),
											children: "OVERALL " + report.overallGrade + " (" + report.overallScore + "/100)"
										})
									]
								}),
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [
										runState.telemetryRunId && import_jsx_runtime.jsx("span", {
											className: "text-[10px] sf-show-mono text-[#7DD3FC]",
											children: "Run ID: " + runState.telemetryRunId
										}),
										ctx && typeof ctx.setActiveTab === "function" && import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: function () { ctx.setActiveTab("scorecard"); },
											className: "sf-show-btn",
											children: "Open Scorecard"
										})
									]
								})
							]
						}),
						report
							? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, {
								children: [
									import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-2 sm:grid-cols-5 gap-2",
										children: [
											import_jsx_runtime.jsxs("div", {
												className: "sf-show-kpi",
												children: [
													import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] uppercase", children: "Overall" }),
													import_jsx_runtime.jsx("div", {
														className: "text-xl font-bold sf-show-mono",
														style: { color: scoreTone(report.overallScore) },
														children: report.overallGrade + " " + report.overallScore
													})
												]
											}),
											import_jsx_runtime.jsxs("div", {
												className: "sf-show-kpi",
												children: [
													import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] uppercase", children: "Cues Visited" }),
													import_jsx_runtime.jsx("div", {
														className: "text-lg font-bold sf-show-mono text-[#E8EDF5]",
														children: report.visitedCount + "/" + report.cueCount
													})
												]
											}),
											import_jsx_runtime.jsxs("div", {
												className: "sf-show-kpi",
												children: [
													import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] uppercase", children: "Feedback" }),
													import_jsx_runtime.jsx("div", {
														className: "text-lg font-bold sf-show-mono",
														style: { color: report.totalFeedbackEvents === 0 ? "#10B981" : "#E53935" },
														children: report.totalFeedbackEvents
													})
												]
											}),
											import_jsx_runtime.jsxs("div", {
												className: "sf-show-kpi",
												children: [
													import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] uppercase", children: "Clips" }),
													import_jsx_runtime.jsx("div", {
														className: "text-lg font-bold sf-show-mono",
														style: { color: report.totalClipCount === 0 ? "#10B981" : "#E53935" },
														children: report.totalClipCount
													})
												]
											}),
											import_jsx_runtime.jsxs("div", {
												className: "sf-show-kpi",
												children: [
													import_jsx_runtime.jsx("div", { className: "text-[10px] text-[#8E9BB0] uppercase", children: "Scorecard" }),
													import_jsx_runtime.jsx("div", {
														className: "text-lg font-bold sf-show-mono text-[#7DD3FC]",
														children: report.scorecardOverall !== null ? (report.scorecardGrade + " " + report.scorecardOverall) : "—"
													})
												]
											})
										]
									}),
									import_jsx_runtime.jsx("div", {
										className: "sf-show-scroll",
										children: import_jsx_runtime.jsxs("table", {
											className: "sf-show-table",
											children: [
												import_jsx_runtime.jsx("thead", {
													children: import_jsx_runtime.jsxs("tr", {
														children: [
															import_jsx_runtime.jsx("th", { children: "Cue" }),
															import_jsx_runtime.jsx("th", { children: "Grade" }),
															import_jsx_runtime.jsx("th", { children: "Faders" }),
															import_jsx_runtime.jsx("th", { children: "Routing" }),
															import_jsx_runtime.jsx("th", { children: "Feedback" }),
															import_jsx_runtime.jsx("th", { children: "Level" }),
															import_jsx_runtime.jsx("th", { children: "Checklist" })
														]
													})
												}),
												import_jsx_runtime.jsx("tbody", {
													children: (report.cueGrades || []).map(function (cg) {
														return import_jsx_runtime.jsxs("tr", {
															children: [
																import_jsx_runtime.jsx("td", { className: "font-semibold", children: cg.title }),
																import_jsx_runtime.jsx("td", {
																	children: import_jsx_runtime.jsx("span", {
																		className: gradePillClass(cg.score, cg.skipped),
																		children: cg.skipped ? "Skipped" : (cg.grade + " " + cg.score)
																	})
																}),
																import_jsx_runtime.jsx("td", { className: "sf-show-mono", children: cg.skipped ? "—" : cg.breakdown.fader }),
																import_jsx_runtime.jsx("td", { className: "sf-show-mono", children: cg.skipped ? "—" : cg.breakdown.routing }),
																import_jsx_runtime.jsx("td", { className: "sf-show-mono", children: cg.skipped ? "—" : cg.breakdown.feedback }),
																import_jsx_runtime.jsx("td", { className: "sf-show-mono", children: cg.skipped ? "—" : cg.breakdown.level }),
																import_jsx_runtime.jsx("td", { className: "sf-show-mono", children: cg.checklistDone + "/" + cg.checklistTotal })
															]
														}, cg.cueId);
													})
												})
											]
										})
									}),
									report.soundcheckSummary && import_jsx_runtime.jsxs("div", {
										className: "sf-show-inset flex flex-wrap items-center gap-2 text-xs text-[#E2E8F0]",
										children: [
											import_jsx_runtime.jsx("strong", { children: "Pre-Doors Sound Check: " }),
											import_jsx_runtime.jsx("span", {
												className: report.soundcheckSummary.allRead && !report.soundcheckSummary.expired ? "sf-show-pill sf-show-pill-ok sf-show-mono" : "sf-show-pill sf-show-pill-amber sf-show-mono",
												children: report.soundcheckSummary.readMics + "/" + report.soundcheckSummary.totalMics + " Read On Time" +
													(report.soundcheckSummary.lateMics > 0 ? " · " + report.soundcheckSummary.lateMics + " Late" : "") +
													(report.soundcheckSummary.expired ? " · EXPIRED" : "") +
													" · Score " + report.soundcheckSummary.score
											})
										]
									}),
									report.scenariosSummary && report.scenariosSummary.totalTriggered > 0 && import_jsx_runtime.jsxs("div", {
										className: "sf-show-inset flex flex-wrap items-center gap-2 text-xs text-[#E2E8F0]",
										children: [
											import_jsx_runtime.jsx("strong", { children: "Problem-Solving Scenarios: " }),
											import_jsx_runtime.jsx("span", {
												className: report.scenariosSummary.activeCount === 0 ? "sf-show-pill sf-show-pill-ok sf-show-mono" : "sf-show-pill sf-show-pill-amber sf-show-mono",
												children: report.scenariosSummary.resolvedCount + "/" + report.scenariosSummary.totalTriggered + " Resolved · +" + report.scenariosSummary.scoreBonus + " Bonus"
											})
										]
									}),
									Array.isArray(report.summaryTips) && report.summaryTips.length > 0 && import_jsx_runtime.jsxs("div", {
										className: "sf-show-inset text-xs text-[#FDE68A]",
										children: [
											import_jsx_runtime.jsx("strong", { children: "Improvement Focus: " }),
											report.summaryTips.join(" · ")
										]
									})
								]
							})
							: import_jsx_runtime.jsx("div", {
								className: "text-xs text-[#94A3B8]",
								children: liveCueCount > 0
									? ("Recording live metrics — " + liveCueCount + " of " + cues.length + " cues visited. Advance through the final cue to generate the complete Show Report.")
									: "Start the Run of Show to capture telemetry markers, feedback events, fader compliance, and generate your graded Show Report."
							})
					]
				}),

				// 4b. Scene & Stem Layout Builder
				tpl && import_jsx_runtime.jsxs("div", {
					"data-testid": "show-scene-builder",
					className: "sf-show-card flex flex-col gap-3",
					children: [
						import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: function () { setBuilderOpen(!builderOpen); },
							className: "flex items-center justify-between text-left bg-transparent border-0 p-0 cursor-pointer text-[#E8EDF5]",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8E9BB0]",
									children: [
										renderLucide("SlidersVertical", "w-3.5 h-3.5 text-[#22A7F0]"),
										"Scene & Stem Layout Builder (" + cues.length + " Cues)"
									]
								}),
								import_jsx_runtime.jsx("span", {
									className: "text-[11px] sf-show-mono text-[#7DD3FC]",
									children: builderOpen ? "Hide" : "Show"
								})
							]
						}),
						builderOpen && import_jsx_runtime.jsxs("div", {
							className: "flex flex-col gap-3 mt-1",
							children: [
								// Add Cue Row
								import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset flex flex-wrap items-center gap-2",
									children: [
										import_jsx_runtime.jsx("span", { className: "text-[11px] font-bold text-[#8E9BB0] uppercase", children: "Add Scene:" }),
										import_jsx_runtime.jsx("input", {
											type: "text",
											className: "sf-show-input",
											value: newCueTitle,
											onChange: function (e) { setNewCueTitle(e.target.value); },
											placeholder: "Cue / Scene title"
										}),
										import_jsx_runtime.jsx("select", {
											className: "sf-show-select",
											style: { minWidth: "110px" },
											value: newCuePhase,
											onChange: function (e) { setNewCuePhase(e.target.value); },
											children: [
												import_jsx_runtime.jsx("option", { value: "soundcheck", children: "Soundcheck" }, "soundcheck"),
												import_jsx_runtime.jsx("option", { value: "doors", children: "Doors" }, "doors"),
												import_jsx_runtime.jsx("option", { value: "show", children: "Show" }, "show"),
												import_jsx_runtime.jsx("option", { value: "outro", children: "Outro" }, "outro")
											]
										}),
										import_jsx_runtime.jsx("input", {
											type: "number",
											className: "sf-show-input w-20",
											min: 5,
											max: 600,
											value: newCueDur,
											onChange: function (e) { setNewCueDur(Number(e.target.value)); },
											title: "Duration (sec)"
										}),
										import_jsx_runtime.jsx("select", {
											className: "sf-show-select",
											style: { minWidth: "110px" },
											value: newCueRoom,
											onChange: function (e) { setNewCueRoom(e.target.value); },
											children: [
												import_jsx_runtime.jsx("option", { value: "club", children: "Club" }, "club"),
												import_jsx_runtime.jsx("option", { value: "ballroom", children: "Ballroom" }, "ballroom"),
												import_jsx_runtime.jsx("option", { value: "theater", children: "Theater" }, "theater"),
												import_jsx_runtime.jsx("option", { value: "church", children: "Church" }, "church"),
												import_jsx_runtime.jsx("option", { value: "arena", children: "Arena" }, "arena")
											]
										}),
										import_jsx_runtime.jsx("input", {
											type: "number",
											className: "sf-show-input w-16",
											min: 0,
											max: 100,
											value: newCueAud,
											onChange: function (e) { setNewCueAud(Number(e.target.value)); },
											title: "Audience %"
										}),
										import_jsx_runtime.jsx("button", {
											type: "button",
											"data-testid": "show-add-cue",
											onClick: handleAddCue,
											className: "sf-show-btn sf-show-btn-primary",
											children: "+ Add Cue / Scene"
										})
									]
								}),

								// Selected Cue Editor & Channel Audio Cue Assignment
								targetCue && import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset flex flex-col gap-2",
									children: [
										import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-center gap-2",
											children: [
												import_jsx_runtime.jsx("span", { className: "text-[11px] font-bold text-[#8E9BB0] uppercase", children: "Edit Cue:" }),
												import_jsx_runtime.jsx("select", {
													className: "sf-show-select",
													value: targetCue.id,
													onChange: function (e) { setEditCueId(e.target.value); },
													children: cues.map(function (cItem, cIdx) {
														return import_jsx_runtime.jsx("option", {
															value: cItem.id,
															children: (cIdx + 1) + ". " + cItem.title + " (" + cItem.duration + "s)"
														}, cItem.id);
													})
												}),
												import_jsx_runtime.jsx("button", {
													type: "button",
													disabled: targetCueIdx <= 0,
													onClick: function () { handleUpdateTargetCue({ moveToIndex: targetCueIdx - 1 }); },
													className: "sf-show-btn",
													children: "Move Up"
												}),
												import_jsx_runtime.jsx("button", {
													type: "button",
													disabled: targetCueIdx < 0 || targetCueIdx >= cues.length - 1,
													onClick: function () { handleUpdateTargetCue({ moveToIndex: targetCueIdx + 1 }); },
													className: "sf-show-btn",
													children: "Move Down"
												}),
												import_jsx_runtime.jsx("button", {
													type: "button",
													disabled: cues.length <= 1,
													onClick: handleRemoveTargetCue,
													className: "sf-show-btn sf-show-btn-warn",
													children: "Delete Cue"
												})
											]
										}),
										import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-center gap-2",
											children: [
												import_jsx_runtime.jsx("span", { className: "text-[11px] font-bold text-[#8E9BB0] uppercase", children: "Audio Cue Action:" }),
												import_jsx_runtime.jsx("select", {
													className: "sf-show-select",
													style: { minWidth: "100px" },
													value: assignCh,
													onChange: function (e) { setAssignCh(Number(e.target.value)); },
													children: Array.from({ length: 24 }, function (_, ci) {
														var inp = inputsByCh[ci];
														return import_jsx_runtime.jsx("option", {
															value: ci,
															children: "Ch " + (ci + 1) + (inp ? " (" + inp.name + ")" : "")
														}, ci);
													})
												}),
												import_jsx_runtime.jsx("select", {
													className: "sf-show-select",
													value: assignSourceId,
													onChange: function (e) { setAssignSourceId(e.target.value); },
													children: [import_jsx_runtime.jsx("option", { value: "", children: "(Keep Current Source)" }, "")].concat(
														availableSources.map(function (srcOpt) {
															return import_jsx_runtime.jsx("option", {
																value: srcOpt.id,
																children: srcOpt.name + (srcOpt.isCustom ? " [Custom]" : "")
															}, srcOpt.id);
														})
													)
												}),
												import_jsx_runtime.jsx("input", {
													type: "number",
													className: "sf-show-input w-20",
													min: -60,
													max: 10,
													value: assignFaderDb,
													onChange: function (e) { setAssignFaderDb(Number(e.target.value)); },
													title: "Fader dB"
												}),
												import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: function () { setAssignMute(!assignMute); },
													className: "sf-show-toggle" + (!assignMute ? " is-on" : ""),
													children: assignMute ? "Muted" : "Unmuted"
												}),
												import_jsx_runtime.jsx("input", {
													type: "number",
													className: "sf-show-input w-20",
													min: -60,
													max: 10,
													value: assignM1Db,
													onChange: function (e) { setAssignM1Db(Number(e.target.value)); },
													title: "M1 Send dB"
												}),
												import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: function () { handleAssignAudio(false); },
													className: "sf-show-btn sf-show-btn-primary",
													children: "Apply to Cue"
												}),
												import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: function () { handleAssignAudio(true); },
													className: "sf-show-btn",
													children: "Remove Ch"
												})
											]
										})
									]
								}),

								// Song Stem Inserter & Room-Acoustic Mixing
								import_jsx_runtime.jsxs("div", {
									className: "sf-show-inset flex flex-wrap items-center gap-2",
									children: [
										import_jsx_runtime.jsxs("label", {
											className: "sf-show-btn cursor-pointer",
											children: [
												renderLucide("Upload", "w-3.5 h-3.5 text-[#22A7F0]"),
												"Upload Song Stems",
												import_jsx_runtime.jsx("input", {
													type: "file",
													multiple: true,
													accept: ".wav,.mp3,.ogg,.flac,audio/*",
													"data-testid": "show-stem-file-input",
													className: "hidden",
													onChange: handleStemFiles
												})
											]
										}),
										import_jsx_runtime.jsx("select", {
											className: "sf-show-select",
											value: selectedStemId,
											onChange: function (e) { setSelectedStemId(e.target.value); },
											children: [import_jsx_runtime.jsx("option", { value: "", children: "(Pick Library / Factory Stem)" }, "")].concat(
												availableSources.map(function (srcOpt) {
													return import_jsx_runtime.jsx("option", {
														value: srcOpt.id,
														children: srcOpt.name + " [" + srcOpt.category + "]"
													}, srcOpt.id);
												})
											)
										}),
										import_jsx_runtime.jsx("button", {
											type: "button",
											"data-testid": "show-stem-assign-cue",
											onClick: handleAssignLibraryStem,
											className: "sf-show-btn sf-show-btn-primary",
											children: "Insert Stem into Cue"
										}),
										import_jsx_runtime.jsxs("button", {
											type: "button",
											"data-testid": "show-stem-bounce",
											onClick: handleStemBounce,
											className: "sf-show-btn sf-show-btn-go",
											children: [renderLucide("Volume2", "w-3.5 h-3.5"), "Stem Mix & Room Bounce"]
										}),
										bounceStatus && import_jsx_runtime.jsx("span", {
											className: "text-[11px] sf-show-mono text-[#7DD3FC]",
											children: bounceStatus
										})
									]
								})
							]
						})
					]
				}),

				// 5. Patch & Bus Setup Summary
				tpl && import_jsx_runtime.jsxs("div", {
					"data-testid": "show-patch-summary",
					className: "sf-show-card flex flex-col gap-2",
					children: [
						import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: function () { setPatchOpen(!patchOpen); },
							className: "flex items-center justify-between text-left bg-transparent border-0 p-0 cursor-pointer text-[#E8EDF5]",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8E9BB0]",
									children: [
										renderSfIcon("mic", "w-3.5 h-3.5"),
										"Input Patch (" + tpl.inputs.length + ") & Output Buses (" + tpl.outputs.length + ")"
									]
								}),
								import_jsx_runtime.jsx("span", {
									className: "text-[11px] sf-show-mono text-[#7DD3FC]",
									children: patchOpen ? "Hide" : "Show"
								})
							]
						}),
						patchOpen && import_jsx_runtime.jsxs("div", {
							className: "flex flex-col gap-3 mt-1",
							children: [
								import_jsx_runtime.jsx("div", {
									className: "flex flex-wrap gap-1.5",
									children: tpl.outputs.map(function (out) {
										return import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-mono " + (out.bus === "LR" ? "sf-show-pill-ok" : (out.bus.indexOf("FX") === 0 ? "sf-show-pill-purple" : "sf-show-pill-blue")),
											children: out.bus + ": " + out.label + " (" + out.fader + " dB" + (out.delayMs ? " · " + out.delayMs + "ms" : "") + ")"
										}, out.bus);
									})
								}),
								import_jsx_runtime.jsx("div", {
									className: "sf-show-scroll",
									children: import_jsx_runtime.jsxs("table", {
										className: "sf-show-table",
										children: [
											import_jsx_runtime.jsx("thead", {
												children: import_jsx_runtime.jsxs("tr", {
													children: [
														import_jsx_runtime.jsx("th", { children: "Ch" }),
														import_jsx_runtime.jsx("th", { children: "Name" }),
														import_jsx_runtime.jsx("th", { children: "Cat" }),
														import_jsx_runtime.jsx("th", { children: "Mic Model" }),
														import_jsx_runtime.jsx("th", { children: "Source" }),
														import_jsx_runtime.jsx("th", { children: "Preamp / HPF" }),
														import_jsx_runtime.jsx("th", { children: "Sends (PRE/POST)" })
													]
												})
											}),
											import_jsx_runtime.jsx("tbody", {
												children: tpl.inputs.map(function (inp) {
													var meta = showMod.resolveMicMeta(inp.micId);
													var srcMeta = showMod.resolveSource(inp.sourceId);
													var sendKeys = inp.sends ? Object.keys(inp.sends) : [];
													return import_jsx_runtime.jsxs("tr", {
														children: [
															import_jsx_runtime.jsx("td", { className: "sf-show-mono", children: inp.ch + 1 }),
															import_jsx_runtime.jsx("td", { className: "font-semibold", children: inp.name }),
															import_jsx_runtime.jsx("td", {
																children: import_jsx_runtime.jsx("span", { className: catPillClass(inp.cat), children: inp.cat })
															}),
															import_jsx_runtime.jsxs("td", {
																className: "sf-show-mono",
																children: [
																	meta.resolvedId,
																	meta.usedFallback && import_jsx_runtime.jsx("span", {
																		className: "sf-show-pill sf-show-pill-amber ml-1",
																		title: "Fallback for " + meta.requestedId,
																		children: "FB:" + meta.requestedId
																	})
																]
															}),
															import_jsx_runtime.jsx("td", {
																children: srcMeta.source ? srcMeta.source.name : inp.sourceId
															}),
															import_jsx_runtime.jsx("td", {
																className: "sf-show-mono text-[#CBD5E1]",
																children: inp.gain + "dB" + (inp.phantom ? " +48V" : "") + (inp.hpf ? " HPF " + inp.hpfHz + "Hz" : "")
															}),
															import_jsx_runtime.jsx("td", {
																className: "flex flex-wrap gap-1",
																children: sendKeys.length > 0
																	? sendKeys.map(function (bk) {
																		var sCfg = inp.sends[bk];
																		return import_jsx_runtime.jsx("span", {
																			className: "sf-show-pill sf-show-mono " + (sCfg.pre ? "sf-show-pill-ok" : "sf-show-pill-purple"),
																			children: bk + ":" + sCfg.db + " " + (sCfg.pre ? "PRE" : "POST")
																		}, bk);
																	})
																	: "—"
															})
														]
													}, inp.ch);
												})
											})
										]
									})
								})
							]
						})
					]
				})
			]
		});
	}

	function ShowRpgOverlay() {
		var showMod = ns.show;
		var runner = showMod ? showMod.getRunner() : null;
		var stateHook = import_react.useState(runner ? runner.getState() : null);
		var runState = stateHook[0];
		var setRunState = stateHook[1];

		var minHook = import_react.useState(false);
		var minimized = minHook[0];
		var setMinimized = minHook[1];

		import_react.useEffect(function () {
			if (!runner) return undefined;
			setRunState(runner.getState());
			var unsub = runner.subscribe(function (st) {
				setRunState(st);
			});
			var unsubBus = null;
			if (ns.bus && typeof ns.bus.on === "function") {
				unsubBus = ns.bus.on("show:rpg", function () {
					setRunState(runner.getState());
				});
			}
			return function () {
				unsub();
				if (unsubBus) unsubBus();
			};
		}, [runner]);

		if (!runState) return null;
		var rpg = runState.rpg || {};
		var toasts = Array.isArray(rpg.toastQueue) ? rpg.toastQueue : [];
		var active = runState.status === "running" || runState.status === "paused" || toasts.length > 0;
		if (!active) return null;

		var topToast = toasts.length > 0 ? toasts[toasts.length - 1] : null;
		var objs = Array.isArray(rpg.objectives) ? rpg.objectives : [];
		var doneCount = objs.filter(function (o) { return o && o.done; }).length;
		var pttCh = (Array.isArray(rpg.pttChannels) && rpg.pttChannels.length > 0) ? rpg.pttChannels[0] : null;

		var handleDismiss = function () {
			if (topToast && runner && typeof runner.dismissToast === "function") {
				runner.dismissToast(topToast.id);
				return;
			}
			setMinimized(!minimized);
		};

		var isFullscreenShow = Boolean(ns.getCtx && ns.getCtx() && ns.getCtx().flow && ns.getCtx().flow.fullscreenShow);

		return import_jsx_runtime.jsxs("div", {
			className: "flex items-center gap-2",
			children: [
				import_jsx_runtime.jsxs("span", {
					className: "sf-show-pill sf-show-pill-purple sf-show-mono",
					title: rpg.statusText || "",
					children: [
						"LV " + (rpg.level || 1) + " · " + (rpg.xpEarned || 0) + " XP"
					]
				}),
				!isFullscreenShow && import_jsx_runtime.jsxs("div", {
					"data-testid": "rpg-objective-popup",
					className: "sf-rpg-overlay flex flex-col gap-2",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "flex items-center justify-between gap-2",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-1.5 min-w-0",
									children: [
										import_jsx_runtime.jsx("span", {
											className: phasePillClass(rpg.phase || runState.phase),
											children: rpg.phaseLabel || phaseLabel(runState.phase)
										}),
										import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-purple sf-show-mono",
											children: "LV " + (rpg.level || 1) + " · " + (rpg.xpEarned || 0) + " XP"
										})
									]
								}),
								import_jsx_runtime.jsx("button", {
									type: "button",
									"data-testid": "rpg-popup-dismiss",
									onClick: handleDismiss,
									className: "sf-show-btn text-[10px] px-2 py-0.5",
									title: topToast ? "Dismiss popup toast" : (minimized ? "Expand RPG HUD" : "Minimize RPG HUD"),
									children: topToast ? "Dismiss" : (minimized ? "Expand" : "Minimize")
								})
							]
						}),
						topToast && import_jsx_runtime.jsxs("div", {
							className: "sf-show-inset flex flex-col gap-0.5 border-[#22A7F0]",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "flex items-center justify-between gap-2 text-[11px] font-bold text-[#7DD3FC]",
									children: [
										import_jsx_runtime.jsx("span", { children: topToast.title }),
										topToast.xp > 0 && import_jsx_runtime.jsx("span", {
											className: "sf-show-pill sf-show-pill-ok sf-show-mono",
											children: "+" + topToast.xp + " XP"
										})
									]
								}),
								import_jsx_runtime.jsx("div", {
									className: "text-[11px] text-[#E8EDF5]",
									children: topToast.text
								})
							]
						}),
						!minimized && import_jsx_runtime.jsxs("div", {
							className: "flex flex-col gap-1.5",
							children: [
								import_jsx_runtime.jsx("div", {
									className: "text-[11px] text-[#CBD5E1] leading-snug",
									children: rpg.narratorLine || ""
								}),
								objs.length > 0 && import_jsx_runtime.jsxs("div", {
									className: "flex flex-col gap-1",
									children: [
										import_jsx_runtime.jsx("div", {
											className: "text-[10px] font-bold uppercase tracking-wider text-[#8E9BB0]",
											children: "Objectives (" + doneCount + "/" + objs.length + ")"
										}),
										objs.map(function (obj) {
											return import_jsx_runtime.jsxs("div", {
												className: "sf-rpg-obj" + (obj.done ? " is-done" : ""),
												children: [
													import_jsx_runtime.jsxs("span", {
														className: "flex items-center gap-1.5",
														children: [
															obj.done ? renderLucide("CircleCheck", "w-3 h-3 text-[#10B981]") : renderLucide("Circle", "w-3 h-3 text-[#64748B]"),
															import_jsx_runtime.jsx("span", { children: obj.text })
														]
													}),
													import_jsx_runtime.jsx("span", {
														className: "sf-show-mono text-[10px]",
														children: "+" + (obj.xp || 0)
													})
												]
											}, obj.id);
										})
									]
								}),
								pttCh && import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: function () { if (runner && typeof runner.togglePtt === "function") runner.togglePtt(pttCh.ch); },
									className: "sf-rpg-ptt-btn w-full justify-center text-[11px]" + (pttCh.keyed ? " is-live" : ""),
									children: [
										renderLucide("Radio", "w-3 h-3"),
										pttCh.name + " PTT: " + (pttCh.keyed ? "LIVE" : "MUTED")
									]
								})
							]
						})
					]
				})
			]
		});
	}

	if (typeof ns.registerHeaderWidget === "function") {
		ns.registerHeaderWidget({
			id: "show-rpg-hud",
			order: 20,
			Component: ShowRpgOverlay
		});
	}

	if (typeof ns.registerTab === "function") {
		ns.registerTab({
			id: "show",
			label: "Show Runner",
			order: 45,
			icon: "play",
			testId: "show-tab",
			Component: ShowPanel
		});
	}
})(SF);
