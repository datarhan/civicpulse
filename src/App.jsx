import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Sidebar } from './components/Sidebar'
import { entradaNavActiva } from './nav'
import { Topbar } from './components/Topbar'
import { CmdK } from './components/CmdK'
import { AbrirBuscador } from './lib/buscador'
import { TweaksPanel } from './components/TweaksPanel'
import { ProveedorLecturas, normalizaLecturas } from './components/Lecturas'
import { SkipLink } from './components/SkipLink'
import ErrorBoundary from './components/ErrorBoundary'
import { useHashScroll } from './hooks/useHashScroll'
import { useTituloDeRuta } from './hooks/useDocumentTitle'
import { useScrollAlNavegar } from './hooks/useScrollAlNavegar'
import { useT } from './i18n'
import { PERIODISTAS_ENABLED, EFICIENCIA_ENABLED } from './flags'

// Route-level code-split. DirectionD is the landing page and carries
// Leaflet + CartoDB tile deps — lazy-loading drops initial JS to
// the shell + sidebar + topbar until the user actually navigates.
const DirectionD = lazy(() => import('./variants/DirectionD'))
const Quejas = lazy(() => import('./pages/Quejas'))
const QuejasDashboard = lazy(() => import('./pages/QuejasDashboard'))
const QuejaDetail = lazy(() => import('./pages/QuejaDetail'))
const Cargos = lazy(() => import('./pages/Cargos'))
const CargoDetalle = lazy(() => import('./pages/CargoDetalle'))
const Presupuesto = lazy(() => import('./pages/Presupuesto'))
const Contratos = lazy(() => import('./pages/Contratos'))
const Eficiencia = EFICIENCIA_ENABLED ? lazy(() => import('./pages/Eficiencia')) : null
const Gestion = EFICIENCIA_ENABLED ? lazy(() => import('./pages/Gestion')) : null
const ServicioDetalle = EFICIENCIA_ENABLED ? lazy(() => import('./pages/ServicioDetalle')) : null
const Plenos = lazy(() => import('./pages/Plenos'))
const PlenoDetalle = lazy(() => import('./pages/PlenoDetalle'))
const Datos = lazy(() => import('./pages/Datos'))
const Empleo = lazy(() => import('./pages/Empleo'))
const EmpleoPublico = lazy(() => import('./pages/EmpleoPublico'))
const EmpleoDetalle = lazy(() => import('./pages/EmpleoDetalle'))
const Promesas = lazy(() => import('./pages/Promesas'))
const Departamentos = lazy(() => import('./pages/Departamentos'))
const DepartamentoDetalle = lazy(() => import('./pages/DepartamentoDetalle'))
const Hallazgos = lazy(() => import('./pages/Hallazgos'))
const HallazgoDetalle = lazy(() => import('./pages/HallazgoDetalle'))
const Declaraciones = lazy(() => import('./pages/Declaraciones'))
const Laboratorio = lazy(() => import('./pages/Laboratorio'))
const LaboratorioPrensa = lazy(() => import('./pages/LaboratorioPrensa'))
const Frontera = lazy(() => import('./pages/Frontera'))
const Ciudad = lazy(() => import('./pages/Ciudad'))
const CosteEsperado = lazy(() => import('./pages/CosteEsperado'))
const Cobertura = lazy(() => import('./pages/Cobertura'))
const Metodologia = lazy(() => import('./pages/Metodologia'))
const LabHealth = lazy(() => import('./pages/LabHealth'))
const AvisoLegal = lazy(() => import('./pages/AvisoLegal'))
const Cambios = lazy(() => import('./pages/Cambios'))
const Nosotros = lazy(() => import('./pages/Nosotros'))
const About = lazy(() => import('./pages/About'))
const Reportajes = lazy(() => import('./pages/Reportajes'))
const ReconstruccionDana = lazy(() => import('./pages/reportajes/ReconstruccionDana'))
const InteligenciaTuristica = lazy(() => import('./pages/reportajes/InteligenciaTuristica'))
const Basuras = lazy(() => import('./pages/reportajes/Basuras'))
const CosteEfectivoReportaje = lazy(() => import('./pages/reportajes/CosteEfectivo'))
const ConteoVisitantes = lazy(() => import('./pages/reportajes/ConteoVisitantes'))
const MatriculasYMoviles = lazy(() => import('./pages/reportajes/MatriculasYMoviles'))
const ArmazonReportaje = lazy(() => import('./pages/reportajes/Armazon'))
const BuildingCivicPulse = lazy(() => import('./pages/blog/BuildingCivicPulse'))
// /curator is dev-only — see vite-curator-plugin.js. The lazy import
// is gated below by `import.meta.env.MODE !== 'production'`. Production
// builds never reference Curator.jsx so the chunk is tree-shaken out.
const isDev = import.meta.env.MODE !== 'production'
const Curator = isDev ? lazy(() => import('./pages/Curator')) : null
// El despiece se monta con la misma puerta que el panel del curador: sólo en
// desarrollo, y sus extremos tampoco se registran en una compilación de
// producción (vite.config.js). Dos capas, las dos tienen que fallar.
const Despiece = isDev ? lazy(() => import('./pages/Despiece')) : null

// "Periodistas IA" flag lives in src/flags.js (leaf module) so pages and
// hooks can read it without importing the router. When disabled, the routes
// are absent so the chunks are tree-shaken out and any direct URL falls
// through to the catch-all redirect.
export { PERIODISTAS_ENABLED } from './flags'
const Agentes = PERIODISTAS_ENABLED ? lazy(() => import('./pages/Agentes')) : null
const AgenteReporte = PERIODISTAS_ENABLED ? lazy(() => import('./pages/AgenteReporte')) : null

// `lecturas` es el pliegue de las dos lecturas (components/Lecturas.jsx):
// «todo» para cualquiera que no haya elegido otra cosa.
const DEFAULT_TWEAKS = { dark: false, density: 'comfortable', lecturas: 'todo' }

function loadTweaks() {
  try {
    const raw = localStorage.getItem('cp:tweaks')
    if (raw) {
      const guardado = { ...DEFAULT_TWEAKS, ...JSON.parse(raw) }
      return { ...guardado, lecturas: normalizaLecturas(guardado.lecturas) }
    }
  } catch {
    // ignore
  }
  return DEFAULT_TWEAKS
}

function Loading() {
  const t = useT()
  return (
    <div style={{ padding: '40px 24px', color: 'var(--ink50)', fontSize: 'var(--fs-aux)' }}>
      {t('common.loading')}
    </div>
  )
}

function InnerShell({ onOpenCmdK, tweaksOpen, onToggleTweaks }) {
  const location = useLocation()
  const t = useT()
  const active = entradaNavActiva(location.pathname)
  const crumb = active ? t(active.labelKey) : 'CivicPulse'
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Every fragment we publish lives on an inner route: the per-finding
  // permalinks on /hallazgos and the section anchors on /metodologia. The
  // landing has none, and it renders outside this shell.
  useHashScroll()

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!sidebarOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sidebarOpen])

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      {sidebarOpen && (
        <div
          className="cp-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Topbar
          crumb={crumb}
          onOpenCmdK={onOpenCmdK}
          onOpenSidebar={() => setSidebarOpen(true)}
          tweaksOpen={tweaksOpen}
          onToggleTweaks={onToggleTweaks}
        />
        {/* The skip target sits BELOW the topbar, not on <main> — <main> wraps
            the topbar here, so landing on it would skip the sidebar only to
            drop the reader back at the breadcrumb and search. */}
        <div id="contenido" tabIndex={-1} style={{ flex: 1, minWidth: 0 }}>
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/cargos" element={<Cargos />} />
                <Route path="/cargos/:slug" element={<CargoDetalle />} />
                <Route path="/presupuesto" element={<Presupuesto />} />
                <Route path="/contratos" element={<Contratos />} />
                {Eficiencia && <Route path="/eficiencia" element={<Eficiencia />} />}
                {ServicioDetalle && <Route path="/eficiencia/:id" element={<ServicioDetalle />} />}
                {Gestion && <Route path="/gestion" element={<Gestion />} />}
                <Route path="/plenos" element={<Plenos />} />
                <Route path="/plenos/:id" element={<PlenoDetalle />} />
                <Route path="/datos" element={<Datos />} />
                <Route path="/empleo" element={<Empleo />} />
                <Route path="/empleo-publico" element={<EmpleoPublico />} />
                <Route path="/empleo/:id" element={<EmpleoDetalle />} />
                <Route path="/promesas" element={<Promesas />} />
                <Route path="/departamentos" element={<Departamentos />} />
                <Route path="/departamentos/:slug" element={<DepartamentoDetalle />} />
                <Route path="/hallazgos" element={<Hallazgos />} />
                <Route path="/hallazgos/:id" element={<HallazgoDetalle />} />
                <Route path="/declaraciones" element={<Declaraciones />} />
                <Route path="/quejas" element={<Quejas />} />
                <Route path="/quejas/dashboard" element={<QuejasDashboard />} />
                <Route path="/quejas/:id" element={<QuejaDetail />} />
                <Route path="/laboratorio" element={<Laboratorio />} />
                <Route path="/laboratorio/prensa" element={<LaboratorioPrensa />} />
                <Route path="/laboratorio/frontera" element={<Frontera />} />
                <Route path="/laboratorio/ciudad" element={<Ciudad />} />
                <Route path="/laboratorio/coste-esperado" element={<CosteEsperado />} />
                <Route path="/laboratorio/cobertura" element={<Cobertura />} />
                {Agentes && <Route path="/laboratorio/agentes" element={<Agentes />} />}
                {AgenteReporte && (
                  <Route path="/laboratorio/agentes/:assignmentId" element={<AgenteReporte />} />
                )}
                <Route path="/lab-health" element={<LabHealth />} />
                <Route path="/cambios" element={<Cambios />} />
                {Curator && <Route path="/curator" element={<Curator />} />}
                {Despiece && <Route path="/despiece" element={<Despiece />} />}
                <Route path="/nosotros" element={<Nosotros />} />
                <Route path="/about" element={<About />} />
                {/* Long-form data reportajes — indexed at /reportajes (in NAV); each pieza keeps
                  its figures frozen in its own JSON snapshot. */}
                <Route path="/reportajes" element={<Reportajes />} />
                {/* El armazón común —barra de lectura y «más reportajes»— envuelve a
                  las piezas sin convertirlas en un :slug. */}
                <Route element={<ArmazonReportaje />}>
                  <Route path="/reportajes/coste-efectivo" element={<CosteEfectivoReportaje />} />
                  <Route path="/reportajes/reconstruccion-dana" element={<ReconstruccionDana />} />
                  <Route
                    path="/reportajes/inteligencia-turistica"
                    element={<InteligenciaTuristica />}
                  />
                  <Route path="/reportajes/basuras" element={<Basuras />} />
                  <Route path="/reportajes/conteo-visitantes" element={<ConteoVisitantes />} />
                  <Route path="/reportajes/matriculas-y-moviles" element={<MatriculasYMoviles />} />
                </Route>
                {/* English engineering blog post — unlisted (not in NAV), canonical home for HN/civic-tech. */}
                <Route path="/blog/building-civicpulse-with-ai" element={<BuildingCivicPulse />} />
                <Route path="/metodologia" element={<Metodologia />} />
                <Route path="/aviso-legal" element={<AvisoLegal />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  const [tweaks, setTweaks] = useState(loadTweaks)
  const [cmdK, setCmdK] = useState(false)
  const [tweaksOpen, setTweaksOpen] = useState(false)
  const location = useLocation()

  // Aquí y no en `InnerShell`: la portada se renderiza FUERA del shell, así que
  // montarlo dentro dejaría sin arreglar precisamente el salto más largo —de
  // una página interior larga de vuelta a `/`—. Convive con `useHashScroll`
  // porque se aparta en cuanto hay fragmento.
  useScrollAlNavegar()

  const onLanding = location.pathname === '/'

  // El título de la pestaña por defecto: la etiqueta de navegación de la ruta,
  // la misma que usa `prerender-meta` para el HTML de esa ruta. Una ficha lo
  // afina con su dato (`useDocumentTitle`); la portada lleva el del sitio.
  const t = useT()
  const entrada = entradaNavActiva(location.pathname)
  useTituloDeRuta(onLanding || !entrada ? null : t(entrada.labelKey))

  useEffect(() => {
    const darkActive = tweaks.dark && !onLanding
    document.documentElement.classList.toggle('dark', darkActive)
    return () => document.documentElement.classList.remove('dark')
  }, [tweaks.dark, onLanding])

  useEffect(() => {
    const size = !onLanding
      ? tweaks.density === 'compact'
        ? '13.5px'
        : tweaks.density === 'spacious'
          ? '15px'
          : '14px'
      : '14px'
    document.documentElement.style.fontSize = size
  }, [tweaks.density, onLanding])

  useEffect(() => {
    try {
      localStorage.setItem('cp:tweaks', JSON.stringify(tweaks))
    } catch {
      // ignore
    }
  }, [tweaks])

  const updateTweaks = (patch) => setTweaks((prev) => ({ ...prev, ...patch }))
  const cambiarLecturas = useCallback(
    (lecturas) => setTweaks((prev) => ({ ...prev, lecturas })),
    [],
  )

  if (onLanding) {
    return (
      <>
        <SkipLink />
        {/* El buscador se monta AQUÍ, en la rama de la portada, y quien lo abre
            viaja por contexto: `<DirectionD />` tiene que seguir sin atributos
            porque `tests/route-graph-portada.test.ts` lee de esta rama cuál es
            el módulo de la portada, y de ahí salen las rutas de la revisión
            lectora. Cerrado no descarga nada: los hooks viven en el panel. */}
        <AbrirBuscador.Provider value={() => setCmdK(true)}>
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<Loading />}>
              <DirectionD />
            </Suspense>
          </ErrorBoundary>
        </AbrirBuscador.Provider>
        <CmdK open={cmdK} onOpen={() => setCmdK(true)} onClose={() => setCmdK(false)} />
      </>
    )
  }

  return (
    <>
      <SkipLink />
      <ProveedorLecturas lecturas={tweaks.lecturas} onCambiar={cambiarLecturas}>
        <InnerShell
          onOpenCmdK={() => setCmdK(true)}
          tweaksOpen={tweaksOpen}
          onToggleTweaks={() => setTweaksOpen((o) => !o)}
        />
      </ProveedorLecturas>
      <TweaksPanel
        open={tweaksOpen}
        onClose={() => setTweaksOpen(false)}
        state={tweaks}
        onChange={updateTweaks}
      />
      <CmdK open={cmdK} onOpen={() => setCmdK(true)} onClose={() => setCmdK(false)} />
    </>
  )
}
