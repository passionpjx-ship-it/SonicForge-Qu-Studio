// src_web/14_Venue3D.js — Upgraded 3D Acoustic Venue & Stage Plot (SonicForge Qu Studio v2.2)
var SF = globalThis.SF = globalThis.SF || {};

(function initVenue3dStyles(ns) {
	if (typeof ns.injectCss !== "function") return;
	ns.injectCss("venue3d", [
		".sf-v3d-toggle{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:5px;border:1px solid #263044;background:#0D1017;color:#8E9BB0;font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;transition:border-color .15s,background .15s,color .15s}",
		".sf-v3d-toggle:hover{border-color:#22A7F0;color:#E8EDF5}",
		".sf-v3d-toggle.is-on{background:#132638;border-color:#22A7F0;color:#BAE6FD}",
		".sf-v3d-toggle.is-amber.is-on{background:#2A200E;border-color:#F59E0B;color:#FDE68A}",
		".sf-v3d-toggle.is-green.is-on{background:#0E261E;border-color:#10B981;color:#A7F3D0}",
		".sf-v3d-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:4px;background:rgba(12,14,18,0.88);border:1px solid #242C3D;font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#B8C4D8}",
		".sf-v3d-hud{background:rgba(11,14,20,0.96);border:1px solid #242D40;border-radius:7px;padding:8px 10px;display:flex;flex-direction:column;gap:7px}",
		".sf-v3d-hud.phase-soundcheck{border-color:rgba(245,158,11,0.55);box-shadow:inset 0 0 0 1px rgba(245,158,11,0.12)}",
		".sf-v3d-hud.phase-doors{border-color:rgba(251,191,36,0.45)}",
		".sf-v3d-hud.phase-show{border-color:rgba(34,167,240,0.55);box-shadow:inset 0 0 0 1px rgba(34,167,240,0.12)}",
		".sf-v3d-hud.phase-outro{border-color:rgba(167,139,250,0.5)}",
		".sf-v3d-hud.phase-completed{border-color:rgba(16,185,129,0.5)}",
		".sf-v3d-phase{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:4px;font-size:10px;font-weight:700;letter-spacing:.04em;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;border:1px solid #2C364A;background:#141923;color:#94A3B8;white-space:nowrap}",
		".sf-v3d-phase.is-soundcheck{background:#2B1F0A;border-color:#F59E0B;color:#FDE68A}",
		".sf-v3d-phase.is-doors{background:#291D0B;border-color:#FBBF24;color:#FEF3C7}",
		".sf-v3d-phase.is-show{background:#0D2436;border-color:#22A7F0;color:#7DD3FC}",
		".sf-v3d-phase.is-outro{background:#1F1836;border-color:#A78BFA;color:#DDD6FE}",
		".sf-v3d-phase.is-completed{background:#0D261D;border-color:#10B981;color:#A7F3D0}",
		".sf-v3d-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:4px 8px;border-radius:5px;border:1px solid #2A3448;background:#141924;color:#DCE4F0;font-size:10px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;white-space:nowrap;transition:border-color .15s,background .15s,color .15s}",
		".sf-v3d-btn:hover:not(:disabled){border-color:#22A7F0;color:#fff}",
		".sf-v3d-btn:disabled{opacity:.42;cursor:not-allowed}",
		".sf-v3d-btn.is-primary{background:#22A7F0;border-color:#7DD3FC;color:#08131D}",
		".sf-v3d-btn.is-primary:hover:not(:disabled){background:#38BDF8;color:#061019}",
		".sf-v3d-btn.is-amber{background:#2E2109;border-color:#F59E0B;color:#FDE68A}",
		".sf-v3d-btn.is-amber:hover:not(:disabled){background:#3F2D0B;color:#FFFBEB}",
		".sf-v3d-btn.is-green{background:#0D281F;border-color:#10B981;color:#A7F3D0}",
		".sf-v3d-mic-chip{display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:4px;border:1px solid #2A3448;background:#141924;color:#CBD5E1;font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;transition:border-color .15s,background .15s}",
		".sf-v3d-mic-chip.is-unread{border-color:rgba(245,158,11,0.55);background:rgba(46,33,9,0.75);color:#FDE68A}",
		".sf-v3d-mic-chip.is-read{border-color:rgba(16,185,129,0.65);background:rgba(13,40,31,0.8);color:#A7F3D0}",
		".sf-v3d-mic-chip.is-testing{border-color:#38BDF8;box-shadow:0 0 0 1px rgba(56,189,248,0.65);color:#FFFFFF}",
		".sf-v3d-fp-console{position:absolute;left:8px;right:8px;bottom:8px;z-index:20;background:rgba(9,12,18,0.9);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.34);border-radius:8px;padding:5px 7px;display:flex;flex-direction:column;gap:5px;box-shadow:0 10px 28px rgba(0,0,0,0.58)}",
		".sf-v3d-fp-hdr{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-v3d-fp-deck{display:grid;grid-template-columns:minmax(0,1.38fr) minmax(260px,1fr);gap:8px;align-items:stretch;min-height:134px}",
		".sf-v3d-fp-deck.is-screen-hidden{grid-template-columns:minmax(0,1fr)}",
		"@media (max-width:780px){.sf-v3d-fp-deck{grid-template-columns:1fr}}",
		".sf-v3d-fp-bank{display:flex;align-items:stretch;gap:5px;min-width:0;background:rgba(12,16,24,0.82);border:1px solid #1E283A;border-radius:6px;padding:4px 5px}",
		".sf-v3d-fp-strips{flex:1 1 auto;min-width:0;display:flex;gap:3px;overflow-x:auto;padding-bottom:1px}",
		".sf-v3d-fp-strip{min-width:44px;flex:1 0 44px;max-width:62px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:3px 2px;border-radius:5px;border:1px solid #242D40;background:linear-gradient(180deg,rgba(20,26,38,0.94),rgba(13,17,25,0.94));cursor:pointer;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;transition:border-color .15s,background .15s,box-shadow .18s}",
		".sf-v3d-fp-strip.is-selected{border-color:#10B981;background:linear-gradient(180deg,rgba(14,42,35,0.9),rgba(12,24,30,0.95));box-shadow:inset 0 0 0 1px rgba(16,185,129,0.32)}",
		".sf-v3d-fp-strip.is-scenario{border-color:#EF4444;box-shadow:0 0 0 1px rgba(239,68,68,0.55)}",
		".sf-v3d-fp-strip.is-hw-moving{border-color:#22D3EE!important;box-shadow:0 0 0 1px rgba(34,211,238,0.9),0 0 11px rgba(34,211,238,0.5)!important}",
		".sf-v3d-fp-bus-wrap{flex:0 0 80px;width:80px;border-left:1px solid #263247;padding-left:5px;display:flex;flex-direction:column}",
		".sf-v3d-fp-bus-wrap>.sf-v3d-fp-strip{max-width:none;width:100%;flex:1 1 auto}",
		".sf-v3d-fp-leds{display:flex;align-items:center;gap:2px;height:7px}",
		".sf-v3d-fp-led{width:5px;height:5px;border-radius:999px;background:#1A2232;border:1px solid #283449}",
		".sf-v3d-fp-led.is-clip{background:#EF4444;border-color:#FCA5A5;box-shadow:0 0 5px rgba(239,68,68,0.95)}",
		".sf-v3d-fp-led.is-fbk{background:#F59E0B;border-color:#FDE68A;box-shadow:0 0 5px rgba(245,158,11,0.9)}",
		".sf-v3d-fp-sel-btn{width:100%;padding:1px 0;border-radius:3px;font-size:8px;font-weight:800;letter-spacing:.04em;border:1px solid #2A3549;background:#111722;color:#64748B;cursor:pointer;line-height:1.15}",
		".sf-v3d-fp-sel-btn.is-on{background:#10B981;border-color:#6EE7B7;color:#052016;box-shadow:0 0 6px rgba(16,185,129,0.65)}",
		".sf-v3d-fp-fader-row{display:flex;align-items:center;justify-content:center;gap:3px;height:76px;width:100%;padding:1px 0}",
		".sf-v3d-fp-ticks{position:relative;height:76px;width:12px;font-size:6.5px;line-height:1;color:#52617A;text-align:right;user-select:none;pointer-events:none}",
		".sf-v3d-fp-ticks>span{position:absolute;right:0;transform:translateY(50%)}",
		".sf-v3d-fp-fader-well{position:relative;width:14px;height:76px;background:linear-gradient(180deg,#06090F,#0C111B);border:1px solid #2B364B;border-radius:3px;cursor:ns-resize;touch-action:none;user-select:none}",
		".sf-v3d-fp-fader-slot{position:absolute;left:50%;top:4px;bottom:4px;width:2px;transform:translateX(-50%);background:#1A2333;border-radius:2px}",
		".sf-v3d-fp-fader-fill{position:absolute;left:1px;right:1px;bottom:0;border-radius:2px;background:rgba(34,167,240,0.28);pointer-events:none}",
		".sf-v3d-fp-fader-fill.is-bus{background:rgba(245,158,11,0.3)}",
		".sf-v3d-fp-cap{position:absolute;left:-2px;right:-2px;height:10px;border-radius:2px;background:linear-gradient(180deg,#E2E8F0 0%,#94A3B8 46%,#475569 54%,#CBD5E1 100%);border:1px solid #0F172A;box-shadow:0 1px 3px rgba(0,0,0,0.85);pointer-events:none;transition:bottom 60ms linear}",
		".sf-v3d-fp-cap::after{content:\"\";position:absolute;left:1px;right:1px;top:50%;height:1px;margin-top:-0.5px;background:#0F172A}",
		".sf-v3d-fp-cap.is-bus{background:linear-gradient(180deg,#FEF3C7 0%,#F59E0B 48%,#B45309 55%,#FDE68A 100%)}",
		".sf-v3d-fp-cap.is-dragging{transition:none;box-shadow:0 0 0 1px rgba(56,189,248,0.85),0 2px 5px rgba(0,0,0,0.9)}",
		".sf-v3d-fp-meter{width:5px;height:76px;background:#05070C;border:1px solid #1C2536;border-radius:2px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;pointer-events:none}",
		".sf-v3d-fp-pill{padding:1px 5px;border-radius:4px;font-size:9px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;border:1px solid #263247;background:#111722;color:#8E9BB0;cursor:pointer;white-space:nowrap}",
		".sf-v3d-fp-pill:hover{border-color:#38BDF8;color:#E2E8F0}",
		".sf-v3d-fp-pill.is-on{background:#0D2436;border-color:#22A7F0;color:#7DD3FC}",
		".sf-v3d-fp-bus-pills{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px;width:100%}",
		".sf-v3d-fp-bus-pill{padding:1px 2px;border-radius:3px;font-size:7.5px;font-weight:700;border:1px solid #273247;background:#0F141F;color:#94A3B8;cursor:pointer;text-align:center;line-height:1.15}",
		".sf-v3d-fp-bus-pill.is-on{background:#2E2109;border-color:#F59E0B;color:#FDE68A}",
		".sf-v3d-fp-proc{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:4px 6px;border-radius:5px;background:rgba(9,11,16,0.88);border:1px solid #222B3C;font-size:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#CBD5E1}",
		".sf-v3d-fp-proc-rect{display:flex;flex-direction:column;gap:4px;padding:5px 7px;border-radius:6px;background:#060910;border:1px solid #243249;font-size:9.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#CBD5E1;box-shadow:inset 0 1px 12px rgba(0,0,0,0.7);min-width:0;overflow:hidden}",
		".sf-v3d-fp-proc-rect.is-screen-pulse{animation:sfV3dScreenPulse .6s ease-out}",
		".sf-v3d-fp-lcd-tabs{display:flex;align-items:center;gap:2px;background:#0B101A;border:1px solid #1C273B;border-radius:4px;padding:1px}",
		".sf-v3d-fp-lcd-tab{flex:1 1 0;padding:1.5px 4px;border-radius:3px;font-size:8.5px;font-weight:700;color:#7D8DA6;background:transparent;border:none;cursor:pointer;white-space:nowrap;text-align:center}",
		".sf-v3d-fp-lcd-tab:hover{color:#E2E8F0}",
		".sf-v3d-fp-lcd-tab.is-on{background:#133046;color:#7DD3FC;box-shadow:inset 0 0 0 1px rgba(56,189,248,0.45)}",
		".sf-v3d-fp-gbf-badge{display:inline-flex;align-items:center;gap:3px;padding:1px 5px;border-radius:4px;font-size:8.5px;font-weight:700;border:1px solid #10B981;background:#0B261E;color:#A7F3D0;white-space:nowrap}",
		".sf-v3d-fp-gbf-badge.is-warn{border-color:#F59E0B;background:#2C1F08;color:#FDE68A}",
		".sf-v3d-fp-gbf-badge.is-ring{border-color:#F87171;background:#450A0A;color:#FEE2E2;animation:sfV3dRingPulse .9s ease-in-out infinite}",
		".sf-v3d-fp-gbf-badge.is-closed-loop{border-color:#38BDF8;background:#082F49;color:#BAE6FD}",
		".sf-v3d-fp-range{height:10px;accent-color:#38BDF8;cursor:pointer;min-width:0}",
		".sf-v3d-fp-geq{display:flex;align-items:stretch;gap:1px;height:44px;padding:3px 2px;background:#04070D;border:1px solid #1C273B;border-radius:4px}",
		".sf-v3d-fp-geq-col{flex:1 1 0;min-width:0;position:relative;display:flex;flex-direction:column;justify-content:center;cursor:pointer;border:none;background:transparent;padding:0}",
		".sf-v3d-fp-geq-col::before{content:\"\";position:absolute;left:0;right:0;top:50%;height:1px;background:#1E293B}",
		".sf-v3d-fp-geq-col.is-ring{background:rgba(239,68,68,0.22);animation:sfV3dRingPulse .9s ease-in-out infinite}",
		".sf-v3d-fb-marker{animation:sfV3dFbLine .85s ease-in-out infinite}",
		"@keyframes sfV3dFbLine{0%,100%{opacity:1}50%{opacity:.28}}",
		"@keyframes sfV3dRingPulse{0%,100%{box-shadow:0 0 0 0 rgba(248,113,113,0.7)}50%{box-shadow:0 0 0 2px rgba(248,113,113,0.18),0 0 8px rgba(239,68,68,0.65)}}",
		"@keyframes sfV3dScreenPulse{0%{border-color:#22D3EE;box-shadow:0 0 0 2px rgba(34,211,238,0.6),inset 0 1px 12px rgba(0,0,0,0.7)}100%{border-color:#243249;box-shadow:inset 0 1px 12px rgba(0,0,0,0.7)}}",
		"@keyframes sfV3dCountdownPop{0%{transform:scale(0.88);opacity:.72}100%{transform:scale(1);opacity:1}}",
		".sf-v3d-tr-hud{position:absolute;top:10px;right:10px;z-index:25;display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:calc(100% - 20px);pointer-events:none}",
		".sf-v3d-fp-obj-popup{width:300px;max-width:100%;max-height:100%;min-height:0;overflow:hidden;background:rgba(10,14,22,0.88);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.38);border-radius:8px;padding:7px 9px;color:#E8EDF5;box-shadow:0 10px 26px rgba(0,0,0,0.55);pointer-events:auto;display:flex;flex-direction:column;gap:6px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}",
		".sf-v3d-fp-obj-popup.phase-soundcheck{border-color:rgba(245,158,11,0.58)}",
		".sf-v3d-fp-obj-popup.phase-doors{border-color:rgba(251,191,36,0.52)}",
		".sf-v3d-fp-obj-popup.phase-show{border-color:rgba(16,185,129,0.52)}",
		".sf-v3d-fp-obj-popup.phase-outro{border-color:rgba(167,139,250,0.52)}",
		".sf-v3d-fp-obj-body{display:flex;flex-direction:column;gap:5px;flex:1 1 auto;min-height:0;overflow-y:auto;padding-right:1px}",
		".sf-v3d-fp-obj-body>*{flex-shrink:0}",
		".sf-v3d-fp-obj-narrator{background:rgba(15,34,56,0.86);border:1px solid rgba(56,189,248,0.42);border-left:3px solid #38BDF8;border-radius:5px;padding:5px 7px;font-size:10.5px;line-height:1.32;color:#E0F2FE}",
		".sf-v3d-fp-obj-prep{background:rgba(46,33,9,0.74);border:1px solid rgba(245,158,11,0.48);border-radius:5px;padding:4px 6px;display:flex;flex-direction:column;gap:3px;font-size:9.5px;line-height:1.25;color:#FEF3C7}",
		".sf-v3d-fp-obj-prep-chip{display:flex;align-items:center;gap:4px;padding:2px 5px;border-radius:4px;background:rgba(12,16,24,0.72);border:1px solid rgba(245,158,11,0.3);color:#FDE68A;font-size:9px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
		".sf-v3d-fp-obj-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 6px;border-radius:4px;background:rgba(13,18,28,0.86);border:1px solid #1E293B;font-size:9.5px;line-height:1.25;color:#CBD5E1}",
		".sf-v3d-fp-obj-row.is-done{background:rgba(13,38,29,0.84);border-color:rgba(16,185,129,0.48);color:#A7F3D0}",
		".sf-v3d-fp-xp-pill{display:inline-flex;align-items:center;padding:1.5px 6px;border-radius:999px;font-size:9px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;border:1px solid rgba(139,92,246,0.52);background:rgba(139,92,246,0.18);color:#DDD6FE;white-space:nowrap}",
		".sf-v3d-countdown-backdrop{position:absolute;inset:0;z-index:35;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,8,14,0.62);backdrop-filter:blur(4px);pointer-events:auto}",
		".sf-v3d-countdown-card{width:min(420px,calc(100% - 24px));background:rgba(10,14,22,0.95);border:2px solid #F59E0B;border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;box-shadow:0 0 0 4px rgba(245,158,11,0.18),0 18px 44px rgba(0,0,0,0.75);color:#E8EDF5}",
		".sf-v3d-countdown-card.is-go{border-color:#10B981;box-shadow:0 0 0 4px rgba(16,185,129,0.24),0 18px 44px rgba(0,0,0,0.75)}",
		".sf-v3d-countdown-ring{width:84px;height:84px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:3px solid #F59E0B;background:radial-gradient(circle,rgba(245,158,11,0.26),rgba(10,14,22,0.96));box-shadow:0 0 24px rgba(245,158,11,0.45);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:40px;font-weight:900;color:#FEF3C7;line-height:1}",
		".sf-v3d-countdown-ring.is-go{border-color:#10B981;background:radial-gradient(circle,rgba(16,185,129,0.34),rgba(10,14,22,0.96));box-shadow:0 0 28px rgba(16,185,129,0.62);font-size:30px;color:#A7F3D0}",
		".sf-v3d-countdown-num-anim{animation:sfV3dCountdownPop .25s ease-out}",
		".sf-v3d-countdown-prep{width:100%;background:rgba(15,34,56,0.86);border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:8px 10px;text-align:left;font-size:11px;line-height:1.35;color:#E0F2FE}",
		".sf-v3d-fullscreen{position:fixed!important;inset:0!important;z-index:9999!important;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important;border-radius:0!important;overflow-y:auto!important;background:#0B0E14!important;padding:12px!important;display:flex!important;flex-direction:column!important}",
		".sf-v3d-softkey-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px 6px;border-radius:5px;background:rgba(9,11,16,0.9);border:1px solid #222B3C}",
		".sf-v3d-softkey-btn{display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:4px;border:1px solid #2A3448;background:#141924;color:#CBD5E1;font-size:10px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;transition:border-color .15s,background .15s,color .15s}",
		".sf-v3d-softkey-btn:hover{border-color:#22A7F0;color:#fff}",
		".sf-v3d-softkey-btn.is-active{background:#0D2436;border-color:#38BDF8;color:#7DD3FC;box-shadow:0 0 0 1px rgba(56,189,248,0.45)}",
		".sf-v3d-scenario-alert{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:5px;background:rgba(127,29,29,0.9);border:1px solid #F87171;color:#FEE2E2;font-size:10px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 4px 12px rgba(0,0,0,0.45)}"
	].join("\n"));
})(SF);

function detectSoftwareGl() {
	try {
		const gl = document.createElement("canvas").getContext("webgl2");
		if (!gl) return true;
		const ext = gl.getExtension("WEBGL_debug_renderer_info");
		const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
		const gpu = String(gl.getParameter(param));
		gl.getExtension("WEBGL_lose_context")?.loseContext();
		return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
	} catch {
		return true;
	}
}

function v3dClamp(v, lo, hi) {
	return v < lo ? lo : v > hi ? hi : v;
}

function v3dFmtHz(hz) {
	if (typeof formatHz === "function") return formatHz(hz);
	const n = Number(hz) || 0;
	return n >= 1000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)} kHz` : `${Math.round(n)} Hz`;
}

function v3dSplToRgb(spl, minDb, maxDb) {
	const span = Math.max(8, maxDb - minDb);
	const t = v3dClamp((spl - minDb) / span, 0, 1);
	// Perceptual thermal-audio ramp: deep indigo -> cyan -> emerald -> amber -> crimson
	const stops = [
		[0.0, [16, 26, 58]],
		[0.25, [14, 116, 178]],
		[0.5, [16, 185, 129]],
		[0.75, [245, 158, 11]],
		[1.0, [229, 57, 53]]
	];
	for (let i = 0; i < stops.length - 1; i++) {
		const s0 = stops[i];
		const s1 = stops[i + 1];
		if (t >= s0[0] && t <= s1[0]) {
			const f = (t - s0[0]) / (s1[0] - s0[0]);
			return [
				Math.round(s0[1][0] + (s1[1][0] - s0[1][0]) * f),
				Math.round(s0[1][1] + (s1[1][1] - s0[1][1]) * f),
				Math.round(s0[1][2] + (s1[1][2] - s0[1][2]) * f)
			];
		}
	}
	return [229, 57, 53];
}

function v3dColorForBus(bus) {
	const b = String(bus || "LR");
	if (b === "LR") return 0x22a7f0;
	if (b.startsWith("M") && !b.startsWith("MTX")) return 0xf59e0b;
	if (b.startsWith("MTX")) return 0x10b981;
	if (b.startsWith("GRP")) return 0x60a5fa;
	return 0xa78bfa;
}

function v3dColorForCat(cat) {
	switch (cat) {
		case "vox": return 0x22a7f0;
		case "drums": return 0xf59e0b;
		case "bass": return 0xa78bfa;
		case "inst": return 0x10b981;
		case "fx": return 0xf472b6;
		default: return 0x94a3b8;
	}
}

function v3dAimBasis(aim) {
	const az = (((aim && typeof aim.az === "number") ? aim.az : 0) * Math.PI) / 180;
	const el = (((aim && typeof aim.el === "number") ? aim.el : 0) * Math.PI) / 180;
	const cosEl = Math.cos(el);
	const dir = new Vector3(Math.sin(az) * cosEl, Math.sin(el), Math.cos(az) * cosEl).normalize();
	const right = new Vector3(Math.cos(az), 0, -Math.sin(az)).normalize();
	const up = new Vector3().crossVectors(dir, right).normalize();
	return { dir, right, up };
}

function v3dBuildDispersionConeGeo(horizDeg, vertDeg, length) {
	const len = Math.max(1.2, length);
	const hRad = (v3dClamp(horizDeg || 80, 12, 130) * Math.PI) / 180;
	const vRad = (v3dClamp(vertDeg || 45, 10, 110) * Math.PI) / 180;
	const rTop = 0.14;
	const rH = v3dClamp(Math.tan(hRad * 0.5) * len, 0.35, len * 1.15);
	const rV = v3dClamp(Math.tan(vRad * 0.5) * len, 0.25, len * 0.95);
	// Open-ended unit cylinder deformed into an elliptical dispersion frustum
	const geo = new CylinderGeometry(1, 1, len, 24, 1, true);
	const posAttr = geo.attributes.position;
	for (let i = 0; i < posAttr.count; i++) {
		const vx = posAttr.getX(i);
		const vy = posAttr.getY(i);
		const vz = posAttr.getZ(i);
		const t = (len * 0.5 - vy) / len;
		posAttr.setXYZ(i, vx * (rTop + (rH - rTop) * t), vy, vz * (rTop + (rV - rTop) * t));
	}
	posAttr.needsUpdate = true;
	geo.computeVertexNormals();
	return geo;
}

function v3dPaintHeatmapCanvas(canvas, splGrid) {
	const ctx2d = canvas.getContext("2d");
	if (!ctx2d || !splGrid || !Array.isArray(splGrid.grid)) return;
	const cw = canvas.width;
	const ch = canvas.height;
	const img = ctx2d.createImageData(cw, ch);
	const data = img.data;
	const rows = splGrid.rows;
	const cols = splGrid.cols;
	const grid = splGrid.grid;
	const minDb = splGrid.minDb;
	const maxDb = splGrid.maxDb;
	for (let py = 0; py < ch; py++) {
		const gy = (py / Math.max(1, ch - 1)) * (rows - 1);
		const r0 = Math.floor(gy);
		const r1 = Math.min(rows - 1, r0 + 1);
		const fy = gy - r0;
		for (let px = 0; px < cw; px++) {
			const gx = (px / Math.max(1, cw - 1)) * (cols - 1);
			const c0 = Math.floor(gx);
			const c1 = Math.min(cols - 1, c0 + 1);
			const fx = gx - c0;
			const v00 = grid[r0][c0];
			const v10 = grid[r0][c1];
			const v01 = grid[r1][c0];
			const v11 = grid[r1][c1];
			const top = v00 + (v10 - v00) * fx;
			const bot = v01 + (v11 - v01) * fx;
			const val = top + (bot - top) * fy;
			const rgb = v3dSplToRgb(val, minDb, maxDb);
			const idx = (py * cw + px) * 4;
			data[idx] = rgb[0];
			data[idx + 1] = rgb[1];
			data[idx + 2] = rgb[2];
			data[idx + 3] = 175;
		}
	}
	ctx2d.putImageData(img, 0, 0);
}

function v3dResolveListenerCoords(sceneObj, listenerKey) {
	const r = (sceneObj && sceneObj.room) || { l: 18, w: 12, h: 5.5 };
	const l = r.l || 18;
	const h = r.h || 5.5;
	if (listenerKey && typeof listenerKey === "object" && typeof listenerKey.x === "number") {
		return {
			x: listenerKey.x,
			y: typeof listenerKey.y === "number" ? listenerKey.y : 1.65,
			z: typeof listenerKey.z === "number" ? listenerKey.z : l * 0.2,
			yaw: typeof listenerKey.yaw === "number" ? listenerKey.yaw : 0
		};
	}
	const key = String(listenerKey || "foh");
	const presets = (sceneObj && sceneObj.listeners) || {};
	if (presets[key]) return presets[key];
	if (key === "wedge") return { x: 0, y: 2.5, z: -l * 0.5 + 4.0, yaw: Math.PI };
	if (key === "balcony") return { x: 0, y: Math.min(h - 1.1, Math.max(2.6, h * 0.56)), z: l * 0.5 - Math.min(2.0, l * 0.14), yaw: 0 };
	return { x: 0, y: 1.65, z: l * 0.5 - Math.min(3.6, l * 0.25), yaw: 0 };
}

function v3dDisposeObjectTree(root, protectedTextures) {
	const geos = new Set();
	const mats = new Set();
	const texs = new Set();
	root.traverse((obj) => {
		if (obj.geometry && typeof obj.geometry.dispose === "function") geos.add(obj.geometry);
		if (obj.material) {
			const list = Array.isArray(obj.material) ? obj.material : [obj.material];
			for (let i = 0; i < list.length; i++) {
				const m = list[i];
				if (!m) continue;
				mats.add(m);
				if (m.map && typeof m.map.dispose === "function" && (!protectedTextures || !protectedTextures.has(m.map))) {
					texs.add(m.map);
				}
			}
		}
	});
	while (root.children.length > 0) root.remove(root.children[0]);
	texs.forEach((t) => t.dispose());
	mats.forEach((m) => m.dispose());
	geos.forEach((g) => g.dispose());
}

function v3dGetActiveInputIndices() {
	if (SF.patch && typeof SF.patch.getActiveInputs === "function") {
		const list = SF.patch.getActiveInputs();
		if (Array.isArray(list)) {
			return list.filter((n) => typeof n === "number" && n >= 0 && n < 24);
		}
	}
	if (SF.patch && typeof SF.patch.isInputActive === "function") {
		const out = [];
		for (let i = 0; i < 24; i++) {
			if (SF.patch.isInputActive(i)) out.push(i);
		}
		return out;
	}
	const out = [];
	for (let i = 0; i < 24; i++) out.push(i);
	return out;
}

function v3dFindMicEntry(micList, stripIdx) {
	if (!Array.isArray(micList)) return null;
	return micList.find((m) => m && m.stripId === stripIdx) || null;
}

function v3dGetMicMeta(micId) {
	const ac = SF.acoustics || null;
	if (!ac || !ac.MICS || !micId) return null;
	return ac.MICS[micId] || null;
}

function v3dIsWornMic(micId) {
	const meta = v3dGetMicMeta(micId);
	return Boolean(meta && meta.worn);
}

function v3dGetWornPosition(micId) {
	const meta = v3dGetMicMeta(micId);
	if (!meta || !meta.worn) return null;
	return meta.wornPosition || "chest";
}

function v3dShouldRenderPerformer(cat, micId) {
	if (v3dIsWornMic(micId)) return true;
	if (micId === "pzm_boundary") return false;
	return cat === "vox" || cat === "bass" || cat === "inst";
}

function v3dFormatCountdown(sec) {
	const s = Math.max(0, Math.floor(Number(sec) || 0));
	const m = Math.floor(s / 60);
	const rem = s % 60;
	return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function v3dResolveShowPhase(showState) {
	if (!showState) return "idle";
	if (showState.phase) return String(showState.phase);
	if (showState.status === "completed") return "completed";
	if (showState.currentCue && showState.currentCue.phase) return String(showState.currentCue.phase);
	if (showState.status === "running" || showState.status === "paused") return "show";
	return "idle";
}

function v3dGetPhaseMeta(phase) {
	switch (phase) {
		case "soundcheck":
			return { key: "soundcheck", label: "SOUND CHECK", cls: "is-soundcheck" };
		case "doors":
			return { key: "doors", label: "DOORS OPEN", cls: "is-doors" };
		case "show":
			return { key: "show", label: "LIVE CUE", cls: "is-show" };
		case "outro":
			return { key: "outro", label: "OUTRO", cls: "is-outro" };
		case "completed":
			return { key: "completed", label: "SHOW DONE", cls: "is-completed" };
		default:
			return { key: "idle", label: "STANDBY", cls: "" };
	}
}

function v3dGetPhaseLighting(phase) {
	switch (phase) {
		case "soundcheck":
			// Bright cool work lights for pre-doors line check
			return {
				hemiSky: 0xcde4ff,
				hemiGround: 0x334155,
				hemiIntensity: 1.38,
				keyColor: 0xe6f2ff,
				keyIntensity: 1.55,
				rimColor: 0x7dd3fc,
				rimIntensity: 0.95,
				bg: 0x101722,
				fogDensity: 0.008,
				exposure: 1.16,
				beamIntensity: 0.0
			};
		case "doors":
			// Warm golden house wash during walk-in
			return {
				hemiSky: 0xfde68a,
				hemiGround: 0x3b2a1a,
				hemiIntensity: 1.08,
				keyColor: 0xffd180,
				keyIntensity: 1.28,
				rimColor: 0xf59e0b,
				rimIntensity: 0.58,
				bg: 0x120f0d,
				fogDensity: 0.011,
				exposure: 1.08,
				beamIntensity: 0.075
			};
		case "show":
			// Dramatic dimmed house with bright aimed stage spotlight beams
			return {
				hemiSky: 0x475e8a,
				hemiGround: 0x0c0e14,
				hemiIntensity: 0.42,
				keyColor: 0xc7d2fe,
				keyIntensity: 0.46,
				rimColor: 0x38bdf8,
				rimIntensity: 0.92,
				bg: 0x06080d,
				fogDensity: 0.014,
				exposure: 1.02,
				beamIntensity: 0.22
			};
		case "outro":
			// Slightly lifted warm house with soft stage beams
			return {
				hemiSky: 0x7c6f64,
				hemiGround: 0x141210,
				hemiIntensity: 0.62,
				keyColor: 0xfcd34d,
				keyIntensity: 0.72,
				rimColor: 0x60a5fa,
				rimIntensity: 0.65,
				bg: 0x0a0b10,
				fogDensity: 0.012,
				exposure: 1.05,
				beamIntensity: 0.14
			};
		default:
			return {
				hemiSky: 0x88b4e6,
				hemiGround: 0x1a1e26,
				hemiIntensity: 0.95,
				keyColor: 0xffedd5,
				keyIntensity: 1.3,
				rimColor: 0x38bdf8,
				rimIntensity: 0.72,
				bg: 0x0b0e14,
				fogDensity: 0.011,
				exposure: 1.08,
				beamIntensity: 0.0
			};
	}
}

function v3dIsFirstPersonPreset(preset) {
	return preset === "foh" || preset === "wedge" || preset === "balcony";
}

function v3dCreateCrowdAgents(slots, doors, opts) {
	const list = Array.isArray(slots) ? slots : [];
	const doorList = (Array.isArray(doors) && doors.length > 0) ? doors : [{ x: -3.2, z: 7.5 }, { x: 3.2, z: 7.5 }];
	const maxCount = (opts && typeof opts.maxCount === "number") ? Math.min(opts.maxCount, list.length) : list.length;
	const seatedAudience = Boolean(opts && opts.seatedAudience);
	const stagger = Boolean(opts && opts.stagger);
	const startSeated = Boolean(opts && opts.startSeated);
	const targetH = seatedAudience ? 1.18 : 1.62;
	const agents = [];
	for (let i = 0; i < maxCount; i++) {
		const raw = list[i];
		const sx = Array.isArray(raw) ? raw[0] : (raw && typeof raw.x === "number" ? raw.x : 0);
		const sz = Array.isArray(raw) ? raw[1] : (raw && typeof raw.z === "number" ? raw.z : 0);
		const jx = Math.sin(i * 12.9898) * 0.14;
		const jz = Math.cos(i * 78.233) * 0.14;
		const seatPos = { x: sx + jx, z: sz + jz };
		const door = doorList[i % doorList.length];
		const doorPos = { x: door.x + ((i % 3) - 1) * 0.28, z: door.z };
		const progress = startSeated ? 1 : 0;
		const pos = startSeated
			? { x: seatPos.x, y: targetH * 0.5, z: seatPos.z }
			: { x: doorPos.x, y: 1.62 * 0.5, z: doorPos.z };
		agents.push({
			id: i,
			doorPos,
			seatPos,
			pos,
			progress,
			walkPhase: (i * 0.73) % (Math.PI * 2),
			seated: startSeated,
			isCrew: i < 4,
			speed: 0.22 + (i % 5) * 0.04,
			delaySec: stagger ? (i % 10) * 0.25 : 0
		});
	}
	return agents;
}

function v3dStepCrowdAgents(agents, dtSec, phase, opts) {
	if (!Array.isArray(agents)) return [];
	const dt = Math.min(0.25, Math.max(0, Number(dtSec) || 0));
	const seatedAudience = Boolean(opts && opts.seatedAudience);
	const energy = v3dClamp(Number((opts && opts.energy) ?? 0.25), 0, 1);
	const simTime = Number((opts && opts.time) ?? 0);
	const seatedH = seatedAudience ? 1.18 : 1.62;
	const walkH = 1.62;

	for (let i = 0; i < agents.length; i++) {
		const a = agents[i];
		if (!a || !a.doorPos || !a.seatPos) continue;
		if (!a.pos) a.pos = { x: a.doorPos.x, y: walkH * 0.5, z: a.doorPos.z };

		if (phase === "doors") {
			if (a.delaySec > 0) {
				a.delaySec = Math.max(0, a.delaySec - dt);
				a.pos.x = a.doorPos.x;
				a.pos.z = a.doorPos.z;
				a.pos.y = walkH * 0.5;
				a.seated = false;
				continue;
			}
			if (!a.seated && a.progress < 1) {
				a.progress = Math.min(1, a.progress + (a.speed || 0.25) * dt);
				a.walkPhase = ((a.walkPhase || 0) + dt * 9.0) % (Math.PI * 2);
				const t = v3dClamp(a.progress, 0, 1);
				// Walk down aisle first, then turn laterally into assigned seat
				const aisleX = a.doorPos.x * 0.35;
				if (t < 0.65) {
					const u = t / 0.65;
					a.pos.x = a.doorPos.x + (aisleX - a.doorPos.x) * u;
					a.pos.z = a.doorPos.z + (a.seatPos.z - a.doorPos.z) * u;
				} else {
					const u = (t - 0.65) / 0.35;
					a.pos.x = aisleX + (a.seatPos.x - aisleX) * u;
					a.pos.z = a.seatPos.z;
				}
				const strideBob = Math.abs(Math.sin(a.walkPhase)) * 0.065;
				if (a.progress >= 1) {
					a.seated = true;
					a.pos.x = a.seatPos.x;
					a.pos.z = a.seatPos.z;
					a.pos.y = seatedH * 0.5;
				} else {
					a.pos.y = walkH * 0.5 + strideBob;
				}
			} else {
				a.seated = true;
				a.pos.x = a.seatPos.x;
				a.pos.z = a.seatPos.z;
				a.pos.y = seatedH * 0.5;
			}
		} else if (phase === "soundcheck") {
			// Only small tech/stage crew in room during soundcheck
			a.seated = false;
			const sway = a.isCrew ? Math.sin(simTime * 1.4 + i) * 0.06 : 0;
			a.pos.x = a.seatPos.x * 0.4 + sway;
			a.pos.z = Math.max(a.seatPos.z, 1.5);
			a.pos.y = walkH * 0.5;
		} else if (phase === "show" || phase === "outro" || phase === "completed") {
			a.progress = 1;
			a.seated = true;
			const sway = Math.sin(simTime * 2.4 + i * 1.37) * (0.02 + energy * 0.035);
			a.pos.x = a.seatPos.x + sway;
			a.pos.z = a.seatPos.z;
			a.pos.y = seatedH * 0.5 + Math.abs(sway) * 0.35;
		} else {
			a.progress = 1;
			a.seated = true;
			a.pos.x = a.seatPos.x;
			a.pos.z = a.seatPos.z;
			a.pos.y = seatedH * 0.5;
		}
	}
	return agents;
}

function v3dGetActiveScenarioHighlight(scenariosState, fallbackScenario) {
	const activeRaw = (scenariosState && Array.isArray(scenariosState.active)) ? scenariosState.active : [];
	const list = activeRaw.map((entry) => (typeof entry === "string" ? { id: entry, title: entry } : entry)).filter(Boolean);
	if (list.length === 0 && fallbackScenario) {
		if (typeof fallbackScenario === "string") list.push({ id: fallbackScenario, title: fallbackScenario });
		else if (typeof fallbackScenario === "object" && fallbackScenario.id && !fallbackScenario.resolved) list.push(fallbackScenario);
	}
	const offendingChs = new Set();
	const offendingBuses = new Set();
	const offendingSpeakers = new Set();
	for (let i = 0; i < list.length; i++) {
		const sc = list[i];
		const sid = String(sc.id || "");
		if (typeof sc.ch === "number" && sc.ch >= 0 && sc.ch < 24) offendingChs.add(sc.ch);
		if (sc.bus) offendingBuses.add(String(sc.bus));
		if (sc.speakerId) offendingSpeakers.add(String(sc.speakerId));
		if (sid === "feedback_wedge_ring") {
			offendingBuses.add("M1");
			if (offendingChs.size === 0) offendingChs.add(0);
		} else if (sid === "delay_tower_echo") {
			offendingBuses.add("MTX1");
		} else if (sid === "gain_staging_clip" || sid === "lav_chest_mud" || sid === "hot_mic_backstage") {
			if (offendingChs.size === 0) offendingChs.add(0);
		}
	}
	return {
		activeList: list,
		primary: list[0] || null,
		offendingChs,
		offendingBuses,
		offendingSpeakers
	};
}

var V3D_SOFTKEY_ITEMS = [
	{ key: 1, action: "go_next", label: "SK1 GO" },
	{ key: 2, action: "next_phase", label: "SK2 Next Phase" },
	{ key: 3, action: "prev_cue", label: "SK3 Prev" },
	{ key: 4, action: "toggle_pause", label: "SK4 Pause" },
	{ key: 5, action: "check_next", label: "SK5 Place/Check" },
	{ key: 6, action: "toggle_ptt", label: "SK6 PTT" }
];

function v3dPickAndDragTarget(opts) {
	const o = opts || {};
	const sceneObj = o.scene || {};
	const room = sceneObj.room || { l: 18, w: 12, h: 5.5 };
	const halfW = Math.max(2, (Number(room.w) || 12) * 0.5 - 0.35);
	const halfL = Math.max(2, (Number(room.l) || 18) * 0.5 - 0.35);
	const rayOrigin = o.rayOrigin || { x: 0, y: 10, z: 10 };
	const rawDir = o.rayDir || { x: 0, y: -1, z: 0 };
	const dLen = Math.hypot(rawDir.x || 0, rawDir.y || 0, rawDir.z || 0) || 1;
	const rayDir = {
		x: (rawDir.x || 0) / dLen,
		y: (rawDir.y || 0) / dLen,
		z: (rawDir.z || 0) / dLen
	};

	if (o.target && typeof o.target === "object") {
		const tgt = o.target;
		const planeY = typeof o.planeY === "number"
			? o.planeY
			: (tgt.pos && typeof tgt.pos.y === "number" ? tgt.pos.y : 1.5);
		if (Math.abs(rayDir.y) < 1e-4) return null;
		const t = (planeY - rayOrigin.y) / rayDir.y;
		if (t <= 0) return null;
		const nx = Number(v3dClamp(rayOrigin.x + rayDir.x * t, -halfW, halfW).toFixed(2));
		const nz = Number(v3dClamp(rayOrigin.z + rayDir.z * t, -halfL, halfL).toFixed(2));
		const ny = Number(planeY.toFixed(2));
		const nextPos = { x: nx, y: ny, z: nz };
		let nextScene = null;
		if (sceneObj && (Array.isArray(sceneObj.mics) || Array.isArray(sceneObj.speakers))) {
			nextScene = {
				...sceneObj,
				mics: Array.isArray(sceneObj.mics)
					? sceneObj.mics.map((m) => {
						if (!m) return m;
						const match = tgt.kind === "mic" && ((typeof tgt.stripId === "number" && m.stripId === tgt.stripId) || (tgt.id && m.id === tgt.id));
						return match ? { ...m, pos: { ...(m.pos || {}), ...nextPos } } : m;
					})
					: [],
				speakers: Array.isArray(sceneObj.speakers)
					? sceneObj.speakers.map((sp) => {
						if (!sp) return sp;
						const match = tgt.kind === "speaker" && (sp.id === tgt.id);
						return match ? { ...sp, pos: { ...(sp.pos || {}), ...nextPos } } : sp;
					})
					: []
			};
		}
		return {
			kind: tgt.kind,
			id: tgt.id,
			stripId: tgt.stripId,
			bus: tgt.bus,
			label: tgt.label,
			pos: nextPos,
			scene: nextScene
		};
	}

	const maxPickDistM = typeof o.maxPickDistM === "number" ? o.maxPickDistM : 1.35;
	const activeSet = Array.isArray(o.activeInputIndices) ? new Set(o.activeInputIndices) : null;
	let best = null;
	const testCandidate = (cand) => {
		const p = cand && cand.pos;
		if (!p || typeof p.x !== "number" || typeof p.z !== "number") return;
		const py = typeof p.y === "number" ? p.y : 1.4;
		const vx = p.x - rayOrigin.x;
		const vy = py - rayOrigin.y;
		const vz = p.z - rayOrigin.z;
		const t = vx * rayDir.x + vy * rayDir.y + vz * rayDir.z;
		if (t <= 0) return;
		const cx = rayOrigin.x + rayDir.x * t;
		const cy = rayOrigin.y + rayDir.y * t;
		const cz = rayOrigin.z + rayDir.z * t;
		const dist = Math.hypot(p.x - cx, py - cy, p.z - cz);
		if (dist <= maxPickDistM && (!best || dist < best.dist)) {
			best = { ...cand, pos: { x: p.x, y: py, z: p.z }, dist };
		}
	};

	const mics = Array.isArray(sceneObj.mics) ? sceneObj.mics : [];
	for (let i = 0; i < mics.length; i++) {
		const m = mics[i];
		if (!m || !m.pos) continue;
		if (activeSet && typeof m.stripId === "number" && !activeSet.has(m.stripId)) continue;
		const chNum = typeof m.stripId === "number" ? m.stripId + 1 : i + 1;
		testCandidate({
			kind: "mic",
			id: m.id || `mic-${chNum - 1}`,
			stripId: m.stripId,
			label: `Mic CH ${String(chNum).padStart(2, "0")}`,
			pos: m.pos
		});
	}

	const speakers = Array.isArray(sceneObj.speakers) ? sceneObj.speakers : [];
	for (let i = 0; i < speakers.length; i++) {
		const sp = speakers[i];
		if (!sp || !sp.pos) continue;
		testCandidate({
			kind: "speaker",
			id: sp.id || `spk-${i}`,
			bus: sp.bus || "LR",
			label: sp.name || sp.id || `Speaker ${i + 1}`,
			pos: sp.pos
		});
	}

	return best;
}

var V3D_FADER_KNOTS = [
	[-60, 0],
	[-40, 12],
	[-20, 35],
	[-10, 53],
	[0, 75],
	[10, 100]
];

function v3dDbToFaderPct(db) {
	const n = Number(db);
	if (!Number.isFinite(n) || n <= -60) return 0;
	if (n >= 10) return 100;
	for (let i = 0; i < V3D_FADER_KNOTS.length - 1; i++) {
		const [d0, p0] = V3D_FADER_KNOTS[i];
		const [d1, p1] = V3D_FADER_KNOTS[i + 1];
		if (n >= d0 && n <= d1) {
			return Number((p0 + ((n - d0) / (d1 - d0)) * (p1 - p0)).toFixed(2));
		}
	}
	return 0;
}

function v3dFaderRatioToDb(ratio) {
	const r = Number(ratio);
	if (!Number.isFinite(r) || r <= 0) return -60;
	if (r >= 1) return 10;
	const pct = r * 100;
	for (let i = 0; i < V3D_FADER_KNOTS.length - 1; i++) {
		const [d0, p0] = V3D_FADER_KNOTS[i];
		const [d1, p1] = V3D_FADER_KNOTS[i + 1];
		if (pct >= p0 && pct <= p1) {
			const val = d0 + ((pct - p0) / (p1 - p0)) * (d1 - d0);
			return Math.round(v3dClamp(val, -60, 10) * 10) / 10;
		}
	}
	return -60;
}

function v3dFreqToSvgX(hz, width) {
	const w = (typeof width === "number" && Number.isFinite(width) && width > 0) ? width : 200;
	const f = v3dClamp(Number(hz) || 20, 20, 20000);
	return (Math.log10(f / 20) / 3) * w;
}

function v3dBuildPeqCurvePath(strip, width, height) {
	const w = (typeof width === "number" && Number.isFinite(width) && width > 0) ? width : 200;
	const h = (typeof height === "number" && Number.isFinite(height) && height > 0) ? height : 58;
	const midY = h * 0.5;
	const halfSpan = Math.max(4, midY - 2);
	const ac = SF.acoustics || null;
	const evalFn = (typeof globalThis.computeStripEqAtHz === "function")
		? globalThis.computeStripEqAtHz
		: (ac && typeof ac.computeStripEqAtHz === "function" ? ac.computeStripEqAtHz : null);
	const N = 40;
	const segs = [];
	for (let i = 0; i < N; i++) {
		const t = i / (N - 1);
		const hz = 20 * Math.pow(1000, t);
		let db = 0;
		if (strip && evalFn) {
			try {
				const raw = Number(evalFn(strip, hz));
				db = Number.isFinite(raw) ? raw : 0;
			} catch {
				db = 0;
			}
		}
		const x = t * w;
		const y = v3dClamp(midY - (db / 18) * halfSpan, 2, h - 2);
		segs.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
	}
	return segs.join(" ");
}

var V3D_GEQ_FREQS_FALLBACK = [
	31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
	800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000
];

function v3dGetGeqFreqs() {
	if (typeof GEQ_FREQS !== "undefined" && Array.isArray(GEQ_FREQS) && GEQ_FREQS.length > 0) return GEQ_FREQS;
	if (SF.acoustics && Array.isArray(SF.acoustics.GEQ_BANDS) && SF.acoustics.GEQ_BANDS.length > 0) return SF.acoustics.GEQ_BANDS;
	return V3D_GEQ_FREQS_FALLBACK;
}

function v3dShortMicName(meta) {
	if (!meta || !meta.name) return "";
	return String(meta.name)
		.replace(/^(Shure|Sennheiser|AKG|Neumann|Royer|Audix|Electro-Voice|DPA|Crown|Rode)\s+/i, "")
		.replace(/\s*\([^)]*\)\s*/g, "")
		.slice(0, 12)
		.trim();
}

var V3D_PEQ_COLORS = ["#38BDF8", "#10B981", "#F59E0B", "#F472B6"];

SF.venue3d = {
	getActiveInputIndices: v3dGetActiveInputIndices,
	findMicEntry: v3dFindMicEntry,
	isWornMic: v3dIsWornMic,
	getWornPosition: v3dGetWornPosition,
	shouldRenderPerformer: v3dShouldRenderPerformer,
	formatCountdown: v3dFormatCountdown,
	resolveShowPhase: v3dResolveShowPhase,
	getPhaseMeta: v3dGetPhaseMeta,
	getPhaseLighting: v3dGetPhaseLighting,
	isFirstPersonPreset: v3dIsFirstPersonPreset,
	createCrowdAgents: v3dCreateCrowdAgents,
	stepCrowdAgents: v3dStepCrowdAgents,
	getActiveScenarioHighlight: v3dGetActiveScenarioHighlight,
	pickAndDragTarget: v3dPickAndDragTarget,
	v3dDbToFaderPct,
	v3dFaderRatioToDb,
	v3dBuildPeqCurvePath
};

var Venue3D = ({
	room,
	crowdPct,
	micPattern,
	wedgeProfile,
	mtxDelayMs,
	feedbackHz,
	ringDrillActive,
	metrics,
	ctx,
	onChangeRoomPreset,
	onChangeCrowdPct,
	onChangeMicPattern,
	onChangeWedgeProfile,
	onChangeMtxDelay,
	onToggleRingDrill,
	onAutoNotch
}) => {
	const mountRef = import_react.useRef(null);
	const simRootRef = import_react.useRef(null);
	const [camPreset, setCamPreset] = import_react.useState("aerial");
	const [fpExpanded, setFpExpanded] = import_react.useState(true);
	const [fpScreenOpen, setFpScreenOpen] = import_react.useState(true);
	const [fpBank, setFpBank] = import_react.useState("1-12");
	const [fpScreenTab, setFpScreenTab] = import_react.useState("overview");
	const [fpSelectedPeqBand, setFpSelectedPeqBand] = import_react.useState(2);
	const [fpScreenPulse, setFpScreenPulse] = import_react.useState(false);
	const [fpHwGlowKey, setFpHwGlowKey] = import_react.useState(null);
	const [fpDragging, setFpDragging] = import_react.useState(null);
	const [localSelectedCh, setLocalSelectedCh] = import_react.useState(0);
	const [fpObjMinimized, setFpObjMinimized] = import_react.useState(false);
	const [busCountdown, setBusCountdown] = import_react.useState(null);
	const fpBankRef = import_react.useRef(fpBank);
	const fpPulseTimerRef = import_react.useRef(null);
	const fpGlowTimerRef = import_react.useRef(null);
	const fpDragStateRef = import_react.useRef(null);
	const lastHwAtRef = import_react.useRef(0);
	const lastSelTargetAtRef = import_react.useRef(null);
	fpBankRef.current = fpBank;
	const [fpMeters, setFpMeters] = import_react.useState(() => ({
		strips: new Array(24).fill(-48),
		gr: new Array(24).fill(0)
	}));
	const [busScenario, setBusScenario] = import_react.useState(null);
	const [showHeatmap, setShowHeatmap] = import_react.useState(true);
	const [showRays, setShowRays] = import_react.useState(true);
	const [showBleed, setShowBleed] = import_react.useState(false);
	const [patchVersion, setPatchVersion] = import_react.useState(0);
	const [showState, setShowState] = import_react.useState(() => {
		try {
			const r = (SF.show && typeof SF.show.getRunner === "function") ? SF.show.getRunner() : null;
			return (r && typeof r.getState === "function") ? r.getState() : null;
		} catch {
			return null;
		}
	});
	const [dragMode, setDragMode] = import_react.useState(() => {
		const step = ctx && ctx.flow ? ctx.flow.step : null;
		const ph = v3dResolveShowPhase(showState);
		return step === 3 || ph === "placement";
	});
	const [dragStatus, setDragStatus] = import_react.useState("");
	const [isFullscreen, setIsFullscreen] = import_react.useState(() => Boolean(ctx && ctx.flow && ctx.flow.fullscreenShow));
	const [lastSoftKey, setLastSoftKey] = import_react.useState(null);
	const dragModeRef = import_react.useRef(dragMode);
	const ctxRef = import_react.useRef(ctx);
	const setDragStatusRef = import_react.useRef(setDragStatus);
	const handleResizeRef = import_react.useRef(null);
	ctxRef.current = ctx;
	dragModeRef.current = dragMode;
	setDragStatusRef.current = setDragStatus;
	const [selectedTemplateId, setSelectedTemplateId] = import_react.useState(() => {
		try {
			const r = (SF.show && typeof SF.show.getRunner === "function") ? SF.show.getRunner() : null;
			const st = (r && typeof r.getState === "function") ? r.getState() : null;
			if (st && st.templateId) return st.templateId;
			if (SF.show && Array.isArray(SF.show.TEMPLATE_ORDER) && SF.show.TEMPLATE_ORDER.length > 0) {
				return SF.show.TEMPLATE_ORDER[0];
			}
		} catch {}
		return "corporate_conference";
	});
	const lastSyncedTplRef = import_react.useRef(selectedTemplateId);

	import_react.useEffect(() => {
		const step = ctx && ctx.flow ? ctx.flow.step : null;
		const ph = v3dResolveShowPhase(showState);
		if (step === 3 || ph === "placement") {
			setDragMode(true);
		}
	}, [ctx && ctx.flow && ctx.flow.step, showState && showState.phase, showState && showState.currentCue && showState.currentCue.phase]);

	import_react.useEffect(() => {
		if (ctx && ctx.flow && typeof ctx.flow.fullscreenShow === "boolean") {
			setIsFullscreen(ctx.flow.fullscreenShow);
		}
	}, [ctx && ctx.flow && ctx.flow.fullscreenShow]);

	import_react.useEffect(() => {
		if (typeof document === "undefined") return;
		const onFsChange = () => {
			if (!document.fullscreenElement) {
				// Keep CSS fullscreen if flow.fullscreenShow explicitly locks it, otherwise sync
				if (!(ctxRef.current && ctxRef.current.flow && ctxRef.current.flow.fullscreenShow)) {
					setIsFullscreen(false);
				}
			} else if (simRootRef.current && document.fullscreenElement === simRootRef.current) {
				setIsFullscreen(true);
			}
			handleResizeRef.current?.();
		};
		document.addEventListener("fullscreenchange", onFsChange);
		return () => document.removeEventListener("fullscreenchange", onFsChange);
	}, []);

	import_react.useEffect(() => {
		const id = window.setTimeout(() => {
			handleResizeRef.current?.();
		}, 40);
		return () => window.clearTimeout(id);
	}, [isFullscreen]);

	import_react.useEffect(() => {
		let unsubRunner = () => {};
		let unsubPatch = () => {};
		let unsubAmb = () => {};
		let unsubScenario = () => {};
		let unsubSoftkey = () => {};
		let unsubRpg = () => {};
		let unsubCountdown = () => {};
		const getRunnerSafe = () => (SF.show && typeof SF.show.getRunner === "function") ? SF.show.getRunner() : null;
		const r = getRunnerSafe();
		if (r && typeof r.getState === "function") {
			try {
				const initSt = r.getState();
				setShowState(initSt || null);
				if (initSt && initSt.templateId) {
					lastSyncedTplRef.current = initSt.templateId;
					setSelectedTemplateId(initSt.templateId);
				}
			} catch {}
		}
		if (r && typeof r.subscribe === "function") {
			unsubRunner = r.subscribe((next) => {
				setShowState(next || null);
				if (next && next.phaseCountdown) {
					setBusCountdown(null);
				}
				if (next && next.templateId && next.templateId !== lastSyncedTplRef.current) {
					lastSyncedTplRef.current = next.templateId;
					setSelectedTemplateId(next.templateId);
				}
			});
		}
		if (SF.bus && typeof SF.bus.on === "function") {
			unsubPatch = SF.bus.on("patch:changed", () => {
				setPatchVersion((v) => v + 1);
			});
			unsubAmb = SF.bus.on("show:ambience", () => {
				const cur = getRunnerSafe();
				if (cur && typeof cur.getState === "function") {
					try { setShowState(cur.getState() || null); } catch {}
				}
			});
			unsubScenario = SF.bus.on("show:scenario", (payload) => {
				setBusScenario(payload || null);
				const cur = getRunnerSafe();
				if (cur && typeof cur.getState === "function") {
					try { setShowState(cur.getState() || null); } catch {}
				}
			});
			unsubSoftkey = SF.bus.on("show:softkey", (payload) => {
				const k = payload && (payload.key ?? payload.softKey ?? payload.index);
				if (k != null) setLastSoftKey(Number(k));
				const cur = getRunnerSafe();
				if (cur && typeof cur.getState === "function") {
					try { setShowState(cur.getState() || null); } catch {}
				}
			});
			unsubRpg = SF.bus.on("show:rpg", () => {
				const cur = getRunnerSafe();
				if (cur && typeof cur.getState === "function") {
					try { setShowState(cur.getState() || null); } catch {}
				}
			});
			unsubCountdown = SF.bus.on("show:countdown", (payload) => {
				if (payload && typeof payload === "object") {
					setBusCountdown(payload);
				} else {
					setBusCountdown(null);
				}
				const cur = getRunnerSafe();
				if (cur && typeof cur.getState === "function") {
					try { setShowState(cur.getState() || null); } catch {}
				}
			});
		}
		return () => {
			try { unsubRunner(); } catch {}
			try { unsubPatch(); } catch {}
			try { unsubAmb(); } catch {}
			try { unsubScenario(); } catch {}
			try { unsubSoftkey(); } catch {}
			try { unsubRpg(); } catch {}
			try { unsubCountdown(); } catch {}
		};
	}, []);

	const triggerFpScreenPulse = import_react.useCallback(() => {
		setFpScreenPulse(false);
		if (fpPulseTimerRef.current) window.clearTimeout(fpPulseTimerRef.current);
		const schedule = () => {
			setFpScreenPulse(true);
			fpPulseTimerRef.current = window.setTimeout(() => {
				setFpScreenPulse(false);
				fpPulseTimerRef.current = null;
			}, 600);
		};
		if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
			window.requestAnimationFrame(schedule);
		} else {
			schedule();
		}
	}, []);

	const triggerFpHwGlow = import_react.useCallback((key) => {
		if (!key) return;
		setFpHwGlowKey(key);
		if (fpGlowTimerRef.current) window.clearTimeout(fpGlowTimerRef.current);
		fpGlowTimerRef.current = window.setTimeout(() => {
			setFpHwGlowKey(null);
			fpGlowTimerRef.current = null;
		}, 700);
	}, []);

	const maybeAutoSwitchFpBank = import_react.useCallback((ch) => {
		if (fpBankRef.current === "all" || typeof ch !== "number" || !Number.isFinite(ch)) return;
		setFpBank(ch >= 12 ? "13-24" : "1-12");
	}, []);

	import_react.useEffect(() => {
		return () => {
			if (fpPulseTimerRef.current) window.clearTimeout(fpPulseTimerRef.current);
			if (fpGlowTimerRef.current) window.clearTimeout(fpGlowTimerRef.current);
		};
	}, []);

	import_react.useEffect(() => {
		const id = window.setTimeout(() => {
			handleResizeRef.current?.();
		}, 40);
		return () => window.clearTimeout(id);
	}, [camPreset, fpExpanded]);

	import_react.useEffect(() => {
		if (!SF.bus || typeof SF.bus.on !== "function") return;
		const unsub = SF.bus.on("ui:sel", (payload) => {
			if (!payload || payload.source === "show") return;
			setFpScreenOpen(true);
			triggerFpScreenPulse();
			if (payload.kind === "ch" && typeof payload.ch === "number") {
				setLocalSelectedCh(payload.ch);
				maybeAutoSwitchFpBank(payload.ch);
				if (payload.source === "desk") {
					triggerFpHwGlow(`ch-${payload.ch}`);
				}
			} else if (payload.kind === "bus" && payload.bus) {
				if (payload.source === "desk") {
					triggerFpHwGlow(`bus-${payload.bus}`);
				}
			}
		});
		return () => {
			try { unsub(); } catch {}
		};
	}, [triggerFpScreenPulse, triggerFpHwGlow, maybeAutoSwitchFpBank]);

	const ctxHwActivity = ctx && ctx.lastHwActivity;
	import_react.useEffect(() => {
		if (!ctxHwActivity || typeof ctxHwActivity !== "object") return;
		const ts = Number(ctxHwActivity.at) || 0;
		if (ts && ts === lastHwAtRef.current) return;
		lastHwAtRef.current = ts || Date.now();
		setFpScreenOpen(true);
		triggerFpScreenPulse();
		if (ctxHwActivity.kind === "bus" && ctxHwActivity.bus) {
			triggerFpHwGlow(`bus-${ctxHwActivity.bus}`);
		} else if (typeof ctxHwActivity.ch === "number") {
			setLocalSelectedCh(ctxHwActivity.ch);
			maybeAutoSwitchFpBank(ctxHwActivity.ch);
			triggerFpHwGlow(`ch-${ctxHwActivity.ch}`);
		}
	}, [ctxHwActivity, triggerFpScreenPulse, triggerFpHwGlow, maybeAutoSwitchFpBank]);

	const ctxSelTarget = ctx && ctx.selectedTarget;
	import_react.useEffect(() => {
		if (!ctxSelTarget || typeof ctxSelTarget !== "object") return;
		const stamp = ctxSelTarget.at != null
			? `${ctxSelTarget.kind}:${ctxSelTarget.ch}:${ctxSelTarget.bus}:${ctxSelTarget.at}`
			: `${ctxSelTarget.kind}:${ctxSelTarget.ch}:${ctxSelTarget.bus}`;
		if (lastSelTargetAtRef.current === null) {
			lastSelTargetAtRef.current = stamp;
			return;
		}
		if (stamp === lastSelTargetAtRef.current) return;
		lastSelTargetAtRef.current = stamp;
		if (ctxSelTarget.kind === "ch" && typeof ctxSelTarget.ch === "number") {
			maybeAutoSwitchFpBank(ctxSelTarget.ch);
		}
		if (ctxSelTarget.source !== "show") {
			setFpScreenOpen(true);
			triggerFpScreenPulse();
		}
	}, [ctxSelTarget, maybeAutoSwitchFpBank, triggerFpScreenPulse]);

	import_react.useEffect(() => {
		if (!v3dIsFirstPersonPreset(camPreset) || !fpExpanded) return;
		if (!SF.bus || typeof SF.bus.on !== "function") return;
		let lastTs = 0;
		const unsub = SF.bus.on("meters", (payload) => {
			if (!payload || !Array.isArray(payload.strips)) return;
			const now = performance.now();
			if (now - lastTs < 95) return;
			lastTs = now;
			setFpMeters({
				strips: payload.strips.slice(0, 24),
				gr: Array.isArray(payload.gr) ? payload.gr.slice(0, 24) : new Array(24).fill(0)
			});
		});
		return () => {
			try { unsub(); } catch {}
		};
	}, [camPreset, fpExpanded]);

	const ac = SF.acoustics || null;
	const effRoomProp = room || (ctx && ctx.room) || { preset: "club", l: 18, w: 12, h: 5.5 };
	const effCrowdPct = typeof crowdPct === "number" ? crowdPct : (ctx && typeof ctx.crowdPct === "number" ? ctx.crowdPct : 45);
	const effMicPattern = micPattern || (ctx && ctx.micPattern) || "cardioid";
	const effWedgeProfile = wedgeProfile || (ctx && ctx.wedgeProfile) || "coax12";
	const effMtxDelayMs = typeof mtxDelayMs === "number" ? mtxDelayMs : (ctx && typeof ctx.mtxDelayMs === "number" ? ctx.mtxDelayMs : 0);
	const effFeedbackHz = typeof feedbackHz === "number" ? feedbackHz : (ctx && typeof ctx.feedbackHz === "number" ? ctx.feedbackHz : 2500);
	const effRingDrill = ringDrillActive != null ? Boolean(ringDrillActive) : Boolean(ctx && ctx.ringDrillActive);
	const effMetrics = metrics || (ctx && ctx.metrics) || { rt60: 0.7, fohSpl: 92, wedgeSpl: 90, idealDelayMs: 31, delayErrMs: 0, loopGain: 0.5, gbfDb: 8.0, ringAlert: false };
	const effListener = (ctx && ctx.listener) || "foh";
	const effSnapshot = (ctx && ctx.snapshot) || null;
	const effStrips = (effSnapshot && Array.isArray(effSnapshot.strips)) ? effSnapshot.strips : [];
	const effBusMasters = (effSnapshot && effSnapshot.busMasters) ? effSnapshot.busMasters : {};

	const activeInputIndices = import_react.useMemo(() => {
		return v3dGetActiveInputIndices();
	}, [patchVersion, ctx && ctx.patch]);
	const activeInputsKey = activeInputIndices.join(",");

	const activeScene = import_react.useMemo(() => {
		const rawScene = ctx && ctx.acousticScene;
		if (rawScene && rawScene.room && Array.isArray(rawScene.mics) && Array.isArray(rawScene.speakers)) {
			const normRoom = ac && typeof ac.normalizeRoom === "function"
				? ac.normalizeRoom({ ...rawScene.room, audiencePct: effCrowdPct })
				: { ...rawScene.room, audiencePct: effCrowdPct };
			return {
				room: normRoom,
				mics: rawScene.mics,
				speakers: rawScene.speakers,
				listeners: rawScene.listeners || (ac && ac.createDefaultAcousticScene ? ac.createDefaultAcousticScene(normRoom, effStrips).listeners : {})
			};
		}
		if (ac && typeof ac.createDefaultAcousticScene === "function") {
			const sc = ac.createDefaultAcousticScene({ ...effRoomProp, audiencePct: effCrowdPct }, effStrips);
			return sc;
		}
		return {
			room: { ...effRoomProp, surfaces: { floor: "concrete_bare", ceiling: "ceiling_tile_mineral", front: "curtain_heavy_velour", back: "painted_brick", left: "painted_brick", right: "painted_brick" }, audiencePct: effCrowdPct, audienceType: "standing" },
			mics: Array.from({ length: 24 }, (_, i) => ({
				id: `mic-${i}`,
				micId: "sm58",
				stripId: i,
				pos: { x: effStrips[i]?.stageX ?? 0, y: 1.5, z: effStrips[i]?.stageZ ?? -4 },
				aim: { az: 180, el: 0 }
			})),
			speakers: [],
			listeners: {}
		};
	}, [ctx && ctx.acousticScene, effRoomProp, effCrowdPct, effStrips, ac]);

	const splGrid = import_react.useMemo(() => {
		if (!showHeatmap || !ac || typeof ac.computeSplFieldGrid !== "function") return null;
		return ac.computeSplFieldGrid(activeScene, effBusMasters, 28, 20);
	}, [showHeatmap, activeScene, effBusMasters, ac]);

	const irReflections = import_react.useMemo(() => {
		if (!showRays || !ac || typeof ac.generateIR !== "function") return [];
		const srcSpk = (activeScene.speakers && activeScene.speakers[0]) || { pos: { x: -4, y: 3.5, z: -4 }, speakerId: "line_array_2x10", aim: { az: 8, el: -10 } };
		const lst = v3dResolveListenerCoords(activeScene, effListener);
		const ir = ac.generateIR({
			room: activeScene.room,
			source: { x: srcSpk.pos.x, y: srcSpk.pos.y, z: srcSpk.pos.z, speakerId: srcSpk.speakerId, aim: srcSpk.aim },
			listener: lst,
			sampleRate: 12000,
			maxOrder: 2,
			durationSec: 0.28,
			seed: 1337
		});
		return {
			directSrc: srcSpk.pos,
			directDst: lst,
			reflections: Array.isArray(ir.reflections) ? ir.reflections : []
		};
	}, [showRays, activeScene, effListener, ac]);

	const camPresetRef = import_react.useRef(camPreset);
	const sceneRef = import_react.useRef(activeScene);
	const stripsRef = import_react.useRef(effStrips);
	const metricsRef = import_react.useRef(effMetrics);
	const listenerRef = import_react.useRef(effListener);
	const showHeatmapRef = import_react.useRef(showHeatmap);
	const showRaysRef = import_react.useRef(showRays);
	const showBleedRef = import_react.useRef(showBleed);
	const splGridRef = import_react.useRef(splGrid);
	const irRef = import_react.useRef(irReflections);
	const crowdRef = import_react.useRef(effCrowdPct);
	const activeInputsRef = import_react.useRef(activeInputIndices);
	const showStateRef = import_react.useRef(showState);
	const scenarioHighlight = import_react.useMemo(() => {
		return v3dGetActiveScenarioHighlight(showState && showState.scenarios, busScenario);
	}, [showState && showState.scenarios, busScenario]);
	const scenarioHighlightRef = import_react.useRef(scenarioHighlight);
	const liveMetersRef = import_react.useRef(new Array(24).fill(-48));
	const lastShowRenderKeyRef = import_react.useRef("");
	const lastShowTickRenderRef = import_react.useRef(0);

	const rebuildFnRef = import_react.useRef(null);
	const updateDynamicFnRef = import_react.useRef(null);
	const stepCrowdFnRef = import_react.useRef(null);
	const requestRenderRef = import_react.useRef(null);
	const isSoftwareGlRef = import_react.useRef(true);

	import_react.useEffect(() => {
		camPresetRef.current = camPreset;
		requestRenderRef.current?.();
	}, [camPreset]);

	import_react.useEffect(() => {
		scenarioHighlightRef.current = scenarioHighlight;
		updateDynamicFnRef.current?.();
		requestRenderRef.current?.();
	}, [scenarioHighlight]);

	import_react.useEffect(() => {
		sceneRef.current = activeScene;
		stripsRef.current = effStrips;
		splGridRef.current = splGrid;
		irRef.current = irReflections;
		showHeatmapRef.current = showHeatmap;
		showRaysRef.current = showRays;
		showBleedRef.current = showBleed;
		listenerRef.current = effListener;
		metricsRef.current = effMetrics;
		activeInputsRef.current = activeInputIndices;
		rebuildFnRef.current?.();
		requestRenderRef.current?.();
	}, [activeScene, splGrid, irReflections, showHeatmap, showRays, showBleed, effListener, activeInputsKey]);

	import_react.useEffect(() => {
		crowdRef.current = effCrowdPct;
		stripsRef.current = effStrips;
		metricsRef.current = effMetrics;
		updateDynamicFnRef.current?.();
		requestRenderRef.current?.();
	}, [effCrowdPct, effMetrics, effStrips]);

	import_react.useEffect(() => {
		showStateRef.current = showState;
		const phase = v3dResolveShowPhase(showState);
		const sc = (showState && showState.soundcheck) || null;
		const key = [
			showState ? showState.templateId : "",
			showState ? showState.status : "",
			phase,
			showState && showState.currentCue ? showState.currentCue.id : "",
			sc ? String(sc.activeTestCh) : "",
			sc ? String(sc.readMics) : "",
			sc ? String(sc.expired) : "",
			showState && showState.ambience ? String(showState.ambience.enabled) : ""
		].join("|");
		updateDynamicFnRef.current?.();
		if (key !== lastShowRenderKeyRef.current) {
			lastShowRenderKeyRef.current = key;
			requestRenderRef.current?.();
		} else if (phase === "soundcheck" && sc && sc.activeTestCh !== null) {
			// Throttle pulsing ring updates on soundcheck ticks so SwiftShader stays responsive
			const now = performance.now();
			if (now - lastShowTickRenderRef.current >= 650) {
				lastShowTickRenderRef.current = now;
				requestRenderRef.current?.();
			}
		}
	}, [showState]);

	// Lightweight throttled animation loop for roaming/seating crowd & live performer motion
	const curShowStatus = (showState && showState.status) || "idle";
	const curShowPhase = v3dResolveShowPhase(showState);
	import_react.useEffect(() => {
		const isRunning = curShowStatus === "running";
		const shouldAnimate = isRunning && (v3dIsFirstPersonPreset(camPreset) || curShowPhase === "doors" || curShowPhase === "show" || curShowPhase === "outro");
		if (!shouldAnimate) return;
		const intervalMs = isSoftwareGlRef.current ? 200 : 50;
		let lastT = performance.now();
		const id = window.setInterval(() => {
			const now = performance.now();
			const dt = Math.min(0.25, Math.max(0.01, (now - lastT) / 1000));
			lastT = now;
			stepCrowdFnRef.current?.(dt);
			requestRenderRef.current?.();
		}, intervalMs);
		return () => {
			window.clearInterval(id);
		};
	}, [curShowStatus, curShowPhase, camPreset]);

	import_react.useEffect(() => {
		const container = mountRef.current;
		if (!container) return;
		const isSoftwareGl = detectSoftwareGl();
		isSoftwareGlRef.current = isSoftwareGl;
		const scene = new Scene();
		scene.background = new Color(0x0b0e14);
		scene.fog = new FogExp2(0x0b0e14, 0.011);

		const camera = new PerspectiveCamera(44, 16 / 9, 0.2, 220);
		const renderer = new WebGLRenderer({
			antialias: !isSoftwareGl,
			powerPreference: "high-performance"
		});
		renderer.outputColorSpace = SRGBColorSpace;
		renderer.toneMapping = 4;
		renderer.toneMappingExposure = 1.08;
		renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
		renderer.shadowMap.enabled = !isSoftwareGl;
		renderer.shadowMap.type = 2;
		renderer.domElement.className = "w-full h-full block cursor-grab active:cursor-grabbing";
		container.innerHTML = "";
		container.appendChild(renderer.domElement);

		const pmrem = new PMREMGenerator(renderer);
		const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
		scene.environment = envTarget.texture;
		pmrem.dispose();

		const hemi = new HemisphereLight(0x88b4e6, 0x1a1e26, 0.95);
		scene.add(hemi);
		const keyLight = new DirectionalLight(0xffedd5, 1.3);
		keyLight.position.set(14, 22, 12);
		if (!isSoftwareGl) {
			keyLight.castShadow = true;
			keyLight.shadow.mapSize.set(1024, 1024);
			keyLight.shadow.camera.left = -24;
			keyLight.shadow.camera.right = 24;
			keyLight.shadow.camera.top = 24;
			keyLight.shadow.camera.bottom = -24;
			keyLight.shadow.bias = -0.0005;
		}
		scene.add(keyLight);
		const stageRim = new DirectionalLight(0x38bdf8, 0.72);
		stageRim.position.set(-12, 11, -16);
		scene.add(stageRim);

		// Persistent floor grid texture (disposed once on unmount)
		const floorCanvas = document.createElement("canvas");
		floorCanvas.width = 256;
		floorCanvas.height = 256;
		const fCtx = floorCanvas.getContext("2d");
		if (fCtx) {
			fCtx.fillStyle = "#181d27";
			fCtx.fillRect(0, 0, 256, 256);
			fCtx.strokeStyle = "#2b3547";
			fCtx.lineWidth = 2;
			for (let i = 0; i <= 256; i += 32) {
				fCtx.beginPath();
				fCtx.moveTo(i, 0);
				fCtx.lineTo(i, 256);
				fCtx.stroke();
				fCtx.beginPath();
				fCtx.moveTo(0, i);
				fCtx.lineTo(256, i);
				fCtx.stroke();
			}
		}
		const floorGridTex = new CanvasTexture(floorCanvas);
		floorGridTex.colorSpace = SRGBColorSpace;
		floorGridTex.wrapS = RepeatWrapping;
		floorGridTex.wrapT = RepeatWrapping;
		floorGridTex.repeat.set(8, 12);
		floorGridTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

		const protectedTextures = new Set([floorGridTex]);
		const roomGroup = new Group();
		scene.add(roomGroup);

		// Dynamic scene handles updated without rebuilding the entire room
		let audienceInst = null;
		let audienceMax = 0;
		let crowdAgents = [];
		let crowdSeatedMode = false;
		let crowdSimTime = 0;
		const crowdDummyM = new Matrix4();
		let performerGroupsByStrip = new Map();
		let micRingByStrip = new Map();
		let micPulseRingByStrip = new Map();
		let micCapsuleByStrip = new Map();
		let micWorldPosByStrip = new Map();
		let beamMeshByStrip = new Map();
		let speakerConeMeshes = [];
		let speakerWorldPositions = new Map();
		let ringHalo = null;
		let feedbackArc = null;
		let feedbackArcGeo = null;
		let feedbackArcMat = null;
		let listenerGroup = null;
		let lastAppliedPhase = "";

		const buildSpeakerCabinet = (spk, isSmallRoom) => {
			const grp = new Group();
			const spec = (ac && typeof ac.getSpeaker === "function") ? ac.getSpeaker(spk.speakerId) : { kind: "point", directivity: { horizDeg: [90, 90, 90, 90], vertDeg: [60, 60, 60, 60] } };
			const kind = spec.kind || "point";
			const busColor = v3dColorForBus(spk.bus);
			const cabMat = new MeshStandardMaterial({ color: 0x1b2230, roughness: 0.72, metalness: 0.16 });
			const grilleMat = new MeshStandardMaterial({ color: 0x3b485e, roughness: 0.32, metalness: 0.72 });
			const accentMat = new MeshStandardMaterial({ color: busColor, emissive: busColor, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.3 });

			if (kind === "line") {
				const bumper = new Mesh(new BoxGeometry(1.3, 0.16, 0.96), accentMat);
				bumper.position.y = 0.78;
				grp.add(bumper);
				for (let i = 0; i < 4; i++) {
					const cab = new Mesh(new BoxGeometry(1.18, 0.32, 0.85), cabMat);
					cab.position.set(0, 0.48 - i * 0.36, i * 0.04);
					cab.rotation.x = i * 0.06;
					cab.castShadow = !isSoftwareGl;
					const grille = new Mesh(new BoxGeometry(1.1, 0.25, 0.04), grilleMat);
					grille.position.set(0, 0, 0.43);
					cab.add(grille);
					grp.add(cab);
				}
			} else if (kind === "sub") {
				const sub = new Mesh(new BoxGeometry(1.35, 1.05, 1.05), cabMat);
				const grille = new Mesh(new BoxGeometry(1.24, 0.92, 0.05), grilleMat);
				grille.position.set(0, 0, 0.53);
				const stripe = new Mesh(new BoxGeometry(1.36, 0.06, 0.06), accentMat);
				stripe.position.set(0, 0.48, 0.53);
				grp.add(sub, grille, stripe);
			} else if (kind === "wedge") {
				const body = new Mesh(new BoxGeometry(0.92, 0.42, 0.65), cabMat);
				body.rotation.x = -0.45;
				const grille = new Mesh(new BoxGeometry(0.82, 0.34, 0.04), grilleMat);
				grille.position.set(0, 0, 0.33);
				const trim = new Mesh(new BoxGeometry(0.94, 0.05, 0.05), accentMat);
				trim.position.set(0, 0.19, 0.32);
				body.add(grille, trim);
				grp.add(body);
			} else if (kind === "column") {
				const col = new Mesh(new BoxGeometry(0.28, 1.9, 0.32), cabMat);
				const grille = new Mesh(new BoxGeometry(0.22, 1.78, 0.04), grilleMat);
				grille.position.set(0, 0, 0.17);
				const stripe = new Mesh(new BoxGeometry(0.29, 0.07, 0.06), accentMat);
				stripe.position.set(0, 0.9, 0.17);
				grp.add(col, grille, stripe);
			} else {
				const box = new Mesh(new BoxGeometry(0.58, 0.82, 0.52), cabMat);
				const grille = new Mesh(new BoxGeometry(0.5, 0.72, 0.04), grilleMat);
				grille.position.set(0, 0, 0.27);
				const stripe = new Mesh(new BoxGeometry(0.59, 0.05, 0.05), accentMat);
				stripe.position.set(0, 0.38, 0.27);
				grp.add(box, grille, stripe);
			}

			const basis = v3dAimBasis(spk.aim);
			const orientMat = new Matrix4().makeBasis(basis.right, basis.up, basis.dir);
			grp.quaternion.setFromRotationMatrix(orientMat);
			grp.position.set(spk.pos.x, spk.pos.y, spk.pos.z);

			// Add translucent dispersion cone (or floor pulse halo for omnidirectional subs)
			if (kind === "sub") {
				const subRing = new Mesh(
					new TorusGeometry(1.45, 0.04, 8, 28),
					new MeshBasicMaterial({ color: busColor, transparent: true, opacity: 0.22, blending: 2, depthWrite: false })
				);
				subRing.rotation.x = Math.PI * 0.5;
				subRing.position.set(spk.pos.x, Math.max(0.08, spk.pos.y - 0.5), spk.pos.z);
				subRing.userData = { speakerId: spk.id, bus: spk.bus, baseOpacity: 0.22, baseColor: busColor };
				roomGroup.add(subRing);
				speakerConeMeshes.push(subRing);
			} else {
				const hDeg = spec.directivity?.horizDeg?.[3] ?? 85;
				const vDeg = spec.directivity?.vertDeg?.[3] ?? 45;
				const coneLen = kind === "wedge" ? (isSmallRoom ? 2.2 : 2.9) : kind === "line" ? (isSmallRoom ? 6.5 : 10.5) : 5.5;
				const coneGeo = v3dBuildDispersionConeGeo(hDeg, vDeg, coneLen);
				const coneMat = new MeshBasicMaterial({
					color: busColor,
					transparent: true,
					opacity: kind === "wedge" ? 0.16 : 0.12,
					side: 2,
					blending: 2,
					depthWrite: false
				});
				const coneMesh = new Mesh(coneGeo, coneMat);
				const coneBasis = new Matrix4().makeBasis(basis.right, basis.dir.clone().negate(), basis.up);
				coneMesh.quaternion.setFromRotationMatrix(coneBasis);
				coneMesh.position.set(
					spk.pos.x + basis.dir.x * (coneLen * 0.5),
					spk.pos.y + basis.dir.y * (coneLen * 0.5),
					spk.pos.z + basis.dir.z * (coneLen * 0.5)
				);
				coneMesh.userData = { speakerId: spk.id, bus: spk.bus, baseOpacity: kind === "wedge" ? 0.16 : 0.12, baseColor: busColor };
				roomGroup.add(coneMesh);
				speakerConeMeshes.push(coneMesh);
			}

			speakerWorldPositions.set(spk.id, new Vector3(spk.pos.x, spk.pos.y, spk.pos.z));
			return grp;
		};

		const buildListenerAvatar = (lst) => {
			const grp = new Group();
			const bodyMat = new MeshStandardMaterial({ color: 0x10b981, emissive: 0x064e3b, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.25 });
			const headMat = new MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.2 });
			const markerMat = new MeshBasicMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.8 });
			const baseY = Math.max(0, lst.y - 1.55);
			const torso = new Mesh(new CylinderGeometry(0.18, 0.24, 0.72, 12), bodyMat);
			torso.position.y = baseY + 1.1;
			const head = new Mesh(new SphereGeometry(0.16, 14, 14), headMat);
			head.position.y = baseY + 1.62;
			// Nose pointer oriented along -z (listener.yaw=0 faces stage at -z)
			const nose = new Mesh(new BoxGeometry(0.06, 0.06, 0.22), markerMat);
			nose.position.set(0, baseY + 1.62, -0.18);
			const floorHalo = new Mesh(new TorusGeometry(0.42, 0.03, 8, 24), markerMat);
			floorHalo.rotation.x = Math.PI * 0.5;
			floorHalo.position.y = baseY + 0.05;
			grp.add(torso, head, nose, floorHalo);
			grp.position.set(lst.x, 0, lst.z);
			grp.rotation.y = -(lst.yaw || 0);
			return grp;
		};

		const buildFohDesk = (zPos) => {
			const grp = new Group();
			const tableMat = new MeshStandardMaterial({ color: 0x171c26, roughness: 0.75, metalness: 0.15 });
			const chassisMat = new MeshStandardMaterial({ color: 0x262f42, roughness: 0.35, metalness: 0.75 });
			const screenMat = new MeshStandardMaterial({ color: 0x22a7f0, emissive: 0x0c4a6e, emissiveIntensity: 0.85, roughness: 0.2, metalness: 0.1 });
			const booth = new Mesh(new BoxGeometry(3.6, 0.9, 1.2), tableMat);
			booth.position.y = 0.45;
			const consoleBody = new Mesh(new BoxGeometry(2.0, 0.22, 0.88), chassisMat);
			consoleBody.position.set(0, 1.02, 0);
			consoleBody.rotation.x = 0.14;
			const touchScreen = new Mesh(new BoxGeometry(0.55, 0.25, 0.04), screenMat);
			touchScreen.position.set(0.35, 1.22, -0.25);
			touchScreen.rotation.x = -0.35;
			grp.add(booth, consoleBody, touchScreen);
			grp.position.set(0, 0, zPos);
			return grp;
		};

		const updateDynamicVisuals = () => {
			const m = metricsRef.current || {};
			const ringAlert = Boolean(m.ringAlert);
			const worstMicId = typeof m.worstMicStripId === "number" ? m.worstMicStripId : 3;
			const worstSpkId = m.worstSpeakerId || "";
			const metersDb = liveMetersRef.current;

			const curShow = showStateRef.current;
			const phase = v3dResolveShowPhase(curShow);
			const lt = v3dGetPhaseLighting(phase);
			if (phase !== lastAppliedPhase) {
				lastAppliedPhase = phase;
				hemi.color.setHex(lt.hemiSky);
				hemi.groundColor.setHex(lt.hemiGround);
				hemi.intensity = lt.hemiIntensity;
				keyLight.color.setHex(lt.keyColor);
				keyLight.intensity = lt.keyIntensity;
				stageRim.color.setHex(lt.rimColor);
				stageRim.intensity = lt.rimIntensity;
				if (scene.background && typeof scene.background.setHex === "function") scene.background.setHex(lt.bg);
				if (scene.fog) {
					if (scene.fog.color && typeof scene.fog.color.setHex === "function") scene.fog.color.setHex(lt.bg);
					scene.fog.density = lt.fogDensity;
				}
				renderer.toneMappingExposure = lt.exposure;
			}

			const inSoundcheck = phase === "soundcheck";
			const scData = (curShow && curShow.soundcheck) || null;
			const scChannels = (scData && scData.channels) ? scData.channels : null;
			const activeTestCh = (inSoundcheck && scData && typeof scData.activeTestCh === "number") ? scData.activeTestCh : null;

			const scHighlight = scenarioHighlightRef.current || { offendingChs: new Set(), offendingBuses: new Set(), offendingSpeakers: new Set() };

			// Update audience instance count & positions from crowdAgents (no allocation/leak)
			if (audienceInst) {
				if (phase === "soundcheck") {
					audienceInst.count = Math.min(audienceMax, 4);
				} else {
					const targetCount = Math.round((crowdRef.current / 100) * audienceMax);
					audienceInst.count = v3dClamp(targetCount, 0, audienceMax);
				}
				const nAgents = Math.min(audienceInst.count, crowdAgents.length);
				for (let ai = 0; ai < nAgents; ai++) {
					const ag = crowdAgents[ai];
					if (!ag || !ag.pos) continue;
					const hScale = (ag.seated && crowdSeatedMode) ? 1.18 : 1.62;
					crowdDummyM.makeScale(1, hScale, 1);
					crowdDummyM.setPosition(ag.pos.x, ag.pos.y, ag.pos.z);
					audienceInst.setMatrixAt(ai, crowdDummyM);
				}
				if (nAgents > 0) audienceInst.instanceMatrix.needsUpdate = true;
			}

			// Pulse mic rings, soundcheck beacons, dual voice rings, performer motion, and stage spotlight beams
			const nowMs = performance.now();
			const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
			micRingByStrip.forEach((ring, stripIdx) => {
				const st = stripsRef.current[stripIdx] || null;
				const db = typeof metersDb[stripIdx] === "number" ? metersDb[stripIdx] : -48;
				const norm = v3dClamp((db + 54) / 54, 0.08, 1);
				const isWorst = ringAlert && stripIdx === worstMicId;
				const isScenarioCh = Boolean(scHighlight.offendingChs && scHighlight.offendingChs.has(stripIdx));
				const scEntry = (inSoundcheck && scChannels) ? scChannels[stripIdx] : null;
				const isRead = Boolean(scEntry && scEntry.read);
				const isActiveTest = Boolean(inSoundcheck && activeTestCh === stripIdx);

				let ringHex = v3dColorForCat(st?.cat);
				let ringScale = 0.75 + norm * 0.95;
				let ringOpacity = 0.28 + norm * 0.5;
				if (isWorst || isScenarioCh) {
					ringHex = isWorst ? 0xe53935 : 0xff5252;
					ringScale = 1.35 + pulse * 0.55;
					ringOpacity = 0.92;
				} else if (inSoundcheck) {
					ringHex = isRead ? 0x10b981 : 0xf59e0b;
					ringScale = isActiveTest ? (1.15 + pulse * 0.35) : (isRead ? 0.95 : (0.85 + norm * 0.4));
					ringOpacity = isActiveTest ? 0.95 : (isRead ? 0.8 : 0.62);
				}
				ring.scale.set(ringScale, ringScale, 1);
				if (ring.material) {
					ring.material.color.setHex(ringHex);
					ring.material.opacity = ringOpacity;
				}

				// Animate stage performer subtly with live meter level and show phase
				const perfInfo = performerGroupsByStrip.get(stripIdx);
				if (perfInfo && perfInfo.grp) {
					const activeMotion = (phase === "show" || phase === "outro" || isActiveTest || norm > 0.22);
					const swayAmt = activeMotion ? (0.015 + norm * 0.045) : 0.004;
					const bobAmt = activeMotion ? (norm * 0.04) : 0;
					const tWave = nowMs * 0.004 + stripIdx * 1.1;
					perfInfo.grp.position.set(
						perfInfo.baseX + Math.sin(tWave) * swayAmt,
						perfInfo.baseY + Math.abs(Math.sin(tWave * 1.8)) * bobAmt,
						perfInfo.baseZ
					);
					perfInfo.grp.rotation.y = Math.sin(tWave * 0.7) * (activeMotion ? 0.14 : 0.02);
				}

				// Secondary concentric voice ring for the active mic being soundchecked
				const pulseRing = micPulseRingByStrip.get(stripIdx);
				if (pulseRing) {
					pulseRing.visible = isActiveTest;
					if (isActiveTest) {
						const pScale = 1.05 + (1 - pulse) * 0.65;
						pulseRing.scale.set(pScale, pScale, 1);
						if (pulseRing.material) {
							pulseRing.material.color.setHex(isRead ? 0x10b981 : 0xf59e0b);
							pulseRing.material.opacity = 0.35 + (1 - pulse) * 0.55;
						}
					}
				}

				// Capsule / worn-lav indicator glow
				const cap = micCapsuleByStrip.get(stripIdx);
				if (cap && cap.material) {
					if (isWorst || isScenarioCh) {
						cap.material.emissive.setHex(0xe53935);
						cap.material.emissiveIntensity = 0.8 + pulse * 0.6;
					} else if (isActiveTest) {
						cap.material.emissive.setHex(isRead ? 0x10b981 : 0xf59e0b);
						cap.material.emissiveIntensity = 0.72 + pulse * 0.48;
					} else if (inSoundcheck && isRead) {
						cap.material.emissive.setHex(0x10b981);
						cap.material.emissiveIntensity = 0.42;
					} else if (inSoundcheck) {
						cap.material.emissive.setHex(0xf59e0b);
						cap.material.emissiveIntensity = 0.2;
					} else if (cap.userData && cap.userData.isWornDot) {
						cap.material.emissive.setHex(0x38bdf8);
						cap.material.emissiveIntensity = 0.32;
					} else {
						cap.material.emissive.setHex(0x000000);
						cap.material.emissiveIntensity = 0;
					}
				}

				// Aimed translucent additive stage spotlight beams
				const beam = beamMeshByStrip.get(stripIdx);
				if (beam && beam.material) {
					const isUnmutedLive = Boolean(st && !st.mute && (typeof st.fader !== "number" || st.fader > -55));
					if (phase === "show" || phase === "outro") {
						beam.visible = isUnmutedLive;
						if (isUnmutedLive) {
							beam.material.color.setHex(beam.userData?.baseColor ?? 0x22a7f0);
							beam.material.opacity = lt.beamIntensity * (0.65 + norm * 0.55);
						}
					} else if (inSoundcheck) {
						beam.visible = isActiveTest;
						if (isActiveTest) {
							beam.material.color.setHex(isRead ? 0x10b981 : 0xf59e0b);
							beam.material.opacity = 0.14 + pulse * 0.06;
						}
					} else if (phase === "doors") {
						beam.visible = isUnmutedLive;
						if (isUnmutedLive) {
							beam.material.color.setHex(0xfbbf24);
							beam.material.opacity = lt.beamIntensity;
						}
					} else {
						beam.visible = false;
					}
				}
			});

			// Highlight worst speaker cone or scenario-offending speaker/bus
			for (let k = 0; k < speakerConeMeshes.length; k++) {
				const cm = speakerConeMeshes[k];
				const spkId = cm.userData?.speakerId || "";
				const spkBus = cm.userData?.bus || "";
				const isWorstSpk = ringAlert && spkId === worstSpkId;
				const isScenarioSpk = Boolean(
					(scHighlight.offendingSpeakers && scHighlight.offendingSpeakers.has(spkId)) ||
					(scHighlight.offendingBuses && scHighlight.offendingBuses.has(spkBus))
				);
				if (cm.material) {
					cm.material.opacity = (isWorstSpk || isScenarioSpk) ? (0.28 + pulse * 0.14) : (cm.userData?.baseOpacity ?? 0.12);
					cm.material.color.setHex((isWorstSpk || isScenarioSpk) ? 0xe53935 : (cm.userData?.baseColor ?? 0x22a7f0));
				}
			}

			// Feedback halo + closed-loop parabolic arc between worst speaker and worst mic
			const worstMicPos = micWorldPosByStrip.get(worstMicId) || micWorldPosByStrip.values().next().value || new Vector3(0, 2.2, -3);
			if (ringHalo) {
				ringHalo.visible = ringAlert;
				ringHalo.position.set(worstMicPos.x, worstMicPos.y + 0.18, worstMicPos.z);
				const hs = 0.92 + pulse * 0.25;
				ringHalo.scale.set(hs, hs, 1);
			}
			if (feedbackArc && feedbackArcGeo && feedbackArcMat) {
				const spkPos = speakerWorldPositions.get(worstSpkId);
				if (ringAlert && spkPos) {
					const pts = [];
					const steps = 24;
					const archY = Math.max(spkPos.y, worstMicPos.y) + 1.25;
					for (let s = 0; s <= steps; s++) {
						const t = s / steps;
						const px = spkPos.x + (worstMicPos.x - spkPos.x) * t;
						const pz = spkPos.z + (worstMicPos.z - spkPos.z) * t;
						const baseY = spkPos.y + (worstMicPos.y - spkPos.y) * t;
						const py = baseY + Math.sin(t * Math.PI) * (archY - baseY);
						pts.push(px, py, pz);
					}
					feedbackArcGeo.setAttribute("position", new Float32BufferAttribute(pts, 3));
					feedbackArcGeo.computeBoundingSphere();
					feedbackArcMat.opacity = 0.58 + pulse * 0.4;
					feedbackArc.visible = true;
				} else {
					feedbackArc.visible = false;
				}
			}
		};

		const rebuildRoom = () => {
			// Immediately dispose previous room geometries, materials, and dynamic CanvasTextures
			v3dDisposeObjectTree(roomGroup, protectedTextures);
			audienceInst = null;
			crowdAgents = [];
			performerGroupsByStrip = new Map();
			micRingByStrip = new Map();
			micPulseRingByStrip = new Map();
			micCapsuleByStrip = new Map();
			micWorldPosByStrip = new Map();
			beamMeshByStrip = new Map();
			speakerConeMeshes = [];
			speakerWorldPositions = new Map();
			ringHalo = null;
			feedbackArc = null;
			feedbackArcGeo = null;
			feedbackArcMat = null;
			listenerGroup = null;
			lastAppliedPhase = "";

			const sc = sceneRef.current;
			const rm = sc.room || { l: 18, w: 12, h: 5.5, surfaces: {} };
			const l = Math.max(4, rm.l || 18);
			const w = Math.max(4, rm.w || 12);
			const h = Math.max(2.5, rm.h || 5.5);
			const surfs = rm.surfaces || {};
			const matColorHex = (id, fallback) => {
				if (ac && ac.MATERIALS && ac.MATERIALS[id] && ac.MATERIALS[id].color) return ac.MATERIALS[id].color;
				return fallback;
			};

			// Floor slab colored by floor material + grid texture
			floorGridTex.repeat.set(Math.max(4, Math.round(w * 0.75)), Math.max(4, Math.round(l * 0.75)));
			const floorMat = new MeshStandardMaterial({
				color: new Color(matColorHex(surfs.floor, "#384152")).lerp(new Color(0xffffff), 0.35),
				map: floorGridTex,
				roughness: 0.84,
				metalness: 0.06
			});
			const floor = new Mesh(new BoxGeometry(w, 0.24, l), floorMat);
			floor.position.set(0, -0.12, 0);
			floor.receiveShadow = !isSoftwareGl;
			roomGroup.add(floor);

			// Translucent cutaway walls & ceiling colored by SF.acoustics.MATERIALS
			const makeWall = (gw, gh, x, y, z, rx, ry, surfId, opacity) => {
				if (surfId === "open_air") return;
				const wallMat = new MeshStandardMaterial({
					color: matColorHex(surfId, "#475569"),
					roughness: 0.88,
					metalness: 0.05,
					transparent: true,
					opacity,
					side: 2,
					depthWrite: false
				});
				const mesh = new Mesh(new PlaneGeometry(gw, gh), wallMat);
				mesh.position.set(x, y, z);
				mesh.rotation.set(rx, ry, 0);
				roomGroup.add(mesh);
			};
			makeWall(w, h, 0, h * 0.5, -l * 0.5, 0, 0, surfs.front, 0.44);
			makeWall(w, h, 0, h * 0.5, l * 0.5, 0, Math.PI, surfs.back, 0.16);
			makeWall(l, h, -w * 0.5, h * 0.5, 0, 0, Math.PI * 0.5, surfs.left, 0.22);
			makeWall(l, h, w * 0.5, h * 0.5, 0, 0, -Math.PI * 0.5, surfs.right, 0.22);
			makeWall(w, l, 0, h, 0, Math.PI * 0.5, 0, surfs.ceiling, 0.08);

			// Room wireframe edges (dispose temporary BoxGeometry immediately!)
			const tmpWireBox = new BoxGeometry(w, h, l);
			const wireEdges = new EdgesGeometry(tmpWireBox);
			tmpWireBox.dispose();
			const wire = new LineSegments(wireEdges, new LineBasicMaterial({ color: 0x334155 }));
			wire.position.set(0, h * 0.5, 0);
			roomGroup.add(wire);

			// Floor SPL heatmap overlay CanvasTexture
			if (showHeatmapRef.current && splGridRef.current) {
				const hmCanvas = document.createElement("canvas");
				hmCanvas.width = 168;
				hmCanvas.height = 120;
				v3dPaintHeatmapCanvas(hmCanvas, splGridRef.current);
				const hmTex = new CanvasTexture(hmCanvas);
				hmTex.colorSpace = SRGBColorSpace;
				hmTex.wrapS = ClampToEdgeWrapping;
				hmTex.wrapT = ClampToEdgeWrapping;
				hmTex.minFilter = LinearFilter;
				hmTex.magFilter = LinearFilter;
				const hmMat = new MeshBasicMaterial({
					map: hmTex,
					transparent: true,
					opacity: 0.78,
					depthWrite: false
				});
				const hmPlane = new Mesh(new PlaneGeometry(Math.max(1, w - 0.35), Math.max(1, l - 0.35)), hmMat);
				hmPlane.rotation.x = -Math.PI * 0.5;
				hmPlane.position.set(0, 0.04, 0);
				roomGroup.add(hmPlane);
			}

			// Stage deck & lighting truss
			const isSmallRoom = rm.preset === "studio_live" || rm.preset === "rehearsal_box";
			const stageY = isSmallRoom ? 0.02 : 0.9;
			const stageW = w * 0.72;
			const stageD = isSmallRoom ? Math.min(4.2, l * 0.45) : Math.min(6.0, l * 0.35);
			const stageZ = -l * 0.5 + (isSmallRoom ? 2.4 : 3.2);
			if (!isSmallRoom) {
				const stageDeck = new Mesh(
					new BoxGeometry(stageW, stageY, stageD),
					new MeshStandardMaterial({ color: matColorHex("stage_wood_hollow", "#3a2d22"), roughness: 0.78, metalness: 0.08 })
				);
				stageDeck.position.set(0, stageY * 0.5, stageZ);
				stageDeck.receiveShadow = !isSoftwareGl;
				roomGroup.add(stageDeck);

				const stageLip = new Mesh(
					new BoxGeometry(stageW + 0.08, 0.07, 0.12),
					new MeshStandardMaterial({ color: 0x22a7f0, roughness: 0.4, metalness: 0.5 })
				);
				stageLip.position.set(0, stageY - 0.02, stageZ + stageD * 0.5);
				roomGroup.add(stageLip);
			}
			const trussY = Math.min(h - 0.8, Math.max(3.6, h * 0.72));
			const trussZ = stageZ + 0.8;
			const trussBar = new Mesh(
				new BoxGeometry(stageW, 0.24, 0.24),
				new MeshStandardMaterial({ color: 0x4b5568, roughness: 0.3, metalness: 0.8 })
			);
			trussBar.position.set(0, trussY, trussZ);
			roomGroup.add(trussBar);

			// Audience InstancedMesh (scales count with crowdPct, zero leaks)
			const audStartZ = stageZ + stageD * 0.5 + 1.3;
			const audEndZ = l * 0.5 - 1.5;
			if (audEndZ > audStartZ + 0.8 && !isSmallRoom) {
				const cols = Math.min(18, Math.max(6, Math.floor((w - 2.2) / 0.88)));
				const rows = Math.min(12, Math.max(3, Math.floor((audEndZ - audStartZ) / 0.92)));
				const fohZ = l * 0.5 - Math.min(3.6, l * 0.25);
				const slots = [];
				for (let r = 0; r < rows; r++) {
					const pz = audStartZ + ((audEndZ - audStartZ) * r) / Math.max(1, rows - 1);
					for (let c = 0; c < cols; c++) {
						const px = -w * 0.4 + ((w * 0.8) * c) / Math.max(1, cols - 1);
						if (Math.abs(pz - fohZ) < 1.35 && Math.abs(px) < 2.2) continue;
						slots.push([px, pz]);
					}
				}
				audienceMax = Math.min(isSoftwareGl ? 140 : 220, slots.length);
				if (audienceMax > 0) {
					const seated = rm.audienceType === "seated";
					crowdSeatedMode = seated;
					const personGeo = new CylinderGeometry(0.14, 0.21, 1.0, 7);
					const personMat = new MeshStandardMaterial({ color: 0x3b4963, roughness: 0.9, metalness: 0.04, transparent: true, opacity: 0.82 });
					audienceInst = new InstancedMesh(personGeo, personMat, audienceMax);
					const sampledSlots = [];
					for (let i = 0; i < audienceMax; i++) {
						const slotIdx = Math.floor(((i * 37) % slots.length));
						sampledSlots.push(slots[slotIdx]);
					}
					const doors = [
						{ x: -w * 0.38, z: l * 0.5 - 0.8 },
						{ x: w * 0.38, z: l * 0.5 - 0.8 }
					];
					const curPhase = v3dResolveShowPhase(showStateRef.current);
					crowdAgents = v3dCreateCrowdAgents(sampledSlots, doors, {
						maxCount: audienceMax,
						seatedAudience: seated,
						stagger: true,
						startSeated: curPhase !== "doors"
					});
					const initH = seated ? 1.18 : 1.62;
					for (let i = 0; i < crowdAgents.length; i++) {
						const ag = crowdAgents[i];
						crowdDummyM.makeScale(1, (ag.seated && seated) ? initH : 1.62, 1);
						crowdDummyM.setPosition(ag.pos.x, ag.pos.y, ag.pos.z);
						audienceInst.setMatrixAt(i, crowdDummyM);
					}
					audienceInst.instanceMatrix.needsUpdate = true;
					roomGroup.add(audienceInst);
				}
			}

			// FOH desk
			roomGroup.add(buildFohDesk(l * 0.5 - Math.min(3.6, l * 0.25)));

			// Active patched stage channels, performer silhouettes, worn Shure lavs & spotlight beams
			const activeIds = Array.isArray(activeInputsRef.current) ? activeInputsRef.current : [];
			const micList = Array.isArray(sc.mics) ? sc.mics : [];
			if (activeIds.length > 0) {
				const ringGeo = new TorusGeometry(0.32, 0.028, 6, 16);
				const pulseRingGeo = new TorusGeometry(0.46, 0.024, 6, 16);
				const beamGeo = new CylinderGeometry(0.07, 0.72, 1.0, 10, 1, true);
				let baseGeo = null, poleGeo = null, capGeo = null, standMat = null;
				let perfTorsoGeo = null, perfLegsGeo = null, perfShoulderGeo = null, perfHeadGeo = null;
				let wornCollarGeo = null, wornEarGeo = null, wornDotGeo = null, wornPackGeo = null;
				let packMat = null, wornBandMat = null;
				const upRefZ = new Vector3(0, 0, 1);
				const upRefX = new Vector3(1, 0, 0);

				for (let idx = 0; idx < activeIds.length; idx++) {
					const i = activeIds[idx];
					// Fix mic lookup to match stripId rather than array index
					const me = v3dFindMicEntry(micList, i);
					const st = stripsRef.current[i] || null;
					const micId = (me && me.micId) || "sm58";
					const isWorn = v3dIsWornMic(micId);
					const wornPos = isWorn ? v3dGetWornPosition(micId) : null;
					const showPerformer = v3dShouldRenderPerformer(st?.cat, micId);
					const catHex = v3dColorForCat(st?.cat);

					const mx = (me && me.pos && typeof me.pos.x === "number") ? me.pos.x : (st && typeof st.stageX === "number" ? st.stageX : ((i % 8 - 3.5) * 1.2));
					const mz = (me && me.pos && typeof me.pos.z === "number") ? me.pos.z : (st && typeof st.stageZ === "number" ? st.stageZ : stageZ + 0.5);
					const my = (me && me.pos && typeof me.pos.y === "number") ? me.pos.y : stageY + 1.4;
					const floorY = (Math.abs(mx) <= stageW * 0.52 && mz >= stageZ - stageD * 0.55 && mz <= stageZ + stageD * 0.55) ? stageY : 0.04;
					const poleH = Math.max(0.25, my - floorY);
					let capsuleWorldY = floorY + poleH;
					let capMesh = null;

					if (showPerformer) {
						if (!perfTorsoGeo) {
							perfTorsoGeo = new CylinderGeometry(0.15, 0.19, 0.62, 7);
							perfLegsGeo = new CylinderGeometry(0.13, 0.11, 0.74, 7);
							perfShoulderGeo = new BoxGeometry(0.36, 0.12, 0.16);
							perfHeadGeo = new SphereGeometry(0.125, 8, 7);
						}
						const bodyMat = new MeshStandardMaterial({
							color: new Color(catHex).lerp(new Color(0x1f2937), 0.72),
							roughness: 0.78,
							metalness: 0.14
						});
						const headMat = new MeshStandardMaterial({
							color: new Color(catHex).lerp(new Color(0x94a3b8), 0.62),
							roughness: 0.65,
							metalness: 0.1
						});
						const perfGrp = new Group();
						const isSeated = my <= floorY + 1.38;
						const legScale = isSeated ? 0.58 : 1.0;
						const legH = 0.74 * legScale;
						const torsoY = legH + 0.31;
						const shoulderY = legH + 0.56;
						const headY = legH + 0.76;

						const legs = new Mesh(perfLegsGeo, bodyMat);
						legs.scale.set(1, legScale, 1);
						legs.position.y = legH * 0.5;
						const torso = new Mesh(perfTorsoGeo, bodyMat);
						torso.position.y = torsoY;
						const shoulders = new Mesh(perfShoulderGeo, bodyMat);
						shoulders.position.y = shoulderY;
						const head = new Mesh(perfHeadGeo, headMat);
						head.position.y = headY;
						perfGrp.add(legs, torso, shoulders, head);

						// Worn Shure lav/headset/earset: subtle indicator instead of a boom pole in front of face
						if (isWorn) {
							if (!wornDotGeo) {
								wornDotGeo = new SphereGeometry(0.036, 6, 6);
								wornPackGeo = new BoxGeometry(0.075, 0.11, 0.035);
								packMat = new MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
								wornBandMat = new MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75 });
							}
							const pack = new Mesh(wornPackGeo, packMat);
							pack.position.set(0, legH + 0.06, -0.155);
							perfGrp.add(pack);
							const dotMat = new MeshStandardMaterial({ color: catHex, emissive: 0x38bdf8, emissiveIntensity: 0.32, roughness: 0.25, metalness: 0.45 });
							const dot = new Mesh(wornDotGeo, dotMat);
							dot.userData = { isWornDot: true, micId, wornPosition: wornPos };
							if (wornPos === "ear" || wornPos === "headset") {
								if (!wornEarGeo) wornEarGeo = new TorusGeometry(0.06, 0.011, 5, 10);
								const earBand = new Mesh(wornEarGeo, wornBandMat);
								earBand.rotation.y = Math.PI * 0.5;
								earBand.position.set(0.115, headY - 0.02, 0.015);
								perfGrp.add(earBand);
								dot.position.set(0.095, headY - 0.055, 0.11);
								capsuleWorldY = floorY + headY - 0.055;
							} else if (wornPos === "forehead") {
								if (!wornCollarGeo) wornCollarGeo = new TorusGeometry(0.11, 0.015, 5, 10);
								const hairBand = new Mesh(wornCollarGeo, wornBandMat);
								hairBand.rotation.x = Math.PI * 0.5;
								hairBand.scale.set(1.12, 1.12, 1);
								hairBand.position.set(0, headY + 0.055, 0.01);
								perfGrp.add(hairBand);
								dot.position.set(0, headY + 0.055, 0.128);
								capsuleWorldY = floorY + headY + 0.055;
							} else {
								if (!wornCollarGeo) wornCollarGeo = new TorusGeometry(0.11, 0.015, 5, 10);
								const collar = new Mesh(wornCollarGeo, wornBandMat);
								collar.rotation.x = Math.PI * 0.5;
								collar.position.set(0, shoulderY + 0.03, 0.02);
								perfGrp.add(collar);
								dot.position.set(0, shoulderY - 0.08, 0.165);
								capsuleWorldY = floorY + shoulderY - 0.08;
							}
							perfGrp.add(dot);
							perfGrp.position.set(mx, floorY, mz);
							perfGrp.userData = { performer: true, stripIdx: i, worn: true, micId, wornPosition: wornPos };
							capMesh = dot;
						} else {
							perfGrp.position.set(mx, floorY, mz - 0.34);
							perfGrp.userData = { performer: true, stripIdx: i, worn: false, micId };
						}
						performerGroupsByStrip.set(i, {
							grp: perfGrp,
							baseX: mx,
							baseY: floorY,
							baseZ: isWorn ? mz : mz - 0.34
						});
						roomGroup.add(perfGrp);
					}

					if (!isWorn) {
						if (!baseGeo) {
							baseGeo = new CylinderGeometry(0.18, 0.21, 0.05, 8);
							poleGeo = new CylinderGeometry(0.02, 0.02, 1.0, 6);
							capGeo = new SphereGeometry(0.085, 8, 8);
							standMat = new MeshStandardMaterial({ color: 0x2c3447, roughness: 0.35, metalness: 0.8 });
						}
						const base = new Mesh(baseGeo, standMat);
						base.position.set(mx, floorY + 0.025, mz);
						const pole = new Mesh(poleGeo, standMat);
						pole.scale.set(1, poleH, 1);
						pole.position.set(mx, floorY + poleH * 0.5, mz);
						const capMat = new MeshStandardMaterial({ color: catHex, roughness: 0.3, metalness: 0.55 });
						const cap = new Mesh(capGeo, capMat);
						cap.position.set(mx, floorY + poleH, mz);
						roomGroup.add(base, pole, cap);
						capMesh = cap;
					}

					// Primary floor ring + secondary pulse voice ring for soundcheck beacons
					const ringMat = new MeshBasicMaterial({ color: catHex, transparent: true, opacity: 0.45, blending: 2, depthWrite: false });
					const ring = new Mesh(ringGeo, ringMat);
					ring.rotation.x = Math.PI * 0.5;
					ring.position.set(mx, floorY + 0.07, mz);
					const pulseRingMat = new MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.0, blending: 2, depthWrite: false });
					const pulseRing = new Mesh(pulseRingGeo, pulseRingMat);
					pulseRing.rotation.x = Math.PI * 0.5;
					pulseRing.position.set(mx, floorY + 0.085, mz);
					pulseRing.visible = false;
					roomGroup.add(ring, pulseRing);

					// Aimed translucent additive stage spotlight beam from overhead truss to stage position
					const fixX = v3dClamp(mx, -stageW * 0.48, stageW * 0.48);
					const fixY = trussY - 0.14;
					const fixZ = trussZ;
					const tgtY = floorY + 0.05;
					const dx = fixX - mx;
					const dy = fixY - tgtY;
					const dz = fixZ - mz;
					const beamLen = Math.max(1.0, Math.sqrt(dx * dx + dy * dy + dz * dz));
					const upAxis = new Vector3(dx, dy, dz).normalize();
					const refAxis = Math.abs(upAxis.z) > 0.9 ? upRefX : upRefZ;
					const rightAxis = new Vector3().crossVectors(upAxis, refAxis).normalize();
					const fwdAxis = new Vector3().crossVectors(rightAxis, upAxis).normalize();
					const beamMat = new MeshBasicMaterial({
						color: catHex,
						transparent: true,
						opacity: 0.0,
						side: 2,
						blending: 2,
						depthWrite: false
					});
					const beam = new Mesh(beamGeo, beamMat);
					beam.scale.set(1, beamLen, 1);
					beam.position.set((fixX + mx) * 0.5, (fixY + tgtY) * 0.5, (fixZ + mz) * 0.5);
					beam.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(rightAxis, upAxis, fwdAxis));
					beam.visible = false;
					beam.userData = { stripIdx: i, baseColor: catHex };
					roomGroup.add(beam);

					micRingByStrip.set(i, ring);
					micPulseRingByStrip.set(i, pulseRing);
					if (capMesh) micCapsuleByStrip.set(i, capMesh);
					micWorldPosByStrip.set(i, new Vector3(mx, capsuleWorldY, mz));
					beamMeshByStrip.set(i, beam);
				}
			}

			// Speakers + aimed translucent dispersion cones
			const spks = Array.isArray(sc.speakers) ? sc.speakers : [];
			for (let sIdx = 0; sIdx < spks.length; sIdx++) {
				roomGroup.add(buildSpeakerCabinet(spks[sIdx], isSmallRoom));
			}

			// Active Listener Avatar
			const lstCoords = v3dResolveListenerCoords(sc, listenerRef.current);
			listenerGroup = buildListenerAvatar(lstCoords);
			roomGroup.add(listenerGroup);

			// 3D Early Reflection Rays from SF.acoustics.generateIR(...).reflections
			const irData = irRef.current;
			if (showRaysRef.current && irData && Array.isArray(irData.reflections) && irData.reflections.length > 0) {
				const directPts = [
					irData.directSrc.x, irData.directSrc.y, irData.directSrc.z,
					irData.directDst.x, irData.directDst.y, irData.directDst.z
				];
				const dGeo = new BufferGeometry();
				dGeo.setAttribute("position", new Float32BufferAttribute(directPts, 3));
				roomGroup.add(new LineSegments(dGeo, new LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.65 })));

				const rayVerts = [];
				const rayVerts2 = [];
				for (let ri = 0; ri < irData.reflections.length; ri++) {
					const rf = irData.reflections[ri];
					const arr = rf.order === 1 ? rayVerts : rayVerts2;
					arr.push(
						rf.src.x, rf.src.y, rf.src.z,
						rf.hit.x, rf.hit.y, rf.hit.z,
						rf.hit.x, rf.hit.y, rf.hit.z,
						rf.dst.x, rf.dst.y, rf.dst.z
					);
				}
				if (rayVerts.length > 0) {
					const rGeo1 = new BufferGeometry();
					rGeo1.setAttribute("position", new Float32BufferAttribute(rayVerts, 3));
					roomGroup.add(new LineSegments(rGeo1, new LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })));
				}
				if (rayVerts2.length > 0) {
					const rGeo2 = new BufferGeometry();
					rGeo2.setAttribute("position", new Float32BufferAttribute(rayVerts2, 3));
					roomGroup.add(new LineSegments(rGeo2, new LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.25 })));
				}
			}

			// Source->Mic Bleed vectors (active channels only; top pairs > -26 dB when toggled on)
			if (showBleedRef.current && metricsRef.current && Array.isArray(metricsRef.current.bleedMatrix)) {
				const bm = metricsRef.current.bleedMatrix;
				const pairs = [];
				for (let r = 0; r < 24; r++) {
					if (!micWorldPosByStrip.has(r)) continue;
					for (let c = 0; c < 24; c++) {
						if (r === c || !bm[r] || !micWorldPosByStrip.has(c)) continue;
						const val = bm[r][c];
						if (typeof val === "number" && val > -26) pairs.push({ r, c, val });
					}
				}
				pairs.sort((a, b) => b.val - a.val);
				const top = pairs.slice(0, 12);
				const bleedVerts = [];
				for (let bi = 0; bi < top.length; bi++) {
					const pA = micWorldPosByStrip.get(top[bi].r);
					const pB = micWorldPosByStrip.get(top[bi].c);
					if (pA && pB) {
						bleedVerts.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
					}
				}
				if (bleedVerts.length > 0) {
					const bGeo = new BufferGeometry();
					bGeo.setAttribute("position", new Float32BufferAttribute(bleedVerts, 3));
					roomGroup.add(new LineSegments(bGeo, new LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.55 })));
				}
			}

			// Feedback halo + closed-loop arc objects (toggled via updateDynamicVisuals)
			ringHalo = new Mesh(
				new TorusGeometry(0.85, 0.065, 10, 28),
				new MeshBasicMaterial({ color: 0xe53935, transparent: true, opacity: 0.9, depthWrite: false })
			);
			ringHalo.rotation.x = Math.PI * 0.5;
			ringHalo.visible = false;
			roomGroup.add(ringHalo);

			feedbackArcGeo = new BufferGeometry();
			feedbackArcGeo.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
			feedbackArcMat = new LineBasicMaterial({ color: 0xff5252, transparent: true, opacity: 0.9 });
			feedbackArc = new Line(feedbackArcGeo, feedbackArcMat);
			feedbackArc.visible = false;
			roomGroup.add(feedbackArc);

			updateDynamicVisuals();
		};

		rebuildFnRef.current = rebuildRoom;
		updateDynamicFnRef.current = updateDynamicVisuals;
		stepCrowdFnRef.current = (dt) => {
			if (!crowdAgents || crowdAgents.length === 0) return;
			const phase = v3dResolveShowPhase(showStateRef.current);
			crowdSimTime += dt;
			const metersDb = liveMetersRef.current;
			let sum = 0;
			for (let mi = 0; mi < 8; mi++) sum += (typeof metersDb[mi] === "number" ? metersDb[mi] : -48);
			const energy = v3dClamp((sum / 8 + 48) / 42, 0.05, 1);
			v3dStepCrowdAgents(crowdAgents, dt, phase, {
				seatedAudience: crowdSeatedMode,
				energy,
				time: crowdSimTime
			});
		};
		rebuildRoom();

		let yaw = 0.48;
		let pitch = 0.4;
		let dist = 19;
		let dragging = false;
		let lastX = 0;
		let lastY = 0;

		const applyCamera = () => {
			const rm = sceneRef.current.room || { l: 18, w: 12, h: 5.5 };
			const l = rm.l || 18;
			const h = rm.h || 5.5;
			const mode = camPresetRef.current;
			if (mode === "foh") {
				const p = v3dResolveListenerCoords(sceneRef.current, "foh");
				camera.position.set(p.x, p.y + 0.55, p.z - 0.6);
				camera.lookAt(0, 1.8, -l * 0.5 + 3.2);
			} else if (mode === "wedge") {
				const p = v3dResolveListenerCoords(sceneRef.current, "wedge");
				camera.position.set(p.x + 0.9, p.y + 0.3, p.z + 2.8);
				camera.lookAt(0, 1.3, -l * 0.5 + 2.9);
			} else if (mode === "balcony") {
				const p = v3dResolveListenerCoords(sceneRef.current, "balcony");
				camera.position.set(p.x, Math.min(h - 0.7, p.y + 0.4), p.z);
				camera.lookAt(0, 1.5, -l * 0.5 + 3.5);
			} else {
				const scaledDist = dist * Math.max(0.95, l / 18);
				camera.position.set(
					Math.sin(yaw) * scaledDist,
					Math.max(3.2, Math.sin(pitch) * scaledDist),
					Math.cos(yaw) * scaledDist
				);
				camera.lookAt(0, 1.4, -0.5);
			}
		};

		let rafId = 0;
		let timerId = 0;
		let renderBusy = false;
		let renderDirty = false;
		let disposed = false;

		const afterDraw = (cb) => {
			if (disposed) return;
			const gl = renderer.getContext();
			const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
			if (sync) {
				gl.flush();
				const poll = () => {
					if (disposed) {
						gl.deleteSync(sync);
						return;
					}
					if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
						timerId = window.setTimeout(poll, 8);
					} else {
						gl.deleteSync(sync);
						timerId = window.setTimeout(cb, 65);
					}
				};
				timerId = window.setTimeout(poll, 8);
			} else {
				timerId = window.setTimeout(cb, 65);
			}
		};

		const requestRender = () => {
			if (disposed) return;
			if (renderBusy) {
				renderDirty = true;
				return;
			}
			renderBusy = true;
			rafId = requestAnimationFrame(() => {
				if (disposed) return;
				renderDirty = false;
				applyCamera();
				updateDynamicVisuals();
				renderer.render(scene, camera);
				const done = () => {
					renderBusy = false;
					if (renderDirty) requestRender();
				};
				if (isSoftwareGl) afterDraw(done);
				else done();
			});
		};
		requestRenderRef.current = requestRender;

		// Subscribe to live meter stream for mic stage pulsing (throttled for smooth perf)
		let lastMeterRender = 0;
		const unsubMeters = (SF.bus && typeof SF.bus.on === "function")
			? SF.bus.on("meters", (payload) => {
				if (!payload || !Array.isArray(payload.strips)) return;
				liveMetersRef.current = payload.strips;
				const now = performance.now();
				const minGap = isSoftwareGl ? 500 : 100;
				if (now - lastMeterRender >= minGap) {
					lastMeterRender = now;
					requestRender();
				}
			})
			: () => {};

		const handleResize = () => {
			const cw = Math.max(240, container.clientWidth);
			const ch = Math.max(220, container.clientHeight);
			camera.aspect = cw / ch;
			camera.updateProjectionMatrix();
			renderer.setSize(cw, ch, false);
			requestRender();
		};
		handleResizeRef.current = handleResize;
		const dom = renderer.domElement;
		let draggedObj = null;
		let lastCommitTs = 0;
		const computePointerRay = (clientX, clientY) => {
			const rect = dom.getBoundingClientRect();
			const rw = Math.max(1, rect.width);
			const rh = Math.max(1, rect.height);
			const ndcX = ((clientX - rect.left) / rw) * 2 - 1;
			const ndcY = -((clientY - rect.top) / rh) * 2 + 1;
			const worldPt = new Vector3(ndcX, ndcY, 0.5).unproject(camera);
			const dir = worldPt.sub(camera.position).normalize();
			return {
				rayOrigin: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
				rayDir: { x: dir.x, y: dir.y, z: dir.z }
			};
		};
		const commitObjectPos = (obj, pos) => {
			if (!obj || !pos) return;
			const curCtx = ctxRef.current;
			const r = (SF.show && typeof SF.show.getRunner === "function") ? SF.show.getRunner() : null;
			if (obj.kind === "mic" && typeof obj.stripId === "number") {
				if (r && typeof r.placeMic === "function") {
					r.placeMic(obj.stripId, { pos });
				} else if (curCtx && typeof curCtx.setAcousticScene === "function") {
					curCtx.setAcousticScene((prev) => {
						if (!prev || !Array.isArray(prev.mics)) return prev;
						return {
							...prev,
							mics: prev.mics.map((m) => (m && m.stripId === obj.stripId ? { ...m, pos: { ...(m.pos || {}), ...pos } } : m))
						};
					});
				}
			} else if (obj.kind === "speaker" && obj.id) {
				if (r && typeof r.placeSpeaker === "function") {
					r.placeSpeaker(obj.id, { pos });
				} else if (curCtx && typeof curCtx.setAcousticScene === "function") {
					curCtx.setAcousticScene((prev) => {
						if (!prev || !Array.isArray(prev.speakers)) return prev;
						return {
							...prev,
							speakers: prev.speakers.map((sp) => (sp && sp.id === obj.id ? { ...sp, pos: { ...(sp.pos || {}), ...pos } } : sp))
						};
					});
				}
			}
		};
		const onDown = (e) => {
			if (dragModeRef.current) {
				const { rayOrigin, rayDir } = computePointerRay(e.clientX, e.clientY);
				const picked = v3dPickAndDragTarget({
					rayOrigin,
					rayDir,
					scene: sceneRef.current,
					activeInputIndices: activeInputsRef.current
				});
				if (picked) {
					draggedObj = picked;
					dom.style.cursor = "move";
					setDragStatusRef.current?.(`${picked.label}: (${picked.pos.x.toFixed(2)}, ${picked.pos.y.toFixed(2)}, ${picked.pos.z.toFixed(2)})`);
					return;
				}
			}
			dragging = true;
			lastX = e.clientX;
			lastY = e.clientY;
		};
		const onMove = (e) => {
			if (draggedObj) {
				const { rayOrigin, rayDir } = computePointerRay(e.clientX, e.clientY);
				const res = v3dPickAndDragTarget({
					rayOrigin,
					rayDir,
					scene: sceneRef.current,
					target: draggedObj,
					planeY: draggedObj.pos.y
				});
				if (res && res.pos) {
					draggedObj.pos = res.pos;
					if (res.scene) sceneRef.current = res.scene;
					setDragStatusRef.current?.(`${draggedObj.label}: (${res.pos.x.toFixed(2)}, ${res.pos.y.toFixed(2)}, ${res.pos.z.toFixed(2)})`);
					rebuildFnRef.current?.();
					requestRenderRef.current?.();
					const now = performance.now();
					if (now - lastCommitTs >= 40) {
						lastCommitTs = now;
						commitObjectPos(draggedObj, res.pos);
					}
				}
				return;
			}
			if (!dragging) return;
			const dx = e.clientX - lastX;
			const dy = e.clientY - lastY;
			lastX = e.clientX;
			lastY = e.clientY;
			if (camPresetRef.current !== "aerial") {
				camPresetRef.current = "aerial";
				setCamPreset("aerial");
			}
			yaw -= dx * 0.008;
			pitch = v3dClamp(pitch + dy * 0.008, 0.12, 1.32);
			requestRender();
		};
		const onUp = () => {
			if (draggedObj) {
				commitObjectPos(draggedObj, draggedObj.pos);
				draggedObj = null;
				dom.style.cursor = "";
				return;
			}
			dragging = false;
		};
		const onWheel = (e) => {
			e.preventDefault();
			dist = v3dClamp(dist + e.deltaY * 0.02, 9, 72);
			requestRender();
		};
		dom.addEventListener("pointerdown", onDown);
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		dom.addEventListener("wheel", onWheel, { passive: false });
		window.addEventListener("resize", handleResize);
		handleResize();

		return () => {
			disposed = true;
			unsubMeters();
			cancelAnimationFrame(rafId);
			clearTimeout(timerId);
			dom.removeEventListener("pointerdown", onDown);
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			dom.removeEventListener("wheel", onWheel);
			window.removeEventListener("resize", handleResize);
			v3dDisposeObjectTree(roomGroup, protectedTextures);
			floorGridTex.dispose();
			scene.environment = null;
			envTarget.dispose();
			renderer.dispose();
		};
	}, []);

	const presetList = ac && ac.ROOM_PRESETS ? Object.values(ac.ROOM_PRESETS) : [
		{ id: "club", name: "Live Music Club", l: 18, w: 12, h: 5.5 },
		{ id: "ballroom", name: "Hotel Ballroom", l: 32, w: 22, h: 8.5 },
		{ id: "theater", name: "Performing Arts Theater", l: 26, w: 18, h: 11 }
	];
	const worstHz = effMetrics.worstFeedbackHz || effFeedbackHz;
	const worstMicLabel = typeof effMetrics.worstMicStripId === "number" ? `CH ${String(effMetrics.worstMicStripId + 1).padStart(2, "0")}` : "CH 04";
	const worstSpkLabel = effMetrics.worstSpeakerId || "M1-Wedge1";

	const showApi = SF.show || null;
	const runnerRefObj = (showApi && typeof showApi.getRunner === "function") ? showApi.getRunner() : null;
	const showTemplates = (showApi && typeof showApi.listTemplates === "function") ? showApi.listTemplates() : [];
	const hasSelectedInList = showTemplates.some((t) => t && t.id === selectedTemplateId);
	const showPhase = v3dResolveShowPhase(showState);
	const phaseMeta = v3dGetPhaseMeta(showPhase);
	const showStatus = (showState && showState.status) || "idle";
	const currentCue = (showState && showState.currentCue) || null;
	const scData = (showState && showState.soundcheck) || null;
	const scChannelEntries = (scData && scData.channels && typeof scData.channels === "object")
		? Object.keys(scData.channels).map((k) => scData.channels[k]).filter((c) => c && typeof c.ch === "number").sort((a, b) => a.ch - b.ch)
		: [];
	const scActiveTestCh = (scData && typeof scData.activeTestCh === "number") ? scData.activeTestCh : null;
	const scReadMics = (scData && typeof scData.readMics === "number") ? scData.readMics : 0;
	const scTotalMics = (scData && typeof scData.totalMics === "number") ? scData.totalMics : scChannelEntries.length;
	const countdownVal = (showPhase === "soundcheck" && scData && typeof scData.remainingSec === "number")
		? scData.remainingSec
		: ((showState && typeof showState.countdownSec === "number") ? showState.countdownSec : 0);
	const ambState = (showState && showState.ambience) || { enabled: false, profile: "show_quiet", levelDb: -34, auto: true };
	const ambLevelDb = typeof ambState.levelDb === "number" ? ambState.levelDb : -34;
	const ambProfileLabel = String(ambState.profile || "show_quiet").replace(/_/g, " ");

	const handleShowLoad = () => {
		if (!runnerRefObj) return;
		if (selectedTemplateId === "current_rig_custom" && typeof runnerRefObj.buildFromCurrentRig === "function" && showApi && typeof showApi.getTemplate === "function" && !showApi.getTemplate("current_rig_custom")) {
			runnerRefObj.buildFromCurrentRig();
			return;
		}
		if (typeof runnerRefObj.load === "function") {
			lastSyncedTplRef.current = selectedTemplateId;
			runnerRefObj.load(selectedTemplateId);
		}
	};
	const handleShowBuildFromRig = () => {
		if (!runnerRefObj || typeof runnerRefObj.buildFromCurrentRig !== "function") return;
		const next = runnerRefObj.buildFromCurrentRig();
		if (next && next.templateId) {
			lastSyncedTplRef.current = next.templateId;
			setSelectedTemplateId(next.templateId);
		}
	};
	const handleShowGo = () => {
		if (runnerRefObj && typeof runnerRefObj.go === "function") runnerRefObj.go();
	};
	const handleShowPause = () => {
		if (runnerRefObj && typeof runnerRefObj.togglePause === "function") runnerRefObj.togglePause();
	};
	const handleShowAdvancePhase = () => {
		if (runnerRefObj && typeof runnerRefObj.advancePhase === "function") runnerRefObj.advancePhase();
		else if (runnerRefObj && typeof runnerRefObj.go === "function") runnerRefObj.go();
	};
	const handleSkipCountdown = () => {
		if (runnerRefObj && typeof runnerRefObj.skipCountdown === "function") runnerRefObj.skipCountdown();
	};
	const handleCancelCountdown = () => {
		if (runnerRefObj && typeof runnerRefObj.cancelCountdown === "function") runnerRefObj.cancelCountdown();
	};
	const handleReadNextMic = () => {
		if (runnerRefObj && typeof runnerRefObj.readNextMic === "function") runnerRefObj.readNextMic();
	};
	const handleReadMic = (ch) => {
		if (runnerRefObj && typeof runnerRefObj.readMic === "function") runnerRefObj.readMic(ch);
	};
	const handleToggleAmbience = () => {
		if (runnerRefObj && typeof runnerRefObj.setAmbience === "function") {
			runnerRefObj.setAmbience({ enabled: !ambState.enabled });
		}
	};
	const handleAmbienceLevel = (val) => {
		if (runnerRefObj && typeof runnerRefObj.setAmbience === "function") {
			runnerRefObj.setAmbience({ levelDb: Number(val) });
		}
	};

	const handleToggleDragMode = () => {
		setDragMode((prev) => {
			const next = !prev;
			if (!next) setDragStatus("");
			return next;
		});
	};
	const handleToggleFullscreen = () => {
		const next = !isFullscreen;
		setIsFullscreen(next);
		if (next && ctx && ctx.flow && typeof ctx.flow.lockFullscreenShow === "function") {
			ctx.flow.lockFullscreenShow();
		} else if (!next && ctx && ctx.flow && typeof ctx.flow.exitFullscreenShow === "function") {
			ctx.flow.exitFullscreenShow();
		} else if (ctx && typeof ctx.setFlow === "function") {
			ctx.setFlow((prev) => ({ ...(prev || {}), fullscreenShow: next }));
		} else if (ctx && typeof ctx.setFullscreenShow === "function") {
			ctx.setFullscreenShow(next);
		}
		try {
			if (next) {
				if (simRootRef.current && typeof simRootRef.current.requestFullscreen === "function" && !document.fullscreenElement) {
					Promise.resolve(simRootRef.current.requestFullscreen()).catch(() => {});
				}
			} else if (typeof document !== "undefined" && document.fullscreenElement && typeof document.exitFullscreen === "function") {
				Promise.resolve(document.exitFullscreen()).catch(() => {});
			}
		} catch {}
	};
	const handleSoftKeyTrigger = (sk) => {
		if (!sk) return;
		setLastSoftKey(sk.key);
		if (SF.bus && typeof SF.bus.emit === "function") {
			SF.bus.emit("show:softkey", { key: sk.key, action: sk.action, source: "venue_hud" });
		} else if (runnerRefObj && typeof runnerRefObj.handleSoftKey === "function") {
			runnerRefObj.handleSoftKey({ key: sk.key, action: sk.action, source: "venue_hud" });
		}
	};

	const isFirstPerson = v3dIsFirstPersonPreset(camPreset);
	const selTarget = (ctx && ctx.selectedTarget) || null;
	const isBusTarget = Boolean(selTarget && selTarget.kind === "bus" && selTarget.bus);
	const effectiveSelectedCh = (!isBusTarget && selTarget && typeof selTarget.ch === "number")
		? selTarget.ch
		: ((ctx && typeof ctx.selectedCh === "number") ? ctx.selectedCh : localSelectedCh);
	const fpSelectedCh = activeInputIndices.includes(effectiveSelectedCh) ? effectiveSelectedCh : (activeInputIndices[0] ?? 0);
	const fpSelStrip = effStrips[fpSelectedCh] || null;
	const fpSelGrDb = Number((fpMeters.gr && fpMeters.gr[fpSelectedCh]) ?? 0);
	const fpBusKey = isBusTarget ? String(selTarget.bus) : String((ctx && ctx.busMode) || "LR");
	const fpBusMaster = (effBusMasters && effBusMasters[fpBusKey]) || { fader: 0, mute: false, delayEnabled: false, delayMs: 0, geqCuts: {} };
	const fpBusDef = (typeof MIX_BUS_DEFS !== "undefined" && Array.isArray(MIX_BUS_DEFS))
		? (MIX_BUS_DEFS.find((b) => b.key === fpBusKey) || null)
		: null;
	const fpBusLabel = (fpBusMaster.label && fpBusMaster.label.trim()) || (fpBusDef && fpBusDef.full) || fpBusKey;
	const fpGeqFreqs = v3dGetGeqFreqs();
	const fpBusGeqMap = (fpBusMaster.geqCuts && typeof fpBusMaster.geqCuts === "object") ? fpBusMaster.geqCuts : {};
	const fpBusGeqCuts = Object.entries(fpBusGeqMap)
		.filter(([, v]) => Math.abs(Number(v) || 0) >= 0.5)
		.slice(0, 4)
		.map(([hz, v]) => `${v3dFmtHz(hz)}:${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(0)}`);
	const fpConn = (ctx && ctx.connection) || null;
	const bank1To12 = activeInputIndices.filter((ch) => ch < 12);
	const bank13To24 = activeInputIndices.filter((ch) => ch >= 12);
	const visibleFpChannels = fpBank === "all"
		? activeInputIndices
		: (fpBank === "13-24"
			? (bank13To24.length > 0 ? bank13To24 : bank1To12)
			: (bank1To12.length > 0 ? bank1To12 : bank13To24));
	const globalGbfDb = typeof effMetrics.gbfDb === "number" && Number.isFinite(effMetrics.gbfDb) ? effMetrics.gbfDb : 8.0;
	const wallSharePct = typeof effMetrics.wallReflectionSharePct === "number" && Number.isFinite(effMetrics.wallReflectionSharePct)
		? Math.round(effMetrics.wallReflectionSharePct)
		: null;
	const fpWorstFbHz = typeof effMetrics.worstFeedbackHz === "number" && Number.isFinite(effMetrics.worstFeedbackHz)
		? effMetrics.worstFeedbackHz
		: effFeedbackHz;
	const fpWorstMicId = typeof effMetrics.worstMicStripId === "number" ? effMetrics.worstMicStripId : null;
	const fpSelMicEntry = v3dFindMicEntry(activeScene.mics, fpSelectedCh);
	const fpSelMicId = (fpSelMicEntry && fpSelMicEntry.micId) || (fpSelStrip && fpSelStrip.micId) || null;
	const fpSelMicMeta = fpSelMicEntry ? v3dGetMicMeta(fpSelMicEntry.micId) : null;
	const fpSelMicShort = v3dShortMicName(fpSelMicMeta) || (fpSelMicId ? String(fpSelMicId).toUpperCase() : "");
	const fpSelPerMic = Array.isArray(effMetrics.perMic)
		? (effMetrics.perMic.find((m) => m && m.stripId === fpSelectedCh) || null)
		: null;
	const fpSelPerMicByIdx = (effMetrics && effMetrics.perMic && effMetrics.perMic[fpSelectedCh]) ? effMetrics.perMic[fpSelectedCh] : null;
	const isFpSelClosedLoop = !isBusTarget && Boolean(
		(SF.acoustics && typeof SF.acoustics.isClosedLoopInput === "function" && SF.acoustics.isClosedLoopInput(fpSelMicId, fpSelStrip))
		|| (fpSelPerMic && fpSelPerMic.closedLoop === true)
		|| (fpSelPerMicByIdx && fpSelPerMicByIdx.closedLoop === true && (fpSelPerMicByIdx.stripId == null || fpSelPerMicByIdx.stripId === fpSelectedCh))
	);
	const fpSelMicGbf = (!isBusTarget && fpSelPerMic && typeof fpSelPerMic.gbfDb === "number" && Number.isFinite(fpSelPerMic.gbfDb) && fpSelPerMic.gbfDb < 47)
		? fpSelPerMic.gbfDb
		: globalGbfDb;
	const fpBadgeGbf = isBusTarget ? globalGbfDb : fpSelMicGbf;
	const fpIsRinging = !isFpSelClosedLoop && (fpBadgeGbf <= 0 || (Boolean(effMetrics.ringAlert) && fpBadgeGbf < 3));
	const fpIsGbfWarn = !isFpSelClosedLoop && !fpIsRinging && fpBadgeGbf < 6;
	const fpSelSensMvPa = (fpSelMicMeta && typeof fpSelMicMeta.sensitivityMvPa === "number") ? fpSelMicMeta.sensitivityMvPa : null;
	const fpSelSensDbvPa = (fpSelPerMic && typeof fpSelPerMic.sensitivityDbvPa === "number" && Number.isFinite(fpSelPerMic.sensitivityDbvPa))
		? fpSelPerMic.sensitivityDbvPa
		: (fpSelSensMvPa ? Number((20 * Math.log10(fpSelSensMvPa / 1000)).toFixed(1)) : null);
	const fpSelGainDb = (fpSelStrip && typeof fpSelStrip.gain === "number" && Number.isFinite(fpSelStrip.gain)) ? fpSelStrip.gain : 28;
	const fpSelMeterDb = Number((fpMeters.strips && fpMeters.strips[fpSelectedCh]) ?? -48);
	const fpSelIsClip = fpSelMeterDb >= -1 || (fpSelStrip && typeof fpSelStrip.gain === "number" && fpSelStrip.gain >= 50 && !fpSelStrip.pad);
	const fpNearestGeqIdx = fpGeqFreqs.reduce((bestIdx, hz, idx) => (
		Math.abs(Math.log2(Math.max(1, hz) / Math.max(1, fpWorstFbHz))) < Math.abs(Math.log2(Math.max(1, fpGeqFreqs[bestIdx]) / Math.max(1, fpWorstFbHz)))
			? idx
			: bestIdx
	), 0);

	const dispatchFpControl = (ev) => {
		if (ctx && typeof ctx.applyControl === "function") ctx.applyControl(ev, "ui");
	};
	const handleFpSelectCh = (ch) => {
		setLocalSelectedCh(ch);
		setFpScreenOpen(true);
		triggerFpScreenPulse();
		maybeAutoSwitchFpBank(ch);
		if (ctx && typeof ctx.applyControl === "function") {
			ctx.applyControl({ control: "sel", ch }, "ui");
		}
		if (ctx && typeof ctx.setSelectedCh === "function") ctx.setSelectedCh(ch);
		if (ctx && typeof ctx.setSelectedTarget === "function") {
			ctx.setSelectedTarget({ kind: "ch", ch, bus: fpBusKey, control: "sel", source: "ui", at: Date.now() });
		}
	};
	const handleFpSelectBus = (bus) => {
		setFpScreenOpen(true);
		triggerFpScreenPulse();
		if (ctx && typeof ctx.applyControl === "function") {
			ctx.applyControl({ control: "bus_sel", bus }, "ui");
		}
		if (ctx && typeof ctx.setBusMode === "function") ctx.setBusMode(bus);
		if (ctx && typeof ctx.setSelectedTarget === "function") {
			ctx.setSelectedTarget({ kind: "bus", bus, ch: fpSelectedCh, control: "bus_sel", source: "ui", at: Date.now() });
		}
	};
	const fpFmtDb = (val) => {
		const n = Number(val ?? -60);
		if (!Number.isFinite(n) || n <= -59) return "-∞";
		const rounded = Math.round(n);
		if (rounded === 0) return "+0";
		return `${rounded > 0 ? "+" : ""}${rounded}`;
	};
	const makeFpFaderHandlers = (target, currentDb, onChangeDb, onSelectTarget) => {
		const key = target.kind === "bus" ? `bus-${target.bus}` : `ch-${target.ch}`;
		const readDb = (el, clientY) => {
			const rect = el.getBoundingClientRect();
			const ratio = v3dClamp(1 - (clientY - rect.top) / Math.max(1, rect.height), 0, 1);
			return Math.round(v3dFaderRatioToDb(ratio));
		};
		return {
			onClick: (e) => {
				e.stopPropagation();
			},
			onPointerDown: (e) => {
				e.stopPropagation();
				try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
				const nextDb = readDb(e.currentTarget, e.clientY);
				fpDragStateRef.current = { key, pointerId: e.pointerId, lastDb: nextDb };
				setFpDragging({ key, db: nextDb });
				if (typeof onSelectTarget === "function") onSelectTarget();
				onChangeDb(nextDb);
			},
			onPointerMove: (e) => {
				const stDrag = fpDragStateRef.current;
				if (!stDrag || stDrag.key !== key) return;
				e.stopPropagation();
				const nextDb = readDb(e.currentTarget, e.clientY);
				if (nextDb !== stDrag.lastDb) {
					stDrag.lastDb = nextDb;
					setFpDragging({ key, db: nextDb });
					onChangeDb(nextDb);
				}
			},
			onPointerUp: (e) => {
				const stDrag = fpDragStateRef.current;
				if (!stDrag || stDrag.key !== key) return;
				e.stopPropagation();
				try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
				fpDragStateRef.current = null;
				setFpDragging(null);
			},
			onPointerCancel: (e) => {
				const stDrag = fpDragStateRef.current;
				if (!stDrag || stDrag.key !== key) return;
				try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
				fpDragStateRef.current = null;
				setFpDragging(null);
			},
			onWheel: (e) => {
				e.stopPropagation();
				if (typeof e.preventDefault === "function") e.preventDefault();
				const delta = e.deltaY < 0 ? 1 : -1;
				const base = Number.isFinite(Number(currentDb)) ? Number(currentDb) : -60;
				const nextDb = Math.round(v3dClamp(base + delta, -60, 10));
				if (typeof onSelectTarget === "function") onSelectTarget();
				onChangeDb(nextDb);
			}
		};
	};
	const peqSvgW = 200;
	const peqSvgH = 58;
	const peqSvgPath = v3dBuildPeqCurvePath(fpSelStrip, peqSvgW, peqSvgH);
	const peqBandsSafe = (fpSelStrip && Array.isArray(fpSelStrip.peqBands) && fpSelStrip.peqBands.length >= 4)
		? fpSelStrip.peqBands.slice(0, 4)
		: [
			{ freq: 100, gain: 0, q: 1.4, type: "lowshelf" },
			{ freq: 400, gain: 0, q: 1.4, type: "peaking" },
			{ freq: 2000, gain: 0, q: 1.4, type: "peaking" },
			{ freq: 8000, gain: 0, q: 1.4, type: "highshelf" }
		];
	const activePeqBandIdx = v3dClamp(fpSelectedPeqBand, 0, peqBandsSafe.length - 1);
	const activePeqBand = peqBandsSafe[activePeqBandIdx] || peqBandsSafe[0];
	const fpPeqLabels = ["LF", "LM", "HM", "HF"];
	const fpShowFbMarker = !isFpSelClosedLoop && globalGbfDb < 6 && Number.isFinite(fpWorstFbHz);
	const fpFbMarkerX = v3dFreqToSvgX(fpWorstFbHz, peqSvgW);
	const rpgState = (showState && showState.rpg) || {};
	const rpgObjs = Array.isArray(rpgState.objectives) ? rpgState.objectives : [];
	const rpgDoneCount = rpgObjs.filter((o) => o && o.done).length;
	const rpgLevel = rpgState.level || 1;
	const rpgXp = rpgState.xpEarned || 0;
	const rpgPhaseLabel = (rpgState.phaseLabel && String(rpgState.phaseLabel).trim())
		|| (showPhase === "idle" ? "STANDBY" : phaseMeta.label);
	const fpNarratorText = showStatus === "idle"
		? "Standby — Press GO or SK1 to begin. Faders stay under your manual control."
		: (rpgState.narratorLine || "Monitor levels and watch the phase cues. Faders stay under your manual control.");
	const fpNextPrepSummary = typeof rpgState.nextPrepSummary === "string" ? rpgState.nextPrepSummary.trim() : "";
	const fpNextPrepSteps = Array.isArray(rpgState.nextPrepSteps) ? rpgState.nextPrepSteps : [];
	const fpManualMixMode = (showState && typeof showState.manualMixMode === "boolean") ? showState.manualMixMode : true;
	const rawPhaseCd = (showState && showState.phaseCountdown) || busCountdown || null;
	const phaseCd = (rawPhaseCd && (rawPhaseCd.active || rawPhaseCd.isGo)) ? rawPhaseCd : null;
	const phaseCdIsGo = Boolean(phaseCd && (phaseCd.isGo || Number(phaseCd.secondsLeft) <= 0));
	const phaseCdFromLabel = phaseCd ? v3dGetPhaseMeta(phaseCd.fromPhase || showPhase).label : "";
	const phaseCdToLabel = phaseCd ? (phaseCd.toPhaseLabel || v3dGetPhaseMeta(phaseCd.toPhase).label) : "";
	const phaseCdSteps = (phaseCd && Array.isArray(phaseCd.prepSteps)) ? phaseCd.prepSteps : [];

	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				ref: simRootRef,
				"data-testid": "venue-sim-root",
				className: `lg:col-span-8 bg-[#13171F] border border-[#262D3D] rounded-lg p-3 flex flex-col gap-2.5 ${isFullscreen ? "sf-v3d-fullscreen" : ""}`,
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("h2", { className: "text-sm font-semibold text-[#E8EDF5]", children: "3D Acoustic Venue & Stage Plot" }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "text-xs text-[#8E9BB0] font-mono tabular-nums",
										children: [
											"RT60: ",
											Number(effMetrics.rt60 ?? 0).toFixed(2),
											"s · FOH: ",
											effMetrics.fohSpl,
											" dB · STI: ",
											effMetrics.stiApprox != null ? effMetrics.stiApprox.toFixed(2) : "—",
											" · GBF: ",
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: effMetrics.ringAlert ? "text-[#E53935] font-semibold" : "text-[#10B981] font-semibold",
												children: [effMetrics.gbfDb >= 0 ? `+${effMetrics.gbfDb.toFixed(1)}` : effMetrics.gbfDb.toFixed(1), " dB"]
											})
										]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center gap-1.5",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "flex items-center gap-1 bg-[#0C0E12] p-1 rounded border border-[#222938]",
										children: [
											["aerial", "Aerial"],
											["foh", "FOH"],
											["wedge", "Wedge"],
											["balcony", "Balcony"]
										].map(([k, label]) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => {
												setCamPreset(k);
												if (k !== "aerial" && ctx && typeof ctx.setListener === "function") ctx.setListener(k);
											},
											className: `px-2 py-1 text-xs font-mono rounded transition-colors ${camPreset === k ? "bg-[#22A7F0] text-[#08131D] font-semibold" : "text-[#8E9BB0] hover:text-white"}`,
											children: label
										}, k))
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										"data-testid": "venue-drag-mode",
										onClick: handleToggleDragMode,
										className: `sf-v3d-toggle is-amber ${dragMode ? "is-on" : ""}`,
										children: "3D Drag & Drop Place"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => setShowHeatmap((v) => !v),
										className: `sf-v3d-toggle ${showHeatmap ? "is-on" : ""}`,
										children: "SPL Map"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => setShowRays((v) => !v),
										className: `sf-v3d-toggle is-green ${showRays ? "is-on" : ""}`,
										children: "Rays"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => setShowBleed((v) => !v),
										className: `sf-v3d-toggle is-amber ${showBleed ? "is-on" : ""}`,
										children: "Bleed"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										"data-testid": "venue-fullscreen-btn",
										onClick: handleToggleFullscreen,
										className: `sf-v3d-toggle ${isFullscreen ? "is-on" : ""}`,
										children: isFullscreen ? "Exit Fullscreen" : "Lock Fullscreen Show Sim"
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: `relative ${isFullscreen ? "flex-1" : ""} bg-[#0B0E14] border border-[#222938] rounded overflow-hidden`,
						style: isFullscreen ? { minHeight: 460 } : { height: isFirstPerson && fpExpanded ? 580 : 430 },
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { ref: mountRef, "data-testid": "venue-3d-mount", className: "w-full h-full" }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "absolute top-2.5 left-2.5 flex flex-col gap-1 pointer-events-none",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "bg-[#0C0E12]/90 border border-[#262D3D] rounded px-2.5 py-1 font-mono text-[11px] text-[#D5DEE9]",
										children: dragMode
											? "3D Drag & Drop Place · Click & drag mic/speaker across stage"
											: camPreset === "aerial" ? "Aerial Orbit · Drag to rotate, scroll to zoom" : camPreset === "foh" ? "FOH Mixing Desk POV" : camPreset === "balcony" ? "Balcony Listener POV" : "Stage Wedge POV"
									}),
									(dragMode || dragStatus) && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										"data-testid": "venue-drag-status",
										className: "bg-[#1C1608]/95 border border-[#F59E0B]/60 rounded px-2.5 py-0.5 font-mono text-[10px] text-[#FDE68A]",
										children: dragStatus || "Drag ready — click any mic or speaker"
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "sf-v3d-tr-hud",
								style: isFirstPerson
									? {
										maxHeight: fpExpanded ? "calc(100% - 288px)" : "calc(100% - 68px)",
										display: "flex",
										flexDirection: "column",
										overflow: "hidden"
									}
									: void 0,
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-1.5",
										style: { flexShrink: 0 },
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: `sf-v3d-phase ${phaseMeta.cls}`,
												children: phaseMeta.label
											}),
											(showStatus === "running" || showStatus === "paused" || showPhase === "soundcheck") && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "sf-v3d-chip tabular-nums",
												children: v3dFormatCountdown(countdownVal)
											})
										]
									}),
									isFirstPerson && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										"data-testid": "venue-fp-objectives-popup",
										className: `sf-v3d-fp-obj-popup phase-${showPhase}`,
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center justify-between gap-1.5",
												style: { flexShrink: 0 },
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-1 min-w-0 flex-wrap",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: `sf-v3d-phase ${phaseMeta.cls}`,
																style: { fontSize: "8.5px", padding: "1.5px 5px" },
																children: rpgPhaseLabel
															}),
															/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																className: "sf-v3d-fp-xp-pill tabular-nums",
																children: ["LV ", rpgLevel, " · ", rpgXp, " XP"]
															})
														]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														"data-testid": "venue-fp-objectives-toggle",
														onClick: () => setFpObjMinimized((v) => !v),
														className: "sf-v3d-btn",
														style: { padding: "1.5px 6px", fontSize: "8.5px" },
														title: fpObjMinimized ? "Expand objectives & narrator" : "Minimize objectives & narrator",
														children: fpObjMinimized ? "Expand" : "Minimize"
													})
												]
											}),
											!fpObjMinimized && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "sf-v3d-fp-obj-body",
												style: isFullscreen ? { maxHeight: "350px" } : void 0,
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														"data-testid": "venue-fp-narrator-line",
														className: "sf-v3d-fp-obj-narrator",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: "text-[8.5px] font-bold uppercase tracking-wider text-[#7DD3FC] mr-1.5",
																children: "Narrator:"
															}),
															fpNarratorText
														]
													}),
													(fpNextPrepSteps.length > 0 || fpNextPrepSummary) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "sf-v3d-fp-obj-prep",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																className: "flex items-center justify-between gap-1",
																children: [
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "px-1.5 py-0.5 rounded bg-[#2E2109] border border-[#F59E0B] text-[#FDE68A] text-[8px] font-bold uppercase tracking-wide",
																		children: fpManualMixMode ? "Manual Faders" : "Cue Prep"
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "text-[8.5px] text-[#FDE68A]/85 font-semibold",
																		children: "Your Next Move"
																	})
																]
															}),
															fpNextPrepSummary && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
																className: "text-[9.5px] text-[#FEF3C7]",
																children: fpNextPrepSummary
															}),
															fpNextPrepSteps.slice(0, 4).map((st, si) => /* @__PURE__ */ import_jsx_runtime.jsx("div", {
																className: "sf-v3d-fp-obj-prep-chip",
																children: (st && st.text) ? st.text : String(st || "")
															}, si))
														]
													}),
													rpgObjs.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex flex-col gap-1",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																className: "flex items-center justify-between text-[8.5px] font-bold uppercase tracking-wider text-[#94A3B8]",
																children: [
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Objectives" }),
																	/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "tabular-nums text-[#7DD3FC]", children: [rpgDoneCount, " / ", rpgObjs.length] })
																]
															}),
															rpgObjs.map((obj, oi) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																className: `sf-v3d-fp-obj-row ${obj && obj.done ? "is-done" : ""}`,
																children: [
																	/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																		className: "flex items-center gap-1.5 min-w-0",
																		children: [
																			/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																				className: obj && obj.done ? "text-[#10B981] font-bold shrink-0" : "text-[#64748B] shrink-0",
																				children: obj && obj.done ? "✓" : "○"
																			}),
																			/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																				className: "truncate",
																				title: (obj && obj.text) || "",
																				children: (obj && obj.text) || ""
																			})
																		]
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																		className: "font-mono text-[8.5px] text-[#A7F3D0] shrink-0",
																		children: ["+", (obj && obj.xp) || 0, " XP"]
																	})
																]
															}, (obj && obj.id) || oi))
														]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-1.5 pt-0.5 border-t border-[#1C273B]",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																disabled: !runnerRefObj,
																onClick: handleShowGo,
																className: "sf-v3d-btn is-green flex-1",
																style: { padding: "2.5px 6px", fontSize: "9px" },
																children: "GO"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																disabled: !runnerRefObj,
																onClick: handleShowAdvancePhase,
																className: "sf-v3d-btn is-amber flex-1",
																style: { padding: "2.5px 6px", fontSize: "9px" },
																children: "Next Phase"
															})
														]
													})
												]
											})
										]
									}),
									scenarioHighlight.primary && (() => {
										const entry = scenarioHighlight.primary;
										const def = (showApi && showApi.SCENARIOS && entry.id && showApi.SCENARIOS[entry.id]) || {};
										const scTitle = entry.title || def.title || entry.id || "Active Fault";
										const scDesc = entry.description || def.description || "";
										const scCat = entry.category || def.category || "";
										const isProc = Boolean(entry.procedural || def.procedural);
										return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											"data-testid": "venue-scenario-alert",
											className: "sf-v3d-scenario-alert",
											style: { flexDirection: "column", alignItems: "flex-end", gap: "3px", maxWidth: "300px", flexShrink: 0 },
											title: scDesc || scTitle,
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-1.5 flex-wrap justify-end",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(Radio, { className: "w-3 h-3 text-[#FCA5A5] shrink-0" }),
														isProc && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "px-1 py-0.5 rounded bg-[#4C1D95]/90 border border-[#A78BFA]/70 text-[#EDE9FE] text-[9px] font-bold tracking-wide",
															children: "PROC"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															children: scTitle
														}),
														scCat && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "px-1 py-0.5 rounded bg-black/30 text-[#FDE68A] text-[9px] uppercase",
															children: scCat
														}),
														typeof entry.ch === "number" && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "px-1 py-0.5 rounded bg-black/35 text-[#FECACA]",
															children: ["CH ", String(entry.ch + 1).padStart(2, "0")]
														})
													]
												}),
												scDesc && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "text-[9px] font-normal text-[#FECACA]/90 text-right leading-tight truncate max-w-[280px]",
													children: scDesc
												})
											]
										});
									})()
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: `absolute ${isFirstPerson && fpExpanded ? (dragMode ? "top-16 left-2.5" : "top-10 left-2.5") : "bottom-2.5 left-2.5"} flex flex-wrap gap-1.5 pointer-events-none`,
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-v3d-chip", children: ["Listener: ", String(effListener).toUpperCase()] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-v3d-chip", children: ["Mics: ", activeInputIndices.length, " active · Speakers: ", activeScene.speakers.length] }),
									splGrid && /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-v3d-chip", children: ["SPL ", splGrid.minDb.toFixed(0), "–", splGrid.maxDb.toFixed(0), " dB"] }),
									showRays && irReflections.reflections && /* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "sf-v3d-chip", children: ["Early rays: ", irReflections.reflections.length] })
								]
							}),
							isFirstPerson && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								"data-testid": "venue-fp-console",
								className: "sf-v3d-fp-console",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "sf-v3d-fp-hdr",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center gap-1.5 text-[#E8EDF5] font-semibold flex-wrap",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx(SlidersVertical, { className: "w-3.5 h-3.5 text-[#38BDF8]" }),
													/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "FOH Mini Console" }),
													/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: `px-1.5 py-0.5 rounded text-[9px] border ${fpConn && fpConn.connected ? "bg-[#0D281F] border-[#10B981] text-[#A7F3D0]" : "bg-[#111622] border-[#2B3548] text-[#94A3B8]"}`,
														children: fpConn && fpConn.connected ? `QU SYNC${fpConn.detectedModel ? ` (${fpConn.detectedModel})` : ""}` : "SIM"
													}),
													fpExpanded && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "flex items-center gap-1 ml-1",
														children: [
															["1-12", "1-12"],
															["13-24", "13-24"],
															["all", "ALL"]
														].map(([bk, label]) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															"data-testid": `venue-fp-bank-${bk}`,
															onClick: () => setFpBank(bk),
															className: `sf-v3d-fp-pill ${fpBank === bk ? "is-on" : ""}`,
															children: label
														}, bk))
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center gap-1.5",
												children: [
													fpExpanded && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														"data-testid": "venue-fp-screen-toggle",
														onClick: () => setFpScreenOpen((v) => !v),
														className: `sf-v3d-fp-pill ${fpScreenOpen ? "is-on" : ""}`,
														children: fpScreenOpen ? "Screen" : "Screen Off"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														"data-testid": "venue-fp-toggle",
														onClick: () => setFpExpanded((v) => !v),
														className: "sf-v3d-btn",
														style: { padding: "2px 7px", fontSize: "9px" },
														children: fpExpanded ? "Collapse" : "Expand Console"
													})
												]
											})
										]
									}),
									fpExpanded && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: `sf-v3d-fp-deck ${fpScreenOpen ? "" : "is-screen-hidden"}`,
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												"data-testid": "venue-fp-fader-bank",
												className: "sf-v3d-fp-bank",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "sf-v3d-fp-strips",
														children: visibleFpChannels.map((ch, idx) => {
															const st = effStrips[ch] || {};
															const dragKey = `ch-${ch}`;
															const isDrag = Boolean(fpDragging && fpDragging.key === dragKey);
															const rawFader = typeof st.fader === "number" ? st.fader : -60;
															const faderVal = isDrag ? fpDragging.db : rawFader;
															const faderPct = v3dDbToFaderPct(faderVal);
															const meterDb = Number((fpMeters.strips && fpMeters.strips[ch]) ?? -48);
															const meterPct = v3dClamp(((meterDb + 54) / 54) * 100, 2, 100);
															const meterColor = meterDb > -6 ? "#E53935" : meterDb > -18 ? "#F59E0B" : "#10B981";
															const isClipLed = meterDb >= -1 || (typeof st.gain === "number" && st.gain >= 50 && !st.pad);
															const stripMicEntry = v3dFindMicEntry(activeScene.mics, ch);
															const stripMicId = (stripMicEntry && stripMicEntry.micId) || st.micId || null;
															const stripPerMic = Array.isArray(effMetrics.perMic)
																? (effMetrics.perMic.find((m) => m && m.stripId === ch) || null)
																: null;
															const stripPerMicByIdx = (effMetrics && effMetrics.perMic && effMetrics.perMic[ch]) ? effMetrics.perMic[ch] : null;
															const isStripClosedLoop = Boolean(
																(SF.acoustics && typeof SF.acoustics.isClosedLoopInput === "function" && SF.acoustics.isClosedLoopInput(stripMicId, st))
																|| (stripPerMic && stripPerMic.closedLoop === true)
																|| (stripPerMicByIdx && stripPerMicByIdx.closedLoop === true && (stripPerMicByIdx.stripId == null || stripPerMicByIdx.stripId === ch))
															);
															const isFbkLed = !isStripClosedLoop && fpWorstMicId === ch && globalGbfDb < 4;
															const isSel = !isBusTarget && ch === fpSelectedCh;
															const isScen = scenarioHighlight.offendingChs.has(ch);
															const isHwMoving = fpHwGlowKey === dragKey;
															const faderHandlers = makeFpFaderHandlers(
																{ kind: "ch", ch },
																rawFader,
																(nextDb) => dispatchFpControl({ control: "fader", ch, db: nextDb }),
																() => handleFpSelectCh(ch)
															);
															const shortName = st.name ? String(st.name).trim().slice(0, 6) : "";
															return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																"data-testid": `venue-fp-strip-${ch}`,
																onClick: () => handleFpSelectCh(ch),
																className: `sf-v3d-fp-strip ${isSel ? "is-selected" : ""} ${isScen ? "is-scenario" : ""} ${isHwMoving ? "is-hw-moving" : ""}`,
																children: [
																	/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																		className: "w-full flex items-center justify-between gap-0.5 px-0.5",
																		title: st.name || `CH ${ch + 1}`,
																		children: [
																			/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																				className: "text-[8.5px] text-[#E2E8F0] font-bold leading-none",
																				children: ["C", ch + 1]
																			}),
																			/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																				className: "sf-v3d-fp-leds",
																				children: [
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																						className: `sf-v3d-fp-led ${isClipLed ? "is-clip" : ""}`,
																						title: "CLIP"
																					}),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																						className: `sf-v3d-fp-led ${isFbkLed ? "is-fbk" : ""}`,
																						title: isStripClosedLoop ? "Closed-Loop Line/DI (No Feedback)" : "FBK"
																					})
																				]
																			})
																		]
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																		className: "w-full text-center text-[7px] text-[#8E9BB0] leading-none truncate h-[8px]",
																		title: st.name || `CH ${ch + 1}`,
																		children: shortName || "\u00a0"
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		"data-testid": `venue-fp-sel-${ch}`,
																		onClick: (e) => {
																			e.stopPropagation();
																			handleFpSelectCh(ch);
																		},
																		className: `sf-v3d-fp-sel-btn ${isSel ? "is-on" : ""}`,
																		children: "SEL"
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																		className: "sf-v3d-fp-fader-row",
																		children: [
																			idx === 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																				className: "sf-v3d-fp-ticks",
																				children: [
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "96%" }, children: "+10" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "75%" }, children: "0" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "53%" }, children: "-10" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "4%" }, children: "-∞" })
																				]
																			}),
																			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																				className: "sf-v3d-fp-fader-well",
																				...faderHandlers,
																				children: [
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "sf-v3d-fp-fader-slot" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", { style: { position: "absolute", left: 0, right: 0, bottom: "75%", height: "1px", background: "rgba(148,163,184,0.45)", pointerEvents: "none" } }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", { style: { position: "absolute", left: 2, right: 2, bottom: "53%", height: "1px", background: "rgba(100,116,139,0.35)", pointerEvents: "none" } }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																						className: "sf-v3d-fp-fader-fill",
																						style: { height: `${faderPct}%` }
																					}),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																						className: `sf-v3d-fp-cap ${isDrag ? "is-dragging" : ""}`,
																						style: { bottom: `calc(${faderPct}% - 5px)` }
																					})
																				]
																			}),
																			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																				className: "sf-v3d-fp-meter",
																				children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
																					style: { height: `${meterPct}%`, backgroundColor: meterColor }
																				})
																			})
																		]
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																		className: "text-[8.5px] text-[#7DD3FC] tabular-nums leading-none",
																		children: fpFmtDb(faderVal)
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																		className: "flex gap-0.5 w-full",
																		children: [
																			/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																				type: "button",
																				onClick: (e) => {
																					e.stopPropagation();
																					handleFpSelectCh(ch);
																					dispatchFpControl({ control: "mute", ch, mute: !st.mute });
																				},
																				className: `flex-1 py-0.5 rounded text-[7.5px] font-bold border leading-none ${st.mute ? "bg-[#7F1D1D] border-[#EF4444] text-[#FECACA]" : "bg-[#111622] border-[#263044] text-[#64748B]"}`,
																				children: "M"
																			}),
																			/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																				type: "button",
																				onClick: (e) => {
																					e.stopPropagation();
																					handleFpSelectCh(ch);
																					dispatchFpControl({ control: "pafl", ch, value: !st.pafl });
																				},
																				className: `flex-1 py-0.5 rounded text-[7.5px] font-bold border leading-none ${st.pafl ? "bg-[#2E2109] border-[#F59E0B] text-[#FDE68A]" : "bg-[#111622] border-[#263044] text-[#64748B]"}`,
																				children: "P"
																			})
																		]
																	})
																]
															}, ch);
														})
													}),
													/* @__PURE__ */ (() => {
														const busDragKey = `bus-${fpBusKey}`;
														const isBusDrag = Boolean(fpDragging && fpDragging.key === busDragKey);
														const rawBusFader = typeof fpBusMaster.fader === "number" ? fpBusMaster.fader : 0;
														const busFaderVal = isBusDrag ? fpDragging.db : rawBusFader;
														const busFaderPct = v3dDbToFaderPct(busFaderVal);
														const isBusHwMoving = fpHwGlowKey === busDragKey;
														const busHandlers = makeFpFaderHandlers(
															{ kind: "bus", bus: fpBusKey },
															rawBusFader,
															(nextDb) => dispatchFpControl({ control: "bus_fader", bus: fpBusKey, db: nextDb }),
															() => handleFpSelectBus(fpBusKey)
														);
														return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
															className: "sf-v3d-fp-bus-wrap",
															children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																"data-testid": "venue-fp-bus-master",
																onClick: () => handleFpSelectBus(fpBusKey),
																className: `sf-v3d-fp-strip ${isBusTarget ? "is-selected" : ""} ${isBusHwMoving ? "is-hw-moving" : ""}`,
																children: [
																	/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																		className: "sf-v3d-fp-bus-pills",
																		children: ["LR", "M1", "M2", "MTX1"].map((bk) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																			type: "button",
																			onClick: (e) => {
																				e.stopPropagation();
																				handleFpSelectBus(bk);
																			},
																			className: `sf-v3d-fp-bus-pill ${fpBusKey === bk ? "is-on" : ""}`,
																			children: bk
																		}, bk))
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																		className: "w-full text-center text-[8px] text-[#FDE68A] font-bold truncate leading-none",
																		title: fpBusLabel,
																		children: fpBusKey
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		"data-testid": "venue-fp-bus-sel",
																		onClick: (e) => {
																			e.stopPropagation();
																			handleFpSelectBus(fpBusKey);
																		},
																		className: `sf-v3d-fp-sel-btn ${isBusTarget ? "is-on" : ""}`,
																		children: "SEL"
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																		className: "sf-v3d-fp-fader-row",
																		children: [
																			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																				className: "sf-v3d-fp-ticks",
																				children: [
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "96%" }, children: "+10" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "75%" }, children: "0" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "53%" }, children: "-10" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("span", { style: { bottom: "4%" }, children: "-∞" })
																				]
																			}),
																			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																				className: "sf-v3d-fp-fader-well",
																				style: { width: "16px" },
																				...busHandlers,
																				children: [
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "sf-v3d-fp-fader-slot" }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", { style: { position: "absolute", left: 0, right: 0, bottom: "75%", height: "1px", background: "rgba(253,230,138,0.45)", pointerEvents: "none" } }),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																						className: "sf-v3d-fp-fader-fill is-bus",
																						style: { height: `${busFaderPct}%` }
																					}),
																					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																						className: `sf-v3d-fp-cap is-bus ${isBusDrag ? "is-dragging" : ""}`,
																						style: { bottom: `calc(${busFaderPct}% - 5px)` }
																					})
																				]
																			})
																		]
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																		className: "text-[8.5px] text-[#FDE68A] tabular-nums leading-none",
																		children: fpFmtDb(busFaderVal)
																	}),
																	/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		onClick: (e) => {
																			e.stopPropagation();
																			handleFpSelectBus(fpBusKey);
																			dispatchFpControl({ control: "bus_mute", bus: fpBusKey, mute: !fpBusMaster.mute });
																		},
																		className: `w-full py-0.5 rounded text-[7.5px] font-bold border leading-none ${fpBusMaster.mute ? "bg-[#7F1D1D] border-[#EF4444] text-[#FECACA]" : "bg-[#111622] border-[#263044] text-[#64748B]"}`,
																		children: "M"
																	})
																]
															})
														});
													})()
												]
											}),
											fpScreenOpen && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												"data-testid": "venue-fp-processing-rect",
												className: `sf-v3d-fp-proc-rect ${fpScreenPulse ? "is-screen-pulse" : ""}`,
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center justify-between gap-1.5 min-w-0",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																className: "flex items-center gap-1.5 min-w-0 truncate",
																children: [
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: `${isBusTarget ? "text-[#FDE68A]" : "text-[#7DD3FC]"} font-bold truncate`,
																		children: isBusTarget
																			? `BUS ${fpBusKey}${fpBusLabel && fpBusLabel !== fpBusKey ? ` · ${fpBusLabel}` : ""}`
																			: `CH ${String(fpSelectedCh + 1).padStart(2, "0")}${fpSelStrip && fpSelStrip.name ? ` · ${fpSelStrip.name}` : ""}`
																	}),
																	!isBusTarget && fpSelMicShort && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "px-1 py-0.2 rounded bg-[#101827] border border-[#2A3954] text-[#BAE6FD] text-[8px] font-semibold shrink-0",
																		children: fpSelMicShort
																	})
																]
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																"data-testid": "venue-fp-gbf-badge",
																className: `sf-v3d-fp-gbf-badge ${isFpSelClosedLoop ? "is-closed-loop" : (fpIsRinging ? "is-ring" : (fpIsGbfWarn ? "is-warn" : ""))}`,
																children: isFpSelClosedLoop
																	? "LINE / DI · NO FEEDBACK"
																	: (fpIsRinging
																		? `RING ${v3dFmtHz(fpWorstFbHz)}`
																		: `GBF ${fpBadgeGbf >= 0 ? "+" : ""}${fpBadgeGbf.toFixed(1)} dB${wallSharePct != null ? ` · Walls ${wallSharePct}%` : ""}`)
															})
														]
													}),
													isBusTarget
														? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															className: "flex flex-col gap-1.5 flex-1 justify-between",
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-wrap items-center gap-1.5",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																			className: "tabular-nums text-[#7DD3FC] font-bold text-[9.5px]",
																			children: ["MASTER ", fpFmtDb(fpBusMaster.fader), " dB"]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																			type: "button",
																			onClick: () => dispatchFpControl({ control: "bus_mute", bus: fpBusKey, mute: !fpBusMaster.mute }),
																			className: `px-1.5 py-0.5 rounded border text-[8.5px] font-bold ${fpBusMaster.mute ? "bg-[#7F1D1D] border-[#EF4444] text-[#FECACA]" : "bg-[#131924] border-[#263044] text-[#94A3B8]"}`,
																			children: fpBusMaster.mute ? "MUTED" : "MUTE"
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																			type: "button",
																			onClick: () => dispatchFpControl({ control: "delay_in", bus: fpBusKey, enabled: !fpBusMaster.delayEnabled }),
																			className: `px-1.5 py-0.5 rounded border text-[8.5px] font-semibold ${fpBusMaster.delayEnabled ? "bg-[#0D2436] border-[#22A7F0] text-[#BAE6FD]" : "bg-[#131924] border-[#263044] text-[#64748B]"}`,
																			children: fpBusMaster.delayEnabled
																				? `DELAY ${Math.round(fpBusMaster.delayMs ?? 0)} ms (ideal ${Math.round(effMetrics.idealDelayMs ?? 0)} ms)`
																				: `DELAY OFF (ideal ${Math.round(effMetrics.idealDelayMs ?? 0)} ms)`
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																			type: "range",
																			min: 0,
																			max: 120,
																			step: 1,
																			"aria-label": "Bus Delay ms",
																			value: Math.round(v3dClamp(fpBusMaster.delayMs ?? 0, 0, 120)),
																			onChange: (e) => dispatchFpControl({ control: "delay_time", bus: fpBusKey, delayMs: Number(e.target.value) }),
																			className: "sf-v3d-fp-range w-14"
																		}),
																		typeof effMetrics.nom === "number" && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																			className: "text-[8px] text-[#94A3B8] tabular-nums ml-auto",
																			children: ["NOM ", effMetrics.nom]
																		})
																	]
																}),
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-col gap-0.5",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center justify-between text-[8px] text-[#94A3B8]",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																					className: fpBusGeqCuts.length > 0 ? "text-[#A7F3D0]" : "text-[#64748B]",
																					children: ["GEQ ", fpBusGeqCuts.length > 0 ? fpBusGeqCuts.join(" ") : "FLAT"]
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#64748B]", children: "Click band to notch" })
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																			"data-testid": "venue-fp-bus-geq",
																			className: "sf-v3d-fp-geq",
																			children: fpGeqFreqs.map((hz, gi) => {
																				const db = Number(fpBusGeqMap[hz] ?? fpBusGeqMap[String(hz)] ?? 0);
																				const isRingBand = globalGbfDb < 6 && gi === fpNearestGeqIdx;
																				const pct = v3dClamp(Math.abs(db) / 15 * 48, 0, 48);
																				const barStyle = db < -0.2
																					? { position: "absolute", left: "1px", right: "1px", top: "50%", height: `${pct}%`, background: "#10B981", borderRadius: "1px" }
																					: (db > 0.2
																						? { position: "absolute", left: "1px", right: "1px", bottom: "50%", height: `${pct}%`, background: "#F59E0B", borderRadius: "1px" }
																						: { position: "absolute", left: "1px", right: "1px", top: "calc(50% - 1px)", height: "2px", background: isRingBand ? "#EF4444" : "#334155" });
																				return /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					title: `${v3dFmtHz(hz)}: ${db >= 0 ? "+" : ""}${db.toFixed(0)} dB`,
																					onClick: () => {
																						const nextCut = db <= -12 ? 0 : (db - 3);
																						dispatchFpControl({ control: "geq_band", bus: fpBusKey, bandIdx: gi, hz, db: nextCut });
																					},
																					className: `sf-v3d-fp-geq-col ${isRingBand ? "is-ring" : ""}`,
																					children: /* @__PURE__ */ import_jsx_runtime.jsx("span", { style: barStyle })
																				}, hz);
																			})
																		})
																	]
																})
															]
														})
														: (fpSelStrip && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, {
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																	className: "sf-v3d-fp-lcd-tabs",
																	children: [
																		["overview", "Overview", "venue-fp-screen-tab-overview"],
																		["preamp", "Preamp", "venue-fp-screen-tab-preamp"],
																		["peq", "PEQ", "venue-fp-screen-tab-peq"],
																		["dyn", "Dyn", "venue-fp-screen-tab-dyn"],
																		["sends", "Sends", "venue-fp-screen-tab-sends"]
																	].map(([tk, label, tid]) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		"data-testid": tid,
																		onClick: () => setFpScreenTab(tk),
																		className: `sf-v3d-fp-lcd-tab ${fpScreenTab === tk ? "is-on" : ""}`,
																		children: label
																	}, tk))
																}),
																fpScreenTab === "overview" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-col gap-1 flex-1 justify-between",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex flex-wrap items-center gap-1 text-[8.5px]",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																					className: "text-[#E2E8F0] tabular-nums font-semibold",
																					children: ["GAIN ", fpSelGainDb >= 0 ? "+" : "", Math.round(fpSelGainDb), "dB"]
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: -5,
																					max: 60,
																					step: 1,
																					"data-testid": "venue-fp-proc-gain",
																					"aria-label": "Preamp Gain dB",
																					value: Math.round(v3dClamp(fpSelGainDb, -5, 60)),
																					onChange: (e) => dispatchFpControl({ control: "preamp_gain", ch: fpSelectedCh, gainDb: Number(e.target.value) }),
																					className: "sf-v3d-fp-range w-16"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "phantom", ch: fpSelectedCh, value: !fpSelStrip.phantom }),
																					className: `px-1 rounded border text-[8px] ${fpSelStrip.phantom ? "bg-[#7F1D1D] border-[#EF4444] text-[#FECACA]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: "+48V"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "pad", ch: fpSelectedCh, value: !fpSelStrip.pad }),
																					className: `px-1 rounded border text-[8px] ${fpSelStrip.pad ? "bg-[#2E2109] border-[#F59E0B] text-[#FDE68A]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: "PAD"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "polarity", ch: fpSelectedCh, value: !fpSelStrip.polarity }),
																					className: `px-1 rounded border text-[8px] ${fpSelStrip.polarity ? "bg-[#1E293B] border-[#38BDF8] text-[#7DD3FC]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: "Ø"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "hpf_in", ch: fpSelectedCh, value: !fpSelStrip.hpf }),
																					className: `px-1 rounded border text-[8px] ${fpSelStrip.hpf ? "bg-[#0D2436] border-[#22A7F0] text-[#BAE6FD]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: fpSelStrip.hpf ? `HPF ${Math.round(fpSelStrip.hpfHz ?? 80)}` : "HPF"
																				}),
																				fpSelIsClip && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																					className: "px-1 rounded bg-[#7F1D1D] border border-[#EF4444] text-[#FEE2E2] text-[7.5px] font-bold",
																					children: "CLIP"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "grid gap-1.5 items-center",
																			style: { gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)" },
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																					className: "relative flex flex-col gap-0.5 cursor-pointer",
																					onClick: () => setFpScreenTab("peq"),
																					title: "Click to edit 4-Band PEQ",
																					children: [
																						/* @__PURE__ */ import_jsx_runtime.jsxs("svg", {
																							"data-testid": "venue-fp-peq-svg",
																							width: peqSvgW,
																							height: peqSvgH,
																							viewBox: `0 0 ${peqSvgW} ${peqSvgH}`,
																							className: "w-full h-[54px] bg-[#04070D] border border-[#1C273B] rounded",
																							children: [
																								/* @__PURE__ */ import_jsx_runtime.jsx("line", { x1: 0, y1: peqSvgH * 0.5, x2: peqSvgW, y2: peqSvgH * 0.5, stroke: "#243249", strokeWidth: 1 }),
																								[100, 1000, 10000].map((hz) => /* @__PURE__ */ import_jsx_runtime.jsxs("g", {
																									children: [
																										/* @__PURE__ */ import_jsx_runtime.jsx("line", { x1: v3dFreqToSvgX(hz, peqSvgW), y1: 0, x2: v3dFreqToSvgX(hz, peqSvgW), y2: peqSvgH, stroke: "#182334", strokeWidth: 1, strokeDasharray: "2 2" }),
																										/* @__PURE__ */ import_jsx_runtime.jsx("text", { x: v3dFreqToSvgX(hz, peqSvgW) + 2, y: peqSvgH - 3, fill: "#475569", fontSize: "7", children: hz >= 1000 ? `${hz / 1000}k` : String(hz) })
																									]
																								}, hz)),
																								fpShowFbMarker && /* @__PURE__ */ import_jsx_runtime.jsx("line", {
																									x1: fpFbMarkerX,
																									y1: 0,
																									x2: fpFbMarkerX,
																									y2: peqSvgH,
																									stroke: "#EF4444",
																									strokeWidth: 1.5,
																									strokeDasharray: "3 2",
																									className: "sf-v3d-fb-marker"
																								}),
																								/* @__PURE__ */ import_jsx_runtime.jsx("path", {
																									d: peqSvgPath,
																									fill: "none",
																									stroke: fpSelStrip.peqEnabled ? "#10B981" : (fpSelStrip.hpf ? "#38BDF8" : "#475569"),
																									strokeWidth: 1.7
																								}),
																								peqBandsSafe.map((b, bi) => {
																									const bx = v3dFreqToSvgX(b.freq || 1000, peqSvgW);
																									const by = v3dClamp(peqSvgH * 0.5 - ((fpSelStrip.peqEnabled ? (Number(b.gain) || 0) : 0) / 18) * (peqSvgH * 0.5 - 2), 3, peqSvgH - 3);
																									return /* @__PURE__ */ import_jsx_runtime.jsx("circle", {
																										cx: bx,
																										cy: by,
																										r: 2.6,
																										fill: fpSelStrip.peqEnabled ? V3D_PEQ_COLORS[bi] : "#475569",
																										stroke: "#04070D",
																										strokeWidth: 0.8
																									}, bi);
																								})
																							]
																						}),
																						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																							className: "flex items-center justify-between text-[7.5px]",
																							children: [
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																									className: fpSelStrip.peqEnabled ? "text-[#A7F3D0] font-semibold" : "text-[#64748B]",
																									children: ["PEQ ", fpSelStrip.peqEnabled ? "IN" : "BYP"]
																								}),
																								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																									className: "text-[#94A3B8] tabular-nums",
																									children: peqBandsSafe.map((b, bi) => `${fpPeqLabels[bi]}:${(Number(b.gain) || 0) >= 0 ? "+" : ""}${Number(b.gain || 0).toFixed(0)}`).join(" ")
																								})
																							]
																						})
																					]
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																					className: "flex flex-col gap-1 text-[8px] min-w-0",
																					children: [
																						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																							className: "flex items-center justify-between gap-1",
																							children: [
																								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																									className: fpSelStrip.gateEnabled ? "text-[#7DD3FC]" : "text-[#64748B]",
																									children: fpSelStrip.gateEnabled ? `GATE ${Math.round(fpSelStrip.gateThresh ?? -40)}` : "GATE OFF"
																								}),
																								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																									className: fpSelStrip.compEnabled ? "text-[#FDE68A]" : "text-[#64748B]",
																									children: fpSelStrip.compEnabled ? `COMP ${fpSelStrip.compRatio ?? 2}:1` : "COMP OFF"
																								})
																							]
																						}),
																						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																							className: "flex items-center gap-1",
																							children: [
																								/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#F59E0B] text-[7.5px] font-bold w-4", children: "GR" }),
																								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																									className: "flex-1 h-2 bg-[#0A101B] border border-[#1E2A3F] rounded-sm overflow-hidden flex justify-end",
																									children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
																										style: {
																											width: `${v3dClamp((Math.abs(fpSelGrDb) / 18) * 100, 0, 100)}%`,
																											background: "linear-gradient(90deg,#EF4444,#F59E0B)",
																											transition: "width 80ms linear"
																										}
																									})
																								}),
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																									className: "text-[#FDE68A] tabular-nums w-7 text-right",
																									children: [Math.abs(fpSelGrDb).toFixed(1)]
																								})
																							]
																						}),
																						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																							className: "flex flex-wrap gap-x-2 gap-y-0.5 text-[7.5px] text-[#94A3B8] tabular-nums pt-0.5 border-t border-[#172133]",
																							children: [
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: fpSelStrip.lrAssign !== false ? "text-[#7DD3FC]" : "text-[#64748B]", children: ["LR ", fpSelStrip.lrAssign !== false ? "ON" : "OFF"] }),
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["P ", Math.round(fpSelStrip.pan ?? 0)] }),
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["M1 ", fpFmtDb(fpSelStrip.sends && fpSelStrip.sends.M1)] }),
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["M2 ", fpFmtDb(fpSelStrip.sends && fpSelStrip.sends.M2)] }),
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["FX1 ", fpFmtDb(fpSelStrip.sends && fpSelStrip.sends.FX1)] }),
																								/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["MTX ", fpFmtDb(fpSelStrip.sends && fpSelStrip.sends.MTX1)] })
																							]
																						})
																					]
																				})
																			]
																		})
																	]
																}),
																fpScreenTab === "preamp" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-col gap-1.5 flex-1 justify-center text-[8.5px]",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-2",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "w-16 text-[#E2E8F0] font-bold tabular-nums", children: ["GAIN ", fpSelGainDb >= 0 ? "+" : "", Math.round(fpSelGainDb), "dB"] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: -5,
																					max: 60,
																					step: 1,
																					"data-testid": "venue-fp-proc-gain",
																					value: Math.round(v3dClamp(fpSelGainDb, -5, 60)),
																					onChange: (e) => dispatchFpControl({ control: "preamp_gain", ch: fpSelectedCh, gainDb: Number(e.target.value) }),
																					className: "sf-v3d-fp-range flex-1"
																				}),
																				fpSelIsClip && /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "px-1 rounded bg-[#7F1D1D] border border-[#EF4444] text-[#FEE2E2] text-[8px] font-bold", children: "CLIP" })
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex flex-wrap items-center gap-1.5",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "phantom", ch: fpSelectedCh, value: !fpSelStrip.phantom }),
																					className: `px-1.5 py-0.5 rounded border text-[8.5px] font-bold ${fpSelStrip.phantom ? "bg-[#7F1D1D] border-[#EF4444] text-[#FECACA]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: "+48V"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "pad", ch: fpSelectedCh, value: !fpSelStrip.pad }),
																					className: `px-1.5 py-0.5 rounded border text-[8.5px] font-bold ${fpSelStrip.pad ? "bg-[#2E2109] border-[#F59E0B] text-[#FDE68A]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: "PAD"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "polarity", ch: fpSelectedCh, value: !fpSelStrip.polarity }),
																					className: `px-1.5 py-0.5 rounded border text-[8.5px] font-bold ${fpSelStrip.polarity ? "bg-[#0D2436] border-[#38BDF8] text-[#7DD3FC]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: "Ø POL"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "hpf_in", ch: fpSelectedCh, value: !fpSelStrip.hpf }),
																					className: `px-1.5 py-0.5 rounded border text-[8.5px] font-bold ${fpSelStrip.hpf ? "bg-[#0D2436] border-[#22A7F0] text-[#BAE6FD]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: fpSelStrip.hpf ? `HPF ${Math.round(fpSelStrip.hpfHz ?? 80)}Hz` : "HPF OFF"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: 20,
																					max: 400,
																					step: 5,
																					value: Math.round(v3dClamp(fpSelStrip.hpfHz ?? 80, 20, 400)),
																					onChange: (e) => dispatchFpControl({ control: "hpf_freq", ch: fpSelectedCh, hz: Number(e.target.value) }),
																					className: "sf-v3d-fp-range w-20"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																			className: isFpSelClosedLoop ? "text-[8px] text-[#7DD3FC] font-semibold" : "text-[8px] text-[#94A3B8] tabular-nums",
																			children: isFpSelClosedLoop
																				? "Closed-Loop Line/DI — Immune to Acoustic Feedback"
																				: `Mic Sens: ${fpSelSensMvPa != null ? `${fpSelSensMvPa} mV/Pa` : "—"}${fpSelSensDbvPa != null ? ` (${fpSelSensDbvPa} dBV/Pa)` : ""}`
																		})
																	]
																}),
																fpScreenTab === "peq" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-col gap-1 flex-1 justify-between",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-1.5",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("svg", {
																					"data-testid": "venue-fp-peq-svg",
																					width: peqSvgW,
																					height: peqSvgH,
																					viewBox: `0 0 ${peqSvgW} ${peqSvgH}`,
																					className: "flex-1 h-[48px] bg-[#04070D] border border-[#1C273B] rounded",
																					children: [
																						/* @__PURE__ */ import_jsx_runtime.jsx("line", { x1: 0, y1: peqSvgH * 0.5, x2: peqSvgW, y2: peqSvgH * 0.5, stroke: "#243249", strokeWidth: 1 }),
																						[100, 1000, 10000].map((hz) => /* @__PURE__ */ import_jsx_runtime.jsxs("g", {
																							children: [
																								/* @__PURE__ */ import_jsx_runtime.jsx("line", { x1: v3dFreqToSvgX(hz, peqSvgW), y1: 0, x2: v3dFreqToSvgX(hz, peqSvgW), y2: peqSvgH, stroke: "#182334", strokeWidth: 1, strokeDasharray: "2 2" }),
																								/* @__PURE__ */ import_jsx_runtime.jsx("text", { x: v3dFreqToSvgX(hz, peqSvgW) + 2, y: peqSvgH - 3, fill: "#475569", fontSize: "7", children: hz >= 1000 ? `${hz / 1000}k` : String(hz) })
																							]
																						}, hz)),
																						fpShowFbMarker && /* @__PURE__ */ import_jsx_runtime.jsx("line", { x1: fpFbMarkerX, y1: 0, x2: fpFbMarkerX, y2: peqSvgH, stroke: "#EF4444", strokeWidth: 1.5, strokeDasharray: "3 2", className: "sf-v3d-fb-marker" }),
																						/* @__PURE__ */ import_jsx_runtime.jsx("path", { d: peqSvgPath, fill: "none", stroke: fpSelStrip.peqEnabled ? "#10B981" : (fpSelStrip.hpf ? "#38BDF8" : "#475569"), strokeWidth: 1.7 }),
																						peqBandsSafe.map((b, bi) => {
																							const bx = v3dFreqToSvgX(b.freq || 1000, peqSvgW);
																							const by = v3dClamp(peqSvgH * 0.5 - ((fpSelStrip.peqEnabled ? (Number(b.gain) || 0) : 0) / 18) * (peqSvgH * 0.5 - 2), 3, peqSvgH - 3);
																							return /* @__PURE__ */ import_jsx_runtime.jsx("circle", { cx: bx, cy: by, r: bi === activePeqBandIdx ? 3.5 : 2.3, fill: fpSelStrip.peqEnabled ? V3D_PEQ_COLORS[bi] : "#475569", stroke: "#04070D", strokeWidth: 0.9 }, bi);
																						})
																					]
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "peq_in", ch: fpSelectedCh, enabled: !fpSelStrip.peqEnabled }),
																					className: `px-1.5 py-1 rounded border text-[8px] font-bold shrink-0 ${fpSelStrip.peqEnabled ? "bg-[#0D281F] border-[#10B981] text-[#A7F3D0]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: fpSelStrip.peqEnabled ? "PEQ IN" : "PEQ BYP"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-1",
																			children: [
																				peqBandsSafe.map((b, bi) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
																					type: "button",
																					onClick: () => setFpSelectedPeqBand(bi),
																					className: `flex-1 px-1 py-0.5 rounded border text-[7.5px] font-bold tabular-nums ${bi === activePeqBandIdx ? "bg-[#132236] text-[#E2E8F0]" : "bg-[#0B101A] border-[#1E2A3F] text-[#7D8DA6]"}`,
																					style: bi === activePeqBandIdx ? { borderColor: V3D_PEQ_COLORS[bi] } : void 0,
																					children: [fpPeqLabels[bi], " ", (Number(b.gain) || 0) >= 0 ? "+" : "", Number(b.gain || 0).toFixed(0)]
																				}, bi)),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: -15,
																					max: 15,
																					step: 1,
																					"aria-label": "PEQ Band Gain",
																					value: Math.round(v3dClamp(Number(activePeqBand.gain) || 0, -15, 15)),
																					onChange: (e) => dispatchFpControl({ control: "peq_gain", ch: fpSelectedCh, band: activePeqBandIdx, gain: Number(e.target.value) }),
																					className: "sf-v3d-fp-range w-20"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-1.5 text-[7.5px] text-[#94A3B8] tabular-nums",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "w-14", children: ["F ", v3dFmtHz(activePeqBand.freq || 1000)] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: 0,
																					max: 100,
																					step: 1,
																					"aria-label": "PEQ Band Frequency",
																					value: Math.round(v3dClamp((Math.log10(Math.max(20, Number(activePeqBand.freq) || 1000) / 20) / 3) * 100, 0, 100)),
																					onChange: (e) => {
																						const hz = Math.round(20 * Math.pow(1000, Number(e.target.value) / 100));
																						dispatchFpControl({ control: "peq_freq", ch: fpSelectedCh, band: activePeqBandIdx, freq: hz });
																					},
																					className: "sf-v3d-fp-range flex-1"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "w-10 text-right", children: ["Q ", Number(activePeqBand.q || 1.4).toFixed(1)] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: 0.5,
																					max: 10,
																					step: 0.1,
																					"aria-label": "PEQ Band Q",
																					value: v3dClamp(Number(activePeqBand.q) || 1.4, 0.5, 10),
																					onChange: (e) => dispatchFpControl({ control: "peq_q", ch: fpSelectedCh, band: activePeqBandIdx, q: Number(e.target.value) }),
																					className: "sf-v3d-fp-range w-14"
																				})
																			]
																		})
																	]
																}),
																fpScreenTab === "dyn" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-col gap-1 flex-1 justify-center text-[8px]",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-1.5",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "gate_in", ch: fpSelectedCh, enabled: !fpSelStrip.gateEnabled }),
																					className: `px-1.5 py-0.5 rounded border font-bold w-14 ${fpSelStrip.gateEnabled ? "bg-[#0D2436] border-[#38BDF8] text-[#7DD3FC]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: fpSelStrip.gateEnabled ? "GATE IN" : "GATE"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "w-12 text-[#94A3B8] tabular-nums", children: [Math.round(fpSelStrip.gateThresh ?? -40), " dB"] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: -60,
																					max: 0,
																					step: 1,
																					value: Math.round(v3dClamp(fpSelStrip.gateThresh ?? -40, -60, 0)),
																					onChange: (e) => dispatchFpControl({ control: "gate_thresh", ch: fpSelectedCh, threshold: Number(e.target.value) }),
																					className: "sf-v3d-fp-range flex-1"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-1.5",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "comp_in", ch: fpSelectedCh, enabled: !fpSelStrip.compEnabled }),
																					className: `px-1.5 py-0.5 rounded border font-bold w-14 ${fpSelStrip.compEnabled ? "bg-[#2E2109] border-[#F59E0B] text-[#FDE68A]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: fpSelStrip.compEnabled ? "COMP IN" : "COMP"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "w-12 text-[#FDE68A] tabular-nums", children: [Math.round(fpSelStrip.compThresh ?? 0), " dB"] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: -40,
																					max: 0,
																					step: 1,
																					value: Math.round(v3dClamp(fpSelStrip.compThresh ?? 0, -40, 0)),
																					onChange: (e) => dispatchFpControl({ control: "comp_thresh", ch: fpSelectedCh, threshold: Number(e.target.value) }),
																					className: "sf-v3d-fp-range flex-1"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-2",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#CBD5E1] tabular-nums", children: ["Ratio ", Number(fpSelStrip.compRatio ?? 2).toFixed(1), ":1"] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: 1,
																					max: 20,
																					step: 0.5,
																					value: v3dClamp(Number(fpSelStrip.compRatio ?? 2), 1, 20),
																					onChange: (e) => dispatchFpControl({ control: "comp_ratio", ch: fpSelectedCh, ratio: Number(e.target.value) }),
																					className: "sf-v3d-fp-range w-16"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#CBD5E1] tabular-nums", children: ["Mkup +", Math.round(fpSelStrip.compMakeupDb ?? 0), "dB"] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: 0,
																					max: 18,
																					step: 1,
																					value: Math.round(v3dClamp(fpSelStrip.compMakeupDb ?? 0, 0, 18)),
																					onChange: (e) => dispatchFpControl({ control: "comp_makeup", ch: fpSelectedCh, makeupDb: Number(e.target.value) }),
																					className: "sf-v3d-fp-range w-14"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-1.5",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#F59E0B] font-bold w-5", children: "GR" }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																					className: "flex-1 h-2 bg-[#0A101B] border border-[#1E2A3F] rounded-sm overflow-hidden flex justify-end",
																					children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
																						style: {
																							width: `${v3dClamp((Math.abs(fpSelGrDb) / 18) * 100, 0, 100)}%`,
																							background: "linear-gradient(90deg,#EF4444,#F59E0B)",
																							transition: "width 80ms linear"
																						}
																					})
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#FDE68A] tabular-nums w-9 text-right", children: [Math.abs(fpSelGrDb).toFixed(1), "dB"] })
																			]
																		})
																	]
																}),
																fpScreenTab === "sends" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex flex-col gap-1 flex-1 justify-center text-[8px]",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "flex items-center gap-2",
																			children: [
																				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																					type: "button",
																					onClick: () => dispatchFpControl({ control: "lr_assign", ch: fpSelectedCh, value: fpSelStrip.lrAssign === false }),
																					className: `px-1.5 py-0.5 rounded border font-bold ${fpSelStrip.lrAssign !== false ? "bg-[#0D2436] border-[#22A7F0] text-[#7DD3FC]" : "bg-[#111722] border-[#263044] text-[#64748B]"}`,
																					children: fpSelStrip.lrAssign !== false ? "LR ON" : "LR OFF"
																				}),
																				/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "text-[#CBD5E1] tabular-nums w-12", children: ["PAN ", Math.round(fpSelStrip.pan ?? 0)] }),
																				/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																					type: "range",
																					min: -100,
																					max: 100,
																					step: 1,
																					value: Math.round(v3dClamp(fpSelStrip.pan ?? 0, -100, 100)),
																					onChange: (e) => dispatchFpControl({ control: "pan", ch: fpSelectedCh, pan: Number(e.target.value) }),
																					className: "sf-v3d-fp-range flex-1"
																				})
																			]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																			className: "grid grid-cols-2 gap-x-2 gap-y-0.5",
																			children: ["M1", "M2", "FX1", "MTX1"].map((bk) => {
																				const val = Number((fpSelStrip.sends && fpSelStrip.sends[bk]) ?? -60);
																				const isPre = Boolean(fpSelStrip.mixPrePost && fpSelStrip.mixPrePost[bk]);
																				return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																					className: "flex items-center gap-1",
																					children: [
																						/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "w-7 text-[#CBD5E1] font-bold", children: bk }),
																						/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																							type: "range",
																							min: -60,
																							max: 10,
																							step: 1,
																							value: Math.round(v3dClamp(val, -60, 10)),
																							onChange: (e) => dispatchFpControl({ control: "send", ch: fpSelectedCh, bus: bk, db: Number(e.target.value) }),
																							className: "sf-v3d-fp-range flex-1"
																						}),
																						/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "w-5 text-right text-[#7DD3FC] tabular-nums", children: fpFmtDb(val) }),
																						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																							type: "button",
																							onClick: () => dispatchFpControl({ control: "mix_pre_post", ch: fpSelectedCh, bus: bk, pre: !isPre }),
																							className: `px-1 rounded border text-[7px] font-bold ${isPre ? "bg-[#0D281F] border-[#10B981] text-[#A7F3D0]" : "bg-[#2E2109] border-[#F59E0B] text-[#FDE68A]"}`,
																							children: isPre ? "PRE" : "POST"
																						})
																					]
																				}, bk);
																			})
																		})
																	]
																})
															]
														}))
												]
											})
										]
									})
								]
							}),
							phaseCd && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
								"data-testid": "venue-phase-countdown",
								className: "sf-v3d-countdown-backdrop",
								style: isFirstPerson && fpExpanded ? { padding: "10px 16px 274px" } : void 0,
								children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: `sf-v3d-countdown-card ${phaseCdIsGo ? "is-go" : ""}`,
									style: isFirstPerson && fpExpanded ? { maxHeight: "100%", overflowY: "auto" } : void 0,
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "text-[11px] font-bold uppercase tracking-widest text-[#FDE68A]",
											children: [phaseCdFromLabel, " → ", phaseCdToLabel]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("div", {
											"data-testid": "venue-countdown-number",
											className: `sf-v3d-countdown-ring sf-v3d-countdown-num-anim ${phaseCdIsGo ? "is-go" : ""}`,
											children: phaseCdIsGo ? "GO!" : String(Math.max(1, Math.ceil(Number(phaseCd.secondsLeft) || 1)))
										}, phaseCdIsGo ? "go" : String(Math.max(1, Math.ceil(Number(phaseCd.secondsLeft) || 1)))),
										(phaseCd.narratorPrep || phaseCd.prepSummary || phaseCdSteps.length > 0) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											"data-testid": "venue-countdown-prep",
											className: "sf-v3d-countdown-prep flex flex-col gap-1.5",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "font-medium",
													children: phaseCd.narratorPrep || phaseCd.prepSummary || ""
												}),
												phaseCdSteps.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "flex flex-wrap gap-1",
													children: phaseCdSteps.slice(0, 6).map((st, si) => /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "sf-v3d-fp-obj-prep-chip",
														children: (st && st.text) ? st.text : String(st || "")
													}, si))
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex items-center justify-center gap-2 w-full",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													"data-testid": "venue-countdown-skip",
													onClick: handleSkipCountdown,
													className: "sf-v3d-btn is-green flex-1",
													style: { padding: "6px 12px", fontSize: "11px" },
													children: "GO Now"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													"data-testid": "venue-countdown-cancel",
													disabled: phaseCdIsGo,
													onClick: handleCancelCountdown,
													className: "sf-v3d-btn flex-1",
													style: { padding: "6px 12px", fontSize: "11px" },
													children: "Cancel"
												})
											]
										})
									]
								})
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						"data-testid": "venue-show-hud",
						className: `sf-v3d-hud phase-${phaseMeta.key}`,
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								"data-testid": "venue-softkey-bar",
								className: "sf-v3d-softkey-bar",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-[9px] font-mono font-bold text-[#7DD3FC] mr-1",
										children: "SOFTKEYS"
									}),
									V3D_SOFTKEY_ITEMS.map((sk) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										"data-testid": `venue-softkey-${sk.key}`,
										onClick: () => handleSoftKeyTrigger(sk),
										className: `sf-v3d-softkey-btn ${lastSoftKey === sk.key ? "is-active" : ""}`,
										children: sk.label
									}, sk.key))
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-1.5 min-w-0",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: `sf-v3d-phase ${phaseMeta.cls}`,
												children: phaseMeta.label
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												"data-testid": "venue-show-template-select",
												"aria-label": "Show Template",
												value: selectedTemplateId,
												disabled: !runnerRefObj,
												onChange: (e) => setSelectedTemplateId(e.target.value),
												className: "bg-[#0D1017] border border-[#2B3345] rounded px-2 py-1 text-[10px] font-mono text-[#E8EDF5] max-w-[200px]",
												children: [
													showTemplates.length > 0
														? showTemplates.map((tpl) => /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: tpl.id, children: tpl.name || tpl.id }, tpl.id))
														: /* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "corporate_conference", children: "Show templates unavailable" }),
													!hasSelectedInList && selectedTemplateId && /* @__PURE__ */ import_jsx_runtime.jsx("option", {
														value: selectedTemplateId,
														children: selectedTemplateId === "current_rig_custom" ? "Current 3D Rig Show" : selectedTemplateId
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "venue-load-show",
												disabled: !runnerRefObj,
												onClick: handleShowLoad,
												className: "sf-v3d-btn",
												children: "Load Show"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "venue-build-show",
												disabled: !runnerRefObj || typeof runnerRefObj.buildFromCurrentRig !== "function",
												onClick: handleShowBuildFromRig,
												className: "sf-v3d-btn is-amber",
												children: "Build From 3D Rig"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "venue-roll-procedural-scenario",
												disabled: !runnerRefObj || !((SF.procedural && typeof SF.procedural.triggerRandomProceduralScenario === "function") || (SF.show && typeof SF.show.triggerRandomProceduralScenario === "function")),
												onClick: () => {
													const procApi = (SF.procedural && typeof SF.procedural.triggerRandomProceduralScenario === "function")
														? SF.procedural
														: ((SF.show && typeof SF.show.triggerRandomProceduralScenario === "function") ? SF.show : null);
													if (!procApi || !runnerRefObj) return;
													try {
														procApi.triggerRandomProceduralScenario({}, runnerRefObj);
													} catch {}
												},
												className: "sf-v3d-btn",
												style: { background: "#23173A", borderColor: "#8B5CF6", color: "#DDD6FE" },
												title: "Inject a random procedural fault scenario into the active show",
												children: "Roll Fault"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "venue-show-go",
												disabled: !runnerRefObj,
												onClick: handleShowGo,
												className: "sf-v3d-btn is-primary",
												children: [
													typeof SF.icon === "function" ? SF.icon("play", "w-3 h-3") : null,
													showStatus === "running" || showStatus === "paused" ? "GO / Next" : "GO"
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												"data-testid": "venue-show-pause",
												disabled: !runnerRefObj || (showStatus !== "running" && showStatus !== "paused"),
												onClick: handleShowPause,
												className: "sf-v3d-btn",
												children: showStatus === "paused" ? "Resume" : "Pause"
											})
										]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono border-t border-[#1E2534] pt-1.5",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-2 min-w-0",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-[#E8EDF5] font-semibold truncate",
												children: currentCue ? currentCue.title : (showPhase === "completed" ? "Show Completed" : "Ready — load a show or press GO")
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: `tabular-nums px-1.5 py-0.5 rounded bg-[#090B0F] border border-[#222938] ${showPhase === "soundcheck" && scData && scData.expired ? "text-[#F87171] border-[#EF4444]/60" : "text-[#7DD3FC]"}`,
												children: [
													v3dFormatCountdown(countdownVal),
													showPhase === "soundcheck" && scData && scData.expired ? " EXPIRED" : ""
												]
											}),
											showState && typeof showState.progressPct === "number" && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "text-[#8E9BB0] tabular-nums hidden sm:inline",
												children: [Math.round(showState.progressPct), "%"]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "venue-ambience-toggle",
												disabled: !runnerRefObj || typeof runnerRefObj.setAmbience !== "function",
												onClick: handleToggleAmbience,
												className: `sf-v3d-btn ${ambState.enabled ? "is-green" : ""}`,
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx(ambState.enabled ? Volume2 : VolumeX, { className: "w-3 h-3" }),
													ambState.enabled ? `Amb: ${ambProfileLabel}` : "Amb: Off"
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "range",
												"data-testid": "venue-ambience-level",
												"aria-label": "Show Ambience Level (dB)",
												min: -60,
												max: -18,
												step: 1,
												value: ambLevelDb,
												disabled: !runnerRefObj || typeof runnerRefObj.setAmbience !== "function",
												onChange: (e) => handleAmbienceLevel(e.target.value),
												className: "console-slider w-20"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "text-[10px] text-[#8E9BB0] tabular-nums w-10 text-right",
												children: [ambLevelDb, " dB"]
											})
										]
									})
								]
							}),
							(showPhase === "soundcheck" || (scData && scData.active)) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-col gap-1.5 border-t border-[#2E2514] pt-1.5",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center gap-2",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: scData && scData.allRead ? "text-[#10B981] font-semibold" : "text-[#FDE68A] font-semibold",
														children: [scReadMics, "/", scTotalMics, " Mics Read"]
													}),
													scActiveTestCh !== null && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: "text-[#7DD3FC]",
														children: ["Testing CH ", String(scActiveTestCh + 1).padStart(2, "0")]
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": "venue-read-next-mic",
												disabled: !runnerRefObj || typeof runnerRefObj.readNextMic !== "function",
												onClick: handleReadNextMic,
												className: "sf-v3d-btn is-amber",
												children: [
													typeof SF.icon === "function" ? SF.icon("mic", "w-3 h-3") : null,
													"Check Next Mic"
												]
											})
										]
									}),
									scChannelEntries.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "flex flex-wrap gap-1",
										children: scChannelEntries.map((chEntry) => {
											const chNum = chEntry.ch;
											const isTesting = scActiveTestCh === chNum;
											const cls = `sf-v3d-mic-chip ${chEntry.read ? "is-read" : "is-unread"} ${isTesting ? "is-testing" : ""}`;
											return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												"data-testid": `venue-mic-chip-${chNum}`,
												disabled: !runnerRefObj || typeof runnerRefObj.readMic !== "function",
												onClick: () => handleReadMic(chNum),
												className: cls,
												children: [
													"CH ",
													chNum + 1,
													chEntry.name ? ` ${chEntry.name}` : "",
													chEntry.read ? " ✓" : ""
												]
											}, chNum);
										})
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-1",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex justify-between text-[11px] font-mono text-[#8E9BB0] tabular-nums",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Closed-Loop Feedback Gain |H_loop|" }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: effMetrics.ringAlert ? "text-[#E53935] font-semibold" : "text-[#E8EDF5]",
										children: [
											Number(effMetrics.loopGain ?? 0).toFixed(2),
											" ",
											effMetrics.ringAlert ? `(Howling @ ${v3dFmtHz(worstHz)} · ${worstMicLabel} ↔ ${worstSpkLabel})` : "(Stable)"
										]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "h-2 w-full bg-[#090B0F] border border-[#222938] rounded-full overflow-hidden",
								children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: `h-full transition-all duration-150 ${effMetrics.ringAlert ? "bg-[#E53935]" : effMetrics.loopGain > 0.75 ? "bg-[#F59E0B]" : "bg-[#22A7F0]"}`,
									style: { width: `${Math.min(100, Math.round(Number(effMetrics.loopGain ?? 0) * 82))}%` }
								})
							})
						]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "lg:col-span-4 bg-[#13171F] border border-[#262D3D] rounded-lg p-4 flex flex-col justify-between gap-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "border-b border-[#222938] pb-2 flex items-start justify-between gap-2",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("h3", { className: "text-sm font-semibold text-[#E8EDF5]", children: "Room & Transducer Physics" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("p", { className: "text-xs text-[#8E9BB0] mt-0.5", children: "Live 3D materials, dispersion, reflection rays & Larsen risk." })
										]
									}),
									ctx && typeof ctx.setActiveTab === "function" && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => ctx.setActiveTab("acoustics"),
										className: "px-2 py-1 text-[10px] font-mono rounded bg-[#182233] border border-[#2A3C57] text-[#7DD3FC] hover:border-[#22A7F0] whitespace-nowrap",
										children: "Acoustic Lab"
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-3 text-xs font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "block space-y-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Venue Dimensions" }),
											/* @__PURE__ */ import_jsx_runtime.jsx("select", {
												value: activeScene.room.preset || effRoomProp.preset || "club",
												onChange: (e) => { if (onChangeRoomPreset) onChangeRoomPreset(e.target.value); },
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
												children: presetList.map((p) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", { value: p.id || p.preset, children: [p.name || p.id, " (", p.l, " × ", p.w, " × ", p.h, " m)"] }, p.id || p.preset))
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "block space-y-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex justify-between",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Audience Absorption" }),
													/* @__PURE__ */ import_jsx_runtime.jsxs("span", { className: "tabular-nums text-[#E8EDF5]", children: [effCrowdPct, "%"] })
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "range",
												min: 0,
												max: 100,
												step: 5,
												value: effCrowdPct,
												onChange: (e) => { if (onChangeCrowdPct) onChangeCrowdPct(Number(e.target.value)); },
												className: "console-slider"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "block space-y-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Vocal Microphone Pattern" }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												value: effMicPattern,
												onChange: (e) => { if (onChangeMicPattern) onChangeMicPattern(e.target.value); },
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "cardioid", children: "Cardioid Dynamic" }),
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "supercardioid", children: "Supercardioid Dynamic" }),
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "condenser", children: "Condenser (+48V)" }),
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "omni", children: "Omni Lavalier" })
												]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "block space-y-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "Stage Monitor Wedges" }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
												value: effWedgeProfile,
												onChange: (e) => { if (onChangeWedgeProfile) onChangeWedgeProfile(e.target.value); },
												className: "w-full bg-[#0D1017] border border-[#2B3345] rounded px-2.5 py-2 text-[#E8EDF5]",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "coax12", children: "12\" Coaxial Wedges" }),
													/* @__PURE__ */ import_jsx_runtime.jsx("option", { value: "horn15", children: "15\" High-SPL Wedges" })
												]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "block space-y-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex justify-between",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "text-[#8E9BB0]", children: "MTX Delay Tower" }),
													/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: "tabular-nums text-[#22A7F0]",
														children: [effMtxDelayMs, " ms (Target ", effMetrics.idealDelayMs, " ms)"]
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "range",
												min: 0,
												max: 140,
												step: 1,
												value: effMtxDelayMs,
												onChange: (e) => { if (onChangeMtxDelay) onChangeMtxDelay(Number(e.target.value)); },
												className: "console-slider"
											})
										]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#0D1017] border border-[#262E3F] rounded-lg p-3 space-y-2.5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "text-xs font-mono",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "font-semibold text-[#E8EDF5]", children: "Feedback Ring-Out Lab" }),
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										"data-testid": "acoustic-status",
										className: `mt-1 ${effMetrics.ringAlert ? "text-[#E53935]" : effMetrics.delayErrMs > 10 ? "text-[#F59E0B]" : "text-[#10B981]"}`,
										children: effMetrics.ringAlert
											? `Feedback ringing at ${v3dFmtHz(worstHz)} (${worstMicLabel} ↔ ${worstSpkLabel}) — notch bus GEQ or Auto-Notch`
											: effMetrics.delayErrMs > 10
												? `MTX Delay misaligned by ${effMetrics.delayErrMs} ms (target ${effMetrics.idealDelayMs} ms)`
												: `Stable GBF (+${effMetrics.gbfDb.toFixed(1)} dB) and aligned delay towers`
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-2 gap-2",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: onToggleRingDrill,
										className: `py-2 px-3 text-xs font-mono font-semibold rounded border transition-colors ${effRingDrill ? "bg-[#E53935] border-[#FF8A80] text-white" : "bg-[#181D27] border-[#2C3447] text-[#E8EDF5] hover:border-[#E53935]"}`,
										children: effRingDrill ? "Stop Ring Drill" : "Start Ring-Out Drill"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: onAutoNotch,
										className: "py-2 px-3 text-xs font-mono font-semibold rounded border bg-[#22A7F0] border-[#7DD3FC] text-[#08131D]",
										children: ["Auto-Notch ", v3dFmtHz(effFeedbackHz)]
									})
								]
							})
						]
					})
				]
			})
		]
	});
};
