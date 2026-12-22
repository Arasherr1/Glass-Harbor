import type {Options} from '../sim/data.ts'

export const bindings:Record<string,string>={
  forward:'KeyW',backward:'KeyS',left:'KeyA',right:'KeyD',jump:'Space',
  sprint:'ShiftLeft',crouch:'KeyC',interact:'KeyE',fire:'KeyF',aim:'KeyZ',reload:'KeyR',
  sparrow:'Digit1',rattle:'Digit2',bellows:'Digit3',arc_blade:'Digit4',ammo:'KeyX',
  halo_scan:'KeyQ',overload:'KeyG',blind:'KeyB',echo_ping:'KeyT',zoom:'KeyY',thermal:'KeyU',
  murmur:'Digit5',lullaby:'Digit6',wake:'Digit7',face:'KeyV',heal:'KeyH',map:'KeyM',journal:'KeyJ'
}
export const term=(key:string)=>(key.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift'))
const labels:Record<string,string>={arc_blade:'Arc-blade',halo_scan:'Halo scan',overload:'Surge',echo_ping:'Ping',thermal:'Heat',murmur:'Route',lullaby:'Calm',face:'Waypoint'}
export function keyboard(o:Options,armed=''){
  return `<div class="controls-grid">${Object.entries({...bindings,...o.keys}).filter(([k])=>k in bindings)
    .map(([k,v])=>`<button class="second" data-act="bind-${k}"><span>${labels[k]||k}</span><kbd>${armed===k?'Press a key':term(v)}</kbd></button>`).join('')}</div>`
}
export function guide(){
  return `<article class="copy">
    <h3>01 &nbsp; Walk the quay</h3>
    <p>You’re Rook. Meridian owns your left eye. Your broker has a way out. Find her under the pink sign at Kettle &amp; Static.</p>
    <p>Drag the stick to move. Swipe the open middle of the screen to look. Tap the <b>gold objective</b> to face your next turn and light the route. You can always turn away to explore. Close in and tap <b>Use</b> to talk, loot or take a lift.</p>
    <h3>02 &nbsp; Stay alive</h3>
    <p>Drag on <b>Fire</b> to track a moving target. <b>Aim</b> brings the sights up. Tap <b>Gear</b> for weapons or ammo. Shock rounds work best on wet targets and drones. AP breaks armor. Tap <b>Blade</b> to draw your Arc-blade and Fire to strike.</p>
    <p><b>Crouch</b> during a sprint to slide into cover. Jump onto low crates. Get close behind an unaware guard and tap Use for a takedown. Break sight for six seconds to start healing. Tap the health bar for trauma gel.</p>
    <h3>03 &nbsp; Tap into Halo</h3>
    <p>Tap <b>Halo</b> to scan. Face a target, then choose <b>Surge</b> to deal damage or <b>Blind</b> to slip past. Hold the sightline during the upload. <b>Ping</b> marks patrols behind cover. Each hack costs Bandwidth, the blue meter under health. It recharges over time.</p>
    <p>Look for square Halo brackets. Center a device and tap <b>Surge</b> to drop a suspended load, cut the power, lure guards with a speaker or destroy a camera. <b>Blind</b> pauses a device for 20 seconds.</p>
    <p>After the clinic, tap <b>Lull</b>. Route reveals the path, Calm puts nearby enemies to sleep at two Sync, and Wake disables drones at three. Charges recover outside combat. Collect violet Echoes and earn trust to increase Sync.</p>
    <h3>04 &nbsp; Change the tide</h3>
    <p>The water turns every six minutes. The sluice by the market and the garden safehouse let you wait for a change. Low tide opens the service walk. High tide carries electricity. Watch for blue arcs.</p>
    <h3>05 &nbsp; Keep your progress</h3>
    <p>Open the pause menu to pin a job, change difficulty, save or export a backup. Saves live in this browser on this device. Clearing site data deletes them. Keep a manual save before the last choice to try a different route.</p>
    <h3>06 &nbsp; Reach the dock</h3>
    <p>Prime guards Teo’s case. Sneak close, crouch with a stolen pass, blind Prime with Halo or bring it down. Use the override on the left to turn Prime into an ally. The breaker in Ward Nine shuts it off remotely.</p>
    <p>The two pursuers on Garden Span listen for the dock radio. Hide until they lose interest and crouch to call. At Sync 2 you can tap <b>Lull → Calm</b> to quiet both. Or take them out, finish Static Choir or use the garden repeater.</p>
    <h3>07 &nbsp; Add to Home Screen</h3>
    <p>In Safari, use Share and choose Add to Home Screen. In Android Chrome, open the browser menu and choose Install app or Add to Home screen. Play in landscape. Export your save first if switching apps or browsers.</p>
    <h3>Optional Bluetooth controller</h3>
    <p>Left and right sticks move and look. Right trigger fires. Left trigger aims. A jumps, B crouches, X interacts, Y cycles weapons, right bumper reloads, left bumper scans. Click the left stick to sprint and right stick to face the route. D-pad left, up and right activate Blind, Ping and Surge while scanning, or Route, Calm and Wake with Lull. Down uses gel. Start pauses. In menus use the D-pad, A to select and B to go back.</p>
  </article>`
}
export function settings(o:Options){
  const toggle=(k:keyof Options,title:string)=>`<button class="option" data-act="option-${k}" role="switch" aria-checked="${o[k]}"><span>${title}</span><strong>${o[k]?'On':'Off'}</strong></button>`
  const list=(k:keyof Options|'mode',title:string,items:Record<string,string>)=>{
    const value=k==='mode'?o.story?'story':o.hard?'hard':'standard':String(o[k])
    return `<label class="option"><span>${title}</span><select data-setting="${k}">${Object.entries(items).map(([v,name])=>`<option value="${v}" ${value===v?'selected':''}>${name}</option>`).join('')}</select></label>`
  }
  const slide=(k:keyof Options,title:string,min=0,max=1,step=.05)=>{
    const value=Number(o[k])
    return `<label class="option"><span>${title}</span><div class="slider"><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-setting="${k}"><output>${Number(value.toFixed(2))}</output></div></label>`
  }
  return `<div class="settings">
    ${list('mode','Difficulty',{story:'Story',standard:'Standard',hard:'Hard'})}
    <details class="settings-category" data-category="controls" open><summary><h3>Controls</h3></summary>
    ${slide('sensitivity','Look speed',.4,2)}
    ${toggle('invert','Invert look')}
    ${toggle('gyro','Motion aiming')}
    ${slide('deadZone','Stick dead zone',0,.45)}
    ${toggle('assist','Aim assist')}
    ${slide('assistStrength','Assist strength')}
    ${toggle('aimToggle','Toggle aim')}
    ${toggle('sprintToggle','Toggle sprint')}
    ${toggle('crouchToggle','Toggle crouch')}
    ${slide('rumble','Vibration')}

    <button class="option" data-act="keys">External keyboard <b>›</b></button>
    </details>
    <details class="settings-category" data-category="hud" open><summary><h3>HUD Customization</h3></summary>
    ${toggle('leftHand','Left-handed')}
    ${list('size','Button size',{compact:'Compact',regular:'Regular',large:'Large'})}
    ${toggle('labels','Button labels')}
    ${slide('opacity','Button opacity',.5)}

    <p class="hint">Gear: tap to quick-switch, hold for the Weapon Wheel. Halo: tap to scan, hold for the Halo menu. Tap the ammo counter to reload. Push the stick fully forward and hold briefly to sprint.</p>
    ${toggle('autoReload','Auto reload')}
    ${toggle('autoSprint','Auto sprint')}
    ${slide('sprintAt','Auto sprint threshold',.6,1,.02)}
    ${toggle('shortcutSprint','Sprint shortcut')}
    ${toggle('shortcutReload','Reload shortcut')}
    ${toggle('shortcutBlade','Blade shortcut')}
    ${toggle('shortcutLull','Lull shortcut')}
    ${toggle('shortcutHeal','Gel shortcut')}
    <button class="option" data-act="layout-editor"><span>Edit HUD layout</span><b>›</b></button>


    </details>
    <details class="settings-category" data-category="accessibility" open><summary><h3>Accessibility</h3></summary>
    ${toggle('still','Reduce motion')}
    ${toggle('holdUse','Hold to interact')}

    ${toggle('contrast','High contrast')}
    ${list('vision','Color palette',{standard:'Standard',protanopia:'Protanopia',deuteranopia:'Deuteranopia',tritanopia:'Tritanopia'})}
    ${list('subs','Subtitles',{'0':'Small · 16','1':'Normal · 19','2':'Large · 22','3':'Largest · 26'})}
    ${slide('subtitleOpacity','Subtitle backing',.15)}

    </details>
    <details class="settings-category" data-category="graphics" open><summary><h3>Graphics</h3></summary>
    ${list('graphics','Graphics',{auto:'Automatic',low:'Phone Low',high:'Phone Medium'})}
    ${slide('fov','Field of view',70,110,1)}
    ${toggle('bob','Head bob')}
    ${toggle('shake','Camera recoil')}
    ${slide('detection','Enemy awareness',.25,1.6)}
    ${toggle('unlimited','Unlimited Bandwidth')}

    ${slide('uiScale','Interface scale',.8,1.5)}
    ${toggle('mini','Corner map')}

    </details>
    <details class="settings-category" data-category="audio" open><summary><h3>Audio</h3></summary>
    ${toggle('sound','Sound')}
    ${slide('volume','Master')}
    ${slide('music','Music')}
    ${slide('ambience','Harbor ambience')}
    ${slide('effects','Effects')}
    ${slide('voice','Radio tones')}
    ${toggle('mono','Mono audio')}

    </details>
    <details class="settings-category" data-category="performance" open><summary><h3>Performance</h3></summary>
    <button class="second" data-act="performance">Frame report</button>
    <button class="second" data-act="defaults">Reset settings</button><button class="second" data-act="credits">Credits &amp; licenses</button>

    </details>
  </div>`
}
