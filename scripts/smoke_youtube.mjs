import assert from 'node:assert/strict';
import { withSmokeBrowser } from './lib/browser-smoke.mjs';

// Only native IPC is simulated. Browser playback uses the bundled demo film.
await withSmokeBrowser({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}, async (browser, home) => {
    const page = await browser.newPage({viewport:{width:1024,height:720}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m=>{ if (m.type()==='error') errors.push(m.text().slice(0,120)); });
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => {
        errors.push('Unexpected network request');
        return route.abort();
    });
    await page.addInitScript(() => {
        localStorage.setItem('asciline-remix-state-v1', JSON.stringify({backend:'webgl2', loop:true, muted:true}));
        window.calls = [];
        window.__TAURI_INTERNALS__ = {
            transformCallback:() => 1,
            async invoke(command, args) {
                if (command === 'get_video_io_status' || command === 'software_license_status') return {};
                if (command === 'list_midi_ports') return {inputs:[], outputs:[]};
                if (command === 'plugin:window|available_monitors') return [];
                if (command === 'probe_registered_media') return {width:2,height:2,fps:1,durationSeconds:20};
                if (command === 'start_raw_video_session') return {sessionId:'test',fps:1};
                if (command === 'read_raw_video_frames') return {
                    frames: Array.from({length:20}, (_,i)=>({timeSeconds:i,rgbBase64:btoa('0123456789ab')})),
                    ended:true
                };
                if (command !== 'youtube_media') return null;
                const req = args.request;
                window.calls.push(req);
                if (req.action === 'available') return true;
                if (req.action === 'inventory') {
                    if (window.blockInventory) await new Promise(r => {window.unblock = r;});
                    if (req.kind === 'video') return [{id:req.id,title:'Single video'}];
                    return ['AAAAAAAAAAA','BBBBBBBBBBB','CCCCCCCCCCC'].map(id => ({id,title:'Clip ' + id[0]}));
                }
                if (req.action === 'audio') {
                    const wave = new Int16Array(48000*2*4);
                    for (let i=0;i<wave.length;i++) wave[i] = 8192 * Math.sin(Math.floor(i/2)*0.1);
                    const bytes = new Uint8Array(wave.buffer);
                    let data = '';
                    for (let i=0;i<bytes.length;i+=8192) data+=String.fromCharCode(...bytes.subarray(i,i+8192));
                    return btoa(data);
                }
                if (req.action === 'prepare') {
                    if (window.bad === req.id) throw Error('Unavailable');
                    if (window.delay === req.id) await new Promise(r => {window.release = r;});
                    const blob = await (await fetch('/media/point-click-test-30s.mp4')).blob();
                    return {id:req.id, name:req.id+'.mp4', mediaType:'video', assetUrl:URL.createObjectURL(blob)};
                }
            }
        };
    });
    await page.goto(home);
    await page.waitForFunction(()=>window.ascilineRemix?.running);
    const ui = id => page.locator('#youtube-'+id);
    const videoButton = page.locator('#video-playback'), mute = page.locator('#video-mute');
    const loading = () => page.locator('.youtube-progress:not([hidden])').count();
    const isMuted = () => page.evaluate(()=>window.ascilineRemix._playbackVideo().muted);
    const load = async url => {
        await ui('import').click();
        await ui('link').fill(url);
        await ui('play').click();
    };
    const playing = id => page.waitForFunction(expected => {
        const app = window.ascilineRemix;
        const video = app.staticRuntime.source?.element;
        return app._nativeOutputSourceId() === expected && app.params.mediaUrl === video?.src &&
            !video.paused && video.currentTime>0 && !document.querySelector('#youtube-dialog').open;
    },id);
    const end = () => page.evaluate(()=>{
        const video = window.ascilineRemix.staticRuntime.source.element;
        video.currentTime = video.duration-0.13;
    });
    try {
        assert.deepEqual(await page.evaluate(()=>window.calls),[{action:'available'}]);
        assert.equal(await videoButton.isVisible(), false);
        await load('https://youtube.com.invalid/watch?v=aZ1_2-3XYZ4');
        assert.match(await ui('status').textContent(), /Enter a YouTube/);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>window.calls.length),1);
        await load('https://www.youtube.com/playlist?list=PL1234567890');
        await playing('AAAAAAAAAAA');
        await page.waitForFunction(()=>document.querySelector('#youtube-current').textContent.includes('Next ready'));
        assert.equal(await loading(),0);
        assert.equal(await isMuted(),false,'First YouTube video inherited the muted camera/file default');
        assert.equal(await page.evaluate(()=>window.ascilineRemix._playbackVideo().crossOrigin),'anonymous');
        assert.equal(await mute.textContent(),'Mute');
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('asciline-remix-state-v1')).muted),true);
        await videoButton.click();
        assert.equal(await videoButton.textContent(),'Play');
        const heldAt = await page.evaluate(async()=>{
            const app = window.ascilineRemix, video = app._playbackVideo();
            const held = video.currentTime;
            if (!app.running || !video.paused || !app._captureStaticMediaState().paused) throw Error('Missing pause');
            app._scheduleStaticVideoPlaybackEnsure('popout');
            await app._transitionTo({...app.params, brightness:1.2},0.12);
            await app.restart({preserveStaticMedia:true});
            await new Promise(resolve=>setTimeout(resolve,1600));
            if (app._playbackVideo()!==video || !video.paused || Math.abs(video.currentTime-held)>0.05)
                throw Error('Lost user pause during a preset change or output sync');
            return held;
        });
        await videoButton.click();
        // play() clears paused before its promise settles. Check actual motion.
        await page.waitForFunction(held => {
            const app = window.ascilineRemix, video = app._playbackVideo();
            return app._nativeOutputSourceId() === 'AAAAAAAAAAA' && !video.paused &&
                video.currentTime > held + 0.1 && document.querySelector('#video-playback').textContent === 'Pause';
        }, heldAt);
        await mute.click();
        assert.equal(await isMuted(),true);
        assert.deepEqual(await page.evaluate(()=>window.calls.slice(1)),[
            {action:'inventory',kind:'playlist',id:'PL1234567890'},
            {action:'prepare',id:'AAAAAAAAAAA',keep:null},
            {action:'prepare',id:'BBBBBBBBBBB',keep:'AAAAAAAAAAA'}
        ]);
        assert.equal(await page.evaluate(()=>window.ascilineRemix.staticRuntime.source.element.loop),false);
        await page.evaluate(()=>{window.bad='CCCCCCCCCCC';});
        await ui('current').click();
        await ui('link').fill('https://youtu.be/aZ1_2-3XYZ4');
        await end();
        await page.waitForFunction(()=>window.ascilineRemix._nativeOutputSourceId()==='BBBBBBBBBBB' && !document.querySelector('#youtube-play').disabled);
        assert.equal(await ui('dialog').isVisible(),true,'Automatic advance closed the queue editor');
        assert.equal(await ui('link').inputValue(),'https://youtu.be/aZ1_2-3XYZ4');
        await page.keyboard.press('Escape');
        await playing('BBBBBBBBBBB');
        assert.equal(await isMuted(),true,'Auto advance ignored mute');
        await page.locator('#video-volume').fill('0.42');
        assert.equal(await isMuted(),false);
        assert.equal(await page.evaluate(()=>window.ascilineRemix._playbackVideo().volume),0.42);
        await page.waitForFunction(()=>document.querySelector('#youtube-current').textContent.includes('unavailable'));
        assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.id==='BBBBBBBBBBB').length),1);
        await ui('next').click();
        await page.waitForFunction(()=>document.querySelector('#youtube-current').textContent.includes('try again'));
        await playing('BBBBBBBBBBB');
        await page.evaluate(()=>window.ascilineRemix.updateMeters());
        assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.id==='CCCCCCCCCCC').length),2,'Failed retry must wait for an explicit request');
        await page.evaluate(()=>{window.bad=null;});
        await ui('next').click();
        await playing('CCCCCCCCCCC');
        await end();
        await playing('AAAAAAAAAAA');
        await ui('prev').click();
        await playing('CCCCCCCCCCC');
        await ui('current').click();
        await ui('clear').click();
        await page.waitForFunction(()=>window.calls.some(c=>c.action==='clear' && c.keep==='CCCCCCCCCCC'));
        await page.evaluate(()=>window.ascilineRemix.updateMeters());
        assert.equal(await page.evaluate(()=>window.calls.at(-1).action),'clear','Cache instantly refilled');
        await page.keyboard.press('Escape');
        await load('https://youtu.be/aZ1_2-3XYZ4?si=secret');
        await playing('aZ1_2-3XYZ4');
        assert.equal(await page.evaluate(()=>window.ascilineRemix.staticRuntime.source.element.loop),true);
        assert.equal(await page.evaluate(()=>JSON.stringify(window.calls).includes('secret')),false);
        await page.evaluate(()=>{window.blockInventory=true;});
        await load('https://youtube.com/@example/videos');
        await page.waitForFunction(()=>Boolean(window.unblock));
        assert.equal(await loading(),2,'Inventory needs progress in both views');
        await ui('cancel').click();
        assert.equal(await loading(),0);
        await page.evaluate(()=>{window.unblock();window.blockInventory=false;window.delay='BBBBBBBBBBB';});
        await page.keyboard.press('Escape');
        await playing('aZ1_2-3XYZ4');
        await load('https://youtube.com/@example');
        await playing('AAAAAAAAAAA');
        await page.waitForFunction(()=>Boolean(window.release));
        assert.equal(await loading(),2,'Preloading needs progress');
        await videoButton.click();
        assert.equal(await page.evaluate(()=>window.ascilineRemix._playbackVideo().paused),true);
        await videoButton.click();
        await ui('next').click();
        await page.evaluate(async()=>{
            const app=window.ascilineRemix;
            const demo=document.querySelector('#source-list [data-source-id]').dataset.sourceId;
            await app._selectSource(demo);
            window.release();
        });
        await page.waitForFunction(()=>window.ascilineRemix.params.mediaType==='image');
        await page.waitForTimeout(300);
        assert.equal(await page.evaluate(()=>window.ascilineRemix._nativeOutputSourceId()),null);
        assert.equal(await loading(),0);
        assert.equal(await videoButton.isVisible(),false);
        assert.equal(await page.evaluate(()=>window.ascilineRemix.params.muted),true,'Local mute preference lost');
        await ui('import').click();
        assert.equal(await ui('list').evaluate(el => el.selectedIndex),-1);
        assert.equal(await ui('import').evaluate(el => el.classList.contains('active')),false);
        await page.evaluate(()=>{window.delay=null;});
        await ui('list').selectOption('0');
        await playing('AAAAAAAAAAA');
        await ui('current').click();
        await page.evaluate(()=>{
            const random = Math.random;
            Math.random = () => 0;
            try { document.querySelector('#youtube-shuffle').click(); }
            finally { Math.random = random; }
        });
        assert.deepEqual(await ui('list').evaluate(el => Array.from(el.options, o=>o.text.slice(-1))),['A','C','B']);
        await page.keyboard.press('Escape');
        await ui('next').click();
        await playing('CCCCCCCCCCC');
        assert.equal(await ui('shuffle').isDisabled(),true);
        // Simulate a webview with neither H.264 nor AAC installed.
        await page.evaluate(()=>{HTMLMediaElement.prototype.canPlayType = () => '';});
        await load('https://youtu.be/ZZZZZZZZZZZ');
        const waitAudio = () => page.waitForFunction(() => {
            const video = window.ascilineRemix._playbackVideo();
            const audio = video?.audio;
            return video?.isTauriRawVideo && audio?.nodes.size && !video.paused &&
                audio.context.state === 'running' && audio.nodes.values().next().value.buffer.getChannelData(0)[10] > 0.1;
        });
        await waitAudio();
        await mute.click();
        await page.waitForFunction(()=>window.ascilineRemix._playbackVideo().audio.gain.gain.value===0);
        await mute.click();
        await page.waitForFunction(()=>window.ascilineRemix._playbackVideo().audio.gain.gain.value>0);
        await videoButton.click();
        assert.equal(await page.evaluate(()=>window.ascilineRemix._playbackVideo().audio.nodes.size),0);
        await videoButton.click();
        await waitAudio();
        assert.deepEqual(errors, []);
        console.log('YouTube queue passed. Offline, one-ahead, real EOF, wrap, retry, cancel, source switch, shuffle, single clip and raw audio fallback.');
    } catch (error) {
        console.error(await page.evaluate(()=>[window.calls,document.querySelector('#youtube-status').textContent,window.ascilineRemix?.params.sourceName]),errors);
        throw error;
    }
});
