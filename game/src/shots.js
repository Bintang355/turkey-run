// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from
// a fresh world for a fixed number of steps, steered by a simple autopilot, so the frame is what
// a short game really looks like and the same seed always gives the same frame.
//
// The pilot reads the nearest hazard ahead of the turkey: it jumps low hazards (oven, fence,
// hay) when their left edge is close enough that the jump carries the turkey over them, and
// slides under a knife while it is near. The play scene's pilot times both well and keeps all
// its lives; the end scene's pilot jumps far too late and never slides, so it is caught out
// once the hazards speed up, as a hurried player is.
import { FIELD, STEP, TURKEY } from './config.js';
import { EVENT_ESCAPE, EVENT_OVER, KIND_CORN, KIND_GOLDEN, KIND_KNIFE } from './world.js';
import { SCREEN_ESCAPE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** Jump when a low hazard's left edge is this close to the turkey's right edge. */
const JUMP_TRIGGER_GOOD = 60;
const JUMP_TRIGGER_BAD = 25;

function nearestAhead(state, kinds) {
  const right = TURKEY.x + TURKEY.width;
  let best = null;
  for (let index = 0; index < state.hazards.length; index += 1) {
    const item = state.hazards[index];
    if (!item.active || item.x + item.width <= TURKEY.x) continue;
    if (kinds && !kinds.has(item.kind)) continue;
    if (best === null || item.x < best.x) best = item;
  }
  return best;
}

function nearestCornAhead(state) {
  let best = null;
  for (let index = 0; index < state.pickups.length; index += 1) {
    const item = state.pickups[index];
    if (!item.active || item.x <= TURKEY.x) continue;
    if (best === null || item.x < best.x) best = item;
  }
  return best;
}

/** The autopilot's controls for one step. `good` pilots time jumps and slide; bad ones don't. */
export function autopilot(state, good) {
  const controls = { jump: false, slide: false, nudge: 0 };
  const right = TURKEY.x + TURKEY.width;
  const hazard = nearestAhead(state, null);
  if (hazard !== null) {
    const distance = hazard.x - right;
    if (hazard.kind === KIND_KNIFE) {
      if (good && distance <= state.speed * 0.35) controls.slide = true;
    } else {
      const trigger = good ? JUMP_TRIGGER_GOOD : JUMP_TRIGGER_BAD;
      if (distance <= trigger && distance > -hazard.width) controls.jump = true;
    }
  }
  if (good && !controls.jump && !controls.slide) {
    // No hazard near: hop for a corn arc just ahead.
    const nearHazard = hazard !== null && hazard.x - right <= 350;
    if (!nearHazard) {
      const corn = nearestCornAhead(state);
      if (corn !== null && corn.kind === KIND_CORN && corn.x - right <= 140) controls.jump = true;
    }
  }
  return controls;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { jump: false, slide: false, nudge: 0 }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const good = name === 'play';
  const limit = good ? PLAY_SECONDS : END_LIMIT_SECONDS;
  let events = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    events = world.step(STEP, autopilot(world.state, good), false);
    if (events & EVENT_OVER || events & EVENT_ESCAPE) break;
  }
  if (events & EVENT_ESCAPE) return { screen: SCREEN_ESCAPE, best: world.state.score };
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
