import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
export function lighting(renderer, scene, camera) {
  const size = new T.Vector2()
  const buffer = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
  })
  const uniforms = {
    frame: { value: buffer.texture },
    depth: { value: buffer.depthTexture },
    inv: { value: camera.projectionMatrixInverse },
    world: { value: camera.matrixWorld },
    res: { value: size },
  }
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
 varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
 `,
      fragmentShader: `
 varying vec2 coord;
 uniform mat4 inv,world;
 uniform sampler2D frame,depth;
 uniform vec2 res;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 vec3 at(vec2 st){
 vec4 p=inv*vec4(st*2.-1.,texture2D(depth,st).r*2.-1.,1.);
 return p.xyz/p.w;
 }
 void main(){
 vec3 p=at(coord);
 vec3 c=texture2D(frame,coord).rgb;
 float seed=hash(gl_FragCoord.xy);
 vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
 float occlusion=0.;
 if(-p.z<16.){
 for(int i=0;i<16;i++){
 float a=float(i)*2.39996+seed*6.28;
 vec2 dir=vec2(cos(a),sin(a));
 vec3 delta=at(coord+dir*vec2(res.y/res.x,1.)*(.012+.009*float(i))/max(1.,-p.z))-p;
 float d=length(delta);
 occlusion+=max(0.,dot(normal,delta)/max(d,.0001)-.12)*(1.-smoothstep(.05,.35,d));
 }
 }
 c*=max(.37,1.-occlusion*.106);
 // Integrate light through gaps in the roof along the view ray.
 vec3 ray=mat3(world)*normalize(p);
 float dist=min(length(p),18.);
 float haze=0.;
 for(int i=0;i<30;i++){
 vec3 q=world[3].xyz+ray*(float(i)+seed)*dist/30.;
 vec2 slit=q.xz+vec2(.66,-.48)*(8.4-q.y);
 float band=1.-smoothstep(.09,.47,abs(slit.x-3.85));
 band+=.45*(1.-smoothstep(.015,.15,abs(slit.x-3.15)));
 band+=.7*(1.-smoothstep(.17,.65,abs(slit.x-1.6)));
 haze+=band*smoothstep(-8.,-5.,slit.y)*(1.-smoothstep(-2.,.9,slit.y))*smoothstep(-.2,2.,q.y);
 }
 c+=vec3(1.,.79,.49)*haze*dist*.00124;
 c=max(vec3(0.),c*vec3(.99,1.,1.01)-.004);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(seed-.5)*.021;
 }
 `,
    }),
  )
  return () => {
    renderer.getDrawingBufferSize(size)
    buffer.setSize(size.x, size.y)
    renderer.setRenderTarget(buffer)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }
}
