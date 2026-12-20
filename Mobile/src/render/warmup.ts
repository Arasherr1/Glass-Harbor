const paint=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))

// Wait for the submitted opening scene without making the main thread spin.
// A pair of animation callbacks alone can run ahead of shader compilation.
// A lost context is handled by the recovery UI, including while loading.
export async function warmup(gl:WebGL2RenderingContext,frame=paint){
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!fence){
    await frame()
    await frame()
    return
  }
  try{
    gl.flush()
    const until=performance.now()+2500
    for(let i=0;i<120;i++){
      await frame()
      if(gl.isContextLost())return
      // Zero timeout only polls. Some drivers never signal their first fence,
      // so keep a time and a frame bound and present the scene again.
      if(gl.clientWaitSync(fence,0,0)!==gl.TIMEOUT_EXPIRED||performance.now()>=until)break
    }
    await frame()
  }finally{
    gl.deleteSync(fence)
  }
}
