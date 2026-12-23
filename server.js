'use strict';

const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // Socket.IO heartbeat keeps live rooms connected across network pauses.
  pingInterval: 25_000,
  pingTimeout: 20_000,
  connectTimeout: 45_000,
  maxHttpBufferSize: 1e6
});
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'Faridpur Board' }));

const COLORS = ['#e56d6f', '#4f89d8', '#24a58a', '#d69a38', '#9568c6', '#e07cae', '#5c9b66', '#6b7280'];
const rooms = new Map();

const propertyGroups = [
  { id: 'talma', name: 'তালমা', color: '#a8a8a8', houseCost: 50, entries: [['দাদা বাড়ি', 60], ['তালমা বাজার', 80]] },
  { id: 'sadarpur', name: 'সদরপুর', color: '#8bc6a0', houseCost: 50, entries: [['আকোটের চর', 100], ['জমিদার বাড়ি', 120], ['আটরশি', 140]] },
  { id: 'lokkhipur', name: 'লক্ষ্মীপুর', color: '#55b8b0', houseCost: 100, entries: [['রেইন স্টেশন', 160], ['ভাটি লক্ষ্মীপুর', 180], ['গুহ লক্ষ্মীপুর', 200]] },
  { id: 'goalchamot', name: 'গোয়ালচামট', color: '#68a5dc', houseCost: 100, entries: [['আঙিনা', 220], ['হাউজিং', 240], ['ওয়্যারলেস পাড়া', 260]] },
  { id: 'chorkomlapur', name: 'চরকমলাপুর', color: '#4264b5', houseCost: 150, entries: [['অনাথের মোড়', 280], ['রামকৃষ্ণ মিশন', 300], ['৬ তলা মসজিদ', 320]] },
  { id: 'tepakhola', name: 'তেপাখোলা', color: '#a77acb', houseCost: 150, entries: [['লেকপাড়', 350], ['স্লুইস গেট', 380], ['ঢোলার মোড়', 400]] },
  { id: 'alipur', name: 'আলীপুর', color: '#e5a04b', houseCost: 200, entries: [['পাকিস্তান পাড়া', 430], ['খাঁ পাড়া', 450], ['অম্বিকাপুর', 470]] },
  { id: 'jhiltuli', name: 'ঝিলটুলী', color: '#d65b70', houseCost: 200, entries: [['দক্ষিণ ঝিলটুলী', 500], ['ময়লাপুকুর', 550]] }
];

function makeProperty(group, name, price, index) {
  return {
    index, type: 'property', name, groupId: group.id, groupName: group.name,
    groupColor: group.color, price, houseCost: group.houseCost,
    rent: [Math.max(2, Math.round(price * 0.1)), Math.round(price * 0.5), Math.round(price * 1.5), Math.round(price * 4.5), Math.round(price * 6.25), Math.round(price * 7.5)],
    ownerId: null, level: 0, mortgaged: false
  };
}
function buildBoard() {
  const board = Array(40).fill(null);
  const put = (i, tile) => { board[i] = { index: i, ...tile }; };
  put(0, { type: 'start', name: 'শুরু', subtitle: 'প্রতি চক্করে ২০০ টাকা' });
  put(2, { type: 'chest', name: 'কমিউনিটি ফান্ড', subtitle: 'ভাগ্যের কার্ড' });
  put(4, { type: 'tax', name: 'আয়কর', amount: 200 });
  put(5, { type: 'transport', name: 'নতুন বাসস্ট্যান্ড', price: 200, ownerId: null, mortgaged: false });
  put(7, { type: 'chance', name: 'সুযোগ', subtitle: 'একটি কার্ড নাও' });
  put(10, { type: 'jail', name: 'কোতোয়ালি থানা', subtitle: 'ফরিদপুর' });
  put(12, { type: 'utility', name: 'ওজোপাডিকো', subtitle: 'বিদ্যুৎ কোম্পানি', price: 150, ownerId: null, mortgaged: false });
  put(15, { type: 'transport', name: 'পুরান বাসস্ট্যান্ড', price: 200, ownerId: null, mortgaged: false });
  put(17, { type: 'chest', name: 'কমিউনিটি ফান্ড', subtitle: 'ভাগ্যের কার্ড' });
  put(20, { type: 'parking', name: 'ফ্রি পার্কিং', subtitle: 'একটু বিশ্রাম' });
  put(22, { type: 'chance', name: 'সুযোগ', subtitle: 'একটি কার্ড নাও' });
  put(25, { type: 'transport', name: 'মাইক্রো স্ট্যান্ড', price: 200, ownerId: null, mortgaged: false });
  put(28, { type: 'utility', name: 'পানির ট্যাংকি', subtitle: 'পানি কোম্পানি', price: 150, ownerId: null, mortgaged: false });
  put(30, { type: 'gotojail', name: 'জেলে যাও', subtitle: 'সোজা কোতোয়ালি থানা' });
  put(33, { type: 'chest', name: 'কমিউনিটি ফান্ড', subtitle: 'ভাগ্যের কার্ড' });
  put(35, { type: 'transport', name: 'মাহিন্দ্রা স্ট্যান্ড', price: 200, ownerId: null, mortgaged: false });
  put(36, { type: 'chance', name: 'সুযোগ', subtitle: 'একটি কার্ড নাও' });
  put(38, { type: 'tax', name: 'বিলাস কর', amount: 100 });

  // The user's requested order: poorest / lowest priced first, richest / highest priced last.
  const slots = [1, 3, 6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24, 26, 27, 29, 31, 32, 34, 37, 39];
  let cursor = 0;
  for (const group of propertyGroups) {
    for (const [name, price] of group.entries) {
      const index = slots[cursor++];
      board[index] = makeProperty(group, name, price, index);
    }
  }
  return board;
}

function safeRoom(room) {
  return {
    code: room.code, phase: room.phase, hostId: room.hostId,
    players: room.players.map(({ socketId, ...p }) => ({ ...p })), board: room.board,
    turnIndex: room.turnIndex, stage: room.stage, pending: room.pending,
    pendingDebt: room.pendingDebt, pendingAfterDebt: room.pendingAfterDebt,
    extraTurn: room.extraTurn, doublesCount: room.doublesCount, lastDice: room.lastDice,
    auction: room.auction, log: room.log.slice(-35), chat: room.chat.slice(-35),
    tradeProposal: room.tradeProposal, winnerId: room.winnerId, settings: room.settings
  };
}
function log(room, message) {
  room.log.push({ text: message, time: Date.now() });
  if (room.log.length > 80) room.log.shift();
}
function emitRoom(room) { io.to(room.code).emit('state', safeRoom(room)); }
function sayError(socket, message) { socket.emit('notice', { type: 'error', message }); }
function getRoom(socket) { return rooms.get(socket.data.roomCode); }
function getPlayer(room, id) { return room?.players.find(p => p.id === id); }
function currentPlayer(room) { return room.players[room.turnIndex]; }
function activePlayers(room) { return room.players.filter(p => !p.bankrupt); }
function isCurrent(room, player) { return room.phase === 'playing' && currentPlayer(room)?.id === player?.id; }
function nextTurn(room) {
  if (activePlayers(room).length <= 1) {
    room.phase = 'finished';
    room.winnerId = activePlayers(room)[0]?.id || null;
    if (room.winnerId) log(room, `🏆 ${getPlayer(room, room.winnerId).name} খেলায় জিতেছে!`);
    return;
  }
  let idx = room.turnIndex;
  for (let tries = 0; tries < room.players.length; tries++) {
    idx = (idx + 1) % room.players.length;
    if (!room.players[idx].bankrupt) break;
  }
  room.turnIndex = idx;
  room.stage = 'roll';
  room.pending = null;
  room.pendingDebt = null;
  room.pendingAfterDebt = null;
  room.auction = null;
  room.extraTurn = false;
  room.doublesCount = 0;
  room.tradeProposal = null;
  const p = currentPlayer(room);
  log(room, `এখন ${p.name}-এর পালা।`);
}
function finishAction(room) {
  room.stage = 'manage';
  room.pending = null;
}
function transferMoney(room, from, toId, amount, reason) {
  if (amount <= 0) return true;
  if (from.money >= amount) {
    from.money -= amount;
    if (toId) {
      const recipient = getPlayer(room, toId);
      if (recipient && !recipient.bankrupt) recipient.money += amount;
    }
    log(room, `${from.name} ${reason} বাবদ ${amount} টাকা দিয়েছে।`);
    room.stage = 'manage';
    return true;
  }
  room.pendingDebt = { amount, toId: toId || null, reason };
  room.stage = 'debt';
  log(room, `${from.name}-এর ${amount} টাকা পরিশোধ বাকি। সম্পত্তি বন্ধক বা ভবন বিক্রি করে টাকা জোগাড় করতে হবে।`);
  return false;
}
function settleDebtIfPossible(room, player) {
  const debt = room.pendingDebt;
  if (!debt || player.money < debt.amount) return false;
  player.money -= debt.amount;
  if (debt.toId) {
    const recipient = getPlayer(room, debt.toId);
    if (recipient && !recipient.bankrupt) recipient.money += debt.amount;
  }
  log(room, `${player.name} ${debt.reason} বাবদ ${debt.amount} টাকা পরিশোধ করেছে।`);
  room.pendingDebt = null;
  const continuation = room.pendingAfterDebt;
  room.pendingAfterDebt = null;
  room.stage = 'manage';
  if (continuation?.type === 'move') {
    movePlayer(room, player, continuation.steps);
    resolveLanding(room, player, continuation.diceTotal);
  }
  return true;
}
function propertyRent(room, tile, diceTotal) {
  if (tile.type === 'property') {
    if (tile.mortgaged) return 0;
    const set = room.board.filter(t => t.type === 'property' && t.groupId === tile.groupId);
    const allOwned = set.every(t => t.ownerId === tile.ownerId && !t.mortgaged);
    if (tile.level === 0) return tile.rent[0] * (allOwned ? 2 : 1);
    return tile.rent[tile.level];
  }
  if (tile.type === 'transport') {
    if (tile.mortgaged) return 0;
    const owned = room.board.filter(t => t.type === 'transport' && t.ownerId === tile.ownerId && !t.mortgaged).length;
    return [0, 25, 50, 100, 200][owned] || 25;
  }
  if (tile.type === 'utility') {
    if (tile.mortgaged) return 0;
    const owned = room.board.filter(t => t.type === 'utility' && t.ownerId === tile.ownerId && !t.mortgaged).length;
    return diceTotal * (owned >= 2 ? 10 : 4);
  }
  return 0;
}
function sendToJail(room, player) {
  player.position = 10;
  player.inJail = true;
  player.jailTurns = 0;
  room.extraTurn = false;
  room.doublesCount = 0;
  finishAction(room);
  log(room, `${player.name} কোতোয়ালি থানায় আটক হয়েছে।`);
}
function movePlayer(room, player, steps) {
  const old = player.position;
  const next = old + steps;
  if (next >= 40) {
    player.money += 200;
    log(room, `${player.name} শুরু পার হয়ে ২০০ টাকা পেয়েছে।`);
  }
  player.position = ((next % 40) + 40) % 40;
}
const chanceCards = [
  { text: 'ভালো খবর! পুরস্কার হিসেবে ১৫০ টাকা নাও।', kind: 'gain', amount: 150 },
  { text: 'রাস্তার মেরামত খরচ ১০০ টাকা দাও।', kind: 'pay', amount: 100 },
  { text: 'ব্যবসায় লাভ হয়েছে, ২০০ টাকা নাও।', kind: 'gain', amount: 200 },
  { text: 'কোতোয়ালি থানায় যাও।', kind: 'jail' },
  { text: 'শুরু ঘরে ফিরে ২০০ টাকা নাও।', kind: 'start' },
  { text: 'প্রত্যেক খেলোয়াড়কে ২৫ টাকা করে দাও।', kind: 'each', amount: 25 },
  { text: 'থানা থেকে বিনা জরিমানায় বের হওয়ার কার্ড পেয়েছ।', kind: 'getout' }
];
const chestCards = [
  { text: 'একটি উপহার পেয়েছ! ১০০ টাকা নাও।', kind: 'gain', amount: 100 },
  { text: 'চিকিৎসা ও জরুরি খরচ ৫০ টাকা দাও।', kind: 'pay', amount: 50 },
  { text: 'পুরোনো পাওনা ফেরত পেয়েছ, ১৫০ টাকা নাও।', kind: 'gain', amount: 150 },
  { text: 'জরিমানা ১০০ টাকা দাও।', kind: 'pay', amount: 100 },
  { text: 'শুরু ঘরে ফিরে ২০০ টাকা নাও।', kind: 'start' },
  { text: 'প্রত্যেক খেলোয়াড়ের কাছ থেকে ২৫ টাকা নাও।', kind: 'collectEach', amount: 25 },
  { text: 'থানা থেকে বিনা জরিমানায় বের হওয়ার কার্ড পেয়েছ।', kind: 'getout' }
];
function applyCard(room, player, card) {
  log(room, `🃏 ${card.text}`);
  if (card.kind === 'gain') player.money += card.amount;
  else if (card.kind === 'pay') transferMoney(room, player, null, card.amount, 'কার্ডের খরচ');
  else if (card.kind === 'jail') sendToJail(room, player);
  else if (card.kind === 'getout') { player.jailCards = (player.jailCards || 0) + 1; log(room, `${player.name}-এর কাছে থানা থেকে বের হওয়ার ${player.jailCards}টি কার্ড আছে।`); }
  else if (card.kind === 'start') { player.position = 0; player.money += 200; log(room, `${player.name} শুরুতে ফিরে ২০০ টাকা পেয়েছে।`); }
  else if (card.kind === 'each') {
    const total = activePlayers(room).filter(p => p.id !== player.id).length * card.amount;
    transferMoney(room, player, null, total, 'কার্ডের পাওনা');
  } else if (card.kind === 'collectEach') {
    for (const other of activePlayers(room).filter(p => p.id !== player.id)) {
      if (other.money >= card.amount) { other.money -= card.amount; player.money += card.amount; }
    }
  }
}
function resolveLanding(room, player, diceTotal) {
  const tile = room.board[player.position];
  log(room, `${player.name} পড়েছে: ${tile.name || 'বিশেষ ঘর'}।`);
  if (['property', 'transport', 'utility'].includes(tile.type)) {
    if (!tile.ownerId) {
      room.pending = { type: 'buy', playerId: player.id, tileIndex: tile.index };
      room.stage = 'buy';
      return;
    }
    if (tile.ownerId !== player.id) {
      const rent = propertyRent(room, tile, diceTotal);
      const owner = getPlayer(room, tile.ownerId);
      if (rent > 0 && owner && !owner.bankrupt) transferMoney(room, player, owner.id, rent, `${tile.name}-এর ভাড়া`);
      else finishAction(room);
    } else finishAction(room);
    return;
  }
  if (tile.type === 'tax') {
    transferMoney(room, player, null, tile.amount, tile.name);
    if (room.stage !== 'debt') finishAction(room);
    return;
  }
  if (tile.type === 'chance' || tile.type === 'chest') {
    const deck = tile.type === 'chance' ? chanceCards : chestCards;
    applyCard(room, player, deck[Math.floor(Math.random() * deck.length)]);
    if (room.stage !== 'debt' && player.inJail !== true) finishAction(room);
    return;
  }
  if (tile.type === 'gotojail') { sendToJail(room, player); return; }
  finishAction(room);
}
function makeRoom(code, host) {
  return {
    code, phase: 'lobby', hostId: host.id,
    players: [host], board: buildBoard(), turnIndex: 0, stage: 'roll',
    pending: null, pendingDebt: null, pendingAfterDebt: null, auction: null,
    extraTurn: false, doublesCount: 0, lastDice: null, log: [], chat: [],
    tradeProposal: null, winnerId: null,
    settings: { startingMoney: 1500, maxPlayers: 8, passStart: 200, jailFine: 50, auctionEnabled: true }
  };
}
function validName(name) { return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 18; }
function validPlayerId(id) { return typeof id === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(id); }
function playerForAction(socket, room) { return room && getPlayer(room, socket.data.playerId); }
function detachSocketFromRoom(socket) {
  const oldCode = socket.data.roomCode;
  if (!oldCode) return;
  const oldRoom = rooms.get(oldCode);
  const oldPlayer = playerForAction(socket, oldRoom);
  if (oldPlayer && oldPlayer.socketId === socket.id) {
    oldPlayer.connected = false; oldPlayer.socketId = null;
    if (oldRoom.auction) removeDisconnectedAuctionPlayer(oldRoom, oldPlayer.id);
    emitRoom(oldRoom);
  }
  socket.leave(oldCode);
  socket.data.roomCode = null; socket.data.playerId = null;
}
function auctionNext(room, afterId) {
  const auction = room.auction;
  if (!auction) return null;
  const candidates = auction.eligibleIds.filter(id => id !== auction.highestBidderId && getPlayer(room, id) && !getPlayer(room, id).bankrupt);
  if (!candidates.length) return null;
  const order = room.players.map(p => p.id);
  const start = Math.max(0, order.indexOf(afterId));
  for (let step = 1; step <= order.length; step++) {
    const id = order[(start + step) % order.length];
    if (candidates.includes(id)) return id;
  }
  return candidates[0];
}
function closeAuction(room) {
  const auction = room.auction;
  if (!auction) return;
  const tile = room.board[auction.tileIndex];
  if (auction.highestBidderId && tile && !tile.ownerId) {
    const winner = getPlayer(room, auction.highestBidderId);
    if (winner && !winner.bankrupt && winner.money >= auction.highestBid) {
      winner.money -= auction.highestBid; tile.ownerId = winner.id;
      log(room, `${winner.name} নিলামে ${tile.name} ${auction.highestBid} টাকায় কিনেছে।`);
    } else log(room, `${tile?.name || 'সম্পত্তি'}-এর নিলাম বাতিল হয়েছে।`);
  } else log(room, `${tile?.name || 'সম্পত্তি'} কেউ কেনেনি।`);
  room.auction = null; finishAction(room);
}
function advanceAuction(room, afterId) {
  const auction = room.auction;
  if (!auction) return;
  const nextId = auctionNext(room, afterId);
  if (!nextId) { closeAuction(room); return; }
  auction.currentBidderId = nextId;
}
function removeDisconnectedAuctionPlayer(room, playerId) {
  const auction = room.auction;
  if (!auction) return;
  auction.eligibleIds = auction.eligibleIds.filter(id => id !== playerId);
  if (auction.currentBidderId === playerId) advanceAuction(room, playerId);
}
function startAuction(room, tile, firstId) {
  const eligibleIds = activePlayers(room).map(p => p.id);
  room.auction = { tileIndex: tile.index, highestBid: 0, highestBidderId: null, eligibleIds, currentBidderId: null };
  room.stage = 'auction';
  log(room, `${tile.name}-এর নিলাম শুরু হয়েছে। সর্বনিম্ন ডাক ২ টাকা।`);
  const firstCandidate = eligibleIds.includes(firstId) ? firstId : eligibleIds[0];
  const before = room.players[(room.players.findIndex(p => p.id === firstCandidate) - 1 + room.players.length) % room.players.length]?.id;
  advanceAuction(room, before || firstCandidate);
}

io.on('connection', socket => {
  socket.on('create_room', ({ name, playerId }) => {
    if (!validName(name) || !validPlayerId(playerId)) return sayError(socket, 'একটি নাম লিখো।');
    detachSocketFromRoom(socket);
    let code;
    do { code = crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase(); } while (rooms.has(code));
    const player = { id: playerId, name: name.trim(), color: COLORS[0], money: 1500, position: 0, inJail: false, jailTurns: 0, jailCards: 0, bankrupt: false, connected: true, socketId: socket.id };
    const room = makeRoom(code, player);
    log(room, `${player.name} ঘর তৈরি করেছে। বন্ধুদের রুম কোড পাঠাও।`);
    rooms.set(code, room);
    socket.join(code); socket.data.roomCode = code; socket.data.playerId = playerId;
    socket.emit('joined', { roomCode: code, playerId }); emitRoom(room);
  });

  socket.on('join_room', ({ roomCode, name, playerId }) => {
    const code = String(roomCode || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return sayError(socket, 'এই রুমটি পাওয়া যায়নি। কোডটি আবার দেখো।');
    if (!validName(name) || !validPlayerId(playerId)) return sayError(socket, 'একটি নাম লিখো।');
    const currentCode = socket.data.roomCode;
    if (currentCode && currentCode !== code) detachSocketFromRoom(socket);
    let player = getPlayer(room, playerId);
    if (!player) {
      if (room.phase !== 'lobby') return sayError(socket, 'খেলা শুরু হয়ে গেছে। নতুন খেলোয়াড় যোগ করা যাবে না।');
      if (room.players.length >= room.settings.maxPlayers) return sayError(socket, 'এই রুমে ৮ জন পূর্ণ হয়েছে।');
      player = { id: playerId, name: name.trim(), color: COLORS[room.players.length % COLORS.length], money: 1500, position: 0, inJail: false, jailTurns: 0, jailCards: 0, bankrupt: false, connected: true, socketId: socket.id };
      room.players.push(player);
      log(room, `${player.name} রুমে যোগ দিয়েছে।`);
    } else {
      if (player.socketId && player.socketId !== socket.id) {
        const oldSocket = io.sockets.sockets.get(player.socketId);
        if (oldSocket) oldSocket.disconnect(true);
      }
      player.connected = true; player.socketId = socket.id;
      if (room.phase === 'lobby') player.name = name.trim();
      log(room, `${player.name} আবার সংযুক্ত হয়েছে।`);
    }
    socket.join(code); socket.data.roomCode = code; socket.data.playerId = playerId;
    socket.emit('joined', { roomCode: code, playerId }); emitRoom(room);
  });

  socket.on('start_game', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player) return;
    if (player.id !== room.hostId) return sayError(socket, 'শুধু রুমের হোস্ট খেলা শুরু করতে পারবে।');
    if (room.phase !== 'lobby') return;
    if (room.players.length < 2) return sayError(socket, 'খেলা শুরু করতে অন্তত ২ জন খেলোয়াড় লাগবে।');
    room.phase = 'playing'; room.turnIndex = 0; room.stage = 'roll';
    log(room, 'খেলা শুরু! সবাই ১,৫০০ টাকা নিয়ে যাত্রা শুরু করেছে।');
    log(room, `প্রথম চাল ${currentPlayer(room).name}-এর।`); emitRoom(room);
  });

  socket.on('roll_dice', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player)) return;
    if (room.stage !== 'roll') return sayError(socket, 'এখন পাশা ফেলার সময় নয়।');
    const d1 = 1 + Math.floor(Math.random() * 6), d2 = 1 + Math.floor(Math.random() * 6), total = d1 + d2;
    room.lastDice = [d1, d2];
    const isDouble = d1 === d2;
    if (player.inJail) {
      if (isDouble) {
        player.inJail = false; player.jailTurns = 0;
        log(room, `${player.name} ডাবল পেয়ে থানা থেকে বের হয়েছে।`);
        movePlayer(room, player, total); room.extraTurn = false; resolveLanding(room, player, total);
      } else {
        player.jailTurns += 1;
        if (player.jailTurns >= 3) {
          player.inJail = false; player.jailTurns = 0;
          log(room, `${player.name} তিনবার চেষ্টা করেও ডাবল পায়নি; ৫০ টাকা জরিমানা দিয়ে বের হবে এবং শেষ পাশার ফল অনুযায়ী এগোবে।`);
          if (player.money >= room.settings.jailFine) {
            player.money -= room.settings.jailFine;
            movePlayer(room, player, total);
            resolveLanding(room, player, total);
          } else {
            room.pendingDebt = { amount: room.settings.jailFine, toId: null, reason: 'জেল থেকে বের হওয়ার জরিমানা' };
            room.pendingAfterDebt = { type: 'move', steps: total, diceTotal: total };
            room.stage = 'debt';
          }
        } else {
          finishAction(room); log(room, `${player.name} ডাবল পায়নি। থানায় আরও ${3 - player.jailTurns} বার চেষ্টা বাকি।`);
        }
      }
      emitRoom(room); return;
    }
    if (isDouble) {
      room.doublesCount += 1;
      if (room.doublesCount >= 3) {
        log(room, `${player.name} টানা তিনবার ডাবল পেয়েছে; সরাসরি থানায় যেতে হবে।`);
        sendToJail(room, player); emitRoom(room); return;
      }
      room.extraTurn = true;
    }
    movePlayer(room, player, total);
    log(room, `${player.name} পাশা ফেলেছে ${d1} ও ${d2} — মোট ${total} ঘর।`);
    resolveLanding(room, player, total);
    emitRoom(room);
  });

  socket.on('buy_property', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'buy' || room.pending?.playerId !== player.id) return;
    const tile = room.board[room.pending.tileIndex];
    if (!tile || tile.ownerId || player.money < tile.price) return sayError(socket, 'এই সম্পত্তি কেনার মতো টাকা নেই।');
    player.money -= tile.price; tile.ownerId = player.id;
    log(room, `${player.name} ${tile.name} ${tile.price} টাকায় কিনেছে।`);
    finishAction(room); emitRoom(room);
  });
  socket.on('skip_purchase', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'buy') return;
    const tile = room.board[room.pending.tileIndex];
    log(room, `${player.name} ${tile.name} কেনেনি।`);
    room.pending = null;
    if (room.settings.auctionEnabled) startAuction(room, tile, player.id);
    else finishAction(room);
    emitRoom(room);
  });

  socket.on('auction_bid', ({ amount }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room); const auction = room?.auction;
    if (!room || !player || room.stage !== 'auction' || !auction || auction.currentBidderId !== player.id) return;
    const bid = Math.floor(Number(amount));
    const minimum = auction.highestBid ? auction.highestBid + 1 : 2;
    if (!Number.isFinite(bid) || bid < minimum) return sayError(socket, `কমপক্ষে ${minimum} টাকা ডাকতে হবে।`);
    if (bid > player.money) return sayError(socket, 'তোমার কাছে এত টাকা নেই।');
    const previousBidder = auction.highestBidderId;
    auction.highestBid = bid; auction.highestBidderId = player.id;
    log(room, `${player.name} ${bid} টাকা ডাক দিয়েছে।`);
    // The previous high bidder may bid again; the new high bidder waits while others respond.
    const previousPlayer = previousBidder ? getPlayer(room, previousBidder) : null;
    if (previousPlayer?.connected && !previousPlayer.bankrupt && !auction.eligibleIds.includes(previousBidder)) auction.eligibleIds.push(previousBidder);
    advanceAuction(room, player.id);
    emitRoom(room);
  });

  socket.on('auction_pass', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room); const auction = room?.auction;
    if (!room || !player || room.stage !== 'auction' || !auction || auction.currentBidderId !== player.id) return;
    auction.eligibleIds = auction.eligibleIds.filter(id => id !== player.id);
    log(room, `${player.name} নিলাম থেকে সরে দাঁড়িয়েছে।`);
    advanceAuction(room, player.id);
    emitRoom(room);
  });

  socket.on('build', ({ tileIndex }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'manage') return;
    const tile = room.board[Number(tileIndex)];
    if (!tile || tile.type !== 'property' || tile.ownerId !== player.id) return sayError(socket, 'এটি তোমার সম্পত্তি নয়।');
    const set = room.board.filter(t => t.type === 'property' && t.groupId === tile.groupId);
    if (!set.every(t => t.ownerId === player.id)) return sayError(socket, 'বাড়ি বানাতে এই রঙের পুরো সেটের মালিক হতে হবে।');
    if (set.some(t => t.mortgaged)) return sayError(socket, 'এই সেটের কোনো সম্পত্তি বন্ধক থাকলে বাড়ি বানানো যাবে না।');
    const minLevel = Math.min(...set.map(t => t.level));
    const maxLevel = Math.max(...set.map(t => t.level));
    if (tile.level !== minLevel) return sayError(socket, 'সব সম্পত্তিতে সমানভাবে বাড়ি বানাতে হবে।');
    if (tile.level >= 5) return sayError(socket, 'এখানে ইতিমধ্যে হোটেল আছে।');
    if (player.money < tile.houseCost) return sayError(socket, 'বাড়ি বানানোর মতো টাকা নেই।');
    player.money -= tile.houseCost; tile.level += 1;
    log(room, `${player.name} ${tile.name}-এ ${tile.level === 5 ? 'হোটেল' : `${tile.level}টি বাড়ি`} বানিয়েছে।`); emitRoom(room);
  });

  socket.on('mortgage', ({ tileIndex }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || !['manage', 'debt'].includes(room.stage)) return;
    const tile = room.board[Number(tileIndex)];
    if (!tile || !['property', 'transport', 'utility'].includes(tile.type) || tile.ownerId !== player.id || tile.mortgaged) return sayError(socket, 'এই সম্পত্তি বন্ধক রাখা যাবে না।');
    if (tile.type === 'property') {
      const set = room.board.filter(t => t.type === 'property' && t.groupId === tile.groupId);
      if (set.some(t => t.level > 0)) return sayError(socket, 'এই রঙের সেটের সব বাড়ি/হোটেল আগে বিক্রি করতে হবে।');
    }
    tile.mortgaged = true; const value = Math.floor(tile.price / 2); player.money += value;
    log(room, `${player.name} ${tile.name} বন্ধক রেখে ${value} টাকা পেয়েছে।`);
    if (room.stage === 'debt') settleDebtIfPossible(room, player);
    emitRoom(room);
  });
  socket.on('unmortgage', ({ tileIndex }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'manage') return;
    const tile = room.board[Number(tileIndex)];
    if (!tile || tile.ownerId !== player.id || !tile.mortgaged) return sayError(socket, 'এই সম্পত্তি বন্ধক নেই।');
    const cost = Math.ceil(tile.price * 0.55);
    if (player.money < cost) return sayError(socket, 'বন্ধক ছাড়ানোর মতো টাকা নেই।');
    player.money -= cost; tile.mortgaged = false; log(room, `${player.name} ${tile.name}-এর বন্ধক ছাড়িয়েছে।`); emitRoom(room);
  });
  socket.on('sell_building', ({ tileIndex }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || !['manage', 'debt'].includes(room.stage)) return;
    const tile = room.board[Number(tileIndex)];
    if (!tile || tile.type !== 'property' || tile.ownerId !== player.id || tile.level < 1) return sayError(socket, 'এখানে বিক্রি করার মতো বাড়ি নেই।');
    const set = room.board.filter(t => t.type === 'property' && t.groupId === tile.groupId);
    if (tile.level !== Math.max(...set.map(t => t.level))) return sayError(socket, 'বাড়ি সমানভাবে বিক্রি করতে হবে।');
    tile.level -= 1; const refund = Math.floor(tile.houseCost / 2); player.money += refund;
    log(room, `${player.name} ${tile.name} থেকে একটি ভবন বিক্রি করে ${refund} টাকা পেয়েছে।`);
    if (room.stage === 'debt') settleDebtIfPossible(room, player);
    emitRoom(room);
  });

  socket.on('use_jail_card', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'roll' || !player.inJail || !(player.jailCards > 0)) return;
    player.jailCards -= 1; player.inJail = false; player.jailTurns = 0;
    log(room, `${player.name} থানা থেকে বের হওয়ার কার্ড ব্যবহার করেছে। এখন পাশা ফেলতে পারবে।`);
    emitRoom(room);
  });

  socket.on('pay_jail', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'roll' || !player.inJail) return;
    if (player.money < room.settings.jailFine) return sayError(socket, 'জরিমানা দেওয়ার মতো টাকা নেই।');
    player.money -= room.settings.jailFine; player.inJail = false; player.jailTurns = 0;
    log(room, `${player.name} ৫০ টাকা দিয়ে থানা থেকে বের হয়েছে। এখন পাশা ফেলতে পারবে।`); emitRoom(room);
  });

  socket.on('end_turn', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player)) return;
    if (!['manage'].includes(room.stage) || room.pendingDebt) return sayError(socket, 'আগে বর্তমান কাজটি শেষ করো।');
    if (room.extraTurn && !player.inJail) {
      room.extraTurn = false; room.stage = 'roll';
      log(room, `${player.name} ডাবল পেয়েছে, তাই আরেকবার চাল পাবে।`);
    } else nextTurn(room);
    emitRoom(room);
  });

  socket.on('declare_bankrupt', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'debt') return;
    const creditor = room.pendingDebt?.toId ? getPlayer(room, room.pendingDebt.toId) : null;
    for (const tile of room.board) {
      if (tile.ownerId === player.id) {
        tile.ownerId = creditor && !creditor.bankrupt ? creditor.id : null;
        tile.level = 0; tile.mortgaged = false;
      }
    }
    player.money = 0; player.bankrupt = true; player.inJail = false;
    log(room, `${player.name} দেউলিয়া হয়েছে এবং খেলা থেকে বাদ পড়েছে।`);
    room.pendingDebt = null; room.pendingAfterDebt = null; room.pending = null; room.stage = 'manage';
    nextTurn(room); emitRoom(room);
  });

  socket.on('trade_offer', ({ toId, offerMoney, requestMoney, offerTile, requestTile }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player || !isCurrent(room, player) || room.stage !== 'manage') return;
    const target = getPlayer(room, toId);
    if (!target || target.id === player.id || target.bankrupt) return sayError(socket, 'যাকে প্রস্তাব পাঠাবে, তাকে বেছে নাও।');
    offerMoney = Math.max(0, Math.floor(Number(offerMoney) || 0)); requestMoney = Math.max(0, Math.floor(Number(requestMoney) || 0));
    offerTile = offerTile === '' || offerTile == null ? null : Number(offerTile);
    requestTile = requestTile === '' || requestTile == null ? null : Number(requestTile);
    if (player.money < offerMoney || target.money < requestMoney) return sayError(socket, 'লেনদেনের জন্য পর্যাপ্ত টাকা নেই।');
    if (offerTile !== null && room.board[offerTile]?.ownerId !== player.id) return sayError(socket, 'তোমার নির্বাচিত সম্পত্তির মালিক তুমি নও।');
    if (requestTile !== null && room.board[requestTile]?.ownerId !== target.id) return sayError(socket, 'ওই সম্পত্তির মালিক অন্য কেউ।');
    if (!offerMoney && !requestMoney && offerTile === null && requestTile === null) return sayError(socket, 'টাকা বা সম্পত্তি যোগ করে প্রস্তাব পাঠাও।');
    room.tradeProposal = { fromId: player.id, toId: target.id, offerMoney, requestMoney, offerTile, requestTile };
    log(room, `${player.name} ${target.name}-কে একটি সম্পত্তি বিনিময়ের প্রস্তাব পাঠিয়েছে।`); emitRoom(room);
  });
  socket.on('trade_reply', ({ accept }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room); const offer = room?.tradeProposal;
    if (!room || !player || !offer || offer.toId !== player.id) return;
    const from = getPlayer(room, offer.fromId);
    if (!from || from.bankrupt) { room.tradeProposal = null; emitRoom(room); return; }
    if (accept) {
      const checks = from.money >= offer.offerMoney && player.money >= offer.requestMoney &&
        (offer.offerTile === null || room.board[offer.offerTile]?.ownerId === from.id) &&
        (offer.requestTile === null || room.board[offer.requestTile]?.ownerId === player.id);
      if (!checks) { room.tradeProposal = null; sayError(socket, 'প্রস্তাবের সম্পত্তি বা টাকার অবস্থা বদলে গেছে।'); emitRoom(room); return; }
      from.money -= offer.offerMoney; player.money += offer.offerMoney;
      player.money -= offer.requestMoney; from.money += offer.requestMoney;
      if (offer.offerTile !== null) room.board[offer.offerTile].ownerId = player.id;
      if (offer.requestTile !== null) room.board[offer.requestTile].ownerId = from.id;
      log(room, `${from.name} ও ${player.name}-এর মধ্যে বিনিময় সম্পন্ন হয়েছে।`);
    } else log(room, `${player.name} বিনিময়ের প্রস্তাব প্রত্যাখ্যান করেছে।`);
    room.tradeProposal = null; emitRoom(room);
  });

  socket.on('chat_message', ({ message }) => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (!room || !player) return;
    const text = String(message || '').trim().slice(0, 180);
    if (!text) return;
    room.chat.push({ playerId: player.id, name: player.name, text, time: Date.now() });
    if (room.chat.length > 60) room.chat.shift(); emitRoom(room);
  });

  socket.on('disconnect', () => {
    const room = getRoom(socket); const player = playerForAction(socket, room);
    if (room && player && player.socketId === socket.id) {
      player.connected = false; player.socketId = null;
      if (room.auction) removeDisconnectedAuctionPlayer(room, player.id);
      if (room.phase === 'lobby' && room.hostId === player.id) {
        const nextHost = room.players.find(p => p.id !== player.id && p.connected && !p.bankrupt);
        if (nextHost) {
          room.hostId = nextHost.id;
          log(room, `${nextHost.name} এখন রুমের হোস্ট।`);
        }
      }
      emitRoom(room);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`Faridpur Board Game running on 0.0.0.0:${PORT}`));
