-- ============================================================================
-- PROYECTO: ATMOSCOPE - ENTREGA FINAL (GESTION DE LA INFORMACION)
-- ARCHIVO: 03_seed_curado.sql
-- DESCRIPCION: Semilla base autonoma con datos del Momento 2 preservados,
--              26 paises prioritarios, capitales y hotspots ambientales,
--              24 eventos historicos (positivos y negativos), 9 astros del
--              Sistema Solar y 8 Easter Eggs cientificos.
-- ============================================================================

SET client_encoding = 'UTF8';

-- 1. Continentes (7 regiones 1:1 con Natural Earth)
INSERT INTO continente (id_continente, codigo_iso, nombre_continente, nombre_geojson, descripcion_climatica) VALUES
    (1, 'NA', 'América del Norte', 'North America', 'Incluye Norteamérica, Centroamérica y el Caribe; abarca desde tundra ártica hasta selvas tropicales y alta exposición a huracanes atlánticos.'),
    (2, 'SA', 'América del Sur', 'South America', 'Alberga la cuenca amazónica, los Andes y la Patagonia; crítica como sumidero global de carbono y vulnerable a El Niño/La Niña.'),
    (3, 'EU', 'Europa', 'Europe', 'Región con fuerte reducción histórica de emisiones desde 1990 y rápida transición renovable, pero con acelerado calentamiento en el Ártico europeo y olas de calor mediterráneas.'),
    (4, 'AS', 'Asia', 'Asia', 'Mayor emisor actual por industrialización y población; concentra megaciudades con estrés hídrico, monzones intensificados y liderazgo mundial en capacidad solar instalada.'),
    (5, 'AF', 'África', 'Africa', 'Menor responsabilidad histórica en emisiones globales pero alta vulnerabilidad climática por desertificación en el Sahel, sequías y pérdida glaciar.'),
    (6, 'OC', 'Oceanía', 'Oceania', 'Compuesta por Australia y naciones insulares del Pacífico amenazadas directamente por la elevación del nivel del mar y el blanqueamiento coralino.'),
    (7, 'AN', 'Antártida', 'Antarctica', 'Regulador térmico planetario y archivo climático en núcleos de hielo milenarios; clave para monitorear el deshielo continental y la capa de ozono.')
ON CONFLICT (id_continente) DO NOTHING;

-- 2. Paises prioritarios (garantiza integridad referencial antes del ETL masivo)
INSERT INTO pais (
    codigo_pais, codigo_iso2, nombre_pais, nombre_geojson, id_continente,
    subregion, latitud_centro, longitud_centro, poblacion, area_km2, monitoreo_activo, es_pais_prioritario
) VALUES
    ('COL', 'CO', 'Colombia', 'Colombia', 2, 'América del Sur', 4.570900, -74.297300, 52215503, 1141748.00, TRUE, TRUE),
    ('MEX', 'MX', 'México', 'Mexico', 1, 'América Central', 23.634500, -102.552800, 128455567, 1964375.00, TRUE, TRUE),
    ('CRI', 'CR', 'Costa Rica', 'Costa Rica', 1, 'América Central', 9.748900, -83.753400, 5212173, 51100.00, TRUE, TRUE),
    ('BRA', 'BR', 'Brasil', 'Brazil', 2, 'América del Sur', -14.235000, -51.925300, 216422446, 8515767.00, TRUE, TRUE),
    ('CHL', 'CL', 'Chile', 'Chile', 2, 'América del Sur', -35.675100, -71.543000, 19629590, 756102.00, TRUE, TRUE),
    ('VEN', 'VE', 'Venezuela', 'Venezuela', 2, 'América del Sur', 6.423800, -66.589700, 28838499, 916445.00, TRUE, TRUE),
    ('USA', 'US', 'Estados Unidos', 'United States of America', 1, 'América del Norte', 37.090200, -95.712900, 334914895, 9372610.00, TRUE, TRUE),
    ('CAN', 'CA', 'Canadá', 'Canada', 1, 'América del Norte', 56.130400, -106.346800, 40097761, 9984670.00, TRUE, TRUE),
    ('GBR', 'GB', 'Reino Unido', 'United Kingdom', 3, 'Europa del Norte', 55.378100, -3.436000, 68350000, 242900.00, TRUE, TRUE),
    ('FRA', 'FR', 'Francia', 'France', 3, 'Europa Occidental', 46.227600, 2.213700, 68170228, 551695.00, TRUE, TRUE),
    ('DEU', 'DE', 'Alemania', 'Germany', 3, 'Europa Occidental', 51.165700, 10.451500, 84482267, 357114.00, TRUE, TRUE),
    ('NOR', 'NO', 'Noruega', 'Norway', 3, 'Europa del Norte', 60.472000, 8.468900, 5519594, 323802.00, TRUE, TRUE),
    ('ESP', 'ES', 'España', 'Spain', 3, 'Europa del Sur', 40.463700, -3.749200, 48373336, 505992.00, TRUE, TRUE),
    ('ISL', 'IS', 'Islandia', 'Iceland', 3, 'Europa del Norte', 64.963100, -19.020800, 393600, 103000.00, TRUE, TRUE),
    ('UKR', 'UA', 'Ucrania', 'Ukraine', 3, 'Europa del Este', 48.379400, 31.165600, 37000000, 603500.00, TRUE, TRUE),
    ('RUS', 'RU', 'Rusia', 'Russia', 3, 'Europa del Este', 61.524000, 105.318800, 143826130, 17098242.00, TRUE, TRUE),
    ('KAZ', 'KZ', 'Kazajistán', 'Kazakhstan', 4, 'Asia Central', 48.019600, 66.923700, 19900177, 2724900.00, TRUE, TRUE),
    ('TKM', 'TM', 'Turkmenistán', 'Turkmenistan', 4, 'Asia Central', 38.969700, 59.556300, 6516100, 488100.00, TRUE, TRUE),
    ('CHN', 'CN', 'China', 'China', 4, 'Asia Oriental', 35.861700, 104.195400, 1410710000, 9706961.00, TRUE, TRUE),
    ('JPN', 'JP', 'Japón', 'Japan', 4, 'Asia Oriental', 36.204800, 138.252900, 124516650, 377930.00, TRUE, TRUE),
    ('IND', 'IN', 'India', 'India', 4, 'Asia del Sur', 20.593700, 78.962900, 1428627663, 3287590.00, TRUE, TRUE),
    ('IDN', 'ID', 'Indonesia', 'Indonesia', 4, 'Sudeste Asiático', -0.789300, 113.921300, 277534122, 1904569.00, TRUE, TRUE),
    ('MHL', 'MH', 'Islas Marshall', 'Marshall Islands', 6, 'Micronesia', 7.131500, 171.184500, 41996, 181.00, TRUE, TRUE),
    ('EGY', 'EG', 'Egipto', 'Egypt', 5, 'África del Norte', 26.820600, 30.802500, 112716598, 1002450.00, TRUE, TRUE),
    ('KEN', 'KE', 'Kenia', 'Kenya', 5, 'África Oriental', -0.023600, 37.906200, 55100586, 580367.00, TRUE, TRUE),
    ('AUS', 'AU', 'Australia', 'Australia', 6, 'Australia y Nueva Zelanda', -25.274400, 133.775100, 26638544, 7692024.00, TRUE, TRUE),
    ('ATA', 'AQ', 'Antártida', 'Antarctica', 7, 'Antártida', -75.250973, -0.071389, 1000, 14000000.00, TRUE, TRUE)
ON CONFLICT (codigo_pais) DO NOTHING;

-- 3. Capitales y zonas ambientales clave (ciudad_zona)
INSERT INTO ciudad_zona (
    id_zona, codigo_pais, nombre_zona, tipo_zona, es_capital, latitud, longitud, poblacion_aprox, clima_predominante, descripcion
) VALUES
    (1,  'COL', 'Bogotá', 'CAPITAL', TRUE, 4.711000, -74.072100, 7900000, 'Frío de montaña tropical', 'Capital andina a 2.640 m s. n. m.; sensible a inversión térmica e incendios forestales regionales.'),
    (2,  'COL', 'Amazonía Colombiana', 'HOTSPOT_AMBIENTAL', FALSE, -1.500000, -72.000000, 450000, 'Ecuatorial húmedo', 'Frente estratégico de biodiversidad y páramos conectados al arco de deforestación amazónico.'),
    (3,  'MEX', 'Ciudad de México', 'CAPITAL', TRUE, 19.432600, -99.133200, 9209944, 'Templado subhúmedo de altura', 'Megaciudad en cuenca cerrada con alta concentración histórica de ozono y partículas finas.'),
    (4,  'CRI', 'San José y Monteverde', 'CAPITAL', TRUE, 9.928100, -84.090700, 1540000, 'Tropical de altitud', 'Núcleo de políticas de pago por servicios ambientales y recuperación boscosa nacional.'),
    (5,  'BRA', 'Brasilia', 'CAPITAL', TRUE, -15.797500, -47.891900, 2817068, 'Tropical de sabana', 'Capital planificada en el bioma del Cerrado, zona clave de presión agroindustrial.'),
    (6,  'BRA', 'Cuenca Amazónica (Manaus)', 'HOTSPOT_AMBIENTAL', FALSE, -3.119000, -60.021700, 2063547, 'Ecuatorial lluvioso', 'Mayor sumidero terrestre de carbono del planeta y regulador de lluvias continentales.'),
    (7,  'USA', 'Washington D.C.', 'CAPITAL', TRUE, 38.907200, -77.036900, 678972, 'Subtropical húmedo', 'Sede de las principales agencias climáticas federales (NOAA, EPA, NASA).'),
    (8,  'USA', 'Observatorio Mauna Loa (Hawái)', 'ESTACION_CIENTIFICA', FALSE, 19.536200, -155.576300, 200000, 'Volcánico oceánico de altura', 'Estación de referencia mundial donde Charles Keeling inició en 1958 la medición continua de CO2.'),
    (9,  'USA', 'Golfo de México (Macondo)', 'HOTSPOT_AMBIENTAL', FALSE, 28.738100, -88.365900, 0, 'Marino subtropical', 'Escenario del mayor derrame petrolero marino accidental en EE.UU. (Deepwater Horizon, 2010).'),
    (10, 'GBR', 'Londres', 'CAPITAL', TRUE, 51.507200, -0.127600, 8982000, 'Oceánico templado', 'Referente histórico tras la Gran Niebla de 1952 y la promulgación de la Clean Air Act.'),
    (11, 'FRA', 'París', 'CAPITAL', TRUE, 48.856600, 2.352200, 2102650, 'Oceánico degradado', 'Sede de la COP21 donde se firmó el Acuerdo de París de 2015 para limitar el calentamiento global.'),
    (12, 'DEU', 'Berlín', 'CAPITAL', TRUE, 52.520000, 13.405000, 3755251, 'Continental húmedo', 'Centro de la transición energética europea (Energiewende) y monitoreo urbano limpio.'),
    (13, 'UKR', 'Zona de Exclusión de Chernóbil', 'HOTSPOT_AMBIENTAL', FALSE, 51.389000, 30.099000, 0, 'Continental templado', 'Área contaminada tras el accidente nuclear de 1986; hoy laboratorio ecológico de sucesión natural.'),
    (14, 'RUS', 'Norilsk (Ártico Siberiano)', 'ZONA_INDUSTRIAL', FALSE, 69.355800, 88.189300, 175000, 'Subártico extremo', 'Uno de los polos metalúrgicos con mayores emisiones puntuales de dióxido de azufre y deshielo de permafrost.'),
    (15, 'KAZ', 'Cuenca del Mar de Aral', 'HOTSPOT_AMBIENTAL', FALSE, 45.000000, 59.900000, 50000, 'Árido continental', 'Antiguo cuarto lago más grande del mundo, reducido drásticamente por desvío agrícola de ríos.'),
    (16, 'CHN', 'Pekín', 'CAPITAL', TRUE, 39.904200, 116.407400, 21843000, 'Continental monzónico', 'Referente de transición desde crisis extremas de PM2.5 hacia controles estrictos y electrificación.'),
    (17, 'CHN', 'Meseta de Loess', 'HOTSPOT_AMBIENTAL', FALSE, 36.500000, 109.500000, 50000000, 'Semiárido templado', 'Ejemplo emblemático de restauración ecológica a gran escala contra erosión y desertificación.'),
    (18, 'JPN', 'Tokio', 'CAPITAL', TRUE, 35.676200, 139.650300, 14094034, 'Subtropical húmedo', 'Metrópoli costera con estrictas normas de calidad atmosférica y gestión sísmica.'),
    (19, 'JPN', 'Fukushima Daiichi', 'HOTSPOT_AMBIENTAL', FALSE, 37.421100, 141.032800, 0, 'Oceánico templado', 'Zona del accidente nuclear de 2011 provocado por el terremoto y tsunami de Tohoku.'),
    (20, 'IND', 'Nueva Delhi', 'CAPITAL', TRUE, 28.613900, 77.209000, 32941000, 'Semiárido cálido', 'Capital con episodios invernales severos de material particulado PM2.5 y PM10.'),
    (21, 'IND', 'Bhopal', 'ZONA_INDUSTRIAL', FALSE, 23.259900, 77.412600, 1883381, 'Subtropical seco', 'Escenario del peor desastre químico industrial de la historia en diciembre de 1984.'),
    (22, 'MHL', 'Atolón Bikini', 'HOTSPOT_AMBIENTAL', FALSE, 11.588600, 165.383300, 0, 'Tropical marino', 'Atolón del Pacífico usado para 23 ensayos nucleares estadounidenses entre 1946 y 1958.'),
    (23, 'EGY', 'El Cairo', 'CAPITAL', TRUE, 30.044400, 31.235700, 10230350, 'Desértico cálido', 'Mega-urbe árida expuesta a tormentas de polvo mineral, ozono e islas de calor.'),
    (24, 'KEN', 'Nairobi', 'CAPITAL', TRUE, -1.292100, 36.821900, 4397073, 'Subtropical de tierras altas', 'Sede del Programa de las Naciones Unidas para el Medio Ambiente (PNUMA).'),
    (25, 'AUS', 'Canberra', 'CAPITAL', TRUE, -35.280900, 149.130000, 456692, 'Oceánico seco', 'Capital australiana afectada por humo de megaincendios forestales durante el Verano Negro.'),
    (26, 'AUS', 'Gran Barrera de Coral', 'HOTSPOT_AMBIENTAL', FALSE, -18.287100, 147.699200, 0, 'Marino tropical', 'Mayor sistema coralino del mundo, sometido a eventos masivos de blanqueamiento térmico.'),
    (27, 'ATA', 'Estación Vostok', 'ESTACION_CIENTIFICA', FALSE, -78.464500, 106.837300, 25, 'Polar glacial extremo', 'Donde se perforaron núcleos de hielo de hasta 420.000 años que revelaron la relación CO2-clima.'),
    (28, 'NOR', 'Oslo', 'CAPITAL', TRUE, 59.913900, 10.752200, 709037, 'Continental boreal', 'Capital líder mundial en electrificación del transporte y calefacción limpia.'),
    (29, 'ESP', 'Madrid', 'CAPITAL', TRUE, 40.416800, -3.703800, 3332035, 'Mediterráneo continental', 'Urbe del sur de Europa expuesta a olas de calor crecientes y episodios de ozono estival.'),
    (30, 'CHL', 'Santiago', 'CAPITAL', TRUE, -33.448900, -70.669300, 6257516, 'Mediterráneo semiárido', 'Ciudad en valle cordillerano con fuerte inversión térmica invernal.'),
    (31, 'ISL', 'Reikiavik', 'CAPITAL', TRUE, 64.146600, -21.942600, 139875, 'Subpolar oceánico', 'Capital abastecida prácticamente al 100% por energía geotérmica e hidroeléctrica.')
ON CONFLICT (id_zona) DO NOTHING;

SELECT setval(pg_get_serial_sequence('ciudad_zona', 'id_zona'), (SELECT MAX(id_zona) FROM ciudad_zona));

-- 4. Estaciones y puntos de monitoreo (6 del Momento 2 + 12 globales sincronizables)
INSERT INTO estacion (
    id_estacion, nombre_estacion, codigo_pais, id_zona, latitud, longitud, tipo_fuente, estado_operativo, es_sincronizable_live
) VALUES
    ('COLBOG001', 'Bogota Centro', 'COL', 1, 4.711000, -74.072100, 'ESTACION_FISICA', 'ACTIVA', TRUE),
    ('COLMED001', 'Medellin Poblado', 'COL', NULL, 6.208800, -75.569700, 'ESTACION_FISICA', 'ACTIVA', TRUE),
    ('MEXCDMX01', 'CDMX Reforma', 'MEX', 3, 19.432600, -99.133200, 'ESTACION_FISICA', 'MANTENIMIENTO', TRUE),
    ('JPTYO001',  'Tokyo Shinjuku', 'JPN', 18, 35.693800, 139.703400, 'ESTACION_FISICA', 'ACTIVA', TRUE),
    ('CHNBEI001', 'Beijing Chaoyang', 'CHN', 16, 39.921900, 116.443600, 'ESTACION_FISICA', 'ACTIVA', TRUE),
    ('DEUBER001', 'Berlin Mitte', 'DEU', 12, 52.520000, 13.405000, 'ESTACION_FISICA', 'ACTIVA', TRUE),
    ('USANYC001', 'Nueva York CAMS', 'USA', 7, 40.712800, -74.006000, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('USAMLO001', 'Mauna Loa Observatory', 'USA', 8, 19.536200, -155.576300, 'OBSERVATORIO_ATMOSFERICO', 'ACTIVA', TRUE),
    ('GBRLON001', 'Londres CAMS', 'GBR', 10, 51.507200, -0.127600, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('FRAPAR001', 'París CAMS', 'FRA', 11, 48.856600, 2.352200, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('ESPMAD001', 'Madrid CAMS', 'ESP', 29, 40.416800, -3.703800, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('NOROSL001', 'Oslo CAMS', 'NOR', 28, 59.913900, 10.752200, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('INDDEL001', 'Nueva Delhi CAMS', 'IND', 20, 28.613900, 77.209000, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('EGYCAI001', 'El Cairo CAMS', 'EGY', 23, 30.044400, 31.235700, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('KENNBO001', 'Nairobi CAMS', 'KEN', 24, -1.292100, 36.821900, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('BRABSB001', 'Brasilia CAMS', 'BRA', 5, -15.797500, -47.891900, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('CHLSCL001', 'Santiago CAMS', 'CHL', 30, -33.448900, -70.669300, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE),
    ('AUSCAN001', 'Canberra CAMS', 'AUS', 25, -35.280900, 149.130000, 'MODELO_SATELITAL_CAMS', 'ACTIVA', TRUE)
ON CONFLICT (id_estacion) DO NOTHING;

-- 5. Contaminantes OMS
INSERT INTO contaminante (id_contaminante, codigo_contaminante, nombre_contaminante, unidad_medida, limite_peligroso_oms, descripcion_salud) VALUES
    (1, 'PM2_5', 'PM2.5', 'ug/m3', 35.00, 'Partículas finas inhalables menores a 2.5 micrómetros; penetran al torrente sanguíneo.'),
    (2, 'PM10',  'PM10',  'ug/m3', 50.00, 'Material particulado grueso asociado a polvo mineral, obras y combustión.'),
    (3, 'O3',    'O3',    'ug/m3', 100.00, 'Ozono troposférico formado por radiación solar sobre óxidos de nitrógeno y COV.'),
    (4, 'NO2',   'NO2',   'ug/m3', 40.00, 'Dióxido de nitrógeno emitido principalmente por tráfico vehicular y centrales térmicas.'),
    (5, 'SO2',   'SO2',   'ug/m3', 20.00, 'Dióxido de azufre ligado a quema de carbón, refinerías y fundiciones metalúrgicas.'),
    (6, 'CO',    'CO',    'ug/m3', 4000.00, 'Monóxido de carbono producto de combustión incompleta de combustibles fósiles y biomasa.')
ON CONFLICT (id_contaminante) DO NOTHING;

-- 6. Registros semilla originales del Momento 2 (20 filas)
INSERT INTO registro_calidad (id_estacion, id_contaminante, fecha_hora, valor_medido, origen_registro) VALUES
    ('COLBOG001', 1, '2026-09-29 08:00:00+00', 42.80, 'SEMILLA_ACADEMICA'),
    ('COLBOG001', 2, '2026-09-29 08:00:00+00', 68.40, 'SEMILLA_ACADEMICA'),
    ('COLBOG001', 1, '2026-09-29 16:00:00+00', 31.20, 'SEMILLA_ACADEMICA'),
    ('COLBOG001', 4, '2026-09-29 18:00:00+00', 45.10, 'SEMILLA_ACADEMICA'),
    ('COLMED001', 1, '2026-09-29 08:00:00+00', 28.60, 'SEMILLA_ACADEMICA'),
    ('COLMED001', 2, '2026-09-29 08:00:00+00', 45.90, 'SEMILLA_ACADEMICA'),
    ('COLMED001', 1, '2026-09-29 16:00:00+00', 39.70, 'SEMILLA_ACADEMICA'),
    ('MEXCDMX01', 1, '2026-09-29 09:00:00+00', 52.30, 'SEMILLA_ACADEMICA'),
    ('MEXCDMX01', 3, '2026-09-29 14:00:00+00', 115.40, 'SEMILLA_ACADEMICA'),
    ('JPTYO001',  1, '2026-09-29 09:00:00+00', 18.40, 'SEMILLA_ACADEMICA'),
    ('JPTYO001',  2, '2026-09-29 09:00:00+00', 32.10, 'SEMILLA_ACADEMICA'),
    ('JPTYO001',  1, '2026-09-29 18:00:00+00', 22.80, 'SEMILLA_ACADEMICA'),
    ('CHNBEI001', 1, '2026-09-29 09:00:00+00', 76.50, 'SEMILLA_ACADEMICA'),
    ('CHNBEI001', 2, '2026-09-29 09:00:00+00', 124.30, 'SEMILLA_ACADEMICA'),
    ('CHNBEI001', 1, '2026-09-29 18:00:00+00', 68.90, 'SEMILLA_ACADEMICA'),
    ('CHNBEI001', 5, '2026-09-29 20:00:00+00', 29.50, 'SEMILLA_ACADEMICA'),
    ('DEUBER001', 1, '2026-09-29 10:00:00+00', 11.60, 'SEMILLA_ACADEMICA'),
    ('DEUBER001', 2, '2026-09-29 10:00:00+00', 24.80, 'SEMILLA_ACADEMICA'),
    ('COLBOG001', 1, '2026-09-30 08:00:00+00', 47.10, 'SEMILLA_ACADEMICA'),
    ('CHNBEI001', 2, '2026-09-30 08:00:00+00', 137.60, 'SEMILLA_ACADEMICA')
ON CONFLICT (id_estacion, id_contaminante, fecha_hora) DO NOTHING;

-- 7. Catalogo de indicadores climaticos
INSERT INTO indicador_climatico (
    id_indicador, codigo_indicador, nombre_indicador, unidad_medida, regla_agregacion_continental, fuente_oficial, descripcion
) VALUES
    (1, 'CO2_ANUAL_MT', 'Emisiones Anuales de CO2', 'Mt CO2', 'SUMA', 'Our World in Data / Global Carbon Project', 'Emisiones territoriales anuales de dióxido de carbono por combustibles fósiles y cemento.'),
    (2, 'CO2_PER_CAPITA_T', 'Emisiones de CO2 per Cápita', 't CO2/hab', 'PONDERADO_POBLACION', 'Our World in Data / Global Carbon Project', 'Promedio anual de dióxido de carbono emitido por habitante.'),
    (3, 'GHG_TOTAL_MT', 'Gases de Efecto Invernadero Totales', 'Mt CO2e', 'SUMA', 'Our World in Data / Climate Watch', 'Total anual de gases de efecto invernadero equivalentes incluyendo uso del suelo.'),
    (4, 'TEMP_CAMBIO_GHG_C', 'Contribución al Calentamiento por GEI', '°C', 'SUMA', 'Our World in Data / Jones et al.', 'Contribución acumulada de las emisiones del país/mundo al incremento térmico global.'),
    (5, 'ENERGIA_RENOVABLE_PCT', 'Consumo de Energía Renovable', '%', 'PONDERADO_POBLACION', 'Banco Mundial / IEA', 'Porcentaje del consumo final total de energía proveniente de fuentes renovables.'),
    (6, 'BOSQUE_PCT', 'Cobertura Forestal Nacional', '% área terrestre', 'PONDERADO_AREA', 'Banco Mundial / FAO', 'Porcentaje de superficie terrestre nacional cubierta por bosques naturales o plantados.'),
    (7, 'TEMP_ANOMALIA_GLOBAL_C', 'Anomalía de Temperatura Global', '°C vs 1951-1980', 'SOLO_GLOBAL', 'NASA GISTEMP v4', 'Desviación media anual de la temperatura superficial terrestre y oceánica global.'),
    (8, 'CO2_ATMOSFERICO_PPM', 'Concentración Atmosférica de CO2', 'ppm', 'SOLO_GLOBAL', 'NOAA GML - Mauna Loa', 'Media anual de partes por millón de CO2 medidas en el Observatorio de Mauna Loa.')
ON CONFLICT (id_indicador) DO NOTHING;

-- 8. Usuarios demo (6 originales del Momento 2) y suscripciones/comparaciones
INSERT INTO usuario (id_usuario, username, email, rol, fecha_creacion, es_usuario_demo) VALUES
    (1, 'SlayerCampo', 'slayercampo@atmoscope.local', 'ADMIN', '2026-09-01', TRUE),
    (2, 'ClimaAdmin', 'climaadmin@atmoscope.local', 'ADMIN', '2026-09-05', TRUE),
    (3, 'DraElenaVargas', 'evargas@institutoambiental.org', 'INVESTIGADOR', '2026-09-10', TRUE),
    (4, 'CarlosAnalista', 'cmendoza@datosclima.co', 'ANALISTA', '2026-09-12', TRUE),
    (5, 'LauraCiudadana', 'laura.gomez@correo.com', 'CIUDADANO', '2026-09-15', TRUE),
    (6, 'PedroObservador', 'pedro.ruiz@correo.com', 'CIUDADANO', '2026-09-20', TRUE)
ON CONFLICT (id_usuario) DO NOTHING;

SELECT setval(pg_get_serial_sequence('usuario', 'id_usuario'), (SELECT MAX(id_usuario) FROM usuario));

INSERT INTO usuario_estacion (id_usuario, id_estacion, fecha_agregado, notificaciones_activas, es_semilla_base) VALUES
    (1, 'COLBOG001', '2026-09-01 14:30:00+00', TRUE, TRUE),
    (1, 'CHNBEI001', '2026-09-02 09:15:00+00', TRUE, TRUE),
    (2, 'JPTYO001',  '2026-09-05 11:00:00+00', TRUE, TRUE),
    (3, 'COLMED001', '2026-09-11 08:20:00+00', TRUE, TRUE),
    (3, 'MEXCDMX01', '2026-09-11 08:25:00+00', FALSE, TRUE),
    (4, 'DEUBER001', '2026-09-14 16:45:00+00', TRUE, TRUE)
ON CONFLICT (id_usuario, id_estacion) DO NOTHING;

INSERT INTO comparacion_guardada (
    id_comparacion, id_usuario, titulo_comparacion, tipo_comparacion, entidad_a, entidad_b, id_indicador, anio_inicio, anio_fin, es_semilla_base
) VALUES
    (1, 1, 'Colombia vs China: CO2 per Cápita', 'PAIS_VS_PAIS', 'COL', 'CHN', 2, 1990, 2023, TRUE),
    (2, 3, 'Costa Rica vs Alemania: Energía Renovable', 'PAIS_VS_PAIS', 'CRI', 'DEU', 5, 1990, 2022, TRUE),
    (3, 4, 'Tierra vs Venus: Efecto Invernadero', 'PLANETA_VS_PLANETA', 'Earth', 'Venus', NULL, NULL, NULL, TRUE)
ON CONFLICT (id_comparacion) DO NOTHING;

SELECT setval(pg_get_serial_sequence('comparacion_guardada', 'id_comparacion'), (SELECT MAX(id_comparacion) FROM comparacion_guardada));

-- 9. Categorias de eventos historicos
INSERT INTO categoria_evento (id_categoria, codigo_categoria, nombre_categoria, color_hex) VALUES
    (1, 'DESASTRE_NATURAL', 'Desastre Natural o Climático', '#F59E0B'),
    (2, 'ACCIDENTE_INDUSTRIAL', 'Accidente Industrial / Nuclear', '#EF4444'),
    (3, 'EXPERIMENTO_HUMANO', 'Experimento o Intervención Humana', '#A855F7'),
    (4, 'DESCUBRIMIENTO_CIENTIFICO', 'Descubrimiento Científico', '#06B6D4'),
    (5, 'POLITICA_TRATADO', 'Política Pública o Tratado Global', '#10B981'),
    (6, 'RESTAURACION_ECOLOGICA', 'Restauración Ecológica Exitosa', '#22C55E')
ON CONFLICT (id_categoria) DO NOTHING;

-- 10. Eventos historicos curados (24 hitos reales globales, nacionales y zonales)
INSERT INTO evento_historico (
    slug, ambito, codigo_pais, id_zona, id_categoria, tipo_impacto, anio_inicio, anio_fin,
    titulo, resumen, estado_antes, estado_despues, severidad_o_magnitud, latitud, longitud, fuente_referencia
) VALUES
    -- 8 Hitos Globales (ambito = 'GLOBAL', codigo_pais = NULL, id_zona = NULL)
    (
        'global-tambora-1815', 'GLOBAL', NULL, NULL, 1, 'NEGATIVO', 1815, 1817,
        'Erupción del Monte Tambora ("Año sin Verano")',
        'La mayor erupción volcánica registrada en tiempos modernos inyectó decenas de millones de toneladas de aerosoles de sulfato a la estratosfera.',
        'Clima templado estable tras la fase tardía de la Pequeña Edad de Hielo.',
        'Enfriamiento global estimado de 0.4–0.7 °C en 1816, pérdida de cosechas en Europa y Norteamérica y alteración temporal de monzones.',
        9, -8.250000, 118.000000, 'NASA Earth Observatory / Smithsonian GVP'
    ),
    (
        'global-tyndall-1859', 'GLOBAL', NULL, NULL, 4, 'POSITIVO', 1859, 1896,
        'Descubrimiento de la Absorción Térmica por Gases (Tyndall y Arrhenius)',
        'John Tyndall demostró experimentalmente que el CO2 y el vapor de agua atrapan radiación infrarroja; Svante Arrhenius cuantificó en 1896 la sensibilidad climática al CO2.',
        'Se desconocía el mecanismo físico por el cual la atmósfera retenía calor planetario.',
        'Nacimiento de la ciencia climática moderna y modelado cuantitativo del efecto invernadero.',
        8, 51.509800, -0.142500, 'Royal Institution / Philosophical Magazine 1896'
    ),
    (
        'global-keeling-1958', 'GLOBAL', NULL, NULL, 4, 'POSITIVO', 1958, NULL,
        'Inicio de la Curva de Keeling en Mauna Loa',
        'Charles David Keeling comenzó la medición atmosférica continua de alta precisión del CO2 en Hawái (~315 ppm en 1958).',
        'No existía un registro continuo y estandarizado que probara la acumulación anual de CO2 en el aire.',
        'Evidencia empírica indiscutible del incremento sostenido del CO2 atmosférico (superando 420 ppm actualmente).',
        9, 19.536200, -155.576300, 'Scripps Institution of Oceanography / NOAA GML'
    ),
    (
        'global-montreal-1987', 'GLOBAL', NULL, NULL, 5, 'POSITIVO', 1987, NULL,
        'Protocolo de Montreal (Eliminación de CFC)',
        'Tratado internacional unánime para eliminar sustancias agotadoras de la capa de ozono tras el hallazgo del agujero antártico.',
        'Destrucción acelerada del ozono estratosférico y alto riesgo de radiación UV extrema hacia mediados del siglo XXI.',
        'Reducción superior al 98% en producción de CFC; la capa de ozono muestra recuperación progresiva proyectada hacia 2040–2066.',
        10, 45.501700, -73.567300, 'PNUMA / Secretaría del Ozono'
    ),
    (
        'global-ipcc-1988', 'GLOBAL', NULL, NULL, 5, 'POSITIVO', 1988, NULL,
        'Creación del IPCC (Panel Intergubernamental de Cambio Climático)',
        'La OMM y el PNUMA establecieron el organismo científico internacional para evaluar periódicamente la evidencia climática.',
        'Estudios climáticos dispersos sin síntesis internacional consensuada para políticas públicas.',
        'Seis ciclos de informes de evaluación que sustentaron los acuerdos climáticos globales y presupuestos de carbono.',
        8, 46.204400, 6.143200, 'IPCC / WMO'
    ),
    (
        'global-pinatubo-1991', 'GLOBAL', NULL, NULL, 1, 'NEGATIVO', 1991, 1993,
        'Erupción del Monte Pinatubo',
        'Erupción explosiva en Filipinas que liberó cerca de 20 millones de toneladas de dióxido de azufre a la estratosfera.',
        'Tendencia ascendente continua de la temperatura superficial global durante los años ochenta.',
        'Enfriamiento global temporal cercano a 0.5 °C durante 1992–1993, validando los modelos climáticos de aerosoles.',
        8, 15.142900, 120.349600, 'USGS / NASA Langley'
    ),
    (
        'global-kioto-1997', 'GLOBAL', NULL, NULL, 5, 'POSITIVO', 1997, 2012,
        'Protocolo de Kioto',
        'Primer tratado vinculante que fijó metas cuantificadas de reducción de gases de efecto invernadero para países industrializados.',
        'Ausencia de compromisos jurídicos de reducción de emisiones tras la Cumbre de Río de 1992.',
        'Creación de inventarios nacionales estandarizados y mecanismos de desarrollo limpio, aunque limitado a economías desarrolladas.',
        7, 35.011600, 135.768100, 'UNFCCC'
    ),
    (
        'global-paris-2015', 'GLOBAL', NULL, NULL, 5, 'POSITIVO', 2015, NULL,
        'Acuerdo de París (COP21)',
        'Pacto climático universal adoptado por 196 partes para limitar el calentamiento muy por debajo de 2 °C e intentar 1.5 °C.',
        'Trayectoria proyectada de emisiones hacia un calentamiento cercano a 3.5–4 °C para 2100.',
        'Despliegue acelerado de compromisos de carbono neutralidad (NDC) y caída masiva de costos en solar y eólica.',
        9, 48.856600, 2.352200, 'UNFCCC COP21'
    ),

    -- 16 Hitos Nacionales y Zonales (positivos, negativos y mixtos)
    (
        'col-amazonia-sentencia-2018', 'PAIS', 'COL', NULL, 5, 'POSITIVO', 2018, NULL,
        'Sentencia STC4360: Amazonía Colombiana Sujeto de Derechos',
        'La Corte Suprema de Justicia de Colombia reconoció a la Amazonía como entidad sujeto de derechos ante la deforestación.',
        'Aumento sostenido de alertas tempranas de tala e incendios en el arco amazónico colombiano.',
        'Obligación estatal de formular un Pacto Intergeneracional y monitoreo satelital fortalecido, con fluctuaciones anuales de tala.',
        8, 1.500000, -73.000000, 'Corte Suprema de Justicia de Colombia / IDEAM'
    ),
    (
        'col-paramos-ley-2018', 'PAIS', 'COL', NULL, 5, 'POSITIVO', 2018, NULL,
        'Ley de Protección y Delimitación de Páramos en Colombia',
        'Marco legal que prohíbe minería e hidrocarburos en ecosistemas de páramo, reguladores hídricos de más del 70% del agua del país.',
        'Conflictos socioambientales por expansión extractiva y agropecuaria sobre los 3.000 metros de altitud.',
        'Blindaje jurídico de más de 37 complejos de páramos y mayor conservación de carbono en suelos altoandinos.',
        8, 5.450000, -73.500000, 'Ley 1930 de 2018 / Instituto Humboldt'
    ),
    (
        'cri-reforestacion-1996', 'PAIS', 'CRI', NULL, 6, 'POSITIVO', 1996, NULL,
        'Pago por Servicios Ambientales y Reversión Forestal en Costa Rica',
        'Combinación de prohibición de cambio de uso de suelo forestal, impuestos a combustibles y pagos directos a propietarios por conservar bosque.',
        'Cobertura boscosa caída a cerca del 21–26% en la década de 1980 tras décadas de tala ganadera.',
        'Recuperación histórica hasta superar el 52–59% de cobertura forestal y matriz eléctrica >98% renovable.',
        9, 9.748900, -83.753400, 'FONAFIFO / Banco Mundial'
    ),
    (
        'bra-arcos-amazonia-2004', 'ZONA', 'BRA', 6, 5, 'MIXTO', 2004, NULL,
        'Plan PPCDAm y Oscilación de la Deforestación Amazónica',
        'Despliegue de monitoreo satelital en tiempo real (DETER) y áreas protegidas seguido de ciclos políticos de retroceso y nueva caída desde 2023.',
        'Pérdida anual superior a 27.000 km² en 2004 en la Amazonía brasileña.',
        'Reducción cercana al 80% entre 2004 y 2012, repunte entre 2019–2022 y nueva caída registrada desde 2023.',
        9, -3.119000, -60.021700, 'INPE / PRODES'
    ),
    (
        'usa-yellowstone-1995', 'PAIS', 'USA', NULL, 6, 'POSITIVO', 1995, NULL,
        'Reintroducción de Lobos y Cascada Trófica en Yellowstone',
        'Experimento ecológico de restauración al reintroducir lobos grises tras 70 años de ausencia en el parque nacional.',
        'Sobre-pastoreo de alces que degradaba sauces ribereños, afectaba castores y erosionaba márgenes de ríos.',
        'Regeneración de vegetación riparia, retorno de castores y estabilización física de cauces fluviales.',
        7, 44.428000, -110.588500, 'National Park Service / Ripple & Beschta'
    ),
    (
        'usa-deepwater-2010', 'ZONA', 'USA', 9, 2, 'NEGATIVO', 2010, 2010,
        'Derrame Petrolero Deepwater Horizon',
        'Explosión de plataforma submarina que liberó cerca de 4.9 millones de barriles de crudo durante 87 días en el Golfo de México.',
        'Ecosistemas pelágicos y marismas costeras del norte del Golfo sin contaminación aguda reciente por crudo masivo.',
        'Mortalidad de fauna marina, contaminación persistente de sedimentos profundos y reforma de regulación offshore.',
        9, 28.738100, -88.365900, 'NOAA / EPA'
    ),
    (
        'gbr-londres-smog-1952', 'ZONA', 'GBR', 10, 2, 'NEGATIVO', 1952, 1956,
        'Gran Niebla de Londres de 1952 y Clean Air Act',
        'Inversión térmica severa atrapó humo de carbón doméstico e industrial durante 5 días, causando miles de muertes respiratorias.',
        'Uso masivo e irrestricto de carbón bituminoso de baja calidad en calefacción urbana e industria.',
        'Impulsó la Clean Air Act de 1956, creando zonas libres de humo y la legislación moderna de calidad del aire.',
        9, 51.507200, -0.127600, 'UK Met Office / UK Parliament Archives'
    ),
    (
        'ukr-chernobil-1986', 'ZONA', 'UKR', 13, 2, 'NEGATIVO', 1986, NULL,
        'Accidente Nuclear de Chernóbil',
        'Explosión del reactor 4 durante una prueba de seguridad que dispersó isótopos radiactivos sobre gran parte de Europa.',
        'Región agrícola y forestal habitada alrededor de Prípiat en la cuenca del río Dniéper.',
        'Zona de exclusión de ~2.600 km²; décadas después, la ausencia humana permitió resurgir fauna silvestre pese a la radiación residual.',
        10, 51.389000, 30.099000, 'OIEA (IAEA) / UNSCEAR'
    ),
    (
        'kaz-mar-aral-1960', 'ZONA', 'KAZ', 15, 3, 'NEGATIVO', 1960, NULL,
        'Desecación del Mar de Aral por Desvío Hidrológico',
        'Desvío masivo de los ríos Amu Daria y Sir Daria para irrigación intensiva de algodón en Asia Central.',
        'Cuarto cuerpo lacustre interior más grande del mundo (~68.000 km²), con clima moderado y pesca próspera.',
        'Pérdida de >85% del volumen de agua, tormentas de polvo salino con pesticidas y calentamiento térmico local.',
        10, 45.000000, 59.900000, 'NASA Earth Observatory / PNUMA'
    ),
    (
        'chn-loess-1994', 'ZONA', 'CHN', 17, 6, 'POSITIVO', 1994, 2009,
        'Restauración Ecológica de la Meseta de Loess',
        'Programa masivo de terrazas, control de pastoreo y reforestación sobre una cuenca históricamente erosionada del río Amarillo.',
        'Paisaje árido de cárcavas severas, tormentas de polvo y altísima carga de sedimentos en el río Amarillo.',
        'Incremento significativo de cobertura vegetal, retención de suelo fértil y mejora del sustento agrícola rural.',
        8, 36.500000, 109.500000, 'Banco Mundial / Academia China de Ciencias'
    ),
    (
        'chn-beijing-aire-2013', 'ZONA', 'CHN', 16, 5, 'POSITIVO', 2013, NULL,
        'Plan de Acción de Aire Limpio en Pekín ("Guerra contra la Contaminación")',
        'Cierre o reconversión de calderas de carbón, restricción vehicular y despliegue masivo de buses eléctricos tras el "Airpocalypse" de 2013.',
        'Promedios anuales de PM2.5 cercanos a 89–90 ug/m3 en 2013 y frecuentes alertas rojas.',
        'Caída superior al 55% en PM2.5 promedio hacia 2022–2023 (~30–32 ug/m3), aunque persisten episodios estacionales.',
        8, 39.904200, 116.407400, 'UNEP / Beijing Municipal Ecology Bureau'
    ),
    (
        'jpn-fukushima-2011', 'ZONA', 'JPN', 19, 2, 'NEGATIVO', 2011, NULL,
        'Accidente Nuclear de Fukushima Daiichi',
        'Terremoto de magnitud 9.0 y tsunami de 15 m anegaron los sistemas de enfriamiento provocando fusión de núcleos en tres reactores.',
        'Alta participación nuclear en la matriz eléctrica japonesa con bajas emisiones directas de carbono.',
        'Evacuación regional, apagado temporal del parque nuclear japonés y repunte temporal de importación de gas y carbón.',
        9, 37.421100, 141.032800, 'IAEA / TEPCO'
    ),
    (
        'ind-bhopal-1984', 'ZONA', 'IND', 21, 2, 'NEGATIVO', 1984, 1984,
        'Desastre Químico de Bhopal',
        'Fuga nocturna de ~40 toneladas de isocianato de metilo desde una planta de pesticidas sobre población densa.',
        'Zona urbana industrial en rápido crecimiento sin protocolos de emergencia química comunitaria.',
        'Miles de víctimas inmediatas, secuelas crónicas y contaminación persistente de suelos y acuíferos locales.',
        10, 23.259900, 77.412600, 'OMS / Archivo Histórico Ambiental'
    ),
    (
        'mhl-bikini-1946', 'ZONA', 'MHL', 22, 3, 'NEGATIVO', 1946, 1958,
        'Pruebas Nucleares en el Atolón Bikini (Operación Crossroads y Castle Bravo)',
        '23 detonaciones nucleares atmosféricas y submarinas ejecutadas por EE.UU., incluida la bomba termonuclear Castle Bravo de 15 megatones.',
        'Atolón coralino habitado con laguna intacta y pesquerías tradicionales.',
        'Desplazamiento permanente de la población, cráteres submarinos y contaminación radiológica de suelos y cocos.',
        9, 11.588600, 165.383300, 'OIEA / Departamento de Energía EE.UU.'
    ),
    (
        'aus-coral-bleaching-2016', 'ZONA', 'AUS', 26, 1, 'NEGATIVO', 2016, NULL,
        'Blanqueamiento Masivo de la Gran Barrera de Coral',
        'Olas de calor marinas consecutivas (2016, 2017, 2020, 2022, 2024) provocaron pérdida de algas simbióticas en miles de kilómetros de arrecife.',
        'Ecosistema coralino con alta cobertura viva y capacidad de recuperación entre eventos aislados.',
        'Reducción de corales duros de crecimiento rápido y riesgo creciente si las anomalías térmicas oceánicas superan +1.5 °C.',
        9, -18.287100, 147.699200, 'AIMS / NOAA Coral Reef Watch'
    ),
    (
        'ata-vostok-1998', 'ZONA', 'ATA', 27, 4, 'POSITIVO', 1970, 1998,
        'Perforación Profunda de Núcleos de Hielo en Estación Vostok',
        'Misión científica ruso-francesa-estadounidense que extrajo un testigo de hielo de 3.623 metros reconstruyendo 420.000 años de atmósfera.',
        'Los registros instrumentales de clima cubrían menos de 150 años.',
        'Confirmación directa de la covariación entre CO2, metano y temperatura global durante cuatro ciclos glaciares.',
        9, -78.464500, 106.837300, 'Nature (Petit et al., 1999) / NOAA Paleoclimatology'
    )
ON CONFLICT (slug) DO NOTHING;

-- 11. Sistema Solar: Sol + 8 Planetas (datos reales NASA Planetary Fact Sheet)
INSERT INTO cuerpo_celeste (
    id_cuerpo, nombre_es, orden_solar, tipo_cuerpo, temp_media_c, temp_min_c, temp_max_c,
    gravedad_ms2, distancia_sol_ua, periodo_orbital_dias, numero_lunas, tiene_anillos,
    composicion_atmosferica, fenomeno_climatico_clave, comparacion_con_tierra
) VALUES
    (
        'Sun', 'El Sol', 0, 'ESTRELLA', 5500.00, 4200.00, 15000000.00,
        274.00, 0.000, NULL, 0, FALSE,
        '73.46% Hidrógeno, 24.85% Helio, <2% elementos pesados (plasma ionizado)',
        'Ciclo solar magnético de 11 años, eyecciones de masa coronal y radiación que impulsa el clima de todo el sistema.',
        'Aporta el 99.97% de la energía que mueve la atmósfera y los océanos terrestres (~1.361 W/m2 en órbita terrestre).'
    ),
    (
        'Mercury', 'Mercurio', 1, 'PLANETA_ROCOSO', 167.00, -180.00, 430.00,
        3.70, 0.387, 88.00, 0, FALSE,
        'Exosfera tenue: Oxígeno, Sodio, Hidrógeno, Helio, Potasio',
        'Amplitud térmica extrema de ~610 °C entre el día ecuatorial y la noche al carecer de atmósfera retenedora.',
        'Demuestra que sin atmósfera ni efecto invernadero natural, un planeta cercano al Sol no retiene calor nocturno.'
    ),
    (
        'Venus', 'Venus', 2, 'PLANETA_ROCOSO', 464.00, 438.00, 480.00,
        8.87, 0.723, 224.70, 0, FALSE,
        '96.5% Dióxido de Carbono (CO2), 3.5% Nitrógeno, nubes densas de ácido sulfúrico',
        'Efecto invernadero desbocado con presión superficial 92 veces superior a la Tierra.',
        'Es el ejemplo extremo de cómo una atmósfera saturada de CO2 convierte un mundo de tamaño similar a la Tierra en un horno más caliente que Mercurio.'
    ),
    (
        'Earth', 'La Tierra', 3, 'PLANETA_ROCOSO', 15.00, -89.20, 56.70,
        9.81, 1.000, 365.25, 1, FALSE,
        '78% Nitrógeno, 21% Oxígeno, 0.93% Argón, ~0.042% CO2 y vapor de agua variable',
        'Ciclo hidrológico activo, tectónica de placas y efecto invernadero moderado que permite agua líquida estable.',
        'Planeta de referencia: sin su efecto invernadero natural (+33 °C), la temperatura media sería -18 °C en lugar de +15 °C.'
    ),
    (
        'Mars', 'Marte', 4, 'PLANETA_ROCOSO', -65.00, -140.00, 20.00,
        3.72, 1.524, 687.00, 2, FALSE,
        '95.3% CO2, 2.6% Nitrógeno, 1.9% Argón (presión <1% de la terrestre)',
        'Tormentas globales de polvo mineral y sublimación estacional de casquetes polares de CO2 y agua.',
        'A pesar de tener 95% de CO2, su atmósfera es tan delgada que su efecto invernadero apenas suma ~5 °C.'
    ),
    (
        'Jupiter', 'Júpiter', 5, 'GIGANTE_GASEOSO', -110.00, -145.00, -108.00,
        24.79, 5.204, 4332.59, 95, TRUE,
        '~89.8% Hidrógeno, ~10.2% Helio, trazas de amoníaco y metano',
        'Bandas de chorro supersónicas y la Gran Mancha Roja, un anticiclón mayor que la Tierra activo desde hace más de 300 años.',
        'Su clima está gobernado por calor interno residual y rotación rápida (~9.9 horas) más que por la radiación solar.'
    ),
    (
        'Saturn', 'Saturno', 6, 'GIGANTE_GASEOSO', -140.00, -178.00, -130.00,
        10.44, 9.582, 10759.22, 146, TRUE,
        '~96.3% Hidrógeno, ~3.25% Helio, trazas de metano y amoníaco',
        'Corriente en chorro hexagonal persistente en el polo norte y tormentas de amoníaco estacionales cada ~30 años terrestres.',
        'Su inclinación axial de 26.7° genera estaciones muy marcadas que duran más de 7 años terrestres cada una.'
    ),
    (
        'Uranus', 'Urano', 7, 'GIGANTE_HIELO', -195.00, -224.00, -195.00,
        8.69, 19.218, 30688.50, 28, TRUE,
        '~82.5% Hidrógeno, ~15.2% Helio, ~2.3% Metano (responsable del tono cian)',
        'Inclinación axial extrema de 97.8°: cada polo recibe 42 años de luz solar continua seguidos de 42 años de noche polar.',
        'Posee la temperatura mínima atmosférica más fría registrada en un planeta del Sistema Solar (-224 °C).'
    ),
    (
        'Neptune', 'Neptuno', 8, 'GIGANTE_HIELO', -200.00, -218.00, -200.00,
        11.15, 30.110, 60195.00, 16, TRUE,
        '~80% Hidrógeno, ~19% Helio, ~1.5% Metano',
        'Los vientos planetarios más rápidos del Sistema Solar (hasta ~2.100 km/h) alimentados por flujo de calor interno.',
        'Recibe 900 veces menos luz solar que la Tierra, pero su dinámica atmosférica es más violenta que la de Urano.'
    )
ON CONFLICT (id_cuerpo) DO NOTHING;

-- 12. Easter Eggs (8 secretos interactivos reales)
INSERT INTO easter_egg (
    codigo_secreto, titulo, ambito, id_cuerpo, codigo_pais, latitud, longitud, anio_referencia,
    pista_busqueda, descripcion_secreta, dato_cientifico_real
) VALUES
    (
        'EGG_PUNTO_NEMO', 'Punto Nemo — Polo Oceánico de Inaccesibilidad', 'TIERRA', 'Earth', NULL,
        -48.876667, -123.393333, 1992,
        'Busca el punto más solitario del Pacífico Sur, lejos de toda tierra firme.',
        'Es el punto del océano más alejado de cualquier costa (a 2.688 km de la isla Ducie, Motu Nui y la Antártida).',
        'Las agencias espaciales lo utilizan como cementerio seguro de naves y estaciones espaciales fuera de órbita, incluida la estación Mir.'
    ),
    (
        'EGG_CHICXULUB', 'Cráter de Chicxulub (-66 Millones de Años)', 'TIERRA', 'Earth', 'MEX',
        21.300000, -89.516667, -66000000,
        'Explora el norte de la península de Yucatán donde un asteroide cambió el clima terrestre.',
        'Un impacto de ~10–15 km de diámetro vaporizó roca rica en azufre, desatando un invierno de impacto global.',
        'Bloqueó la luz solar durante años, colapsó la fotosíntesis y causó la extinción del ~75% de las especies, incluidos los dinosaurios no aviares.'
    ),
    (
        'EGG_TUNGUSKA', 'Evento de Tunguska (1908)', 'TIERRA', 'Earth', 'RUS',
        60.886000, 101.894000, 1908,
        'Rastrea la taiga de Siberia Central donde explotó un bólido sin dejar cráter.',
        'El 30 de junio de 1908, la explosión aérea de un meteoroide derribó ~80 millones de árboles en 2.150 km².',
        'El polvo fino suspendido en la alta atmósfera iluminó los cielos nocturnos de Europa y Asia durante varios días.'
    ),
    (
        'EGG_SVALBARD', 'Bóveda Global de Semillas de Svalbard', 'TIERRA', 'Earth', 'NOR',
        78.235700, 15.491400, 2008,
        'Viaja al archipiélago ártico noruego, a 1.300 km del Polo Norte.',
        'Búnker excavado en permafrost dentro de una montaña ártica para resguardar la biodiversidad agrícola mundial.',
        'Almacena más de 1.2 millones de muestras de semillas duplicadas frente a crisis climáticas, guerras o desastres.'
    ),
    (
        'EGG_DARVAZA', 'Cráter de Gas de Darvaza ("Puerta del Infierno")', 'TIERRA', 'Earth', 'TKM',
        40.252600, 58.439700, 1971,
        'Busca en el desierto de Karakum un incendio de metano que arde desde 1971.',
        'Tras colapsar una perforación soviética de gas, los geólogos encendieron el cráter esperando que se apagara en semanas.',
        'Lleva más de medio siglo quemando gas natural continuo, lo que paradójicamente reduce el potencial de calentamiento frente a liberar metano sin quemar.'
    ),
    (
        'EGG_CATATUMBO', 'Relámpago del Catatumbo', 'TIERRA', 'Earth', 'VEN',
        9.345000, -71.735000, NULL,
        'Mira la desembocadura del río Catatumbo en el lago de Maracaibo.',
        'La convergencia de vientos cálidos lacustres con aire frío andino genera tormentas eléctricas casi permanentes.',
        'Ostenta el récord Guinness de mayor concentración de descargas eléctricas por km² al año (~250 relámpagos/km²/año).'
    ),
    (
        'EGG_JUPITER_GMR', 'La Gran Mancha Roja — Tormenta Tricentenaria', 'ESPACIO', 'Jupiter', NULL,
        -22.000000, 0.000000, 1665,
        'Acércate al hemisferio sur del mayor gigante gaseoso.',
        'Anticiclón gigante observable desde la Tierra desde al menos el siglo XVII.',
        'Aunque ha ido encogiéndose lentamente en las últimas décadas, aún mide ~16.000 km de ancho: cabe la Tierra entera dentro.'
    ),
    (
        'EGG_MARS_OLYMPUS', 'Monte Olimpo — El Volcán Más Alto del Sistema Solar', 'ESPACIO', 'Mars', NULL,
        18.650000, -133.800000, NULL,
        'Explora la región volcánica de Tharsis en el Planeta Rojo.',
        'Volcán en escudo de ~21.9 km de altura (casi tres veces el Everest sobre el nivel del mar).',
        'Pudo crecer tanto porque Marte carece de tectónica de placas móvil, permitiendo que la lava se acumulara en un solo punto durante millones de años.'
    )
ON CONFLICT (codigo_secreto) DO NOTHING;
