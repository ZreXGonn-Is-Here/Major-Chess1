
// Main menu only: mode navigation. It does not initialize or modify the online game backend.
document.querySelectorAll('a[href="#modes"], a[href="#about"]').forEach(link => {
  link.addEventListener('click', () => {
    const target = document.querySelector(link.getAttribute('href'));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
});
