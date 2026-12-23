
'use strict';

const socket = io();

const app = document.getElementById('app');
const KEY = 'faridpur-board-player-id';

let playerId = localStorage.getItem(KEY);
if (!playerId) {
  playerId = crypto.randomUUID();
  localStorage.setItem(KEY, playerId);
}

let room = null;
let myId = playerId;
let notice = '';
let noticeType = 'info';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

const money = n => Number(n || 0).toLocaleString('bn-BD') + ' টাকা';

function send(event, data = {}) {
  socket.emit(event, data);
}

function button(text, event, data = {}, disabled = false) {
  return `<button ${disabled ? 'disabled' : ''} onclick='${event}(${JSON.stringify(data).replace(/'/g, '&#39;')})'>${text}</button>`;
}

function tileName(t) {
  return t ? esc(t.name) : '';
}

function showNotice(message, type = 'info') {
  notice = message;
  noticeType = type;
  render();
}

socket.on('connect', () => {
  if (room?.code) {
    send('join_room', {
      roomCode: room.code,
      name: room.players.find(p => p.id === myId)?.name || 'খেলোয়াড়',
      playerId: myId
    });
  }
});

socket.on('joined', data => {
  myId = data.playerId;
});

socket.on('state', data => {
  room = data;
  render();
});

socket.on('notice', data => {
  showNotice(data.message, data.type);
});

function createRoom() {
  const name = document.getElementById('playerName')?.value.trim();
  if (!name) return showNotice('তোমার নাম লিখো।', 'error');
  send('create_room', { name, playerId: myId });
}

function joinRoom() {
  const name = document.getElementById('playerName')?.value.trim();
  const roomCode = document.getElementById('roomCode')?.value.trim();
  if (!name || !roomCode) return showNotice('নাম ও রুম কোড লিখো।', 'error');
  send('join_room', { name, roomCode, playerId: myId });
}

function startGame() { send('start_game'); }
function rollDice() { send('roll_dice'); }
function buyProperty() { send('buy_property'); }
function skipPurchase() { send('skip_purchase'); }
function endTurn() { send('end_turn'); }
function payJail() { send('pay_jail'); }
function useJailCard() { send('use_jail_card'); }
function bankrupt() {
  if (confirm('তুমি কি সত্যিই দেউলিয়া ঘোষণা করতে চাও?')) {
    send('declare_bankrupt');
  }
}
function mortgage(index) { send('mortgage', { tileIndex: index }); }
function unmortgage(index) { send('unmortgage', { tileIndex: index }); }
function build(index) { send('build', { tileIndex: index }); }
function sellBuilding(index) { send('sell_building', { tileIndex: index }); }
function bid() {
  const amount = document.getElementById('bidAmount')?.value;
  send('auction_bid', { amount });
}
function passAuction() { send('auction_pass'); }

function sendChat() {
  const input = document.getElementById('chatInput');
  if (!input?.value.trim()) return;
  send('chat_message', { message: input.value.trim() });
  input.value = '';
}

function tradeOffer() {
  const toId = document.getElementById('tradePlayer')?.value;
  const offerMoney = document.getElementById('offerMoney')?.value || 0;
  const requestMoney = document.getElementById('requestMoney')?.value || 0;
  const offerTile = document.getElementById('offerTile')?.value ?? '';
  const requestTile = document.getElementById('requestTile')?.value ?? '';

  send('trade_offer', {
    toId, offerMoney, requestMoney, offerTile, requestTile
  });
}

function tradeReply(accept) {
  send('trade_reply', { accept });
}

function playerCard(p) {
  const current = room.players[room.turnIndex]?.id === p.id;
  return `
    <div class="player-card" style="border-left:5px solid ${p.color}">
      <strong>${esc(p.name)}</strong>
      ${current ? ' ⭐' : ''}
      <div>${money(p.money)}</div>
      <small>${p.bankrupt ? 'দেউলিয়া' : p.connected ? 'অনলাইনে' : 'সংযোগ বিচ্ছিন্ন'}</small>
      <div>অবস্থান: ${p.position}</div>
    </div>`;
}

function tileCard(t) {
  const owner = room.players.find(p => p.id === t.ownerId);
  const current = room.players.find(p => p.id === myId);
  const ownedByMe = t.ownerId === myId;
  const color = t.groupColor || ({
    start:'#e2b84f',
    tax:'#b85d5d',
    chance:'#6b80bd',
    chest:'#6b9d85',
    jail:'#b58a5c',
    parking:'#777',
    gotojail:'#a44'
  })[t.type] || '#555';

  return `
    <div class="tile-card" style="border-top:7px solid ${color}">
      <small>${t.index}</small>
      <strong>${tileName(t)}</strong>
      ${t.price ? `<div>${money(t.price)}</div>` : ''}
      ${owner ? `<small>মালিক: ${esc(owner.name)}</small>` : ''}
      ${t.level ? `<small>বাড়ি/হোটেল: ${t.level}</small>` : ''}
      ${t.mortgaged ? '<small>বন্ধক</small>' : ''}
      ${ownedByMe && t.type === 'property' ? `
        <div class="tile-actions">
          ${button('বাড়ি তৈরি', 'build', t.index, !current || current.id !== room.players[room.turnIndex]?.id)}
          ${t.level > 0 ? button('ভবন বিক্রি', 'sellBuilding', t.index) : ''}
        </div>` : ''}
      ${ownedByMe && t.ownerId ? `
        <div class="tile-actions">
          ${t.mortgaged
            ? button('বন্ধক ছাড়াও', 'unmortgage', t.index)
            : button('বন্ধক রাখো', 'mortgage', t.index)}
        </div>` : ''}
    </div>`;
}

function gameActions(me, isTurn) {
  if (!isTurn) return '<p>অন্য খেলোয়াড়ের চাল চলছে।</p>';

  if (room.stage === 'roll') {
    return `
      <h3>তোমার চাল</h3>
      ${me.inJail ? `
        <p>তুমি কোতোয়ালি থানায় আছো।</p>
        ${button('৫০ টাকা জরিমানা দিয়ে বের হও', 'payJail')}
        ${me.jailCards > 0 ? button('বের হওয়ার কার্ড ব্যবহার', 'useJailCard') : ''}
      ` : ''}
      ${button('🎲 পাশা ফেলো', 'rollDice')}
    `;
  }

  if (room.stage === 'buy') {
    const t = room.board[room.pending?.tileIndex];
    return `
      <h3>সম্পত্তি কেনার সুযোগ!</h3>
      <p>${tileName(t)} — ${money(t?.price)}</p>
      ${button('কিনে নাও', 'buyProperty', {}, me.money < (t?.price || 0))}
      ${button('কিনব না', 'skipPurchase')}
    `;
  }

  if (room.stage === 'auction') {
    const auction = room.auction;
    if (auction?.currentBidderId !== myId) {
      return '<p>নিলামে অন্য খেলোয়াড়ের ডাকের অপেক্ষা করো।</p>';
    }
    return `
      <h3>সম্পত্তির নিলাম</h3>
      <p>বর্তমান সর্বোচ্চ ডাক: ${money(auction.highestBid)}</p>
      <input id="bidAmount" type="number" min="${auction.highestBid + 1 || 2}" placeholder="তোমার ডাকের পরিমাণ">
      ${button('ডাক দাও', 'bid')}
      ${button('নিলাম থেকে সরে দাঁড়াও', 'passAuction')}
    `;
  }

  if (room.stage === 'debt') {
    return `
      <h3>টাকা পরিশোধ বাকি!</h3>
      <p>বাকি: ${money(room.pendingDebt?.amount)}</p>
      <p>সম্পত্তি বন্ধক রাখো অথবা ভবন বিক্রি করো।</p>
      ${button('দেউলিয়া ঘোষণা', 'bankrupt')}
    `;
  }

  if (room.stage === 'manage') {
    return `
      <h3>চাল শেষ</h3>
      <p>সম্পত্তি পরিচালনা বা বিনিময় করতে পারো।</p>
      ${button('চাল শেষ করো', 'endTurn')}
    `;
  }

  return '';
}

function tradePanel() {
  const others = room.players.filter(p => p.id !== myId && !p.bankrupt);
  const mine = room.board.filter(t => t.ownerId === myId);
  const available = room.board.filter(t => t.ownerId && t.ownerId !== myId);

  return `
    <details>
      <summary>সম্পত্তি ও টাকা বিনিময়</summary>
      <div class="panel">
        <label>যার সঙ্গে বিনিময় করবে</label>
        <select id="tradePlayer">
          ${others.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}
        </select>

        <label>তুমি কত টাকা দেবে?</label>
        <input id="offerMoney" type="number" min="0" value="0">

        <label>তুমি কত টাকা চাইবে?</label>
        <input id="requestMoney" type="number" min="0" value="0">

        <label>তোমার কোন সম্পত্তি দেবে?</label>
        <select id="offerTile">
          <option value="">কোনোটিই নয়</option>
          ${mine.map(t => `<option value="${t.index}">${esc(t.name)}</option>`).join('')}
        </select>

        <label>কোন সম্পত্তি চাইবে?</label>
        <select id="requestTile">
          <option value="">কোনোটিই নয়</option>
          ${available.map(t => `<option value="${t.index}">${esc(t.name)}</option>`).join('')}
        </select>

        ${button('বিনিময়ের প্রস্তাব পাঠাও', 'tradeOffer')}
      </div>
    </details>`;
}

function render() {
  if (!room) {
    app.innerHTML = `
      <h1>🏙️ ফরিদপুর বোর্ড গেম</h1>
      <p>বন্ধুদের সঙ্গে অনলাইনে সম্পত্তি কেনাবেচার খেলা খেলো!</p>
      ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
      <div class="panel">
        <input id="playerName" maxlength="18" placeholder="তোমার নাম">
        <button onclick="createRoom()">নতুন রুম তৈরি করো</button>
        <hr>
        <input id="roomCode" maxlength="6" placeholder="৬ অক্ষরের রুম কোড">
        <button onclick="joinRoom()">রুমে যোগ দাও</button>
      </div>
      <p>প্রত্যেক খেলোয়াড় নিজের মোবাইল বা কম্পিউটার থেকে যোগ দিতে পারবে।</p>
      <p>সংযোগ: ${socket.connected ? 'অনলাইন' : 'সংযোগ হচ্ছে...'}</p>
    `;
    return;
  }

  const me = room.players.find(p => p.id === myId);
  const turn = room.players[room.turnIndex];
  const isTurn = turn?.id === myId;
  const pendingOffer = room.tradeProposal;
  const incomingOffer = pendingOffer?.toId === myId;
  const outgoingOffer = pendingOffer?.fromId === myId;

  app.innerHTML = `
    <header>
      <h1>🏙️ ফরিদপুর বোর্ড গেম</h1>
      <div>রুম কোড: <strong>${esc(room.code)}</strong>
        <button onclick="navigator.clipboard.writeText('${esc(room.code)}')">কপি</button>
      </div>
      <p>${room.phase === 'lobby' ? 'খেলা শুরুর অপেক্ষা' : room.phase === 'finished' ? 'খেলা শেষ' : 'খেলা চলছে'}</p>
      ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
    </header>

    <section class="panel">
      <h2>খেলোয়াড়</h2>
      <div class="players">
        ${room.players.map(playerCard).join('')}
      </div>
    </section>

    ${room.phase === 'lobby' ? `
      <section class="panel">
        <h2>রুমে সবাই যোগ দাও</h2>
        <p>খেলোয়াড়: ${room.players.length}/8</p>
        ${room.hostId === myId
          ? button('খেলা শুরু করো', 'startGame', {}, room.players.length < 2)
          : '<p>হোস্ট খেলা শুরু করলে খেলাটি শুরু হবে।</p>'}
      </section>` : ''}

    ${room.phase === 'playing' ? `
      <section class="panel">
        <h2>বর্তমান চাল: ${esc(turn?.name || '')}</h2>
        ${room.lastDice ? `<p>শেষ পাশা: ${room.lastDice.join(' + ')} = ${room.lastDice.reduce((a,b)=>a+b,0)}</p>` : ''}
        ${gameActions(me, isTurn)}
      </section>

      <section class="panel">
        <h2>বোর্ডের ৪০টি ঘর</h2>
        <div class="board">
          ${room.board.map(tileCard).join('')}
        </div>
      </section>

      <section class="panel">
        <h2>বিনিময়</h2>
        ${incomingOffer ? `
          <p>তোমার কাছে বিনিময়ের প্রস্তাব এসেছে!</p>
          ${button('গ্রহণ করো', 'tradeReply', true)}
          ${button('প্রত্যাখ্যান করো', 'tradeReply', false)}
        ` : outgoingOffer ? '<p>তোমার প্রস্তাবের উত্তরের অপেক্ষা চলছে।</p>' : tradePanel()}
      </section>
    ` : ''}

    ${room.phase === 'finished' ? `
      <section class="panel">
        <h2>🏆 খেলা শেষ!</h2>
        <p>বিজয়ী: ${esc(room.players.find(p => p.id === room.winnerId)?.name || 'কেউ নেই')}</p>
      </section>` : ''}

    <section class="panel">
      <h2>খেলার ইতিহাস</h2>
      <div class="history">
        ${room.log.slice().reverse().map(item => `<p>${esc(item.text)}</p>`).join('')}
      </div>
    </section>

    <section class="panel">
      <h2>বন্ধুদের সঙ্গে চ্যাট</h2>
      <div class="history">
        ${room.chat.map(c => `<p><strong>${esc(c.name)}:</strong> ${esc(c.text)}</p>`).join('')}
      </div>
      <div class="chat-input">
        <input id="chatInput" maxlength="180" placeholder="বার্তা লেখো...">
        <button onclick="sendChat()">পাঠাও</button>
      </div>
    </section>
  `;
}

render();
