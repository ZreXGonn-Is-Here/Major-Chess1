
import { Chess } from
  "https://esm.sh/chess.js@1.0.0";

import {
  ref,
  get,
  set,
  onValue,
  runTransaction,
  onDisconnect,
  push,
  update
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

import { auth, db, guestLogin } from "./firebase-config.js";

const $ = id => document.getElementById(id);

const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// ==============================
// STATE
// ==============================

let uid = null;
let username = "";
let selectedAvatar = localStorage.getItem("majorChessAvatar") || "avatar-01.png";
let roomCode = null;
let roomRef = null;
let roomData = null;

let selectedSquare = null;
let possibleMoves = [];

let currentGame = new Chess();

let unsubscribeRoom = null;
let disconnectAction = null;

let joining = false;
let leaving = false;
let lastObservedMoveKey = null;
let observedInitialRoomSnapshot = false;
let shownResultKey = null;
let accountProfile = null;
let unsubscribeChat = null;
let serverTimeOffset = 0;
let onlineClockInterval = null;

// ==============================
// PIECES
// ==============================

const pieceImages = {
  wk: "wK.png",
  wq: "wQ.png",
  wr: "wR.png",
  wb: "wB.png",
  wn: "wN.png",
  wp: "wP.png",

  bk: "bK.png",
  bq: "bQ.png",
  br: "bR.png",
  bb: "bB.png",
  bn: "bN.png",
  bp: "bP.png"
};

function pieceImage(piece) {
  const key = piece.color + piece.type;
  return "assets/pieces/" + pieceImages[key];
}

// ==============================
// PROFILE AVATARS
// ==============================

const AVATAR_COUNT = 15;
const DEFAULT_AVATAR = "avatar-01.png";

function validAvatar(filename) {
  return /^avatar-(0[1-9]|1[0-5])\.png$/.test(filename || "");
}

function setPlayerAvatar(elementId, filename) {
  const image = $(elementId);
  if (!image) return;
  image.src = "assets/avatars/" + (validAvatar(filename) ? filename : DEFAULT_AVATAR);
}

function renderAvatarPicker() {
  const picker = $("avatarPicker");
  if (!picker) return;
  picker.innerHTML = "";

  for (let index = 1; index <= AVATAR_COUNT; index++) {
    const filename = `avatar-${String(index).padStart(2, "0")}.png`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "avatar-option" + (selectedAvatar === filename ? " selected" : "");
    button.setAttribute("aria-label", `Select avatar ${index}`);
    button.setAttribute("aria-pressed", selectedAvatar === filename ? "true" : "false");

    const image = document.createElement("img");
    image.src = "assets/avatars/" + filename;
    image.alt = `Avatar ${index}`;
    image.loading = "lazy";
    image.onerror = () => {
      image.remove();
      button.classList.add("avatar-missing");
      button.textContent = String(index).padStart(2, "0");
    };

    button.appendChild(image);
    button.addEventListener("click", () => {
      selectedAvatar = filename;
      localStorage.setItem("majorChessAvatar", filename);
      if (uid && auth.currentUser && !auth.currentUser.isAnonymous) {
        set(ref(db, `users/${uid}/avatar`), filename).catch(error => console.warn("Avatar profile update failed:", error));
      }
      renderAvatarPicker();
    });
    picker.appendChild(button);
  }
}

renderAvatarPicker();

// ==============================
// AUTHENTICATION
// ==============================

async function login() {
  try {
    if (!auth.currentUser) await guestLogin();
    uid = auth.currentUser.uid;
    accountProfile = null;
    const profileSnapshot = await get(ref(db, `users/${uid}`));
    accountProfile = profileSnapshot.exists() ? profileSnapshot.val() : null;
    if (accountProfile?.username && !$("username").value.trim()) {
      $("username").value = accountProfile.username;
    }
    if (validAvatar(accountProfile?.avatar)) {
      selectedAvatar = accountProfile.avatar;
      localStorage.setItem("majorChessAvatar", selectedAvatar);
      renderAvatarPicker();
    }
  } catch (error) {
    showMessage("Login gagal: " + error.message);
    throw error;
  }
}

async function persistAccountProfile() {
  if (!auth.currentUser || auth.currentUser.isAnonymous) return;
  await update(ref(db, `users/${uid}`), {
    username: username.slice(0, 18),
    avatar: selectedAvatar,
    updatedAt: serverNow()
  });
  accountProfile = { ...(accountProfile || {}), username, avatar: selectedAvatar };
}

// ==============================
// UI HELPERS
// ==============================

function showMessage(message) {
  $("message").textContent = message;
}

function showGame() {
  $("home").hidden = true;
  $("game").hidden = false;
}

function showHome() {
  $("home").hidden = false;
  $("game").hidden = true;
}

function showStatus(message) {
  $("gameStatus").textContent = message;
}

function getMyColor(data = roomData) {
  if (!data || !uid) return null;

  if (data.white?.uid === uid) return "w";
  if (data.black?.uid === uid) return "b";

  return null;
}

function serverNow() {
  return Date.now() + serverTimeOffset;
}

function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function renderClocks() {
  if (!roomData?.clocks) return;
  const active = roomData.status === "playing" ? currentGame.turn() : null;
  const values = { w: Number(roomData.clocks.w) || 0, b: Number(roomData.clocks.b) || 0 };
  if (active && roomData.turnStartedAt) {
    values[active] = Math.max(0, values[active] - (serverNow() - Number(roomData.turnStartedAt)));
  }
  for (const color of ["w", "b"]) {
    const id = color === "w" ? "white" : "black";
    const value = values[color];
    $(id + "Clock").textContent = formatClock(value);
    $(id + "ClockCard").classList.toggle("active-clock", active === color);
    $(id + "ClockCard").classList.toggle("low-time", value <= 10000);
  }
}

async function checkOnlineTimeout() {
  if (!roomRef || !roomData || roomData.status !== "playing" || !roomData.clocks || !roomData.turnStartedAt) return;
  const localTurn = currentGame.turn();
  const localRemaining = Number(roomData.clocks[localTurn] || 0) - (serverNow() - Number(roomData.turnStartedAt));
  if (localRemaining > 0) return;
  const now = serverNow();
  try {
    await runTransaction(roomRef, room => {
      if (!room || room.status !== "playing" || !room.fen || !room.turnStartedAt || !room.clocks) return;
      let turn;
      try { turn = new Chess(room.fen).turn(); } catch { return; }
      const remaining = Number(room.clocks[turn] || 0) - (now - Number(room.turnStartedAt));
      if (remaining > 0) return;
      room.clocks[turn] = 0;
      room.status = "finished";
      room.result = turn === "w" ? "Black wins on time" : "White wins on time";
      room.finishedAt = now;
      room.turnStartedAt = null;
      return room;
    });
  } catch (error) {
    console.warn("Clock sync warning:", error);
  }
}

function renderChat(messages) {
  const container = $("chatMessages");
  if (!container) return;
  container.innerHTML = "";
  const entries = Object.entries(messages || {}).sort((a, b) => (a[1]?.createdAt || 0) - (b[1]?.createdAt || 0)).slice(-50);
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "chat-empty";
    empty.textContent = "Messages from both players appear here.";
    container.appendChild(empty);
    return;
  }
  for (const [, message] of entries) {
    if (!message || typeof message.text !== "string") continue;
    const item = document.createElement("article");
    item.className = "chat-message" + (message.uid === uid ? " mine" : "");
    const meta = document.createElement("div");
    meta.className = "chat-meta";
    const name = document.createElement("strong");
    name.textContent = message.name || "Player";
    const time = document.createElement("span");
    time.textContent = new Date(message.createdAt || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const body = document.createElement("p");
    body.textContent = message.text;
    meta.append(name, time);
    item.append(meta, body);
    container.appendChild(item);
  }
  container.scrollTop = container.scrollHeight;
}

function startChatListener(code) {
  if (unsubscribeChat) unsubscribeChat();
  $("chatState").textContent = "LIVE";
  unsubscribeChat = onValue(ref(db, `rooms/${code}/chat`), snapshot => renderChat(snapshot.val() || {}), error => {
    $("chatState").textContent = "CHAT ERROR";
    console.warn("Chat listener:", error);
  });
}

async function sendChatMessage(event) {
  event.preventDefault();
  const input = $("chatInput");
  const text = input.value.trim();
  if (!text || !roomCode || !uid) return;
  if (text.length > 300) return;
  try {
    const messageRef = push(ref(db, `rooms/${roomCode}/chat`));
    await set(messageRef, { uid, name: username || accountProfile?.username || "Player", text, createdAt: serverNow() });
    input.value = "";
  } catch (error) {
    $("chatState").textContent = "SEND FAILED";
    showStatus("Chat gagal dikirim: " + error.message);
  }
}

// ==============================
// DISCONNECT HANDLING
// ==============================

async function registerPresence(code) {
  const presenceRef = ref(
    db,
    `rooms/${code}/presence/${uid}`
  );

  disconnectAction = onDisconnect(presenceRef);

  await disconnectAction.remove();

  await set(presenceRef, true);
}

// ==============================
// CREATE ROOM
// ==============================

async function createRoom() {
  if (joining || leaving) return;

  try {
    joining = true;
    await login();
    username = $("username").value.trim() || accountProfile?.username || "Player";
    $("username").value = username;
    await persistAccountProfile();
    const selectedMinutes = Number($("onlineTimeMinutes").value);
    if (!Number.isInteger(selectedMinutes) || selectedMinutes < 1 || selectedMinutes > 30) {
      showMessage("Timer harus antara 1 sampai 30 menit.");
      return;
    }
    const initialClock = selectedMinutes * 60 * 1000;

    let code = null;
    let newRef = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = Math.random()
        .toString(36)
        .substring(2, 8)
        .toUpperCase();

      const candidateRef = ref(
        db,
        `rooms/${candidate}`
      );

      const result = await runTransaction(
        candidateRef,
        room => {
          if (room !== null) return;

          return {
            white: {
              uid,
              name: username,
              avatar: selectedAvatar
            },

            black: null,

            presence: {},

            fen: START_FEN,

            status: "waiting",

            lastMove: null,
            result: null,
            timeControlMinutes: selectedMinutes,
            clocks: { w: initialClock, b: initialClock },
            turnStartedAt: null,
            chat: null,

            createdAt: serverNow()
          };
        }
      );

      if (result.committed) {
        code = candidate;
        newRef = candidateRef;
        break;
      }
    }

    if (!code) {
      showMessage("Gagal membuat room. Coba lagi.");
      return;
    }

    currentGame = new Chess();

    await registerPresence(code);

    enterRoom(code, newRef);

  } catch (error) {
    showMessage(
      "Gagal membuat room: " + error.message
    );
  } finally {
    joining = false;
  }
}

// ==============================
// JOIN ROOM - FIXED
// ==============================

async function joinRoom() {
  if (joining || leaving) return;

  let pendingDisconnect = null;
  let presenceRef = null;
  let blackRef = null;
  let joined = false;

  try {
    const code = $("roomCode")
      .value.trim()
      .toUpperCase();

    if (!code) {
      showMessage("Masukkan kode room.");
      return;
    }

    joining = true;
    await login();
    username = $("username").value.trim() || accountProfile?.username || "Player";
    $("username").value = username;
    await persistAccountProfile();

    const targetRef = ref(
      db,
      `rooms/${code}`
    );

    // Periksa room terlebih dahulu.
    const snapshot = await get(targetRef);

    if (!snapshot.exists()) {
      showMessage("Room tidak ditemukan.");
      return;
    }

    const existing = snapshot.val();

    if (
      existing.white?.uid === uid ||
      existing.black?.uid === uid
    ) {
      showMessage("Kamu sudah berada di room ini.");
      return;
    }

    if (existing.status !== "waiting") {
      showMessage("Room sedang dimainkan atau sudah selesai.");
      return;
    }

    // Slot Black harus benar-benar kosong.
    if (
      existing.black !== null &&
      existing.black !== undefined
    ) {
      showMessage("Slot Black sudah terisi.");
      return;
    }

    // Siapkan presence pemain.
    presenceRef = ref(
      db,
      `rooms/${code}/presence/${uid}`
    );

    pendingDisconnect = onDisconnect(presenceRef);

    await pendingDisconnect.remove();
    await set(presenceRef, true);

    // ==================================
    // FIX UTAMA:
    // TRANSAKSI HANYA PADA SLOT BLACK
    // ==================================

    blackRef = ref(
      db,
      `rooms/${code}/black`
    );

    const claimResult = await runTransaction(
      blackRef,
      currentBlack => {
        // Kalau sudah ada pemain Black,
        // batalkan transaksi.
        if (
          currentBlack !== null &&
          currentBlack !== undefined
        ) {
          return;
        }

        // Klaim slot Black.
        return {
          uid,
          name: username,
          avatar: selectedAvatar
        };
      }
    );

    if (!claimResult.committed) {
      await pendingDisconnect.cancel();
      await set(presenceRef, null);

      showMessage(
        "Slot Black baru saja diambil pemain lain. Coba room lain."
      );

      return;
    }

    // ==================================
    // UPDATE STATUS ROOM
    // ==================================

    try {
      const selectedMinutes = Number(existing.timeControlMinutes) || 10;
      const defaultClock = selectedMinutes * 60 * 1000;
      await update(targetRef, {
        status: "playing",
        timeControlMinutes: selectedMinutes,
        clocks: existing.clocks || { w: defaultClock, b: defaultClock },
        turnStartedAt: serverNow()
      });

    } catch (statusError) {
      // Jika status gagal diperbarui,
      // lepaskan kembali slot Black milik kita.

      await runTransaction(
        blackRef,
        currentBlack => {
          if (currentBlack?.uid === uid) {
            return null;
          }

          return;
        }
      );

      await pendingDisconnect.cancel();
      await set(presenceRef, null);

      throw statusError;
    }

    disconnectAction = pendingDisconnect;
    joined = true;

    currentGame = new Chess(
      existing.fen || START_FEN
    );

    enterRoom(code, targetRef);

  } catch (error) {
    // Bersihkan presence jika proses join gagal.
    if (!joined) {
      try {
        if (pendingDisconnect) {
          await pendingDisconnect.cancel();
        }

        if (presenceRef) {
          await set(presenceRef, null);
        }
      } catch (cleanupError) {
        console.error(
          "Presence cleanup error:",
          cleanupError
        );
      }
    }

    showMessage(
      "Gagal bergabung: " + error.message
    );

  } finally {
    joining = false;
  }
}

// ==============================
// ENTER ROOM
// ==============================

function enterRoom(code, targetRef = null) {
  if (unsubscribeRoom) {
    unsubscribeRoom();
    unsubscribeRoom = null;
  }

  roomCode = code;
  roomData = null;
  lastObservedMoveKey = null;
  observedInitialRoomSnapshot = false;
  shownResultKey = null;

  roomRef = targetRef || ref(
    db,
    `rooms/${code}`
  );

  $("roomLabel").textContent =
    "ROOM " + code;

  selectedSquare = null;
  possibleMoves = [];

  showGame();
  startChatListener(code);

  unsubscribeRoom = onValue(
    roomRef,

    snapshot => {
      if (!snapshot.exists()) {
        roomData = null;

        showStatus("Room tidak tersedia.");

        return;
      }

      roomData = snapshot.val();

      const observedMove = roomData.lastMove || null;
      const observedMoveKey = observedMove
        ? `${observedMove.from || ""}-${observedMove.to || ""}-${observedMove.san || ""}`
        : null;
      if (observedInitialRoomSnapshot) {
        if (observedMoveKey && observedMoveKey !== lastObservedMoveKey) {
          window.MajorChessAudio?.move();
        }
      } else {
        observedInitialRoomSnapshot = true;
      }
      lastObservedMoveKey = observedMoveKey;

      if (roomData.fen) {
        try {
          currentGame.load(roomData.fen);
        } catch (error) {
          showStatus("Data permainan tidak valid.");
          return;
        }
      }

      if (!getMyColor()) {
        showStatus("Kamu tidak lagi berada di room ini.");
        return;
      }

      renderGame();
      renderClocks();
      if (roomData.status === "finished" && roomData.result) {
        showOnlineResult(roomData.result);
      }
    },

    error => {
      showStatus(
        "Koneksi gagal: " + error.message
      );
    }
  );
}

// ==============================
// RENDER CHESS BOARD
// ==============================

function renderBoard() {
  const board = $("board");

  board.innerHTML = "";

  if (!roomData) return;

  const boardArray = currentGame.board();

  const isBlack = getMyColor() === "b";

  const lastMove = roomData.lastMove || null;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {

      const actualRow = isBlack
        ? 7 - row
        : row;

      const actualCol = isBlack
        ? 7 - col
        : col;

      const position =
        "abcdefgh"[actualCol] +
        (8 - actualRow);

      const square = document.createElement("button");

      square.type = "button";

      square.className =
        "square " +
        (
          (actualRow + actualCol) % 2 === 0
            ? "light"
            : "dark"
        );

      const piece =
        boardArray[actualRow][actualCol];

      if (selectedSquare === position) {
        square.classList.add("selected");
      }

      if (
        lastMove &&
        (
          lastMove.from === position ||
          lastMove.to === position
        )
      ) {
        square.classList.add("last-move");
      }

      const possible = possibleMoves.find(
        move => move.to === position
      );

      if (possible) {
        square.classList.add(
          piece ? "capture" : "possible"
        );
      }

      if (
        currentGame.isCheck() &&
        piece?.type === "k" &&
        piece.color === currentGame.turn()
      ) {
        square.classList.add("in-check");
      }

      if (piece) {
        const image = document.createElement("img");

        image.src = pieceImage(piece);

        image.alt =
          (piece.color === "w" ? "White " : "Black ") +
          piece.type;

        image.draggable = false;

        image.onerror = () => {
          image.remove();

          square.textContent =
            piece.color === "w"
              ? "♔"
              : "♚";
        };

        square.appendChild(image);
      }

      square.addEventListener(
        "click",
        () => handleSquareClick(position)
      );

      board.appendChild(square);
    }
  }
}

// ==============================
// SQUARE INTERACTION
// ==============================

function handleSquareClick(position) {
  if (
    !roomData ||
    roomData.status !== "playing"
  ) {
    return;
  }

  const myColor = getMyColor();

  if (!myColor) return;

  if (currentGame.turn() !== myColor) {
    return;
  }

  const piece = currentGame.get(position);

  if (!selectedSquare) {
    if (piece && piece.color === myColor) {
      selectedSquare = position;

      possibleMoves = currentGame.moves({
        square: position,
        verbose: true
      });

      renderBoard();
    }

    return;
  }

  if (piece && piece.color === myColor) {
    selectedSquare = position;

    possibleMoves = currentGame.moves({
      square: position,
      verbose: true
    });

    renderBoard();

    return;
  }

  const from = selectedSquare;
  const to = position;

  selectedSquare = null;
  possibleMoves = [];

  renderBoard();

  makeMove(from, to);
}

// ==============================
// MAKE MOVE
// ==============================

async function makeMove(from, to) {
  try {
    if (!roomRef) return;

    const result = await runTransaction(
      roomRef,

      room => {
        if (
          !room ||
          room.status !== "playing"
        ) {
          return;
        }

        const myColor =
          room.white?.uid === uid
            ? "w"
            : room.black?.uid === uid
              ? "b"
              : null;

        if (!myColor) return;

        const game = new Chess(room.fen);
        if (game.turn() !== myColor) return;

        const now = serverNow();
        const baseClock = (Number(room.timeControlMinutes) || 10) * 60000;
        room.clocks = room.clocks || { w: baseClock, b: baseClock };
        const elapsed = Math.max(0, now - Number(room.turnStartedAt || now));
        const remaining = Math.max(0, Number(room.clocks[myColor] || 0) - elapsed);
        if (remaining <= 0) {
          room.clocks[myColor] = 0;
          room.status = "finished";
          room.result = myColor === "w" ? "Black wins on time" : "White wins on time";
          room.finishedAt = now;
          room.turnStartedAt = null;
          return room;
        }
        room.clocks[myColor] = remaining;

        try {
          const move = game.move({
            from,
            to,
            promotion: "q"
          });

          if (!move) return;

          room.fen = game.fen();

          room.lastMove = {
            from,
            to,
            san: move.san
          };

          if (game.isGameOver()) {
            room.status = "finished";
            room.turnStartedAt = null;

            if (game.isCheckmate()) {
              room.result =
                myColor === "w"
                  ? "White wins"
                  : "Black wins";
            } else {
              room.result = "Draw";
            }
          } else {
            room.turnStartedAt = now;
          }

          return room;

        } catch {
          return;
        }
      }
    );

    if (!result.committed) {
      showStatus("Langkah tidak diterima.");
    }

  } catch (error) {
    showStatus(
      "Error: " + error.message
    );
  }
}

// ==============================
// ONLINE RESULT VIDEO
// ==============================

function closeOnlineResult() {
  const modal = $("onlineResultModal");
  const video = $("onlineResultVideo");
  if (video) {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
  if (modal) modal.hidden = true;
  window.MajorChessAudio?.resumeMusic();
}

function showOnlineResult(result) {
  const modal = $("onlineResultModal");
  const video = $("onlineResultVideo");
  const title = $("onlineResultTitle");
  const description = $("onlineResultDescription");
  if (!modal || !video || !title || !description) return;

  const myColor = getMyColor();
  const resultText = String(result).toLowerCase();
  let outcome = "draw";
  if (resultText.includes("white wins")) outcome = myColor === "w" ? "win" : "lose";
  else if (resultText.includes("black wins")) outcome = myColor === "b" ? "win" : "lose";

  const resultKey = `${roomCode || "room"}:${result}:${outcome}`;
  if (shownResultKey === resultKey) return;
  shownResultKey = resultKey;

  title.textContent = outcome === "win" ? "VICTORY" : outcome === "lose" ? "DEFEAT" : "DRAW";
  description.textContent = result;
  video.pause();
  video.removeAttribute("src");
  video.removeAttribute("autoplay");

  if (outcome === "win" || outcome === "lose") {
    video.src = `assets/video/${outcome}.mp4`;
    video.hidden = false;
    video.load();
  } else {
    video.hidden = true;
  }

  window.MajorChessAudio?.pauseMusic();
  modal.hidden = false;

  if (outcome !== "draw") {
    const playback = video.play();
    if (playback?.catch) playback.catch(() => {
      // Autoplay with sound can be blocked; the visible video controls let the player start it.
    });
  }
}

$("closeOnlineResult")?.addEventListener("click", closeOnlineResult);
$("onlineResultModal")?.addEventListener("click", event => {
  if (event.target === $("onlineResultModal")) closeOnlineResult();
});

// ==============================
// RENDER GAME INFORMATION
// ==============================

function renderGame() {
  if (!roomData) return;

  const myColor = getMyColor();

  const isWhite = myColor === "w";

  $("myName").textContent =
    isWhite
      ? roomData.white?.name || username
      : roomData.black?.name || username;

  $("opponent").textContent =
    isWhite
      ? roomData.black?.name || "Waiting opponent..."
      : roomData.white?.name || "Waiting opponent...";

  $("myColor").textContent =
    isWhite ? "WHITE" : "BLACK";

  $("opponentColor").textContent =
    isWhite ? "BLACK" : "WHITE";

  const myPlayer = isWhite ? roomData.white : roomData.black;
  const opponentPlayer = isWhite ? roomData.black : roomData.white;
  setPlayerAvatar("myAvatar", myPlayer?.avatar);
  setPlayerAvatar("opponentAvatar", opponentPlayer?.avatar);

  renderBoard();
  renderClocks();

  if (roomData.status === "waiting") {
    showStatus("Menunggu pemain kedua...");
    return;
  }

  if (roomData.status === "finished") {
    showStatus(
      roomData.result || "Game selesai."
    );

    return;
  }

  const myTurn =
    currentGame.turn() === myColor;

  showStatus(
    myTurn
      ? "Giliran kamu!"
      : "Menunggu lawan..."
  );
}

// ==============================
// COPY ROOM CODE
// ==============================

$("copyBtn").addEventListener(
  "click",
  async () => {
    if (!roomCode) return;

    try {
      await navigator.clipboard.writeText(
        roomCode
      );

      showStatus("Kode room berhasil disalin!");

    } catch {
      showStatus(
        "Kode room: " + roomCode
      );
    }
  }
);

// ==============================
// LEAVE ROOM
// ==============================

async function leaveRoom() {
  if (leaving) return;

  if (!roomRef || !roomCode) {
    showHome();
    return;
  }

  leaving = true;
  closeOnlineResult();

  const oldRef = roomRef;
  const oldCode = roomCode;
  const myColor = getMyColor();

  try {
    if (disconnectAction) {
      await disconnectAction.cancel();
      disconnectAction = null;
    }

    const presenceRef = ref(
      db,
      `rooms/${oldCode}/presence/${uid}`
    );

    await set(presenceRef, null);

    const result = await runTransaction(
      oldRef,

      room => {
        if (!room) return;

        if (room.white?.uid === uid) {
          return null;
        }

        if (room.black?.uid === uid) {
          if (room.status === "playing" && room.turnStartedAt && room.clocks && room.fen) {
            try {
              const activeTurn = new Chess(room.fen).turn();
              const elapsed = Math.max(0, serverNow() - Number(room.turnStartedAt));
              room.clocks[activeTurn] = Math.max(0, Number(room.clocks[activeTurn] || 0) - elapsed);
            } catch { /* Keep the stored clock if the room FEN is invalid. */ }
          }
          room.black = null;
          room.status = "waiting";
          room.turnStartedAt = null;

          room.fen = START_FEN;

          room.lastMove = null;
          room.result = null;

          if (room.presence) {
            delete room.presence[uid];
          }

          return room;
        }

        return room;
      }
    );

    if (!result.committed) {
      showMessage(
        "Room sudah berubah. Tampilan tetap ditutup."
      );
    }

  } catch (error) {
    showMessage(
      "Gagal memperbarui room: " + error.message
    );

  } finally {
    if (unsubscribeRoom) {
      unsubscribeRoom();
      unsubscribeRoom = null;
    }
    if (unsubscribeChat) {
      unsubscribeChat();
      unsubscribeChat = null;
    }

    roomRef = null;
    roomCode = null;
    roomData = null;

    selectedSquare = null;
    possibleMoves = [];

    currentGame = new Chess();

    showHome();

    if (myColor === "b") {
      showMessage(
        "Kamu keluar. Slot Black sudah dikosongkan."
      );
    } else {
      showMessage(
        "Kamu keluar dari room."
      );
    }

    leaving = false;
  }
}

$("leaveBtn").addEventListener(
  "click",
  leaveRoom
);

// ==============================
// BUTTON EVENTS
// ==============================
$("chatForm")?.addEventListener("submit", sendChatMessage);
onValueServerOffset();
function onValueServerOffset() {
  onValue(ref(db, ".info/serverTimeOffset"), snapshot => {
    serverTimeOffset = Number(snapshot.val()) || 0;
  });
}
onlineClockInterval = setInterval(() => {
  renderClocks();
  checkOnlineTimeout();
}, 250);

$("createBtn").addEventListener(
  "click",
  createRoom
);

$("joinBtn").addEventListener(
  "click",
  joinRoom
);

// Enter key support.

$("roomCode").addEventListener(
  "keydown",
  event => {
    if (event.key === "Enter") {
      joinRoom();
    }
  }
);

$("username").addEventListener(
  "keydown",
  event => {
    if (event.key === "Enter") {
      createRoom();
    }
  }
);
