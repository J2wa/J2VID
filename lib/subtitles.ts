import { DEFAULT_MODEL_ID, GEMINI_MODEL_IDS, resolveModelSelection } from '../src/data/models.js';
export const AUDIO_MODEL = DEFAULT_MODEL_ID;

export function selectAudioModel(requested?: string): string {
  const model = resolveModelSelection(requested);
  return GEMINI_MODEL_IDS.includes(model) ? model : AUDIO_MODEL;
}

export function parseAudioInput(audioData: unknown, mime = 'audio/mpeg') {
  if (typeof audioData !== 'string' || !audioData.trim()) {
    throw new Error('Choose a non-empty audio file before generating subtitles.');
  }
  let data = audioData.trim();
  if (data.startsWith('data:')) {
    const match = data.match(/^data:([^;,]+);base64,([\s\S]+)$/);
    if (!match) throw new Error('Invalid audio data URL.');
    mime = match[1];
    data = match[2];
  }
  if (mime === 'audio/mp3') mime = 'audio/mpeg';
  if (!mime.startsWith('audio/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new Error('Invalid audio format or base64 data.');
  }
  return { mimeType: mime, data };
}

const timestamp = /^(\d{2,}):([0-5]\d):([0-5]\d)\.(\d{3})$/;
function seconds(value: unknown) {
  const match = typeof value === 'string' ? value.match(timestamp) : null;
  if (!match) throw new Error('Subtitle timestamp must use HH:MM:SS.mmm.');
  return +match[1] * 3600 + +match[2] * 60 + +match[3] + +match[4] / 1000;
}

export function normalizeSubtitles(value: unknown) {
  if (!Array.isArray(value)) throw new Error('The audio provider returned no subtitle array. Please retry.');
  const types = ['Spoken words', 'Music', 'Sound effect', 'Ambient sound', 'Vocal sound', 'Other'];
  return value.map((sub, index) => {
    if (!sub || typeof sub.text !== 'string' || !sub.text.trim() ||
        !types.includes(sub.type) || seconds(sub.end_time) <= seconds(sub.start_time)) {
      throw new Error('The audio provider returned an invalid subtitle range. Please retry.');
    }
    return { subtitle_id: index + 1, start_time: sub.start_time, end_time: sub.end_time,
      type: sub.type, text: sub.text.trim().replace(/\[(?:non[- ]English speech|speaking (?:in )?(?:other|another|foreign) language|speaking non[- ]English)\]/gi, '[speaking in another language]') };
  });
}
