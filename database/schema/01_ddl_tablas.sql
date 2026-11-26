-- ============================================================================
-- PROYECTO: ATMOSCOPE - ENTREGA FINAL (GESTION DE LA INFORMACION)
-- ARCHIVO: 01_ddl_tablas.sql
-- DESCRIPCION: Esquema relacional en Tercera Forma Normal (3FN) con 16 tablas,
--              integridad referencial estricta, CHECKs, UNIQUEs e indices.
-- MOTOR: PostgreSQL 16
-- ============================================================================

SET client_encoding = 'UTF8';

-- 1. Tabla continente (7 continentes mapeados 1:1 con Natural Earth GeoJSON)
CREATE TABLE IF NOT EXISTS continente (
    id_continente SMALLINT PRIMARY KEY CHECK (id_continente > 0),
    codigo_iso CHAR(2) NOT NULL UNIQUE,
    nombre_continente VARCHAR(80) NOT NULL UNIQUE,
    nombre_geojson VARCHAR(80) NOT NULL UNIQUE,
    descripcion_climatica TEXT NOT NULL
);

-- 2. Tabla pais (Catalogo global ISO alfa-3 + metadatos demograficos/area)
CREATE TABLE IF NOT EXISTS pais (
    codigo_pais CHAR(3) PRIMARY KEY CHECK (codigo_pais ~ '^[A-Z]{3}$'),
    codigo_iso2 CHAR(2) UNIQUE,
    nombre_pais VARCHAR(120) NOT NULL UNIQUE,
    nombre_geojson VARCHAR(120),
    id_continente SMALLINT NOT NULL REFERENCES continente(id_continente)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    subregion VARCHAR(80),
    latitud_centro DECIMAL(9,6) CHECK (latitud_centro IS NULL OR latitud_centro BETWEEN -90 AND 90),
    longitud_centro DECIMAL(9,6) CHECK (longitud_centro IS NULL OR longitud_centro BETWEEN -180 AND 180),
    poblacion BIGINT CHECK (poblacion IS NULL OR poblacion >= 0),
    area_km2 DECIMAL(14,2) CHECK (area_km2 IS NULL OR area_km2 > 0),
    monitoreo_activo BOOLEAN NOT NULL DEFAULT TRUE,
    es_pais_prioritario BOOLEAN NOT NULL DEFAULT FALSE
);

-- 3. Tabla ciudad_zona (Capitales y hotspots ambientales estrategicos)
CREATE TABLE IF NOT EXISTS ciudad_zona (
    id_zona SERIAL PRIMARY KEY,
    codigo_pais CHAR(3) NOT NULL REFERENCES pais(codigo_pais)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    nombre_zona VARCHAR(120) NOT NULL,
    tipo_zona VARCHAR(30) NOT NULL CHECK (
        tipo_zona IN ('CAPITAL', 'HOTSPOT_AMBIENTAL', 'ESTACION_CIENTIFICA', 'ZONA_INDUSTRIAL')
    ),
    es_capital BOOLEAN NOT NULL DEFAULT FALSE,
    latitud DECIMAL(9,6) NOT NULL CHECK (latitud BETWEEN -90 AND 90),
    longitud DECIMAL(9,6) NOT NULL CHECK (longitud BETWEEN -180 AND 180),
    poblacion_aprox BIGINT CHECK (poblacion_aprox IS NULL OR poblacion_aprox >= 0),
    clima_predominante VARCHAR(100),
    descripcion TEXT,
    CONSTRAINT uq_ciudad_zona_pais_nombre UNIQUE (codigo_pais, nombre_zona)
);

-- 4. Tabla estacion (Continuidad Momento 2 + rigor en tipo_fuente y lista blanca)
CREATE TABLE IF NOT EXISTS estacion (
    id_estacion VARCHAR(16) PRIMARY KEY,
    nombre_estacion VARCHAR(120) NOT NULL UNIQUE,
    codigo_pais CHAR(3) NOT NULL REFERENCES pais(codigo_pais)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    id_zona INT REFERENCES ciudad_zona(id_zona)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    latitud DECIMAL(9,6) NOT NULL CHECK (latitud BETWEEN -90 AND 90),
    longitud DECIMAL(9,6) NOT NULL CHECK (longitud BETWEEN -180 AND 180),
    tipo_fuente VARCHAR(30) NOT NULL DEFAULT 'MODELO_SATELITAL_CAMS' CHECK (
        tipo_fuente IN ('ESTACION_FISICA', 'MODELO_SATELITAL_CAMS', 'OBSERVATORIO_ATMOSFERICO')
    ),
    estado_operativo VARCHAR(20) NOT NULL DEFAULT 'ACTIVA' CHECK (
        estado_operativo IN ('ACTIVA', 'MANTENIMIENTO', 'INACTIVA')
    ),
    es_sincronizable_live BOOLEAN NOT NULL DEFAULT TRUE
);

-- 5. Tabla contaminante (Catalogo normativo OMS)
CREATE TABLE IF NOT EXISTS contaminante (
    id_contaminante SMALLINT PRIMARY KEY CHECK (id_contaminante > 0),
    codigo_contaminante VARCHAR(20) NOT NULL UNIQUE,
    nombre_contaminante VARCHAR(60) NOT NULL UNIQUE,
    unidad_medida VARCHAR(20) NOT NULL DEFAULT 'ug/m3',
    limite_peligroso_oms DECIMAL(8,2) NOT NULL CHECK (limite_peligroso_oms > 0),
    descripcion_salud TEXT
);

-- 6. Tabla registro_calidad (Mediciones con UNIQUE compuesto para UPSERT seguro)
CREATE TABLE IF NOT EXISTS registro_calidad (
    id_registro BIGSERIAL PRIMARY KEY,
    id_estacion VARCHAR(16) NOT NULL REFERENCES estacion(id_estacion)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    id_contaminante SMALLINT NOT NULL REFERENCES contaminante(id_contaminante)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valor_medido DECIMAL(10,2) NOT NULL CHECK (valor_medido >= 0),
    origen_registro VARCHAR(30) NOT NULL DEFAULT 'SEMILLA_ACADEMICA' CHECK (
        origen_registro IN ('SEMILLA_ACADEMICA', 'OPEN_METEO_LIVE', 'NOAA_GML', 'MANUAL_DEMO')
    ),
    CONSTRAINT uq_registro_estacion_contam_fecha UNIQUE (id_estacion, id_contaminante, fecha_hora)
);

-- 7. Tabla indicador_climatico (Catalogo de series macro y regla de agregacion)
CREATE TABLE IF NOT EXISTS indicador_climatico (
    id_indicador SMALLINT PRIMARY KEY CHECK (id_indicador > 0),
    codigo_indicador VARCHAR(35) NOT NULL UNIQUE,
    nombre_indicador VARCHAR(120) NOT NULL UNIQUE,
    unidad_medida VARCHAR(30) NOT NULL,
    regla_agregacion_continental VARCHAR(30) NOT NULL CHECK (
        regla_agregacion_continental IN (
            'SUMA',
            'PONDERADO_POBLACION',
            'PONDERADO_AREA',
            'PROMEDIO_SIMPLE',
            'SOLO_GLOBAL'
        )
    ),
    fuente_oficial VARCHAR(120) NOT NULL,
    descripcion TEXT
);

-- 8. Tabla medicion_pais (Series historicas por pais en 3FN sin FKs nulas)
CREATE TABLE IF NOT EXISTS medicion_pais (
    codigo_pais CHAR(3) NOT NULL REFERENCES pais(codigo_pais)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    id_indicador SMALLINT NOT NULL REFERENCES indicador_climatico(id_indicador)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    anio SMALLINT NOT NULL CHECK (anio BETWEEN 1750 AND 2100),
    valor DECIMAL(16,4) NOT NULL,
    PRIMARY KEY (codigo_pais, id_indicador, anio)
);

-- 9. Tabla medicion_global (Series planetarias globales independientes)
CREATE TABLE IF NOT EXISTS medicion_global (
    id_indicador SMALLINT NOT NULL REFERENCES indicador_climatico(id_indicador)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    anio SMALLINT NOT NULL CHECK (anio BETWEEN 1750 AND 2100),
    valor DECIMAL(16,4) NOT NULL,
    PRIMARY KEY (id_indicador, anio)
);

-- 10. Tabla categoria_evento (Catalogo normalizado de hitos historicos)
CREATE TABLE IF NOT EXISTS categoria_evento (
    id_categoria SMALLINT PRIMARY KEY CHECK (id_categoria > 0),
    codigo_categoria VARCHAR(35) NOT NULL UNIQUE,
    nombre_categoria VARCHAR(80) NOT NULL UNIQUE,
    color_hex CHAR(7) NOT NULL CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$')
);

-- 11. Tabla evento_historico (Timeline mundial, nacional y zonal antes/despues)
CREATE TABLE IF NOT EXISTS evento_historico (
    id_evento SERIAL PRIMARY KEY,
    slug VARCHAR(80) NOT NULL UNIQUE,
    ambito VARCHAR(15) NOT NULL CHECK (ambito IN ('GLOBAL', 'PAIS', 'ZONA')),
    codigo_pais CHAR(3) REFERENCES pais(codigo_pais)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    id_zona INT REFERENCES ciudad_zona(id_zona)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    id_categoria SMALLINT NOT NULL REFERENCES categoria_evento(id_categoria)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    tipo_impacto VARCHAR(15) NOT NULL CHECK (tipo_impacto IN ('POSITIVO', 'NEGATIVO', 'MIXTO')),
    anio_inicio INT NOT NULL,
    anio_fin INT CHECK (anio_fin IS NULL OR anio_fin >= anio_inicio),
    titulo VARCHAR(160) NOT NULL,
    resumen TEXT NOT NULL,
    estado_antes TEXT NOT NULL,
    estado_despues TEXT NOT NULL,
    severidad_o_magnitud SMALLINT NOT NULL CHECK (severidad_o_magnitud BETWEEN 1 AND 10),
    latitud DECIMAL(9,6) CHECK (latitud IS NULL OR latitud BETWEEN -90 AND 90),
    longitud DECIMAL(9,6) CHECK (longitud IS NULL OR longitud BETWEEN -180 AND 180),
    fuente_referencia VARCHAR(200) NOT NULL,
    CONSTRAINT chk_evento_ambito_fk CHECK (
        (ambito = 'GLOBAL' AND codigo_pais IS NULL AND id_zona IS NULL)
        OR (ambito = 'PAIS' AND codigo_pais IS NOT NULL)
        OR (ambito = 'ZONA' AND codigo_pais IS NOT NULL AND id_zona IS NOT NULL)
    )
);

-- 12. Tabla cuerpo_celeste (Sol + 8 planetas del Sistema Solar)
CREATE TABLE IF NOT EXISTS cuerpo_celeste (
    id_cuerpo VARCHAR(20) PRIMARY KEY,
    nombre_es VARCHAR(40) NOT NULL UNIQUE,
    orden_solar SMALLINT NOT NULL UNIQUE CHECK (orden_solar BETWEEN 0 AND 8),
    tipo_cuerpo VARCHAR(30) NOT NULL CHECK (
        tipo_cuerpo IN ('ESTRELLA', 'PLANETA_ROCOSO', 'GIGANTE_GASEOSO', 'GIGANTE_HIELO')
    ),
    temp_media_c DECIMAL(12,2) NOT NULL,
    temp_min_c DECIMAL(12,2),
    temp_max_c DECIMAL(12,2),
    gravedad_ms2 DECIMAL(7,2) NOT NULL CHECK (gravedad_ms2 > 0),
    distancia_sol_ua DECIMAL(8,3) NOT NULL CHECK (distancia_sol_ua >= 0),
    periodo_orbital_dias DECIMAL(10,2),
    numero_lunas INT NOT NULL DEFAULT 0 CHECK (numero_lunas >= 0),
    tiene_anillos BOOLEAN NOT NULL DEFAULT FALSE,
    composicion_atmosferica TEXT NOT NULL,
    fenomeno_climatico_clave TEXT NOT NULL,
    comparacion_con_tierra TEXT NOT NULL
);

-- 13. Tabla easter_egg (Secretos cientificos en Tierra y Espacio)
CREATE TABLE IF NOT EXISTS easter_egg (
    id_egg SERIAL PRIMARY KEY,
    codigo_secreto VARCHAR(40) NOT NULL UNIQUE,
    titulo VARCHAR(120) NOT NULL,
    ambito VARCHAR(15) NOT NULL CHECK (ambito IN ('TIERRA', 'ESPACIO')),
    id_cuerpo VARCHAR(20) REFERENCES cuerpo_celeste(id_cuerpo)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    codigo_pais CHAR(3) REFERENCES pais(codigo_pais)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    latitud DECIMAL(9,6) CHECK (latitud IS NULL OR latitud BETWEEN -90 AND 90),
    longitud DECIMAL(9,6) CHECK (longitud IS NULL OR longitud BETWEEN -180 AND 180),
    anio_referencia INT,
    pista_busqueda VARCHAR(200) NOT NULL,
    descripcion_secreta TEXT NOT NULL,
    dato_cientifico_real TEXT NOT NULL
);

-- 14. Tabla usuario (Continuidad Momento 2 con soporte de selector demo seguro)
CREATE TABLE IF NOT EXISTS usuario (
    id_usuario SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(150) NOT NULL UNIQUE CHECK (email LIKE '%_@_%._%'),
    rol VARCHAR(30) NOT NULL DEFAULT 'CIUDADANO' CHECK (
        rol IN ('ADMIN', 'INVESTIGADOR', 'ANALISTA', 'CIUDADANO')
    ),
    fecha_creacion DATE NOT NULL DEFAULT CURRENT_DATE,
    es_usuario_demo BOOLEAN NOT NULL DEFAULT TRUE
);

-- 15. Tabla usuario_estacion (Relacion N:M entre usuarios y estaciones)
CREATE TABLE IF NOT EXISTS usuario_estacion (
    id_usuario INT NOT NULL REFERENCES usuario(id_usuario)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    id_estacion VARCHAR(16) NOT NULL REFERENCES estacion(id_estacion)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    fecha_agregado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notificaciones_activas BOOLEAN NOT NULL DEFAULT TRUE,
    es_semilla_base BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id_usuario, id_estacion)
);

-- 16. Tabla comparacion_guardada (Cruces guardados por usuarios)
CREATE TABLE IF NOT EXISTS comparacion_guardada (
    id_comparacion SERIAL PRIMARY KEY,
    id_usuario INT NOT NULL REFERENCES usuario(id_usuario)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    titulo_comparacion VARCHAR(140) NOT NULL,
    tipo_comparacion VARCHAR(30) NOT NULL CHECK (
        tipo_comparacion IN (
            'PAIS_VS_PAIS',
            'CONTINENTE_VS_CONTINENTE',
            'ANIO_VS_ANIO',
            'PLANETA_VS_PLANETA'
        )
    ),
    entidad_a VARCHAR(30) NOT NULL,
    entidad_b VARCHAR(30) NOT NULL,
    id_indicador SMALLINT REFERENCES indicador_climatico(id_indicador)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    anio_inicio SMALLINT,
    anio_fin SMALLINT,
    es_semilla_base BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indices de rendimiento para filtros geograficos, series y timeline
CREATE INDEX IF NOT EXISTS idx_pais_continente ON pais (id_continente);
CREATE INDEX IF NOT EXISTS idx_pais_nombre_geojson ON pais (nombre_geojson);
CREATE INDEX IF NOT EXISTS idx_ciudad_zona_pais ON ciudad_zona (codigo_pais);
CREATE INDEX IF NOT EXISTS idx_medicion_pais_indicador_anio ON medicion_pais (id_indicador, anio, codigo_pais);
CREATE INDEX IF NOT EXISTS idx_evento_pais_anio ON evento_historico (codigo_pais, anio_inicio);
CREATE INDEX IF NOT EXISTS idx_registro_estacion_fecha ON registro_calidad (id_estacion, fecha_hora DESC);
