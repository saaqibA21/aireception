const SOURCE_SAMPLE_RATE = 24000;
const RING_CAPACITY = 24000 * 30; // 30 seconds ring buffer at 24kHz
const PREBUFFER_SAMPLES = 1440; // 60ms jitter cushion at 24kHz to avoid micro-dropouts

class PcmPlaybackProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._ring = new Float32Array(RING_CAPACITY);
    this._writeIdx = 0;
    this._readPos = 0; // fractional index into 24kHz ring
    this._available = 0;
    this._primed = false;
    this._step = SOURCE_SAMPLE_RATE / sampleRate;
    this._quanta = 0;
    this._fadeGain = 0;
    this._fadeStep = 1 / Math.max(1, Math.round(0.004 * sampleRate)); // 4ms anti-click ramp

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'clear') {
        this._readPos = 0;
        this._writeIdx = 0;
        this._available = 0;
        this._primed = false;
        this._fadeGain = 0;
        return;
      }

      if (msg.type === 'pcm' && msg.buffer) {
        const int16 = new Int16Array(msg.buffer);
        const len = int16.length;
        for (let i = 0; i < len; i += 1) {
          this._ring[this._writeIdx] = int16[i] / 32768;
          this._writeIdx = (this._writeIdx + 1) % RING_CAPACITY;
        }
        this._available = Math.min(RING_CAPACITY, this._available + len);
        if (!this._primed && this._available >= PREBUFFER_SAMPLES) {
          this._primed = true;
          this._fadeGain = 0;
          this.port.postMessage({ playing: true });
        }
      }
    };
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outChannel = output[0];

    if (!this._primed || this._available < 4) {
      outChannel.fill(0);
      if (this._primed && this._available < 4) {
        this._primed = false;
        this._fadeGain = 0;
        this.port.postMessage({ playing: false });
      }
      return true;
    }

    let sumSq = 0;
    const outLen = outChannel.length;

    for (let i = 0; i < outLen; i += 1) {
      if (this._available < 4) {
        outChannel[i] = 0;
        continue;
      }

      // 4-point Catmull-Rom cubic interpolation for cleaner 24kHz -> 48kHz upsampling
      const base = Math.floor(this._readPos);
      const t = this._readPos - base;
      const idxM1 = (base - 1 + RING_CAPACITY) % RING_CAPACITY;
      const idx0 = base % RING_CAPACITY;
      const idx1 = (base + 1) % RING_CAPACITY;
      const idx2 = (base + 2) % RING_CAPACITY;

      const y0 = this._ring[idxM1];
      const y1 = this._ring[idx0];
      const y2 = this._ring[idx1];
      const y3 = this._ring[idx2];

      const a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
      const a1 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
      const a2 = -0.5 * y0 + 0.5 * y2;
      const a3 = y1;
      let sample = ((a0 * t + a1) * t + a2) * t + a3;

      if (this._fadeGain < 1) {
        this._fadeGain = Math.min(1, this._fadeGain + this._fadeStep);
        sample *= this._fadeGain;
      }

      sample = Math.max(-0.98, Math.min(0.98, sample));
      outChannel[i] = sample;
      sumSq += sample * sample;

      const prevFloor = Math.floor(this._readPos);
      this._readPos += this._step;
      const nextFloor = Math.floor(this._readPos);
      const consumed = nextFloor - prevFloor;
      if (consumed > 0) {
        this._available = Math.max(0, this._available - consumed);
      }
      if (this._readPos >= RING_CAPACITY) {
        this._readPos -= RING_CAPACITY;
      }
    }

    this._quanta = (this._quanta + 1) % 16;
    if (this._quanta === 0) {
      const rms = Math.sqrt(sumSq / outLen);
      this.port.postMessage({ level: rms });
    }

    if (this._available < 4) {
      this._primed = false;
      this._fadeGain = 0;
      this.port.postMessage({ playing: false });
    }

    return true;
  }
}

registerProcessor('pcm-playback-processor', PcmPlaybackProcessor);
