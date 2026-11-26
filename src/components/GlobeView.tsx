import { Orbit } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Globe, { type GlobeMethods } from 'react-globe.gl'
import * as THREE from 'three'
import { fetchCelestialBody } from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import {
  fetchCountriesData,
  type CountryCollection,
  type CountryFeature,
} from '../services/mapData'

const PLANETS_DATA = {
  Sun: {
    labelEs: 'El Sol',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/sunmap.jpg',
    scale: 2.2,
    targetAltitude: 4.8,
    menuThreshold: 8.5,
    showAtmosphere: true,
    atmosphereColor: '#f59e0b',
    atmosphereAltitude: 0.28,
    hasRings: false,
    info: 'Estrella central del Sistema Solar · 5,500 °C en superficie.',
  },
  Mercury: {
    labelEs: 'Mercurio',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/mercurymap.jpg',
    scale: 0.85,
    targetAltitude: 2.4,
    menuThreshold: 5.5,
    showAtmosphere: false,
    atmosphereColor: '#94a3b8',
    atmosphereAltitude: 0.05,
    hasRings: false,
    info: 'Sin atmósfera retenedora · -180 °C a 430 °C.',
  },
  Venus: {
    labelEs: 'Venus',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/venusmap.jpg',
    scale: 0.98,
    targetAltitude: 2.5,
    menuThreshold: 5.5,
    showAtmosphere: true,
    atmosphereColor: '#fbbf24',
    atmosphereAltitude: 0.22,
    hasRings: false,
    info: 'Efecto invernadero desbocado · 464 °C.',
  },
  Earth: {
    labelEs: 'La Tierra',
    texture: '//unpkg.com/three-globe/example/img/earth-blue-marble.jpg',
    scale: 1,
    targetAltitude: 2.5,
    menuThreshold: 5.5,
    showAtmosphere: true,
    atmosphereColor: '#38bdf8',
    atmosphereAltitude: 0.18,
    hasRings: false,
    info: 'Zona habitable · Temp. media 15 °C.',
  },
  Mars: {
    labelEs: 'Marte',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/marsmap1k.jpg',
    scale: 0.9,
    targetAltitude: 2.5,
    menuThreshold: 5.5,
    showAtmosphere: true,
    atmosphereColor: '#f97316',
    atmosphereAltitude: 0.1,
    hasRings: false,
    info: 'Desierto frío de CO2 tenue · -65 °C.',
  },
  Jupiter: {
    labelEs: 'Júpiter',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/jupitermap.jpg',
    scale: 1.55,
    targetAltitude: 3.4,
    menuThreshold: 7.0,
    showAtmosphere: true,
    atmosphereColor: '#fdba74',
    atmosphereAltitude: 0.14,
    hasRings: false,
    info: 'Gigante gaseoso · Gran Mancha Roja · -110 °C.',
  },
  Saturn: {
    labelEs: 'Saturno',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/saturnmap.jpg',
    scale: 1.4,
    targetAltitude: 3.8,
    menuThreshold: 7.5,
    showAtmosphere: true,
    atmosphereColor: '#fde68a',
    atmosphereAltitude: 0.14,
    hasRings: true,
    ringColor: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/saturnringcolor.jpg',
    ringAlpha: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/saturnringpattern.gif',
    info: 'Gigante anillado · -140 °C.',
  },
  Uranus: {
    labelEs: 'Urano',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/uranusmap.jpg',
    scale: 1.2,
    targetAltitude: 3.1,
    menuThreshold: 6.5,
    showAtmosphere: true,
    atmosphereColor: '#67e8f9',
    atmosphereAltitude: 0.16,
    hasRings: true,
    ringColor: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/uranusringcolour.jpg',
    ringAlpha: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/uranusringtrans.gif',
    info: 'Gigante de hielo inclinado 97.8° · -195 °C.',
  },
  Neptune: {
    labelEs: 'Neptuno',
    texture: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/neptunemap.jpg',
    scale: 1.2,
    targetAltitude: 3.0,
    menuThreshold: 6.5,
    showAtmosphere: true,
    atmosphereColor: '#3b82f6',
    atmosphereAltitude: 0.18,
    hasRings: false,
    info: 'Vientos de 2,100 km/h · -200 °C.',
  },
} as const

type PlanetKey = keyof typeof PLANETS_DATA

const transparentPolygonCap = () => 'rgba(255, 255, 255, 0.0)'
const polygonSide = () => 'rgba(0, 100, 0, 0.15)'
const polygonStroke = () => '#111'

function findGlobeContainer(scene: THREE.Scene): THREE.Object3D | undefined {
  // three-globe envuelve el globo en un objeto Group o Mesh con nombre 'globe' o SphereGeometry
  let found: THREE.Object3D | undefined
  scene.traverse((obj) => {
    if (found) return
    if (obj.name === 'globe') {
      found = obj
    } else if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.SphereGeometry) {
      found = obj
    }
  })
  return found
}

function GlobeView() {
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const pointerDownCoords = useRef({ x: 0, y: 0 })
  const isMenuVisibleRef = useRef(false)
  const isTravelingRef = useRef(false)
  const previousPlanetRef = useRef<string>('Earth')

  const currentPlanet = useAppStore((state) => state.currentPlanet)
  const setCurrentPlanet = useAppStore((state) => state.setCurrentPlanet)
  const setViewMode = useAppStore((state) => state.setViewMode)
  const selectCountry = useAppStore((state) => state.selectCountry)
  const setFocusPoint = useAppStore((state) => state.setFocusPoint)
  const openPanel = useAppStore((state) => state.openPanel)

  const [viewport, setViewport] = useState({
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  })
  const [showPlanetMenu, setShowPlanetMenu] = useState(false)
  const [isFlashing, setIsFlashing] = useState(false)
  const [countries, setCountries] = useState<CountryCollection>({
    type: 'FeatureCollection',
    features: [],
  })

  const planetConfig = PLANETS_DATA[(currentPlanet as PlanetKey) in PLANETS_DATA ? (currentPlanet as PlanetKey) : 'Earth']

  useEffect(() => {
    fetchCountriesData()
      .then(setCountries)
      .catch((err) => console.error(err))
  }, [])

  useEffect(() => {
    const handleResize = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      })
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const controls = globeRef.current?.controls()
    const renderer = globeRef.current?.renderer()
    if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    }
    if (controls) {
      controls.autoRotate = true
      controls.autoRotateSpeed = 0.25
    }
  }, [])

  // Sincroniza escala, anillos (con dispose limpio de texturas WebGL) y camara cuando cambia currentPlanet
  useEffect(() => {
    const scene = globeRef.current?.scene()
    if (scene) {
      ;(scene as unknown as { environment: unknown }).environment = null
    }

    const globeTarget = scene ? findGlobeContainer(scene) : undefined
    let createdRingMesh: THREE.Mesh | null = null
    let createdRingTex: THREE.Texture | null = null
    let createdRingAlpha: THREE.Texture | null = null

    if (globeTarget) {
      globeTarget.scale.set(planetConfig.scale, planetConfig.scale, planetConfig.scale)

      const existingRing = globeTarget.children.find((c: THREE.Object3D) => c.name === 'planetRing')
      if (existingRing) {
        globeTarget.remove(existingRing)
        if (existingRing instanceof THREE.Mesh) {
          existingRing.geometry.dispose()
          if (existingRing.material instanceof THREE.MeshBasicMaterial) {
            existingRing.material.map?.dispose()
            existingRing.material.alphaMap?.dispose()
            existingRing.material.dispose()
          }
        }
      }

      if (planetConfig.hasRings && 'ringColor' in planetConfig) {
        const textureLoader = new THREE.TextureLoader()
        createdRingTex = textureLoader.load(planetConfig.ringColor)
        createdRingAlpha = textureLoader.load(planetConfig.ringAlpha)

        const ringGeometry = new THREE.RingGeometry(118, 225, 64)
        const pos = ringGeometry.attributes.position
        const v3 = new THREE.Vector3()
        for (let i = 0; i < pos.count; i += 1) {
          v3.fromBufferAttribute(pos, i)
          ringGeometry.attributes.uv.setXY(i, v3.length() < 172 ? 0 : 1, 1)
        }

        const ringMaterial = new THREE.MeshBasicMaterial({
          map: createdRingTex,
          alphaMap: createdRingAlpha,
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        })

        createdRingMesh = new THREE.Mesh(ringGeometry, ringMaterial)
        createdRingMesh.name = 'planetRing'
        createdRingMesh.rotation.x = Math.PI / 2
        createdRingMesh.rotation.y = currentPlanet === 'Uranus' ? Math.PI / 2 : Math.PI / 12
        globeTarget.add(createdRingMesh)
      }
    }

    // Si el planeta cambio desde fuera (ej. EasterEggsModal), enfocar camara y consultar PostgreSQL
    if (previousPlanetRef.current !== currentPlanet && !isTravelingRef.current) {
      globeRef.current?.pointOfView({ lat: 0, lng: 0, altitude: planetConfig.targetAltitude }, 900)
      fetchCelestialBody(currentPlanet).catch(() => {})
    }
    previousPlanetRef.current = currentPlanet

    return () => {
      if (globeTarget && createdRingMesh) {
        globeTarget.remove(createdRingMesh)
        createdRingMesh.geometry.dispose()
        if (createdRingMesh.material instanceof THREE.Material) {
          createdRingMesh.material.dispose()
        }
      }
      createdRingTex?.dispose()
      createdRingAlpha?.dispose()
    }
  }, [currentPlanet, planetConfig])

  const handlePlanetTravel = async (planetName: PlanetKey) => {
    const globe = globeRef.current
    if (!globe || planetName === currentPlanet || isTravelingRef.current) {
      setShowPlanetMenu(false)
      isMenuVisibleRef.current = false
      return
    }

    isTravelingRef.current = true
    setShowPlanetMenu(false)
    isMenuVisibleRef.current = false

    const currentPov = globe.pointOfView()
    const targetCfg = PLANETS_DATA[planetName]

    // Consulta real a PostgreSQL (cuerpo_celeste) en paralelo al salto orbital
    fetchCelestialBody(planetName).catch(() => {})

    globe.pointOfView({ altitude: 6 }, 450)
    await new Promise((resolve) => setTimeout(resolve, 450))

    globe.pointOfView(
      {
        lat: currentPov.lat + 50,
        lng: currentPov.lng + 160,
        altitude: 14,
      },
      550,
    )
    await new Promise((resolve) => setTimeout(resolve, 450))

    setIsFlashing(true)
    await new Promise((resolve) => setTimeout(resolve, 140))

    setCurrentPlanet(planetName)
    globe.pointOfView({ lat: 0, lng: 0, altitude: 24 }, 0)

    setIsFlashing(false)
    await new Promise((resolve) => setTimeout(resolve, 50))
    globe.pointOfView({ lat: 0, lng: 0, altitude: targetCfg.targetAltitude }, 1100)

    await new Promise((resolve) => setTimeout(resolve, 1100))
    isTravelingRef.current = false
  }

  return (
    <div
      className="map-touch-canvas relative h-full w-full"
      onPointerDown={(event) => {
        pointerDownCoords.current = { x: event.clientX, y: event.clientY }
      }}
    >
      <Globe
        ref={globeRef}
        width={viewport.width}
        height={viewport.height}
        globeImageUrl={planetConfig.texture}
        showAtmosphere={planetConfig.showAtmosphere}
        atmosphereColor={planetConfig.atmosphereColor}
        atmosphereAltitude={planetConfig.atmosphereAltitude}
        backgroundColor="rgba(0,0,0,0)"
        backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
        onZoom={(pov) => {
          if (isTravelingRef.current) return
          const isFar = pov.altitude > planetConfig.menuThreshold
          if (isFar !== isMenuVisibleRef.current) {
            isMenuVisibleRef.current = isFar
            setShowPlanetMenu(isFar)
          }
        }}
        polygonsData={currentPlanet === 'Earth' ? countries.features : []}
        polygonAltitude={0.01}
        polygonCapColor={transparentPolygonCap}
        polygonSideColor={polygonSide}
        polygonStrokeColor={polygonStroke}
        onPolygonClick={(polygon, event) => {
          if (isTravelingRef.current) return
          const distance = Math.hypot(
            event.clientX - pointerDownCoords.current.x,
            event.clientY - pointerDownCoords.current.y,
          )
          if (distance > 5) {
            return
          }
          const props = (polygon as CountryFeature).properties
          setFocusPoint(null)
          selectCountry(props?.ISO3 || props?.ADMIN || '', props ?? null)
          setViewMode('2D')
        }}
      />

      {/* Boton discreto de Navegacion Orbital */}
      <button
        type="button"
        aria-label="Abrir navegación del Sistema Solar"
        aria-expanded={showPlanetMenu}
        onClick={() => {
          const next = !showPlanetMenu
          isMenuVisibleRef.current = next
          setShowPlanetMenu(next)
        }}
        className="fixed bottom-20 left-3 z-20 flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-slate-900/85 px-3 py-2 text-xs font-medium text-cyan-200 shadow-lg backdrop-blur-md transition hover:border-cyan-400/60 hover:bg-cyan-500/15 sm:bottom-6 sm:left-6"
      >
        <Orbit className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
        <span className="hidden sm:inline">Sistema Solar</span>
      </button>

      <AnimatePresence>
        {isFlashing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.75, ease: 'easeOut' } }}
            className="pointer-events-none absolute inset-0 z-30 bg-cyan-100 mix-blend-screen"
            style={{ boxShadow: 'inset 0 0 150px rgba(255,255,255,1)' }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPlanetMenu && (
          <motion.div
            role="dialog"
            aria-label="Navegación Orbital del Sistema Solar"
            initial={{ opacity: 0, scale: 0.85, y: -20, x: '-50%' }}
            animate={{ opacity: 1, scale: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, scale: 0.85, y: -20, x: '-50%' }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="absolute top-20 left-1/2 z-30 w-[min(92vw,28rem)] rounded-2xl border border-cyan-500/25 bg-slate-900/92 p-5 text-white shadow-[0_0_30px_rgba(34,211,238,0.16)] backdrop-blur-md sm:top-1/4"
          >
            <p className="mb-4 bg-gradient-to-r from-cyan-300 to-blue-500 bg-clip-text text-center text-xs font-bold uppercase tracking-widest text-transparent">
              Navegación Orbital · Sistema Solar
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {(Object.keys(PLANETS_DATA) as PlanetKey[]).map((planet) => (
                <button
                  key={planet}
                  type="button"
                  onClick={() => handlePlanetTravel(planet)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-all duration-200 ${
                    currentPlanet === planet
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.25)]'
                      : 'border-transparent bg-slate-800/70 text-slate-300 hover:border-cyan-500/35 hover:bg-slate-700/70 hover:text-cyan-100'
                  }`}
                >
                  {PLANETS_DATA[planet].labelEs}
                </button>
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-slate-300">{planetConfig.info}</p>
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setShowPlanetMenu(false)
                  isMenuVisibleRef.current = false
                  openPanel('DETAIL')
                }}
                className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                Abrir ficha NASA de {planetConfig.labelEs}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default GlobeView
