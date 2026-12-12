// data.js — every card, enemy, relic, potion and event in Cindervault.
// Pure data plus tiny lookup helpers; the engine (engine.js) interprets it.

// Card fields the engine understands:
//   cost, type ('attack'|'skill'|'power'), rarity, target ('enemy'|'all'|'self'),
//   dmg (per hit), hits, block, draw, energy, heal, gold, selfDmg,
//   vulnerable / weak / burn applied to the target(s), strength / dexterity for you,
//   exhaust (removed for the rest of the fight), retain (stays in hand),
//   blockPerAttack (power), drawPerTurn (power), thorns (power), startBlock (power),
//   up: the upgraded (+) overrides, merged over the base card.
export const CARDS = {
  jab:        { name: 'Ember Jab',    icon: '🗡️', cost: 1, type: 'attack', rarity: 'starter', target: 'enemy', dmg: 6,  text: 'Deal 6 damage.', up: { dmg: 9, text: 'Deal 9 damage.' } },
  guard:      { name: 'Guard Sigil',  icon: '🛡️', cost: 1, type: 'skill',  rarity: 'starter', target: 'self',  block: 5, text: 'Gain 5 Block.', up: { block: 8, text: 'Gain 8 Block.' } },
  kindle:     { name: 'Kindle',       icon: '🔥', cost: 0, type: 'skill',  rarity: 'starter', target: 'self',  draw: 1, energy: 1, exhaust: true, text: 'Gain 1 Energy. Draw 1 card. Exhaust.', up: { draw: 2, text: 'Gain 1 Energy. Draw 2 cards. Exhaust.' } },
  twin:       { name: 'Twin Cinders', icon: '✌️', cost: 1, type: 'attack', rarity: 'common',  target: 'enemy', dmg: 4, hits: 2, text: 'Deal 4 damage twice.', up: { dmg: 6, text: 'Deal 6 damage twice.' } },
  sweep:      { name: 'Ash Sweep',    icon: '🌪️', cost: 1, type: 'attack', rarity: 'common',  target: 'all',   dmg: 5, text: 'Deal 5 damage to ALL enemies.', up: { dmg: 8, text: 'Deal 8 damage to ALL enemies.' } },
  crack:      { name: 'Crack Armor',  icon: '🔨', cost: 1, type: 'attack', rarity: 'common',  target: 'enemy', dmg: 7, vulnerable: 2, text: 'Deal 7 damage. Apply 2 Vulnerable.', up: { dmg: 10, vulnerable: 3, text: 'Deal 10 damage. Apply 3 Vulnerable.' } },
  smother:    { name: 'Smother',      icon: '🌫️', cost: 1, type: 'skill',  rarity: 'common',  target: 'enemy', weak: 2, block: 4, text: 'Apply 2 Weak. Gain 4 Block.', up: { weak: 3, block: 7, text: 'Apply 3 Weak. Gain 7 Block.' } },
  brace:      { name: 'Iron Brace',   icon: '🧱', cost: 2, type: 'skill',  rarity: 'common',  target: 'self',  block: 13, text: 'Gain 13 Block.', up: { block: 18, text: 'Gain 18 Block.' } },
  flare:      { name: 'Flare Up',     icon: '☄️', cost: 2, type: 'attack', rarity: 'common',  target: 'enemy', dmg: 14, text: 'Deal 14 damage.', up: { dmg: 19, text: 'Deal 19 damage.' } },
  ignite:     { name: 'Ignite',       icon: '🕯️', cost: 1, type: 'attack', rarity: 'common',  target: 'enemy', dmg: 4, burn: 3, text: 'Deal 4 damage. Apply 3 Burn.', up: { dmg: 6, burn: 5, text: 'Deal 6 damage. Apply 5 Burn.' } },
  sift:       { name: 'Sift the Ash', icon: '🔍', cost: 1, type: 'skill',  rarity: 'common',  target: 'self',  draw: 3, text: 'Draw 3 cards.', up: { draw: 4, text: 'Draw 4 cards.' } },
  pocket:     { name: 'Pickpocket',   icon: '🪙', cost: 0, type: 'attack', rarity: 'common',  target: 'enemy', dmg: 3, gold: 12, text: 'Deal 3 damage. Gain 12 Gold.', up: { dmg: 5, gold: 20, text: 'Deal 5 damage. Gain 20 Gold.' } },
  rally:      { name: 'Rally',        icon: '📣', cost: 1, type: 'skill',  rarity: 'uncommon', target: 'self', strength: 2, text: 'Gain 2 Strength.', up: { strength: 3, text: 'Gain 3 Strength.' } },
  footwork:   { name: 'Footwork',     icon: '👣', cost: 1, type: 'power',  rarity: 'uncommon', target: 'self', dexterity: 2, text: 'Gain 2 Dexterity. Block cards give more.', up: { dexterity: 3, text: 'Gain 3 Dexterity. Block cards give more.' } },
  wildfire:   { name: 'Wildfire',     icon: '🌋', cost: 2, type: 'attack', rarity: 'uncommon', target: 'all',  dmg: 8, burn: 2, text: 'Deal 8 damage and apply 2 Burn to ALL enemies.', up: { dmg: 11, burn: 3, text: 'Deal 11 damage and apply 3 Burn to ALL enemies.' } },
  leech:      { name: 'Leechflame',   icon: '🩸', cost: 2, type: 'attack', rarity: 'uncommon', target: 'enemy', dmg: 10, heal: 4, text: 'Deal 10 damage. Heal 4 HP.', up: { dmg: 14, heal: 6, text: 'Deal 14 damage. Heal 6 HP.' } },
  gamble:     { name: 'Blood Gamble', icon: '🎲', cost: 0, type: 'skill',  rarity: 'uncommon', target: 'self', selfDmg: 3, energy: 2, draw: 2, text: 'Lose 3 HP. Gain 2 Energy. Draw 2 cards.', up: { selfDmg: 2, draw: 3, text: 'Lose 2 HP. Gain 2 Energy. Draw 3 cards.' } },
  aegis:      { name: 'Aegis Loop',   icon: '♾️', cost: 1, type: 'power',  rarity: 'uncommon', target: 'self', blockPerAttack: 3, text: 'Whenever you play an Attack, gain 3 Block.', up: { blockPerAttack: 5, text: 'Whenever you play an Attack, gain 5 Block.' } },
  thornmail:  { name: 'Thornmail',    icon: '🌵', cost: 1, type: 'power',  rarity: 'uncommon', target: 'self', thorns: 4, text: 'When an enemy hits you, it takes 4 damage.', up: { thorns: 7, text: 'When an enemy hits you, it takes 7 damage.' } },
  foresight:  { name: 'Foresight',    icon: '🔮', cost: 1, type: 'power',  rarity: 'uncommon', target: 'self', drawPerTurn: 1, text: 'Draw 1 extra card each turn.', up: { drawPerTurn: 2, text: 'Draw 2 extra cards each turn.' } },
  bulwark:    { name: 'Bulwark',      icon: '🏰', cost: 2, type: 'skill',  rarity: 'uncommon', target: 'self', block: 10, draw: 1, retain: true, text: 'Retain. Gain 10 Block. Draw 1 card.', up: { block: 15, draw: 2, text: 'Retain. Gain 15 Block. Draw 2 cards.' } },
  execute:    { name: 'Executioner',  icon: '🪓', cost: 2, type: 'attack', rarity: 'rare',   target: 'enemy', dmg: 16, vulnerable: 2, text: 'Deal 16 damage. Apply 2 Vulnerable.', up: { dmg: 24, text: 'Deal 24 damage. Apply 2 Vulnerable.' } },
  nova:       { name: 'Supernova',    icon: '💥', cost: 3, type: 'attack', rarity: 'rare',   target: 'all',   dmg: 20, selfDmg: 4, text: 'Deal 20 damage to ALL enemies. Lose 4 HP.', up: { dmg: 28, text: 'Deal 28 damage to ALL enemies. Lose 4 HP.' } },
  phoenix:    { name: 'Phoenix Heart', icon: '🦅', cost: 2, type: 'power', rarity: 'rare',   target: 'self',  heal: 8, strength: 2, drawPerTurn: 1, text: 'Heal 8 HP. Gain 2 Strength. Draw 1 extra card each turn.', up: { heal: 12, strength: 3, text: 'Heal 12 HP. Gain 3 Strength. Draw 1 extra card each turn.' } },
  mirror:     { name: 'Mirror Ward',  icon: '🪞', cost: 1, type: 'skill',  rarity: 'rare',   target: 'self',  block: 8, energy: 1, draw: 1, text: 'Gain 8 Block, 1 Energy. Draw 1 card.', up: { block: 12, draw: 2, text: 'Gain 12 Block, 1 Energy. Draw 2 cards.' } },
  barrage:    { name: 'Cinder Barrage', icon: '🎆', cost: 2, type: 'attack', rarity: 'rare', target: 'enemy', dmg: 3, hits: 5, text: 'Deal 3 damage 5 times.', up: { dmg: 4, text: 'Deal 4 damage 5 times.' } },
  curse:      { name: 'Soot Curse',   icon: '⚫', cost: 99, type: 'skill', rarity: 'curse',  target: 'self',  unplayable: true, text: 'Unplayable. Clogs your hand.', up: {} },
};

export const STARTER_DECK = ['jab', 'jab', 'jab', 'jab', 'jab', 'guard', 'guard', 'guard', 'guard', 'kindle'];
export const REWARD_POOL = Object.keys(CARDS).filter((id) => ['common', 'uncommon', 'rare'].includes(CARDS[id].rarity));

// Enemy moves: {kind:'attack',dmg,hits} {kind:'block',amount} {kind:'buff',strength}
// {kind:'debuff',weak|vulnerable} {kind:'burn'} — intent text is derived in engine.js.
export const ENEMIES = {
  imp:      { name: 'Cinder Imp',     icon: '👺', hp: [24, 30], moves: [
    { kind: 'attack', dmg: 7 }, { kind: 'attack', dmg: 5, hits: 2 }, { kind: 'debuff', weak: 1 } ] },
  hound:    { name: 'Ash Hound',      icon: '🐺', hp: [30, 38], moves: [
    { kind: 'attack', dmg: 9 }, { kind: 'attack', dmg: 6 }, { kind: 'buff', strength: 2 } ] },
  cultist:  { name: 'Vault Cultist',  icon: '🧙', hp: [34, 42], moves: [
    { kind: 'buff', strength: 3 }, { kind: 'attack', dmg: 8 }, { kind: 'attack', dmg: 11 } ] },
  golem:    { name: 'Slag Golem',     icon: '🗿', hp: [52, 64], moves: [
    { kind: 'attack', dmg: 12 }, { kind: 'block', amount: 12 }, { kind: 'attack', dmg: 7, hits: 2 } ] },
  wraith:   { name: 'Smoke Wraith',   icon: '👻', hp: [28, 36], moves: [
    { kind: 'debuff', vulnerable: 2 }, { kind: 'attack', dmg: 10 }, { kind: 'attack', dmg: 5, hits: 3 } ] },
  knight:   { name: 'Fallen Knight',  icon: '♞', hp: [58, 70], moves: [
    { kind: 'attack', dmg: 13 }, { kind: 'block', amount: 10 }, { kind: 'attack', dmg: 8, hits: 2 }, { kind: 'buff', strength: 2 } ] },
  spider:   { name: 'Ember Spider',   icon: '🕷️', hp: [26, 34], moves: [
    { kind: 'attack', dmg: 6, burn: 2 }, { kind: 'attack', dmg: 8 }, { kind: 'debuff', weak: 2 } ] },
  mimic:    { name: 'Greedy Mimic',   icon: '🧰', hp: [44, 54], moves: [
    { kind: 'attack', dmg: 11 }, { kind: 'attack', dmg: 14 }, { kind: 'block', amount: 8 } ] },
  // Elites and the boss hit harder and reward a relic.
  brute:    { name: 'Furnace Brute',  icon: '👹', hp: [84, 98], elite: true, moves: [
    { kind: 'attack', dmg: 16 }, { kind: 'buff', strength: 3 }, { kind: 'attack', dmg: 9, hits: 2 }, { kind: 'attack', dmg: 20 } ] },
  sentinel: { name: 'Vault Sentinel', icon: '🤖', hp: [94, 108], elite: true, moves: [
    { kind: 'block', amount: 16 }, { kind: 'attack', dmg: 14 }, { kind: 'debuff', vulnerable: 2 }, { kind: 'attack', dmg: 8, hits: 3 } ] },
  warden:   { name: 'The Cinder Warden', icon: '🐲', hp: [168, 186], boss: true, moves: [
    { kind: 'attack', dmg: 15 }, { kind: 'debuff', weak: 2 }, { kind: 'attack', dmg: 10, hits: 2 },
    { kind: 'buff', strength: 3 }, { kind: 'attack', dmg: 24 }, { kind: 'block', amount: 20 } ] },
};

export const RELICS = {
  coal:      { name: 'Everlit Coal',    icon: '🪨', text: 'Start each fight with 8 Block.', startBlock: 8 },
  boots:     { name: 'Ember Boots',     icon: '🥾', text: 'Draw 1 extra card on turn 1.', firstDraw: 1 },
  heart:     { name: 'Obsidian Heart',  icon: '🖤', text: '+14 Max HP. Heal 14 now.', maxHp: 14 },
  purse:     { name: 'Bottomless Purse', icon: '👛', text: 'Enemies drop 40% more Gold.', goldBonus: 0.4 },
  lens:      { name: 'Kindling Lens',   icon: '🔎', text: 'Your first Attack each fight deals +6 damage.', firstAttackBonus: 6 },
  vial:      { name: 'Alchemist Vial',  icon: '🧪', text: 'Potions are 50% stronger.', potionBoost: 0.5 },
  bell:      { name: 'War Bell',        icon: '🔔', text: 'Gain 1 Strength at the start of each fight.', startStrength: 1 },
  feather:   { name: 'Phoenix Feather', icon: '🪶', text: 'The first time you would die, revive at 30% HP.', revive: true },
  anvil:     { name: 'Pocket Anvil',    icon: '⚒️', text: 'Rest sites also upgrade a random card.', restUpgrade: true },
  crown:     { name: 'Ashen Crown',     icon: '👑', text: '+1 Energy every turn. Take 10% more damage.', energy: 1, damageTaken: 0.1 },
  magnet:    { name: 'Gold Magnet',     icon: '🧲', text: 'Gain 25 Gold after every fight.', goldPerFight: 25 },
  thornring: { name: 'Thorn Ring',      icon: '💍', text: 'Start each fight with 3 Thorns.', startThorns: 3 },
};

export const POTIONS = {
  fire:     { name: 'Fire Potion',    icon: '🧨', text: 'Deal 20 damage to an enemy.', dmg: 20, target: 'enemy' },
  block:    { name: 'Stone Potion',   icon: '🪨', text: 'Gain 14 Block.', block: 14, target: 'self' },
  energy:   { name: 'Spark Potion',   icon: '⚡', text: 'Gain 2 Energy.', energy: 2, target: 'self' },
  strength: { name: 'Rage Potion',    icon: '💢', text: 'Gain 3 Strength this fight.', strength: 3, target: 'self' },
  heal:     { name: 'Ember Tonic',    icon: '🍵', text: 'Heal 16 HP.', heal: 16, target: 'self' },
  draw:     { name: 'Swift Draught',  icon: '🌀', text: 'Draw 4 cards.', draw: 4, target: 'self' },
};

export const EVENTS = [
  { id: 'shrine', icon: '⛩️', title: 'The Smouldering Shrine',
    body: 'A shrine of black glass hums with trapped heat. An offering bowl waits, empty.',
    choices: [
      { label: 'Offer 40 Gold — receive a relic', need: { gold: 40 }, effect: { gold: -40, relic: true }, result: 'The glass cracks open. Something inside was waiting for you.' },
      { label: 'Pray — heal 18 HP', effect: { heal: 18 }, result: 'Warmth seeps into your bones. The vault feels smaller.' },
      { label: 'Leave quietly', effect: {}, result: 'You walk on. The humming fades behind you.' },
    ] },
  { id: 'gambler', icon: '🎰', title: 'The One-Eyed Gambler',
    body: '“One flip, traveller. Heads, I double your purse. Tails, the vault keeps it.”',
    choices: [
      { label: 'Flip for 50 Gold', need: { gold: 50 }, effect: { gamble: 50 }, result: '' },
      { label: 'Buy a mystery card (35 Gold)', need: { gold: 35 }, effect: { gold: -35, card: 'rare' }, result: 'He slides a card across the stone, face down, grinning.' },
      { label: 'Decline', effect: {}, result: '“Suit yourself. The vault always wins anyway.”' },
    ] },
  { id: 'forge', icon: '⚒️', title: 'The Abandoned Forge',
    body: 'The bellows still breathe on their own. Your cards feel heavier near the anvil.',
    choices: [
      { label: 'Upgrade a card', effect: { upgrade: true }, result: 'Sparks fly. One of your cards comes back sharper.' },
      { label: 'Melt a card down for 60 Gold', effect: { remove: true, gold: 60 }, result: 'The card curls into gold leaf. A fair trade.' },
      { label: 'Rest by the warmth — heal 12 HP', effect: { heal: 12 }, result: 'You doze to the rhythm of the bellows.' },
    ] },
  { id: 'well', icon: '🕳️', title: 'The Whispering Well',
    body: 'Something below is trading. It wants a memory, and pays in power.',
    choices: [
      { label: 'Trade 8 Max HP for +1 Energy relic', effect: { maxHp: -8, relic: 'crown' }, result: 'You forget a face you loved. The crown fits perfectly.' },
      { label: 'Drop in a Soot Curse, gain 45 Gold', effect: { gold: 45, curse: true }, result: 'Coins bubble up. So does something else, clinging to your deck.' },
      { label: 'Back away', effect: {}, result: 'The whispering follows you for a while, then stops.' },
    ] },
];

export const NODE_META = {
  battle:   { icon: '⚔️', label: 'Battle' },
  elite:    { icon: '💀', label: 'Elite' },
  shop:     { icon: '🛒', label: 'Shop' },
  rest:     { icon: '🏕️', label: 'Rest' },
  event:    { icon: '❓', label: 'Event' },
  treasure: { icon: '💎', label: 'Treasure' },
  boss:     { icon: '🐲', label: 'Boss' },
};

export function cardDef(instance) {
  const base = CARDS[instance.id];
  if (!base) return null;
  if (!instance.up) return { ...base, id: instance.id, upgraded: false };
  return { ...base, ...base.up, id: instance.id, upgraded: true, name: `${base.name}+` };
}

export function rarityWeight(rarity, floor) {
  // Rare cards get likelier the deeper you climb.
  if (rarity === 'rare') return 3 + Math.floor(floor / 2);
  if (rarity === 'uncommon') return 30;
  return 60;
}
