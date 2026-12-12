// render.js — draws every screen of Cindervault from engine state.
// One render(run, ui) entry point; ui holds transient view state
// (open modal, picker mode, hovered card) that is not part of the run.
import { CARDS, RELICS, POTIONS, NODE_META, cardDef } from './data.js';
import { reachableNodes, intentText, intentDetail, canPlay, livingEnemies, score } from './engine.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function cardHtml(instance, opts = {}) {
  const def = cardDef(instance);
  const classes = ['card', `rarity-${def.rarity}`, `type-${def.type}`];
  if (opts.playable) classes.push('playable');
  if (opts.unplayable) classes.push('unplayable');
  if (opts.selected) classes.push('selected');
  if (opts.small) classes.push('small');
  const cost = def.cost > 9 ? '✕' : def.cost;
  return `<button type="button" class="${classes.join(' ')}" data-action="${opts.action || 'card'}"
      data-uid="${instance.uid}" ${opts.disabled ? 'disabled' : ''}
      aria-label="${esc(def.name)}, cost ${cost}. ${esc(def.text)}">
    <span class="card-cost">${cost}</span>
    <span class="card-name">${esc(def.name)}</span>
    <span class="card-art" aria-hidden="true">${def.icon}</span>
    <span class="card-type">${def.type}${def.exhaust ? ' · exhaust' : ''}${def.retain ? ' · retain' : ''}</span>
    <span class="card-text">${esc(def.text)}</span>
    ${opts.price != null ? `<span class="card-price">🪙 ${opts.price}</span>` : ''}
    ${opts.key != null ? `<span class="card-key">${opts.key}</span>` : ''}
  </button>`;
}

function hpBar(hp, maxHp, cls = '') {
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  return `<div class="hpbar ${cls}"><div class="hpfill" style="width:${pct}%"></div>
    <span class="hptext">❤️ ${Math.max(0, hp)}/${maxHp}</span></div>`;
}

export function topBar(run, ui) {
  const relics = run.relics.map((id) =>
    `<span class="relic" title="${esc(RELICS[id].name)} — ${esc(RELICS[id].text)}">${RELICS[id].icon}</span>`).join('');
  const potions = [0, 1, 2].map((i) => {
    const id = run.potions[i];
    if (!id) return '<span class="potion empty" title="Empty potion slot">·</span>';
    const def = POTIONS[id];
    const usable = run.screen === 'combat';
    return `<button type="button" class="potion ${ui.potionIndex === i ? 'selected' : ''}"
      data-action="potion" data-index="${i}" ${usable ? '' : 'disabled'}
      title="${esc(def.name)} — ${esc(def.text)}${usable ? ' (click to use)' : ''}">${def.icon}</button>`;
  }).join('');
  return `<header class="topbar">
    <div class="brand">🔥 CINDERVAULT</div>
    <div class="topstat" title="Health">${hpBar(run.hp, run.maxHp, 'player-hp')}</div>
    <div class="topstat gold" title="Gold">🪙 ${run.gold}</div>
    <div class="topstat" title="Floor">🏯 Floor ${Math.max(0, run.floor + 1)}/15</div>
    <button type="button" class="topbtn" data-action="deck" title="View your deck (D)">🂠 Deck ${run.deck.length}</button>
    <div class="relics" aria-label="Relics">${relics || '<span class="dim">no relics yet</span>'}</div>
    <div class="potions" aria-label="Potions">${potions}</div>
    <button type="button" class="topbtn" data-action="mute" title="Toggle sound (M)">${ui.muted ? '🔇' : '🔊'}</button>
    <button type="button" class="topbtn" data-action="help" title="How to play (H)">?</button>
  </header>`;
}

// Compact vertical map rail shown during combat, so the road ahead
// (and the boss at the top) is always visible while you fight.
function mapRail(run) {
  const rows = [...run.map].reverse().map((row) => {
    const dots = row.map((node) => {
      const here = node.id === run.nodeId;
      const cls = here ? 'here' : node.visited ? 'visited' : '';
      return `<span class="rail-dot ${cls}" title="Floor ${node.floor + 1}: ${NODE_META[node.type].label}">${here ? '●' : NODE_META[node.type].icon}</span>`;
    }).join('');
    return `<div class="rail-row"><span class="rail-floor">${row[0].floor + 1}</span>${dots}</div>`;
  }).join('');
  return `<aside class="map-rail" aria-label="Map of the vault">
    <div class="rail-title">🗺️ The Ascent</div>${rows}
    <div class="rail-legend">🐲 boss · 💀 elite · 🏕️ rest</div>
  </aside>`;
}

function statusChips(entity, isPlayer) {
  const chips = [];
  if (entity.block > 0) chips.push(`<span class="chip block">🛡️ ${entity.block}</span>`);
  if (entity.strength) chips.push(`<span class="chip str">💪 ${entity.strength}</span>`);
  if (entity.dexterity) chips.push(`<span class="chip dex">👣 ${entity.dexterity}</span>`);
  if (entity.vulnerable > 0) chips.push(`<span class="chip vuln" title="Takes 50% more attack damage">🎯 Vuln ${entity.vulnerable}</span>`);
  if (entity.weak > 0) chips.push(`<span class="chip weak" title="Attacks deal 25% less">🌫️ Weak ${entity.weak}</span>`);
  if (entity.burn > 0) chips.push(`<span class="chip burn" title="Takes this much damage each turn">🔥 Burn ${entity.burn}</span>`);
  if (isPlayer && entity.thorns) chips.push(`<span class="chip thorn">🌵 ${entity.thorns}</span>`);
  if (isPlayer && entity.blockPerAttack) chips.push(`<span class="chip power">♾️ +${entity.blockPerAttack}🛡️/atk</span>`);
  if (isPlayer && entity.drawPerTurn) chips.push(`<span class="chip power">🔮 +${entity.drawPerTurn} draw</span>`);
  return chips.length ? `<div class="chips">${chips.join('')}</div>` : '';
}

function enemyHtml(run, enemy, ui) {
  const dead = enemy.hp <= 0;
  const targetable = !dead && (ui.targeting != null);
  const flash = Date.now() - (enemy.flash || 0) < 350 ? 'flash' : '';
  return `<button type="button" class="enemy ${dead ? 'dead' : ''} ${targetable ? 'targetable' : ''} ${flash} ${enemy.boss ? 'boss' : ''} ${enemy.elite ? 'elite' : ''}"
      data-action="enemy" data-uid="${enemy.uid}" ${dead ? 'disabled' : ''}
      aria-label="${esc(enemy.name)}, ${Math.max(0, enemy.hp)} of ${enemy.maxHp} health. ${esc(intentDetail(enemy))}">
    ${dead ? '' : `<span class="intent" title="${esc(intentDetail(enemy))}">${intentText(enemy)}</span>`}
    <span class="enemy-art" aria-hidden="true">${dead ? '💀' : enemy.icon}</span>
    <span class="enemy-name">${esc(enemy.name)}${enemy.elite ? ' 💀' : ''}</span>
    ${hpBar(enemy.hp, enemy.maxHp, 'enemy-hp')}
    ${statusChips(enemy, false)}
  </button>`;
}

function combatScreen(run, ui) {
  const c = run.combat;
  const hand = c.hand.map((card, i) => cardHtml(card, {
    playable: canPlay(run, card),
    unplayable: !canPlay(run, card),
    selected: ui.selectedUid === card.uid,
    key: i + 1,
  })).join('');
  const energyPips = Array.from({ length: Math.max(c.maxEnergy, c.energy) }, (_, i) =>
    `<span class="pip ${i < c.energy ? 'full' : ''}"></span>`).join('');
  const log = run.log.slice(-5).map((line) => `<div>${esc(line)}</div>`).join('');
  const hint = ui.targeting != null
    ? '<div class="hint pulse">🎯 Choose a target — click an enemy (Esc to cancel)</div>'
    : ui.potionIndex != null
      ? '<div class="hint pulse">🧪 Choose a target for your potion (Esc to cancel)</div>'
      : '<div class="hint">Click a card to play it · keys 1–9 play · <b>Space</b> ends turn</div>';
  return `<main class="screen combat">
    ${mapRail(run)}
    <section class="arena">
      <div class="enemies">${c.enemies.map((e) => enemyHtml(run, e, ui)).join('')}</div>
      <div class="player-zone">
        <div class="player-card">
          <div class="player-art" aria-hidden="true">🧑‍🚀</div>
          <div class="player-name">The Ashwalker</div>
          ${hpBar(run.hp, run.maxHp, 'player-hp big')}
          ${statusChips(c, true)}
        </div>
        <div class="combat-log" aria-label="Combat log">${log}</div>
        <div class="turn-box">
          <div class="turn-label">Turn ${c.turn} · ${c.kind === 'boss' ? '🐲 BOSS' : c.kind === 'elite' ? '💀 ELITE' : '⚔️ Battle'}</div>
          <button type="button" class="end-turn" data-action="end-turn">End Turn ⏭️</button>
          <div class="pile-counts">
            <span title="Draw pile">🂠 Draw ${c.drawPile.length}</span>
            <span title="Discard pile">♻️ Discard ${c.discardPile.length}</span>
            <span title="Exhausted cards">🔥 Exhaust ${c.exhaustPile.length}</span>
          </div>
        </div>
      </div>
      ${hint}
      <div class="hand-row">
        <div class="energy" title="Energy: spend it to play cards, refills each turn">
          <div class="energy-num">⚡ ${c.energy}/${c.maxEnergy}</div>
          <div class="pips">${energyPips}</div>
          <div class="energy-label">ENERGY</div>
        </div>
        <div class="hand">${hand || '<div class="empty-hand">No cards in hand — end your turn.</div>'}</div>
      </div>
    </section>
  </main>`;
}

function mapScreen(run) {
  const reachable = new Set(reachableNodes(run).map((n) => n.id));
  const W = 880, H = 612, floors = run.map.length;
  const pos = (node) => {
    const row = run.map[node.floor];
    // Centre each floor's rooms so narrow floors stay in the middle
    // instead of stretching to the edges.
    const x = W / 2 + (node.col - (row.length - 1) / 2) * 196;
    const y = H - 30 - (node.floor / (floors - 1)) * (H - 62);
    return { x, y };
  };
  let edges = '';
  for (const row of run.map) for (const node of row) {
    for (const nextId of node.next) {
      const target = run.map.flat().find((n) => n.id === nextId);
      const a = pos(node), b = pos(target);
      const active = node.id === run.nodeId && reachable.has(nextId);
      edges += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="edge ${active ? 'active' : ''} ${node.visited && target.visited ? 'walked' : ''}"/>`;
    }
  }
  let nodes = '';
  for (const row of run.map) for (const node of row) {
    const { x, y } = pos(node);
    const meta = NODE_META[node.type];
    const isReachable = reachable.has(node.id);
    const cls = ['map-node', node.type, isReachable ? 'reachable' : '', node.visited ? 'visited' : '', node.id === run.nodeId ? 'here' : ''].join(' ');
    nodes += `<g class="${cls}" data-action="${isReachable ? 'node' : ''}" data-id="${node.id}" transform="translate(${x},${y})"
        role="${isReachable ? 'button' : 'img'}" aria-label="Floor ${node.floor + 1}: ${meta.label}${isReachable ? ' — click to enter' : ''}">
      <circle r="${node.type === 'boss' ? 27 : 18}"></circle>
      <text class="node-icon" y="6">${meta.icon}</text>
      <text class="node-label" x="${node.type === 'boss' ? 0 : 24}" y="${node.type === 'boss' ? 44 : 4}" ${node.type === 'boss' ? '' : 'text-anchor="start"'}>${meta.label}</text>
    </g>`;
  }
  return `<main class="screen map-screen">
    <h2>🗺️ Choose your path up the Cindervault</h2>
    <p class="sub">Glowing rooms are reachable. 💀 Elites and the 🐲 Boss guard relics — 🏕️ rests heal or upgrade, 🛒 shops sell power.</p>
    <svg class="map-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Vault map, 15 floors">${edges}${nodes}</svg>
  </main>`;
}

function rewardScreen(run) {
  const r = run.reward;
  return `<main class="screen center-screen">
    <h2>🏆 Victory!</h2>
    <p class="sub">The room cools. You gather <b class="gold">🪙 ${r.gold} Gold</b>${r.relicId ? ` and claim ${RELICS[r.relicId].icon} <b>${esc(RELICS[r.relicId].name)}</b>` : ''}${r.potionId ? ` and a ${POTIONS[r.potionId].icon} ${esc(POTIONS[r.potionId].name)}` : ''}.</p>
    <h3>Add a card to your deck</h3>
    <div class="choice-row">${r.choices.map((c) => cardHtml(c, { action: 'reward-card' })).join('')}</div>
    <button type="button" class="big-btn ghost" data-action="reward-skip">Skip — keep the deck lean</button>
  </main>`;
}

function shopScreen(run) {
  const s = run.shop;
  const cards = s.cards.map((item) => item.sold
    ? '<div class="card sold-out"><span class="card-name">SOLD</span></div>'
    : cardHtml(item, { action: 'shop-card', price: item.price, unplayable: run.gold < item.price })).join('');
  return `<main class="screen center-screen">
    <h2>🛒 The Ember Merchant</h2>
    <p class="sub">“Fresh from the vault fires. No refunds, no questions.” &nbsp; You have <b class="gold">🪙 ${run.gold}</b></p>
    <div class="choice-row">${cards}</div>
    <div class="shop-extras">
      ${s.relic ? `<button type="button" class="shop-item" data-action="shop-relic" ${s.relic.sold || run.gold < s.relic.price ? 'disabled' : ''}>
        <span class="shop-icon">${RELICS[s.relic.id].icon}</span><b>${esc(RELICS[s.relic.id].name)}</b>
        <span>${esc(RELICS[s.relic.id].text)}</span><span class="gold">🪙 ${s.relic.sold ? 'SOLD' : s.relic.price}</span></button>` : ''}
      <button type="button" class="shop-item" data-action="shop-potion" ${s.potion.sold || run.gold < s.potion.price || run.potions.length >= 3 ? 'disabled' : ''}>
        <span class="shop-icon">${POTIONS[s.potion.id].icon}</span><b>${esc(POTIONS[s.potion.id].name)}</b>
        <span>${esc(POTIONS[s.potion.id].text)}</span><span class="gold">🪙 ${s.potion.sold ? 'SOLD' : s.potion.price}</span></button>
      <button type="button" class="shop-item" data-action="shop-remove" ${s.removed || run.gold < s.removePrice ? 'disabled' : ''}>
        <span class="shop-icon">✂️</span><b>Card Removal</b>
        <span>Remove one card from your deck, forever.</span><span class="gold">🪙 ${s.removed ? 'DONE' : s.removePrice}</span></button>
    </div>
    <button type="button" class="big-btn" data-action="leave">Leave the shop →</button>
  </main>`;
}

function restScreen(run) {
  const healAmount = Math.floor(run.maxHp * 0.3);
  return `<main class="screen center-screen">
    <h2>🏕️ A Quiet Landing</h2>
    <p class="sub">Embers drift past like slow snow. For once, nothing is trying to kill you.</p>
    <div class="choice-row">
      <button type="button" class="choice-card" data-action="rest-heal">
        <span class="choice-icon">🛌</span><b>Rest</b><span>Heal ${healAmount} HP (30% of max)</span>
        <span class="dim">${run.hp}/${run.maxHp} → ${Math.min(run.maxHp, run.hp + healAmount)}/${run.maxHp}</span>
      </button>
      <button type="button" class="choice-card" data-action="rest-upgrade">
        <span class="choice-icon">⚒️</span><b>Smith</b><span>Upgrade a card in your deck</span>
        <span class="dim">Upgraded cards hit harder, block more</span>
      </button>
    </div>
  </main>`;
}

function eventScreen(run) {
  const event = run.event;
  if (run.pending && run.pending.kind === 'event-result') {
    return `<main class="screen center-screen">
      <div class="event-icon">${event.icon}</div>
      <h2>${esc(event.title)}</h2>
      <p class="event-body">${esc(run.pending.result)}</p>
      <button type="button" class="big-btn" data-action="event-continue">Continue ↑</button>
    </main>`;
  }
  const choices = event.choices.map((choice, i) => {
    const afford = !choice.need || !choice.need.gold || run.gold >= choice.need.gold;
    return `<button type="button" class="event-choice" data-action="event-choice" data-index="${i}" ${afford ? '' : 'disabled'}>
      ${esc(choice.label)}${afford ? '' : ' (not enough Gold)'}</button>`;
  }).join('');
  return `<main class="screen center-screen">
    <div class="event-icon">${event.icon}</div>
    <h2>${esc(event.title)}</h2>
    <p class="event-body">${esc(event.body)}</p>
    <div class="event-choices">${choices}</div>
  </main>`;
}

function treasureScreen(run) {
  const p = run.pending;
  return `<main class="screen center-screen">
    <div class="event-icon">💎</div>
    <h2>A Sealed Cache</h2>
    <p class="event-body">Inside: <b class="gold">🪙 ${p.gold} Gold</b>${p.relicId ? ` and ${RELICS[p.relicId].icon} <b>${esc(RELICS[p.relicId].name)}</b> — ${esc(RELICS[p.relicId].text)}` : ''}.</p>
    <button type="button" class="big-btn" data-action="leave">Take it and climb ↑</button>
  </main>`;
}

function endScreen(run, victory) {
  const minutes = Math.max(1, Math.round((Date.now() - run.stats.startedAt) / 60000));
  return `<main class="screen center-screen end-screen">
    <div class="event-icon">${victory ? '👑' : '💀'}</div>
    <h2>${victory ? 'The Vault Is Yours!' : 'The Ash Claims You'}</h2>
    <p class="event-body">${victory
      ? 'The Cinder Warden collapses into a mountain of cooling slag. Above you, the vault door groans open onto a sky full of stars.'
      : `You fell on floor ${run.floor + 1}. The embers keep your shape for a while, then forget it.`}</p>
    <div class="stat-grid">
      <div><b>${run.floor + 1}</b><span>floors climbed</span></div>
      <div><b>${run.stats.kills}</b><span>enemies slain</span></div>
      <div><b>${run.deck.length}</b><span>cards in deck</span></div>
      <div><b>${run.relics.length}</b><span>relics held</span></div>
      <div><b>${run.stats.cardsPlayed}</b><span>cards played</span></div>
      <div><b>${minutes}m</b><span>run time</span></div>
      <div class="score-cell"><b>${score(run)}</b><span>final score</span></div>
    </div>
    <div class="relic-line">${run.relics.map((id) => `<span title="${esc(RELICS[id].name)}">${RELICS[id].icon}</span>`).join(' ')}</div>
    <button type="button" class="big-btn" data-action="new-run">🔥 New Run</button>
    <button type="button" class="big-btn ghost" data-action="same-seed">↻ Retry seed ${run.seed}</button>
  </main>`;
}

function titleScreen(run) {
  const sample = ['execute', 'wildfire', 'phoenix'].map((id, i) =>
    cardHtml({ uid: -1 - i, id, up: i === 0 }, { action: 'noop' })).join('');
  return `<main class="screen title-screen">
    <div class="title-left">
      <div class="title-kicker">A ROGUELIKE DECKBUILDER</div>
      <h1 class="game-title">CINDER<span>VAULT</span></h1>
      <p class="title-sub">Climb 15 floors of a burning vault. Draft a deck card by card,
        read every enemy's intent, grab relics, and bring down the Cinder Warden —
        or join the ash. Every run is different; death is permanent.</p>
      <ul class="title-features">
        <li>🗺️ Branching map — battles, elites, shops, rests, events</li>
        <li>🂠 26 cards to draft, upgrade and combo · 12 relics · potions</li>
        <li>⚔️ Telegraphed enemy intents — plan Block, Weak and Burn</li>
        <li>🎲 Seeded runs: share <code>?seed=1234</code> to replay a climb</li>
      </ul>
      <div class="title-actions">
        <button type="button" class="big-btn huge" data-action="start">🔥 Begin the Climb</button>
        <button type="button" class="big-btn ghost" data-action="help">How to play</button>
      </div>
      <p class="dim">Mouse or keys 1–9 · Space ends turn · D deck · H help · M mute</p>
    </div>
    <div class="title-cards" aria-hidden="true">${sample}</div>
  </main>`;
}

function deckModal(run, ui) {
  const sorted = [...run.deck].sort((a, b) => {
    const da = cardDef(a), db = cardDef(b);
    return da.cost - db.cost || da.name.localeCompare(db.name);
  });
  const picking = ui.picker; // 'upgrade' | 'remove' | null
  const title = picking === 'upgrade' ? '⚒️ Choose a card to upgrade'
    : picking === 'remove' ? '✂️ Choose a card to remove forever'
    : `🂠 Your Deck (${run.deck.length} cards)`;
  const cards = sorted.map((card) => {
    const def = cardDef(card);
    const disabled = picking === 'upgrade' && (card.up || def.rarity === 'curse');
    return cardHtml(card, { action: picking ? 'pick-card' : 'noop', small: true, disabled, unplayable: disabled });
  }).join('');
  return `<div class="modal-backdrop" data-action="close-modal">
    <div class="modal" role="dialog" aria-label="${esc(title)}">
      <div class="modal-head"><h3>${title}</h3>
        <button type="button" class="topbtn" data-action="close-modal">✕ Esc</button></div>
      <div class="deck-grid">${cards}</div>
    </div>
  </div>`;
}

function helpModal() {
  return `<div class="modal-backdrop" data-action="close-modal">
    <div class="modal help" role="dialog" aria-label="How to play">
      <div class="modal-head"><h3>🔥 How to play Cindervault</h3>
        <button type="button" class="topbtn" data-action="close-modal">✕ Esc</button></div>
      <div class="help-body">
        <p><b>Goal:</b> climb 15 floors and defeat the 🐲 Cinder Warden. If your HP hits 0, the run ends.</p>
        <p><b>Map:</b> click a glowing room. ⚔️ battles earn Gold and a card choice, 💀 elites drop relics,
           🏕️ rests heal 30% or upgrade a card, 🛒 shops sell cards/relics/potions, ❓ events are gambles.</p>
        <p><b>Combat:</b> you have ⚡ 3 Energy per turn and draw 5 cards. Click a card to play it;
           attack cards then ask for a target. The icon above each enemy is its <b>intent</b> —
           ⚔️ it will hit you for that much, 🛡️ it will block, 💪 it will grow stronger.
           Block absorbs damage but resets each turn. End Turn when you're done.</p>
        <p><b>Statuses:</b> 🎯 Vulnerable = takes 50% more attack damage · 🌫️ Weak = attacks deal 25% less ·
           🔥 Burn = damage every turn · 💪 Strength adds to every hit · 👣 Dexterity boosts Block cards.</p>
        <p><b>Deckbuilding:</b> after each fight pick 1 of 3 cards (or skip — a lean deck draws its best cards
           more often). Upgraded (+) cards are strictly better. Remove weak starters at shops.</p>
        <p><b>Keys:</b> 1–9 play a card · Space/E end turn · D deck · H help · M mute · Esc cancel/close.</p>
      </div>
    </div>
  </div>`;
}

export function render(run, ui) {
  let body = '';
  switch (run.screen) {
    case 'title': body = titleScreen(run); break;
    case 'map': body = mapScreen(run); break;
    case 'combat': body = combatScreen(run, ui); break;
    case 'reward': body = rewardScreen(run); break;
    case 'shop': body = shopScreen(run); break;
    case 'rest': body = restScreen(run); break;
    case 'event': body = eventScreen(run); break;
    case 'treasure': body = treasureScreen(run); break;
    case 'victory': body = endScreen(run, true); break;
    case 'defeat': body = endScreen(run, false); break;
    default: body = mapScreen(run);
  }
  const modal = ui.help ? helpModal() : (ui.deckOpen || ui.picker) ? deckModal(run, ui) : '';
  const toast = ui.toast ? `<div class="toast">${esc(ui.toast)}</div>` : '';
  return `${run.screen === 'title' ? '' : topBar(run, ui)}${body}${modal}${toast}`;
}

// Floating combat text, positioned over the player or an enemy card.
export function fxHtml(run) {
  if (!run.combat) return '';
  const now = Date.now();
  return run.combat.fx.filter((fx) => now - fx.at < 1100).map((fx, i) => {
    const anchor = fx.target === 'player' ? '.player-card' : `.enemy[data-uid="${fx.target}"]`;
    return `<span class="fx-float ${fx.big ? 'big' : ''}" data-anchor="${anchor}"
      style="color:${fx.color}; --drift:${(i % 5 - 2) * 14}px">${esc(fx.text)}</span>`;
  }).join('');
}

export { CARDS, livingEnemies };
