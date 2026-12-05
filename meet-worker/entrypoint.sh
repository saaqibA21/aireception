#!/usr/bin/env bash
set -euo pipefail

export XDG_RUNTIME_DIR=/tmp/runtime-root
mkdir -p "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"

# Start virtual X display for non-headless Chromium (reduces Meet bot detection)
rm -f /tmp/.X99-lock
Xvfb :99 -screen 0 1280x720x24 -nolisten tcp &
sleep 1

# Start PulseAudio daemon (allow running in container) and create isolated virtual audio devices:
#   meet_out (sink)          -> Chromium plays Google Meet audio here; parec reads meet_out.monitor
#   bot_in (sink) + bot_mic  -> Node writes Gemini voice to bot_in; Chromium mic reads bot_mic
pulseaudio --kill >/dev/null 2>&1 || true
pulseaudio --start --exit-idle-time=-1 --daemonize=yes --disallow-exit || true
sleep 1

if pactl info >/dev/null 2>&1; then
  pactl load-module module-null-sink sink_name=meet_out sink_properties=device.description=MeetOutput >/dev/null || true
  pactl load-module module-null-sink sink_name=bot_in sink_properties=device.description=BotMicSink >/dev/null || true
  pactl load-module module-remap-source master=bot_in.monitor source_name=bot_mic source_properties=device.description=BotVirtualMic >/dev/null || true
  pactl set-default-sink meet_out || true
  pactl set-default-source bot_mic || true
  export PULSE_SINK=meet_out
  export PULSE_SOURCE=bot_mic
else
  echo "[entrypoint] Warning: PulseAudio did not start; audio routing unavailable" >&2
fi

exec node /app/src/server.js
