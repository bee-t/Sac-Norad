import {
  formatBytes,
  formatTime,
  stripExtension,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  ensureLameJs,
  trackEvent,
} from '../utils.js';
import { registerToolLoader } from '../handoff.js';
import { initAudioStudioPro } from './audioStudioPro.js';

export function initAudioStudio() {
  const dropzone = document.getElementById('audio-dropzone');
  const fileInput = document.getElementById('audio-input');
  const workspace = document.getElementById('audio-workspace');
  const titleEl = document.getElementById('audio-title');
  const specsEl = document.getElementById('audio-specs');
  const waveformWrap = document.getElementById('audio-waveform-wrap');
  const waveformCanvas = document.getElementById('audio-waveform');
  const playBtn = document.getElementById('audio-play');
  const resetTrimBtn = document.getElementById('audio-reset-trim');
  const changeFileBtn = document.getElementById('audio-change-file');
  const timeReadout = document.getElementById('audio-time');

  const trimStartInput = document.getElementById('audio-trim-start');
  const trimEndInput = document.getElementById('audio-trim-end');
  const fadeInToggle = document.getElementById('audio-fade-in');
  const fadeOutToggle = document.getElementById('audio-fade-out');
  const channelsSelect = document.getElementById('audio-channels');
  const formatSelect = document.getElementById('audio-format');
  const bitrateField = document.getElementById('audio-bitrate-field');
  const bitrateSelect = document.getElementById('audio-bitrate');
  const filenameInput = document.getElementById('audio-filename');
  const exportBtn = document.getElementById('audio-export');
  const progressWrap = document.getElementById('audio-progress-wrap');
  const progressFill = document.getElementById('audio-progress-fill');

  let audioCtx = null;
  let audioBuffer = null;
  let peaks = [];
  let trimStart = 0;
  let trimEnd = 0;
  let isPlaying = false;
  let sourceNode = null;
  let playStartTime = 0;
  let playOffset = 0;
  let rafId = null;

  bindDropzone(dropzone, fileInput, (files) => {
    if (files[0]) loadMediaFile(files[0]);
  });

  changeFileBtn.addEventListener('click', () => fileInput.click());

  formatSelect.addEventListener('change', () => {
    const isMp3 = formatSelect.value === 'mp3';
    bitrateField.style.display = isMp3 ? '' : 'none';
  });

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    return audioCtx;
  }

  async function loadMediaFile(file) {
    stopPlayback();
    showToast(`Extracting & decoding audio from ${file.name}…`);

    try {
      const ctx = ensureAudioCtx();
      const arrayBuf = await file.arrayBuffer();
      audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));

      trimStart = 0;
      trimEnd = audioBuffer.duration;
      playOffset = 0;

      trimStartInput.min = '0';
      trimStartInput.max = audioBuffer.duration.toFixed(2);
      trimStartInput.value = '0.0';

      trimEndInput.min = '0';
      trimEndInput.max = audioBuffer.duration.toFixed(2);
      trimEndInput.value = audioBuffer.duration.toFixed(1);

      filenameInput.value = stripExtension(file.name);
      titleEl.textContent = file.name;
      specsEl.textContent = `${formatTime(audioBuffer.duration)} · ${audioBuffer.sampleRate.toLocaleString()} Hz · ${audioBuffer.numberOfChannels === 1 ? 'Mono' : 'Stereo'} · ${formatBytes(file.size)}`;

      peaks = computePeaks(audioBuffer, 240);

      dropzone.classList.add('compact');
      workspace.classList.remove('hidden');
      updateTimeReadout(trimStart);
      drawWaveform(trimStart);
      showToast('Audio track ready');
    } catch (err) {
      console.error(err);
      showToast('Could not decode audio from this file. Try MP4, WebM, MP3, WAV, M4A, or OGG.');
    }
  }

  function computePeaks(buffer, barCount) {
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const blockSize = Math.max(1, Math.floor(ch0.length / barCount));
    const result = new Float32Array(barCount);
    let maxVal = 0.001;

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(ch0.length, start + blockSize);
      let peak = 0;
      const step = Math.max(1, Math.floor((end - start) / 64));
      for (let j = start; j < end; j += step) {
        const s = ch1 ? (Math.abs(ch0[j]) + Math.abs(ch1[j])) * 0.5 : Math.abs(ch0[j]);
        if (s > peak) peak = s;
      }
      result[i] = peak;
      if (peak > maxVal) maxVal = peak;
    }

    for (let i = 0; i < barCount; i++) {
      result[i] = Math.max(0.06, result[i] / maxVal);
    }
    return result;
  }

  function drawWaveform(currentTime) {
    if (!audioBuffer || !peaks.length) return;
    const rect = waveformWrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(200, Math.floor(rect.width));
    const height = Math.max(100, Math.floor(rect.height));

    waveformCanvas.width = width * dpr;
    waveformCanvas.height = height * dpr;
    waveformCanvas.style.width = `${width}px`;
    waveformCanvas.style.height = `${height}px`;

    const ctx = waveformCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const style = getComputedStyle(document.documentElement);
    const accent = style.getPropertyValue('--accent').trim() || '#0071e3';
    const muted = style.getPropertyValue('--border-strong').trim() || 'rgba(0,0,0,0.18)';
    const accentSoft = style.getPropertyValue('--accent-soft').trim() || 'rgba(0,113,227,0.1)';

    const duration = audioBuffer.duration || 1;
    const startX = (trimStart / duration) * width;
    const endX = (trimEnd / duration) * width;

    // Selected region highlight
    ctx.fillStyle = accentSoft;
    ctx.fillRect(startX, 0, Math.max(0, endX - startX), height);

    // Bars
    const barGap = 2;
    const totalBarW = width / peaks.length;
    const barW = Math.max(1.5, totalBarW - barGap);
    const midY = height / 2;
    const maxBarH = height * 0.78;

    for (let i = 0; i < peaks.length; i++) {
      const x = i * totalBarW;
      const barTime = (i / peaks.length) * duration;
      const inSelection = barTime >= trimStart && barTime <= trimEnd;
      const h = peaks[i] * maxBarH;

      ctx.fillStyle = inSelection ? accent : muted;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, midY - h / 2, barW, h, 2);
      } else {
        ctx.rect(x, midY - h / 2, barW, h);
      }
      ctx.fill();
    }

    // Playhead
    const playX = Math.max(0, Math.min(width, (currentTime / duration) * width));
    ctx.fillStyle = style.getPropertyValue('--text-primary').trim() || '#1d1d1f';
    ctx.fillRect(playX - 1, 0, 2, height);
  }

  function updateTimeReadout(pos) {
    const selLen = Math.max(0, trimEnd - trimStart);
    timeReadout.textContent = `${formatTime(pos)} / ${formatTime(selLen)} selected`;
  }

  function stopPlayback() {
    if (sourceNode) {
      try {
        sourceNode.onended = null;
        sourceNode.stop();
      } catch {
        // ignore
      }
      sourceNode = null;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    isPlaying = false;
    playBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      Play Selection
    `;
  }

  function startPlayback(fromTime = null) {
    if (!audioBuffer) return;
    stopPlayback();

    const ctx = ensureAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();

    const startPos =
      fromTime !== null
        ? Math.max(trimStart, Math.min(trimEnd - 0.05, fromTime))
        : playOffset >= trimStart && playOffset < trimEnd - 0.05
          ? playOffset
          : trimStart;

    const dur = Math.max(0.05, trimEnd - startPos);
    sourceNode = ctx.createBufferSource();
    sourceNode.buffer = audioBuffer;
    sourceNode.connect(ctx.destination);

    playOffset = startPos;
    playStartTime = ctx.currentTime;
    isPlaying = true;
    playBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
      Pause
    `;

    sourceNode.onended = () => {
      if (isPlaying) {
        stopPlayback();
        playOffset = trimStart;
        updateTimeReadout(trimStart);
        drawWaveform(trimStart);
      }
    };

    sourceNode.start(0, startPos, dur);

    const tick = () => {
      if (!isPlaying) return;
      const nowPos = playOffset + (ctx.currentTime - playStartTime);
      if (nowPos >= trimEnd) {
        stopPlayback();
        playOffset = trimStart;
        updateTimeReadout(trimStart);
        drawWaveform(trimStart);
        return;
      }
      updateTimeReadout(nowPos);
      drawWaveform(nowPos);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  playBtn.addEventListener('click', () => {
    if (!audioBuffer) return;
    if (isPlaying) {
      const ctx = ensureAudioCtx();
      playOffset = Math.min(trimEnd, playOffset + (ctx.currentTime - playStartTime));
      stopPlayback();
      drawWaveform(playOffset);
    } else {
      startPlayback();
    }
  });

  waveformWrap.addEventListener('click', (e) => {
    if (!audioBuffer) return;
    const rect = waveformWrap.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const clickedTime = ratio * audioBuffer.duration;
    playOffset = Math.max(trimStart, Math.min(trimEnd, clickedTime));
    if (isPlaying) startPlayback(playOffset);
    else {
      updateTimeReadout(playOffset);
      drawWaveform(playOffset);
    }
  });

  function syncTrimInputs() {
    if (!audioBuffer) return;
    let s = parseFloat(trimStartInput.value);
    let e = parseFloat(trimEndInput.value);
    if (!Number.isFinite(s)) s = 0;
    if (!Number.isFinite(e)) e = audioBuffer.duration;

    s = Math.max(0, Math.min(audioBuffer.duration - 0.1, s));
    e = Math.max(s + 0.1, Math.min(audioBuffer.duration, e));

    trimStart = s;
    trimEnd = e;
    trimStartInput.value = s.toFixed(1);
    trimEndInput.value = e.toFixed(1);

    if (isPlaying) stopPlayback();
    playOffset = trimStart;
    updateTimeReadout(trimStart);
    drawWaveform(trimStart);
  }

  trimStartInput.addEventListener('change', syncTrimInputs);
  trimEndInput.addEventListener('change', syncTrimInputs);

  resetTrimBtn.addEventListener('click', () => {
    if (!audioBuffer) return;
    trimStartInput.value = '0.0';
    trimEndInput.value = audioBuffer.duration.toFixed(1);
    syncTrimInputs();
  });

  window.addEventListener('resize', () => {
    if (audioBuffer) drawWaveform(playOffset);
  });

  // Extract trimmed PCM channels with optional mono mix & fade in/out
  function extractProcessedChannels() {
    const sampleRate = audioBuffer.sampleRate;
    const startSample = Math.floor(trimStart * sampleRate);
    const endSample = Math.min(audioBuffer.length, Math.floor(trimEnd * sampleRate));
    const frameCount = Math.max(1, endSample - startSample);

    const forceMono = channelsSelect.value === 'mono' || audioBuffer.numberOfChannels === 1;
    const outChannels = forceMono ? 1 : 2;
    const srcLeft = audioBuffer.getChannelData(0);
    const srcRight = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : srcLeft;

    const left = new Float32Array(frameCount);
    const right = outChannels === 2 ? new Float32Array(frameCount) : null;

    const fadeSamples = Math.min(Math.floor(sampleRate * 1.5), Math.floor(frameCount * 0.25));
    const doFadeIn = fadeInToggle.checked;
    const doFadeOut = fadeOutToggle.checked;

    for (let i = 0; i < frameCount; i++) {
      const idx = startSample + i;
      let gain = 1;
      if (doFadeIn && i < fadeSamples) gain *= i / fadeSamples;
      if (doFadeOut && i >= frameCount - fadeSamples) {
        gain *= (frameCount - i) / fadeSamples;
      }

      if (forceMono) {
        left[i] = (srcLeft[idx] + srcRight[idx]) * 0.5 * gain;
      } else {
        left[i] = srcLeft[idx] * gain;
        right[i] = srcRight[idx] * gain;
      }
    }

    return { left, right, channels: outChannels, sampleRate, frameCount };
  }

  function floatToInt16(floatArr) {
    const int16 = new Int16Array(floatArr.length);
    for (let i = 0; i < floatArr.length; i++) {
      const s = Math.max(-1, Math.min(1, floatArr[i]));
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return int16;
  }

  function encodeWav({ left, right, channels, sampleRate, frameCount }) {
    const bytesPerSample = 2;
    const dataLength = frameCount * channels * bytesPerSample;
    const buffer = new ArrayBuffer(44 + dataLength);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels * bytesPerSample, true);
    view.setUint16(32, channels * bytesPerSample, true);
    view.setUint16(34, 16, true); // 16-bit
    writeStr(36, 'data');
    view.setUint32(40, dataLength, true);

    let offset = 44;
    for (let i = 0; i < frameCount; i++) {
      const l = Math.max(-1, Math.min(1, left[i]));
      view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      offset += 2;
      if (channels === 2) {
        const r = Math.max(-1, Math.min(1, right[i]));
        view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function encodeMp3({ left, right, channels, sampleRate }, kbps, onProgress) {
    const lamejs = await ensureLameJs();
    if (!lamejs?.Mp3Encoder) {
      throw new Error('MP3 encoder unavailable');
    }
    const encoder = new lamejs.Mp3Encoder(channels, sampleRate, kbps);
    const left16 = floatToInt16(left);
    const right16 = right ? floatToInt16(right) : null;
    const blockSize = 1152;
    const mp3Chunks = [];
    const total = left16.length;

    for (let i = 0; i < total; i += blockSize) {
      const lChunk = left16.subarray(i, i + blockSize);
      const mp3buf =
        channels === 2
          ? encoder.encodeBuffer(lChunk, right16.subarray(i, i + blockSize))
          : encoder.encodeBuffer(lChunk);
      if (mp3buf.length > 0) mp3Chunks.push(new Uint8Array(mp3buf));

      if ((i / blockSize) % 250 === 0) {
        onProgress(Math.min(98, Math.round((i / total) * 100)));
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const endBuf = encoder.flush();
    if (endBuf.length > 0) mp3Chunks.push(new Uint8Array(endBuf));
    onProgress(100);
    return new Blob(mp3Chunks, { type: 'audio/mpeg' });
  }

  exportBtn.addEventListener('click', async () => {
    if (!audioBuffer) return;

    const fmt = formatSelect.value;
    const kbps = parseInt(bitrateSelect.value, 10) || 192;
    const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-audio');
    const prevText = exportBtn.textContent;

    exportBtn.disabled = true;
    exportBtn.textContent = fmt === 'mp3' ? 'Encoding MP3…' : 'Encoding WAV…';
    progressWrap.classList.remove('hidden');
    progressFill.style.width = '12%';

    try {
      const data = extractProcessedChannels();
      let blob;
      let ext;

      if (fmt === 'mp3') {
        blob = await encodeMp3(data, kbps, (pct) => {
          progressFill.style.width = `${pct}%`;
        });
        ext = 'mp3';
      } else {
        progressFill.style.width = '65%';
        blob = encodeWav(data);
        progressFill.style.width = '100%';
        ext = 'wav';
      }

      downloadBlob(blob, `${baseName}.${ext}`);
      trackEvent('export_audio', { format: ext });
      showToast(`Downloaded ${baseName}.${ext} (${formatBytes(blob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('MP3 encoder failed to load — try exporting as WAV.');
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = prevText;
      setTimeout(() => {
        progressWrap.classList.add('hidden');
        progressFill.style.width = '0%';
      }, 600);
    }
  });

  registerToolLoader('audio-studio', (files) => {
    if (files[0]) return loadMediaFile(files[0]);
  });

  initAudioStudioPro(() => audioBuffer);
}
