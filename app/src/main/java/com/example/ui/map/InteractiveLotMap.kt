package com.example.ui.map

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.ViewInAr
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Project
import com.example.domain.map.GeoLotPolygon
import com.example.domain.map.GeoMapLayer
import com.example.domain.map.KmlGeoJsonParser
import com.example.domain.map.LotGpsHelper
import com.example.ui.components.ArActionButton
import com.example.ui.components.ArOutlinedActionButton
import com.example.ui.theme.ArAccentGold
import com.example.ui.theme.ArNavyDark
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import com.example.ui.theme.LotBlocked
import com.example.ui.theme.LotInProcess
import com.example.ui.theme.LotPreReserved
import com.example.ui.theme.LotReserved
import com.example.ui.theme.LotSold
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun InteractiveLotMap(
    lots: List<Lot>,
    selectedLot: Lot?,
    projectName: String = "",
    activeProject: Project? = null,
    geoMapLayer: GeoMapLayer? = null,
    collectionAlertLotIds: Set<Long> = emptySet(),
    recentlySoldLotIds: Set<Long> = emptySet(),
    advisorMode: Boolean = false,
    onLotSelected: (Lot) -> Unit,
    onQuoteRequested: (Lot) -> Unit,
    onChangeStatusRequested: (Lot) -> Unit,
    onReserveRequested: (Lot) -> Unit = {},
    onSellRequested: (Lot) -> Unit = {},
    onCancelReservationRequested: (Lot) -> Unit = {},
    onUpdateLotGps: (Lot, Double, Double) -> Unit = { _, _, _ -> },
    onCreateOrImportRequested: () -> Unit = {},
    onImportGeoFile: (rawText: String, fileName: String) -> Unit = { _, _ -> },
    onClearGeoFile: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var scale by rememberSaveable { mutableFloatStateOf(1f) }
    var offsetX by rememberSaveable { mutableFloatStateOf(0f) }
    var offsetY by rememberSaveable { mutableFloatStateOf(0f) }
    var is3DMode by rememberSaveable { mutableStateOf(false) }
    var isoAngleDeg by rememberSaveable { mutableFloatStateOf(30f) }
    var statusFilterName by rememberSaveable { mutableStateOf<String?>(null) }
    val statusFilter = statusFilterName?.let { name -> LotStatus.entries.firstOrNull { it.name == name } }
    val offset = Offset(offsetX, offsetY)

    val geoFilePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            try {
                val rawText = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }.orEmpty()
                if (rawText.isNotBlank()) {
                    val fileName = uri.lastPathSegment?.substringAfterLast('/') ?: "plano.geojson"
                    onImportGeoFile(rawText, fileName)
                }
            } catch (_: Exception) { }
        }
    }

    val infiniteTransition = rememberInfiniteTransition(label = "recently_sold_pulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.35f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulse_alpha"
    )

    val transformState = rememberTransformableState { zoomChange, panChange, _ ->
        scale = (scale * zoomChange).coerceIn(0.5f, 3.5f)
        offsetX += panChange.x
        offsetY += panChange.y
    }

    val textMeasurer = rememberTextMeasurer()

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .clipToBounds()
            .testTag("interactive_lot_map_container")
    ) {
        val isLandscapeWide = maxWidth >= 600.dp && maxWidth > maxHeight
        val containerMaxHeight = maxHeight

        if (lots.isEmpty() && (geoMapLayer == null || geoMapLayer.polygons.isEmpty())) {
            // Cero datos ficticios: estado vacío limpio con botón real de acción
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier
                            .widthIn(max = 420.dp)
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Map,
                            contentDescription = null,
                            tint = ArPrimaryBlue,
                            modifier = Modifier.size(44.dp)
                        )
                        Text(
                            text = "Sin lotes en el plano maestro",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp
                        )
                        Text(
                            text = "Crea un proyecto inmobiliario o importa tu archivo de lotes (.csv, .kml o .geojson) para visualizar el plano 2D y la maqueta 3D isométrica.",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        ArActionButton(
                            onClick = onCreateOrImportRequested,
                            modifier = Modifier.testTag("btn_empty_map_create_project")
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Crear Proyecto o Importar Lotes")
                        }
                        ArOutlinedActionButton(
                            onClick = {
                                geoFilePickerLauncher.launch(
                                    arrayOf(
                                        "application/vnd.google-earth.kml+xml",
                                        "application/geo+json",
                                        "application/json",
                                        "text/xml",
                                        "application/octet-stream",
                                        "*/*"
                                    )
                                )
                            },
                            modifier = Modifier.testTag("btn_empty_map_import_geo")
                        ) {
                            Icon(Icons.Default.Layers, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Cargar Capa KML / GeoJSON")
                        }
                    }
                }
            }
            return@BoxWithConstraints
        }

        Row(modifier = Modifier.fillMaxSize()) {
            // Left / Main Map Canvas Area
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clipToBounds()
            ) {
                // 1. Interactive Drawing Canvas (2D, KML/GeoJSON Overlay, or 3D Isometric)
                Canvas(
                    modifier = Modifier
                        .fillMaxSize()
                        .transformable(state = transformState)
                        .pointerInput(lots, geoMapLayer, scale, offsetX, offsetY, is3DMode, isoAngleDeg) {
                            detectTapGestures { tapOffset ->
                                val canvasX = (tapOffset.x - offsetX) / scale
                                val canvasY = (tapOffset.y - offsetY) / scale

                                val hitLot = if (!is3DMode && geoMapLayer != null && geoMapLayer.polygons.isNotEmpty()) {
                                    val hitPoly = geoMapLayer.polygons.firstOrNull { poly ->
                                        KmlGeoJsonParser.pointInPolygon(canvasX, canvasY, poly.normalizedPoints)
                                    }
                                    if (hitPoly != null) {
                                        matchPolygonToLot(hitPoly, lots)
                                    } else {
                                        null
                                    }
                                } else if (!is3DMode) {
                                    lots.firstOrNull { lot ->
                                        canvasX >= lot.canvasX &&
                                            canvasX <= (lot.canvasX + lot.canvasWidth) &&
                                            canvasY >= lot.canvasY &&
                                            canvasY <= (lot.canvasY + lot.canvasHeight)
                                    }
                                } else {
                                    lots.firstOrNull { lot ->
                                        val proj = projectIsometricCenter(lot, isoAngleDeg)
                                        val dx = canvasX - proj.x
                                        val dy = canvasY - proj.y
                                        dx in -55f..55f && dy in -45f..45f
                                    }
                                }

                                if (hitLot != null) {
                                    onLotSelected(hitLot)
                                }
                            }
                        }
                        .graphicsLayer(
                            scaleX = scale,
                            scaleY = scale,
                            translationX = offset.x,
                            translationY = offset.y
                        )
                ) {
                    drawBlueprintTerrain()
                    if (!is3DMode && geoMapLayer != null && geoMapLayer.polygons.isNotEmpty()) {
                        geoMapLayer.polygons.forEach { poly ->
                            val matchedLot = matchPolygonToLot(poly, lots)
                            val effectiveStatus = matchedLot?.status ?: parseGeoStatusFallback(poly.status)
                            val matchesFilter = statusFilter == null || effectiveStatus == statusFilter
                            drawGeoPolygonParcel(
                                poly = poly,
                                matchedLot = matchedLot,
                                effectiveStatus = effectiveStatus,
                                isSelected = matchedLot != null && matchedLot.id == selectedLot?.id,
                                matchesFilter = matchesFilter,
                                hasCollectionAlert = matchedLot != null && matchedLot.id in collectionAlertLotIds,
                                isRecentlySoldPulse = matchedLot != null && matchedLot.id in recentlySoldLotIds,
                                pulseAlpha = pulseAlpha,
                                textMeasurer = textMeasurer
                            )
                        }
                    } else if (!is3DMode) {
                        drawDynamicBlockLabels(lots, textMeasurer)
                        lots.forEach { lot ->
                            val matchesFilter = statusFilter == null || lot.status == statusFilter
                            drawLotParcel(
                                lot = lot,
                                isSelected = lot.id == selectedLot?.id,
                                matchesFilter = matchesFilter,
                                hasCollectionAlert = lot.id in collectionAlertLotIds,
                                isRecentlySoldPulse = lot.id in recentlySoldLotIds,
                                pulseAlpha = pulseAlpha,
                                textMeasurer = textMeasurer
                            )
                        }
                    } else {
                        val sortedIsoLots = lots.sortedBy { it.canvasX + it.canvasY }
                        sortedIsoLots.forEach { lot ->
                            val matchesFilter = statusFilter == null || lot.status == statusFilter
                            drawIsometricLotPrism(
                                lot = lot,
                                isSelected = lot.id == selectedLot?.id,
                                matchesFilter = matchesFilter,
                                angleDeg = isoAngleDeg,
                                textMeasurer = textMeasurer
                            )
                        }
                    }
                }

                // 2. Top Filter & 2D/3D Switch Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp)
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    FilterChip(
                        selected = is3DMode,
                        onClick = { is3DMode = !is3DMode },
                        leadingIcon = {
                            Icon(Icons.Default.ViewInAr, contentDescription = null, modifier = Modifier.size(16.dp))
                        },
                        label = { Text(if (is3DMode) "Vista 3D Activa" else "Cambiar a 3D", fontSize = 11.sp, fontWeight = FontWeight.Bold) },
                        modifier = Modifier.testTag("toggle_map_3d")
                    )
                    FilterChip(
                        selected = geoMapLayer != null,
                        onClick = {
                            geoFilePickerLauncher.launch(
                                arrayOf(
                                    "application/vnd.google-earth.kml+xml",
                                    "application/geo+json",
                                    "application/json",
                                    "text/xml",
                                    "application/octet-stream",
                                    "*/*"
                                )
                            )
                        },
                        leadingIcon = {
                            Icon(Icons.Default.Layers, contentDescription = null, modifier = Modifier.size(16.dp))
                        },
                        label = {
                            Text(
                                if (geoMapLayer != null) "Capa ${geoMapLayer.format.uppercase()} (${geoMapLayer.polygons.size})" else "Capa KML/GeoJSON",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        },
                        modifier = Modifier.testTag("btn_import_kml_geojson")
                    )
                    if (geoMapLayer != null) {
                        FilterChip(
                            selected = false,
                            onClick = onClearGeoFile,
                            label = { Text("Quitar KML", fontSize = 11.sp) },
                            modifier = Modifier.testTag("btn_clear_kml_geojson")
                        )
                    }
                    FilterChip(
                        selected = statusFilter == null,
                        onClick = { statusFilterName = null },
                        label = { Text("Todos (${lots.size})", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = statusFilter == LotStatus.AVAILABLE,
                        onClick = { statusFilterName = LotStatus.AVAILABLE.name },
                        label = { Text("Disponibles", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = statusFilter == LotStatus.RESERVED,
                        onClick = { statusFilterName = LotStatus.RESERVED.name },
                        label = { Text("Apartados", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = statusFilter == LotStatus.PRE_RESERVED,
                        onClick = { statusFilterName = LotStatus.PRE_RESERVED.name },
                        label = { Text("Reservados", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = statusFilter == LotStatus.SOLD,
                        onClick = { statusFilterName = LotStatus.SOLD.name },
                        label = { Text("Vendidos", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = statusFilter == LotStatus.IN_PROCESS,
                        onClick = { statusFilterName = LotStatus.IN_PROCESS.name },
                        label = { Text("En proceso", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = statusFilter == LotStatus.BLOCKED,
                        onClick = { statusFilterName = LotStatus.BLOCKED.name },
                        label = { Text("Bloqueados", fontSize = 11.sp) }
                    )
                }

                // 3D Isometric Angle Slider
                if (is3DMode) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = ArNavyDark.copy(alpha = 0.88f),
                        border = BorderStroke(1.dp, ArPrimaryBlue.copy(alpha = 0.45f)),
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(top = 60.dp, start = 12.dp)
                            .widthIn(max = 220.dp)
                    ) {
                        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                            Text(
                                text = "Ángulo 3D: ${isoAngleDeg.toInt()}°",
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Slider(
                                value = isoAngleDeg,
                                onValueChange = { isoAngleDeg = it },
                                valueRange = 15f..60f
                            )
                        }
                    }
                }

                // Compass Rose (Top Right)
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(top = 64.dp, end = 16.dp),
                    shape = CircleShape,
                    color = ArNavyDark.copy(alpha = 0.85f),
                    shadowElevation = 4.dp
                ) {
                    Column(
                        modifier = Modifier.padding(8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            imageVector = Icons.Default.Navigation,
                            contentDescription = "Norte",
                            tint = ArAccentGold,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = "N",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                    }
                }

                // Zoom Controls & Center Button (Center Right, >= 48.dp touch targets)
                Column(
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .padding(end = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = ArNavyDark.copy(alpha = 0.92f),
                        shadowElevation = 6.dp
                    ) {
                        Column {
                            IconButton(
                                onClick = { scale = (scale * 1.25f).coerceAtMost(3.5f) },
                                modifier = Modifier.minimumInteractiveComponentSize()
                            ) {
                                Icon(Icons.Default.Add, contentDescription = "Acercar", tint = Color.White)
                            }
                            IconButton(
                                onClick = { scale = (scale / 1.25f).coerceAtLeast(0.5f) },
                                modifier = Modifier.minimumInteractiveComponentSize()
                            ) {
                                Icon(Icons.Default.Remove, contentDescription = "Alejar", tint = Color.White)
                            }
                            IconButton(
                                onClick = {
                                    scale = 1.0f
                                    offsetX = 0f
                                    offsetY = 0f
                                },
                                modifier = Modifier.minimumInteractiveComponentSize()
                            ) {
                                Icon(Icons.Default.CenterFocusStrong, contentDescription = "Centrar", tint = ArAccentGold)
                            }
                        }
                    }
                }

                // Project Label when no bottom card hides it
                androidx.compose.animation.AnimatedVisibility(
                    visible = selectedLot == null || isLandscapeWide,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(start = 12.dp, bottom = 10.dp),
                    enter = fadeIn(),
                    exit = fadeOut()
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = ArNavyDark.copy(alpha = 0.78f)
                    ) {
                        Text(
                            text = "${projectName.ifBlank { "Proyecto Activo" }} · ${if (is3DMode) "3D Isométrico" else "Plano 2D"}",
                            color = Color(0xFF94A3B8),
                            fontSize = 9.sp,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }

                // Portrait Selected Lot Bottom Sheet
                if (!isLandscapeWide) {
                    androidx.compose.animation.AnimatedVisibility(
                        visible = selectedLot != null,
                        modifier = Modifier.align(Alignment.BottomCenter),
                        enter = slideInVertically { it } + fadeIn(),
                        exit = slideOutVertically { it } + fadeOut()
                    ) {
                        if (selectedLot != null) {
                            SelectedLotDetailCard(
                                lot = selectedLot,
                                project = activeProject,
                                advisorMode = advisorMode,
                                hasCollectionAlert = selectedLot.id in collectionAlertLotIds,
                                onClose = { onLotSelected(selectedLot) },
                                onQuote = { onQuoteRequested(selectedLot) },
                                onChangeStatus = { onChangeStatusRequested(selectedLot) },
                                onReserve = { onReserveRequested(selectedLot) },
                                onSell = { onSellRequested(selectedLot) },
                                onCancelReservation = { onCancelReservationRequested(selectedLot) },
                                onUpdateGps = { lat, lng -> onUpdateLotGps(selectedLot, lat, lng) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = containerMaxHeight * 0.54f)
                                    .padding(12.dp)
                            )
                        }
                    }
                }
            }

            // Landscape Side-by-Side Detail Panel
            if (isLandscapeWide) {
                AnimatedVisibility(
                    visible = selectedLot != null,
                    enter = slideInHorizontally { it } + fadeIn(),
                    exit = slideOutHorizontally { it } + fadeOut()
                ) {
                    if (selectedLot != null) {
                        SelectedLotDetailCard(
                            lot = selectedLot,
                            project = activeProject,
                            advisorMode = advisorMode,
                            hasCollectionAlert = selectedLot.id in collectionAlertLotIds,
                            onClose = { onLotSelected(selectedLot) },
                            onQuote = { onQuoteRequested(selectedLot) },
                            onChangeStatus = { onChangeStatusRequested(selectedLot) },
                            onReserve = { onReserveRequested(selectedLot) },
                            onSell = { onSellRequested(selectedLot) },
                            onCancelReservation = { onCancelReservationRequested(selectedLot) },
                            onUpdateGps = { lat, lng -> onUpdateLotGps(selectedLot, lat, lng) },
                            modifier = Modifier
                                .widthIn(min = 280.dp, max = 360.dp)
                                .fillMaxHeight()
                                .padding(top = 12.dp, end = 12.dp, bottom = 12.dp)
                        )
                    }
                }
            }
        }
    }
}

// -------------------------------------------------------------
// CANVAS DRAWING EXTENSIONS (ZERO FICTITIOUS STREETS/AMENITIES)
// -------------------------------------------------------------
private fun DrawScope.drawBlueprintTerrain() {
    drawRect(color = Color(0xFF0F172A))

    val gridSize = 40f
    var x = 0f
    while (x < 1400f) {
        drawLine(
            color = Color(0xFF1E293B),
            start = Offset(x, 0f),
            end = Offset(x, 1000f),
            strokeWidth = 1f
        )
        x += gridSize
    }

    var y = 0f
    while (y < 1000f) {
        drawLine(
            color = Color(0xFF1E293B),
            start = Offset(0f, y),
            end = Offset(1400f, y),
            strokeWidth = 1f
        )
        y += gridSize
    }
}

private fun DrawScope.drawDynamicBlockLabels(lots: List<Lot>, textMeasurer: TextMeasurer) {
    val byBlock = lots.groupBy { it.blockNumber }
    byBlock.forEach { (blockName, blockLots) ->
        val minX = blockLots.minOfOrNull { it.canvasX } ?: 40f
        val minY = (blockLots.minOfOrNull { it.canvasY } ?: 60f) - 24f
        drawText(
            textMeasurer = textMeasurer,
            text = blockName,
            topLeft = Offset(minX, minY.coerceAtLeast(16f)),
            style = TextStyle(color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.Bold)
        )
    }
}

private fun matchPolygonToLot(poly: GeoLotPolygon, lots: List<Lot>): Lot? {
    val cleanPolyLot = poly.lotNumber.replace("L-", "", ignoreCase = true).trimStart('0').ifBlank { poly.lotNumber }
    val cleanPolyBlock = poly.block.replace("MZA-", "", ignoreCase = true).trim()
    return lots.firstOrNull { lot ->
        val cleanLotNum = lot.lotNumber.replace("L-", "", ignoreCase = true).trimStart('0').ifBlank { lot.lotNumber }
        val cleanLotBlock = lot.blockNumber.replace("MZA-", "", ignoreCase = true).trim()
        val lotMatches = lot.lotNumber.equals(poly.lotNumber, ignoreCase = true) ||
            (cleanPolyLot.isNotBlank() && cleanLotNum.equals(cleanPolyLot, ignoreCase = true))
        val blockMatches = cleanPolyBlock.isBlank() ||
            lot.blockNumber.equals(poly.block, ignoreCase = true) ||
            cleanLotBlock.equals(cleanPolyBlock, ignoreCase = true)
        lotMatches && blockMatches
    }
}

private fun parseGeoStatusFallback(raw: String?): LotStatus {
    val s = raw?.trim()?.lowercase().orEmpty()
    return when {
        s.contains("vend") || s == "sold" -> LotStatus.SOLD
        s.contains("apart") || s.contains("reserv") -> LotStatus.RESERVED
        s.contains("bloq") -> LotStatus.BLOCKED
        s.contains("proc") -> LotStatus.IN_PROCESS
        else -> LotStatus.AVAILABLE
    }
}

private fun DrawScope.drawGeoPolygonParcel(
    poly: GeoLotPolygon,
    matchedLot: Lot?,
    effectiveStatus: LotStatus,
    isSelected: Boolean,
    matchesFilter: Boolean,
    hasCollectionAlert: Boolean,
    isRecentlySoldPulse: Boolean,
    pulseAlpha: Float,
    textMeasurer: TextMeasurer
) {
    if (poly.normalizedPoints.size < 3) return
    val baseColor = statusColorFor(effectiveStatus)
    val alpha = if (matchesFilter) 0.72f else 0.2f

    val path = Path().apply {
        val first = poly.normalizedPoints.first()
        moveTo(first.first, first.second)
        poly.normalizedPoints.drop(1).forEach { pt ->
            lineTo(pt.first, pt.second)
        }
        close()
    }
    drawPath(path = path, color = baseColor.copy(alpha = alpha), style = Fill)

    val strokeColor = when {
        isSelected -> Color(0xFF38BDF8)
        isRecentlySoldPulse -> ArAccentGold.copy(alpha = pulseAlpha)
        else -> Color(0xFFE2E8F0).copy(alpha = 0.7f)
    }
    val strokeWidth = if (isSelected || isRecentlySoldPulse) 4f else 1.8f
    drawPath(path = path, color = strokeColor, style = Stroke(width = strokeWidth))

    val labelText = matchedLot?.let { "${it.blockNumber}-${it.lotNumber}" } ?: poly.label.take(12)
    drawText(
        textMeasurer = textMeasurer,
        text = if (hasCollectionAlert) "⚠ $labelText" else labelText,
        topLeft = Offset((poly.centroid.first - 24f).coerceAtLeast(8f), (poly.centroid.second - 8f).coerceAtLeast(8f)),
        style = TextStyle(color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
    )
}

private fun DrawScope.drawLotParcel(
    lot: Lot,
    isSelected: Boolean,
    matchesFilter: Boolean,
    hasCollectionAlert: Boolean = false,
    isRecentlySoldPulse: Boolean = false,
    pulseAlpha: Float = 1f,
    textMeasurer: TextMeasurer
) {
    val baseColor = statusColorFor(lot.status)
    val alpha = if (matchesFilter) 0.85f else 0.25f
    val fillColor = baseColor.copy(alpha = alpha)

    val topLeft = Offset(lot.canvasX, lot.canvasY)
    val size = Size(lot.canvasWidth, lot.canvasHeight)

    drawRoundRect(
        color = fillColor,
        topLeft = topLeft,
        size = size,
        cornerRadius = CornerRadius(8f, 8f),
        style = Fill
    )

    val strokeColor = when {
        isSelected -> Color(0xFF38BDF8)
        isRecentlySoldPulse -> ArAccentGold.copy(alpha = pulseAlpha)
        hasCollectionAlert -> LotReserved
        else -> Color(0xFF334155)
    }
    val strokeWidth = if (isSelected || isRecentlySoldPulse) 4f else if (hasCollectionAlert) 2.5f else 1.5f
    drawRoundRect(
        color = strokeColor,
        topLeft = topLeft,
        size = size,
        cornerRadius = CornerRadius(8f, 8f),
        style = Stroke(width = strokeWidth)
    )

    if (isSelected || isRecentlySoldPulse) {
        drawRoundRect(
            color = (if (isRecentlySoldPulse) LotSold else Color(0xFF38BDF8)).copy(alpha = 0.35f * pulseAlpha),
            topLeft = Offset(lot.canvasX - 4f, lot.canvasY - 4f),
            size = Size(lot.canvasWidth + 8f, lot.canvasHeight + 8f),
            cornerRadius = CornerRadius(12f, 12f),
            style = Stroke(width = 3f)
        )
    }

    val lotNumberText = "${lot.blockNumber}-${lot.lotNumber}"
    drawText(
        textMeasurer = textMeasurer,
        text = lotNumberText.take(10),
        topLeft = Offset(lot.canvasX + 8f, lot.canvasY + 12f),
        style = TextStyle(color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
    )

    drawText(
        textMeasurer = textMeasurer,
        text = "${lot.areaM2.toInt()} m²",
        topLeft = Offset(lot.canvasX + 8f, lot.canvasY + 34f),
        style = TextStyle(color = Color(0xFFE2E8F0), fontSize = 10.sp, fontWeight = FontWeight.Medium)
    )

    if (hasCollectionAlert) {
        drawText(
            textMeasurer = textMeasurer,
            text = "⚠ MORA",
            topLeft = Offset(lot.canvasX + 8f, lot.canvasY + 52f),
            style = TextStyle(color = Color(0xFFFDE047), fontSize = 9.sp, fontWeight = FontWeight.ExtraBold)
        )
    }

    drawText(
        textMeasurer = textMeasurer,
        text = lot.status.displayName.uppercase(),
        topLeft = Offset(lot.canvasX + 8f, lot.canvasY + lot.canvasHeight - 22f),
        style = TextStyle(color = Color.White.copy(alpha = 0.9f), fontSize = 8.sp, fontWeight = FontWeight.Bold)
    )
}

private fun projectIsoPoint(x: Float, y: Float, z: Float, angleDeg: Float): Offset {
    val rad = Math.toRadians(angleDeg.toDouble()).toFloat()
    val cosA = cos(rad)
    val sinA = sin(rad)
    val sx = 420f + (x - y) * cosA * 0.72f
    val sy = 140f + (x + y) * sinA * 0.65f - z
    return Offset(sx, sy)
}

private fun projectIsometricCenter(lot: Lot, angleDeg: Float): Offset {
    val cx = lot.canvasX + lot.canvasWidth * 0.5f
    val cy = lot.canvasY + lot.canvasHeight * 0.5f
    return projectIsoPoint(cx, cy, 18f, angleDeg)
}

private fun DrawScope.drawIsometricLotPrism(
    lot: Lot,
    isSelected: Boolean,
    matchesFilter: Boolean,
    angleDeg: Float,
    textMeasurer: TextMeasurer
) {
    val baseColor = statusColorFor(lot.status)
    val alpha = if (matchesFilter) 0.92f else 0.25f
    val heightZ = when (lot.status) {
        LotStatus.SOLD -> 28f
        LotStatus.RESERVED, LotStatus.PRE_RESERVED -> 22f
        else -> 14f
    }
    val x0 = lot.canvasX + 4f
    val y0 = lot.canvasY + 4f
    val x1 = lot.canvasX + lot.canvasWidth - 4f
    val y1 = lot.canvasY + lot.canvasHeight - 4f

    val topA = projectIsoPoint(x0, y0, heightZ, angleDeg)
    val topB = projectIsoPoint(x1, y0, heightZ, angleDeg)
    val topC = projectIsoPoint(x1, y1, heightZ, angleDeg)
    val topD = projectIsoPoint(x0, y1, heightZ, angleDeg)

    val botB = projectIsoPoint(x1, y0, 0f, angleDeg)
    val botC = projectIsoPoint(x1, y1, 0f, angleDeg)
    val botD = projectIsoPoint(x0, y1, 0f, angleDeg)

    // Right extruded face
    val rightFace = Path().apply {
        moveTo(topB.x, topB.y)
        lineTo(topC.x, topC.y)
        lineTo(botC.x, botC.y)
        lineTo(botB.x, botB.y)
        close()
    }
    drawPath(rightFace, color = baseColor.copy(alpha = alpha * 0.62f))

    // Front-left extruded face
    val frontFace = Path().apply {
        moveTo(topD.x, topD.y)
        lineTo(topC.x, topC.y)
        lineTo(botC.x, botC.y)
        lineTo(botD.x, botD.y)
        close()
    }
    drawPath(frontFace, color = baseColor.copy(alpha = alpha * 0.78f))

    // Top face
    val topFace = Path().apply {
        moveTo(topA.x, topA.y)
        lineTo(topB.x, topB.y)
        lineTo(topC.x, topC.y)
        lineTo(topD.x, topD.y)
        close()
    }
    drawPath(topFace, color = baseColor.copy(alpha = alpha))
    drawPath(
        topFace,
        color = if (isSelected) Color(0xFF38BDF8) else Color(0xFF0F172A),
        style = Stroke(width = if (isSelected) 3.5f else 1.2f)
    )

    val center = projectIsometricCenter(lot, angleDeg)
    drawText(
        textMeasurer = textMeasurer,
        text = lot.lotNumber,
        topLeft = Offset(center.x - 16f, center.y - 8f),
        style = TextStyle(color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
    )
}

private fun statusColorFor(status: LotStatus): Color {
    return when (status) {
        LotStatus.AVAILABLE -> LotAvailable
        LotStatus.RESERVED -> LotReserved
        LotStatus.PRE_RESERVED -> LotPreReserved
        LotStatus.SOLD -> LotSold
        LotStatus.BLOCKED -> LotBlocked
        LotStatus.IN_PROCESS -> LotInProcess
    }
}

// -------------------------------------------------------------
// SELECTED LOT DETAIL SHEET / SIDE CARD
// -------------------------------------------------------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SelectedLotDetailCard(
    lot: Lot,
    project: Project? = null,
    advisorMode: Boolean = false,
    hasCollectionAlert: Boolean = false,
    onClose: () -> Unit,
    onQuote: () -> Unit,
    onChangeStatus: () -> Unit,
    onReserve: () -> Unit = {},
    onSell: () -> Unit = {},
    onCancelReservation: () -> Unit = {},
    onUpdateGps: (Double, Double) -> Unit = { _, _ -> },
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val statusColor = statusColorFor(lot.status)
    val currencyFormat = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))
    val existingCoords = remember(lot.features) { LotGpsHelper.extractLatLng(lot.features) }
    val mapsUrl = remember(lot, project) { LotGpsHelper.buildGoogleMapsUrl(lot, project) }

    var showGpsDialog by rememberSaveable(lot.id) { mutableStateOf(false) }
    var latInput by rememberSaveable(lot.id) { mutableStateOf(existingCoords?.first?.toString().orEmpty()) }
    var lngInput by rememberSaveable(lot.id) { mutableStateOf(existingCoords?.second?.toString().orEmpty()) }
    var gpsStatusNote by rememberSaveable(lot.id) { mutableStateOf<String?>(null) }

    @SuppressLint("MissingPermission")
    fun readDeviceLastGps(): Pair<Double, Double>? {
        val fineGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fineGranted && !coarseGranted) return null
        return try {
            val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
            val loc = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER)
            if (loc != null) loc.latitude to loc.longitude else null
        } catch (_: Exception) {
            null
        }
    }

    val gpsPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            val found = readDeviceLastGps()
            if (found != null) {
                latInput = String.format(Locale.US, "%.6f", found.first)
                lngInput = String.format(Locale.US, "%.6f", found.second)
                gpsStatusNote = "Ubicación GPS obtenida del dispositivo. Confirma para guardar."
            } else {
                gpsStatusNote = "Permiso concedido, pero sin señal GPS reciente. Captura las coordenadas manualmente."
            }
        } else {
            gpsStatusNote = "Permiso de ubicación omitido. Puedes ingresar latitud y longitud manualmente."
        }
        showGpsDialog = true
    }

    Card(
        modifier = modifier.testTag("selected_lot_detail_card"),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = ArNavyDark),
        elevation = CardDefaults.cardElevation(defaultElevation = 10.dp)
    ) {
        Column(
            modifier = Modifier
                .padding(16.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = "${lot.blockNumber} • ${lot.lotNumber}",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = statusColor.copy(alpha = 0.2f),
                        border = BorderStroke(1.dp, statusColor)
                    ) {
                        Text(
                            text = lot.status.displayName,
                            color = statusColor,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }
                IconButton(
                    onClick = onClose,
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Icon(Icons.Default.Close, contentDescription = "Cerrar ficha", tint = Color(0xFF94A3B8))
                }
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = lot.features.ifBlank { "Lote registrado en inventario oficial." },
                color = Color(0xFF94A3B8),
                fontSize = 12.sp
            )

            if (hasCollectionAlert) {
                Spacer(modifier = Modifier.height(6.dp))
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = LotSold.copy(alpha = 0.18f),
                    border = BorderStroke(1.dp, LotSold.copy(alpha = 0.55f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(Icons.Default.Warning, contentDescription = null, tint = LotReserved, modifier = Modifier.size(16.dp))
                        Text(
                            text = "Alerta de Cobranza: Cuota con días de mora detectados.",
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            if (existingCoords != null) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = String.format(Locale.US, "GPS Predio: %.6f, %.6f", existingCoords.first, existingCoords.second),
                    color = LotAvailable,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text("Superficie", color = Color(0xFF64748B), fontSize = 11.sp)
                    Text("${lot.areaM2} m²", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                Column {
                    Text("Precio de Lista", color = Color(0xFF64748B), fontSize = 11.sp)
                    Text(currencyFormat.format(lot.listPrice), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text("Precio Contado (-10%)", color = Color(0xFF64748B), fontSize = 11.sp)
                    Text(currencyFormat.format(lot.cashPrice), color = LotAvailable, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }

            Spacer(modifier = Modifier.height(8.dp))
            if (lot.northBoundary.isNotBlank() || lot.southBoundary.isNotBlank()) {
                Text(
                    text = "Colindancias: N: ${lot.northBoundary} • S: ${lot.southBoundary}",
                    color = Color(0xFF94A3B8),
                    fontSize = 11.sp
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (lot.status == LotStatus.AVAILABLE) {
                    ArActionButton(
                        onClick = onReserve,
                        modifier = Modifier.testTag("btn_reserve_lot"),
                        colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text("Apartar", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    ArActionButton(
                        onClick = onSell,
                        modifier = Modifier.testTag("btn_sell_lot"),
                        colors = ButtonDefaults.buttonColors(containerColor = LotAvailable),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text("Vender", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                } else if (lot.status == LotStatus.RESERVED || lot.status == LotStatus.PRE_RESERVED) {
                    ArActionButton(
                        onClick = onSell,
                        modifier = Modifier.testTag("btn_convert_sale"),
                        colors = ButtonDefaults.buttonColors(containerColor = LotAvailable),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text("A Venta", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    ArOutlinedActionButton(
                        onClick = onCancelReservation,
                        modifier = Modifier.testTag("btn_cancel_reservation"),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = LotSold),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text("Liberar", fontSize = 12.sp)
                    }
                }

                ArActionButton(
                    onClick = onQuote,
                    modifier = Modifier.testTag("btn_quote_lot"),
                    colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Icon(Icons.Default.Calculate, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Cotizar", fontSize = 12.sp)
                }

                if (!advisorMode) {
                    ArOutlinedActionButton(
                        onClick = onChangeStatus,
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Icon(Icons.Default.Tune, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Estado", fontSize = 12.sp)
                    }
                }

                ArOutlinedActionButton(
                    onClick = {
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(mapsUrl)).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        try {
                            context.startActivity(intent)
                        } catch (_: Exception) {
                            gpsStatusNote = "No se encontró una app o navegador para abrir Google Maps."
                            showGpsDialog = true
                        }
                    },
                    modifier = Modifier.testTag("btn_open_google_maps"),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF38BDF8)),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Icon(Icons.Default.LocationOn, contentDescription = "Abrir en Google Maps", modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Google Maps", fontSize = 12.sp)
                }

                ArOutlinedActionButton(
                    onClick = {
                        val fineGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        val coarseGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        if (fineGranted || coarseGranted) {
                            val found = readDeviceLastGps()
                            if (found != null) {
                                latInput = String.format(Locale.US, "%.6f", found.first)
                                lngInput = String.format(Locale.US, "%.6f", found.second)
                                gpsStatusNote = "Coordenadas GPS leídas del dispositivo."
                            } else {
                                gpsStatusNote = "Sin lectura GPS activa. Puedes capturar latitud y longitud manualmente."
                            }
                            showGpsDialog = true
                        } else {
                            gpsPermLauncher.launch(
                                arrayOf(
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                                )
                            )
                        }
                    },
                    modifier = Modifier.testTag("btn_capture_lot_gps"),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = LotAvailable),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Icon(Icons.Default.MyLocation, contentDescription = "Capturar GPS del lote", modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Capturar GPS", fontSize = 12.sp)
                }
            }
        }
    }

    if (showGpsDialog) {
        AlertDialog(
            onDismissRequest = { showGpsDialog = false },
            title = { Text("Coordenadas GPS • ${lot.blockNumber} ${lot.lotNumber}", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!gpsStatusNote.isNullOrBlank()) {
                        Text(gpsStatusNote!!, fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                    }
                    OutlinedTextField(
                        value = latInput,
                        onValueChange = { latInput = it },
                        label = { Text("Latitud (ej. 25.686614)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = lngInput,
                        onValueChange = { lngInput = it },
                        label = { Text("Longitud (ej. -100.316113)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                ArActionButton(
                    onClick = {
                        val lat = latInput.trim().replace(",", ".").toDoubleOrNull()
                        val lng = lngInput.trim().replace(",", ".").toDoubleOrNull()
                        if (lat != null && lng != null && lat in -90.0..90.0 && lng in -180.0..180.0) {
                            onUpdateGps(lat, lng)
                            showGpsDialog = false
                        } else {
                            gpsStatusNote = "Ingresa coordenadas válidas (Lat -90..90, Lng -180..180)."
                        }
                    }
                ) {
                    Text("Guardar GPS")
                }
            },
            dismissButton = {
                TextButton(onClick = { showGpsDialog = false }, modifier = Modifier.minimumInteractiveComponentSize()) {
                    Text("Cancelar")
                }
            }
        )
    }
}
