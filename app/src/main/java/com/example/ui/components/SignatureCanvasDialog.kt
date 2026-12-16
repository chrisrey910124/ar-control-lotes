package com.example.ui.components

import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AndroidColor
import android.graphics.Paint
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import java.io.ByteArrayOutputStream
import kotlin.math.hypot

data class SignatureStrokePoint(
    val offset: Offset,
    val widthPx: Float
)

@Composable
fun SignatureCanvasDialog(
    clientName: String,
    advisorName: String,
    initialClientSigBase64: String? = null,
    initialAdvisorSigBase64: String? = null,
    singleProfileMode: Boolean = false,
    onDismiss: () -> Unit,
    onSaveSignatures: (clientSigDataUrl: String?, advisorSigDataUrl: String?) -> Unit
) {
    var activeSlot by rememberSaveable { mutableIntStateOf(if (singleProfileMode) 1 else 0) } // 0 = Cliente, 1 = Asesor / Perfil
    val clientStrokes = remember { mutableStateListOf<List<SignatureStrokePoint>>() }
    val advisorStrokes = remember { mutableStateListOf<List<SignatureStrokePoint>>() }
    var currentStroke by remember { mutableStateOf<List<SignatureStrokePoint>>(emptyList()) }
    var canvasSize by remember { mutableStateOf(IntSize(480, 180)) }

    var savedClientSig by rememberSaveable { mutableStateOf(initialClientSigBase64) }
    var savedAdvisorSig by rememberSaveable { mutableStateOf(initialAdvisorSigBase64) }
    var pointerLabel by rememberSaveable { mutableStateOf("Stylus / S Pen / Dedo") }

    val activeStrokes = if (activeSlot == 0 && !singleProfileMode) clientStrokes else advisorStrokes

    fun renderStrokesToDataUrl(strokes: List<List<SignatureStrokePoint>>): String? {
        if (strokes.isEmpty()) return null
        val outW = 540
        val outH = 200
        val srcW = canvasSize.width.coerceAtLeast(1).toFloat()
        val srcH = canvasSize.height.coerceAtLeast(1).toFloat()
        val scaleX = outW / srcW
        val scaleY = outH / srcH
        val avgScale = (scaleX + scaleY) * 0.5f

        val bitmap = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
        val canvas = AndroidCanvas(bitmap)
        canvas.drawColor(AndroidColor.WHITE)

        val paint = Paint().apply {
            color = AndroidColor.rgb(15, 23, 42)
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
            isAntiAlias = true
        }
        val dotPaint = Paint().apply {
            color = AndroidColor.rgb(15, 23, 42)
            style = Paint.Style.FILL
            isAntiAlias = true
        }

        strokes.forEach { pts ->
            if (pts.size == 1) {
                val p = pts.first()
                canvas.drawCircle(p.offset.x * scaleX, p.offset.y * scaleY, (p.widthPx * avgScale) * 0.5f, dotPaint)
            } else if (pts.size >= 2) {
                for (i in 1 until pts.size) {
                    val prev = pts[i - 1]
                    val curr = pts[i]
                    paint.strokeWidth = ((prev.widthPx + curr.widthPx) * 0.5f * avgScale).coerceIn(2.0f, 10.5f)
                    canvas.drawLine(
                        prev.offset.x * scaleX,
                        prev.offset.y * scaleY,
                        curr.offset.x * scaleX,
                        curr.offset.y * scaleY,
                        paint
                    )
                }
            }
        }

        val baos = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, baos)
        val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
        return "data:image/png;base64,$b64"
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Draw, contentDescription = null, tint = ArPrimaryBlue) },
        title = {
            Text(
                text = if (singleProfileMode) "Firma Autógrafa Habitual" else "Firmar Contrato en Pantalla",
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (!singleProfileMode) {
                    TabRow(selectedTabIndex = activeSlot) {
                        Tab(
                            selected = activeSlot == 0,
                            onClick = { activeSlot = 0 },
                            text = {
                                val ok = clientStrokes.isNotEmpty() || !savedClientSig.isNullOrBlank()
                                Text(if (ok) "Cliente ✓" else "Firma Cliente", fontSize = 11.sp)
                            }
                        )
                        Tab(
                            selected = activeSlot == 1,
                            onClick = { activeSlot = 1 },
                            text = {
                                val ok = advisorStrokes.isNotEmpty() || !savedAdvisorSig.isNullOrBlank()
                                Text(if (ok) "Asesor / Vendedor ✓" else "Firma Asesor", fontSize = 11.sp)
                            }
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (activeSlot == 0 && !singleProfileMode) {
                            "Titular: ${clientName.ifBlank { "Cliente" }}"
                        } else {
                            "Colaborador: ${advisorName.ifBlank { "Personal" }}"
                        },
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f)
                    )
                    Text(pointerLabel, fontSize = 9.5.sp, color = ArPrimaryBlue, fontWeight = FontWeight.SemiBold)
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(190.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color.White)
                        .border(BorderStroke(1.5.dp, ArPrimaryBlue), RoundedCornerShape(12.dp))
                        .onSizeChanged { canvasSize = it }
                        .pointerInput(activeSlot, singleProfileMode) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                val activePointerId: PointerId = down.id
                                val isStylus = down.type == PointerType.Stylus || down.type == PointerType.Eraser
                                pointerLabel = if (isStylus) "Stylus / S Pen (Alta precisión)" else "Táctil / Dedo"
                                down.consume()

                                fun computeWidth(pressure: Float, dist: Float, dtMs: Long): Float {
                                    val basePressure = if (pressure > 0.01f && pressure <= 1.2f) pressure else 0.5f
                                    val velocity = if (dtMs > 0L) dist / dtMs.toFloat() else 0.4f
                                    val velocityFactor = (1.15f - (velocity * 0.25f)).coerceIn(0.62f, 1.15f)
                                    val stylusBoost = if (isStylus) 1.05f else 1.0f
                                    return (2.2f + (basePressure * 4.4f)) * velocityFactor * stylusBoost
                                }

                                var lastPos = down.position
                                var lastTime = down.uptimeMillis
                                val startWidth = computeWidth(down.pressure, 0f, 16L)
                                currentStroke = listOf(SignatureStrokePoint(down.position, startWidth))

                                while (true) {
                                    val event = awaitPointerEvent()
                                    val change = event.changes.firstOrNull { it.id == activePointerId }
                                    if (change == null || !change.pressed) {
                                        break
                                    }
                                    change.consume()
                                    val dist = hypot(
                                        (change.position.x - lastPos.x).toDouble(),
                                        (change.position.y - lastPos.y).toDouble()
                                    ).toFloat()
                                    if (dist >= 1.5f) {
                                        val dt = (change.uptimeMillis - lastTime).coerceAtLeast(1L)
                                        val w = computeWidth(change.pressure, dist, dt)
                                        currentStroke = currentStroke + SignatureStrokePoint(change.position, w)
                                        lastPos = change.position
                                        lastTime = change.uptimeMillis
                                    }
                                }

                                if (currentStroke.isNotEmpty()) {
                                    activeStrokes.add(currentStroke)
                                    val rendered = renderStrokesToDataUrl(activeStrokes)
                                    if (activeSlot == 0 && !singleProfileMode) {
                                        savedClientSig = rendered
                                    } else {
                                        savedAdvisorSig = rendered
                                    }
                                }
                                currentStroke = emptyList()
                            }
                        }
                        .testTag("signature_canvas_pad")
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        // Subtle baseline guide
                        val lineY = size.height * 0.74f
                        drawLine(
                            color = Color(0xFFCBD5E1),
                            start = Offset(24f, lineY),
                            end = Offset(size.width - 24f, lineY),
                            strokeWidth = 2f
                        )

                        val allStrokes = activeStrokes.toList() + if (currentStroke.isNotEmpty()) listOf(currentStroke) else emptyList()
                        allStrokes.forEach { pts ->
                            if (pts.size == 1) {
                                val p = pts.first()
                                drawCircle(color = Color(0xFF0F172A), radius = p.widthPx * 0.5f, center = p.offset)
                            } else if (pts.size >= 2) {
                                for (i in 1 until pts.size) {
                                    val prev = pts[i - 1]
                                    val curr = pts[i]
                                    drawLine(
                                        color = Color(0xFF0F172A),
                                        start = prev.offset,
                                        end = curr.offset,
                                        strokeWidth = ((prev.widthPx + curr.widthPx) * 0.5f).coerceIn(2.0f, 10.5f),
                                        cap = StrokeCap.Round
                                    )
                                }
                            }
                        }
                    }

                    if (activeStrokes.isEmpty() && currentStroke.isEmpty()) {
                        Text(
                            text = if (
                                ((activeSlot == 0 && !singleProfileMode) && !savedClientSig.isNullOrBlank()) ||
                                ((activeSlot == 1 || singleProfileMode) && !savedAdvisorSig.isNullOrBlank())
                            ) {
                                "Firma guardada cargada. Traza encima para reemplazar."
                            } else {
                                "Firma aquí con Apple Pencil, S Pen o dedo"
                            },
                            color = Color(0xFF94A3B8),
                            fontSize = 11.sp,
                            modifier = Modifier.align(Alignment.Center)
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        ArOutlinedActionButton(
                            enabled = activeStrokes.isNotEmpty(),
                            onClick = {
                                if (activeStrokes.isNotEmpty()) {
                                    activeStrokes.removeAt(activeStrokes.lastIndex)
                                    val rendered = if (activeStrokes.isEmpty()) null else renderStrokesToDataUrl(activeStrokes)
                                    if (activeSlot == 0 && !singleProfileMode) savedClientSig = rendered else savedAdvisorSig = rendered
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Undo, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(modifier = Modifier.width(3.dp))
                            Text("Deshacer", fontSize = 11.sp)
                        }
                        ArOutlinedActionButton(
                            onClick = {
                                activeStrokes.clear()
                                currentStroke = emptyList()
                                if (activeSlot == 0 && !singleProfileMode) savedClientSig = null else savedAdvisorSig = null
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.Delete, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(modifier = Modifier.width(3.dp))
                            Text("Limpiar", fontSize = 11.sp)
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = LotAvailable.copy(alpha = 0.14f)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Default.CheckCircle, contentDescription = null, tint = LotAvailable, modifier = Modifier.size(13.dp))
                            Text(if (singleProfileMode) "Perfil Personal" else "Trazo Variable", fontSize = 10.sp, color = LotAvailable, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    val finalClient = if (clientStrokes.isNotEmpty()) renderStrokesToDataUrl(clientStrokes) else savedClientSig
                    val finalAdvisor = if (advisorStrokes.isNotEmpty()) renderStrokesToDataUrl(advisorStrokes) else savedAdvisorSig
                    onSaveSignatures(finalClient, finalAdvisor)
                },
                colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
                modifier = Modifier.testTag("btn_save_signatures")
            ) {
                Text(if (singleProfileMode) "Guardar Firma" else "Aplicar Firmas", color = Color.White, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
                Text("Cancelar")
            }
        }
    )
}
