import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

/** Lo que se hace sobre la imagen: sombra de contacto, resplandor nocturno y foco. */
export function creaEfectos(m) {
  const { renderer, esc, cam, ligero } = m
  /* Muestras por píxel del desenfoque y de la sombra de contacto: menos en el teléfono. */
  const MUE = ligero ? 12 : 22,
    RIN = ligero ? 12 : 28
  const foco = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      px: { value: new THREE.Vector2() },
      f: { value: 1 },
      calor: { value: 1 },
    },
    vertexShader:
      'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; uniform float f, calor; varying vec2 vUv;
void main(){ float d=smoothstep(.3,.68,abs(vUv.y-.46))*f; vec3 c=vec3(0.); float t=0.; if(d>.02){ for(int i=0;i<${MUE};i++){ float a=float(i)*2.39996, r=sqrt(float(i)/${MUE}.)*3.2*d; c+=min(texture2D(tDiffuse,vUv+vec2(cos(a),sin(a))*r*px).rgb,vec3(4.)); t+=1.; } c/=t; } else c=texture2D(tDiffuse,vUv).rgb;
 float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.04); float lu=smoothstep(.02,.7,l); c*=mix(vec3(1.),mix(vec3(.88,.97,1.12),vec3(1.05,1.005,.94),lu),calor); vec2 q=vUv-.5; c*=1.-dot(q,q)*.42; gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  })
  /* sombra de contacto: oscurece rincones, bases de fachada y calles estrechas a partir de la profundidad */
  const rinc = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tD: { value: null },
      pi: { value: new THREE.Matrix4() },
      pr: { value: new THREE.Matrix4() },
      R: { value: 7 },
    },
    vertexShader:
      'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse, tD; uniform mat4 pi, pr; uniform float R; varying vec2 vUv;
vec3 P(vec2 u){ vec4 q=pi*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.); return q.xyz/q.w; }
void main(){ vec4 c=texture2D(tDiffuse,vUv); float z=texture2D(tD,vUv).x; if(z>.99999){ gl_FragColor=c; return; } vec3 p=P(vUv); vec3 n=normalize(cross(dFdx(p),dFdy(p))); float r=R*pr[1][1]*.5/-p.z; vec2 a=vec2(pr[0][0]/pr[1][1],1.)*min(r,.09); float g=6.283*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))), o=0.;
 for(int i=0;i<${RIN};i++){ float t=float(i)*2.39996+g, s=sqrt((float(i)+.5)/${RIN}.); vec3 d=P(vUv+vec2(cos(t),sin(t))*s*a)-p; float l=length(d); o+=max(0.,dot(n,d)/(l+.01)-.12)*(1.-smoothstep(R*.6,R*2.,l)); }
 gl_FragColor=vec4(c.rgb*mix(1.,max(.42,1.-o/${RIN}.*(R<4.?1.5:2.1)),smoothstep(3200.,1200.,-p.z)),1.); }`,
  })
  {
    const r0 = rinc.render
    rinc.render = function (r, w, l, ...x) {
      this.uniforms.tD.value = l.depthTexture
      this.uniforms.R.value = Math.max(1.6, Math.min(7, m.camara.dist() / 60))
      this.uniforms.pi.value.copy(cam.projectionMatrixInverse)
      this.uniforms.pr.value.copy(cam.projectionMatrix)
      r0.call(this, r, w, l, ...x)
    }
  }
  const comp = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, {
        type: THREE.HalfFloatType,
        samples: ligero ? 0 : 4,
        depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType),
      }),
    ),
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.5, 1)
  comp.addPass(new RenderPass(esc, cam))
  comp.addPass(rinc)
  comp.addPass(bloom)
  comp.addPass(foco)

  function destruye() {
    for (const p of comp.passes) p.dispose?.()
    comp.renderTarget1.depthTexture?.dispose()
    comp.renderTarget2.depthTexture?.dispose()
    comp.dispose()
  }
  return { comp, bloom, rinc, foco, destruye }
}
