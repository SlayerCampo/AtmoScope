import { AnimatePresence, motion } from 'framer-motion'
import { latLngBounds, type LatLngBounds, type Layer, type PathOptions } from 'leaflet'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import { useAppStore, type FocusPoint } from '../store/useAppStore'
import {
  fetchCountriesData,
  type CountryCollection,
  type RegionProperties,
} from '../services/mapData'

type FeatureLayer = Layer & {
  feature?: {
    properties?: RegionProperties
  }
  getBounds?: () => LatLngBounds
  eachLayer?: (callback: (layer: Layer) => void) => void
}

type MapControllerProps = {
  onZoomOut: (isZoomedOut: boolean) => void
}

function MapController({ onZoomOut }: MapControllerProps) {
  useMapEvents({
    zoom: (event) => {
      onZoomOut(event.target.getZoom() <= 2.5)
    },
  })

  return null
}

function MapEffects({
  geoData,
  selectedRegionData,
  selectedCountryCode,
  selectedContinentKey,
  selectionLevel,
  focusPoint,
}: {
  geoData: CountryCollection | null
  selectedRegionData: RegionProperties | null
  selectedCountryCode: string | null
  selectedContinentKey: string | null
  selectionLevel: 'GLOBAL' | 'CONTINENT' | 'COUNTRY'
  focusPoint: FocusPoint | null
}) {
  const map = useMap()

  useEffect(() => {
    if (focusPoint) {
      map.flyTo([focusPoint.lat, focusPoint.lng], focusPoint.zoom ?? 6, {
        duration: 1.4,
      })
      return
    }

    if (!geoData || selectionLevel === 'GLOBAL') {
      return
    }

    const targetAdmin = selectedRegionData?.ADMIN
    const targetIso3 = selectedCountryCode || selectedRegionData?.ISO3
    const targetContinent = selectedContinentKey || selectedRegionData?.CONTINENT_GEOJSON
    const bounds = latLngBounds([])

    map.eachLayer((layer) => {
      const group = layer as FeatureLayer
      if (!group.eachLayer) {
        return
      }

      group.eachLayer((featureLayer) => {
        const countryLayer = featureLayer as FeatureLayer
        const properties = countryLayer.feature?.properties
        const isMatch =
          selectionLevel === 'COUNTRY'
            ? Boolean(
                (targetIso3 && properties?.ISO3 === targetIso3) ||
                  (targetAdmin && properties?.ADMIN === targetAdmin),
              )
            : Boolean(targetContinent && properties?.CONTINENT_GEOJSON === targetContinent)

        if (isMatch && countryLayer.getBounds) {
          bounds.extend(countryLayer.getBounds())
        }
      })
    })

    if (bounds.isValid()) {
      map.flyToBounds(bounds, {
        duration: 1.35,
        padding: [60, 60],
      })
    }
  }, [
    geoData,
    map,
    selectedRegionData,
    selectedCountryCode,
    selectedContinentKey,
    selectionLevel,
    focusPoint,
  ])

  return null
}

function FlatMapView() {
  const setViewMode = useAppStore((state) => state.setViewMode)
  const selectedRegionData = useAppStore((state) => state.selectedRegionData)
  const selectedCountryCode = useAppStore((state) => state.selectedCountryCode)
  const selectedContinentKey = useAppStore((state) => state.selectedContinentKey)
  const selectionLevel = useAppStore((state) => state.selectionLevel)
  const focusPoint = useAppStore((state) => state.focusPoint)
  const setFocusPoint = useAppStore((state) => state.setFocusPoint)
  const selectCountry = useAppStore((state) => state.selectCountry)
  const selectContinent = useAppStore((state) => state.selectContinent)

  const selectionLevelRef = useRef(selectionLevel)
  const selectedContinentRef = useRef(selectedContinentKey)
  const [geoData, setGeoData] = useState<CountryCollection | null>(null)
  const [showExitButton, setShowExitButton] = useState(false)

  useEffect(() => {
    selectionLevelRef.current = selectionLevel
    selectedContinentRef.current = selectedContinentKey
  }, [selectionLevel, selectedContinentKey])

  useEffect(() => {
    fetchCountriesData()
      .then(setGeoData)
      .catch((error: unknown) => {
        console.error('Unable to load map borders', error)
      })
  }, [])

  return (
    <div className="map-touch-canvas relative h-full w-full bg-slate-950">
      <MapContainer
        center={[20, 0]}
        zoom={3.5}
        minZoom={1.5}
        maxZoom={12}
        zoomControl={false}
        attributionControl={false}
        className="relative z-10 h-screen w-full bg-slate-950"
        maxBounds={[
          [-90, -180],
          [90, 180],
        ]}
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          keepBuffer={4}
        />
        {geoData && (
          <GeoJSON
            data={geoData}
            style={(feature) => {
              const properties = feature?.properties as RegionProperties | undefined
              const isSelectedCountry =
                selectionLevel === 'COUNTRY' &&
                Boolean(
                  (selectedCountryCode && properties?.ISO3 === selectedCountryCode) ||
                    (selectedRegionData?.ADMIN && properties?.ADMIN === selectedRegionData.ADMIN),
                )
              const isSelectedContinent =
                selectionLevel === 'CONTINENT' &&
                Boolean(
                  selectedContinentKey &&
                    properties?.CONTINENT_GEOJSON === selectedContinentKey,
                )

              if (isSelectedCountry || isSelectedContinent) {
                return {
                  color: '#00ffff',
                  weight: 2.2,
                  fillColor: '#06b6d4',
                  fillOpacity: 0.14,
                } as PathOptions
              }

              return {
                color: 'rgba(255,255,255,0.14)',
                weight: 1,
                fillColor: 'transparent',
                fillOpacity: 0,
              }
            }}
            onEachFeature={(feature, layer) => {
              const props = feature.properties as RegionProperties | undefined
              layer.on('click', () => {
                if (!props) return
                setFocusPoint(null)
                // Si ya estamos en el mismo continente o en nivel pais, seleccionamos directamente el pais
                if (
                  selectionLevelRef.current === 'COUNTRY' ||
                  (selectionLevelRef.current === 'CONTINENT' &&
                    selectedContinentRef.current === props.CONTINENT_GEOJSON)
                ) {
                  selectCountry(props.ISO3 || props.ADMIN, props)
                } else {
                  selectContinent(props.CONTINENT_GEOJSON, props)
                }
              })
              layer.on('dblclick', () => {
                if (!props) return
                setFocusPoint(null)
                selectCountry(props.ISO3 || props.ADMIN, props)
              })
            }}
          />
        )}

        {focusPoint && (
          <CircleMarker
            center={[focusPoint.lat, focusPoint.lng]}
            radius={9}
            pathOptions={{
              color: '#22d3ee',
              fillColor: '#06b6d4',
              fillOpacity: 0.55,
              weight: 2.5,
            }}
          >
            <Tooltip permanent direction="top" offset={[0, -10]}>
              <span className="font-semibold text-slate-900">{focusPoint.label}</span>
            </Tooltip>
          </CircleMarker>
        )}

        <MapController onZoomOut={setShowExitButton} />
        <MapEffects
          geoData={geoData}
          selectedRegionData={selectedRegionData}
          selectedCountryCode={selectedCountryCode}
          selectedContinentKey={selectedContinentKey}
          selectionLevel={selectionLevel}
          focusPoint={focusPoint}
        />
      </MapContainer>

      {focusPoint && (
        <button
          type="button"
          onClick={() => setFocusPoint(null)}
          className="fixed top-20 left-4 z-30 flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-cyan-200 shadow-lg backdrop-blur-md transition hover:bg-cyan-500/20 sm:left-6"
        >
          <span>Marcador: {focusPoint.label}</span>
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      <AnimatePresence>
        {showExitButton && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 16, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 16, x: '-50%' }}
            onClick={() => setViewMode('3D')}
            className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-blue-400 bg-blue-600/85 px-6 py-2.5 text-xs font-bold text-white shadow-[0_0_30px_rgba(0,150,255,0.6)] backdrop-blur-lg transition-all hover:scale-105 hover:bg-blue-500/90 sm:bottom-24 sm:px-8 sm:py-3 sm:text-sm"
          >
            Volver a Órbita (3D)
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

export default FlatMapView
