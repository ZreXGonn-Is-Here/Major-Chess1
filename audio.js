/* Major Chess Audio Controller
   Media files expected:
   assets/audio/lobby.mp3
   assets/audio/online-meme.mp3
   assets/audio/move.mp3
*/
(() => {
  const STORAGE_KEY = "majorChessAudioSettings";
  const mode = document.body?.dataset.audioMode || "lobby";
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
    catch { return {}; }
  })();

  let musicEnabled = saved.music !== false;
  let sfxEnabled = saved.sfx !== false;
  let musicPausedByOverlay = false;

  const musicTracks = {
    lobby: "assets/audio/lobby.mp3",
    online: "assets/audio/online-meme.mp3"
  };

  const backgroundMusic = new Audio(musicTracks[mode] || musicTracks.lobby);
  backgroundMusic.loop = true;
  backgroundMusic.preload = "auto";
  backgroundMusic.volume = 0.28;

  const moveSound = new Audio("assets/audio/move.mp3");
  moveSound.preload = "auto";
  moveSound.volume = 0.75;

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ music: musicEnabled, sfx: sfxEnabled }));
    } catch { /* Storage may be unavailable in private browsing. */ }
  }

  function updateButton() {
    const button = document.getElementById("majorChessAudioToggle");
    if (!button) return;
    button.textContent = `♫ MUSIC ${musicEnabled ? "ON" : "OFF"} · SFX ${sfxEnabled ? "ON" : "OFF"}`;
    button.setAttribute("aria-label", "Toggle background music and move sound");
    button.setAttribute("aria-pressed", String(musicEnabled || sfxEnabled));
  }

  async function playMusic() {
    if (!musicEnabled || mode === "offline" || musicPausedByOverlay) return;
    try {
      await backgroundMusic.play();
    } catch (error) {
      // Browsers may require a user gesture before playing audio.
    }
  }

  function pauseMusic() {
    musicPausedByOverlay = true;
    backgroundMusic.pause();
  }

  function resumeMusic() {
    musicPausedByOverlay = false;
    playMusic();
  }

  function playMove() {
    if (!sfxEnabled) return;
    try {
      moveSound.currentTime = 0;
      const playback = moveSound.play();
      if (playback?.catch) playback.catch(() => {});
    } catch { /* Ignore unavailable audio playback. */ }
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.id = "majorChessAudioToggle";
  toggle.style.cssText = [
    "position:fixed", "right:14px", "bottom:14px", "z-index:9999",
    "background:rgba(8,20,17,.94)", "color:#e8c77e", "border:1px solid #a98545",
    "border-radius:999px", "padding:10px 14px", "font:600 11px/1.2 system-ui",
    "letter-spacing:.04em", "box-shadow:0 4px 18px #0008", "cursor:pointer"
  ].join(";");

  toggle.addEventListener("click", () => {
    // One tap toggles both categories, matching the compact control label.
    musicEnabled = !musicEnabled;
    sfxEnabled = !sfxEnabled;
    if (!musicEnabled) backgroundMusic.pause();
    else playMusic();
    saveSettings();
    updateButton();
  });

  function mount() {
    if (!document.body) return;
    document.body.appendChild(toggle);
    updateButton();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }

  // Start background music after the first user interaction to satisfy autoplay policies.
  document.addEventListener("pointerdown", playMusic, { once: true });
  document.addEventListener("keydown", playMusic, { once: true });

  window.MajorChessAudio = {
    move: playMove,
    pauseMusic,
    resumeMusic,
    setMusicEnabled(enabled) {
      musicEnabled = Boolean(enabled);
      if (musicEnabled) playMusic(); else backgroundMusic.pause();
      saveSettings();
      updateButton();
    },
    setSfxEnabled(enabled) {
      sfxEnabled = Boolean(enabled);
      saveSettings();
      updateButton();
    }
  };
})();
