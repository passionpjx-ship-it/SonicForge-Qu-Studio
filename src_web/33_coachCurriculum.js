// src_web/33_coachCurriculum.js — SonicForge Qu Studio v2.2 Coach & Ear Trainer Curriculum,
// Grading Rubrics, Adaptive Quiz Engine, RefMatch Critique & SM-2 Progression Persistence.
// Flat JS chunk (no import/export). Fixes documented ear-trainer quirks #2, #3, #4, #14, #15, #17.
var SF = globalThis.SF = globalThis.SF || {};
SF.coach = SF.coach || {};
SF.modules = SF.modules || {};

(function initCoachCurriculum(C) {
	"use strict";

	var SAMPLE_RATE = 44100;
	var PROFILE_STORAGE_KEY = "sonicforge_coaching_profile_v1";
	var SESSIONS_STORAGE_KEY = "sonicforge_coaching_sessions_v1";
	var MAX_LOCAL_SESSIONS = 100;

	// Verbatim from spec_miner_ear_trainer/handoff.md §3.3 & sonicforge_python_ear_trainer_(23).py L31–370
	var ISO_BANDS = [
		{ freq: 31, label: "31 Hz", zone: "Sub", vowel: "Deep chest rumble / floor vibration" },
		{ freq: 63, label: "63 Hz", zone: "Bass", vowel: "Tight kick thump & bass weight" },
		{ freq: 125, label: "125 Hz", zone: "Low-Mid", vowel: "Boomy floor-tom / lower warmth" },
		{ freq: 250, label: "250 Hz", zone: "Warm/Mud", vowel: "Thick 'oooh' warmth / mud buildup" },
		{ freq: 500, label: "500 Hz", zone: "Boxy Mid", vowel: "Hollow 'oh' / cardboard boxiness" },
		{ freq: 1000, label: "1 kHz", zone: "Nasal Mid", vowel: "Nasal 'aaah' / horn-like center" },
		{ freq: 2000, label: "2 kHz", zone: "Upper-Mid", vowel: "Pointed 'eee' / pick & snare crack" },
		{ freq: 4000, label: "4 kHz", zone: "Presence", vowel: "Piercing ear-canal bite & vocal edge" },
		{ freq: 8000, label: "8 kHz", zone: "Sibilance", vowel: "Sharp 'ssss' sibilance & cymbal fizz" },
		{ freq: 16000, label: "16 kHz", zone: "Air", vowel: "Weightless silky shimmer & air" }
	];

	var BAND_MIX_ADVICE = {
		31: ["31 Hz (Sub-Bass)", "High-pass unneeded sub rumble to reclaim headroom.", "Add subtle sub weight to 808s or synth bass."],
		63: ["63 Hz (Punch Bass)", "Trim 2-3 dB if kick and bass overwhelm the mix.", "Boost gently on kick or bass for chest punch."],
		125: ["125 Hz (Low Warmth)", "Cut boominess on acoustic guitars, vocals, or snares.", "Add lower body to thin snares or vocals."],
		250: ["250 Hz (Warmth / Mud)", "Notch out 'oooh' mud across pads, guitars, and reverbs.", "Restore fullness to sterile or thin instruments."],
		500: ["500 Hz (Boxy Mid)", "Carve out hollow cardboard resonance on drums and room mics.", "Add woody midrange density to pianos or guitars."],
		1000: ["1 kHz (Center Mid)", "Tame nasal 'aaah' honk on guitars, horns, or vocals.", "Push lead elements forward on small speakers."],
		2000: ["2 kHz (Attack / Crack)", "Soften aggressive pick bite or harsh vocal glare.", "Bring out snare crack, consonant clarity, and slap."],
		4000: ["4 kHz (Ear Sensitivity)", "Dip harsh, fatiguing vocal/cymbal bite carefully.", "Add vocal intelligibility and lead presence."],
		8000: ["8 kHz (Brilliance / Sibilance)", "De-ess sharp 'S' vocal peaks or metallic hat fizz.", "Add crispness to percussion and acoustic strings."],
		16000: ["16 kHz (Top Air)", "Tame brittle digital top-end buildup.", "Open up mixes with a smooth high-shelf air boost."]
	};

	var RANGE_FOCUS_PRESETS = [
		["full", "Full (31-16k)", [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]],
		["lows", "Lows (31-125)", [31, 63, 125]],
		["mud", "Warm/Mud (125-500)", [125, 250, 500]],
		["mids", "Mids (500-4k)", [500, 1000, 2000, 4000]],
		["highs", "Highs/Air (4k-16k)", [4000, 8000, 16000]],
		["weak", "Weak Spots ★", []]
	];

	var DIFFICULTY_CONFIG = {
		novice: {
			label: "Novice (+9dB / Wide)",
			eq_gain: 9.0,
			eq_q: 1.41,
			allow_cut: false,
			level_opts: [-6.0, -3.0, 3.0, 6.0],
			stem_db: 5.0,
			artifact_snr_db: -16.0,
			sweep_gain: 10.0,
			sweep_q: 3.5,
			unison_semis: [0, -5, -3, -2, 2, 4, 5],
			unison_fine_max: 0.0,
			note_naturals_only: true,
			note_octaves: [4]
		},
		pro: {
			label: "Pro (±6dB / 0.5-Oct)",
			eq_gain: 6.0,
			eq_q: 2.87,
			allow_cut: true,
			level_opts: [-4.0, -2.0, -1.0, 1.0, 2.0, 4.0],
			stem_db: 3.5,
			artifact_snr_db: -24.0,
			sweep_gain: 8.0,
			sweep_q: 4.4,
			unison_semis: [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5],
			unison_fine_max: 0.25,
			note_naturals_only: false,
			note_octaves: [4]
		},
		master: {
			label: "Mastering (±3dB / 1/3-Oct)",
			eq_gain: 3.0,
			eq_q: 4.32,
			allow_cut: true,
			level_opts: [-3.0, -1.5, -0.5, 0.5, 1.5, 3.0],
			stem_db: 2.0,
			artifact_snr_db: -32.0,
			sweep_gain: 6.0,
			sweep_q: 5.4,
			unison_semis: [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5],
			unison_fine_max: 0.25,
			note_naturals_only: false,
			note_octaves: [3, 4, 5]
		}
	};

	var STEM_DEFS = [
		["kick", "Kick Drum"],
		["snare", "Snare Drum"],
		["bass", "Bass Guitar"],
		["keys", "Keys & Hats"]
	];

	// Quirk #4 fixed: tags match exact DSP attack/release/ratio numbers.
	var DYNAMICS_PROFILES = [
		{
			id: "slow_punch",
			label: "Slow Attack Punch",
			tag: "35ms Atk / 4.5:1",
			attack_ms: 35.0,
			release_ms: 140.0,
			thresh_db: -17.0,
			ratio: 4.5,
			desc: "Slow 35ms attack lets drum transients crack cleanly before clamping sustain."
		},
		{
			id: "fast_clamp",
			label: "Fast Attack Clamp",
			tag: "0.4ms Atk / 7:1",
			attack_ms: 0.4,
			release_ms: 160.0,
			thresh_db: -19.0,
			ratio: 7.0,
			desc: "Ultra-fast 0.4ms attack shaves off initial drum snap and pushes hits back."
		},
		{
			id: "fast_pump",
			label: "Fast Release Pumping",
			tag: "22ms Rel / 6.5:1",
			attack_ms: 2.0,
			release_ms: 22.0,
			thresh_db: -22.0,
			ratio: 6.5,
			desc: "Rapid 22ms release rebounds between hits, making sustain breathe and pump."
		},
		{
			id: "bus_glue",
			label: "Smooth Bus Glue",
			tag: "15ms Atk / 2.5:1",
			attack_ms: 15.0,
			release_ms: 200.0,
			thresh_db: -14.5,
			ratio: 2.5,
			desc: "Gentle ratio and medium ballistics gel elements smoothly without choking punch."
		},
		{
			id: "over_squash",
			label: "Over-Compressed Squash",
			tag: "0.15ms Atk / 16:1",
			attack_ms: 0.15,
			release_ms: 95.0,
			thresh_db: -26.0,
			ratio: 16.0,
			desc: "Brickwall ratio deep into threshold flattens micro-dynamics and chokes life."
		}
	];

	var SPATIAL_OPTIONS = [
		{ id: "pan_l100", cat: "pan", label: "Hard Left (L100)", sub: "Panning", pan: -1.0, desc: "100% left speaker energy; right channel silent." },
		{ id: "pan_l55", cat: "pan", label: "Mid-Left (L55)", sub: "Panning", pan: -0.55, desc: "Anchored halfway between phantom center and left monitor." },
		{ id: "pan_r55", cat: "pan", label: "Mid-Right (R55)", sub: "Panning", pan: 0.55, desc: "Anchored halfway between phantom center and right monitor." },
		{ id: "pan_r100", cat: "pan", label: "Hard Right (R100)", sub: "Panning", pan: 1.0, desc: "100% right speaker energy; left channel silent." },
		{ id: "rev_room", cat: "space", label: "Tight Studio Room", sub: "18-30ms Early Ref", desc: "Short early reflections add physical depth without a long wash." },
		{ id: "rev_slap", cat: "space", label: "Slapback Delay", sub: "125ms Tape Echo", desc: "Distinct single 125ms echo repeat behind dry transients." },
		{ id: "rev_plate", cat: "space", label: "Bright Vocal Plate", sub: "0.8s Dense Decay", desc: "Immediate bright metallic diffusion with medium 0.8s decay." },
		{ id: "rev_hall", cat: "space", label: "Large Concert Hall", sub: "2.2s Wide Wash", desc: "Long, spacious stereo tail pushing the mix deep backward." },
		{ id: "ph_mono", cat: "phase", label: "Collapsed Mono (0%)", sub: "Zero Side Energy", desc: "Side channel muted; all width collapses strictly to dead center." },
		{ id: "ph_wide", cat: "phase", label: "Hyper-Wide (185%)", sub: "Boosted Side Bus", desc: "Exaggerated Mid/Side boost pushing edges outside the speakers." },
		{ id: "ph_haas", cat: "phase", label: "Haas Comb Offset", sub: "4.5ms Right Delay", desc: "4.5ms L/R time offset widens image via precedence effect & comb tint." },
		{ id: "ph_invert", cat: "phase", label: "180° Out-of-Phase", sub: "Inverted Polarity", desc: "Right channel inverted (-R); hollow, uncentered pressure & mono loss." }
	];

	var ARTIFACT_OPTIONS = [
		{ id: "hard_clip", label: "Hard Digital Clipping", tag: "Brickwall Peak", desc: "Flat-topped waveform peaks create fizzy, harsh odd-order harmonics." },
		{ id: "tube_sat", label: "Warm Tube Saturation", tag: "Soft Drive", desc: "Smooth asymmetric soft-clipping thickens lows/mids with musical harmonics." },
		{ id: "hum_60", label: "60 Hz Mains Hum", tag: "Ground Loop", desc: "Steady 60 Hz + 120/180 Hz electrical buzz underneath the program mix." },
		{ id: "tape_hiss", label: "Analog Hiss Floor", tag: "High Noise", desc: "Continuous broadband high-frequency thermal noise floor ('shhhh')." },
		{ id: "edit_click", label: "Editing Splice Clicks", tag: "Zero-Cross Pop", desc: "Uncrossfaded waveform jumps produce sharp digital ticks/pops." },
		{ id: "comb_phase", label: "Comb-Filter Phase", tag: "1.6ms Sum Notch", desc: "Delayed duplicate summed with dry signal carves hollow metallic notches." }
	];

	var CHROMATIC_NOTES = [
		{ semi: 0, name: "C", short: "C", natural: true },
		{ semi: 1, name: "C# / Db", short: "C#", natural: false },
		{ semi: 2, name: "D", short: "D", natural: true },
		{ semi: 3, name: "D# / Eb", short: "D#", natural: false },
		{ semi: 4, name: "E", short: "E", natural: true },
		{ semi: 5, name: "F", short: "F", natural: true },
		{ semi: 6, name: "F# / Gb", short: "F#", natural: false },
		{ semi: 7, name: "G", short: "G", natural: true },
		{ semi: 8, name: "G# / Ab", short: "G#", natural: false },
		{ semi: 9, name: "A", short: "A", natural: true },
		{ semi: 10, name: "A# / Bb", short: "A#", natural: false },
		{ semi: 11, name: "B", short: "B", natural: true }
	];

	// Quirk #17 typo fixed: "major-triadbell" -> "major-triad bell"
	var INTERVAL_COACH_CUES = {
		0: "Unison / Octave (2:1) — Pure lock with zero dissonance.",
		1: "Minor 2nd (1 semitone) — High-tension 'Jaws' half-step rub.",
		2: "Major 2nd (2 semitones) — Whole-step ('Happy Birthday' start).",
		3: "Minor 3rd (3 semitones) — Moody minor-key color.",
		4: "Major 3rd (4 semitones) — Bright, warm major-triad bell.",
		5: "Perfect 4th (5 semitones) — Open, stately ('Here Comes the Bride').",
		6: "Tritone (6 semitones) — Restless, suspended middle of the octave.",
		7: "Perfect 5th (7 semitones / 3:2) — Rock-solid power-chord anchor ('Star Wars').",
		8: "Minor 6th (8 semitones) — Bittersweet wide leap.",
		9: "Major 6th (9 semitones) — Warm, pastoral lift ('My Bonnie').",
		10: "Minor 7th (10 semitones) — Bluesy dominant tension.",
		11: "Major 7th (11 semitones) — Dreamy leading-tone pull 1 half-step from root."
	};

	var GENRE_REF_CURVES = {
		"Pop / Hip-Hop": {
			bands: { 31: -1.5, 63: 2.5, 125: 0.8, 250: -1.2, 500: -1.5, 1000: -0.2, 2000: 0.6, 4000: 1.2, 8000: 1.8, 16000: 1.0 },
			crest_db: 8.8,
			width_pct: 52.0,
			corr: 0.78
		},
		"Rock / Full Band": {
			bands: { 31: -4.0, 63: 1.2, 125: 1.5, 250: 0.2, 500: -0.6, 1000: 1.0, 2000: 1.6, 4000: 1.4, 8000: 0.6, 16000: -1.0 },
			crest_db: 10.5,
			width_pct: 46.0,
			corr: 0.82
		},
		"Acoustic / Vocal": {
			bands: { 31: -6.0, 63: -1.5, 125: 0.5, 250: 0.8, 500: 0.2, 1000: 0.6, 2000: 0.9, 4000: 0.8, 8000: 1.2, 16000: 1.4 },
			crest_db: 13.2,
			width_pct: 38.0,
			corr: 0.88
		}
	};

	var COACH_STRUCTURED_LESSONS = [
		{
			title: "1. Sub Rumble vs. Chest Punch (31 Hz vs 63 Hz)",
			goal: "Feel the boundary between floor-shaking sub weight (31 Hz) and tight kick/bass chest impact (63 Hz).",
			source_hint: "mix",
			targets: [
				{ label: "31 Hz Sub Rumble", freq: 31.0, q: 1.6, mode: "peaking", cue: "Deep pressure below most bass notes—felt more than pitched. Excess steals limiter headroom." },
				{ label: "63 Hz Chest Thump", freq: 63.0, q: 1.8, mode: "peaking", cue: "Tight physical kick-drum punch right in the sternum. Notice how much faster it feels than 31 Hz." }
			]
		},
		{
			title: "2. Warmth/Mud vs. Cardboard Box (250 Hz vs 500 Hz)",
			goal: "Separate thick 'oooh' cloudiness (250 Hz) from hollow 'oh' cardboard resonance (500 Hz).",
			source_hint: "mix",
			targets: [
				{ label: "250 Hz ('Oooh' Mud)", freq: 250.0, q: 2.2, mode: "peaking", cue: "Whisper 'OOOH'—thick, pillowy warmth when subtle, suffocating mud when stacked." },
				{ label: "500 Hz ('Oh' Boxiness)", freq: 500.0, q: 2.2, mode: "peaking", cue: "Whisper 'OH'—sounds like a speaker inside a small cardboard box or cheap drum room." }
			]
		},
		{
			title: "3. Nasal Honk vs. Transient Crack (1 kHz vs 2 kHz)",
			goal: "Distinguish horn-like 'aaah' midrange forwardness (1 kHz) from pointed 'eee' snare/pick attack (2 kHz).",
			source_hint: "mix",
			targets: [
				{ label: "1 kHz ('Aaah' Nasal)", freq: 1000.0, q: 2.4, mode: "peaking", cue: "Say 'AAAH' through your nose—megaphone/telephone center that pushes instruments right in front." },
				{ label: "2 kHz ('Eee' Crack)", freq: 2000.0, q: 2.4, mode: "peaking", cue: "Say 'EEE'—snare wire snap, bass string clank, and vocal consonant edge jump out." }
			]
		},
		{
			title: "4. Ear Bite, Sibilance & Silky Air (4 kHz / 8 kHz / 16 kHz)",
			goal: "Map the top three octaves: piercing ear-canal sensitivity (4k), 'ssss' sibilance (8k), and weightless air (16k).",
			source_hint: "mix",
			targets: [
				{ label: "4 kHz Ear-Canal Bite", freq: 4000.0, q: 2.6, mode: "peaking", cue: "Fletcher-Munson peak sensitivity! Even +3 dB feels biting and fatiguing." },
				{ label: "8 kHz 'Ssss' Sibilance", freq: 8000.0, q: 2.6, mode: "peaking", cue: "Crisp hi-hat tick and sharp 'S/T' vocal sibilance." },
				{ label: "16 kHz Top-Octave Air", freq: 16000.0, q: 1.5, mode: "peaking", cue: "No harshness—just expensive breathy sheen above the cymbals." }
			]
		},
		{
			title: "5. Harmonic Anatomy I — Bass Guitar on A1 (55 Hz)",
			goal: "Hear a note's 4 zones: unmusical sub (<45 Hz), root fundamental (55 Hz), 2nd harmonic (110 Hz), and 3rd harmonic (165 Hz).",
			source_hint: "mix",
			targets: [
				{ label: "HPF <45 Hz Cleanup", freq: 42.0, q: 0.71, mode: "highpass", cue: "High-pass right below the 55 Hz fundamental cleans up rumble while preserving the bass note!" },
				{ label: "f0 Root (55 Hz = A1)", freq: 55.0, q: 3.5, mode: "peaking", cue: "1st Harmonic (Fundamental): Pure sub-weight foundation of the A1 bass pitch." },
				{ label: "2f0 Octave (110 Hz = A2)", freq: 110.0, q: 3.5, mode: "peaking", cue: "2nd Harmonic (55 x 2): One octave up—gives bass roundness audible on smaller speakers." },
				{ label: "3f0 Fifth (165 Hz = E3)", freq: 165.0, q: 3.8, mode: "peaking", cue: "3rd Harmonic (55 x 3): Musical fifth growl that lets bass cut through dense guitars." }
			]
		},
		{
			title: "6. Harmonic Anatomy II — Chords & Snare Overtones",
			goal: "Pinpoint chord root (220 Hz = A3), octave warmth (440 Hz = A4), 3rd harmonic (660 Hz), and upper wire edge (2.4 kHz).",
			source_hint: "mix",
			targets: [
				{ label: "f0 Root (220 Hz = A3)", freq: 220.0, q: 3.4, mode: "peaking", cue: "Fundamental body of the chord pad and snare drum shell." },
				{ label: "2f0 Octave (440 Hz = A4)", freq: 440.0, q: 3.4, mode: "peaking", cue: "Concert A440 (2nd harmonic)—sweet musical tone, or hollow if over-stacked." },
				{ label: "3f0 Fifth (660 Hz = E5)", freq: 660.0, q: 3.6, mode: "peaking", cue: "3rd harmonic richness—boosting shifts timbre toward reed/horn color." },
				{ label: "Upper Edge (2.4 kHz)", freq: 2400.0, q: 3.0, mode: "peaking", cue: "Inharmonic snare wire & upper chord bite—taming smooths glare without losing pitch." }
			]
		}
	];

	var COACH_GAIN_MODES = [
		["boost12", "+12 dB (Bold Spice)", 12.0, false],
		["boost6", "+6 dB (Moderate)", 6.0, false],
		["boost3", "+3 dB (Subtle)", 3.0, false],
		["cut6", "-6 dB (Surgical Cut)", -6.0, false],
		["solo", "SOLO BAND [S]", 0.0, true]
	];

	var SWEEP_MISSIONS = [
		{ id: "mud", label: "1. Mud & Boom (110-550 Hz)", min_hz: 110.0, max_hz: 550.0, symptom: "Thick pillowy boom or hollow cardboard mud clouding the low-mids." },
		{ id: "honk", label: "2. Nasal Honk (450-2.2k Hz)", min_hz: 450.0, max_hz: 2200.0, symptom: "Boxy horn/megaphone glare poking forward in the midrange." },
		{ id: "harsh", label: "3. Harsh Bite (1.8k-8.5k Hz)", min_hz: 1800.0, max_hz: 8500.0, symptom: "Piercing whistle, metallic ring, or fatiguing upper-mid bite." },
		{ id: "full", label: "4. Full-Spectrum Hunt (65-10k Hz)", min_hz: 65.0, max_hz: 10000.0, symptom: "Could be anywhere from low-end thump to high sibilant ring!" }
	];

	var COACH_PITCH_LESSONS = [
		{
			id: "anchors_oct",
			title: "1. Unison & Octave Lock (1:1 & 2:1)",
			goal: "Hear pure pitch identity: Unison (0 semitones) vs. +1 Octave (+12 semitones, exact 2x frequency).",
			is_unison_lab: false,
			steps: [
				{ semi: 0, label: "Root Unison (1:1)", cue: "Zero tension, zero beating—the magnetic home gravity of the key." },
				{ semi: 12, label: "+1 Octave (2:1)", cue: "Exact 2x frequency (2nd harmonic)! Same note color, elevated higher on the speaker stage." }
			]
		},
		{
			id: "fifth_fourth",
			title: "2. Consonance Pillars — 4th & 5th",
			goal: "Distinguish the rock-solid Perfect 5th (+7 semitones, 3:2) from the open, suspended Perfect 4th (+5 semitones, 4:3).",
			is_unison_lab: false,
			steps: [
				{ semi: 0, label: "Key Root (Home)", cue: "Anchor your ear on the tonal center before stepping up." },
				{ semi: 5, label: "Perfect 4th (+5 st)", cue: "4:3 ratio ('Here Comes the Bride')—open, buoyant, gently wants to resolve." },
				{ semi: 7, label: "Perfect 5th (+7 st)", cue: "3:2 ratio ('Star Wars' / power chord)—locks into the root's 3rd harmonic with bold stability." }
			]
		},
		{
			id: "thirds",
			title: "3. Emotional Heart — Minor vs. Major 3rd",
			goal: "Feel the 1-semitone shift that defines minor (+3 st) vs. major (+4 st) harmony.",
			is_unison_lab: false,
			steps: [
				{ semi: 3, label: "Minor 3rd (+3 st)", cue: "Darker, introspective minor-key shade ('Smoke on the Water' / sad triad)." },
				{ semi: 4, label: "Major 3rd (+4 st)", cue: "5:4 harmonic ratio—bright, warm, sunlit major-triad bell." },
				{ semi: 7, label: "Perfect 5th Frame (+7 st)", cue: "Completes the triad frame above either 3rd." }
			]
		},
		{
			id: "tension",
			title: "4. High-Tension Tendency Tones (m2, TT, M7)",
			goal: "Spot the three strongest 'pull' intervals that demand resolution back to the root or 5th.",
			is_unison_lab: false,
			steps: [
				{ semi: 1, label: "Minor 2nd (+1 st)", cue: "1 half-step above root ('Jaws')—rapid roughness in Harmonic mode pulling down to Root." },
				{ semi: 6, label: "Tritone (+6 st)", cue: "Dead-center of the octave ('The Simpsons')—restless, ambiguous electric tension." },
				{ semi: 11, label: "Major 7th (+11 st)", cue: "Leading tone 1 half-step below the upper octave—strong upward magnetic pull to +12!" }
			]
		},
		{
			id: "wide_leaps",
			title: "5. Wide Expressive Leaps (2nd, 6th & m7)",
			goal: "Tell whole-step openness (+2 st) apart from wide vocal leaps: Major 6th (+9 st) and Minor 7th (+10 st).",
			is_unison_lab: false,
			steps: [
				{ semi: 2, label: "Major 2nd (+2 st)", cue: "Whole-step melodic walk ('Happy Birthday')—smooth forward motion." },
				{ semi: 9, label: "Major 6th (+9 st)", cue: "Warm, soaring lift ('My Bonnie Lies Over the Ocean')." },
				{ semi: 10, label: "Minor 7th (+10 st)", cue: "Bluesy, soulful dominant-7th color sitting a whole-step below the octave." }
			]
		},
		{
			id: "unison_tuner",
			title: "6. Unison Beatless Tuner Lab (Active)",
			goal: "Sweep your continuous pitch fader until acoustic beating (warble) slows down and locks into glass-smooth unison!",
			is_unison_lab: true,
			steps: []
		}
	];

	var RING_OUT_FREQS = [250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300];

	var CURRICULUM = {
		ISO_BANDS: ISO_BANDS,
		BAND_MIX_ADVICE: BAND_MIX_ADVICE,
		RANGE_FOCUS_PRESETS: RANGE_FOCUS_PRESETS,
		DIFFICULTY_CONFIG: DIFFICULTY_CONFIG,
		STEM_DEFS: STEM_DEFS,
		DYNAMICS_PROFILES: DYNAMICS_PROFILES,
		SPATIAL_OPTIONS: SPATIAL_OPTIONS,
		ARTIFACT_OPTIONS: ARTIFACT_OPTIONS,
		CHROMATIC_NOTES: CHROMATIC_NOTES,
		INTERVAL_COACH_CUES: INTERVAL_COACH_CUES,
		GENRE_REF_CURVES: GENRE_REF_CURVES,
		COACH_STRUCTURED_LESSONS: COACH_STRUCTURED_LESSONS,
		COACH_GAIN_MODES: COACH_GAIN_MODES,
		SWEEP_MISSIONS: SWEEP_MISSIONS,
		COACH_PITCH_LESSONS: COACH_PITCH_LESSONS,
		RING_OUT_FREQS: RING_OUT_FREQS
	};

	// ---- Pure Math & Conversion Helpers ----
	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function dbToLinear(dbVal) {
		var db = Number(dbVal);
		return Number.isFinite(db) ? Math.pow(10, db / 20) : 0;
	}

	function linearToDb(linVal) {
		return 20 * Math.log10(Math.max(1e-7, Math.abs(Number(linVal) || 0)));
	}

	function formatFreq(hz) {
		var f = Number(hz) || 0;
		if (f >= 1000) {
			var k = f / 1000;
			var s = (Math.abs(k - Math.round(k)) < 0.05) ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, "");
			return s + " kHz";
		}
		return Math.round(f) + " Hz";
	}

	function noteToFreq(semi, octave) {
		var midi = (Math.round(octave) + 1) * 12 + Number(semi);
		return 440.0 * Math.pow(2, (midi - 69) / 12.0);
	}

	function freqToMidi(hz) {
		return 69.0 + 12.0 * Math.log2(Math.max(20.0, Number(hz) || 440.0) / 440.0);
	}

	function midiToNoteLabel(midiFloat) {
		var m = Math.round(Number(midiFloat) || 69);
		var semi = ((m % 12) + 12) % 12;
		var oct = Math.floor(m / 12) - 1;
		return CHROMATIC_NOTES[semi].short + oct;
	}

	function findIsoBand(freqHz) {
		var target = Number(freqHz) || 1000;
		for (var i = 0; i < ISO_BANDS.length; i++) {
			if (Math.abs(ISO_BANDS[i].freq - target) < 0.5) return ISO_BANDS[i];
		}
		var best = ISO_BANDS[0];
		var bestDist = Infinity;
		for (var j = 0; j < ISO_BANDS.length; j++) {
			var d = Math.abs(Math.log2(Math.max(20, target) / ISO_BANDS[j].freq));
			if (d < bestDist) {
				bestDist = d;
				best = ISO_BANDS[j];
			}
		}
		return best;
	}

	function nearestIsoBandForHz(hz) {
		return findIsoBand(hz).label;
	}

	function sliderPosToHz(pos0to1000, minHz, maxHz) {
		var lo = Number(minHz) > 0 ? Number(minHz) : 35.0;
		var hi = Number(maxHz) > lo ? Number(maxHz) : 14000.0;
		var t = clamp((Number(pos0to1000) || 0) / 1000.0, 0, 1);
		return lo * Math.pow(hi / lo, t);
	}

	function hzToSliderPos(hz, minHz, maxHz) {
		var lo = Number(minHz) > 0 ? Number(minHz) : 35.0;
		var hi = Number(maxHz) > lo ? Number(maxHz) : 14000.0;
		var f = clamp(Number(hz) || lo, lo, hi);
		return Math.round(1000.0 * Math.log(f / lo) / Math.log(hi / lo));
	}

	function octaveError(userHz, trueHz) {
		return Math.abs(Math.log2(Math.max(20, Number(userHz) || 20) / Math.max(20, Number(trueHz) || 20)));
	}

	function centsError(userHz, trueHz) {
		return 1200.0 * Math.log2(Math.max(20, Number(trueHz) || 20) / Math.max(20, Number(userHz) || 20));
	}

	function signedDbLabel(db) {
		var v = Number(db) || 0;
		return (v >= 0 ? "+" : "") + v.toFixed(1) + " dB";
	}

	function randFn(rng) {
		return typeof rng === "function" ? rng : Math.random;
	}

	function pickOne(arr, rng) {
		var r = randFn(rng);
		var idx = Math.min(arr.length - 1, Math.max(0, Math.floor(r() * arr.length)));
		return arr[idx];
	}

	function pickWeighted(items, weightKey, rng) {
		var r = randFn(rng);
		var total = 0;
		for (var i = 0; i < items.length; i++) total += Math.max(0, Number(items[i][weightKey]) || 0);
		if (total <= 0) return items[0];
		var roll = r() * total;
		var acc = 0;
		for (var j = 0; j < items.length; j++) {
			acc += Math.max(0, Number(items[j][weightKey]) || 0);
			if (roll <= acc) return items[j];
		}
		return items[items.length - 1];
	}

	// ---- Difficulty & Sweep Helpers (Quirk #2 & #3 Fixes) ----
	function applyDifficulty(difficulty) {
		var id = typeof difficulty === "string" && DIFFICULTY_CONFIG[difficulty] ? difficulty : "pro";
		var cfg = DIFFICULTY_CONFIG[id];
		return {
			id: id,
			label: cfg.label,
			eq_gain: cfg.eq_gain,
			eq_q: cfg.eq_q,
			allow_cut: cfg.allow_cut,
			level_opts: cfg.level_opts.slice(),
			stem_db: cfg.stem_db,
			artifact_snr_db: cfg.artifact_snr_db,
			sweep_gain: cfg.sweep_gain,
			sweep_q: cfg.sweep_q,
			unison_semis: cfg.unison_semis.slice(),
			unison_fine_max: cfg.unison_fine_max,
			note_naturals_only: cfg.note_naturals_only,
			note_octaves: cfg.note_octaves.slice()
		};
	}

	function getSweepConfig(difficulty) {
		var cfg = applyDifficulty(difficulty);
		// Quirk #2 fixed: boost AND cut scale cleanly with difficulty (+10/+8/+6 dB).
		return {
			difficulty: cfg.id,
			boostDb: cfg.sweep_gain,
			cutDb: -cfg.sweep_gain,
			problemGainDb: cfg.sweep_gain,
			problemQ: cfg.sweep_q,
			userQ: 3.2
		};
	}

	function createSweepRound(missionIdx, difficulty, rng) {
		var r = randFn(rng);
		var mIdx = clamp(Math.round(Number(missionIdx) || 0), 0, SWEEP_MISSIONS.length - 1);
		var mission = SWEEP_MISSIONS[mIdx];
		var sc = getSweepConfig(difficulty);
		var t = 0.08 + r() * 0.84;
		var trueHz = mission.min_hz * Math.pow(mission.max_hz / mission.min_hz, t);
		var startT = t > 0.5 ? 0.15 : 0.85;
		var userHz = sliderPosToHz(startT * 1000, 35.0, 14000.0);
		return {
			missionIdx: mIdx,
			mission: mission,
			trueHz: Number(trueHz.toFixed(1)),
			userHz: Number(userHz.toFixed(1)),
			userPos: hzToSliderPos(userHz, 35.0, 14000.0),
			boostDb: sc.boostDb,
			cutDb: sc.cutDb,
			problemGainDb: sc.problemGainDb,
			problemQ: sc.problemQ,
			userQ: sc.userQ,
			stage: "boost",
			hintOpen: false,
			locked: false,
			result: null
		};
	}

	function getSweepHint(userHz, trueHz) {
		var u = Math.max(20.0, Number(userHz) || 20.0);
		var tr = Math.max(20.0, Number(trueHz) || 20.0);
		var oct = Math.abs(Math.log2(u / tr));
		var cents = Math.round(oct * 1200);
		var dir = tr > u ? "HIGHER ↑" : "LOWER ↓";
		if (oct < 0.15) {
			return {
				octErr: Number(oct.toFixed(3)),
				cents: cents,
				direction: dir,
				tier: "locked",
				text: "🔥 LOCKED ON (< 1/6 octave away)! Flip to Cut to verify."
			};
		}
		if (oct < 0.45) {
			return {
				octErr: Number(oct.toFixed(3)),
				cents: cents,
				direction: dir,
				tier: "warm",
				text: "WARM — sweep " + dir + " (" + oct.toFixed(2) + " oct away)."
			};
		}
		return {
			octErr: Number(oct.toFixed(3)),
			cents: cents,
			direction: dir,
			tier: "cold",
			text: "COLD — move " + dir + " (" + oct.toFixed(2) + " oct away)."
		};
	}

	function gradeSweep(userHz, trueHz, alreadyLocked) {
		var u = Math.max(20.0, Number(userHz) || 20.0);
		var tr = Math.max(20.0, Number(trueHz) || 20.0);
		var oct = Math.abs(Math.log2(u / tr));
		var cents = Math.round(oct * 1200);
		var tier, label, correct, color, baseXp;
		if (oct <= 0.25) {
			tier = "surgical";
			label = "✓ SURGICAL LOCK!";
			correct = true;
			color = "#10B981";
			baseXp = 25;
		} else if (oct <= 0.50) {
			tier = "close";
			label = "✓ CLOSE STUDIO FIX";
			correct = true;
			color = "#22A7F0";
			baseXp = 12;
		} else {
			tier = "miss";
			label = "✕ MISSED PEAK";
			correct = false;
			color = "#E53935";
			baseXp = 2;
		}
		var dup = Boolean(alreadyLocked);
		return {
			octErr: Number(oct.toFixed(3)),
			cents: cents,
			tier: tier,
			label: dup ? label + " (Already Scored)" : label,
			correct: correct,
			color: color,
			trueHz: Number(tr.toFixed(1)),
			userHz: Number(u.toFixed(1)),
			scoreDelta: dup ? 0 : (correct ? 1 : 0),
			xpBonus: dup ? 0 : baseXp,
			xpAward: dup ? 0 : baseXp,
			locked: true,
			duplicate: dup
		};
	}

	// ---- Unison Beatless Tuner Helpers (Quirk #3 Fix) ----
	function createUnisonRound(keySemi, octave, difficulty, rng) {
		var r = randFn(rng);
		var cfg = applyDifficulty(difficulty);
		var kSemi = ((Math.round(Number(keySemi) || 0) % 12) + 12) % 12;
		var oct = Number(octave) === 3 ? 3 : 4;
		var rootHz = noteToFreq(kSemi, oct);
		var minHz = rootHz * Math.pow(2, -0.5);
		var maxHz = rootHz * Math.pow(2, 0.5);
		var semiOff = pickOne(cfg.unison_semis, r);
		var fine = cfg.unison_fine_max > 0 ? (r() * 2 - 1) * cfg.unison_fine_max : 0;
		var targetHz = clamp(rootHz * Math.pow(2, (semiOff + fine) / 12.0), minHz * 1.03, maxHz * 0.97);
		var shifts = [-2.8, -2.1, 2.1, 2.8];
		var startShift = pickOne(shifts, r);
		var userHz = clamp(targetHz * Math.pow(2, startShift / 12.0), minHz * 1.03, maxHz * 0.97);
		return {
			keySemi: kSemi,
			octave: oct,
			rootHz: Number(rootHz.toFixed(2)),
			minHz: Number(minHz.toFixed(2)),
			maxHz: Number(maxHz.toFixed(2)),
			targetHz: Number(targetHz.toFixed(2)),
			userHz: Number(userHz.toFixed(2)),
			userPos: hzToSliderPos(userHz, minHz, maxHz),
			startShiftSemis: startShift,
			hintOpen: false,
			locked: false,
			result: null
		};
	}

	function getUnisonHint(userHz, trueHz) {
		var u = Math.max(20.0, Number(userHz) || 20.0);
		var tr = Math.max(20.0, Number(trueHz) || 20.0);
		var beatHz = Math.abs(tr - u);
		var signedCents = 1200.0 * Math.log2(tr / u);
		var absCents = Math.abs(signedCents);
		var dir = signedCents > 0 ? "HIGHER ↑" : "LOWER ↓";
		if (absCents <= 8.0) {
			return {
				beatHz: Number(beatHz.toFixed(2)),
				centsErr: Number(absCents.toFixed(1)),
				absCents: Number(absCents.toFixed(1)),
				direction: dir,
				tier: "glass",
				text: "🔥 GLASS UNISON! (" + beatHz.toFixed(2) + " Hz beat, " + absCents.toFixed(1) + "¢ off)"
			};
		}
		if (absCents <= 45.0) {
			return {
				beatHz: Number(beatHz.toFixed(2)),
				centsErr: Number(absCents.toFixed(1)),
				absCents: Number(absCents.toFixed(1)),
				direction: dir,
				tier: "close",
				text: "SO CLOSE! Beat rate " + beatHz.toFixed(2) + " Hz — nudge " + dir + " (" + absCents.toFixed(1) + "¢)."
			};
		}
		return {
			beatHz: Number(beatHz.toFixed(2)),
			centsErr: Number(absCents.toFixed(1)),
			absCents: Number(absCents.toFixed(1)),
			direction: dir,
			tier: "slide",
			text: "Beat rate " + beatHz.toFixed(2) + " Hz — slide " + dir + " (" + absCents.toFixed(0) + "¢ off)."
		};
	}

	function gradeUnison(userHz, trueHz, alreadyLocked) {
		var u = Math.max(20.0, Number(userHz) || 20.0);
		var tr = Math.max(20.0, Number(trueHz) || 20.0);
		var beatHz = Math.abs(tr - u);
		var absCents = Math.abs(1200.0 * Math.log2(tr / u));
		var tier, label, correct, color, baseXp;
		if (absCents <= 15.0) {
			tier = "beatless";
			label = "✓ BEATLESS UNISON LOCK!";
			correct = true;
			color = "#10B981";
			baseXp = 25;
		} else if (absCents <= 35.0) {
			tier = "tight";
			label = "✓ TIGHT STUDIO PITCH";
			correct = true;
			color = "#22A7F0";
			baseXp = 12;
		} else {
			tier = "miss";
			label = "✕ OUT OF TUNE";
			correct = false;
			color = "#E53935";
			baseXp = 2;
		}
		var dup = Boolean(alreadyLocked);
		return {
			centsErr: Number(absCents.toFixed(1)),
			absCents: Number(absCents.toFixed(1)),
			beatHz: Number(beatHz.toFixed(2)),
			tier: tier,
			label: dup ? label + " (Already Scored)" : label,
			correct: correct,
			color: color,
			trueHz: Number(tr.toFixed(2)),
			userHz: Number(u.toFixed(2)),
			scoreDelta: dup ? 0 : (correct ? 1 : 0),
			xpBonus: dup ? 0 : baseXp,
			xpAward: dup ? 0 : baseXp,
			locked: true,
			duplicate: dup
		};
	}

	// ---- Live Venue Ring-Out Grading ----
	function gradeRingOut(userHz, trueHz, cutDb, elapsedSec, alreadyLocked) {
		var oct = octaveError(userHz, trueHz);
		var cut = Number(cutDb) || 0;
		var hasCut = cut <= -2.5;
		var sec = Math.max(0, Number(elapsedSec) || 0);
		var dup = Boolean(alreadyLocked);
		var correct = oct <= 0.25 && hasCut;
		var tier = !hasCut ? "uncut" : (oct <= 0.17 ? "surgical" : (oct <= 0.25 ? "tight" : (oct <= 0.5 ? "close" : "miss")));
		var speedBonus = (correct && sec > 0 && sec <= 10) ? 10 : (correct && sec <= 20 ? 5 : 0);
		var baseXp = tier === "surgical" ? 30 : (tier === "tight" ? 20 : (tier === "close" ? 10 : 2));
		var label;
		if (tier === "surgical") label = "✓ FEEDBACK KILLED (SURGICAL NOTCH)!";
		else if (tier === "tight") label = "✓ RING-OUT TAMED!";
		else if (tier === "close") label = "NEAR MISS — Widen or nudge cut closer";
		else if (tier === "uncut") label = "APPLY >= 3 dB CUT on PEQ/GEQ first!";
		else label = "✕ WRONG BAND — Feedback still ringing";

		return {
			octErr: Number(oct.toFixed(3)),
			cents: Math.round(oct * 1200),
			cutDb: Number(cut.toFixed(1)),
			elapsedSec: Number(sec.toFixed(1)),
			tier: tier,
			label: dup ? label + " (Already Scored)" : label,
			correct: correct,
			scoreDelta: dup ? 0 : (correct ? 1 : 0),
			xpBonus: dup ? 0 : (baseXp + speedBonus),
			locked: true,
			duplicate: dup
		};
	}

	// ---- Universal "Show Me Why" Diagnostics (Quirk #14 & #15 Fixes) ----
	function buildEqCoachDiagnostic(guessHz, targetHz, gainDb) {
		var gBand = findIsoBand(guessHz);
		var tBand = findIsoBand(targetHz);
		var octDiff = Math.log2(Math.max(20, targetHz) / Math.max(20, guessHz));
		var direction = octDiff >= 0 ? "HIGHER" : "LOWER";
		var dist = Math.abs(octDiff);
		// Quirk #15 fixed: singular "1.0 octave" when displayed value rounds to "1.0".
		var distStr = dist.toFixed(1);
		var unit = distStr === "1.0" ? "octave" : "octaves";
		var action = Number(gainDb) > 0 ? "boost" : "cut";
		var headline = "★ EAR COACH: Actual was " + distStr + " " + unit + " " + direction + " (" + tBand.label + " vs your " + gBand.label + ")";
		var detail = "Your Guess (" + gBand.label + "): " + gBand.vowel + ".  ↔  Actual " + action.toUpperCase() + " (" + tBand.label + "): " + tBand.vowel + ". Press [W] or click below to flip directly between YOUR GUESS and ACTUAL!";
		return { headline: headline, detail: detail, octDiff: Number(octDiff.toFixed(3)), unit: unit };
	}

	function buildNoteCoachDiagnostic(guessSemi, targetSemi, octave) {
		var gIdx = ((Math.round(Number(guessSemi) || 0) % 12) + 12) % 12;
		var tIdx = ((Math.round(Number(targetSemi) || 0) % 12) + 12) % 12;
		var oct = Number(octave) || 4;
		var gInfo = CHROMATIC_NOTES[gIdx];
		var tInfo = CHROMATIC_NOTES[tIdx];
		// Quirk #14 fixed: shortest circular semitone distance (-5..+6), e.g., B->C = 1 semitone HIGHER.
		var rawDiff = ((tIdx - gIdx) % 12 + 12) % 12;
		var signedDiff = rawDiff > 6 ? rawDiff - 12 : rawDiff;
		var direction = signedDiff >= 0 ? "HIGHER" : "LOWER";
		var semis = Math.abs(signedDiff);
		var gHz = noteToFreq(gIdx, oct);
		var tHz = noteToFreq(tIdx, oct);
		var unit = semis === 1 ? "semitone" : "semitones";
		var headline = semis === 0
			? "★ PITCH COACH: Exact match " + tInfo.short + oct + " (" + tHz.toFixed(1) + " Hz)"
			: "★ PITCH COACH: Target " + tInfo.short + oct + " (" + tHz.toFixed(1) + " Hz) is " + semis + " " + unit + " " + direction + " than " + gInfo.short + oct + " (" + gHz.toFixed(1) + " Hz)";
		var detail = "Interval between your guess & target: " + (INTERVAL_COACH_CUES[semis % 12] || "") + "  (Nearest EQ Band: " + nearestIsoBandForHz(tHz) + "). Press [W] to flip between pitches!";
		return { headline: headline, detail: detail, signedDiff: signedDiff, semis: semis, direction: direction };
	}

	function isQuizGuessCorrect(mode, challenge, guess) {
		if (!challenge || guess === null || guess === undefined) return false;
		if (mode === "freq") return Number(guess) === Number(challenge.targetFreq);
		if (mode === "note") return Number(guess) === Number(challenge.targetNoteSemi);
		if (mode === "level") {
			if (challenge.submode === "delta") return Math.abs(Number(guess) - Number(challenge.targetDeltaDb)) < 1e-4;
			return Boolean(
				Array.isArray(guess) &&
				guess[0] === challenge.targetStem &&
				Number(guess[1]) === Number(challenge.targetStemDir)
			);
		}
		if (mode === "dynamics") return String(guess) === String(challenge.targetDynId);
		if (mode === "spatial") return String(guess) === String(challenge.targetSpatialId);
		if (mode === "artifacts") return String(guess) === String(challenge.targetArtifactId);
		return false;
	}

	function buildWhyDiagnostic(mode, challenge, guess) {
		if (!challenge || guess === null || guess === undefined) {
			return {
				headline: "Make a guess first",
				detail: "Pick an answer first — then press [W] ('Show Me Why') for an instant breakdown & Guess-vs-Actual audio!",
				guessLabel: null,
				actualLabel: null,
				wasCorrect: false
			};
		}
		var wasCorrect = isQuizGuessCorrect(mode, challenge, guess);

		if (mode === "freq") {
			var tFreq = challenge.targetFreq;
			var tGain = challenge.targetGainDb;
			if (!wasCorrect) {
				var eqDiag = buildEqCoachDiagnostic(Number(guess), tFreq, tGain);
				return {
					headline: eqDiag.headline,
					detail: eqDiag.detail,
					guessLabel: formatFreq(guess),
					actualLabel: formatFreq(tFreq),
					wasCorrect: false
				};
			}
			var tBand = findIsoBand(tFreq);
			var adv = BAND_MIX_ADVICE[tBand.freq] || [tBand.label, "", ""];
			var tip = tGain > 0 ? adv[2] : adv[1];
			return {
				headline: "★ EAR COACH WHY — " + adv[0] + " (" + signedDbLabel(tGain) + ")",
				detail: "Sonic Landmark: " + tBand.vowel + ". Studio Tip: " + tip + " (Press [S] to isolate in Band-Solo!)",
				guessLabel: null,
				actualLabel: formatFreq(tFreq),
				wasCorrect: true
			};
		}

		if (mode === "note") {
			var tSemi = ((Math.round(challenge.targetNoteSemi) % 12) + 12) % 12;
			var tOct = challenge.targetNoteOctave || 4;
			var tInfo = CHROMATIC_NOTES[tSemi];
			var tLbl = tInfo.short + tOct;
			if (!wasCorrect) {
				var nDiag = buildNoteCoachDiagnostic(Number(guess), tSemi, tOct);
				var gSemi = ((Math.round(Number(guess)) % 12) + 12) % 12;
				var gLbl = CHROMATIC_NOTES[gSemi].short + tOct;
				return {
					headline: nDiag.headline,
					detail: nDiag.detail,
					guessLabel: gLbl,
					actualLabel: tLbl,
					wasCorrect: false
				};
			}
			var tHz = noteToFreq(tSemi, tOct);
			var semiFromA4 = Math.abs((tOct - 4) * 12 + (tSemi - 9)) % 12;
			return {
				headline: "★ PITCH COACH WHY — " + tLbl + " (" + tHz.toFixed(1) + " Hz)",
				detail: "Relation to Reference A4 (440 Hz): " + (INTERVAL_COACH_CUES[semiFromA4] || "") + " Fundamental sits near ISO " + nearestIsoBandForHz(tHz) + ".",
				guessLabel: null,
				actualLabel: tLbl,
				wasCorrect: true
			};
		}

		if (mode === "level") {
			if (challenge.submode === "delta") {
				var td = Number(challenge.targetDeltaDb);
				var gd = Number(guess);
				var tdl = signedDbLabel(td);
				var gdl = signedDbLabel(gd);
				var ratio = dbToLinear(td);
				var cue = tdl + " scales signal voltage by " + ratio.toFixed(2) + "x (" + (td > 0 ? "louder/closer" : "softer/further back") + ").";
				return {
					headline: wasCorrect ? ("★ GAIN COACH WHY — Target Shift: " + tdl) : ("★ GAIN COACH: Target was " + tdl + " (vs your " + gdl + ")"),
					detail: cue + " Flip [W] or [B] to lock this exact decibel step into your ears.",
					guessLabel: wasCorrect ? null : gdl,
					actualLabel: tdl,
					wasCorrect: wasCorrect
				};
			}
			var stemMap = {};
			for (var si = 0; si < STEM_DEFS.length; si++) stemMap[STEM_DEFS[si][0]] = STEM_DEFS[si][1];
			var tStem = challenge.targetStem;
			var tDir = challenge.targetStemDir;
			var sZones = {
				kick: "60 Hz chest thump & 2.4 kHz beater click",
				snare: "180 Hz drum body & 2-6 kHz wire crack",
				bass: "55-82 Hz fundamental & 110-220 Hz warm harmonics",
				keys: "220-400 Hz chord bed & crisp upper articulation"
			};
			var tsl = (stemMap[tStem] || tStem) + " " + (tDir > 0 ? "+" : "-");
			var gsl = (!wasCorrect && Array.isArray(guess)) ? ((stemMap[guess[0]] || guess[0]) + " " + (guess[1] > 0 ? "+" : "-")) : null;
			return {
				headline: "★ MIX BALANCE WHY — " + (stemMap[tStem] || tStem) + " moved " + (tDir > 0 ? "FORWARD" : "RECESSED"),
				detail: "Focus your attention on " + (sZones[tStem] || "its frequency pocket") + ". Press [S] to solo this stem!",
				guessLabel: gsl,
				actualLabel: tsl,
				wasCorrect: wasCorrect
			};
		}

		if (mode === "dynamics") {
			var tp = DYNAMICS_PROFILES.find(function (p) { return p.id === challenge.targetDynId; }) || DYNAMICS_PROFILES[0];
			var gp = DYNAMICS_PROFILES.find(function (p) { return p.id === guess; }) || null;
			if (wasCorrect || !gp) {
				return {
					headline: "★ DYNAMICS COACH WHY — " + tp.label + " (" + tp.tag + ")",
					detail: "What to hear: " + tp.desc + " Watch the purple GR bar bounce on drum hits (or press [H] to test blind).",
					guessLabel: null,
					actualLabel: tp.label,
					wasCorrect: wasCorrect
				};
			}
			return {
				headline: "★ DYNAMICS COACH WHY — " + tp.label + " (" + tp.tag + ")",
				detail: "Your Guess (" + gp.label + "): " + gp.desc + "  ↔  Actual (" + tp.label + "): " + tp.desc + " Press [W] to flip audio!",
				guessLabel: gp.label.slice(0, 16),
				actualLabel: tp.label.slice(0, 16),
				wasCorrect: false
			};
		}

		if (mode === "spatial") {
			var to = SPATIAL_OPTIONS.find(function (o) { return o.id === challenge.targetSpatialId; }) || SPATIAL_OPTIONS[0];
			var go = SPATIAL_OPTIONS.find(function (o) { return o.id === guess; }) || null;
			if (wasCorrect || !go) {
				return {
					headline: "★ SPATIAL COACH WHY — " + to.label + " (" + to.sub + ")",
					detail: "Spatial Cue: " + to.desc + " Toggle [B] against dry stereo reference.",
					guessLabel: null,
					actualLabel: to.label,
					wasCorrect: wasCorrect
				};
			}
			return {
				headline: "★ SPATIAL COACH WHY — " + to.label + " (" + to.sub + ")",
				detail: "Your Guess (" + go.label + "): " + go.desc + "  ↔  Actual (" + to.label + "): " + to.desc + " Press [W] to A/B!",
				guessLabel: go.label.slice(0, 15),
				actualLabel: to.label.slice(0, 15),
				wasCorrect: false
			};
		}

		var ta = ARTIFACT_OPTIONS.find(function (a) { return a.id === challenge.targetArtifactId; }) || ARTIFACT_OPTIONS[0];
		var ga = ARTIFACT_OPTIONS.find(function (a) { return a.id === guess; }) || null;
		if (wasCorrect || !ga) {
			return {
				headline: "★ QC ARTIFACT WHY — " + ta.label + " (" + ta.tag + ")",
				detail: "Defect Signature: " + ta.desc,
				guessLabel: null,
				actualLabel: ta.label,
				wasCorrect: wasCorrect
			};
		}
		return {
			headline: "★ QC ARTIFACT WHY — " + ta.label + " (" + ta.tag + ")",
			detail: "Your Guess (" + ga.label + "): " + ga.desc + "  ↔  Actual (" + ta.label + "): " + ta.desc + " Press [W] to flip live!",
			guessLabel: ga.label.slice(0, 15),
			actualLabel: ta.label.slice(0, 15),
			wasCorrect: false
		};
	}

	// ---- Adaptive Quiz Generator ----
	function getActiveFreqPool(rangeFocus, missCounts) {
		var focus = String(rangeFocus || "full");
		var misses = missCounts && typeof missCounts === "object" ? missCounts : {};
		var weakBands = [];
		for (var i = 0; i < ISO_BANDS.length; i++) {
			var f = ISO_BANDS[i].freq;
			var cnt = Number(misses[f] || misses[String(f)] || 0);
			if (cnt > 0) weakBands.push({ freq: f, misses: cnt, weight: 1 + cnt });
		}
		if (focus === "weak") {
			if (weakBands.length >= 2) {
				return {
					bands: weakBands,
					weighted: true,
					weakCount: weakBands.length,
					freqs: weakBands.map(function (b) { return b.freq; })
				};
			}
			var all = ISO_BANDS.map(function (b) { return { freq: b.freq, misses: Number(misses[b.freq] || 0), weight: 1 }; });
			return {
				bands: all,
				weighted: false,
				weakCount: weakBands.length,
				freqs: all.map(function (b) { return b.freq; })
			};
		}
		var preset = RANGE_FOCUS_PRESETS.find(function (p) { return p[0] === focus; }) || RANGE_FOCUS_PRESETS[0];
		var freqs = preset[2].length > 0 ? preset[2] : ISO_BANDS.map(function (b) { return b.freq; });
		return {
			bands: freqs.map(function (fHz) { return { freq: fHz, misses: Number(misses[fHz] || 0), weight: 1 }; }),
			weighted: false,
			weakCount: weakBands.length,
			freqs: freqs.slice()
		};
	}

	function nextQuizItem(mode, state, rng) {
		var r = randFn(rng);
		var st = state && typeof state === "object" ? state : {};
		var diff = applyDifficulty(st.difficulty);
		var m = String(mode || "freq");

		if (m === "freq") {
			var poolInfo = getActiveFreqPool(st.rangeFocus || "full", st.missCounts || {});
			var chosen = poolInfo.weighted
				? pickWeighted(poolInfo.bands, "weight", r).freq
				: pickOne(poolInfo.bands, r).freq;
			var sign = (diff.allow_cut && r() < 0.5) ? -1 : 1;
			return {
				mode: "freq",
				skillKey: "freq:" + chosen,
				targetFreq: chosen,
				targetGainDb: diff.eq_gain * sign,
				targetQ: diff.eq_q,
				weighted: poolInfo.weighted,
				poolFreqs: poolInfo.freqs,
				difficulty: diff.id
			};
		}

		if (m === "level") {
			var sub = st.levelSubmode === "stem" ? "stem" : "delta";
			if (sub === "delta") {
				var opts = diff.level_opts.slice();
				var delta = pickOne(opts, r);
				return {
					mode: "level",
					submode: "delta",
					skillKey: "level:delta",
					targetDeltaDb: delta,
					options: opts,
					difficulty: diff.id
				};
			}
			var stem = pickOne(STEM_DEFS, r)[0];
			var dir = r() < 0.5 ? -1 : 1;
			return {
				mode: "level",
				submode: "stem",
				skillKey: "level:stem:" + stem,
				targetStem: stem,
				targetStemDir: dir,
				stemDeltaDb: diff.stem_db,
				difficulty: diff.id
			};
		}

		if (m === "dynamics") {
			var prof = pickOne(DYNAMICS_PROFILES, r);
			return {
				mode: "dynamics",
				skillKey: "dynamics:" + prof.id,
				targetDynId: prof.id,
				profile: prof,
				difficulty: diff.id
			};
		}

		if (m === "spatial") {
			var spFocus = String(st.spatialFocus || "all");
			var spPool = spFocus === "all"
				? SPATIAL_OPTIONS
				: SPATIAL_OPTIONS.filter(function (o) { return o.cat === spFocus; });
			if (spPool.length === 0) spPool = SPATIAL_OPTIONS;
			var opt = pickOne(spPool, r);
			return {
				mode: "spatial",
				skillKey: "spatial:" + opt.id,
				spatialFocus: spFocus,
				targetSpatialId: opt.id,
				option: opt,
				poolIds: spPool.map(function (o) { return o.id; }),
				difficulty: diff.id
			};
		}

		if (m === "artifacts") {
			var art = pickOne(ARTIFACT_OPTIONS, r);
			return {
				mode: "artifacts",
				skillKey: "artifacts:" + art.id,
				targetArtifactId: art.id,
				artifact: art,
				snrDb: diff.artifact_snr_db,
				difficulty: diff.id
			};
		}

		// note (chromatic pitch ID)
		var notePool = diff.note_naturals_only
			? CHROMATIC_NOTES.filter(function (n) { return n.natural; })
			: CHROMATIC_NOTES;
		var chosenNote = pickOne(notePool, r);
		var oct = pickOne(diff.note_octaves, r);
		return {
			mode: "note",
			skillKey: "note:" + chosenNote.short,
			targetNoteSemi: chosenNote.semi,
			targetNoteOctave: oct,
			targetHz: Number(noteToFreq(chosenNote.semi, oct).toFixed(2)),
			naturalsOnly: diff.note_naturals_only,
			difficulty: diff.id
		};
	}

	// ---- RefMatch Averaging & Critique (handoff §3.4 exact thresholds) ----
	function averageRefProfiles(profiles, name) {
		var list = Array.isArray(profiles) ? profiles.filter(function (p) { return p && p.bands; }) : [];
		if (list.length === 0) return null;
		var bands = {};
		var crest = 0, width = 0, corr = 0;
		for (var bi = 0; bi < ISO_BANDS.length; bi++) {
			var f = ISO_BANDS[bi].freq;
			var sum = 0;
			for (var i = 0; i < list.length; i++) {
				sum += Number(list[i].bands[f] || list[i].bands[String(f)] || 0);
			}
			bands[f] = Number((sum / list.length).toFixed(2));
		}
		for (var j = 0; j < list.length; j++) {
			crest += Number(list[j].crest_db || 0);
			width += Number(list[j].width_pct || 0);
			corr += Number(list[j].corr || 0);
		}
		return {
			name: name || (list.length === 1 ? list[0].name : ("Avg of " + list.length + " Ref Tracks")),
			bands: bands,
			crest_db: Number((crest / list.length).toFixed(2)),
			width_pct: Number((width / list.length).toFixed(1)),
			corr: Number((corr / list.length).toFixed(3))
		};
	}

	function buildRefCritique(wipProfile, targetProfile) {
		if (!wipProfile || !targetProfile || !wipProfile.bands || !targetProfile.bands) {
			return { notes: [], bandDeltas: [], crestDelta: 0, widthDelta: 0, phaseWarning: false };
		}
		var deltas = [];
		for (var i = 0; i < ISO_BANDS.length; i++) {
			var f = ISO_BANDS[i].freq;
			var w = Number(wipProfile.bands[f] !== undefined ? wipProfile.bands[f] : wipProfile.bands[String(f)] || 0);
			var t = Number(targetProfile.bands[f] !== undefined ? targetProfile.bands[f] : targetProfile.bands[String(f)] || 0);
			deltas.push({ freq: f, label: ISO_BANDS[i].label, deltaDb: Number((w - t).toFixed(2)) });
		}
		var ranked = deltas.slice().sort(function (a, b) { return Math.abs(b.deltaDb) - Math.abs(a.deltaDb); });
		var notes = [];
		for (var k = 0; k < Math.min(3, ranked.length); k++) {
			var item = ranked[k];
			if (Math.abs(item.deltaDb) >= 1.6) {
				var adv = BAND_MIX_ADVICE[item.freq] || [item.label, "Cut gently.", "Boost gently."];
				var isHot = item.deltaDb > 0;
				notes.push({
					kind: "eq",
					freq: item.freq,
					deltaDb: item.deltaDb,
					severity: Math.abs(item.deltaDb) >= 3.5 ? "high" : "warn",
					headline: adv[0] + " is " + (item.deltaDb >= 0 ? "+" : "") + item.deltaDb.toFixed(1) + " dB " + (isHot ? "ABOVE" : "BELOW") + " target",
					tip: isHot ? adv[1] : adv[2]
				});
			}
		}

		var crestDelta = Number(((Number(wipProfile.crest_db) || 0) - (Number(targetProfile.crest_db) || 0)).toFixed(2));
		if (crestDelta < -2.2) {
			notes.push({
				kind: "dynamics",
				delta: crestDelta,
				severity: "warn",
				headline: "Over-compressed crest (" + crestDelta.toFixed(1) + " dB vs target)",
				tip: "Back off bus limiter/compressor ratio or slow attack to restore transient punch."
			});
		} else if (crestDelta > 2.5) {
			notes.push({
				kind: "dynamics",
				delta: crestDelta,
				severity: "info",
				headline: "Wider crest factor (+" + crestDelta.toFixed(1) + " dB vs target)",
				tip: "Peaks poke out above average loudness; gentle bus compression (2:1, 15ms atk) can glue dynamics."
			});
		}

		var corr = Number(wipProfile.corr);
		var phaseWarning = Number.isFinite(corr) && corr < 0.25;
		var widthDelta = Number(((Number(wipProfile.width_pct) || 0) - (Number(targetProfile.width_pct) || 0)).toFixed(1));
		if (phaseWarning) {
			notes.push({
				kind: "phase",
				corr: corr,
				severity: "high",
				headline: "Phase warning: correlation " + corr.toFixed(2) + " (< 0.25)",
				tip: "Check stereo wideners, Haas delays, or inverted polarity — mono collapse may cancel energy."
			});
		} else if (widthDelta < -14.0) {
			notes.push({
				kind: "width",
				delta: widthDelta,
				severity: "info",
				headline: "Narrow stereo image (" + widthDelta.toFixed(0) + "% vs target)",
				tip: "Hard-pan guitars/percussion/keys or widen ambient returns while keeping kick/bass/vox centered."
			});
		} else if (widthDelta > 18.0) {
			notes.push({
				kind: "width",
				delta: widthDelta,
				severity: "warn",
				headline: "Super-wide stereo image (+" + widthDelta.toFixed(0) + "% vs target)",
				tip: "Re-check mono compatibility and rein in extreme side boosts or wide chorus."
			});
		}

		return {
			notes: notes.slice(0, 4),
			bandDeltas: deltas,
			crestDelta: crestDelta,
			widthDelta: widthDelta,
			phaseWarning: phaseWarning
		};
	}

	// ---- Progression, XP, Streaks & SM-2 Spaced Repetition ----
	function computeLevelFromXp(xp) {
		return 1 + Math.floor(Math.max(0, Number(xp) || 0) / 100);
	}

	function todayIsoDate(nowMs) {
		var d = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
		return d.toISOString().slice(0, 10);
	}

	function defaultProfile() {
		return {
			xp: 0,
			level: 1,
			streak: 0,
			bestStreak: 0,
			lastPracticeDate: null,
			mastery: {},
			missCounts: {},
			settings: {
				total: 0,
				correct: 0,
				masteryStats: {},
				srs: {},
				completedLessons: [],
				completedPitchLessons: [],
				difficulty: "pro"
			},
			total: 0,
			correct: 0,
			srs: {},
			completedLessons: [],
			completedPitchLessons: [],
			updatedAt: null
		};
	}

	function normalizeProfile(raw) {
		var base = defaultProfile();
		if (!raw || typeof raw !== "object") return base;
		var settings = raw.settings && typeof raw.settings === "object" ? Object.assign({}, base.settings, raw.settings) : Object.assign({}, base.settings);
		var xp = Math.max(0, Math.round(Number(raw.xp) || 0));
		var total = Math.max(0, Math.round(Number(raw.total !== undefined ? raw.total : settings.total) || 0));
		var correct = Math.max(0, Math.round(Number(raw.correct !== undefined ? raw.correct : settings.correct) || 0));
		var srs = (raw.srs && typeof raw.srs === "object") ? Object.assign({}, raw.srs)
			: ((settings.srs && typeof settings.srs === "object") ? Object.assign({}, settings.srs) : {});
		var completedLessons = Array.isArray(raw.completedLessons) ? raw.completedLessons.slice()
			: (Array.isArray(settings.completedLessons) ? settings.completedLessons.slice() : []);
		var completedPitchLessons = Array.isArray(raw.completedPitchLessons) ? raw.completedPitchLessons.slice()
			: (Array.isArray(settings.completedPitchLessons) ? settings.completedPitchLessons.slice() : []);
		var masteryStats = (settings.masteryStats && typeof settings.masteryStats === "object") ? Object.assign({}, settings.masteryStats) : {};
		settings.total = total;
		settings.correct = correct;
		settings.srs = srs;
		settings.masteryStats = masteryStats;
		settings.completedLessons = completedLessons;
		settings.completedPitchLessons = completedPitchLessons;

		return {
			xp: xp,
			level: computeLevelFromXp(xp),
			streak: Math.max(0, Math.round(Number(raw.streak) || 0)),
			bestStreak: Math.max(0, Math.round(Number(raw.bestStreak) || 0)),
			lastPracticeDate: typeof raw.lastPracticeDate === "string" ? raw.lastPracticeDate : null,
			mastery: (raw.mastery && typeof raw.mastery === "object") ? Object.assign({}, raw.mastery) : {},
			missCounts: (raw.missCounts && typeof raw.missCounts === "object") ? Object.assign({}, raw.missCounts) : {},
			settings: settings,
			total: total,
			correct: correct,
			srs: srs,
			completedLessons: completedLessons,
			completedPitchLessons: completedPitchLessons,
			updatedAt: raw.updatedAt || null
		};
	}

	function updateSrsCard(prevCard, correct, nowMs) {
		var ts = Number.isFinite(nowMs) ? nowMs : Date.now();
		var prev = prevCard && typeof prevCard === "object"
			? prevCard
			: { intervalDays: 0, ease: 2.5, dueAt: ts, reps: 0 };
		var ease = Number(prev.ease) || 2.5;
		var reps = Math.max(0, Math.round(Number(prev.reps) || 0));
		var intervalDays = Math.max(0, Number(prev.intervalDays) || 0);

		if (correct) {
			reps += 1;
			if (reps === 1) intervalDays = 1;
			else if (reps === 2) intervalDays = 3;
			else intervalDays = Math.max(1, Math.round(intervalDays * ease));
			ease = clamp(Number((ease + 0.08).toFixed(2)), 1.3, 3.0);
		} else {
			reps = 0;
			intervalDays = 0.5;
			ease = clamp(Number((ease - 0.2).toFixed(2)), 1.3, 3.0);
		}
		var dueAt = ts + Math.round(intervalDays * 86400000);
		return { intervalDays: intervalDays, ease: ease, dueAt: dueAt, reps: reps };
	}

	function recordAttempt(profile, attempt) {
		var p = normalizeProfile(profile);
		var a = attempt && typeof attempt === "object" ? attempt : {};
		var mode = String(a.mode || "freq");
		var skillKey = String(a.skillKey || mode);
		var correct = Boolean(a.correct);
		var nowMs = Number.isFinite(a.nowMs) ? a.nowMs : Date.now();
		var xpBonus = Number.isFinite(Number(a.xpBonus)) ? Math.max(0, Math.round(Number(a.xpBonus))) : null;
		var xpGain = xpBonus !== null ? xpBonus : (correct ? 10 : 2);

		p.xp += xpGain;
		p.level = computeLevelFromXp(p.xp);
		p.total += 1;
		if (correct) {
			p.correct += 1;
			p.streak += 1;
			if (p.streak > p.bestStreak) p.bestStreak = p.streak;
		} else {
			p.streak = 0;
		}
		p.lastPracticeDate = todayIsoDate(nowMs);

		// Track exact rolling mastery % per skill key (0..100).
		var stats = Object.assign({}, p.settings.masteryStats);
		var prevStat = stats[skillKey] && typeof stats[skillKey] === "object" ? stats[skillKey] : { c: 0, t: 0 };
		var nextStat = { c: prevStat.c + (correct ? 1 : 0), t: prevStat.t + 1 };
		stats[skillKey] = nextStat;
		p.mastery[skillKey] = Math.round((nextStat.c / Math.max(1, nextStat.t)) * 100);

		// Track weak-spot missCounts per ISO band on wrong freq answers.
		var bandFreq = a.bandFreq !== undefined ? a.bandFreq : (a.detail && a.detail.targetFreq);
		if (!correct && mode === "freq" && bandFreq !== undefined && bandFreq !== null) {
			var bKey = String(Math.round(Number(bandFreq)));
			p.missCounts[bKey] = (Number(p.missCounts[bKey]) || 0) + 1;
		}

		// Update SM-2 spaced repetition card
		var nextSrs = Object.assign({}, p.srs);
		nextSrs[skillKey] = updateSrsCard(nextSrs[skillKey], correct, nowMs);
		p.srs = nextSrs;

		p.settings.total = p.total;
		p.settings.correct = p.correct;
		p.settings.masteryStats = stats;
		p.settings.srs = nextSrs;
		p.updatedAt = new Date(nowMs).toISOString();

		// Emit coach_result event onto SF.bus for live Scorecard `ears` category
		if (SF.bus && typeof SF.bus.emit === "function") {
			var detailObj = (a.detail && typeof a.detail === "object") ? Object.assign({}, a.detail) : { text: String(a.detail || "") };
			if (detailObj.skillKey === undefined) detailObj.skillKey = skillKey;
			if (detailObj.xpGain === undefined) detailObj.xpGain = xpGain;
			var busPayload = {
				mode: mode,
				correct: correct,
				detail: detailObj
			};
			if (typeof detailObj.octErr === "number") busPayload.octErr = detailObj.octErr;
			if (typeof detailObj.centsErr === "number") busPayload.centsErr = detailObj.centsErr;
			SF.bus.emit("coach_result", busPayload);
		}

		return p;
	}

	function getDueSkills(profile, nowMs) {
		var p = normalizeProfile(profile);
		var ts = Number.isFinite(nowMs) ? nowMs : Date.now();
		var out = [];
		var keys = Object.keys(p.srs);
		for (var i = 0; i < keys.length; i++) {
			var k = keys[i];
			var card = p.srs[k];
			if (card && Number(card.dueAt) <= ts) {
				out.push({ skillKey: k, card: card });
			}
		}
		out.sort(function (a, b) { return a.card.dueAt - b.card.dueAt; });
		return out;
	}

	function toBackendProfilePayload(profile) {
		var p = normalizeProfile(profile);
		return {
			xp: p.xp,
			level: p.level,
			streak: p.streak,
			bestStreak: p.bestStreak,
			lastPracticeDate: p.lastPracticeDate,
			mastery: p.mastery,
			missCounts: p.missCounts,
			settings: p.settings
		};
	}

	function persistLocalProfile(profile) {
		var p = normalizeProfile(profile);
		if (SF.storage && typeof SF.storage.setJson === "function") {
			SF.storage.setJson(PROFILE_STORAGE_KEY, p);
		}
		return p;
	}

	async function loadProfile() {
		var local = (SF.storage && typeof SF.storage.getJson === "function")
			? SF.storage.getJson(PROFILE_STORAGE_KEY, null)
			: null;
		if (SF.api && typeof SF.api.json === "function") {
			try {
				var res = await SF.api.json("GET", "/api/coaching/profile");
				var remote = res && res.profile ? res.profile : res;
				if (remote && typeof remote === "object") {
					var normRemote = normalizeProfile(remote);
					var normLocal = normalizeProfile(local);
					// Prefer whichever has more recorded XP/attempts so offline practice isn't clobbered.
					var best = (normLocal.xp > normRemote.xp || normLocal.total > normRemote.total) ? normLocal : normRemote;
					persistLocalProfile(best);
					return best;
				}
			} catch {}
		}
		return normalizeProfile(local);
	}

	async function saveProfile(profile) {
		var p = persistLocalProfile(profile);
		var synced = false;
		if (SF.api && typeof SF.api.json === "function") {
			try {
				await SF.api.json("PUT", "/api/coaching/profile", toBackendProfilePayload(p));
				synced = true;
			} catch {}
		}
		return { profile: p, synced: synced };
	}

	async function logSession(session) {
		var s = Object.assign({ createdAt: new Date().toISOString() }, session && typeof session === "object" ? session : {});
		if (SF.storage && typeof SF.storage.getJson === "function" && typeof SF.storage.setJson === "function") {
			var cur = SF.storage.getJson(SESSIONS_STORAGE_KEY, []);
			var list = Array.isArray(cur) ? cur.slice() : [];
			list.unshift(s);
			SF.storage.setJson(SESSIONS_STORAGE_KEY, list.slice(0, MAX_LOCAL_SESSIONS));
		}
		var synced = false;
		var saved = s;
		if (SF.api && typeof SF.api.json === "function") {
			try {
				var res = await SF.api.json("POST", "/api/coaching/sessions", s);
				if (res && res.session) saved = res.session;
				synced = true;
			} catch {}
		}
		return { session: saved, synced: synced };
	}

	async function loadSessions(limit) {
		var lim = Number.isFinite(Number(limit)) ? Math.max(1, Math.round(Number(limit))) : 30;
		if (SF.api && typeof SF.api.json === "function") {
			try {
				var res = await SF.api.json("GET", "/api/coaching/sessions?limit=" + lim);
				if (res && Array.isArray(res.sessions)) return res.sessions;
			} catch {}
		}
		if (SF.storage && typeof SF.storage.getJson === "function") {
			var cur = SF.storage.getJson(SESSIONS_STORAGE_KEY, []);
			if (Array.isArray(cur)) return cur.slice(0, lim);
		}
		return [];
	}

	// Export onto SF.coach & SF.modules.coach
	C.SAMPLE_RATE = SAMPLE_RATE;
	C.PROFILE_STORAGE_KEY = PROFILE_STORAGE_KEY;
	C.SESSIONS_STORAGE_KEY = SESSIONS_STORAGE_KEY;
	C.CURRICULUM = CURRICULUM;
	// Mirror top-level constant aliases for ergonomic access
	C.ISO_BANDS = ISO_BANDS;
	C.BAND_MIX_ADVICE = BAND_MIX_ADVICE;
	C.RANGE_FOCUS_PRESETS = RANGE_FOCUS_PRESETS;
	C.DIFFICULTY_CONFIG = DIFFICULTY_CONFIG;
	C.STEM_DEFS = STEM_DEFS;
	C.DYNAMICS_PROFILES = DYNAMICS_PROFILES;
	C.SPATIAL_OPTIONS = SPATIAL_OPTIONS;
	C.ARTIFACT_OPTIONS = ARTIFACT_OPTIONS;
	C.CHROMATIC_NOTES = CHROMATIC_NOTES;
	C.INTERVAL_COACH_CUES = INTERVAL_COACH_CUES;
	C.GENRE_REF_CURVES = GENRE_REF_CURVES;
	C.COACH_STRUCTURED_LESSONS = COACH_STRUCTURED_LESSONS;
	C.COACH_GAIN_MODES = COACH_GAIN_MODES;
	C.SWEEP_MISSIONS = SWEEP_MISSIONS;
	C.COACH_PITCH_LESSONS = COACH_PITCH_LESSONS;
	C.RING_OUT_FREQS = RING_OUT_FREQS;

	C.dbToLinear = dbToLinear;
	C.linearToDb = linearToDb;
	C.formatFreq = formatFreq;
	C.noteToFreq = noteToFreq;
	C.freqToMidi = freqToMidi;
	C.midiToNoteLabel = midiToNoteLabel;
	C.findIsoBand = findIsoBand;
	C.nearestIsoBandForHz = nearestIsoBandForHz;
	C.sliderPosToHz = sliderPosToHz;
	C.hzToSliderPos = hzToSliderPos;
	C.octaveError = octaveError;
	C.centsError = centsError;

	C.applyDifficulty = applyDifficulty;
	C.getSweepConfig = getSweepConfig;
	C.createSweepRound = createSweepRound;
	C.getSweepHint = getSweepHint;
	C.gradeSweep = gradeSweep;
	C.createUnisonRound = createUnisonRound;
	C.getUnisonHint = getUnisonHint;
	C.gradeUnison = gradeUnison;
	C.gradeRingOut = gradeRingOut;

	C.buildEqCoachDiagnostic = buildEqCoachDiagnostic;
	C.buildNoteCoachDiagnostic = buildNoteCoachDiagnostic;
	C.isQuizGuessCorrect = isQuizGuessCorrect;
	C.buildWhyDiagnostic = buildWhyDiagnostic;
	C.getActiveFreqPool = getActiveFreqPool;
	C.nextQuizItem = nextQuizItem;

	C.averageRefProfiles = averageRefProfiles;
	C.buildRefCritique = buildRefCritique;

	C.computeLevelFromXp = computeLevelFromXp;
	C.defaultProfile = defaultProfile;
	C.normalizeProfile = normalizeProfile;
	C.updateSrsCard = updateSrsCard;
	C.recordAttempt = recordAttempt;
	C.getDueSkills = getDueSkills;
	C.toBackendProfilePayload = toBackendProfilePayload;
	C.loadProfile = loadProfile;
	C.saveProfile = saveProfile;
	C.logSession = logSession;
	C.loadSessions = loadSessions;

	SF.modules.coach = C;
})(SF.coach);
