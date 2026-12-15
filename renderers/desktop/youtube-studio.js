import { isTauriRuntime, openTauriYouTubeStudio } from './tauri-adapter.js';

// A blank field opens Studio home. Only a video ID crosses IPC, never the
// pasted link, its tracking fields or its fragment. Rust builds the destination.
export function studioVideoId(value) {
    const link = value.trim();
    if (!link) return null;
    // Reject credentials, ports and escaped or malformed hosts before URL
    // canonicalization can turn them into an apparently valid YouTube URL.
    if (link.length > 2048 || !/^https:\/\/[a-z0-9.]+\//i.test(link) || /[\s\\]/.test(link)) return;
    let url;
    try { url = new URL(link); } catch { return; }
    let id;
    if (url.hostname === 'youtu.be') {
        id = url.pathname.slice(1);
    } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
        if (url.pathname === '/watch') {
            const ids = url.searchParams.getAll('v');
            if (ids.length === 1) id = ids[0];
        } else {
            id = url.pathname.match(/^\/(?:shorts|live)\/([^/]+)$/)?.[1];
        }
    } else if (url.hostname === 'studio.youtube.com') {
        id = url.pathname.match(/^\/video\/([^/]+)\/edit$/)?.[1];
    }
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
}

export function bindYouTubeStudio(chooseFile) {
    if (!isTauriRuntime()) return;
    const trigger = document.getElementById('youtube-import');
    const dialog = document.getElementById('youtube-dialog');
    const form = document.getElementById('youtube-form');
    const link = document.getElementById('youtube-link');
    const status = document.getElementById('youtube-status');
    const open = form.querySelector('button');
    trigger.hidden = false;
    trigger.addEventListener('click', () => dialog.showModal());
    dialog.addEventListener('close', () => {
        form.reset();
        status.textContent = '';
    });
    link.addEventListener('input', () => { status.textContent = ''; });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (open.disabled) return;
        const id = studioVideoId(link.value);
        if (id === undefined) {
            status.textContent = 'Use an HTTPS YouTube video link or leave the field blank.';
            link.focus();
            return;
        }
        open.disabled = true;
        link.value = '';
        status.textContent = '';
        try {
            await openTauriYouTubeStudio(id);
        } catch {
            if (dialog.open) status.textContent = 'Open studio.youtube.com in your browser to download your video.';
        } finally {
            open.disabled = false;
        }
    });
    document.getElementById('youtube-pick').addEventListener('click', () => {
        dialog.close();
        chooseFile();
    });
}
