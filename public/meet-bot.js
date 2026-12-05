const orb = document.getElementById('orb');
const botNameLabel = document.getElementById('botNameLabel');
const statusEl = document.getElementById('statusEl');
const subtitleEl = document.getElementById('subtitleEl');

let audioCtx = null;
let captureNode = null;
let playbackNode = null;
let ws = null;
let isAssistantSpeaking = false;
let orbTarget = 0;
let orbCurrent = 0;
let activeSubtitle = '';

function animateOrb() {
  orbCurrent += (orbTarget - orbCurrent) * 0.3;
  orb.style.setProperty('--level', orbCurrent.toFixed(3));
  requestAnimationFrame(animateOrb);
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

async function handleToolCalls(functionCalls) {
  const functionResponses = [];
  for (const fc of functionCalls) {
    const { id, name, args } = fc;
    let result;
    try {
      const res = await fetch('/api/clinic/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, args: args || {} }),
      });
      const data = await res.json();
      result = data.success ? data.result : { success: false, error: data.error };
    } catch (err) {
      result = { success: false, error: err?.message || 'Tool failed' };
    }
    functionResponses.push({ id, name, response: { output: result } });
  }

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
  }
}

async function startMeetBot() {
  const params = new URLSearchParams(location.search);
  const launch = params.get('launch');
  if (!launch) {
    statusEl.textContent = 'Missing launch token. Launch this page via the Google Meet Bot form.';
    return;
  }

  requestAnimationFrame(animateOrb);

  try {
    const sessionRes = await fetch('/api/meet/bot-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ launch }),
    });
    const sessionData = await sessionRes.json();
    if (!sessionRes.ok || !sessionData.success) {
      throw new Error(sessionData.error || 'Unauthorized Google Meet bot session.');
    }

    if (sessionData.botName) {
      botNameLabel.textContent = sessionData.botName;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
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

    const source = audioCtx.createMediaStreamSource(stream);
    captureNode = new AudioWorkletNode(audioCtx, 'pcm-capture-processor');
    captureNode.port.postMessage({ muted: false, noisyMode: false });

    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;

    captureNode.port.onmessage = (event) => {
      const { pcm, level } = event.data || {};
      if (typeof level === 'number' && !isAssistantSpeaking) {
        orbTarget = Math.min(1, level * 5.5);
      }
      if (pcm && ws && ws.readyState === WebSocket.OPEN) {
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

    source.connect(captureNode);
    captureNode.connect(silentGain);
    silentGain.connect(audioCtx.destination);

    playbackNode = new AudioWorkletNode(audioCtx, 'pcm-playback-processor');
    playbackNode.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (typeof msg.level === 'number') {
        orbTarget = Math.min(1, msg.level * 5.5);
      }
      if (msg.playing === true) {
        isAssistantSpeaking = true;
        statusEl.textContent = 'Meera AI is speaking in Google Meet...';
      } else if (msg.playing === false) {
        isAssistantSpeaking = false;
        orbTarget = 0;
        statusEl.textContent = 'Listening to Google Meet...';
      }
    };
    playbackNode.connect(audioCtx.destination);

    const liveUrl = `${sessionData.wsEndpoint}?access_token=${encodeURIComponent(
      sessionData.token
    )}`;
    ws = new WebSocket(liveUrl);

    ws.onopen = () => {
      ws.send(JSON.stringify({ setup: { model: `models/${sessionData.model}` } }));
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
        statusEl.textContent = 'Connected to Google Meet — Greeting participants...';
        ws.send(
          JSON.stringify({
            clientContent: {
              turns: [{ role: 'user', parts: [{ text: sessionData.greetingPrompt }] }],
              turnComplete: true,
            },
          })
        );
        return;
      }

      const sc = msg.serverContent;
      if (sc) {
        if (sc.interrupted) {
          isAssistantSpeaking = false;
          orbTarget = 0;
          playbackNode?.port.postMessage({ type: 'clear' });
          statusEl.textContent = 'Listening to Google Meet...';
        }

        if (sc.outputTranscription?.text) {
          activeSubtitle += sc.outputTranscription.text;
          subtitleEl.textContent = activeSubtitle;
        }

        if (sc.inputTranscription?.text) {
          subtitleEl.textContent = `Meet: ${sc.inputTranscription.text}`;
          activeSubtitle = '';
        }

        if (sc.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data) {
              const pcmBuffer = base64ToArrayBuffer(part.inlineData.data);
              playbackNode?.port.postMessage({ type: 'pcm', buffer: pcmBuffer }, [pcmBuffer]);
            }
          }
        }

        if (sc.turnComplete) {
          activeSubtitle = '';
        }
      }

      if (msg.toolCall?.functionCalls?.length) {
        await handleToolCalls(msg.toolCall.functionCalls);
      }
    };

    ws.onerror = () => {
      statusEl.textContent = 'Gemini Live connection error.';
    };

    ws.onclose = () => {
      statusEl.textContent = 'Google Meet AI session ended.';
    };
  } catch (err) {
    statusEl.textContent = err?.message || 'Unable to start Google Meet bot audio.';
  }
}

startMeetBot();
