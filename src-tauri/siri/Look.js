(() => {
  if (location.protocol !== 'tauri:' || location.hostname !== 'localhost'
      || !['/', '/index.html'].includes(location.pathname) || Date.now() >= __UNTIL__) return false;
  const app = window.ascilineRemix;
  const bpm = __BPM__;
  if (!app?.running || app.starting || app.transitioning || app.playlistPlayback
      || app.wtfActive || document.querySelector('dialog[open]')) return false;
  if (bpm === 0) {
    const button = document.getElementById('save-preset');
    if (!button || button.disabled) return false;
    return app._saveNamedPreset('Live ' + new Date().toLocaleString());
  }
  if (!Number.isInteger(bpm) || bpm < 40 || bpm > 240) return false;
  const presets = app._alphabeticalPresets();
  const current = presets.findIndex(preset => preset.id === app.activePresetId);
  if (presets.length < 2 || current === -1) return false;
  const next = presets[(current + 1) % presets.length];
  const token = app.transitionToken;
  app.applyPreset(next.id, { transitionSeconds: 480 / bpm, source: 'siri' })
    .catch(() => console.warn('Remix transition failed'));
  // Acknowledge the renderer starting the transition, not its eventual completion.
  return app.transitionToken !== token;
})()
