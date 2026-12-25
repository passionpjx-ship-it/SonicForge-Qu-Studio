SonicForge Qu Studio v3.1 — Standalone Local Desktop Application
================================================================

Everything you need to run SonicForge Qu Studio offline on your computer and
connect directly over Ethernet/Wi-Fi to your physical Allen & Heath Qu-series
mixer (TCP port 51325) — no npm install, no pip install, no cloud required.

Requirements
------------
- Python 3.8+ (works with macOS built-in Python 3.9, Homebrew Python 3, or python.org)
- Any modern browser (Safari, Chrome, Edge, or Brave)

Quick Start on macOS
--------------------
1. Double-click the downloaded ZIP to extract "SonicForge_Qu_Studio".
2. Recommended (first launch): Right-click "SonicForge Qu Studio.command" -> Open -> Open.
   This opens Terminal so you can see the live server URL and connects cleanly even if
   macOS Gatekeeper blocks unsigned apps.
3. Or drag "SonicForge Qu Studio.app" to your Applications folder (it is 100% self-contained),
   then Right-click -> Open -> Open on first launch.
   If macOS still says the app is from an unidentified developer, run once in Terminal:
     xattr -cr "/path/to/SonicForge_Qu_Studio"

Quick Start on Windows
----------------------
1. Extract the entire ZIP folder.
2. Double-click "Launch_SonicForge_Qu_Studio.bat".

Quick Start on Linux
--------------------
1. Extract the entire ZIP folder.
2. Run: ./launch_sonicforge.sh

Connecting to Your Physical Allen & Heath Qu Mixer
--------------------------------------------------
1. Connect your computer and Allen & Heath Qu-16/24/32/Pac/SB or Qu-5/6/7 to
   the same local network (check IP on Qu: Setup -> Control -> Network).
2. On the Link & Verify screen, enter your mixer IP (e.g. 192.168.1.60), keep
   TCP port 51325, keep Auto-Lock MIDI Channel ON (default), and click
   "Connect Physical Qu (TCP)".
3. Upon connect, SonicForge sends an Active Sense byte (0xFE) followed by an
   All-Call SysEx State Request (7F 10 01 F7), automatically locks onto your
   mixer's MIDI channel and firmware version from the 0x11 reply, pulls the
   full desk state (0x11..0x14), and queries scribble strip names (0x01/0x02).
4. Move any fader on your mixer and click the TX test buttons to verify two-way
   communication, then click "Next: Inputs & Outputs" to enter your sources and buses.

IMPORTANT — Single TCP 51325 Client Limit
----------------------------------------
The Allen & Heath Qu-16/24/32/Pac/SB accepts ONLY ONE TCP MIDI connection at a
time on port 51325. Close Qu-Pad, Mixing Station, or A&H MIDI Control before
connecting. If SonicForge reports "contention" (closed in <0.75s with 0 MIDI
bytes), another app is holding the mixer's TCP port.

What's New in SonicForge Qu Studio v3.1
---------------------------------------
1. Closed-Loop Line / DI / Playback Input Modeling
   - Adds `direct_line`, `di_box`, and `playback_stereo` non-microphone input
     models (grouped under `closed_loop_line` in `SF.acoustics.MIC_CATEGORIES`)
     and the shared `SF.acoustics.isClosedLoopInput(micIdOrSpec, strip)` helper.
   - Laptops, DI boxes, walk-in music, video feeds, and playback channels are
     immune to acoustic feedback, open-mic `NOM` counting, stage bleed
     (`-72 dB`), mic coloration (flat `0 dB`), and room-pickup floor noise,
     while preamp gain staging and AnalogIQ soft-clipping (`CLIP`) stay active.
   - First-person Qu-24 processing displays a sky-blue `LINE / DI · NO FEEDBACK`
     badge (`venue-fp-gbf-badge`) and suppresses false `FBK`/ring markers.

2. First-Person FOH Objectives & Narrator Pop-Up (Windowed + Fullscreen)
   - Renders `venue-fp-objectives-popup` (phase pill, `LV / XP`, minimize/expand
     toggle, live Narrator callout, Manual Faders prep steps, objectives
     checklist, and `GO` / `Next Phase` actions) inside the 3D viewport in FOH,
     Wedge, and Balcony first-person POVs, including inside `.sf-v3d-fullscreen`.
   - The global `rpg-objective-popup` yields cleanly while fullscreen show lock
     is active so no duplicate popup appears behind the simulator.

3. Visual & Audible Phase Countdown (`3..2..1..GO!`)
   - Transitions across show phases trigger a centered viewport countdown
     overlay (`venue-phase-countdown`) with narrator prep guidance, `GO Now`
     skip (`venue-countdown-skip`), and `Cancel`, plus an inline Show tab banner
     (`show-phase-countdown`) and `Countdown` / `Audio Cue` toggles.
   - Synthesizes clean rising WebAudio pips (`784 / 880 / 988 Hz`) and a major-
     fifth `GO!` chime (`1046.5 + 1568 Hz`) via `SF.audio.playCountdownCue`,
     with optional Web Speech voice cueing (`voiceEnabled`).

4. Manual-Fader Narrator Transitions (`manualMixMode = true` Default)
   - Show and procedural cue transitions preserve engineer control by default:
     faders, mutes, bus masters, and send levels are never moved automatically.
   - The Narrator and Manual Faders prep chips direct the engineer on exactly
     which faders and mutes to move next; toggle `Manual Faders`
     (`show-manual-mix-toggle`) to switch between manual and auto cue playback.

What's New in SonicForge Qu Studio v3.0
---------------------------------------
1. Real-World Preamp Gain & 3-Path Wall-Reflection Feedback Solver
   - Implements Yamaha Sound Reinforcement Handbook preamp gain staging:
     1:1 dB headamp curve (`gain = 28` -> unity `1.0x`, `+12 dB` -> `~3.981x`,
     `-20 dB` Pad -> `0.10x`), transducer sensitivity (`mV/Pa`), AnalogIQ
     soft-clipping above normal operating peaks, and ambient room-pickup floor.
   - 3-Path acoustic feedback solver combining Direct path, 6-wall first-order
     image-source reflections, and diffuse reverberant field (`REE 1/Q_mic`),
     plus room eigenmodes, gain-weighted `NOM`, `PAG/NAG/FSM` diagnostics, and
     a real-time multi-mode resonator (`clean` / `pre_ring` / `howl`).

2. Side-by-Side First-Person FOH Mini Console & Virtual Processing Screen
   - Displays the fader bank (`venue-fp-fader-bank`) side-by-side next to a
     recessed Qu-24 virtual touchscreen processing display
     (`venue-fp-processing-rect`) in FOH/first-person POVs.
   - Upgrades channel/bus strips with tall `76px` pointer-draggable motorized
     faders, green `SEL` buttons, clip/feedback LEDs, and cyan hardware-move
     glow (`is-hw-moving`).
   - Virtual screen includes Overview/Preamp/PEQ/Dyn/Sends tabs, a real RBJ
     40-point PEQ/HPF SVG curve with pulsing red ringing-Hz marker, live GBF
     and wall-reflection share badge (`venue-fp-gbf-badge`), and a Bus 28-band
     GEQ bar graph (`venue-fp-bus-geq`).

3. Custom Layer DAW Strip SEL & Any-Control Auto-Selection
   - Decodes Qu-24 Custom Layer DAW strip `SEL` messages (`Note On 0x20..0x37`
     on MIDI channel `N+1`, tagged `source: "daw_strip"`), even when
     `autoMidiChannel` / `rxOmni` mode is active.
   - Auto-selects the touched channel or bus onto the virtual processing screen
     from any manual/hardware control (`SEL`, `PAFL`, `Mute`, `Fader`, or
     processing parameter), while excluding automated Run of Show cue playback.

What's New in SonicForge Qu Studio v2.9
---------------------------------------
1. Procedural Show Generator (`SF.procedural` / `SF.show`)
   - Generates reproducible, validated 5-phase live production shows
     (`placement`, `soundcheck`, `doors`, `show`, `outro`) using a
     deterministic seeded PRNG (FNV-1a/xmur3 + `mulberry32`).
   - Supports 5 event archetypes (`corporate_summit`, `club_band_night`,
     `festival_showcase`, `worship_broadcast`, `acoustic_theater`) and 3
     difficulty tiers (`rookie`, `pro`, `chaos`) controlling channel count,
     scenario density, soundcheck timer, and grading targets.
   - Optional `useCurrentRig` mode adapts generated shows to the live 3D
     rig via `inspectRigAndSources`, and stored procedural templates
     (`proc_*`) are automatically capped at the 8 most recent entries.

2. Procedural Scenario Generator (8 Parameterized Fault Types)
   - Injects deterministic or randomized live faults registered directly into
     `SF.show.SCENARIOS` with `procedural: true`:
       • `proc_feedback_ring`      (hot monitor send + resonant PEQ ring)
       • `proc_preamp_overload`    (excessive headamp gain staging)
       • `proc_mud_or_harsh_eq`    (low-mid mud / missing HPF or harsh high-mid)
       • `proc_delay_drift`        (disabled or misaligned `MTX1` delay time)
       • `proc_hot_mic_leak`       (unmuted non-lead vocal/lav/podium mic)
       • `proc_phantom_missing`    (disabled +48V on condenser/lav/podium)
       • `proc_monitor_post_fader` (monitor send flipped to POST-fader)
       • `proc_lr_unassigned`      (lead channel unassigned from Main LR)
   - Persists serializable specs inside `template.proceduralScenarios`,
     supports `hydrateTemplateScenarios(tpl)` (with auto-hydration on init),
     and bounds the procedural registry to `<= 40` entries.

3. Show Tab & 3D Venue HUD Controls
   - Adds the **Procedural Show & Scenario Generator** panel
     (`show-procedural-panel`) in the Show tab with archetype, difficulty,
     seed, Randomize, Generate & Load, Roll Procedural Scenario, and live
     `PROCEDURAL` / `Seed #...` badges.
   - Adds a compact **Roll Fault** button (`venue-roll-procedural-scenario`)
     and `PROC`-tagged alert rendering (`venue-scenario-alert`) in the 3D
     Venue HUD so engineers can trigger faults during live 3D simulation.

What's New in SonicForge Qu Studio v2.8
---------------------------------------
1. 6-Step Guided Production Flow Wizard
   - Persistent, collapsible wizard bar (`flow-wizard-bar`) across the top of
     the workspace guiding live production from setup to showtime:
       1. Mics & Sources -> 2. Room & Materials -> 3. 3D Place (Drag & Drop)
       -> 4. Run of Show -> 5. Build Sounds -> 6. Lock Fullscreen Sim
   - Includes `Next Step ->` (`flow-next-step`) and one-click
     `Lock Fullscreen Show Sim` (`flow-lock-fullscreen`).

2. 3D Drag-and-Drop Mic/Speaker Placement & Fullscreen Show Simulator Lock
   - Toggle `3D Drag & Drop Place` (`venue-drag-mode`, auto-enabled in Step 3
     or Phase 0 Placement) to click and drag microphones and speakers directly
     across the 3D stage with live coordinate readouts (`venue-drag-status`),
     committing straight into `acousticScene` and the Show Runner.
   - `Lock Fullscreen Show Sim` (`venue-fullscreen-btn`) locks `venue-sim-root`
     into full-viewport `.sf-v3d-fullscreen` mode for live show operation.

3. Hands-Free Physical Qu-24 SoftKey & MMC Phase/Cue Control
   - Decodes physical Qu-24 SoftKey Note On (`0x70..0x79` mixer / `0x60..0x69`
     DAW) and MMC SysEx (`F0 7F <dev> 06 <cmd> F7`) frames into hands-free
     show actions (`go_next`, `next_phase`, `prev_cue`, `toggle_pause`,
     `check_next`, `toggle_ptt`, `cycle_pov`, `toggle_pafl`,
     `toggle_fullscreen`).
   - Adds an interactive `venue-softkey-bar` (`venue-softkey-1..6`) in 3D Venue
     and SoftKey phase advancement (`placement -> soundcheck -> doors -> show -> outro`)
     via `SF.bus` `"show:softkey"`.

4. First-Person Processing Rectangle + Faders
   - In FOH, Wedge, or Balcony first-person POVs, `venue-fp-processing-rect`
     reacts dynamically to physical board or UI Channel OR Mix/Bus selection:
       • Channel SEL: Gain, +48V, PAD, HPF, 4-band PEQ mini SVG curve, Comp
         GR/Ratio, and M1/FX1 sends.
       • Mix/Bus SEL (`bus_fader`, `bus_mute`, `geq_band`, `bus_sel`): Bus
         name, Master fader dB (`venue-fp-bus-master`), Mute, Delay ms, and
         active GEQ cuts.

5. Increased Preamp Gain Sensitivity
   - `SF.engineHelpers.computePreampGainLin(s)` now applies a `1.45x` dB
     sensitivity slope (`clamp(dbToLin((gain - 28) * 1.45), 0.01, 32.0)`),
     preserving unity `1.0x` at `gain = 28` while delivering up to `32x`
     headamp boost before `stripAnalyser`.

What's New in SonicForge Qu Studio v2.7
---------------------------------------
1. Phase 0: Speaker & Mic Placement (`rig_placement`)
   - Every show template now opens with a dedicated Phase 0 Speaker & Mic
     Placement stage (`rig_placement`, `phase: "placement"`) before Cue 1
     Pre-Doors Sound Check:
       • corporate_conference  (12 IN / 10 OUT, ballroom, 10 cues)
       • music_performance     (16 IN / 13 OUT, club,     10 cues)
       • corporate_awards_gala ( 6 IN /  4 OUT, theater,   7 cues)
       • current_rig_custom    (built from your live 3D rig via Build From 3D Rig)
   - Interactive Phase 0 Placement Panel (`show-placement-panel`) lets you swap
     FOH mains (`show-speaker-model-select`), aim stage wedges into vocal mic
     nulls, verify worn lavalier & Shure PTT podium mic placements, or apply
     recommended rig placement in one click (`show-apply-placement`), updating
     `acousticScene.speakers` and completing Phase 0 RPG objectives before
     advancing into Sound Check.

2. JBL & QSC Loudspeaker Models + Acoustic & WebAudio Sound Simulation
   - Adds 8 industry-standard JBL & QSC loudspeaker and subwoofer models to
     `SF.acoustics.SPEAKERS` and `SF.acoustics.SPEAKER_CATEGORIES` (selectable
     across Show Placement and Acoustic Lab):
       • QSC: `qsc_k12_2` (K12.2 12" 2-way), `qsc_kla12` (KLA12 line array),
              `qsc_ks118` (KS118 18" cardioid subwoofer)
       • JBL: `jbl_srx815p` (SRX815P 15" 2-way), `jbl_vtx_a8` (VTX A8 line array),
              `jbl_eon712` (EON712 12" 2-way), `jbl_srx828sp` (SRX828SP dual-18" sub),
              `jbl_prx912_wedge` (PRX912 floor monitor wedge)
   - Each model includes distinct on-axis frequency response (`speakerAxisResponse`),
     off-axis directivity (`speakerOffAxisDb`), max SPL, dispersion angles, and
     real-time/offline WebAudio speaker-voicing sound simulation.

What's New in SonicForge Qu Studio v2.6
---------------------------------------
1. Text-Based RPG Show Runner, Phases & Guiding Narrator Log
   - Turns every run-of-show into a guided, phase-based RPG progression
     (`PROLOGUE: STANDBY` -> `PHASE 1: SOUND CHECK` -> `PHASE 2: DOORS OPEN` ->
     `PHASE 3: LIVE SHOW` -> `PHASE 4: OUTRO` -> `EPILOGUE`) with a Stage Manager
     / Narrator Log (`rpg-narrator-box`), chapter tracking, and live objective
     checklists (`rpg-objectives-list`) across all templates.
   - Evaluates per-cue objectives in real time (`tick()`, `readMic()`,
     `togglePtt()`, scenarios, and console/acoustics control changes),
     awarding XP and engineer levels (`rpg.xpEarned`, `rpg.level`) and
     recording `rpgSummary` in the Final Show Report.

2. Global Floating On-Screen Objective Popups & Status HUD (`ShowRpgOverlay`)
   - Registers a persistent floating HUD (`show-rpg-hud` / `rpg-objective-popup`)
     visible across every workspace tab (Console, I/O Patch, 3D Venue,
     Acoustic Lab, Scorecard, Coach, and Show) whenever a show is running or
     paused, with dismissible objective/phase popups (`rpg-popup-dismiss`) and
     live XP/phase status (`rpg-status-hud`).

3. Shure Push-to-Talk Podium Gooseneck Condenser Mics & Podium PTT Control
   - Adds `shure_mx412d` (Shure MX412D/C cardioid 12" desktop gooseneck) and
     `shure_mx418d` (Shure MX418D/S supercardioid 18" desktop gooseneck) to
     the transducer library (27 total mics) with lectern coordinate defaults
     (`SF.acoustics.podiumMicDefaults`, `pushToTalk: true`), selectable across
     I/O Patch, Console SuperStrip, and Acoustic Lab.
   - Wires `shure_mx412d` into `corporate_conference` (CH 1 `Podium`) and
     `corporate_awards_gala` (CH 2 `Podium`), with interactive Push-to-Talk
     toggle buttons (`rpg-podium-ptt-btn` in ShowPanel and the floating HUD)
     that key/mute the podium channel and update the RPG narrator log and XP.

What's New in SonicForge Qu Studio v2.5
---------------------------------------
1. First-Person Mini Console & Processing HUD (3D Venue)
   - Switching to FOH, Stage Wedge, or Balcony first-person POVs renders a
     collapsible live Mini Console (venue-fp-console) with active SF.patch
     vertical fader strips (venue-fp-strip-<ch>), green/amber/red meters,
     MUTE/PAFL quick buttons, and a Selected Channel Processing bar (Preamp
     Gain +dB, +48V, PAD, HPF Hz, 4-band PEQ, Comp GR/Ratio, M1/FX1 sends)
     that reacts live to your physical Qu-24 over TCP 51325 or simulated mode.

2. True Qu-24 Gain Staging, All-Sources Room Routing & PAFL Room-Bypass
   - Separates preampGain headamp staging (gain=28 -> unity 1.0x) at the head
     of each strip chain from post-processing faderGain across real-time Web
     Audio and OfflineAudioContext rendering.
   - Routes all auditioned sources through the active venue room acoustics
     (roomInBus) by default unless explicitly bypassed.
   - Dedicated paflBus solos pre-fader/pre-mute audio directly to roomPostBus,
     bypassing speaker filters, room convolution, and show ambience while
     reporting paflActive and roomBypassedByPafl metadata.

3. Scene/Cue Layout Designer, Multi-Track Song Stems & Room-Acoustic Bounce
   - Adds a Scene & Stem Layout Builder (show-scene-builder) in the Show tab
     to add, edit, reorder, and persist custom show layouts in browser storage.
   - Upload multi-track song stems (WAV/MP3/OGG/FLAC) or pick library/factory
     stems, insert them across CH 01–24 into cues, and render a full
     Room-Acoustic Stem Bounce via OfflineAudioContext.

4. Full 3D Show Simulation & Engineer Problem-Solving Scenarios
   - Animates roaming and seating audience agents during Doors, soundcheck
     crew, energy-reactive sway, and meter-reactive stage performers in 3D.
   - Adds 5 interactive Engineer Problem-Solving Scenarios
     (feedback_wedge_ring, gain_staging_clip, lav_chest_mud,
     delay_tower_echo, hot_mic_backstage) with 3D viewport alerts
     (venue-scenario-alert), channel/speaker highlights, auto-resolution
     checks, and Show Report scoring.

What's New in SonicForge Qu Studio v2.4
---------------------------------------
1. Timed Pre-Doors Sound Check (Cue 0 Across All Templates)
   - Every show template now opens with a timed Cue 0 pre-doors sound check
     before doors open (updated cue counts & runtimes):
       • corporate_conference  (12 IN / 10 OUT, ballroom, 9 cues / 525s, 75s sound check)
       • music_performance     (16 IN / 13 OUT, club,     9 cues / 550s, 90s sound check)
       • corporate_awards_gala ( 6 IN /  4 OUT, theater,  6 cues / 315s, 60s sound check)
   - Tracks per-mic read status with live countdown clock, clickable per-channel
     mic pills, and automatic NOM=1 stepping ("Read Next Unchecked Mic") that
     parks all stage microphones safely muted once every mic is checked and
     ready for Doors Open.
   - Auto-marks unread mics when unmuted/adjusted with healthy HPF and no active
     feedback ring before expiry. In Rehearsal mode, expiry flags late reads
     without advancing; in Practice mode, countdown expiry auto-advances to
     doors. Grades on-time readiness, late/expired penalties, and HPF/GBF health
     in the Final Show Report (soundcheckSummary).

2. Speaker & Sound-Source-Aware Practice Show Builder
   - Adds inspectRigAndSources, adaptTemplateToRig, and buildPracticeShowFromRig
     reading the live 3D acoustic scene speakers, custom/recorded SF.library
     items, and active SF.patch channels.
   - The Venue Rig & Sound Source Check card summarizes FOH mains/subs, stage
     monitors, delay/fill buses (with computed delay ms), and patched custom vs
     factory sources, with an optional "Adapt to current 3D rig" toggle when
     loading standard templates.
   - Clicking "Build Show Around Current Rig" (or "Build From 3D Rig" in Venue
     3D) creates and loads current_rig_custom while preserving your custom 3D
     speakers, room preset, and assigned custom/factory sound sources from
     soundcheck through doors to show completion.

3. 3D Space Simulator Live Event Immersion
   - Adds an integrated Live Show Runner HUD (venue-show-hud) inside the 3D
     Venue tab with template selector, Load Show, Build From 3D Rig, live phase
     badge (SOUND CHECK / DOORS OPEN / LIVE CUE / OUTRO / SHOW DONE / STANDBY),
     countdown clock, GO / Pause transport, Sound Check mic readiness chips, and
     show ambience toggle + level slider.
   - Filters stage channels and bleed vectors to active SF.patch inputs, renders
     stylized low-poly performer/talker silhouettes with worn Shure lavalier and
     headset mounting indicators (collar, earset, forehead, beltpack), displays
     amber unread / emerald verified soundcheck beacons with dual pulse rings on
     the active test mic, and drives phase lighting plus additive truss stage
     spotlights onto unmuted channels.

4. Light Background Show Ambience
   - Synthesizes four deterministic, equal-power crossfaded stereo room-ambience
     beds via SF.engineHelpers.synthesizeAmbienceStereo:
       • hvac_empty   (empty-room air handling during pre-doors sound check)
       • doors_murmur (band-limited crowd murmur during doors/walk-in/walk-out)
       • show_quiet   (subtle seated room tone for talks, keynotes, and ballads)
       • show_lively  (light energetic room bed for live music and awards stings)
   - Defaults to OFF at a subtle -34 dB (clamped -60..-18 dB), routed through
     the room IR ConvolverNode so ambience naturally takes on the active venue
     acoustics without entering per-strip analysers or gates. Offline bounces
     remain ambience-free unless explicitly opted in.
   - Controlled from both ShowPanel and the 3D Venue HUD with automatic
     per-cue profile switching across soundcheck, doors, and live show cues.

What's New in SonicForge Qu Studio v2.3
---------------------------------------
1. Dynamic I/O Patch Add / Remove (Qu-24 Hardware Ceiling Preserved)
   - Add or remove active input channels (1–24) and output buses (1–16, Main LR
     protected) from the I/O Patch screen using + Add / − Remove buttons or
     per-row remove toggles, with zero blocking confirmation dialogs and a
     non-blocking Undo banner that restores stashed names, notes, sources,
     mics, and settings.
   - Toggle "Show inactive" to inspect or re-enable greyed-out channels and
     buses. Console FaderDeck hides inactive strips and buses, and meter
     paths (hardware, Web Audio, and simulated) zero inactive channels.
   - Saved locally in browser storage (sonicforge_qu_patch_config_v1) and
     included as optional patchConfig in snapshot JSON exports/imports while
     keeping Qu-24 24-input / 16-bus hardware arrays and MIDI wire frames
     strictly unchanged.

2. Pre-Fader / Post-Fader & Mix Assign Architecture (Hardware-Accurate)
   - Matches Allen & Heath Qu-24 routing: channel Mute silences LR, PRE-fader
     sends, and POST-fader sends (pre-fader is post-processing, post-mute,
     pre-fader); PAFL solos LR only without cutting monitor or matrix sends.
   - Factory defaults match real Qu-24 reset behavior: Mix buses (M1..M9-10)
     default PRE-fader & assigned, FX1..FX4 default POST-fader & assigned, and
     GRP1..GRP2 / MTX1..MTX2 default POST-fader & unassigned.
   - SuperStrip adds ON (mix_assign), PRE/POST (mix_pre_post), and level
     controls plus an expandable "All 15" bus send drawer (compact send toggles
     also appear on FaderDeck send layers), with CH MUTED / POST -inf tooltips
     and inactive-bus dimming.
   - Full parity across realtime Web Audio, OfflineAudioContext rendering,
     Acoustic Lab feedback/GBF & wedge SPL calculations, and the Scorecard
     (credits live PRE-fader feeds and mix_assign/PRE->POST mitigations).

3. Shure Lavalier & Headset Microphone Library (10 New Models, 25 Total)
   - Adds 10 Shure worn microphones with verified specs (sensitivity, self-
     noise, max SPL, polar pattern, and proximity effect):
       • Microflex: MX150B/O-TQG (omni), MX150B/C-TQG (cardioid),
                    MX153T/O-TQG (omni earset)
       • Classic:   WL93 (omni), WL183 (omni), WL184 (supercardioid),
                    WL185 (cardioid)
       • TwinPlex:  TL47 (omni natural), TL48 (omni speech),
                    TL45 (1.1 mm omni)
   - Models worn mounting positions (chest/sternum, collar, forehead, ear,
     headset), automatic mouth-aimed offsets (wornMicDefaults), placement EQ
     response adjustments, and clothing-rustle levels.
   - Selectable across I/O Patch (grouped by MIC_CATEGORIES optgroups),
     Console SuperStrip, and Acoustic Lab transducer selectors.

4. Practice Show Templates & Run of Show Runner (Show Tab)
   - Includes 3 ready-to-run show templates synced with I/O Patch, Shure lav
     mics, acoustic scenes, and Qu-24 bus routing:
       • corporate_conference  (12 IN / 10 OUT, ballroom, 8 cues / 450s)
       • music_performance     (16 IN / 13 OUT, club, 8 cues / 480s)
       • corporate_awards_gala (6 IN / 4 OUT, theater, 5 cues / 255s)
   - Run shows in Rehearsal (Manual GO) or Practice (Auto Timer) mode with
     Prev/GO/Pause/Restart transport, interactive per-cue checklists, live
     progress countdowns, and automatic telemetry recording with cue markers.
   - Generates a graded Final Show Report (per-cue fader, routing, feedback,
     and level scores blended with Scorecard telemetry) with HTML/CSV/JSON
     exports and persisted runner state (sonicforge_show_state_v1).

What's New in SonicForge Qu Studio v2.2
---------------------------------------
1. Custom Sound, Voice & Instrument Libraries & 24-Ch Live Band Template
   - Upload/drag-and-drop audio samples (WAV/MP3/FLAC/OGG/M4A), record directly
     from a microphone, create custom formant voices, and build multisample
     instruments with MIDI key-range zones and loop points.
   - Load the one-click 24-channel Live Band template, bind factory procedural
     or custom user sources to any strip (CH 01-24) from the Library or I/O
     Patch screen, preview with waveform/10-band profiles, and export/import
     portable library ZIP packs.
   - Binary audio streaming supports HTTP Range (206 Partial Content) requests
     with atomic disk writes outside the app bundle.

2. Show Telemetry Recording, Active 9-Category Scorecard & Share Reports
   - Record full 10 Hz show telemetry alongside control moves, cue markers,
     meter peaks, LUFS, GBF margin, FOH SPL, RT60, and clip/feedback incidents.
   - Live and post-show grading covers 9 weighted categories (Gain Staging,
     Clipping Control, Feedback/GBF, EQ Hygiene, Dynamics, Mix Balance,
     Delay/Timing, Reaction Time, and Ears/Coaching) with actionable tips.
   - Review saved runs on a multi-trace timeline with playhead scrubbing and
     A/B run comparison, export as JSON/CSV/HTML, or generate revocable,
     XSS-safe standalone share reports (/share/<token>) with inline SVG charts.

3. Ear Trainer & Mixing Coach Suite (with Live Venue Ring-Out Hunt)
   - Six structured EQ/harmonic lessons with Auto-Pulse A/B (1.6s), four Boost &
     Sweep Hunter missions, Pitch lessons with the Unison Beatless Tuner Lab,
     and six blind quiz modes (EQ Freq with adaptive Weak Spots, Gain & Mix,
     Dynamics, Space & Stereo, Artifacts, and Pitch ID).
   - Includes [W] Show-Me-Why Guess-vs-Actual comparator, [H] Blind Mode,
     [B] A/B bypass, [S] solo, Novice/Pro/Mastering tiers, real-time 24-channel
     mix bounce critique in Ref & Mix, and Live Venue Ring-Out Hunt synced to
     CH 04 PEQ and Mix 1 GEQ.
   - Progression (XP, levels, streaks, mastery, and spaced repetition) persists
     to disk via /api/coaching/profile and feeds the Scorecard Ears category.

4. Hyper-Realistic Acoustic Engine & 3D Venue Designer
   - Physics-driven Acoustic Lab featuring 6-surface ISO 354 materials, Sabine /
     Eyring / Fitzroy octave-band RT60, temperature/humidity air absorption,
     room eigenmodes, Schroeder frequency, critical distance, and deterministic
     3D image-source stereo impulse responses (IR) with Schroeder EDC.
   - Models 15 stage/studio microphones (frequency-dependent polar patterns,
     proximity effect, FR, self-noise, max SPL) and 10 PA/wedge speakers,
     solving a 24x24 bleed matrix, bus-accurate feedback/GBF matrix, SPL
     heatmap, and one-click auto-notch targeting the offending bus.
   - Switch between FOH, Stage Wedge, and Balcony listener positions across
     the Acoustic Lab, Web Audio engine (ConvolverNode IR), and upgraded 3D
     Venue visualizer.

User Data Storage (--data-dir / $SONICFORGE_DATA_DIR)
-----------------------------------------------------
User libraries, recorded telemetry runs, share tokens, and coaching progress
are stored outside the application bundle in a writable directory:
- Explicit flag:       python3 sonicforge_qu_desktop.py --data-dir /path/to/data
- Environment var:     SONICFORGE_DATA_DIR=/path/to/data
- Platform defaults:
    macOS:   ~/Library/Application Support/SonicForgeQuStudio
    Linux:   ~/.local/share/SonicForgeQuStudio (or $XDG_DATA_HOME/SonicForgeQuStudio)
    Windows: %LOCALAPPDATA%\SonicForgeQuStudio

Key Protocol V1.9+ (ISS.2) Fixes
--------------------------------
- Official channel bytes (Inputs 1..24 = 0x20..0x37; RX accepts 0x20..0x3F),
  separate Send/Assign/Pre-Post VX indices (M1=0x00..LR=0x07..FX1=0x10), and
  exact 13-point fader taper (0.0 dB === 0x62 / 98).
- Exact NRPN IDs for 4-band PEQ (LF/HF types 0x00/0x06), HPF (0x13/0x14), Pan
  (0x00..0x25..0x4A), Gate (0x41..0x46), Comp (0x61..0x68, 2.6:1 === 0x50),
  PAFL (0x51; NRPN 0x5F Remote Shutdown is hard-blocked), dSNAKE (0x57..0x5D),
  Delay (0x6C/0x6D), 28-band GEQ (0x70/0x71), and Scene Recall.
- Per-MIDI-channel NRPN latching parser with Running Status, 1-byte TCP splits,
  DAW strip channel (N+1), serialized 3ms coalescing TX loop with 0xFE Active
  Sense, auto-reconnect, and optional throttled (<=10 Hz) SysEx 0x13 meters.

Included Files
--------------
- SonicForge Qu Studio.app/        Self-contained macOS app (includes sonicforge_store.py & web assets)
- SonicForge Qu Studio.command     macOS Terminal launcher (shows live startup log)
- Launch_SonicForge_Qu_Studio.bat  Windows launcher
- launch_sonicforge.sh             Linux launcher
- sonicforge_qu_desktop.py         Zero-dependency local desktop server launcher
- allen_heath_qu_bridge_v2.py      Standalone CLI bridge script (supports --simulate-desk)
- README.txt                       This guide
