// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, caught (game over) and escaped (win).
//
// ?seed=N fixes the spawn pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_CORN, EVENT_ESCAPE, EVENT_GOLDEN, EVENT_HIT, EVENT_JUMP, EVENT_OVER, createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_JUMP, ACTION_PAUSE, createInput } from './input.js';
import {
  SCREEN_ESCAPE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const sound = createSound();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sound.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.gobble();
    announce('Playing. Run for the forest, 1000 metres away.');
  }

  function endGame(escaped) {
    screen = escaped ? SCREEN_ESCAPE : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (escaped) {
      sound.fanfare();
      announce(`Escaped! Score ${world.state.score}. Best ${best}.`);
    } else {
      announce(`Caught. Score ${world.state.score}. Best ${best}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions) sound.unlock();

    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if ((screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_ESCAPE)
      && (actions & (ACTION_JUMP | ACTION_CONFIRM))) {
      startGame();
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_JUMP | ACTION_CONFIRM))) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }

    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        world.step(STEP, { jump: false, slide: false, nudge: 0 }, true);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      let jump = Boolean(actions & ACTION_JUMP);
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, { jump, slide: input.slide(), nudge: input.nudge() }, false);
        jump = false;
        accumulator -= STEP;
        if (events & EVENT_JUMP) sound.boing();
        if (events & EVENT_GOLDEN) sound.golden();
        else if (events & EVENT_CORN) sound.chime();
        if (events & EVENT_HIT) {
          sound.thud();
          announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
        }
        if (events & EVENT_ESCAPE) endGame(true);
        else if (events & EVENT_OVER) endGame(false);
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch the turkey unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Turkey Run. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
