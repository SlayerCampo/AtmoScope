# AtmoScope — Observatorio Climático Interactivo y Sistema Relacional de Gestión de Datos

> **Entrega Final — Asignatura:** Gestión de la Información  
> **Docente:** Prof. Laura Melisa Tique Arprilla  
> **Integrantes:** Alejandro Campo Solarte · Daniel Amelines Pacheco  
> **Motor de Base de Datos:** PostgreSQL 16 (Docker) · **Backend:** Node.js + Hono (`/api`) · **Frontend:** React 19 + TypeScript + Three.js (`react-globe.gl`) + Leaflet + Recharts

---

## Descripción General del Proyecto

**AtmoScope** es una plataforma web interactiva 3D/2D respaldada por una base de datos relacional normalizada (`atmoscope_db`) que centraliza y explota información ambiental, climática, histórica y astronómica real a múltiples escalas:

- **Sistema Solar (3D):** Sol y 8 planetas con cifras reales de la NASA (temperaturas, gravedad, atmósfera y comparación con la Tierra).
- **Nivel Global, Continental, Nacional y Local (3D/2D):** 207 países, 216 capitales y zonas críticas ambientales, series históricas reales de emisiones y cobertura boscosa/renovable, monitoreo de calidad del aire y línea de tiempo de eventos históricos (positivos, negativos y mixtos) con estado *antes y después*.
- **Modo Rayos-X SQL (Consola Didáctica estilo phpMyAdmin):** Integrada directamente en la web para visualizar en vivo el flujo **`Frontend React ➔ Backend Hono /api ➔ PostgreSQL 16`**, inspeccionar la sentencia SQL parametrizada ejecutada por cada clic, ver la tabla de resultados devuelta y explorar la **Estructura (DDL)** y **Filas (Examinar)** de las 16 tablas y 4 vistas.

---

## Fase 1. Diseño de la Base de Datos

### 1.1 Entidades, Atributos y Relaciones Principales

El modelo relacional `atmoscope_db` está organizado en **16 tablas normalizadas** y **4 vistas analíticas**, estructuradas en 5 dominios:

1. **Dominio Geográfico:** `continente` (1:N) ➔ `pais` (1:N) ➔ `ciudad_zona` (capitales y hotspots ambientales).
2. **Dominio de Calidad del Aire:** `pais` / `ciudad_zona` (1:N) ➔ `estacion` (1:N) ➔ `registro_calidad` 🡄 (N:1) `contaminante`.
3. **Dominio de Series Climáticas Históricas:** `indicador_climatico` (1:N) ➔ `medicion_pais` (series anuales por país) y `medicion_global` (series planetarias). Las métricas continentales **no se duplican**, sino que se calculan dinámicamente con la vista ponderada `vw_medicion_continente`.
4. **Dominio Histórico y Astronómico:** `categoria_evento` (1:N) ➔ `evento_historico` (ámbito `GLOBAL`, `PAIS` o `ZONA`), `cuerpo_celeste` (9 astros) y `easter_egg` (secretos científicos).
5. **Dominio de Interacción y Auditoría:** `usuario` (N:M) ⬌ `estacion` resuelta mediante la tabla puente `usuario_estacion`, más `comparacion_guardada` (1:N desde `usuario`).

### 1.2 Diagrama Entidad-Relación (ER)

```mermaid
erDiagram
    CONTINENTE ||--o{ PAIS : "agrupa (1:N)"
    PAIS ||--o{ CIUDAD_ZONA : "contiene capitales y hotspots (1:N)"
    PAIS ||--o{ ESTACION : "ubica (1:N)"
    CIUDAD_ZONA ||--o{ ESTACION : "asocia (0:N)"
    ESTACION ||--o{ REGISTRO_CALIDAD : "genera lecturas (1:N)"
    CONTAMINANTE ||--o{ REGISTRO_CALIDAD : "mide sustancia (1:N)"
    USUARIO ||--o{ USUARIO_ESTACION : "suscribe (1:N)"
    ESTACION ||--o{ USUARIO_ESTACION : "monitoreada por (1:N)"
    USUARIO ||--o{ COMPARACION_GUARDADA : "guarda cruce (1:N)"

    PAIS ||--o{ MEDICION_PAIS : "registra serie anual (1:N)"
    INDICADOR_CLIMATICO ||--o{ MEDICION_PAIS : "define metrica (1:N)"
    INDICADOR_CLIMATICO ||--o{ MEDICION_GLOBAL : "define serie global (1:N)"
    INDICADOR_CLIMATICO ||--o{ COMPARACION_GUARDADA : "compara (0:N)"

    CATEGORIA_EVENTO ||--o{ EVENTO_HISTORICO : "clasifica (1:N)"
    PAIS ||--o{ EVENTO_HISTORICO : "ocurre en pais (0:N)"
    CIUDAD_ZONA ||--o{ EVENTO_HISTORICO : "ocurre en zona (0:N)"

    CUERPO_CELESTE ||--o{ EASTER_EGG : "oculta en espacio (0:N)"
    PAIS ||--o{ EASTER_EGG : "oculta en tierra (0:N)"

    CONTINENTE {
        smallint id_continente PK
        char codigo_iso UK
        varchar nombre_continente UK
        varchar nombre_geojson UK
    }

    PAIS {
        char codigo_pais PK "ISO alfa-3"
        char codigo_iso2 UK
        varchar nombre_pais UK
        smallint id_continente FK
        bigint poblacion
        decimal area_km2
        boolean es_pais_prioritario
    }

    CIUDAD_ZONA {
        int id_zona PK
        char codigo_pais FK
        varchar nombre_zona
        varchar tipo_zona
        boolean es_capital
        decimal latitud
        decimal longitud
    }

    ESTACION {
        varchar id_estacion PK
        varchar nombre_estacion UK
        char codigo_pais FK
        int id_zona FK
        varchar tipo_fuente
        varchar estado_operativo
        boolean es_sincronizable_live
    }

    CONTAMINANTE {
        smallint id_contaminante PK
        varchar codigo_contaminante UK
        varchar nombre_contaminante UK
        decimal limite_peligroso_oms
    }

    REGISTRO_CALIDAD {
        bigint id_registro PK
        varchar id_estacion FK
        smallint id_contaminante FK
        timestamptz fecha_hora
        decimal valor_medido
        varchar origen_registro
    }

    INDICADOR_CLIMATICO {
        smallint id_indicador PK
        varchar codigo_indicador UK
        varchar unidad_medida
        varchar regla_agregacion_continental
    }

    MEDICION_PAIS {
        char codigo_pais PK_FK
        smallint id_indicador PK_FK
        smallint anio PK
        decimal valor
    }

    MEDICION_GLOBAL {
        smallint id_indicador PK_FK
        smallint anio PK
        decimal valor
    }

    EVENTO_HISTORICO {
        int id_evento PK
        varchar slug UK
        varchar ambito
        char codigo_pais FK
        int id_zona FK
        smallint id_categoria FK
        varchar tipo_impacto
        int anio_inicio
    }

    USUARIO {
        int id_usuario PK
        varchar username UK
        varchar email UK
        varchar rol
        date fecha_creacion
    }

    USUARIO_ESTACION {
        int id_usuario PK_FK
        varchar id_estacion PK_FK
        timestamptz fecha_agregado
        boolean notificaciones_activas
    }
```

### 1.3 Normalización hasta Tercera Forma Normal (3FN)

- **Primera Forma Normal (1FN):** Todos los atributos son atómicos e indivisibles (sin listas separadas por comas ni grupos repetitivos); cada tabla declara explícitamente su clave primaria (`PRIMARY KEY`). Incluso `comparacion_guardada` almacena `entidad_a`, `entidad_b`, `anio_inicio`, `anio_fin` en columnas atómicas independientes.
- **Segunda Forma Normal (2FN):** En todas las tablas con clave primaria compuesta —`medicion_pais (codigo_pais, id_indicador, anio)`, `medicion_global (id_indicador, anio)` y `usuario_estacion (id_usuario, id_estacion)`— cada atributo no clave depende funcionalmente de la clave primaria completa.
- **Tercera Forma Normal (3FN):** No existen dependencias transitivas ni almacenamiento redundante de datos derivados:
  - El continente de una estación o lectura **no** se replica en `estacion` ni en `registro_calidad`; se resuelve mediante `FK` a través de `pais`.
  - Las categorías de eventos viven en su propio catálogo `categoria_evento`.
  - Las métricas continentales **no** se guardan como tabla redundante; se calculan en tiempo real mediante la vista `vw_medicion_continente` usando agregación ponderada (`SUMA`, `PONDERADO_POBLACION` o `PONDERADO_AREA`).

---

## Fase 2. Implementación en SQL (`atmoscope_db`)

El esquema físico completo se encuentra en:
- **DDL de tablas, claves, restricciones e índices:** [`database/schema/01_ddl_tablas.sql`](database/schema/01_ddl_tablas.sql)
- **Vistas analíticas SQL:** [`database/schema/02_vistas_analiticas.sql`](database/schema/02_vistas_analiticas.sql)

### Mecanismos de Integridad Implementados
- **Claves Primarias (`PRIMARY KEY`):** Simples (`codigo_pais`, `id_estacion`, `id_cuerpo`) y compuestas (`(codigo_pais, id_indicador, anio)`, `(id_usuario, id_estacion)`).
- **Claves Foráneas (`FOREIGN KEY`) con reglas de acción:**
  - `ON UPDATE CASCADE ON DELETE RESTRICT` en jerarquías críticas (`pais ➔ continente`, `estacion ➔ pais`, `registro_calidad ➔ estacion/contaminante`) para impedir borrar padres con historial asociado.
  - `ON DELETE CASCADE` en relaciones dependientes (`usuario_estacion`, `comparacion_guardada`, `medicion_pais`).
- **Restricciones de Dominio (`CHECK`, `UNIQUE`, `NOT NULL`, `DEFAULT`):**
  - Expresiones regulares para ISO3 (`codigo_pais ~ '^[A-Z]{3}$'`), color hexadecimal (`color_hex ~ '^#[0-9A-Fa-f]{6}$'`) y formato de correo (`email LIKE '%_@_%._%'`).
  - Rangos geográficos válidos (`latitud BETWEEN -90 AND 90`, `longitud BETWEEN -180 AND 180`), valores no negativos (`valor_medido >= 0`) y coherencia de ámbito en `evento_historico` (`chk_evento_ambito_fk`).
  - Restricción compuesta `UNIQUE (id_estacion, id_contaminante, fecha_hora)` en `registro_calidad` para permitir `INSERT ... ON CONFLICT DO UPDATE` idempotente sin duplicados.
- **Índices:** `idx_pais_continente`, `idx_pais_nombre_geojson`, `idx_ciudad_zona_pais`, `idx_medicion_pais_indicador_anio`, `idx_evento_pais_anio`, `idx_registro_estacion_fecha`.

---

## Fase 3. Inserción de Datos (DML — `INSERT` y ETL Real)

La base se puebla en dos etapas complementarias y 100% reproducibles:
1. **Semilla curada autónoma:** [`database/seed/03_seed_curado.sql`](database/seed/03_seed_curado.sql) (se ejecuta automáticamente al crear el contenedor Docker).
2. **ETL de datos reales:** [`database/etl/run_etl.mjs`](database/etl/run_etl.mjs) (descarga, limpia —corrigiendo códigos `-99` de Natural Earth para Francia/Noruega y filtrando agregados `OWID_*`— e inserta en lote datos reales).

| Tabla | Filas Cargadas | Fuente Real de Datos |
| :--- | :---: | :--- |
| `pais` | **207** | Natural Earth 110m + `mledoze/countries` + Banco Mundial (`SP.POP.TOTL`) |
| `ciudad_zona` | **216** | Capitales oficiales + hotspots ambientales estratégicos curados |
| `medicion_pais` | **67,521** | Our World in Data (`co2-data`) + Banco Mundial (bosques y energía renovable) |
| `medicion_global` | **496** | NASA GISTEMP v4 (anomalía térmica) + NOAA Mauna Loa ($\text{CO}_2$ ppm) + OWID World |
| `registro_calidad` | **128** | 20 lecturas semilla + 108 lecturas reales sincronizadas en vivo desde Open-Meteo (CAMS) |
| `evento_historico` | **24** | 8 hitos globales + 16 eventos nacionales/zonales reales (positivos, negativos y mixtos) |
| `estacion` | **18** | 6 estaciones base + 12 puntos globales (`ESTACION_FISICA`, `MODELO_SATELITAL_CAMS`, `OBSERVATORIO_ATMOSFERICO`) |
| `cuerpo_celeste` | **9** | NASA Planetary Fact Sheet (Sol + 8 planetas) |
| `easter_egg` | **8** | Secretos científicos terrestres y espaciales |
| `continente` / `indicador_climatico` / `contaminante` / `categoria_evento` | **7 / 8 / 6 / 6** | Catálogos normalizados 3FN |
| `usuario` / `usuario_estacion` / `comparacion_guardada` | **6 / 6 / 3** | Perfiles demo, suscripciones N:M y cruces guardados |

---

## Fase 4. Consultas SQL (Explotación DML)

Todas las consultas siguientes se ejecutan en vivo desde la aplicación web y pueden auditarse en tiempo real desde el botón **`Rayos-X SQL`** (o directamente en pgAdmin):

### 4.1 Consultas `SELECT` (Listados, Períodos y Filtros)

```sql
-- 1. Mostrar todos los cuerpos celestes registrados ordenados desde el Sol
SELECT id_cuerpo, nombre_es, tipo_cuerpo, temp_media_c, gravedad_ms2, numero_lunas
FROM cuerpo_celeste
ORDER BY orden_solar ASC;

-- 2. Mostrar todos los usuarios registrados en el sistema
SELECT id_usuario, username, email, rol, fecha_creacion
FROM usuario
ORDER BY id_usuario ASC;

-- 3. Mostrar mediciones de calidad del aire en un período específico
SELECT id_registro, id_estacion, id_contaminante, fecha_hora, valor_medido
FROM registro_calidad
WHERE fecha_hora BETWEEN '2026-09-29 00:00:00+00' AND '2026-09-30 23:59:59+00'
ORDER BY valor_medido DESC;

-- 4. Mostrar series de emisiones nacionales publicadas después del año 2020
SELECT codigo_pais, anio, valor AS co2_anual_mt
FROM medicion_pais
WHERE id_indicador = 1 AND anio > 2020
ORDER BY anio DESC, valor DESC
LIMIT 20;

-- 5. Mostrar usuarios pertenecientes a un rol específico (ej. 'INVESTIGADOR' o 'CIUDADANO')
SELECT id_usuario, username, email, rol
FROM usuario
WHERE rol = 'CIUDADANO'
ORDER BY username ASC;
```

### 4.2 Consultas con `JOIN` y Agregación

```sql
-- 1. Listar las suscripciones junto con el nombre del usuario y la estación monitoreada
SELECT u.username, u.rol, e.nombre_estacion, ue.fecha_agregado, ue.notificaciones_activas
FROM usuario_estacion ue
INNER JOIN usuario u ON ue.id_usuario = u.id_usuario
INNER JOIN estacion e ON ue.id_estacion = e.id_estacion
ORDER BY ue.fecha_agregado DESC;

-- 2. Reporte de excedencias OMS (INNER JOIN de 5 tablas: lectura, estación, país, continente y contaminante)
SELECT
    ct.nombre_continente AS continente,
    p.nombre_pais AS pais,
    e.nombre_estacion AS estacion,
    c.nombre_contaminante AS contaminante,
    r.valor_medido,
    c.limite_peligroso_oms,
    ROUND((r.valor_medido - c.limite_peligroso_oms)::numeric, 2) AS exceso_sobre_norma
FROM registro_calidad r
INNER JOIN estacion e ON r.id_estacion = e.id_estacion
INNER JOIN pais p ON e.codigo_pais = p.codigo_pais
INNER JOIN continente ct ON p.id_continente = ct.id_continente
INNER JOIN contaminante c ON r.id_contaminante = c.id_contaminante
WHERE r.valor_medido > c.limite_peligroso_oms
ORDER BY exceso_sobre_norma DESC;

-- 3. Auditoría de adopción con LEFT JOIN (muestra también usuarios sin estaciones suscritas con NULL)
SELECT u.id_usuario, u.username, u.rol, ue.id_estacion, e.nombre_estacion
FROM usuario u
LEFT JOIN usuario_estacion ue ON u.id_usuario = ue.id_usuario
LEFT JOIN estacion e ON ue.id_estacion = e.id_estacion
ORDER BY u.id_usuario ASC;

-- 4. Identificar qué usuarios tienen más estaciones suscritas (GROUP BY + COUNT)
SELECT u.username, u.rol, COUNT(ue.id_estacion) AS total_estaciones_suscritas
FROM usuario u
LEFT JOIN usuario_estacion ue ON u.id_usuario = ue.id_usuario
GROUP BY u.id_usuario, u.username, u.rol
ORDER BY total_estaciones_suscritas DESC, u.username ASC;

-- 5. Zonas críticas con promedio superior a 35 ug/m3 (GROUP BY + HAVING)
SELECT
    e.nombre_estacion,
    c.nombre_contaminante,
    COUNT(r.id_registro) AS total_mediciones,
    ROUND(AVG(r.valor_medido)::numeric, 2) AS promedio_medido,
    MIN(r.valor_medido) AS minimo,
    MAX(r.valor_medido) AS maximo
FROM registro_calidad r
INNER JOIN estacion e ON r.id_estacion = e.id_estacion
INNER JOIN contaminante c ON r.id_contaminante = c.id_contaminante
GROUP BY e.id_estacion, e.nombre_estacion, c.nombre_contaminante
HAVING AVG(r.valor_medido) > 35.00
ORDER BY promedio_medido DESC;

-- 6. Agregación continental ponderada sin redundancia (Vista SQL vw_medicion_continente)
SELECT nombre_continente, codigo_indicador, regla_agregacion_continental, valor_continental, paises_con_datos
FROM vw_medicion_continente
WHERE anio = 2022 AND codigo_indicador IN ('CO2_ANUAL_MT', 'CO2_PER_CAPITA_T', 'BOSQUE_PCT')
ORDER BY codigo_indicador, valor_continental DESC;
```

### 4.3 Consultas `UPDATE`

```sql
-- 1. Actualizar el correo electrónico de un usuario
UPDATE usuario
SET email = 'elena.vargas@observatorio.org'
WHERE username = 'DraElenaVargas'
RETURNING id_usuario, username, email;

-- 2. Modificar el estado de notificaciones de una suscripción específica (ejecutable desde la UI)
UPDATE usuario_estacion
SET notificaciones_activas = FALSE
WHERE id_usuario = 1 AND id_estacion = 'COLBOG001'
RETURNING id_usuario, id_estacion, notificaciones_activas;
```

### 4.4 Consultas `DELETE`

```sql
-- 1. Eliminar una suscripción específica (ejecutable en vivo desde el panel de Usuario Demo)
DELETE FROM usuario_estacion
WHERE id_usuario = 5 AND id_estacion = 'COLBOG001'
RETURNING id_usuario, id_estacion;

-- 2. Eliminar una comparación guardada sin dependencias asociadas
DELETE FROM comparacion_guardada
WHERE id_comparacion = 4 AND id_usuario = 1
RETURNING id_comparacion, titulo_comparacion;
```

---

## Fase 5. Integridad y Validación

### 5.1 Verificación de Cero Registros Huérfanos e Integridad Referencial

```sql
-- Verificar cero paises sin continente valido (debe retornar 0)
SELECT COUNT(*) AS paises_huerfanos
FROM pais p LEFT JOIN continente c ON p.id_continente = c.id_continente
WHERE c.id_continente IS NULL;

-- Verificar cero mediciones sin pais o sin indicador valido (debe retornar 0)
SELECT COUNT(*) AS mediciones_huerfanas
FROM medicion_pais mp
LEFT JOIN pais p ON mp.codigo_pais = p.codigo_pais
LEFT JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
WHERE p.codigo_pais IS NULL OR ic.id_indicador IS NULL;

-- Verificar cero registros de calidad sin estacion o contaminante valido (debe retornar 0)
SELECT COUNT(*) AS registros_huerfanos
FROM registro_calidad rc
LEFT JOIN estacion e ON rc.id_estacion = e.id_estacion
LEFT JOIN contaminante c ON rc.id_contaminante = c.id_contaminante
WHERE e.id_estacion IS NULL OR c.id_contaminante IS NULL;
```

- **Protección `ON DELETE RESTRICT`:** Intentar eliminar una estación con lecturas en `registro_calidad` o un país con estaciones es rechazado automáticamente por PostgreSQL con error de violación de llave foránea (`23503`).
- **Validación Automatizada Incluida en el Repositorio:**
  - `pnpm db:verify` ([`database/etl/verify_phase1.mjs`](database/etl/verify_phase1.mjs)): Valida las 16 tablas, 4 vistas, fix ISO3 (`FRA`, `NOR`), agregación ponderada y prueba real de `UPSERT`.
  - `pnpm api:verify` ([`server/verify_phase2.ts`](server/verify_phase2.ts)): Ejecuta **23 pruebas automatizadas** cubriendo `SELECT`, `JOIN`, `INSERT`, `UPDATE`, `DELETE`, `TRANSACTION` (`POST /api/demo/reset`) y cooldown `429` de Open-Meteo.

---

## Cómo Ejecutar el Proyecto Localmente

### Requisitos
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- Node.js 20+ (probado en Node 24) y `pnpm`

### Pasos de Inicio Rápido

```bash
# 1. Instalar dependencias
pnpm install

# 2. Copiar variables de entorno locales
cp .env.example .env

# 3. Levantar PostgreSQL 16 (puerto 5433) y pgAdmin 4 (puerto 5051)
docker compose up -d

# 4. Ejecutar el ETL con datos reales (OWID, Banco Mundial, NASA, NOAA, Open-Meteo)
pnpm db:etl

# 5. Iniciar Frontend (Vite :5173) + Backend API (Hono :3001) en simultáneo
pnpm dev
```

- **Aplicación Web AtmoScope:** `http://localhost:5173`
- **Consola didáctica estilo phpMyAdmin integrada:** Botón **`Rayos-X SQL`** en la barra superior de la web
- **pgAdmin 4 (opcional):** `http://localhost:5051` (`admin@atmoscope.com` / `admin`)

### Scripts Útiles

| Comando | Descripción |
| :--- | :--- |
| `pnpm dev` | Inicia Vite (`:5173`) y el servidor API Hono (`:3001`) con proxy `/api` |
| `pnpm db:etl` | Carga/actualiza datos reales en PostgreSQL 16 (idempotente) |
| `pnpm db:verify` | Verifica integridad, vistas ponderadas y conteos de las 16 tablas |
| `pnpm api:verify` | Ejecuta las 23 pruebas funcionales de lectura y DML de la API |
| `pnpm lint` | Ejecuta el linter `oxlint` (0 errores / 0 advertencias) |
| `pnpm build` | Compila TypeScript (`tsc -b`) y genera el bundle optimizado con code-splitting |
