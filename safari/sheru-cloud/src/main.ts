import * as THREE from 'three';
import { Sound } from './audio';
import { buildFlora, playerPos } from './flora';
import { Friends } from './friends';
import { Fx, glow } from './fx';
import { Chest, Coins, DEN_GEM, Fruit, G, Gem, GEM_COLORS } from './items';
import { Player, WALK } from './player';
import { BAOBAB, buildBackdrop, buildSky, buildTerrain, buildWater, colliders, height, KOPJE, PRIDE, SUN_DIR, time, WATER } from './terrain';
import { type Blip, Input, type State, store, Ui } from './ui';
import { clamp, damp, hash, lerp, ss, TAU } from './util';

const low = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- renderer and light ----------
const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
let ratio = Math.min(devicePixelRatio, low ? 1.6 : 2);

const scene = new THREE.Scene();
const fog = (scene.fog = new THREE.Fog('#ffdf9e', 55, 330));
const camera = new THREE.PerspectiveCamera(55, 1, 0.2, 1500);
const sun = new THREE.DirectionalLight('#ffe2ae', 3.4);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 150 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.06;
const sky = new THREE.HemisphereLight('#cfe6ff', '#d99a58', 1.75);
scene.add(sun, sun.target, sky);

function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 68 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- world ----------
const dome = buildSky(), backdrop = buildBackdrop(), water = buildWater();
scene.add(dome.mesh, backdrop.group, buildTerrain(), water.mesh);
buildFlora(scene, low);
const fx = new Fx(scene, height);

/** The light sinks from late afternoon into sunset as gems are recovered. */
const shades = {
  top: ['#2f8fd6', '#56408f'], mid: ['#a6dcec', '#f08a7c'], low: ['#ffdf9e', '#ffc587'], glow: ['#fff0b8', '#ffe08a'],
  sun: ['#ffe2ae', '#ffc48c'], fill: ['#cfe6ff', '#c9a6e8'], far: ['#c5bfd0', '#b9789a'], near: ['#d3a98f', '#9a5f83'],
};
const mix = (out: THREE.Color, [a, b]: string[], k: number) => out.set(a).lerp(tmpC.set(b), k);
const tmpC = new THREE.Color();
let dusk = -1;
function setDusk(k: number) {
  if (Math.abs(k - dusk) < 0.002) return;
  dusk = k;
  mix(dome.u.uTop.value, shades.top, k); mix(dome.u.uMid.value, shades.mid, k);
  mix(dome.u.uLow.value, shades.low, k); mix(dome.u.uGlow.value, shades.glow, k);
  mix(fog.color, shades.low, k); mix(sun.color, shades.sun, k); mix(sky.color, shades.fill, k);
  mix(backdrop.far.color, shades.far, k); mix(backdrop.near.color, shades.near, k);
  backdrop.mountain.color.set('#ffffff').lerp(tmpC.set('#ffb0a0'), k);
  water.u.uSky.value.copy(dome.u.uMid.value);
}

// ---------- cast and collectibles ----------
const player = new Player();
scene.add(player.cub.root);
const input = new Input();
const ui = new Ui(GEM_COLORS);
const sound = new Sound(store.get('muted') === '1');
const gems = GEM_COLORS.map((_, i) => new Gem(scene, i));
const coins = new Coins(scene);
const mangoes = ([[6, 14], [-7, 27], [13, -3], [20, -20], [38, -12], [2, -24], [-10, -20], [-28, -26], [-30, 27], [-10, 45], [9, 50], [21, 24], [48, 40], [36, 8], [60, 6], [16, -36], [-44, 20], [-20, 58]] as const)
  .map(([x, z]) => new Fruit(scene, 'mango', x, z));
const marulas = [[-26, 43], [-39, 49], [-30, 55.5]].map(([x, z]) => new Fruit(scene, 'marula', x, z));
const chests = [new Chest(scene, -63, 14, 1.6), new Chest(scene, 63, -30, -1), new Chest(scene, -14, 71, 2.9), new Chest(scene, 60, 40, -2)];
const crown = new THREE.Group();
crown.add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.1, 10, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffdf70' })), glow('#ffcf5a', 11, 0.7));
GEM_COLORS.forEach((c, i) => {
  const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.33).scale(1, 1.4, 1), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, roughness: 0.2, flatShading: true }));
  g.position.set(Math.cos((i / 7) * TAU) * 1.5, 0.25, Math.sin((i / 7) * TAU) * 1.5);
  crown.add(g);
});
crown.visible = false;
scene.add(crown);

// ---------- game state ----------
const FRIEND_COUNT = 4;
let state: State = 'loading';
let energy = 100, score = 0, clock = 0, combo = 1, comboT = 0, coinCount = 0, roarT = 0, safeT = 0, moodT = 0, endT = 0, ended = false, wins = false, hintT = 0, stepD = 0;
let yaw = Math.PI, pitch = 0.36, dist = 8.5, sinceDrag = 9, flash = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();

const addEnergy = (n: number) => { energy = clamp(energy + n, 0, 100); };
const addScore = (n: number, at?: THREE.Vector3) => {
  score += n;
  if (at) ui.float(`+${n}`, at, n >= 300 ? '#ffd23a' : '#fff');
};
const mood = (m: typeof player.cub.mood, secs: number) => { player.cub.mood = m; moodT = secs; };

const friends = new Friends({
  scene, player, gems, fx, ui, sound, marulas,
  score: addScore, energy: addEnergy, cheer: (s) => mood('happy', s),
  hurt(n, x, z) {
    if (safeT > 0) return;
    safeT = 1.6;
    addEnergy(-n);
    flash = 1;
    combo = 1;
    const p = player.pos, d = Math.hypot(p.x - x, p.z - z) || 1;
    player.vel.set(((p.x - x) / d) * 15, 6, ((p.z - z) / d) * 15);
    player.grounded = false;
    fx.burst(v.copy(p).setY(p.y + 1), ['#fff', '#ffb22e', '#ee5d3a'], 16);
    if (!calm.matches) fx.shake = 0.6;
    ui.float(`-${n} energy`, v, '#ff9c7d');
    sound.play('hurt');
    mood('hurt', 0.6);
  },
});

function go(s: State) {
  state = s;
  ui.state(s);
  input.enabled = s === 'play';
  sound.playing = s === 'play' || s === 'title' || s === 'finale' || s === 'won';
  if (s !== 'play') input.release();
}

function reset() {
  energy = 100;
  score = clock = coinCount = roarT = safeT = moodT = endT = hintT = flash = 0;
  combo = 1;
  ended = wins = false;
  player.reset(0, 22, Math.PI);
  gems.forEach((g) => g.reset());
  gems[G.Island].reset(WATER.x, WATER.z);
  gems[G.Den].reset(...DEN_GEM);
  gems[G.Kopje].reset(KOPJE.x + 4, KOPJE.z - 3);
  coins.reset();
  mangoes.forEach((m) => m.reset());
  marulas.forEach((m) => m.reset());
  chests.forEach((c) => c.reset());
  friends.reset();
  crown.visible = false;
  fx.clear();
  ui.hush();
  ui.race(null);
  yaw = Math.PI;
  pitch = 0.36;
}

function toTitle() {
  reset();
  player.reset(0, 22, 0.25);
  player.cub.sitting = 1;
  ui.title(Number(store.get('best')) || 0);
  go('title');
}
function start() {
  reset();
  go('play');
  ui.say('Sheru', 'Those lights in the distance must be sun gems. The tall giraffe up the trail might know more!', 7);
}

const found = () => gems.filter((g) => g.state === 'found').length;

function objective() {
  const n = found();
  if (friends.race) return 'Run through the glowing gates before Zuri!';
  if (n === 7) return 'You have every gem! Climb Pride Rock in the north.';
  if (friends.asked && !friends.helped.has('tembo')) return friends.marulas < 3 ? `Find purple marulas at the giant baobab: ${friends.marulas} of 3` : 'Bring the marulas to Tembo at the waterhole';
  if (!friends.helped.has('twiga')) return 'Follow the coins to Twiga the giraffe';
  return `Find the sun gems: ${n} of 7. Friends know where to look.`;
}

function finish(won: boolean) {
  ended = true;
  wins = won;
  endT = 0;
  ui.hush();
  if (friends.race) { friends.race = null; ui.race(null); }
  go('finale');
  if (won) {
    ui.toast('The Sun Crown is whole!', 4);
    sound.play('win');
  } else {
    player.cub.sleeping = 1;
    ui.toast('Sheru needs a nap...', 2.5);
    sound.play('lose');
  }
}
function results() {
  const bonus = wins ? Math.round(energy) * 10 + Math.max(0, Math.round(600 - clock)) * 3 : 0;
  score += bonus;
  const best = Number(store.get('best')) || 0, record = score > best;
  if (record) store.set('best', String(score));
  ui.result({ won: wins, gems: found(), coins: coinCount, coinTotal: coins.list.length, friends: friends.helped.size, time: clock, bonus, score, best: Math.max(best, score), record });
  go(wins ? 'won' : 'lost');
}

// ---------- actions ----------
input.onAction = (a) => {
  if (state !== 'play' || friends.frozen) return;
  if (a === 'jump') player.wantJump();
  else if (a === 'talk') friends.talk();
  else if (roarT <= 0) {
    roarT = 2.5;
    addEnergy(-2);
    mood('roar', 0.85);
    sound.play('roar');
    for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(player.pos, i % 2 ? '#fff3d9' : '#ffb22e', 7 + i * 3.5, 0.7), i * 110);
    if (!calm.matches) fx.shake = 0.5;
    friends.roar(player.pos);
  }
};
const pause = (on: boolean) => {
  if (on && state === 'play') { ui.pause(); go('pause'); } else if (!on && state === 'pause') go('play');
};
input.onPause = () => pause(state === 'play');
input.onMute = () => {
  sound.setMuted(!sound.muted);
  store.set('muted', sound.muted ? '1' : '0');
  ui.muted(sound.muted);
};
ui.muted(sound.muted);
ui.onButton = (id) => {
  sound.unlock();
  sound.play('tick');
  (document.activeElement as HTMLElement | null)?.blur();
  if (id === 'resume') pause(false);
  else start();
};
addEventListener('pointerdown', () => sound.unlock());
addEventListener('keydown', () => sound.unlock());
// a focused HUD button must not swallow the Space bar
document.getElementById('hud')!.addEventListener('click', (e) => (e.target as HTMLElement).closest('button')?.blur());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---------- simulation ----------
function play(dt: number) {
  clock += dt;
  input.poll();
  const fxX = Math.sin(yaw), fxZ = Math.cos(yaw), frozen = friends.frozen;
  const move = frozen ? { x: 0, z: 0, run: false } : { x: -fxZ * input.x + fxX * input.y, z: fxX * input.x + fxZ * input.y, run: input.run };
  if (player.step(dt, move, friends.bodies)) {
    sound.play('jump');
    fx.dust(player.pos, 6);
  }
  const p = player.pos, sp = player.speed;
  if (player.landed > 4) {
    if (player.swim) { fx.splash(p, 16); sound.play('splash'); } else { fx.dust(p, 8, 1.3); sound.play('land'); }
    if (player.landed > 6) friends.stomp(p);
  }
  stepD += sp * dt;
  if (player.grounded && stepD > (player.swim ? 1.1 : 1.6) && sp > 2) {
    stepD = 0;
    const wet = p.y < -0.05 && Math.hypot(p.x - WATER.x, p.z - WATER.z) < 17;
    if (wet) { fx.splash(p.clone().setY(0.05), 6); if (Math.random() < 0.4) sound.play('splash'); } else fx.dust(p, sp > WALK + 1 ? 4 : 1, sp > WALK + 1 ? 1.35 : 0.9);
  }

  // energy
  addEnergy(-dt * (frozen ? 0 : 0.85 + (sp > WALK + 1 ? 1.35 : 0)));
  roarT = Math.max(0, roarT - dt);
  safeT = Math.max(0, safeT - dt);
  if ((moodT -= dt) <= 0) player.cub.mood = energy < 22 ? 'tired' : 'calm';

  // collectibles
  if ((comboT -= dt) <= 0) combo = 1;
  for (const c of coins.update(dt, time.value, p)) {
    coinCount++;
    const gain = 20 * combo;
    addScore(gain, c);
    sound.play('coin', combo);
    fx.burst(c, ['#ffd35c', '#fff3d9'], 7, { speed: 3, size: 0.08, life: 0.5 });
    combo = Math.min(5, combo + 1);
    comboT = 2.2;
  }
  for (const f of [...mangoes, ...marulas]) {
    if (f.wait > 0 || f.root.position.distanceTo(p) > 1.6) continue;
    if (f.kind === 'mango') {
      if (energy > 97) continue; // save it for later
      addEnergy(20);
      f.take(50);
      ui.float('+20 energy', f.root.position.clone().setY(p.y + 1.6), '#ffd23a');
    } else {
      friends.marulas++;
      f.take(Infinity);
      ui.toast(`Marula ${friends.marulas} of 3`);
      if (!friends.asked && friends.marulas === 1) ui.say('Sheru', 'Purple marulas! I bet an elephant would love these.');
      addScore(50, f.root.position);
    }
    ui.gained();
    sound.play('fruit');
    mood('happy', 0.7);
    fx.burst(f.root.position.clone().setY(p.y + 0.8), f.kind === 'mango' ? ['#ffa62e', '#ff6a3d', '#5fa04c'] : ['#b45be0', '#d9a2f5'], 14);
  }
  for (const c of chests) {
    if (c.open || c.root.position.distanceTo(p) > 2.1) continue;
    c.open = true;
    addScore(400, v.copy(c.root.position).setY(c.root.position.y + 1.8));
    ui.toast('Hidden treasure!');
    sound.play('chest');
    mood('happy', 1.2);
    fx.burst(v, ['#ffd35c', '#ffb22e', '#35cfe3', '#ff86d2'], 40, { speed: 5, up: 6, size: 0.15, life: 1.4 });
  }
  for (const g of gems) {
    if (g.state !== 'out') continue;
    const d = g.pos.distanceTo(p);
    if (d < 34) g.near = true;
    if (!g.ready || d > 2.1) continue;
    g.state = 'found';
    g.root.visible = false;
    addScore(500, g.pos);
    addEnergy(12);
    sound.play('gem');
    mood('happy', 1.4);
    fx.ring(p, g.color, 6, 0.9);
    fx.burst(g.pos, [g.color, '#ffffff', '#ffd35c'], 44, { speed: 8, up: 3, size: 0.16, life: 1.2, gravity: 7 });
    const n = found();
    ui.toast(n === 7 ? 'All seven! To Pride Rock!' : `Sun gem ${n} of 7`, n === 7 ? 4 : 2.2);
  }

  const summit = p.y > PRIDE.top - 0.3 && player.grounded && (Math.hypot(p.x - PRIDE.x, p.z - PRIDE.z) < 8.5 || (Math.abs(p.x) < 3 && p.z > -53 && p.z < -42));
  if (summit) {
    if (found() === 7) return finish(true);
    if ((hintT -= dt) <= 0) { ui.toast(`Come back with ${7 - found()} more ${found() === 6 ? 'gem' : 'gems'}`); hintT = 8; }
  }
  if (energy <= 0) finish(false);
}

function finale(dt: number) {
  const p = player.pos;
  player.vel.multiplyScalar(1 - damp(8, dt));
  if (wins) {
    // walk out to the very tip of the prow
    p.x += (0 - p.x) * damp(2.5, dt);
    p.z += (-45.2 - p.z) * damp(2.5, dt);
    p.y = PRIDE.top;
    player.vel.set(0, 0, endT < 1.1 ? 4 : 0);
    player.heading = 0.2;
    crown.visible = true;
    const k = ss(0.6, 2.4, endT);
    crown.position.set(p.x, p.y + lerp(2.2, 4.1, k), p.z);
    crown.rotation.y = time.value * 1.5;
    crown.scale.setScalar(0.1 + k * 0.9);
    const was = endT - dt;
    for (const at of [2.6, 4.6]) if (was < at && endT >= at) {
      mood('roar', 1.1);
      sound.play('roar');
      for (let i = 0; i < 3; i++) setTimeout(() => fx.ring(p, i % 2 ? '#fff3d9' : '#ffb22e', 9 + i * 5, 0.9), i * 130);
      fx.burst(crown.position, [...GEM_COLORS, '#ffffff'], 90, { speed: 13, up: 4, size: 0.2, life: 2, gravity: 5 });
    }
    if ((moodT -= dt) <= 0) player.cub.mood = 'happy';
    if (Math.random() < dt * 5) fx.burst(v.copy(p).add(w.set((Math.random() - 0.5) * 12, 6, (Math.random() - 0.5) * 6)), GEM_COLORS, 4, { speed: 1, up: 0, size: 0.13, life: 2.4, gravity: 1.6 });
  } else {
    const ground = colliders.reduce((y, c) => (c.top <= p.y + 0.5 && Math.hypot(c.x - p.x, c.z - p.z) < c.r + 0.2 ? Math.max(y, c.top) : y), Math.max(height(p.x, p.z), -0.62));
    p.y += (ground - p.y) * damp(10, dt);
  }
  player.grounded = true;
}

// ---------- camera ----------
/** Frame Sheru from the front, leaving room for the menu on wide screens. */
function portrait(back: number, up: number, swing: number, rate: number, dt: number) {
  const a = player.heading + swing, p = player.pos, wide = camera.aspect > 1;
  const d = wide ? back : back * 1.35;
  v.set(p.x + Math.sin(a) * d, p.y + up, p.z + Math.cos(a) * d);
  v.y = Math.max(v.y, height(v.x, v.z) + 0.7);
  // screen-left is the cub's own right-hand side when seen from the front
  const shift = wide ? back * 0.3 : 0;
  w.set(p.x - Math.cos(a) * shift, p.y + (wide ? 1.15 : state === 'title' ? 0.7 : -0.9), p.z + Math.sin(a) * shift);
  const k = rate > 50 ? 1 : damp(rate, dt);
  camPos.lerp(v, k);
  camLook.lerp(w, k);
}

function follow(dt: number) {
  sinceDrag += dt;
  if (input.dragX || input.dragY) sinceDrag = 0;
  yaw -= input.dragX * 0.0055;
  pitch = clamp(pitch + input.dragY * 0.004, 0.06, 1.15);
  dist = clamp(dist + input.zoom, 5, 14);
  if (sinceDrag > 0.8) yaw -= input.x * dt * (input.y < -0.3 ? 0.5 : 1.25);
  if (sinceDrag > 2.5 && player.speed > 3) pitch += (0.36 - pitch) * damp(0.8, dt);
  const p = player.pos, d = dist * (camera.aspect < 0.8 ? 1.2 : 1) + clamp((player.speed - WALK) / 4) * 1.1;
  const c = Math.cos(pitch), tx = p.x, ty = p.y + 1.7, tz = p.z;
  let reach = d;
  // pull in when a rock or trunk would sit between Sheru and the lens
  for (let s = 1.5; s < d; s += 0.5) {
    const x = tx - Math.sin(yaw) * c * s, y = ty + Math.sin(pitch) * s, z = tz - Math.cos(yaw) * c * s;
    if (y < height(x, z) + 0.35 || colliders.some((o) => o.r > 0.9 && y < Math.min(o.top, 9 + (o.top < 90 ? 90 : 0)) + 0.3 && y > o.bottom - 0.3 && Math.hypot(o.x - x, o.z - z) < o.r * 1.12 + 0.3)) { reach = s - 0.4; break; }
  }
  v.set(tx - Math.sin(yaw) * c * reach, ty + Math.sin(pitch) * reach, tz - Math.cos(yaw) * c * reach);
  v.y = Math.max(v.y, height(v.x, v.z) + 0.6);
  camPos.lerp(v, damp(clock < 1.6 ? 2.5 + clock * 3 : 11, dt));
  camLook.lerp(w.set(tx + Math.sin(yaw) * 1.5, ty, tz + Math.cos(yaw) * 1.5), damp(clock < 1.6 ? 4 : 14, dt));
}

const blips: Blip[] = [];
function hud() {
  ui.energy(energy);
  ui.score(score, combo);
  ui.gems(gems.map((g) => g.state === 'found'));
  ui.objective(objective());
  ui.talk(!!friends.nearest());
  ui.roarWait(roarT / 2.5);
  blips.length = 0;
  const all = found() === 7;
  blips.push({ x: PRIDE.x, z: PRIDE.z, color: all ? '#ffd23a' : '#a8644a', size: all ? 16 : 12, shape: 'peak', pin: true });
  if (friends.asked && friends.marulas < 3) blips.push({ x: BAOBAB.x, z: BAOBAB.z, color: '#b45be0', size: 9, pin: true });
  for (const m of mangoes) if (m.wait <= 0) blips.push({ x: m.root.position.x, z: m.root.position.z, color: '#ff8a2e', size: 5 });
  for (const h of friends.hyenas) blips.push({ x: h.root.position.x, z: h.root.position.z, color: '#ee3d3a', size: 7 });
  const pal = (a: { root: THREE.Object3D }, id: string) => blips.push({ x: a.root.position.x, z: a.root.position.z, color: friends.helped.has(id) ? '#bdeee4' : '#12a596', size: 9, pin: !friends.helped.has(id) });
  pal(friends.twiga, 'twiga'); pal(friends.tembo, 'tembo'); pal(friends.zuri, 'zuri'); pal(friends.mound, 'kats');
  for (const g of gems) if (g.state === 'out' && (g.near || g.reveal > 0 || g.root.position.distanceTo(player.pos) < 34)) blips.push({ x: g.pos.x, z: g.pos.z, color: g.color, size: 9, shape: 'gem', pin: true });
  ui.drawMap(player.pos.x, player.pos.z, yaw, player.heading, blips);
}

let frame = 0;
function tick(dt: number) {
  frame++;
  if (state === 'pause') { ui.update(0, camera); return; }
  time.value += dt;
  const t = time.value, live = state === 'play';
  if (live) play(dt); else {
    coins.update(dt, t, null);
    if (ended) { endT += dt; finale(dt); }
  }
  friends.update(dt, t, state === 'play');
  gems.forEach((g) => g.update(dt, t));
  mangoes.forEach((m) => m.update(dt, t));
  marulas.forEach((m) => m.update(dt, t));
  chests.forEach((c) => c.update(dt, t));
  player.animate(dt);
  if (state === 'finale' && endT > (wins ? 6.2 : 2.8)) results();

  if (state === 'title') portrait(4.6, 1.5, Math.sin(t * 0.2) * 0.16, 3, dt);
  else if (ended) portrait(wins ? 9 : 5, wins ? 1.4 : 2, Math.sin(t * 0.25) * 0.25, 2, dt);
  else follow(dt);
  input.dragX = input.dragY = input.zoom = 0;
  camera.position.copy(camPos);
  if (fx.shake > 0) camera.position.add(w.set(hash(frame, 1) - 0.5, hash(frame, 2) - 0.5, 0).multiplyScalar(fx.shake * 0.55));
  camera.lookAt(camLook);
  camera.updateMatrixWorld();

  // snap the shadow frustum so edges do not crawl while running
  const p = player.pos, grid = 68 / sun.shadow.mapSize.x * 8;
  sun.target.position.set(Math.round(p.x / grid) * grid, Math.round(p.y), Math.round(p.z / grid) * grid);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 75);
  dome.mesh.position.copy(camera.position);
  backdrop.group.position.set(camera.position.x, 0, camera.position.z);
  playerPos.value.copy(p);
  const wet = p.y < 0 && Math.hypot(p.x - WATER.x, p.z - WATER.z) < 16;
  water.u.uPlayer.value.set(p.x, p.z, wet ? 1 : 0);
  setDusk(Math.max(0, dusk) + ((state === 'title' ? 0.12 : found() / 7) - Math.max(0, dusk)) * damp(0.8, dt));
  fx.update(dt, t, camera.position);
  flash = Math.max(0, flash - dt * 1.6);
  ui.vignette(live ? Math.max(flash, energy < 26 ? (1 - energy / 26) * (0.55 + Math.sin(t * 5) * 0.2) : 0) : 0);
  if (live) hud();
  ui.update(dt, camera);
  sound.update(live ? friends.threat : 0);
}

let last = 0, slow = 0, count = 0;
function loop(now: number) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  tick(clamp(raw, 0, 0.05));
  renderer.render(scene, camera);
  // trade resolution for smoothness on slower devices
  if (raw < 0.25) { slow += raw; count++; }
  if (count >= 80) {
    if (slow / count > 0.024 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.82); resize(); }
    slow = count = 0;
  }
}

toTitle();
portrait(4.6, 1.5, 0, 99, 0);
renderer.compile(scene, camera);
requestAnimationFrame((n) => { last = n; loop(n); });

if (import.meta.env.DEV) {
  Object.assign(window, {
    __safari: {
      player, friends, gems, coins, chests, mangoes, marulas, renderer, tick, colliders,
      get state() { return state; }, get energy() { return energy; }, set energy(e: number) { energy = e; },
      get score() { return score; }, set yaw(y: number) { yaw = y; }, get yaw() { return yaw; }, get found() { return found(); },
    },
  });
}
