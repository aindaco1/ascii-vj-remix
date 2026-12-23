// Local-only timing benchmark. No camera, microphone, server, or real-time playback.
import { readFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { AUDIO_REACTIVE_DEFAULTS, applyAudioReactiveModulation } from '../renderers/shared/audio-reactive.js';
import { resolve } from 'node:path';

const [root, ...ids] = process.argv.slice(2);
if (!root || !ids.length || !ids.every(id => /^\d+$/.test(id))) {
  throw Error('Usage: npm run benchmark:musicnet -- /path/to/musicnet 2628 2556');
}
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const runtime = app.slice(app.indexOf('class AudioReactiveRuntime {'), app.indexOf('class CameraMixer {'));
const constants = app.match(/const AUDIO_REACTIVE_(?:SPECTRAL_FFT_SIZE|TRANSIENT_FFT_SIZE|BEAT_HISTORY_MS) = \d+;/g);
if (constants?.length !== 3 || !runtime) throw Error('Review the audio runtime boundary');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
try {
  for (const id of ids) {
    const split = ['test','train'].find(s => existsSync(resolve(root, s+'_data',id+'.wav')));
    if (!split) throw Error('Missing WAV for '+id);
    const csv = readFileSync(resolve(root,split+'_labels',id+'.csv'),'utf8').trim().split(/\r?\n/);
    if (!csv.shift().startsWith('start_time,end_time,')) throw Error('Expected MusicNet labels');
    const onsets = csv.map(line => Number(line.split(',')[0]) / 44.1).sort((a,b)=>a-b);
    if (!onsets.length || !onsets.every(n=>Number.isFinite(n) && n>=0)) throw Error('Invalid MusicNet onset');
    const page = await browser.newPage();
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://fixture.local') return route.abort();
      if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>MusicNet</title>'});
      if (url.pathname === '/audio') return route.fulfill({path:resolve(root,split+'_data',id+'.wav')});
      if (!/^\/renderers\/shared\/[a-z0-9-]+\.(?:js|json)$/.test(url.pathname)) return route.abort();
      return route.fulfill({path:resolve('.'+url.pathname)});
    });
    await page.goto('http://fixture.local/');
    const runs = await page.evaluate(async ({runtime,constants,settings}) => {
      const {smoothAudioReactiveFeatures} = await import('/renderers/shared/audio-reactive.js');
      const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
      const Runtime = new Function('smoothAudioReactiveFeatures','clamp',
        constants.join('\n') + runtime + '\nreturn AudioReactiveRuntime;')(smoothAudioReactiveFeatures,clamp);
      const buffer = await new OfflineAudioContext(1,1,44100).decodeAudioData(await (await fetch('/audio')).arrayBuffer());
      const runs = [];
      for (const fps of [30,60]) {
        const context = new OfflineAudioContext(1,buffer.length,44100);
        const engine = new Runtime({audioReactive:settings});
        engine.audioContext=context;
        engine.analyser=context.createAnalyser();
        engine.transientAnalyser=context.createAnalyser();
        engine._configureAnalyser();
        const src=context.createBufferSource();
        src.buffer=buffer;
        src.connect(engine.analyser).connect(engine.transientAnalyser).connect(context.destination);
        src.start();
        const frames=[];
        // Queue all suspensions before starting. Rendering can outrun a resumed JS task.
        const ticks=[];
        for (let frame=1;frame/fps<buffer.duration;frame++) {
          ticks.push(context.suspend(frame/fps).then(() => {
            const now=context.currentTime*1000;
            frames.push([now,engine._analyze(now)]);
            return context.resume();
          }));
        }
        await Promise.all([context.startRendering(), ...ticks]);
        runs.push({fps,frames,duration:buffer.duration*1000});
      }
      return runs;
    },{runtime,constants,settings:AUDIO_REACTIVE_DEFAULTS});
    await page.close();
    for (const {fps,frames,duration} of runs) {
      if (!frames.length || onsets.at(-1)>duration+100) throw Error('Audio and labels disagree');
      const peaks=[];
      let previous=1;
      for (const [ms,features] of frames) {
        const {brightness} = applyAudioReactiveModulation({brightness:1}, features, AUDIO_REACTIVE_DEFAULTS);
        if (!Number.isFinite(brightness)) throw Error('Nonfinite visual response');
        if (brightness-previous>0.05) peaks.push(ms);
        previous=brightness;
      }
      // Collapse near-simultaneous chord tones. Match each rise at most once.
      const attacks=onsets.filter((ms,i)=>!i || ms-onsets[i-1]>50);
      const pairs=[];
      let p=0;
      for (const ms of attacks) {
        while (peaks[p]<ms) p++;
        if (peaks[p]<=ms+150) pairs.push({onsetMs:Math.round(ms),delayMs:Math.round(peaks[p++]-ms)});
      }
      pairs.sort((a,b)=>b.delayMs-a.delayMs);
      console.log(JSON.stringify({id,fps,preset:AUDIO_REACTIVE_DEFAULTS.preset,attacks:attacks.length,
        matched:pairs.length,unmatchedRises:peaks.length-pairs.length,
        medianMs:pairs.length ? (pairs[Math.floor(pairs.length/2)].delayMs+pairs[Math.floor((pairs.length-1)/2)].delayMs)/2 : null,
        worst:pairs.slice(0,10)}));
    }
  }
} finally {
  await browser.close();
}
