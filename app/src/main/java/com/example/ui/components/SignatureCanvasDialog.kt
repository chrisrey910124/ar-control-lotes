package com.example.ui.components

import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AndroidColor
import android.graphics.Paint
import android.graphics.Path as AndroidPath
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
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
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.ArNavyDark
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import java.io.ByteArrayOutputStream

@Composable
fun SignatureCanvasDialog(
    clientName: String,
    advisorName: String,
    initialClientSigBase64: String? = null,
    initialAdvisorSigBase64: String? = null,
    onDismiss: () -> Unit,
    onSaveSignatures: (clientSigDataUrl: String?, advisorSigDataUrl: String?) -> Unit
) {
    var activeSlot by rememberSaveable { mutableIntStateOf(0) } // 0 = Cliente, 1 = Asesor
    val clientStrokes = remember { mutableStateListOf<List<Offset>>() }
    val advisorStrokes = remember { mutableStateListOf<List<Offset>>() }
    var currentStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var canvasSize by remember { mutableStateOf(IntSize(480, 180)) }

    var savedClientSig by rememberSaveable { mutableStateOf(initialClientSigBase64) }
    var savedAdvisorSig by rememberSaveable { mutableStateOf(initialAdvisorSigBase64) }

    val activeStrokes = if (activeSlot == 0) clientStrokes else advisorStrokes

    fun renderStrokesToDataUrl(strokes: List<List<Offset>>): String? {
        if (strokes.isEmpty()) return null
        val outW = 480
        val outH = 180
        val srcW = canvasSize.width.coerceAtLeast(1).toFloat()
        val srcH = canvasSize.height.coerceAtLeast(1).toFloat()
        val scaleX = outW / srcW
        val scaleY = outH / srcH

        val bitmap = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
        val canvas = AndroidCanvas(bitmap)
        canvas.drawColor(AndroidColor.WHITE)

        val paint = Paint().apply {
            color = AndroidColor.rgb(15, 23, 42)
            style = Paint.Style.STROKE
            strokeWidth = 4.2f
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
            isAntiAlias = true
        }

        strokes.forEach { pts ->
            if (pts.isNotEmpty()) {
                val path = AndroidPath()
                path.moveTo(pts.first().x * scaleX, pts.first().y * scaleY)
                for (i in 1 until pts.size) {
                    path.lineTo(pts[i].x * scaleX, pts[i].y * scaleY)
                }
                if (pts.size == 1) {
                    canvas.drawPoint(pts.first().x * scaleX, pts.first().y * scaleY, paint)
                } else {
                    canvas.drawPath(path, paint)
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
        title = { Text("Captura de Firma Autógrafa", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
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
                            Text(if (ok) "Asesor ✓" else "Firma Asesor", fontSize = 11.sp)
                        }
                    )
                }

                Text(
                    text = if (activeSlot == 0) "Titular: ${clientName.ifBlank { "Cliente" }}" else "Asesor / Inmobiliaria: ${advisorName.ifBlank { "Asesor" }}",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(170.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color.White)
                        .border(BorderStroke(1.5.dp, ArPrimaryBlue), RoundedCornerShape(12.dp))
                        .onSizeChanged { canvasSize = it }
                        .pointerInput(activeSlot) {
                            detectDragGestures(
                                onDragStart = { start ->
                                    currentStroke = listOf(start)
                                },
                                onDrag = { change, _ ->
                                    change.consume()
                                    currentStroke = currentStroke + change.position
                                },
                                onDragEnd = {
                                    if (currentStroke.isNotEmpty()) {
                                        activeStrokes.add(currentStroke)
                                        val rendered = renderStrokesToDataUrl(activeStrokes)
                                        if (activeSlot == 0) savedClientSig = rendered else savedAdvisorSig = rendered
                                    }
                                    currentStroke = emptyList()
                                },
                                onDragCancel = {
                                    currentStroke = emptyList()
                                }
                            )
                        }
                        .testTag("signature_canvas_pad")
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val allStrokes = activeStrokes.toList() + if (currentStroke.isNotEmpty()) listOf(currentStroke) else emptyList()
                        allStrokes.forEach { pts ->
                            if (pts.size >= 2) {
                                val p = Path().apply {
                                    moveTo(pts.first().x, pts.first().y)
                                    for (i in 1 until pts.size) {
                                        lineTo(pts[i].x, pts[i].y)
                                    }
                                }
                                drawPath(
                                    path = p,
                                    color = Color(0xFF0F172A),
                                    style = Stroke(width = 4.5f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                                )
                            } else if (pts.size == 1) {
                                drawCircle(color = Color(0xFF0F172A), radius = 2.5f, center = pts.first())
                            }
                        }
                    }

                    if (activeStrokes.isEmpty() && currentStroke.isEmpty()) {
                        Text(
                            text = if (
                                (activeSlot == 0 && !savedClientSig.isNullOrBlank()) ||
                                (activeSlot == 1 && !savedAdvisorSig.isNullOrBlank())
                            ) "Firma guardada. Dibuja encima para reemplazar." else "Firme aquí con dedo o stylus",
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
                    ArOutlinedActionButton(
                        onClick = {
                            activeStrokes.clear()
                            currentStroke = emptyList()
                            if (activeSlot == 0) savedClientSig = null else savedAdvisorSig = null
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Icon(Icons.Default.Delete, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Limpiar", fontSize = 11.sp)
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
                            Text("Estampado Dual PDF", fontSize = 10.sp, color = LotAvailable, fontWeight = FontWeight.SemiBold)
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
                Text("Aplicar Firmas", color = Color.White, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
                Text("Cancelar")
            }
        }
    )
}
