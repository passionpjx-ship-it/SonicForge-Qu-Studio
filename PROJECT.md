# Project: SonicForge Qu Studio v2.2 — Libraries · Telemetry/Scorecard · Coach · Hyper-Realistic Acoustics

Source of truth for all agents. Original request: `/home/antigravity/.agents/teamwork/ORIGINAL_REQUEST.md` (read it first).
Survey evidence: `/home/antigravity/.agents/teamwork/{explorer_survey_codebase,explorer_survey_env,spec_miner_ear_trainer}/handoff.md`.
Project root: `/home/antigravity/SonicForge_Qu_Studio/` (NEVER edit via `/home/antigravity/*` symlinks into `upload/`). No git repo → back up files before big edits (`cp` into your own state-folder-excluded temp, never into the project).
Servers run on a REMOTE VM: never tell the user to open localhost. Release archives → `/home/antigravity/dist/`.

## Hard Invariants (violations = gate failure)
1. Backend: Python 3.8+ **stdlib only** (no `is_relative_to`, `removeprefix`, `to_thread`, `match`). Qu wire encodings unchanged: `python3 tests/verify_qu24_sync.py` must stay 8/8 with 0 emulator violations.
2. Frontend is a flat concatenation (no `import`/`export`) built by `python3 tools/split_and_build_web.py build` (concat + `node --input-type=module --check`). Keep `var import_client = require_client();` at top of `src_web/01_quProtocol.js`. `18_App_main.js` is ALWAYS last (it calls `createRoot`). Any new chunk goes before it.
3. Icons: only bundled Lucide (ArrowDownToLine, ArrowRight, ArrowUpFromLine, Box, Cable, CircleCheck, Circle, Cpu, Download, Radar, Radio, RefreshCw, RotateCcw, Send, SlidersVertical, TableProperties, Upload, Volume2, VolumeX, Wifi) or inline SVG. Three.js: only verified top-level globals (see survey §1.4); use numeric enum literals for non-exported enums.
4. Snapshot field names stay backward compatible; additions are additive and **frontend-only extras must not enter `buildFullSnapshotFrames`/`encodeQuControl`** (no Qu MIDI pollution).
5. Qu-24 allows one TCP MIDI client. Daemons: emulator 127.0.0.1:51325 (MIDI ch 4) + server 127.0.0.1:3000 may be running — tests MUST use ephemeral ports (`port=0`/`pick_free_port()`), never 3000/51325. Final milestone restarts the :3000 daemon on the new build.
6. User data (library, telemetry, coaching) lives OUTSIDE the `.app` bundle in a writable data dir (default `$SONICFORGE_DATA_DIR` or `--data-dir`, else XDG `~/.local/share/SonicForgeQuStudio` / `~/Library/Application Support/SonicForgeQuStudio` / `%LOCALAPPDATA%\SonicForgeQuStudio`). Tests always pass an isolated temp `--data-dir`.
7. Integrity: no hardcoded test results, facade DSP, fabricated logs. DSP must be genuinely computed; auditors verify.
8. Do not leave source/tests/data in `.agents/teamwork/` (metadata only).

## Architecture
```
Browser (React 19 flat bundle)                      Python server (stdlib asyncio)
 18_App_main  ── SF.registry tabs ──► module panels  sonicforge_qu_desktop.py  (HTTP+WS, Qu bridge, static)
 SF.bus (events)  ◄── taps (control, meters, rx)       └ sonicforge_store.py   (NEW: data dir, library/telemetry/
 SF.acoustics (pure math)  ─► IR + filters ─► SF.engine   coaching stores, REST handlers, share reports, zip export)
 SF.sources (procedural + library buffers) ─► engine   REST: /api/data, /api/library, /api/telemetry, /api/coaching, /share/<token>
 SF.telemetry/SF.score (recorder, grader)  ─► REST     WS /ws/qu unchanged (additive msgs only)
 SF.coach (curriculum + coach audio)       ─► SF.score
```
Data flow for realism: strip source → (mic model: polar/proximity/FR/self-noise at stage position) → console DSP (HPF/PEQ/gate/comp/delay/sends/buses/GEQ) → speaker model (FR, directivity, SPL, crossover) → room (image-source early reflections + octave-band diffuse tail, air absorption, modes) → listener (FOH/wedge/balcony position). Speaker→mic path closes the Larsen loop (feedback matrix) and feeds `gbfDb`/`ringAlert`; source→mic across strips gives bleed (comb/phase).

### New/changed frontend chunk order (`CHUNKS` in tools/split_and_build_web.py; missing optional chunks are skipped, so milestones land independently)
```
00_vendor_react_lucide, 01_quProtocol, 02_mixerState, 03_txCoalescer,
19_sfRegistry,                                        (M1)  SF namespace, tab registry, bus, api helper, test hooks
04_acoustics,                                         (M2)  legacy API kept + delegates to V2 (fixes LR-vs-M1 GEQ bug)
20_acousticsMaterials, 21_acousticsRoom, 22_acousticsTransducers, 23_acousticsField,   (M2)
24_dspPrimitives, 25_sourceSynth,                     (M3)  RBJ biquads, meters, noise, procedural voices/instruments/stems
05_webAudioEngine,                                    (M3)  engine v2 (back-compat class WebAudioMixerEngine)
06_vendor_jsx_runtime, 07_MixerLinkVerify, 08_IoPatchEditor, 09_SuperStrip, 10_FaderDeck, 11_CommandInspector,
12_DualDeskSimulator, 13_vendor_three, 14_Venue3D (M7 upgrade), 15_ProtocolDiagnostics, 16_QuNetModal, 17_downloadArtifact,
28_libraryStore, 29_LibraryPanel,                     (M4)
30_telemetryRecorder, 31_scorecard, 32_ScorecardPanel,(M5)
33_coachCurriculum, 34_coachAudio, 35_CoachPanel,     (M6)
36_AcousticDesigner,                                  (M7)
18_App_main                                           (LAST; only M1 refactors it into registry-driven tabs; later milestones touch it only for tiny hook lines listed in their scope)
```
Extra CSS (new classes not in the precompiled Tailwind): `web/assets/sf_extra.css` linked from `web/index.html` (created in M1; owned by M1, append-only sections per milestone `/* === M<n> === */`).

## Interface Contracts

### C1. `SF` frontend namespace (19_sfRegistry.js, M1)
```js
var SF = globalThis.SF = globalThis.SF || {};   // public test surface too (Playwright reads window.SF)
SF.version = "2.2.0";
SF.registerTab({id, label, order, Component, testId})  // Component props: ({ctx}); tabs appear in header nav (existing 5 tabs keep ids link/iopatch/console/dualdesk/venue)
SF.getTabs() -> sorted array
SF.bus = { on(evt, fn)->unsubscribe, off, emit(evt, payload) }
  // events (payload): 'snapshot'{snapshot,t} 'control'{event,source:'ui'|'desk'|'coach',t} 'meters'{strips[24],gr[24],masterL,masterR,t}
  //  'acoustics'{metrics,t} 'audio_state'{enabled,listener,t} 'library_changed'{} 'telemetry_state'{recording,runId,t}
  //  'score_update'{score} 'coach_result'{mode,correct,detail} 'marker'{label,t}
SF.api = { json(method,path,body)->Promise, blob(method,path,body,headers)->Promise<Response>, base:"" }
SF.ctx (React context value passed as `ctx` prop): { snapshot, applyControl(event, source), engine, metrics, listener, connection, room, setRoom, log }
SF.modules = {}   // each milestone attaches: SF.acoustics, SF.sources, SF.engine, SF.library, SF.telemetry, SF.score, SF.coach, SF.dsp
```
All module pure-logic objects are attached to `SF` (e.g. `SF.acoustics`) so Node `vm` tests and Playwright can call them.

### C2. Acoustics API (M2) — `SF.acoustics`
```js
MATERIALS: {id:{name, alpha:{63,125,250,500,1000,2000,4000,8000}, scatter}}      // >= 20 materials (concrete, painted brick, plaster, glass, wood floor, carpet, curtain, acoustic panel, audience seated, audience standing, stage wood, drywall, ...)
ROOM_PRESETS: {club, ballroom, theater, church, arena, studio, outdoor...}          // keep legacy ids club/ballroom/theater
computeRoom(room) -> {volume, surfaceArea, rt60:{63..8000 (Sabine+Eyring, audience-aware)}, rt60Mid, schroederHz, criticalDistance(source), airAbsDbPerM:{bands}, modes:[{hz,type,order}]}
  room = {preset?, l,w,h (m), surfaces:{floor,ceiling,front,back,left,right: materialId}, audiencePct, tempC, humidityPct}
generateIR({room, source:{x,y,z,speakerId?,aim?}, listener:{x,y,z,yaw}, sampleRate, maxOrder, durationSec, seed}) -> {left:Float32Array, right:Float32Array, meta:{rt60, directMs, edtMs, c80, d50}}  // image-source early (order>=3) + octave-band-shaped diffuse tail, deterministic by seed
MICS: {id:{name, type:'dynamic'|'condenser'|'ribbon'|'boundary', pattern:'omni'|'cardioid'|'supercardioid'|'hypercardioid'|'figure8', fr:[{hz,db}], proximity:{refDistM,maxDb,cornerHz}, sensitivityMvPa, selfNoiseDbA, maxSplDb}}   // >= 10 (SM58, SM57, Beta52, e604, C414, KM184, U87, MD421, R121 ribbon, PZM boundary, ...)
micResponseDb(micId, {angleDeg, distanceM, freqsHz}) -> Float32Array dB       // polar (frequency-dependent off-axis rolloff) + proximity effect + FR
SPEAKERS: {id:{name, kind:'line'|'point'|'wedge'|'sub'|'column'|'fill', fr:[{hz,db}], sensitivityDb1W1m, maxSplDb, powerW, directivity:{hz:[...], horizDeg:[...], vertDeg:[...]}, crossoverHz}}  // >= 8
speakerAxisResponse / speakerOffAxisDb(speakerId, {azimuthDeg, elevationDeg, freqsHz}) -> Float32Array dB
splAtListener({speaker,listener,room,freqsHz,powerW}) -> per-band dB SPL (inverse-square + air absorption + room reverberant field)
computeAcousticsV2(params) -> superset of legacy output {rt60,fohSpl,wedgeSpl,idealDelayMs,delayErrMs,loopGain,gbfDb,ringAlert} plus
   {rt60Bands, schroederHz, bleedMatrix[24][24](dB), feedbackMatrix(per mic×speaker, per band), worstFeedbackHz, perMic:[...], perListener:{foh,wedge,balcony}, stiAlcons? , warnings:[]}
computeAcoustics(params)  // LEGACY signature/outputs preserved bit-compatible for old callers; geq cuts now read from the bus actually feeding the monitor (M1) — bug fix
biquadResponseDb, computeStripEqAtHz, computeCompressorOutputDb  // legacy exports kept, internals upgraded to exact RBJ math
```
Mic/speaker/stage placement state (additive, frontend-only, persisted localStorage `sonicforge_acoustic_scene_v1`): `scene = {room, mics:[{id, micId, stripId, pos:{x,y,z}, aim:{az,el}}], speakers:[{id, speakerId, pos, aim, bus:'LR'|'M1'|…, powerW}], listeners:{foh,wedge,balcony,custom}}`. `strips[i].stageX/stageZ` remain the source positions.

### C3. DSP / sources / engine (M3) — `SF.dsp`, `SF.sources`, `SF.engine`
```js
SF.dsp = { biquadCoeffs(type,f,q,gainDb,sr), biquadMagDb(...), ... , rmsDb, peakDb, crestDb, stereoWidth, phaseCorr, goertzelDb, hannFft(frame)->mags, lufsK(left,right,sr) (BS.1770 K-weight + gating), truePeak, pinkNoise(seed), whiteNoise, gate/comp reference (offline) }
SF.sources = {
  FACTORY: [{id, kind:'procedural', name, category, engine, params}],   // >= 24: kick, snare, hats, toms, bass (pluck/synth), keys, pad (detuned), organ, strings, lead vox formant vowels (A/E/I/O/U), choir, guitar pluck, pink/white noise, sine/sweep, ear-trainer 4-stem loop (kick/snare/bass/keys)...
  render(spec, {durationSec, sampleRate, seed, note?, velocity?}) -> Promise<AudioBuffer|{left,right}>   // procedural → buffer (deterministic)
  resolve(libraryItem) -> Promise<SourceSpec>                                // fetches blob (M4) and decodes
}
SourceSpec = {kind:'osc'|'procedural'|'buffer', ...}   // buffer: {buffer:AudioBuffer, loop:{enabled,start,end}, gainDb, rate}
WebAudioMixerEngine (05_): all legacy methods/behaviour preserved; ADDITIVE:
  assignSource(stripId, SourceSpec|null), setScene(scene /*C2*/), setListener('foh'|'wedge'|'balcony'|{x,y,z}), setRoomSimEnabled(bool),
  getMeters() -> {strips:[{rmsDb,peakDb}], master:{l,r,lufs}}, getAnalyser(point:'master'|'room'|stripId) -> AnalyserNode,
  renderOffline({durationSec, sampleRate, scene, snapshot, sources}) -> Promise<{left:Float32Array,right:Float32Array,sampleRate}>   // deterministic, used by tests & share reports
  honors lrAssign, compThresh clamp to WebAudio range, full bus/send routing (M1-M10, FX, GRP, MTX), 28-band GEQ on buses, gate, channel delay, ConvolverNode room IR from C2.generateIR, mic+speaker colour filters, dispose() on unmount.
```

### C4. Backend REST (M1) — all JSON `{ok:true,...}` / `{ok:false,error:"..."}`; correct status codes (400/404/405/409/413/415/416/500); CORS not enabled; body limit 256 MiB for blobs, 64 MiB JSON
```
GET  /api/data/info                      -> {ok, dataDir, version, limits:{blobBytes,jsonBytes}, counts:{library,telemetry,coaching}}
GET  /api/library                        -> {ok, items:[LibraryMeta]}                         ?kind=&category=&q=
POST /api/library                        body JSON LibraryMeta(procedural/instrument definition) OR raw audio with headers X-SF-Name, X-SF-Kind, X-SF-Category, Content-Type -> {ok,item}
GET  /api/library/<id>                   -> {ok,item}
GET  /api/library/<id>/blob              -> raw bytes, Content-Type, Accept-Ranges, 206 Range support, ETag
PATCH /api/library/<id>  (JSON)          -> {ok,item}        DELETE /api/library/<id> -> {ok}
POST /api/library/<id>/zone (raw audio + X-SF-Root-Note, X-SF-Note-Lo/Hi) -> multisample instrument zone
GET  /api/library/export                 -> application/zip (manifest.json + blobs)       POST /api/library/import (zip body) -> {ok, imported:n}
LibraryMeta = {id, kind:'sample'|'voice'|'instrument'|'procedural', name, category:'vox'|'drums'|'bass'|'inst'|'fx'|'noise'|'other', tags:[], mime, bytes, sha256, durationSec?, sampleRate?, channels?, loop:{enabled,start,end}?, rootNote?, gainDb, procedural?:{engine,params}, zones?:[{id,noteLo,noteHi,rootNote,bytes,mime}], createdAt, updatedAt}
POST /api/telemetry (JSON run, schema C5) -> {ok,id,summary}   GET /api/telemetry -> {ok,runs:[summary]}   GET /api/telemetry/<id> -> {ok,run}
DELETE /api/telemetry/<id>   GET /api/telemetry/<id>/export?format=json|csv|html   POST /api/telemetry/import (JSON body)
POST /api/telemetry/<id>/share -> {ok,token,url:"/share/<token>"}   DELETE /api/telemetry/<id>/share   GET /share/<token> -> standalone XSS-safe HTML report (inline CSS/JS/SVG, no network)
GET /api/coaching/profile  PUT /api/coaching/profile  (xp, level, streak, mastery:{skill:pct}, missCounts:{band:n}, settings)   GET/POST /api/coaching/sessions
```
HTTP primitives to fix in M1: query parsing, percent-decoding, request-body reading with Content-Length/limits, status reason table, HEAD, Range 206, `os.path.commonpath` traversal guard, WS frame size cap + continuation frames, logging of handler exceptions (no more silent swallow), safe atomic writes (tmp+rename), id sanitisation `[A-Za-z0-9_-]{1,64}`. Server flags: `--data-dir`. Server must keep working when `sonicforge_store.py` sits beside it (add its dir to `sys.path`); add `sonicforge_store.py` to packaging (automatic inside `Contents/Resources/`).

### C5. Telemetry run schema `sonicforge.telemetry/1` (M5 produces; M1 stores opaquely but validates envelope; share report renders)
```json
{"schema":"sonicforge.telemetry/1","id","name","startedAt","endedAt","durationMs","app":{"version"},"mixer":{"model","mode"},
 "scene":{"room","mics","speakers","listeners"},"snapshotStart":{...},"snapshotEnd":{...},
 "events":[{"t":ms,"kind":"control|rx|marker|incident|drill|scene|audio","data":{}}],
 "samples":{"hz":10,"cols":["t","masterL","masterR","lufs","gbfDb","fohSpl","rt60","clipCount"],"rows":[[...]],"strips":{"rms":[[...24]],"gr":[[...24]]}},
 "score":{"overall":0-100,"grade":"A..F","categories":{"gainStaging":{"score","weight","findings":[]},"clipping","feedback","eqHygiene","dynamics","balance","timing","reactions","ears"},"incidents":[{"t","kind","severity","detail"}],"tips":[]},
 "summary":{"peakDb","avgLufs","clipEvents","feedbackEvents","controlMoves"}}
```
Grader (`SF.score.gradeRun(run, config) -> score`) is deterministic, pure, and also runs LIVE (`SF.score.createLiveGrader()` fed by SF.bus) so the scorecard updates actively during a run; thresholds ported from ear trainer rubrics where applicable (≥1.6 dB band deviation, crest −2.2/+2.5, corr <0.25, sweep ≤0.25 oct surgical).

### C6. Coach (M6) — `SF.coach`
Ports (adapted to Web Audio + canvas) from the ear trainer: Coach (6 structured EQ/harmonic lessons w/ gain modes ±12/6/3/−6/solo & Auto-Pulse A/B 1.6s; 4 Boost&Sweep missions w/ warm/cold hint, lock-in grading, safety soft-clip; Pitch lessons + Unison Beatless Tuner Lab), blind quizzes (EQ Freq 10 ISO bands + 6 focus pools incl. adaptive Weak Spots ★; Gain&Mix delta+stem; Dynamics 5 profiles; Space&Stereo 12 options; Artifacts 6 defects; Pitch/Note), Ref & Mix analyzer (10-band tonal curve, genre target curves, critique notes, loudness-matched A/B), global features ([W] Show-Me-Why comparator, [H] blind mode, [B] A/B bypass, [S] solo, [Enter], Space; Novice/Pro/Master tiers; live RTA/GR/phase/dBFS meters), with the documented quirk fixes (duplicate lock scoring guard, sweep boost scaling, real Warm Pad, circular pitch distance, HPF handling) plus NEW: XP/levels/streaks/mastery/spaced repetition persisted via `/api/coaching/*` (localStorage fallback), "Live Ring-Out Hunt" (find the real feedback frequency in the virtual venue and notch it on M1 PEQ/GEQ), results emitted as `coach_result` on SF.bus → scorecard `ears` category.
Exports: `SF.coach = {CURRICULUM:{...constants from ear trainer verbatim: COACH_STRUCTURED_LESSONS, SWEEP_MISSIONS, COACH_PITCH_LESSONS, ISO_BANDS, DIFFICULTY_CONFIG, DYNAMICS_PROFILES, SPATIAL_OPTIONS, ARTIFACT_OPTIONS...}, gradeSweep(userHz,trueHz), gradeUnison(userHz,trueHz), nextQuizItem(mode,state,rng), applyDifficulty..., renderDrill(spec)->buffer (offline, deterministic)}`.

### C7. UI / test-id contract (all panels; E2E depends on these)
Tabs (ids): `link, iopatch, console, dualdesk, venue` (existing) + `library` (M4), `scorecard` (M5; REC controls + live score + Review), `coach` (M6), `acoustics` (M7 designer, may be sub-section of venue but tab id reserved). Every tab button: `data-testid="tab-<id>"`; every panel root: `data-testid="panel-<id>"`. Header live indicators: `data-testid="rec-indicator"`, `"live-score"`.
Per-milestone testids are documented by each milestone in `docs/UI_TESTIDS.md` (created by M1 skeleton; appended by each milestone; E2E track reads it). Examples required: `library-upload-input`, `library-item-<id>`, `strip-source-select-<n>`, `rec-start`, `rec-stop`, `run-list`, `run-download-json`, `run-share`, `score-overall`, `score-cat-<name>`, `coach-mode-<id>`, `coach-answer-<n>`, `coach-xp`, `acoustics-room-preset`, `acoustics-mic-select-<n>`, `acoustics-speaker-select-<n>`, `acoustics-listener-<foh|wedge|balcony>`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Registry/bus/test surface | `SF` namespace, tab registry, event bus, api helper, extra CSS, App_main refactor to registry tabs, build script CHUNKS update | M1 | survey |
| 2 | HTTP server upgrades | query/body/Range/status table/traversal fix/WS caps/exception logging | M1 | survey (bugs §1.6) |
| 3 | Persistent data store | writable data dir, atomic writes, id sanitisation, `--data-dir` | M1 | survey |
| 4 | Library REST | CRUD, blob+Range, zones, export/import zip | M1 | goal 1 |
| 5 | Telemetry REST + share | store/list/export json/csv/html, share tokens, `/share/<token>` standalone report | M1 | goal 2 |
| 6 | Coaching REST | profile + sessions | M1 | goal 3 |
| 7 | Material & surface database | frequency-dependent absorption, scatter, audience | M2 | goal 4 |
| 8 | Room acoustics model | Sabine/Eyring octave RT60, Schroeder, modes, critical distance, air absorption (temp/humidity), crowd | M2 | goal 4 |
| 9 | IR generator | image-source early reflections + diffuse tail, stereo listener, deterministic | M2 | goal 4 |
| 10 | Microphone models | ≥10 mics, polar patterns (freq-dependent), proximity effect, FR, self-noise, max SPL | M2 | goal 4 |
| 11 | Speaker/PA models | ≥8 speakers, FR, directivity, sensitivity, max SPL, crossover, distance/air loss | M2 | goal 4 |
| 12 | Field solver | source→mic bleed matrix, speaker→mic feedback matrix, per-band GBF, listener SPL map; legacy `computeAcoustics` compat + LR-vs-M1 GEQ bug fix | M2 | goal 4 + bug |
| 13 | DSP primitives | exact RBJ biquads (incl shelves/LP), meters (RMS/peak/crest/width/corr), K-weighted LUFS, true peak, FFT/Goertzel, noise gens | M3 | goal 3/4 |
| 14 | Procedural source synth | factory voices/instruments/drum kit/4-stem loop/pad/vowel formant vox (≥24) | M3 | goal 1/3 |
| 15 | Engine v2 | buffer sources, full routing, gate/comp/delay/GEQ, room convolver, mic+speaker colouring, listener positions, analysers, offline render, lrAssign + comp clamp fixes, dispose | M3 | goal 4 + bugs |
| 16 | Library UI & user libraries | upload/drag-drop audio (decodeAudioData), record-from-mic sample, instrument builder (multisample zones, loop points, root note), voices, tags/search, preview, assign to strips (24), persist backend + IndexedDB fallback, export/import | M4 | goal 1 |
| 17 | Strip source binding UI | `strip-source-select-<n>` in IoPatch/SuperStrip; mixing library sources through the engine | M4 | goal 1 |
| 18 | Telemetry recorder | 10 Hz sampler + event log tapping bus; markers; start/stop; local save; backup to server; download JSON/CSV/HTML; share link | M5 | goal 2 |
| 19 | Active scorecard | live grader (9 categories, weights, incidents, tips), post-show report, letter grade | M5 | goal 2 |
| 20 | Run review | run list, timeline scrubber, replay parameter/metric history, compare runs, import | M5 | goal 2 |
| 21 | Coach lessons & Sweep | ported lessons/missions/pitch/unison + quirk fixes | M6 | goal 3 |
| 22 | Blind quizzes & Show-Me-Why | 6 quiz modes, weak spots, [W]/[H]/[B]/[S], tiers | M6 | goal 3 |
| 23 | Ref & Mix analyzer | multi-reference, genre curves, critique, level-matched A/B | M6 | goal 3 |
| 24 | Progression | XP/levels/streaks/mastery/spaced repetition, persistence, scorecard `ears` feed | M6 | goal 3 |
| 25 | Live Ring-Out Hunt | coach drill against simulated feedback in the venue engine, uses M1 PEQ/GEQ | M6 | goal 3/4 |
| 26 | Acoustic Designer UI | room/materials editor, mic & speaker placement, listener select, RT60/IR/polar/FR plots, SPL map | M7 | goal 4 |
| 27 | Venue3D upgrade | walls by material, audience, 24 sources, mics, speakers+dispersion cones, listener, reflection rays, SPL heatmap, dispose fixes | M7 | goal 4 + bugs |
| 28 | Qu regression & packaging | verify_qu24_sync 8/8, dist archives rebuilt, daemon restarted, README updated | M8 | invariants |
| 29 | E2E suite Tiers 1-4 + Tier 5 hardening | opaque-box via Playwright+REST+OfflineAudioContext | E2E track / M8 | dual track |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Platform | `sonicforge_store.py`, HTTP upgrades, REST C4, `19_sfRegistry.js`, App_main registry refactor, CHUNKS list, sf_extra.css, `docs/UI_TESTIDS.md`, node vm test harness `tests/js/harness.js` | none | PLANNED |
| M2 | Acoustic model | chunks 04,20–23 + `tests/js/test_acoustics.js` | none (C2) | PLANNED |
| M3 | DSP + sources + engine v2 | chunks 24,25,05 + tests | M2 (IR), M1 (registry) | PLANNED |
| M4 | Custom libraries | chunks 28,29 + strip binding hooks in 08/09 | M1, M3 | PLANNED |
| M5 | Telemetry & scorecard | chunks 30–32 + header indicators | M1, M2 (M3 meters optional) | PLANNED |
| M6 | Coach / ear trainer | chunks 33–35 | M1, M3 | PLANNED |
| M7 | Acoustic designer & Venue3D | chunks 14, 36 | M2, M3 | PLANNED |
| M8 | Final: E2E pass + hardening + release | Phase 1 Tiers 1-4 sequential; Phase 2 Tier 5; Qu regression; dist; daemon | all + E2E track | PLANNED |
Parallel waves: W1 = M1 ‖ M2 ‖ E2E track; W2 = M3 ‖ M5; W3 = M4 ‖ M6 ‖ M7; W4 = M8.

## Code Layout (write ownership — concurrent workers MUST NOT write the same file)
| Path (under project root) | Owner |
|---|---|
| `SonicForge Qu Studio.app/Contents/Resources/sonicforge_qu_desktop.py`, `.../sonicforge_store.py`, `tests/py/test_store_*.py`, `tests/py/test_http_*.py` | M1 |
| `src_web/19_sfRegistry.js`, `src_web/18_App_main.js` (refactor), `web/assets/sf_extra.css`, `web/index.html`, `tools/split_and_build_web.py`, `tests/js/harness.js`, `docs/UI_TESTIDS.md` (skeleton) | M1 |
| `src_web/04_acoustics.js`, `src_web/20_…23_*.js`, `tests/js/test_acoustics*.js` | M2 |
| `src_web/24_dspPrimitives.js`, `src_web/25_sourceSynth.js`, `src_web/05_webAudioEngine.js`, `tests/js/test_dsp*.js`, `tests/js/test_engine*.js`, `tests/e2e_support/engine_probe.html` (if needed) | M3 |
| `src_web/28_libraryStore.js`, `29_LibraryPanel.js`, small hook edits in `08_IoPatchEditor.js`, `09_SuperStrip.js`, tests `tests/js/test_library*.js` | M4 |
| `src_web/30_telemetryRecorder.js`, `31_scorecard.js`, `32_ScorecardPanel.js`, tests `tests/js/test_score*.js` | M5 |
| `src_web/33_coachCurriculum.js`, `34_coachAudio.js`, `35_CoachPanel.js`, tests `tests/js/test_coach*.js` | M6 |
| `src_web/14_Venue3D.js`, `src_web/36_AcousticDesigner.js` | M7 |
| `tests/e2e/**`, `TEST_INFRA.md`, `TEST_READY.md` | E2E track |
| `README.txt`, `dist/*`, `tools/package_release.py` | M8 |
Shared appenders (small, append-only, serialised by dependency order): `docs/UI_TESTIDS.md`, `web/assets/sf_extra.css` sections. If a milestone needs a change in a file it does not own, it records the request in its handoff and the owning sub-orchestrator (or the next integrator) applies it — except the explicitly listed small hook edits.

## Build / Test commands
- Build web: `python3 tools/split_and_build_web.py build`
- Qu regression: `python3 tests/verify_qu24_sync.py` (8/8)
- Python tests: `python3 -m unittest discover -s tests/py -v`
- JS pure tests: `node --test tests/js/` (zero-dep `node:test`, load chunks via `tests/js/harness.js` using `node:vm`)
- Browser E2E: `python3 tests/e2e/run_all.py` (Playwright Python + Chromium; spawns server on ephemeral port with temp `--data-dir`; audio verified through `OfflineAudioContext`; set `TMPDIR` to a scratch dir and clean it)
- Environment: Python 3.12, Node v22, Playwright 1.65.2, no pytest/ffmpeg/sox/numpy. Synthesize test audio with `wave`/`struct`/`math` or OfflineAudioContext.
