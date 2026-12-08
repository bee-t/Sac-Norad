import { downloadBlob, formatBytes, loadImageElement, normalizeImageFile, showToast, trackEvent } from '../utils.js';
import { encodeAnimatedGif } from './gifEncoder.js';

function encodePcmWav(channelsData, sampleRate) {
  const numCh = channelsData.length;
  const len = channelsData[0].length;
  const dataLen = len * numCh * 2;
  const buf = new ArrayBuffer(44 + dataLen);
  const v = new DataView(buf);
  const ws = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  ws(0, 'RIFF');
  v.setUint32(4, 36 + dataLen, true);
  ws(8, 'WAVE');
  ws(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  ws(36, 'data');
  v.setUint32(40, dataLen, true);
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channelsData[c][i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function buildAudioProHtml() {
  return `
<!-- TAB 2: Audio FX (Speed, Volume, Reverse, Normalize, Silence Trim) & Joiner -->
<div id="aud-pane-fx" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Audio FX Processor (WAV)</h2>
        <button type="button" id="audfx-export" class="btn btn-primary btn-sm" disabled>Process &amp; Download WAV</button>
      </div>
      <div class="field">
        <label class="field-label" for="audfx-file">Choose Audio / Video (or auto-uses Extract tab track)</label>
        <input id="audfx-file" class="input" type="file" accept="audio/*,video/*" />
      </div>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div><label class="field-label" for="audfx-vol"><span>Volume Gain</span><span id="audfx-vol-v">100%</span></label><input id="audfx-vol" class="range" type="range" min="25" max="300" value="100" /></div>
        <div><label class="field-label" for="audfx-spd"><span>Speed / Pitch</span><span id="audfx-spd-v">1.00×</span></label><input id="audfx-spd" class="range" type="range" min="0.5" max="2.0" step="0.05" value="1.0" /></div>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:12px;font-size:13px;">
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="audfx-rev" type="checkbox" /> Reverse Audio</label>
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="audfx-norm" type="checkbox" /> Normalize Peak</label>
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="audfx-sil" type="checkbox" /> Trim Silence</label>
      </div>
      <canvas id="audfx-spec" class="dev-canvas-preview" width="600" height="120"></canvas>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Audio Joiner / Merger</h2>
        <button type="button" id="audjoin-run" class="btn btn-primary btn-sm" disabled>Join Tracks → WAV</button>
      </div>
      <div class="field">
        <label class="field-label" for="audjoin-files">Select 2 or more audio files to concatenate seamlessly</label>
        <input id="audjoin-files" class="input" type="file" accept="audio/*" multiple />
      </div>
      <pre id="audjoin-meta" class="code-pre" style="min-height:140px;">Select 2+ MP3/WAV/OGG files above to merge back-to-back into a single lossless WAV.</pre>
    </div>
  </div>
</div>

<!-- TAB 3: Tone Generator, Noise / Binaural Beats, Metronome & DTMF -->
<div id="aud-pane-synth" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Tone, Sweep &amp; Noise Synth</h2>
        <div style="display:flex;gap:6px;">
          <button type="button" id="synth-play" class="btn btn-primary btn-sm">Play</button>
          <button type="button" id="synth-wav" class="btn btn-secondary btn-sm">Export 3s WAV</button>
        </div>
      </div>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="synth-mode">Generator Type</label>
          <select id="synth-mode" class="select">
            <option value="sine" selected>Pure Sine Tone</option>
            <option value="square">Square Wave</option>
            <option value="sawtooth">Sawtooth Wave</option>
            <option value="triangle">Triangle Wave</option>
            <option value="binaural">Binaural Alpha (+10 Hz)</option>
            <option value="white">White Noise</option>
            <option value="pink">Pink / Brown Focus Noise</option>
          </select>
        </div>
        <div>
          <label class="field-label" for="synth-freq"><span>Frequency</span><span id="synth-freq-v">440 Hz (A4)</span></label>
          <input id="synth-freq" class="range" type="range" min="60" max="4000" value="440" />
        </div>
      </div>
      <div class="dev-chip-row" id="synth-notes">
        <button type="button" class="dev-mini-chip" data-hz="262">C4 (262)</button>
        <button type="button" class="dev-mini-chip" data-hz="440">A4 (440)</button>
        <button type="button" class="dev-mini-chip" data-hz="528">528 Hz</button>
        <button type="button" class="dev-mini-chip" data-hz="1000">1 kHz Test</button>
      </div>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Metronome &amp; DTMF Keypad</h2>
        <strong id="met-beat" class="badge badge-neutral tabular">1 / 4</strong>
      </div>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div><label class="field-label" for="met-bpm"><span>Tempo (BPM)</span><span id="met-bpm-v">120 BPM</span></label><input id="met-bpm" class="range" type="range" min="40" max="220" value="120" /></div>
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <button type="button" id="met-toggle" class="btn btn-primary btn-sm" style="flex:1;">Start Metronome</button>
        </div>
      </div>
      <div class="dev-chip-row" id="dtmf-pad">
        ${['1','2','3','4','5','6','7','8','9','*','0','#'].map((k) => `<button type="button" class="dev-mini-chip" data-dtmf="${k}">DTMF ${k}</button>`).join('')}
      </div>
    </div>
  </div>
</div>

<!-- TAB 4: Video Inspector, Frame Capture & Animated GIF Maker -->
<div id="aud-pane-video" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Video Inspector &amp; Frame Capture</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="vid-snap" class="btn btn-primary btn-sm" disabled>Capture Frame PNG</button>
          <button type="button" id="vid-sheet" class="btn btn-secondary btn-sm" disabled>6-Frame Sheet</button>
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="vid-file">Choose Video (MP4, WebM, MOV)</label>
        <input id="vid-file" class="input" type="file" accept="video/*" />
      </div>
      <video id="vid-player" class="rec-video hidden" controls playsinline muted style="margin-bottom:10px;"></video>
      <pre id="vid-meta" class="code-pre" style="min-height:84px;">Select a local video to inspect resolution &amp; duration, capture HD frames, or generate a thumbnail sheet.</pre>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Animated GIF Maker (Pure-JS GIF89a)</h2>
        <button type="button" id="gif-make" class="btn btn-primary btn-sm" disabled>Build &amp; Download .gif</button>
      </div>
      <div class="field">
        <label class="field-label" for="gif-files">Select 2+ Images (PNG / JPG / WebP frames)</label>
        <input id="gif-files" class="input" type="file" accept="image/*,.heic,.heif" multiple />
      </div>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div><label class="field-label" for="gif-delay">Frame Delay (ms)</label><input id="gif-delay" class="input tabular" type="number" min="80" max="3000" step="50" value="400" /></div>
        <div><label class="field-label" for="gif-width">Max Width (px)</label><input id="gif-width" class="input tabular" type="number" min="80" max="800" step="20" value="360" /></div>
      </div>
      <div id="gif-status" class="hash-box">Encodes a real looping GIF89a binary directly in browser memory — zero uploads.</div>
    </div>
  </div>
</div>
`;
}

export function initAudioStudioPro(getSharedAudioBuffer) {
  const host = document.getElementById('aud-pro-host');
  if (!host) return;
  host.innerHTML = buildAudioProHtml();

  const tabs = {
    trim: [document.getElementById('aud-tab-trim'), document.getElementById('aud-pane-trim')],
    fx: [document.getElementById('aud-tab-fx'), document.getElementById('aud-pane-fx')],
    synth: [document.getElementById('aud-tab-synth'), document.getElementById('aud-pane-synth')],
    video: [document.getElementById('aud-tab-video'), document.getElementById('aud-pane-video')],
  };

  let fxBuf = null;

  function drawSpectrumBars(buf) {
    const c = document.getElementById('audfx-spec');
    if (!c || !buf) return;
    const ctx = c.getContext('2d');
    const data = buf.getChannelData(0);
    ctx.clearRect(0, 0, c.width, c.height);
    const bars = 64;
    const step = Math.max(1, Math.floor(data.length / bars));
    const bw = c.width / bars;
    ctx.fillStyle = '#0071e3';
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      for (let j = 0; j < step; j += Math.max(1, Math.floor(step / 64))) {
        sum += Math.abs(data[i * step + j] || 0);
      }
      const amp = Math.min(1, (sum / Math.min(step, 64)) * 2.2);
      const bh = Math.max(4, amp * (c.height - 16));
      ctx.fillRect(i * bw + 1, c.height - bh - 6, Math.max(2, bw - 3), bh);
    }
  }

  function setTab(key) {
    if (key !== 'synth') {
      stopSynth();
      stopMetronome();
    }
    Object.entries(tabs).forEach(([k, [btn, pane]]) => {
      if (btn) btn.classList.toggle('active', k === key);
      if (pane) pane.classList.toggle('hidden', k !== key);
    });
    if (key === 'fx' && !fxBuf && typeof getSharedAudioBuffer === 'function') {
      const shared = getSharedAudioBuffer();
      if (shared) {
        fxBuf = shared;
        document.getElementById('audfx-export').disabled = false;
        drawSpectrumBars(fxBuf);
      }
    }
  }
  window.addEventListener('hashchange', () => {
    stopSynth();
    stopMetronome();
  });
  Object.entries(tabs).forEach(([k, [btn]]) => {
    if (btn) btn.addEventListener('click', () => setTab(k));
  });

  // -------------------------------------------------------------------------
  // TAB 2: Audio FX Processor & Joiner
  // -------------------------------------------------------------------------
  const fxFile = document.getElementById('audfx-file');
  const fxVol = document.getElementById('audfx-vol');
  const fxSpd = document.getElementById('audfx-spd');
  const fxExport = document.getElementById('audfx-export');

  fxVol.addEventListener('input', () => (document.getElementById('audfx-vol-v').textContent = `${fxVol.value}%`));
  fxSpd.addEventListener('input', () => (document.getElementById('audfx-spd-v').textContent = `${Number(fxSpd.value).toFixed(2)}×`));

  fxFile.addEventListener('change', async () => {
    const f = fxFile.files?.[0];
    if (!f) return;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    fxBuf = await ac.decodeAudioData(await f.arrayBuffer());
    ac.close();
    fxExport.disabled = false;
    drawSpectrumBars(fxBuf);
    showToast(`Loaded ${f.name} (${fxBuf.duration.toFixed(1)}s)`);
  });

  fxExport.addEventListener('click', () => {
    if (!fxBuf) return;
    const speed = Number(fxSpd.value) || 1;
    let gain = Number(fxVol.value) / 100;
    const doRev = document.getElementById('audfx-rev').checked;
    const doNorm = document.getElementById('audfx-norm').checked;
    const doSil = document.getElementById('audfx-sil').checked;

    const numCh = Math.min(2, fxBuf.numberOfChannels);
    const srcChs = Array.from({ length: numCh }, (_, i) => fxBuf.getChannelData(i));

    let start = 0;
    let end = srcChs[0].length;
    if (doSil) {
      const thr = 0.015;
      while (start < end - 1 && Math.abs(srcChs[0][start]) < thr) start++;
      while (end > start + 1 && Math.abs(srcChs[0][end - 1]) < thr) end--;
    }

    const sliceLen = Math.max(1, end - start);
    const outLen = Math.max(1, Math.floor(sliceLen / speed));
    const outChs = Array.from({ length: numCh }, () => new Float32Array(outLen));

    let peak = 0;
    for (let c = 0; c < numCh; c++) {
      const s = srcChs[c];
      const d = outChs[c];
      for (let i = 0; i < outLen; i++) {
        const srcPos = doRev ? end - 1 - i * speed : start + i * speed;
        const idx = Math.max(start, Math.min(end - 1, Math.floor(srcPos)));
        const val = s[idx] * gain;
        d[i] = val;
        if (Math.abs(val) > peak) peak = Math.abs(val);
      }
    }
    if (doNorm && peak > 0.001) {
      const normScale = 0.94 / peak;
      outChs.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= normScale; });
    }
    const wav = encodePcmWav(outChs, fxBuf.sampleRate);
    downloadBlob(wav, 'sac-norad-fx-audio.wav');
    trackEvent('audio_pro_fx');
  });

  // Audio Joiner
  const joinFiles = document.getElementById('audjoin-files');
  const joinRun = document.getElementById('audjoin-run');
  const joinMeta = document.getElementById('audjoin-meta');
  let joinList = [];

  joinFiles.addEventListener('change', () => {
    joinList = Array.from(joinFiles.files || []);
    joinRun.disabled = joinList.length < 2;
    joinMeta.textContent = joinList.length
      ? `Selected ${joinList.length} track(s):\n${joinList.map((f, i) => `  ${i + 1}. ${f.name} (${formatBytes(f.size)})`).join('\n')}`
      : 'Select 2+ audio files to join.';
  });

  joinRun.addEventListener('click', async () => {
    if (joinList.length < 2) return;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = [];
    for (const f of joinList) decoded.push(await ac.decodeAudioData(await f.arrayBuffer()));
    ac.close();
    const sr = decoded[0].sampleRate;
    const totalLen = decoded.reduce((s, b) => s + b.length, 0);
    const out = new Float32Array(totalLen);
    let off = 0;
    for (const b of decoded) {
      out.set(b.getChannelData(0), off);
      off += b.length;
    }
    const wav = encodePcmWav([out], sr);
    downloadBlob(wav, 'sac-norad-joined.wav');
    showToast(`Joined ${decoded.length} tracks (${(totalLen / sr).toFixed(1)}s)`);
  });

  // -------------------------------------------------------------------------
  // TAB 3: Tone, Noise, Binaural, Metronome & DTMF
  // -------------------------------------------------------------------------
  const synthMode = document.getElementById('synth-mode');
  const synthFreq = document.getElementById('synth-freq');
  const synthPlay = document.getElementById('synth-play');
  const synthWav = document.getElementById('synth-wav');
  let synthCtx = null;

  synthFreq.addEventListener('input', () => {
    document.getElementById('synth-freq-v').textContent = `${synthFreq.value} Hz`;
  });
  document.getElementById('synth-notes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hz]');
    if (!b) return;
    synthFreq.value = b.dataset.hz;
    document.getElementById('synth-freq-v').textContent = `${synthFreq.value} Hz`;
  });

  function stopSynth() {
    if (synthCtx) {
      synthCtx.close().catch(() => {});
      synthCtx = null;
      synthPlay.textContent = 'Play';
    }
  }
  synthPlay.addEventListener('click', () => {
    if (synthCtx) return stopSynth();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    synthCtx = ac;
    synthPlay.textContent = 'Stop';
    const mode = synthMode.value;
    const freq = Number(synthFreq.value) || 440;
    const gain = ac.createGain();
    gain.gain.value = 0.16;
    gain.connect(ac.destination);

    if (mode === 'white' || mode === 'pink') {
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        if (mode === 'pink') {
          last = (last + 0.04 * w) / 1.04;
          d[i] = last * 3.2;
        } else d[i] = w * 0.4;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start();
    } else if (mode === 'binaural') {
      const merger = ac.createChannelMerger(2);
      const oL = ac.createOscillator(), oR = ac.createOscillator();
      oL.frequency.value = freq;
      oR.frequency.value = freq + 10;
      oL.connect(merger, 0, 0);
      oR.connect(merger, 0, 1);
      merger.connect(gain);
      oL.start();
      oR.start();
    } else {
      const osc = ac.createOscillator();
      osc.type = mode;
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
    }
  });

  synthWav.addEventListener('click', () => {
    const sr = 22050;
    const len = sr * 3;
    const freq = Number(synthFreq.value) || 440;
    const mode = synthMode.value;
    if (mode === 'binaural') {
      const chL = new Float32Array(len);
      const chR = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        chL[i] = Math.sin(2 * Math.PI * freq * t) * 0.32;
        chR[i] = Math.sin(2 * Math.PI * (freq + 10) * t) * 0.32;
      }
      downloadBlob(encodePcmWav([chL, chR], sr), `sac-norad-binaural-${freq}hz.wav`);
      return;
    }
    const ch = new Float32Array(len);
    let lastPink = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const phase = (freq * t) % 1;
      if (mode === 'white') ch[i] = (Math.random() * 2 - 1) * 0.25;
      else if (mode === 'pink') {
        lastPink = (lastPink + 0.04 * (Math.random() * 2 - 1)) / 1.04;
        ch[i] = Math.max(-0.9, Math.min(0.9, lastPink * 2.4));
      } else if (mode === 'square') ch[i] = phase < 0.5 ? 0.25 : -0.25;
      else if (mode === 'sawtooth') ch[i] = (2 * phase - 1) * 0.28;
      else if (mode === 'triangle') ch[i] = (1 - 4 * Math.abs(Math.round(phase - 0.25) - (phase - 0.25))) * 0.32;
      else ch[i] = Math.sin(2 * Math.PI * freq * t) * 0.35;
    }
    downloadBlob(encodePcmWav([ch], sr), `sac-norad-${mode}-${freq}hz.wav`);
  });

  // Metronome
  const metBpm = document.getElementById('met-bpm');
  const metToggle = document.getElementById('met-toggle');
  const metBeat = document.getElementById('met-beat');
  let metTimer = null, metCtx = null, metCount = 0;

  function stopMetronome() {
    if (metTimer) {
      clearInterval(metTimer);
      metTimer = null;
    }
    if (metCtx) {
      metCtx.close().catch(() => {});
      metCtx = null;
    }
    if (metToggle) metToggle.textContent = 'Start Metronome';
  }

  function metTick() {
    if (!metCtx) return;
    metCount = (metCount % 4) + 1;
    metBeat.textContent = `${metCount} / 4`;
    const osc = metCtx.createOscillator(), g = metCtx.createGain();
    osc.frequency.value = metCount === 1 ? 1000 : 720;
    g.gain.setValueAtTime(0.2, metCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, metCtx.currentTime + 0.05);
    osc.connect(g).connect(metCtx.destination);
    osc.start();
    osc.stop(metCtx.currentTime + 0.06);
  }

  metBpm.addEventListener('input', () => {
    document.getElementById('met-bpm-v').textContent = `${metBpm.value} BPM`;
    if (metTimer) {
      clearInterval(metTimer);
      metTimer = setInterval(metTick, Math.round(60000 / Number(metBpm.value)));
    }
  });
  metToggle.addEventListener('click', () => {
    if (metTimer) return stopMetronome();
    metCount = 0;
    metCtx = new (window.AudioContext || window.webkitAudioContext)();
    metTick();
    metTimer = setInterval(metTick, Math.round(60000 / Number(metBpm.value)));
    metToggle.textContent = 'Stop Metronome';
  });

  // DTMF Dual-Tone Keypad
  const DTMF = {
    1:[697,1209],2:[697,1336],3:[697,1477],4:[770,1209],5:[770,1336],6:[770,1477],
    7:[852,1209],8:[852,1336],9:[852,1477],'*':[941,1209],0:[941,1336],'#':[941,1477],
  };
  document.getElementById('dtmf-pad').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dtmf]');
    if (!b) return;
    const pair = DTMF[b.dataset.dtmf];
    if (!pair) return;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const g = ac.createGain();
    g.gain.value = 0.14;
    g.connect(ac.destination);
    pair.forEach((hz) => {
      const o = ac.createOscillator();
      o.frequency.value = hz;
      o.connect(g);
      o.start();
      o.stop(ac.currentTime + 0.18);
    });
    setTimeout(() => ac.close(), 260);
  });

  // -------------------------------------------------------------------------
  // TAB 4: Video Inspector, Frame Capture & Animated GIF89a Maker
  // -------------------------------------------------------------------------
  const vidFile = document.getElementById('vid-file');
  const vidPlayer = document.getElementById('vid-player');
  const vidMeta = document.getElementById('vid-meta');
  const vidSnap = document.getElementById('vid-snap');
  const vidSheet = document.getElementById('vid-sheet');
  let vidUrl = null;

  vidFile.addEventListener('change', () => {
    const f = vidFile.files?.[0];
    if (!f) return;
    if (vidUrl) URL.revokeObjectURL(vidUrl);
    vidUrl = URL.createObjectURL(f);
    vidPlayer.src = vidUrl;
    vidPlayer.classList.remove('hidden');
    vidPlayer.onloadedmetadata = () => {
      vidMeta.textContent = [
        `File:       ${f.name} (${formatBytes(f.size)})`,
        `Resolution: ${vidPlayer.videoWidth} × ${vidPlayer.videoHeight} px`,
        `Duration:   ${vidPlayer.duration.toFixed(2)}s`,
      ].join('\n');
      vidSnap.disabled = false;
      vidSheet.disabled = false;
    };
  });

  vidSnap.addEventListener('click', () => {
    const c = document.createElement('canvas');
    c.width = vidPlayer.videoWidth;
    c.height = vidPlayer.videoHeight;
    c.getContext('2d').drawImage(vidPlayer, 0, 0);
    c.toBlob((b) => b && downloadBlob(b, `sac-norad-frame-${vidPlayer.currentTime.toFixed(1)}s.png`), 'image/png');
  });

  vidSheet.addEventListener('click', async () => {
    const dur = vidPlayer.duration || 1;
    const cols = 3, rows = 2, tw = 320, th = Math.round((tw * vidPlayer.videoHeight) / Math.max(1, vidPlayer.videoWidth));
    const c = document.createElement('canvas');
    c.width = cols * tw;
    c.height = rows * th;
    const ctx = c.getContext('2d');
    for (let i = 0; i < 6; i++) {
      const t = ((i + 0.5) / 6) * dur;
      await new Promise((res) => {
        vidPlayer.onseeked = () => res();
        vidPlayer.currentTime = t;
      });
      ctx.drawImage(vidPlayer, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
    }
    c.toBlob((b) => b && downloadBlob(b, 'sac-norad-video-sheet.png'), 'image/png');
  });

  // Animated GIF89a Maker
  const gifFiles = document.getElementById('gif-files');
  const gifMake = document.getElementById('gif-make');
  const gifStatus = document.getElementById('gif-status');
  let gifFileList = [];

  gifFiles.addEventListener('change', () => {
    gifFileList = Array.from(gifFiles.files || []);
    gifMake.disabled = gifFileList.length < 2;
    gifStatus.textContent = gifFileList.length >= 2
      ? `Ready: ${gifFileList.length} image frames selected`
      : 'Select at least 2 images to encode an animated GIF.';
  });

  gifMake.addEventListener('click', async () => {
    if (gifFileList.length < 2) return;
    gifMake.disabled = true;
    try {
      const maxW = Math.max(80, Math.min(800, Number(document.getElementById('gif-width').value) || 360));
      const delayMs = Math.max(80, Number(document.getElementById('gif-delay').value) || 400);
      const imgs = [];
      for (const f of gifFileList) {
        const ready = await normalizeImageFile(f);
        const u = URL.createObjectURL(ready);
        try { imgs.push(await loadImageElement(u)); } finally { URL.revokeObjectURL(u); }
      }
      const w = Math.min(maxW, imgs[0].naturalWidth);
      const h = Math.max(1, Math.round((w * imgs[0].naturalHeight) / Math.max(1, imgs[0].naturalWidth)));
      const canvases = imgs.map((img) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        return c;
      });
      const blob = encodeAnimatedGif(canvases, delayMs);
      downloadBlob(blob, 'sac-norad-animation.gif');
      gifStatus.textContent = `✓ Encoded ${canvases.length}-frame GIF89a (${w}×${h}, ${formatBytes(blob.size)})`;
      trackEvent('media_gif_encode', { frames: canvases.length });
    } finally {
      gifMake.disabled = false;
    }
  });
}
