import { isTauriRuntime, youtubeMedia } from './tauri-adapter.js';

// Only typed identities cross IPC. Rust revalidates them and constructs the URL.
export function youtubeSource(value) {
    const link = value.trim();
    if (!link || link.length > 2048 || /[\s\\]/.test(link)) return;
    const match = link.match(/^(?:https:\/\/)?((?:(?:www|m|music)\.)?youtube\.com|youtu\.be)(\/[^?#]*)(?:\?([^#]*))?(?:#.*)?$/i);
    if (!match) return;
    const short = match[1].toLowerCase() === 'youtu.be';
    const path = match[2].replace(/\/$/, '');
    const params = new URLSearchParams(match[3]);
    const get = name => params.getAll(name).length === 1 && params.get(name);
    if (params.has('list') && (path === '/watch' || path === '/playlist' || short)) {
        const id = get('list');
        if (id && /^[\w-]{10,128}$/.test(id)) return {kind:'playlist', id};
        return;
    }
    if (!short) {
        const channel = path.match(/^\/channel\/(UC[\w-]{22})(?:\/videos)?$/);
        if (channel) return {kind:'channel',id:channel[1]};
        const handle = path.match(/^\/@([^/]+)(?:\/videos)?$/);
        if (handle) {
            let id;
            try { id = decodeURIComponent(handle[1]); } catch { return; }
            if (/^[\p{L}\p{N}._-]{1,30}$/u.test(id) && /[\p{L}\p{N}]/u.test(id)) return {kind:'handle',id};
            return;
        }
    }
    const id = short ? path.slice(1) : path === '/watch' ? get('v') : path.match(/^\/(?:shorts|embed|live)\/([\w-]+)$/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return {kind:'video', id};
}

export function bindYouTube(app) {
    if (!isTauriRuntime()) return;
    const el = id => document.getElementById('youtube-' + id);
    const trigger = el('import'), dialog = el('dialog'), link = el('link'), list = el('list');
    const bar = el('bar'), status = el('status'), current = el('current');
    const progress = document.querySelectorAll('.youtube-progress');
    const next = el('next'), prev = el('prev'), shuffle = el('shuffle'), cancel = el('cancel');
    let queue = [], index = -1, ticket = 0, pending = null, busy = false, source = null;
    let preloading = true, ended = null, muted = false;
    const api = { file:null, localMute:null, owns, leave, tick, get multiple() { return queue.length > 1; } };
    function owns(url) { return Boolean(api.file && api.file.url === url); }
    function active() { return owns(app.params.mediaUrl); }
    function show(message) {
        status.textContent = message;
        current.textContent = message || (index >= 0 ? (index+1) + ' / ' + queue.length : 'Queue');
        trigger.classList.toggle('active', active());
        bar.hidden = !queue.length && !busy;
        list.hidden = !queue.length;
        list.value = String(index);
        prev.disabled = next.disabled = busy || queue.length < 2;
        shuffle.disabled = busy || queue.length - index - 1 < 2;
        const loading = busy || Boolean(pending && !pending.done);
        for (const indicator of progress) indicator.hidden = !loading;
        cancel.disabled = !loading;
        list.disabled = busy;
        el('clear').disabled = busy;
        el('play').disabled = busy;
    }
    function renderList() {
        list.replaceChildren(...queue.map((item,i) => new Option((i+1) + ' · ' + item.title, String(i))));
    }
    function leave({reset = false, resume = false} = {}) {
        ++ticket;
        if (busy || (pending && !pending.done)) youtubeMedia({action:'cancel'}).catch(() => {});
        busy = false;
        preloading = resume;
        pending = null;
        source?.removeEventListener?.('ended', advance);
        source = ended = null;
        if (reset) {
            if (active()) {
                muted = app.params.muted;
                app.params.muted = api.localMute;
            }
            api.localMute = null;
            api.file = null;
            index = -1;
        }
        show('');
    }
    const keep = () => active() ? api.file.id : null;
    const prepare = item => youtubeMedia({action:'prepare',id:item.id,keep:keep()});
    const following = () => index+1 < queue.length ? index+1 : app.params.loop ? 0 : -1;

    function preload() {
        const i = following();
        if (!preloading || busy || !active() || queue.length < 2 || pending || i < 0) return;
        const job = {item:queue[i]};
        pending = job;
        show('Preloading ' + (i+1) + ' / ' + queue.length + '…');
        job.result = prepare(job.item).then(file => {
            job.done = true;
            if (pending === job && !busy) show((index+1) + ' / ' + queue.length + ' · Next ready');
            return file;
        }).catch(() => {
            job.done = job.failed = true;
            if (pending === job && !busy) show('Next unavailable');
            return null;
        });
    }
    function advance() {
        if (busy || !app.running || !active() || queue.length < 2 || app.videoPaused) return;
        const i = following();
        ended = source;
        if (i >= 0) play(i, false);
        else show('Queue ended');
    }
    // HTML video emits ended. Native fallback exposes it on the source instead.
    // Reuse the existing meter tick for fallback and renderer replacements.
    function tick() {
        if (!active() || busy || !app.running) return;
        const video = app._playbackVideo();
        if (!video) return;
        if (video !== source) {
            source?.removeEventListener?.('ended', advance);
            source = video;
            ended = null;
            if (queue.length > 1) source.addEventListener?.('ended', advance);
        }
        if (queue.length > 1) video.loop = false;
        preload();
        if (video.isTauriRawVideo && video.ended && ended !== video && !video.destroyed && following() >= 0) advance();
    }
    async function play(i, closeOnPlay = true) {
        if (busy || !queue[i]) return;
        const item = queue[i];
        // A manual retry must not consume a previously failed preload.
        const ready = pending?.item === item && !pending.failed ? pending.result : null;
        const op = ++ticket;
        busy = true;
        pending = null;
        show('Opening ' + (i+1) + '…');
        try {
            const file = await (ready || prepare(item));
            if (ticket !== op) return;
            if (!file) throw Error('Unavailable');
            // The local file and camera defaults are muted. Keep that preference
            // separate from the user's sound choice for this YouTube session.
            if (active()) muted = app.params.muted;
            else api.localMute = app.params.muted;
            api.file = file;
            index = i;
            source?.removeEventListener?.('ended', advance);
            source = null;
            await app._switchStaticSource({mediaType:'video',mediaUrl:file.url,sourceName:item.title,muted}, {preserveBlob:true});
            if (ticket !== op) return;
            if (!app.running) throw Error('Playback failed');
            busy = false;
            show('');
            preloading = true;
            if (closeOnPlay) dialog.close();
            tick();
        } catch {
            if (ticket !== op) return;
            busy = false;
            preloading = false;
            show('Item unavailable · try again or choose another');
        }
    }
    el('form').addEventListener('submit',async e => {
        e.preventDefault();
        if (busy) return;
        const input = youtubeSource(link.value);
        if (!input) { show('Enter a YouTube video, playlist or channel link.'); link.focus(); return; }
        const op = ++ticket;
        busy = true;
        pending = null;
        show('Reading YouTube…');
        try {
            const items = await youtubeMedia({action:'inventory', ...input});
            if (op !== ticket) return;
            if (!items?.length) throw Error('No items');
            queue = items;
            index = -1;
            renderList();
            busy = false;
            await play(0);
        } catch {
            if (op !== ticket) return;
            busy = false;
            show('No accessible recordings found. Check the link and network.');
        }
    });
    trigger.addEventListener('click',()=>dialog.showModal());
    current.addEventListener('click',()=>dialog.showModal());
    dialog.addEventListener('close',()=>{ link.value=''; });
    cancel.addEventListener('click',()=>leave());
    next.addEventListener('click',()=>play((index+1)%queue.length));
    prev.addEventListener('click',()=>play((Math.max(0,index)+queue.length-1)%queue.length));
    list.addEventListener('change',()=>play(Number(list.value)));
    shuffle.addEventListener('click',()=>{
        leave();
        for (let i=queue.length-1; i>index+1; i--) {
            const j=index+1+Math.floor(Math.random()*(i-index));
            [queue[i],queue[j]]=[queue[j],queue[i]];
        }
        renderList();
        preloading = true;
        show('Upcoming videos shuffled');
        tick();
    });
    el('clear').addEventListener('click',async()=>{
        leave();
        const op = ticket;
        try {
            await youtubeMedia({action:'clear',keep:keep()});
            if (op === ticket) show(active()?'Cache cleared except current video':'Cache cleared');
        } catch { if (op === ticket) show('Could not clear cache'); }
    });
    youtubeMedia({action:'available'}).then(ok=>{ trigger.hidden=!ok; }).catch(()=>{});
    return api;
}

// Only used when the webview cannot decode the cached file. The existing
// raw video clock drives audio too. Hold at most one upcoming PCM block.
export class QueueAudio {
    constructor(id, decodeBytes) {
        this.id = id;
        this.decodeBytes = decodeBytes;
        this.context = new AudioContext();
        this.gain = this.context.createGain();
        this.gain.connect(this.context.destination);
        this.nodes = new Set();
        this.generation = 0;
        this.next = 0;
    }

    update({ muted, volume }) {
        this.gain.gain.value = muted ? 0 : volume;
        if (!muted && this.context.state === 'suspended') this.context.resume().catch(() => {});
    }

    stop() {
        this.generation++;
        this.next = 0;
        for (const node of this.nodes) node.stop();
        this.nodes.clear();
    }

    destroy() {
        this.stop();
        this.context.close().catch(() => {});
    }

    async tick(clockStart) {
        const elapsed = () => (performance.now() - clockStart) / 1000;
        const chunk = Math.max(this.next, Math.floor(elapsed() / 4));
        if (this.pending || chunk * 4 > elapsed() + 1) return;
        const generation = this.generation;
        this.pending = true;
        try {
            const samples = await youtubeMedia({ action:'audio', id:this.id, chunk });
            if (generation !== this.generation) return;
            this.next = samples ? chunk + 1 : Infinity;
            if (!samples) return;
            const pcm = new Int16Array(this.decodeBytes(samples).buffer);
            const buffer = this.context.createBuffer(2, pcm.length / 2, 48000);
            for (let channel = 0; channel < 2; channel++) {
                const output = buffer.getChannelData(channel);
                for (let i = 0; i < output.length; i++) output[i] = pcm[2*i + channel] / 32768;
            }
            const offset = elapsed() - chunk * 4;
            if (offset >= buffer.duration) return;
            const node = this.context.createBufferSource();
            node.buffer = buffer;
            node.connect(this.gain);
            this.nodes.add(node);
            node.onended = () => this.nodes.delete(node);
            node.start(this.context.currentTime + Math.max(0, -offset), Math.max(0, offset));
        } catch {
            if (generation === this.generation) this.next = Infinity;
        } finally {
            this.pending = false;
        }
    }
}
