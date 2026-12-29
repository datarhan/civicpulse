import * as THREE from 'three'
import { dado } from './azar'
import { GRIS } from './materiales'
import { esParque } from './mundo'

const LU = [
  '#a39a5c',
  '#6f7d42',
  '#74874c',
  '#8b8a84',
  '#4a6136',
  '#808050',
  '#76904a',
  '#64883f',
  '#2f7f96',
  '#9c8a66',
  '#7fa060',
  '#6d9048',
  '#9c8758',
  '#64883f',
]

/**
 * El suelo: un lienzo general y otro fino para el casco. El agua sólo se dibuja
 * donde el mapa dice que la hay, y fuera del término no se inventa nada.
 */
export function creaTerreno(m) {
  const { NX, NZ, X0, Z0, H, edif, suelo, agua, termino, ligero, esc, U, conGris } = m
  const rnd = dado(9)
  const LOC = ligero
    ? { n: 3072, x: -1750, z: -4350, s: 2400 }
    : { n: 8192, x: -2100, z: -4500, s: 2900 }
  const TW = ligero ? 1600 : 3200,
    GLO = { n: TW, x: -5000, z: -6300, s: 10000, h: 12600 }

  const lienzos = []
  function lienzo(o) {
    const c = document.createElement('canvas')
    c.width = o.n
    c.height = (o.n * (o.h || o.s)) / o.s
    lienzos.push(c)
    o.g = c.getContext('2d')
    o.k = o.n / o.s
    o.t = new THREE.CanvasTexture(c)
    o.t.colorSpace = THREE.SRGBColorSpace
    o.t.anisotropy = 8
    return o
  }
  lienzo(LOC)
  lienzo(GLO)
  /* profundidad del agua: oscura en el centro, clara en la orilla */
  {
    const o = { n: 2048, x: -5000, z: -6300, s: 10000, h: 12600 }
    lienzo(o)
    const g = o.g
    g.fillStyle = '#000'
    g.fillRect(0, 0, 4096, 4096)
    for (const s of suelo)
      if (s.c === 8) {
        camino(o, s.p)
        g.fillStyle = '#fff'
        g.fill()
        g.save()
        g.clip()
        ;[
          [34, '#c8c8c8'],
          [25, '#969696'],
          [17, '#666'],
          [10, '#3c3c3c'],
        ].forEach(([w, c]) => {
          g.lineWidth = w * o.k
          g.strokeStyle = c
          g.stroke()
        })
        g.restore()
      }
    o.t.colorSpace = THREE.NoColorSpace
    o.t.needsUpdate = true
    U.tp.value = o.t
  }
  function camino(o, p, nuevo = true) {
    const g = o.g
    if (nuevo) g.beginPath()
    for (let i = 0; i < p.length; i += 2)
      g[i ? 'lineTo' : 'moveTo']((p[i] - o.x) * o.k, (p[i + 1] - o.z) * o.k)
    g.closePath()
  }
  const front = (o, inv) => {
    const g = o.g
    g.beginPath()
    if (inv) g.rect(0, 0, g.canvas.width, g.canvas.height)
    termino.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - o.x) * o.k, (z - o.z) * o.k))
    g.closePath()
  }
  function pintaLienzo(o) {
    const g = o.g,
      W = g.canvas.width,
      A = g.canvas.height,
      fino = o === LOC,
      k = o.k
    rnd.siembra(77)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    g.fillStyle = '#737c48'
    g.fillRect(0, 0, W, A)
    for (let i = 0; i < (fino ? 900 : 2600); i++) {
      const x = rnd() * W,
        y = rnd() * A,
        r = (30 + rnd() * 130) * k,
        q = g.createRadialGradient(x, y, 0, x, y, r),
        c = ['92,108,56', '150,136,88', '80,98,50', '128,122,72'][(rnd() * 4) | 0]
      q.addColorStop(0, `rgba(${c},.55)`)
      q.addColorStop(1, `rgba(${c},0)`)
      g.fillStyle = q
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (const s of suelo) {
      camino(o, s.p)
      if (s.c === 8) {
        g.strokeStyle = 'rgba(190,172,118,.55)'
        g.lineWidth = 22 * k
        g.stroke()
        g.strokeStyle = '#c9b988'
        g.lineWidth = 11 * k
        g.stroke()
        g.strokeStyle = '#7d6f4c'
        g.lineWidth = 4 * k
        g.stroke()
      }
      g.fillStyle = LU[s.c]
      g.fill()
      if (s.c < 2) {
        g.strokeStyle = 'rgba(48,66,26,.55)'
        g.lineWidth = 4 * k
        g.stroke()
      }
      if (s.c === 9) {
        g.save()
        g.clip()
        ;['#87795a', '#a3926c', '#7c6f54', '#988862', '#6f644c'].forEach((q, i) => {
          g.strokeStyle = q
          g.lineWidth = (150 - i * 30) * k
          g.stroke()
        })
        g.restore()
      }
      if (s.c === 0 || s.c === 1 || s.c === 11 || esParque(s.c)) {
        let a = 1e9,
          b = -1e9,
          c = 1e9,
          d = -1e9
        for (let i = 0; i < s.p.length; i += 2) {
          a = Math.min(a, s.p[i])
          b = Math.max(b, s.p[i])
          c = Math.min(c, s.p[i + 1])
          d = Math.max(d, s.p[i + 1])
        }
        g.save()
        g.clip()
        const cx = (a + b) / 2,
          cz = (c + d) / 2,
          R = Math.hypot(b - a, d - c) / 2
        g.translate((cx - o.x) * k, (cz - o.z) * k)
        g.rotate(rnd() * 3)
        g.fillStyle = [
          'rgba(190,170,80,.28)',
          'rgba(70,110,40,.3)',
          'rgba(150,120,70,.3)',
          'rgba(120,150,60,.2)',
        ][(rnd() * 4) | 0]
        if (s.c < 2) g.fillRect(-R * k, -R * k, 2 * R * k, 2 * R * k)
        if (!esParque(s.c) || fino) {
          const p = s.c === 11 ? 9 : esParque(s.c) ? 11 : 1.7
          g.fillStyle = s.c === 11 || esParque(s.c) ? 'rgba(255,255,255,.07)' : 'rgba(60,50,20,.2)'
          if (fino || s.c === 11)
            for (let u = -R; u < R; u += p * 2) g.fillRect(u * k, -R * k, p * k, 2 * R * k)
        }
        g.restore()
      }
    }
    if (fino) {
      /* patios y aceras: el suelo pavimentado que rodea a cada casa */
      g.lineJoin = 'round'
      for (const e of edif) {
        camino(o, e.p)
        const casa = e.det && e.u === 0
        g.strokeStyle = casa ? '#b9a988' : '#a89f8e'
        g.lineWidth = (casa ? 3.4 : e.u === 2 ? 14 : 9) * k
        g.stroke()
      }
      g.save()
      g.shadowColor = 'rgba(20,18,30,.85)'
      g.shadowBlur = 5 * k
      g.fillStyle = '#6a6258'
      for (const e of edif) {
        camino(o, e.p)
        g.fill()
      }
      g.restore()
    }
    if (!fino) {
      front(o, true)
      g.fillStyle = 'rgba(66,92,84,.34)'
      g.fill('evenodd')
      front(o)
      g.strokeStyle = '#ffffff'
      g.lineWidth = 9 * k
      g.setLineDash([40 * k, 26 * k])
      g.stroke()
      g.setLineDash([])
    }
    o.t.needsUpdate = true
  }
  pintaLienzo(GLO)
  pintaLienzo(LOC)
  const p = new Float32Array(NX * NZ * 3),
    uv = new Float32Array(NX * NZ * 2),
    ix = []
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const k = j * NX + i,
        x = X0 + i * 40,
        z = Z0 + j * 40
      p.set([x, H[k], z], k * 3)
      uv.set([(x + 5000) / 10000, 1 - (z + 6300) / 12600], k * 2)
      if (i < NX - 1 && j < NZ - 1) ix.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  {
    const N = g.attributes.normal
    for (let i = 0; i < N.count; i++) {
      const x = N.getX(i),
        y = N.getY(i) * 0.5,
        z = N.getZ(i),
        l = Math.hypot(x, y, z)
      N.setXYZ(i, x / l, y / l, z / l)
    }
  }
  U.tl.value = LOC.t
  const mat = new THREE.MeshLambertMaterial({ map: GLO.t })
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vP; uniform float tiempo, gris, noche; uniform vec3 agua, solDir, cieloC; uniform sampler2D tl, tp, tn;
float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(tn,(i+f+.5)/256.).r;}
float a2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{ vec2 q=(vP.xz-vec2(${LOC.x.toFixed(1)},${LOC.z.toFixed(1)}))/${LOC.s.toFixed(1)}; vec2 b=smoothstep(0.,.02,q)*(1.-smoothstep(.98,1.,q)); vec4 fino=texture2D(tl,vec2(q.x,1.-q.y)); diffuseColor.rgb=mix(diffuseColor.rgb,fino.rgb,b.x*b.y);
 float pr=texture2D(tp,vMapUv).x, w=smoothstep(.03,.13,pr), dis=distance(cameraPosition,vP); float verde=smoothstep(0.,.04,diffuseColor.g-diffuseColor.r*.94);
 float g=n2(vP.xz*.035)*.4+n2(vP.xz*.16)*.35+n2(vP.xz*.8)*.25, seco=smoothstep(.38,.72,n2(vP.xz*.0055)*.6+n2(vP.xz*.028)*.4), cer=1.-smoothstep(150.,900.,dis), fina=cer>0.?n2(vP.xz*2.7)*.6+n2(vP.xz*7.1)*.4:.5;
 vec3 tie=diffuseColor.rgb; if(w<1.){ tie=mix(tie,tie*vec3(1.6,1.14,.7),seco*verde*mix(.95,.32,smoothstep(1500.,6000.,dis))); tie*=mix(.92,.68,verde)+mix(.16,.62,verde)*g; tie*=1.+(fina-.5)*.55*cer*(.35+.65*verde); tie=mix(tie,vec3(.33,.25,.14),smoothstep(.74,.9,n2(vP.xz*.09)*.55+n2(vP.xz*.43)*.45)*verde*.55);
 tie*=mix(.8,1.,max(noche,smoothstep(.4,.62,n2(vP.xz*.0016+tiempo*.035)*.7+n2(vP.xz*.004)*.3)));
 { float c2=(1.-smoothstep(180.,620.,dis)); if(c2>0.){ float ma=smoothstep(.56,.74,n2(vP.xz*.62)*.6+n2(vP.xz*1.9)*.4), ti=smoothstep(.6,.78,n2(vP.xz*.24+20.)*.65+n2(vP.xz*1.1)*.35); tie=mix(tie,tie*vec3(.55,.68,.45),ma*verde*c2*.75); tie=mix(tie,vec3(.36,.29,.17),ti*verde*c2*.6); } }
 { float lj=smoothstep(1800.,5000.,dis); if(lj>0.){ float mt=smoothstep(.55,.72,n2(vP.xz*.045)*.55+n2(vP.xz*.0042+9.)*.5)*verde; tie=mix(tie,tie*vec3(.5,.62,.42),mt*lj*.8); } } }
 vec3 ag=tie; if(w>0.){ vec3 V=normalize(cameraPosition-vP); vec2 p1=vP.xz*.21+vec2(tiempo*.5,tiempo*.22), p2=vP.xz*vec2(.55,.4)-vec2(tiempo*.35,-tiempo*.3); float e0=.35; vec3 N=normalize(vec3((a2(p1)-a2(p1+vec2(e0,0.)))*.5+(a2(p2)-a2(p2+vec2(e0,0.)))*.35,1.6+dis*.0016,(a2(p1)-a2(p1+vec2(0.,e0)))*.5+(a2(p2)-a2(p2+vec2(0.,e0)))*.35));
 float fr=.04+.8*pow(1.-max(0.,dot(N,V)),4.), bri=pow(max(0.,dot(reflect(-V,N),normalize(solDir))),90.); float on=n2(p1*1.7)*.5+n2(p2*1.3+3.)*.5; ag=mix(vec3(.10,.25,.20),vec3(.010,.088,.125),smoothstep(.08,.7,pr)); ag*=.72+.56*on; ag=mix(ag,cieloC*vec3(.62,.86,1.)*mix(.62,.22,noche),fr*.8); float an2=pow(max(0.,dot(reflect(-V,normalize(N*vec3(1.6,1.,1.6))),normalize(solDir))),14.); ag+=mix(vec3(1.,.82,.55),vec3(.45,.6,1.),noche)*(bri*mix(.35,1.3,smoothstep(150.,600.,dis))+an2*mix(.03,.22,smoothstep(150.,700.,dis))*smoothstep(.45,.7,on)); ag+=vec3(.010,.026,.045)*noche*(.6+.8*on);
 float esp=smoothstep(.02,.07,pr)*(1.-smoothstep(.1,.22,pr))*smoothstep(.45,.7,n2(vP.xz*.5+tiempo*.3)); ag=mix(ag,vec3(.5,.54,.48),esp*.55*(1.-noche*.8)); ag*=mix(1.,.42,noche); } diffuseColor.rgb=mix(tie,ag,w); }` +
          GRIS,
      )
  }
  const terr = new THREE.Mesh(g, mat)
  terr.receiveShadow = true
  esc.add(terr)
  const per = []
  for (let i = 0; i < NX; i++) per.push(i)
  for (let j = 1; j < NZ; j++) per.push(j * NX + NX - 1)
  for (let i = NX - 2; i >= 0; i--) per.push((NZ - 1) * NX + i)
  for (let j = NZ - 2; j >= 0; j--) per.push(j * NX)
  /* alrededores: el terreno sigue hasta el horizonte, sin inventar nada en él */
  const an = [0, 500, 1600, 4500, 7000, 9500, 12000, 14500, 17500, 22000],
    cr = (a, b) =>
      Math.abs(
        Math.sin(a * 0.00041 + b * 0.00023) +
          0.5 * Math.sin(a * 0.0011 - b * 0.0009) +
          0.25 * Math.sin(b * 0.0027 + a * 0.0019),
      ),
    v = [],
    ii = [],
    n = per.length
  an.forEach((d, k) =>
    per.forEach((q) => {
      const x = p[q * 3],
        z = p[q * 3 + 2],
        h = p[q * 3 + 1],
        e = 1 + d / 5600
      v.push(
        x * e,
        h +
          (90 - h) * Math.min(1, d / 4500) +
          (k && !m.plano
            ? cr(x * e, z * e) * Math.max(0, d - 2500) * 0.045 * (d > 16000 ? 0.8 : 1)
            : 0),
        20 + (z - 20) * e,
      )
    }),
  )
  for (let k = 0; k < an.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const a = k * n + i,
        b = k * n + ((i + 1) % n)
      ii.push(a, b, a + n, b, b + n, a + n)
    }
  const ga = new THREE.BufferGeometry()
  ga.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  ga.setIndex(ii)
  ga.computeVertexNormals()
  esc.add(
    new THREE.Mesh(
      ga,
      conGris(
        ((m) => {
          m.onBeforeCompile = (s) => {
            s.uniforms.gris = U.gris
            s.uniforms.tn = U.tn
            s.vertexShader = s.vertexShader
              .replace('#include <common>', '#include <common>\nvarying vec3 vR;')
              .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position;')
            s.fragmentShader = s.fragmentShader
              .replace(
                '#include <common>',
                `#include <common>
varying vec3 vR; uniform float gris; uniform sampler2D tn; float hr(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float nr(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(tn,(i+f+.5)/256.).r;}`,
              )
              .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
{ vec2 p=vR.xz; float a=nr(p*.0016)*.6+nr(p*.006)*.4, b=smoothstep(.5,.68,nr(p*.02)*.5+nr(p*.0035)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.22,.11),smoothstep(.45,.75,a)*.6); diffuseColor.rgb*=1.-.45*b; float l=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.44,.46)*(.35+l*1.5),gris); }`,
              )
          }
          return m
        })(new THREE.MeshLambertMaterial({ color: '#566843', side: THREE.DoubleSide })),
      ),
    ),
  )
  /* Lo inundado: una lámina pegada al suelo, por encima de las calles y por debajo de las casas. */
  const zona = { n: ligero ? 2048 : 4096, x: -5000, z: -6300, s: 10000, h: 12600 }
  let lamina = null
  function inunda(si) {
    if (si && !lamina) {
      lienzo(zona)
      zona.g.clearRect(0, 0, zona.g.canvas.width, zona.g.canvas.height)
      zona.g.beginPath()
      agua.forEach((a) => camino(zona, a.p, false))
      zona.g.fillStyle = 'rgba(38,120,190,.72)'
      zona.g.fill('evenodd')
      lamina = new THREE.Mesh(
        g,
        new THREE.MeshLambertMaterial({ map: zona.t, transparent: true, depthWrite: false }),
      )
      lamina.position.y = 1.6
      lamina.renderOrder = 1
      esc.add(lamina)
    }
    if (lamina) lamina.visible = si
  }
  return { terr, inunda, lienzos }
}
