const paths={
  pause:'<path d="M8 5v14m8-14v14" stroke-width="3.5"/>',
  play:'<path fill="currentColor" stroke="none" d="m6 3 15 9-15 9z"/>',
  play2:'<path d="m4 5 7 7-7 7m9-14 7 7-7 7" stroke-width="2.5"/>',
  back:'<path d="m11 5-7 7 7 7M4 12h16"/>',
  close:'<path d="m5 5 14 14M5 19 19 5"/>',
  yes:'<path d="m3 12 6 6L21 5"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 2-.6 2.2-2 .9-2.1-1-2.2 3.8 1.7 1.5V12l-1.9 1.7 2.3 4 2.2-.6 2 1.2L10 21h4l.6-2.7 2-1.2 2.2.6 2.3-4-1.9-1.7V9.4l1.7-1.5-2.2-3.8-2.1 1-2-.9L14 2z"/>',
  controls:'<path d="M8 6h8c3 0 4 2 5 6l1 5c0 2-2 3-4 1l-3-3H9l-3 3c-2 2-4 1-4-1l1-5c1-4 2-6 5-6Z"/><path d="M5.8 11H10M8 8.9v4.2m7-1h.1m2.1-2.1h.1" stroke-width="2"/>',
  shield:'<path d="m12 2 8 3v6c0 4-3 8-8 11-5-3-8-7-8-11V5z"/>',
  scan:'<path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="5"/><path d="M6 12h12"/>',
  fire:'<circle cx="12" cy="12" r="7.4"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  use:'<path d="M10 13V4a2 2 0 0 1 4 0v6l4 .6c2 .4 3 1.5 2.7 3L19 21H9l-5.3-6a1.8 1.8 0 0 1 2.2-2.6l3.5 2.2M7 3a5 5 0 0 0 0 5m10-5a5 5 0 0 1 0 5"/>',
  hack:'<path d="M13 2 4 14h7l-1 8 10-13h-8z" fill="currentColor"/>',
  ammo:'<path d="M3 6.5 5.5 2 8 6.5V17H3zm7 0L12.5 2 15 6.5V17h-5zM3 21h5m2 0h5m2-14 2-4 2 4v10h-4zm0 14h4"/>',
  reload:'<path d="M4 10A8 8 0 1 1 6 17M4 4v6h6"/>',
  wave:'<path d="M2 8l5-3 5 3 5-3 5 3M2 14l5-3 5 3 5-3 5 3M2 20l5-3 5 3 5-3 5 3"/>',
  life:'<path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  sync:'<path d="M2 12h4l2-6 4 13 4-16 2 9h4"/>',
  bolt:'<path d="M2 12l5-8h10l5 8-5 8H7z"/><path d="M7 12h10m-5-5v10"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  diamond:'<path d="m12 2 10 10-10 10L2 12z"/><path d="m12 9 3 3-3 3-3-3z" fill="currentColor"/>',
  turn:'<path fill="currentColor" d="m12 3 8 17-8-4-8 4z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  rewind:'<path d="m11 5-9 7 9 7zm10 0-9 7 9 7z"/>',
  move:'<path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4"/>',
  aim:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  skip:'<path d="m9 5 7 7-7 7"/>',
  logs:'<path d="M6 3h12v18H6zM9 7h6M9 11h6M9 15h4"/>',
  full:'<path d="M3 9V3h6M3 15v6h6m6 0h6v-6m0-6V3h-6"/>',
  shrink:'<path d="M3 9h6V3M3 15h6v6m6 0v-6h6m0-6h-6V3"/>'
}
export type Icon=keyof typeof paths
export function icon(name:Icon){
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}
export const crest=`<svg class="crest" aria-hidden="true" viewBox="8 9 112 105" fill="none" stroke-linejoin="round">
<path d="M22 61a42 42 0 1 1 84 0" stroke="currentColor" stroke-width="9"/>
<path d="M64 33v30M52 45h24M18 79l23-12 23 12 23-12 23 12M18 100l23-12 23 12 23-12 23 12" stroke="currentColor" stroke-width="9"/></svg>`
