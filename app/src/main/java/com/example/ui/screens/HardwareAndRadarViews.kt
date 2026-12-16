package com.example.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.speech.RecognizerIntent
import android.text.TextUtils
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.example.domain.docs.DocumentGenerator
import com.example.domain.security.PaymentRadarSummary
import com.example.domain.security.RbacManager
import com.example.ui.components.ArActionButton
import com.example.ui.components.ArOutlinedActionButton
import com.example.ui.components.SignatureCanvasDialog
import com.example.ui.components.VoiceMicIconButton
import com.example.ui.theme.ArAccentGold
import com.example.ui.theme.ArNavyDark
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import com.example.ui.theme.LotReserved
import com.example.ui.theme.LotSold
import com.example.ui.viewmodel.AttachmentOpenFormat
import com.example.ui.viewmodel.ClientAttachment
import com.example.ui.viewmodel.CompanyProfileState
import com.example.ui.viewmodel.ManualPaymentReminder
import java.io.File
import java.text.NumberFormat
import java.util.Locale

private fun money(amount: Double): String {
    return NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX")).format(amount)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PaymentAndProspectRadarCard(
    radar: PaymentRadarSummary,
    manualReminders: List<ManualPaymentReminder>,
    onAddReminder: (String, String, String, Double) -> Unit,
    onToggleReminderDone: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var showAddDialog by rememberSaveable { mutableStateOf(false) }

    Card(
        modifier = modifier.fillMaxWidth().testTag("payment_radar_card"),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Default.NotificationsActive, contentDescription = null, tint = ArAccentGold, modifier = Modifier.size(18.dp))
                    Text("RADAR DE PAGOS Y PROSPECTOS", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
                ArOutlinedActionButton(
                    onClick = { showAddDialog = true },
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Text("+ Recordatorio", fontSize = 10.sp)
                }
            }

            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                RadarPill("Pendientes", "${radar.pendingCount} (${money(radar.pendingAmount)})", ArPrimaryBlue)
                RadarPill("Hoy", "${radar.upcomingTodayCount} (${money(radar.upcomingTodayAmount)})", LotReserved)
                RadarPill("Próx. 7 días", "${radar.upcoming7DaysCount} (${money(radar.upcoming7DaysAmount)})", LotAvailable)
                RadarPill("Vencidos", "${radar.overdueCount} (${money(radar.overdueAmount)})", LotSold)
                RadarPill("Prospectos", "${radar.activeProspectsCount}", ArAccentGold)
                RadarPill("Apartados", "${radar.activeReservationsCount}", LotReserved)
            }

            if (manualReminders.isNotEmpty()) {
                manualReminders.take(4).forEach { rem ->
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                        modifier = Modifier.fillMaxWidth().clickable { onToggleReminderDone(rem.id) }
                    ) {
                        Row(
                            modifier = Modifier.padding(8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${if (rem.isDone) "✓ " else ""}${rem.clientName} (${rem.dueDateText})",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp
                                )
                                if (rem.note.isNotBlank()) {
                                    Text(rem.note, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            Text(money(rem.amount), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ArPrimaryBlue)
                        }
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        var clientName by rememberSaveable { mutableStateOf("") }
        var dueDateText by rememberSaveable { mutableStateOf("Hoy") }
        var amountInput by rememberSaveable { mutableStateOf("") }
        var note by rememberSaveable { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text("Nuevo Recordatorio de Cobro", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = clientName, onValueChange = { clientName = it }, label = { Text("Cliente / Prospecto") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = dueDateText, onValueChange = { dueDateText = it }, label = { Text("Fecha compromiso") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = amountInput, onValueChange = { amountInput = it }, label = { Text("Monto ($ MXN)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(value = note, onValueChange = { note = it }, label = { Text("Nota de seguimiento") }, modifier = Modifier.weight(1f))
                        VoiceMicIconButton(
                            prompt = "Dictar nota de recordatorio",
                            onResult = { spoken -> note = if (note.isBlank()) spoken else "$note $spoken" }
                        )
                    }
                }
            },
            confirmButton = {
                ArActionButton(
                    onClick = {
                        if (clientName.isNotBlank()) {
                            onAddReminder(clientName, note, dueDateText, amountInput.toDoubleOrNull() ?: 0.0)
                            showAddDialog = false
                        }
                    }
                ) { Text("Guardar") }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
            }
        )
    }
}

@Composable
private fun RadarPill(label: String, value: String, color: Color) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = color.copy(alpha = 0.13f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.35f))
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
            Text(label, fontSize = 9.sp, color = color, fontWeight = FontWeight.Bold)
            Text(value, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ClientHardwareActionsBar(
    clientId: Long,
    attachments: List<ClientAttachment>,
    gpsCoord: String?,
    openFormat: AttachmentOpenFormat,
    onChangeOpenFormat: (AttachmentOpenFormat) -> Unit,
    onAddAttachment: (ClientAttachment) -> Unit,
    onGpsCaptured: (String) -> Unit,
    onVoiceResult: (String) -> Unit
) {
    val context = LocalContext.current
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }
    var previewAttachment by remember { mutableStateOf<ClientAttachment?>(null) }
    var hardwareNotice by rememberSaveable { mutableStateOf<String?>(null) }

    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val uri = pendingCameraUri
        if (ok && uri != null) {
            onAddAttachment(
                ClientAttachment(
                    uriString = uri.toString(),
                    title = "Foto_${System.currentTimeMillis().toString().takeLast(5)}.jpg",
                    mimeType = "image/jpeg",
                    source = "CAMERA"
                )
            )
            hardwareNotice = "Fotografía capturada y guardada en el expediente."
        }
    }

    val cameraPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            val file = File(context.cacheDir, "crm_photo_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            pendingCameraUri = uri
            cameraLauncher.launch(uri)
        } else {
            hardwareNotice = "Permiso de cámara denegado."
        }
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            onAddAttachment(
                ClientAttachment(
                    uriString = uri.toString(),
                    title = "Imagen_${System.currentTimeMillis().toString().takeLast(5)}",
                    mimeType = "image/*",
                    source = "GALLERY"
                )
            )
        }
    }

    val docPickerLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            onAddAttachment(
                ClientAttachment(
                    uriString = uri.toString(),
                    title = uri.lastPathSegment?.substringAfterLast('/') ?: "Documento",
                    mimeType = context.contentResolver.getType(uri) ?: "application/octet-stream",
                    source = "DOCUMENT"
                )
            )
        }
    }

    val speechLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        if (res.resultCode == Activity.RESULT_OK) {
            val matches = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val text = matches?.firstOrNull().orEmpty()
            if (text.isNotBlank()) {
                onVoiceResult(text)
                hardwareNotice = "Dictado transcrito: \"$text\""
            }
        }
    }

    val audioPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-MX")
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Dicta nota o seguimiento del expediente...")
            }
            try {
                speechLauncher.launch(intent)
            } catch (_: Exception) {
                hardwareNotice = "Reconocimiento de voz no disponible en este dispositivo."
            }
        } else {
            hardwareNotice = "Permiso de micrófono denegado."
        }
    }

    val locationPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            val coord = readDeviceLastKnownLocation(context)
            if (coord != null) {
                onGpsCaptured(coord)
                hardwareNotice = "GPS capturado: $coord"
            } else {
                hardwareNotice = "GPS activo sin fijación reciente. Intenta en exterior."
            }
        } else {
            hardwareNotice = "Permiso de ubicación denegado."
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Expediente Digital y Hardware", fontWeight = FontWeight.Bold, fontSize = 11.sp, color = ArPrimaryBlue)
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            ArOutlinedActionButton(
                onClick = {
                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        val file = File(context.cacheDir, "crm_photo_${System.currentTimeMillis()}.jpg")
                        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                        pendingCameraUri = uri
                        cameraLauncher.launch(uri)
                    } else {
                        cameraPermLauncher.launch(Manifest.permission.CAMERA)
                    }
                },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Cámara", fontSize = 10.sp)
            }

            ArOutlinedActionButton(
                onClick = {
                    photoPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Foto Picker", fontSize = 10.sp)
            }

            ArOutlinedActionButton(
                onClick = { docPickerLauncher.launch(arrayOf("*/*")) },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Icon(Icons.Default.AttachFile, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Archivo", fontSize = 10.sp)
            }

            ArOutlinedActionButton(
                onClick = {
                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                        val coord = readDeviceLastKnownLocation(context)
                        if (coord != null) onGpsCaptured(coord) else hardwareNotice = "Sin señal GPS reciente."
                    } else {
                        locationPermLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
                    }
                },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Icon(Icons.Default.LocationOn, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("GPS", fontSize = 10.sp)
            }

            ArOutlinedActionButton(
                onClick = {
                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-MX")
                            putExtra(RecognizerIntent.EXTRA_PROMPT, "Dicta nota para cliente #$clientId")
                        }
                        try {
                            speechLauncher.launch(intent)
                        } catch (_: Exception) {
                            hardwareNotice = "Dictado por voz no disponible."
                        }
                    } else {
                        audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Icon(Icons.Default.Mic, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Voz", fontSize = 10.sp)
            }
        }

        // Selector de formato de apertura
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Abrir en:", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            AttachmentOpenFormat.entries.forEach { fmt ->
                FilterChip(
                    selected = openFormat == fmt,
                    onClick = { onChangeOpenFormat(fmt) },
                    label = { Text(fmt.label, fontSize = 9.sp) }
                )
            }
        }

        if (!gpsCoord.isNullOrBlank()) {
            Text("Ubicación GPS: $gpsCoord", fontSize = 10.sp, fontFamily = FontFamily.Monospace, color = LotAvailable)
        }
        if (!hardwareNotice.isNullOrBlank()) {
            Text(hardwareNotice!!, fontSize = 10.sp, color = ArPrimaryBlue)
        }

        if (attachments.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                attachments.forEach { att ->
                    FilterChip(
                        selected = false,
                        onClick = {
                            when (openFormat) {
                                AttachmentOpenFormat.IN_APP -> previewAttachment = att
                                AttachmentOpenFormat.EXTERNAL -> {
                                    val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                                        setDataAndType(Uri.parse(att.uriString), att.mimeType)
                                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                                    }
                                    try {
                                        context.startActivity(viewIntent)
                                    } catch (_: Exception) {
                                        previewAttachment = att
                                    }
                                }
                                AttachmentOpenFormat.SHARE -> {
                                    val share = Intent(Intent.ACTION_SEND).apply {
                                        type = att.mimeType
                                        putExtra(Intent.EXTRA_STREAM, Uri.parse(att.uriString))
                                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                                    }
                                    context.startActivity(Intent.createChooser(share, "Compartir ${att.title}").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                                }
                            }
                        },
                        label = { Text("${att.title} (${att.source})", fontSize = 10.sp) }
                    )
                }
            }
        }
    }

    if (previewAttachment != null) {
        val att = previewAttachment!!
        AlertDialog(
            onDismissRequest = { previewAttachment = null },
            title = { Text(att.title, fontWeight = FontWeight.Bold, fontSize = 14.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Origen: ${att.source}", fontSize = 11.sp)
                    Text("Tipo MIME: ${att.mimeType}", fontSize = 11.sp)
                    Text("URI: ${att.uriString}", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                }
            },
            confirmButton = {
                ArActionButton(
                    onClick = {
                        val share = Intent(Intent.ACTION_SEND).apply {
                            type = att.mimeType
                            putExtra(Intent.EXTRA_STREAM, Uri.parse(att.uriString))
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        context.startActivity(Intent.createChooser(share, "Compartir ${att.title}").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        previewAttachment = null
                    }
                ) { Text("Compartir") }
            },
            dismissButton = {
                TextButton(onClick = { previewAttachment = null }, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
            }
        )
    }
}

private fun readDeviceLastKnownLocation(context: Context): String? {
    return try {
        val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return null
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val loc = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
            ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
            ?: return null
        String.format(Locale.US, "%.6f, %.6f", loc.latitude, loc.longitude)
    } catch (_: SecurityException) {
        null
    }
}

enum class ReceiptPrintFormat(val label: String) {
    CARTA("Carta"),
    OFICIO("Oficio"),
    TICKET_80("80mm"),
    TICKET_58("58mm")
}

@Composable
fun ReceiptPreValidationPreviewDialog(
    title: String,
    folio: String,
    recipientName: String,
    amount: Double,
    concept: String,
    paymentMethod: String,
    bodyText: String,
    companyProfile: CompanyProfileState = CompanyProfileState(),
    advisorName: String = "Asesor Comercial",
    initialClientSigBase64: String? = null,
    initialAdvisorSigBase64: String? = null,
    isContractDocument: Boolean = false,
    isContractLocked: Boolean = false,
    lockVerificationInfo: String? = null,
    onSealContract: ((clientSig: String, advisorSig: String?) -> Unit)? = null,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var printFormatName by rememberSaveable { mutableStateOf(ReceiptPrintFormat.CARTA.name) }
    val printFormat = ReceiptPrintFormat.entries.firstOrNull { it.name == printFormatName } ?: ReceiptPrintFormat.CARTA
    var clientSignatureDataUrl by rememberSaveable(folio) { mutableStateOf(initialClientSigBase64) }
    var advisorSignatureDataUrl by rememberSaveable(folio) { mutableStateOf(initialAdvisorSigBase64) }
    var showSignatureDialog by rememberSaveable { mutableStateOf(false) }

    val validation = remember(folio, recipientName, amount, concept, paymentMethod) {
        RbacManager.validateReceiptPreEmission(folio, recipientName, amount, concept, paymentMethod)
    }

    val enrichedBody = remember(bodyText, companyProfile, lockVerificationInfo) {
        val headerLines = buildList {
            add("INMOBILIARIA: ${companyProfile.name} (${companyProfile.city})")
            if (companyProfile.rfc.isNotBlank()) add("RFC: ${companyProfile.rfc}")
            if (companyProfile.fiscalAddress.isNotBlank()) add("DOMICILIO: ${companyProfile.fiscalAddress}")
            if (companyProfile.phone.isNotBlank() || companyProfile.email.isNotBlank()) {
                add(listOfNotNull(
                    companyProfile.phone.takeIf { it.isNotBlank() }?.let { "TEL: $it" },
                    companyProfile.email.takeIf { it.isNotBlank() }?.let { "EMAIL: $it" }
                ).joinToString(" | "))
            }
            if (!lockVerificationInfo.isNullOrBlank()) {
                add("SELLO DE VERIFICACIÓN: $lockVerificationInfo")
            }
        }
        if (headerLines.isEmpty()) bodyText else headerLines.joinToString("\n") + "\n\n" + bodyText
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Icon(
                imageVector = if (validation.valid) Icons.Default.CheckCircle else Icons.Default.Warning,
                contentDescription = null,
                tint = if (validation.valid) LotAvailable else LotSold
            )
        },
        title = { Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = if (validation.valid) LotAvailable.copy(alpha = 0.14f) else LotSold.copy(alpha = 0.14f)
                ) {
                    Text(
                        text = if (isContractLocked) {
                            "Contrato sellado e inmutable ($lockVerificationInfo). Solo admite Convenio Modificatorio en Cobranza."
                        } else if (validation.valid) {
                            if (isContractDocument) "Previsualización limpia en Carta/Oficio sin firmas. Captura firmas en pantalla para sellar."
                            else "Validación previa superada: folio, titular, concepto e importe válidos."
                        } else {
                            "Errores previos a emisión:\n• " + validation.errors.joinToString("\n• ")
                        },
                        fontSize = 11.sp,
                        color = if (validation.valid) LotAvailable else LotSold,
                        modifier = Modifier.padding(8.dp)
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ReceiptPrintFormat.entries.forEach { fmt ->
                        FilterChip(
                            selected = printFormat == fmt,
                            onClick = { printFormatName = fmt.name },
                            label = { Text(fmt.label, fontSize = 10.sp) }
                        )
                    }
                }

                // Dual handwritten signatures bar
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isContractDocument) "Firmas Autógrafas del Contrato" else "Firmas Autógrafas (PDF / Impresión)",
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.sp
                            )
                            val cOk = if (!clientSignatureDataUrl.isNullOrBlank()) "Cliente ✓" else "Cliente pendiente"
                            val aOk = if (!advisorSignatureDataUrl.isNullOrBlank()) "Asesor ✓ (Cargada)" else "Asesor pendiente"
                            Text("$cOk · $aOk", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (!isContractLocked) {
                            ArOutlinedActionButton(
                                onClick = { showSignatureDialog = true },
                                modifier = Modifier.testTag("btn_open_signature_pad"),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Icon(Icons.Default.Draw, contentDescription = null, modifier = Modifier.size(14.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(if (isContractDocument) "Firmar en Pantalla" else "Firmar", fontSize = 10.sp)
                            }
                        }
                    }
                }

                if (isContractDocument && !isContractLocked && !clientSignatureDataUrl.isNullOrBlank() && onSealContract != null) {
                    ArActionButton(
                        onClick = { onSealContract(clientSignatureDataUrl!!, advisorSignatureDataUrl) },
                        colors = ButtonDefaults.buttonColors(containerColor = LotAvailable),
                        modifier = Modifier.fillMaxWidth().testTag("btn_seal_signed_contract")
                    ) {
                        Text("Sellar Contrato Firmado (Inmutable)", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                    }
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = ArNavyDark
                ) {
                    Text(
                        text = enrichedBody,
                        color = Color(0xFFE2E8F0),
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }
        },
        confirmButton = {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                ArOutlinedActionButton(
                    enabled = validation.valid,
                    onClick = {
                        printReceiptViaPrintManager(
                            context = context,
                            title = title,
                            bodyText = bodyText,
                            format = printFormat,
                            companyProfile = companyProfile,
                            clientName = recipientName,
                            advisorName = advisorName,
                            clientSignatureDataUrl = clientSignatureDataUrl,
                            advisorSignatureDataUrl = advisorSignatureDataUrl,
                            verificationStamp = lockVerificationInfo
                        )
                    },
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text(if (clientSignatureDataUrl.isNullOrBlank() && isContractDocument) "PDF Limpio" else "PDF / Imprimir", fontSize = 11.sp)
                }
                ArOutlinedActionButton(
                    enabled = validation.valid,
                    onClick = {
                        DocumentGenerator.shareToWhatsApp(context, title, enrichedBody)
                    },
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF22C55E)),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text("WhatsApp", fontSize = 11.sp)
                }
                ArActionButton(
                    enabled = validation.valid,
                    onClick = {
                        DocumentGenerator.shareDocument(context, title, enrichedBody)
                        onDismiss()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Compartir", fontSize = 11.sp)
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
        }
    )

    if (showSignatureDialog && !isContractLocked) {
        SignatureCanvasDialog(
            clientName = recipientName,
            advisorName = advisorName,
            initialClientSigBase64 = clientSignatureDataUrl,
            initialAdvisorSigBase64 = advisorSignatureDataUrl,
            onDismiss = { showSignatureDialog = false },
            onSaveSignatures = { cSig, aSig ->
                clientSignatureDataUrl = cSig
                advisorSignatureDataUrl = aSig
                showSignatureDialog = false
                if (isContractDocument && !cSig.isNullOrBlank() && onSealContract != null) {
                    onSealContract(cSig, aSig)
                }
            }
        )
    }
}

private fun printReceiptViaPrintManager(
    context: Context,
    title: String,
    bodyText: String,
    format: ReceiptPrintFormat,
    companyProfile: CompanyProfileState = CompanyProfileState(),
    clientName: String = "Cliente",
    advisorName: String = "Asesor",
    clientSignatureDataUrl: String? = null,
    advisorSignatureDataUrl: String? = null,
    verificationStamp: String? = null
) {
    val webView = WebView(context)
    val fontSizePx = when (format) {
        ReceiptPrintFormat.TICKET_58 -> "9px"
        ReceiptPrintFormat.TICKET_80 -> "10px"
        ReceiptPrintFormat.CARTA, ReceiptPrintFormat.OFICIO -> "12px"
    }
    val safeText = TextUtils.htmlEncode(bodyText).replace("\n", "<br/>")
    val safeCompany = TextUtils.htmlEncode(companyProfile.name.ifBlank { "AR CONTROL LOTES" })
    val safeCity = TextUtils.htmlEncode(companyProfile.city)
    val safeRfc = TextUtils.htmlEncode(companyProfile.rfc)
    val safeAddress = TextUtils.htmlEncode(companyProfile.fiscalAddress)
    val contactLine = listOfNotNull(
        companyProfile.phone.takeIf { it.isNotBlank() }?.let { "Tel: ${TextUtils.htmlEncode(it)}" },
        companyProfile.email.takeIf { it.isNotBlank() }?.let { TextUtils.htmlEncode(it) }
    ).joinToString(" · ")
    val monogram = companyProfile.name.trim().split(" ").filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() }.ifBlank { "AR" }

    val signatureHtml = if (!clientSignatureDataUrl.isNullOrBlank() || !advisorSignatureDataUrl.isNullOrBlank()) {
        val cImg = if (!clientSignatureDataUrl.isNullOrBlank()) {
            "<img src=\"$clientSignatureDataUrl\" style=\"height:58px; width:auto; max-width:92%; object-fit:contain; display:block; margin:0 auto -6px auto;\"/>"
        } else {
            "<div style=\"height:52px;\"></div>"
        }
        val aImg = if (!advisorSignatureDataUrl.isNullOrBlank()) {
            "<img src=\"$advisorSignatureDataUrl\" style=\"height:58px; width:auto; max-width:92%; object-fit:contain; display:block; margin:0 auto -6px auto;\"/>"
        } else {
            "<div style=\"height:52px;\"></div>"
        }
        val stampBanner = if (!verificationStamp.isNullOrBlank()) {
            "<div style=\"margin-top:8px; text-align:center; font-size:9px; color:#047857; font-weight:700; background:#ecfdf5; border:1px solid #a7f3d0; border-radius:4px; padding:4px;\">SELLO DE VERIFICACIÓN: ${TextUtils.htmlEncode(verificationStamp)}</div>"
        } else ""
        """
        <div style="margin-top:20px; border-top:1px dashed #cbd5e1; padding-top:14px; page-break-inside:avoid;">
          <div style="display:flex; justify-content:space-around; align-items:flex-end; gap:18px;">
            <div style="flex:1; max-width:46%; text-align:center;">
              <div style="font-size:9px; font-weight:700; color:#0284c7; margin-bottom:4px;">FIRMA DEL CLIENTE / COMPRADOR</div>
              <div style="display:flex; justify-content:center; align-items:flex-end; min-height:60px;">$cImg</div>
              <div style="border-top:1.5px solid #334155; font-size:9.5px; font-weight:600; padding-top:4px;">${TextUtils.htmlEncode(clientName)}</div>
            </div>
            <div style="flex:1; max-width:46%; text-align:center;">
              <div style="font-size:9px; font-weight:700; color:#0284c7; margin-bottom:4px;">FIRMA DEL ASESOR / INMOBILIARIA</div>
              <div style="display:flex; justify-content:center; align-items:flex-end; min-height:60px;">$aImg</div>
              <div style="border-top:1.5px solid #334155; font-size:9.5px; font-weight:600; padding-top:4px;">${TextUtils.htmlEncode(advisorName)}</div>
            </div>
          </div>
          $stampBanner
        </div>
        """.trimIndent()
    } else ""

    val html = """
        <html><body style="font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-size: $fontSizePx; color: #0f172a; padding: 14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0284c7; padding-bottom:8px; margin-bottom:10px; gap:10px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <div style="width:34px; height:34px; border-radius:8px; background:#030712; color:#00F5FF; font-weight:800; display:flex; align-items:center; justify-content:center; border:1px solid #0284c7;">$monogram</div>
            <div>
              <div style="font-weight:800; font-size:14px; color:#0284c7;">$safeCompany</div>
              ${if (safeCity.isNotBlank()) "<div style=\"font-size:10px; color:#475569;\">$safeCity</div>" else ""}
              ${if (safeAddress.isNotBlank()) "<div style=\"font-size:9.5px; color:#475569;\">$safeAddress</div>" else ""}
            </div>
          </div>
          <div style="text-align:right; font-size:9.5px; color:#475569;">
            <div style="font-weight:700; color:#0f172a;">${TextUtils.htmlEncode(format.label.uppercase())}</div>
            ${if (safeRfc.isNotBlank()) "<div>RFC: $safeRfc</div>" else ""}
            ${if (contactLine.isNotBlank()) "<div>$contactLine</div>" else ""}
          </div>
        </div>
        <h3 style="margin:6px 0 8px 0; color:#0f172a;">${TextUtils.htmlEncode(title)}</h3>
        <div style="font-family: monospace; line-height:1.45;">$safeText</div>
        $signatureHtml
        </body></html>
    """.trimIndent()

    webView.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView?, url: String?) {
            val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
            val adapter = view?.createPrintDocumentAdapter(title) ?: return
            val mediaSize = when (format) {
                ReceiptPrintFormat.CARTA -> PrintAttributes.MediaSize.NA_LETTER
                ReceiptPrintFormat.OFICIO -> PrintAttributes.MediaSize("MX_OFICIO", "Oficio MX", 8500, 14000)
                ReceiptPrintFormat.TICKET_80 -> PrintAttributes.MediaSize("POS_80MM", "Ticket 80mm", 3150, 11000)
                ReceiptPrintFormat.TICKET_58 -> PrintAttributes.MediaSize("POS_58MM", "Ticket 58mm", 2280, 11000)
            }
            val attrs = PrintAttributes.Builder().setMediaSize(mediaSize).build()
            printManager.print(title, adapter, attrs)
        }
    }
    webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
}

@Composable
fun CreateProjectModal(
    onDismiss: () -> Unit,
    onCreate: (name: String, code: String, description: String, location: String, block: String, lotCount: Int, areaM2: Double, priceM2: Double) -> Unit
) {
    var name by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    var location by rememberSaveable { mutableStateOf("") }
    var initialBlock by rememberSaveable { mutableStateOf("MZA-A") }
    var lotCountInput by rememberSaveable { mutableStateOf("0") }
    var areaInput by rememberSaveable { mutableStateOf("200") }
    var priceM2Input by rememberSaveable { mutableStateOf("2500") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Crear Proyecto Inmobiliario", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Nombre del Proyecto") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(value = code, onValueChange = { code = it }, label = { Text("Clave / Código") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(value = location, onValueChange = { location = it }, label = { Text("Ubicación") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Descripción") }, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = initialBlock, onValueChange = { initialBlock = it }, label = { Text("Manzana inicial") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = lotCountInput, onValueChange = { lotCountInput = it }, label = { Text("Lotes iniciales (0+)") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = areaInput, onValueChange = { areaInput = it }, label = { Text("Área base m²") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = priceM2Input, onValueChange = { priceM2Input = it }, label = { Text("Precio / m²") }, modifier = Modifier.weight(1f), singleLine = true)
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    if (name.isNotBlank() && code.isNotBlank()) {
                        onCreate(
                            name,
                            code,
                            description,
                            location,
                            initialBlock,
                            (lotCountInput.toIntOrNull() ?: 0).coerceIn(0, 200),
                            (areaInput.toDoubleOrNull() ?: 200.0).coerceAtLeast(1.0),
                            (priceM2Input.toDoubleOrNull() ?: 2500.0).coerceAtLeast(1.0)
                        )
                        onDismiss()
                    }
                },
                modifier = Modifier.testTag("btn_confirm_create_project")
            ) {
                Text("Guardar Proyecto")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
        }
    )
}
