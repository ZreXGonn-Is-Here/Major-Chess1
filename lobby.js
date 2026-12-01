// ===== MAIN MENU NAVIGATION =====
document.querySelectorAll('a[href="#modes"], a[href="#about"]').forEach(link => {
  link.addEventListener('click', () => {
    const target = document.querySelector(link.getAttribute('href'));

    if (target) {
      target.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  });
});

// ===== TUTORIAL VIDEO SYSTEM =====
(() => {
  const openButton = document.getElementById('openTutorial');
  const closeButton = document.getElementById('closeTutorial');
  const modal = document.getElementById('tutorialModal');
  const video = document.getElementById('tutorialVideo');

  if (!openButton || !closeButton || !modal || !video) return;

  function openTutorial() {
    modal.hidden = false;
    document.body.classList.add('tutorial-open');

    // Pause lobby music while tutorial video is playing.
    window.MajorChessAudio?.pauseMusic();

    video.currentTime = 0;

    const playback = video.play();

    if (playback && typeof playback.catch === 'function') {
      playback.catch(() => {
        // User can press the video Play control if autoplay is blocked.
      });
    }

    closeButton.focus();
  }

  function closeTutorial() {
    video.pause();
    video.currentTime = 0;

    modal.hidden = true;
    document.body.classList.remove('tutorial-open');

    // Resume lobby music if it is enabled.
    window.MajorChessAudio?.resumeMusic();

    openButton.focus();
  }

  openButton.addEventListener('click', openTutorial);
  closeButton.addEventListener('click', closeTutorial);

  // Close when clicking outside the video panel.
  modal.addEventListener('click', event => {
    if (event.target === modal) {
      closeTutorial();
    }
  });

  // Close with Escape key.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) {
      closeTutorial();
    }
  });
})();
