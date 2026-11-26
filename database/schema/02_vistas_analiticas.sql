-- ============================================================================
-- PROYECTO: ATMOSCOPE - ENTREGA FINAL (GESTION DE LA INFORMACION)
-- ARCHIVO: 02_vistas_analiticas.sql
-- DESCRIPCION: Vistas SQL para agregacion continental ponderada (sin datos
--              derivados redundantes), ultima foto nacional, excedencias OMS
--              y auditoria LEFT JOIN de usuarios/estaciones.
-- ============================================================================

SET client_encoding = 'UTF8';

-- 1. Vista continental ponderada dinamicamente mediante GROUP BY
CREATE OR REPLACE VIEW vw_medicion_continente AS
SELECT
    c.id_continente,
    c.codigo_iso AS codigo_continente,
    c.nombre_continente,
    c.nombre_geojson AS continente_geojson,
    ic.id_indicador,
    ic.codigo_indicador,
    ic.nombre_indicador,
    ic.unidad_medida,
    ic.regla_agregacion_continental,
    mp.anio,
    CASE ic.regla_agregacion_continental
        WHEN 'SUMA' THEN ROUND(SUM(mp.valor)::numeric, 4)
        WHEN 'PONDERADO_POBLACION' THEN ROUND(
            (
                SUM(mp.valor * COALESCE(p.poblacion, 0))
                / NULLIF(
                    SUM(CASE WHEN p.poblacion IS NOT NULL AND p.poblacion > 0 THEN p.poblacion ELSE 0 END),
                    0
                )
            )::numeric,
            4
        )
        WHEN 'PONDERADO_AREA' THEN ROUND(
            (
                SUM(mp.valor * COALESCE(p.area_km2, 0))
                / NULLIF(
                    SUM(CASE WHEN p.area_km2 IS NOT NULL AND p.area_km2 > 0 THEN p.area_km2 ELSE 0 END),
                    0
                )
            )::numeric,
            4
        )
        ELSE ROUND(AVG(mp.valor)::numeric, 4)
    END AS valor_continental,
    COUNT(DISTINCT mp.codigo_pais) AS paises_con_datos
FROM medicion_pais mp
INNER JOIN pais p ON mp.codigo_pais = p.codigo_pais
INNER JOIN continente c ON p.id_continente = c.id_continente
INNER JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
WHERE ic.regla_agregacion_continental <> 'SOLO_GLOBAL'
GROUP BY
    c.id_continente,
    c.codigo_iso,
    c.nombre_continente,
    c.nombre_geojson,
    ic.id_indicador,
    ic.codigo_indicador,
    ic.nombre_indicador,
    ic.unidad_medida,
    ic.regla_agregacion_continental,
    mp.anio;

-- 2. Vista de ultimo valor disponible por pais e indicador
CREATE OR REPLACE VIEW vw_ultimo_indicador_pais AS
SELECT DISTINCT ON (mp.codigo_pais, mp.id_indicador)
    p.codigo_pais,
    p.nombre_pais,
    p.nombre_geojson,
    c.id_continente,
    c.nombre_continente,
    ic.id_indicador,
    ic.codigo_indicador,
    ic.nombre_indicador,
    ic.unidad_medida,
    mp.anio AS ultimo_anio,
    mp.valor AS ultimo_valor
FROM medicion_pais mp
INNER JOIN pais p ON mp.codigo_pais = p.codigo_pais
INNER JOIN continente c ON p.id_continente = c.id_continente
INNER JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
ORDER BY mp.codigo_pais, mp.id_indicador, mp.anio DESC;

-- 3. Vista de excedencias sobre limites peligrosos OMS (evolucion Consulta 3 Momento 2)
CREATE OR REPLACE VIEW vw_excedencias_oms AS
SELECT
    r.id_registro,
    ct.nombre_continente AS continente,
    p.codigo_pais,
    p.nombre_pais AS pais,
    e.id_estacion,
    e.nombre_estacion AS estacion,
    e.tipo_fuente,
    c.codigo_contaminante,
    c.nombre_contaminante AS contaminante,
    c.unidad_medida,
    r.valor_medido,
    c.limite_peligroso_oms,
    ROUND((r.valor_medido - c.limite_peligroso_oms)::numeric, 2) AS exceso_sobre_norma,
    ROUND((((r.valor_medido - c.limite_peligroso_oms) / c.limite_peligroso_oms) * 100)::numeric, 1) AS porcentaje_sobre_norma,
    r.origen_registro,
    r.fecha_hora
FROM registro_calidad r
INNER JOIN estacion e ON r.id_estacion = e.id_estacion
INNER JOIN pais p ON e.codigo_pais = p.codigo_pais
INNER JOIN continente ct ON p.id_continente = ct.id_continente
INNER JOIN contaminante c ON r.id_contaminante = c.id_contaminante
WHERE r.valor_medido > c.limite_peligroso_oms;

-- 4. Vista de auditoria usuarios vs estaciones con LEFT JOIN (evolucion Consulta 4 Momento 2)
CREATE OR REPLACE VIEW vw_auditoria_usuarios_estaciones AS
SELECT
    u.id_usuario,
    u.username,
    u.email,
    u.rol,
    ue.id_estacion,
    e.nombre_estacion,
    e.codigo_pais,
    e.tipo_fuente,
    ue.notificaciones_activas,
    ue.fecha_agregado
FROM usuario u
LEFT JOIN usuario_estacion ue ON u.id_usuario = ue.id_usuario
LEFT JOIN estacion e ON ue.id_estacion = e.id_estacion
ORDER BY u.id_usuario ASC, ue.id_estacion ASC;
