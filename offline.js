import { Chess } from "https://esm.sh/chess.js@1.0.0";

const $ = (id) => document.getElementById(id);
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const PIECES = {
  wk: "wK.png", wq: "wQ.png", wr: "wR.png", wb: "wB.png", wn: "wN.png", wp: "wP.png",
  bk: "bK.png", bq: "bQ.png", br: "bR.png", bb: "bB.png", bn: "bN.png", bp: "bP.png"
};
const PIECE_NAMES = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" };

let chess = new Chess(START_FEN);
let selectedSquare = null;
let legalMoves = [];
let flipped = false;
let pendingPromotion = null;
let finished = false;
let players = { w: "Player 1", b: "Player 2" };
let lastMove = null;
let clockDurationMs = 10 * 60 * 1000;
let clocks = { w: clockDurationMs, b: clockDurationMs };
let turnStartedAt = null;
let clockInterval = null;

function imageFor(piece) {
  return `assets/pieces/${PIECES[piece.color + piece.type]}`;
}

function stopClock() {
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = null;
}
function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
function renderClocks() {
  const active = chess.turn();
  const now = Date.now();
  const shown = { ...clocks };
  if (!finished && turnStartedAt !== null) shown[active] = Math.max(0, shown[active] - (now - turnStartedAt));
  for (const color of ["w", "b"]) {
    const id = color === "w" ? "white" : "black";
    const value = shown[color];
    $(id + "Clock").textContent = formatClock(value);
    $(id + "ClockCard").classList.toggle("active-clock", !finished && active === color);
    $(id + "ClockCard").classList.toggle("low-time", value <= 10000);
  }
}
function finishOnTime(flaggedColor) {
  if (finished) return;
  clocks[flaggedColor] = 0;
  finished = true;
  stopClock();
  const winner = flaggedColor === "w" ? "Black" : "White";
  const winnerName = flaggedColor === "w" ? players.b : players.w;
  showResult(`${winner} Wins`, `${winnerName} wins on time.`);
  renderClocks();
}
function showHome() {
  stopClock();
  $("home").hidden = false;
  $("game").hidden = true;
  $("resultModal").hidden = true;
  $("promotionModal").hidden = true;
}

function startMatch() {
  const requestedMinutes = Number($("offlineTimeMinutes").value);
  if (!Number.isInteger(requestedMinutes) || requestedMinutes < 1 || requestedMinutes > 30) {
    $("message").textContent = "Timer harus antara 1 sampai 30 menit.";
    return;
  }
  clockDurationMs = requestedMinutes * 60 * 1000;
  clocks = { w: clockDurationMs, b: clockDurationMs };
  turnStartedAt = Date.now();
  stopClock();
  clockInterval = setInterval(() => {
    if (finished || turnStartedAt === null) return;
    const active = chess.turn();
    if (clocks[active] - (Date.now() - turnStartedAt) <= 0) finishOnTime(active);
    else renderClocks();
  }, 200);
  players.w = $("whiteName").value.trim() || "Player 1";
  players.b = $("blackName").value.trim() || "Player 2";
  chess = new Chess(START_FEN);
  selectedSquare = null;
  legalMoves = [];
  flipped = false;
  pendingPromotion = null;
  finished = false;
  lastMove = null;
  $("whitePlayerLabel").textContent = players.w;
  $("blackPlayerLabel").textContent = players.b;
  $("home").hidden = true;
  $("game").hidden = false;
  $("resultModal").hidden = true;
  $("promotionModal").hidden = true;
  render();
  renderClocks();
}

function squareName(file, rank) {
  return "abcdefgh"[file] + (8 - rank);
}

function renderBoard() {
  const board = $("board");
  board.innerHTML = "";
  const rows = flipped ? [...Array(8).keys()].reverse() : [...Array(8).keys()];
  const cols = flipped ? [...Array(8).keys()].reverse() : [...Array(8).keys()];
  const boardState = chess.board();
  const checkSquare = chess.isCheck() ? findKingSquare(chess.turn()) : null;

  for (const row of rows) {
    for (const col of cols) {
      const square = document.createElement("button");
      const position = squareName(col, row);
      const piece = boardState[row][col];
      square.type = "button";
      square.className = `square ${((row + col) % 2 === 0) ? "light" : "dark"}`;
      square.setAttribute("aria-label", `${position}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : " empty"}`);
      square.dataset.square = position;

      if (selectedSquare === position) square.classList.add("selected");
      if (lastMove && (lastMove.from === position || lastMove.to === position)) square.classList.add("last-move");
      if (checkSquare === position) square.classList.add("in-check");

      const move = legalMoves.find((candidate) => candidate.to === position);
      if (move) square.classList.add(piece ? "capture" : "possible");

      if (piece) {
        const img = document.createElement("img");
        img.src = imageFor(piece);
        img.alt = `${piece.color === "w" ? "White" : "Black"} ${PIECE_NAMES[piece.type] || piece.type}`;
        img.draggable = false;
        img.onerror = () => {
          img.remove();
          square.classList.add("missing-piece");
          square.title = `Missing asset: ${imageFor(piece)}`;
        };
        square.appendChild(img);
      }

      if (!flipped && col === 0) {
        const rank = document.createElement("span");
        rank.className = "rank-coordinate";
        rank.textContent = String(8 - row);
        square.appendChild(rank);
      }
      if (flipped && col === 7) {
        const rank = document.createElement("span");
        rank.className = "rank-coordinate rank-coordinate-right";
        rank.textContent = String(8 - row);
        square.appendChild(rank);
      }

      square.addEventListener("click", () => handleSquareClick(position));
      board.appendChild(square);
    }
  }
  renderCoordinates();
}

function renderCoordinates() {
  const files = flipped ? "hgfedcba".split("") : "abcdefgh".split("");
  document.querySelectorAll(".top-coordinates, .bottom-coordinates").forEach((row) => {
    row.innerHTML = "";
    files.forEach((file) => {
      const span = document.createElement("span");
      span.textContent = file;
      row.appendChild(span);
    });
  });
}

function findKingSquare(color) {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === "k" && piece.color === color) return squareName(c, r);
    }
  }
  return null;
}

function handleSquareClick(position) {
  if (finished || pendingPromotion) return;
  const piece = chess.get(position);

  if (!selectedSquare) {
    if (piece && piece.color === chess.turn()) {
      selectSquare(position);
    }
    return;
  }

  if (piece && piece.color === chess.turn()) {
    selectSquare(position);
    return;
  }

  const candidates = legalMoves.filter((move) => move.to === position);
  if (!candidates.length) {
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
    return;
  }

  if (candidates.some((move) => move.promotion)) {
    pendingPromotion = { from: selectedSquare, to: position };
    openPromotion();
    return;
  }

  makeMove(selectedSquare, position);
}

function selectSquare(position) {
  selectedSquare = position;
  legalMoves = chess.moves({ square: position, verbose: true });
  renderBoard();
}

function makeMove(from, to, promotion = "q") {
  try {
    const movingColor = chess.turn();
    const elapsed = turnStartedAt === null ? 0 : Date.now() - turnStartedAt;
    const remaining = Math.max(0, clocks[movingColor] - elapsed);
    if (remaining <= 0) { finishOnTime(movingColor); return; }
    const move = chess.move({ from, to, promotion });
    if (!move) return;
    clocks[movingColor] = remaining;
    window.MajorChessAudio?.move();
    lastMove = { from: move.from, to: move.to };
    selectedSquare = null;
    legalMoves = [];
    pendingPromotion = null;
    $("promotionModal").hidden = true;
    turnStartedAt = Date.now();
    render();
    renderClocks();
    if (chess.isGameOver()) finishFromPosition();
  } catch (error) {
    console.error("Move rejected:", error);
  }
}

function openPromotion() {
  const color = chess.turn();
  document.querySelectorAll("[data-promotion]").forEach((button) => {
    const type = button.dataset.promotion;
    button.innerHTML = `<img src="assets/pieces/${PIECES[color + type]}" alt="${PIECE_NAMES[type]}"><span>${PIECE_NAMES[type]}</span>`;
  });
  $("promotionModal").hidden = false;
}

function finishFromPosition() {
  finished = true;
  let title = "Match Drawn";
  let description = "The match ended in a draw.";
  if (chess.isCheckmate()) {
    const winner = chess.turn() === "w" ? "Black" : "White";
    const winnerName = chess.turn() === "w" ? players.b : players.w;
    title = `${winner} Wins`;
    description = `${winnerName} wins by checkmate.`;
  } else if (chess.isStalemate()) {
    description = "Stalemate. The game is a draw.";
  } else if (chess.isThreefoldRepetition()) {
    description = "Draw by threefold repetition.";
  } else if (chess.isInsufficientMaterial()) {
    description = "Draw by insufficient material.";
  } else if (chess.isDraw()) {
    description = "The game is drawn under the chess rules.";
  }
  showResult(title, description);
}

function showResult(title, description) {
  finished = true;
  stopClock();
  renderClocks();
  $("resultTitle").textContent = title;
  $("resultDescription").textContent = description;
  $("resultModal").hidden = false;
}

function renderStatus() {
  const turn = chess.turn();
  const name = players[turn];
  const colorName = turn === "w" ? "WHITE" : "BLACK";
  let status = `${name} to move`;
  if (chess.isCheck()) status += " · CHECK";
  $("gameStatus").textContent = status;
  $("turnLabel").textContent = colorName;
  $("statusDot").classList.toggle("status-dot-check", chess.isCheck());
  $("whiteTurnTag").textContent = turn === "w" ? "YOUR TURN" : "WAITING";
  $("blackTurnTag").textContent = turn === "b" ? "YOUR TURN" : "WAITING";
  $("whitePlayerCard").classList.toggle("active-player", turn === "w" && !finished);
  $("blackPlayerCard").classList.toggle("active-player", turn === "b" && !finished);
  $("moveCount").textContent = String(Math.ceil(chess.history().length / 2));
}

function renderHistory() {
  const list = $("moveHistory");
  const history = chess.history();
  list.innerHTML = "";
  $("historyCount").textContent = `${history.length} PLIES`;
  if (!history.length) {
    const empty = document.createElement("li");
    empty.className = "empty-history";
    empty.textContent = "The match has not started.";
    list.appendChild(empty);
    return;
  }
  for (let i = 0; i < history.length; i += 2) {
    const row = document.createElement("li");
    row.className = "history-row";
    const number = document.createElement("span");
    number.className = "history-number";
    number.textContent = `${Math.floor(i / 2) + 1}.`;
    const white = document.createElement("span");
    white.textContent = history[i] || "—";
    const black = document.createElement("span");
    black.textContent = history[i + 1] || "";
    row.append(number, white, black);
    list.appendChild(row);
  }
  list.scrollTop = list.scrollHeight;
}

function render() {
  renderBoard();
  renderStatus();
  renderHistory();
}

function undoMove() {
  if (finished || chess.history().length === 0) return;
  const active = chess.turn();
  const elapsed = turnStartedAt === null ? 0 : Date.now() - turnStartedAt;
  clocks[active] = Math.max(0, clocks[active] - elapsed);
  if (clocks[active] <= 0) { finishOnTime(active); return; }
  chess.undo();
  turnStartedAt = Date.now();
  selectedSquare = null;
  legalMoves = [];
  pendingPromotion = null;
  const history = chess.history({ verbose: true });
  const previous = history[history.length - 1];
  lastMove = previous ? { from: previous.from, to: previous.to } : null;
  render();
  renderClocks();
}

function resetMatch() {
  stopClock();
  clocks = { w: clockDurationMs, b: clockDurationMs };
  turnStartedAt = Date.now();
  chess = new Chess(START_FEN);
  selectedSquare = null;
  legalMoves = [];
  pendingPromotion = null;
  finished = false;
  lastMove = null;
  flipped = false;
  $("resultModal").hidden = true;
  clockInterval = setInterval(() => {
    if (finished || turnStartedAt === null) return;
    const active = chess.turn();
    if (clocks[active] - (Date.now() - turnStartedAt) <= 0) finishOnTime(active);
    else renderClocks();
  }, 200);
  render();
  renderClocks();
}

function resign() {
  if (finished) return;
  const winnerColor = chess.turn() === "w" ? "Black" : "White";
  const winnerName = chess.turn() === "w" ? players.b : players.w;
  showResult(`${winnerColor} Wins`, `${winnerName} wins by resignation.`);
}

function agreeDraw() {
  if (finished) return;
  showResult("Draw Agreed", "Both players have agreed to a draw.");
}

$("startBtn").addEventListener("click", startMatch);
$("whiteName").addEventListener("keydown", (event) => { if (event.key === "Enter") startMatch(); });
$("blackName").addEventListener("keydown", (event) => { if (event.key === "Enter") startMatch(); });
$("leaveBtn").addEventListener("click", showHome);
$("brandHome").addEventListener("click", (event) => { event.preventDefault(); if (!$ ("game").hidden) showHome(); });
$("newGameBtn").addEventListener("click", resetMatch);
$("undoBtn").addEventListener("click", undoMove);
$("flipBtn").addEventListener("click", () => { flipped = !flipped; renderBoard(); });
$("resignBtn").addEventListener("click", resign);
$("drawBtn").addEventListener("click", agreeDraw);
$("rematchBtn").addEventListener("click", resetMatch);
$("resultLobbyBtn").addEventListener("click", showHome);
$("cancelPromotion").addEventListener("click", () => { pendingPromotion = null; $("promotionModal").hidden = true; });
document.querySelectorAll("[data-promotion]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!pendingPromotion) return;
    makeMove(pendingPromotion.from, pendingPromotion.to, button.dataset.promotion);
  });
});

// The lobby is the initial screen. Offline clocks run locally on this device.
showHome();
renderClocks();
