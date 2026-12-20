import * as T from 'three'

// Instanced groups have a single bounding volume. Cull individual entries
// before filling their matrices, including anything the wet pavement sees.
// Reflecting bounds across the horizontal deck is equivalent to reflecting
// camera pitch, roll and eye height for this symmetric projection.
export class Visibility{
  private frustum=new T.Frustum()
  private matrix=new T.Matrix4()
  private sphere=new T.Sphere()
  private box=new T.Box3()
  private twiceGround=0
  update(camera:T.PerspectiveCamera,ground:number){
    this.twiceGround=2*ground
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  item(x:number,y:number,z:number,radius:number){
    const s=this.sphere
    s.center.set(x,y,-z);s.radius=radius
    if(this.frustum.intersectsSphere(s))return true
    s.center.y=this.twiceGround-y
    return this.frustum.intersectsSphere(s)
  }
  section(bounds:T.Box3){
    if(this.frustum.intersectsBox(bounds))return true
    this.box.copy(bounds)
    this.box.min.y=this.twiceGround-bounds.max.y
    this.box.max.y=this.twiceGround-bounds.min.y
    return this.frustum.intersectsBox(this.box)
  }
}
