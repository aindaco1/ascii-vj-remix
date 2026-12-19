import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('Look.js', import.meta.url), 'utf8');
const source = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
const save = source.slice(source.indexOf('    _saveNamedPreset(name) {'), source.indexOf('    _selectedUserPreset() {'));
function request(bpm, overrides = {}, { disabled = false, expired, host = 'localhost', modal, failWrite } = {}) {
  const calls = [];
  const app = {
    running: true, activePresetId: 'b', userPresets: [{ id: 'b' }], params: { transitionSeconds: 1 },
    transitionToken: 1,
    _alphabeticalPresets: () => [{ id: 'a' }, { id: 'b' }],
    async applyPreset(id, options) { this.transitionToken++; calls.push([id, options.transitionSeconds]); },
    _persistPresets() { if (failWrite) throw Error('full'); calls.push('persist'); },
    _renderPresets() { calls.push('render'); },
    ...overrides,
  };
  const context = {
    window: { ascilineRemix: app }, MAX_USER_PRESETS: 128, renderPresetParams: () => ({ hue: 20 }),
    location: { protocol: 'tauri:', hostname: host, pathname: '/' },
    document: { getElementById: () => ({ disabled }), querySelector: () => modal },
  };
  Object.assign(app, runInNewContext('({' + save + '})', context));
  const code = script.replace('__BPM__', bpm).replace('__UNTIL__', Date.now() + (expired ? -1 : 5000));
  return { app, calls, run: () => runInNewContext(code, context) };
}

test('save a separate named look using the application preset method', () => {
  const { app, calls, run } = request(0);
  assert.equal(run(), true);
  assert.deepEqual(calls, ['persist', 'render']);
  assert.equal(app.userPresets[0].id, 'b');
  assert.equal(app.userPresets.length, 2);
  assert.match(app.userPresets[1].name, /^Live /);
  assert.equal(app.activePresetId, app.userPresets[1].id);
});

test('storage failure or full library leaves original preset selected', () => {
  const { app, run } = request(0, {}, { failWrite: true });
  assert.throws(run, /full/);
  assert.equal(app.activePresetId, 'b');
  assert.equal(app.userPresets.length, 1);
  assert.equal(request(0, { userPresets: Array(128).fill({}) }).run(), false);
  assert.equal(request(0, {}, { disabled: true }).run(), false);
});

test('eight beats at supplied tempo, following the MIDI preset order and wrapping', () => {
  for (const bpm of [40, 120, 240]) {
    const { run, calls } = request(bpm);
    assert.equal(run(), true);
    assert.deepEqual(calls, [['a', 480 / bpm]]);
  }
  for (const bpm of [39, 241, -1]) assert.equal(request(bpm).run(), false);
  assert.equal(request(120, { activePresetId: null }).run(), false);
  assert.equal(request(120, { applyPreset: async () => {} }).run(), false);
});

test('busy, expired or foreign requests never alter playback or presets', () => {
  for (const bpm of [0, 120]) {
    for (const state of [{ starting: true }, { running: false }, { wtfActive: true },
                         { playlistPlayback: {} }, { transitioning: true }]) {
      const { run, calls } = request(bpm, state);
      assert.equal(run(), false);
      assert.deepEqual(calls, []);
    }
    for (const options of [{ expired: true }, { modal: true }, { host: 'elsewhere' }]) {
      assert.equal(request(bpm, {}, options).run(), false);
    }
  }
});
