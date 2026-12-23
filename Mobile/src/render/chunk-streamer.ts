import type {ChunkLoadTicket,WorldManager} from '../sim/world.ts'

type Loader=(id:string,signal:AbortSignal)=>Promise<void>
type Unloader=(id:string)=>void

export class ChunkStreamer{
  private world:WorldManager
  private loader:Loader
  private unloader:Unloader
  private onError:(error:unknown)=>void
  private ticket:ChunkLoadTicket|null=null
  private work:Promise<void>|null=null

  constructor(world:WorldManager,loader:Loader,unloader:Unloader,onError:(error:unknown)=>void){
    this.world=world
    this.loader=loader
    this.unloader=unloader
    this.onError=onError
  }

  sync(){
    for(const id of this.world.takeEvicted())this.unloader(id)
    this.pump()
  }

  async prepare(){
    this.sync()
    while(this.work)await this.work
    if(this.world.snapshot().queued.length){
      this.pump()
      while(this.work)await this.work
    }
    this.sync()
  }

  dispose(){
    this.world.dispose()
    for(const chunk of this.world.chunks)this.unloader(chunk.id)
    this.ticket=null
    this.work=null
  }

  private pump(){
    if(this.work)return
    const id=this.world.snapshot().queued[0]
    if(!id)return
    const ticket=this.world.beginLoad(id)
    if(!ticket)return
    this.ticket=ticket
    const work=this.loader(id,ticket.signal).then(()=>{
      if(!this.world.completeLoad(ticket))this.unloader(id)
    }).catch(error=>{
      if(ticket.signal.aborted)return
      if(this.world.failLoad(ticket)){
        this.onError(error)
      }
    }).finally(()=>{
      if(this.ticket===ticket)this.ticket=null
      if(this.work===work)this.work=null
      this.pump()
    })
    this.work=work
  }
}
