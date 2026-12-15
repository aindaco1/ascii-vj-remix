#!/usr/bin/env node
import assert from 'node:assert/strict';
import { studioVideoId } from '../renderers/desktop/youtube-studio.js';
import {
  BUNDLED_DEMO_VIDEO_URLS,
  bundledDemoVideoNativeSource,
  bundledDemoVideoUrl,
  isBundledDemoVideoUrl,
  nativeVideoFallbackSource
} from '../renderers/gpu/media-source.js';

assert.equal(
  bundledDemoVideoUrl('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/620.1.1'),
  BUNDLED_DEMO_VIDEO_URLS.mp4
);
assert.equal(
  bundledDemoVideoUrl('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'),
  BUNDLED_DEMO_VIDEO_URLS.mp4
);
assert.equal(
  bundledDemoVideoUrl('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15'),
  BUNDLED_DEMO_VIDEO_URLS.webm
);
assert.equal(
  bundledDemoVideoUrl('Mozilla/5.0 (X11; Fedora; Linux x86_64) AppleWebKit/605.1.15'),
  BUNDLED_DEMO_VIDEO_URLS.webm
);
assert.equal(
  bundledDemoVideoUrl('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36'),
  BUNDLED_DEMO_VIDEO_URLS.mp4
);

assert.equal(isBundledDemoVideoUrl(BUNDLED_DEMO_VIDEO_URLS.mp4), true);
assert.equal(isBundledDemoVideoUrl(BUNDLED_DEMO_VIDEO_URLS.webm), true);
assert.equal(isBundledDemoVideoUrl('media/point-click-test.mp4'), false);

assert.deepEqual(
  bundledDemoVideoNativeSource(BUNDLED_DEMO_VIDEO_URLS.webm),
  {
    id: 'bundled:media/demo-video-2.webm',
    provider: 'tauri-bundled',
    url: 'media/demo-video-2.webm',
    name: 'demo-video-2.webm',
    mediaType: 'video'
  }
);
assert.equal(bundledDemoVideoNativeSource('media/private.webm'), null);

const customNativeFile = {
  id: 'media-1',
  url: 'asset://localhost/custom.mp4',
  mediaType: 'video'
};
assert.equal(
  nativeVideoFallbackSource(
    { mediaType: 'video', mediaUrl: customNativeFile.url },
    customNativeFile
  ),
  customNativeFile
);
assert.equal(
  nativeVideoFallbackSource(
    { mediaType: 'video', mediaUrl: BUNDLED_DEMO_VIDEO_URLS.mp4 },
    customNativeFile
  )?.id,
  'bundled:media/demo-video-2.mp4'
);
assert.equal(
  nativeVideoFallbackSource(
    { mediaType: 'image', mediaUrl: BUNDLED_DEMO_VIDEO_URLS.mp4 },
    customNativeFile
  ),
  null
);
assert.equal(
  nativeVideoFallbackSource(
    { mediaType: 'video', mediaUrl: 'media/private.webm' },
    customNativeFile
  ),
  null
);

// Blank opens Studio home. Invalid inputs must never silently open anything.
assert.equal(studioVideoId('  '), null);
for (const link of [
  'https://youtube.com/watch?v=aZ1_2-3XYZ4',
  'https://www.youtube.com/watch?list=ignored&v=aZ1_2-3XYZ4&t=30s',
  'https://m.youtube.com/shorts/aZ1_2-3XYZ4?si=ignored',
  'https://youtube.com/live/aZ1_2-3XYZ4',
  ' https://youtu.be/aZ1_2-3XYZ4#t=2s ',
  'https://studio.youtube.com/video/aZ1_2-3XYZ4/edit'
]) assert.equal(studioVideoId(link), 'aZ1_2-3XYZ4', link);
for (const link of [
  'aZ1_2-3XYZ4',
  'http://youtu.be/aZ1_2-3XYZ4',
  'javascript:alert(1)',
  'https://youtube.com.evil.example/watch?v=aZ1_2-3XYZ4',
  'https://evil.example@youtu.be/aZ1_2-3XYZ4',
  'https://youtu.be@evil.example/aZ1_2-3XYZ4',
  'https://evil.example/https://youtu.be/aZ1_2-3XYZ4',
  'https://%79outu.be/aZ1_2-3XYZ4',
  'https:///youtu.be/aZ1_2-3XYZ4',
  'https://youtu.be:8080/aZ1_2-3XYZ4',
  'https://youtube.com/playlist?list=aZ1_2-3XYZ4',
  'https://youtube.com/watch?v=aZ1_2-3XYZ4&v=aaaaaaaaaaa',
  'https://youtube.com/watch?v=aZ1_2%2F3XYZ4',
  'https://youtube.com/shorts/aZ1_2-3XYZ4/more',
  'https://youtu.be/aZ1_2-3XYZ',
  'https://youtu.be/aZ1_2-3XYZ45'
]) assert.equal(studioVideoId(link), undefined, link);

console.log('Media source platform policy tests passed.');
