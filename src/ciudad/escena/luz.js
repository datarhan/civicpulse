import * as THREE from 'three'

/** Cada luz, con su cielo, su niebla y su sol. Entre una y otra se interpola. */
const LUCES = { dia: 0, tarde: 1, noche: 2 }
const CL = [
  {
    a: '#2c69a8',
    b: '#c9d6d8',
    f: '#bccbd0',
    nc: '#fff6e8',
    nu: 1,
    s: '#ffdfb0',
    si: 3.7,
    sd: [-3000, 3300, 1900],
    h: '#d3deea',
    hg: '#b09c74',
    hi: 2.05,
    ri: 0.7,
    n: 0,
    e: 0.96,
    em: 0,
  },
  {
    a: '#3a4f86',
    b: '#f0a873',
    f: '#d9a588',
    nc: '#ffb27a',
    nu: 1,
    s: '#ffa45e',
    si: 5,
    sd: [-3600, 1500, 1500],
    h: '#b9bfe0',
    hg: '#8d6d58',
    hi: 1.9,
    ri: 0.9,
    n: 0.3,
    e: 1.04,
    em: 0.3,
  },
  {
    a: '#040a1e',
    b: '#142448',
    f: '#0e1b38',
    nc: '#26365c',
    nu: 0.5,
    s: '#9fbcff',
    si: 0.75,
    sd: [-2600, 3500, 1800],
    h: '#7f9ae6',
    hg: '#2c3150',
    hi: 1.35,
    ri: 0.7,
    n: 1,
    e: 1.08,
    em: 1,
  },
].map((k) => ({
  ...k,
  a: new THREE.Color(k.a),
  b: new THREE.Color(k.b),
  f: new THREE.Color(k.f),
  nc: new THREE.Color(k.nc),
  s: new THREE.Color(k.s),
  h: new THREE.Color(k.h),
  hg: new THREE.Color(k.hg),
}))

export function creaLuz(m) {
  const { esc, renderer, U, quieto } = m
  const amb = new THREE.HemisphereLight('#c6d8f5', '#7a7050', 1.55),
    sol = new THREE.DirectionalLight('#ffd59a', 4.4),
    relleno = new THREE.DirectionalLight('#9fb8e8', 0.5)
  relleno.position.set(-3, 2, 1)
  esc.add(amb, sol, sol.target, relleno)
  sol.castShadow = true
  sol.shadow.mapSize.setScalar(m.ligero ? 2048 : 4096)
  sol.shadow.bias = -0.0004
  sol.shadow.normalBias = 0.6
  /* El cielo con nubes sigue a la cámara. */
  const cieloM = new THREE.Mesh(
    new THREE.SphereGeometry(20000, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        a: { value: new THREE.Color('#2f6fae') },
        b: { value: new THREE.Color('#c3d5dc') },
        tiempo: U.tiempo,
        solDir: U.solDir,
        nube: { value: 1 },
        cubre: { value: 0 },
        nc: { value: new THREE.Color('#fff4e2') },
      },
      vertexShader:
        'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 a,b,solDir,nc; uniform float tiempo,nube,cubre;
float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){ vec3 v=normalize(d); float y=max(0.,v.y); vec3 c=mix(b,a,pow(min(1.,y*2.4),.6)); float s=max(0.,dot(v,normalize(solDir))); c+=nc*(pow(s,350.)*3.+pow(s,8.)*.16)*nube*(1.-.9*cubre); vec2 p=v.xz/(y+.14)*1.6+tiempo*.004; float n=n2(p)*.5+n2(p*2.1)*.27+n2(p*4.3)*.15+n2(p*9.)*.08; c=mix(c,nc*(.78+.3*n),smoothstep(.5-.4*cubre,.74-.3*cubre,n)*smoothstep(.01,.1,y)*.8*nube); gl_FragColor=vec4(c,1.); }`,
    }),
  )
  cieloM.renderOrder = -10
  cieloM.frustumCulled = false
  esc.add(cieloM)

  const dirSol = new THREE.Vector3(...CL[0].sd),
    pv0 = new THREE.Vector3()
  let sombraEn = 0
  let debe = false
  let nubes = 0
  let ahora = 0,
    desde = 0,
    hacia = 0,
    t0 = 0
  function ilumina(v) {
    ahora = v
    const i = Math.min(1, Math.floor(v)),
      t = v - i,
      A = CL[i],
      B = CL[i + 1],
      va = (k) => A[k] + (B[k] - A[k]) * t,
      c = (o, k) => o.copy(A[k]).lerp(B[k], t)
    const u = cieloM.material.uniforms
    c(u.a.value, 'a')
    c(u.b.value, 'b')
    c(u.nc.value, 'nc')
    u.nube.value = va('nu')
    c(esc.fog.color, 'f')
    c(sol.color, 's')
    // Con el cielo cubierto hay menos sol directo y la misma claridad.
    sol.intensity = va('si') * (1 - 0.6 * nubes)
    u.cubre.value = nubes
    c(amb.color, 'h')
    c(amb.groundColor, 'hg')
    amb.intensity = va('hi') * (1 + 0.12 * nubes)
    relleno.intensity = va('ri')
    renderer.toneMappingExposure = va('e')
    U.noche.value = va('n')
    U.cieloC.value.copy(u.b.value).lerp(u.a.value, 0.35)
    dirSol.set(...A.sd).lerp(pv0.set(...B.sd), t)
    U.solDir.value.copy(dirSol).normalize()
    const n = v > 0.8,
      em = va('em')
    m.hitos.HL.forEach((h) =>
      h.material.emissive.set('#33250a').multiplyScalar(h.userData.metro ? 0 : em),
    )
    m.vida.halo.visible = m.vida.luces.visible = n
    m.vida.flotas[0].f.visible = n && m.est.vida
    m.efectos.foco.uniforms.calor.value = 1 - Math.max(0, v - 1)
  }

  /** @param {'dia' | 'tarde' | 'noche' | number} cual una luz, o el punto entre ellas de ahora */
  function pon(cual, deGolpe) {
    hacia = LUCES[cual] ?? cual
    m.est.noche = hacia > 1.4
    // La luz de ahora cambia un poco cada minuto: eso no necesita transición.
    if (deGolpe || quieto || (!t0 && hacia !== ahora && Math.abs(hacia - ahora) < 0.05)) {
      t0 = 0
      ilumina(hacia)
      m.camara.sombra()
      m.pinta()
      return
    }
    if (hacia === ahora && !t0) return
    desde = ahora
    t0 = performance.now()
  }
  function paso(t) {
    if (!t0) return
    const k = Math.min(1, Math.max(0, (t - t0) / (900 + 900 * Math.abs(hacia - desde)))),
      e = k * k * (3 - 2 * k)
    ilumina(desde + (hacia - desde) * e)
    m.camara.sombra()
    m.pinta()
    if (k === 1) t0 = 0
  }
  return {
    sol,
    dirSol,
    cielo: cieloM,
    pon,
    paso,
    repasa: () => ilumina(ahora),
    ponNubes(cuanto) {
      if (cuanto === nubes) return
      nubes = cuanto
      ilumina(ahora)
      m.pinta()
    },
    /** La luz de una hora del día, sin transición: el sol va con el reloj. */
    ponValor(v) {
      if (Math.abs(v - ahora) < 0.012 && !t0) return
      t0 = 0
      hacia = v
      m.est.noche = v > 1.4
      ilumina(v)
      debe = true
      this.alcanza()
    },
    /** La sombra se rehace cuatro veces por segundo como mucho, y una más al parar. */
    alcanza() {
      if (!debe) return
      m.pinta()
      if (performance.now() - sombraEn < 260) return
      debe = false
      sombraEn = performance.now()
      m.camara.sombra()
    },
    valor: () => ahora,
    cambiando: () => t0 > 0,
  }
}
