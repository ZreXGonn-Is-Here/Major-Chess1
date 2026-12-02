
// Main menu only: mode navigation. It does not initialize or modify the online game backend.
document.querySelectorAll('a[href="#modes"], a[href="#about"]').forEach(link => {
  link.addEventListener('click', () => {
    const target = document.querySelector(link.getAttribute('href'));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
});


// ===== TUTORIAL VIDEO =====
(() => {
  const openButton = document.getElementById("openTutorial");
  const closeButton = document.getElementById("closeTutorial");
  const modal = document.getElementById("tutorialModal");
  const video = document.getElementById("tutorialVideo");
  if (!openButton || !closeButton || !modal || !video) return;

  function openTutorial() {
    modal.hidden = false;
    document.body.classList.add("tutorial-open");
    window.MajorChessAudio?.pauseMusic();
    video.currentTime = 0;
    const playback = video.play();
    if (playback?.catch) playback.catch(() => {});
    closeButton.focus();
  }
  function closeTutorial() {
    video.pause();
    video.currentTime = 0;
    modal.hidden = true;
    document.body.classList.remove("tutorial-open");
    window.MajorChessAudio?.resumeMusic();
    openButton.focus();
  }
  openButton.addEventListener("click", openTutorial);
  closeButton.addEventListener("click", closeTutorial);
  modal.addEventListener("click", event => { if (event.target === modal) closeTutorial(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) closeTutorial(); });
})();
