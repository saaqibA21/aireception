const apiStatusBadge = document.getElementById('apiStatusBadge');
const apiKeyBanner = document.getElementById('apiKeyBanner');
const modelSelect = document.getElementById('modelSelect');
const voiceSelect = document.getElementById('voiceSelect');
const callBtn = document.getElementById('callBtn');
const callBtnLabel = document.getElementById('callBtnLabel');
const muteBtn = document.getElementById('muteBtn');
const muteIcon = document.getElementById('muteIcon');
const voiceOrb = document.getElementById('voiceOrb');
const callStatusText = document.getElementById('callStatusText');
const callTimerEl = document.getElementById('callTimer');
const transcriptLog = document.getElementById('transcriptLog');
const clearLogBtn = document.getElementById('clearLogBtn');
const textAssistForm = document.getElementById('textAssistForm');
const textAssistInput = document.getElementById('textAssistInput');
const textAssistBtn = document.getElementById('textAssistBtn');
const noiseShieldBtn = document.getElementById('noiseShieldBtn');
const pttModeBtn = document.getElementById('pttModeBtn');
const pttHoldBtn = document.getElementById('pttHoldBtn');
const gateIndicator = document.getElementById('gateIndicator');

const datePicker = document.getElementById('datePicker');
const reservationsList = document.getElementById('reservationsList');
const reservationsCount = document.getElementById('reservationsCount');
const roomsGrid = document.getElementById('roomsGrid');
const servicesList = document.getElementById('servicesList');
const servicesCount = document.getElementById('servicesCount');
const selectedDateLabel = document.getElementById('selectedDateLabel');

let selectedLanguage = 'auto';
let selectedDate = '';
let todayDate = '';
let tomorrowDate = '';
let noisyMode = true;
let pushToTalk = false;
let pttHolding = false;
let serverHealth = null;

// Audio & Call state
let ws = null;
let inCall = false;
let isMuted = false;
let micStream = null;
let audioCtx = null;
let captureNode = null;
let playbackNode = null;
let isAssistantSpeaking = false;
let orbTargetLevel = 0;
let orbCurrentLevel = 0;
let orbRafId = null;
let callStartTime = 0;
let timerInterval = null;
let maxDemoSeconds = 300;
let activeSpeakerBubble = null;
let activeSpeaker = null;

function setOrbState(state, statusText) {
  voiceOrb.classList.remove('state-idle', 'state-connecting', 'state-listening', 'state-speaking');
  voiceOrb.classList.add(`state-${state}`);
  if (statusText) {
    callStatusText.textContent = statusText;
  }
}

function startOrbAnimation() {
  if (orbRafId !== null) return;
  const tick = () => {
    orbCurrentLevel += (orbTargetLevel - orbCurrentLevel) * 0.32;
    voiceOrb.style.setProperty('--level', orbCurrentLevel.toFixed(3));
    orbRafId = inCall ? requestAnimationFrame(tick) : null;
  };
  orbRafId = requestAnimationFrame(tick);
}

function updateOrbLevel(level) {
  orbTargetLevel = Math.min(1, Math.max(0, level * 5.5));
}

function clearEmptyState() {
  const empty = transcriptLog.querySelector('.empty-state');
  if (empty) empty.remove();
}

function appendTranscript(speaker, text) {
  if (!text) return;
  clearEmptyState();

  if (activeSpeaker === speaker && activeSpeakerBubble) {
    const bodyEl = activeSpeakerBubble.querySelector('.msg-body');
    bodyEl.textContent += text;
  } else {
    const bubble = document.createElement('div');
    bubble.className = `msg-bubble ${speaker}`;

    const label = document.createElement('span');
    label.className = 'msg-speaker';
    label.textContent = speaker === 'user' ? 'Guest (You)' : 'Priya (Hotel Reception)';

    const body = document.createElement('span');
    body.className = 'msg-body';
    body.textContent = text;

    bubble.append(label, body);
    transcriptLog.appendChild(bubble);
    activeSpeaker = speaker;
    activeSpeakerBubble = bubble;
  }

  transcriptLog.scrollTop = transcriptLog.scrollHeight;
}

function appendToolPill(text, isError = false) {
  clearEmptyState();
  activeSpeaker = null;
  activeSpeakerBubble = null;

  const pill = document.createElement('div');
  pill.className = `tool-pill${isError ? ' error' : ''}`;
  pill.textContent = text;
  transcriptLog.appendChild(pill);
  transcriptLog.scrollTop = transcriptLog.scrollHeight;
}

function resetTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  callTimerEl.textContent = '00:00';
}

function startTimer() {
  callStartTime = Date.now();
  resetTimer();
  timerInterval = setInterval(() => {
    const secs = Math.floor((Date.now() - callStartTime) / 1000);
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    callTimerEl.textContent = `${mm}:${ss}`;
    if (secs >= maxDemoSeconds && inCall) {
      appendToolPill('Demo session time limit reached.');
      endCall('Session limit reached.');
    }
  }, 1000);
}

function stopPlaybackQueue() {
  isAssistantSpeaking = false;
  orbTargetLevel = 0;
  playbackNode?.port.postMessage({ type: 'clear' });
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function effectiveMicMuted() {
  return isMuted || (pushToTalk && !pttHolding);
}

function syncCaptureGateConfig() {
  captureNode?.port.postMessage({
    muted: effectiveMicMuted(),
    noisyMode,
  });
}

async function initAudioPipeline() {
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      voiceIsolation: true,
    },
  });

  audioCtx = new AudioContext({ latencyHint: 'interactive' });
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  await Promise.all([
    audioCtx.audioWorklet.addModule('/worklets/pcm-capture.js'),
    audioCtx.audioWorklet.addModule('/worklets/pcm-playback.js'),
  ]);

  const micSource = audioCtx.createMediaStreamSource(micStream);
  captureNode = new AudioWorkletNode(audioCtx, 'pcm-capture-processor');
  syncCaptureGateConfig();
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;

  captureNode.port.onmessage = (event) => {
    const { pcm, level, gateOpen } = event.data || {};
    if (typeof level === 'number' && !isAssistantSpeaking) {
      updateOrbLevel(level);
    }
    if (typeof gateOpen === 'boolean' && inCall) {
      gateIndicator.classList.remove('hidden');
      if (effectiveMicMuted()) {
        gateIndicator.textContent = pushToTalk ? 'Hold Space to Speak' : 'Mic Muted';
        gateIndicator.classList.remove('open');
      } else if (gateOpen) {
        gateIndicator.textContent = 'Voice Isolated';
        gateIndicator.classList.add('open');
      } else {
        gateIndicator.textContent = 'Room Noise Gated';
        gateIndicator.classList.remove('open');
      }
    }
    if (pcm && ws && ws.readyState === WebSocket.OPEN && inCall && !effectiveMicMuted()) {
      ws.send(
        JSON.stringify({
          realtimeInput: {
            audio: {
              data: arrayBufferToBase64(pcm),
              mimeType: 'audio/pcm;rate=16000',
            },
          },
        })
      );
    }
  };

  micSource.connect(captureNode);
  captureNode.connect(silentGain);
  silentGain.connect(audioCtx.destination);

  playbackNode = new AudioWorkletNode(audioCtx, 'pcm-playback-processor');
  playbackNode.port.onmessage = (event) => {
    const msg = event.data;
    if (!msg) return;
    if (typeof msg.level === 'number') {
      updateOrbLevel(msg.level);
    }
    if (msg.playing === true && !isAssistantSpeaking) {
      isAssistantSpeaking = true;
      setOrbState('speaking', 'Priya is speaking...');
    } else if (msg.playing === false && isAssistantSpeaking) {
      isAssistantSpeaking = false;
      updateOrbLevel(0);
      if (inCall) {
        setOrbState(
          'listening',
          isMuted ? 'Microphone muted. Unmute to speak.' : 'Connected — Priya is listening...'
        );
      }
    }
  };
  playbackNode.connect(audioCtx.destination);
}

function cleanupCallResources() {
  inCall = false;
  isMuted = false;
  isAssistantSpeaking = false;
  orbTargetLevel = 0;
  orbCurrentLevel = 0;
  if (orbRafId !== null) {
    cancelAnimationFrame(orbRafId);
    orbRafId = null;
  }
  voiceOrb.style.setProperty('--level', '0');
  resetTimer();
  stopPlaybackQueue();

  captureNode?.disconnect();
  captureNode = null;
  playbackNode?.disconnect();
  playbackNode = null;
  audioCtx?.close().catch(() => {});
  audioCtx = null;
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    ws.close();
  }
  ws = null;

  callBtn.classList.remove('in-call');
  callBtnLabel.textContent = 'Call Hotel Reception';
  muteBtn.disabled = true;
  muteBtn.classList.remove('is-muted');
  muteIcon.textContent = 'Mic On';
  pttHoldBtn.disabled = true;
  pttHoldBtn.classList.remove('holding');
  pttHolding = false;
  gateIndicator.classList.add('hidden');
  textAssistInput.disabled = true;
  textAssistBtn.disabled = true;
  activeSpeaker = null;
  activeSpeakerBubble = null;
}

function endCall(statusMessage = 'Call ended. Click Call Hotel Reception to dial again.') {
  cleanupCallResources();
  setOrbState('idle', statusMessage);
}

function formatHotelReceptionToolSummary(name, args = {}, result = {}) {
  if (name === 'list_room_types') {
    return 'Checked hotel room categories & amenities';
  }
  if (name === 'check_room_availability') {
    return `Checked rooms for ${result.checkInDate || args.checkInDate || 'today'} to ${result.checkOutDate || args.checkOutDate || 'tomorrow'}`;
  }
  if (name === 'book_hotel_room') {
    if (result.success) {
      return `Confirmed ${result.reservation.id} — ${result.reservation.roomTypeName} (Room ${result.reservation.roomNumber}) for ${result.reservation.guestName}`;
    }
    return `Booking failed: ${result.error}`;
  }
  if (name === 'modify_or_cancel_reservation') {
    return result.success ? result.message : `Update failed: ${result.error}`;
  }
  if (name === 'find_reservations') {
    return `Looked up reservations (${result.count ?? 0} found)`;
  }
  if (name === 'request_guest_service') {
    return result.success ? result.message : `Service request failed: ${result.error}`;
  }
  return `Action: ${name}`;
}

async function handleLiveToolCalls(functionCalls) {
  const functionResponses = [];
  let mutatedDesk = false;

  for (const fc of functionCalls) {
    const { id, name, args } = fc;
    let result;
    try {
      const res = await fetch('/api/hotel-reception/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, args: args || {} }),
      });
      const data = await res.json();
      result = data.success ? data.result : { success: false, error: data.error };
      if (
        ['book_hotel_room', 'modify_or_cancel_reservation', 'request_guest_service'].includes(
          name
        ) &&
        result?.success
      ) {
        mutatedDesk = true;
      }
    } catch (err) {
      result = { success: false, error: err?.message || 'Tool execution failed' };
    }

    appendToolPill(
      formatHotelReceptionToolSummary(name, args, result),
      result?.success === false
    );
    functionResponses.push({ id, name, response: { output: result } });
  }

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
  }

  if (mutatedDesk) {
    refreshFrontDesk();
  }
}

async function startCall() {
  if (inCall) {
    endCall();
    return;
  }

  if (!serverHealth?.hasApiKey) {
    appendToolPill('Voice service is not configured on the server.', true);
    setOrbState('idle', 'Set GEMINI_API_KEY in server environment variables.');
    return;
  }

  try {
    setOrbState('connecting', 'Connecting to Priya at the Front Desk...');
    callBtn.disabled = true;

    const [tokenRes] = await Promise.all([
      fetch('/api/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'hotel-receptionist',
          language: selectedLanguage,
          voice: voiceSelect?.value || serverHealth?.defaultVoice || 'Zephyr',
          model: modelSelect?.value || serverHealth?.defaultModel || 'gemini-4-live',
          noisyMode,
        }),
      }),
      initAudioPipeline(),
    ]);

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.success) {
      throw new Error(tokenData.error || 'Could not start Hotel Reception call.');
    }

    maxDemoSeconds = Number(tokenData.maxSessionSeconds || 300);

    const liveUrl = `${tokenData.wsEndpoint}?access_token=${encodeURIComponent(tokenData.token)}`;
    ws = new WebSocket(liveUrl);

    ws.onopen = () => {
      ws.send(JSON.stringify({ setup: { model: `models/${tokenData.model}` } }));
    };

    ws.onmessage = async (event) => {
      let msg;
      try {
        const raw = event.data instanceof Blob ? await event.data.text() : event.data;
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      if (msg.setupComplete) {
        inCall = true;
        startOrbAnimation();
        callBtn.disabled = false;
        callBtn.classList.add('in-call');
        callBtnLabel.textContent = 'End Front Desk Call';
        muteBtn.disabled = false;
        pttHoldBtn.disabled = false;
        gateIndicator.classList.remove('hidden');
        syncCaptureGateConfig();
        textAssistInput.disabled = false;
        textAssistBtn.disabled = false;
        startTimer();
        setOrbState('listening', 'Connected — Priya is greeting you...');

        ws.send(
          JSON.stringify({
            clientContent: {
              turns: [{ role: 'user', parts: [{ text: tokenData.greetingPrompt }] }],
              turnComplete: true,
            },
          })
        );
        return;
      }

      const sc = msg.serverContent;
      if (sc) {
        if (sc.interrupted) {
          stopPlaybackQueue();
          activeSpeaker = null;
          activeSpeakerBubble = null;
          setOrbState('listening', 'Listening...');
        }

        if (sc.inputTranscription?.text) {
          appendTranscript('user', sc.inputTranscription.text);
        }

        if (sc.outputTranscription?.text) {
          appendTranscript('assistant', sc.outputTranscription.text);
        }

        if (sc.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data) {
              const pcmBuffer = base64ToArrayBuffer(part.inlineData.data);
              playbackNode?.port.postMessage({ type: 'pcm', buffer: pcmBuffer }, [pcmBuffer]);
            }
          }
        }

        if (sc.turnComplete && activeSpeaker === 'assistant') {
          activeSpeaker = null;
          activeSpeakerBubble = null;
        }
      }

      if (msg.toolCall?.functionCalls?.length) {
        await handleLiveToolCalls(msg.toolCall.functionCalls);
      }
    };

    ws.onerror = () => {
      appendToolPill('Voice connection interrupted.', true);
      endCall('Connection error. Please try again.');
    };

    ws.onclose = () => {
      if (inCall) {
        endCall('Front Desk session disconnected.');
      }
    };
  } catch (err) {
    callBtn.disabled = false;
    cleanupCallResources();
    const message =
      err?.name === 'NotAllowedError'
        ? 'Microphone permission denied. Please allow mic access in your browser.'
        : err?.message || 'Unable to connect to Hotel Reception.';
    appendToolPill(message, true);
    setOrbState('idle', message);
  }
}

document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.lang-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedLanguage = btn.dataset.lang;
  });
});

document.querySelectorAll('.date-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.date-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedDate = btn.dataset.dateMode === 'tomorrow' ? tomorrowDate : todayDate;
    datePicker.value = selectedDate;
    selectedDateLabel.textContent = selectedDate;
    refreshFrontDesk();
  });
});

datePicker.addEventListener('change', () => {
  if (!datePicker.value) return;
  document.querySelectorAll('.date-chip').forEach((b) => b.classList.remove('active'));
  selectedDate = datePicker.value;
  selectedDateLabel.textContent = selectedDate;
  refreshFrontDesk();
});

noiseShieldBtn.addEventListener('click', () => {
  noisyMode = !noisyMode;
  noiseShieldBtn.classList.toggle('active', noisyMode);
  noiseShieldBtn.textContent = noisyMode ? 'Crowd / TV Shield: ON' : 'Crowd / TV Shield: OFF';
  syncCaptureGateConfig();
});

function setPttHolding(holding) {
  if (!inCall || !pushToTalk) return;
  if (pttHolding === holding) return;
  pttHolding = holding;
  pttHoldBtn.classList.toggle('holding', holding);
  pttHoldBtn.textContent = holding ? 'Listening... Release to Send' : 'Hold to Speak (Space)';
  syncCaptureGateConfig();
  if (!holding && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
  }
}

pttModeBtn.addEventListener('click', () => {
  pushToTalk = !pushToTalk;
  pttHolding = false;
  pttModeBtn.classList.toggle('active', pushToTalk);
  pttModeBtn.textContent = pushToTalk ? 'Push-to-Talk: ON' : 'Push-to-Talk: OFF';
  pttHoldBtn.classList.toggle('hidden', !pushToTalk);
  muteBtn.classList.toggle('hidden', pushToTalk);
  syncCaptureGateConfig();
  if (pushToTalk && inCall && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
  }
});

pttHoldBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  setPttHolding(true);
});
window.addEventListener('pointerup', () => setPttHolding(false));
window.addEventListener('pointercancel', () => setPttHolding(false));

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !inCall || !pushToTalk) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  e.preventDefault();
  setPttHolding(true);
});

window.addEventListener('keyup', (e) => {
  if (e.code !== 'Space' || !inCall || !pushToTalk) return;
  setPttHolding(false);
});

muteBtn.addEventListener('click', () => {
  if (!inCall) return;
  isMuted = !isMuted;
  syncCaptureGateConfig();
  if (isMuted && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
  }
  muteBtn.classList.toggle('is-muted', isMuted);
  muteIcon.textContent = isMuted ? 'Muted' : 'Mic On';
  setOrbState(
    'listening',
    isMuted ? 'Microphone muted. Unmute to speak.' : 'Connected — Priya is listening...'
  );
});

callBtn.addEventListener('click', startCall);

clearLogBtn.addEventListener('click', () => {
  transcriptLog.innerHTML =
    '<div class="empty-state">Transcript cleared. Speak or type to continue.</div>';
  activeSpeaker = null;
  activeSpeakerBubble = null;
});

textAssistForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = textAssistInput.value.trim();
  if (!text || !ws || ws.readyState !== WebSocket.OPEN || !inCall) return;
  ws.send(
    JSON.stringify({
      clientContent: {
        turns: [{ role: 'user', parts: [{ text }] }],
        turnComplete: true,
      },
    })
  );
  appendTranscript('user', text);
  activeSpeaker = null;
  activeSpeakerBubble = null;
  textAssistInput.value = '';
});

async function loadConfig() {
  const res = await fetch('/api/health');
  serverHealth = await res.json();
  todayDate = serverHealth.today;
  tomorrowDate = serverHealth.tomorrow;
  selectedDate = todayDate;
  datePicker.value = selectedDate;
  selectedDateLabel.textContent = selectedDate;
  maxDemoSeconds = Number(serverHealth.maxDemoCallSeconds || 300);

  if (modelSelect) {
    modelSelect.innerHTML = '';
    for (const m of serverHealth.allowedModels) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      if (m === serverHealth.defaultModel) opt.selected = true;
      modelSelect.appendChild(opt);
    }
  }

  if (voiceSelect) {
    voiceSelect.innerHTML = '';
    for (const v of serverHealth.allowedVoices) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      if (v === serverHealth.defaultVoice) opt.selected = true;
      voiceSelect.appendChild(opt);
    }
  }

  if (serverHealth.hasApiKey) {
    apiStatusBadge.textContent = 'Online';
    apiStatusBadge.className = 'status-pill hidden';
    apiKeyBanner.classList.add('hidden');
  } else {
    apiStatusBadge.textContent = 'Voice Offline';
    apiStatusBadge.className = 'status-pill status-warn';
    apiKeyBanner.classList.remove('hidden');
  }
}

async function refreshFrontDesk() {
  const checkIn = selectedDate || todayDate;
  const [resData, availData, srvData] = await Promise.all([
    fetch('/api/hotel-reception/reservations').then((r) => r.json()),
    fetch(`/api/hotel-reception/availability?checkIn=${encodeURIComponent(checkIn)}`).then((r) =>
      r.json()
    ),
    fetch('/api/hotel-reception/services').then((r) => r.json()),
  ]);

  renderReservations(resData.reservations || []);
  renderRooms(availData.rooms || []);
  renderServices(srvData.services || []);
}

function renderReservations(reservations) {
  reservationsCount.textContent = String(reservations.length);
  reservationsList.innerHTML = '';

  if (reservations.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No reservations recorded yet.';
    reservationsList.appendChild(empty);
    return;
  }

  for (const resItem of reservations) {
    const card = document.createElement('div');
    card.className = `apt-card${resItem.status === 'cancelled' ? ' cancelled' : ''}`;

    const main = document.createElement('div');
    const top = document.createElement('div');
    top.className = 'apt-top';

    const idBadge = document.createElement('span');
    idBadge.className = 'apt-id';
    idBadge.textContent = resItem.id;

    const guestEl = document.createElement('strong');
    guestEl.textContent = `${resItem.guestName} · Room ${resItem.roomNumber}`;

    const statusBadge = document.createElement('span');
    statusBadge.className = `apt-status ${resItem.status}`;
    statusBadge.textContent = resItem.status;

    top.append(idBadge, guestEl, statusBadge);

    const meta = document.createElement('div');
    meta.className = 'apt-meta';
    meta.textContent = `${resItem.roomTypeName} · ${resItem.checkInDate} → ${resItem.checkOutDate} · ${resItem.guests} guests${resItem.specialRequests ? ` · ${resItem.specialRequests}` : ''}`;

    main.append(top, meta);
    card.appendChild(main);

    if (resItem.status === 'confirmed') {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn-cancel-sm';
      cancelBtn.type = 'button';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', async () => {
        await fetch(`/api/hotel-reception/reservations/${encodeURIComponent(resItem.id)}`, {
          method: 'DELETE',
        });
        await refreshFrontDesk();
      });
      card.appendChild(cancelBtn);
    }

    reservationsList.appendChild(card);
  }
}

function renderRooms(rooms) {
  roomsGrid.innerHTML = '';

  for (const r of rooms) {
    const card = document.createElement('div');
    card.className = 'doc-card';

    const name = document.createElement('div');
    name.className = 'doc-name';
    name.textContent = r.roomTypeName;

    const local = document.createElement('div');
    local.className = 'doc-local';
    local.textContent = `${r.nameTa} · ${r.bedType} · Max ${r.maxGuests} guests`;

    const tags = document.createElement('div');
    tags.className = 'doc-tags';
    const openBadge = document.createElement('span');
    openBadge.className = `diet-badge ${r.availableCount > 0 ? 'veg' : 'non-veg'}`;
    openBadge.textContent =
      r.availableCount > 0 ? `${r.availableCount} Open` : 'Sold Out';
    const viewTag = document.createElement('span');
    viewTag.className = 'doc-tag';
    viewTag.textContent = r.view;
    tags.append(openBadge, viewTag);

    const slots = document.createElement('div');
    slots.className = 'slot-list';
    if (r.availableRoomNumbers.length === 0) {
      const none = document.createElement('span');
      none.className = 'muted small';
      none.textContent = 'No rooms free on this date';
      slots.appendChild(none);
    } else {
      for (const num of r.availableRoomNumbers) {
        const pill = document.createElement('span');
        pill.className = 'slot-pill';
        pill.textContent = `Room ${num}`;
        slots.appendChild(pill);
      }
    }

    card.append(name, local, tags, slots);
    roomsGrid.appendChild(card);
  }
}

function renderServices(services) {
  servicesCount.textContent = String(services.length);
  servicesList.innerHTML = '';

  if (services.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No guest service requests yet.';
    servicesList.appendChild(empty);
    return;
  }

  for (const s of services) {
    const card = document.createElement('div');
    card.className = 'apt-card';

    const main = document.createElement('div');
    const top = document.createElement('div');
    top.className = 'apt-top';

    const idBadge = document.createElement('span');
    idBadge.className = 'apt-id';
    idBadge.textContent = s.id;

    const title = document.createElement('strong');
    title.textContent = `${s.roomNumber} · ${s.serviceType}`;

    top.append(idBadge, title);

    const meta = document.createElement('div');
    meta.className = 'apt-meta';
    meta.textContent = s.notes || 'Logged at front desk';

    main.append(top, meta);
    card.appendChild(main);
    servicesList.appendChild(card);
  }
}

setInterval(() => {
  if (!inCall && selectedDate) {
    refreshFrontDesk();
  }
}, 8000);

await loadConfig();
await refreshFrontDesk();
