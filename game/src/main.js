// main.js — boot, input, sound and screenshot staging for Cindervault.
// All rules live in engine.js; all drawing lives in render.js.
import {
  newRun, enterNode, playCard, endTurn, usePotion, takeRewardCard, skipReward,
  buyShopCard, buyShopRelic, buyShopPotion, restHeal, upgradeCard, removeCard,
  chooseEvent, nodeById, addCard, gainRelic, livingEnemies, canPlay,
} from './engine.js';
import { cardDef } from './data.js';
import { render, fxHtml } from './render.js';

const app = document.getElementById('app');
const fxLayer = document.getElementById('fx');
const srStatus = document.getElementById('sr-status');

const params = new URLSearchParams(location.search);
const startSeed = Number(params.get('seed')) || Math.floor(Math.random() * 900000) + 1000;
let run = newRun(startSeed);
const ui = {
  deckOpen: false, help: false, picker: null, pickerReturn: null,
  selectedUid: null, targeting: null, potionIndex: null,
  muted: false, toast: '', toastTimer: 0,
};

// ---------- tiny synth: no audio files, everything is oscillators ----------
let audioCtx = null;
function beep(freq, dur = 0.09, type = 'triangle', gain = 0.05, slide = 0) {
  if (ui.muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), audioCtx.currentTime + dur);
    amp.gain.setValueAtTime(gain, audioCtx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}
const sfx = {
  click: () => beep(620, 0.05, 'triangle', 0.03),
  card: () => beep(440, 0.08, 'triangle', 0.045, 220),
  hit: () => beep(160, 0.13, 'sawtooth', 0.05, -90),
  block: () => beep(300, 0.09, 'square', 0.03, 60),
  hurt: () => beep(110, 0.18, 'sawtooth', 0.06, -50),
  coin: () => { beep(990, 0.07, 'sine', 0.04); setTimeout(() => beep(1320, 0.1, 'sine', 0.04), 70); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.16, 'triangle', 0.05), i * 110)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.05), i * 150)),
};

function toast(text) {
  ui.toast = text;
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => { ui.toast = ''; draw(); }, 2400);
}

function announce(text) { srStatus.textContent = text; }

function draw() {
  app.innerHTML = render(run, ui);
  positionFx();
}

// Floating combat text anchors to the DOM boxes it belongs to.
function positionFx() {
  fxLayer.innerHTML = fxHtml(run);
  for (const el of fxLayer.children) {
    const anchor = document.querySelector(el.dataset.anchor);
    if (!anchor) { el.remove(); continue; }
    const rect = anchor.getBoundingClientRect();
    el.style.left = `${rect.left + rect.width / 2}px`;
    el.style.top = `${rect.top + 26}px`;
  }
  if (run.combat && run.combat.fx.some((fx) => Date.now() - fx.at < 1100)) {
    setTimeout(positionFx, 120);
  }
}

function clearTargeting() {
  ui.selectedUid = null;
  ui.targeting = null;
  ui.potionIndex = null;
}

function tryPlayCard(cardUid) {
  const card = run.combat.hand.find((c) => c.uid === cardUid);
  if (!card) return;
  const def = cardDef(card);
  if (!canPlay(run, card)) {
    toast(def.unplayable ? 'That card is unplayable.' : `Not enough Energy — ${def.name} costs ${def.cost}.`);
    beep(180, 0.1, 'square', 0.03);
    return;
  }
  if (def.target === 'enemy' && livingEnemies(run).length > 1) {
    ui.selectedUid = cardUid;
    ui.targeting = cardUid;
    ui.potionIndex = null;
    sfx.click();
    draw();
    return;
  }
  finishPlay(cardUid, null);
}

function finishPlay(cardUid, targetUid) {
  const before = run.hp;
  const error = playCard(run, cardUid, targetUid);
  clearTargeting();
  if (error) { toast(error); draw(); return; }
  sfx.card();
  setTimeout(() => sfx.hit(), 60);
  if (run.hp < before) setTimeout(() => sfx.hurt(), 140);
  if (run.screen === 'reward' || run.screen === 'victory') sfx.win();
  if (run.screen === 'defeat') sfx.lose();
  announce(run.log[run.log.length - 1] || '');
  draw();
}

function doEndTurn() {
  if (run.screen !== 'combat') return;
  const before = run.hp;
  clearTargeting();
  endTurn(run);
  if (run.hp < before) sfx.hurt(); else sfx.block();
  if (run.screen === 'defeat') sfx.lose();
  if (run.screen === 'reward' || run.screen === 'victory') sfx.win();
  announce(run.log[run.log.length - 1] || '');
  draw();
}

function startRun(seed) {
  run = newRun(seed);
  run.screen = 'map';
  clearTargeting();
  ui.deckOpen = false; ui.picker = null; ui.help = false;
  announce('A new climb begins. Choose a glowing room.');
  draw();
}

// After a picker (upgrade/remove) the flow returns to wherever it came from.
function finishPick(cardUid) {
  const mode = ui.picker;
  ui.picker = null;
  if (mode === 'upgrade') {
    upgradeCard(run, cardUid);
    toast('⚒️ Card upgraded!');
    sfx.coin();
    if (ui.pickerReturn === 'rest' || ui.pickerReturn === 'event') run.screen = 'map';
  } else if (mode === 'remove') {
    removeCard(run, cardUid);
    toast('✂️ Card removed from your deck.');
    sfx.click();
    if (ui.pickerReturn === 'shop') {
      run.gold -= run.shop.removePrice;
      run.shop.removed = true;
      run.screen = 'shop';
    } else if (ui.pickerReturn === 'event') run.screen = 'map';
  }
  ui.pickerReturn = null;
  draw();
}

const actions = {
  noop() {},
  start() { sfx.win(); startRun(run.seed); },
  'new-run'() { startRun(Math.floor(Math.random() * 900000) + 1000); },
  'same-seed'() { startRun(run.seed); },
  help() { ui.help = true; draw(); },
  mute() { ui.muted = !ui.muted; toast(ui.muted ? '🔇 Sound off' : '🔊 Sound on'); draw(); },
  deck() { ui.deckOpen = true; draw(); },
  'close-modal'(el, event) {
    if (event.target.closest('.modal') && !event.target.closest('[data-action="close-modal"].topbtn')) return;
    ui.deckOpen = false; ui.help = false;
    if (ui.picker && ui.pickerReturn === 'shop') { ui.picker = null; ui.pickerReturn = null; }
    draw();
  },
  node(el) {
    const node = nodeById(run, el.dataset.id);
    if (!node) return;
    sfx.click();
    enterNode(run, node);
    announce(run.screen === 'combat' ? 'Combat! Read the enemy intents.' : `You enter the ${node.type}.`);
    draw();
  },
  card(el) { tryPlayCard(Number(el.dataset.uid)); },
  enemy(el) {
    const targetUid = Number(el.dataset.uid);
    if (ui.targeting != null) finishPlay(ui.targeting, targetUid);
    else if (ui.potionIndex != null) {
      const error = usePotion(run, ui.potionIndex, targetUid);
      clearTargeting();
      if (error) toast(error); else sfx.hit();
      draw();
    }
  },
  potion(el) {
    const index = Number(el.dataset.index);
    if (run.screen !== 'combat') return;
    const error = usePotion(run, index, null);
    if (error === 'choose a target') {
      ui.potionIndex = index; ui.targeting = null; ui.selectedUid = null;
      draw();
      return;
    }
    clearTargeting();
    if (error) toast(error); else { sfx.coin(); toast('🧪 Potion used!'); }
    draw();
  },
  'end-turn'() { doEndTurn(); },
  'reward-card'(el) { takeRewardCard(run, Number(el.dataset.uid)); sfx.coin(); toast('🂠 Card added to your deck'); draw(); },
  'reward-skip'() { skipReward(run); draw(); },
  'shop-card'(el) {
    if (buyShopCard(run, Number(el.dataset.uid))) { sfx.coin(); toast('🂠 Card bought!'); }
    else toast('Not enough Gold.');
    draw();
  },
  'shop-relic'() { if (buyShopRelic(run)) { sfx.win(); toast('Relic claimed!'); } draw(); },
  'shop-potion'() { if (buyShopPotion(run)) { sfx.coin(); toast('🧪 Potion bought!'); } draw(); },
  'shop-remove'() { ui.picker = 'remove'; ui.pickerReturn = 'shop'; draw(); },
  leave() { run.screen = 'map'; run.pending = null; sfx.click(); draw(); },
  'rest-heal'() { restHeal(run); sfx.coin(); toast('🛌 Rested. HP restored.'); draw(); },
  'rest-upgrade'() { ui.picker = 'upgrade'; ui.pickerReturn = 'rest'; draw(); },
  'event-choice'(el) {
    chooseEvent(run, Number(el.dataset.index));
    sfx.click();
    draw();
  },
  'event-continue'() {
    const pending = run.pending;
    run.pending = null;
    if (pending && pending.upgrade) { ui.picker = 'upgrade'; ui.pickerReturn = 'event'; }
    else if (pending && pending.remove) { ui.picker = 'remove'; ui.pickerReturn = 'event'; }
    else run.screen = 'map';
    draw();
  },
  'pick-card'(el) { finishPick(Number(el.dataset.uid)); },
};

app.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const handler = actions[el.dataset.action];
  if (handler) handler(el, event);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (ui.targeting != null || ui.potionIndex != null) { clearTargeting(); draw(); }
    else if (ui.help || ui.deckOpen || ui.picker) {
      ui.help = false; ui.deckOpen = false;
      if (ui.pickerReturn === 'shop') { ui.picker = null; ui.pickerReturn = null; }
      draw();
    }
    return;
  }
  if (ui.help || ui.deckOpen || ui.picker) return;
  const key = event.key.toLowerCase();
  if (key === 'h') { ui.help = true; draw(); return; }
  if (key === 'm') { actions.mute(); return; }
  if (key === 'd' && run.screen !== 'title') { ui.deckOpen = true; draw(); return; }
  if (run.screen === 'title' && (key === 'enter' || key === ' ')) { event.preventDefault(); actions.start(); return; }
  if (run.screen !== 'combat') return;
  if (key === ' ' || key === 'e') { event.preventDefault(); doEndTurn(); return; }
  const num = Number(key);
  if (num >= 1 && num <= 9) {
    const card = run.combat.hand[num - 1];
    if (card) tryPlayCard(card.uid);
  }
});

// ---------- ambient embers drifting up the vault ----------
const canvas = document.getElementById('embers');
const ctx = canvas.getContext('2d');
let embers = [];
function sizeCanvas() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  embers = Array.from({ length: 70 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 0.8 + Math.random() * 2.2,
    speed: 0.25 + Math.random() * 0.8,
    sway: Math.random() * Math.PI * 2,
  }));
}
sizeCanvas();
addEventListener('resize', sizeCanvas);
(function driftEmbers() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const ember of embers) {
    ember.y -= ember.speed;
    ember.sway += 0.01;
    ember.x += Math.sin(ember.sway) * 0.35;
    if (ember.y < -6) { ember.y = canvas.height + 6; ember.x = Math.random() * canvas.width; }
    const glow = ctx.createRadialGradient(ember.x, ember.y, 0, ember.x, ember.y, ember.r * 4);
    glow.addColorStop(0, 'rgba(255,170,80,0.85)');
    glow.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ember.x, ember.y, ember.r * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  requestAnimationFrame(driftEmbers);
})();

// ---------- screenshot staging (?shot=cover|map|reward|boss) ----------
// Deterministic mid-run states so the 4 dossier screenshots show the game
// at its most complete: hand + energy + intents + map, the branching map,
// a card draft, and the boss.
function stageShot(name) {
  run = newRun(20261212);
  if (name === 'map') {
    run.screen = 'map';
    run.floor = 4;
    run.hp = 58; run.gold = 164;
    addCard(run, 'wildfire'); addCard(run, 'aegis'); addCard(run, 'crack', true);
    gainRelic(run, 'coal'); gainRelic(run, 'boots');
    // Mark a walked path up to floor 4.
    let node = run.map[0][0];
    node.visited = true;
    while (node.floor < 4) {
      node = nodeById(run, node.next[0]);
      node.visited = true;
    }
    run.nodeId = node.id;
    run.floor = node.floor;
    return;
  }
  // Shared mid-run build for the combat shots.
  run.hp = name === 'boss' ? 47 : 61;
  run.maxHp = 86;
  run.gold = 212;
  addCard(run, 'wildfire'); addCard(run, 'execute', true); addCard(run, 'aegis');
  addCard(run, 'sift'); addCard(run, 'rally'); addCard(run, 'barrage');
  gainRelic(run, 'coal'); gainRelic(run, 'bell'); gainRelic(run, 'lens');
  run.potions = ['fire', 'energy'];
  const floorNode = run.map[name === 'boss' ? 14 : 6][0];
  floorNode.type = name === 'boss' ? 'boss' : 'elite';
  enterNode(run, floorNode);
  if (name === 'reward') {
    run.combat = null;
    run.screen = 'reward';
    run.reward = {
      gold: 87, kind: 'elite', relicId: 'crown', potionId: 'strength',
      choices: [
        { uid: 9001, id: 'phoenix', up: false },
        { uid: 9002, id: 'barrage', up: true },
        { uid: 9003, id: 'mirror', up: false },
      ],
    };
    return;
  }
  // Hand-pick a readable hand and telegraphed intents for the camera.
  const c = run.combat;
  const want = name === 'boss'
    ? ['execute', 'guard', 'wildfire', 'kindle', 'sift']
    : ['crack', 'guard', 'twin', 'kindle', 'sweep'];
  if (name !== 'boss') {
    // Elite shot becomes a two-enemy fight so intents read clearly.
    c.kind = 'elite';
  }
  c.hand = want.map((id, i) => ({ uid: 9100 + i, id, up: id === 'execute' || id === 'crack' }));
  c.energy = 3;
  c.block = 8;
  c.strength = 2;
  c.turn = name === 'boss' ? 4 : 2;
  run.log = name === 'boss'
    ? ['The Cinder Warden fills the doorway.', 'You play Rally. (+2 💪)', '— Turn 4 —']
    : ['A Furnace Brute blocks the landing!', 'You play Guard Sigil. (+8 🛡️)', '— Turn 2 —'];
  if (name !== 'boss' && c.enemies.length === 1) {
    const brute = c.enemies[0];
    brute.hp = 84; brute.maxHp = 101; brute.vulnerable = 2;
    c.enemies.push({
      uid: 9200, id: 'imp', name: 'Cinder Imp', icon: '👺', hp: 19, maxHp: 27,
      block: 0, strength: 0, vulnerable: 0, weak: 1, burn: 3,
      moveIndex: 1, intent: { kind: 'attack', dmg: 5, hits: 2 }, flash: 0,
    });
    brute.intent = { kind: 'attack', dmg: 16 };
  }
  if (name === 'boss') {
    const boss = c.enemies[0];
    boss.hp = 132; boss.maxHp = 198; boss.strength = 3; boss.burn = 4;
    boss.intent = { kind: 'attack', dmg: 10, hits: 2 };
  }
}

const shot = params.get('shot');
if (shot) stageShot(shot);
draw();
