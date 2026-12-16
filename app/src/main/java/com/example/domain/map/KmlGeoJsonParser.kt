package com.example.domain.map

import com.squareup.moshi.Moshi
import com.squareup.moshi.Types
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlin.math.max
import kotlin.math.min

data class GeoLotPolygon(
    val id: String,
    val label: String,
    val block: String,
    val lotNumber: String,
    val areaM2: Double?,
    val status: String?,
    val normalizedPoints: List<Pair<Float, Float>>,
    val centroid: Pair<Float, Float>,
    val centerLat: Double?,
    val centerLng: Double?
)

data class GeoMapLayer(
    val format: String,
    val polygons: List<GeoLotPolygon>,
    val centerLat: Double?,
    val centerLng: Double?
)

private data class RawGeoFeature(
    val id: String,
    val label: String,
    val block: String,
    val lotNumber: String,
    val areaM2: Double?,
    val status: String?,
    val geoPoints: List<Pair<Double, Double>> // (lng, lat)
)

object KmlGeoJsonParser {

    private val moshi: Moshi = Moshi.Builder()
        .addLast(KotlinJsonAdapterFactory())
        .build()

    private val mapType = Types.newParameterizedType(
        Map::class.java,
        String::class.java,
        Any::class.java
    )

    fun parse(rawText: String, fileName: String = "mapa.geojson"): GeoMapLayer {
        val trimmed = rawText.trim()
        if (trimmed.isEmpty()) {
            return GeoMapLayer(format = "unknown", polygons = emptyList(), centerLat = null, centerLng = null)
        }
        val isKml = fileName.lowercase().endsWith(".kml") ||
            trimmed.contains("<kml", ignoreCase = true) ||
            trimmed.contains("<Placemark", ignoreCase = true)

        val features = if (isKml) parseKml(trimmed) else parseGeoJson(trimmed)
        val format = if (isKml) "kml" else "geojson"
        if (features.isEmpty()) {
            return GeoMapLayer(format = format, polygons = emptyList(), centerLat = null, centerLng = null)
        }

        var minLat = Double.POSITIVE_INFINITY
        var maxLat = Double.NEGATIVE_INFINITY
        var minLng = Double.POSITIVE_INFINITY
        var maxLng = Double.NEGATIVE_INFINITY

        features.forEach { feat ->
            feat.geoPoints.forEach { (lng, lat) ->
                minLat = min(minLat, lat)
                maxLat = max(maxLat, lat)
                minLng = min(minLng, lng)
                maxLng = max(maxLng, lng)
            }
        }

        val spanLng = max(0.00001, maxLng - minLng)
        val spanLat = max(0.00001, maxLat - minLat)
        val viewW = 1040.0
        val viewH = 660.0
        val padX = 70.0
        val padY = 85.0
        val scale = min(viewW / spanLng, viewH / spanLat)
        val offsetX = padX + (viewW - spanLng * scale) / 2.0
        val offsetY = padY + (viewH - spanLat * scale) / 2.0

        val polygons = features.map { feat ->
            val pts = feat.geoPoints.map { (lng, lat) ->
                val px = (offsetX + (lng - minLng) * scale).toFloat()
                val py = (offsetY + (maxLat - lat) * scale).toFloat()
                px to py
            }
            val cx = pts.map { it.first }.average().toFloat()
            val cy = pts.map { it.second }.average().toFloat()
            val avgLng = feat.geoPoints.map { it.first }.average()
            val avgLat = feat.geoPoints.map { it.second }.average()
            GeoLotPolygon(
                id = feat.id,
                label = feat.label,
                block = feat.block,
                lotNumber = feat.lotNumber,
                areaM2 = feat.areaM2,
                status = feat.status,
                normalizedPoints = pts,
                centroid = cx to cy,
                centerLat = avgLat,
                centerLng = avgLng
            )
        }

        return GeoMapLayer(
            format = format,
            polygons = polygons,
            centerLat = (minLat + maxLat) / 2.0,
            centerLng = (minLng + maxLng) / 2.0
        )
    }

    fun pointInPolygon(x: Float, y: Float, points: List<Pair<Float, Float>>): Boolean {
        if (points.size < 3) return false
        var inside = false
        var j = points.lastIndex
        for (i in points.indices) {
            val xi = points[i].first
            val yi = points[i].second
            val xj = points[j].first
            val yj = points[j].second
            val intersect = ((yi > y) != (yj > y)) &&
                (x < (xj - xi) * (y - yi) / ((yj - yi).let { if (it == 0f) 1e-6f else it }) + xi)
            if (intersect) inside = !inside
            j = i
        }
        return inside
    }

    private fun parseKml(kmlText: String): List<RawGeoFeature> {
        val placemarkRegex = Regex("<Placemark\\b[^>]*>([\\s\\S]*?)</Placemark>", RegexOption.IGNORE_CASE)
        val nameRegex = Regex("<name[^>]*>([\\s\\S]*?)</name>", RegexOption.IGNORE_CASE)
        val simpleDataRegex = Regex("<SimpleData\\s+name=[\"']([^\"']+)[\"'][^>]*>([\\s\\S]*?)</SimpleData>", RegexOption.IGNORE_CASE)
        val extDataRegex = Regex("<Data\\s+name=[\"']([^\"']+)[\"'][^>]*>[\\s\\S]*?<value[^>]*>([\\s\\S]*?)</value>[\\s\\S]*?</Data>", RegexOption.IGNORE_CASE)
        val coordsRegex = Regex("<coordinates[^>]*>([\\s\\S]*?)</coordinates>", RegexOption.IGNORE_CASE)

        val results = mutableListOf<RawGeoFeature>()
        var idx = 1
        placemarkRegex.findAll(kmlText).forEach { m ->
            val body = m.groupValues[1]
            val rawName = stripCdata(nameRegex.find(body)?.groupValues?.get(1).orEmpty()).ifBlank { "Parcela $idx" }
            val props = mutableMapOf<String, String>()
            simpleDataRegex.findAll(body).forEach { sd ->
                props[sd.groupValues[1].lowercase()] = stripCdata(sd.groupValues[2]).trim()
            }
            extDataRegex.findAll(body).forEach { ed ->
                props[ed.groupValues[1].lowercase()] = stripCdata(ed.groupValues[2]).trim()
            }
            val coordsRaw = coordsRegex.find(body)?.groupValues?.get(1).orEmpty()
            val ring = coordsRaw.trim().split(Regex("\\s+")).mapNotNull { token ->
                val parts = token.split(',')
                val lng = parts.getOrNull(0)?.toDoubleOrNull()
                val lat = parts.getOrNull(1)?.toDoubleOrNull()
                if (lng != null && lat != null) lng to lat else null
            }
            if (ring.size >= 3) {
                val (block, lotNum) = extractBlockAndLot(rawName, props)
                val area = (props["area_m2"] ?: props["area"] ?: props["superficie"])?.toDoubleOrNull()
                val status = props["status"] ?: props["estatus"]
                results.add(
                    RawGeoFeature(
                        id = "GEO-$idx",
                        label = rawName,
                        block = block,
                        lotNumber = lotNum,
                        areaM2 = area,
                        status = status,
                        geoPoints = ring
                    )
                )
                idx++
            }
        }
        return results
    }

    @Suppress("UNCHECKED_CAST")
    private fun parseGeoJson(jsonText: String): List<RawGeoFeature> {
        val adapter = moshi.adapter<Map<String, Any>>(mapType)
        val root = try {
            adapter.fromJson(jsonText)
        } catch (_: Exception) {
            null
        } ?: return emptyList()

        val rawFeatures: List<Map<String, Any?>> = when (root["type"]?.toString()) {
            "FeatureCollection" -> (root["features"] as? List<*>)?.mapNotNull { it as? Map<String, Any?> }.orEmpty()
            "Feature" -> listOf(root)
            else -> if (root["geometry"] != null) listOf(mapOf("geometry" to root["geometry"], "properties" to (root["properties"] ?: emptyMap<String, Any?>()))) else emptyList()
        }

        val features = mutableListOf<RawGeoFeature>()
        rawFeatures.forEachIndexed { index, feat ->
            val geom = feat["geometry"] as? Map<*, *> ?: return@forEachIndexed
            val geomType = geom["type"]?.toString()
            val coords = geom["coordinates"]
            val rawRing: List<*>? = when (geomType) {
                "Polygon" -> (coords as? List<*>)?.firstOrNull() as? List<*>
                "MultiPolygon" -> ((coords as? List<*>)?.firstOrNull() as? List<*>)?.firstOrNull() as? List<*>
                "Point" -> {
                    val pt = coords as? List<*>
                    val lng = (pt?.getOrNull(0) as? Number)?.toDouble()
                    val lat = (pt?.getOrNull(1) as? Number)?.toDouble()
                    if (lng != null && lat != null) {
                        val d = 0.00009
                        listOf(
                            listOf(lng - d, lat - d),
                            listOf(lng + d, lat - d),
                            listOf(lng + d, lat + d),
                            listOf(lng - d, lat + d)
                        )
                    } else null
                }
                else -> null
            }

            val geoPoints = rawRing.orEmpty().mapNotNull { pt ->
                val pair = pt as? List<*>
                val lng = (pair?.getOrNull(0) as? Number)?.toDouble()
                val lat = (pair?.getOrNull(1) as? Number)?.toDouble()
                if (lng != null && lat != null) lng to lat else null
            }
            if (geoPoints.size < 3) return@forEachIndexed

            val rawProps = (feat["properties"] as? Map<*, *>).orEmpty()
            val props = mutableMapOf<String, String>()
            rawProps.forEach { (k, v) ->
                if (k != null && v != null) props[k.toString().lowercase()] = v.toString()
            }
            val label = props["name"] ?: props["label"] ?: props["title"] ?: "Parcela ${index + 1}"
            val (block, lotNum) = extractBlockAndLot(label, props)
            val area = (props["area_m2"] ?: props["area"] ?: props["superficie"])?.toDoubleOrNull()
            val status = props["status"] ?: props["estatus"]

            features.add(
                RawGeoFeature(
                    id = feat["id"]?.toString() ?: "GEO-${index + 1}",
                    label = label,
                    block = block,
                    lotNumber = lotNum,
                    areaM2 = area,
                    status = status,
                    geoPoints = geoPoints
                )
            )
        }
        return features
    }

    private fun extractBlockAndLot(label: String, props: Map<String, String>): Pair<String, String> {
        val blockMatch = Regex("(?:MZA|MZ|MANZANA|BLOQUE)[\\s\\-_:]*([A-Z0-9]+)", RegexOption.IGNORE_CASE).find(label)
        val lotMatch = Regex("(?:LOTE|LOT|LT|L)[\\s\\-_:]*([0-9]+[A-Z]?)", RegexOption.IGNORE_CASE).find(label)
            ?: Regex("([0-9]+)$").find(label)
        val block = (props["block"] ?: props["manzana"] ?: blockMatch?.groupValues?.get(1).orEmpty()).trim()
        val lotNum = (props["lot_number"] ?: props["lote"] ?: lotMatch?.groupValues?.get(1).orEmpty()).trim()
        return block to lotNum
    }

    private fun stripCdata(raw: String): String {
        return raw.replace(Regex("<!\\[CDATA\\[([\\s\\S]*?)]]>"), "$1").trim()
    }
}
