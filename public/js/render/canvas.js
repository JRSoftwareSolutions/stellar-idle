import { COLLECTORS } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { isResonating } from '../systems/production.js';
import { activeComets, tryCatchComet } from '../systems/comets.js';
import { constellation, clickConstellation } from '../systems/constellations.js';
import { firePulse, pulseReadyIn } from '../systems/pulse.js';
import { formatNumber } from '../core/format.js';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0;
  let H = 0;
  let cx = 0;
  let cy = 0;
  let starRadius = 34;

  // Background starfield (regenerated on resize).
  let bgStars = [];
  // Visual effects.
  const pulseRings = [];
  const motes = []; // particles drifting from planets into the star
  const floaters = []; // floating "+N" texts
  const sparkles = []; // burst particles (comet catch, constellation)

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2;
    cy = H / 2;
    bgStars = Array.from({ length: 220 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.3 + 0.2,
      tw: Math.random() * TAU,
      speed: 0.5 + Math.random() * 2,
    }));
  }

  function maxOrbitRadius() {
    return Math.min(W, H) * 0.44;
  }

  function orbitRadius(orbitIndex) {
    const inner = starRadius + 36;
    const outer = maxOrbitRadius();
    const maxOrbit = COLLECTORS.length;
    return inner + ((outer - inner) * orbitIndex) / maxOrbit;
  }

  // --- event-driven effects -------------------------------------------------

  events.on('pulse', ({ burst, nowMs }) => {
    pulseRings.push({ start: nowMs, duration: 1100 });
    addFloater(cx, cy - starRadius - 14, `+${formatNumber(burst)}`, '#ffe9a8');
  });

  events.on('cometCaught', ({ stardust, comet }) => {
    const { x, y } = toPixels(comet.x, comet.y);
    addFloater(x, y, `+${formatNumber(stardust)}`, '#aef0ff');
    burstSparkles(x, y, '#aef0ff', 18);
  });

  events.on('constellationSolved', ({ reward }) => {
    addFloater(cx, cy - starRadius - 40, `+${reward} Starlight`, '#e9d4ff');
    burstSparkles(cx, cy, '#e9d4ff', 30);
  });

  events.on('supernova', () => {
    const now = performance.now();
    for (let i = 0; i < 4; i++) pulseRings.push({ start: now + i * 180, duration: 1600 });
    burstSparkles(cx, cy, '#ffd775', 60);
    burstSparkles(cx, cy, '#ff9a3d', 40);
  });

  function addFloater(x, y, text, color) {
    floaters.push({ x, y, text, color, age: 0 });
    if (floaters.length > 24) floaters.shift();
  }

  function burstSparkles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const speed = 30 + Math.random() * 90;
      sparkles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, age: 0, life: 0.7 + Math.random() * 0.5, color });
    }
  }

  function toPixels(nx, ny) {
    return { x: nx * W, y: ny * H };
  }

  function toNormalized(px, py) {
    return { nx: px / W, ny: py / H };
  }

  // --- input ------------------------------------------------------------------

  function handlePointer(px, py, nowMs) {
    const { nx, ny } = toNormalized(px, py);

    if (constellation.phase === 'tracing') {
      clickConstellation(nx, ny);
      return;
    }
    if (constellation.phase === 'showing') return; // watch the pattern

    if (tryCatchComet(nx, ny)) return;

    const dx = px - cx;
    const dy = py - cy;
    if (Math.sqrt(dx * dx + dy * dy) <= starRadius * 2.4) {
      firePulse(nowMs);
    }
  }

  function isPointerOverInteractive(px, py) {
    const { nx, ny } = toNormalized(px, py);
    if (constellation.phase === 'tracing') return true;
    if (activeComets.some((c) => (c.x - nx) ** 2 + (c.y - ny) ** 2 <= 0.045 ** 2)) return true;
    const dx = px - cx;
    const dy = py - cy;
    return Math.sqrt(dx * dx + dy * dy) <= starRadius * 2.4;
  }

  // --- drawing ------------------------------------------------------------------

  function draw(nowMs, dt) {
    const t = nowMs / 1000;
    ctx.clearRect(0, 0, W, H);

    drawBackground(t);
    const dimmed = constellation.phase !== 'idle';
    if (!dimmed) {
      drawOrbits(t);
      updateAndDrawMotes(dt);
    }
    drawStar(t, nowMs);
    drawPulseRings(nowMs);
    if (!dimmed) drawComets(t);
    if (dimmed) drawConstellation(nowMs);
    updateAndDrawSparkles(dt);
    updateAndDrawFloaters(dt);
  }

  function drawBackground(t) {
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
    grad.addColorStop(0, '#131a33');
    grad.addColorStop(0.6, '#0b0f22');
    grad.addColorStop(1, '#060814');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    for (const s of bgStars) {
      const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.speed + s.tw));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#cfd8ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStar(t, nowMs) {
    const resonating = isResonating(nowMs);
    const breathe = 1 + 0.04 * Math.sin(t * 2.2) + (resonating ? 0.1 : 0);
    const r = starRadius * breathe;

    // Corona
    const corona = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 3.4);
    const coronaColor = resonating ? 'rgba(255, 214, 130,' : 'rgba(255, 176, 84,';
    corona.addColorStop(0, coronaColor + '0.55)');
    corona.addColorStop(0.5, coronaColor + '0.12)');
    corona.addColorStop(1, coronaColor + '0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3.4, 0, TAU);
    ctx.fill();

    // Body
    const body = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
    body.addColorStop(0, '#fff7e0');
    body.addColorStop(0.55, resonating ? '#ffd775' : '#ffc75e');
    body.addColorStop(1, resonating ? '#ff9a3d' : '#f08a2d');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();

    // Cooldown arc around the star
    const readyIn = pulseReadyIn(nowMs);
    if (readyIn > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 9, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - Math.min(1, readyIn / 3)), false);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawOrbits(t) {
    for (const c of COLLECTORS) {
      const count = state.collectors[c.id] || 0;
      if (count <= 0) continue;
      const radius = orbitRadius(c.orbit);

      ctx.strokeStyle = 'rgba(140, 160, 220, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.stroke();

      const bodies = Math.min(count, 8);
      const speed = 0.25 - c.orbit * 0.02; // outer orbits move slower
      for (let i = 0; i < bodies; i++) {
        const angle = t * speed * TAU * 0.1 + (i / bodies) * TAU + c.orbit;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        drawBody(c, x, y, t, count > 8 && i === 0 ? count : 0);
        // Emit motes toward the star, proportional to activity.
        if (motes.length < 160 && Math.random() < 0.02 + Math.min(0.05, count * 0.002)) {
          motes.push({ x, y, angle: Math.atan2(cy - y, cx - x), speed: 40 + Math.random() * 40, color: c.color, r: 1 + Math.random() * 1.5 });
        }
      }
    }
  }

  function drawBody(c, x, y, t, countLabel) {
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, 0, x, y, c.size * 2.2);
    glow.addColorStop(0, c.color + 'aa');
    glow.addColorStop(1, c.color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, c.size * 2.2, 0, TAU);
    ctx.fill();

    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(x, y, c.size, 0, TAU);
    ctx.fill();
    // Simple shading
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(x + c.size * 0.3, y + c.size * 0.3, c.size * 0.85, 0, TAU);
    ctx.fill();

    if (countLabel) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`×${countLabel}`, x, y - c.size - 6);
    }
    ctx.restore();
  }

  function updateAndDrawMotes(dt) {
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.x += Math.cos(m.angle) * m.speed * dt;
      m.y += Math.sin(m.angle) * m.speed * dt;
      const dx = m.x - cx;
      const dy = m.y - cy;
      if (dx * dx + dy * dy < starRadius * starRadius) {
        motes.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawPulseRings(nowMs) {
    for (let i = pulseRings.length - 1; i >= 0; i--) {
      const ring = pulseRings[i];
      const p = (nowMs - ring.start) / ring.duration;
      if (p >= 1) {
        pulseRings.splice(i, 1);
        continue;
      }
      if (p < 0) continue; // scheduled for a moment from now (supernova ripple)
      const radius = starRadius + p * maxOrbitRadius();
      ctx.strokeStyle = `rgba(255, 220, 140, ${0.6 * (1 - p)})`;
      ctx.lineWidth = 3 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.stroke();
    }
  }

  function drawComets(t) {
    for (const c of activeComets) {
      const { x, y } = toPixels(c.x, c.y);
      const tailX = -c.vx * W * 0.35;
      const tailY = -c.vy * H * 0.35;

      const grad = ctx.createLinearGradient(x, y, x + tailX, y + tailY);
      grad.addColorStop(0, 'rgba(190, 240, 255, 0.9)');
      grad.addColorStop(1, 'rgba(190, 240, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + tailX, y + tailY);
      ctx.stroke();

      const wob = 1 + 0.25 * Math.sin(t * 6 + c.age);
      ctx.fillStyle = '#e8fbff';
      ctx.beginPath();
      ctx.arc(x, y, 5 * wob, 0, TAU);
      ctx.fill();
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
      glow.addColorStop(0, 'rgba(170, 235, 255, 0.6)');
      glow.addColorStop(1, 'rgba(170, 235, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, TAU);
      ctx.fill();
    }
  }

  function drawConstellation(nowMs) {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.72)';
    ctx.fillRect(0, 0, W, H);

    const { phase, nodes, order, progress, showIndex } = constellation;

    // Lines between already-traced stars.
    if (progress > 0) {
      ctx.strokeStyle = 'rgba(233, 212, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < progress; i++) {
        const n = nodes[order[i]];
        const { x, y } = toPixels(n.x, n.y);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    nodes.forEach((n, i) => {
      const { x, y } = toPixels(n.x, n.y);
      const traced = phase === 'tracing' && order.slice(0, progress).includes(i);
      const flashing = phase === 'showing' && order[showIndex] === i;
      const r = flashing ? 13 : traced ? 9 : 6;
      const color = flashing ? '#fff3b0' : traced ? '#e9d4ff' : '#9fb0e8';

      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
      glow.addColorStop(0, color + 'cc');
      glow.addColorStop(1, color + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 3, 0, TAU);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    });

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    if (phase === 'showing') {
      ctx.fillText('Memorize the pattern…', cx, 40);
    } else if (phase === 'tracing') {
      const remain = Math.max(0, (constellation.deadline - nowMs) / 1000);
      ctx.fillText(`Trace the constellation!  ${remain.toFixed(1)}s`, cx, 40);
    }
  }

  function updateAndDrawSparkles(dt) {
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.age += dt;
      if (s.age >= s.life) {
        sparkles.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy *= 0.96;
      ctx.globalAlpha = 1 - s.age / s.life;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function updateAndDrawFloaters(dt) {
    ctx.font = 'bold 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.age += dt;
      if (f.age > 1.6) {
        floaters.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, 1 - f.age / 1.6);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.age * 34);
      ctx.globalAlpha = 1;
    }
  }

  resize();
  return { resize, draw, handlePointer, isPointerOverInteractive };
}
