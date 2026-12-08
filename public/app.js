import { DEFAULT_PERSONA_VOICES, populateVoiceSelect } from '/voice-ui.js';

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
const appointmentsList = document.getElementById('appointmentsList');
const appointmentsCount = document.getElementById('appointmentsCount');
const doctorsGrid = document.getElementById('doctorsGrid');
const datePicker = document.getElementById('datePicker');

const bookDemoForm = document.getElementById('bookDemoForm');
const bookDemoBtn = document.getElementById('bookDemoBtn');
const bookDemoStatus = document.getElementById('bookDemoStatus');
const noiseShieldBtn = document.getElementById('noiseShieldBtn');
const pttModeBtn = document.getElementById('pttModeBtn');
const pttHoldBtn = document.getElementById('pttHoldBtn');
const gateIndicator = document.getElementById('gateIndicator');
const meetJoinForm = document.getElementById('meetJoinForm');
const meetUrlInput = document.getElementById('meetUrlInput');
const meetBotNameInput = document.getElementById('meetBotNameInput');
const meetPasscodeInput = document.getElementById('meetPasscodeInput');
const meetJoinBtn = document.getElementById('meetJoinBtn');
const meetLeaveBtn = document.getElementById('meetLeaveBtn');
const meetStatusPill = document.getElementById('meetStatusPill');
const meetFeedback = document.getElementById('meetFeedback');
const modeClinicBtn = document.getElementById('modeClinicBtn');
const modeHotelRecBtn = document.getElementById('modeHotelRecBtn');
const modeWaiterBtn = document.getElementById('modeWaiterBtn');
const tablePill = document.getElementById('tablePill');
const tableSelect = document.getElementById('tableSelect');
const callPanelTitle = document.getElementById('callPanelTitle');
const orbAvatar = document.getElementById('orbAvatar');
const orbSub = document.getElementById('orbSub');
const quickPrompts = document.getElementById('quickPrompts');
const deskPanelTitle = document.getElementById('deskPanelTitle');
const deskPanelSub = document.getElementById('deskPanelSub');
const clinicDateControls = document.getElementById('clinicDateControls');
const waiterDietControls = document.getElementById('waiterDietControls');
const deskTopTitle = document.getElementById('deskTopTitle');
const deskBottomTitle = document.getElementById('deskBottomTitle');

let activeMeetBotId = null;
let meetPollTimer = null;

let selectedDemoMode = 'clinic';
let userPickedVoice = false;
let selectedDiet = 'any';
let selectedLanguage = 'auto';
let noisyMode = true;
let pushToTalk = false;
let pttHolding = false;
let serverHealth = null;
let selectedDate = '';
let todayDate = '';
let tomorrowDate = '';

// Call & Audio state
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
    if (speaker === 'user') {
      label.textContent =
        selectedDemoMode === 'waiter'
          ? `Guest (${tableSelect.value})`
          : selectedDemoMode === 'hotel-receptionist'
            ? 'Guest (You)'
            : 'Caller (You)';
    } else {
      label.textContent =
        selectedDemoMode === 'waiter'
          ? 'Kavin (AI Waiter)'
          : selectedDemoMode === 'hotel-receptionist'
            ? 'Priya (Hotel Reception)'
            : 'Meera (AI Receptionist)';
    }

    const body = document.createElement('span');
    body.className = 'msg-body';
    body.textContent = text;

    bubble.appendChild(label);
    bubble.appendChild(body);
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
      appendToolPill('Demo session time limit reached. Book a demo for full deployment.');
      endCall('Demo call limit reached');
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
      setOrbState('speaking', 'Meera is speaking...');
    } else if (msg.playing === false && isAssistantSpeaking) {
      isAssistantSpeaking = false;
      updateOrbLevel(0);
      if (inCall) {
        setOrbState(
          'listening',
          isMuted ? 'Microphone muted. Unmute to speak.' : 'Connected — Meera is listening...'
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

  if (captureNode) {
    captureNode.disconnect();
    captureNode = null;
  }
  if (playbackNode) {
    playbackNode.disconnect();
    playbackNode = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    ws.close();
  }
  ws = null;

  callBtn.classList.remove('in-call');
  callBtnLabel.textContent = 'Start Live Demo Call';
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

function endCall(statusMessage = 'Call ended. Click Start Live Demo Call to dial again.') {
  cleanupCallResources();
  setOrbState('idle', statusMessage);
}

async function handleLiveToolCalls(functionCalls) {
  const functionResponses = [];
  let mutatedDesk = false;
  const endpoint =
    selectedDemoMode === 'waiter'
      ? '/api/hotel/tool'
      : selectedDemoMode === 'hotel-receptionist'
        ? '/api/hotel-reception/tool'
        : '/api/clinic/tool';

  for (const fc of functionCalls) {
    const { id, name, args } = fc;
    let result;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, args: args || {} }),
      });
      const data = await res.json();
      result = data.success ? data.result : { success: false, error: data.error };
      if (
        [
          'book_appointment',
          'cancel_appointment',
          'reschedule_appointment',
          'place_order',
          'modify_or_cancel_order',
          'book_hotel_room',
          'modify_or_cancel_reservation',
          'request_guest_service',
        ].includes(name) &&
        result?.success
      ) {
        mutatedDesk = true;
      }
    } catch (err) {
      result = { success: false, error: err?.message || 'Tool execution failed' };
    }

    appendToolPill(formatToolSummary(name, args, result), result?.success === false);
    functionResponses.push({
      id,
      name,
      response: { output: result },
    });
  }

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
  }

  if (mutatedDesk) {
    refreshDesk();
  }
}

async function startCall() {
  if (inCall) {
    endCall();
    return;
  }

  if (!serverHealth?.hasApiKey) {
    appendToolPill('Live demo voice service is not configured on the server yet.', true);
    setOrbState('idle', 'Set GEMINI_API_KEY in server environment variables to enable live calls.');
    return;
  }

  try {
    setOrbState('connecting', 'Securing ephemeral session & requesting microphone access...');
    callBtn.disabled = true;

    const [tokenRes] = await Promise.all([
      fetch('/api/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: selectedDemoMode,
          tableNumber: tableSelect.value,
          language: selectedLanguage,
          voice: voiceSelect.value,
          model: modelSelect.value,
          noisyMode,
        }),
      }),
      initAudioPipeline(),
    ]);

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.success) {
      throw new Error(tokenData.error || 'Could not initialize live demo session.');
    }

    maxDemoSeconds = Number(tokenData.maxSessionSeconds || 300);

    const liveUrl = `${tokenData.wsEndpoint}?access_token=${encodeURIComponent(tokenData.token)}`;
    ws = new WebSocket(liveUrl);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          setup: {
            model: `models/${tokenData.model}`,
          },
        })
      );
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
        callBtnLabel.textContent = 'End Demo Call';
        muteBtn.disabled = false;
        pttHoldBtn.disabled = false;
        gateIndicator.classList.remove('hidden');
        syncCaptureGateConfig();
        textAssistInput.disabled = false;
        textAssistBtn.disabled = false;
        startTimer();
        setOrbState('listening', 'Connected — Meera is greeting you...');

        // Trigger initial greeting in the chosen language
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

    ws.onclose = (event) => {
      const reason = event?.reason ? `Call ended: ${event.reason}` : 'Call disconnected.';
      if (inCall) {
        endCall(reason);
      } else {
        callBtn.disabled = false;
        cleanupCallResources();
        setOrbState('idle', reason);
      }
    };
  } catch (err) {
    callBtn.disabled = false;
    cleanupCallResources();
    const message =
      err?.name === 'NotAllowedError'
        ? 'Microphone permission denied. Please allow mic access in your browser.'
        : err?.message || 'Unable to start live demo call.';
    appendToolPill(message, true);
    setOrbState('idle', message);
  }
}

function formatToolSummary(name, args = {}, result = {}) {
  if (name === 'check_availability') {
    return `Checked slots for ${args.doctorQuery || 'all doctors'} (${result.date || args.date || 'today'})`;
  }
  if (name === 'book_appointment') {
    if (result.success) {
      return `Booked ${result.appointment.id} — ${result.appointment.patientName} with ${result.appointment.doctorName} (${result.appointment.date} ${result.appointment.time12})`;
    }
    return `Booking failed: ${result.error}`;
  }
  if (name === 'cancel_appointment') {
    return result.success
      ? `Cancelled ${result.appointment.id}`
      : `Cancel failed: ${result.error}`;
  }
  if (name === 'reschedule_appointment') {
    return result.success
      ? `Rescheduled ${result.appointment.id} to ${result.appointment.date} ${result.appointment.time12}`
      : `Reschedule failed: ${result.error}`;
  }
  if (name === 'find_appointments') {
    return `Looked up appointments (${result.count ?? 0} found)`;
  }
  if (name === 'list_doctors') {
    return 'Checked clinic doctor directory';
  }
  if (name === 'recommend_dishes') {
    const names = (result.recommendations || []).map((r) => r.name).join(', ');
    return names ? `Recommended: ${names}` : 'Checked dish recommendations';
  }
  if (name === 'get_menu') {
    return `Browsed hotel menu (${result.count ?? 0} dishes)`;
  }
  if (name === 'place_order') {
    return result.success
      ? `Placed ${result.order.id} for ${result.order.tableNumber} (~${result.order.estimatedMinutes} min)`
      : `Order failed: ${result.error}`;
  }
  if (name === 'modify_or_cancel_order') {
    return result.success ? result.message : `Update failed: ${result.error}`;
  }
  if (name === 'get_table_order') {
    return `Checked orders for ${args.tableNumber || args.orderId || 'table'}`;
  }
  if (name === 'list_room_types') {
    return 'Checked hotel room categories';
  }
  if (name === 'check_room_availability') {
    return `Checked rooms for ${result.checkInDate || args.checkInDate || 'today'} to ${result.checkOutDate || args.checkOutDate || 'tomorrow'}`;
  }
  if (name === 'book_hotel_room') {
    return result.success
      ? `Confirmed ${result.reservation.id} — ${result.reservation.roomTypeName} (Room ${result.reservation.roomNumber})`
      : `Booking failed: ${result.error}`;
  }
  if (name === 'modify_or_cancel_reservation') {
    return result.success ? result.message : `Update failed: ${result.error}`;
  }
  if (name === 'find_reservations') {
    return `Looked up reservations (${result.count ?? 0} found)`;
  }
  if (name === 'request_guest_service') {
    return result.success ? result.message : `Request failed: ${result.error}`;
  }
  return `Action: ${name}`;
}

// Language selector
document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.lang-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedLanguage = btn.dataset.lang;
  });
});

// Crowd / TV Shield toggle
noiseShieldBtn.addEventListener('click', () => {
  noisyMode = !noisyMode;
  noiseShieldBtn.classList.toggle('active', noisyMode);
  noiseShieldBtn.textContent = noisyMode ? 'Crowd / TV Shield: ON' : 'Crowd / TV Shield: OFF';
  syncCaptureGateConfig();
});

// Push-to-Talk toggle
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

// Mute toggle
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
    isMuted ? 'Microphone muted. Unmute to speak.' : 'Connected — Meera is listening...'
  );
});

callBtn.addEventListener('click', startCall);

clearLogBtn.addEventListener('click', () => {
  transcriptLog.innerHTML =
    '<div class="empty-state">Transcript cleared. Speak or send a message to continue.</div>';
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

// Book a Demo form handler
bookDemoForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  bookDemoStatus.classList.add('hidden');
  bookDemoBtn.disabled = true;
  bookDemoBtn.textContent = 'Submitting...';

  const formData = new FormData(bookDemoForm);
  const payload = {
    contactName: formData.get('contactName'),
    businessName: formData.get('businessName'),
    contactInfo: formData.get('contactInfo'),
    businessType: formData.get('businessType'),
    languages: formData.getAll('languages'),
    notes: formData.get('notes'),
    website: formData.get('website'),
  };

  try {
    const res = await fetch('/api/demo-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Could not submit your request.');
    }
    bookDemoStatus.textContent = data.message;
    bookDemoStatus.className = 'form-status ok';
    bookDemoForm.reset();
  } catch (err) {
    bookDemoStatus.textContent = err?.message || 'Submission failed. Please try again.';
    bookDemoStatus.className = 'form-status err';
  } finally {
    bookDemoBtn.disabled = false;
    bookDemoBtn.textContent = 'Book a Demo';
  }
});

// Reception desk data loading
async function loadHealthAndConfig() {
  const res = await fetch('/api/health');
  serverHealth = await res.json();

  todayDate = serverHealth.today;
  tomorrowDate = serverHealth.tomorrow;
  selectedDate = todayDate;
  datePicker.value = selectedDate;
  maxDemoSeconds = Number(serverHealth.maxDemoCallSeconds || 300);

  modelSelect.innerHTML = '';
  for (const m of serverHealth.allowedModels) {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    if (m === serverHealth.defaultModel) opt.selected = true;
    modelSelect.appendChild(opt);
  }

  const initialVoice = DEFAULT_PERSONA_VOICES[selectedDemoMode] || serverHealth.defaultVoice;
  populateVoiceSelect(voiceSelect, serverHealth.allowedVoices, initialVoice);

  if (serverHealth.hasApiKey) {
    apiStatusBadge.textContent = 'Online';
    apiStatusBadge.className = 'status-pill hidden';
    apiKeyBanner.classList.add('hidden');
  } else {
    apiStatusBadge.textContent = 'Voice Offline';
    apiStatusBadge.className = 'status-pill status-warn';
    apiKeyBanner.classList.remove('hidden');
  }

  if (serverHealth.requiresMeetPasscode) {
    meetPasscodeInput.classList.remove('hidden');
  }
  if (serverHealth.hasMeetBot) {
    meetStatusPill.textContent = 'Ready';
    meetStatusPill.className = 'status-pill status-ok';
  } else {
    meetStatusPill.textContent = 'Not connected';
    meetStatusPill.className = 'status-pill';
  }
}

function formatMeetStatusLabel(code) {
  switch (code) {
    case 'joining_call':
      return 'Joining Google Meet...';
    case 'in_waiting_room':
      return 'Waiting in lobby — click Admit in Google Meet.';
    case 'in_call_not_recording':
    case 'in_call_recording':
      return 'Meera is live inside Google Meet.';
    case 'call_ended':
    case 'done':
      return 'Left the Google Meet call.';
    case 'fatal':
      return 'Could not join the Google Meet call.';
    default:
      return `Status: ${code}`;
  }
}

function stopMeetPolling() {
  if (meetPollTimer) {
    clearInterval(meetPollTimer);
    meetPollTimer = null;
  }
}

function startMeetPolling(botId) {
  stopMeetPolling();
  meetPollTimer = setInterval(async () => {
    try {
      const res = await fetch(`/api/meet/status/${encodeURIComponent(botId)}`);
      const data = await res.json();
      if (!res.ok || !data.success) return;

      meetFeedback.textContent = data.statusMessage || formatMeetStatusLabel(data.status);
      meetFeedback.className =
        data.status === 'fatal' ? 'form-status err' : 'form-status ok';

      if (data.status === 'in_call_recording') {
        refreshDesk();
      }

      if (['call_ended', 'done', 'fatal'].includes(data.status)) {
        stopMeetPolling();
        activeMeetBotId = null;
        meetLeaveBtn.classList.add('hidden');
        meetJoinBtn.disabled = false;
        meetStatusPill.textContent = 'Ready';
        meetStatusPill.className = 'status-pill status-ok';
      } else {
        meetStatusPill.textContent = data.status.replace(/_/g, ' ');
      }
    } catch {
      // Ignore transient poll errors
    }
  }, 4000);
}

meetJoinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  meetFeedback.classList.add('hidden');
  meetJoinBtn.disabled = true;
  meetJoinBtn.textContent = 'Connecting...';

  try {
    const res = await fetch('/api/meet/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meetingUrl: meetUrlInput.value.trim(),
        botName: meetBotNameInput.value.trim() || 'Meera - KuralDesk AI',
        passcode: meetPasscodeInput.value,
        language: selectedLanguage,
        voice: voiceSelect.value,
        model: modelSelect.value,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Could not join Google Meet.');
    }

    activeMeetBotId = data.botId;
    meetLeaveBtn.classList.remove('hidden');
    meetStatusPill.textContent = 'Joining Meet';
    meetStatusPill.className = 'status-pill status-ok';
    meetFeedback.textContent = `${data.botName} is joining ${data.meetingUrl}. Remember to admit them if your Meet has a waiting room.`;
    meetFeedback.className = 'form-status ok';
    startMeetPolling(activeMeetBotId);
  } catch (err) {
    meetJoinBtn.disabled = false;
    meetFeedback.textContent = err?.message || 'Failed to join Google Meet.';
    meetFeedback.className = 'form-status err';
  } finally {
    meetJoinBtn.textContent = 'Send to Meet';
  }
});

meetLeaveBtn.addEventListener('click', async () => {
  if (!activeMeetBotId) return;
  meetLeaveBtn.disabled = true;
  try {
    await fetch(`/api/meet/leave/${encodeURIComponent(activeMeetBotId)}`, {
      method: 'POST',
    });
    stopMeetPolling();
    activeMeetBotId = null;
    meetLeaveBtn.classList.add('hidden');
    meetJoinBtn.disabled = false;
    meetStatusPill.textContent = 'Ready';
    meetFeedback.textContent = 'Removed from Google Meet.';
    meetFeedback.className = 'form-status ok';
  } finally {
    meetLeaveBtn.disabled = false;
  }
});

async function refreshDesk() {
  if (selectedDemoMode === 'waiter') {
    const [ordersRes, menuRes] = await Promise.all([
      fetch('/api/hotel/orders'),
      fetch(`/api/hotel/menu?diet=${encodeURIComponent(selectedDiet)}`),
    ]);
    const { orders } = await ordersRes.json();
    const { items } = await menuRes.json();
    renderHotelOrders(orders);
    renderHotelMenu(items);
    return;
  }

  if (selectedDemoMode === 'hotel-receptionist') {
    const checkIn = selectedDate || todayDate;
    const [resData, availData] = await Promise.all([
      fetch('/api/hotel-reception/reservations').then((r) => r.json()),
      fetch(`/api/hotel-reception/availability?checkIn=${encodeURIComponent(checkIn)}`).then(
        (r) => r.json()
      ),
    ]);
    renderHotelReservations(resData.reservations || []);
    renderHotelRooms(availData.rooms || []);
    return;
  }

  const dateParam = selectedDate || todayDate;
  const [aptsRes, availRes, docsRes] = await Promise.all([
    fetch(`/api/appointments?date=${encodeURIComponent(dateParam)}`),
    fetch(`/api/availability?date=${encodeURIComponent(dateParam)}`),
    fetch('/api/doctors'),
  ]);

  const { appointments } = await aptsRes.json();
  const availability = await availRes.json();
  const { doctors } = await docsRes.json();

  renderAppointments(appointments);
  renderDoctors(doctors, availability.doctors);
}

function renderAppointments(appointments) {
  const countEl = document.getElementById('appointmentsCount');
  if (countEl) countEl.textContent = String(appointments.length);
  appointmentsList.innerHTML = '';

  if (appointments.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = `No appointments scheduled for ${selectedDate}.`;
    appointmentsList.appendChild(empty);
    return;
  }

  for (const apt of appointments) {
    const card = document.createElement('div');
    card.className = `apt-card${apt.status === 'cancelled' ? ' cancelled' : ''}`;

    const main = document.createElement('div');

    const top = document.createElement('div');
    top.className = 'apt-top';

    const idBadge = document.createElement('span');
    idBadge.className = 'apt-id';
    idBadge.textContent = apt.id;

    const nameEl = document.createElement('strong');
    nameEl.textContent = apt.patientName;

    const statusBadge = document.createElement('span');
    statusBadge.className = `apt-status ${apt.status}`;
    statusBadge.textContent = apt.status;

    top.append(idBadge, nameEl, statusBadge);

    const meta = document.createElement('div');
    meta.className = 'apt-meta';
    meta.textContent = `${apt.doctorName} · ${apt.time12 || apt.time} · Ph: ${apt.phone}${apt.reason ? ` · ${apt.reason}` : ''}`;

    main.append(top, meta);
    card.appendChild(main);

    if (apt.status === 'confirmed') {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn-cancel-sm';
      cancelBtn.type = 'button';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', async () => {
        await fetch(`/api/appointments/${encodeURIComponent(apt.id)}`, {
          method: 'DELETE',
        });
        await refreshDesk();
      });
      card.appendChild(cancelBtn);
    }

    appointmentsList.appendChild(card);
  }
}

function renderDoctors(doctors, availList) {
  doctorsGrid.innerHTML = '';
  const availById = new Map(availList.map((a) => [a.doctorId, a]));

  for (const doc of doctors) {
    const avail = availById.get(doc.id);
    const card = document.createElement('div');
    card.className = 'doc-card';

    const name = document.createElement('div');
    name.className = 'doc-name';
    name.textContent = doc.name;

    const local = document.createElement('div');
    local.className = 'doc-local';
    local.textContent = `${doc.specialty} · ${doc.nameTa}`;

    const tags = document.createElement('div');
    tags.className = 'doc-tags';
    const langTag = document.createElement('span');
    langTag.className = 'doc-tag';
    langTag.textContent = doc.languages.join(' / ');
    tags.append(langTag);

    const slots = document.createElement('div');
    slots.className = 'slot-list';
    const openSlots = avail?.availableSlots || [];
    if (openSlots.length === 0) {
      const none = document.createElement('span');
      none.className = 'muted small';
      none.textContent = 'Fully booked for this date';
      slots.appendChild(none);
    } else {
      for (const s of openSlots.slice(0, 6)) {
        const pill = document.createElement('span');
        pill.className = 'slot-pill';
        pill.textContent = s.time12;
        slots.appendChild(pill);
      }
      if (openSlots.length > 6) {
        const more = document.createElement('span');
        more.className = 'muted small';
        more.textContent = `+${openSlots.length - 6} more`;
        slots.appendChild(more);
      }
    }

    card.append(name, local, tags, slots);
    doctorsGrid.appendChild(card);
  }
}

function renderHotelOrders(orders) {
  const countEl = document.getElementById('appointmentsCount');
  if (countEl) countEl.textContent = String(orders.length);
  appointmentsList.innerHTML = '';

  if (orders.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No active table orders yet.';
    appointmentsList.appendChild(empty);
    return;
  }

  for (const ord of orders) {
    const card = document.createElement('div');
    card.className = `apt-card${ord.status === 'cancelled' ? ' cancelled' : ''}`;

    const main = document.createElement('div');
    const top = document.createElement('div');
    top.className = 'apt-top';

    const idBadge = document.createElement('span');
    idBadge.className = 'apt-id';
    idBadge.textContent = ord.id;

    const tableEl = document.createElement('strong');
    tableEl.textContent = `${ord.tableNumber}${ord.guestName ? ` (${ord.guestName})` : ''}`;

    const statusBadge = document.createElement('span');
    statusBadge.className = `apt-status ${ord.status === 'cancelled' ? 'cancelled' : 'confirmed'}`;
    statusBadge.textContent = ord.status;

    top.append(idBadge, tableEl, statusBadge);

    const meta = document.createElement('div');
    meta.className = 'apt-meta';
    const itemStr = (ord.items || [])
      .map((i) => `${i.quantity}x ${i.dishName}${i.spiceNote ? ` (${i.spiceNote})` : ''}`)
      .join(', ');
    meta.textContent = `${itemStr} · ~${ord.estimatedMinutes} min`;

    main.append(top, meta);
    card.appendChild(main);

    if (ord.status === 'preparing') {
      const serveBtn = document.createElement('button');
      serveBtn.className = 'btn-cancel-sm';
      serveBtn.type = 'button';
      serveBtn.textContent = 'Mark Served';
      serveBtn.addEventListener('click', async () => {
        await fetch(`/api/hotel/orders/${encodeURIComponent(ord.id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'served' }),
        });
        await refreshDesk();
      });
      card.appendChild(serveBtn);
    }

    appointmentsList.appendChild(card);
  }
}

function renderHotelMenu(items) {
  doctorsGrid.innerHTML = '';

  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'doc-card';

    const name = document.createElement('div');
    name.className = 'doc-name';
    name.textContent = item.name;

    const local = document.createElement('div');
    local.className = 'doc-local';
    local.textContent = `${item.nameTa} · ${item.category}`;

    const tags = document.createElement('div');
    tags.className = 'doc-tags';

    const dietTag = document.createElement('span');
    dietTag.className = `diet-badge ${item.diet}`;
    dietTag.textContent = item.diet === 'veg' ? 'Veg' : 'Non-Veg';

    const spiceTag = document.createElement('span');
    spiceTag.className = 'doc-tag';
    spiceTag.textContent = item.spiceLevel;

    tags.append(dietTag, spiceTag);
    if (item.isChefSpecial) {
      const sp = document.createElement('span');
      sp.className = 'doc-tag chef-tag';
      sp.textContent = 'Chef Special';
      tags.appendChild(sp);
    }

    const desc = document.createElement('div');
    desc.className = 'apt-meta';
    desc.textContent = item.description;

    card.append(name, local, tags, desc);
    doctorsGrid.appendChild(card);
  }
}

function renderHotelReservations(reservations) {
  const countEl = document.getElementById('appointmentsCount');
  if (countEl) countEl.textContent = String(reservations.length);
  appointmentsList.innerHTML = '';

  if (reservations.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No hotel reservations recorded yet.';
    appointmentsList.appendChild(empty);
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
        await refreshDesk();
      });
      card.appendChild(cancelBtn);
    }

    appointmentsList.appendChild(card);
  }
}

function renderHotelRooms(rooms) {
  doctorsGrid.innerHTML = '';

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
    openBadge.textContent = r.availableCount > 0 ? `${r.availableCount} Open` : 'Sold Out';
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
    doctorsGrid.appendChild(card);
  }
}

function setDemoMode(mode) {
  if (inCall) {
    endCall('Switched demo persona.');
  }
  selectedDemoMode =
    mode === 'waiter'
      ? 'waiter'
      : mode === 'hotel-receptionist'
        ? 'hotel-receptionist'
        : 'clinic';

  modeClinicBtn.classList.toggle('active', selectedDemoMode === 'clinic');
  modeClinicBtn.setAttribute('aria-selected', String(selectedDemoMode === 'clinic'));
  modeHotelRecBtn.classList.toggle('active', selectedDemoMode === 'hotel-receptionist');
  modeHotelRecBtn.setAttribute(
    'aria-selected',
    String(selectedDemoMode === 'hotel-receptionist')
  );
  modeWaiterBtn.classList.toggle('active', selectedDemoMode === 'waiter');
  modeWaiterBtn.setAttribute('aria-selected', String(selectedDemoMode === 'waiter'));

  const isWaiter = selectedDemoMode === 'waiter';
  const isHotelRec = selectedDemoMode === 'hotel-receptionist';

  tablePill.classList.toggle('hidden', !isWaiter);
  clinicDateControls.classList.toggle('hidden', isWaiter);
  waiterDietControls.classList.toggle('hidden', !isWaiter);

  if (!userPickedVoice && serverHealth?.allowedVoices?.length) {
    const preferred = DEFAULT_PERSONA_VOICES[selectedDemoMode];
    if (preferred && serverHealth.allowedVoices.includes(preferred)) {
      voiceSelect.value = preferred;
    }
  }

  callPanelTitle.textContent = isWaiter
    ? 'Table Ordering — Kavin'
    : isHotelRec
      ? 'Hotel Front Desk — Priya'
      : 'Clinic Receptionist — Meera';
  orbAvatar.textContent = isWaiter ? 'கவின்' : isHotelRec ? 'பிரியா' : 'மீரா';
  orbSub.textContent = isWaiter ? 'Kavin' : isHotelRec ? 'Priya' : 'Meera';
  setOrbState(
    'idle',
    isWaiter
      ? 'Press Start Voice Call to ask for pairings or place a table order'
      : isHotelRec
        ? 'Press Start Voice Call to check rooms or log a guest request'
        : 'Press Start Voice Call to speak with Meera'
  );

  quickPrompts.innerHTML = isWaiter
    ? `<span class="muted small">Try saying:</span>
       <span class="sample-chip">"வணக்கம், காரம் கம்மியா veg dinner என்ன நல்லா இருக்கும்?"</span>
       <span class="sample-chip">"What pairs well with Madurai Bun Parotta?"</span>
       <span class="sample-chip">"ടേബിൾ 4-ലേക്ക് 2 പാലാപ്പം ഓർഡർ ചെയ്യൂ"</span>`
    : isHotelRec
      ? `<span class="muted small">Try saying:</span>
         <span class="sample-chip">"வணக்கம், நாளைக்கு 2 பேருக்கு AC room இருக்கா?"</span>
         <span class="sample-chip">"Book a Family Suite for 4 guests starting tomorrow"</span>
         <span class="sample-chip">"റൂം 101-ലേക്ക് airport pickup വേണം"</span>`
      : `<span class="muted small">Try saying:</span>
         <span class="sample-chip">"வணக்கம், எனக்கு நாளைக்கு dental appointment வேணும்"</span>
         <span class="sample-chip">"Book Dr. Kavitha today at 4 PM"</span>
         <span class="sample-chip">"നാളെ ഡോ. മീനാക്ഷിയുടെ appointment കിട്ടുമോ?"</span>`;

  deskPanelTitle.textContent = isWaiter
    ? 'Live Kitchen & Table Orders'
    : isHotelRec
      ? 'Live Hotel Front Desk'
      : 'Live Clinic Reception Desk';
  deskPanelSub.textContent = isWaiter
    ? 'Watch orders update automatically as Kavin takes them'
    : isHotelRec
      ? 'Watch room reservations & availability update live'
      : 'Watch appointments update automatically as you speak';

  deskTopTitle.innerHTML = isWaiter
    ? 'Active Table Orders (<span id="appointmentsCount">0</span>)'
    : isHotelRec
      ? 'Room Reservations (<span id="appointmentsCount">0</span>)'
      : 'Booked Appointments (<span id="appointmentsCount">0</span>)';
  deskBottomTitle.textContent = isWaiter
    ? 'Chef Specials & Hotel Menu'
    : isHotelRec
      ? 'Room Categories & Open Rooms'
      : 'Doctors & Open Time Slots';

  refreshDesk();
}

voiceSelect.addEventListener('change', () => {
  userPickedVoice = true;
});

modeClinicBtn.addEventListener('click', () => setDemoMode('clinic'));
modeHotelRecBtn.addEventListener('click', () => setDemoMode('hotel-receptionist'));
modeWaiterBtn.addEventListener('click', () => setDemoMode('waiter'));

document.querySelectorAll('.diet-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.diet-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedDiet = btn.dataset.diet;
    refreshDesk();
  });
});

document.querySelectorAll('.date-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.date-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedDate = btn.dataset.dateMode === 'tomorrow' ? tomorrowDate : todayDate;
    datePicker.value = selectedDate;
    refreshDesk();
  });
});

datePicker.addEventListener('change', () => {
  if (!datePicker.value) return;
  document.querySelectorAll('.date-chip').forEach((b) => b.classList.remove('active'));
  selectedDate = datePicker.value;
  refreshDesk();
});

setInterval(() => {
  if (!inCall && selectedDate) {
    refreshDesk();
  }
}, 8000);

await loadHealthAndConfig();
await refreshDesk();
