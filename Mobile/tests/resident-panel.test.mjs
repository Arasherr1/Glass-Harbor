import test from 'node:test';
import assert from 'node:assert/strict';
import {residentPanel} from '../src/ui/resident.ts';

test('resident panel exposes only the five validated conversation topics',()=>{
  const html=residentPanel({
    citizenId:'citizen_001',name:'Mara',reply:'Morning.',
    trust:.25,rapport:.4,pending:false,known:true
  });
  for(const topic of ['greet','ask_local','ask_work','thanks','challenge']){
    assert.match(html,new RegExp('data-act="resident-topic-'+topic+'"'));
  }
  assert.match(html,/Say hello/);
  assert.match(html,/Ask about the harbor/);
  assert.match(html,/Ask about work/);
  assert.match(html,/Thank them/);
  assert.match(html,/Challenge their view/);
  assert.match(html,/Trust \+25/);
  assert.match(html,/Rapport 40%/);
  assert.match(html,/Morning\./);
});

test('resident panel escapes server-authored names and replies',()=>{
  const html=residentPanel({
    citizenId:'citizen_002',name:'<img src=x onerror=alert(1)>',
    reply:'<script>alert(1)</script>',trust:0,rapport:0,pending:false,known:false
  });
  assert.doesNotMatch(html,/<img src=x/);
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/&lt;img/);
  assert.match(html,/&lt;script&gt;/);
});

test('pending resident requests disable all conversation choices',()=>{
  const html=residentPanel({
    citizenId:'citizen_003',name:'Jun',reply:'',trust:0,rapport:0,pending:true,known:false
  });
  assert.equal((html.match(/ disabled/g)||[]).length,5);
  assert.match(html,/Waiting for the resident/);
});

test('resident panel does not invent neutral trust before the server returns relationship state',()=>{
  const html=residentPanel({
    citizenId:'citizen_004',name:'Ari',reply:'',trust:0,rapport:0,pending:false,known:false
  });
  assert.match(html,/update after your first conversation/);
  assert.doesNotMatch(html,/<span>Trust 0<\/span>/);
  assert.doesNotMatch(html,/<span>Rapport 0%<\/span>/);
});
