// This is a UX gate, not a security control. iPadOS can use a Mac user agent.
// A touchscreen alone is not enough, as it would also match Windows laptops.
export function mobileBrowser(ua:string,touchPoints:number,platform:string,hint=false){
  if(/Windows NT|CrOS/.test(ua))return false
  if(/iPhone|iPad|iPod|Android/i.test(ua))return true
  if((platform==='MacIntel'||/Macintosh/.test(ua))&&touchPoints>1)return true
  return touchPoints>0&&(hint||/Mobile|Silk|Tablet/i.test(ua))
}
export const gameAddress='https://glass-harbor.arasher1200.workers.dev/'
