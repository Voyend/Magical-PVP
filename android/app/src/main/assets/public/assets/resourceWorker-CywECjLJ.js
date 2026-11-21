(function() {
	/**
	* Deterministic ground elevation per arena.
	* Keeps every prop, pillar, relic pad, wizard, and player grounded with zero floating.
	*/
	function groundHeightAt(x, z, arenaId = "sanctum") {
		const dist = Math.hypot(x, z);
		if (arenaId === "foundry") {
			if (dist < 6.4) return .65;
			if (dist < 7.8) {
				const t = (dist - 6.4) / 1.4;
				return .65 * (1 - t * t * (3 - 2 * t)) + .22 * (t * t * (3 - 2 * t));
			}
			if (dist > 17.8) return .72;
			if (dist > 16.4) {
				const t = (dist - 16.4) / 1.4;
				return .22 + .5 * (t * t * (3 - 2 * t));
			}
			if (Math.abs(x) < 3.4 || Math.abs(z) < 3.4) return .24;
			return 0;
		}
		if (arenaId === "glacier") {
			if (dist < 8.4) return .18;
			if (Math.abs(x) > 11.2 && Math.abs(x) < 17.6 && Math.abs(z) < 10.2) {
				const edgeX = Math.min(Math.abs(x) - 11.2, 17.6 - Math.abs(x));
				const edgeZ = 10.2 - Math.abs(z);
				const blend = Math.max(0, Math.min(1, Math.min(edgeX, edgeZ) / 1.4));
				return .78 * (blend * blend * (3 - 2 * blend));
			}
			if (dist > 18.2) return .44;
			if (dist > 16.8) {
				const t = (dist - 16.8) / 1.4;
				return .44 * (t * t * (3 - 2 * t));
			}
			return 0;
		}
		if (dist < 7.7) return .32;
		if (dist < 9.1) {
			const t = (dist - 7.7) / 1.4;
			return .32 * (1 - t * t * (3 - 2 * t));
		}
		if (dist > 18.4) return .52;
		if (dist > 17) {
			const t = (dist - 17) / 1.4;
			return .52 * (t * t * (3 - 2 * t));
		}
		return 0;
	}
	/**
	* Generates the initial set of destructible architectural blocks for the chosen arena.
	*/
	function createInitialArenaBlocks(arenaId = "sanctum") {
		const blocks = [];
		if (arenaId === "foundry") {
			[
				[-9.5, 9.5],
				[9.5, 9.5],
				[-9.5, -9.5],
				[9.5, -9.5]
			].forEach(([px, pz], i) => {
				const baseY = groundHeightAt(px, pz, arenaId);
				const segH = 2.05;
				for (let s = 0; s < 3; s++) blocks.push({
					id: `f-pillar-${i}-${s}`,
					kind: "pillar",
					x: px,
					y: baseY + s * segH,
					z: pz,
					width: 2.1,
					height: segH,
					depth: 2.1,
					rotY: Math.PI / 4,
					maxHp: 105,
					hp: 105,
					destroyed: false
				});
			});
			[
				{
					x: -4.2,
					z: 13,
					rotY: .15
				},
				{
					x: 4.2,
					z: 13,
					rotY: -.15
				},
				{
					x: -4.2,
					z: -13,
					rotY: -.15
				},
				{
					x: 4.2,
					z: -13,
					rotY: .15
				},
				{
					x: -13,
					z: 4.2,
					rotY: Math.PI / 2 - .15
				},
				{
					x: -13,
					z: -4.2,
					rotY: Math.PI / 2 + .15
				},
				{
					x: 13,
					z: 4.2,
					rotY: Math.PI / 2 + .15
				},
				{
					x: 13,
					z: -4.2,
					rotY: Math.PI / 2 - .15
				}
			].forEach((wc, idx) => {
				const baseY = groundHeightAt(wc.x, wc.z, arenaId);
				for (let s = 0; s < 2; s++) blocks.push({
					id: `f-wall-${idx}-${s}`,
					kind: "wall",
					x: wc.x,
					y: baseY + s * 1.45,
					z: wc.z,
					width: 3.1,
					height: 1.45,
					depth: 1.05,
					rotY: wc.rotY,
					maxHp: 85,
					hp: 85,
					destroyed: false
				});
			});
			[
				[-15.2, 10.8],
				[15.2, 10.8],
				[-15.2, -10.8],
				[15.2, -10.8]
			].forEach(([ox, oz], idx) => {
				const baseY = groundHeightAt(ox, oz, arenaId);
				blocks.push({
					id: `f-obelisk-${idx}`,
					kind: "obelisk",
					x: ox,
					y: baseY,
					z: oz,
					width: 1.5,
					height: 3.9,
					depth: 1.5,
					rotY: Math.PI / 4,
					maxHp: 70,
					hp: 70,
					destroyed: false
				});
			});
			[
				{
					x: 0,
					z: 5.2,
					rotY: 0
				},
				{
					x: 0,
					z: -5.2,
					rotY: 0
				},
				{
					x: 5.2,
					z: 0,
					rotY: Math.PI / 2
				},
				{
					x: -5.2,
					z: 0,
					rotY: Math.PI / 2
				}
			].forEach((pc, idx) => {
				const baseY = groundHeightAt(pc.x, pc.z, arenaId);
				blocks.push({
					id: `f-parapet-${idx}`,
					kind: "parapet",
					x: pc.x,
					y: baseY,
					z: pc.z,
					width: 3.4,
					height: 1.3,
					depth: .95,
					rotY: pc.rotY,
					maxHp: 90,
					hp: 90,
					destroyed: false
				});
			});
			return blocks;
		}
		if (arenaId === "glacier") {
			const ringR = 10.4;
			for (let i = 0; i < 8; i++) {
				const angle = i * Math.PI / 4 + Math.PI / 8;
				const px = Math.cos(angle) * ringR;
				const pz = Math.sin(angle) * ringR;
				const baseY = groundHeightAt(px, pz, arenaId);
				const segH = 2.15;
				for (let s = 0; s < 2; s++) blocks.push({
					id: `g-pillar-${i}-${s}`,
					kind: "pillar",
					x: px,
					y: baseY + s * segH,
					z: pz,
					width: 1.65,
					height: segH,
					depth: 1.65,
					rotY: angle,
					maxHp: 72,
					hp: 72,
					destroyed: false
				});
			}
			[
				{
					x: -13.8,
					z: 5.8,
					rotY: Math.PI / 2 - .2
				},
				{
					x: -13.8,
					z: -5.8,
					rotY: Math.PI / 2 + .2
				},
				{
					x: 13.8,
					z: 5.8,
					rotY: Math.PI / 2 + .2
				},
				{
					x: 13.8,
					z: -5.8,
					rotY: Math.PI / 2 - .2
				}
			].forEach((wc, idx) => {
				const baseY = groundHeightAt(wc.x, wc.z, arenaId);
				for (let s = 0; s < 2; s++) blocks.push({
					id: `g-wall-${idx}-${s}`,
					kind: "wall",
					x: wc.x,
					y: baseY + s * 1.4,
					z: wc.z,
					width: 3.6,
					height: 1.4,
					depth: .9,
					rotY: wc.rotY,
					maxHp: 68,
					hp: 68,
					destroyed: false
				});
			});
			[
				[-11.8, 13.2],
				[11.8, 13.2],
				[-11.8, -13.2],
				[11.8, -13.2]
			].forEach(([ox, oz], idx) => {
				const baseY = groundHeightAt(ox, oz, arenaId);
				blocks.push({
					id: `g-obelisk-${idx}`,
					kind: "obelisk",
					x: ox,
					y: baseY,
					z: oz,
					width: 1.45,
					height: 4.1,
					depth: 1.45,
					rotY: Math.PI / 4,
					maxHp: 60,
					hp: 60,
					destroyed: false
				});
			});
			[
				{
					x: -4.4,
					z: 4.4,
					rotY: -Math.PI / 4
				},
				{
					x: 4.4,
					z: 4.4,
					rotY: Math.PI / 4
				},
				{
					x: -4.4,
					z: -4.4,
					rotY: Math.PI / 4
				},
				{
					x: 4.4,
					z: -4.4,
					rotY: -Math.PI / 4
				}
			].forEach((pc, idx) => {
				const baseY = groundHeightAt(pc.x, pc.z, arenaId);
				blocks.push({
					id: `g-parapet-${idx}`,
					kind: "parapet",
					x: pc.x,
					y: baseY,
					z: pc.z,
					width: 3.2,
					height: 1.3,
					depth: .85,
					rotY: pc.rotY,
					maxHp: 70,
					hp: 70,
					destroyed: false
				});
			});
			return blocks;
		}
		const pillarRingRadius = 11.8;
		for (let i = 0; i < 6; i++) {
			const angle = i * Math.PI / 3 + Math.PI / 6;
			const px = Math.cos(angle) * pillarRingRadius;
			const pz = Math.sin(angle) * pillarRingRadius;
			const baseY = groundHeightAt(px, pz, arenaId);
			const segH = 1.9;
			for (let s = 0; s < 3; s++) blocks.push({
				id: `pillar-${i}-${s}`,
				kind: "pillar",
				x: px,
				y: baseY + s * segH,
				z: pz,
				width: 1.85,
				height: segH,
				depth: 1.85,
				rotY: angle,
				maxHp: 90,
				hp: 90,
				destroyed: false
			});
		}
		[
			{
				x: -6.2,
				z: 12.2,
				rotY: .25
			},
			{
				x: 6.2,
				z: 12.2,
				rotY: -.25
			},
			{
				x: -6.2,
				z: -12.2,
				rotY: -.25
			},
			{
				x: 6.2,
				z: -12.2,
				rotY: .25
			},
			{
				x: -13.5,
				z: 0,
				rotY: Math.PI / 2
			},
			{
				x: 13.5,
				z: 0,
				rotY: Math.PI / 2
			}
		].forEach((wc, idx) => {
			const baseY = groundHeightAt(wc.x, wc.z, arenaId);
			for (let s = 0; s < 2; s++) blocks.push({
				id: `wall-${idx}-${s}`,
				kind: "wall",
				x: wc.x,
				y: baseY + s * 1.45,
				z: wc.z,
				width: 3.4,
				height: 1.45,
				depth: 1,
				rotY: wc.rotY,
				maxHp: 75,
				hp: 75,
				destroyed: false
			});
		});
		[
			{
				x: -15.5,
				z: 9
			},
			{
				x: 15.5,
				z: 9
			},
			{
				x: -15.5,
				z: -9
			},
			{
				x: 15.5,
				z: -9
			}
		].forEach((oc, idx) => {
			const baseY = groundHeightAt(oc.x, oc.z, arenaId);
			blocks.push({
				id: `obelisk-${idx}`,
				kind: "obelisk",
				x: oc.x,
				y: baseY,
				z: oc.z,
				width: 1.45,
				height: 3.8,
				depth: 1.45,
				rotY: Math.PI / 4,
				maxHp: 65,
				hp: 65,
				destroyed: false
			});
		});
		[{
			x: 0,
			z: 5.4,
			rotY: 0
		}, {
			x: 0,
			z: -5.4,
			rotY: 0
		}].forEach((pc, idx) => {
			const baseY = groundHeightAt(pc.x, pc.z, arenaId);
			blocks.push({
				id: `parapet-${idx}`,
				kind: "parapet",
				x: pc.x,
				y: baseY,
				z: pc.z,
				width: 4.4,
				height: 1.35,
				depth: .95,
				rotY: pc.rotY,
				maxHp: 85,
				hp: 85,
				destroyed: false
			});
		});
		return blocks;
	}
	// src/game/resourceWorker.ts
	function seededRand(seed) {
		let s = seed >>> 0;
		return () => {
			s = s * 1664525 + 1013904223 >>> 0;
			return s / 4294967296;
		};
	}
	function fillRectRgba(buf, w, h, x0, y0, rw, rh, r, g, b, a = 255) {
		const sx = Math.max(0, Math.floor(x0));
		const sy = Math.max(0, Math.floor(y0));
		const ex = Math.min(w, Math.ceil(x0 + rw));
		const ey = Math.min(h, Math.ceil(y0 + rh));
		const alpha = a / 255;
		const inv = 1 - alpha;
		for (let y = sy; y < ey; y++) {
			let idx = (y * w + sx) * 4;
			for (let x = sx; x < ex; x++) {
				if (a >= 255) {
					buf[idx] = r;
					buf[idx + 1] = g;
					buf[idx + 2] = b;
					buf[idx + 3] = 255;
				} else {
					buf[idx] = Math.round(buf[idx] * inv + r * alpha);
					buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * alpha);
					buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * alpha);
					buf[idx + 3] = 255;
				}
				idx += 4;
			}
		}
	}
	function drawLineRgba(buf, w, h, x0, y0, x1, y1, thickness, r, g, b, a = 255) {
		const dx = x1 - x0;
		const dy = y1 - y0;
		const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
		const half = Math.max(.5, thickness * .5);
		for (let i = 0; i <= steps; i++) {
			const t = i / steps;
			const px = x0 + dx * t;
			const py = y0 + dy * t;
			fillRectRgba(buf, w, h, px - half, py - half, thickness, thickness, r, g, b, a);
		}
	}
	function generateFloorTextures(rand) {
		const size = 512;
		const fBuf = new Uint8ClampedArray(size * size * 4);
		const fbBuf = new Uint8ClampedArray(size * size * 4);
		for (let i = 0; i < size * size; i++) {
			const idx = i * 4;
			fBuf[idx] = 60;
			fBuf[idx + 1] = 54;
			fBuf[idx + 2] = 62;
			fBuf[idx + 3] = 255;
			fbBuf[idx] = 128;
			fbBuf[idx + 1] = 128;
			fbBuf[idx + 2] = 128;
			fbBuf[idx + 3] = 255;
		}
		for (let i = 0; i < 6500; i++) {
			const x = rand() * size;
			const y = rand() * size;
			const sz = 1 + rand() * 3.2;
			const lum = 46 + Math.floor(rand() * 38);
			fillRectRgba(fBuf, size, size, x, y, sz, sz, lum + 6, lum + 1, lum + 8, 255);
			const b = 100 + Math.floor(rand() * 60);
			fillRectRgba(fbBuf, size, size, x, y, sz, sz, b, b, b, 255);
		}
		const step = 64;
		for (let p = 0; p < size; p += step) {
			fillRectRgba(fBuf, size, size, p - 1, 0, 3, size, 30, 26, 36, 255);
			fillRectRgba(fBuf, size, size, 0, p - 1, size, 3, 30, 26, 36, 255);
			fillRectRgba(fbBuf, size, size, p - 2, 0, 4, size, 32, 32, 32, 255);
			fillRectRgba(fbBuf, size, size, 0, p - 2, size, 4, 32, 32, 32, 255);
		}
		for (let x = 0; x < size; x += 128) for (let y = 0; y < size; y += 128) {
			const cx = x + step;
			const cy = y + step;
			const r = 54;
			drawLineRgba(fBuf, size, size, cx, cy - r, cx + r, cy, 1.5, 214, 168, 92, 82);
			drawLineRgba(fBuf, size, size, cx + r, cy, cx, cy + r, 1.5, 214, 168, 92, 82);
			drawLineRgba(fBuf, size, size, cx, cy + r, cx - r, cy, 1.5, 214, 168, 92, 82);
			drawLineRgba(fBuf, size, size, cx - r, cy, cx, cy - r, 1.5, 214, 168, 92, 82);
		}
		return {
			albedo: {
				width: size,
				height: size,
				data: fBuf.buffer
			},
			bump: {
				width: size,
				height: size,
				data: fbBuf.buffer
			}
		};
	}
	function generateStoneTextures(rand) {
		const size = 512;
		const sBuf = new Uint8ClampedArray(size * size * 4);
		const sbBuf = new Uint8ClampedArray(size * size * 4);
		for (let i = 0; i < size * size; i++) {
			const idx = i * 4;
			sBuf[idx] = 139;
			sBuf[idx + 1] = 123;
			sBuf[idx + 2] = 108;
			sBuf[idx + 3] = 255;
			sbBuf[idx] = 144;
			sbBuf[idx + 1] = 144;
			sbBuf[idx + 2] = 144;
			sbBuf[idx + 3] = 255;
		}
		const rows = 8;
		const rowH = size / rows;
		for (let r = 0; r < rows; r++) {
			const cols = 4;
			const colW = size / cols;
			const offset = r % 2 * (colW * .5);
			for (let c = -1; c <= cols; c++) {
				const bx = c * colW + offset;
				const by = r * rowH;
				const shade = 112 + Math.floor(rand() * 34);
				fillRectRgba(sBuf, size, size, bx + 2, by + 2, 124, 60, shade + 16, shade + 5, shade - 6, 255);
				const bs = 132 + Math.floor(rand() * 44);
				fillRectRgba(sbBuf, size, size, bx + 3, by + 3, 122, 58, bs, bs, bs, 255);
			}
		}
		for (let i = 0; i < 4500; i++) {
			const x = rand() * size;
			const y = rand() * size;
			const sz = 1 + rand() * 2.5;
			if (rand() > .5) fillRectRgba(sBuf, size, size, x, y, sz, sz, 30, 22, 20, 42);
			else fillRectRgba(sBuf, size, size, x, y, sz, sz, 235, 218, 195, 36);
		}
		fillRectRgba(sBuf, size, size, 0, 240, size, 16, 180, 140, 74, 90);
		fillRectRgba(sBuf, size, size, 0, 240, size, 2, 40, 32, 26, 154);
		fillRectRgba(sBuf, size, size, 0, 254, size, 2, 40, 32, 26, 154);
		return {
			albedo: {
				width: size,
				height: size,
				data: sBuf.buffer
			},
			bump: {
				width: size,
				height: size,
				data: sbBuf.buffer
			}
		};
	}
	function generateCrackedEmissive(rand) {
		const size = 256;
		const buf = new Uint8ClampedArray(size * size * 4);
		for (let i = 0; i < size * size; i++) buf[i * 4 + 3] = 255;
		const drawCrack = (sx, sy, angle, len, depth) => {
			if (depth <= 0 || len < 6) return;
			let cx = sx;
			let cy = sy;
			const r = 255;
			const g = depth > 2 ? 170 : 85;
			const b = depth > 2 ? 68 : 17;
			const thick = Math.max(1.2, depth * 1.15);
			const steps = 4;
			for (let i = 0; i < steps; i++) {
				angle += (rand() - .5) * .7;
				const nx = cx + Math.cos(angle) * (len / steps);
				const ny = cy + Math.sin(angle) * (len / steps);
				drawLineRgba(buf, size, size, cx, cy, nx, ny, thick, r, g, b, 255);
				cx = nx;
				cy = ny;
				if (rand() > .55) drawCrack(cx, cy, angle + (rand() > .5 ? .75 : -.75), len * .55, depth - 1);
			}
		};
		for (let i = 0; i < 7; i++) drawCrack(128 + (rand() - .5) * 40, 128 + (rand() - .5) * 40, rand() * Math.PI * 2, 110, 3);
		return {
			width: size,
			height: size,
			data: buf.buffer
		};
	}
	function generateCrystalAlbedo(rand) {
		const size = 256;
		const buf = new Uint8ClampedArray(size * size * 4);
		for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
			const t = (x + y) / (size * 2);
			let r;
			let g;
			let b;
			if (t < .45) {
				const u = t / .45;
				r = 30 + 26 * u;
				g = 58 + 131 * u;
				b = 95 + 153 * u;
			} else {
				const u = (t - .45) / .55;
				r = 56 + 68 * u;
				g = 189 + -131 * u;
				b = 248 + -11 * u;
			}
			const idx = (y * size + x) * 4;
			buf[idx] = Math.round(r);
			buf[idx + 1] = Math.round(g);
			buf[idx + 2] = Math.round(b);
			buf[idx + 3] = 255;
		}
		for (let i = 0; i < 40; i++) {
			const x0 = rand() * size;
			const y0 = rand() * size;
			const x1 = x0 + (rand() - .5) * 90;
			const y1 = y0 + (rand() - .5) * 90;
			const x2 = x0 + (rand() - .5) * 90;
			const y2 = y0 + (rand() - .5) * 90;
			const alpha = .05 + rand() * .14;
			const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
			const maxX = Math.min(255, Math.ceil(Math.max(x0, x1, x2)));
			const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
			const maxY = Math.min(255, Math.ceil(Math.max(y0, y1, y2)));
			const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
			if (Math.abs(denom) < .001) continue;
			for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
				const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / denom;
				const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / denom;
				const w2 = 1 - w0 - w1;
				if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
					const idx = (py * size + px) * 4;
					buf[idx] = Math.min(255, Math.round(buf[idx] * (1 - alpha) + 255 * alpha));
					buf[idx + 1] = Math.min(255, Math.round(buf[idx + 1] * (1 - alpha) + 255 * alpha));
					buf[idx + 2] = Math.min(255, Math.round(buf[idx + 2] * (1 - alpha) + 255 * alpha));
				}
			}
		}
		return {
			width: size,
			height: size,
			data: buf.buffer
		};
	}
	function generateRadialTexture(size, rCol, gCol, bCol, stops) {
		const buf = new Uint8ClampedArray(size * size * 4);
		const half = size * .5;
		const maxR = half - 2;
		for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
			const dist = Math.hypot(x + .5 - half, y + .5 - half);
			const t = Math.min(1, dist / maxR);
			let alpha = 0;
			for (let s = 0; s < stops.length - 1; s++) {
				const [t0, a0] = stops[s];
				const [t1, a1] = stops[s + 1];
				if (t >= t0 && t <= t1) {
					const u = (t - t0) / Math.max(1e-4, t1 - t0);
					alpha = a0 + (a1 - a0) * u;
					break;
				}
			}
			const idx = (y * size + x) * 4;
			buf[idx] = rCol;
			buf[idx + 1] = gCol;
			buf[idx + 2] = bCol;
			buf[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
		}
		return {
			width: size,
			height: size,
			data: buf.buffer
		};
	}
	/**
	* Pure-math column-major 4x4 TRS matrix (XYZ Euler order, matching Three.js Object3D.updateMatrix)
	*/
	function writeTrsMatrix(out, offset, px, py, pz, rx, ry, rz, sx, sy, sz) {
		const cx = Math.cos(rx);
		const sinX = Math.sin(rx);
		const cy = Math.cos(ry);
		const sinY = Math.sin(ry);
		const cz = Math.cos(rz);
		const sinZ = Math.sin(rz);
		const ae = cx * cz;
		const af = cx * sinZ;
		const be = sinX * cz;
		const bf = sinX * sinZ;
		out[offset + 0] = cy * cz * sx;
		out[offset + 1] = (af + be * sinY) * sx;
		out[offset + 2] = (bf - ae * sinY) * sx;
		out[offset + 3] = 0;
		out[offset + 4] = -cy * sinZ * sy;
		out[offset + 5] = (ae - bf * sinY) * sy;
		out[offset + 6] = (be + af * sinY) * sy;
		out[offset + 7] = 0;
		out[offset + 8] = sinY * sz;
		out[offset + 9] = -sinX * cy * sz;
		out[offset + 10] = cx * cy * sz;
		out[offset + 11] = 0;
		out[offset + 12] = px;
		out[offset + 13] = py;
		out[offset + 14] = pz;
		out[offset + 15] = 1;
	}
	function computeArenaCrags(arenaId) {
		const cragCount = 44;
		const cragMatrices = /* @__PURE__ */ new Float32Array(704);
		const cragColors = /* @__PURE__ */ new Float32Array(132);
		for (let i = 0; i < cragCount; i++) {
			const ang = i / cragCount * Math.PI * 2 + i % 3 * .08;
			const dist = 36.5 + i % 5 * 9.5;
			const h = 4.5 + i % 7 * 4.2;
			const w = 3.5 + i % 4 * 2.2;
			const px = Math.cos(ang) * dist;
			const py = -9 + i % 4 * 3.2;
			const pz = Math.sin(ang) * dist;
			const rx = arenaId === "glacier" ? 0 : i % 3 * .25;
			const ry = ang * 1.7;
			const rz = arenaId === "glacier" ? i % 2 === 0 ? .08 : -.08 : (i + 1) % 3 * .2;
			writeTrsMatrix(cragMatrices, i * 16, px, py, pz, rx, ry, rz, w, h, w * .85);
			const shade = .72 + i % 5 * .08;
			if (arenaId === "foundry") {
				cragColors[i * 3 + 0] = Math.min(1, shade * 1.15);
				cragColors[i * 3 + 1] = shade * .72;
				cragColors[i * 3 + 2] = shade * .65;
			} else if (arenaId === "glacier") {
				cragColors[i * 3 + 0] = shade * .82;
				cragColors[i * 3 + 1] = Math.min(1, shade * 1.05);
				cragColors[i * 3 + 2] = Math.min(1, shade * 1.25);
			} else {
				cragColors[i * 3 + 0] = shade;
				cragColors[i * 3 + 1] = shade * .94;
				cragColors[i * 3 + 2] = Math.min(1, shade * 1.05);
			}
		}
		return {
			cragCount,
			cragMatrices,
			cragColors
		};
	}
	self.onmessage = (event) => {
		const msg = event.data;
		if (!msg) return;
		if (msg.type === "generateTextures") {
			const rand = seededRand(42077);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: .12
			});
			const floor = generateFloorTextures(rand);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: .45
			});
			const stone = generateStoneTextures(rand);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: .72
			});
			const crackedEmissive = generateCrackedEmissive(rand);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: .86
			});
			const crystalAlbedo = generateCrystalAlbedo(rand);
			const contactShadow = generateRadialTexture(128, 6, 5, 12, [
				[0, .72],
				[.6, .28],
				[1, 0]
			]);
			const particleGlow = generateRadialTexture(128, 255, 255, 255, [
				[0, 1],
				[.28, .82],
				[.65, .22],
				[1, 0]
			]);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: 1
			});
			const transferables = [
				floor.albedo.data,
				floor.bump.data,
				stone.albedo.data,
				stone.bump.data,
				crackedEmissive.data,
				crystalAlbedo.data,
				contactShadow.data,
				particleGlow.data
			];
			self.postMessage({
				id: msg.id,
				type: "texturesReady",
				textures: {
					floorAlbedo: floor.albedo,
					floorBump: floor.bump,
					stoneAlbedo: stone.albedo,
					stoneBump: stone.bump,
					crackedEmissive,
					crystalAlbedo,
					contactShadow,
					particleGlow
				}
			}, transferables);
			return;
		}
		if (msg.type === "prepareArena") {
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: .3
			});
			const blocks = createInitialArenaBlocks(msg.arenaId);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: .75
			});
			const crags = computeArenaCrags(msg.arenaId);
			self.postMessage({
				id: msg.id,
				type: "progress",
				progress: 1
			});
			self.postMessage({
				id: msg.id,
				type: "arenaReady",
				arenaId: msg.arenaId,
				blocks,
				cragCount: crags.cragCount,
				cragMatrices: crags.cragMatrices.buffer,
				cragColors: crags.cragColors.buffer
			}, [crags.cragMatrices.buffer, crags.cragColors.buffer]);
		}
	};
})();
