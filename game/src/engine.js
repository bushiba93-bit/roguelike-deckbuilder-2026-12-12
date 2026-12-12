// engine.js — the whole game state and rules for Cindervault.
// DOM-free on purpose: render.js draws state, main.js feeds it input,
// and the same module can be unit-tested under Node.
import { CARDS, ENEMIES, RELICS, POTIONS, EVENTS, STARTER_DECK, REWARD_POOL, cardDef, rarityWeight } from './data.js';

// --- seeded RNG (mulberry32) so ?seed=N replays a run exactly ---
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let uidCounter = 1;
const uid = () => uidCounter++;

export function newRun(seed) {
  const rng = makeRng(seed);
  const run = {
    seed, rng,
    screen: 'title',           // title|map|combat|reward|shop|rest|event|treasure|victory|defeat
    hp: 72, maxHp: 72, gold: 99,
    deck: STARTER_DECK.map((id) => ({ uid: uid(), id, up: false })),
    relics: [], potions: ['fire'],
    floor: -1, nodeId: null,
    map: generateMap(rng),
    combat: null, reward: null, shop: null, event: null, pending: null,
    stats: { kills: 0, fights: 0, cardsPlayed: 0, goldEarned: 0, startedAt: Date.now() },
    log: [],
    reviveUsed: false,
    message: '',
  };
  return run;
}

// --- map: 15 floors of branching rooms, boss on top ---
export function generateMap(rng) {
  const floors = [];
  const FLOORS = 15;
  for (let f = 0; f < FLOORS; f++) {
    const width = f === FLOORS - 1 ? 1 : 2 + Math.floor(rng() * 3); // 2..4 rooms
    const row = [];
    for (let i = 0; i < width; i++) {
      row.push({ id: `${f}-${i}`, floor: f, col: i, type: 'battle', next: [], visited: false });
    }
    floors.push(row);
  }
  // Connect each room to 1-2 rooms on the floor above (nearest columns),
  // then repair so every room above has at least one way in.
  for (let f = 0; f < FLOORS - 1; f++) {
    const cur = floors[f], above = floors[f + 1];
    for (const node of cur) {
      const sorted = [...above].sort((a, b) =>
        Math.abs(a.col / Math.max(1, above.length - 1) - node.col / Math.max(1, cur.length - 1)) -
        Math.abs(b.col / Math.max(1, above.length - 1) - node.col / Math.max(1, cur.length - 1)));
      node.next.push(sorted[0].id);
      if (sorted[1] && rng() < 0.55) node.next.push(sorted[1].id);
      node.next = [...new Set(node.next)];
    }
    for (const target of above) {
      if (!cur.some((n) => n.next.includes(target.id))) {
        const nearest = cur[Math.min(cur.length - 1, Math.round(target.col * (cur.length - 1) / Math.max(1, above.length - 1)))];
        nearest.next.push(target.id);
      }
    }
  }
  // Room types, with the classic guarantees: gentle start, treasure mid-way,
  // a rest right before the boss, no elites/shop on floor 0.
  for (let f = 0; f < FLOORS; f++) {
    for (const node of floors[f]) {
      if (f === FLOORS - 1) node.type = 'boss';
      else if (f === FLOORS - 2) node.type = 'rest';
      else if (f === 7) node.type = 'treasure';
      else if (f === 0) node.type = 'battle';
      else {
        const r = rng();
        node.type = r < 0.46 ? 'battle' : r < 0.58 ? 'event' : r < 0.70 ? 'elite'
          : r < 0.82 ? 'rest' : r < 0.93 ? 'shop' : 'treasure';
        if (f < 3 && node.type === 'elite') node.type = 'battle';
      }
    }
  }
  return floors;
}

export function nodeById(run, id) {
  for (const row of run.map) for (const n of row) if (n.id === id) return n;
  return null;
}

export function reachableNodes(run) {
  if (run.floor < 0) return run.map[0];
  const here = nodeById(run, run.nodeId);
  return here ? here.next.map((id) => nodeById(run, id)).filter(Boolean) : [];
}

export function hasRelic(run, id) { return run.relics.includes(id); }
function relicSum(run, key) {
  return run.relics.reduce((sum, id) => sum + (RELICS[id][key] || 0), 0);
}

export function gainRelic(run, id) {
  if (!id || hasRelic(run, id)) return null;
  run.relics.push(id);
  if (RELICS[id].maxHp) { run.maxHp += RELICS[id].maxHp; run.hp += RELICS[id].maxHp; }
  return RELICS[id];
}

export function randomRelic(run) {
  const pool = Object.keys(RELICS).filter((id) => !hasRelic(run, id));
  if (!pool.length) return null;
  return pool[Math.floor(run.rng() * pool.length)];
}

export function randomCardId(run, forceRarity) {
  let pool = REWARD_POOL.filter((id) => !forceRarity || CARDS[id].rarity === forceRarity);
  if (!pool.length) pool = REWARD_POOL;
  const weights = pool.map((id) => rarityWeight(CARDS[id].rarity, Math.max(0, run.floor)));
  let roll = run.rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

export function addCard(run, id, up = false) {
  const card = { uid: uid(), id, up };
  run.deck.push(card);
  return card;
}

// --- entering a room ---
export function enterNode(run, node) {
  node.visited = true;
  run.floor = node.floor;
  run.nodeId = node.id;
  run.message = '';
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    startCombat(run, node.type);
  } else if (node.type === 'shop') {
    run.shop = makeShop(run);
    run.screen = 'shop';
  } else if (node.type === 'rest') {
    run.screen = 'rest';
  } else if (node.type === 'treasure') {
    const relicId = randomRelic(run);
    const gold = 40 + Math.floor(run.rng() * 40);
    run.gold += gold; run.stats.goldEarned += gold;
    run.pending = { kind: 'treasure', relicId, gold };
    if (relicId) gainRelic(run, relicId);
    run.screen = 'treasure';
  } else {
    run.event = EVENTS[Math.floor(run.rng() * EVENTS.length)];
    run.pending = null;
    run.screen = 'event';
  }
}

function pickEnemies(run, kind) {
  const floor = run.floor;
  if (kind === 'boss') return ['warden'];
  if (kind === 'elite') return [run.rng() < 0.5 ? 'brute' : 'sentinel'];
  const early = ['imp', 'hound', 'spider'];
  const mid = ['imp', 'hound', 'cultist', 'wraith', 'spider', 'mimic'];
  const late = ['cultist', 'golem', 'wraith', 'knight', 'mimic', 'hound'];
  const pool = floor < 3 ? early : floor < 8 ? mid : late;
  const count = floor < 2 ? 1 : run.rng() < 0.45 ? 1 : run.rng() < 0.8 ? 2 : 3;
  const picks = [];
  for (let i = 0; i < count; i++) picks.push(pool[Math.floor(run.rng() * pool.length)]);
  return picks;
}

export function startCombat(run, kind) {
  const scale = 1 + Math.max(0, run.floor) * 0.032;
  const enemies = pickEnemies(run, kind).map((id) => {
    const def = ENEMIES[id];
    const hp = Math.round((def.hp[0] + run.rng() * (def.hp[1] - def.hp[0])) * scale);
    return {
      uid: uid(), id, name: def.name, icon: def.icon, hp, maxHp: hp, block: 0,
      strength: 0, vulnerable: 0, weak: 0, burn: 0,
      moveIndex: Math.floor(run.rng() * def.moves.length), intent: null,
      elite: !!def.elite, boss: !!def.boss, flash: 0,
    };
  });
  const drawPile = shuffle(run, run.deck.map((c) => ({ ...c })));
  run.combat = {
    kind, enemies, turn: 0,
    energy: 0, maxEnergy: 3 + relicSum(run, 'energy'),
    block: relicSum(run, 'startBlock'),
    strength: relicSum(run, 'startStrength'), dexterity: 0,
    thorns: relicSum(run, 'startThorns'), blockPerAttack: 0, drawPerTurn: 0,
    drawPile, hand: [], discardPile: [], exhaustPile: [],
    selected: null, busy: false, firstAttackDone: false,
    fx: [], // floating combat text the renderer animates
  };
  run.stats.fights++;
  for (const e of enemies) rollIntent(run, e);
  run.screen = 'combat';
  startTurn(run, true);
}

function shuffle(run, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(run.rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function rollIntent(run, enemy) {
  const moves = ENEMIES[enemy.id].moves;
  enemy.intent = moves[enemy.moveIndex % moves.length];
  enemy.moveIndex++;
}

export function intentText(enemy) {
  const m = enemy.intent;
  if (!m) return '';
  if (m.kind === 'attack') {
    const per = Math.max(0, Math.floor((m.dmg + enemy.strength) * (enemy.weak > 0 ? 0.75 : 1)));
    return m.hits > 1 ? `⚔️ ${per}×${m.hits}` : `⚔️ ${per}`;
  }
  if (m.kind === 'block') return `🛡️ ${m.amount}`;
  if (m.kind === 'buff') return `💪 +${m.strength} Str`;
  if (m.kind === 'debuff') return m.weak ? `🌫️ Weak ${m.weak}` : `🎯 Vuln ${m.vulnerable}`;
  return '❓';
}

export function intentDetail(enemy) {
  const m = enemy.intent;
  if (!m) return '';
  if (m.kind === 'attack') return `Intends to attack for ${intentText(enemy).replace('⚔️ ', '')}${m.burn ? ` and apply ${m.burn} Burn` : ''}`;
  if (m.kind === 'block') return `Intends to gain ${m.amount} Block`;
  if (m.kind === 'buff') return `Intends to gain ${m.strength} Strength`;
  if (m.kind === 'debuff') return m.weak ? `Intends to apply ${m.weak} Weak to you` : `Intends to apply ${m.vulnerable} Vulnerable to you`;
  return '';
}

function startTurn(run, first = false) {
  const c = run.combat;
  c.turn++;
  c.energy = c.maxEnergy;
  if (!first) c.block = 0;
  let draw = 5 + c.drawPerTurn + (first ? relicSum(run, 'firstDraw') : 0);
  drawCards(run, draw);
  pushLog(run, `— Turn ${c.turn} —`);
}

export function drawCards(run, n) {
  const c = run.combat;
  for (let i = 0; i < n; i++) {
    if (c.hand.length >= 10) return;
    if (!c.drawPile.length) {
      if (!c.discardPile.length) return;
      c.drawPile = shuffle(run, c.discardPile);
      c.discardPile = [];
      pushFx(run, 'player', 'Shuffled!', '#cdb8ff');
    }
    c.hand.push(c.drawPile.pop());
  }
}

function pushLog(run, text) {
  run.log.push(text);
  if (run.log.length > 60) run.log.shift();
}

function pushFx(run, target, text, color = '#ffd166', big = false) {
  if (!run.combat) return;
  run.combat.fx.push({ id: uid(), target, text, color, big, at: Date.now() });
  if (run.combat.fx.length > 24) run.combat.fx.shift();
}

export function livingEnemies(run) {
  return run.combat ? run.combat.enemies.filter((e) => e.hp > 0) : [];
}

// Damage to an enemy, honouring Vulnerable and Block. Returns HP lost.
function damageEnemy(run, enemy, raw) {
  let amount = raw;
  if (enemy.vulnerable > 0) amount = Math.floor(amount * 1.5);
  const blocked = Math.min(enemy.block, amount);
  enemy.block -= blocked;
  const lost = amount - blocked;
  enemy.hp -= lost;
  enemy.flash = Date.now();
  pushFx(run, enemy.uid, lost > 0 ? `-${lost}` : 'Blocked', lost > 0 ? '#ff6b6b' : '#9fd8ff', lost >= 15);
  if (enemy.hp <= 0 && !enemy.counted) {
    enemy.counted = true;
    run.stats.kills++;
    pushLog(run, `${enemy.name} crumbles to ash.`);
    pushFx(run, enemy.uid, '💀', '#ffffff', true);
  }
  return lost;
}

// Damage to the player, honouring Block and the Ashen Crown.
function damagePlayer(run, raw, source) {
  const c = run.combat;
  // Vulnerable on the player means 50% more attack damage gets through.
  const vulnMult = c && (c.vulnerable || 0) > 0 ? 1.5 : 1;
  let amount = Math.floor(raw * vulnMult * (1 + relicSum(run, 'damageTaken')));
  const blocked = Math.min(c.block, amount);
  c.block -= blocked;
  const lost = amount - blocked;
  run.hp -= lost;
  pushFx(run, 'player', lost > 0 ? `-${lost}` : 'Blocked', lost > 0 ? '#ff4757' : '#9fd8ff', lost >= 15);
  if (lost > 0) pushLog(run, `${source} hits you for ${lost}.`);
  if (c.thorns > 0 && source && run.combat) {
    const attacker = livingEnemies(run).find((e) => e.name === source);
    if (attacker) damageEnemy(run, attacker, c.thorns);
  }
  checkDeath(run);
  return lost;
}

function checkDeath(run) {
  if (run.hp > 0) return false;
  if (hasRelic(run, 'feather') && !run.reviveUsed) {
    run.reviveUsed = true;
    run.hp = Math.ceil(run.maxHp * 0.3);
    pushFx(run, 'player', '🪶 Revived!', '#ffe29a', true);
    pushLog(run, 'The Phoenix Feather burns — you rise again!');
    return false;
  }
  run.hp = 0;
  run.screen = 'defeat';
  return true;
}

export function canPlay(run, cardInstance) {
  const c = run.combat;
  if (!c || c.busy) return false;
  const def = cardDef(cardInstance);
  return !def.unplayable && def.cost <= c.energy;
}

// Play a card from hand. targetUid required for single-enemy cards when
// more than one enemy lives; returns an error string or null on success.
export function playCard(run, cardUid, targetUid) {
  const c = run.combat;
  const index = c.hand.findIndex((card) => card.uid === cardUid);
  if (index < 0) return 'not in hand';
  const instance = c.hand[index];
  const def = cardDef(instance);
  if (def.unplayable) return 'unplayable';
  if (def.cost > c.energy) return 'not enough energy';
  const living = livingEnemies(run);
  let targets = [];
  if (def.target === 'enemy') {
    const target = living.find((e) => e.uid === targetUid) || (living.length === 1 ? living[0] : null);
    if (!target) return 'choose a target';
    targets = [target];
  } else if (def.target === 'all') {
    targets = living;
  }

  c.energy -= def.cost;
  c.hand.splice(index, 1);
  run.stats.cardsPlayed++;
  pushLog(run, `You play ${def.name}.`);

  if (def.type === 'attack') {
    let bonus = c.strength;
    if (!c.firstAttackDone) { bonus += relicSum(run, 'firstAttackBonus'); c.firstAttackDone = true; }
    // Weak on the player softens every hit by 25%, like it does for enemies.
    const perHit = Math.max(0, Math.floor((def.dmg + bonus) * ((c.weak || 0) > 0 ? 0.75 : 1)));
    for (const target of targets) {
      for (let h = 0; h < (def.hits || 1); h++) {
        if (target.hp > 0) damageEnemy(run, target, perHit);
      }
      if (def.vulnerable) target.vulnerable += def.vulnerable;
      if (def.weak) target.weak += def.weak;
      if (def.burn) target.burn += def.burn;
    }
    if (c.blockPerAttack) { c.block += c.blockPerAttack; pushFx(run, 'player', `+${c.blockPerAttack} 🛡️`, '#9fd8ff'); }
  } else {
    if (def.target === 'enemy' || def.target === 'all') {
      for (const target of targets) {
        if (def.vulnerable) target.vulnerable += def.vulnerable;
        if (def.weak) target.weak += def.weak;
        if (def.burn) target.burn += def.burn;
      }
    }
  }
  if (def.block) {
    const gained = def.block + c.dexterity;
    c.block += gained;
    pushFx(run, 'player', `+${gained} 🛡️`, '#9fd8ff');
  }
  if (def.strength) { c.strength += def.strength; pushFx(run, 'player', `+${def.strength} 💪`, '#ffb86b'); }
  if (def.dexterity) { c.dexterity += def.dexterity; pushFx(run, 'player', `+${def.dexterity} 👣`, '#a7f3d0'); }
  if (def.thorns) c.thorns += def.thorns;
  if (def.blockPerAttack) c.blockPerAttack += def.blockPerAttack;
  if (def.drawPerTurn) c.drawPerTurn += def.drawPerTurn;
  if (def.energy) { c.energy += def.energy; pushFx(run, 'player', `+${def.energy} ⚡`, '#ffe29a'); }
  if (def.heal) heal(run, def.heal);
  if (def.gold) { run.gold += def.gold; run.stats.goldEarned += def.gold; pushFx(run, 'player', `+${def.gold} 🪙`, '#ffd166'); }
  if (def.selfDmg) { run.hp -= def.selfDmg; pushFx(run, 'player', `-${def.selfDmg}`, '#ff4757'); if (checkDeath(run)) return null; }
  if (def.draw) drawCards(run, def.draw);

  if (def.exhaust || def.type === 'power') c.exhaustPile.push(instance);
  else c.discardPile.push(instance);
  c.selected = null;
  afterAction(run);
  return null;
}

export function heal(run, amount) {
  const before = run.hp;
  run.hp = Math.min(run.maxHp, run.hp + amount);
  if (run.hp > before) pushFx(run, 'player', `+${run.hp - before} ❤️`, '#7bed9f');
  return run.hp - before;
}

function afterAction(run) {
  if (run.screen !== 'combat') return;
  if (!livingEnemies(run).length) winCombat(run);
}

export function endTurn(run) {
  const c = run.combat;
  if (!c || c.busy || run.screen !== 'combat') return;
  // Retain cards stay; the rest are discarded.
  c.hand = c.hand.filter((card) => {
    if (cardDef(card).retain) return true;
    c.discardPile.push(card);
    return false;
  });
  c.selected = null;
  // Enemies act in order. Burn ticks first, then the telegraphed move.
  for (const enemy of livingEnemies(run)) {
    if (run.screen !== 'combat') return;
    if (enemy.burn > 0) {
      pushLog(run, `${enemy.name} burns for ${enemy.burn}.`);
      enemy.hp -= enemy.burn;
      pushFx(run, enemy.uid, `🔥-${enemy.burn}`, '#ffa502');
      enemy.burn = Math.max(0, enemy.burn - 1);
      if (enemy.hp <= 0) { if (!enemy.counted) { enemy.counted = true; run.stats.kills++; } continue; }
    }
    const m = enemy.intent;
    enemy.block = 0;
    if (m.kind === 'attack') {
      const per = Math.max(0, Math.floor((m.dmg + enemy.strength) * (enemy.weak > 0 ? 0.75 : 1)));
      for (let h = 0; h < (m.hits || 1); h++) {
        damagePlayer(run, per, enemy.name);
        if (run.screen !== 'combat') return;
        if (enemy.hp <= 0) break; // thorns may have killed it mid-swing
      }
      if (m.burn && run.hp > 0) {
        run.hp -= m.burn;
        pushFx(run, 'player', `🔥-${m.burn}`, '#ffa502');
        if (checkDeath(run)) return;
      }
    } else if (m.kind === 'block') {
      enemy.block += m.amount;
      pushFx(run, enemy.uid, `+${m.amount} 🛡️`, '#9fd8ff');
    } else if (m.kind === 'buff') {
      enemy.strength += m.strength;
      pushFx(run, enemy.uid, `+${m.strength} 💪`, '#ffb86b');
      pushLog(run, `${enemy.name} grows stronger.`);
    } else if (m.kind === 'debuff') {
      if (m.weak) { c.weak = (c.weak || 0) + m.weak; pushFx(run, 'player', `Weak ${m.weak}`, '#cdb8ff'); }
      if (m.vulnerable) { c.vulnerable = (c.vulnerable || 0) + m.vulnerable; pushFx(run, 'player', `Vuln ${m.vulnerable}`, '#cdb8ff'); }
    }
    if (enemy.vulnerable > 0) enemy.vulnerable--;
    if (enemy.weak > 0) enemy.weak--;
    rollIntent(run, enemy);
  }
  if ((c.weak || 0) > 0) c.weak--;
  if ((c.vulnerable || 0) > 0) c.vulnerable--;
  if (!livingEnemies(run).length) { winCombat(run); return; }
  startTurn(run);
}

function winCombat(run) {
  const c = run.combat;
  const kind = c.kind;
  let gold = kind === 'boss' ? 120 : kind === 'elite' ? 55 + Math.floor(run.rng() * 30)
    : 16 + Math.floor(run.rng() * 18) + run.floor * 2;
  gold = Math.round(gold * (1 + relicSum(run, 'goldBonus'))) + relicSum(run, 'goldPerFight');
  run.gold += gold;
  run.stats.goldEarned += gold;
  const choices = [];
  const seen = new Set();
  while (choices.length < 3) {
    const id = randomCardId(run, kind === 'boss' ? 'rare' : null);
    if (!seen.has(id)) { seen.add(id); choices.push({ uid: uid(), id, up: run.rng() < 0.18 }); }
  }
  const relicId = (kind === 'elite' || kind === 'boss') ? randomRelic(run) : null;
  const potionId = run.rng() < 0.35 && run.potions.length < 3
    ? Object.keys(POTIONS)[Math.floor(run.rng() * Object.keys(POTIONS).length)] : null;
  run.reward = { gold, choices, relicId, potionId, kind, taken: false };
  run.combat = null;
  run.screen = kind === 'boss' ? 'victory' : 'reward';
  pushLog(run, `Victory! +${gold} Gold.`);
}

export function takeRewardCard(run, cardUid) {
  const choice = run.reward.choices.find((c) => c.uid === cardUid);
  if (choice) addCard(run, choice.id, choice.up);
  finishReward(run);
}

export function skipReward(run) { finishReward(run); }

function finishReward(run) {
  if (run.reward.relicId) gainRelic(run, run.reward.relicId);
  if (run.reward.potionId && run.potions.length < 3) run.potions.push(run.reward.potionId);
  run.reward = null;
  run.screen = 'map';
}

// --- potions ---
export function usePotion(run, index, targetUid) {
  const c = run.combat;
  const id = run.potions[index];
  if (!c || !id) return 'no potion';
  const def = POTIONS[id];
  const boost = 1 + relicSum(run, 'potionBoost');
  if (def.target === 'enemy') {
    const living = livingEnemies(run);
    const target = living.find((e) => e.uid === targetUid) || (living.length === 1 ? living[0] : null);
    if (!target) return 'choose a target';
    damageEnemy(run, target, Math.round(def.dmg * boost));
  }
  if (def.block) c.block += Math.round(def.block * boost);
  if (def.energy) c.energy += def.energy;
  if (def.strength) c.strength += Math.round(def.strength * boost);
  if (def.heal) heal(run, Math.round(def.heal * boost));
  if (def.draw) drawCards(run, def.draw);
  run.potions.splice(index, 1);
  pushLog(run, `You use ${def.name}.`);
  afterAction(run);
  return null;
}

// --- shop / rest / events ---
export function makeShop(run) {
  const cards = [];
  const seen = new Set();
  while (cards.length < 5) {
    const id = randomCardId(run);
    if (seen.has(id)) continue;
    seen.add(id);
    const rarity = CARDS[id].rarity;
    const base = rarity === 'rare' ? 150 : rarity === 'uncommon' ? 85 : 50;
    cards.push({ uid: uid(), id, up: false, price: Math.round(base * (0.85 + run.rng() * 0.4)), sold: false });
  }
  const relicId = randomRelic(run);
  const potionId = Object.keys(POTIONS)[Math.floor(run.rng() * Object.keys(POTIONS).length)];
  return {
    cards,
    relic: relicId ? { id: relicId, price: 160 + Math.floor(run.rng() * 60), sold: false } : null,
    potion: { id: potionId, price: 45, sold: false },
    removePrice: 75, removed: false,
  };
}

export function buyShopCard(run, cardUid) {
  const item = run.shop.cards.find((c) => c.uid === cardUid);
  if (!item || item.sold || run.gold < item.price) return false;
  run.gold -= item.price;
  item.sold = true;
  addCard(run, item.id, item.up);
  return true;
}

export function buyShopRelic(run) {
  const item = run.shop.relic;
  if (!item || item.sold || run.gold < item.price) return false;
  run.gold -= item.price;
  item.sold = true;
  gainRelic(run, item.id);
  return true;
}

export function buyShopPotion(run) {
  const item = run.shop.potion;
  if (!item || item.sold || run.gold < item.price || run.potions.length >= 3) return false;
  run.gold -= item.price;
  item.sold = true;
  run.potions.push(item.id);
  return true;
}

export function restHeal(run) {
  heal(run, Math.floor(run.maxHp * 0.3));
  if (hasRelic(run, 'anvil')) {
    const pool = run.deck.filter((c) => !c.up && CARDS[c.id].rarity !== 'curse');
    if (pool.length) pool[Math.floor(run.rng() * pool.length)].up = true;
  }
  run.screen = 'map';
}

export function upgradeCard(run, cardUid) {
  const card = run.deck.find((c) => c.uid === cardUid);
  if (card && !card.up) card.up = true;
}

export function removeCard(run, cardUid) {
  const index = run.deck.findIndex((c) => c.uid === cardUid);
  if (index >= 0) run.deck.splice(index, 1);
}

// Event choices may need a follow-up picker (upgrade/remove); the renderer
// asks via run.pending and calls back into upgradeCard/removeCard.
export function chooseEvent(run, index) {
  const event = run.event;
  const choice = event.choices[index];
  if (!choice) return;
  if (choice.need && choice.need.gold && run.gold < choice.need.gold) return;
  const fx = choice.effect || {};
  let result = choice.result || '';
  if (fx.gamble) {
    if (run.rng() < 0.5) { run.gold += fx.gamble; result = `Heads! The gambler pays out ${fx.gamble} Gold, cursing softly.`; }
    else { run.gold -= fx.gamble; result = `Tails. The vault keeps your ${fx.gamble} Gold.`; }
  }
  if (fx.gold) run.gold = Math.max(0, run.gold + fx.gold);
  if (fx.heal) heal(run, fx.heal);
  if (fx.maxHp) { run.maxHp += fx.maxHp; run.hp = Math.min(run.hp, run.maxHp); }
  if (fx.curse) addCard(run, 'curse');
  if (fx.card) addCard(run, randomCardId(run, fx.card));
  if (fx.relic === true) { const id = randomRelic(run); if (id) gainRelic(run, id); }
  if (typeof fx.relic === 'string') gainRelic(run, fx.relic);
  run.pending = { kind: 'event-result', result, upgrade: !!fx.upgrade, remove: !!fx.remove };
  if (checkDeath(run)) return;
}

export function score(run) {
  const minutes = Math.max(1, Math.round((Date.now() - run.stats.startedAt) / 60000));
  return Math.max(0, (run.floor + 1) * 120 + run.stats.kills * 35 + run.gold
    + run.deck.length * 8 + run.relics.length * 90 + (run.screen === 'victory' ? 1000 : 0) - minutes * 2);
}
