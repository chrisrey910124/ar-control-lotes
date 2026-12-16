package com.example.domain.map

import com.example.data.model.Lot
import com.example.data.model.Project
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.Locale

object LotGpsHelper {
    private val GPS_TAG_REGEX = Regex("""\[GPS:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]""")
    private val PLAIN_COORDS_REGEX = Regex("""(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})""")

    fun extractLatLng(text: String?): Pair<Double, Double>? {
        if (text.isNullOrBlank()) return null
        val match = GPS_TAG_REGEX.find(text) ?: PLAIN_COORDS_REGEX.find(text) ?: return null
        val lat = match.groupValues.getOrNull(1)?.toDoubleOrNull() ?: return null
        val lng = match.groupValues.getOrNull(2)?.toDoubleOrNull() ?: return null
        if (lat !in -90.0..90.0 || lng !in -180.0..180.0) return null
        return lat to lng
    }

    fun formatCoordinates(text: String?): String? {
        val coords = extractLatLng(text) ?: return null
        return String.format(Locale.US, "%.6f, %.6f", coords.first, coords.second)
    }

    fun withGps(features: String, lat: Double, lng: Double): String {
        val safeLat = lat.coerceIn(-90.0, 90.0)
        val safeLng = lng.coerceIn(-180.0, 180.0)
        val formattedTag = String.format(Locale.US, "[GPS:%.6f,%.6f]", safeLat, safeLng)
        val cleaned = features.replace(GPS_TAG_REGEX, "").trim()
        return if (cleaned.isBlank()) formattedTag else "$cleaned $formattedTag"
    }

    fun buildGoogleMapsUrl(lot: Lot, project: Project? = null): String {
        val lotCoords = extractLatLng(lot.features)
        if (lotCoords != null) {
            return String.format(
                Locale.US,
                "https://www.google.com/maps/search/?api=1&query=%.6f,%.6f",
                lotCoords.first,
                lotCoords.second
            )
        }
        val projectCoords = extractLatLng(project?.location) ?: extractLatLng(project?.description)
        if (projectCoords != null) {
            return String.format(
                Locale.US,
                "https://www.google.com/maps/search/?api=1&query=%.6f,%.6f",
                projectCoords.first,
                projectCoords.second
            )
        }
        val queryParts = listOfNotNull(
            project?.name?.takeIf { it.isNotBlank() },
            project?.location?.takeIf { it.isNotBlank() },
            lot.blockNumber.takeIf { it.isNotBlank() },
            lot.lotNumber.takeIf { it.isNotBlank() }
        ).ifEmpty { listOf("Fraccionamiento Residencial") }
        val encoded = URLEncoder.encode(queryParts.joinToString(" "), StandardCharsets.UTF_8.name())
        return "https://www.google.com/maps/search/?api=1&query=$encoded"
    }
}
