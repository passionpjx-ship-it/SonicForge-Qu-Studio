// src_web/22_acousticsTransducers.js
// Microphone models (27 capsules: dynamic/condenser/ribbon/boundary/lavalier-headset/podium-gooseneck,
// freq-dependent polar, pressure-gradient proximity effect, FR, worn-position placement EQ &
// clothing-rustle factor) and speaker/PA models (10 cabinets: line/point/wedge/sub/column/fill,
// directivity narrowing, crossover lobing, thermal compression, room SPL) for SonicForge Qu Studio v2.2 (Contract C2).
var SF = globalThis.SF = globalThis.SF || {};
SF.acoustics = SF.acoustics || {};

(function (A) {
	"use strict";

	var BANDS = A.OCTAVE_BANDS || [63, 125, 250, 500, 1000, 2000, 4000, 8000];
	var DEFAULT_C = 343.4;

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function pt(hz, db) {
		return { hz: hz, db: db };
	}

	// 25 realistic microphone models (15 stage/studio + 10 Shure lavalier/headset/earset) with
	// datasheet-inspired FR, polar alpha, proximity specs, sensitivity, self-noise, and max SPL.
	// polarAlpha follows first-order pattern P(theta) = polarAlpha + (1 - polarAlpha) * cos(theta):
	//   omni=1.0, cardioid=0.5, supercardioid=0.37, hypercardioid=0.25, figure8=0.0
	var MICS = {
		sm58: {
			id: "sm58",
			name: "Shure SM58",
			type: "dynamic",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(40, -10), pt(63, -5.5), pt(100, -1.5), pt(200, 0), pt(500, 0), pt(1000, 0.5), pt(2000, 1.5), pt(4000, 4.0), pt(5500, 4.2), pt(8000, 1.5), pt(12000, -3.5), pt(16000, -10)],
			proximity: { refDistM: 0.5, maxDb: 11.5, cornerHz: 220, portDistM: 0.032 },
			sensitivityMvPa: 1.85,
			selfNoiseDbA: 22,
			maxSplDb: 150,
			hpfHintHz: 100
		},
		sm57: {
			id: "sm57",
			name: "Shure SM57",
			type: "dynamic",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(40, -9), pt(63, -5), pt(125, -1.0), pt(250, 0), pt(500, 0.5), pt(1000, 0.8), pt(2500, 2.2), pt(4500, 5.5), pt(6300, 4.0), pt(10000, -1.0), pt(15000, -8.5)],
			proximity: { refDistM: 0.5, maxDb: 11.0, cornerHz: 230, portDistM: 0.034 },
			sensitivityMvPa: 1.6,
			selfNoiseDbA: 23,
			maxSplDb: 152,
			hpfHintHz: 80
		},
		beta58a: {
			id: "beta58a",
			name: "Shure Beta 58A",
			type: "dynamic",
			pattern: "supercardioid",
			polarAlpha: 0.37,
			fr: [pt(50, -7), pt(80, -2.5), pt(160, 0), pt(500, -0.5), pt(1000, 0.5), pt(3000, 2.5), pt(4500, 4.5), pt(8000, 3.0), pt(12000, 1.0), pt(16000, -4.5)],
			proximity: { refDistM: 0.5, maxDb: 12.5, cornerHz: 230, portDistM: 0.030 },
			sensitivityMvPa: 2.66,
			selfNoiseDbA: 20,
			maxSplDb: 150,
			hpfHintHz: 110
		},
		audix_om7: {
			id: "audix_om7",
			name: "Audix OM7",
			type: "dynamic",
			pattern: "hypercardioid",
			polarAlpha: 0.25,
			fr: [pt(48, -8), pt(80, -2.0), pt(160, 0.5), pt(350, -1.0), pt(1000, 0.0), pt(2500, 2.5), pt(5000, 4.2), pt(10000, 1.5), pt(16000, -5.0)],
			proximity: { refDistM: 0.5, maxDb: 13.0, cornerHz: 240, portDistM: 0.030 },
			sensitivityMvPa: 0.8,
			selfNoiseDbA: 25,
			maxSplDb: 144,
			hpfHintHz: 120
		},
		beta52a: {
			id: "beta52a",
			name: "Shure Beta 52A (Kick)",
			type: "dynamic",
			pattern: "supercardioid",
			polarAlpha: 0.37,
			fr: [pt(20, -4), pt(40, 1.0), pt(63, 4.2), pt(100, 2.8), pt(250, -2.5), pt(500, -4.0), pt(1000, -2.0), pt(2500, 1.5), pt(4000, 4.5), pt(8000, -1.5), pt(12000, -9)],
			proximity: { refDistM: 0.5, maxDb: 10.5, cornerHz: 160, portDistM: 0.045 },
			sensitivityMvPa: 0.63,
			selfNoiseDbA: 26,
			maxSplDb: 174,
			hpfHintHz: 35
		},
		e604: {
			id: "e604",
			name: "Sennheiser e604 (Tom/Snare)",
			type: "dynamic",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(40, -5.5), pt(80, 1.0), pt(160, 0.5), pt(400, -1.5), pt(1000, 0), pt(3000, 2.0), pt(5000, 3.8), pt(10000, 1.2), pt(16000, -4.0)],
			proximity: { refDistM: 0.5, maxDb: 10.5, cornerHz: 210, portDistM: 0.032 },
			sensitivityMvPa: 1.8,
			selfNoiseDbA: 22,
			maxSplDb: 160,
			hpfHintHz: 60
		},
		md421: {
			id: "md421",
			name: "Sennheiser MD 421-II",
			type: "dynamic",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(30, -6.5), pt(63, -1.5), pt(125, 0.2), pt(350, 0), pt(1000, 0.3), pt(2500, 1.2), pt(5000, 3.6), pt(8000, 2.4), pt(14000, -2.5), pt(18000, -6.0)],
			proximity: { refDistM: 0.5, maxDb: 11.0, cornerHz: 200, portDistM: 0.036 },
			sensitivityMvPa: 2.0,
			selfNoiseDbA: 21,
			maxSplDb: 160,
			hpfHintHz: 70
		},
		sm7b: {
			id: "sm7b",
			name: "Shure SM7B",
			type: "dynamic",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(50, -3.5), pt(80, -0.5), pt(160, 0.5), pt(500, 0), pt(1200, 0.2), pt(3000, 1.2), pt(5000, 0.8), pt(10000, -1.0), pt(16000, -5.0)],
			proximity: { refDistM: 0.5, maxDb: 11.0, cornerHz: 210, portDistM: 0.038 },
			sensitivityMvPa: 1.12,
			selfNoiseDbA: 21,
			maxSplDb: 180,
			hpfHintHz: 80
		},
		c414_cardioid: {
			id: "c414_cardioid",
			name: "AKG C414 XLII (Cardioid)",
			type: "condenser",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(20, -1.5), pt(40, -0.4), pt(100, 0), pt(500, 0), pt(1000, 0), pt(3500, 1.0), pt(6000, 2.2), pt(10000, 2.8), pt(16000, 1.2), pt(20000, -1.0)],
			proximity: { refDistM: 0.5, maxDb: 11.5, cornerHz: 210, portDistM: 0.032 },
			sensitivityMvPa: 23.0,
			selfNoiseDbA: 6,
			maxSplDb: 140,
			hpfHintHz: 80
		},
		c414_omni: {
			id: "c414_omni",
			name: "AKG C414 XLII (Omni)",
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -0.8), pt(63, 0), pt(250, 0), pt(1000, 0), pt(4000, 0.8), pt(8000, 1.5), pt(14000, 0.8), pt(20000, -1.2)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.030 },
			sensitivityMvPa: 23.0,
			selfNoiseDbA: 6,
			maxSplDb: 140,
			hpfHintHz: 40
		},
		c414_fig8: {
			id: "c414_fig8",
			name: "AKG C414 XLII (Figure-8)",
			type: "condenser",
			pattern: "figure8",
			polarAlpha: 0.0,
			fr: [pt(20, -2.0), pt(63, -0.5), pt(250, 0), pt(1000, 0), pt(4000, 1.2), pt(8000, 2.0), pt(16000, 0.2), pt(20000, -2.0)],
			proximity: { refDistM: 0.6, maxDb: 16.0, cornerHz: 250, portDistM: 0.028 },
			sensitivityMvPa: 23.0,
			selfNoiseDbA: 7,
			maxSplDb: 140,
			hpfHintHz: 80
		},
		u87_cardioid: {
			id: "u87_cardioid",
			name: "Neumann U 87 Ai (Cardioid)",
			type: "condenser",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(20, -2.5), pt(50, -0.4), pt(125, 0), pt(500, 0), pt(1500, 0.3), pt(4000, 1.0), pt(8000, 2.0), pt(12000, 1.6), pt(18000, -1.5)],
			proximity: { refDistM: 0.5, maxDb: 11.0, cornerHz: 200, portDistM: 0.033 },
			sensitivityMvPa: 28.0,
			selfNoiseDbA: 12,
			maxSplDb: 127,
			hpfHintHz: 80
		},
		km184: {
			id: "km184",
			name: "Neumann KM 184 (SDC)",
			type: "condenser",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(20, -1.5), pt(63, -0.2), pt(250, 0), pt(1000, 0), pt(4000, 0.2), pt(9000, 2.0), pt(12000, 2.2), pt(18000, 0.5)],
			proximity: { refDistM: 0.5, maxDb: 10.5, cornerHz: 210, portDistM: 0.032 },
			sensitivityMvPa: 15.0,
			selfNoiseDbA: 13,
			maxSplDb: 138,
			hpfHintHz: 80
		},
		r121: {
			id: "r121",
			name: "Royer R-121 (Ribbon)",
			type: "ribbon",
			pattern: "figure8",
			polarAlpha: 0.0,
			fr: [pt(30, -1.5), pt(63, 0.5), pt(160, 0.8), pt(500, 0.3), pt(1000, 0), pt(3000, -0.8), pt(6000, -1.8), pt(10000, -3.5), pt(15000, -7.0)],
			proximity: { refDistM: 0.6, maxDb: 16.5, cornerHz: 260, portDistM: 0.026 },
			sensitivityMvPa: 2.0,
			selfNoiseDbA: 18,
			maxSplDb: 135,
			hpfHintHz: 60
		},
		pzm_boundary: {
			id: "pzm_boundary",
			name: "Crown PZM-30D (Boundary)",
			type: "boundary",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -2.0), pt(63, 0), pt(250, 0.2), pt(1000, 0), pt(4000, 0.5), pt(8000, 1.8), pt(14000, 1.0), pt(18000, -1.5)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.030 },
			sensitivityMvPa: 7.0,
			selfNoiseDbA: 20,
			maxSplDb: 150,
			hpfHintHz: 60
		},
		// Shure Lavalier, Headset & Earset Microphones (verified against Shure datasheets / user guides).
		// Characteristic worn shaping: chest-worn lavs carry a mild sternum LF bump (~180-250 Hz),
		// HF speech-presence lift (~3-8 kHz) to counter chin shadowing, and sub-100 Hz rumble roll-off.
		// Omni pressure capsules have zero proximity effect (maxDb: 0); directional lavs have limited proximity.
		shure_mx150: {
			id: "shure_mx150",
			name: "Shure MX150B/O (Omni Lav/Headset)",
			model: "MX150B/O-TQG",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.35,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -3.5), pt(50, -1.8), pt(100, -0.4), pt(200, 1.8), pt(300, 0.8), pt(600, -0.2), pt(1000, 0.0), pt(2000, 0.5), pt(4000, 2.2), pt(6000, 3.0), pt(10000, 2.4), pt(16000, 0.5), pt(20000, -1.5)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.015 },
			sensitivityMvPa: 4.5,
			selfNoiseDbA: 34.0,
			maxSplDb: 143.0,
			hpfHintHz: 100
		},
		shure_mx150c: {
			id: "shure_mx150c",
			name: "Shure MX150B/C (Cardioid Lav)",
			model: "MX150B/C-TQG",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.55,
			type: "condenser",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(20, -5.0), pt(50, -2.5), pt(100, -0.6), pt(200, 1.6), pt(300, 0.7), pt(600, -0.3), pt(1000, 0.0), pt(2000, 0.8), pt(4000, 3.2), pt(6000, 4.2), pt(10000, 2.6), pt(16000, -0.8), pt(20000, -3.0)],
			proximity: { refDistM: 0.5, maxDb: 6.5, cornerHz: 240, portDistM: 0.018 },
			sensitivityMvPa: 3.0,
			selfNoiseDbA: 36.5,
			maxSplDb: 147.5,
			hpfHintHz: 120
		},
		shure_mx153: {
			id: "shure_mx153",
			name: "Shure MX153T/O (Omni Earset)",
			model: "MX153T/O-TQG",
			category: "lavalier",
			worn: true,
			wornPosition: "ear",
			clothingRustle: 0.15,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -2.8), pt(50, -1.0), pt(100, -0.1), pt(250, 0.0), pt(600, 0.0), pt(1000, 0.0), pt(2500, 1.0), pt(4500, 2.8), pt(7000, 3.5), pt(12000, 2.0), pt(16000, 0.2), pt(20000, -1.5)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.012 },
			sensitivityMvPa: 9.0,
			selfNoiseDbA: 34.0,
			maxSplDb: 107.0,
			hpfHintHz: 100
		},
		shure_wl93: {
			id: "shure_wl93",
			name: "Shure WL93 (Omni Sub-Mini Lav)",
			model: "WL93",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.45,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(50, -5.5), pt(80, -2.5), pt(120, -0.5), pt(200, 1.8), pt(320, 0.7), pt(630, -0.3), pt(1000, 0.0), pt(2500, 1.5), pt(5000, 4.2), pt(8000, 4.8), pt(12000, 2.2), pt(16000, -0.5), pt(20000, -3.0)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.015 },
			sensitivityMvPa: 13.0,
			selfNoiseDbA: 18.0,
			maxSplDb: 120.0,
			hpfHintHz: 120
		},
		shure_wl183: {
			id: "shure_wl183",
			name: "Shure WL183 (Omni Lav)",
			model: "WL183",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.40,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(50, -4.5), pt(80, -2.0), pt(125, -0.2), pt(220, 1.8), pt(350, 0.6), pt(630, -0.2), pt(1000, 0.0), pt(2500, 1.2), pt(4500, 3.5), pt(6300, 3.2), pt(10000, 1.5), pt(14000, -1.5), pt(17000, -4.0)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.018 },
			sensitivityMvPa: 10.0,
			selfNoiseDbA: 22.5,
			maxSplDb: 125.0,
			hpfHintHz: 100
		},
		shure_wl184: {
			id: "shure_wl184",
			name: "Shure WL184 (Supercardioid Lav)",
			model: "WL184",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.70,
			type: "condenser",
			pattern: "supercardioid",
			polarAlpha: 0.37,
			fr: [pt(50, -6.0), pt(80, -2.8), pt(125, -0.6), pt(220, 1.5), pt(350, 0.4), pt(630, -0.4), pt(1000, 0.0), pt(2500, 1.5), pt(4500, 4.0), pt(6300, 3.6), pt(10000, 1.2), pt(14000, -2.0), pt(17000, -5.0)],
			proximity: { refDistM: 0.5, maxDb: 7.5, cornerHz: 250, portDistM: 0.018 },
			sensitivityMvPa: 5.96,
			selfNoiseDbA: 27.0,
			maxSplDb: 129.5,
			hpfHintHz: 140
		},
		shure_wl185: {
			id: "shure_wl185",
			name: "Shure WL185 (Cardioid Lav)",
			model: "WL185",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.62,
			type: "condenser",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(50, -5.2), pt(80, -2.2), pt(125, -0.4), pt(220, 1.8), pt(350, 0.6), pt(630, -0.3), pt(1000, 0.0), pt(2500, 1.4), pt(4500, 3.8), pt(6300, 3.4), pt(10000, 1.0), pt(14000, -2.0), pt(17000, -4.5)],
			proximity: { refDistM: 0.5, maxDb: 6.5, cornerHz: 240, portDistM: 0.018 },
			sensitivityMvPa: 5.31,
			selfNoiseDbA: 28.0,
			maxSplDb: 130.5,
			hpfHintHz: 125
		},
		shure_tl47: {
			id: "shure_tl47",
			name: "Shure TwinPlex TL47 (Omni Lav, Natural)",
			model: "TL47",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.22,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -1.8), pt(50, -0.6), pt(100, 0.0), pt(200, 1.2), pt(320, 0.5), pt(630, 0.0), pt(1000, 0.0), pt(2500, 0.4), pt(5000, 1.2), pt(8000, 1.5), pt(12000, 1.2), pt(16000, 0.5), pt(20000, -0.8)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.012 },
			sensitivityMvPa: 5.62,
			selfNoiseDbA: 24.5,
			maxSplDb: 142.0,
			hpfHintHz: 80
		},
		shure_tl48: {
			id: "shure_tl48",
			name: "Shure TwinPlex TL48 (Omni Lav, Speech)",
			model: "TL48",
			category: "lavalier",
			worn: true,
			wornPosition: "chest",
			clothingRustle: 0.22,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -2.5), pt(50, -1.2), pt(100, -0.2), pt(200, 1.5), pt(320, 0.6), pt(630, -0.2), pt(1000, 0.2), pt(2500, 2.0), pt(4500, 4.0), pt(7000, 4.4), pt(10000, 3.0), pt(16000, 0.8), pt(20000, -1.2)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.012 },
			sensitivityMvPa: 5.62,
			selfNoiseDbA: 24.5,
			maxSplDb: 142.0,
			hpfHintHz: 100
		},
		shure_tl45: {
			id: "shure_tl45",
			name: "Shure TwinPlex TL45 (Omni Sub-Mini 1.1mm)",
			model: "TL45",
			category: "lavalier",
			worn: true,
			wornPosition: "forehead",
			clothingRustle: 0.18,
			type: "condenser",
			pattern: "omni",
			polarAlpha: 1.0,
			fr: [pt(20, -1.8), pt(50, -0.5), pt(100, 0.0), pt(250, 0.2), pt(630, 0.0), pt(1000, 0.0), pt(3000, 0.6), pt(6000, 1.8), pt(10000, 2.0), pt(16000, 0.8), pt(20000, -0.8)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0.010 },
			sensitivityMvPa: 5.62,
			selfNoiseDbA: 24.5,
			maxSplDb: 142.0,
			hpfHintHz: 80
		},
		// Shure Microflex Push-to-Talk Podium Gooseneck Condenser Microphones (MX412D/C, MX418D/S).
		shure_mx412d: {
			id: "shure_mx412d",
			name: "Shure MX412D/C (PTT Podium Gooseneck)",
			model: "MX412D/C",
			category: "podium",
			pushToTalk: true,
			podium: true,
			gooseneck: true,
			phantom: true,
			worn: false,
			type: "condenser",
			pattern: "cardioid",
			polarAlpha: 0.50,
			fr: [pt(40, -6.5), pt(50, -4.5), pt(80, -1.8), pt(125, -0.3), pt(250, 0.0), pt(500, 0.0), pt(1000, 0.0), pt(2000, 1.0), pt(4000, 3.2), pt(5500, 3.8), pt(8000, 2.2), pt(12000, -0.5), pt(17000, -4.0)],
			proximity: { refDistM: 0.5, maxDb: 7.0, cornerHz: 220, portDistM: 0.020 },
			sensitivityMvPa: 17.8,
			selfNoiseDbA: 28.0,
			maxSplDb: 124.0,
			hpfHintHz: 120
		},
		shure_mx418d: {
			id: "shure_mx418d",
			name: "Shure MX418D/S (PTT Podium Supercardioid)",
			model: "MX418D/S",
			category: "podium",
			pushToTalk: true,
			podium: true,
			gooseneck: true,
			phantom: true,
			worn: false,
			type: "condenser",
			pattern: "supercardioid",
			polarAlpha: 0.37,
			fr: [pt(40, -7.5), pt(50, -5.0), pt(80, -2.0), pt(125, -0.4), pt(250, 0.0), pt(500, 0.0), pt(1000, 0.0), pt(2000, 1.2), pt(4000, 3.6), pt(5500, 4.3), pt(8000, 2.6), pt(12000, -0.4), pt(17000, -4.2)],
			proximity: { refDistM: 0.5, maxDb: 8.5, cornerHz: 230, portDistM: 0.020 },
			sensitivityMvPa: 17.8,
			selfNoiseDbA: 28.0,
			maxSplDb: 124.0,
			hpfHintHz: 140
		},
		// Closed-loop electrical (non-microphone) inputs: zero acoustic pickup, flat FR, no proximity,
		// excluded from acoustic feedback loops, NOM open-mic counts, and stage bleed.
		direct_line: {
			id: "direct_line",
			name: "Direct Line / Laptop (Closed Loop)",
			type: "line",
			pattern: "direct",
			acousticPickup: false,
			isMicrophone: false,
			polarAlpha: 0,
			fr: [pt(20, 0), pt(1000, 0), pt(20000, 0)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0 },
			sensitivityMvPa: 0,
			selfNoiseDbA: 0,
			maxSplDb: 200,
			hpfHintHz: 20
		},
		di_box: {
			id: "di_box",
			name: "Active DI Box (Direct — No Feedback)",
			type: "di",
			pattern: "direct",
			acousticPickup: false,
			isMicrophone: false,
			polarAlpha: 0,
			fr: [pt(20, 0), pt(1000, 0), pt(20000, 0)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0 },
			sensitivityMvPa: 0,
			selfNoiseDbA: 0,
			maxSplDb: 200,
			hpfHintHz: 30
		},
		playback_stereo: {
			id: "playback_stereo",
			name: "Playback / Video Feed (Closed Loop)",
			type: "line",
			pattern: "direct",
			acousticPickup: false,
			isMicrophone: false,
			polarAlpha: 0,
			fr: [pt(20, 0), pt(1000, 0), pt(20000, 0)],
			proximity: { refDistM: 0.5, maxDb: 0, cornerHz: 100, portDistM: 0 },
			sensitivityMvPa: 0,
			selfNoiseDbA: 0,
			maxSplDb: 200,
			hpfHintHz: 20
		}
	};

	// Grouped catalog metadata so UIs (dropdown optgroups) and show templates can reference IDs by category.
	var MIC_CATEGORIES = {
		lavalier: {
			id: "lavalier",
			label: "Shure Lavalier & Headset",
			ids: [
				"shure_mx150", "shure_mx150c", "shure_mx153",
				"shure_wl93", "shure_wl183", "shure_wl184", "shure_wl185",
				"shure_tl47", "shure_tl48", "shure_tl45"
			]
		},
		podium: {
			id: "podium",
			label: "Shure Push-to-Talk Podium",
			ids: ["shure_mx412d", "shure_mx418d"]
		},
		dynamic: {
			id: "dynamic",
			label: "Dynamic Stage & Instrument",
			ids: ["sm58", "sm57", "beta58a", "audix_om7", "beta52a", "e604", "md421", "sm7b"]
		},
		condenser: {
			id: "condenser",
			label: "Studio & Overhead Condenser",
			ids: ["c414_cardioid", "c414_omni", "c414_fig8", "u87_cardioid", "km184"]
		},
		ribbon: {
			id: "ribbon",
			label: "Ribbon",
			ids: ["r121"]
		},
		boundary: {
			id: "boundary",
			label: "Boundary",
			ids: ["pzm_boundary"]
		},
		closed_loop_line: {
			id: "closed_loop_line",
			label: "Direct Line / DI / Laptop (Closed Loop — No Feedback)",
			ids: ["direct_line", "di_box", "playback_stereo"]
		}
	};

	// Physical placement geometry (relative to talker mouth at {x, y, z}, facing +z when facingAz=0),
	// acoustic placement EQ (chest-cavity LF resonance + chin-shadow HF loss), and rustle multiplier.
	var WORN_POSITIONS = {
		chest: {
			id: "chest",
			label: "Sternum / Chest",
			offset: { x: 0.0, y: -0.22, z: 0.08 },
			sourceDistM: 0.234,
			rustleFactor: 1.0,
			eq: [pt(40, -2.0), pt(80, -0.8), pt(160, 1.8), pt(220, 2.4), pt(320, 1.2), pt(600, -0.4), pt(1000, 0.0), pt(2000, -1.2), pt(3500, -2.8), pt(5000, -3.5), pt(8000, -4.5), pt(12000, -5.5), pt(16000, -6.5)]
		},
		collar: {
			id: "collar",
			label: "Collar / Lapel",
			offset: { x: 0.07, y: -0.15, z: 0.06 },
			sourceDistM: 0.176,
			rustleFactor: 0.85,
			eq: [pt(40, -1.5), pt(80, -0.5), pt(160, 0.9), pt(240, 1.2), pt(400, 0.3), pt(1000, 0.0), pt(2500, -1.2), pt(4500, -2.2), pt(8000, -3.0), pt(12000, -4.0), pt(16000, -4.8)]
		},
		forehead: {
			id: "forehead",
			label: "Forehead / Hairline",
			offset: { x: 0.0, y: 0.11, z: 0.05 },
			sourceDistM: 0.121,
			rustleFactor: 0.35,
			eq: [pt(40, 0.0), pt(100, 0.0), pt(250, 0.2), pt(1000, 0.0), pt(3000, -0.8), pt(6000, -1.8), pt(10000, -2.5), pt(16000, -3.2)]
		},
		ear: {
			id: "ear",
			label: "Earset / Cheek",
			offset: { x: 0.08, y: -0.02, z: 0.06 },
			sourceDistM: 0.102,
			rustleFactor: 0.25,
			eq: [pt(40, 0.0), pt(100, 0.0), pt(250, 0.0), pt(1000, 0.0), pt(3000, 0.5), pt(6000, 0.3), pt(12000, -0.5), pt(16000, -1.0)]
		},
		headset: {
			id: "headset",
			label: "Headset Boom",
			offset: { x: 0.06, y: -0.03, z: 0.05 },
			sourceDistM: 0.084,
			rustleFactor: 0.20,
			eq: [pt(40, 0.0), pt(100, 0.0), pt(250, 0.0), pt(1000, 0.0), pt(3000, 0.6), pt(6000, 0.4), pt(12000, -0.4), pt(16000, -0.8)]
		}
	};
	// Alias "sternum" -> chest placement entry so callers can address either key cleanly.
	WORN_POSITIONS.sternum = WORN_POSITIONS.chest;

	function resolveWornPositionKey(posKey) {
		var k = String(posKey || "chest").toLowerCase().trim();
		if (k === "sternum" || k === "chest") return "chest";
		if (k === "collar" || k === "lapel" || k === "tie") return "collar";
		if (k === "forehead" || k === "hairline" || k === "wig") return "forehead";
		if (k === "ear" || k === "earset" || k === "cheek") return "ear";
		if (k === "headset" || k === "boom") return "headset";
		return "chest";
	}

	function wornPlacementEqDb(position, freqsHz) {
		var model = WORN_POSITIONS[resolveWornPositionKey(position)];
		var freqs = freqsHz && freqsHz.length ? freqsHz : BANDS;
		var out = new Float32Array(freqs.length);
		for (var i = 0; i < freqs.length; i++) {
			out[i] = A.interpPointsDb(model.eq, Math.max(20, freqs[i]));
		}
		return out;
	}

	// Relative EQ delta when placing a mic at targetPosition instead of its calibrated default wornPosition.
	// Prevents double-counting chest resonance when a chest-voiced lav is queried at its default sternum spot.
	function wornPlacementDeltaDb(micId, targetPosition, freqHz) {
		var mic = getMic(micId);
		if (!targetPosition) return 0;
		var tgtModel = WORN_POSITIONS[resolveWornPositionKey(targetPosition)];
		var f = Math.max(20, Number(freqHz) || 1000);
		var tgtDb = A.interpPointsDb(tgtModel.eq, f);
		if (!mic.worn) return tgtDb;
		var baseModel = WORN_POSITIONS[resolveWornPositionKey(mic.wornPosition || "chest")];
		return tgtDb - A.interpPointsDb(baseModel.eq, f);
	}

	function micClothingRustle(micId, opts) {
		var mic = getMic(micId);
		var o = opts && typeof opts === "object" ? opts : {};
		var base = typeof mic.clothingRustle === "number" && Number.isFinite(mic.clothingRustle) ? clamp(mic.clothingRustle, 0, 1) : 0;
		var posKey = resolveWornPositionKey(o.wornPosition || mic.wornPosition || "chest");
		var model = WORN_POSITIONS[posKey];
		var factor = mic.worn ? clamp(base * model.rustleFactor, 0, 1) : 0;
		// Approximate equivalent broadband handling/clothing rustle noise contribution in dBA when worn on moving talent.
		var rustleDbA = factor > 0 ? Number((18 + factor * 24).toFixed(1)) : 0;
		return {
			micId: mic.id,
			worn: Boolean(mic.worn),
			wornPosition: mic.worn ? posKey : "stand",
			baseFactor: Number(base.toFixed(3)),
			factor: Number(factor.toFixed(3)),
			rustleDbA: rustleDbA
		};
	}

	// Computes default 3D mic position and aim ({az, el}) for a worn mic relative to talkerPos (mouth {x, y, z}).
	// World basis matches 21_acousticsRoom.js: az=0 -> +z (audience), az=90 -> +x, az=180 -> -z, el=+up.
	function wornMicDefaults(micId, talkerPos, opts) {
		var mic = getMic(micId);
		var o = opts && typeof opts === "object" ? opts : {};
		var tp = talkerPos && typeof talkerPos === "object" ? talkerPos : {};
		var tx = typeof tp.x === "number" && Number.isFinite(tp.x) ? tp.x : 0;
		var ty = typeof tp.y === "number" && Number.isFinite(tp.y) ? tp.y : 1.60;
		var tz = typeof tp.z === "number" && Number.isFinite(tp.z) ? tp.z : -4.0;
		var facingAz = typeof o.facingAz === "number" && Number.isFinite(o.facingAz)
			? o.facingAz
			: (typeof tp.az === "number" && Number.isFinite(tp.az) ? tp.az : 0);
		var rad = (facingAz * Math.PI) / 180;
		var cosA = Math.cos(rad);
		var sinA = Math.sin(rad);

		var rawPos = o.wornPosition || mic.wornPosition || "chest";
		var posKey = resolveWornPositionKey(rawPos);
		var isWorn = Boolean(mic.worn) || Boolean(o.wornPosition);
		var model = isWorn ? WORN_POSITIONS[posKey] : null;
		var off = model ? model.offset : { x: 0, y: 0, z: 0.06 };
		var mx = tx + off.x * cosA + off.z * sinA;
		var my = ty + off.y;
		var mz = tz - off.x * sinA + off.z * cosA;

		var dx = tx - mx;
		var dy = ty - my;
		var dz = tz - mz;
		var horiz = Math.sqrt(dx * dx + dz * dz);
		var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
		var az = (Math.atan2(dx, dz) * 180) / Math.PI;
		az = ((az % 360) + 360) % 360;
		var el = (Math.atan2(dy, horiz) * 180) / Math.PI;

		var pos = { x: Number(mx.toFixed(3)), y: Number(my.toFixed(3)), z: Number(mz.toFixed(3)) };
		var aim = { az: Number(az.toFixed(1)), el: Number(el.toFixed(1)) };
		var rustle = micClothingRustle(mic.id, { wornPosition: posKey });

		var placementBandsDb = {};
		var eqBands = [125, 250, 500, 1000, 2000, 4000, 8000];
		for (var i = 0; i < eqBands.length; i++) {
			var f = eqBands[i];
			placementBandsDb[f] = model ? Number(A.interpPointsDb(model.eq, f).toFixed(2)) : 0;
		}

		return {
			micId: mic.id,
			worn: isWorn,
			wornPosition: isWorn ? posKey : "stand",
			pos: pos,
			position: { x: pos.x, y: pos.y, z: pos.z },
			aim: aim,
			aimDeg: { az: aim.az, el: aim.el },
			sourceDistM: Number(Math.max(0.03, dist).toFixed(3)),
			clothingRustle: rustle.factor,
			rustleDbA: rustle.rustleDbA,
			placementBandsDb: placementBandsDb
		};
	}

	// Computes default 3D capsule position (lectern gooseneck height y=1.35m) and aim ({az, el})
	// pointed toward the talker's mouth behind the podium.
	function podiumMicDefaults(micId, podiumPos, opts) {
		var mic = getMic(micId);
		var o = opts && typeof opts === "object" ? opts : {};
		var pp = podiumPos && typeof podiumPos === "object" ? podiumPos : {};
		var px = typeof pp.x === "number" && Number.isFinite(pp.x) ? pp.x : 0;
		var py = 1.35;
		var pz = typeof pp.z === "number" && Number.isFinite(pp.z) ? pp.z : -3.5;
		var facingAz = typeof o.facingAz === "number" && Number.isFinite(o.facingAz)
			? o.facingAz
			: (typeof pp.az === "number" && Number.isFinite(pp.az) ? pp.az : 0);
		var rad = (facingAz * Math.PI) / 180;
		var cosA = Math.cos(rad);
		var sinA = Math.sin(rad);

		var tp = o.talkerPos && typeof o.talkerPos === "object" ? o.talkerPos : null;
		var tx = tp && typeof tp.x === "number" && Number.isFinite(tp.x) ? tp.x : (px - 0.32 * sinA);
		var ty = tp && typeof tp.y === "number" && Number.isFinite(tp.y) ? tp.y : 1.60;
		var tz = tp && typeof tp.z === "number" && Number.isFinite(tp.z) ? tp.z : (pz - 0.32 * cosA);

		var dx = tx - px;
		var dy = ty - py;
		var dz = tz - pz;
		var horiz = Math.sqrt(dx * dx + dz * dz);
		var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
		var az = (Math.atan2(dx, dz) * 180) / Math.PI;
		az = ((az % 360) + 360) % 360;
		var el = (Math.atan2(dy, horiz) * 180) / Math.PI;

		var pos = { x: Number(px.toFixed(3)), y: Number(py.toFixed(3)), z: Number(pz.toFixed(3)) };
		var aim = { az: Number(az.toFixed(1)), el: Number(el.toFixed(1)) };

		return {
			micId: mic.id,
			category: "podium",
			pushToTalk: Boolean(mic.pushToTalk !== undefined ? mic.pushToTalk : true),
			podium: true,
			gooseneck: Boolean(mic.gooseneck !== undefined ? mic.gooseneck : true),
			phantom: Boolean(mic.phantom !== undefined ? mic.phantom : true),
			worn: false,
			pos: pos,
			position: { x: pos.x, y: pos.y, z: pos.z },
			aim: aim,
			aimDeg: { az: aim.az, el: aim.el },
			talkerPos: { x: Number(tx.toFixed(3)), y: Number(ty.toFixed(3)), z: Number(tz.toFixed(3)) },
			sourceDistM: Number(Math.max(0.05, dist).toFixed(3)),
			hpfHintHz: mic.hpfHintHz || 120
		};
	}

	var CLOSED_LOOP_NAME_RE = /\b(laptop|playback|walk-?in|video|tracks?|line\s*in|direct\s*line|aux\s*in|usb|mp3|ipad)\b/i;

	function isClosedLoopInput(micIdOrSpec, strip) {
		if (strip && (strip.closedLoop === true || strip.inputType === "line" || strip.inputType === "di" || strip.acousticPickup === false)) {
			return true;
		}
		var micSpec = null;
		var hasMicId = false;
		if (micIdOrSpec && typeof micIdOrSpec === "object") {
			micSpec = micIdOrSpec;
			hasMicId = true;
		} else if (typeof micIdOrSpec === "string" && micIdOrSpec.trim()) {
			micSpec = MICS[micIdOrSpec.trim()] || null;
			hasMicId = true;
		}
		if (micSpec && (micSpec.acousticPickup === false || micSpec.isMicrophone === false || micSpec.type === "line" || micSpec.type === "di" || micSpec.pattern === "direct")) {
			return true;
		}
		if (!hasMicId && strip) {
			var label = [strip.name, strip.roleNote, strip.sourceNote].filter(Boolean).join(" ");
			if (label && CLOSED_LOOP_NAME_RE.test(label)) return true;
		}
		return false;
	}

	function getMic(id) {
		if (id && typeof id === "object" && id.fr) return id;
		return MICS[id] || MICS.sm58;
	}

	function micPolarDbAtFreq(mic, angleDeg, freqHz) {
		if (mic && isClosedLoopInput(mic)) return 0;
		var rad = Math.abs((Number(angleDeg) || 0) * Math.PI / 180);
		if (rad > Math.PI) rad = Math.abs(((rad + Math.PI) % (2 * Math.PI)) - Math.PI);
		var alpha0 = mic.polarAlpha;
		if (alpha0 >= 0.999) {
			// Pressure omni: tiny HF body diffraction at extreme rear angle
			if (freqHz > 2000 && rad > 0.5) {
				var hfDark = Math.pow(Math.sin(rad * 0.5), 1.4) * Math.log2(freqHz / 2000) * (mic.type === "boundary" ? 0.8 : 1.1);
				return -Math.min(5.0, hfDark);
			}
			return 0;
		}
		// Directional mics lose some pattern control at very low freqs (except pure fig-8 ribbons)
		var lfBroaden = mic.pattern === "figure8" ? 0.0 : (1 - alpha0) * 0.28 * Math.exp(-freqHz / 160);
		var alphaEff = clamp(alpha0 + lfBroaden, 0, 1);
		var raw = Math.abs(alphaEff + (1 - alphaEff) * Math.cos(rad));
		// Physical capsule rear leakage floor (-22..-26 dB at mid/high freqs, looser at LF)
		var minFloor = freqHz < 125 ? 0.14 : freqHz < 400 ? 0.08 : 0.055;
		var mag = Math.sqrt(raw * raw + minFloor * minFloor) / Math.sqrt(1 + minFloor * minFloor);
		var db = 20 * Math.log10(Math.max(0.02, mag));
		// Frequency-dependent off-axis darkening above 1.5 kHz
		if (freqHz > 1500 && rad > 0.35) {
			var extra = Math.pow(Math.sin(rad * 0.5), 1.5) * Math.log2(freqHz / 1500) * 1.9;
			db -= Math.min(8.5, extra);
		}
		return clamp(db, -30, 0.5);
	}

	// Textbook spherical-wave pressure-gradient proximity effect:
	//   |P_grad / P_free| = sqrt(1 + ((1 - alpha) / (k * d_eff))^2)
	// normalized to refDistM, smoothly capped at maxDb via tanh. Zero for omni/boundary (alpha=1).
	function micProximityDbAtFreq(mic, distanceM, freqHz) {
		if (mic && isClosedLoopInput(mic)) return 0;
		var grad = 1 - mic.polarAlpha;
		var prox = mic.proximity || { refDistM: 0.5, maxDb: 0, cornerHz: 200, portDistM: 0.032 };
		if (grad <= 0.001 || prox.maxDb <= 0.001) return 0;
		var d = clamp(typeof distanceM === "number" && Number.isFinite(distanceM) ? distanceM : prox.refDistM, 0.01, 20);
		var ref = Math.max(0.2, prox.refDistM || 0.5);
		var dPort = prox.portDistM || 0.032;
		var k = (2 * Math.PI * Math.max(20, freqHz)) / DEFAULT_C;
		var dEff = Math.sqrt(d * d + dPort * dPort);
		var rEff = Math.sqrt(ref * ref + dPort * dPort);
		var magNear = Math.sqrt(1 + Math.pow(grad / (k * dEff), 2));
		var magRef = Math.sqrt(1 + Math.pow(grad / (k * rEff), 2));
		var rawDb = 20 * Math.log10(magNear / Math.max(1e-6, magRef));
		if (rawDb >= 0) {
			return prox.maxDb * Math.tanh(rawDb / prox.maxDb);
		}
		// Slight gentle LF lean-out beyond reference distance
		return clamp(rawDb, -3.5, 0);
	}

	function micResponseDb(micId, opts) {
		var mic = getMic(micId);
		var o = opts && typeof opts === "object" ? opts : {};
		var freqs = o.freqsHz && o.freqsHz.length ? o.freqsHz : BANDS;
		var out = new Float32Array(freqs.length);
		if (isClosedLoopInput(mic)) {
			return out;
		}
		var angleDeg = o.angleDeg != null ? o.angleDeg : 0;
		var distanceM = o.distanceM != null ? o.distanceM : (mic.proximity ? mic.proximity.refDistM : 0.5);
		var wornPos = o.wornPosition || null;
		for (var i = 0; i < freqs.length; i++) {
			var f = Math.max(20, freqs[i]);
			var frDb = A.interpPointsDb(mic.fr, f);
			if (wornPos) frDb += wornPlacementDeltaDb(mic, wornPos, f);
			var polDb = micPolarDbAtFreq(mic, angleDeg, f);
			var proxDb = micProximityDbAtFreq(mic, distanceM, f);
			out[i] = frDb + polDb + proxDb;
		}
		return out;
	}

	// 10 realistic PA & stage monitor loudspeaker models
	var DIR_HZ = [125, 250, 500, 1000, 2000, 4000, 8000];
	var SPEAKERS = {
		line_array_2x10: {
			id: "line_array_2x10",
			name: "Dual 10\" Line Array Element",
			kind: "line",
			fr: [pt(45, -10), pt(63, -4.0), pt(80, -1.0), pt(125, 0.2), pt(500, 0), pt(1000, 0.2), pt(2500, 0.4), pt(5000, 0.8), pt(10000, 0.2), pt(16000, -2.5)],
			sensitivityDb1W1m: 102,
			maxSplDb: 138,
			powerW: 1200,
			nominalZ: 8,
			crossoverHz: 1100,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [170, 145, 115, 95, 90, 90, 82],
				vertDeg: [120, 75, 42, 22, 14, 11, 9],
				hfNarrowing: 0.72
			},
			hfHalfSpaceDb: 3.0
		},
		point_12_2way: {
			id: "point_12_2way",
			name: "12\" 2-Way Point Source",
			kind: "point",
			fr: [pt(45, -12), pt(63, -3.5), pt(100, 0.5), pt(250, 0.2), pt(800, 0), pt(1800, -0.5), pt(3500, 0.6), pt(8000, 0.2), pt(16000, -3.5)],
			sensitivityDb1W1m: 98,
			maxSplDb: 131,
			powerW: 700,
			nominalZ: 8,
			crossoverHz: 1800,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 160, 125, 100, 90, 82, 72],
				vertDeg: [180, 150, 110, 78, 62, 55, 48],
				hfNarrowing: 0.62
			},
			hfHalfSpaceDb: 3.0
		},
		wedge_horn15: {
			id: "wedge_horn15",
			name: "15\" Horn Stage Wedge",
			kind: "wedge",
			fr: [pt(45, -12), pt(70, -3.0), pt(125, 0.5), pt(400, -0.5), pt(1200, 0.4), pt(2500, 2.0), pt(4000, 1.5), pt(8000, -0.5), pt(15000, -5.0)],
			sensitivityDb1W1m: 100,
			maxSplDb: 134,
			powerW: 800,
			nominalZ: 8,
			crossoverHz: 1500,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 150, 115, 85, 65, 58, 50],
				vertDeg: [180, 140, 100, 68, 50, 44, 38],
				hfNarrowing: 0.70
			},
			hfHalfSpaceDb: 3.0
		},
		wedge_coax12: {
			id: "wedge_coax12",
			name: "12\" Coaxial Stage Wedge",
			kind: "wedge",
			fr: [pt(50, -10), pt(80, -2.0), pt(160, 0.3), pt(500, 0), pt(1500, 0.2), pt(3500, 0.4), pt(8000, 0.1), pt(16000, -3.0)],
			sensitivityDb1W1m: 98,
			maxSplDb: 130,
			powerW: 600,
			nominalZ: 8,
			crossoverHz: 1700,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 150, 110, 88, 78, 70, 62],
				vertDeg: [180, 150, 110, 88, 78, 70, 62],
				hfNarrowing: 0.52
			},
			hfHalfSpaceDb: 3.0
		},
		sub_dual18: {
			id: "sub_dual18",
			name: "Dual 18\" Bass-Reflex Subwoofer",
			kind: "sub",
			fr: [pt(24, -12), pt(32, -3.0), pt(45, 0.5), pt(63, 1.2), pt(80, 0.6), pt(100, -1.5), pt(140, -9.0), pt(250, -22), pt(500, -34), pt(1000, -40)],
			sensitivityDb1W1m: 100,
			maxSplDb: 139,
			powerW: 2400,
			nominalZ: 4,
			crossoverHz: 95,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [360, 320, 240, 180, 140, 110, 90],
				vertDeg: [360, 320, 240, 180, 140, 110, 90],
				hfNarrowing: 0.25
			},
			hfHalfSpaceDb: 6.0
		},
		front_fill_8: {
			id: "front_fill_8",
			name: "8\" Coax Front Fill",
			kind: "fill",
			fr: [pt(60, -11), pt(90, -2.5), pt(160, 0), pt(500, 0), pt(2000, 0.3), pt(6000, 0.5), pt(14000, -2.5)],
			sensitivityDb1W1m: 94,
			maxSplDb: 123,
			powerW: 250,
			nominalZ: 8,
			crossoverHz: 2200,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 160, 130, 110, 100, 92, 82],
				vertDeg: [180, 160, 130, 110, 100, 92, 82],
				hfNarrowing: 0.48
			},
			hfHalfSpaceDb: 3.0
		},
		delay_tower_10: {
			id: "delay_tower_10",
			name: "10\" Point-Source Delay Speaker",
			kind: "point",
			fr: [pt(55, -10), pt(80, -2.0), pt(160, 0.2), pt(600, 0), pt(2000, 0.4), pt(5000, 0.8), pt(12000, -1.0), pt(16000, -3.5)],
			sensitivityDb1W1m: 96,
			maxSplDb: 128,
			powerW: 450,
			nominalZ: 8,
			crossoverHz: 2000,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 155, 120, 95, 85, 78, 68],
				vertDeg: [180, 150, 110, 80, 68, 60, 52],
				hfNarrowing: 0.58
			},
			hfHalfSpaceDb: 3.0
		},
		column_line_8x4: {
			id: "column_line_8x4",
			name: "8×4\" Steerable Column Array",
			kind: "column",
			fr: [pt(70, -11), pt(125, -2.0), pt(250, 0), pt(1000, 0.3), pt(3000, 0.6), pt(8000, -0.5), pt(15000, -4.5)],
			sensitivityDb1W1m: 95,
			maxSplDb: 126,
			powerW: 400,
			nominalZ: 8,
			crossoverHz: 2400,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 165, 145, 130, 120, 108, 95],
				vertDeg: [110, 68, 40, 26, 18, 15, 12],
				hfNarrowing: 0.68
			},
			hfHalfSpaceDb: 3.0
		},
		sidefill_3way: {
			id: "sidefill_3way",
			name: "3-Way Active Sidefill Cabinet",
			kind: "point",
			fr: [pt(40, -9), pt(63, -1.5), pt(125, 0.5), pt(400, 0), pt(1200, 0.2), pt(3500, 0.5), pt(10000, 0), pt(16000, -3.0)],
			sensitivityDb1W1m: 101,
			maxSplDb: 136,
			powerW: 1500,
			nominalZ: 4,
			crossoverHz: 1400,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 150, 110, 82, 72, 65, 58],
				vertDeg: [180, 140, 95, 65, 52, 46, 40],
				hfNarrowing: 0.66
			},
			hfHalfSpaceDb: 3.0
		},
		nearfield_8: {
			id: "nearfield_8",
			name: "8\" Studio Nearfield Monitor",
			kind: "point",
			fr: [pt(35, -8), pt(50, -1.5), pt(80, 0.2), pt(250, 0), pt(1000, 0), pt(4000, 0), pt(10000, 0.2), pt(18000, -1.0)],
			sensitivityDb1W1m: 89,
			maxSplDb: 114,
			powerW: 180,
			nominalZ: 8,
			crossoverHz: 1900,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 165, 140, 115, 96, 84, 74],
				vertDeg: [180, 160, 130, 102, 82, 70, 58],
				hfNarrowing: 0.55
			},
			hfHalfSpaceDb: 0.0
		},
		// QSC & JBL Professional Loudspeakers
		qsc_k12_2: {
			id: "qsc_k12_2",
			name: "QSC K12.2 (12\" 2-Way Powered)",
			brand: "QSC",
			model: "K12.2",
			kind: "point",
			fr: [pt(45, -10), pt(50, -3.0), pt(80, 0.5), pt(200, 0.2), pt(630, 0.0), pt(1600, 0.2), pt(3500, 1.2), pt(8000, 1.5), pt(12000, 0.8), pt(16000, -2.0)],
			sensitivityDb1W1m: 99,
			maxSplDb: 132,
			powerW: 1000,
			nominalZ: 8,
			crossoverHz: 2000,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 145, 105, 82, 75, 75, 72],
				vertDeg: [180, 145, 105, 82, 75, 75, 72],
				hfNarrowing: 0.48
			},
			hfHalfSpaceDb: 3.0
		},
		qsc_kla12: {
			id: "qsc_kla12",
			name: "QSC KLA12 (12\" Arced Line Array)",
			brand: "QSC",
			model: "KLA12",
			kind: "line",
			fr: [pt(44, -10), pt(49, -3.0), pt(80, 0.0), pt(250, 0.0), pt(1000, 0.1), pt(3000, 0.8), pt(6000, 0.8), pt(10000, 0.4), pt(16000, -2.5)],
			sensitivityDb1W1m: 100,
			maxSplDb: 131,
			powerW: 1000,
			nominalZ: 8,
			crossoverHz: 1600,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 150, 115, 95, 90, 88, 80],
				vertDeg: [130, 82, 46, 26, 18, 16, 13],
				hfNarrowing: 0.64
			},
			hfHalfSpaceDb: 3.0
		},
		qsc_ks118: {
			id: "qsc_ks118",
			name: "QSC KS118 (18\" Powered Sub)",
			brand: "QSC",
			model: "KS118",
			kind: "sub",
			fr: [pt(25, -12), pt(35, -3.5), pt(48, 0.5), pt(63, 1.0), pt(80, 0.2), pt(100, -2.0), pt(111, -4.5), pt(140, -11.0), pt(250, -24), pt(500, -35), pt(1000, -42)],
			sensitivityDb1W1m: 100,
			maxSplDb: 136,
			powerW: 1800,
			nominalZ: 8,
			crossoverHz: 100,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [360, 330, 260, 190, 150, 120, 95],
				vertDeg: [360, 330, 260, 190, 150, 120, 95],
				hfNarrowing: 0.22
			},
			hfHalfSpaceDb: 6.0
		},
		jbl_srx815p: {
			id: "jbl_srx815p",
			name: "JBL SRX815P (15\" 2-Way PA)",
			brand: "JBL",
			model: "SRX815P",
			kind: "point",
			fr: [pt(36, -10), pt(44, -3.0), pt(63, 0.8), pt(100, 1.4), pt(200, 1.0), pt(500, -0.3), pt(1000, -0.2), pt(2500, 1.5), pt(4000, 2.2), pt(8000, 1.2), pt(12500, 0.4), pt(16000, -2.5)],
			sensitivityDb1W1m: 101,
			maxSplDb: 137,
			powerW: 2000,
			nominalZ: 8,
			crossoverHz: 1900,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 155, 120, 96, 90, 86, 78],
				vertDeg: [180, 140, 95, 62, 50, 48, 42],
				hfNarrowing: 0.58
			},
			hfHalfSpaceDb: 3.0
		},
		jbl_vtx_a8: {
			id: "jbl_vtx_a8",
			name: "JBL VTX A8 (Dual 8\" Line Array)",
			brand: "JBL",
			model: "VTX A8",
			kind: "line",
			fr: [pt(50, -10), pt(63, -2.8), pt(100, 0.2), pt(300, 0.0), pt(1000, 0.2), pt(3000, 0.8), pt(6300, 1.0), pt(12000, 0.5), pt(16000, -1.5)],
			sensitivityDb1W1m: 103,
			maxSplDb: 139,
			powerW: 1200,
			nominalZ: 8,
			crossoverHz: 1400,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 160, 130, 114, 110, 108, 100],
				vertDeg: [110, 62, 30, 16, 12, 10, 9],
				hfNarrowing: 0.74
			},
			hfHalfSpaceDb: 3.0
		},
		jbl_eon712: {
			id: "jbl_eon712",
			name: "JBL EON712 (12\" Portable PA)",
			brand: "JBL",
			model: "EON712",
			kind: "point",
			fr: [pt(45, -12), pt(60, -3.2), pt(100, 0.8), pt(250, 0.4), pt(800, -0.2), pt(2000, 0.6), pt(4500, 1.4), pt(10000, 0.5), pt(16000, -3.2)],
			sensitivityDb1W1m: 97,
			maxSplDb: 127,
			powerW: 1300,
			nominalZ: 8,
			crossoverHz: 2000,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 160, 132, 108, 100, 94, 82],
				vertDeg: [180, 148, 105, 72, 60, 54, 46],
				hfNarrowing: 0.56
			},
			hfHalfSpaceDb: 3.0
		},
		jbl_srx828sp: {
			id: "jbl_srx828sp",
			name: "JBL SRX828SP (Dual 18\" Sub)",
			brand: "JBL",
			model: "SRX828SP",
			kind: "sub",
			fr: [pt(22, -12), pt(30, -3.5), pt(40, 0.8), pt(55, 1.4), pt(80, 0.4), pt(103, -4.0), pt(130, -11.5), pt(250, -24), pt(500, -36), pt(1000, -42)],
			sensitivityDb1W1m: 102,
			maxSplDb: 141,
			powerW: 2000,
			nominalZ: 4,
			crossoverHz: 90,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [360, 320, 240, 180, 140, 110, 90],
				vertDeg: [360, 320, 240, 180, 140, 110, 90],
				hfNarrowing: 0.24
			},
			hfHalfSpaceDb: 6.0
		},
		jbl_prx912_wedge: {
			id: "jbl_prx912_wedge",
			name: "JBL PRX912 (12\" Stage Monitor)",
			brand: "JBL",
			model: "PRX912",
			kind: "wedge",
			fr: [pt(45, -11), pt(65, -3.0), pt(125, 0.2), pt(300, -0.8), pt(1000, 0.2), pt(2500, 1.6), pt(4500, 1.4), pt(8000, 0.2), pt(16000, -3.5)],
			sensitivityDb1W1m: 98,
			maxSplDb: 132,
			powerW: 1000,
			nominalZ: 8,
			crossoverHz: 2050,
			directivity: {
				hz: DIR_HZ,
				horizDeg: [180, 155, 118, 96, 90, 84, 74],
				vertDeg: [180, 142, 96, 64, 50, 46, 40],
				hfNarrowing: 0.60
			},
			hfHalfSpaceDb: 3.0
		}
	};

	var SPEAKER_CATEGORIES = {
		qsc: {
			id: "qsc",
			label: "QSC Loudspeakers",
			ids: ["qsc_k12_2", "qsc_kla12", "qsc_ks118"]
		},
		jbl: {
			id: "jbl",
			label: "JBL Professional",
			ids: ["jbl_srx815p", "jbl_vtx_a8", "jbl_eon712", "jbl_srx828sp", "jbl_prx912_wedge"]
		},
		generic: {
			id: "generic",
			label: "Generic PA & Monitors",
			ids: [
				"line_array_2x10", "point_12_2way", "wedge_horn15", "wedge_coax12",
				"sub_dual18", "front_fill_8", "delay_tower_10", "column_line_8x4",
				"sidefill_3way", "nearfield_8"
			]
		}
	};

	function getSpeaker(id) {
		if (id && typeof id === "object" && id.fr) return id;
		return SPEAKERS[id] || SPEAKERS.point_12_2way;
	}

	function interpDirArray(dir, key, freqHz) {
		var hzArr = dir.hz || DIR_HZ;
		var vals = dir[key] || [120, 110, 100, 90, 80, 70, 60];
		var f = clamp(freqHz, 20, 20000);
		if (f <= hzArr[0]) return vals[0];
		var last = hzArr.length - 1;
		if (f >= hzArr[last]) return vals[last];
		var lf = Math.log2(f);
		for (var i = 0; i < last; i++) {
			if (f >= hzArr[i] && f <= hzArr[i + 1]) {
				var t = (lf - Math.log2(hzArr[i])) / Math.log2(hzArr[i + 1] / hzArr[i]);
				return vals[i] + (vals[i + 1] - vals[i]) * t;
			}
		}
		return vals[last];
	}

	function speakerAxisResponse(speakerId, freqsHz) {
		var spk = getSpeaker(speakerId);
		var freqs = freqsHz && freqsHz.length ? freqsHz : BANDS;
		var out = new Float32Array(freqs.length);
		for (var i = 0; i < freqs.length; i++) {
			out[i] = A.interpPointsDb(spk.fr, freqs[i]);
		}
		return out;
	}

	function speakerOffAxisDb(speakerId, opts) {
		var spk = getSpeaker(speakerId);
		var o = opts && typeof opts === "object" ? opts : {};
		var az = Math.abs(Number(o.azimuthDeg) || 0);
		var el = Math.abs(Number(o.elevationDeg) || 0);
		var freqs = o.freqsHz && o.freqsHz.length ? o.freqsHz : BANDS;
		var isCoax = spk.id.indexOf("coax") >= 0 || spk.id.indexOf("front_fill") >= 0;
		var out = new Float32Array(freqs.length);

		for (var i = 0; i < freqs.length; i++) {
			var f = Math.max(20, freqs[i]);
			var hBeam = Math.max(15, interpDirArray(spk.directivity, "horizDeg", f));
			var vBeam = Math.max(12, interpDirArray(spk.directivity, "vertDeg", f));
			var hNorm = az / (hBeam * 0.5);
			var vNorm = el / (vBeam * 0.5);

			// Smooth -6 dB at nominal half-beamwidth, rolling toward baffle-size diffraction floor
			var combinedNorm2 = hNorm * hNorm + vNorm * vNorm;
			var rawLoss = -6.0 * Math.pow(combinedNorm2, 0.85);
			var maxLoss = f < 100 ? -4.5 : f < 250 ? -9.0 : f < 1000 ? -16.0 : -26.0;
			var loss = Math.max(maxLoss, rawLoss);

			// Non-coaxial vertical crossover lobing dip near crossoverHz when listening off-axis vertically
			if (!isCoax && spk.crossoverHz > 400 && el > 12 && el < 70) {
				var xoOct = Math.log2(f / spk.crossoverHz);
				if (Math.abs(xoOct) < 0.75) {
					var lobingShape = Math.exp(-xoOct * xoOct * 7.0) * Math.sin((el - 12) / 58 * Math.PI);
					loss -= 3.2 * lobingShape;
				}
			}
			out[i] = clamp(loss, -28, 0);
		}
		return out;
	}

	function energyAvgDb(bandDbArray) {
		var sum = 0;
		for (var i = 0; i < bandDbArray.length; i++) {
			sum += Math.pow(10, bandDbArray[i] / 10);
		}
		return 10 * Math.log10(Math.max(1e-12, sum / Math.max(1, bandDbArray.length)));
	}

	function splAtListener(opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var spkObj = o.speaker || {};
		var spk = getSpeaker(spkObj.speakerId || spkObj.id);
		var spkPos = spkObj.pos || { x: spkObj.x || 0, y: spkObj.y || 2.5, z: spkObj.z || -5 };
		var spkAim = spkObj.aim || { az: 0, el: 0 };

		var lstObj = o.listener || {};
		var lstPos = lstObj.pos || { x: lstObj.x != null ? lstObj.x : 0, y: lstObj.y != null ? lstObj.y : 1.65, z: lstObj.z != null ? lstObj.z : 5 };

		var roomInfo = o.roomInfo && o.roomInfo.airAbsDbPerM
			? o.roomInfo
			: (typeof A.computeRoom === "function"
				? A.computeRoom(o.room)
				: { isOutdoor: false, airAbsDbPerM: {}, roomConstant: {} });

		var dx = lstPos.x - spkPos.x;
		var dy = lstPos.y - spkPos.y;
		var dz = lstPos.z - spkPos.z;
		var distanceM = Math.max(0.25, Math.sqrt(dx * dx + dy * dy + dz * dz));

		var ang = typeof A.vectorToAzElDeg === "function"
			? A.vectorToAzElDeg(dx, dy, dz, spkAim)
			: { azDeg: 0, elDeg: 0 };

		var pW = o.powerW != null ? o.powerW : (spkObj.powerW != null ? spkObj.powerW : spk.powerW * 0.25);
		pW = Math.max(0.001, pW);
		// Thermal power compression: 0 dB at <= 20% rated power, rising smoothly to ~3 dB at rated power
		var loadRatio = pW / Math.max(1, spk.powerW);
		var thermalCompDb = loadRatio <= 0.15 ? 0 : Math.min(4.5, 3.0 * Math.pow(Math.min(2.0, loadRatio - 0.15), 0.75));
		var raw1m = spk.sensitivityDb1W1m + 10 * Math.log10(pW) - thermalCompDb + (spkObj.gainDb || 0);
		var l1m = Math.min(spk.maxSplDb, raw1m);

		var axisArr = speakerAxisResponse(spk.id, BANDS);
		var offArr = speakerOffAxisDb(spk.id, { azimuthDeg: ang.azDeg, elevationDeg: ang.elDeg, freqsHz: BANDS });
		var distLoss = 20 * Math.log10(distanceM);

		var perBandDb = {};
		var dirBands = [];
		var revBands = [];
		var totBands = [];
		var airMidSum = 0;
		var qApprox = clamp((41253 / (Math.max(15, spk.directivity.horizDeg[3]) * Math.max(15, spk.directivity.vertDeg[3]))) * 0.78, 2.0, 48);

		for (var i = 0; i < BANDS.length; i++) {
			var f = BANDS[i];
			var airPerM = roomInfo.airAbsDbPerM[f] != null
				? roomInfo.airAbsDbPerM[f]
				: (typeof A.airAbsDbPerM === "function" ? A.airAbsDbPerM(f, 20, 50) : 0);
			var airLoss = airPerM * distanceM;
			if (i >= 2 && i <= 5) airMidSum += airLoss;

			var lDir = l1m + axisArr[i] + offArr[i] - distLoss - airLoss;
			var lRev = -40;
			if (!roomInfo.isOutdoor && roomInfo.roomConstant[f] && roomInfo.roomConstant[f] < 1e8) {
				var rConst = Math.max(1, roomInfo.roomConstant[f]);
				lRev = l1m + axisArr[i] + 10 * Math.log10((16 * Math.PI) / (qApprox * rConst));
			}
			var lTot = 10 * Math.log10(Math.pow(10, lDir / 10) + Math.pow(10, lRev / 10));
			perBandDb[f] = Number(lTot.toFixed(2));
			dirBands.push(lDir);
			revBands.push(lRev);
			totBands.push(lTot);
		}

		var out = {
			totalDb: Number(energyAvgDb(totBands).toFixed(2)),
			perBandDb: perBandDb,
			directDb: Number(energyAvgDb(dirBands).toFixed(2)),
			reverbDb: Number(energyAvgDb(revBands).toFixed(2)),
			distanceM: Number(distanceM.toFixed(2)),
			airLossDb: Number((airMidSum / 4).toFixed(2)),
			azimuthDeg: Number(ang.azDeg.toFixed(1)),
			elevationDeg: Number(ang.elDeg.toFixed(1))
		};

		if (o.freqsHz && o.freqsHz.length) {
			var customAxis = speakerAxisResponse(spk.id, o.freqsHz);
			var customOff = speakerOffAxisDb(spk.id, { azimuthDeg: ang.azDeg, elevationDeg: ang.elDeg, freqsHz: o.freqsHz });
			var freqsDb = new Float32Array(o.freqsHz.length);
			for (var k = 0; k < o.freqsHz.length; k++) {
				var airP = typeof A.airAbsDbPerM === "function" ? A.airAbsDbPerM(o.freqsHz[k], roomInfo.room ? roomInfo.room.tempC : 20, roomInfo.room ? roomInfo.room.humidityPct : 50) : 0;
				var ld = l1m + customAxis[k] + customOff[k] - distLoss - airP * distanceM;
				var lr = -40;
				if (!roomInfo.isOutdoor && roomInfo.roomConstant) {
					var rcF = A.interpBandMap ? A.interpBandMap(roomInfo.roomConstant, o.freqsHz[k]) : 200;
					if (rcF < 1e8) lr = l1m + customAxis[k] + 10 * Math.log10((16 * Math.PI) / (qApprox * Math.max(1, rcF)));
				}
				freqsDb[k] = 10 * Math.log10(Math.pow(10, ld / 10) + Math.pow(10, lr / 10));
			}
			out.freqsDb = freqsDb;
		}
		return out;
	}

	A.MICS = MICS;
	A.MIC_CATEGORIES = MIC_CATEGORIES;
	A.WORN_POSITIONS = WORN_POSITIONS;
	A.SPEAKERS = SPEAKERS;
	A.SPEAKER_CATEGORIES = SPEAKER_CATEGORIES;
	A.getMic = getMic;
	A.isClosedLoopInput = isClosedLoopInput;
	A.getSpeaker = getSpeaker;
	A.micPolarDbAtFreq = micPolarDbAtFreq;
	A.micProximityDbAtFreq = micProximityDbAtFreq;
	A.micResponseDb = micResponseDb;
	A.wornMicDefaults = wornMicDefaults;
	A.podiumMicDefaults = podiumMicDefaults;
	A.wornPlacementEqDb = wornPlacementEqDb;
	A.wornPlacementDeltaDb = wornPlacementDeltaDb;
	A.micClothingRustle = micClothingRustle;
	A.speakerAxisResponse = speakerAxisResponse;
	A.speakerOffAxisDb = speakerOffAxisDb;
	A.splAtListener = splAtListener;
})(SF.acoustics);
