(() => {
  const loadedFlag = () => document.body.classList.add('is-loaded');
  const syncWorking = () => {
    const out = document.getElementById('clockBtn');
    const working = !!out && out.classList.contains('out');
    document.body.classList.toggle('is-working', working);
  };

  // Re-check whenever the clock button changes text or style.
  const watch = () => {
    const btn = document.getElementById('clockBtn');
    if (!btn) return setTimeout(watch, 100);
    new MutationObserver(() => { loadedFlag(); syncWorking(); })
      .observe(btn, { attributes: true, childList: true, characterData: true, subtree: true });
    syncWorking();
  };
  watch();

  // The login screen shows no break controls at all.
  const login = document.getElementById('login');
  if (login) new MutationObserver(syncWorking).observe(login, { attributes: true });
})();
