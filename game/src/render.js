// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. A sunset
// farm scrolls past in parallax layers (sky and sun, distant barn and trees, fence posts, dirt
// ground), all drawn in canvas code — no images, no network. Text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
import { ESCAPE_METRES, FIELD, FONT, HAZARD, LIVES, PALETTE, PX_PER_METRE, TURKEY } from './config.js';
import { KIND_CORN, KIND_FENCE, KIND_GOLDEN, KIND_HAY, KIND_KNIFE, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_ESCAPE = 'escape';

/** A deterministic 0..1 hash of an integer, for scenery that must not flicker. */
function hash(n) {
  const x = Math.imul(n | 0, 2654435761) ^ 0x9e3779b9;
  const y = Math.imul(x ^ (x >>> 15), 2246822519);
  return ((y ^ (y >>> 13)) >>> 0) / 4294967296;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const distanceLabel = cachedLabel('');
  const speedLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const distanceFinalLabel = cachedLabel('Distance ');
  const bestLabel = cachedLabel('Best ');
  const fonts = new Map();
  /** The on-screen button's rect in logical coords (updated every draw). */
  const buttonRect = { x: 0, y: 0, width: 0, height: 0, label: '' };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function textPlain(value, x, y, size, color, align) {
    if (!fonts.has(-size)) fonts.set(-size, `${size}px ${FONT}`);
    context.font = fonts.get(-size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawHeart(x, y, size, filled) {
    context.fillStyle = filled ? PALETTE.heart : PALETTE.heartEmpty;
    context.beginPath();
    context.moveTo(x, y + size * 0.35);
    context.bezierCurveTo(x - size * 0.55, y - size * 0.25, x - size * 0.2, y - size * 0.6, x, y - size * 0.15);
    context.bezierCurveTo(x + size * 0.2, y - size * 0.6, x + size * 0.55, y - size * 0.25, x, y + size * 0.35);
    context.closePath();
    context.fill();
  }

  // ---- scenery ----

  function drawSky(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Low sun with a glow.
    const sunX = 1010;
    const sunY = 470;
    context.fillStyle = PALETTE.sunGlow;
    context.beginPath();
    context.arc(sunX, sunY, 110, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(sunX, sunY, 62, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds.
    context.fillStyle = PALETTE.cloud;
    for (let index = 0; index < 5; index += 1) {
      const cx = ((index * 311 + state.distancePx * 0.02) % 1500) - 110;
      const cy = 70 + index * 52;
      context.beginPath();
      context.ellipse(cx, cy, 74, 18, 0, 0, Math.PI * 2);
      context.ellipse(cx + 44, cy + 8, 52, 14, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTree(x, baseY, scale, color) {
    context.fillStyle = '#2e1a33';
    context.fillRect(x - 4 * scale, baseY - 26 * scale, 8 * scale, 26 * scale);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, baseY - 96 * scale);
    context.lineTo(x - 34 * scale, baseY - 22 * scale);
    context.lineTo(x + 34 * scale, baseY - 22 * scale);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(x, baseY - 128 * scale);
    context.lineTo(x - 24 * scale, baseY - 66 * scale);
    context.lineTo(x + 24 * scale, baseY - 66 * scale);
    context.closePath();
    context.fill();
  }

  function drawBarn(x, baseY) {
    context.fillStyle = PALETTE.farBarn;
    context.fillRect(x, baseY - 120, 150, 120);
    context.beginPath();
    context.moveTo(x - 12, baseY - 118);
    context.lineTo(x + 75, baseY - 176);
    context.lineTo(x + 162, baseY - 118);
    context.closePath();
    context.fill();
    // Barn door.
    context.fillStyle = '#241028';
    context.fillRect(x + 58, baseY - 62, 34, 62);
    context.strokeStyle = '#241028';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x + 58, baseY - 62);
    context.lineTo(x + 92, baseY);
    context.moveTo(x + 92, baseY - 62);
    context.lineTo(x + 58, baseY);
    context.stroke();
  }

  function drawFarLayer(state) {
    const worldX = state.distancePx * 0.25;
    const segment = 900;
    const first = Math.floor(worldX / segment) - 1;
    for (let seg = first; seg < first + 3; seg += 1) {
      const base = seg * segment - worldX;
      drawBarn(base + 80, FIELD.groundY);
      drawTree(base + 300 + hash(seg * 7 + 1) * 80, FIELD.groundY, 1.1, PALETTE.far);
      drawTree(base + 520 + hash(seg * 7 + 2) * 90, FIELD.groundY, 0.85, PALETTE.far);
      drawTree(base + 700 + hash(seg * 7 + 3) * 70, FIELD.groundY, 1.25, PALETTE.far);
    }
  }

  function drawFenceLayer(state) {
    const worldX = state.distancePx * 0.5;
    context.fillStyle = PALETTE.fence;
    context.fillRect(0, FIELD.groundY - 58, FIELD.width, 6);
    context.fillRect(0, FIELD.groundY - 30, FIELD.width, 6);
    const spacing = 110;
    const first = Math.floor(worldX / spacing) - 1;
    for (let index = first; index < first + 14; index += 1) {
      const x = index * spacing - worldX;
      context.fillRect(x, FIELD.groundY - 72, 10, 72);
    }
  }

  function drawGround(state) {
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    // Grass tufts and pebbles, placed by a hash of the ground segment so they scroll steadily.
    const worldX = state.distancePx;
    const first = Math.floor(worldX / 37) - 1;
    for (let index = first; index < first + 38; index += 1) {
      const x = index * 37 - worldX + hash(index) * 20;
      if (hash(index * 3 + 1) < 0.55) {
        context.strokeStyle = PALETTE.grass;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x, FIELD.groundY + 8);
        context.lineTo(x - 3, FIELD.groundY - 2);
        context.moveTo(x + 4, FIELD.groundY + 8);
        context.lineTo(x + 7, FIELD.groundY - 3);
        context.stroke();
      } else {
        context.fillStyle = 'rgba(0, 0, 0, 0.25)';
        context.beginPath();
        context.ellipse(x, FIELD.groundY + 34, 5, 3, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The safe forest closing in as the run nears 1000 m.
    if (state.distanceM > 900) {
      const t = (state.distanceM - 900) / 100;
      const count = Math.floor(t * 7);
      for (let index = 0; index < count; index += 1) {
        drawTree(FIELD.width - 60 - index * 46, FIELD.groundY, 1.3, '#2d5a27');
      }
    }
  }

  // ---- actors ----

  function drawTurkey(x, y, scale, runPhase, airborne, sliding, blink) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    if (blink) context.globalAlpha = 0.35;
    const legSwing = airborne ? 0.5 : Math.sin(runPhase) * 0.7;
    // Legs.
    context.strokeStyle = PALETTE.beak;
    context.lineWidth = 4;
    context.beginPath();
    if (airborne) {
      context.moveTo(-6, -8);
      context.lineTo(-10, 2);
      context.moveTo(8, -8);
      context.lineTo(12, 2);
    } else if (sliding) {
      context.moveTo(-10, -4);
      context.lineTo(-22, 2);
      context.moveTo(6, -4);
      context.lineTo(18, 2);
    } else {
      context.moveTo(-6, -8);
      context.lineTo(-6 + legSwing * 12, 2);
      context.moveTo(8, -8);
      context.lineTo(8 - legSwing * 12, 2);
    }
    context.stroke();
    const bodyY = sliding ? -14 : -22 + (airborne ? 0 : Math.sin(runPhase * 2) * 1.5);
    // Tail fan.
    for (let index = 0; index < 4; index += 1) {
      const angle = -Math.PI * (0.72 + index * 0.16);
      context.fillStyle = PALETTE.tail[index];
      context.save();
      context.translate(-16, bodyY + 2);
      context.rotate(angle + Math.PI / 2);
      context.beginPath();
      context.ellipse(0, -22, 9, 24, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(2, bodyY, sliding ? 30 : 26, sliding ? 12 : 20, 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(-2, bodyY + 1, 14, sliding ? 6 : 10, -0.3, 0, Math.PI * 2);
    context.fill();
    // Head.
    const headX = sliding ? 30 : 26;
    const headY = sliding ? bodyY - 6 : bodyY - 26;
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.arc(headX, headY, 10, 0, Math.PI * 2);
    context.fill();
    // Beak.
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(headX + 8, headY - 2);
    context.lineTo(headX + 18, headY + 2);
    context.lineTo(headX + 8, headY + 5);
    context.closePath();
    context.fill();
    // Wattle.
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(headX + 6, headY + 9, 3.5, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Eye.
    context.fillStyle = '#1b0f2e';
    context.beginPath();
    context.arc(headX + 3, headY - 3, 2, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawFarmer(state) {
    const player = state.player;
    const gap = state.farmerGap;
    const x = Math.max(34, player.x - gap);
    const baseY = FIELD.groundY;
    const phase = player.runPhase * 1.15;
    const legSwing = Math.sin(phase) * 0.8;
    const reaching = gap < 90;
    context.save();
    context.translate(x, baseY);
    // Legs (overalls).
    context.strokeStyle = PALETTE.farmerPants;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(-4, -34);
    context.lineTo(-4 + legSwing * 16, 0);
    context.moveTo(6, -34);
    context.lineTo(6 - legSwing * 16, 0);
    context.stroke();
    // Body: red shirt, blue overalls.
    context.fillStyle = PALETTE.farmerShirt;
    context.beginPath();
    context.ellipse(2, -48, 16, 18, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerPants;
    context.fillRect(-10, -56, 24, 26);
    // Arm with the pitchfork, pumping as he runs; reaching when close.
    const armAngle = reaching ? -1.1 : -0.5 + Math.sin(phase) * 0.3;
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(12, -58);
    context.lineTo(12 + Math.cos(armAngle) * 22, -58 + Math.sin(armAngle) * 22);
    context.stroke();
    // Pitchfork.
    const px = 12 + Math.cos(armAngle) * 22;
    const py = -58 + Math.sin(armAngle) * 22;
    context.strokeStyle = '#8a6a3b';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(px, py + 26);
    context.lineTo(px + 6, py - 30);
    context.stroke();
    context.strokeStyle = '#c9ced6';
    context.lineWidth = 2;
    for (let index = -1; index <= 1; index += 1) {
      context.beginPath();
      context.moveTo(px + 6 + index * 6, py - 30);
      context.lineTo(px + 6 + index * 6, py - 42);
      context.stroke();
    }
    // Head and straw hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(4, -76, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(4, -82, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(4, -86, 11, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Angry eye and moustache.
    context.fillStyle = '#1b0f2e';
    context.beginPath();
    context.arc(10, -78, 2, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#5a3a1a';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(6, -70);
    context.lineTo(16, -70);
    context.stroke();
    context.restore();
  }

  // ---- hazards and pickups ----

  function drawOven(item, elapsed) {
    context.fillStyle = PALETTE.ovenBody;
    roundRect(item.x, item.y, item.width, item.height, 8);
    context.fill();
    // Glowing door.
    context.fillStyle = PALETTE.ovenDoor;
    roundRect(item.x + 14, item.y + 26, item.width - 28, 30, 4);
    context.fill();
    context.fillStyle = 'rgba(255, 210, 62, 0.8)';
    context.fillRect(item.x + 22, item.y + 34, item.width - 44, 6);
    // Chimney.
    context.fillStyle = PALETTE.ovenBody;
    context.fillRect(item.x + item.width - 26, item.y - 18, 16, 18);
    // Flames licking the top.
    for (let index = 0; index < 3; index += 1) {
      const flicker = Math.sin(elapsed * 9 + index * 2.1) * 4;
      context.fillStyle = PALETTE.flame[index];
      context.beginPath();
      const fx = item.x + 18 + index * 28;
      context.moveTo(fx, item.y);
      context.lineTo(fx + 9, item.y - 22 - flicker);
      context.lineTo(fx + 18, item.y);
      context.closePath();
      context.fill();
    }
  }

  function drawFence(item) {
    context.fillStyle = PALETTE.fence;
    context.fillRect(item.x, item.y, 8, item.height);
    context.fillRect(item.x + item.width - 8, item.y, 8, item.height);
    context.fillRect(item.x - 6, item.y + 10, item.width + 12, 7);
    context.fillRect(item.x - 6, item.y + 28, item.width + 12, 7);
  }

  function drawHay(item) {
    context.fillStyle = PALETTE.hay;
    roundRect(item.x, item.y, item.width, item.height, 22);
    context.fill();
    context.strokeStyle = PALETTE.hayDark;
    context.lineWidth = 2;
    for (let index = 0; index < 3; index += 1) {
      context.beginPath();
      context.ellipse(item.x + item.width / 2, item.y + item.height / 2, 26 + index * 12, 10 + index * 7, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawKnife(item) {
    const bob = Math.sin(item.phase) * HAZARD.knife.bob;
    const topY = item.y + bob;
    // Rope from the top of the screen.
    context.strokeStyle = '#c9a86a';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(item.x + item.width / 2, 0);
    context.lineTo(item.x + item.width / 2, topY);
    context.stroke();
    // Handle.
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(item.x + item.width / 2 - 5, topY, 10, 16);
    // Blade, point down.
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(item.x, topY + 14);
    context.lineTo(item.x + item.width, topY + 14);
    context.lineTo(item.x + item.width / 2, topY + item.height);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(item.x + 6, topY + 16);
    context.lineTo(item.x + item.width / 2, topY + item.height - 4);
    context.stroke();
  }

  function drawCorn(item, golden) {
    const bobY = Math.sin(item.bob) * 3;
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2 + bobY;
    context.fillStyle = golden ? PALETTE.golden : PALETTE.corn;
    context.beginPath();
    context.ellipse(cx, cy, item.width / 3, item.height / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (let index = -1; index <= 1; index += 1) {
      context.beginPath();
      context.arc(cx + index * 5, cy - 5, 1.6, 0, Math.PI * 2);
      context.arc(cx + index * 5, cy + 4, 1.6, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#5a8a2e';
    context.beginPath();
    context.moveTo(cx - 6, cy + item.height / 2 - 4);
    context.lineTo(cx - 12, cy + item.height / 2 + 8);
    context.lineTo(cx - 2, cy + item.height / 2 + 2);
    context.closePath();
    context.fill();
    if (golden) {
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(cx + 8, cy - 12);
      context.lineTo(cx + 10, cy - 6);
      context.lineTo(cx + 16, cy - 6);
      context.lineTo(cx + 11, cy - 2);
      context.lineTo(cx + 13, cy + 4);
      context.lineTo(cx + 8, cy + 1);
      context.lineTo(cx + 3, cy + 4);
      context.lineTo(cx + 5, cy - 2);
      context.lineTo(cx, cy - 6);
      context.lineTo(cx + 6, cy - 6);
      context.closePath();
      context.fill();
    }
  }

  function drawField(state) {
    drawSky(state);
    drawFarLayer(state);
    drawFenceLayer(state);
    drawGround(state);

    // Speed lines at high speed.
    if (state.speed > 420) {
      context.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      context.lineWidth = 2;
      for (let index = 0; index < 8; index += 1) {
        const y = 120 + hash(index * 13 + 5) * 480;
        const x = ((hash(index * 29 + 2) * 1280 - state.elapsed * state.speed * 2.2) % 1280 + 1280) % 1280;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + 70, y);
        context.stroke();
      }
    }

    for (let index = 0; index < state.pickups.length; index += 1) {
      const item = state.pickups[index];
      if (!item.active) continue;
      drawCorn(item, item.kind === KIND_GOLDEN);
    }
    for (let index = 0; index < state.hazards.length; index += 1) {
      const item = state.hazards[index];
      if (!item.active) continue;
      if (item.kind === KIND_OVEN) drawOven(item, state.elapsed);
      else if (item.kind === KIND_FENCE) drawFence(item);
      else if (item.kind === KIND_HAY) drawHay(item);
      else drawKnife(item);
    }

    const player = state.player;
    const blink = player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0;
    drawTurkey(
      player.x + player.width / 2, FIELD.groundY,
      1, player.runPhase, !player.grounded, player.sliding, blink,
    );
    drawFarmer(state);

    // Particles.
    for (let index = 0; index < state.particles.length; index += 1) {
      const particle = state.particles[index];
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.beginPath();
      context.ellipse(particle.x, particle.y, particle.size, particle.size * 0.7, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Floating score popups.
    for (let index = 0; index < state.popups.length; index += 1) {
      const item = state.popups[index];
      if (!item.active) continue;
      context.globalAlpha = Math.max(0, item.life / item.maxLife);
      text(item.text, item.x, item.y, 24, PALETTE.golden, 'center');
    }
    context.globalAlpha = 1;
  }

  // ---- HUD and panels ----

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 18, 28, PALETTE.text, 'left');
    text(distanceLabel(state.distanceM) + ' m', FIELD.width / 2, 18, 28, PALETTE.text, 'center');
    // Progress bar to the forest, under the distance.
    const barX = FIELD.width / 2 - 130;
    const barY = 56;
    const barW = 260;
    context.fillStyle = 'rgba(0, 0, 0, 0.4)';
    roundRect(barX, barY, barW, 10, 5);
    context.fill();
    context.fillStyle = PALETTE.grass;
    roundRect(barX, barY, barW * Math.min(1, state.distanceM / ESCAPE_METRES), 10, 5);
    context.fill();
    drawTree(barX + barW + 16, barY + 12, 0.32, '#2d5a27');
    // Speed.
    textPlain(speedLabel(Math.round(state.speed / PX_PER_METRE * 10) / 10) + ' m/s', 24, 52, 18, PALETTE.muted, 'left');
    // Lives as hearts.
    const firstHeart = FIELD.width - 24 - LIVES * 34;
    for (let life = 0; life < LIVES; life += 1) {
      drawHeart(firstHeart + life * 34 + 14, 34, 26, life < state.lives);
    }
  }

  function drawButton(x, y, width, height, label) {
    buttonRect.x = x;
    buttonRect.y = y;
    buttonRect.width = width;
    buttonRect.height = height;
    buttonRect.label = label;
    context.fillStyle = PALETTE.panelEdge;
    roundRect(x, y, width, height, 12);
    context.fill();
    context.fillStyle = '#241028';
    roundRect(x + 3, y + 3, width - 6, height - 6, 9);
    context.fill();
    context.textBaseline = 'middle';
    text(label, x + width / 2, y + height / 2 + 1, 26, PALETTE.text, 'center');
    context.textBaseline = 'alphabetic';
  }

  function drawPanel(title, lines, prompt, buttonLabel) {
    const width = 640;
    const height = 150 + lines.length * 32 + 96;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    roundRect(x, y, width, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 66, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      textPlain(lines[index], FIELD.width / 2, y + 112 + index * 32, 20, PALETTE.muted, 'center');
    }
    drawButton(FIELD.width / 2 - 130, y + height - 78, 260, 56, buttonLabel);
    if (prompt) textPlain(prompt, FIELD.width / 2, y + height - 10, 15, PALETTE.muted, 'center');
  }

  const TITLE_LINES = [
    'Thanksgiving morning. The farmer is coming — run!',
    'Jump the ovens, fences and hay. Slide under the knives.',
    'Grab the corn. Reach the forest, 1000 m away.',
    'Space / click — jump · Down — slide · ← → — pace',
  ];

  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake on a hit: a deterministic wobble so screenshots stay repeatable.
    const shake = state.shake;
    const shakeX = shake > 0 ? Math.sin(state.elapsed * 91) * shake * 0.5 : 0;
    const shakeY = shake > 0 ? Math.cos(state.elapsed * 113) * shake * 0.4 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      // Big turkey art above the panel.
      drawTurkey(FIELD.width / 2 - 10, 148, 2.1, 0.6, false, false, false);
      drawPanel('TURKEY RUN', TITLE_LINES, `Best ${best}   ·   Space or click to start`, 'START');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The farmer waits for no turkey.'], 'Press P to resume', 'RESUME');
    } else if (screen === SCREEN_OVER) {
      drawPanel('CAUGHT!', [
        'The farmer got you. Dinner is served...',
        finalLabel(state.score),
        distanceFinalLabel(state.distanceM) + ' m',
        bestLabel(best),
      ], 'Space or click to run again', 'RUN AGAIN');
    } else if (screen === SCREEN_ESCAPE) {
      drawPanel('ESCAPED!', [
        'You made it to the safe forest. Happy Thanksgiving!',
        finalLabel(state.score),
        distanceFinalLabel(state.distanceM) + ' m',
        bestLabel(best),
      ], 'Space or click to run again', 'RUN AGAIN');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, buttonRect };
}
