export const VOICE_LABELS = {
  Sulafat: 'Sulafat (Warm & Natural)',
  Aoede: 'Aoede (Breezy & Expressive)',
  Despina: 'Despina (Smooth & Calm)',
  Callirrhoe: 'Callirrhoe (Easy-going)',
  Achernar: 'Achernar (Soft & Gentle)',
  Vindemiatrix: 'Vindemiatrix (Gentle & Poised)',
  Achird: 'Achird (Friendly, Male)',
  Umbriel: 'Umbriel (Relaxed, Male)',
  Puck: 'Puck (Upbeat, Male)',
  Kore: 'Kore (Crisp & Formal)',
  Zephyr: 'Zephyr (Bright)',
  Charon: 'Charon (Deep & Steady)',
  Fenrir: 'Fenrir (Energetic)',
  Leda: 'Leda (Youthful)',
  Orus: 'Orus (Firm)',
};

export const DEFAULT_PERSONA_VOICES = {
  clinic: 'Sulafat',
  'hotel-receptionist': 'Despina',
  waiter: 'Achird',
};

/**
 * Populate a voice `<select>` with descriptive labels while preserving raw Gemini voice IDs.
 */
export function populateVoiceSelect(selectEl, allowedVoices = [], preferredVoice = 'Sulafat') {
  if (!selectEl) return;
  selectEl.innerHTML = '';
  const fallback = allowedVoices.includes(preferredVoice) ? preferredVoice : allowedVoices[0] || '';
  for (const voiceId of allowedVoices) {
    const opt = document.createElement('option');
    opt.value = voiceId;
    opt.textContent = VOICE_LABELS[voiceId] || voiceId;
    if (voiceId === fallback) opt.selected = true;
    selectEl.appendChild(opt);
  }
}
