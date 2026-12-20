declare module '*Phone/controls.mjs' {
  type Zone={top:number;left:number;width:number;height:number;error:'expand'|'rotate'|null}
  type Pulse={action:string;phase:'start'|'end'|'move'|'tap';x:number;y:number}
  type Prefs=Record<string,unknown>
  export function boundsFor(view:HTMLElement,spec:unknown):Zone
  export function appearance(view:HTMLElement,prefs:Prefs,zone:Zone):void
  export class TouchDeck {
    constructor(view:HTMLElement,spec:unknown,emit:(p:Pulse)=>void,prefs:Prefs)
    prefs:Prefs
    deck:string
    tap(key:string):void
    reset():void
    refit():void
    render(keep?:boolean):void
    release():void
  }
}
declare module '*Phone/motion.mjs' {
  export class MotionLook {
    constructor(emit:(x:number,y:number)=>void,active:()=>boolean)
    enable():Promise<boolean|null>
    disable():void
  }
}
declare module '*Phone/saves.mjs' {
  export function requestPersistence():Promise<boolean>
  export class SaveBank {
    constructor(validate:(data:Uint8Array)=>boolean,format:string)
    read(name:string,previous?:boolean):Promise<Uint8Array|null>
    readRaw(name:string,previous?:boolean):Promise<Uint8Array|null>
    write(name:string,bytes:Uint8Array,keepPrevious?:boolean,intact?:(data:Uint8Array)=>boolean,unchanged?:(current:Uint8Array|undefined)=>boolean):Promise<void>
  }
}
