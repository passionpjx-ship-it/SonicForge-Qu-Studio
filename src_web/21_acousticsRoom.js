// src_web/21_acousticsRoom.js
// Room acoustics physics: speed of sound, ISO 9613-1 air absorption, Sabine/Eyring/Fitzroy RT60,
// eigenmodes, Schroeder frequency, critical distance, deterministic 3D image-source + octave-tail
// binaural IR generator, and Schroeder backward-integration metrics (Contract C2).
var SF = globalThis.SF = globalThis.SF || {};
SF.acoustics = SF.acoustics || {};

(function (A) {
	"use strict";

	var BANDS = A.OCTAVE_BANDS || [63, 125, 250, 500, 1000, 2000, 4000, 8000];
	var LN1000 = 6.907755278982137; // ln(10^3) for -60 dB energy decay
	var DB_PER_NEPER_ENERGY = 10 / Math.LN10; // 4.342944819032518
	var HEAD_RADIUS_M = 0.0875;

	function clamp(v, lo, hi) {
		return v < lo ? lo : v > hi ? hi : v;
	}

	function mulberry32(seed) {
		var t = (seed >>> 0) || 1;
		return function () {
			t = (t + 0x6D2B79F5) >>> 0;
			var r = Math.imul(t ^ (t >>> 15), 1 | t);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	}

	function gaussianRng(rng) {
		var u1 = Math.max(1e-7, rng());
		var u2 = rng();
		return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
	}

	function speedOfSound(tempC) {
		var tc = typeof tempC === "number" && Number.isFinite(tempC) ? clamp(tempC, -30, 60) : 20;
		return 331.3 + 0.606 * tc;
	}

	// ISO 9613-1:1993 atmospheric sound attenuation coefficient (dB/m)
	function airAbsDbPerM(freqHz, tempC, humidityPct) {
		var f = Math.max(1, Number(freqHz) || 1000);
		var tc = typeof tempC === "number" && Number.isFinite(tempC) ? clamp(tempC, -30, 60) : 20;
		var rh = typeof humidityPct === "number" && Number.isFinite(humidityPct) ? clamp(humidityPct, 0.5, 100) : 50;
		var T = tc + 273.15;
		var T0 = 293.15;
		var T01 = 273.16;
		var pr = 101.325;
		var pa = 101.325;
		var paPr = pa / pr;
		var C = -6.8346 * Math.pow(T01 / T, 1.261) + 4.6151;
		var psatPr = Math.pow(10, C);
		var h = rh * psatPr / paPr;
		var tr = T / T0;

		var frO = paPr * (24 + 4.04e4 * h * (0.02 + h) / (0.391 + h));
		var frN = paPr * Math.pow(tr, -0.5) * (9 + 280 * h * Math.exp(-4.170 * (Math.pow(tr, -1 / 3) - 1)));
		var f2 = f * f;

		var term1 = 1.84e-11 * (1 / paPr) * Math.pow(tr, 0.5);
		var term2 = Math.pow(tr, -2.5) * (
			0.01275 * Math.exp(-2239.1 / T) / (frO + f2 / frO) +
			0.1068 * Math.exp(-3352.0 / T) / (frN + f2 / frN)
		);
		return 8.686 * f2 * (term1 + term2);
	}

	function getEffectiveSurfaceAlpha(room, surfaceName, freqHz) {
		var matId = room.surfaces[surfaceName];
		var mat = A.getMaterial(matId);
		var alpha = mat.alpha[freqHz] != null ? mat.alpha[freqHz] : 0.1;
		if (surfaceName === "floor" && room.audiencePct > 0 && matId !== "audience_seated" && matId !== "audience_standing") {
			var audMat = A.getMaterial(room.audienceType === "seated" ? "audience_seated" : "audience_standing");
			var audAlpha = audMat.alpha[freqHz] != null ? audMat.alpha[freqHz] : 0.8;
			var audFrac = 0.68 * (room.audiencePct / 100);
			alpha = alpha * (1 - audFrac) + audAlpha * audFrac;
		}
		return clamp(alpha, 0.005, 0.998);
	}

	function estimateSpeakerQ(source) {
		if (!source) return 2;
		if (typeof source === "number" && Number.isFinite(source)) return clamp(source, 0.5, 100);
		if (typeof source.q === "number" && Number.isFinite(source.q)) return clamp(source.q, 0.5, 100);
		var spkId = source.speakerId;
		if (spkId && A.SPEAKERS && A.SPEAKERS[spkId]) {
			var dir = A.SPEAKERS[spkId].directivity;
			if (dir && Array.isArray(dir.horizDeg) && Array.isArray(dir.vertDeg)) {
				var midIdx = Math.min(dir.horizDeg.length - 1, Math.floor(dir.horizDeg.length * 0.5));
				var hDeg = Math.max(10, dir.horizDeg[midIdx] || 90);
				var vDeg = Math.max(10, dir.vertDeg[midIdx] || 60);
				// Approximate rectangular horn solid-angle directivity factor Q
				return clamp((41253 / (hDeg * vDeg)) * 0.78, 2.0, 48);
			}
		}
		return 2;
	}

	function computeModes(w, h, l, c, maxHz, isOutdoor) {
		if (isOutdoor) return [];
		var modes = [];
		var maxOrder = 6;
		for (var nx = 0; nx <= maxOrder; nx++) {
			for (var ny = 0; ny <= maxOrder; ny++) {
				for (var nz = 0; nz <= maxOrder; nz++) {
					if (nx === 0 && ny === 0 && nz === 0) continue;
					var hz = 0.5 * c * Math.sqrt((nx / w) * (nx / w) + (ny / h) * (ny / h) + (nz / l) * (nz / l));
					if (hz > maxHz) continue;
					var nzCount = (nx > 0 ? 1 : 0) + (ny > 0 ? 1 : 0) + (nz > 0 ? 1 : 0);
					var type = nzCount === 1 ? "axial" : nzCount === 2 ? "tangential" : "oblique";
					var axis = "";
					if (nzCount === 1) {
						axis = nx > 0 ? "width" : ny > 0 ? "height" : "length";
					} else if (nzCount === 2) {
						axis = nx === 0 ? "height-length" : ny === 0 ? "width-length" : "width-height";
					} else {
						axis = "3d";
					}
					modes.push({
						hz: Number(hz.toFixed(1)),
						type: type,
						order: [nx, ny, nz],
						axis: axis
					});
				}
			}
		}
		modes.sort(function (a, b) { return a.hz - b.hz; });
		return modes.slice(0, 64);
	}

	function computeRoom(roomInput) {
		var room = A.normalizeRoom(roomInput);
		var l = room.l;
		var w = room.w;
		var h = room.h;
		var volume = l * w * h;
		var areas = {
			floor: w * l,
			ceiling: w * l,
			front: w * h,
			back: w * h,
			left: l * h,
			right: l * h
		};
		var surfaceArea = areas.floor + areas.ceiling + areas.front + areas.back + areas.left + areas.right;
		var openArea = 0;
		var surfNames = ["floor", "ceiling", "front", "back", "left", "right"];
		for (var si = 0; si < surfNames.length; si++) {
			if (room.surfaces[surfNames[si]] === "open_air") openArea += areas[surfNames[si]];
		}
		var isOutdoor = Boolean(room.openAir) || (openArea / surfaceArea) >= 0.45;
		var c = speedOfSound(room.tempC);
		var sabineCoeff = 55.26 / c;

		var airMap = {};
		var rt60Sabine = {};
		var rt60Eyring = {};
		var rt60Fitzroy = {};
		var rt60 = {};
		var roomConstant = {};

		for (var bi = 0; bi < BANDS.length; bi++) {
			var f = BANDS[bi];
			var airDb = airAbsDbPerM(f, room.tempC, room.humidityPct);
			airMap[f] = airDb;
			var mEnergy = airDb / DB_PER_NEPER_ENERGY;
			var airTerm = 4 * mEnergy * volume;

			var aFloor = getEffectiveSurfaceAlpha(room, "floor", f);
			var aCeil = getEffectiveSurfaceAlpha(room, "ceiling", f);
			var aFront = getEffectiveSurfaceAlpha(room, "front", f);
			var aBack = getEffectiveSurfaceAlpha(room, "back", f);
			var aLeft = getEffectiveSurfaceAlpha(room, "left", f);
			var aRight = getEffectiveSurfaceAlpha(room, "right", f);

			var absTotal =
				areas.floor * aFloor +
				areas.ceiling * aCeil +
				areas.front * aFront +
				areas.back * aBack +
				areas.left * aLeft +
				areas.right * aRight;
			var alphaBar = clamp(absTotal / surfaceArea, 0.005, 0.998);

			var sSab = sabineCoeff * volume / Math.max(1e-3, absTotal + airTerm);
			var eyrDen = -surfaceArea * Math.log(1 - alphaBar) + airTerm;
			var sEyr = sabineCoeff * volume / Math.max(1e-3, eyrDen);

			var sFC = areas.floor + areas.ceiling;
			var sFB = areas.front + areas.back;
			var sLR = areas.left + areas.right;
			var alphaFC = clamp((areas.floor * aFloor + areas.ceiling * aCeil) / sFC, 0.005, 0.998);
			var alphaFB = clamp((areas.front * aFront + areas.back * aBack) / sFB, 0.005, 0.998);
			var alphaLR = clamp((areas.left * aLeft + areas.right * aRight) / sLR, 0.005, 0.998);

			var fitzRaw = (sabineCoeff * volume / (surfaceArea * surfaceArea)) * (
				sFC / Math.max(1e-4, -Math.log(1 - alphaFC)) +
				sFB / Math.max(1e-4, -Math.log(1 - alphaFB)) +
				sLR / Math.max(1e-4, -Math.log(1 - alphaLR))
			);
			var sFitz = 1 / (1 / Math.max(0.01, fitzRaw) + airTerm / Math.max(1e-3, sabineCoeff * volume));

			var alphaSpread = Math.max(alphaFC, alphaFB, alphaLR) - Math.min(alphaFC, alphaFB, alphaLR);
			var fitzWeight = clamp((alphaSpread - 0.05) / 0.35, 0, 0.5);
			var blended = (1 - fitzWeight) * sEyr + fitzWeight * sFitz;

			if (isOutdoor) {
				blended = clamp(Math.min(sEyr, 0.16 + 0.09 * Math.exp(-f / 1200)), 0.05, 0.32);
				sSab = Math.min(sSab, 0.35);
				sEyr = Math.min(sEyr, 0.32);
				sFitz = Math.min(sFitz, 0.32);
			} else {
				sSab = clamp(sSab, 0.05, 25);
				sEyr = clamp(sEyr, 0.05, 22);
				sFitz = clamp(sFitz, 0.05, 22);
				blended = clamp(blended, 0.05, 20);
			}

			rt60Sabine[f] = Number(sSab.toFixed(3));
			rt60Eyring[f] = Number(sEyr.toFixed(3));
			rt60Fitzroy[f] = Number(sFitz.toFixed(3));
			rt60[f] = Number(blended.toFixed(3));
			roomConstant[f] = isOutdoor ? 1e9 : Math.max(1, (surfaceArea * alphaBar) / Math.max(0.002, 1 - alphaBar) + airTerm);
		}

		var rt60Mid = Number(((rt60[500] + rt60[1000]) * 0.5).toFixed(3));
		var schroederHz = isOutdoor ? 0 : Math.round(2000 * Math.sqrt(rt60Mid / Math.max(1, volume)));
		var rcMid = (roomConstant[500] + roomConstant[1000]) * 0.5;

		var criticalDistance = function (qOrSource) {
			if (isOutdoor) return 999;
			var q = estimateSpeakerQ(qOrSource);
			return Number((0.141 * Math.sqrt(q * rcMid)).toFixed(2));
		};

		var modeCap = Math.max(250, Math.min(480, schroederHz * 1.4 || 300));
		var modes = computeModes(w, h, l, c, modeCap, isOutdoor);

		return {
			room: room,
			isOutdoor: isOutdoor,
			volume: Number(volume.toFixed(1)),
			surfaceArea: Number(surfaceArea.toFixed(1)),
			surfaceAreas: areas,
			speedOfSound: Number(c.toFixed(2)),
			airAbsDbPerM: airMap,
			roomConstant: roomConstant,
			rt60Sabine: rt60Sabine,
			rt60Eyring: rt60Eyring,
			rt60Fitzroy: rt60Fitzroy,
			rt60: rt60,
			rt60Mid: rt60Mid,
			schroederHz: schroederHz,
			criticalDistance: criticalDistance,
			criticalDistM: criticalDistance(2),
			modes: modes
		};
	}

	function computeAimBasis(aim) {
		var az = ((aim && typeof aim.az === "number" ? aim.az : 0) * Math.PI) / 180;
		var el = ((aim && typeof aim.el === "number" ? aim.el : 0) * Math.PI) / 180;
		var cosEl = Math.cos(el);
		// az=0 -> +z (downstage toward audience), az=90 -> +x, az=180 -> -z (upstage)
		var fx = Math.sin(az) * cosEl;
		var fy = Math.sin(el);
		var fz = Math.cos(az) * cosEl;
		// right = up(0,1,0) x forward  -> (fz, 0, -fx) normalized
		var rx = Math.cos(az);
		var ry = 0;
		var rz = -Math.sin(az);
		// up = forward x right
		var ux = fy * rz - fz * ry;
		var uy = fz * rx - fx * rz;
		var uz = fx * ry - fy * rx;
		return {
			f: [fx, fy, fz],
			r: [rx, ry, rz],
			u: [ux, uy, uz]
		};
	}

	function vectorToAzElDeg(dx, dy, dz, aim) {
		var b = computeAimBasis(aim);
		var mag = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
		var vx = dx / mag;
		var vy = dy / mag;
		var vz = dz / mag;
		var fwdProj = vx * b.f[0] + vy * b.f[1] + vz * b.f[2];
		var rgtProj = vx * b.r[0] + vy * b.r[1] + vz * b.r[2];
		var upProj = vx * b.u[0] + vy * b.u[1] + vz * b.u[2];
		var azDeg = Math.atan2(rgtProj, fwdProj) * 180 / Math.PI;
		var horiz = Math.sqrt(fwdProj * fwdProj + rgtProj * rgtProj);
		var elDeg = Math.atan2(upProj, horiz) * 180 / Math.PI;
		return { azDeg: azDeg, elDeg: elDeg };
	}

	// Apply a 1-pole lowpass filter in-place (returns lowpass output array)
	function onePoleLowpass(input, cutoffHz, sr) {
		var n = input.length;
		var out = new Float32Array(n);
		var x = Math.exp(-2 * Math.PI * clamp(cutoffHz, 20, sr * 0.45) / sr);
		var b0 = 1 - x;
		var y = 0;
		for (var i = 0; i < n; i++) {
			y = b0 * input[i] + x * y;
			out[i] = y;
		}
		return out;
	}

	// Synthesize an octave-band array back to a single broadband signal using a complementary
	// split tree (exact flat sum when all bands carry equal gain, minimal ringing).
	function combineOctaveBands(bandBufs, sr) {
		var n = bandBufs[0].length;
		var cuts = [88.4, 176.8, 353.6, 707.1, 1414.2, 2828.4, 5656.9];
		// Two-pass lowpass difference approximates 12 dB/oct octave separation while keeping
		// sum(bands) = input when gains are equal.
		var out = new Float32Array(n);
		var prevLow = null;
		for (var b = 0; b < BANDS.length; b++) {
			var src = bandBufs[b];
			var shaped = new Float32Array(n);
			var low = b < cuts.length ? onePoleLowpass(src, cuts[b], sr) : null;
			if (b === 0) {
				for (var i = 0; i < n; i++) shaped[i] = low[i];
			} else if (b === BANDS.length - 1) {
				var hiSrc = onePoleLowpass(src, cuts[b - 1], sr);
				for (var j = 0; j < n; j++) shaped[j] = src[j] - hiSrc[j];
			} else {
				var loPrev = onePoleLowpass(src, cuts[b - 1], sr);
				for (var k = 0; k < n; k++) shaped[k] = low[k] - loPrev[k];
			}
			prevLow = shaped;
			for (var m = 0; m < n; m++) out[m] += prevLow[m];
		}
		return out;
	}

	function biquadBandpassInPlace(buf, centerHz, q, sr) {
		var w0 = 2 * Math.PI * clamp(centerHz, 25, sr * 0.45) / sr;
		var cosW = Math.cos(w0);
		var sinW = Math.sin(w0);
		var alpha = sinW / (2 * Math.max(0.25, q));
		var a0 = 1 + alpha;
		var b0 = alpha / a0;
		var b2 = -alpha / a0;
		var a1 = (-2 * cosW) / a0;
		var a2 = (1 - alpha) / a0;
		var x1 = 0, x2 = 0, y1 = 0, y2 = 0;
		for (var i = 0; i < buf.length; i++) {
			var x0 = buf[i];
			var y0 = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2;
			buf[i] = y0;
			x2 = x1; x1 = x0;
			y2 = y1; y1 = y0;
		}
	}

	function writeFracSample(buf, delaySamples, val) {
		var idx = Math.floor(delaySamples);
		if (idx < 0 || idx >= buf.length - 1) return;
		var frac = delaySamples - idx;
		buf[idx] += val * (1 - frac);
		buf[idx + 1] += val * frac;
	}

	function linearRegSlope(xs, ys) {
		var n = xs.length;
		if (n < 4) return null;
		var mx = 0, my = 0;
		for (var i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
		mx /= n; my /= n;
		var num = 0, den = 0;
		for (var j = 0; j < n; j++) {
			var dx = xs[j] - mx;
			num += dx * (ys[j] - my);
			den += dx * dx;
		}
		if (den < 1e-12) return null;
		return num / den;
	}

	function analyzeIrSchroeder(left, right, sr, roomRt60Mid) {
		var n = left.length;
		var energy = new Float64Array(n);
		var peakIdx = 0;
		var peakE = 0;
		for (var i = 0; i < n; i++) {
			var e = left[i] * left[i] + right[i] * right[i];
			energy[i] = e;
			if (e > peakE) { peakE = e; peakIdx = i; }
		}
		var edc = new Float64Array(n);
		var acc = 0;
		for (var k = n - 1; k >= 0; k--) {
			acc += energy[k];
			edc[k] = acc;
		}
		var totalE = Math.max(1e-18, edc[peakIdx] || edc[0]);
		var edcDb = new Float32Array(n);
		for (var m = 0; m < n; m++) {
			var rel = Math.max(1e-12, edc[m] / totalE);
			edcDb[m] = 10 * Math.log10(rel);
		}

		var end50 = Math.min(n - 1, peakIdx + Math.round(0.050 * sr));
		var end80 = Math.min(n - 1, peakIdx + Math.round(0.080 * sr));
		var e50 = Math.max(0, edc[peakIdx] - edc[end50]);
		var e80 = Math.max(0, edc[peakIdx] - edc[end80]);
		var eLate80 = Math.max(1e-15, edc[end80]);
		var d50 = clamp(e50 / totalE, 0, 1);
		var c80 = clamp(10 * Math.log10(Math.max(1e-12, e80) / eLate80), -30, 45);

		// EDT (0 to -10 dB extrapolated x6)
		var step = Math.max(1, Math.floor(sr / 1000));
		var xsEdt = [], ysEdt = [];
		var xsT20 = [], ysT20 = [];
		var xsT30 = [], ysT30 = [];
		for (var idx = peakIdx; idx < n; idx += step) {
			var d = edcDb[idx];
			var t = (idx - peakIdx) / sr;
			if (d <= 0 && d >= -10) { xsEdt.push(t); ysEdt.push(d); }
			if (d <= -5 && d >= -25) { xsT20.push(t); ysT20.push(d); }
			if (d <= -5 && d >= -35) { xsT30.push(t); ysT30.push(d); }
		}
		var slopeEdt = linearRegSlope(xsEdt, ysEdt);
		var edtSec = slopeEdt && slopeEdt < -0.5 ? -60 / slopeEdt : roomRt60Mid;
		var slopeT30 = linearRegSlope(xsT30, ysT30);
		var slopeT20 = linearRegSlope(xsT20, ysT20);
		var rt60Est = slopeT30 && slopeT30 < -0.5 && xsT30.length >= 10
			? -60 / slopeT30
			: slopeT20 && slopeT20 < -0.5 && xsT20.length >= 8
				? -60 / slopeT20
				: roomRt60Mid;
		rt60Est = clamp(rt60Est, 0.05, 20);
		edtSec = clamp(edtSec, 0.04, 20);

		// Simplified IEC 60268-16 MTF -> STI estimate driven by the measured IR decay
		var modFreqs = [0.63, 0.8, 1.0, 1.25, 1.6, 2.0, 2.5, 3.15, 4.0, 5.0, 6.3, 8.0, 10.0, 12.5];
		var snrFromC80 = Math.pow(10, clamp(c80 + 4, -15, 15) / 10);
		var mtfSum = 0;
		for (var mi = 0; mi < modFreqs.length; mi++) {
			var F = modFreqs[mi];
			var mRev = 1 / Math.sqrt(1 + Math.pow((2 * Math.PI * F * Math.max(0.05, edtSec)) / 13.8, 2));
			var mSnr = snrFromC80 / (1 + snrFromC80);
			var m = clamp(mRev * (0.45 + 0.55 * mSnr), 0.001, 0.999);
			var ti = (10 * Math.log10(m / (1 - m)) + 15) / 30;
			mtfSum += clamp(ti, 0, 1);
		}
		var stiApprox = Number(clamp(mtfSum / modFreqs.length, 0, 1).toFixed(3));

		return {
			directMs: Number(((peakIdx / sr) * 1000).toFixed(2)),
			edtMs: Number((edtSec * 1000).toFixed(1)),
			rt60: Number(rt60Est.toFixed(3)),
			c80: Number(c80.toFixed(2)),
			d50: Number(d50.toFixed(3)),
			stiApprox: stiApprox
		};
	}

	function intersectAxisPlane(imgX, imgY, imgZ, lstX, lstY, lstZ, axis, planeVal) {
		var t = 0.5;
		if (axis === "x") {
			var dx = lstX - imgX;
			t = Math.abs(dx) > 1e-6 ? (planeVal - imgX) / dx : 0.5;
		} else if (axis === "y") {
			var dy = lstY - imgY;
			t = Math.abs(dy) > 1e-6 ? (planeVal - imgY) / dy : 0.5;
		} else {
			var dz = lstZ - imgZ;
			t = Math.abs(dz) > 1e-6 ? (planeVal - imgZ) / dz : 0.5;
		}
		t = clamp(t, 0, 1);
		return {
			x: Number((imgX + (lstX - imgX) * t).toFixed(2)),
			y: Number((imgY + (lstY - imgY) * t).toFixed(2)),
			z: Number((imgZ + (lstZ - imgZ) * t).toFixed(2))
		};
	}

	function generateIR(opts) {
		var o = opts && typeof opts === "object" ? opts : {};
		var info = computeRoom(o.room);
		var room = info.room;
		var l = room.l, w = room.w, h = room.h;
		var c = info.speedOfSound;
		var sr = clamp(Math.round(o.sampleRate || 48000), 8000, 96000);
		var maxOrder = clamp(Math.round(o.maxOrder != null ? o.maxOrder : 3), 0, 4);
		var seed = (o.seed != null ? o.seed : 1337) >>> 0;
		var rng = mulberry32(seed);

		var defaultDur = info.isOutdoor ? 0.55 : clamp(info.rt60Mid * 1.35 + 0.15, 0.65, 3.6);
		var durSec = clamp(o.durationSec != null ? o.durationSec : defaultDur, 0.15, 6.0);
		var nSamples = Math.max(256, Math.round(durSec * sr));

		var srcIn = o.source || {};
		var lstIn = o.listener || {};
		var sx = clamp(srcIn.x != null ? srcIn.x : 0, -w * 0.5 + 0.05, w * 0.5 - 0.05);
		var sy = clamp(srcIn.y != null ? srcIn.y : 1.5, 0.05, h - 0.05);
		var sz = clamp(srcIn.z != null ? srcIn.z : -l * 0.5 + 3.2, -l * 0.5 + 0.05, l * 0.5 - 0.05);
		var lx = clamp(lstIn.x != null ? lstIn.x : 0, -w * 0.5 + 0.05, w * 0.5 - 0.05);
		var ly = clamp(lstIn.y != null ? lstIn.y : 1.65, 0.05, h - 0.05);
		var lz = clamp(lstIn.z != null ? lstIn.z : l * 0.5 - 3.6, -l * 0.5 + 0.05, l * 0.5 - 0.05);
		var yaw = typeof lstIn.yaw === "number" && Number.isFinite(lstIn.yaw) ? lstIn.yaw : 0;
		// Three.js listener right ear vector (yaw=0 looks along -z, so right is +x)
		var earRx = Math.cos(yaw);
		var earRz = Math.sin(yaw);

		var spkId = srcIn.speakerId;
		var spkAim = srcIn.aim || { az: 0, el: 0 };
		var hasSpeaker = Boolean(spkId && A.SPEAKERS && A.SPEAKERS[spkId] && typeof A.speakerOffAxisDb === "function");

		// Precompute surface reflectivities sqrt(1 - alpha) per band
		var surfNames = ["floor", "ceiling", "front", "back", "left", "right"];
		var surfRefl = {};
		for (var si = 0; si < surfNames.length; si++) {
			var sn = surfNames[si];
			var arr = new Float32Array(BANDS.length);
			for (var bi = 0; bi < BANDS.length; bi++) {
				var aVal = getEffectiveSurfaceAlpha(room, sn, BANDS[bi]);
				arr[bi] = Math.sqrt(Math.max(0.002, 1 - aVal));
			}
			surfRefl[sn] = arr;
		}

		// Octave-band early reflection accumulators
		var earlyBandsL = [];
		var earlyBandsR = [];
		for (var b0 = 0; b0 < BANDS.length; b0++) {
			earlyBandsL.push(new Float32Array(nSamples));
			earlyBandsR.push(new Float32Array(nSamples));
		}

		var reflections = [];
		var directDist = Math.max(0.1, Math.sqrt((lx - sx) * (lx - sx) + (ly - sy) * (ly - sy) + (lz - sz) * (lz - sz)));
		var directDelaySec = directDist / c;
		var directEnergyBands = new Float32Array(BANDS.length);

		for (var nx = -maxOrder; nx <= maxOrder; nx++) {
			var maxNy = maxOrder - Math.abs(nx);
			for (var ny = -maxNy; ny <= maxNy; ny++) {
				var maxNz = maxNy - Math.abs(ny);
				for (var nz = -maxNz; nz <= maxNz; nz++) {
					var order = Math.abs(nx) + Math.abs(ny) + Math.abs(nz);
					var ix = (nx % 2 === 0) ? (nx * w + sx) : (nx * w - sx);
					var iy = (ny % 2 === 0) ? (ny * h + sy) : ((ny + 1) * h - sy);
					var iz = (nz % 2 === 0) ? (nz * l + sz) : (nz * l - sz);

					var dx = ix - lx;
					var dy = iy - ly;
					var dz = iz - lz;
					var dist = Math.max(0.1, Math.sqrt(dx * dx + dy * dy + dz * dz));
					var baseDelaySec = dist / c;
					if (baseDelaySec >= durSec - 0.002) continue;

					var nRight = nx > 0 ? Math.ceil(nx / 2) : Math.floor(-nx / 2);
					var nLeft = nx < 0 ? Math.ceil(-nx / 2) : Math.floor(nx / 2);
					var nCeil = ny > 0 ? Math.ceil(ny / 2) : Math.floor(-ny / 2);
					var nFloor = ny < 0 ? Math.ceil(-ny / 2) : Math.floor(ny / 2);
					var nBack = nz > 0 ? Math.ceil(nz / 2) : Math.floor(-nz / 2);
					var nFront = nz < 0 ? Math.ceil(-nz / 2) : Math.floor(nz / 2);

					// Binaural Woodworth spherical-head ITD
					var sinTheta = clamp((dx * earRx + dz * earRz) / dist, -1, 1);
					var theta = Math.asin(Math.abs(sinTheta));
					var itdSec = (HEAD_RADIUS_M / c) * (theta + Math.sin(theta));
					var delayL = (sinTheta >= 0 ? baseDelaySec + itdSec * 0.5 : baseDelaySec - itdSec * 0.5) * sr;
					var delayR = (sinTheta >= 0 ? baseDelaySec - itdSec * 0.5 : baseDelaySec + itdSec * 0.5) * sr;

					// Optional speaker directivity from image departure direction (approx lst-src)
					var spkDbArr = null;
					if (hasSpeaker) {
						var ang = vectorToAzElDeg(lx - ix, ly - iy, lz - iz, spkAim);
						spkDbArr = A.speakerOffAxisDb(spkId, {
							azimuthDeg: ang.azDeg,
							elevationDeg: ang.elDeg,
							freqsHz: BANDS
						});
					}

					var signFlip = (order % 2 === 1) ? -1 : 1;
					var invDist = 1 / dist;
					var midGainSum = 0;

					for (var bi2 = 0; bi2 < BANDS.length; bi2++) {
						var fBand = BANDS[bi2];
						var wallR =
							Math.pow(surfRefl.right[bi2], nRight) *
							Math.pow(surfRefl.left[bi2], nLeft) *
							Math.pow(surfRefl.ceiling[bi2], nCeil) *
							Math.pow(surfRefl.floor[bi2], nFloor) *
							Math.pow(surfRefl.back[bi2], nBack) *
							Math.pow(surfRefl.front[bi2], nFront);
						var airLossDb = -info.airAbsDbPerM[fBand] * dist;
						var spkGain = spkDbArr ? Math.pow(10, spkDbArr[bi2] / 20) : 1;
						var amp = invDist * wallR * Math.pow(10, airLossDb / 20) * spkGain;

						// Frequency-dependent ILD head shadow
						var shadow = clamp((fBand - 300) / 3700, 0, 1);
						var ipsiGain = Math.pow(10, (1.4 * Math.abs(sinTheta) * shadow) / 20);
						var contraGain = Math.pow(10, (-8.5 * Math.abs(sinTheta) * shadow) / 20);
						var gL = sinTheta >= 0 ? contraGain : ipsiGain;
						var gR = sinTheta >= 0 ? ipsiGain : contraGain;

						writeFracSample(earlyBandsL[bi2], delayL, signFlip * amp * gL);
						writeFracSample(earlyBandsR[bi2], delayR, signFlip * amp * gR);

						if (order === 0) directEnergyBands[bi2] = amp * amp;
						if (bi2 >= 2 && bi2 <= 5) midGainSum += amp;
					}

					if (order >= 1 && order <= 2) {
						var avgGain = midGainSum / 4;
						var relGain = avgGain * directDist; // relative to direct = 1
						var hit = { x: Number(((sx + lx) * 0.5).toFixed(2)), y: Number(((sy + ly) * 0.5).toFixed(2)), z: Number(((sz + lz) * 0.5).toFixed(2)) };
						var surfaceLabel = "multi";
						if (order === 1) {
							if (nx === 1) { hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "x", w * 0.5); surfaceLabel = "right"; }
							else if (nx === -1) { hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "x", -w * 0.5); surfaceLabel = "left"; }
							else if (ny === 1) { hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "y", h); surfaceLabel = "ceiling"; }
							else if (ny === -1) { hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "y", 0); surfaceLabel = "floor"; }
							else if (nz === 1) { hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "z", l * 0.5); surfaceLabel = "back"; }
							else if (nz === -1) { hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "z", -l * 0.5); surfaceLabel = "front"; }
						} else if (Math.abs(ny) > 0) {
							hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "y", ny > 0 ? h : 0);
							surfaceLabel = ny > 0 ? "ceiling+" : "floor+";
						} else if (Math.abs(nx) >= Math.abs(nz)) {
							hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "x", nx > 0 ? w * 0.5 : -w * 0.5);
							surfaceLabel = nx > 0 ? "right+" : "left+";
						} else {
							hit = intersectAxisPlane(ix, iy, iz, lx, ly, lz, "z", nz > 0 ? l * 0.5 : -l * 0.5);
							surfaceLabel = nz > 0 ? "back+" : "front+";
						}
						if (relGain > 0.03) {
							reflections.push({
								order: order,
								surface: surfaceLabel,
								src: { x: Number(sx.toFixed(2)), y: Number(sy.toFixed(2)), z: Number(sz.toFixed(2)) },
								hit: hit,
								dst: { x: Number(lx.toFixed(2)), y: Number(ly.toFixed(2)), z: Number(lz.toFixed(2)) },
								delayMs: Number((baseDelaySec * 1000).toFixed(2)),
								gain: Number(clamp(relGain, 0, 1).toFixed(3))
							});
						}
					}
				}
			}
		}

		reflections.sort(function (a, b) { return b.gain - a.gain; });
		var topReflections = reflections.slice(0, 18).sort(function (a, b) { return a.delayMs - b.delayMs; });

		var left = combineOctaveBands(earlyBandsL, sr);
		var right = combineOctaveBands(earlyBandsR, sr);

		// Octave-band-shaped decorrelated diffuse tail starting smoothly around mixing time
		if (!info.isOutdoor) {
			var tMixSec = clamp(Math.sqrt(info.volume) / 50 + 0.015, 0.025, 0.14);
			var startSample = Math.max(0, Math.min(nSamples - 1, Math.floor((directDelaySec + 0.008) * sr)));
			var qSrc = estimateSpeakerQ(srcIn);

			for (var tb = 0; tb < BANDS.length; tb++) {
				var fb = BANDS[tb];
				var rtB = Math.max(0.08, info.rt60[fb]);
				var decayRate = LN1000 / (rtB * sr);
				var rcB = info.roomConstant[fb];
				// Sabine-Hopkins diffuse energy ratio relative to direct path energy at listener
				var dirE = Math.max(1e-8, directEnergyBands[tb]);
				var revTotalE = dirE * ((16 * Math.PI * directDist * directDist) / (qSrc * Math.max(1, rcB)));
				// Account for already-present early reflections (~25% of energy for order 3)
				var tailEnergy = revTotalE * 0.72;
				var bandNorm = Math.sqrt(Math.max(0, tailEnergy) * (2 * decayRate));

				// Bandpass gain compensation (~sqrt(Q / bw))
				var qBp = 1.4;
				var tailL = new Float32Array(nSamples);
				var tailR = new Float32Array(nSamples);
				var env = 1;
				for (var sIdx = startSample; sIdx < nSamples; sIdx++) {
					var dtSec = (sIdx - startSample) / sr;
					var fadeIn = 1 - Math.exp(-dtSec / (tMixSec * 0.42));
					var aEnv = bandNorm * fadeIn * env * 1.15;
					tailL[sIdx] = gaussianRng(rng) * aEnv;
					tailR[sIdx] = gaussianRng(rng) * aEnv;
					env *= 1 - decayRate;
					if (env < 1e-6) break;
				}
				biquadBandpassInPlace(tailL, fb, qBp, sr);
				biquadBandpassInPlace(tailR, fb, qBp, sr);

				// Measure energy inside bandpass and gently scale so filter Q matches target energy
				var measuredE = 0;
				for (var mIdx = startSample; mIdx < nSamples; mIdx++) {
					measuredE += tailL[mIdx] * tailL[mIdx] + tailR[mIdx] * tailR[mIdx];
				}
				var targetBoth = tailEnergy * 2;
				var scale = measuredE > 1e-14 ? Math.sqrt(targetBoth / measuredE) : 0;
				// Clamp runaway gain at low sample rates / tiny windows
				scale = clamp(scale, 0, 12);
				for (var addIdx = startSample; addIdx < nSamples; addIdx++) {
					left[addIdx] += tailL[addIdx] * scale;
					right[addIdx] += tailR[addIdx] * scale;
				}
			}
		}

		// Safe normalization so peak never clips while preserving relative dynamics
		var rawPeak = 0;
		for (var pIdx = 0; pIdx < nSamples; pIdx++) {
			var al = Math.abs(left[pIdx]);
			var ar = Math.abs(right[pIdx]);
			if (al > rawPeak) rawPeak = al;
			if (ar > rawPeak) rawPeak = ar;
		}
		var normGain = rawPeak > 1e-6 ? 0.92 / rawPeak : 1;
		for (var nIdx = 0; nIdx < nSamples; nIdx++) {
			left[nIdx] *= normGain;
			right[nIdx] *= normGain;
		}

		var metrics = analyzeIrSchroeder(left, right, sr, info.rt60Mid);

		return {
			left: left,
			right: right,
			meta: {
				rt60: metrics.rt60,
				rt60TargetMid: info.rt60Mid,
				directMs: metrics.directMs,
				edtMs: metrics.edtMs,
				c80: metrics.c80,
				d50: metrics.d50,
				stiApprox: metrics.stiApprox,
				sampleRate: sr,
				durationSec: Number((nSamples / sr).toFixed(3)),
				peak: Number((rawPeak * normGain).toFixed(4)),
				rawPeak: Number(rawPeak.toFixed(5)),
				seed: seed,
				isOutdoor: info.isOutdoor
			},
			reflections: topReflections
		};
	}

	A.mulberry32 = mulberry32;
	A.speedOfSound = speedOfSound;
	A.airAbsDbPerM = airAbsDbPerM;
	A.computeRoom = computeRoom;
	A.generateIR = generateIR;
	A.computeAimBasis = computeAimBasis;
	A.vectorToAzElDeg = vectorToAzElDeg;
})(SF.acoustics);
