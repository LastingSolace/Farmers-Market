/**
 * Farmers Market
 *
 * The farm is a field of plots you work by hand: till, plant, and water.
 * Watered crops grow one stage each hour. Prices are a separate clock.
 *
 * The save is shaped so a later server can share one world: prices and
 * history are the world, and gold, seeds, crops, and plots belong to one player.
 *
 * Each hour a crop's price steps at random, then pulls back toward its usual
 * price (an Ornstein-Uhlenbeck step):
 *   next = price + kappa * (mean - price) + sigma * noise
 */

const SAVE_KEY = "farmers-market-v2";
const HISTORY = 24 * 7;
const HOUR_MS = 8000;
const ORDER = ["wheat", "carrot", "tomato", "cotton"];
const MAP_COLS = 32;
const MAP_ROWS = 20;
const TILE = 48;
const WALK_SPEED = 180;
const BODY = { ox: TILE / 2, oy: TILE - 6, hw: 8, hh: 5 };
const FIELD = { x: 2, y: 3, w: 12, h: 8 };
const PLOT_COUNT = FIELD.w * FIELD.h;
const PLOT_PRICE = 100;
const CAN_MAX = 6;
const HAND_CAN = 3;
const CAN_UPGRADES = 4;
const CAN_UPGRADE_PLOTS = 2;
const CAN_UPGRADE_PRICE = 50;
const CAN_UPGRADE_STEP = 25;
const SPEED_UPGRADES = 4;
const SPEED_STEP = 0.15;
const SPEED_PRICE = 500;
const SPEED_PRICE_STEP = 250;
const SPRINKLER_PRICE = 250;
const SPRINKLER_PLOTS = 5;
const FARMHAND_PRICE = 1000;
const FARMHAND_WAGE = 15;
const SELLER_PRICE = 2500;
const SELLER_WAGE = 40;
const BUYER_PRICE = 2500;
const BUYER_WAGE = 25;
const MAX_HANDS = 10;
const HAMMER_PRICE = 200;
const STOCK_PRICE = 1000;
const ORCHARD_PRICE = 20000;
const STARTER_PLOTS = { w: 3, h: 2 };
const TOOLS = ["hoe", "water", "seed", "hand"];
const FACING = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const TICKERS = {
  wheat: "WHT",
  carrot: "CRRT",
  tomato: "TMTO",
  cotton: "COTN",
};

const CROPS = {
  wheat: {
    name: "Wheat",
    singular: "wheat",
    plural: "wheat",
    mean: 14,
    kappa: 0.023,
    sigma: 0.9,
    growHours: 6,
    seedPrice: 5,
    color: "#c4922a",
    note: "Fast grain. Six hours watered, twelve if you skip it.",
  },
  carrot: {
    name: "Carrots",
    singular: "carrot",
    plural: "carrots",
    mean: 24,
    kappa: 0.019,
    sigma: 1.65,
    growHours: 9,
    seedPrice: 8,
    color: "#d4652f",
    note: "A steady garden crop. Nine hours watered, eighteen if you skip it.",
  },
  tomato: {
    name: "Tomatoes",
    singular: "tomato",
    plural: "tomatoes",
    mean: 36,
    kappa: 0.0165,
    sigma: 2.95,
    growHours: 12,
    seedPrice: 12,
    color: "#c4473a",
    note: "Wild prices. Twelve hours watered, a full day if you skip it.",
  },
  cotton: {
    name: "Cotton",
    singular: "cotton",
    plural: "cotton",
    mean: 58,
    kappa: 0.0144,
    sigma: 3.45,
    growHours: 15,
    seedPrice: 20,
    color: "#3f6f62",
    note: "Slow cash crop. Fifteen hours watered, thirty if you skip it.",
  },
};

const px = (body, w = 16, h = 16) => `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;

const SPROUT = px(`
  <rect x="6" y="8" width="2" height="5" fill="#3f7d32"/>
  <rect x="3" y="7" width="5" height="3" fill="#7dba45"/>
  <rect x="8" y="5" width="5" height="3" fill="#b6de6a"/>
  <rect x="5" y="4" width="3" height="2" fill="#e8f5b0"/>
`);

const PLANTS = {
  sprout: SPROUT,
  wheat: px(`
    <rect x="1" y="10" width="14" height="4" fill="#4f8f34"/>
    <rect x="2" y="6" width="3" height="6" fill="#6aaa3c"/>
    <rect x="6" y="4" width="3" height="8" fill="#7dba45"/>
    <rect x="11" y="6" width="3" height="6" fill="#5f9a38"/>
    <rect x="4" y="8" width="2" height="3" fill="#8fd15a"/>
  `),
  wheatReady: px(`
    <rect x="1" y="11" width="14" height="4" fill="#3f7d32"/>
    <rect x="1" y="4" width="3" height="8" fill="#e6b84a"/>
    <rect x="5" y="2" width="3" height="10" fill="#f2d06a"/>
    <rect x="9" y="3" width="3" height="9" fill="#d9a43a"/>
    <rect x="12" y="5" width="3" height="7" fill="#e6b84a"/>
    <rect x="1" y="2" width="3" height="3" fill="#fff1c2"/>
    <rect x="5" y="1" width="3" height="3" fill="#fff6d4"/>
    <rect x="9" y="2" width="3" height="2" fill="#f2d06a"/>
    <rect x="12" y="4" width="3" height="2" fill="#fff1c2"/>
  `),
  carrot: px(`
    <rect x="1" y="3" width="6" height="6" fill="#2f7a28"/>
    <rect x="8" y="2" width="7" height="7" fill="#3f8a32"/>
    <rect x="3" y="8" width="10" height="6" fill="#5aaa40"/>
    <rect x="2" y="5" width="3" height="3" fill="#8fd15a"/>
    <rect x="10" y="4" width="3" height="3" fill="#c8e57a"/>
    <rect x="6" y="7" width="3" height="3" fill="#e8f5b0"/>
  `),
  carrotReady: px(`
    <rect x="1" y="2" width="6" height="6" fill="#2f7a28"/>
    <rect x="8" y="1" width="7" height="7" fill="#3f8a32"/>
    <rect x="2" y="7" width="11" height="5" fill="#5aaa40"/>
    <rect x="2" y="4" width="3" height="3" fill="#c8e57a"/>
    <rect x="11" y="3" width="3" height="3" fill="#e8f5b0"/>
    <rect x="4" y="12" width="3" height="3" fill="#e07a2f"/>
    <rect x="9" y="12" width="3" height="3" fill="#f0943c"/>
  `),
  tomato: px(`
    <rect x="1" y="3" width="7" height="7" fill="#2f7a28"/>
    <rect x="8" y="2" width="7" height="7" fill="#3c8a34"/>
    <rect x="3" y="8" width="10" height="6" fill="#4f9a3c"/>
    <rect x="5" y="5" width="3" height="3" fill="#8fd15a"/>
    <rect x="10" y="6" width="3" height="3" fill="#c8e57a"/>
  `),
  tomatoReady: px(`
    <rect x="0" y="3" width="7" height="7" fill="#2f7a28"/>
    <rect x="8" y="2" width="8" height="7" fill="#3c8a34"/>
    <rect x="2" y="8" width="12" height="6" fill="#4f9a3c"/>
    <rect x="2" y="5" width="3" height="3" fill="#e23d32"/>
    <rect x="7" y="4" width="3" height="3" fill="#ff5a4a"/>
    <rect x="11" y="6" width="3" height="3" fill="#c4473a"/>
    <rect x="5" y="9" width="3" height="3" fill="#e23d32"/>
    <rect x="10" y="10" width="3" height="3" fill="#ff5a4a"/>
  `),
  cotton: px(`
    <rect x="1" y="5" width="5" height="4" fill="#3f8a32"/>
    <rect x="10" y="4" width="5" height="5" fill="#4f9a3c"/>
    <rect x="2" y="10" width="5" height="4" fill="#2f7a28"/>
    <rect x="9" y="11" width="5" height="4" fill="#3c8a34"/>
    <rect x="4" y="3" width="3" height="3" fill="#7dba45"/>
    <rect x="7" y="3" width="2" height="13" fill="#6b4228"/>
    <rect x="4" y="7" width="3" height="1" fill="#5c3a22"/>
    <rect x="9" y="8" width="3" height="1" fill="#5c3a22"/>
    <rect x="6" y="1" width="4" height="3" fill="#d9cbb0"/>
    <rect x="1" y="6" width="3" height="2" fill="#e6d8bc"/>
    <rect x="12" y="6" width="3" height="2" fill="#d9cbb0"/>
  `),
  cottonReady: px(`
    <rect x="0" y="7" width="4" height="3" fill="#5f9a38"/>
    <rect x="12" y="6" width="4" height="3" fill="#6aaa3c"/>
    <rect x="0" y="12" width="4" height="3" fill="#4f8a32"/>
    <rect x="12" y="12" width="4" height="3" fill="#5f9a38"/>
    <rect x="11" y="2" width="3" height="2" fill="#7dba45"/>
    <rect x="2" y="2" width="3" height="2" fill="#8fd15a"/>
    <rect x="7" y="4" width="2" height="12" fill="#7a4e2a"/>
    <rect x="3" y="6" width="4" height="1" fill="#6b4228"/>
    <rect x="9" y="7" width="4" height="1" fill="#6b4228"/>
    <rect x="4" y="10" width="3" height="1" fill="#6b4228"/>
    <rect x="9" y="11" width="3" height="1" fill="#6b4228"/>
    <rect x="6" y="0" width="4" height="1" fill="#fffaf3"/>
    <rect x="5" y="1" width="6" height="3" fill="#f3eee4"/>
    <rect x="6" y="1" width="2" height="1" fill="#ffffff"/>
    <rect x="8" y="3" width="2" height="1" fill="#ddd2bc"/>
    <rect x="6" y="4" width="4" height="1" fill="#8a5a32"/>
    <rect x="0" y="3" width="4" height="1" fill="#fffaf3"/>
    <rect x="0" y="4" width="5" height="2" fill="#f3eee4"/>
    <rect x="1" y="4" width="2" height="1" fill="#ffffff"/>
    <rect x="1" y="6" width="3" height="1" fill="#8a5a32"/>
    <rect x="11" y="4" width="4" height="1" fill="#fffaf3"/>
    <rect x="11" y="5" width="5" height="2" fill="#f4efe6"/>
    <rect x="12" y="5" width="2" height="1" fill="#ffffff"/>
    <rect x="12" y="7" width="3" height="1" fill="#8a5a32"/>
    <rect x="1" y="8" width="4" height="1" fill="#fffaf3"/>
    <rect x="1" y="9" width="5" height="2" fill="#f3eee4"/>
    <rect x="2" y="9" width="2" height="1" fill="#ffffff"/>
    <rect x="2" y="11" width="3" height="1" fill="#7a4e2a"/>
    <rect x="10" y="9" width="4" height="1" fill="#fffaf3"/>
    <rect x="10" y="10" width="5" height="2" fill="#f4efe6"/>
    <rect x="11" y="10" width="2" height="1" fill="#ffffff"/>
    <rect x="11" y="12" width="3" height="1" fill="#8a5a32"/>
  `),
};

const READY_ART = {
  wheatReady: "art/wheat-ready.png?v=2",
  carrotReady: "art/carrot-ready.png?v=2",
  tomatoReady: "art/tomato-ready.png?v=2",
  cottonReady: "art/cotton-ready.png?v=2",
};

const GROW_ART = {
  wheat: "art/wheat-growing.png?v=1",
  carrot: "art/carrot-growing.png?v=1",
  tomato: "art/tomato-growing.png?v=1",
  cotton: "art/cotton-growing.png?v=1",
};

const FARMERS = {
  overalls: "art/farmer.png?v=4",
  bright: "art/farmhand.png?v=1",
};
const HAND_LOOKS = {
  jack: "art/hand-blue.png?v=2",
  jill: "art/farmer-2.png?v=2",
};

function farmerLook() {
  return state && state.look === "bright" ? "bright" : "overalls";
}

function farmerMarkup() {
  return `<img src="${FARMERS[farmerLook()]}" alt="">`;
}

function handLook(who) {
  return who === "jill" ? "jill" : "jack";
}

function handMarkup(who) {
  return `<img src="${HAND_LOOKS[handLook(who)]}" alt="">`;
}

const HELPER = px(`
  <rect x="2" y="3" width="12" height="2" fill="#5f8f3a"/>
  <rect x="5" y="1" width="6" height="3" fill="#3f6a28"/>
  <rect x="4" y="5" width="8" height="2" fill="#6b3a22"/>
  <rect x="5" y="6" width="6" height="4" fill="#f0c4a0"/>
  <rect x="6" y="7" width="1" height="1" fill="#3a2a22"/>
  <rect x="9" y="7" width="1" height="1" fill="#3a2a22"/>
  <rect x="4" y="10" width="8" height="2" fill="#3f8f4a"/>
  <rect x="5" y="12" width="6" height="4" fill="#c4a574"/>
  <rect x="5" y="16" width="2" height="2" fill="#4a3428"/>
  <rect x="9" y="16" width="2" height="2" fill="#4a3428"/>
`, 16, 18);

const HELPER_BACK = px(`
  <rect x="2" y="3" width="12" height="2" fill="#5f8f3a"/>
  <rect x="5" y="1" width="6" height="3" fill="#3f6a28"/>
  <rect x="4" y="5" width="8" height="3" fill="#6b3a22"/>
  <rect x="4" y="8" width="8" height="3" fill="#3f8f4a"/>
  <rect x="5" y="11" width="6" height="5" fill="#c4a574"/>
  <rect x="5" y="16" width="2" height="2" fill="#4a3428"/>
  <rect x="9" y="16" width="2" height="2" fill="#4a3428"/>
`, 16, 18);

const CRICKET = px(`
  <rect x="1" y="2" width="1" height="3" fill="#2f4a1c"/>
  <rect x="4" y="1" width="1" height="3" fill="#2f4a1c"/>
  <rect x="2" y="5" width="9" height="3" fill="#6b8f3a"/>
  <rect x="3" y="4" width="6" height="2" fill="#8fbf4a"/>
  <rect x="10" y="5" width="3" height="2" fill="#3e2c1c"/>
  <rect x="12" y="4" width="2" height="2" fill="#3e2c1c"/>
  <rect x="13" y="4" width="1" height="1" fill="#f6edd8"/>
  <rect x="2" y="8" width="1" height="3" fill="#3e2c1c"/>
  <rect x="6" y="8" width="1" height="2" fill="#3e2c1c"/>
  <rect x="9" y="8" width="1" height="3" fill="#3e2c1c"/>
`, 16, 12);

const HOUSE = px(`
  <rect x="14" y="0" width="4" height="3" fill="#6b3e24"/>
  <rect x="12" y="2" width="8" height="3" fill="#c45a3a"/>
  <rect x="6" y="4" width="20" height="3" fill="#a33b2b"/>
  <rect x="1" y="6" width="30" height="3" fill="#8d3424"/>
  <rect x="0" y="8" width="32" height="3" fill="#6b3e24"/>
  <rect x="3" y="11" width="26" height="19" fill="#e8c48a"/>
  <rect x="3" y="11" width="26" height="2" fill="#c9a15c"/>
  <rect x="10" y="11" width="1" height="19" fill="#c9a15c"/>
  <rect x="20" y="11" width="1" height="19" fill="#c9a15c"/>
  <rect x="5" y="15" width="5" height="5" fill="#9fd4e0"/>
  <rect x="22" y="15" width="5" height="5" fill="#9fd4e0"/>
  <rect x="13" y="18" width="6" height="12" fill="#6b3e24"/>
  <rect x="17" y="24" width="1" height="1" fill="#f0c56a"/>
  <rect x="4" y="27" width="8" height="3" fill="#4f8f34"/>
  <rect x="5" y="26" width="2" height="2" fill="#e07aa0"/>
  <rect x="8" y="26" width="2" height="2" fill="#f2d06a"/>
  <rect x="20" y="27" width="8" height="3" fill="#4f8f34"/>
  <rect x="22" y="26" width="2" height="2" fill="#7ec8e3"/>
`, 32, 32);

const SHOP = px(`
  <rect x="4" y="0" width="6" height="4" fill="#6b3e24"/>
  <rect x="2" y="3" width="28" height="5" fill="#2f7a28"/>
  <rect x="0" y="7" width="32" height="4" fill="#e8c48a"/>
  <rect x="0" y="7" width="8" height="4" fill="#c4473a"/>
  <rect x="8" y="7" width="8" height="4" fill="#f6edd8"/>
  <rect x="16" y="7" width="8" height="4" fill="#c4473a"/>
  <rect x="24" y="7" width="8" height="4" fill="#f6edd8"/>
  <rect x="3" y="11" width="26" height="19" fill="#c9844a"/>
  <rect x="3" y="11" width="26" height="2" fill="#a86b3c"/>
  <rect x="6" y="15" width="6" height="5" fill="#9fd4e0"/>
  <rect x="20" y="15" width="6" height="5" fill="#9fd4e0"/>
  <rect x="12" y="17" width="8" height="13" fill="#6b3e24"/>
  <rect x="17" y="23" width="2" height="2" fill="#f0c56a"/>
  <rect x="5" y="26" width="5" height="4" fill="#e6b84a"/>
  <rect x="22" y="26" width="5" height="4" fill="#7dba45"/>
`, 32, 32);

const STALL = px(`
  <rect x="0" y="1" width="4" height="3" fill="#c4473a"/>
  <rect x="4" y="1" width="4" height="3" fill="#f6edd8"/>
  <rect x="8" y="1" width="4" height="3" fill="#c4473a"/>
  <rect x="12" y="1" width="4" height="3" fill="#f6edd8"/>
  <rect x="1" y="4" width="2" height="12" fill="#6b3e24"/>
  <rect x="13" y="4" width="2" height="12" fill="#6b3e24"/>
  <rect x="2" y="8" width="12" height="6" fill="#c9844a"/>
  <rect x="4" y="9" width="3" height="3" fill="#e23d32"/>
  <rect x="8" y="9" width="3" height="3" fill="#7dba45"/>
  <rect x="3" y="14" width="10" height="2" fill="#8b5a32"/>
`, 16, 16);

const WELL = px(`
  <rect x="2" y="1" width="12" height="3" fill="#8b5a32"/>
  <rect x="4" y="0" width="8" height="2" fill="#a86b3c"/>
  <rect x="3" y="4" width="2" height="6" fill="#6b3e24"/>
  <rect x="11" y="4" width="2" height="6" fill="#6b3e24"/>
  <rect x="2" y="9" width="12" height="6" fill="#9aa3a8"/>
  <rect x="4" y="10" width="8" height="4" fill="#6e787e"/>
  <rect x="6" y="11" width="4" height="2" fill="#4a3428"/>
`, 16, 16);

const TREE = px(`
  <rect x="6" y="12" width="4" height="6" fill="#6b3e24"/>
  <rect x="2" y="6" width="12" height="7" fill="#3f8a32"/>
  <rect x="4" y="3" width="8" height="5" fill="#5aaa40"/>
  <rect x="6" y="1" width="4" height="3" fill="#7dba45"/>
  <rect x="4" y="5" width="2" height="2" fill="#c8e57a"/>
  <rect x="9" y="7" width="2" height="2" fill="#2f7a28"/>
`, 16, 18);

const CITY_BUILDINGS = [
  { id: "bakery", name: "Bakery", x: 2, y: 2, w: 3, h: 4 },
  { id: "cafe", name: "Cafe", x: 5, y: 2, w: 4, h: 4 },
  { id: "exchange", name: "Stock Market", x: 9, y: 2, w: 5, h: 4 },
  { id: "hq", name: "Farmer's HQ", x: 15, y: 2, w: 8, h: 4 },
  { id: "library", name: "Library", x: 24, y: 1, w: 3, h: 5 },
  { id: "monsango", name: "Monsango", x: 0, y: 9, w: 9, h: 6 },
  { id: "market", name: "Market Hall", x: 13, y: 8, w: 5, h: 4 },
  { id: "chapel", name: "Chapel", x: 19, y: 8, w: 4, h: 4 },
  { id: "station", name: "Gas Station", x: 14, y: 13, w: 6, h: 4 },
  { id: "bank", name: "Bank", x: 21, y: 13, w: 4, h: 4 },
];

const CITY_LAMPS = [[10, 8], [12, 8]];

const CITY_ART = {
  bakery: px(`
    <rect x="12" y="0" width="4" height="4" fill="#6b3e24"/>
    <rect x="2" y="3" width="28" height="5" fill="#c4473a"/>
    <rect x="2" y="6" width="28" height="2" fill="#f6edd8"/>
    <rect x="3" y="8" width="26" height="22" fill="#c9844a"/>
    <rect x="6" y="12" width="7" height="6" fill="#f6edd8"/>
    <rect x="19" y="12" width="7" height="6" fill="#f6edd8"/>
    <rect x="12" y="18" width="8" height="12" fill="#6b3e24"/>
    <rect x="7" y="14" width="5" height="2" fill="#e6b84a"/>
  `, 32, 32),
  cafe: px(`
    <rect x="1" y="4" width="30" height="5" fill="#3f8f4a"/>
    <rect x="1" y="8" width="30" height="2" fill="#f6edd8"/>
    <rect x="3" y="10" width="26" height="20" fill="#f3e2c4"/>
    <rect x="7" y="13" width="18" height="8" fill="#9fd4e0"/>
    <rect x="12" y="21" width="8" height="9" fill="#6b3e24"/>
    <rect x="4" y="26" width="5" height="4" fill="#7dba45"/>
  `, 32, 32),
  hq: px(`
    <rect x="8" y="0" width="32" height="4" fill="#3f8f4a"/>
    <rect x="2" y="4" width="44" height="6" fill="#7dba45"/>
    <rect x="4" y="10" width="40" height="20" fill="#eee6d6"/>
    <rect x="8" y="12" width="4" height="18" fill="#c9bfae"/>
    <rect x="18" y="12" width="4" height="18" fill="#c9bfae"/>
    <rect x="28" y="12" width="4" height="18" fill="#c9bfae"/>
    <rect x="36" y="12" width="4" height="18" fill="#c9bfae"/>
    <rect x="20" y="16" width="8" height="14" fill="#6b3e24"/>
    <rect x="22" y="6" width="4" height="3" fill="#f0c56a"/>
  `, 48, 32),
  library: px(`
    <rect x="2" y="2" width="28" height="6" fill="#3d5c8a"/>
    <rect x="4" y="8" width="24" height="22" fill="#f4efe4"/>
    <rect x="7" y="11" width="5" height="10" fill="#9fd4e0"/>
    <rect x="14" y="11" width="5" height="10" fill="#9fd4e0"/>
    <rect x="21" y="11" width="5" height="10" fill="#9fd4e0"/>
    <rect x="12" y="22" width="8" height="8" fill="#6b3e24"/>
  `, 32, 32),
  bank: px(`
    <rect x="2" y="2" width="28" height="5" fill="#9aa3a8"/>
    <rect x="6" y="7" width="3" height="16" fill="#d5dbe0"/>
    <rect x="14" y="7" width="3" height="16" fill="#d5dbe0"/>
    <rect x="22" y="7" width="3" height="16" fill="#d5dbe0"/>
    <rect x="4" y="23" width="24" height="7" fill="#6e787e"/>
    <rect x="12" y="14" width="8" height="12" fill="#2f4a38"/>
    <rect x="15" y="18" width="2" height="2" fill="#f0c56a"/>
  `, 32, 32),
  fountain: px(`
    <rect x="4" y="18" width="24" height="8" fill="#9aa3a8"/>
    <rect x="7" y="16" width="18" height="8" fill="#7eb7d4"/>
    <rect x="14" y="6" width="4" height="12" fill="#d5dbe0"/>
    <rect x="10" y="4" width="12" height="4" fill="#9fd4e0"/>
    <rect x="14" y="1" width="4" height="4" fill="#e8f6fb"/>
  `, 32, 32),
  cottage: HOUSE,
  monsango: px(`
    <rect x="0" y="2" width="48" height="6" fill="#8d3424"/>
    <rect x="4" y="8" width="40" height="22" fill="#e7c9a0"/>
    <rect x="7" y="11" width="8" height="6" fill="#9fd4e0"/>
    <rect x="20" y="11" width="8" height="6" fill="#f2d06a"/>
    <rect x="33" y="11" width="8" height="6" fill="#9fd4e0"/>
    <rect x="20" y="20" width="8" height="10" fill="#6b3e24"/>
    <rect x="2" y="14" width="6" height="8" fill="#f6edd8"/>
  `, 48, 32),
  market: px(`
    <rect x="0" y="4" width="8" height="6" fill="#c4473a"/>
    <rect x="8" y="4" width="8" height="6" fill="#f6edd8"/>
    <rect x="16" y="4" width="8" height="6" fill="#c4473a"/>
    <rect x="24" y="4" width="8" height="6" fill="#f6edd8"/>
    <rect x="2" y="10" width="4" height="18" fill="#6b3e24"/>
    <rect x="26" y="10" width="4" height="18" fill="#6b3e24"/>
    <rect x="6" y="16" width="20" height="10" fill="#c9844a"/>
    <rect x="8" y="18" width="4" height="4" fill="#e23d32"/>
    <rect x="14" y="18" width="4" height="4" fill="#7dba45"/>
    <rect x="20" y="18" width="4" height="4" fill="#f2d06a"/>
  `, 32, 32),
  exchange: px(`
    <rect x="12" y="0" width="8" height="6" fill="#6b3e24"/>
    <rect x="14" y="2" width="4" height="3" fill="#f0c56a"/>
    <rect x="2" y="6" width="28" height="5" fill="#c4473a"/>
    <rect x="3" y="11" width="26" height="24" fill="#f3e2c4"/>
    <rect x="6" y="15" width="6" height="6" fill="#9fd4e0"/>
    <rect x="20" y="15" width="6" height="6" fill="#9fd4e0"/>
    <rect x="6" y="25" width="6" height="6" fill="#9fd4e0"/>
    <rect x="20" y="25" width="6" height="6" fill="#9fd4e0"/>
    <rect x="3" y="35" width="26" height="27" fill="#e4c89a"/>
    <rect x="6" y="40" width="6" height="7" fill="#9fd4e0"/>
    <rect x="20" y="40" width="6" height="7" fill="#9fd4e0"/>
    <rect x="12" y="48" width="8" height="14" fill="#6b3e24"/>
    <rect x="16" y="54" width="2" height="2" fill="#f0c56a"/>
  `, 32, 64),
  chapel: px(`
    <rect x="14" y="0" width="4" height="6" fill="#d9d3c4"/>
    <rect x="12" y="2" width="8" height="2" fill="#f0c56a"/>
    <rect x="6" y="6" width="20" height="5" fill="#6e4a86"/>
    <rect x="4" y="11" width="24" height="19" fill="#f4efe4"/>
    <rect x="8" y="14" width="5" height="7" fill="#c9b6e2"/>
    <rect x="19" y="14" width="5" height="7" fill="#c9b6e2"/>
    <rect x="13" y="18" width="6" height="12" fill="#4a3428"/>
  `, 32, 32),
};

const LAMP = px(`
  <rect x="7" y="7" width="2" height="9" fill="#2c2438"/>
  <rect x="4" y="3" width="8" height="5" fill="#ff4fd8"/>
  <rect x="6" y="2" width="4" height="2" fill="#b8fff6"/>
  <rect x="7" y="4" width="2" height="2" fill="#fff1c9"/>
`, 16, 16);

const CITY_SPRITES = {
  bakery: "art/city-bakery.png?v=1",
  cafe: "art/city-cafe.png?v=1",
  hq: "art/city-hq.png?v=1",
  library: "art/city-library.png?v=1",
  bank: "art/city-bank.png?v=1",
  exchange: "art/exchange.png?v=1",
  monsango: "art/city-monsango.png?v=2",
  station: "art/city-station.png?v=1",
  market: "art/city-market.png?v=1",
  chapel: "art/city-chapel.png?v=1",
};

const DIR_FROM_CODE = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};

const TOOL_KEYS = {
  Digit1: { tool: "hoe" },
  Digit2: { tool: "water" },
  Digit3: { tool: "seed", seed: "wheat" },
  Digit4: { tool: "seed", seed: "carrot" },
  Digit5: { tool: "seed", seed: "tomato" },
  Digit6: { tool: "seed", seed: "cotton" },
};
const TOOL_SLOTS = Object.values(TOOL_KEYS);
const REACH = 42;

const $ = (id) => document.getElementById(id);

let world = null;

function bindWorld(data) {
  world = data;
}

let loaded = null;
let hasSave = false;
let state = null;
let buildMode = false;
let buildPick = null;
let menuOpen = true;
let statusText = "Walk onto a plot. Space does whatever that soil needs next.";
let accumulator = 0;
let lastNow = 0;
let shopOpen = false;
let wardrobeOpen = false;
let monsangoOpen = false;
let hqOpen = false;
let hqView = "active";
let rankDrag = null;
let marketOpen = false;
let marketDesk = "tab";
let tabView = "prices";
let exchangeView = "prices";
let questPick = null;
const questBlocksOpen = new Set();
const questBlocksSet = new Set();
let acting = null;
let choreTimer = 0;
const CHORE_MS = 750;
let walking = false;
let walkTarget = null;
let pendingChore = null;
let stoodTile = null;

function cancelWalk() {
  walkTarget = null;
  pendingChore = null;
}

function autoWorkPlot() {
  if (!state || state.place !== "farm") {
    stoodTile = null;
    return;
  }
  const tile = tileAtPixel(feet().x, feet().y);
  const key = `${tile.x},${tile.y}`;
  if (stoodTile === null) {
    stoodTile = key;
    return;
  }
  if (stoodTile === key) return;
  stoodTile = key;
  if (acting || pendingChore || buildMode || menuOpen || skipAskOpen || (state && state.ruin) || shopOpen || wardrobeOpen || monsangoOpen || hqOpen || marketOpen) return;
  const plot = plotAt(tile.x, tile.y);
  if (!plot || !plot.owned || plot.crop) return;
  if (!plot.tilled) {
    if (!autoTillOn()) return;
    state.tool = "hoe";
    startChore("till", plot.x, plot.y);
    return;
  }
  if (autoPlantOn() && (state.seeds[state.selectedSeed] || 0) > 0) {
    selectSeed(state.selectedSeed);
    startChore("plant", plot.x, plot.y);
  }
}
let moveSaveAt = 0;
let handJobs = [];
let handSaveAt = 0;
const held = new Set();
let chartGeoms = new Map();
let hoverChart = null;
let hoverX = null;
let tiles = [];

function roundPrice(value) {
  return Math.round(value);
}

function gaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function stepPrice(crop, price) {
  const next = price + crop.kappa * (crop.mean - price) + gaussian() * crop.sigma;
  const floor = crop.mean * 0.35;
  const cap = crop.mean * 2.4;
  return Math.min(cap, Math.max(floor, next));
}

function noun(crop, qty) {
  return qty === 1 ? crop.singular : crop.plural;
}

function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < MAP_COLS && y < MAP_ROWS;
}

function cityBuilding(x, y) {
  return CITY_BUILDINGS.find((building) => (
    x >= building.x && y >= building.y && x < building.x + building.w && y < building.y + building.h
  )) || null;
}

function mapPlace(place) {
  if (place === "city" || place === "orchard" || place === "farm") return place;
  if (state && (state.place === "city" || state.place === "orchard")) return state.place;
  return "farm";
}

function orchardTree(x, y) {
  const cols = [1, 4, 7, 10, 13];
  const rows = [3, 7, 11];
  return cols.includes(x) && rows.includes(y);
}

function orchardSoon(x, y) {
  if (x === 16 && y === MAP_ROWS - 1) return "south";
  if (x === MAP_COLS - 1 && y === 5) return "east";
  return "";
}

function orchardRole(x, y) {
  if (x === 18 && y === 3) return "stall";
  if (x === 21 && (y === 3 || y === 4)) return "shop";
  if (orchardTree(x, y)) return "tree";
  if ((x === 16 || x === 17) && y >= 0 && y < MAP_ROWS) return "path";
  if (y === 5 && x >= 1 && x < MAP_COLS) return "path";
  return "grass";
}

function cityRole(x, y) {
  if (x >= 10 && x <= 12 && y >= 8) return "street";
  if ((y === 6 || y === 7) && x < 28) return "street";
  const building = cityBuilding(x, y);
  return building ? building.id : "plaza";
}

function roleAt(x, y, place) {
  if (!inBounds(x, y)) return "void";
  const here = mapPlace(place);
  if (here === "city") return cityRole(x, y);
  if (here === "orchard") return orchardRole(x, y);
  if (x === 19 && (y === 5 || y === 6)) return "shop";
  if (x === 17 && y === 10) return "bed";
  if (x >= 17 && x <= 19 && y >= 8 && y <= 10) return "house";
  const well = world && world.well ? world.well : { x: 1, y: 12 };
  if (x === well.x && y === well.y) return "well";
  if (isTree(x, y)) return "tree";
  if (x === 16 && y >= 0 && y < MAP_ROWS) return "path";
  if (y === 7 && x >= 16 && x <= 21) return "path";
  if (world && world.plots) {
    if (plotAt(x, y)) return "field";
  } else if (x >= FIELD.x && x < FIELD.x + FIELD.w && y >= FIELD.y && y < FIELD.y + FIELD.h) {
    return "field";
  }
  return "grass";
}

function isTree(x, y) {
  return (x === 0 && y === 6)
    || (x === 23 && y === 6)
    || (x === 0 && y === 13)
    || (x === 23 && y === 13)
    || (x === 15 && y === 4)
    || (x === 12 && y === 1)
    || (x === 8 && y === 13)
    || (x === 22 && y === 8)
    || (x === 21 && y === 12);
}

function walkable(x, y, place) {
  const here = mapPlace(place);
  if (here === "farm" && state && !state.city && x === 16 && y === 0) return false;
  const role = roleAt(x, y, place);
  return role === "grass" || role === "path" || role === "field" || role === "plaza" || role === "street";
}

function plotIndex(x, y) {
  return (y - FIELD.y) * FIELD.w + (x - FIELD.x);
}

function plotAt(x, y) {
  const plots = world && world.plots;
  if (!plots) return null;
  for (let i = 0; i < plots.length; i += 1) {
    const plot = plots[i];
    if (plot.x === x && plot.y === y) return plot;
  }
  return null;
}

function placePlots(plots) {
  const seen = new Set();
  plots.forEach((plot, index) => {
    const homeX = FIELD.x + (index % FIELD.w);
    const homeY = FIELD.y + Math.floor(index / FIELD.w);
    if (typeof plot.x !== "number" || typeof plot.y !== "number") {
      plot.x = homeX;
      plot.y = homeY;
    }
    plot.x |= 0;
    plot.y |= 0;
    const key = `${plot.x},${plot.y}`;
    if (!inBounds(plot.x, plot.y) || seen.has(key)) {
      plot.x = homeX;
      plot.y = homeY;
    }
    seen.add(`${plot.x},${plot.y}`);
  });
}

function canCapacity(level = 0) {
  return CAN_MAX + level * CAN_UPGRADE_PLOTS;
}

function canUpgradeCost(level = 0) {
  return CAN_UPGRADE_PRICE + level * CAN_UPGRADE_STEP;
}

function speedBonus(level = 0) {
  return Math.round(level * SPEED_STEP * 100);
}

function handCanCapacity(level = 0) {
  return HAND_CAN + (level | 0);
}

function handWalkSpeed() {
  const level = state.handSpeedLevel | 0;
  return WALK_SPEED * 0.25 * (1 + level * SPEED_STEP);
}

function speedUpgradeCost(level = 0) {
  return SPEED_PRICE + level * SPEED_PRICE_STEP;
}

function emptyPlot() {
  return { tilled: false, watered: false, crop: null, progress: 0, owned: false };
}

function harvestedOf(data) {
  return ORDER.reduce((sum, id) => sum + (data.harvested?.[id] || 0), 0);
}

function goodsOf(data) {
  return ORDER.reduce((sum, id) => sum + (data.goods?.[id] || 0), 0);
}

const QUESTS = [
  {
    title: "Turn the soil",
    text: "Till a plot with the hoe.",
    guide: "Walk onto one of your plots. Select the hoe in the toolbar, or press 1. Then press Space to till the soil.",
    reward: 15,
    done: (data) => data.plots.some((plot) => plot.owned && (plot.tilled || plot.crop)) || harvestedOf(data) > 0,
  },
  {
    title: "Plant a seed",
    text: "Plant a seed in tilled soil.",
    guide: "Stand on tilled soil. Select wheat in the toolbar, or press 3. Press Space to plant. You start with ten wheat seeds.",
    reward: 15,
    done: (data) => data.plots.some((plot) => plot.crop) || harvestedOf(data) > 0,
  },
  {
    title: "Water the field",
    text: "Water tilled soil or a growing crop.",
    guide: "Stand on tilled soil or a growing crop. Select the can, or press 2, then press Space. One watering lasts until harvest and halves the time left. Fill the can at the well.",
    reward: 20,
    done: (data) => data.plots.some((plot) => plot.watered) || harvestedOf(data) > 0,
  },
  {
    title: "First harvest",
    text: "Harvest a ripe crop.",
    guide: "Stand on the ripe crop and press Space.",
    reward: 60,
    done: (data) => harvestedOf(data) > 0,
  },
  {
    title: "Take it to market",
    text: "Press Tab to sell your crop.",
    guide: "Press Tab to sell your crop.",
    reward: 30,
    done: (data) => harvestedOf(data) > goodsOf(data) || (data.trades || []).some((trade) => trade.side === "sell"),
  },
  {
    title: "More land",
    text: "Buy a plot (100g) at Trailer Supply.",
    guide: "Buy a plot (100g) at Trailer Supply.",
    reward: 100,
    done: (data) => data.plots.filter((plot) => plot.owned).length > STARTER_PLOTS.w * STARTER_PLOTS.h,
  },
  {
    title: "A new crop",
    text: "Plant carrots, tomatoes, or cotton.",
    guide: "Buy the seeds at Trailer Supply, then plant one.",
    reward: 25,
    done: (data) => data.plots.some((plot) => plot.crop && plot.crop !== "wheat")
      || ["carrot", "tomato", "cotton"].some((id) => (data.harvested?.[id] || 0) > 0),
  },
  {
    block: "homestead",
    title: "Save for a farmhand",
    text: "Save 1,000g for a farmhand.",
    guide: "Save 1,000g. The farmhand is hired at Trailer Supply.",
    reward: 30,
    done: (data) => (data.gold || 0) >= FARMHAND_PRICE || (data.hands || []).length > 0 || data.farmhand,
  },
  {
    block: "homestead",
    title: "Hire a farmhand",
    text: "Hire a farmhand (1,000g) from Trailer Supply.",
    guide: "Hire a farmhand (1,000g) from Trailer Supply.",
    reward: 40,
    done: (data) => (data.hands || []).length > 0 || data.farmhand,
  },
  {
    block: "homestead",
    title: "Open the road",
    text: "Open the city (1,000g) at the top of the path.",
    guide: "Open the city (1,000g) at the top of the path.",
    reward: 50,
    done: (data) => Boolean(data.city),
  },
  {
    block: "orchard",
    title: "Open the orchard",
    text: "Open the orchard (20,000g) at the bottom of the path.",
    guide: "Open the orchard (20,000g) at the bottom of the path.",
    reward: 100,
    done: (data) => Boolean(data.orchard),
  },
];

const QUEST_BLOCKS = [
  { id: "tutorial", name: "Tutorial" },
  { id: "homestead", name: "Homestead" },
  { id: "orchard", name: "Orchard" },
];

function questGroups() {
  const groups = QUEST_BLOCKS.map((block) => ({ ...block, items: [] }));
  QUESTS.forEach((quest, index) => {
    const id = quest.block || "tutorial";
    let group = groups.find((item) => item.id === id);
    if (!group) {
      group = { id, name: id, items: [] };
      groups.push(group);
    }
    group.items.push({ quest, index });
  });
  return groups.filter((group) => group.items.length);
}

loaded = loadState();
hasSave = loaded !== null;
state = loaded || createNewState();
bindWorld(state);
if (state.plots.some(isReady)) statusText = "A crop is ready. Walk onto it and press Space to harvest.";
else if (state.plots.some((plot) => plot.crop)) statusText = "Walk onto a plot. Space waters, plants, or tills whatever it needs.";

function walkPrices(specs) {
  const history = {};
  const prices = {};
  ORDER.forEach((id) => {
    const spec = specs[id];
    const series = [];
    let price = spec.mean;
    for (let i = 0; i < HISTORY; i += 1) {
      price = roundPrice(stepPrice(spec, price));
      series.push(price);
    }
    history[id] = series;
    prices[id] = series[series.length - 1];
  });
  return { history, prices };
}

function freshPrices() {
  return walkPrices(CROPS);
}

function starterPlots() {
  const plots = Array.from({ length: PLOT_COUNT }, (_, index) => {
    const plot = emptyPlot();
    plot.x = FIELD.x + (index % FIELD.w);
    plot.y = FIELD.y + Math.floor(index / FIELD.w);
    return plot;
  });
  for (let row = 0; row < STARTER_PLOTS.h; row += 1) {
    for (let col = 0; col < STARTER_PLOTS.w; col += 1) {
      plots[row * FIELD.w + col].owned = true;
    }
  }
  return plots;
}

function createNewState() {
  const { history, prices } = freshPrices();
  const stocks = freshPrices();
  return {
    version: 2,
    gold: 80,
    day: 1,
    hour: 6,
    tool: "hoe",
    player: { x: 16, y: 6, px: 16 * TILE, py: 6 * TILE, facing: "left" },
    look: "overalls",
    seeds: { wheat: 10, carrot: 0, tomato: 0, cotton: 0 },
    goods: { wheat: 0, carrot: 0, tomato: 0, cotton: 0 },
    plots: starterPlots(),
    prices,
    history,
    stockPrices: stocks.prices,
    stockHistory: stocks.history,
    stocksApart: true,
    log: ["Six plots and ten wheat seeds. More land is at Trailer Supply."],
    selectedSeed: "wheat",
    marketCrop: "wheat",
    view: "farm",
    place: "farm",
    mapScale: TILE,
    worldCols: MAP_COLS,
    worldRows: MAP_ROWS,
    growPace: 4,
    water: CAN_MAX,
    canLevel: 0,
    handCanLevel: 0,
    handSpeedLevel: 0,
    sprinklers: 0,
    farmhand: false,
    hands: [],
    handPaid: false,
    cropRank: ["wheat", "carrot", "tomato", "cotton"],
    seller: false,
    sellAt: { wheat: 10, carrot: 16, tomato: 24, cotton: 40 },
    sellTouched: { wheat: false, carrot: false, tomato: false, cotton: false },
    buyer: false,
    buyAt: { wheat: 0, carrot: 0, tomato: 0, cotton: 0 },
    harvested: { wheat: 0, carrot: 0, tomato: 0, cotton: 0 },
    hammer: false,
    stockMarket: false,
    city: false,
    orchard: false,
    weather: { id: "clear", day: 1 },
    marketSteady: true,
    trades: [],
    basis: { wheat: { qty: 0, cost: 0 }, carrot: { qty: 0, cost: 0 }, tomato: { qty: 0, cost: 0 }, cotton: { qty: 0, cost: 0 } },
    shorts: { wheat: { qty: 0, proceeds: 0 }, carrot: { qty: 0, proceeds: 0 }, tomato: { qty: 0, proceeds: 0 }, cotton: { qty: 0, proceeds: 0 } },
    well: { x: 14, y: 13 },
    quest: 0,
    debt: 0,
    contracts: [],
    offers: [],
    ruin: "",
  };
}

function isValidSave(data) {
  if (!data || data.version !== 2) return false;
  if (!Array.isArray(data.plots) || data.plots.length !== PLOT_COUNT) return false;
  if (!data.prices || !data.history || !data.seeds || !data.goods || !data.player) return false;
  if (typeof data.gold !== "number" || typeof data.day !== "number" || typeof data.hour !== "number") return false;
  const place = data.place === "city" || data.place === "orchard" ? data.place : "farm";
  if (place === "farm" && data.player.x === 8 && data.player.y === 13) {
    data.player.y = 12;
    if (typeof data.player.py === "number") data.player.py = 12 * TILE;
  }
  if (!walkable(data.player.x, data.player.y, place)) return false;
  for (const id of ORDER) {
    if (typeof data.prices[id] !== "number") return false;
    if (!Array.isArray(data.history[id]) || data.history[id].length < 2) return false;
    if (typeof data.seeds[id] !== "number" || typeof data.goods[id] !== "number") return false;
  }
  return data.plots.every((plot) => plot && (plot.crop === null || CROPS[plot.crop]));
}

function normalize(data) {
  data.view = "farm";
  data.place = data.place === "city" || data.place === "orchard" ? data.place : "farm";
  data.selectedSeed = CROPS[data.selectedSeed] ? data.selectedSeed : "wheat";
  data.marketCrop = CROPS[data.marketCrop] ? data.marketCrop : "wheat";
  data.tool = TOOLS.includes(data.tool) ? data.tool : "hoe";
  data.player.facing = FACING[data.player.facing] ? data.player.facing : "left";
  data.look = data.look === "bright" ? "bright" : "overalls";
  if (data.mapScale !== TILE) {
    const from = typeof data.mapScale === "number" ? data.mapScale : 40;
    const scale = TILE / from;
    if (typeof data.player.px === "number") data.player.px *= scale;
    if (typeof data.player.py === "number") data.player.py *= scale;
    data.mapScale = TILE;
  }
  if (typeof data.player.px !== "number" || typeof data.player.py !== "number") {
    data.player.px = (data.player.x | 0) * TILE;
    data.player.py = (data.player.y | 0) * TILE;
  }
  data.hammer = Boolean(data.hammer);
  data.stockMarket = Boolean(data.stockMarket);
  data.city = Boolean(data.city) || data.stockMarket;
  if (data.city) data.stockMarket = true;
  data.orchard = Boolean(data.orchard);
  const skies = ["clear", "rain", "hail", "snow", "pests"];
  if (!data.weather || !skies.includes(data.weather.id)) data.weather = { id: "clear", day: data.day };
  data.weather.day = data.day;
  if (!data.orchard && data.place === "orchard") {
    data.place = "farm";
    data.player.x = 16;
    data.player.y = 11;
    data.player.px = 16 * TILE;
    data.player.py = 11 * TILE;
    data.player.facing = "up";
  }
  if (!data.city && data.place === "city") {
    data.place = "farm";
    data.player.x = 16;
    data.player.y = 1;
    data.player.px = 16 * TILE;
    data.player.py = 1 * TILE;
    data.player.facing = "up";
  }
  data.trades = Array.isArray(data.trades)
    ? data.trades.filter(isMarketTrade).slice(0, 40)
    : [];
  if (!data.well || typeof data.well.x !== "number" || typeof data.well.y !== "number") {
    data.well = { x: 14, y: 13 };
  }
  data.well.x |= 0;
  data.well.y |= 0;
  const oldStart = (data.well.x === 1 && data.well.y === 12) || (data.well.x === 4 && data.well.y === 13);
  if (!inBounds(data.well.x, data.well.y) || oldStart) {
    data.well = { x: 14, y: 13 };
  }
  placePlots(data.plots);
  bindWorld(data);
  const foot = footFrom(data.player.px, data.player.py);
  const tile = tileAtPixel(foot.x, foot.y);
  if (!walkable(tile.x, tile.y, data.place)) {
    data.player.px = (data.player.x | 0) * TILE;
    data.player.py = (data.player.y | 0) * TILE;
  }
  const stood = tileAtPixel(footFrom(data.player.px, data.player.py).x, footFrom(data.player.px, data.player.py).y);
  data.player.x = stood.x;
  data.player.y = stood.y;
  data.log = Array.isArray(data.log) ? data.log.slice(0, 8).map(String) : [];
  data.hour = Math.max(0, Math.min(23, data.hour | 0));
  data.day = Math.max(1, data.day | 0);
  data.gold = Math.max(0, Math.round(data.gold));
  data.canLevel = Math.max(0, Math.min(CAN_UPGRADES, data.canLevel | 0));
  data.handCanLevel = Math.max(0, Math.min(CAN_UPGRADES, data.handCanLevel | 0));
  const savedPace = typeof data.handSpeedLevel === "number" ? data.handSpeedLevel : data.speedLevel;
  data.handSpeedLevel = Math.max(0, Math.min(SPEED_UPGRADES, savedPace | 0));
  delete data.speedLevel;
  const capacity = canCapacity(data.canLevel);
  const handCapacity = handCanCapacity(data.handCanLevel);
  data.water = typeof data.water === "number"
    ? Math.max(0, Math.min(capacity, Math.round(data.water)))
    : capacity;
  data.sprinklers = Math.max(0, data.sprinklers | 0);
  if (!Array.isArray(data.hands)) data.hands = [];
  if (data.farmhand && data.hands.length === 0) {
    const prior = data.hand && typeof data.hand.px === "number" ? data.hand : null;
    data.hands = [{
      px: prior ? prior.px : FIELD.x * TILE,
      py: prior ? prior.py : (FIELD.y + FIELD.h) * TILE,
      facing: prior && FACING[prior.facing] ? prior.facing : "up",
    }];
  }
  data.hands = data.hands.filter((hand) => hand && typeof hand.px === "number" && typeof hand.py === "number").slice(0, MAX_HANDS).map((hand) => ({
    px: hand.px,
    py: hand.py,
    facing: FACING[hand.facing] ? hand.facing : "up",
    who: hand.who === "jill" || hand.who === "jack" ? hand.who : (Math.random() < 0.5 ? "jill" : "jack"),
    water: typeof hand.water === "number"
      ? Math.max(0, Math.min(handCapacity, Math.round(hand.water)))
      : handCapacity,
  }));
  data.farmhand = data.hands.length > 0;
  data.hand = data.hands[0] || null;
  const rank = Array.isArray(data.cropRank)
    ? data.cropRank.filter((id, index, list) => CROPS[id] && list.indexOf(id) === index)
    : [];
  ORDER.forEach((id) => {
    if (!rank.includes(id)) rank.push(id);
  });
  data.cropRank = rank;
  data.seller = Boolean(data.seller);
  if (!data.sellAt || typeof data.sellAt !== "object") data.sellAt = {};
  ORDER.forEach((id) => {
    const ask = Math.round(Number(data.sellAt[id]));
    data.sellAt[id] = Number.isFinite(ask) && ask >= 1 ? Math.min(ask, 999) : CROPS[id].mean;
  });
  const hadSellTouch = data.sellTouched && typeof data.sellTouched === "object";
  if (!hadSellTouch) data.sellTouched = {};
  ORDER.forEach((id) => {
    data.sellTouched[id] = hadSellTouch
      ? Boolean(data.sellTouched[id])
      : data.sellAt[id] !== CROPS[id].mean;
  });
  data.buyer = Boolean(data.buyer);
  if (!data.buyAt || typeof data.buyAt !== "object") data.buyAt = {};
  ORDER.forEach((id) => {
    const goal = Math.round(Number(data.buyAt[id]));
    data.buyAt[id] = Number.isFinite(goal) && goal >= 0 ? Math.min(goal, 999) : 0;
  });
  data.handPaid = data.farmhand ? data.handPaid !== false : false;
  data.harvested = data.harvested && typeof data.harvested === "object" ? data.harvested : {};
  ORDER.forEach((id) => {
    data.harvested[id] = Math.max(0, data.harvested[id] | 0);
  });
  ORDER.forEach((id) => {
    data.seeds[id] = Math.max(0, Math.floor(data.seeds[id]));
    data.goods[id] = Math.max(0, Math.floor(data.goods[id]));
    data.prices[id] = roundPrice(data.prices[id]);
    data.history[id] = data.history[id].slice(-HISTORY).map(roundPrice);
  });
  if (!data.marketSteady) {
    ORDER.forEach((id) => {
      const mean = CROPS[id].mean;
      if (data.prices[id] < mean) {
        data.prices[id] = roundPrice(data.prices[id] + (mean - data.prices[id]) * 0.8);
        const series = data.history[id];
        if (series && series.length) series[series.length - 1] = data.prices[id];
      }
    });
    data.marketSteady = true;
  }
  delete data.rival;
  delete data.soldToday;
  if (!data.stockPrices || typeof data.stockPrices !== "object" || !data.stockHistory) {
    const book = freshPrices();
    data.stockPrices = book.prices;
    data.stockHistory = book.history;
  }
  ORDER.forEach((id) => {
    data.stockPrices[id] = roundPrice(data.stockPrices[id]);
    const series = Array.isArray(data.stockHistory[id]) ? data.stockHistory[id] : [];
    data.stockHistory[id] = series.slice(-HISTORY).map(roundPrice);
    if (data.stockHistory[id].length < 2) {
      const rebuilt = freshPrices();
      data.stockPrices[id] = rebuilt.prices[id];
      data.stockHistory[id] = rebuilt.history[id];
    }
  });
  const apart = Boolean(data.stocksApart);
  data.basis = replayBasis(data.trades, data.basis, data.goods, apart);
  if (!apart) {
    ORDER.forEach((id) => {
      const shares = data.basis[id].qty;
      data.goods[id] = Math.max(0, data.goods[id] - shares);
    });
    data.stocksApart = true;
  }
  data.shorts = cleanShorts(data.shorts);
  data.ruin = data.ruin === "wages" || data.ruin === "shorts" ? data.ruin : "";
  if ((data.gold | 0) < 0 && !data.ruin) data.ruin = "shorts";
  data.plots.forEach((plot) => {
    plot.tilled = Boolean(plot.tilled);
    plot.watered = Boolean(plot.watered);
    plot.progress = Math.max(0, plot.progress | 0);
    if (data.growPace !== 3 && data.growPace !== 4 && plot.crop) plot.progress *= 3;
    if (data.growPace !== 4 && plot.crop) plot.progress *= 2;
    if (!CROPS[plot.crop]) {
      plot.crop = null;
      plot.progress = 0;
    }
    if (plot.owned === undefined) plot.owned = true;
    plot.owned = Boolean(plot.owned) || Boolean(plot.crop) || plot.tilled;
  });
  data.quest = Number.isInteger(data.quest) && data.quest >= 0 ? data.quest : 0;
  normalizeContracts(data);
  while (data.quest < QUESTS.length && QUESTS[data.quest].done(data)) data.quest += 1;
  if (data.growPace !== 4) data._fitted = true;
  data.growPace = 4;
  return data;
}

function migrateOldMap(data) {
  if (!data || !Array.isArray(data.plots) || data.plots.length !== 24) return;
  const next = Array.from({ length: PLOT_COUNT }, emptyPlot);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      const plot = data.plots[row * 6 + col];
      if (plot) next[row * FIELD.w + col] = plot;
    }
  }
  data.plots = next;
  const ox = (data.player && data.player.x) | 0;
  const oy = (data.player && data.player.y) | 0;
  let nx = 16;
  let ny = 6;
  if (ox >= 1 && ox <= 6 && oy >= 2 && oy <= 5) {
    nx = FIELD.x + (ox - 1);
    ny = FIELD.y + (oy - 2);
  }
  if (!walkable(nx, ny, "farm")) {
    nx = 16;
    ny = 6;
  }
  data.player.x = nx;
  data.player.y = ny;
  data.player.px = nx * TILE;
  data.player.py = ny * TILE;
}

function fitWorld(data) {
  if (!data || !data.player) return false;
  let moved = false;
  if (data.worldCols === 48 && data.worldRows === 32) {
    const dx = 12;
    const dy = 9;
    data.player.x = (data.player.x | 0) - dx;
    data.player.y = (data.player.y | 0) - dy;
    const from = typeof data.mapScale === "number" ? data.mapScale : TILE;
    if (typeof data.player.px === "number") data.player.px -= dx * from;
    if (typeof data.player.py === "number") data.player.py -= dy * from;
    moved = true;
  }
  const place = data.place === "city" || data.place === "orchard" ? data.place : "farm";
  if (!inBounds(data.player.x | 0, data.player.y | 0) || !walkable(data.player.x | 0, data.player.y | 0, place)) {
    if (place === "city") {
      data.player.x = 11;
      data.player.y = 11;
    } else if (place === "orchard") {
      data.player.x = 16;
      data.player.y = 1;
    } else {
      data.player.x = 16;
      data.player.y = 6;
    }
    data.player.px = data.player.x * TILE;
    data.player.py = data.player.y * TILE;
    moved = true;
  }
  data.worldCols = MAP_COLS;
  data.worldRows = MAP_ROWS;
  return moved;
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    migrateOldMap(data);
    const fitted = fitWorld(data);
    if (!isValidSave(data)) return null;
    const next = normalize(data);
    if (fitted) next._fitted = true;
    return next;
  } catch {
    return null;
  }
}

function save() {
  try {
    if (state && state._fitted) delete state._fitted;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be blocked. The session still plays.
  }
}

function log(message) {
  state.log.unshift(message);
  state.log.length = Math.min(state.log.length, 8);
}

function grantGold() {
  const raw = Math.round(Number($("dev-gold").value));
  if (!Number.isFinite(raw) || raw < 1) return;
  const amount = Math.min(1000000, raw);
  state.gold += amount;
  setStatus(`Added ${formatGold(amount)}.`);
  save();
  paint();
}

function setStatus(message) {
  statusText = message;
}

function formatHour(hour) {
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? "AM" : "PM";
  return `${shown}:00 ${suffix}`;
}

function netWorthOf(farm) {
  let total = farm.gold || 0;
  const cropPrices = farm.prices || state.prices;
  const stockPrices = farm.stockPrices || state.stockPrices;
  ORDER.forEach((id) => {
    total += (farm.goods[id] || 0) * cropPrices[id];
    const shares = farm.basis && farm.basis[id] ? farm.basis[id].qty : 0;
    total += shares * stockPrices[id];
    const shorted = farm.shorts && farm.shorts[id] ? farm.shorts[id].qty : 0;
    total -= shorted * stockPrices[id];
  });
  return Math.round(total);
}

function netWorth() {
  return netWorthOf(state);
}

function joinNames(names) {
  if (names.length === 1) return names[0];
  if (typeof Intl.ListFormat === "function") {
    return new Intl.ListFormat("en", { type: "conjunction" }).format(names);
  }
  return names.join(" and ");
}

function formatGold(amount) {
  return `${Math.round(amount).toLocaleString()}g`;
}

function directionOf(id) {
  return seriesDirection(state.history[id]);
}

function stockDirection(id) {
  return seriesDirection(state.stockHistory[id]);
}

function seriesDirection(series) {
  const delta = series[series.length - 1] - series[series.length - 2];
  if (delta > 0) return "up";
  if (delta < 0) return "down";
  return "flat";
}

function fairPercent(id) {
  return Math.round(((state.prices[id] - CROPS[id].mean) / CROPS[id].mean) * 100);
}

function versus(id) {
  const pct = fairPercent(id);
  if (Math.abs(pct) < 1) return "At Fair Value";
  if (pct > 0) return `${pct}% above Fair Value`;
  return `${Math.abs(pct)}% below Fair Value`;
}

const QTY_STEPS = [100, 1000, 10000];
const SEED_QTY = [1, 10, 100];
let tradeQty = 100;
let seedQty = 1;

function readQty() {
  return QTY_STEPS.includes(tradeQty) ? tradeQty : 100;
}

function growthGoal(crop) {
  return crop.growHours * 2;
}

function hoursLeft(plot) {
  const remaining = Math.max(0, growthGoal(CROPS[plot.crop]) - plot.progress);
  return Math.ceil(remaining / (plot.watered ? 2 : 1));
}

function isReady(plot) {
  return Boolean(plot.crop) && plot.progress >= growthGoal(CROPS[plot.crop]);
}

function stepBook(specs, prices, history) {
  ORDER.forEach((id) => {
    const next = roundPrice(stepPrice(specs[id], prices[id]));
    const series = history[id];
    series.push(next);
    if (series.length > HISTORY) series.shift();
    prices[id] = next;
  });
}

function stepPrices() {
  stepBook(CROPS, state.prices, state.history);
  stepBook(CROPS, state.stockPrices, state.stockHistory);
}

function takePayment(farm, id, qty) {
  const sold = Math.min(qty, farm.goods[id] | 0);
  if (sold < 1) return { sold: 0, payout: 0 };
  const payout = Math.round(sold * state.prices[id]);
  farm.goods[id] -= sold;
  farm.gold += payout;
  return { sold, payout };
}

function ripeLine(ripe) {
  if (ripe.length === 1) return `${ripe[0]} is ready to harvest.`;
  if (ripe.length > 1) return `${joinNames(ripe)} are ready to harvest.`;
  return "";
}

function rainingNow() {
  return Boolean(state.weather && state.weather.id === "rain" && state.weather.day === state.day);
}

function soakRain() {
  if (!rainingNow()) return false;
  let changed = false;
  state.plots.forEach((plot) => {
    if (!plot.owned || plot.watered || (!plot.tilled && !plot.crop)) return;
    plot.watered = true;
    changed = true;
  });
  return changed;
}

function growCrops() {
  soakRain();
  const ripe = [];
  const rain = rainingNow();
  state.plots.forEach((plot) => {
    if (!plot.crop) {
      plot.watered = rain && plot.owned && plot.tilled;
      return;
    }
    if (isReady(plot)) return;
    plot.progress += plot.watered ? 2 : 1;
    if (isReady(plot)) ripe.push(CROPS[plot.crop].name);
  });
  return [...new Set(ripe)];
}

function runSprinklers() {
  let left = state.sprinklers * SPRINKLER_PLOTS;
  if (left <= 0) return 0;
  let watered = 0;
  state.plots.forEach((plot) => {
    if (left <= 0 || !plot.owned || !plot.crop || plot.watered || isReady(plot)) return;
    plot.watered = true;
    left -= 1;
    watered += 1;
  });
  return watered;
}

function seedToPlant() {
  if (state.seeds[state.selectedSeed] > 0) return state.selectedSeed;
  return ORDER.find((id) => state.seeds[id] > 0) || null;
}

function cropRankIndex(id) {
  const list = state.cropRank || ORDER;
  const index = list.indexOf(id);
  return index < 0 ? list.length : index;
}

function seedForCrew() {
  const list = state.cropRank && state.cropRank.length ? state.cropRank : ORDER;
  return list.find((id) => CROPS[id] && state.seeds[id] > 0) || null;
}

function commitCropRank(list) {
  state.cropRank = list;
  save();
  paint();
}

function moveCropRank(id, dir) {
  const list = (state.cropRank || ORDER).slice();
  const index = list.indexOf(id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= list.length) return;
  const swap = list[index];
  list[index] = list[next];
  list[next] = swap;
  commitCropRank(list);
}

function placeCropRank(id, to) {
  const list = (state.cropRank || ORDER).slice();
  const from = list.indexOf(id);
  if (from < 0 || to < 0 || to >= list.length || from === to) return;
  list.splice(from, 1);
  list.splice(to, 0, id);
  commitCropRank(list);
}

function layoutRankDrag() {
  if (!rankDrag) return;
  const rows = [...rankDrag.box.querySelectorAll(".rank-row")];
  const from = rows.indexOf(rankDrag.row);
  const height = rankDrag.row.offsetHeight || 1;
  const shift = Math.round((rankDrag.y - rankDrag.startY) / height);
  const to = Math.max(0, Math.min(rows.length - 1, from + shift));
  rankDrag.to = to;
  rows.forEach((row, index) => {
    if (row === rankDrag.row) {
      row.style.transform = `translateY(${rankDrag.y - rankDrag.startY}px)`;
      return;
    }
    let offset = 0;
    if (from < to && index > from && index <= to) offset = -height;
    if (from > to && index >= to && index < from) offset = height;
    row.style.transform = offset ? `translateY(${offset}px)` : "";
  });
}

function clearRankDrag() {
  if (!rankDrag) return;
  rankDrag.box.querySelectorAll(".rank-row").forEach((row) => {
    row.classList.remove("dragging");
    row.style.transform = "";
  });
  rankDrag = null;
}

function endRankDrag() {
  if (!rankDrag) return;
  const id = rankDrag.id;
  const to = rankDrag.to;
  clearRankDrag();
  placeCropRank(id, to);
}

function wageBill() {
  const hands = (state.hands ? state.hands.length : 0) * FARMHAND_WAGE;
  const seller = state.seller ? SELLER_WAGE : 0;
  const buyer = state.buyer ? BUYER_WAGE : 0;
  return { hands, seller, buyer, total: hands + seller + buyer };
}

function payFarmhand() {
  const crew = state.hands.length;
  const bill = wageBill();
  const cost = bill.total;
  const handsOnly = bill.seller < 1 && bill.buyer < 1;
  if (cost < 1) return "";
  state.gold -= cost;
  if (state.gold < 0) {
    state.handPaid = false;
    handJobs = state.hands.map(() => null);
    hideHandFx();
    ruin("wages");
    return handsOnly && crew === 1
      ? `The farmhand's wage of ${cost}g took the farm below zero.`
      : `Wages of ${cost}g took the farm below zero.`;
  }
  state.handPaid = true;
  return handsOnly && crew === 1 ? `Paid the farmhand ${cost}g.` : `Paid the crew ${cost}g.`;
}

function barnOf(id, farm = state) {
  return Math.max(0, (farm.goods && farm.goods[id]) || 0);
}

function cropStockLine(id) {
  const seeds = state.seeds[id] || 0;
  const growing = state.plots.filter((plot) => plot.owned && plot.crop === id).length;
  const owned = barnOf(id);
  return `${seeds} seed${seeds === 1 ? "" : "s"} · ${growing} growing · ${owned} owned`;
}

function takeBarn(id, qty) {
  const have = barnOf(id);
  const taken = Math.max(0, Math.min(qty, have));
  if (taken < 1) return 0;
  state.goods[id] -= taken;
  return taken;
}

function contractQuote(id, qty) {
  const mean = CROPS[id].mean;
  const bonus = Math.round(mean * 4);
  return {
    bonus,
    pay: Math.round(qty * mean * 1.5) + bonus,
    fine: bonus + Math.round(qty * mean * 0.5),
  };
}

function contractMornings(id, stretch) {
  return Math.ceil(CROPS[id].growHours / 8) + 1 + (stretch ? 2 : 0);
}

function makeOffer(id, stretch, owned) {
  const mornings = contractMornings(id, stretch);
  const qty = stretch
    ? Math.max(8, Math.min(36, owned * 2))
    : Math.max(4, Math.min(18, owned));
  return { crop: id, qty, mornings, ...contractQuote(id, qty) };
}

function cleanContract(job) {
  if (!job || !CROPS[job.crop] || !(job.qty > 0) || !(job.due > 0)) return null;
  return {
    crop: job.crop,
    qty: Math.max(1, job.qty | 0),
    due: Math.max(1, job.due | 0),
    fine: Math.max(1, Math.round(Number(job.fine) || 0)),
    bonus: Math.max(0, Math.round(Number(job.bonus) || 0)),
  };
}

function ensureOffers(data) {
  const farm = data || state;
  if (!farm || !farm.city) return;
  if (!Array.isArray(farm.offers)) farm.offers = [];
  farm.offers = farm.offers.filter((offer) => offer && CROPS[offer.crop] && offer.qty > 0 && offer.fine > 0);
  if (farm.offers.length >= 2) return;
  const used = new Set(farm.offers.map((offer) => offer.crop));
  const pool = ORDER.filter((id) => !used.has(id));
  const owned = Math.max(STARTER_PLOTS.w * STARTER_PLOTS.h, (farm.plots || []).filter((plot) => plot && plot.owned).length);
  while (farm.offers.length < 2 && pool.length) {
    const index = Math.floor(Math.random() * pool.length);
    const id = pool.splice(index, 1)[0];
    farm.offers.push(makeOffer(id, farm.offers.length === 1, owned));
  }
}

function normalizeContracts(data) {
  data.debt = Math.max(0, Math.round(Number(data.debt) || 0));
  const prior = Array.isArray(data.contracts) ? data.contracts.slice() : [];
  if (data.contract) prior.push(data.contract);
  data.contracts = prior.map(cleanContract).filter(Boolean).slice(0, 4);
  delete data.contract;
  data.offers = Array.isArray(data.offers) ? data.offers : [];
  ensureOffers(data);
}

function fineOwed() {
  if (!(state.debt > 0)) return false;
  setStatus(`Pay the ${formatGold(state.debt)} contract fine at Farmer's HQ before spending.`);
  save();
  paint();
  return true;
}

function contractPayout(job) {
  return Math.round(job.qty * CROPS[job.crop].mean * 1.5) + (job.bonus || 0);
}

function closeContract(job, missed) {
  const list = state.contracts || [];
  const index = list.indexOf(job);
  if (index >= 0) list.splice(index, 1);
  ensureOffers();
  const crop = CROPS[job.crop];
  if (!missed) {
    return `Contract filled. ${job.qty} ${noun(crop, job.qty)} turned in for ${formatGold(contractPayout(job))}.`;
  }
  const have = barnOf(job.crop);
  const taken = takeBarn(job.crop, have);
  const paid = Math.min(state.gold, job.fine);
  state.gold -= paid;
  state.debt += job.fine - paid;
  const took = taken > 0 ? `HQ took ${taken} ${noun(crop, taken)}` : `HQ found no ${crop.plural}`;
  return state.debt > 0
    ? `Contract missed. ${took} and ${formatGold(paid)}. ${formatGold(state.debt)} is still owed.`
    : `Contract missed. ${took} and the ${formatGold(job.fine)} fine.`;
}

function resolveContract(job) {
  if (!job) return "";
  if (barnOf(job.crop) >= job.qty) {
    takeBarn(job.crop, job.qty);
    state.gold += contractPayout(job);
    return closeContract(job, false);
  }
  return closeContract(job, true);
}

function settleContract() {
  const due = (state.contracts || []).filter((job) => state.day >= job.due);
  due.sort((a, b) => a.due - b.due);
  return due.map((job) => resolveContract(job)).filter(Boolean).join(" ");
}

function signContract(index) {
  if (fineOwed()) return;
  if ((state.contracts || []).length >= 4) {
    setStatus("Four contracts are already open.");
    paint();
    return;
  }
  const offer = (state.offers || [])[index];
  if (!offer || !CROPS[offer.crop]) return;
  const job = {
    crop: offer.crop,
    qty: offer.qty,
    due: state.day + offer.mornings,
    fine: offer.fine,
    bonus: offer.bonus,
  };
  state.contracts.push(job);
  state.offers.splice(index, 1);
  ensureOffers();
  const crop = CROPS[offer.crop];
  const line = `Signed on. ${offer.qty} ${noun(crop, offer.qty)} by the morning of day ${job.due}.`;
  log(line);
  setStatus(line);
  save();
  paint();
}

function deliverContract(index) {
  const job = (state.contracts || [])[index];
  if (!job) return;
  const crop = CROPS[job.crop];
  const have = barnOf(job.crop);
  if (have < job.qty) {
    setStatus(`The barn has ${have} ${noun(crop, have)}. That contract needs ${job.qty}.`);
    paint();
    return;
  }
  const line = resolveContract(job);
  log(line);
  setStatus(line);
  save();
  paint();
}

function payDebt() {
  if (!(state.debt > 0)) return;
  if (state.gold < 1) {
    setStatus("No gold to put toward the fine.");
    paint();
    return;
  }
  const pay = Math.min(state.gold, state.debt);
  state.gold -= pay;
  state.debt -= pay;
  const line = state.debt > 0
    ? `Paid ${formatGold(pay)} toward the fine. ${formatGold(state.debt)} still owed.`
    : `Paid the contract fine, ${formatGold(pay)}.`;
  log(line);
  setStatus(line);
  save();
  paint();
}

function syncCrew() {
  state.farmhand = state.hands.length > 0;
  state.hand = state.hands[0] || null;
  if (!state.farmhand) state.handPaid = false;
  handJobs.length = state.hands.length;
}

function spawnHand(index) {
  return {
    px: FIELD.x * TILE + index * 16,
    py: (FIELD.y + FIELD.h) * TILE,
    facing: "up",
    who: Math.random() < 0.5 ? "jill" : "jack",
    water: handCanCapacity(state.handCanLevel),
  };
}

function noteHarvest(id, qty) {
  if (!state.harvested) state.harvested = {};
  state.harvested[id] = (state.harvested[id] || 0) + qty;
}

function handStand(tx, ty) {
  return {
    x: tx * TILE + TILE / 2 - BODY.ox,
    y: ty * TILE + TILE * 0.62 - BODY.oy,
  };
}

function dryCropFor(except) {
  if (rainingNow()) return false;
  return state.plots.some((plot) => {
    if (!plot.owned || !plot.crop || plot.watered || isReady(plot)) return false;
    if (acting && acting.x === plot.x && acting.y === plot.y) return false;
    return !claimedPlot(plot.x, plot.y, except);
  });
}

function besideWell(x, y) {
  const well = state.well;
  if (!well) return false;
  const dx = Math.abs(x - well.x);
  const dy = Math.abs(y - well.y);
  return dx <= 1 && dy <= 1 && (dx || dy);
}

function wellStand(index) {
  const hand = state.hands[index];
  const well = state.well;
  if (!hand || !well) return null;
  const taken = new Set();
  handJobs.forEach((job, jobIndex) => {
    if (jobIndex !== index && job && job.id === "fill") taken.add(`${job.x},${job.y}`);
  });
  let best = null;
  let bestDist = Infinity;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const x = well.x + dx;
      const y = well.y + dy;
      if (!inBounds(x, y) || !walkable(x, y, "farm") || taken.has(`${x},${y}`)) continue;
      const stand = handStand(x, y);
      if (!canStand(stand.x, stand.y, "farm")) continue;
      const dist = Math.hypot(stand.x - hand.px, stand.y - hand.py);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x, y };
      }
    }
  }
  return best;
}

function handJobNeeded(job, index) {
  if (job.id === "fill") {
    const hand = state.hands[index];
    if (!hand || (hand.water | 0) >= handCanCapacity(state.handCanLevel) || !besideWell(job.x, job.y)) return false;
    if ((hand.water | 0) <= 0 && dryCropFor(index)) return true;
    const next = chooseHandJob(index);
    return !next || next.id === "fill";
  }
  const plot = plotAt(job.x, job.y);
  if (!plot || !plot.owned) return false;
  if (acting && acting.x === job.x && acting.y === job.y) return false;
  if (job.id === "harvest") return isReady(plot);
  if (job.id === "water") return Boolean(plot.crop) && !plot.watered && !isReady(plot) && !rainingNow();
  if (job.id === "plant") {
    const seed = seedForCrew();
    return plot.tilled && !plot.crop && seed && job.seed === seed;
  }
  if (job.id === "till") return !plot.tilled && !plot.crop;
  return false;
}

function claimedPlot(x, y, except) {
  return handJobs.some((job, index) => index !== except && job && job.x === x && job.y === y);
}

function chooseHandJob(index) {
  const hand = state.hands[index];
  if (!hand) return null;
  let best = null;
  let bestRank = 99;
  let bestCrop = 99;
  let bestDist = Infinity;
  const plantSeed = seedForCrew();
  state.plots.forEach((plot) => {
    if (!plot.owned) return;
    const x = plot.x;
    const y = plot.y;
    if (claimedPlot(x, y, index)) return;
    let id = null;
    let rank = 9;
    let cropId = plot.crop;
    if (isReady(plot)) {
      id = "harvest";
      rank = 0;
    } else if (plot.crop && !plot.watered && !rainingNow()) {
      id = (hand.water | 0) > 0 ? "water" : "fill";
      rank = 1;
    } else if (plot.tilled && !plot.crop && plantSeed) {
      id = "plant";
      rank = 2;
      cropId = plantSeed;
    } else if (!plot.tilled && !plot.crop) {
      id = "till";
      rank = 3;
      cropId = null;
    }
    if (!id) return;
    if (acting && acting.x === x && acting.y === y) return;
    const cropRank = cropId ? cropRankIndex(cropId) : 99;
    const stand = handStand(x, y);
    const dist = Math.hypot(stand.x - hand.px, stand.y - hand.py);
    const better = rank < bestRank
      || (rank === bestRank && cropRank < bestCrop)
      || (rank === bestRank && cropRank === bestCrop && dist < bestDist);
    if (!better) return;
    bestRank = rank;
    bestCrop = cropRank;
    bestDist = dist;
    best = { id, x, y, seed: id === "plant" ? plantSeed : plot.crop, left: null };
  });
  if ((best && best.id === "fill") || (!best && (hand.water | 0) < handCanCapacity(state.handCanLevel))) {
    const stand = wellStand(index);
    if (!stand) return null;
    return { id: "fill", x: stand.x, y: stand.y, seed: null, left: null };
  }
  return best;
}

function handFx(index) {
  let fx = document.getElementById(`hand-fx-${index}`);
  if (!fx) {
    fx = document.createElement("div");
    fx.id = `hand-fx-${index}`;
    fx.className = "chore-fx hand-fx";
    fx.hidden = true;
    const scene = $("farm-scene");
    if (scene) scene.append(fx);
  }
  return fx;
}

function showHandFx(index, id, x, y) {
  const fx = handFx(index);
  if (!fx) return;
  fx.hidden = false;
  fx.dataset.chore = id;
  fx.style.transform = `translate(${x * TILE}px, ${y * TILE}px)`;
  const bits = {
    till: "<i></i><i></i><i></i><i></i>",
    plant: '<i class="seed"></i><i class="sprout"></i><i class="heart"></i>',
    water: "<i></i><i></i><i></i><i></i><i></i>",
    harvest: "<i></i><i></i><i></i><b>+1</b>",
  };
  fx.innerHTML = bits[id] || "";
}

function hideHandFx(index) {
  if (index == null) {
    document.querySelectorAll(".hand-fx").forEach((fx) => {
      fx.hidden = true;
      fx.innerHTML = "";
      delete fx.dataset.chore;
    });
    return;
  }
  const fx = document.getElementById(`hand-fx-${index}`);
  if (!fx) return;
  fx.hidden = true;
  fx.innerHTML = "";
  delete fx.dataset.chore;
}

function finishHandJob(index) {
  const job = handJobs[index];
  handJobs[index] = null;
  hideHandFx(index);
  const hand = state.hands[index];
  if (!job || !hand || !handJobNeeded(job, index)) return;
  if (job.id === "fill") {
    hand.water = handCanCapacity(state.handCanLevel);
    save();
    paint();
    return;
  }
  const plot = plotAt(job.x, job.y);
  if (job.id === "plant") {
    const seed = state.seeds[job.seed] > 0 ? job.seed : seedForCrew();
    if (!seed) return;
    state.seeds[seed] -= 1;
    plot.crop = seed;
    plot.progress = 0;
    if (rainingNow()) plot.watered = true;
  } else if (job.id === "water") {
    if (!rainingNow() && (hand.water | 0) <= 0) return;
    if (!rainingNow()) hand.water -= 1;
    plot.watered = true;
  } else if (job.id === "harvest") {
    state.goods[plot.crop] += 1;
    noteHarvest(plot.crop, 1);
    plot.crop = null;
    plot.progress = 0;
    plot.watered = false;
    plot.tilled = false;
  } else if (job.id === "till") {
    plot.tilled = true;
    plot.watered = rainingNow();
  }
  save();
  paint();
}

function updateHand(dt) {
  if (!state.hands.length) {
    handJobs = [];
    return;
  }
  if (!state.handPaid) {
    handJobs = state.hands.map(() => null);
    hideHandFx();
    return;
  }
  if (menuOpen || state.ruin) return;
  let moved = false;
  state.hands.forEach((hand, index) => {
    let job = handJobs[index];
    if (job && job.left != null) {
      if (!handJobNeeded(job, index)) {
        handJobs[index] = null;
        hideHandFx(index);
        return;
      }
      job.left -= dt * 1000;
      if (job.left <= 0) finishHandJob(index);
      return;
    }
    if (!job || !handJobNeeded(job, index)) {
      job = chooseHandJob(index);
      handJobs[index] = job;
    }
    if (!job) return;
    if (job.id === "fill" && !besideWell(job.x, job.y)) {
      const stand = wellStand(index);
      if (!stand) {
        handJobs[index] = null;
        return;
      }
      job.x = stand.x;
      job.y = stand.y;
    }
    const stand = handStand(job.x, job.y);
    const vx = stand.x - hand.px;
    const vy = stand.y - hand.py;
    const length = Math.hypot(vx, vy);
    if (length < 8) {
      if (job.id === "water" && (hand.water | 0) <= 0) {
        handJobs[index] = null;
        return;
      }
      if (!handJobNeeded(job, index)) {
        handJobs[index] = null;
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      job.left = reduce ? 0 : CHORE_MS;
      if (Math.abs(vx) >= Math.abs(vy)) hand.facing = vx >= 0 ? "right" : "left";
      showHandFx(index, job.id === "fill" ? "water" : job.id, job.id === "fill" ? state.well.x : job.x, job.id === "fill" ? state.well.y : job.y);
      if (job.left <= 0) finishHandJob(index);
      return;
    }
    const step = Math.min(length, handWalkSpeed() * dt);
    const before = hand.px + hand.py;
    hand.px = moveAxis(hand.px, (vx / length) * step, (px) => canStand(px, hand.py, "farm"));
    hand.py = moveAxis(hand.py, (vy / length) * step, (py) => canStand(hand.px, py, "farm"));
    if (Math.abs(vx) >= Math.abs(vy)) hand.facing = vx > 0 ? "right" : "left";
    else hand.facing = vy > 0 ? "down" : "up";
    if (before !== hand.px + hand.py) moved = true;
  });
  if (moved && performance.now() - handSaveAt > 500) {
    save();
    handSaveAt = performance.now();
  }
}

function paintHand() {
  const scene = $("farm-scene");
  if (!scene) return;
  const nodes = [...scene.querySelectorAll(".player.hand")];
  const show = state.place === "farm";
  while (nodes.length < state.hands.length) {
    const hand = document.createElement("div");
    hand.className = "player hand";
    hand.hidden = true;
    scene.append(hand);
    nodes.push(hand);
  }
  nodes.forEach((node, index) => {
    const hand = state.hands[index];
    if (!hand || !show) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    const who = handLook(hand.who);
    if (node.dataset.who !== who) {
      node.dataset.who = who;
      node.innerHTML = handMarkup(who);
    }
    const job = handJobs[index];
    node.dataset.facing = hand.facing;
    node.classList.toggle("walking", Boolean(job) && job.left == null);
    node.classList.toggle("acting", Boolean(job) && job.left != null);
    if (job && job.left != null) node.dataset.chore = job.id === "fill" ? "water" : job.id;
    else delete node.dataset.chore;
    node.style.transform = `translate(${hand.px}px, ${hand.py}px)`;
    let badge = node.querySelector(".hand-can");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "hand-can";
      badge.innerHTML = "<i></i><i></i><i></i>";
      node.append(badge);
    }
    const capacity = handCanCapacity(state.handCanLevel);
    if (badge.childElementCount !== capacity) {
      badge.innerHTML = Array.from({ length: capacity }, () => "<i></i>").join("");
    }
    const left = hand.water | 0;
    [...badge.children].forEach((drop, dropIndex) => {
      drop.classList.toggle("full", dropIndex < left);
    });
  });
  if (!show) hideHandFx();
}

function cropCounts(plots) {
  const counts = {};
  plots.forEach((plot) => {
    counts[plot.crop] = (counts[plot.crop] || 0) + 1;
  });
  return ORDER.filter((id) => counts[id]).map((id) => `${counts[id]} ${noun(CROPS[id], counts[id])}`);
}

function clearCrop(plot) {
  plot.crop = null;
  plot.progress = 0;
  plot.watered = false;
  plot.tilled = true;
}

function runWeather() {
  const plants = state.plots.filter((plot) => plot.owned && plot.crop);
  const ripe = plants.filter(isReady);
  const bag = [
    { id: "clear", weight: 46 },
    { id: "snow", weight: 10 },
    { id: "rain", weight: 18 },
  ];
  if (plants.length) bag.push({ id: "hail", weight: 12 });
  if (ripe.length) bag.push({ id: "pests", weight: 14 });
  let roll = Math.random() * bag.reduce((sum, item) => sum + item.weight, 0);
  let id = "clear";
  bag.some((item) => {
    roll -= item.weight;
    if (roll > 0) return false;
    id = item.id;
    return true;
  });
  state.weather = { id, day: state.day };
  if (id === "rain") {
    soakRain();
    return "Rain watered the field.";
  }
  if (id === "snow") return "Snow is falling.";
  if (id === "hail") {
    const lost = plants.filter(() => Math.random() < 0.3);
    const names = cropCounts(lost);
    lost.forEach(clearCrop);
    return names.length
      ? `Hail ruined ${joinNames(names)}.`
      : "Hail rattled the field. The crops held.";
  }
  if (id === "pests") {
    const eaten = ripe.filter(() => Math.random() < 0.4);
    const names = cropCounts(eaten);
    eaten.forEach(clearCrop);
    return names.length
      ? `Crickets ate ${joinNames(names)} that were ready to harvest.`
      : "Crickets hopped through the field and left the ripe crops alone.";
  }
  return "";
}

function beginMorning(extra) {
  state.day += 1;
  const sky = runWeather();
  const helpNote = state.farmhand ? payFarmhand() : "";
  if (state.ruin) {
    const line = [sky, helpNote].filter(Boolean).join(" ");
    log(line ? `Day ${state.day} begins. ${line}` : `Day ${state.day} begins.`);
    setStatus(helpNote || "The farm is broke.");
    save();
    paint();
    return;
  }
  const contractNote = settleContract();
  runSprinklers();
  const ripe = growCrops();
  const readyLine = ripeLine(ripe);
  const line = [sky, helpNote, contractNote, readyLine].filter(Boolean).join(" ");
  log(line ? `Day ${state.day} begins. ${line}` : `Day ${state.day} begins.`);
  const status = line ? `Morning. ${line}` : "Morning.";
  setStatus(extra ? `${extra} ${status}` : status);
  save();
  paint();
}

function looseQty(owned) {
  return Math.max(0, (owned | 0) % 100);
}

function runSeller() {
  if (!state.seller) return "";
  const parts = [];
  ORDER.forEach((id) => {
    const owned = state.goods[id] | 0;
    const qty = looseQty(owned);
    if (qty < 1 || state.prices[id] < state.sellAt[id]) return;
    const sale = takePayment(state, id, qty);
    if (sale.sold < 1) return;
    parts.push(`${sale.sold} ${noun(CROPS[id], sale.sold)} for ${sale.payout}g`);
  });
  if (!parts.length) return "";
  const line = `The seller sold ${parts.join(", ")}.`;
  log(line);
  return line;
}

function runBuyer() {
  if (!state.buyer || fineOwed()) return "";
  const parts = [];
  ORDER.forEach((id) => {
    const goal = state.buyAt[id] | 0;
    const need = goal - (state.seeds[id] | 0);
    if (need < 1) return;
    const price = CROPS[id].seedPrice;
    const count = Math.min(need, Math.floor(state.gold / price));
    if (count < 1) return;
    const cost = count * price;
    state.gold -= cost;
    state.seeds[id] += count;
    noteFirstSeedBuy(id);
    const word = CROPS[id].singular;
    parts.push(`${count} ${word} seed${count === 1 ? "" : "s"} for ${cost}g`);
  });
  if (!parts.length) return "";
  const line = `The buyer bought ${parts.join(", ")}.`;
  log(line);
  return line;
}

function tickHour() {
  state.hour = (state.hour + 1) % 24;
  stepPrices();
  const sold = runSeller();
  const bought = runBuyer();
  if (state.hour === 6) {
    beginMorning([sold, bought].filter(Boolean).join(" "));
    return;
  }
  runSprinklers();
  const readyLine = ripeLine(growCrops());
  if (readyLine) log(readyLine);
  const note = [sold, bought, readyLine].filter(Boolean).join(" ");
  if (note) setStatus(note);
  save();
  paint();
}

function footFrom(px, py) {
  return { x: px + BODY.ox, y: py + BODY.oy };
}

function tileAtPixel(x, y) {
  return { x: Math.floor(x / TILE), y: Math.floor(y / TILE) };
}

function feet() {
  return footFrom(state.player.px, state.player.py);
}

function canStand(px, py, place) {
  const spot = footFrom(px, py);
  const points = [
    [spot.x - BODY.hw, spot.y - BODY.hh],
    [spot.x + BODY.hw, spot.y - BODY.hh],
    [spot.x - BODY.hw, spot.y + BODY.hh],
    [spot.x + BODY.hw, spot.y + BODY.hh],
  ];
  const width = MAP_COLS * TILE;
  const height = MAP_ROWS * TILE;
  return points.every(([x, y]) => {
    if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) return false;
    return walkable(Math.floor(x / TILE), Math.floor(y / TILE), place);
  });
}

function moveAxis(current, delta, test) {
  if (!delta) return current;
  if (test(current + delta)) return current + delta;
  const sign = Math.sign(delta);
  const max = Math.abs(delta);
  for (let step = max - 1; step >= 1; step -= 1) {
    if (test(current + sign * step)) return current + sign * step;
  }
  return current;
}

function moveBy(dx, dy) {
  const before = tileAtPixel(feet().x, feet().y);
  state.player.px = moveAxis(state.player.px, dx, (px) => canStand(px, state.player.py));
  state.player.py = moveAxis(state.player.py, dy, (py) => canStand(state.player.px, py));
  const spot = feet();
  const tile = tileAtPixel(spot.x, spot.y);
  state.player.x = tile.x;
  state.player.y = tile.y;
  if (state.place === "farm" && before.x === 16 && before.y === 1 && tile.x === 16 && tile.y === 0) {
    if (state.city) enterCity();
    else {
      state.player.x = 16;
      state.player.y = 1;
      state.player.py = 1 * TILE;
      setStatus(state.gold < STOCK_PRICE
        ? "The road into town costs 1,000g."
        : "Press Space to open the road into town for 1,000g.");
      paintOffer();
    }
  } else if (state.place === "farm" && before.x === 16 && before.y === MAP_ROWS - 2 && tile.x === 16 && tile.y === MAP_ROWS - 1) {
    if (state.orchard) enterOrchard();
    else {
      state.player.x = 16;
      state.player.y = MAP_ROWS - 2;
      state.player.py = (MAP_ROWS - 2) * TILE;
      setStatus(state.gold < ORCHARD_PRICE
        ? "The orchard costs 20,000g."
        : "Press Space to open the orchard for 20,000g.");
      paintOffer();
    }
  } else if (state.place === "city" && before.y === MAP_ROWS - 2 && tile.y === MAP_ROWS - 1 && tile.x >= 10 && tile.x <= 12) {
    enterFarm();
  } else if (state.place === "orchard" && before.y === 1 && tile.y === 0 && (tile.x === 16 || tile.x === 17)) {
    enterFarmFromOrchard();
  }
}

function enterCity() {
  buildMode = false;
  buildPick = null;
  state.place = "city";
  state.player.x = 11;
  state.player.y = 11;
  state.player.px = 11 * TILE;
  state.player.py = 11 * TILE;
  state.player.facing = "up";
  cancelWalk();
  paintPlace();
  save();
  paint();
}

function enterFarmFromOrchard() {
  state.place = "farm";
  state.player.x = 16;
  state.player.y = 11;
  state.player.px = 16 * TILE;
  state.player.py = 11 * TILE;
  state.player.facing = "up";
  cancelWalk();
  paintPlace();
  save();
  paint();
}

function enterOrchard() {
  buildMode = false;
  buildPick = null;
  state.place = "orchard";
  state.player.x = 16;
  state.player.y = 1;
  state.player.px = 16 * TILE;
  state.player.py = 1 * TILE;
  state.player.facing = "down";
  cancelWalk();
  paintPlace();
  save();
  paint();
}

function enterFarm() {
  state.place = "farm";
  state.player.x = 16;
  state.player.y = 2;
  state.player.px = 16 * TILE;
  state.player.py = 2 * TILE;
  state.player.facing = "down";
  cancelWalk();
  paintPlace();
  save();
  paint();
}

function faceFromDelta(dx, dy) {
  if (!dx && !dy) return;
  if (dx) state.player.facing = dx > 0 ? "right" : "left";
  else state.player.facing = dy > 0 ? "down" : "up";
}

function tileDistance(tx, ty) {
  const spot = feet();
  const left = tx * TILE;
  const top = ty * TILE;
  const nearX = Math.min(Math.max(spot.x, left), left + TILE);
  const nearY = Math.min(Math.max(spot.y, top), top + TILE);
  return Math.hypot(spot.x - nearX, spot.y - nearY);
}

function nearbyPlot() {
  let best = null;
  let bestD = REACH + 1;
  state.plots.forEach((plot) => {
    if (!plot.owned) return;
    const distance = tileDistance(plot.x, plot.y);
    if (distance < bestD) {
      bestD = distance;
      best = { x: plot.x, y: plot.y, distance };
    }
  });
  return best && best.distance <= REACH ? best : null;
}

function nearbyRole(roles) {
  let best = null;
  let bestD = REACH + 1;
  for (let y = 0; y < MAP_ROWS; y += 1) {
    for (let x = 0; x < MAP_COLS; x += 1) {
      const role = roleAt(x, y);
      if (!roles.includes(role)) continue;
      const distance = tileDistance(x, y);
      if (distance < bestD) {
        bestD = distance;
        best = { x, y, role, distance };
      }
    }
  }
  return best && best.distance <= REACH ? best : null;
}

function faceTile(tx, ty) {
  const spot = feet();
  faceFromDelta((tx + 0.5) * TILE - spot.x, (ty + 0.62) * TILE - spot.y);
}

function showChoreFx(id, x, y) {
  const fx = $("chore-fx");
  fx.hidden = false;
  fx.dataset.chore = id;
  fx.style.transform = `translate(${x * TILE}px, ${y * TILE}px)`;
  const bits = {
    till: "<i></i><i></i><i></i><i></i>",
    plant: '<i class="seed"></i><i class="sprout"></i><i class="heart"></i>',
    water: "<i></i><i></i><i></i><i></i><i></i>",
    harvest: "<i></i><i></i><i></i><b>+1</b>",
  };
  fx.innerHTML = bits[id];
}

function hideChoreFx() {
  const fx = $("chore-fx");
  if (!fx) return;
  fx.hidden = true;
  fx.innerHTML = "";
  delete fx.dataset.chore;
}

function finishChore() {
  const job = acting;
  acting = null;
  choreTimer = 0;
  if (!job) return;
  const plot = plotAt(job.x, job.y);
  if (job.id === "till") {
    plot.tilled = true;
    const rain = rainingNow();
    plot.watered = rain;
    setStatus(rain
      ? "Soil turned. The rain watered it, so a seed planted here finishes in half the time."
      : "Soil turned. Plant a seed. Watering is optional and halves the grow time.");
  } else if (job.id === "plant") {
    const crop = CROPS[job.seed];
    plot.crop = job.seed;
    plot.progress = 0;
    if (rainingNow()) plot.watered = true;
    log(`Planted ${crop.singular}.`);
    setStatus(plot.watered
      ? `Planted ${crop.singular}. It's watered, so it finishes in half the time.`
      : `Planted ${crop.singular}. It grows either way. Water once to halve the time until harvest.`);
  } else if (job.id === "water") {
    plot.watered = true;
    setStatus(plot.crop ? "Watered for the rest of its growth. That halves the time left." : "Watered soil. It dries within the hour if nothing is planted.");
  } else if (job.id === "harvest") {
    const crop = CROPS[job.seed];
    state.goods[job.seed] += 1;
    noteHarvest(job.seed, 1);
    plot.crop = null;
    plot.progress = 0;
    plot.watered = false;
    plot.tilled = false;
    log(`Harvested 1 ${crop.singular}.`);
    setStatus(`Harvested 1 ${crop.singular}. Sell it on the market when the price suits you.`);
  }
  hideChoreFx();
  save();
  paint();
}

function startChore(id, x, y) {
  if (acting) return;
  const plot = plotAt(x, y);
  if (!plot) return;
  const job = { id, x, y, seed: null, label: "Working…" };
  if (id === "till") {
    job.label = "Tilling…";
    if (plot.crop) {
      setStatus("A crop is already growing there.");
      paint();
      return;
    }
    if (plot.tilled) {
      setStatus("That plot is already tilled.");
      paint();
      return;
    }
  } else if (id === "water") {
    job.label = "Watering…";
    if (!plot.tilled) {
      setStatus("Till that plot with the hoe before you water it.");
      paint();
      return;
    }
    if (plot.watered) {
      setStatus("That plot is already watered.");
      paint();
      return;
    }
    if (state.water <= 0) {
      setStatus("The can is empty. Fill it at the well in the bottom left.");
      paint();
      return;
    }
    state.water -= 1;
  } else if (id === "plant") {
    const seed = state.selectedSeed;
    const crop = CROPS[seed];
    job.label = "Planting…";
    job.seed = seed;
    if (plot.crop) {
      setStatus(`${CROPS[plot.crop].name} is already planted there.`);
      paint();
      return;
    }
    if (!plot.tilled) {
      setStatus("Till the plot with the hoe before you plant.");
      paint();
      return;
    }
    if (state.seeds[seed] <= 0) {
      setStatus(`No ${crop.singular} seeds. Buy them at Trailer Supply.`);
      paint();
      return;
    }
    state.seeds[seed] -= 1;
  } else if (id === "harvest") {
    if (!plot.crop || !isReady(plot)) return;
    job.label = "Harvesting…";
    job.seed = plot.crop;
  } else {
    return;
  }
  faceTile(x, y);
  cancelWalk();
  walking = false;
  acting = job;
  showChoreFx(id, x, y);
  paint();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  choreTimer = window.setTimeout(finishChore, reduce ? 0 : CHORE_MS);
}

function nextAction(plot) {
  if (plot.crop && isReady(plot)) return { id: "harvest", label: `Harvest ${CROPS[plot.crop].name}` };
  const tool = state.tool;
  if (tool === "hoe" && !plot.crop && !plot.tilled) return { id: "till", label: "Till" };
  if (tool === "water" && plot.tilled && !plot.watered) return { id: "water", label: "Water" };
  if (tool !== "hoe" && tool !== "water" && plot.tilled && !plot.crop) {
    return { id: "plant", label: `Plant ${CROPS[state.selectedSeed].name}` };
  }
  if (plot.crop) {
    const left = hoursLeft(plot);
    const hint = plot.watered ? " Watered until harvest." : " Select the can to water it.";
    return {
      id: "wait",
      label: `${left} hour${left === 1 ? "" : "s"} left`,
      disabled: true,
      detail: `${CROPS[plot.crop].name} needs ${left} more hour${left === 1 ? "" : "s"}.${hint}`,
    };
  }
  if (!plot.tilled) {
    return { id: "wait", label: "Hoe", disabled: true, detail: "Select the hoe to till this plot." };
  }
  return { id: "wait", label: "Seed", disabled: true, detail: "Select a seed to plant." };
}

function offerHere() {
  if (state.place === "farm" && !state.city && state.player.x === 16 && state.player.y <= 1) {
    const short = state.gold < STOCK_PRICE;
    return {
      kind: "gate",
      x: 16,
      y: 1,
      action: short
        ? { id: "unlock-city", label: "City 1,000g", disabled: true, detail: "The road into town costs 1,000g." }
        : { id: "unlock-city", label: "City 1,000g" },
    };
  }
  if (state.place === "farm" && !state.orchard && state.player.x === 16 && state.player.y >= MAP_ROWS - 2) {
    const short = state.gold < ORCHARD_PRICE;
    return {
      kind: "gate",
      x: 16,
      y: MAP_ROWS - 2,
      action: short
        ? { id: "unlock-orchard", label: "Orchard 20,000g", disabled: true, detail: "The orchard costs 20,000g." }
        : { id: "unlock-orchard", label: "Orchard 20,000g" },
    };
  }
  if (state.place === "city") {
    const roles = ["exchange", "monsango", "hq", "bakery", "cafe", "library", "bank", "chapel", "station", "market"];
    const spots = roles.map((role) => nearbyRole([role])).filter(Boolean);
    spots.sort((a, b) => a.distance - b.distance);
    const spot = spots[0];
    if (!spot) return null;
    const live = { hq: "Farmer's HQ", monsango: "Monsango", exchange: "Stock Market" };
    if (live[spot.role]) {
      return { kind: spot.role, x: spot.x, y: spot.y, action: { id: spot.role, label: live[spot.role] } };
    }
    const building = cityBuilding(spot.x, spot.y);
    const name = building ? building.name : "Closed";
    return {
      kind: spot.role,
      x: spot.x,
      y: spot.y,
      action: { id: "closed", label: `${name}\nNothing to do here`, disabled: true, detail: "Nothing to do here." },
    };
  }
  if (state.place === "orchard") {
    const shop = nearbyRole(["shop"]);
    if (shop) return { kind: "shop", x: shop.x, y: shop.y, action: { id: "shop", label: "Trailer Supply" } };
    return null;
  }
  const plot = nearbyPlot();
  if (plot) return { kind: "plot", x: plot.x, y: plot.y, action: nextAction(plotAt(plot.x, plot.y)) };
  const shop = nearbyRole(["shop"]);
  if (shop) return { kind: "shop", x: shop.x, y: shop.y, action: { id: "shop", label: "Trailer Supply" } };
  const well = nearbyRole(["well"]);
  if (well) {
    const capacity = canCapacity(state.canLevel);
    const full = state.water >= capacity;
    return {
      kind: "well",
      x: well.x,
      y: well.y,
      action: full
        ? { id: "fill", label: "Can full", disabled: true, detail: "The watering can is already full." }
        : { id: "fill", label: "Fill can" },
    };
  }
  const home = nearbyRole(["bed", "house"]);
  if (home) {
    return { kind: "house", x: home.x, y: home.y, action: { id: "wardrobe", label: "Home" } };
  }
  return null;
}

function doOffer() {
  if (acting) return;
  const offer = offerHere();
  if (!offer) {
    setStatus("Walk onto a plot. Till it, plant a seed, then water it.");
    paint();
    return;
  }
  if (offer.action.disabled) {
    setStatus(offer.action.detail);
    paint();
    return;
  }
  if (offer.action.id === "monsango") {
    openMonsango();
    return;
  }
  if (offer.action.id === "hq") {
    openHq();
    return;
  }
  if (offer.action.id === "shop") {
    openShop();
    return;
  }
  if (offer.action.id === "market") {
    openMarket("tab");
    return;
  }
  if (offer.action.id === "exchange") {
    openMarket("exchange");
    return;
  }
  if (offer.action.id === "unlock-city") {
    unlockCity();
    return;
  }
  if (offer.action.id === "unlock-orchard") {
    unlockOrchard();
    return;
  }
  if (offer.action.id === "wardrobe") {
    openWardrobe();
    return;
  }
  if (offer.action.id === "fill") {
    const capacity = canCapacity(state.canLevel);
    state.water = capacity;
    setStatus(`Filled the watering can. That's enough for ${capacity} plots.`);
    save();
    paint();
    return;
  }
  startChore(offer.action.id, offer.x, offer.y);
}

function walkGoal(tx, ty, event) {
  const margin = 16;
  if (walkable(tx, ty)) {
    let localX = (tx + 0.5) * TILE;
    let localY = (ty + 0.62) * TILE;
    if (event) {
      const rect = $("farm-grid").getBoundingClientRect();
      localX = ((event.clientX - rect.left) / rect.width) * MAP_COLS * TILE;
      localY = ((event.clientY - rect.top) / rect.height) * MAP_ROWS * TILE;
    }
    return {
      x: Math.min((tx + 1) * TILE - margin, Math.max(tx * TILE + margin, localX)),
      y: Math.min((ty + 1) * TILE - margin, Math.max(ty * TILE + margin, localY)),
    };
  }
  const spot = feet();
  let best = null;
  let bestD = Infinity;
  for (let y = ty - 1; y <= ty + 1; y += 1) {
    for (let x = tx - 1; x <= tx + 1; x += 1) {
      if (!walkable(x, y)) continue;
      const gx = (x + 0.5) * TILE;
      const gy = (y + 0.62) * TILE;
      const distance = (gx - spot.x) ** 2 + (gy - spot.y) ** 2;
      if (distance < bestD) {
        bestD = distance;
        best = { x: gx, y: gy };
      }
    }
  }
  return best;
}

function paintBuild() {
  tiles.forEach((tile) => {
    const x = Number(tile.dataset.x);
    const y = Number(tile.dataset.y);
    let picked = false;
    if (buildMode && buildPick && state.place !== "city") {
      if (buildPick.kind === "well") picked = roleAt(x, y) === "well";
      if (buildPick.kind === "plot") {
        const plot = state.plots[buildPick.index];
        picked = Boolean(plot) && plot.x === x && plot.y === y;
      }
    }
    tile.classList.toggle("picked", picked);
  });
}

function relocateJobs(moves) {
  [acting, ...handJobs].forEach((job) => {
    if (!job) return;
    const move = moves.find((item) => item.fromX === job.x && item.fromY === job.y);
    if (!move) return;
    job.x = move.toX;
    job.y = move.toY;
  });
}

function feetOn(x, y) {
  const tile = tileAtPixel(feet().x, feet().y);
  return tile.x === x && tile.y === y;
}

function handOn(x, y) {
  return state.hands.some((hand) => {
    const tile = tileAtPixel(hand.px + BODY.ox, hand.py + BODY.oy);
    return tile.x === x && tile.y === y;
  });
}

function canDrop(x, y) {
  return inBounds(x, y) && roleAt(x, y) === "grass";
}

function movableAt(x, y) {
  const plot = plotAt(x, y);
  if (plot && plot.owned) return { kind: "plot", index: state.plots.indexOf(plot) };
  if (roleAt(x, y) === "well") return { kind: "well" };
  return null;
}

function finishMove() {
  buildPick = null;
  save();
  paintPlace();
  paint();
}

function handleBuildClick(x, y) {
  const hit = movableAt(x, y);
  if (!buildPick) {
    if (hit) buildPick = hit;
    paint();
    return;
  }
  if (buildPick.kind === "plot") {
    const plot = state.plots[buildPick.index];
    if (!plot) {
      buildPick = null;
      paint();
      return;
    }
    if (plot.x === x && plot.y === y) {
      buildPick = null;
      paint();
      return;
    }
    const other = plotAt(x, y);
    if (other && other !== plot) {
      const ax = plot.x;
      const ay = plot.y;
      relocateJobs([
        { fromX: ax, fromY: ay, toX: other.x, toY: other.y },
        { fromX: other.x, fromY: other.y, toX: ax, toY: ay },
      ]);
      plot.x = other.x;
      plot.y = other.y;
      other.x = ax;
      other.y = ay;
      finishMove();
      return;
    }
    if (hit) {
      buildPick = hit;
      paint();
      return;
    }
    if (canDrop(x, y)) {
      relocateJobs([{ fromX: plot.x, fromY: plot.y, toX: x, toY: y }]);
      plot.x = x;
      plot.y = y;
      finishMove();
    }
    return;
  }
  if (state.well.x === x && state.well.y === y) {
    buildPick = null;
    paint();
    return;
  }
  if (hit) {
    buildPick = hit;
    paint();
    return;
  }
  const occupant = plotAt(x, y);
  if (occupant && !occupant.owned && !feetOn(x, y) && !handOn(x, y)) {
    occupant.x = state.well.x;
    occupant.y = state.well.y;
    state.well = { x, y };
    finishMove();
    return;
  }
  if (canDrop(x, y) && !feetOn(x, y) && !handOn(x, y)) {
    state.well = { x, y };
    finishMove();
  }
}

function toggleBuild() {
  if (!state.hammer || acting || state.place !== "farm") return;
  buildMode = !buildMode;
  buildPick = null;
  cancelWalk();
  held.clear();
  paint();
}

function buyHammer() {
  if (fineOwed()) return;
  if (state.hammer) return;
  if (state.gold < HAMMER_PRICE) {
    setStatus(`A hammer costs ${HAMMER_PRICE}g.`);
    save();
    paint();
    return;
  }
  state.gold -= HAMMER_PRICE;
  state.hammer = true;
  log(`Bought a hammer for ${HAMMER_PRICE}g.`);
  setStatus("The hammer sits beside the toolbar. Press B or click it, then a plot or the well, then the new spot.");
  save();
  paint();
}

function plotClickAction(plot) {
  if (!plot || !plot.owned) return null;
  const action = nextAction(plot);
  if (!action || action.disabled) return null;
  if (action.id !== "till" && action.id !== "water" && action.id !== "plant" && action.id !== "harvest") return null;
  return action;
}

function clickTile(x, y, event) {
  if (buildMode) {
    if (!acting && state.place === "farm") handleBuildClick(x, y);
    return;
  }
  if (acting) return;
  if (state.place === "city") {
    const offer = offerHere();
    if (offer && !offer.action.disabled && roleAt(x, y) === offer.kind) {
      doOffer();
      return;
    }
    const goal = walkGoal(x, y, event);
    if (!goal) return;
    pendingChore = null;
    walkTarget = goal;
    return;
  }
  if (state.place === "orchard") {
    const offer = offerHere();
    if (offer && !offer.action.disabled && offer.kind === "shop" && roleAt(x, y) === "shop") {
      pendingChore = null;
      doOffer();
      return;
    }
    const goal = walkGoal(x, y, event);
    if (!goal) return;
    pendingChore = null;
    walkTarget = goal;
    return;
  }
  const offer = offerHere();
  const role = roleAt(x, y);
  const action = role === "field" ? plotClickAction(plotAt(x, y)) : null;
  if (offer && !offer.action.disabled) {
    const hit = (offer.kind === "plot" && offer.x === x && offer.y === y)
      || (offer.kind === "shop" && role === "shop")
      || (offer.kind === "house" && (role === "house" || role === "bed"))
      || (offer.kind === "gate" && x === 16 && (y <= 1 || y >= MAP_ROWS - 2));
    if (hit && (offer.kind !== "plot" || autoChoreOn(offer.action && offer.action.id))) {
      pendingChore = null;
      doOffer();
      return;
    }
  }
  const goal = walkGoal(x, y, event);
  if (!goal) {
    setStatus("You can't walk there.");
    paint();
    return;
  }
  pendingChore = action && autoChoreOn(action.id) ? { id: action.id, x, y } : null;
  walkTarget = goal;
}

function updateMovement(dt, now) {
  if (acting || shopOpen || wardrobeOpen || monsangoOpen || hqOpen || marketOpen || menuOpen || skipAskOpen || (state && state.ruin)) {
    if (walking) {
      walking = false;
      save();
      return true;
    }
    return false;
  }
  let dx = 0;
  let dy = 0;
  if (held.has("up")) dy -= 1;
  if (held.has("down")) dy += 1;
  if (held.has("left")) dx -= 1;
  if (held.has("right")) dx += 1;
  if (dx || dy) {
    cancelWalk();
    const length = Math.hypot(dx, dy);
    moveBy((dx / length) * WALK_SPEED * dt, (dy / length) * WALK_SPEED * dt);
    faceFromDelta(dx, dy);
    walking = true;
    if (now - moveSaveAt > 500) {
      save();
      moveSaveAt = now;
    }
    return true;
  }
  if (walkTarget) {
    const spot = feet();
    const vx = walkTarget.x - spot.x;
    const vy = walkTarget.y - spot.y;
    const length = Math.hypot(vx, vy);
    if (length < 4) {
      const chore = pendingChore;
      cancelWalk();
      walking = false;
      save();
      if (chore && feetOn(chore.x, chore.y)) {
        const plot = plotAt(chore.x, chore.y);
        const ready = plotClickAction(plot);
        if (ready && ready.id === chore.id) doOffer();
      }
      return true;
    }
    const step = Math.min(length, WALK_SPEED * dt);
    const before = state.player.px + state.player.py;
    moveBy((vx / length) * step, (vy / length) * step);
    faceFromDelta(vx, vy);
    walking = true;
    if (before === state.player.px + state.player.py) {
      cancelWalk();
      walking = false;
      setStatus("Something is in the way.");
      save();
      paint();
    } else if (now - moveSaveAt > 500) {
      save();
      moveSaveAt = now;
    }
    return true;
  }
  if (walking) {
    walking = false;
    save();
    return true;
  }
  return false;
}

function openWardrobe() {
  if (shopOpen) closeShop();
  if (monsangoOpen) closeMonsango();
  if (hqOpen) closeHq();
  if (marketOpen) closeMarket();
  wardrobeOpen = true;
  held.clear();
  cancelWalk();
  walking = false;
  $("wardrobe").hidden = false;
  paint();
}

function closeWardrobe() {
  if (!wardrobeOpen) return;
  wardrobeOpen = false;
  $("wardrobe").hidden = true;
}

function wearLook(id) {
  if (!FARMERS[id] || state.look === id) return;
  state.look = id;
  setStatus(id === "bright" ? "Changed into Jill." : "Changed into Jack.");
  save();
  paint();
}

function paintWardrobe() {
  document.querySelectorAll("#wardrobe .look-pick").forEach((button) => {
    button.classList.toggle("selected", button.dataset.look === farmerLook());
  });
}

function openShop() {
  if (wardrobeOpen) closeWardrobe();
  if (monsangoOpen) closeMonsango();
  if (hqOpen) closeHq();
  shopOpen = true;
  held.clear();
  cancelWalk();
  walking = false;
  $("shop").hidden = false;
  paint();
}

function closeShop() {
  if (!shopOpen) return;
  shopOpen = false;
  $("shop").hidden = true;
}

function openMonsango() {
  if (shopOpen) closeShop();
  if (wardrobeOpen) closeWardrobe();
  if (marketOpen) closeMarket();
  if (hqOpen) closeHq();
  monsangoOpen = true;
  held.clear();
  cancelWalk();
  walking = false;
  $("monsango").hidden = false;
  paint();
}

function closeMonsango() {
  if (!monsangoOpen) return;
  monsangoOpen = false;
  $("monsango").hidden = true;
}

function openHq() {
  if (shopOpen) closeShop();
  if (wardrobeOpen) closeWardrobe();
  if (monsangoOpen) closeMonsango();
  if (marketOpen) closeMarket();
  hqOpen = true;
  held.clear();
  cancelWalk();
  walking = false;
  $("hq").hidden = false;
  paint();
}

function closeHq() {
  if (!hqOpen) return;
  hqOpen = false;
  hqView = "active";
  $("hq").hidden = true;
}

function unlockOrchard() {
  if (state.orchard) {
    enterOrchard();
    return;
  }
  if (fineOwed()) return;
  if (state.gold < ORCHARD_PRICE) {
    setStatus("The orchard costs 20,000g.");
    paint();
    return;
  }
  state.gold -= ORCHARD_PRICE;
  state.orchard = true;
  log(`Opened the orchard for ${ORCHARD_PRICE}g.`);
  setStatus("The orchard is open.");
  save();
  enterOrchard();
}

function unlockCity() {
  if (state.city) {
    enterCity();
    return;
  }
  if (state.gold < STOCK_PRICE) {
    setStatus("The road into town costs 1,000g.");
    paint();
    return;
  }
  if (fineOwed()) return;
  state.gold -= STOCK_PRICE;
  state.city = true;
  state.stockMarket = true;
  ensureOffers();
  log(`Opened the road into town for ${STOCK_PRICE}g.`);
  setStatus("The road into town is open.");
  save();
  enterCity();
}

function unlockStock() {
  if (state.stockMarket) {
    openMarket("exchange");
    return;
  }
  unlockCity();
}

function openMarket(desk) {
  if (shopOpen) closeShop();
  if (wardrobeOpen) closeWardrobe();
  if (monsangoOpen) closeMonsango();
  if (hqOpen) closeHq();
  marketDesk = desk === "exchange" ? "exchange" : "tab";
  marketOpen = true;
  held.clear();
  cancelWalk();
  walking = false;
  hoverX = null;
  $("market").hidden = marketDesk !== "tab";
  $("exchange").hidden = marketDesk !== "exchange";
  paint();
  requestAnimationFrame(() => drawCharts());
}

function closeMarket() {
  if (!marketOpen) return;
  marketOpen = false;
  marketDesk = "tab";
  tabView = "prices";
  exchangeView = "prices";
  hoverX = null;
  $("market").hidden = true;
  $("exchange").hidden = true;
  document.querySelectorAll(".chart-tip").forEach((tip) => { tip.hidden = true; });
}

function toggleMarket() {
  if (marketOpen) closeMarket();
  else openMarket("tab");
}

function panPages(step) {
  const turn = (pages, current) => {
    const index = pages.indexOf(current);
    const from = index < 0 ? 0 : index;
    return pages[(from + step + pages.length) % pages.length];
  };
  if (hqOpen) hqView = turn(["active", "crew", "upgrades", "contracts", "history"], hqView);
  else if (marketDesk === "exchange") exchangeView = turn(["prices", "trades"], exchangeView);
  else tabView = turn(["prices", "quests", "settings"], tabView);
  paint();
}

function ownedCount() {
  return state.plots.reduce((count, plot) => count + (plot.owned ? 1 : 0), 0);
}

function nextPlotToBuy() {
  let best = null;
  for (let row = 0; row < FIELD.h; row += 1) {
    for (let col = 0; col < FIELD.w; col += 1) {
      const index = row * FIELD.w + col;
      if (state.plots[index].owned) continue;
      const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nextCol = col + dx;
        const nextRow = row + dy;
        return nextCol >= 0 && nextRow >= 0 && nextCol < FIELD.w && nextRow < FIELD.h
          && state.plots[nextRow * FIELD.w + nextCol].owned;
      });
      if (!touches) continue;
      const score = row * 100 + col;
      if (!best || score < best.score) best = { index, score };
    }
  }
  return best;
}

function buyPlot() {
  if (fineOwed()) return;
  const next = nextPlotToBuy();
  if (!next) return;
  if (state.gold < PLOT_PRICE) {
    setStatus(`Another plot costs ${PLOT_PRICE}g. Sell a harvest when you are short.`);
    save();
    paint();
    return;
  }
  state.gold -= PLOT_PRICE;
  state.plots[next.index].owned = true;
  log(`Bought a plot of land for ${PLOT_PRICE}g.`);
  setStatus("The fence moved out. Hoe the new soil before you plant.");
  save();
  paint();
}

function upgradeCan() {
  if (fineOwed()) return;
  const level = state.canLevel | 0;
  if (level >= CAN_UPGRADES) return;
  const cost = canUpgradeCost(level);
  if (state.gold < cost) {
    setStatus(`The next can upgrade costs ${cost}g.`);
    save();
    paint();
    return;
  }
  state.gold -= cost;
  state.canLevel = level + 1;
  state.water = Math.min(canCapacity(state.canLevel), state.water + CAN_UPGRADE_PLOTS);
  const capacity = canCapacity(state.canLevel);
  log(`Upgraded the watering can for ${cost}g. It now holds ${capacity} plots.`);
  setStatus(`The can holds ${capacity} plots.`);
  save();
  paint();
}

function upgradeHandCan() {
  if (fineOwed()) return;
  const level = state.handCanLevel | 0;
  if (level >= CAN_UPGRADES) return;
  const cost = canUpgradeCost(level);
  if (state.gold < cost) {
    setStatus(`The next farmhand can costs ${formatGold(cost)}.`);
    save();
    paint();
    return;
  }
  state.gold -= cost;
  state.handCanLevel = level + 1;
  const capacity = handCanCapacity(state.handCanLevel);
  state.hands.forEach((hand) => {
    hand.water = Math.min(capacity, (hand.water | 0) + 1);
  });
  log(`Upgraded the farmhand cans for ${formatGold(cost)}. Each holds ${capacity}.`);
  setStatus(`Each farmhand can holds ${capacity}.`);
  save();
  paint();
}

function upgradeHandSpeed() {
  if (fineOwed()) return;
  const level = state.handSpeedLevel | 0;
  if (level >= SPEED_UPGRADES) return;
  const cost = speedUpgradeCost(level);
  if (state.gold < cost) {
    setStatus(`The next farmhand speed upgrade costs ${formatGold(cost)}.`);
    save();
    paint();
    return;
  }
  state.gold -= cost;
  state.handSpeedLevel = level + 1;
  const bonus = speedBonus(state.handSpeedLevel);
  log(`Bought quicker farmhands for ${formatGold(cost)}. They walk ${bonus}% faster.`);
  setStatus(`Farmhands walk ${bonus}% faster.`);
  save();
  paint();
}

function buySprinkler() {
  if (fineOwed()) return;
  if (state.gold < SPRINKLER_PRICE) {
    setStatus(`A sprinkler costs ${SPRINKLER_PRICE}g.`);
    save();
    paint();
    return;
  }
  state.gold -= SPRINKLER_PRICE;
  state.sprinklers += 1;
  log(`Bought a sprinkler for ${SPRINKLER_PRICE}g.`);
  setStatus(`Sprinkler set. It waters ${SPRINKLER_PLOTS} plots each hour.`);
  save();
  paint();
}

function hireSeller() {
  if (fineOwed()) return;
  if (state.seller) return;
  if (state.gold < SELLER_PRICE) {
    setStatus(`The seller costs ${formatGold(SELLER_PRICE)}.`);
    paint();
    return;
  }
  state.gold -= SELLER_PRICE;
  state.seller = true;
  log(`Hired a seller for ${formatGold(SELLER_PRICE)}.`);
  const sold = runSeller();
  setStatus(sold || "Seller hired. He sells leftovers once the price hits your mark.");
  save();
  paint();
}

function fireSeller() {
  if (!state.seller) return;
  state.seller = false;
  log("The seller headed out.");
  setStatus("The seller headed out.");
  save();
  paint();
}

function hireBuyer() {
  if (fineOwed()) return;
  if (state.buyer) return;
  if (state.gold < BUYER_PRICE) {
    setStatus(`The buyer costs ${formatGold(BUYER_PRICE)}.`);
    paint();
    return;
  }
  state.gold -= BUYER_PRICE;
  state.buyer = true;
  log(`Hired a buyer for ${formatGold(BUYER_PRICE)}.`);
  const bought = runBuyer();
  setStatus(bought || "Buyer hired. He restocks each seed up to the number you set.");
  save();
  paint();
}

function fireBuyer() {
  if (!state.buyer) return;
  state.buyer = false;
  log("The buyer headed out.");
  setStatus("The buyer headed out.");
  save();
  paint();
}

function setBuyAt(id, raw) {
  if (!CROPS[id]) return;
  const goal = Math.round(Number(raw));
  if (!Number.isFinite(goal) || goal < 0 || goal > 999) return;
  state.buyAt[id] = goal;
  const bought = runBuyer();
  if (bought) setStatus(bought);
  save();
  paint();
}

function seedSellDefault(id) {
  return Math.min(999, Math.max(1, CROPS[id].seedPrice * 2));
}

function noteFirstSeedBuy(id) {
  if (!CROPS[id] || state.sellTouched[id]) return;
  state.sellAt[id] = seedSellDefault(id);
  state.sellTouched[id] = true;
}

function setSellPrice(id, raw) {
  if (!CROPS[id]) return;
  const ask = Math.round(Number(raw));
  if (!Number.isFinite(ask) || ask < 1 || ask > 999) return;
  state.sellAt[id] = ask;
  state.sellTouched[id] = true;
  const sold = runSeller();
  if (sold) setStatus(sold);
  save();
  paint();
}

function nextHandCost() {
  return FARMHAND_PRICE * (state.hands.length + 1);
}

function hireFarmhand() {
  if (state.hands.length > 0) {
    setStatus("More farmhands are hired at Farmer's HQ in town.");
    paint();
    return;
  }
  const cost = addFarmhand();
  if (!cost) {
    paint();
    return;
  }
  log(`Hired a farmhand for ${cost}g.`);
  setStatus("Farmhand hired. He walks the field and works one chore at a time.");
  save();
  paint();
}

function addFarmhand() {
  if (fineOwed()) return 0;
  if (state.hands.length >= MAX_HANDS) {
    setStatus(`The crew is full at ${MAX_HANDS} farmhands.`);
    return 0;
  }
  const cost = nextHandCost();
  if (state.gold < cost) {
    setStatus(`The next farmhand costs ${cost}g, then ${FARMHAND_WAGE}g each morning.`);
    return 0;
  }
  state.gold -= cost;
  state.hands.push(spawnHand(state.hands.length));
  state.handPaid = true;
  syncCrew();
  return cost;
}

function dismissFarmhand(index) {
  if (!state.hands[index]) return;
  hideHandFx(index);
  state.hands.splice(index, 1);
  handJobs.splice(index, 1);
  syncCrew();
  hideHandFx();
  log(state.hands.length ? "A farmhand headed home." : "The farmhand headed out.");
  setStatus(state.hands.length
    ? `${state.hands.length} farmhand${state.hands.length === 1 ? "" : "s"} still on the crew.`
    : "Farmhand dismissed. The morning wage stops.");
  save();
  paint();
}

function selectSeed(id) {
  if (!CROPS[id]) return;
  state.selectedSeed = id;
  state.marketCrop = id;
  state.tool = "seed";
}

function useToolKey(code) {
  const pick = TOOL_KEYS[code];
  if (!pick) return false;
  applyToolSlot(pick);
  return true;
}

function toolSlotIndex() {
  return TOOL_SLOTS.findIndex((slot) => (
    slot.tool === "seed"
      ? state.tool === "seed" && state.selectedSeed === slot.seed
      : state.tool === slot.tool
  ));
}

function applyToolSlot(slot) {
  if (buildMode) {
    buildMode = false;
    buildPick = null;
  }
  if (slot.tool === "seed") {
    selectSeed(slot.seed);
    setStatus(`Next planting is ${CROPS[slot.seed].name}.`);
  } else {
    state.tool = slot.tool;
    setStatus(slot.tool === "hoe" ? "Hoe selected." : "Watering can selected.");
  }
  save();
  paint();
}

let wheelCarry = 0;

function scrollHotbar(event) {
  if (!state || state.ruin || menuOpen || skipAskOpen || shopOpen || wardrobeOpen || monsangoOpen || hqOpen || marketOpen) return;
  if (state.place !== "farm") return;
  const target = event.target;
  if (target && target.closest && target.closest("input, textarea")) return;
  event.preventDefault();
  const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
  if (!pixels) return;
  wheelCarry += pixels;
  if (Math.abs(wheelCarry) < 40) return;
  const dir = wheelCarry > 0 ? 1 : -1;
  wheelCarry = 0;
  const index = toolSlotIndex();
  const from = index < 0 ? 0 : index;
  applyToolSlot(TOOL_SLOTS[(from + dir + TOOL_SLOTS.length) % TOOL_SLOTS.length]);
}

function buySeed(id, qty = 1) {
  if (fineOwed()) return;
  const crop = CROPS[id];
  const count = Math.max(1, qty | 0);
  const cost = crop.seedPrice * count;
  if (state.gold < cost) {
    log(`${count} ${crop.singular} seed${count === 1 ? "" : "s"} cost ${cost}g.`);
    save();
    paint();
    return;
  }
  state.gold -= cost;
  state.seeds[id] += count;
  noteFirstSeedBuy(id);
  selectSeed(id);
  log(`Bought ${count} ${crop.singular} seed${count === 1 ? "" : "s"} for ${cost}g.`);
  setStatus(`Bought ${count} ${crop.singular} seed${count === 1 ? "" : "s"}. Walk onto tilled soil to plant.`);
  save();
  paint();
}

function emptyBasis() {
  const basis = {};
  ORDER.forEach((id) => {
    basis[id] = { qty: 0, cost: 0 };
  });
  return basis;
}

function cleanShorts(saved) {
  const shorts = {};
  ORDER.forEach((id) => {
    const book = saved && saved[id] ? saved[id] : {};
    const qty = Math.max(0, Math.round(book.qty) || 0);
    shorts[id] = { qty, proceeds: qty ? Math.max(0, Math.round(book.proceeds) || 0) : 0 };
  });
  return shorts;
}

function settleShorts() {
  if (!state || !state.shorts || state.ruin) return false;
  const open = ORDER.some((id) => state.shorts[id] && state.shorts[id].qty > 0);
  if (!open || netWorth() >= 0) return false;
  let cost = 0;
  ORDER.forEach((id) => {
    const qty = state.shorts[id] && state.shorts[id].qty ? state.shorts[id].qty : 0;
    if (qty > 0) cost += Math.round(qty * state.stockPrices[id]);
    state.shorts[id] = { qty: 0, proceeds: 0 };
  });
  state.gold -= cost;
  ruin("shorts");
  return true;
}

function ruin(reason) {
  if (!state || state.ruin) return;
  state.ruin = reason === "wages" ? "wages" : "shorts";
  const line = state.ruin === "wages"
    ? "The farm is broke. Wages took your gold below zero."
    : "The farm is broke. A short drove your net worth below zero.";
  log(line);
  setStatus(line);
  save();
  showRuin();
}

function showRuin() {
  const node = $("ruin");
  if (!node) return;
  if (!state || (!state.ruin && state.gold >= 0) || menuOpen) {
    node.hidden = true;
    return;
  }
  if (!state.ruin) state.ruin = state.gold < 0 ? "wages" : "shorts";
  $("ruin-copy").textContent = state.ruin === "wages"
    ? "Morning wages took your gold below zero."
    : "A short drove your net worth below zero.";
  if (shopOpen) closeShop();
  if (wardrobeOpen) closeWardrobe();
  if (monsangoOpen) closeMonsango();
  if (hqOpen) closeHq();
  if (marketOpen) closeMarket();
  node.hidden = false;
}

function replayBasis(trades, saved, goods, apart) {
  const fresh = !saved || typeof saved !== "object";
  const basis = emptyBasis();
  if (fresh) {
    [...trades].reverse().forEach((trade) => {
      const book = basis[trade.crop];
      if (!book) return;
      if (trade.side === "buy") {
        book.qty += trade.qty;
        book.cost += trade.gold;
      } else if (book.qty > 0) {
        const take = Math.min(trade.qty, book.qty);
        const avg = book.cost / book.qty;
        book.qty -= take;
        book.cost -= avg * take;
      }
    });
  } else {
    ORDER.forEach((id) => {
      const book = saved[id] || {};
      basis[id].qty = Math.max(0, Math.round(book.qty) || 0);
      basis[id].cost = Math.max(0, Math.round(book.cost) || 0);
    });
  }
  if (!apart) {
    ORDER.forEach((id) => {
      const book = basis[id];
      const held = Math.max(0, goods[id] | 0);
      if (book.qty > held) {
        const avg = book.qty ? book.cost / book.qty : 0;
        book.qty = held;
        book.cost = avg * held;
      }
    });
  }
  ORDER.forEach((id) => {
    const book = basis[id];
    book.qty = Math.max(0, Math.round(book.qty));
    book.cost = book.qty ? Math.max(0, Math.round(book.cost)) : 0;
  });
  return basis;
}

function addBasis(id, qty, cost) {
  const book = state.basis[id];
  book.qty += qty;
  book.cost += cost;
}

function releaseBasis(id, qty) {
  const book = state.basis[id];
  const take = Math.min(qty, book.qty);
  if (take <= 0) return;
  const avg = book.cost / book.qty;
  book.qty -= take;
  book.cost = Math.max(0, Math.round(book.cost - avg * take));
  if (book.qty === 0) book.cost = 0;
}

function isMarketTrade(trade) {
  if (!trade || !CROPS[trade.crop]) return false;
  const side = trade.side;
  if (side !== "buy" && side !== "sell" && side !== "short" && side !== "cover") return false;
  if (trade.book === "exchange") return trade.qty > 0;
  return side !== "short" && side !== "cover" && trade.qty > 0 && trade.qty % 100 === 0;
}

function recordTrade(side, id, qty, gold) {
  if (!Array.isArray(state.trades)) state.trades = [];
  state.trades.unshift({
    book: "exchange",
    side,
    crop: id,
    qty,
    gold,
    day: state.day,
    hour: state.hour,
  });
  state.trades.length = Math.min(state.trades.length, 40);
}

function paintTrades() {
  const root = $("exchange");
  if (!root) return;
  const list = root.querySelector(".trade-list");
  const empty = root.querySelector(".trade-empty");
  const trades = (Array.isArray(state.trades) ? state.trades : []).filter(isMarketTrade);
  let bought = 0;
  let sold = 0;
  trades.forEach((trade) => {
    if (trade.side === "buy" || trade.side === "cover") bought += trade.gold;
    else sold += trade.gold;
  });
  const net = sold - bought;
  root.querySelector(".trade-bought").textContent = formatGold(bought);
  root.querySelector(".trade-sold").textContent = formatGold(sold);
  const netNode = root.querySelector(".trade-net");
  netNode.textContent = `${net > 0 ? "+" : ""}${formatGold(net)}`;
  netNode.className = `trade-net ${net > 0 ? "up" : net < 0 ? "down" : ""}`;
  empty.hidden = trades.length > 0;
  list.innerHTML = trades.map((trade) => {
    const name = TICKERS[trade.crop] || CROPS[trade.crop].name;
    const spent = trade.side === "buy" || trade.side === "cover";
    const verb = { buy: "Bought", sell: "Sold", short: "Shorted", cover: "Covered" }[trade.side];
    return `<div class="trade-row"><div><strong>${verb} ${trade.qty} ${name}</strong><span>Day ${trade.day} · ${formatHour(trade.hour)}</span></div><b class="${spent ? "down" : "up"}">${spent ? "−" : "+"}${formatGold(trade.gold)}</b></div>`;
  }).join("");
}

function paintQuestBook() {
  const list = $("quest-list");
  if (questPick === null || questPick < 0 || questPick >= QUESTS.length) {
    questPick = state.quest < QUESTS.length ? state.quest : QUESTS.length - 1;
  }
  list.innerHTML = questGroups().map((group) => {
    const activeHere = group.items.some((item) => item.index === state.quest);
    const open = questBlocksSet.has(group.id) ? questBlocksOpen.has(group.id) : activeHere;
    const done = group.items.filter((item) => item.index < state.quest).length;
    const status = done === group.items.length ? "Complete" : done > 0 || activeHere ? "In progress" : "Not started";
    const statusClass = done === group.items.length ? "complete" : done > 0 || activeHere ? "working" : "waiting";
    const picks = group.items.map(({ quest, index }) => {
      const stateName = index < state.quest ? "done" : index === state.quest ? "active" : "later";
      const selected = index === questPick ? " selected" : "";
      return `<button type="button" class="quest-pick ${stateName}${selected}" data-quest="${index}">${quest.title}</button>`;
    }).join("");
    return `<section class="quest-group${open ? " open" : ""}">
      <button type="button" class="quest-block" data-block="${group.id}" aria-expanded="${open ? "true" : "false"}">
        <span>${group.name}</span>
        <b class="${statusClass}">${status}</b>
      </button>
      <div class="quest-group-list"${open ? "" : " hidden"}>${picks}</div>
    </section>`;
  }).join("");
  const quest = QUESTS[questPick];
  const doneQuest = questPick < state.quest;
  $("quest-detail").classList.toggle("complete", doneQuest);
  const label = doneQuest ? "Complete" : questPick === state.quest ? "Active" : "Up next";
  $("quest-detail-status").textContent = label;
  $("quest-detail-title").textContent = quest.title;
  $("quest-detail-text").textContent = quest.guide || quest.text;
  $("quest-detail-reward").textContent = `${quest.reward}g`;
}

function addShort(id, qty, proceeds) {
  const book = state.shorts[id];
  book.qty += qty;
  book.proceeds += proceeds;
}

function releaseShort(id, qty) {
  const book = state.shorts[id];
  const take = Math.min(qty, book.qty);
  if (take <= 0) return;
  const avg = book.proceeds / book.qty;
  book.qty -= take;
  book.proceeds = Math.max(0, Math.round(book.proceeds - avg * take));
  if (book.qty === 0) book.proceeds = 0;
}

function buyGoods() {
  if (fineOwed()) return;
  if (marketDesk !== "exchange" || !state.stockMarket) return;
  const id = state.marketCrop;
  const ticker = TICKERS[id];
  const qty = readQty();
  const price = state.stockPrices[id];
  const cost = Math.round(qty * price);
  if (state.gold < cost) {
    log(`Not enough gold for ${qty} ${ticker}.`);
    save();
    paint();
    return;
  }
  const shorted = (state.shorts[id] && state.shorts[id].qty) || 0;
  const cover = Math.min(qty, shorted);
  const buy = qty - cover;
  const coverCost = cover > 0 ? (buy > 0 ? Math.round(cover * price) : cost) : 0;
  state.gold -= cost;
  if (cover > 0) {
    releaseShort(id, cover);
    recordTrade("cover", id, cover, coverCost);
  }
  if (buy > 0) {
    addBasis(id, buy, cost - coverCost);
    recordTrade("buy", id, buy, cost - coverCost);
  }
  const left = state.shorts[id].qty;
  const held = state.basis[id].qty;
  if (left > 0) log(`Bought ${qty} ${ticker} for ${cost}g. You are short ${left}.`);
  else if (cover > 0 && held > 0) log(`Bought ${qty} ${ticker} for ${cost}g. You hold ${held}.`);
  else if (cover > 0) log(`Bought ${qty} ${ticker} for ${cost}g. Position is flat.`);
  else log(`Bought ${qty} ${ticker} for ${cost}g.`);
  save();
  paint();
}

function sellGoods(all) {
  const id = state.marketCrop;
  const crop = CROPS[id];
  if (marketDesk === "exchange") {
    if (all) {
      flattenPosition();
      return;
    }
    const ticker = TICKERS[id];
    const held = (state.basis[id] && state.basis[id].qty) || 0;
    const qty = readQty();
    const price = state.stockPrices[id];
    const credit = Math.round(qty * price);
    const sold = Math.min(qty, held);
    const opening = qty - sold;
    const soldGold = sold > 0 ? (opening > 0 ? Math.round(sold * price) : credit) : 0;
    if (sold > 0) {
      releaseBasis(id, sold);
      recordTrade("sell", id, sold, soldGold);
    }
    if (opening > 0) {
      addShort(id, opening, credit - soldGold);
      recordTrade("short", id, opening, credit - soldGold);
    }
    state.gold += credit;
    const shorted = state.shorts[id].qty;
    if (shorted > 0) log(`Sold ${qty} ${ticker} for ${credit}g. You are short ${shorted}.`);
    else log(`Sold ${qty} ${ticker} for ${credit}g.`);
    save();
    paint();
    return;
  }
  const owned = state.goods[id];
  const qty = all ? owned : 1;
  if (owned < 1 || qty < 1) {
    log(`No ${crop.plural} to sell.`);
    save();
    paint();
    return;
  }
  if (!all && qty > owned) {
    log(`You only have ${owned} ${noun(crop, owned)}.`);
    save();
    paint();
    return;
  }
  const sale = takePayment(state, id, qty);
  log(`Sold ${sale.sold} ${noun(crop, sale.sold)} for ${sale.payout}g.`);
  save();
  paint();
}

function flattenPosition() {
  if (marketDesk !== "exchange" || !state.stockMarket) return;
  const id = state.marketCrop;
  const ticker = TICKERS[id];
  const held = (state.basis[id] && state.basis[id].qty) || 0;
  const shorted = (state.shorts[id] && state.shorts[id].qty) || 0;
  if (held < 1 && shorted < 1) {
    log(`No ${ticker} position to flatten.`);
    save();
    paint();
    return;
  }
  const price = state.stockPrices[id];
  if (shorted > 0) {
    if (fineOwed()) return;
    const cost = Math.round(shorted * price);
    if (state.gold < cost) {
      log(`Not enough gold to flatten ${shorted} ${ticker}.`);
      save();
      paint();
      return;
    }
    state.gold -= cost;
    releaseShort(id, shorted);
    recordTrade("cover", id, shorted, cost);
    log(`Flattened ${ticker}. Covered ${shorted} for ${cost}g.`);
    save();
    paint();
    return;
  }
  const payout = Math.round(held * price);
  releaseBasis(id, held);
  state.gold += payout;
  recordTrade("sell", id, held, payout);
  log(`Flattened ${ticker}. Sold ${held} for ${payout}g.`);
  save();
  paint();
}

function drawChart(canvas = $(marketDesk === "exchange" ? "exchange-chart" : "chart"), cropId = state.marketCrop, compact = false) {
  if (!canvas) return;
  const crop = CROPS[cropId];
  if (!crop) return;
  const stock = Boolean(canvas.closest && canvas.closest("#exchange"));
  const series = stock ? state.stockHistory[cropId] : state.history[cropId];
  const label = stock ? TICKERS[cropId] : crop.name;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < 20 || height < 20 || !marketOpen) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const pad = compact ? { l: 32, r: 8, t: 10, b: 18 } : { l: 46, r: 14, t: 16, b: 28 };
  const showUsual = compact || marketDesk === "exchange";
  let lo = Math.min(...series);
  let hi = Math.max(...series);
  if (showUsual) {
    lo = Math.min(lo, crop.mean);
    hi = Math.max(hi, crop.mean);
  }
  const gutter = Math.max((hi - lo) * 0.18, crop.mean * 0.06);
  lo -= gutter;
  hi += gutter;

  const lineColor = compact ? "#f0c56a" : crop.color;
  ctx.fillStyle = compact ? "#1a1612" : "#fffaf0";
  ctx.fillRect(0, 0, width, height);
  ctx.font = compact ? "11px Segoe UI, sans-serif" : "12px Segoe UI, sans-serif";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1;

  const yAt = (value) => pad.t + (1 - (value - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const xAt = (index) => {
    if (series.length === 1) return pad.l;
    return pad.l + (index / (series.length - 1)) * (width - pad.l - pad.r);
  };

  const steps = compact ? 2 : 4;
  for (let i = 0; i <= steps; i += 1) {
    const value = lo + ((hi - lo) * i) / steps;
    const y = yAt(value);
    ctx.strokeStyle = compact ? "rgba(246, 237, 216, 0.12)" : "rgba(90, 70, 45, 0.12)";
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(width - pad.r, y);
    ctx.stroke();
    ctx.fillStyle = compact ? "#cbbba6" : "#7a6a55";
    ctx.textAlign = "right";
    ctx.fillText(value.toFixed(0), pad.l - 6, y);
  }

  const meanY = yAt(crop.mean);
  if (showUsual) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = compact ? "rgba(240, 197, 106, 0.45)" : "rgba(120, 90, 40, 0.75)";
    ctx.beginPath();
    ctx.moveTo(pad.l, meanY);
    ctx.lineTo(width - pad.r, meanY);
    ctx.stroke();
    ctx.restore();
    if (!compact) {
      ctx.fillStyle = "#7a5a32";
      ctx.textAlign = "right";
      ctx.fillText("Fair Value", width - pad.r, Math.max(pad.t + 8, meanY - 8));
    }
  }

  ctx.beginPath();
  series.forEach((value, index) => {
    const x = xAt(index);
    const y = yAt(value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(xAt(series.length - 1), height - pad.b);
  ctx.lineTo(xAt(0), height - pad.b);
  ctx.closePath();
  ctx.globalAlpha = compact ? 0.16 : 0.14;
  ctx.fillStyle = lineColor;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  series.forEach((value, index) => {
    const x = xAt(index);
    const y = yAt(value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2.25;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  const lastX = xAt(series.length - 1);
  const lastY = yAt(series[series.length - 1]);
  const dot = compact ? 5.5 : 4.5;
  ctx.beginPath();
  ctx.arc(lastX, lastY, dot, 0, Math.PI * 2);
  if (compact) {
    const coin = ctx.createRadialGradient(lastX - 1.4, lastY - 1.6, 0.6, lastX, lastY, dot);
    coin.addColorStop(0, "#ffe7a8");
    coin.addColorStop(0.55, "#e0a322");
    coin.addColorStop(1, "#a56b12");
    ctx.fillStyle = coin;
  } else {
    ctx.fillStyle = crop.color;
  }
  ctx.fill();
  ctx.lineWidth = compact ? 1 : 2;
  ctx.strokeStyle = compact ? "rgba(90, 50, 10, 0.55)" : "#fffaf0";
  ctx.stroke();

  if (!compact) {
    ctx.fillStyle = "#7a6a55";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillText("7 days ago", pad.l, height - 8);
    ctx.textAlign = "right";
    ctx.fillText("now", width - pad.r, height - 8);
  }

  chartGeoms.set(canvas, { pad, width, height, lo, hi, series });
  canvas.setAttribute(
    "aria-label",
    showUsual
      ? `${label} over the last 7 days. Now ${Math.round(series[series.length - 1])} gold. Fair Value ${crop.mean} gold.`
      : `${label} over the last 7 days. Now ${Math.round(series[series.length - 1])} gold.`
  );
  positionTip();
}

function drawCharts() {
  if (!marketOpen) return;
  if (marketDesk === "exchange" && exchangeView === "prices") {
    document.querySelectorAll("#exchange .price-chart").forEach((canvas) => {
      drawChart(canvas, canvas.dataset.crop, true);
    });
  }
}

function positionTip() {
  const canvas = hoverChart;
  const tip = canvas && canvas.parentElement.querySelector(".chart-tip");
  const geom = canvas && chartGeoms.get(canvas);
  if (!tip || hoverX === null || !geom || !marketOpen) {
    if (tip) tip.hidden = true;
    return;
  }
  const { pad, width, height, lo, hi, series } = geom;
  const inner = width - pad.l - pad.r;
  const t = (hoverX - pad.l) / inner;
  if (t < 0 || t > 1) {
    tip.hidden = true;
    return;
  }
  const index = Math.round(t * (series.length - 1));
  const value = series[index];
  const hoursAgo = series.length - 1 - index;
  tip.hidden = false;
  tip.textContent = `${hoursAgo === 0 ? "Now" : `${hoursAgo}h ago`} · ${Math.round(value)}g`;
  const y = pad.t + (1 - (value - lo) / (hi - lo)) * (height - pad.t - pad.b);
  tip.style.left = `${Math.min(width - 90, Math.max(8, hoverX + 12))}px`;
  tip.style.top = `${Math.max(8, y - 28)}px`;
}

function plotKind(plot) {
  if (!plot || !plot.crop) return { kind: "none", html: "", ready: false };
  const ready = isReady(plot);
  const ratio = plot.progress / growthGoal(CROPS[plot.crop]);
  let kind = ready ? `${plot.crop}Ready` : ratio >= 0.45 ? plot.crop : "sprout";
  const src = ready ? READY_ART[kind] : ratio >= 0.45 ? GROW_ART[plot.crop] : "";
  const html = src
    ? `<img class="crop-art" src="${src}" alt="">`
    : (PLANTS[kind] || SPROUT);
  if (src) kind = `${kind}-png`;
  return { kind, html, ready };
}

function fieldClass(x, y, plot) {
  if (!plot.owned) {
    const n = (x * 3 + y * 5) % 4;
    return `tile field unowned yard n${n}`;
  }
  const parts = ["tile", "field"];
  const ownedAt = (tx, ty) => {
    if (roleAt(tx, ty) !== "field") return false;
    const other = plotAt(tx, ty);
    return Boolean(other && other.owned);
  };
  if (!ownedAt(x, y - 1)) parts.push("edge-n");
  if (!ownedAt(x, y + 1)) parts.push("edge-s");
  if (!ownedAt(x - 1, y)) parts.push("edge-w");
  if (!ownedAt(x + 1, y)) parts.push("edge-e");
  if (plot.tilled) parts.push("tilled");
  if (plot.watered) parts.push("watered");
  if (isReady(plot)) parts.push("ready");
  if (acting && acting.x === x && acting.y === y) parts.push(acting.id);
  const offer = offerHere();
  if (offer && offer.kind === "plot" && offer.x === x && offer.y === y) parts.push("near");
  return parts.join(" ");
}

function paintMap() {
  tiles.forEach((tile) => {
    const x = Number(tile.dataset.x);
    const y = Number(tile.dataset.y);
    if (roleAt(x, y) !== "field") return;
    const plot = plotAt(x, y);
    const nextClass = fieldClass(x, y, plot);
    if (tile.className !== nextClass) tile.className = nextClass;
    const icon = tile.querySelector(".crop-icon");
    const label = tile.querySelector(".plot-label");
    if (!plot.owned) {
      label.textContent = "";
      tile.setAttribute("aria-label", "Open ground. Buy the next plot at Trailer Supply.");
      if (icon.dataset.kind !== "none") {
        icon.dataset.kind = "none";
        icon.innerHTML = "";
      }
      return;
    }
    let kind = "none";
    let html = "";
    if (!plot.crop) {
      label.textContent = "";
      tile.setAttribute("aria-label", plot.tilled ? "Tilled plot" : "Empty garden plot");
    } else {
      const crop = CROPS[plot.crop];
      const art = plotKind(plot);
      kind = art.kind;
      html = art.html;
      const hours = hoursLeft(plot);
      label.textContent = "";
      tile.setAttribute(
        "aria-label",
        art.ready ? `${crop.name} ready to harvest` : `${crop.name}, ${hours} hour${hours === 1 ? "" : "s"} left`
      );
    }
    if (icon.dataset.kind !== kind) {
      icon.dataset.kind = kind;
      icon.innerHTML = html;
    }
  });
  paintGuide();
  paintCropTip();
  paintPlayer();
}

let cropTipTile = null;

function guideMarks() {
  if (!state || state.place !== "farm" || state.ruin || state.quest > 6) return { tools: [], tiles: [] };
  const owned = state.plots.filter((plot) => plot.owned);
  const spot = (plot) => [plot.x, plot.y];
  if (state.quest === 0) {
    return { tools: ["hoe"], tiles: owned.filter((plot) => !plot.tilled && !plot.crop).map(spot) };
  }
  if (state.quest === 1) {
    return { tools: ["wheat"], tiles: owned.filter((plot) => plot.tilled && !plot.crop).map(spot) };
  }
  if (state.quest === 2) {
    if (state.water < 1) return { tools: [], tiles: [[state.well.x, state.well.y]] };
    return {
      tools: ["water"],
      tiles: owned.filter((plot) => (plot.tilled || plot.crop) && !plot.watered && !isReady(plot)).map(spot),
    };
  }
  if (state.quest === 3) return { tools: [], tiles: owned.filter(isReady).map(spot) };
  if (state.quest === 4) return { tools: [], tiles: [] };
  if (state.quest === 5) return { tools: [], tiles: [], box: "shop" };
  const seed = ["carrot", "tomato", "cotton"].find((id) => state.seeds[id] > 0);
  if (!seed) return { tools: [], tiles: [[19, 5], [19, 6]] };
  return { tools: [seed], tiles: owned.filter((plot) => !plot.crop).map(spot) };
}

function paintGuide() {
  const marks = guideMarks();
  const toolSet = new Set(marks.tools);
  let nearest = "";
  let nearestDist = Infinity;
  marks.tiles.forEach(([x, y]) => {
    const dist = (x - state.player.x) ** 2 + (y - state.player.y) ** 2;
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = `${x},${y}`;
    }
  });
  const tileSet = new Set(marks.tiles.map(([x, y]) => `${x},${y}`));
  document.querySelectorAll("#tool-bar [data-tool]").forEach((button) => {
    const id = button.dataset.tool === "seed" ? button.dataset.seed : button.dataset.tool;
    button.classList.toggle("guide", toolSet.has(id));
  });
  document.querySelectorAll("#farm-grid .tile").forEach((tile) => {
    const key = `${tile.dataset.x},${tile.dataset.y}`;
    tile.classList.toggle("guide", tileSet.has(key));
    tile.classList.toggle("guide-arrow", key === nearest && nearest !== "");
  });
  document.querySelectorAll(".prop.shop-prop").forEach((prop) => {
    prop.classList.toggle("guide-box", marks.box === "shop");
  });
  const card = $("quest");
  const guiding = Boolean(state && state.place === "farm" && !state.ruin && state.quest <= 6);
  if (card) card.classList.toggle("guide", guiding);
  document.body.classList.toggle("guiding", guiding);
  document.body.classList.toggle("guide-shade", guiding && state.quest < 6);
}

function paintCropTip() {
  const tip = $("crop-tip");
  if (!tip) return;
  if (!state || state.place !== "farm") cropTipTile = null;
  if (!cropTipTile || !cropTipTile.isConnected) {
    tip.hidden = true;
    return;
  }
  const plot = plotAt(Number(cropTipTile.dataset.x), Number(cropTipTile.dataset.y));
  if (!plot || !plot.crop) {
    tip.hidden = true;
    return;
  }
  const ready = isReady(plot);
  const hours = hoursLeft(plot);
  const text = ready ? "Ready to harvest" : `${hours} hour${hours === 1 ? "" : "s"} left`;
  if (tip.textContent !== text) tip.textContent = text;
  tip.hidden = false;
  tip.style.transform = `translate(${cropTipTile.offsetLeft + cropTipTile.offsetWidth / 2}px, ${cropTipTile.offsetTop}px) translate(-50%, -115%)`;
}

function updateCamera() {
  const view = document.querySelector(".farm-scroll");
  const scene = $("farm-scene");
  if (!view || !scene || !state || !state.player) return;
  const focusX = state.player.px + BODY.ox;
  const focusY = state.player.py + BODY.oy - 16;
  const shift = (focus, viewSize, mapSize) => {
    if (mapSize <= viewSize) return Math.round((viewSize - mapSize) / 2);
    const edge = Math.max(0, Math.min(mapSize - viewSize, focus - viewSize / 2));
    return Math.round(-edge);
  };
  const x = shift(focusX, view.clientWidth, MAP_COLS * TILE);
  const y = shift(focusY, view.clientHeight, MAP_ROWS * TILE);
  scene.style.transform = `translate(${x}px, ${y}px)`;
}

function paintPlayer() {
  const player = $("player");
  const look = farmerLook();
  if (player.dataset.look !== look) {
    player.dataset.look = look;
    player.innerHTML = farmerMarkup();
  }
  player.dataset.facing = state.player.facing;
  player.classList.toggle("walking", walking && !acting);
  player.classList.toggle("acting", Boolean(acting));
  if (acting) player.dataset.chore = acting.id;
  else delete player.dataset.chore;
  player.style.transform = `translate(${state.player.px}px, ${state.player.py}px)`;
  updateCamera();
  paintOffer();
  paintHand();
}

function paintOffer() {
  const button = $("plot-action");
  if (!button) return;
  if (acting) {
    button.hidden = false;
    button.classList.add("waiting");
    if (button.textContent !== acting.label) button.textContent = acting.label;
    button.style.transform = `translate(${acting.x * TILE + TILE / 2}px, ${acting.y * TILE}px) translate(-50%, -115%)`;
    return;
  }
  if (shopOpen || marketOpen || monsangoOpen || hqOpen || wardrobeOpen) {
    button.hidden = true;
    return;
  }
  const offer = offerHere();
  document.querySelectorAll(".tile.near").forEach((tile) => {
    const same = offer && offer.kind === "plot" && Number(tile.dataset.x) === offer.x && Number(tile.dataset.y) === offer.y;
    if (!same) tile.classList.remove("near");
  });
  if (offer && offer.kind === "plot") {
    const tile = document.querySelector(`.tile[data-x="${offer.x}"][data-y="${offer.y}"]`);
    if (tile) tile.classList.add("near");
  }
  if (!offer || marketOpen) {
    button.hidden = true;
    return;
  }
  button.hidden = false;
  button.classList.toggle("waiting", Boolean(offer.action.disabled));
  const label = offerPrompt(offer.action);
  if (button.textContent !== label) button.textContent = label;
  button.style.transform = `translate(${offer.x * TILE + TILE / 2}px, ${offer.y * TILE}px) translate(-50%, -115%)`;
}

function offerPrompt(action) {
  if (action.disabled) return action.label;
  const enter = ["shop", "monsango", "hq", "exchange", "wardrobe", "market"];
  if (enter.includes(action.id)) return `${action.label}\n(Press Space to Enter)`;
  if (action.id === "unlock-city") return "Press Space to open the city for 1,000g";
  if (action.id === "unlock-orchard") return "Press Space to open the orchard for 20,000g";
  if (action.id === "fill") return "Press Space to fill the can";
  return `Press Space to ${action.label}`;
}

function storedToggle(key) {
  try {
    const own = localStorage.getItem(key);
    if (own === "0" || own === "1") return own === "1";
    return localStorage.getItem("farmers-market-click-work") !== "0";
  } catch (error) {
    return true;
  }
}

function autoTillOn() {
  return storedToggle("farmers-market-auto-till");
}

function autoPlantOn() {
  return storedToggle("farmers-market-auto-plant");
}

function autoChoreOn(id) {
  if (id === "till") return autoTillOn();
  if (id === "plant") return autoPlantOn();
  return false;
}

function setStoredToggle(key, on, box) {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch (error) {
    if (box) box.checked = true;
  }
}

function trackQuestsOn() {
  try {
    return localStorage.getItem("farmers-market-track-quests") !== "0";
  } catch (error) {
    return true;
  }
}

function setTrackQuests(on) {
  try {
    localStorage.setItem("farmers-market-track-quests", on ? "1" : "0");
  } catch (error) {
    return;
  }
  const box = $("track-quests");
  if (box) box.checked = on;
  setStatus(on ? "Quests are showing. Press V to hide them." : "Quests hidden. Press V to show them.");
  paint();
}

function toggleTrackQuests() {
  setTrackQuests(!trackQuestsOn());
}

function showHudOn() {
  try {
    return localStorage.getItem("farmers-market-show-hud") !== "0";
  } catch (error) {
    return true;
  }
}

function paintMenu() {
  const button = $("menu-continue");
  button.disabled = !hasSave;
  button.textContent = hasSave ? `Continue · Day ${state.day}` : "Continue";
}

function showMenuPage(notes) {
  $("menu-home").hidden = notes;
  $("menu-notes-card").hidden = !notes;
}

function openMenu() {
  menuOpen = true;
  held.clear();
  cancelWalk();
  walking = false;
  if (shopOpen) closeShop();
  if (wardrobeOpen) closeWardrobe();
  if (monsangoOpen) closeMonsango();
  if (hqOpen) closeHq();
  if (marketOpen) closeMarket();
  closeSkipAsk();
  closeNewAsk();
  if (hasSave) save();
  showMenuPage(false);
  $("menu").hidden = false;
  paintMenu();
}

function closeMenu() {
  menuOpen = false;
  $("menu").hidden = true;
}

function startNewGame(skipConfirm) {
  if (skipConfirm !== true && hasSave) {
    openNewAsk();
    return;
  }
  closeNewAsk();
  if (choreTimer) window.clearTimeout(choreTimer);
  choreTimer = 0;
  acting = null;
  handJobs = [];
  hideChoreFx();
  hideHandFx();
  state = createNewState();
  hasSave = true;
  buildMode = false;
  buildPick = null;
  const ruinCard = $("ruin");
  if (ruinCard) ruinCard.hidden = true;
  bindWorld(state);
  if (shopOpen) closeShop();
  if (monsangoOpen) closeMonsango();
  if (hqOpen) closeHq();
  if (marketOpen) closeMarket();
  statusText = "Walk onto a plot. Space does whatever that soil needs next.";
  accumulator = 0;
  hoverX = null;
  save();
  closeMenu();
  paintPlace();
  openWardrobe();
}

function fieldSnapshot() {
  const rows = {};
  ORDER.forEach((id) => {
    rows[id] = { growing: 0, ready: 0 };
  });
  const tally = { owned: 0, ready: 0, growing: 0, dry: 0, tilled: 0, rows };
  state.plots.forEach((plot) => {
    if (!plot.owned) return;
    tally.owned += 1;
    if (plot.crop && isReady(plot)) {
      tally.ready += 1;
      rows[plot.crop].ready += 1;
    } else if (plot.crop) {
      tally.growing += 1;
      rows[plot.crop].growing += 1;
      if (!plot.watered) tally.dry += 1;
    } else if (plot.tilled) {
      tally.tilled += 1;
    }
  });
  return tally;
}

function contractStatusRow() {
  const rows = (state.contracts || []).map((job) => {
    const crop = CROPS[job.crop];
    const left = Math.max(0, job.due - state.day);
    const when = left === 1 ? "1 morning left" : `${left} mornings left`;
    return `<div class="hq-row"><span>Contract</span><b>${crop.name} ${barnOf(job.crop)}/${job.qty} · ${when}</b></div>`;
  });
  if (state.debt > 0) rows.push(`<div class="hq-row"><span>Fine owed</span><b>${formatGold(state.debt)}</b></div>`);
  return rows.join("");
}

function paintContracts() {
  const page = $("hq-contracts");
  if (!page || !state) return;
  ensureOffers();
  const debt = state.debt > 0
    ? `<section class="hq-panel"><h3>Fine</h3><div class="hq-row"><span>${formatGold(state.debt)} still owed. Wages still come out each morning.</span><button type="button" id="hq-pay-debt"${state.gold > 0 ? "" : " disabled"}>Pay</button></div></section>`
    : "";
  const open = state.contracts || [];
  const full = open.length >= 4;
  const jobs = open.map((job, index) => {
    const crop = CROPS[job.crop];
    const have = barnOf(job.crop);
    const left = Math.max(0, job.due - state.day);
    const ready = have >= job.qty;
    return `<article class="contract-card">
      <h3>${crop.name}</h3>
      <p>${have} of ${job.qty} ${noun(crop, job.qty)} in the barn. Due the morning of day ${job.due}. ${left} morning${left === 1 ? "" : "s"} left.</p>
      <p class="muted">A watered ${crop.singular} takes ${crop.growHours} hours. Pay ${formatGold(contractPayout(job))}. Fine ${formatGold(job.fine)}.</p>
      <button type="button" data-deliver="${index}"${ready ? "" : " disabled"}>Turn in</button>
    </article>`;
  }).join("");
  const offers = (state.offers || []).map((offer, index) => {
    const crop = CROPS[offer.crop];
    return `<article class="contract-card">
      <h3>${crop.name}</h3>
      <p>${offer.qty} ${noun(crop, offer.qty)} in ${offer.mornings} mornings.</p>
      <p class="muted">A watered ${crop.singular} takes ${crop.growHours} hours. Pay ${formatGold(offer.pay)}. Fine ${formatGold(offer.fine)}.</p>
      <button type="button" data-sign="${index}"${state.debt > 0 || full ? " disabled" : ""}>Sign</button>
    </article>`;
  }).join("");
  const html = debt + jobs + (offers || `<p class="muted">No contracts posted.</p>`);
  if (page.dataset.view === html) return;
  page.dataset.view = html;
  page.innerHTML = html;
}

function paintHq() {
  const board = $("hq-field");
  const yieldBox = $("hq-yield");
  const hire = $("hq-hire");
  const fire = $("hq-fire");
  if (!board || !yieldBox || !hire || !fire) return;
  const pages = ["active", "crew", "upgrades", "contracts", "history"];
  const view = pages.includes(hqView) ? hqView : "active";
  $("hq-active").hidden = view !== "active";
  $("hq-crew").hidden = view !== "crew";
  $("hq-history").hidden = view !== "history";
  const upgradePage = $("hq-upgrades");
  if (upgradePage) upgradePage.hidden = view !== "upgrades";
  const contractPage = $("hq-contracts");
  if (contractPage) contractPage.hidden = view !== "contracts";
  $("hq-tab-active").classList.toggle("active", view === "active");
  $("hq-tab-crew").classList.toggle("active", view === "crew");
  $("hq-tab-history").classList.toggle("active", view === "history");
  const upgradeTab = $("hq-tab-upgrades");
  if (upgradeTab) upgradeTab.classList.toggle("active", view === "upgrades");
  const contractTab = $("hq-tab-contracts");
  if (contractTab) contractTab.classList.toggle("active", view === "contracts");
  const tally = fieldSnapshot();
  const nextLand = nextPlotToBuy();
  const buyLabel = nextLand ? `Buy ${PLOT_PRICE}g` : "Full";
  const crew = state.hands.length;
  const bill = wageBill();
  const wage = bill.hands;
  const lines = [
    ["Ready to harvest", tally.ready],
    ["Growing", tally.dry ? `${tally.growing} (${tally.dry} still dry)` : tally.growing],
    ["Tilled and empty", tally.tilled],
    ["Total daily wages", formatGold(bill.total)],
  ];
  board.innerHTML = `<div class="hq-row"><span>Owned plots</span><span class="hq-plot-buy"><b>${tally.owned} of ${PLOT_COUNT}</b><button type="button" id="hq-buy-plot"${nextLand && state.gold >= PLOT_PRICE && !(state.debt > 0) ? "" : " disabled"}>${buyLabel}</button></span></div>`
    + lines.map(([label, value]) => `<div class="hq-row"><span>${label}</span><b>${value}</b></div>`).join("")
    + contractStatusRow();
  const rankBox = $("hq-rank");
  if (rankBox && !rankDrag) {
    const list = state.cropRank || ORDER;
    const stockLine = (seeds, growing, ready, grown) => `${seeds} seed${seeds === 1 ? "" : "s"} · ${growing} growing · ${ready} ready · ${grown} grown`;
    rankBox.innerHTML = list.map((id, index) => {
      const row = tally.rows[id];
      const seeds = state.seeds[id] || 0;
      const grown = barnOf(id);
      const name = CROPS[id].name;
      return `<div class="rank-row" data-crop="${id}"><b>${index + 1}</b><span>${name}</span><em>${stockLine(seeds, row.growing, row.ready, grown)}</em><button type="button" class="rank-move" data-rank="up" data-crop="${id}" aria-label="Move ${name} up"${index === 0 ? " disabled" : ""}>↑</button><button type="button" class="rank-move" data-rank="down" data-crop="${id}" aria-label="Move ${name} down"${index === list.length - 1 ? " disabled" : ""}>↓</button></div>`;
    }).join("") + `<div class="hq-row"><span>Total</span><b>${stockLine(
      ORDER.reduce((sum, id) => sum + (state.seeds[id] || 0), 0),
      tally.growing,
      tally.ready,
      ORDER.reduce((sum, id) => sum + barnOf(id), 0)
    )}</b></div>`;
  }
  const harvested = ORDER.map((id) => ({ id, qty: state.harvested[id] || 0 }));
  const total = harvested.reduce((sum, row) => sum + row.qty, 0);
  $("hq-history-empty").hidden = total > 0;
  yieldBox.innerHTML = harvested.map((row) => (
    `<div class="hq-row"><span>${CROPS[row.id].name}</span><b>${row.qty} harvested</b></div>`
  )).join("") + `<div class="hq-row"><span>Total</span><b>${total} harvested</b></div>`;
  const nextCost = nextHandCost();
  $("hq-count").textContent = `${crew} farmhand${crew === 1 ? "" : "s"}`;
  const wages = $("hq-wages");
  if (wages) wages.textContent = `Daily wages ${formatGold(wage)}`;
  const wageTotal = $("hq-wage-total");
  if (wageTotal) wageTotal.textContent = `Total daily wages ${formatGold(bill.total)}`;
  const meta = $("hq-hire-meta");
  if (crew === 0) {
    meta.textContent = `${nextCost}g to hire, then ${FARMHAND_WAGE}g each morning. Each hire costs ${FARMHAND_PRICE}g more, up to ${MAX_HANDS}. Each can holds ${handCanCapacity(state.handCanLevel)} and refills at the well.`;
  } else if (state.handPaid) {
    const can = `Each can holds ${handCanCapacity(state.handCanLevel)} and refills at the well.`;
    meta.textContent = crew >= MAX_HANDS
      ? `Working. Morning wages ${wage}g. ${can}`
      : `Working. Morning wages ${wage}g. Next hire is ${nextCost}g. ${can}`;
  } else {
    meta.textContent = `Idle until morning. Wages are ${wage}g.`;
  }
  hire.textContent = crew >= MAX_HANDS ? "Full" : `Hire ${nextCost}g`;
  hire.disabled = crew >= MAX_HANDS || state.gold < nextCost || state.debt > 0;
  fire.disabled = crew < 1;
  const sellerHire = $("seller-hire");
  const sellerFire = $("seller-fire");
  const prices = $("seller-prices");
  if (!sellerHire || !sellerFire || !prices) return;
  $("seller-count").textContent = state.seller ? "Seller" : "No seller";
  $("seller-meta").textContent = state.seller
    ? "Watching the market. Leftovers sell when the price hits your mark."
    : `${formatGold(SELLER_PRICE)} to hire, then ${SELLER_WAGE}g each morning. He sells leftover crops and leaves every full hundred alone.`;
  sellerHire.textContent = state.seller ? "Hired" : `Hire ${formatGold(SELLER_PRICE)}`;
  sellerHire.disabled = state.seller || state.gold < SELLER_PRICE || state.debt > 0;
  sellerFire.disabled = !state.seller;
  const sellerWage = $("seller-wage");
  if (sellerWage) {
    sellerWage.hidden = !state.seller;
    sellerWage.textContent = `Daily wages ${formatGold(bill.seller)}`;
  }
  prices.hidden = !state.seller;
  ORDER.forEach((id) => {
    const now = $(`sell-now-${id}`);
    const input = $(`sell-at-${id}`);
    if (now) now.textContent = `now ${formatGold(state.prices[id])}`;
    if (input && document.activeElement !== input) input.value = String(state.sellAt[id]);
  });
  const buyerHire = $("buyer-hire");
  const buyerFire = $("buyer-fire");
  const keeps = $("buyer-keeps");
  if (buyerHire && buyerFire && keeps) {
    $("buyer-count").textContent = state.buyer ? "Buyer" : "No buyer";
    $("buyer-meta").textContent = state.buyer
      ? "Restocking seeds up to the number you set. He pays Trailer Supply prices."
      : `${formatGold(BUYER_PRICE)} to hire, then ${BUYER_WAGE}g each morning. He buys seeds up to a baseline for each crop.`;
    buyerHire.textContent = state.buyer ? "Hired" : `Hire ${formatGold(BUYER_PRICE)}`;
    buyerHire.disabled = state.buyer || state.gold < BUYER_PRICE || state.debt > 0;
    buyerFire.disabled = !state.buyer;
    const buyerWage = $("buyer-wage");
    if (buyerWage) {
      buyerWage.hidden = !state.buyer;
      buyerWage.textContent = `Daily wages ${formatGold(bill.buyer)}`;
    }
    keeps.hidden = !state.buyer;
    ORDER.forEach((id) => {
      const now = $(`buy-now-${id}`);
      const input = $(`buy-at-${id}`);
      const seeds = state.seeds[id] || 0;
      if (now) now.textContent = `${seeds} seed${seeds === 1 ? "" : "s"}`;
      if (input && document.activeElement !== input) input.value = String(state.buyAt[id]);
    });
  }
  paintUpgrades();
  paintContracts();
}

function paintUpgrades() {
  const canBtn = $("hq-upgrade-can");
  const canMeta = $("hq-can-meta");
  const speedBtn = $("hq-upgrade-speed");
  const speedMeta = $("hq-speed-meta");
  if (!canBtn || !canMeta || !speedBtn || !speedMeta) return;
  const blocked = state.debt > 0;
  const canLevel = state.handCanLevel | 0;
  const canNow = handCanCapacity(canLevel);
  if (canLevel >= CAN_UPGRADES) {
    canMeta.textContent = `Each can holds ${canNow}. Fully upgraded.`;
    canBtn.textContent = "Max";
    canBtn.disabled = true;
  } else {
    const nextHold = handCanCapacity(canLevel + 1);
    const nextCost = canUpgradeCost(canLevel);
    canMeta.textContent = `Each can holds ${canNow}. Next holds ${nextHold}. Upgrade ${canLevel + 1} of ${CAN_UPGRADES}.`;
    canBtn.textContent = formatGold(nextCost);
    canBtn.disabled = blocked || state.gold < nextCost;
  }
  const pace = state.handSpeedLevel | 0;
  if (pace >= SPEED_UPGRADES) {
    speedMeta.textContent = `Farmhands walk ${speedBonus(pace)}% faster. Fully upgraded.`;
    speedBtn.textContent = "Max";
    speedBtn.disabled = true;
  } else {
    const nextCost = speedUpgradeCost(pace);
    speedMeta.textContent = pace < 1
      ? `Normal pace. Next walks ${speedBonus(1)}% faster. Upgrade 1 of ${SPEED_UPGRADES}.`
      : `Farmhands walk ${speedBonus(pace)}% faster. Next is ${speedBonus(pace + 1)}%. Upgrade ${pace + 1} of ${SPEED_UPGRADES}.`;
    speedBtn.textContent = formatGold(nextCost);
    speedBtn.disabled = blocked || state.gold < nextCost;
  }
}

function advanceQuests() {
  if (!state || !Number.isInteger(state.quest)) return;
  let moved = false;
  while (state.quest < QUESTS.length && QUESTS[state.quest].done(state)) {
    const quest = QUESTS[state.quest];
    state.gold += quest.reward;
    state.quest += 1;
    log(`${quest.title} complete. +${quest.reward}g.`);
    setStatus(`${quest.title} complete. +${quest.reward}g.`);
    moved = true;
  }
  if (moved) save();
}

let skipAskOpen = false;
let newAskOpen = false;

function openNewAsk() {
  if (newAskOpen || !hasSave) return;
  newAskOpen = true;
  $("new-ask").hidden = false;
}

function closeNewAsk() {
  newAskOpen = false;
  const ask = $("new-ask");
  if (ask) ask.hidden = true;
}

function confirmNewGame() {
  if (!newAskOpen) return;
  startNewGame(true);
}

function openSkipAsk() {
  if (skipAskOpen || menuOpen || !state || state.ruin) return;
  if (!Number.isInteger(state.quest) || state.quest >= QUESTS.length) return;
  skipAskOpen = true;
  $("skip-ask").hidden = false;
}

function closeSkipAsk() {
  skipAskOpen = false;
  const ask = $("skip-ask");
  if (ask) ask.hidden = true;
}

function confirmSkipQuests() {
  if (!skipAskOpen || !state || state.quest >= QUESTS.length) {
    closeSkipAsk();
    return;
  }
  state.quest = QUESTS.length;
  log("Skipped the remaining quests.");
  setStatus("Skipped the remaining quests.");
  closeSkipAsk();
  save();
  paint();
}

const SKY_MARK = {
  clear: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="7" y="1" width="2" height="3" fill="#e2a322"/><rect x="7" y="12" width="2" height="3" fill="#e2a322"/><rect x="1" y="7" width="3" height="2" fill="#e2a322"/><rect x="12" y="7" width="3" height="2" fill="#e2a322"/><rect x="3" y="3" width="2" height="2" fill="#e2a322"/><rect x="11" y="3" width="2" height="2" fill="#e2a322"/><rect x="3" y="11" width="2" height="2" fill="#e2a322"/><rect x="11" y="11" width="2" height="2" fill="#e2a322"/><rect x="5" y="5" width="6" height="6" fill="#f0c56a"/></svg>`,
  moon: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="6" y="2" width="5" height="2" fill="#f6edd8"/><rect x="5" y="4" width="6" height="2" fill="#f6edd8"/><rect x="4" y="6" width="5" height="4" fill="#f6edd8"/><rect x="5" y="10" width="6" height="2" fill="#f6edd8"/><rect x="6" y="12" width="5" height="2" fill="#f6edd8"/><rect x="8" y="4" width="4" height="8" fill="#c9bfae"/></svg>`,
  rain: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="8" height="3" fill="#8aa4b8"/><rect x="3" y="5" width="10" height="3" fill="#d5e4ee"/><rect x="4" y="10" width="2" height="3" fill="#4a7fa8"/><rect x="8" y="11" width="2" height="3" fill="#4a7fa8"/><rect x="12" y="10" width="2" height="3" fill="#4a7fa8"/></svg>`,
  hail: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="2" width="8" height="3" fill="#8aa4b8"/><rect x="3" y="4" width="10" height="3" fill="#d5e4ee"/><rect x="4" y="9" width="3" height="3" fill="#f6edd8"/><rect x="9" y="10" width="3" height="3" fill="#f6edd8"/><rect x="6" y="13" width="2" height="2" fill="#d5dbe0"/></svg>`,
  pests: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="6" width="2" height="2" fill="#5c4632"/><rect x="12" y="6" width="2" height="2" fill="#5c4632"/><rect x="3" y="9" width="2" height="2" fill="#5c4632"/><rect x="11" y="9" width="2" height="2" fill="#5c4632"/><rect x="5" y="4" width="6" height="3" fill="#6b8f3a"/><rect x="4" y="7" width="8" height="4" fill="#3e2c1c"/><rect x="6" y="11" width="4" height="2" fill="#6b8f3a"/><rect x="6" y="5" width="1" height="1" fill="#f6edd8"/><rect x="9" y="5" width="1" height="1" fill="#f6edd8"/></svg>`,
  snow: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="8" height="3" fill="#d5e4ee"/><rect x="3" y="5" width="10" height="3" fill="#f6edd8"/><rect x="4" y="10" width="2" height="2" fill="#ffffff"/><rect x="8" y="11" width="2" height="2" fill="#ffffff"/><rect x="12" y="10" width="2" height="2" fill="#ffffff"/></svg>`,
};

function paint() {
  settleShorts();
  if (state.gold < 0 && !state.ruin) state.ruin = "wages";
  showRuin();
  advanceQuests();
  const night = state.hour < 6 || state.hour >= 20;
  const sky = state.weather && state.weather.day === state.day ? state.weather.id : "clear";
  const skyName = { clear: "Clear", rain: "Rain", hail: "Hail", snow: "Snow", pests: "Pests" }[sky] || "Clear";
  const markId = sky === "clear" && night ? "moon" : sky;
  document.body.classList.toggle("night", night);
  document.body.classList.toggle("hud-off", !showHudOn());
  $("when").textContent = `Day ${state.day} · ${formatHour(state.hour)}`;
  $("phase").textContent = sky === "clear"
    ? (night ? "Evening" : "Daylight")
    : `${night ? "Evening" : "Daylight"} · ${skyName}`;
  const mark = $("sky-mark");
  if (mark && mark.dataset.sky !== markId) {
    mark.dataset.sky = markId;
    mark.innerHTML = SKY_MARK[markId];
    mark.title = skyName;
    mark.setAttribute("aria-label", skyName);
  }
  const layer = $("weather");
  if (layer) {
    layer.hidden = sky === "clear" || sky === "pests";
    layer.dataset.sky = sky;
  }
  $("gold").textContent = formatGold(state.gold);
  $("exchange-gold").textContent = formatGold(state.gold);
  const can = $("can-pill");
  const capacity = canCapacity(state.canLevel);
  const canEmpty = state.water < 1;
  can.dataset.water = String(state.water);
  can.classList.toggle("empty", canEmpty);
  can.setAttribute("aria-label", canEmpty ? "Watering can empty. Refill at the well." : `Watering can, ${state.water} of ${capacity} plots`);
  $("can-count").textContent = canEmpty ? "Refill at the Well" : String(state.water);
  const drops = $("can-drops");
  if (drops.children.length !== capacity) {
    drops.innerHTML = Array.from({ length: capacity }, () => `<i class="can-drop"></i>`).join("");
  }
  drops.hidden = canEmpty;
  drops.querySelectorAll(".can-drop").forEach((drop, index) => {
    drop.classList.toggle("full", index < state.water);
  });
  const worth = `Net worth ${formatGold(netWorth())}`;
  $("net").textContent = worth;
  $("exchange-net").textContent = worth;
  const toolBar = $("tool-bar");
  toolBar.hidden = state.place !== "farm";
  toolBar.querySelectorAll("[data-tool]").forEach((button) => {
    const tool = button.dataset.tool;
    const on = !buildMode && (tool === "seed"
      ? state.tool === "seed" && button.dataset.seed === state.selectedSeed
      : state.tool === tool);
    button.classList.toggle("selected", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  });
  toolBar.querySelectorAll("[data-seed-count]").forEach((node) => {
    node.textContent = String(state.seeds[node.dataset.seedCount] || 0);
  });
  const questCard = $("quest");
  const quest = QUESTS[state.quest];
  questCard.hidden = !quest || !trackQuestsOn();
  if (quest) {
    $("quest-step").textContent = `${state.quest + 1} of ${QUESTS.length}`;
    $("quest-title").textContent = quest.title;
    $("quest-text").textContent = quest.text;
    $("quest-reward").textContent = `+${quest.reward}g`;
  }
  const landMeta = $("land-meta");
  const buyLand = $("buy-plot");
  const plotsOwned = ownedCount();
  const nextLand = nextPlotToBuy();
  landMeta.textContent = nextLand
    ? `Adds a square beside land you own. ${plotsOwned} of ${PLOT_COUNT}.`
    : `All ${PLOT_COUNT} plots are yours`;
  buyLand.textContent = nextLand ? `${PLOT_PRICE}g` : "Full";
  buyLand.disabled = !nextLand || state.gold < PLOT_PRICE;
  buyLand.setAttribute("aria-label", nextLand ? `Buy a plot of land for ${PLOT_PRICE} gold` : "The acre is fully yours");

  const canMeta = $("can-meta");
  const upgradeCanBtn = $("upgrade-can");
  const canLevel = state.canLevel | 0;
  const canNow = canCapacity(canLevel);
  if (canLevel >= CAN_UPGRADES) {
    canMeta.textContent = `Holds ${canNow} plots. Fully upgraded.`;
    upgradeCanBtn.textContent = "Max";
    upgradeCanBtn.disabled = true;
  } else {
    const nextHold = canCapacity(canLevel + 1);
    const nextCost = canUpgradeCost(canLevel);
    canMeta.textContent = `Holds ${canNow} plots. Next holds ${nextHold}. Upgrade ${canLevel + 1} of ${CAN_UPGRADES}.`;
    upgradeCanBtn.textContent = `${nextCost}g`;
    upgradeCanBtn.disabled = state.gold < nextCost;
  }

  const sprinklerMeta = $("sprinkler-meta");
  const buySprinklerBtn = $("buy-sprinkler");
  sprinklerMeta.textContent = state.sprinklers
    ? `${state.sprinklers} running. Each waters ${SPRINKLER_PLOTS} plots an hour.`
    : `Waters ${SPRINKLER_PLOTS} dry crops an hour, and does not use your can.`;
  buySprinklerBtn.textContent = `${SPRINKLER_PRICE}g`;
  buySprinklerBtn.disabled = state.gold < SPRINKLER_PRICE;

  const farmhandMeta = $("farmhand-meta");
  const hireBtn = $("hire-farmhand");
  const crew = state.hands.length;
  if (crew > 0) {
    const wage = crew * FARMHAND_WAGE;
    farmhandMeta.textContent = state.handPaid
      ? `${crew} on the crew. ${wage}g each morning. More hands are at Farmer's HQ.`
      : `Idle until morning. The crew needs ${wage}g to get back to work.`;
    hireBtn.textContent = "Hired";
    hireBtn.disabled = true;
  } else {
    const cost = nextHandCost();
    farmhandMeta.textContent = `Hire for ${cost}g. Needs ${FARMHAND_WAGE}g each morning. Once paid, he works one chore at a time. His can holds ${handCanCapacity(state.handCanLevel)} and refills at the well.`;
    hireBtn.textContent = `${cost}g`;
    hireBtn.disabled = state.gold < cost;
  }
  paintHq();
  paintWardrobe();

  const hammerMeta = $("hammer-meta");
  const buyHammerBtn = $("buy-hammer");
  const hammer = $("hammer");
  if (state.hammer) {
    hammerMeta.textContent = "Yours. It sits to the right of the toolbar. Press B or click it, then a plot or the well, then the new spot.";
    buyHammerBtn.textContent = "Owned";
    buyHammerBtn.disabled = true;
  } else {
    hammerMeta.textContent = "Move owned plots and the well, including onto unbought field tiles.";
    buyHammerBtn.textContent = `${HAMMER_PRICE}g`;
    buyHammerBtn.disabled = state.gold < HAMMER_PRICE;
  }
  hammer.hidden = !state.hammer || state.place !== "farm";
  hammer.classList.toggle("active", buildMode);
  hammer.setAttribute("aria-pressed", buildMode ? "true" : "false");
  document.body.classList.toggle("building", buildMode);
  const callout = $("build-callout");
  callout.hidden = !buildMode;
  if (buildMode) callout.textContent = "Build Mode";

  ORDER.forEach((id) => {
    const crop = CROPS[id];
    document.querySelectorAll(`.seed-card[data-seed="${id}"]`).forEach((card) => {
      const bulk = Boolean(card.closest("#monsango-seeds"));
      const count = bulk ? seedQty : 1;
      const cost = crop.seedPrice * count;
      card.classList.toggle("selected", state.selectedSeed === id);
      card.title = crop.note;
      const name = card.querySelector(".seed-copy strong");
      if (name) name.textContent = `${crop.name} ${crop.growHours}h`;
      const seedWord = state.seeds[id] === 1 ? "seed" : "seeds";
      const detail = bulk
        ? `${state.seeds[id]} ${seedWord} · ${crop.seedPrice}g`
        : cropStockLine(id);
      card.querySelector("[data-seed-meta]").textContent = detail;
      const buy = card.querySelector("[data-buy-seed]");
      buy.textContent = `${cost}g`;
      buy.disabled = state.gold < cost;
      buy.setAttribute("aria-label", `Buy ${count} ${crop.singular} seed${count === 1 ? "" : "s"} for ${cost} gold`);
    });

    document.querySelectorAll(`.tick[data-crop="${id}"]`).forEach((tick) => {
      tick.classList.toggle("active", state.marketCrop === id);
      tick.querySelector("[data-px]").textContent = `${state.prices[id]}g`;
      tick.querySelector("[data-tick-seeds]").textContent = String(state.seeds[id]);
      tick.querySelector("[data-tick-goods]").textContent = String(state.goods[id]);
    });
  });

  paintMap();
  paintBuild();

  const cropId = state.marketCrop;
  const crop = CROPS[cropId];
  const qty = readQty();
  const cost = Math.round(qty * state.prices[cropId]);
  const owned = state.goods[cropId];
  const allPayout = Math.round(owned * state.prices[cropId]);
  paintDesk($("market"), "tab", crop, cropId, qty, cost, owned, allPayout);
  paintDesk($("exchange"), "exchange", crop, cropId, qty, cost, owned, allPayout);
  paintTrades();
  paintQuestBook();
  document.querySelectorAll(".qty-picks button").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.qty) === readQty());
  });
  document.querySelectorAll("#seed-qty button").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.qty) === seedQty);
  });

  const showingPrices = marketOpen && marketDesk === "exchange" && exchangeView === "prices";
  if (showingPrices) {
    requestAnimationFrame(() => {
      const view = marketDesk === "exchange" ? exchangeView : tabView;
      if (marketOpen && view === "prices") drawCharts();
    });
  }
}

function paintDesk(root, desk, crop, cropId, qty, cost, owned, allPayout) {
  if (!root) return;
  const stock = desk === "exchange";
  const view = stock ? exchangeView : tabView;
  const showQuests = !stock && view === "quests";
  const showSettings = !stock && view === "settings";
  const showBook = stock && view === "trades";
  const showPrices = !showBook && !showQuests && !showSettings;
  const q = (sel) => root.querySelector(sel);
  q(".market-title").textContent = stock ? "Stock Market" : "Market";
  const blurb = q(".market-blurb");
  if (blurb) blurb.hidden = showQuests || showSettings;
  const prices = q(".market-layout");
  const bookPage = q(".trade-book");
  const quests = q(".quest-book");
  const settings = q(".market-settings");
  if (prices) prices.hidden = !showPrices;
  if (bookPage) bookPage.hidden = !showBook;
  if (quests) quests.hidden = !showQuests;
  if (settings) settings.hidden = !showSettings;
  const tabPrices = root.querySelector("[id$='tab-prices']");
  const tabTrades = root.querySelector("[id$='tab-trades']");
  const tabQuests = root.querySelector("[id$='tab-quests']");
  const tabSettings = root.querySelector("[id$='tab-settings']");
  if (tabPrices) tabPrices.classList.toggle("active", showPrices);
  if (tabTrades) tabTrades.classList.toggle("active", showBook);
  if (tabQuests) tabQuests.classList.toggle("active", showQuests);
  if (tabSettings) tabSettings.classList.toggle("active", showSettings);
  const autoTill = q("#auto-till");
  if (autoTill) autoTill.checked = autoTillOn();
  const autoPlant = q("#auto-plant");
  if (autoPlant) autoPlant.checked = autoPlantOn();
  const trackQuests = q("#track-quests");
  if (trackQuests) trackQuests.checked = trackQuestsOn();
  const showHud = q("#show-hud");
  if (showHud) showHud.checked = showHudOn();
  if (stock) {
    const lot = readQty();
    root.querySelectorAll(".quote").forEach((card) => {
      const id = card.dataset.crop;
      const item = CROPS[id];
      if (!item) return;
      const held = (state.basis[id] && state.basis[id].qty) || 0;
      const shortBook = (state.shorts && state.shorts[id]) || { qty: 0, proceeds: 0 };
      const shorted = shortBook.qty || 0;
      const price = state.stockPrices[id];
      const lotCost = Math.round(lot * price);
      card.classList.toggle("selected", id === state.marketCrop);
      card.querySelector(".trade-name").textContent = TICKERS[id];
      const priceNode = card.querySelector(".trade-price");
      priceNode.textContent = `${Math.round(price)}g`;
      priceNode.className = `trade-price ${stockDirection(id)}`;
      const pct = Math.round(((price - item.mean) / item.mean) * 100);
      const gap = Math.abs(pct) < 1 ? "At Fair Value" : pct > 0 ? `${pct}% above Fair Value` : `${Math.abs(pct)}% below Fair Value`;
      const position = shorted > 0 ? `short ${shorted}` : `you hold ${held}`;
      card.querySelector(".trade-meta").textContent = `${item.name} · ${gap} · ${position}`;
      const pnl = card.querySelector(".trade-pnl");
      const book = state.basis[id];
      if (shorted > 0) {
        const avg = Math.round(shortBook.proceeds / shorted);
        const open = Math.round(shortBook.proceeds - price * shorted);
        pnl.innerHTML = `<span>Short ${avg}g · ${shorted} shares</span><b class="${open > 0 ? "up" : open < 0 ? "down" : ""}">${open > 0 ? "+" : ""}${formatGold(open)}</b>`;
      } else if (!book || book.qty < 1) {
        pnl.innerHTML = `<span>Avg cost —</span><b>No open position</b>`;
      } else {
        const avg = Math.round(book.cost / book.qty);
        const open = Math.round(price * book.qty - book.cost);
        pnl.innerHTML = `<span>Avg cost ${avg}g · ${book.qty} shares</span><b class="${open > 0 ? "up" : open < 0 ? "down" : ""}">${open > 0 ? "+" : ""}${formatGold(open)}</b>`;
      }
      const buy = card.querySelector(".buy-btn");
      const sell = card.querySelector(".sell-btn");
      const flatten = card.querySelector(".flatten-btn");
      const open = shorted > 0 ? shorted : held;
      buy.textContent = `Buy ${formatGold(lotCost)}`;
      buy.disabled = state.gold < lotCost;
      sell.textContent = `Sell ${formatGold(lotCost)}`;
      sell.disabled = false;
      if (flatten) {
        flatten.textContent = open > 0 ? `Flatten ${open}` : "Flatten";
        flatten.disabled = open < 1 || (shorted > 0 && state.gold < Math.round(shorted * price));
      }
    });
    return;
  }
  root.querySelectorAll(".stall").forEach((card) => {
    const id = card.dataset.crop;
    const item = CROPS[id];
    if (!item) return;
    const held = state.goods[id];
    const payout = Math.round(held * state.prices[id]);
    card.querySelector(".trade-name").textContent = item.name;
    const priceNode = card.querySelector(".trade-price");
    priceNode.textContent = `${Math.round(state.prices[id])}g`;
    const gap = card.querySelector(".fmv");
    const pct = fairPercent(id);
    const tone = Math.abs(pct) < 1 ? "flat" : pct > 0 ? "up" : "down";
    priceNode.className = `trade-price ${tone}`;
    gap.className = `fmv ${tone}`;
    if (tone === "flat") gap.textContent = "0%";
    else if (tone === "up") gap.textContent = `+${pct}%`;
    else gap.textContent = `${pct}%`;
    card.querySelector(".trade-meta").textContent = cropStockLine(id);
    const sell = card.querySelector(".sell-btn");
    const sellAll = card.querySelector(".sell-all-btn");
    sell.textContent = "Sell 1";
    sell.disabled = held < 1;
    sellAll.textContent = held > 0 ? `Sell all ${held} · ${formatGold(payout)}` : "Sell all";
    sellAll.disabled = held < 1;
  });
}

function treeSrc(x, y) {
  const trees = ["art/tree.png?v=2", "art/tree-purple.png?v=1", "art/tree-orange.png?v=1"];
  return trees[(Math.floor(x / 3) + y) % 3];
}

function fillTile(tile, x, y) {
  const role = roleAt(x, y);
  tile.className = `tile ${role}`;
  tile.dataset.n = String((x * 3 + y * 5) % 4);
  tile.innerHTML = "";
  tile.removeAttribute("aria-label");
  if (state.place === "city") {
    const building = cityBuilding(x, y);
    if (building && x === building.x && y === building.y + building.h - 1) {
      const sprite = CITY_SPRITES[building.id];
      const art = sprite ? `<img src="${sprite}" alt="">` : (CITY_ART[building.id] || HOUSE);
      tile.innerHTML = `<span class="prop city-prop" style="--bw:${building.w};--bh:${building.h}">${art}</span>`;
    }
    if (CITY_LAMPS.some(([lx, ly]) => lx === x && ly === y)) {
      tile.insertAdjacentHTML("beforeend", `<span class="prop lamp-prop">${LAMP}</span>`);
    }
    if (building) tile.setAttribute("aria-label", building.name);
    return;
  }
  if (role === "field") {
    const edges = [];
    if (y === FIELD.y) edges.push("edge-n");
    if (y === FIELD.y + FIELD.h - 1) edges.push("edge-s");
    if (x === FIELD.x) edges.push("edge-w");
    if (x === FIELD.x + FIELD.w - 1) edges.push("edge-e");
    tile.className = `tile field ${edges.join(" ")}`;
    tile.innerHTML = `<span class="crop-icon"></span><span class="plot-label"></span>`;
  } else if (role === "stall") {
    tile.innerHTML = `<span class="prop stall-prop"><img src="art/stall.png?v=2" alt=""></span>`;
    tile.setAttribute("aria-label", "Market stall");
  } else if (role === "shop" && roleAt(x, y + 1) !== "shop") {
    tile.innerHTML = `<span class="prop shop-prop"><img src="art/trailer.png?v=2" alt=""></span>`;
    tile.setAttribute("aria-label", "Trailer Supply");
  } else if (role === "shop") {
    tile.setAttribute("aria-label", "Trailer Supply");
  } else if (role === "bed") {
    tile.innerHTML = `<span class="prop house-prop"><img src="art/house.png?v=2" alt=""></span>`;
    tile.setAttribute("aria-label", "Home door");
  } else if (role === "house") {
    tile.setAttribute("aria-label", "Home");
  } else if (role === "tree") {
    const sway = ((x * 3 + y) % 4) * 0.28;
    tile.innerHTML = `<span class="prop tree-prop"><span class="tree-wind" style="--sway:${sway}s"><img src="${treeSrc(x, y)}" alt=""></span></span>`;
    tile.setAttribute("aria-label", "Tree");
  } else if (role === "well") {
    tile.innerHTML = `<span class="prop well-prop"><img src="art/well.png?v=2" alt=""></span>`;
    tile.setAttribute("aria-label", "Well");
  } else if (role === "grass") {
    if (state.place === "farm") {
      const edge = y === 0 || y === MAP_ROWS - 1 || x === 0 || x === MAP_COLS - 1;
      tile.classList.add(edge ? "meadow" : "yard");
    }
  } else if (role === "path") {
    tile.classList.add("worn");
  }
  const soon = state.place === "orchard" ? orchardSoon(x, y) : "";
  if (soon) {
    tile.insertAdjacentHTML("beforeend", `<span class="prop soon-prop soon-${soon}"><img src="art/coming-soon.png?v=1" alt=""></span>`);
    tile.setAttribute("aria-label", "Coming soon");
  }
}

function scenePlace() {
  if (state.place === "city") return "city";
  if (state.place === "orchard") return "orchard";
  return "farm";
}

function paintPlace() {
  const scene = $("farm-scene");
  if (scene) scene.dataset.place = scenePlace();
  tiles.forEach((tile) => fillTile(tile, Number(tile.dataset.x), Number(tile.dataset.y)));
}

function buildWorld() {
  const grid = $("farm-grid");
  const scene = $("farm-scene");
  scene.style.setProperty("--cols", String(MAP_COLS));
  scene.style.setProperty("--rows", String(MAP_ROWS));
  scene.style.transform = "";
  scene.dataset.place = scenePlace();
  for (let y = 0; y < MAP_ROWS; y += 1) {
    for (let x = 0; x < MAP_COLS; x += 1) {
      const tile = document.createElement("div");
      tile.dataset.x = String(x);
      tile.dataset.y = String(y);
      fillTile(tile, x, y);
      grid.append(tile);
      tiles.push(tile);
    }
  }

  const player = document.createElement("div");
  player.id = "player";
  player.className = "player";
  player.innerHTML = farmerMarkup();
  scene.append(player);

  const hand = document.createElement("div");
  hand.id = "hand";
  hand.className = "player hand";
  hand.hidden = true;
  hand.innerHTML = handMarkup();
  scene.append(hand);

  const action = document.createElement("button");
  action.id = "plot-action";
  action.type = "button";
  action.className = "plot-action";
  action.hidden = true;
  scene.append(action);

  const fx = document.createElement("div");
  fx.id = "chore-fx";
  fx.className = "chore-fx";
  fx.hidden = true;
  scene.append(fx);

  const handFx = document.createElement("div");
  handFx.id = "hand-fx";
  handFx.className = "chore-fx";
  handFx.hidden = true;
  scene.append(handFx);

  const seeds = $("seeds");
  const bulkSeeds = $("monsango-seeds");
  ORDER.forEach((id) => {
    const crop = CROPS[id];
    [seeds, bulkSeeds].forEach((list) => {
      const card = document.createElement("div");
      card.className = "seed-card";
      card.dataset.seed = id;
      card.innerHTML = `
      <button type="button" class="seed-pick" data-pick="${id}">
        <span class="seed-ico"><img src="${READY_ART[`${id}Ready`]}" alt=""></span>
        <span class="seed-copy">
          <strong>${crop.name}</strong>
          <span class="seed-meta" data-seed-meta="${id}"></span>
        </span>
      </button>
      <button type="button" class="buy-seed" data-buy-seed="${id}">Buy</button>`;
      list.append(card);
    });

    const tickers = document.querySelectorAll(".ticker");
    tickers.forEach((ticker) => {
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "tick";
      tick.dataset.crop = id;
      tick.innerHTML = `
      <span class="tick-top"><span>${crop.name}</span></span>
      <span class="tick-px" data-px="${id}"></span>
      <span class="tick-hold">
        <span><em>Seed</em> <b data-tick-seeds="${id}">0</b></span>
        <span><em>Crop</em> <b data-tick-goods="${id}">0</b></span>
      </span>`;
      ticker.append(tick);
    });
  });
}

function onSeedListClick(event, qty) {
  const buy = event.target.closest("[data-buy-seed]");
  if (buy) {
    buySeed(buy.dataset.buySeed, qty);
    return;
  }
  const pick = event.target.closest("[data-pick]");
  if (!pick) return;
  selectSeed(pick.dataset.pick);
  setStatus(`Next planting is ${CROPS[state.selectedSeed].name}.`);
  save();
  paint();
}

function chooseTrade(button) {
  const id = button.dataset.crop;
  if (CROPS[id]) state.marketCrop = id;
}

function bind() {
  document.querySelectorAll(".buy-btn").forEach((button) => button.addEventListener("click", () => {
    chooseTrade(button);
    buyGoods();
  }));
  document.querySelectorAll(".sell-btn").forEach((button) => button.addEventListener("click", () => {
    chooseTrade(button);
    sellGoods(false);
  }));
  document.querySelectorAll(".sell-all-btn").forEach((button) => button.addEventListener("click", () => {
    chooseTrade(button);
    sellGoods(true);
  }));
  document.querySelectorAll(".flatten-btn").forEach((button) => button.addEventListener("click", () => {
    chooseTrade(button);
    flattenPosition();
  }));
  $("market-tab-prices").addEventListener("click", () => {
    tabView = "prices";
    paint();
  });
  $("market-tab-quests").addEventListener("click", () => {
    tabView = "quests";
    paint();
  });
  $("market-tab-settings").addEventListener("click", () => {
    tabView = "settings";
    paint();
  });
  $("exchange-tab-prices").addEventListener("click", () => {
    exchangeView = "prices";
    paint();
  });
  $("exchange-tab-trades").addEventListener("click", () => {
    exchangeView = "trades";
    paint();
  });
  $("quest-list").addEventListener("click", (event) => {
    const block = event.target.closest("[data-block]");
    if (block) {
      const id = block.dataset.block;
      const wasOpen = block.getAttribute("aria-expanded") === "true";
      questBlocksSet.add(id);
      if (wasOpen) questBlocksOpen.delete(id);
      else questBlocksOpen.add(id);
      paint();
      return;
    }
    const button = event.target.closest("[data-quest]");
    if (!button) return;
    questPick = Number(button.dataset.quest);
    paint();
  });
  document.querySelectorAll(".qty-picks").forEach((row) => {
    row.addEventListener("click", (event) => {
      const button = event.target.closest("[data-qty]");
      if (!button) return;
      const qty = Number(button.dataset.qty);
      if (!QTY_STEPS.includes(qty)) return;
      tradeQty = qty;
      paint();
    });
  });
  $("open-menu").addEventListener("click", openMenu);
  $("menu-continue").addEventListener("click", () => {
    if (!hasSave) return;
    closeMenu();
    if (state && (state.ruin || state.gold < 0)) showRuin();
  });
  $("menu-new").addEventListener("click", startNewGame);
  $("new-yes").addEventListener("click", confirmNewGame);
  $("new-no").addEventListener("click", closeNewAsk);
  $("ruin-new").addEventListener("click", () => startNewGame(true));
  $("ruin-menu").addEventListener("click", () => {
    $("ruin").hidden = true;
    openMenu();
  });
  $("menu-notes").addEventListener("click", () => showMenuPage(true));
  $("menu-notes-back").addEventListener("click", () => showMenuPage(false));
  $("auto-till").addEventListener("change", () => {
    setStoredToggle("farmers-market-auto-till", $("auto-till").checked, $("auto-till"));
  });
  $("auto-plant").addEventListener("change", () => {
    setStoredToggle("farmers-market-auto-plant", $("auto-plant").checked, $("auto-plant"));
  });
  $("track-quests").addEventListener("change", () => {
    setTrackQuests($("track-quests").checked);
  });
  $("show-hud").addEventListener("change", () => {
    try {
      localStorage.setItem("farmers-market-show-hud", $("show-hud").checked ? "1" : "0");
    } catch (error) {
      $("show-hud").checked = true;
    }
    paint();
  });
  $("dev-gold-add").addEventListener("click", grantGold);
  $("dev-gold").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      grantGold();
    }
  });

  $("tool-bar").addEventListener("click", (event) => {
    const button = event.target.closest("[data-tool]");
    if (!button) return;
    if (button.dataset.tool === "seed") selectSeed(button.dataset.seed);
    else state.tool = button.dataset.tool;
    save();
    paint();
  });
  $("hammer").addEventListener("click", (event) => {
    event.stopPropagation();
    toggleBuild();
  });
  $("farm-grid").addEventListener("click", (event) => {
    const tile = event.target.closest(".tile");
    if (!tile) return;
    clickTile(Number(tile.dataset.x), Number(tile.dataset.y), event);
  });
  $("farm-grid").addEventListener("pointerover", (event) => {
    if (!state || state.place !== "farm") return;
    const tile = event.target.closest(".tile");
    if (!tile || tile === cropTipTile) return;
    cropTipTile = tile;
    paintCropTip();
  });
  $("farm-grid").addEventListener("pointerout", (event) => {
    if (!state || state.place !== "farm") return;
    const tile = event.target.closest(".tile");
    if (!tile || tile !== cropTipTile) return;
    const next = event.relatedTarget && event.relatedTarget.closest && event.relatedTarget.closest(".tile");
    if (next === tile) return;
    cropTipTile = next || null;
    paintCropTip();
  });
  $("plot-action").addEventListener("click", (event) => {
    event.stopPropagation();
    doOffer();
  });
  $("buy-plot").addEventListener("click", buyPlot);
  $("upgrade-can").addEventListener("click", upgradeCan);
  $("buy-sprinkler").addEventListener("click", buySprinkler);
  $("buy-hammer").addEventListener("click", buyHammer);
  $("quest-skip").addEventListener("click", (event) => {
    event.stopPropagation();
    openSkipAsk();
  });
  $("skip-yes").addEventListener("click", confirmSkipQuests);
  $("skip-no").addEventListener("click", closeSkipAsk);
  $("quest-toggle").addEventListener("click", (event) => {
    event.stopPropagation();
    toggleTrackQuests();
  });
  $("hire-farmhand").addEventListener("click", hireFarmhand);
  $("seeds").addEventListener("click", (event) => onSeedListClick(event, 1));
  $("monsango-seeds").addEventListener("click", (event) => onSeedListClick(event, seedQty));
  $("seed-qty").addEventListener("click", (event) => {
    const button = event.target.closest("[data-qty]");
    if (!button) return;
    const qty = Number(button.dataset.qty);
    if (!SEED_QTY.includes(qty)) return;
    seedQty = qty;
    paint();
  });
  $("shop").addEventListener("click", (event) => {
    if (event.target.id === "shop") closeShop();
  });
  $("shop-close").addEventListener("click", closeShop);
  $("wardrobe").addEventListener("click", (event) => {
    if (event.target.id === "wardrobe") closeWardrobe();
  });
  $("wardrobe-close").addEventListener("click", closeWardrobe);
  $("wardrobe-looks").addEventListener("click", (event) => {
    const button = event.target.closest(".look-pick");
    if (!button) return;
    wearLook(button.dataset.look);
  });
  $("monsango").addEventListener("click", (event) => {
    if (event.target.id === "monsango") closeMonsango();
  });
  $("monsango-close").addEventListener("click", closeMonsango);
  $("hq").addEventListener("click", (event) => {
    if (event.target.id === "hq") closeHq();
  });
  $("hq-close").addEventListener("click", closeHq);
  $("hq-tab-active").addEventListener("click", () => {
    hqView = "active";
    paint();
  });
  $("hq-tab-crew").addEventListener("click", () => {
    hqView = "crew";
    paint();
  });
  $("hq-tab-upgrades").addEventListener("click", () => {
    hqView = "upgrades";
    paint();
  });
  $("hq-tab-history").addEventListener("click", () => {
    hqView = "history";
    paint();
  });
  $("hq-tab-contracts").addEventListener("click", () => {
    hqView = "contracts";
    paint();
  });
  $("hq-contracts").addEventListener("click", (event) => {
    const sign = event.target.closest("[data-sign]");
    if (sign) {
      signContract(Number(sign.dataset.sign));
      return;
    }
    if (event.target.closest("[data-deliver]")) deliverContract(Number(event.target.closest("[data-deliver]").dataset.deliver));
    if (event.target.closest("#hq-pay-debt")) payDebt();
  });
  $("hq-field").addEventListener("click", (event) => {
    if (!event.target.closest("#hq-buy-plot")) return;
    buyPlot();
  });
  $("hq-hire").addEventListener("click", () => {
    const cost = addFarmhand();
    if (!cost) {
      paint();
      return;
    }
    log(`Hired a farmhand for ${cost}g.`);
    setStatus(`${state.hands.length} farmhand${state.hands.length === 1 ? "" : "s"} on the crew.`);
    save();
    paint();
  });
  $("hq-fire").addEventListener("click", () => {
    if (!state.hands.length) return;
    dismissFarmhand(state.hands.length - 1);
  });
  $("hq-rank").addEventListener("click", (event) => {
    const button = event.target.closest("[data-rank]");
    if (!button || rankDrag) return;
    moveCropRank(button.dataset.crop, button.dataset.rank === "up" ? -1 : 1);
  });
  $("hq-rank").addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest(".rank-move")) return;
    const row = event.target.closest(".rank-row");
    const box = $("hq-rank");
    if (!row || !box) return;
    rankDrag = { id: row.dataset.crop, row, box, startY: event.clientY, y: event.clientY, to: [...box.querySelectorAll(".rank-row")].indexOf(row) };
    row.classList.add("dragging");
    row.setPointerCapture(event.pointerId);
  });
  $("hq-rank").addEventListener("pointermove", (event) => {
    if (!rankDrag) return;
    rankDrag.y = event.clientY;
    layoutRankDrag();
  });
  $("hq-rank").addEventListener("pointerup", endRankDrag);
  $("hq-rank").addEventListener("pointercancel", () => clearRankDrag());
  window.addEventListener("pointerup", endRankDrag);
  $("hq-upgrade-can").addEventListener("click", upgradeHandCan);
  $("hq-upgrade-speed").addEventListener("click", upgradeHandSpeed);
  $("seller-hire").addEventListener("click", hireSeller);
  $("seller-fire").addEventListener("click", fireSeller);
  $("buyer-hire").addEventListener("click", hireBuyer);
  $("buyer-fire").addEventListener("click", fireBuyer);
  ORDER.forEach((id) => {
    $(`sell-at-${id}`).addEventListener("change", (event) => {
      const input = event.target;
      setSellPrice(id, input.value);
      if (document.activeElement !== input) input.value = String(state.sellAt[id]);
    });
    $(`buy-at-${id}`).addEventListener("change", (event) => {
      const input = event.target;
      setBuyAt(id, input.value);
      if (document.activeElement !== input) input.value = String(state.buyAt[id]);
    });
  });
  $("market").addEventListener("click", (event) => {
    if (event.target.id === "market") closeMarket();
  });
  $("exchange").addEventListener("click", (event) => {
    if (event.target.id === "exchange") closeMarket();
  });
  $("market-close").addEventListener("click", closeMarket);
  $("exchange-close").addEventListener("click", closeMarket);
  document.querySelectorAll(".ticker").forEach((ticker) => {
    ticker.addEventListener("click", (event) => {
      const button = event.target.closest(".tick");
      if (!button) return;
      state.marketCrop = button.dataset.crop;
      save();
      paint();
    });
  });

  document.querySelectorAll(".price-chart").forEach((chart) => {
    chart.addEventListener("mousemove", (event) => {
      const rect = chart.getBoundingClientRect();
      hoverChart = chart;
      hoverX = event.clientX - rect.left;
      positionTip();
    });
    chart.addEventListener("mouseleave", () => {
      if (hoverChart === chart) {
        hoverChart = null;
        hoverX = null;
      }
      const tip = chart.parentElement.querySelector(".chart-tip");
      if (tip) tip.hidden = true;
    });
  });
  window.addEventListener("resize", () => {
    if (marketOpen) drawCharts();
    updateCamera();
  });
  window.addEventListener("keydown", (event) => {
    if (newAskOpen) {
      event.preventDefault();
      if (event.code === "Enter" || event.code === "KeyY") confirmNewGame();
      else if (event.code === "Escape" || event.code === "KeyN") closeNewAsk();
      return;
    }
    if (skipAskOpen) {
      event.preventDefault();
      if (event.code === "Enter" || event.code === "KeyY") confirmSkipQuests();
      else if (event.code === "Escape" || event.code === "KeyN") closeSkipAsk();
      return;
    }
    if (menuOpen || (state && state.ruin)) return;
    const target = event.target;
    if (target && target.closest && target.closest("input, textarea")) return;
    if (event.code === "KeyV") {
      event.preventDefault();
      toggleTrackQuests();
      return;
    }
    if (event.code === "KeyZ") {
      event.preventDefault();
      openSkipAsk();
      return;
    }
    if (event.code === "Tab") {
      event.preventDefault();
      if (!acting) toggleMarket();
      return;
    }
    if (event.code === "Escape" && buildMode && !shopOpen && !wardrobeOpen && !monsangoOpen && !hqOpen && !marketOpen) {
      event.preventDefault();
      if (buildPick) buildPick = null;
      else buildMode = false;
      paint();
      return;
    }
    if (shopOpen || wardrobeOpen || monsangoOpen || hqOpen) {
      if (event.code === "Escape") {
        event.preventDefault();
        if (shopOpen) closeShop();
        if (wardrobeOpen) closeWardrobe();
        if (monsangoOpen) closeMonsango();
        if (hqOpen) closeHq();
      } else if (hqOpen && (event.code === "KeyQ" || event.code === "KeyE")) {
        event.preventDefault();
        panPages(event.code === "KeyQ" ? -1 : 1);
      }
      if (useToolKey(event.code)) return;
      return;
    }
    if (marketOpen) {
      if (event.code === "Escape") {
        event.preventDefault();
        closeMarket();
      } else if (event.code === "KeyQ" || event.code === "KeyE") {
        event.preventDefault();
        panPages(event.code === "KeyQ" ? -1 : 1);
      }
      return;
    }
    const dir = DIR_FROM_CODE[event.code];
    if (dir) {
      event.preventDefault();
      held.add(dir);
      return;
    }
    if (event.code === "Space" || event.code === "KeyE") {
      event.preventDefault();
      if (buildMode) return;
      if (target && target.id === "plot-action") return;
      doOffer();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      toggleBuild();
      return;
    }
    if (useToolKey(event.code)) return;
  });
  window.addEventListener("keyup", (event) => {
    const dir = DIR_FROM_CODE[event.code];
    if (dir) held.delete(dir);
  });
  window.addEventListener("wheel", scrollHotbar, { passive: false });
  window.addEventListener("blur", () => held.clear());
}

let rustleAt = 0;
const rustling = new Set();

function tickRustle(now) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const node of rustling) {
    if (!node.isConnected) rustling.delete(node);
  }
  if (rustling.size >= 2 || now < rustleAt) return;
  const trees = [...document.querySelectorAll("#farm-scene .tree-wind")].filter((node) => !rustling.has(node));
  if (!trees.length) return;
  const room = 2 - rustling.size;
  const count = Math.min(room, trees.length, Math.random() < 0.4 ? 1 : 2);
  for (let i = 0; i < count; i += 1) {
    const index = Math.floor(Math.random() * trees.length);
    const node = trees.splice(index, 1)[0];
    const img = node.querySelector("img");
    if (!img) continue;
    rustling.add(node);
    img.classList.remove("rustling");
    void img.offsetWidth;
    img.classList.add("rustling");
    img.addEventListener("animationend", () => {
      img.classList.remove("rustling");
      rustling.delete(node);
    }, { once: true });
  }
  rustleAt = now + 450;
}

let crickets = [];

function pestsNow() {
  return Boolean(state && state.place === "farm" && state.weather && state.weather.id === "pests" && state.weather.day === state.day);
}

function cricketStand(x, y) {
  return {
    x: x * TILE + (TILE - 32) / 2,
    y: y * TILE + TILE * 0.28,
  };
}

function cricketSpot() {
  for (let n = 0; n < 30; n += 1) {
    const x = 1 + Math.floor(Math.random() * (MAP_COLS - 2));
    const y = 1 + Math.floor(Math.random() * (MAP_ROWS - 2));
    if (!walkable(x, y, "farm")) continue;
    return cricketStand(x, y);
  }
  return cricketStand(8, 8);
}

function cricketHop(cricket) {
  const here = tileAtPixel(cricket.px + 16, cricket.py + 12);
  for (let n = 0; n < 12; n += 1) {
    const x = here.x + Math.floor(Math.random() * 5) - 2;
    const y = here.y + Math.floor(Math.random() * 5) - 2;
    if (!inBounds(x, y) || !walkable(x, y, "farm")) continue;
    if (x === here.x && y === here.y) continue;
    return cricketStand(x, y);
  }
  return null;
}

function updateCrickets(dt) {
  if (!pestsNow()) {
    crickets = [];
    return;
  }
  while (crickets.length < 3) {
    const spot = cricketSpot();
    crickets.push({
      px: spot.x,
      py: spot.y,
      fromX: spot.x,
      fromY: spot.y,
      toX: spot.x,
      toY: spot.y,
      facing: Math.random() < 0.5 ? "left" : "right",
      left: 0.2 + Math.random() * 0.6,
      hop: 0,
      jumping: false,
    });
  }
  crickets.forEach((cricket) => {
    if (cricket.hop > 0) {
      cricket.hop -= dt;
      const t = Math.max(0, Math.min(1, 1 - cricket.hop / 0.36));
      cricket.px = cricket.fromX + (cricket.toX - cricket.fromX) * t;
      cricket.py = cricket.fromY + (cricket.toY - cricket.fromY) * t;
      if (cricket.hop <= 0) {
        cricket.px = cricket.toX;
        cricket.py = cricket.toY;
        cricket.jumping = false;
        cricket.left = 0.35 + Math.random() * 0.85;
      }
      return;
    }
    cricket.left -= dt;
    if (cricket.left > 0) return;
    const next = cricketHop(cricket);
    if (!next) {
      cricket.left = 0.4;
      return;
    }
    cricket.fromX = cricket.px;
    cricket.fromY = cricket.py;
    cricket.toX = next.x;
    cricket.toY = next.y;
    cricket.facing = next.x >= cricket.px ? "right" : "left";
    cricket.hop = 0.36;
    cricket.jumping = true;
  });
}

function paintCrickets() {
  const scene = $("farm-scene");
  if (!scene) return;
  const nodes = [...scene.querySelectorAll(".cricket")];
  while (nodes.length < crickets.length) {
    const node = document.createElement("div");
    node.className = "cricket";
    node.innerHTML = `<span class="cricket-body">${CRICKET}</span>`;
    scene.append(node);
    nodes.push(node);
  }
  nodes.forEach((node, index) => {
    const cricket = crickets[index];
    if (!cricket) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.dataset.facing = cricket.facing;
    const wasJumping = node.classList.contains("jump");
    if (cricket.jumping && !wasJumping) node.classList.add("jump");
    if (!cricket.jumping && wasJumping) node.classList.remove("jump");
    node.style.transform = `translate(${cricket.px}px, ${cricket.py}px)`;
  });
}

function loop(now) {
  const dt = Math.min(1000, Math.max(0, now - lastNow));
  lastNow = now;
  const seconds = Math.min(dt, 50) / 1000;
  if (updateMovement(seconds, now)) paintPlayer();
  autoWorkPlot();
  if (soakRain()) {
    save();
    paint();
  }
  updateHand(seconds);
  paintHand();
  updateCrickets(seconds);
  paintCrickets();
  tickRustle(now);
  if (!document.hidden && !menuOpen && !(state && state.ruin)) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= HOUR_MS && steps < 2) {
      tickHour();
      accumulator -= HOUR_MS;
      steps += 1;
    }
  } else {
    accumulator = 0;
  }
  requestAnimationFrame(loop);
}

buildWorld();
bind();
paint();
paintMenu();
if (state._fitted) save();
lastNow = performance.now();
requestAnimationFrame(loop);

window.farmersMarket = {
  stepHours(count) {
    const steps = Math.max(0, Math.min(48, count | 0));
    for (let i = 0; i < steps; i += 1) tickHour();
  },
};
