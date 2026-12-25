// src_web/20_acousticsMaterials.js
// Acoustic materials database (ISO 354 / Egan / Everest octave-band Sabine absorption)
// and venue room presets for SonicForge Qu Studio v2.2 (Contract C2).
var SF = globalThis.SF = globalThis.SF || {};
SF.acoustics = SF.acoustics || {};

(function (A) {
	"use strict";

	// Standard 8-band octave centers (Hz)
	var OCTAVE_BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000];

	// Standard 28-band 1/3-octave Qu-24 GEQ centers (Hz)
	var GEQ_BANDS = [
		31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
		800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000
	];

	// Coordinate convention shared by room model, IR generator, transducer solver, and Venue3D:
	// x in [-w/2, +w/2] (stage left -> stage right), y in [0, h] (floor -> ceiling),
	// z in [-l/2, +l/2] (front/upstage wall -> back/rear wall).
	// aim: { az (deg, 0=+z toward audience, 90=+x, 180=-z toward stage), el (deg, +up/-down) }.
	// listener.yaw (rad, 0 facing -z toward stage, matching Three.js camera).
	var COORD_CONVENTION = "centered_xz_floor_y0";

	function makeAlpha(a63, a125, a250, a500, a1000, a2000, a4000, a8000) {
		return {
			63: a63,
			125: a125,
			250: a250,
			500: a500,
			1000: a1000,
			2000: a2000,
			4000: a4000,
			8000: a8000
		};
	}

	var MATERIALS = {
		concrete_bare: {
			id: "concrete_bare",
			name: "Bare Poured Concrete",
			category: "masonry",
			color: "#6b7280",
			alpha: makeAlpha(0.01, 0.01, 0.01, 0.02, 0.02, 0.02, 0.03, 0.04),
			scatter: 0.08
		},
		concrete_terrazzo: {
			id: "concrete_terrazzo",
			name: "Polished Terrazzo / Marble",
			category: "masonry",
			color: "#9ca3af",
			alpha: makeAlpha(0.01, 0.01, 0.01, 0.01, 0.02, 0.02, 0.02, 0.03),
			scatter: 0.06
		},
		painted_brick: {
			id: "painted_brick",
			name: "Painted Brick Wall",
			category: "masonry",
			color: "#7f554b",
			alpha: makeAlpha(0.01, 0.01, 0.02, 0.02, 0.02, 0.03, 0.03, 0.04),
			scatter: 0.14
		},
		cinderblock_painted: {
			id: "cinderblock_painted",
			name: "Painted Cinderblock (CMU)",
			category: "masonry",
			color: "#5b6472",
			alpha: makeAlpha(0.08, 0.10, 0.05, 0.06, 0.07, 0.09, 0.08, 0.08),
			scatter: 0.18
		},
		plaster_gypsum: {
			id: "plaster_gypsum",
			name: "Plaster / Lime Wall",
			category: "wall",
			color: "#948d84",
			alpha: makeAlpha(0.02, 0.02, 0.02, 0.03, 0.04, 0.04, 0.05, 0.05),
			scatter: 0.09
		},
		drywall_double: {
			id: "drywall_double",
			name: "Double-Layer Gypsum Drywall",
			category: "wall",
			color: "#7c8798",
			alpha: makeAlpha(0.18, 0.15, 0.08, 0.05, 0.04, 0.06, 0.07, 0.06),
			scatter: 0.08
		},
		glass_window: {
			id: "glass_window",
			name: "Large Plate Glass Window",
			category: "glazing",
			color: "#4d7f98",
			alpha: makeAlpha(0.35, 0.25, 0.18, 0.12, 0.07, 0.04, 0.03, 0.02),
			scatter: 0.04
		},
		wood_floor_hard: {
			id: "wood_floor_hard",
			name: "Hardwood Floor on Concrete",
			category: "wood",
			color: "#6e4f35",
			alpha: makeAlpha(0.06, 0.04, 0.04, 0.06, 0.07, 0.06, 0.06, 0.06),
			scatter: 0.10
		},
		stage_wood_hollow: {
			id: "stage_wood_hollow",
			name: "Hollow Wood Stage Deck",
			category: "wood",
			color: "#4a3728",
			alpha: makeAlpha(0.24, 0.18, 0.14, 0.09, 0.06, 0.06, 0.05, 0.05),
			scatter: 0.14
		},
		carpet_thin: {
			id: "carpet_thin",
			name: "Commercial Low-Pile Carpet / Turf",
			category: "absorber",
			color: "#364152",
			alpha: makeAlpha(0.02, 0.03, 0.06, 0.14, 0.30, 0.45, 0.55, 0.60),
			scatter: 0.18
		},
		carpet_thick_pad: {
			id: "carpet_thick_pad",
			name: "Heavy Carpet on Foam Underlay",
			category: "absorber",
			color: "#2c3545",
			alpha: makeAlpha(0.05, 0.08, 0.24, 0.52, 0.68, 0.72, 0.74, 0.75),
			scatter: 0.24
		},
		curtain_light: {
			id: "curtain_light",
			name: "Lightweight Drape / Scrim",
			category: "fabric",
			color: "#473b4f",
			alpha: makeAlpha(0.02, 0.04, 0.08, 0.16, 0.28, 0.36, 0.42, 0.45),
			scatter: 0.28
		},
		curtain_heavy_velour: {
			id: "curtain_heavy_velour",
			name: "Heavy Stage Velour Curtain (Pleated)",
			category: "fabric",
			color: "#3a1f2d",
			alpha: makeAlpha(0.07, 0.14, 0.35, 0.55, 0.72, 0.70, 0.65, 0.60),
			scatter: 0.38
		},
		acoustic_panel_50mm: {
			id: "acoustic_panel_50mm",
			name: "Mineral Wool Panel 50 mm",
			category: "treatment",
			color: "#2e4656",
			alpha: makeAlpha(0.09, 0.18, 0.48, 0.82, 0.94, 0.92, 0.88, 0.84),
			scatter: 0.22
		},
		acoustic_panel_100mm: {
			id: "acoustic_panel_100mm",
			name: "Broadband Absorber 100 mm",
			category: "treatment",
			color: "#1f3f4a",
			alpha: makeAlpha(0.24, 0.50, 0.86, 0.96, 0.97, 0.95, 0.92, 0.88),
			scatter: 0.25
		},
		bass_trap_corner: {
			id: "bass_trap_corner",
			name: "Corner Membrane / Porous Bass Trap",
			category: "treatment",
			color: "#1d3540",
			alpha: makeAlpha(0.62, 0.78, 0.72, 0.58, 0.48, 0.42, 0.36, 0.32),
			scatter: 0.26
		},
		ceiling_tile_mineral: {
			id: "ceiling_tile_mineral",
			name: "Suspended Mineral Fiber Ceiling Tile",
			category: "treatment",
			color: "#5c6776",
			alpha: makeAlpha(0.18, 0.32, 0.48, 0.65, 0.75, 0.78, 0.76, 0.72),
			scatter: 0.20
		},
		wood_diffuser_qrd: {
			id: "wood_diffuser_qrd",
			name: "Wood QRD Acoustic Diffuser",
			category: "diffuser",
			color: "#7a5b3e",
			alpha: makeAlpha(0.08, 0.10, 0.12, 0.14, 0.12, 0.10, 0.09, 0.08),
			scatter: 0.82
		},
		metal_truss_open: {
			id: "metal_truss_open",
			name: "Exposed Steel Roof Deck / Truss",
			category: "metal",
			color: "#434c5b",
			alpha: makeAlpha(0.16, 0.13, 0.09, 0.08, 0.07, 0.08, 0.10, 0.12),
			scatter: 0.42
		},
		open_air: {
			id: "open_air",
			name: "Open Air (Free Field Boundary)",
			category: "outdoor",
			color: "#1e2a3a",
			alpha: makeAlpha(0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995),
			scatter: 0.05
		},
		audience_seated: {
			id: "audience_seated",
			name: "Seated Audience",
			category: "audience",
			color: "#3f4c63",
			alpha: makeAlpha(0.18, 0.39, 0.57, 0.80, 0.91, 0.92, 0.89, 0.85),
			scatter: 0.72
		},
		audience_standing: {
			id: "audience_standing",
			name: "Dense Standing Crowd",
			category: "audience",
			color: "#344158",
			alpha: makeAlpha(0.22, 0.46, 0.64, 0.86, 0.95, 0.96, 0.94, 0.90),
			scatter: 0.76
		},
		empty_upholstered_seats: {
			id: "empty_upholstered_seats",
			name: "Empty Upholstered Theater Seats",
			category: "seating",
			color: "#52323b",
			alpha: makeAlpha(0.14, 0.30, 0.49, 0.68, 0.76, 0.78, 0.75, 0.70),
			scatter: 0.64
		},
		leather_booth: {
			id: "leather_booth",
			name: "Upholstered Leather Seating / Booths",
			category: "seating",
			color: "#4d382b",
			alpha: makeAlpha(0.12, 0.24, 0.32, 0.38, 0.40, 0.38, 0.34, 0.30),
			scatter: 0.48
		}
	};

	var ROOM_PRESETS = {
		club: {
			id: "club",
			preset: "club",
			name: "Live Music Club",
			l: 18,
			w: 12,
			h: 5.5,
			surfaces: {
				floor: "concrete_bare",
				ceiling: "ceiling_tile_mineral",
				front: "curtain_heavy_velour",
				back: "acoustic_panel_50mm",
				left: "painted_brick",
				right: "painted_brick"
			},
			audiencePct: 45,
			audienceType: "standing",
			tempC: 21,
			humidityPct: 45,
			capacity: 350,
			openAir: false
		},
		ballroom: {
			id: "ballroom",
			preset: "ballroom",
			name: "Hotel Ballroom",
			l: 32,
			w: 22,
			h: 8.5,
			surfaces: {
				floor: "carpet_thick_pad",
				ceiling: "ceiling_tile_mineral",
				front: "curtain_heavy_velour",
				back: "drywall_double",
				left: "drywall_double",
				right: "glass_window"
			},
			audiencePct: 40,
			audienceType: "seated",
			tempC: 21,
			humidityPct: 45,
			capacity: 900,
			openAir: false
		},
		theater: {
			id: "theater",
			preset: "theater",
			name: "Performing Arts Theater",
			l: 26,
			w: 18,
			h: 11,
			surfaces: {
				floor: "empty_upholstered_seats",
				ceiling: "wood_diffuser_qrd",
				front: "curtain_heavy_velour",
				back: "acoustic_panel_100mm",
				left: "wood_diffuser_qrd",
				right: "wood_diffuser_qrd"
			},
			audiencePct: 60,
			audienceType: "seated",
			tempC: 20,
			humidityPct: 45,
			capacity: 750,
			openAir: false
		},
		cathedral: {
			id: "cathedral",
			preset: "cathedral",
			name: "Stone Cathedral / Sanctuary",
			l: 48,
			w: 20,
			h: 22,
			surfaces: {
				floor: "concrete_terrazzo",
				ceiling: "plaster_gypsum",
				front: "concrete_bare",
				back: "concrete_bare",
				left: "glass_window",
				right: "glass_window"
			},
			audiencePct: 25,
			audienceType: "seated",
			tempC: 17,
			humidityPct: 52,
			capacity: 1200,
			openAir: false
		},
		arena: {
			id: "arena",
			preset: "arena",
			name: "Indoor Arena",
			l: 80,
			w: 55,
			h: 26,
			surfaces: {
				floor: "concrete_bare",
				ceiling: "metal_truss_open",
				front: "curtain_light",
				back: "cinderblock_painted",
				left: "cinderblock_painted",
				right: "cinderblock_painted"
			},
			audiencePct: 55,
			audienceType: "standing",
			tempC: 20,
			humidityPct: 48,
			capacity: 12000,
			openAir: false
		},
		studio_live: {
			id: "studio_live",
			preset: "studio_live",
			name: "Studio Live Room",
			l: 11,
			w: 8,
			h: 4.2,
			surfaces: {
				floor: "wood_floor_hard",
				ceiling: "ceiling_tile_mineral",
				front: "bass_trap_corner",
				back: "wood_diffuser_qrd",
				left: "acoustic_panel_50mm",
				right: "drywall_double"
			},
			audiencePct: 0,
			audienceType: "standing",
			tempC: 21,
			humidityPct: 45,
			capacity: 25,
			openAir: false
		},
		rehearsal_box: {
			id: "rehearsal_box",
			preset: "rehearsal_box",
			name: "Rehearsal Room",
			l: 7,
			w: 5.5,
			h: 3.0,
			surfaces: {
				floor: "carpet_thin",
				ceiling: "ceiling_tile_mineral",
				front: "acoustic_panel_50mm",
				back: "drywall_double",
				left: "cinderblock_painted",
				right: "acoustic_panel_50mm"
			},
			audiencePct: 0,
			audienceType: "standing",
			tempC: 22,
			humidityPct: 45,
			capacity: 12,
			openAir: false
		},
		outdoor_festival: {
			id: "outdoor_festival",
			preset: "outdoor_festival",
			name: "Outdoor Festival Stage",
			l: 60,
			w: 45,
			h: 35,
			surfaces: {
				floor: "carpet_thin",
				ceiling: "open_air",
				front: "open_air",
				back: "open_air",
				left: "open_air",
				right: "open_air"
			},
			audiencePct: 50,
			audienceType: "standing",
			tempC: 22,
			humidityPct: 50,
			capacity: 8000,
			openAir: true
		}
	};

	var PRESET_ALIASES = {
		church: "cathedral",
		sanctuary: "cathedral",
		studio: "studio_live",
		rehearsal: "rehearsal_box",
		outdoor: "outdoor_festival",
		festival: "outdoor_festival"
	};

	function clampNum(v, lo, hi, fallback) {
		return typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
	}

	function getMaterial(id) {
		if (id && typeof id === "object" && id.alpha) return id;
		return MATERIALS[id] || MATERIALS.drywall_double;
	}

	function getRoomPreset(id) {
		var key = String(id || "club").toLowerCase();
		var resolved = ROOM_PRESETS[key] ? key : (PRESET_ALIASES[key] || "club");
		var base = ROOM_PRESETS[resolved];
		return {
			id: base.id,
			preset: base.preset,
			name: base.name,
			l: base.l,
			w: base.w,
			h: base.h,
			surfaces: {
				floor: base.surfaces.floor,
				ceiling: base.surfaces.ceiling,
				front: base.surfaces.front,
				back: base.surfaces.back,
				left: base.surfaces.left,
				right: base.surfaces.right
			},
			audiencePct: base.audiencePct,
			audienceType: base.audienceType,
			tempC: base.tempC,
			humidityPct: base.humidityPct,
			capacity: base.capacity,
			openAir: Boolean(base.openAir)
		};
	}

	function normalizeRoom(room) {
		var r = room && typeof room === "object" ? room : {};
		var base = getRoomPreset(r.preset || r.id || "club");
		var incomingSurf = r.surfaces && typeof r.surfaces === "object" ? r.surfaces : {};
		var surfaces = {
			floor: MATERIALS[incomingSurf.floor] ? incomingSurf.floor : base.surfaces.floor,
			ceiling: MATERIALS[incomingSurf.ceiling] ? incomingSurf.ceiling : base.surfaces.ceiling,
			front: MATERIALS[incomingSurf.front] ? incomingSurf.front : base.surfaces.front,
			back: MATERIALS[incomingSurf.back] ? incomingSurf.back : base.surfaces.back,
			left: MATERIALS[incomingSurf.left] ? incomingSurf.left : base.surfaces.left,
			right: MATERIALS[incomingSurf.right] ? incomingSurf.right : base.surfaces.right
		};
		var audiencePct = clampNum(
			typeof r.audiencePct === "number" ? r.audiencePct : r.crowdPct,
			0, 100, base.audiencePct
		);
		return {
			id: r.id || base.id,
			preset: r.preset || base.preset,
			name: r.name || base.name,
			l: clampNum(r.l, 2, 200, base.l),
			w: clampNum(r.w, 2, 200, base.w),
			h: clampNum(r.h, 2, 100, base.h),
			surfaces: surfaces,
			audiencePct: audiencePct,
			audienceType: r.audienceType === "seated" || r.audienceType === "standing" ? r.audienceType : base.audienceType,
			tempC: clampNum(r.tempC, -20, 50, base.tempC),
			humidityPct: clampNum(r.humidityPct, 1, 100, base.humidityPct),
			capacity: clampNum(r.capacity, 1, 100000, base.capacity),
			openAir: typeof r.openAir === "boolean" ? r.openAir : base.openAir
		};
	}

	function interpBandMap(bandMap, freqHz) {
		var f = Math.max(20, Math.min(20000, Number(freqHz) || 1000));
		if (f <= OCTAVE_BANDS[0]) return bandMap[OCTAVE_BANDS[0]];
		var last = OCTAVE_BANDS[OCTAVE_BANDS.length - 1];
		if (f >= last) return bandMap[last];
		var lf = Math.log2(f);
		for (var i = 0; i < OCTAVE_BANDS.length - 1; i++) {
			var f0 = OCTAVE_BANDS[i];
			var f1 = OCTAVE_BANDS[i + 1];
			if (f >= f0 && f <= f1) {
				var t = (lf - Math.log2(f0)) / (Math.log2(f1) - Math.log2(f0));
				return bandMap[f0] + (bandMap[f1] - bandMap[f0]) * t;
			}
		}
		return bandMap[1000];
	}

	function interpPointsDb(points, freqHz) {
		if (!Array.isArray(points) || points.length === 0) return 0;
		var f = Math.max(15, Math.min(24000, Number(freqHz) || 1000));
		if (f <= points[0].hz) return points[0].db;
		var last = points[points.length - 1];
		if (f >= last.hz) return last.db;
		var lf = Math.log2(f);
		for (var i = 0; i < points.length - 1; i++) {
			var p0 = points[i];
			var p1 = points[i + 1];
			if (f >= p0.hz && f <= p1.hz) {
				var span = Math.log2(Math.max(1, p1.hz) / Math.max(1, p0.hz));
				var t = span > 1e-6 ? (lf - Math.log2(Math.max(1, p0.hz))) / span : 0;
				return p0.db + (p1.db - p0.db) * t;
			}
		}
		return 0;
	}

	A.OCTAVE_BANDS = OCTAVE_BANDS;
	A.GEQ_BANDS = GEQ_BANDS;
	A.COORD_CONVENTION = COORD_CONVENTION;
	A.MATERIALS = MATERIALS;
	A.ROOM_PRESETS = ROOM_PRESETS;
	A.getMaterial = getMaterial;
	A.getRoomPreset = getRoomPreset;
	A.normalizeRoom = normalizeRoom;
	A.interpBandMap = interpBandMap;
	A.interpPointsDb = interpPointsDb;
})(SF.acoustics);
