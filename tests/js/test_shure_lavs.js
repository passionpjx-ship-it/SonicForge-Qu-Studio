// tests/js/test_shure_lavs.js
// Unit tests for the 10 Shure lavalier/headset/earset microphones, MIC_CATEGORIES,
// worn-position defaults/EQ, clothing rustle helpers, and dynamic mic dropdowns.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SRC_WEB, loadChunks } = require("./harness");

const EXPECTED_LAV_IDS = [
	"shure_mx150",
	"shure_mx150c",
	"shure_mx153",
	"shure_wl93",
	"shure_wl183",
	"shure_wl184",
	"shure_wl185",
	"shure_tl47",
	"shure_tl48",
	"shure_tl45"
];

const OMNI_LAV_IDS = [
	"shure_mx150",
	"shure_mx153",
	"shure_wl93",
	"shure_wl183",
	"shure_tl47",
	"shure_tl48",
	"shure_tl45"
];

const CARDIOID_LAV_IDS = ["shure_mx150c", "shure_wl185"];
const SUPERCARDIOID_LAV_IDS = ["shure_wl184"];
const STUDIO_CONDENSER_IDS = ["c414_cardioid", "c414_omni", "c414_fig8", "u87_cardioid", "km184"];

function loadAcoustics() {
	const ctx = loadChunks([
		"04_acoustics.js",
		"20_acousticsMaterials.js",
		"21_acousticsRoom.js",
		"22_acousticsTransducers.js",
		"23_acousticsField.js"
	]);
	return ctx.SF.acoustics;
}

test("all 10 Shure lavalier/headset/earset IDs resolve with complete schema (no BETA 98H/C)", () => {
	const A = loadAcoustics();
	assert.equal(Object.keys(A.MICS).length, 30, "expected 15 existing + 10 Shure lav + 2 Shure PTT podium mics + 3 closed-loop line/DI inputs");
	assert.equal(A.MICS.beta98hc, undefined);
	assert.equal(A.MICS.shure_beta98hc, undefined);

	const requiredFields = [
		"id", "name", "type", "pattern", "polarAlpha",
		"fr", "proximity", "sensitivityMvPa", "selfNoiseDbA", "maxSplDb", "hpfHintHz"
	];

	for (const id of EXPECTED_LAV_IDS) {
		const m = A.MICS[id];
		assert.ok(m, `missing mic ${id}`);
		assert.equal(A.getMic(id), m, `getMic(${id}) should resolve to exact entry`);
		for (const field of requiredFields) {
			assert.ok(m[field] !== undefined && m[field] !== null, `${id} missing ${field}`);
		}
		assert.equal(m.id, id);
		assert.match(m.name, /^Shure /);
		assert.equal(m.category, "lavalier");
		assert.equal(m.worn, true);
		assert.ok(["chest", "collar", "ear", "forehead", "headset"].includes(m.wornPosition), `${id} bad wornPosition`);
		assert.ok(Number.isFinite(m.clothingRustle) && m.clothingRustle > 0 && m.clothingRustle <= 1);
		assert.ok(Number.isFinite(m.sensitivityMvPa) && m.sensitivityMvPa > 0);
		assert.ok(Number.isFinite(m.selfNoiseDbA) && m.selfNoiseDbA > 0);
		assert.ok(Number.isFinite(m.maxSplDb) && m.maxSplDb >= 100);
		assert.ok(Number.isFinite(m.hpfHintHz) && m.hpfHintHz >= 60);

		assert.ok(Array.isArray(m.fr) && m.fr.length >= 10, `${id} FR should have >=10 points`);
		let prevHz = 0;
		for (const pt of m.fr) {
			assert.ok(Number.isFinite(pt.hz) && pt.hz > prevHz, `${id} FR hz must strictly increase`);
			assert.ok(Number.isFinite(pt.db) && pt.db >= -20 && pt.db <= 12, `${id} FR db out of range`);
			prevHz = pt.hz;
		}
	}
});

test("lav sensitivity < studio condensers and self-noise > studio condensers", () => {
	const A = loadAcoustics();
	const minStudioSens = Math.min(...STUDIO_CONDENSER_IDS.map((id) => A.MICS[id].sensitivityMvPa));
	const maxStudioNoise = Math.max(...STUDIO_CONDENSER_IDS.map((id) => A.MICS[id].selfNoiseDbA));

	for (const id of EXPECTED_LAV_IDS) {
		const m = A.MICS[id];
		assert.ok(
			m.sensitivityMvPa < minStudioSens,
			`${id} sensitivity ${m.sensitivityMvPa} should be < min studio condenser ${minStudioSens}`
		);
		assert.ok(
			m.selfNoiseDbA > maxStudioNoise,
			`${id} selfNoise ${m.selfNoiseDbA} should be > max studio condenser ${maxStudioNoise}`
		);
	}
});

test("polar patterns, proximity behavior, and worn FR shaping are physically realistic", () => {
	const A = loadAcoustics();
	const freqs = [63, 100, 200, 500, 1000, 2000, 4000, 6000, 8000, 12000];

	for (const id of OMNI_LAV_IDS) {
		const m = A.MICS[id];
		assert.equal(m.pattern, "omni");
		assert.equal(m.polarAlpha, 1.0);
		assert.equal(m.proximity.maxDb, 0);
		for (const d of [0.05, 0.1, 0.2, 0.5, 1.0]) {
			assert.equal(A.micProximityDbAtFreq(m, d, 100), 0, `${id} omni must have zero proximity at ${d}m`);
		}
		assert.equal(A.micPolarDbAtFreq(m, 90, 1000), 0);
		assert.equal(A.micPolarDbAtFreq(m, 180, 1000), 0);
		const resp = A.micResponseDb(id, { angleDeg: 0, distanceM: 0.2, freqsHz: freqs });
		assert.equal(resp.length, freqs.length);
		for (const v of resp) assert.ok(Number.isFinite(v), `${id} non-finite micResponseDb`);
	}

	for (const id of CARDIOID_LAV_IDS) {
		const m = A.MICS[id];
		assert.equal(m.pattern, "cardioid");
		assert.equal(m.polarAlpha, 0.50);
		assert.ok(m.proximity.maxDb > 0 && m.proximity.maxDb < A.MICS.sm58.proximity.maxDb);
		const r0 = A.micPolarDbAtFreq(m, 0, 1000);
		const r90 = A.micPolarDbAtFreq(m, 90, 1000);
		const r180 = A.micPolarDbAtFreq(m, 180, 1000);
		assert.ok(Math.abs(r0) < 0.2);
		assert.ok(r90 < -4.5 && r90 > -8.0, `${id} cardioid 90deg = ${r90}`);
		assert.ok(r180 < -18, `${id} cardioid 180deg = ${r180}`);
		assert.ok(A.micProximityDbAtFreq(m, 0.05, 100) > 1.0);
		assert.ok(A.micProximityDbAtFreq(m, 0.05, 100) < A.micProximityDbAtFreq(A.MICS.sm58, 0.05, 100));
	}

	for (const id of SUPERCARDIOID_LAV_IDS) {
		const m = A.MICS[id];
		assert.equal(m.pattern, "supercardioid");
		assert.ok(Math.abs(m.polarAlpha - 0.37) < 0.01);
		assert.ok(m.proximity.maxDb > 0 && m.proximity.maxDb < A.MICS.beta58a.proximity.maxDb);
		const r126 = A.micPolarDbAtFreq(m, 126, 1000);
		const r180 = A.micPolarDbAtFreq(m, 180, 1000);
		assert.ok(r126 < r180 - 6, `${id} supercardioid null at 126deg (${r126}) should be deeper than 180deg (${r180})`);
	}

	// Characteristic chest-placement FR shaping: sub-100 Hz roll-off, 150-300 Hz chest bump, 3-8 kHz presence lift.
	for (const id of EXPECTED_LAV_IDS) {
		const m = A.MICS[id];
		const resp = A.micResponseDb(id, { angleDeg: 0, distanceM: 0.5, freqsHz: [50, 200, 600, 1000, 5000, 6000] });
		assert.ok(resp[0] < resp[3], `${id} should roll off at 50 Hz vs 1 kHz`);
		assert.ok(Math.max(resp[4], resp[5]) > resp[3] + 1.0, `${id} should show HF presence lift at 5-6 kHz`);
		if (m.wornPosition === "chest") {
			assert.ok(resp[1] > resp[2] + 0.8, `${id} chest-worn lav should show sternum bump at 200 Hz vs 600 Hz`);
		} else {
			assert.ok(Math.abs(resp[1] - resp[2]) < 0.5, `${id} non-chest lav should avoid sternum cavity bump`);
		}
	}
});

test("MIC_CATEGORIES partitions SF.acoustics.MICS cleanly with Shure Lavalier & Headset and Push-to-Talk Podium groups", () => {
	const A = loadAcoustics();
	assert.ok(A.MIC_CATEGORIES && A.MIC_CATEGORIES.lavalier);
	assert.equal(A.MIC_CATEGORIES.lavalier.label, "Shure Lavalier & Headset");
	assert.deepEqual(Array.from(A.MIC_CATEGORIES.lavalier.ids), EXPECTED_LAV_IDS);

	assert.ok(A.MIC_CATEGORIES.podium);
	assert.equal(A.MIC_CATEGORIES.podium.id, "podium");
	assert.equal(A.MIC_CATEGORIES.podium.label, "Shure Push-to-Talk Podium");
	assert.deepEqual(Array.from(A.MIC_CATEGORIES.podium.ids), ["shure_mx412d", "shure_mx418d"]);

	const seen = new Set();
	for (const cat of Object.values(A.MIC_CATEGORIES)) {
		assert.ok(typeof cat.label === "string" && cat.label.length > 0);
		for (const id of cat.ids) {
			assert.ok(A.MICS[id], `category ${cat.id} references unknown mic ${id}`);
			assert.ok(!seen.has(id), `duplicate mic id ${id} in MIC_CATEGORIES`);
			seen.add(id);
		}
	}
	assert.equal(seen.size, Object.keys(A.MICS).length, "every mic in MICS must belong to a category");
});

test("Shure Push-to-Talk Podium mics (shure_mx412d, shure_mx418d) schema, polar rejection, and podiumMicDefaults", () => {
	const A = loadAcoustics();
	const PODIUM_IDS = ["shure_mx412d", "shure_mx418d"];
	const requiredFields = [
		"id", "name", "model", "category", "type", "pattern", "polarAlpha",
		"fr", "proximity", "sensitivityMvPa", "selfNoiseDbA", "maxSplDb", "hpfHintHz"
	];

	for (const id of PODIUM_IDS) {
		const m = A.MICS[id];
		assert.ok(m, `missing podium mic ${id}`);
		assert.equal(A.getMic(id), m);
		for (const field of requiredFields) {
			assert.ok(m[field] !== undefined && m[field] !== null, `${id} missing ${field}`);
		}
		assert.equal(m.id, id);
		assert.equal(m.category, "podium");
		assert.equal(m.pushToTalk, true);
		assert.equal(m.podium, true);
		assert.equal(m.gooseneck, true);
		assert.equal(m.phantom, true);
		assert.equal(m.worn, false);
		assert.equal(m.type, "condenser");
		assert.equal(m.sensitivityMvPa, 17.8);
		assert.equal(m.selfNoiseDbA, 28.0);
		assert.equal(m.maxSplDb, 124.0);

		let prevHz = 0;
		for (const p of m.fr) {
			assert.ok(Number.isFinite(p.hz) && p.hz > prevHz, `${id} FR hz must strictly increase`);
			assert.ok(Number.isFinite(p.db) && p.db >= -20 && p.db <= 12, `${id} FR db out of range`);
			prevHz = p.hz;
		}

		// Gentle low roll-off below 80 Hz and +3..+4.5 dB presence lift around 4-6 kHz.
		const resp = A.micResponseDb(id, { angleDeg: 0, distanceM: 0.5, freqsHz: [50, 80, 1000, 4000, 5500] });
		assert.ok(resp[0] < resp[1] && resp[1] < resp[2], `${id} should roll off gently below 80 Hz`);
		const lift = Math.max(resp[3], resp[4]) - resp[2];
		assert.ok(lift >= 3.0 && lift <= 4.5, `${id} presence lift ${lift} dB should be +3..+4.5 dB`);
	}

	// Cardioid (MX412D/C) vs Supercardioid (MX418D/S) polar rejection.
	const mx412 = A.MICS.shure_mx412d;
	assert.equal(mx412.pattern, "cardioid");
	assert.equal(mx412.polarAlpha, 0.50);
	assert.equal(mx412.hpfHintHz, 120);
	assert.ok(Math.abs(A.micPolarDbAtFreq(mx412, 0, 1000)) < 0.2);
	const c90 = A.micPolarDbAtFreq(mx412, 90, 1000);
	const c180 = A.micPolarDbAtFreq(mx412, 180, 1000);
	assert.ok(c90 < -4.5 && c90 > -8.0, `mx412d 90deg = ${c90}`);
	assert.ok(c180 < -18, `mx412d 180deg = ${c180}`);

	const mx418 = A.MICS.shure_mx418d;
	assert.equal(mx418.pattern, "supercardioid");
	assert.equal(mx418.polarAlpha, 0.37);
	assert.equal(mx418.hpfHintHz, 140);
	const s126 = A.micPolarDbAtFreq(mx418, 126, 1000);
	const s180 = A.micPolarDbAtFreq(mx418, 180, 1000);
	assert.ok(s126 < s180 - 6, `mx418d supercardioid null at 126deg (${s126}) should be deeper than 180deg (${s180})`);

	// podiumMicDefaults: lectern/podium coordinates (y: 1.35, aimed at talker mouth) + pushToTalk: true.
	assert.equal(typeof A.podiumMicDefaults, "function");
	const d1 = A.podiumMicDefaults("shure_mx412d", { x: 1.2, z: -3.5 });
	assert.equal(d1.micId, "shure_mx412d");
	assert.equal(d1.pushToTalk, true);
	assert.equal(d1.podium, true);
	assert.equal(d1.gooseneck, true);
	assert.equal(d1.worn, false);
	assert.equal(d1.pos.x, 1.2);
	assert.equal(d1.pos.y, 1.35);
	assert.equal(d1.pos.z, -3.5);
	assert.deepEqual(d1.position, d1.pos);
	assert.deepEqual(d1.aimDeg, d1.aim);
	assert.ok(d1.aim.el > 20 && d1.aim.el < 60, `expected upward gooseneck aim toward mouth, got el=${d1.aim.el}`);

	const basis = A.computeAimBasis(d1.aim);
	assert.ok(Math.abs(d1.pos.x + basis.f[0] * d1.sourceDistM - d1.talkerPos.x) < 0.01);
	assert.ok(Math.abs(d1.pos.y + basis.f[1] * d1.sourceDistM - d1.talkerPos.y) < 0.01);
	assert.ok(Math.abs(d1.pos.z + basis.f[2] * d1.sourceDistM - d1.talkerPos.z) < 0.01);

	const d2 = A.podiumMicDefaults("shure_mx418d", { x: -1.0, z: -2.0, az: 90 });
	assert.equal(d2.pushToTalk, true);
	assert.equal(d2.pos.y, 1.35);
	assert.ok(d2.talkerPos.x < d2.pos.x - 0.2, "talker stands behind rotated podium");
});

test("wornMicDefaults, placement EQ delta, and clothing rustle helpers work accurately", () => {
	const A = loadAcoustics();
	const talker = { x: 1.5, y: 1.6, z: -3.0 };

	// Chest lav default: below mouth, slightly forward (+z when facing audience az=0), aimed steeply upward at mouth.
	const chest = A.wornMicDefaults("shure_wl185", talker);
	assert.equal(chest.worn, true);
	assert.equal(chest.wornPosition, "chest");
	assert.ok(chest.pos.y < talker.y - 0.15 && chest.pos.y > talker.y - 0.35);
	assert.ok(chest.pos.z > talker.z);
	assert.ok(chest.aim.el > 60 && chest.aim.el < 85);
	assert.deepEqual(chest.position, chest.pos);
	assert.deepEqual(chest.aimDeg, chest.aim);
	assert.ok(chest.sourceDistM > 0.15 && chest.sourceDistM < 0.30);

	// Verify 3D aim vector points directly back to talker mouth.
	const basis = A.computeAimBasis(chest.aim);
	assert.ok(Math.abs(chest.pos.x + basis.f[0] * chest.sourceDistM - talker.x) < 0.01);
	assert.ok(Math.abs(chest.pos.y + basis.f[1] * chest.sourceDistM - talker.y) < 0.01);
	assert.ok(Math.abs(chest.pos.z + basis.f[2] * chest.sourceDistM - talker.z) < 0.01);

	// Facing 90 deg (+x): chest offset rotates into +x rather than +z.
	const rotated = A.wornMicDefaults("shure_mx150", talker, { facingAz: 90 });
	assert.ok(rotated.pos.x > talker.x + 0.05);
	assert.ok(Math.abs(rotated.pos.z - talker.z) < 0.01);
	const rBasis = A.computeAimBasis(rotated.aim);
	assert.ok(Math.abs(rotated.pos.x + rBasis.f[0] * rotated.sourceDistM - talker.x) < 0.01);
	assert.ok(Math.abs(rotated.pos.y + rBasis.f[1] * rotated.sourceDistM - talker.y) < 0.01);
	assert.ok(Math.abs(rotated.pos.z + rBasis.f[2] * rotated.sourceDistM - talker.z) < 0.01);

	// Earset (MX153) sits close to cheek; forehead (TL45) sits above mouth aiming downward.
	const ear = A.wornMicDefaults("shure_mx153", talker);
	assert.equal(ear.wornPosition, "ear");
	assert.ok(ear.sourceDistM < chest.sourceDistM);
	const forehead = A.wornMicDefaults("shure_tl45", talker);
	assert.equal(forehead.wornPosition, "forehead");
	assert.ok(forehead.pos.y > talker.y + 0.05);
	assert.ok(forehead.aim.el < -45);

	// Non-worn handheld returns worn=false and zero rustle.
	const handheld = A.wornMicDefaults("sm58", talker);
	assert.equal(handheld.worn, false);
	assert.equal(handheld.clothingRustle, 0);

	// Placement EQ model: sternum > collar > ear at 220 Hz chest resonance, and ear > collar > sternum at 8 kHz.
	const eqSternum = A.wornPlacementEqDb("sternum", [220, 8000]);
	const eqCollar = A.wornPlacementEqDb("collar", [220, 8000]);
	const eqEar = A.wornPlacementEqDb("ear", [220, 8000]);
	assert.ok(eqSternum[0] > eqCollar[0] && eqCollar[0] > eqEar[0]);
	assert.ok(eqEar[1] > eqCollar[1] && eqCollar[1] > eqSternum[1]);

	// micResponseDb with explicit default wornPosition adds 0 dB delta (no double counting); switching to ear removes chest bump.
	const base = A.micResponseDb("shure_wl185", { angleDeg: 0, distanceM: 0.5, freqsHz: [220, 8000] });
	const same = A.micResponseDb("shure_wl185", { angleDeg: 0, distanceM: 0.5, freqsHz: [220, 8000], wornPosition: "sternum" });
	const movedEar = A.micResponseDb("shure_wl185", { angleDeg: 0, distanceM: 0.5, freqsHz: [220, 8000], wornPosition: "ear" });
	assert.ok(Math.abs(base[0] - same[0]) < 1e-5 && Math.abs(base[1] - same[1]) < 1e-5);
	assert.ok(movedEar[0] < base[0] - 1.5, "moving chest lav to ear removes chest bump at 220 Hz");
	assert.ok(movedEar[1] > base[1] + 3.0, "moving chest lav to ear restores HF above chin shadow");

	// Clothing rustle helper: directional chest lav > TwinPlex omni > earset > non-worn.
	const r184 = A.micClothingRustle("shure_wl184");
	const rTl47 = A.micClothingRustle("shure_tl47");
	const r153 = A.micClothingRustle("shure_mx153");
	const rSm58 = A.micClothingRustle("sm58");
	assert.ok(r184.factor > rTl47.factor && rTl47.factor > r153.factor && r153.factor > 0);
	assert.equal(rSm58.factor, 0);
	assert.equal(rSm58.rustleDbA, 0);
});

test("all three UI mic dropdowns read SF.acoustics.MICS dynamically (no hardcoded lists)", () => {
	const ioSrc = fs.readFileSync(path.join(SRC_WEB, "08_IoPatchEditor.js"), "utf8");
	const ssSrc = fs.readFileSync(path.join(SRC_WEB, "09_SuperStrip.js"), "utf8");
	const acSrc = fs.readFileSync(path.join(SRC_WEB, "36_AcousticDesigner.js"), "utf8");

	assert.match(ioSrc, /Object\.values\(SF\.acoustics\.MICS\)/);
	assert.match(ioSrc, /strip-mic-select-/);
	assert.match(ssSrc, /Object\.values\(SF\.acoustics\.MICS\)/);
	assert.match(ssSrc, /superstrip-mic-select-/);
	assert.match(acSrc, /ac\.MICS\s*\?\s*Object\.values\(ac\.MICS\)/);
	assert.match(acSrc, /acoustics-mic-select-/);
});
