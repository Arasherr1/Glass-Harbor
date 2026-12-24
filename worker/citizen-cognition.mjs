export const COGNITION_MODEL = '@cf/google/gemma-4-26b-a4b-it';
export const COGNITION_TOOL_NAME = 'update_citizen_cognition';
export const COGNITION_DAILY_LIMIT = 24;
export const COGNITION_MIN_INTERVAL_MS = 8_000;
export const COGNITION_JOB_LEASE_MS = 60_000;
export const COGNITION_MAX_ATTEMPTS = 2;

export const COGNITION_FOCI = Object.freeze([
  'sleep', 'rest', 'eat', 'work', 'shop', 'socialize',
  'seek', 'wander', 'errand', 'watch'
]);
export const COGNITION_EMOTIONS = Object.freeze([
  'calm', 'curious', 'wary', 'hopeful', 'uneasy', 'grateful'
]);

const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

export const COGNITION_TOOL = Object.freeze({
  name: COGNITION_TOOL_NAME,
  description: 'Return a bounded private appraisal for one citizen. This does not perform an action or change the world.',
  parameters: {
    type: 'object',
    properties: {
      focus: { type: 'string', enum: [...COGNITION_FOCI] },
      bias: { type: 'number', minimum: -0.18, maximum: 0.18 },
      confidence: { type: 'number', minimum: 0, maximum: 1 },
      emotion: { type: 'string', enum: [...COGNITION_EMOTIONS] },
      reflection: { type: 'string', maxLength: 180 }
    },
    required: ['focus', 'bias', 'confidence', 'emotion', 'reflection'],
    additionalProperties: false
  }
});

export function validateCognition(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = Object.keys(value).sort().join(',');
  if (keys !== 'bias,confidence,emotion,focus,reflection') return null;
  if (!COGNITION_FOCI.includes(value.focus) ||
      !Number.isFinite(value.bias) || value.bias < -0.18 || value.bias > 0.18 ||
      !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1 ||
      !COGNITION_EMOTIONS.includes(value.emotion) ||
      typeof value.reflection !== 'string' || value.reflection.length > 180) return null;
  const reflection = value.reflection.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!reflection) return null;
  return {
    focus: value.focus,
    bias: value.bias,
    confidence: value.confidence,
    emotion: value.emotion,
    reflection
  };
}

function parseArguments(value) {
  if (typeof value === 'string') {
    if (value.length > 1200) return null;
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
}

export function parseCognitionToolResponse(response) {
  const calls = Array.isArray(response?.tool_calls)
    ? response.tool_calls
    : Array.isArray(response?.choices?.[0]?.message?.tool_calls)
      ? response.choices[0].message.tool_calls
      : [];
  if (calls.length !== 1) return null;
  const call = calls[0];
  if (call?.name !== COGNITION_TOOL_NAME &&
      call?.function?.name !== COGNITION_TOOL_NAME) return null;
  const args = parseArguments(call.arguments ?? call.function?.arguments);
  return validateCognition(args);
}

export function buildCognitionMessages(context) {
  const payload = JSON.stringify(context);
  return [
    {
      role: 'system',
      content:
        'You are the private reflective cognition layer for one fictional Glass Harbor citizen. ' +
        'You receive only facts witnessed by this citizen and its own bounded needs, traits and memories. ' +
        'Do not invent unseen facts or know anything outside this context. Do not control the world, move anyone, ' +
        'write memories, change relationships, grant items, start quests or issue commands. ' +
        'Choose one plausible attention focus from the provided tool enum and a very small bias. ' +
        'The existing server utility simulation remains authoritative for every action. Call the tool exactly once.'
    },
    {
      role: 'user',
      content: 'Privately appraise this witnessed moment for this citizen. Context JSON: ' + payload
    }
  ];
}

export function cognitionJobId(eventSequence, citizenNumber) {
  if (!Number.isSafeInteger(eventSequence) || eventSequence < 1 ||
      !Number.isInteger(citizenNumber) || citizenNumber < 0 || citizenNumber >= 40) {
    throw new TypeError('Invalid cognition job identity');
  }
  return 'reason_' + String(eventSequence).padStart(8, '0') + '_' +
    String(citizenNumber + 1).padStart(3, '0');
}
