package com.example.ui.components

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Analytics
import androidx.compose.material.icons.filled.BugReport
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.R
import com.example.data.repository.CloudSyncState
import com.example.domain.security.ErpRole
import com.example.ui.theme.ArAccentGold
import com.example.ui.theme.ArNavyDark
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import com.example.ui.theme.LotReserved
import com.example.ui.viewmodel.MainTab
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

private const val DEVELOPER_BRAND_TEXT = "By ChrisRey91 / www.arcontrolinteligente.com"

/**
 * Reusable non-overlapping Speech-to-Text microphone trigger configured for es-MX.
 * Place inside a Row alongside OutlinedTextField(Modifier.weight(1f)) with Arrangement.spacedBy(8.dp).
 */
@Composable
fun VoiceMicIconButton(
    onResult: (String) -> Unit,
    prompt: String = "Dictar texto (es-MX)",
    modifier: Modifier = Modifier,
    onError: ((String) -> Unit)? = null
) {
    val context = LocalContext.current
    var isListening by remember { mutableStateOf(false) }

    val speechLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { res ->
        isListening = false
        if (res.resultCode == Activity.RESULT_OK) {
            val matches = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val spoken = matches?.firstOrNull().orEmpty().trim()
            if (spoken.isNotBlank()) {
                onResult(spoken)
            }
        }
    }

    fun launchSpeech() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-MX")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "es-MX")
            putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
        }
        try {
            isListening = true
            speechLauncher.launch(intent)
        } catch (_: Exception) {
            isListening = false
            onError?.invoke("Dictado por voz no disponible en este dispositivo.")
        }
    }

    val permLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            launchSpeech()
        } else {
            onError?.invoke("Permiso de micrófono requerido para dictado por voz.")
        }
    }

    val containerColor = if (isListening) Color(0xFF00F5FF).copy(alpha = 0.22f) else ArPrimaryBlue.copy(alpha = 0.14f)
    val borderColor = if (isListening) Color(0xFF00F5FF) else ArPrimaryBlue.copy(alpha = 0.45f)

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .testTag("btn_voice_mic")
    ) {
        IconButton(
            onClick = {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    launchSpeech()
                } else {
                    permLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            },
            modifier = Modifier.minimumInteractiveComponentSize()
        ) {
            Icon(
                imageVector = Icons.Default.Mic,
                contentDescription = "Dictar por voz",
                tint = if (isListening) Color(0xFF00F5FF) else ArPrimaryBlue,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}

@Composable
fun ArActionButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    validatedSuccess: Boolean = false,
    colors: ButtonColors = ButtonDefaults.buttonColors(),
    shape: Shape = RoundedCornerShape(14.dp),
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    content: @Composable RowScope.() -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val isPressed by interactionSource.collectIsPressedAsState()
    var justClicked by remember { mutableStateOf(false) }

    LaunchedEffect(justClicked) {
        if (justClicked) {
            delay(280)
            justClicked = false
        }
    }

    val scale by animateFloatAsState(
        targetValue = when {
            isPressed && enabled && !isLoading -> 0.95f
            justClicked -> 1.02f
            else -> 1f
        },
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium
        ),
        label = "ar_action_btn_scale"
    )

    val ringColor by animateColorAsState(
        targetValue = if (validatedSuccess || justClicked) LotAvailable.copy(alpha = 0.45f) else Color.Transparent,
        label = "ar_action_btn_ring"
    )

    Button(
        onClick = {
            if (!isLoading) {
                justClicked = true
                onClick()
            }
        },
        enabled = enabled && !isLoading,
        interactionSource = interactionSource,
        colors = colors,
        shape = shape,
        contentPadding = contentPadding,
        border = if (ringColor != Color.Transparent) BorderStroke(1.5.dp, ringColor) else null,
        elevation = ButtonDefaults.buttonElevation(
            defaultElevation = 4.dp,
            pressedElevation = 1.dp,
            disabledElevation = 0.dp
        ),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
    ) {
        if (isLoading) {
            CircularProgressIndicator(
                modifier = Modifier.size(15.dp),
                strokeWidth = 2.dp,
                color = MaterialTheme.colorScheme.onPrimary
            )
            Spacer(modifier = Modifier.width(6.dp))
        }
        content()
    }
}

@Composable
fun ArOutlinedActionButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    colors: ButtonColors = ButtonDefaults.outlinedButtonColors(),
    border: BorderStroke? = ButtonDefaults.outlinedButtonBorder(enabled && !isLoading),
    shape: Shape = RoundedCornerShape(14.dp),
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    content: @Composable RowScope.() -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val isPressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (isPressed && enabled && !isLoading) 0.95f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium
        ),
        label = "ar_outlined_btn_scale"
    )

    OutlinedButton(
        onClick = { if (!isLoading) onClick() },
        enabled = enabled && !isLoading,
        interactionSource = interactionSource,
        colors = colors,
        border = border,
        shape = shape,
        contentPadding = contentPadding,
        modifier = modifier
            .minimumInteractiveComponentSize()
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
    ) {
        if (isLoading) {
            CircularProgressIndicator(
                modifier = Modifier.size(15.dp),
                strokeWidth = 2.dp,
                color = MaterialTheme.colorScheme.primary
            )
            Spacer(modifier = Modifier.width(6.dp))
        }
        content()
    }
}

/**
 * Fondo ambiental sutil con el logotipo corporativo o imagen seleccionada por SUPERADMIN/ADMINISTRADOR.
 * Opacidad calibrada (0.04..0.08) para integrarse limpiamente en modo oscuro y modo claro.
 */
@Composable
fun AmbientLogoWatermark(
    logoUriString: String?,
    enabled: Boolean,
    opacity: Float,
    modifier: Modifier = Modifier
) {
    if (!enabled) return
    val context = LocalContext.current
    val customBitmap by produceState<ImageBitmap?>(initialValue = null, logoUriString) {
        value = if (logoUriString.isNullOrBlank()) {
            null
        } else {
            withContext(Dispatchers.IO) {
                try {
                    val uri = Uri.parse(logoUriString)
                    context.contentResolver.openInputStream(uri)?.use { stream ->
                        BitmapFactory.decodeStream(stream)?.asImageBitmap()
                    }
                } catch (_: Exception) {
                    null
                }
            }
        }
    }

    val safeAlpha = opacity.coerceIn(0.03f, 0.10f)
    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        if (customBitmap != null) {
            Image(
                bitmap = customBitmap!!,
                contentDescription = null,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(280.dp)
                    .alpha(safeAlpha)
            )
        } else {
            Image(
                painter = painterResource(id = R.drawable.ar_control_lotes_logo),
                contentDescription = null,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(260.dp)
                    .alpha(safeAlpha)
            )
        }
    }
}

/**
 * Always-visible capsule Pill Footer with animated developer attribution
 * ("By ChrisRey91 / www.arcontrolinteligente.com" letter-by-letter, 50s hold, 7s pause),
 * glowing emblem, live 24h device clock, cloud status, active user & role, and Developer Report.
 */
@Composable
fun ArPillFooter(
    syncState: CloudSyncState,
    currentRole: ErpRole,
    userName: String = "",
    companyName: String = "",
    onReportClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val timeFormatter = remember { SimpleDateFormat("dd/MM/yyyy HH:mm:ss", Locale.getDefault()) }
    var currentTimeText by remember { mutableStateOf(timeFormatter.format(Date())) }
    var brandCharCount by remember { mutableIntStateOf(0) }
    var brandHighlighted by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        while (true) {
            currentTimeText = timeFormatter.format(Date())
            delay(1000L)
        }
    }

    LaunchedEffect(Unit) {
        delay(250L)
        while (true) {
            brandHighlighted = false
            for (i in 1..DEVELOPER_BRAND_TEXT.length) {
                brandCharCount = i
                delay(110L)
            }
            brandHighlighted = true
            delay(50_000L)
            brandHighlighted = false
            for (i in (DEVELOPER_BRAND_TEXT.length - 1) downTo 0) {
                brandCharCount = i
                delay(55L)
            }
            delay(7_000L)
        }
    }

    val isCloudActive = syncState == CloudSyncState.SYNCED || syncState == CloudSyncState.IDLE || syncState == CloudSyncState.SYNCING
    val statusColor = when (syncState) {
        CloudSyncState.SYNCED, CloudSyncState.IDLE -> LotAvailable
        CloudSyncState.SYNCING -> ArAccentGold
        CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> LotReserved
    }
    val neonCyan = Color(0xFF00F5FF)
    val canSupport = currentRole == ErpRole.SUPERADMIN || currentRole == ErpRole.ADMINISTRADOR
    val displayedBrand = DEVELOPER_BRAND_TEXT.take(brandCharCount.coerceIn(0, DEVELOPER_BRAND_TEXT.length))
    val logoScale by animateFloatAsState(
        targetValue = if (brandHighlighted) 1.1f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessLow
        ),
        label = "footer_logo_scale"
    )

    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 10.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
            border = BorderStroke(
                width = 1.dp,
                color = if (brandHighlighted) neonCyan.copy(alpha = 0.75f) else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f)
            ),
            shadowElevation = if (brandHighlighted) 10.dp else 6.dp,
            modifier = Modifier
                .height(36.dp)
                .testTag("ar_pill_footer")
        ) {
            Row(
                modifier = Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Animated official logo frame
                Box(
                    modifier = Modifier
                        .size(22.dp)
                        .graphicsLayer {
                            scaleX = logoScale
                            scaleY = logoScale
                        }
                        .clip(CircleShape)
                        .background(Color(0xFF030712))
                        .border(
                            width = if (brandHighlighted) 1.5.dp else 1.dp,
                            color = if (brandHighlighted) neonCyan else ArPrimaryBlue.copy(alpha = 0.5f),
                            shape = CircleShape
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.ar_control_lotes_logo),
                        contentDescription = "AR CONTROL INTELIGENTE",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(18.dp)
                            .clip(CircleShape)
                    )
                }

                // Typewriter brand attribution
                Text(
                    text = if (displayedBrand.isEmpty()) "AR CONTROL" else displayedBrand,
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (brandHighlighted) neonCyan else MaterialTheme.colorScheme.onSurface
                )

                // Green verification shield
                Icon(
                    imageVector = Icons.Default.VerifiedUser,
                    contentDescription = "Sistema verificado",
                    tint = LotAvailable,
                    modifier = Modifier.size(14.dp)
                )

                if (companyName.isNotBlank()) {
                    Text(
                        text = companyName,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                val statusLabel = when (syncState) {
                    CloudSyncState.SYNCING -> "Sincronizando"
                    CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> "Sin Conexión"
                    CloudSyncState.SYNCED, CloudSyncState.IDLE -> "Online"
                }

                // Status dot + label
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(statusColor)
                    )
                    Text(
                        text = statusLabel,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        color = statusColor
                    )
                }

                // Live 24h clock
                Text(
                    text = currentTimeText,
                    fontSize = 9.5.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.primary
                )

                // Active user & role badge
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant
                ) {
                    Text(
                        text = if (userName.isNotBlank()) "$userName · ${currentRole.code}" else currentRole.code,
                        fontSize = 8.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }

                // Developer report trigger (for Admin / SuperAdmin)
                if (canSupport) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = ArPrimaryBlue.copy(alpha = 0.14f),
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .clickable { onReportClick() }
                            .testTag("btn_footer_report")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.BugReport,
                                contentDescription = "Reportar al desarrollador",
                                tint = ArPrimaryBlue,
                                modifier = Modifier.size(11.dp)
                            )
                            Text(
                                text = "Reporte",
                                fontSize = 8.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = ArPrimaryBlue
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Movable translucent Floating Hamburger Menu that remembers its last dragged position
 * and opacity across screens and orientation changes.
 */
@Composable
fun FloatingDraggableMenu(
    savedOffsetX: Float,
    savedOffsetY: Float,
    savedOpacity: Float,
    onPositionChanged: (Float, Float) -> Unit,
    onOpacityChanged: (Float) -> Unit,
    currentTab: MainTab,
    currentRole: ErpRole,
    onSelectTab: (MainTab) -> Unit,
    onOpenGovernance: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenAuditLog: () -> Unit,
    onOpenPermissions: () -> Unit,
    advisorMode: Boolean = false,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var posX by rememberSaveable { mutableFloatStateOf(savedOffsetX) }
    var posY by rememberSaveable { mutableFloatStateOf(savedOffsetY) }
    val density = LocalDensity.current

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val maxWidthPx = with(density) { (maxWidth - 56.dp).toPx().coerceAtLeast(0f) }
        val maxHeightPx = with(density) { (maxHeight - 96.dp).toPx().coerceAtLeast(0f) }

        val clampedX = if (posX < 0f) with(density) { 12.dp.toPx() } else posX.coerceIn(8f, maxWidthPx)
        val clampedY = if (posY < 0f) with(density) { 76.dp.toPx() } else posY.coerceIn(60f, maxHeightPx)

        // Draggable Hamburger Capsule Button
        Surface(
            shape = CircleShape,
            color = ArNavyDark.copy(alpha = savedOpacity.coerceIn(0.35f, 1f)),
            border = BorderStroke(1.2.dp, ArPrimaryBlue.copy(alpha = 0.65f)),
            shadowElevation = 8.dp,
            modifier = Modifier
                .offset { IntOffset(clampedX.roundToInt(), clampedY.roundToInt()) }
                .size(48.dp)
                .pointerInput(maxWidthPx, maxHeightPx) {
                    detectDragGestures(
                        onDragEnd = { onPositionChanged(posX, posY) }
                    ) { change, dragAmount ->
                        change.consume()
                        val nextX = ((if (posX < 0f) clampedX else posX) + dragAmount.x).coerceIn(8f, maxWidthPx)
                        val nextY = ((if (posY < 0f) clampedY else posY) + dragAmount.y).coerceIn(60f, maxHeightPx)
                        posX = nextX
                        posY = nextY
                    }
                }
                .testTag("floating_hamburger_trigger")
        ) {
            IconButton(
                onClick = { expanded = !expanded },
                modifier = Modifier.minimumInteractiveComponentSize()
            ) {
                Icon(
                    imageVector = if (expanded) Icons.Default.Close else Icons.Default.Menu,
                    contentDescription = "Menú flotante de navegación",
                    tint = Color.White
                )
            }
        }

        // Expandable Hamburger Drawer Card
        AnimatedVisibility(
            visible = expanded,
            enter = fadeIn() + scaleIn(initialScale = 0.92f),
            exit = fadeOut() + scaleOut(targetScale = 0.92f),
            modifier = Modifier
                .align(Alignment.Center)
                .padding(horizontal = 20.dp, vertical = 64.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface.copy(alpha = savedOpacity.coerceIn(0.65f, 0.98f)),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                shadowElevation = 14.dp,
                modifier = Modifier
                    .widthIn(max = 360.dp)
                    .fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text("MENÚ RÁPIDO AR CONTROL", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("Rol activo: ${currentRole.displayName}", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                        }
                        IconButton(
                            onClick = { expanded = false },
                            modifier = Modifier.minimumInteractiveComponentSize()
                        ) {
                            Icon(Icons.Default.Close, contentDescription = "Cerrar menú")
                        }
                    }

                    HorizontalDivider()

                    val navItems = listOf(
                        Triple(MainTab.DASHBOARD, "Dashboard & Radar", Icons.Default.Dashboard),
                        Triple(MainTab.PLANO, "Plano 2D / 3D Isométrico", Icons.Default.Map),
                        Triple(MainTab.LOTES, "Inventario de Lotes", Icons.Default.Business),
                        Triple(MainTab.COTIZADOR, "Cotizador Financiero", Icons.Default.Calculate),
                        Triple(MainTab.CLIENTES, "Clientes CRM & Hardware", Icons.Default.People),
                        Triple(MainTab.COBRANZA, "Cobranza y Comisiones", Icons.Default.MonetizationOn)
                    )

                    navItems.forEach { (tab, label, icon) ->
                        val active = tab == currentTab
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (active) ArPrimaryBlue.copy(alpha = 0.16f) else Color.Transparent,
                            border = BorderStroke(1.dp, if (active) ArPrimaryBlue else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onSelectTab(tab)
                                    expanded = false
                                }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(icon, contentDescription = null, tint = if (active) ArPrimaryBlue else MaterialTheme.colorScheme.onSurface, modifier = Modifier.size(18.dp))
                                Text(label, fontSize = 12.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Medium)
                            }
                        }
                    }

                    HorizontalDivider()

                    if (!advisorMode) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ArOutlinedActionButton(
                                onClick = {
                                    expanded = false
                                    onOpenGovernance()
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                            ) {
                                Icon(Icons.Default.AdminPanelSettings, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Gobernanza", fontSize = 11.sp)
                            }
                            ArOutlinedActionButton(
                                onClick = {
                                    expanded = false
                                    onOpenAnalytics()
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                            ) {
                                Icon(Icons.Default.Analytics, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Uso App", fontSize = 11.sp)
                            }
                        }

                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ArOutlinedActionButton(
                                onClick = {
                                    expanded = false
                                    onOpenAuditLog()
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                            ) {
                                Icon(Icons.Default.History, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Auditoría", fontSize = 11.sp)
                            }
                            ArOutlinedActionButton(
                                onClick = {
                                    expanded = false
                                    onOpenPermissions()
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                            ) {
                                Icon(Icons.Default.Security, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Permisos", fontSize = 11.sp)
                            }
                        }
                    }

                    Text(
                        text = "Opacidad del Menú Flotante: ${(savedOpacity * 100).roundToInt()}%",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Slider(
                        value = savedOpacity,
                        onValueChange = { onOpacityChanged(it.coerceIn(0.35f, 1.0f)) },
                        valueRange = 0.35f..1.0f
                    )
                }
            }
        }
    }
}

/**
 * In-flow footer summary kept for explicit end-of-page attribution where needed.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ArInstitutionalFooter(
    syncState: CloudSyncState,
    currentRole: ErpRole,
    modifier: Modifier = Modifier
) {
    val statusColor = when (syncState) {
        CloudSyncState.SYNCED, CloudSyncState.IDLE -> LotAvailable
        CloudSyncState.SYNCING -> ArAccentGold
        CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> LotReserved
    }
    val statusText = when (syncState) {
        CloudSyncState.SYNCING -> "Sincronizando..."
        CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> "Sin Conexión"
        CloudSyncState.SYNCED, CloudSyncState.IDLE -> "Online"
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 12.dp, bottom = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        HorizontalDivider(
            thickness = 1.dp,
            color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f)
        )
        FlowRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 4.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "AR CONTROL LOTES · AR CONTROL INTELIGENTE",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.85f)
                )
                Text(
                    text = "www.arcontrolinteligente.com",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.primary
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = statusColor.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.35f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(6.dp)
                                .clip(CircleShape)
                                .background(statusColor)
                        )
                        Text(
                            text = statusText,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = statusColor
                        )
                    }
                }
            }
        }
    }
}
