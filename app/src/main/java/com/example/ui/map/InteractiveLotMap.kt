package com.example.ui.map

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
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
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.Lot
import com.example.data.model.LotStatus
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

@Composable
fun InteractiveLotMap(
    lots: List<Lot>,
    selectedLot: Lot?,
    onLotSelected: (Lot) -> Unit,
    onQuoteRequested: (Lot) -> Unit,
    onChangeStatusRequested: (Lot) -> Unit,
    onReserveRequested: (Lot) -> Unit = {},
    onSellRequested: (Lot) -> Unit = {},
    onCancelReservationRequested: (Lot) -> Unit = {},
    modifier: Modifier = Modifier
) {
    var scale by rememberSaveable { mutableFloatStateOf(1f) }
    var offsetX by rememberSaveable { mutableFloatStateOf(0f) }
    var offsetY by rememberSaveable { mutableFloatStateOf(0f) }
    var statusFilterName by rememberSaveable { mutableStateOf<String?>(null) }
    val statusFilter = statusFilterName?.let { name -> LotStatus.entries.firstOrNull { it.name == name } }
    val offset = Offset(offsetX, offsetY)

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

        Row(modifier = Modifier.fillMaxSize()) {
            // Left / Main Map Canvas Area
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clipToBounds()
            ) {
                // 1. Interactive Drawing Canvas
                Canvas(
                    modifier = Modifier
                        .fillMaxSize()
                        .transformable(state = transformState)
                        .pointerInput(lots, scale, offsetX, offsetY) {
                            detectTapGestures { tapOffset ->
                                val canvasX = (tapOffset.x - offsetX) / scale
                                val canvasY = (tapOffset.y - offsetY) / scale

                                val hitLot = lots.firstOrNull { lot ->
                                    canvasX >= lot.canvasX &&
                                    canvasX <= (lot.canvasX + lot.canvasWidth) &&
                                    canvasY >= lot.canvasY &&
                                    canvasY <= (lot.canvasY + lot.canvasHeight)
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
                    drawStreetsAndAvenues(textMeasurer)
                    drawAmenityZones(textMeasurer)

                    lots.forEach { lot ->
                        val matchesFilter = statusFilter == null || lot.status == statusFilter
                        drawLotParcel(
                            lot = lot,
                            isSelected = lot.id == selectedLot?.id,
                            matchesFilter = matchesFilter,
                            scale = scale,
                            textMeasurer = textMeasurer
                        )
                    }
                }

                // 2. Top Filter Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp)
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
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

                // Discreet non-blocking institutional label on bottom-start when no card is covering bottom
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
                            text = "AR CONTROL LOTES · www.arcontrolinteligente.com · ChrisRey91",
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
                                onClose = { onLotSelected(selectedLot) },
                                onQuote = { onQuoteRequested(selectedLot) },
                                onChangeStatus = { onChangeStatusRequested(selectedLot) },
                                onReserve = { onReserveRequested(selectedLot) },
                                onSell = { onSellRequested(selectedLot) },
                                onCancelReservation = { onCancelReservationRequested(selectedLot) },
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
                            onClose = { onLotSelected(selectedLot) },
                            onQuote = { onQuoteRequested(selectedLot) },
                            onChangeStatus = { onChangeStatusRequested(selectedLot) },
                            onReserve = { onReserveRequested(selectedLot) },
                            onSell = { onSellRequested(selectedLot) },
                            onCancelReservation = { onCancelReservationRequested(selectedLot) },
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
// CANVAS DRAWING EXTENSIONS
// -------------------------------------------------------------
private fun DrawScope.drawBlueprintTerrain() {
    drawRect(color = Color(0xFF0F172A))

    val gridSize = 40f
    var x = 0f
    while (x < 1100f) {
        drawLine(
            color = Color(0xFF1E293B),
            start = Offset(x, 0f),
            end = Offset(x, 750f),
            strokeWidth = 1f
        )
        x += gridSize
    }

    var y = 0f
    while (y < 750f) {
        drawLine(
            color = Color(0xFF1E293B),
            start = Offset(0f, y),
            end = Offset(1100f, y),
            strokeWidth = 1f
        )
        y += gridSize
    }
}

private fun DrawScope.drawStreetsAndAvenues(textMeasurer: androidx.compose.ui.text.TextMeasurer) {
    drawRect(
        color = Color(0xFF1E293B),
        topLeft = Offset(40f, 40f),
        size = Size(960f, 50f)
    )
    var cx = 60f
    while (cx < 980f) {
        drawLine(
            color = Color(0xFF475569),
            start = Offset(cx, 65f),
            end = Offset(cx + 25f, 65f),
            strokeWidth = 2f
        )
        cx += 45f
    }
    drawText(
        textMeasurer = textMeasurer,
        text = "CALLE EL ROBLE NORTE",
        topLeft = Offset(420f, 55f),
        style = TextStyle(color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.Bold)
    )

    drawRect(
        color = Color(0xFF1E293B),
        topLeft = Offset(40f, 238f),
        size = Size(960f, 44f)
    )
    cx = 60f
    while (cx < 980f) {
        drawLine(
            color = Color(0xFF475569),
            start = Offset(cx, 260f),
            end = Offset(cx + 25f, 260f),
            strokeWidth = 2f
        )
        cx += 45f
    }
    drawText(
        textMeasurer = textMeasurer,
        text = "AVENIDA LOS ENCINOS",
        topLeft = Offset(420f, 250f),
        style = TextStyle(color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.Bold)
    )

    drawRect(
        color = Color(0xFF1E293B),
        topLeft = Offset(40f, 660f),
        size = Size(960f, 50f)
    )
    cx = 60f
    while (cx < 980f) {
        drawLine(
            color = Color(0xFF64748B),
            start = Offset(cx, 685f),
            end = Offset(cx + 30f, 685f),
            strokeWidth = 2.5f
        )
        cx += 50f
    }
    drawText(
        textMeasurer = textMeasurer,
        text = "BOULEVARD PRINCIPAL — ACCESO CONTROLADO",
        topLeft = Offset(360f, 675f),
        style = TextStyle(color = Color(0xFFE2E8F0), fontSize = 11.sp, fontWeight = FontWeight.Bold)
    )
}

private fun DrawScope.drawAmenityZones(textMeasurer: androidx.compose.ui.text.TextMeasurer) {
    drawRoundRect(
        color = Color(0xFF064E3B).copy(alpha = 0.5f),
        topLeft = Offset(70f, 428f),
        size = Size(900f, 82f),
        cornerRadius = CornerRadius(12f, 12f)
    )

    drawRoundRect(
        color = Color(0xFF0369A1).copy(alpha = 0.7f),
        topLeft = Offset(320f, 440f),
        size = Size(400f, 58f),
        cornerRadius = CornerRadius(20f, 20f)
    )
    drawText(
        textMeasurer = textMeasurer,
        text = "LAGO ARTIFICIAL & CASA CLUB",
        topLeft = Offset(430f, 460f),
        style = TextStyle(color = Color(0xFFE0F2FE), fontSize = 12.sp, fontWeight = FontWeight.Bold)
    )

    drawRoundRect(
        color = Color(0xFFB45309),
        topLeft = Offset(60f, 670f),
        size = Size(70f, 30f),
        cornerRadius = CornerRadius(6f, 6f)
    )
    drawText(
        textMeasurer = textMeasurer,
        text = "CASETA",
        topLeft = Offset(72f, 676f),
        style = TextStyle(color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
    )
}

private fun DrawScope.drawLotParcel(
    lot: Lot,
    isSelected: Boolean,
    matchesFilter: Boolean,
    scale: Float,
    textMeasurer: androidx.compose.ui.text.TextMeasurer
) {
    val baseColor = when (lot.status) {
        LotStatus.AVAILABLE -> LotAvailable
        LotStatus.RESERVED -> LotReserved
        LotStatus.PRE_RESERVED -> LotPreReserved
        LotStatus.SOLD -> LotSold
        LotStatus.BLOCKED -> LotBlocked
        LotStatus.IN_PROCESS -> LotInProcess
    }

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

    val strokeColor = if (isSelected) Color(0xFF38BDF8) else Color(0xFF334155)
    val strokeWidth = if (isSelected) 4f else 1.5f
    drawRoundRect(
        color = strokeColor,
        topLeft = topLeft,
        size = size,
        cornerRadius = CornerRadius(8f, 8f),
        style = Stroke(width = strokeWidth)
    )

    if (isSelected) {
        drawRoundRect(
            color = Color(0xFF38BDF8).copy(alpha = 0.35f),
            topLeft = Offset(lot.canvasX - 4f, lot.canvasY - 4f),
            size = Size(lot.canvasWidth + 8f, lot.canvasHeight + 8f),
            cornerRadius = CornerRadius(12f, 12f),
            style = Stroke(width = 3f)
        )
    }

    val lotNumberText = "${lot.blockNumber.takeLast(1)}-${lot.lotNumber.takeLast(2)}"
    drawText(
        textMeasurer = textMeasurer,
        text = lotNumberText,
        topLeft = Offset(lot.canvasX + 10f, lot.canvasY + 12f),
        style = TextStyle(
            color = Color.White,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold
        )
    )

    drawText(
        textMeasurer = textMeasurer,
        text = "${lot.areaM2.toInt()} m²",
        topLeft = Offset(lot.canvasX + 10f, lot.canvasY + 36f),
        style = TextStyle(
            color = Color(0xFFE2E8F0),
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium
        )
    )

    drawText(
        textMeasurer = textMeasurer,
        text = lot.status.displayName.uppercase(),
        topLeft = Offset(lot.canvasX + 10f, lot.canvasY + lot.canvasHeight - 24f),
        style = TextStyle(
            color = Color.White.copy(alpha = 0.9f),
            fontSize = 9.sp,
            fontWeight = FontWeight.Bold
        )
    )
}

// -------------------------------------------------------------
// SELECTED LOT DETAIL SHEET / SIDE CARD
// -------------------------------------------------------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SelectedLotDetailCard(
    lot: Lot,
    onClose: () -> Unit,
    onQuote: () -> Unit,
    onChangeStatus: () -> Unit,
    onReserve: () -> Unit = {},
    onSell: () -> Unit = {},
    onCancelReservation: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val statusColor = when (lot.status) {
        LotStatus.AVAILABLE -> LotAvailable
        LotStatus.RESERVED -> LotReserved
        LotStatus.PRE_RESERVED -> LotPreReserved
        LotStatus.SOLD -> LotSold
        LotStatus.BLOCKED -> LotBlocked
        LotStatus.IN_PROCESS -> LotInProcess
    }

    val currencyFormat = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))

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
            // Header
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
                        border = androidx.compose.foundation.BorderStroke(1.dp, statusColor)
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
                text = lot.features.ifBlank { "Lote habitacional con todos los servicios a pie de lote." },
                color = Color(0xFF94A3B8),
                fontSize = 12.sp
            )

            Spacer(modifier = Modifier.height(12.dp))

            // Pricing & Dimensions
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

            // Responsive Wrapping Action Buttons with Tactile Press Animation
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
        }
    }
}
