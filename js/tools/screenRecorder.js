import { formatBytes, downloadBlob, showToast, trackEvent } from '../utils.js';
import { handoffFile } from '../handoff.js';

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function initScreenRecorder() {
  const modeSelect = document.getElementById('rec-mode');
  const startBtn = document.getElementById('rec-start-btn');
  const pauseBtn = document.getElementById('rec-pause-btn');
  const stopBtn = document.getElementById('rec-stop-btn');
  const statusBadge = document.getElementById('rec-status-badge');
  const timerEl = document.getElementById('rec-timer');
  const liveVideo = document.getElementById('rec-live-video');
  const resultWrap = document.getElementById('rec-result-wrap');
  const resultVideo = document.getElementById('rec-result-video');
  const resultMeta = document.getElementById('rec-result-meta');
  const downloadBtn = document.getElementById('rec-download-btn');
  const sendAudioBtn = document.getElementById('rec-send-audio-btn');

  let recorder = null;
  let streams = [];
  let chunks = [];
  let timerHandle = null;
  let elapsedSec = 0;
  let outputBlob = null;
  let outputUrl = null;
  let outputName = 'sac-norad-recording.webm';

  function stopStreams() {
    streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streams = [];
    liveVideo.srcObject = null;
    liveVideo.classList.add('hidden');
  }

  function clearTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function syncIdleUi() {
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    stopBtn.disabled = true;
    pauseBtn.textContent = 'Pause';
    modeSelect.disabled = false;
  }

  startBtn.addEventListener('click', async () => {
    const mode = modeSelect.value;
    if (typeof MediaRecorder === 'undefined') {
      showToast('MediaRecorder is not supported in this browser.');
      return;
    }

    try {
      let combinedStream;
      if (mode === 'mic-only') {
        if (!navigator.mediaDevices?.getUserMedia) {
          showToast('Microphone capture is unavailable here.');
          return;
        }
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        streams.push(mic);
        combinedStream = mic;
      } else {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          showToast('Screen capture requires a desktop browser on HTTPS or localhost.');
          return;
        }
        const screen = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 30 },
          audio: true,
        });
        streams.push(screen);

        const tracks = [...screen.getVideoTracks()];
        const audioTracks = [...screen.getAudioTracks()];

        if (mode === 'screen-mic' && navigator.mediaDevices?.getUserMedia) {
          try {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            streams.push(mic);
            // Mix system + mic audio via Web Audio if both exist
            if (audioTracks.length && mic.getAudioTracks().length) {
              const ac = new AudioContext();
              const dest = ac.createMediaStreamDestination();
              ac.createMediaStreamSource(new MediaStream(audioTracks)).connect(dest);
              ac.createMediaStreamSource(mic).connect(dest);
              tracks.push(...dest.stream.getAudioTracks());
            } else {
              tracks.push(...audioTracks, ...mic.getAudioTracks());
            }
          } catch {
            tracks.push(...audioTracks);
            showToast('Microphone permission skipped — recording screen only');
          }
        } else {
          tracks.push(...audioTracks);
        }

        combinedStream = new MediaStream(tracks);
        liveVideo.srcObject = screen;
        liveVideo.classList.remove('hidden');

        // Auto-stop if user clicks browser's native "Stop sharing" button
        screen.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (recorder && recorder.state !== 'inactive') recorder.stop();
        });
      }

      const isAudioOnly = mode === 'mic-only';
      const preferredMime = isAudioOnly
        ? ['audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || ''
        : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) =>
            MediaRecorder.isTypeSupported(m)
          ) || '';

      chunks = [];
      recorder = preferredMime
        ? new MediaRecorder(combinedStream, { mimeType: preferredMime })
        : new MediaRecorder(combinedStream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        clearTimer();
        stopStreams();
        syncIdleUi();

        const mime = recorder.mimeType || (isAudioOnly ? 'audio/webm' : 'video/webm');
        outputBlob = new Blob(chunks, { type: mime });
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        outputName = `sac-norad-${isAudioOnly ? 'voice' : 'screen'}-${stamp}.webm`;

        if (outputUrl) URL.revokeObjectURL(outputUrl);
        outputUrl = URL.createObjectURL(outputBlob);
        resultVideo.src = outputUrl;
        resultMeta.textContent = `${outputName} · ${formatClock(elapsedSec)} · ${formatBytes(outputBlob.size)}`;
        resultWrap.classList.remove('hidden');
        statusBadge.textContent = '✓ Saved locally';
        statusBadge.className = 'badge badge-success';
        trackEvent('record_capture', { mode });
        showToast(`Recording ready (${formatBytes(outputBlob.size)})`);
      };

      recorder.start(250);
      elapsedSec = 0;
      timerEl.textContent = '00:00';
      resultWrap.classList.add('hidden');
      startBtn.disabled = true;
      pauseBtn.disabled = false;
      stopBtn.disabled = false;
      modeSelect.disabled = true;
      statusBadge.textContent = '● Recording locally';
      statusBadge.className = 'badge badge-danger';

      timerHandle = setInterval(() => {
        if (recorder?.state === 'recording') {
          elapsedSec++;
          timerEl.textContent = formatClock(elapsedSec);
        }
      }, 1000);
    } catch (err) {
      stopStreams();
      syncIdleUi();
      if (err?.name !== 'NotAllowedError') {
        console.error(err);
        showToast('Could not start recording.');
      }
    }
  });

  pauseBtn.addEventListener('click', () => {
    if (!recorder) return;
    if (recorder.state === 'recording') {
      recorder.pause();
      pauseBtn.textContent = 'Resume';
      statusBadge.textContent = 'Paused';
      statusBadge.className = 'badge badge-neutral';
    } else if (recorder.state === 'paused') {
      recorder.resume();
      pauseBtn.textContent = 'Pause';
      statusBadge.textContent = '● Recording locally';
      statusBadge.className = 'badge badge-danger';
    }
  });

  stopBtn.addEventListener('click', () => {
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  });

  downloadBtn.addEventListener('click', () => {
    if (!outputBlob) return;
    downloadBlob(outputBlob, outputName);
  });

  sendAudioBtn.addEventListener('click', async () => {
    if (!outputBlob) return;
    const file = new File([outputBlob], outputName, { type: outputBlob.type || 'video/webm' });
    await handoffFile('audio-studio', file, 'screen-recorder');
  });
}
