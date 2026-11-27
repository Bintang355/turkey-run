// The game's rules and state, with no drawing and no browser in it: the turkey's run, the
// farmer chasing from behind, the hazards and corn that scroll past, spawning, collisions,
// score, distance, lives, and the escape at 1000 m. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react (sounds, announcements) without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.

import {
  CORN, ESCAPE_METRES, FARMER, FIELD, HAZARD, LIVES, NUDGE, POOL_SIZE, PX_PER_METRE,
  SPEED, TURKEY,
} from './config.js';

export const KIND_OVEN = 0;
export const KIND_FENCE = 1;
export const KIND_HAY = 2;
export const KIND_KNIFE = 3;
export const KIND_CORN = 4;
export const KIND_GOLDEN = 5;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_OVER = 4;
export const EVENT_ESCAPE = 8;
export const EVENT_JUMP = 16;
export const EVENT_GOLDEN = 32;
export const EVENT_CAUGHT = 64;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: TURKEY.x, y: FIELD.groundY - TURKEY.height, width: TURKEY.width, height: TURKEY.height,
    vy: 0, grounded: true, sliding: false, slideTimer: 0, invulnerable: 0,
    stumbleTimer: 0, burstTimer: 0, runPhase: 0,
  };
  const hazards = [];
  const pickups = [];
  const particles = [];
  const popups = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    hazards.push({ active: false, kind: KIND_OVEN, x: 0, y: 0, width: 0, height: 0, phase: 0, passed: false });
    pickups.push({ active: false, kind: KIND_CORN, x: 0, y: 0, width: 0, height: 0, bob: 0 });
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff', gravity: 0 });
    popups.push({ active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1 });
  }
  const state = {
    player, hazards, pickups, particles, popups,
    score: 0, bonus: 0, lives: LIVES, distancePx: 0, distanceM: 0, speed: SPEED.base,
    farmerGap: FARMER.gapStart, elapsed: 0, hazardTimer: 0, cornTimer: 0, shake: 0, dustTimer: 0,
  };

  function reset() {
    player.y = FIELD.groundY - TURKEY.height;
    player.vy = 0;
    player.grounded = true;
    player.sliding = false;
    player.slideTimer = 0;
    player.invulnerable = 0;
    player.stumbleTimer = 0;
    player.burstTimer = 0;
    player.runPhase = 0;
    for (const item of hazards) item.active = false;
    for (const item of pickups) item.active = false;
    for (const item of particles) item.active = false;
    for (const item of popups) item.active = false;
    state.score = 0;
    state.bonus = 0;
    state.lives = LIVES;
    state.distancePx = 0;
    state.distanceM = 0;
    state.speed = SPEED.base;
    state.farmerGap = FARMER.gapStart;
    state.elapsed = 0;
    state.hazardTimer = 1.2;
    state.cornTimer = 0.8;
    state.shake = 0;
    state.dustTimer = 0;
  }

  function freeItem(list) {
    for (let index = 0; index < list.length; index += 1) if (!list[index].active) return list[index];
    return null;
  }

  function spawnParticle(x, y, vx, vy, life, size, color, gravity) {
    const particle = freeItem(particles);
    if (particle === null) return;
    particle.active = true;
    particle.x = x;
    particle.y = y;
    particle.vx = vx;
    particle.vy = vy;
    particle.life = life;
    particle.maxLife = life;
    particle.size = size;
    particle.color = color;
    particle.gravity = gravity;
  }

  function featherBurst() {
    const cx = player.x + player.width / 2;
    const cy = player.y + player.height / 2;
    const colors = ['#a0522d', '#d2691e', '#e8a33c', '#c94b2d', '#fdf6e3'];
    for (let index = 0; index < 14; index += 1) {
      spawnParticle(
        cx, cy,
        (random() - 0.5) * 420, -random() * 320 - 40,
        0.5 + random() * 0.5, 4 + random() * 5,
        colors[Math.floor(random() * colors.length)], 500,
      );
    }
  }

  function dustPuff() {
    spawnParticle(
      player.x + 8, FIELD.groundY - 2,
      -60 - random() * 60, -20 - random() * 50,
      0.4 + random() * 0.2, 3 + random() * 4, 'rgba(214, 186, 150, 0.7)', -60,
    );
  }

  function popup(x, y, text) {
    const item = freeItem(popups);
    if (item === null) return;
    item.active = true;
    item.x = x;
    item.y = y;
    item.text = text;
    item.life = 0.9;
    item.maxLife = 0.9;
  }

  function hazardInterval() {
    const t = Math.min(1, state.distanceM / ESCAPE_METRES);
    return HAZARD.intervalStart + (HAZARD.intervalEnd - HAZARD.intervalStart) * t;
  }

  function pickHazardKind() {
    const d = state.distanceM;
    const kinds = [KIND_FENCE];
    if (d >= HAZARD.ovenAt) kinds.push(KIND_OVEN, KIND_OVEN);
    if (d >= HAZARD.knifeAt) kinds.push(KIND_KNIFE);
    if (d >= HAZARD.hayAt) kinds.push(KIND_HAY);
    return kinds[Math.floor(random() * kinds.length)];
  }

  function spawnHazard() {
    const item = freeItem(hazards);
    if (item === null) return;
    const kind = pickHazardKind();
    item.active = true;
    item.kind = kind;
    item.passed = false;
    item.phase = random() * Math.PI * 2;
    item.x = FIELD.width + 40;
    if (kind === KIND_OVEN) {
      item.width = HAZARD.oven.width;
      item.height = HAZARD.oven.height;
      item.y = FIELD.groundY - item.height;
    } else if (kind === KIND_FENCE) {
      item.width = HAZARD.fence.width;
      item.height = HAZARD.fence.height;
      item.y = FIELD.groundY - item.height;
    } else if (kind === KIND_HAY) {
      item.width = HAZARD.hay.width;
      item.height = HAZARD.hay.height;
      item.y = FIELD.groundY - item.height;
    } else {
      // The carving knife hangs from above at head height: slide under it.
      item.width = HAZARD.knife.width;
      item.height = HAZARD.knife.height;
      item.y = HAZARD.knife.hangTop;
    }
  }

  function spawnCorn() {
    const golden = random() < CORN.goldenChance;
    if (golden) {
      const item = freeItem(pickups);
      if (item === null) return;
      item.active = true;
      item.kind = KIND_GOLDEN;
      item.width = CORN.size;
      item.height = CORN.size;
      item.x = FIELD.width + 40;
      item.y = FIELD.groundY - 150 - random() * 90;
      item.bob = random() * Math.PI * 2;
      return;
    }
    // An arc of kernels that rewards a jump.
    const count = CORN.arcCount;
    const startX = FIELD.width + 40;
    for (let index = 0; index < count; index += 1) {
      const item = freeItem(pickups);
      if (item === null) return;
      item.active = true;
      item.kind = KIND_CORN;
      item.width = CORN.size;
      item.height = CORN.size;
      const t = index / (count - 1);
      item.x = startX + index * 44;
      item.y = FIELD.groundY - 40 - Math.sin(t * Math.PI) * CORN.arcHeight;
      item.bob = random() * Math.PI * 2;
    }
  }

  function hurt(events, caught) {
    state.lives -= 1;
    player.invulnerable = TURKEY.invulnerable;
    player.stumbleTimer = TURKEY.stumbleTime;
    featherBurst();
    state.shake = 14;
    if (caught) {
      state.farmerGap = FARMER.gapAfterCatch;
      player.burstTimer = TURKEY.burstTime;
      return events | EVENT_HIT | EVENT_CAUGHT;
    }
    // A hazard hit costs a life; the farmer gains through the stumble that follows.
    return events | EVENT_HIT;
  }

  /**
   * One fixed step. `controls` is { jump (one-shot), slide (held), nudge (-1, 0, 1) }.
   * With `harmless` set (the title screen's backdrop) the turkey runs and the world scrolls
   * but nothing spawns, nothing scores and nothing can hurt it.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;

    // Speed: base speed grows with distance; stumble slows, burst speeds up, keys nudge.
    const baseSpeed = SPEED.base + SPEED.gain * Math.min(1, state.distanceM / ESCAPE_METRES);
    let speed = baseSpeed;
    if (player.stumbleTimer > 0) speed *= TURKEY.stumbleSpeed;
    else if (player.burstTimer > 0) speed *= TURKEY.burstSpeed;
    if (controls.nudge < 0) speed *= NUDGE.slow;
    else if (controls.nudge > 0) speed *= NUDGE.fast;
    state.speed = Math.min(SPEED.max * 1.3, speed);

    // Jump / slide.
    if (controls.jump && player.grounded && !harmless) {
      player.vy = TURKEY.jumpVelocity;
      player.grounded = false;
      player.sliding = false;
      player.slideTimer = 0;
      events |= EVENT_JUMP;
    }
    if (controls.slide && player.grounded) {
      if (!player.sliding) player.slideTimer = TURKEY.slideTime;
      player.sliding = true;
    }
    if (player.slideTimer > 0) {
      player.slideTimer -= dt;
      if (player.slideTimer <= 0) player.sliding = false;
    }
    if (!player.grounded) player.sliding = false;

    // Vertical physics.
    if (!player.grounded) {
      player.vy += TURKEY.gravity * dt;
      player.y += player.vy * dt;
      if (player.y >= FIELD.groundY - TURKEY.height) {
        player.y = FIELD.groundY - TURKEY.height;
        player.vy = 0;
        player.grounded = true;
        dustPuff();
        dustPuff();
      }
    }
    player.height = player.sliding ? TURKEY.slideHeight : TURKEY.height;
    if (player.sliding) player.y = FIELD.groundY - player.height;
    player.runPhase += dt * (6 + state.speed / 60);

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.stumbleTimer > 0) player.stumbleTimer = Math.max(0, player.stumbleTimer - dt);
    if (player.burstTimer > 0) player.burstTimer = Math.max(0, player.burstTimer - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);

    // The world scrolls.
    state.distancePx += state.speed * dt;
    state.distanceM = Math.floor(state.distancePx / PX_PER_METRE);
    state.score = state.distanceM + state.bonus;

    // The farmer: he runs at a fixed fraction of the turkey's base speed, so the gap
    // between them grows when the turkey runs well and shrinks when it stumbles or dawdles.
    // A dazed turkey (just hit) cannot pull away: the farmer keeps closing in.
    if (!harmless) {
      const farmerSpeed = baseSpeed * FARMER.speedFactor;
      let gapDelta = state.speed - farmerSpeed;
      if (gapDelta > 0 && player.invulnerable > 0) gapDelta = 0;
      state.farmerGap = Math.min(FARMER.gapMax, Math.max(0, state.farmerGap + gapDelta * dt));
      if (state.farmerGap <= 0 && player.invulnerable === 0) {
        events = hurt(events, true);
        if (state.lives === 0) {
          events |= EVENT_OVER;
          return events;
        }
      }
    }

    // Spawning (only while playing).
    if (!harmless) {
      state.hazardTimer -= dt;
      if (state.hazardTimer <= 0) {
        spawnHazard();
        state.hazardTimer += hazardInterval();
      }
      state.cornTimer -= dt;
      if (state.cornTimer <= 0) {
        spawnCorn();
        state.cornTimer += CORN.interval + random() * CORN.intervalJitter;
      }
    }

    // Dust while running on the ground.
    if (player.grounded && !harmless) {
      state.dustTimer -= dt;
      if (state.dustTimer <= 0) {
        dustPuff();
        state.dustTimer = 0.12;
      }
    }

    // Hazards scroll left and collide.
    for (let index = 0; index < hazards.length; index += 1) {
      const item = hazards[index];
      if (!item.active) continue;
      item.x -= state.speed * dt;
      item.phase += dt * 2.2;
      if (item.x + item.width < -60) {
        item.active = false;
        continue;
      }
      if (harmless || item.passed) continue;
      // A forgiving hitbox: shrink both boxes a little.
      const box = {
        x: item.x + 4, y: item.y + 4,
        width: item.width - 8, height: item.height - 8,
      };
      if (item.kind === KIND_KNIFE) {
        // The blade bobs: it is only dangerous while it hangs low, at head height.
        const bob = Math.sin(item.phase) * HAZARD.knife.bob;
        box.y = item.y + bob + 4;
        box.height = item.height - 8;
        // When the blade swings high, the turkey runs under it untouched.
        if (bob <= HAZARD.knife.dangerBob) continue;
      }
      const turkey = {
        x: player.x + 6, y: player.y + 4,
        width: player.width - 12, height: player.height - 8,
      };
      if (player.invulnerable === 0 && overlaps(box, turkey)) {
        item.passed = true;
        events = hurt(events, false);
        if (state.lives === 0) {
          events |= EVENT_OVER;
          return events;
        }
      } else if (item.x + item.width < player.x) {
        item.passed = true;
      }
    }

    // Pickups scroll left and are collected.
    for (let index = 0; index < pickups.length; index += 1) {
      const item = pickups[index];
      if (!item.active) continue;
      item.x -= state.speed * dt;
      item.bob += dt * 3;
      if (item.x + item.width < -60) {
        item.active = false;
        continue;
      }
      if (harmless) continue;
      const turkey = {
        x: player.x - 6, y: player.y - 6,
        width: player.width + 12, height: player.height + 12,
      };
      if (overlaps(item, turkey)) {
        item.active = false;
        if (item.kind === KIND_GOLDEN) {
          state.bonus += CORN.goldenPoints;
          popup(item.x, item.y - 10, `+${CORN.goldenPoints}`);
          events |= EVENT_CORN | EVENT_GOLDEN;
        } else {
          state.bonus += CORN.points;
          popup(item.x, item.y - 10, `+${CORN.points}`);
          events |= EVENT_CORN;
        }
      }
    }

    // Particles and popups.
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.vy += particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    for (let index = 0; index < popups.length; index += 1) {
      const item = popups[index];
      if (!item.active) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.active = false;
        continue;
      }
      item.y -= 40 * dt;
    }

    // Escape: the forest at 1000 m.
    if (!harmless && state.distanceM >= ESCAPE_METRES) {
      events |= EVENT_ESCAPE;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
