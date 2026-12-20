import test from 'node:test'
import assert from 'node:assert/strict'
import {mobileBrowser} from '../src/device.ts'

test('iPhone, Android, mobile hints and desktop-mode iPadOS receive the touch game',()=>{
  for(const [ua,n,platform,hint] of [
    ['Mozilla/5.0 (Linux; Android 16; SM-S721B) Chrome/139.0 Mobile Safari/537.36',5,'Linux armv8l'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari',5,'iPhone'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari',5,'MacIntel'],
    ['Mozilla/5.0',3,'Linux armv8l',true],
    ['Mozilla/5.0 (iPod touch) Mobile',1,'iPod']
  ])assert.equal(mobileBrowser(ua,n,platform,hint),true)
})
test('Ordinary desktops and touchscreen Windows or ChromeOS computers receive only the phone link',()=>{
  for(const [ua,n,platform] of [
    ['Mozilla/5.0 (X11; Linux x86_64)',0,'Linux x86_64'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',0,'MacIntel'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)',10,'Win32'],
    ['Mozilla/5.0 (X11; CrOS) Chrome/131.0',5,'Linux x86_64']
  ])assert.equal(mobileBrowser(ua,n,platform),false)
})
