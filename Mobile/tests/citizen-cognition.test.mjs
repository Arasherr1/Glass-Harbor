import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COGNITION_MODEL, COGNITION_TOOL_NAME, COGNITION_TOOL,
  COGNITION_DAILY_LIMIT, COGNITION_MIN_INTERVAL_MS,
  buildCognitionMessages, cognitionJobId, parseCognitionToolResponse,
  validateCognition
} from '../../worker/citizen-cognition.mjs';

const valid = {
  focus: 'socialize',
  bias: 0.14,
  confidence: 0.8,
  emotion: 'curious',
  reflection: 'I should listen before deciding what to believe.'
};

test('cognition accepts only the bounded appraisal schema', () => {
  assert.deepEqual(validateCognition(valid), valid);
  assert.equal(validateCognition({...valid, focus:'flee'}), null);
  assert.equal(validateCognition({...valid, bias:0.9}), null);
  assert.equal(validateCognition({...valid, confidence:2}), null);
  assert.equal(validateCognition({...valid, emotion:'violent'}), null);
  assert.equal(validateCognition({...valid, reflection:'x'.repeat(181)}), null);
  assert.equal(validateCognition({...valid, issueQuest:true}), null);
  assert.equal(validateCognition(null), null);
});

test('native Workers AI tool-call response is parsed and validated', () => {
  const response = {
    tool_calls: [{
      name: COGNITION_TOOL_NAME,
      arguments: JSON.stringify(valid)
    }]
  };
  assert.deepEqual(parseCognitionToolResponse(response), valid);
  assert.deepEqual(parseCognitionToolResponse({
    choices:[{message:{tool_calls:[{
      function:{name:COGNITION_TOOL_NAME,arguments:valid}
    }]}}]
  }), valid);
  assert.equal(parseCognitionToolResponse({response:JSON.stringify(valid)}), null);
  assert.equal(parseCognitionToolResponse({
    tool_calls:[{name:'other_tool',arguments:valid}]
  }), null);
  assert.equal(parseCognitionToolResponse({
    tool_calls:[
      {name:COGNITION_TOOL_NAME,arguments:valid},
      {name:COGNITION_TOOL_NAME,arguments:valid}
    ]
  }), null);
  assert.equal(parseCognitionToolResponse({
    tool_calls:[{name:COGNITION_TOOL_NAME,arguments:'{"focus":"flee"}'}]
  }), null);
});

test('cognition prompt contains only bounded supplied context and prohibits world commands', () => {
  const messages = buildCognitionMessages({
    citizen:{name:'Mara'}, current:{goal:'work',activity:'work'},
    witnessedEvent:{kind:'chat',simulationHour:12}
  });
  assert.equal(messages.length,2);
  assert.match(messages[0].content,/Do not control the world/);
  assert.match(messages[0].content,/Call the tool exactly once/);
  assert.match(messages[1].content,/"name":"Mara"/);
  assert.ok(messages[1].content.length<1200);
  assert.equal(COGNITION_TOOL.name,COGNITION_TOOL_NAME);
  assert.ok(COGNITION_TOOL.parameters.required.includes('focus'));
});

test('reasoning budgets and durable IDs are stable and bounded', () => {
  assert.equal(COGNITION_MODEL,'@cf/google/gemma-4-26b-a4b-it');
  assert.equal(COGNITION_DAILY_LIMIT,24);
  assert.equal(COGNITION_MIN_INTERVAL_MS,8_000);
  assert.equal(cognitionJobId(17,0),'reason_00000017_001');
  assert.equal(cognitionJobId(17,39),'reason_00000017_040');
  assert.throws(()=>cognitionJobId(0,0),TypeError);
  assert.throws(()=>cognitionJobId(17,40),TypeError);
});
