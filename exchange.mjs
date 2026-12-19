import { exchangeDoor, exchangeLots } from './public/farm-config.js';

const historySize = 60;
const chartSize = 44;
const futuresTicks = 3;

export function createExchange(crops) {
  return {
    positions: crops.map(() => ({ shares: 0, cost: 0, future: null })),
    history: [],
    quotes: [],
    charts: [],
    tick: null,
  };
}

function quote(base, crop, tick) {
  const swing = Math.sin(tick * .39 + crop * 1.7) * .19
    + Math.sin(tick * .93 + crop * 2.4) * .10
    + Math.sin(tick * 2.43 + crop * 3.1) * .045;
  return Math.max(1, Math.round(base * (1 + swing)));
}

function log(book, event) {
  book.history.unshift(event);
  if (book.history.length > historySize) book.history.pop();
}

function closeFuture(room, index, price, now, action) {
  const book = room.exchange;
  const position = book.positions[index];
  const future = position.future;
  const profit = future.side * (price * future.units - future.entryValue);
  room.credits += future.margin + profit;
  position.future = null;
  log(book, { action, crop: index, units: future.units, side: future.side, price, profit, at: now });
  return profit;
}

export function tickExchange(room, crops, tick, interval, now) {
  const book = room.exchange;
  if (book.tick === tick) return;
  book.tick = tick;
  book.charts = crops.map((crop, index) => Array.from({ length: chartSize },
    (_, i) => quote(crop.price, index, tick - chartSize + 1 + i)));
  book.quotes = book.charts.map(series => series.at(-1));
  for (const [index, position] of book.positions.entries()) {
    if (position.future && position.future.expiry <= tick) {
      const expiry = position.future.expiry;
      const price = quote(crops[index].price, index, expiry);
      closeFuture(room, index, price, room.start + expiry * interval, 'Futures settled');
    }
  }
}

export function tradeExchange(room, player, body, crops, now) {
  if (player.area !== 'city' || Math.hypot(player.x - exchangeDoor.x, player.z - exchangeDoor.z) > exchangeDoor.reach) {
    return 'Move closer to the Exchange entrance.';
  }
  const { crop, order, units } = body;
  if (!Number.isInteger(crop) || !crops[crop]) return 'Select a crop to trade.';
  const book = room.exchange;
  const position = book.positions[crop];
  const price = book.quotes[crop];
  if (order === 'closeFuture') {
    if (!position.future) return 'There is no open futures position.';
    closeFuture(room, crop, price, now, 'Futures closed');
    return 'Futures position closed.';
  }
  if (order !== 'closeShares' && !exchangeLots.includes(units)) return 'Select a valid order size.';
  if (order === 'buyShares') {
    const cost = price * units;
    if (room.credits < cost) return 'Insufficient crew credits.';
    room.credits -= cost;
    position.shares += units;
    position.cost += cost;
    log(book, { action: 'Shares bought', crop, units, price, at: now });
    return 'Share purchase filled.';
  }
  if (order === 'sellShares' || order === 'closeShares') {
    const quantity = order === 'closeShares' ? position.shares : units;
    if (!quantity || quantity > position.shares) return 'Your crew does not hold that many shares.';
    const basis = Math.round(position.cost * quantity / position.shares);
    const proceeds = price * quantity;
    position.shares -= quantity;
    position.cost -= basis;
    room.credits += proceeds;
    log(book, { action: 'Shares sold', crop, units: quantity, price, profit: proceeds - basis, at: now });
    return 'Share sale filled.';
  }
  if (order !== 'longFuture' && order !== 'shortFuture') return 'Select a valid order.';
  const side = order === 'longFuture' ? 1 : -1;
  const current = position.future;
  if (current && current.side !== side) return 'Close the open futures position before switching sides.';
  // Quotes stay within 34% of the base, so this collateral covers the full range.
  const margin = crops[crop].price * units;
  if (room.credits < margin) return 'Insufficient credits for futures collateral.';
  room.credits -= margin;
  const future = current ?? { side, units: 0, entryValue: 0, margin: 0, expiry: book.tick + futuresTicks };
  future.units += units;
  future.entryValue += price * units;
  future.margin += margin;
  position.future = future;
  log(book, { action: side > 0 ? 'Long opened' : 'Short opened', crop, units, price, at: now });
  return 'Futures order filled.';
}
