package com.example.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BugReport
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.example.data.model.Project
import com.example.domain.docs.DocumentGenerator
import com.example.domain.security.ErpRole
import com.example.domain.security.ErpUserAccount
import com.example.domain.security.GerenteScope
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
import com.example.ui.viewmodel.AiApiConfigState
import com.example.ui.viewmodel.AuditLogEntry
import com.example.ui.viewmodel.CompanyProfileState
import com.example.ui.viewmodel.PasswordResetRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.roundToInt

@Composable
fun PermissionsOnboardingDialog(
    onDismiss: () -> Unit,
    onCompleted: (Map<String, Boolean>) -> Unit
) {
    val context = LocalContext.current
    val permStatus = remember {
        mapOf(
            "CAMERA" to (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED),
            "LOCATION" to (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED),
            "AUDIO" to (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        )
    }

    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val summary = mapOf(
            "CAMERA" to (results[Manifest.permission.CAMERA] == true),
            "LOCATION" to (results[Manifest.permission.ACCESS_FINE_LOCATION] == true || results[Manifest.permission.ACCESS_COARSE_LOCATION] == true),
            "AUDIO" to (results[Manifest.permission.RECORD_AUDIO] == true)
        )
        onCompleted(summary)
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Permisos Reales del Dispositivo", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    "AR CONTROL LOTES utiliza hardware real del dispositivo cuando lo necesites. Puedes otorgar permisos ahora o continuar y activarlos después.",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                PermissionItemRow(Icons.Default.CameraAlt, "Cámara", "Captura de identificaciones y comprobantes en expedientes CRM.", permStatus["CAMERA"] == true)
                PermissionItemRow(Icons.Default.LocationOn, "GPS / Ubicación", "Geolocalización de predios, lotes y visitas de clientes.", permStatus["LOCATION"] == true)
                PermissionItemRow(Icons.Default.Mic, "Micrófono", "Dictado por voz en notas CRM y consultas rápidas al asistente.", permStatus["AUDIO"] == true)
                PermissionItemRow(Icons.Default.FolderOpen, "Archivos y Fotos (Photo Picker)", "Selector nativo de Android sin permisos amplios de almacenamiento.", true)
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    launcher.launch(
                        arrayOf(
                            Manifest.permission.CAMERA,
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                            Manifest.permission.RECORD_AUDIO
                        )
                    )
                },
                modifier = Modifier.testTag("btn_grant_device_permissions")
            ) {
                Text("Conceder Permisos")
            }
        },
        dismissButton = {
            TextButton(
                onClick = {
                    onCompleted(permStatus)
                    onDismiss()
                },
                modifier = Modifier.minimumInteractiveComponentSize()
            ) {
                Text("Continuar al Login")
            }
        }
    )
}

@Composable
private fun PermissionItemRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    desc: String,
    granted: Boolean
) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(icon, contentDescription = null, tint = if (granted) LotAvailable else ArPrimaryBlue)
            Column(modifier = Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                Text(desc, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (granted) {
                Icon(Icons.Default.CheckCircle, contentDescription = "Concedido", tint = LotAvailable, modifier = Modifier.size(18.dp))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun GovernanceAndSettingsDialog(
    authenticatedUser: ErpUserAccount,
    registeredUsers: List<ErpUserAccount>,
    gerenteTemplateScopes: Set<GerenteScope>,
    projects: List<Project>,
    activeProjectId: Long,
    ambientEnabled: Boolean,
    ambientOpacity: Float,
    ambientUri: String?,
    aiConfig: AiApiConfigState,
    companyProfile: CompanyProfileState,
    passwordResetRequests: List<PasswordResetRequest>,
    deviceName: String,
    terminalId: String,
    onDismiss: () -> Unit,
    onRegisterUser: (fullName: String, email: String, role: ErpRole, password: String, avatarUri: String, signatureDataUrl: String) -> Result<ErpUserAccount>,
    onUpdateUserProfileAndSignature: (userId: String, fullName: String?, avatarUri: String?, signatureDataUrl: String?) -> Result<ErpUserAccount> = { _, _, _, _ ->
        Result.failure(UnsupportedOperationException())
    },
    onToggleGerenteTemplateScope: (GerenteScope) -> Unit,
    onToggleUserGerenteScope: (String, GerenteScope) -> Unit,
    onCreateProjectClick: () -> Unit,
    onImportLotsCsv: (Long, String) -> Unit,
    onSaveContractTemplate: (Long, String) -> Unit,
    onUpdateAmbient: (Boolean, Float, String?) -> Unit,
    onUpdateCompanyProfile: (String, String, String, String, String, String, String) -> Unit,
    onResolvePasswordReset: (String, String) -> Result<Unit>,
    onSaveAiConfig: (String, String, String, String) -> Unit,
    onTestAiConnection: () -> Unit,
    onOpenPermissionsWizard: () -> Unit,
    onImportBackupJson: (String, (Result<Int>) -> Unit) -> Unit = { _, cb ->
        cb(Result.failure(UnsupportedOperationException("Restauración no configurada")))
    }
) {
    val context = LocalContext.current
    var selectedSection by rememberSaveable { mutableIntStateOf(0) }
    var newUserName by rememberSaveable { mutableStateOf("") }
    var newUserEmail by rememberSaveable { mutableStateOf("") }
    var newUserPassword by rememberSaveable { mutableStateOf("") }
    var newUserAvatarUri by rememberSaveable { mutableStateOf("") }
    var newUserSignatureDataUrl by rememberSaveable { mutableStateOf("") }
    var showNewUserSigDialog by rememberSaveable { mutableStateOf(false) }
    var userToEditForSigId by rememberSaveable { mutableStateOf<String?>(null) }
    var newUserRoleCode by rememberSaveable {
        mutableStateOf(
            if (authenticatedUser.role == ErpRole.SUPERADMIN) ErpRole.ADMINISTRADOR.code else ErpRole.ASESOR.code
        )
    }
    var statusNotice by rememberSaveable { mutableStateOf<String?>(null) }

    var pendingAvatarCameraUri by remember { mutableStateOf<Uri?>(null) }
    val newUserAvatarCameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val uri = pendingAvatarCameraUri
        if (ok && uri != null) {
            newUserAvatarUri = uri.toString()
            statusNotice = "Fotografía capturada para el nuevo colaborador."
        }
    }
    val newUserAvatarPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            val hasCamera = context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)
            if (!hasCamera) {
                statusNotice = "Este dispositivo no cuenta con cámara disponible. Selecciona una imagen desde galería."
            } else {
                val file = File(context.cacheDir, "staff_avatar_${System.currentTimeMillis()}.jpg")
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                pendingAvatarCameraUri = uri
                newUserAvatarCameraLauncher.launch(uri)
            }
        } else {
            statusNotice = "Permiso de cámara denegado."
        }
    }
    val newUserAvatarPickerLauncher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            newUserAvatarUri = uri.toString()
        }
    }

    var companyNameEdit by rememberSaveable { mutableStateOf(companyProfile.name) }
    var companyCityEdit by rememberSaveable { mutableStateOf(companyProfile.city) }
    var companyRfcEdit by rememberSaveable { mutableStateOf(companyProfile.rfc) }
    var companyPhoneEdit by rememberSaveable { mutableStateOf(companyProfile.phone) }
    var companyEmailEdit by rememberSaveable { mutableStateOf(companyProfile.email) }
    var companyAddrEdit by rememberSaveable { mutableStateOf(companyProfile.fiscalAddress) }
    var companySloganEdit by rememberSaveable { mutableStateOf(companyProfile.slogan) }
    var resetTempPasswords by remember { mutableStateOf<Map<String, String>>(emptyMap()) }

    var aiProvider by rememberSaveable { mutableStateOf(aiConfig.provider) }
    var aiModel by rememberSaveable { mutableStateOf(aiConfig.modelName) }
    var aiEndpoint by rememberSaveable { mutableStateOf(aiConfig.endpointUrl) }
    var aiKey by rememberSaveable { mutableStateOf(aiConfig.customKeyMasked) }

    val logoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri: Uri? ->
        if (uri != null) {
            onUpdateAmbient(ambientEnabled, ambientOpacity, uri.toString())
            statusNotice = "Logotipo ambiental actualizado."
        }
    }

    val csvImportLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            val targetProjId = if (activeProjectId > 0L) activeProjectId else projects.firstOrNull()?.id ?: 0L
            val content = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (targetProjId <= 0L) {
                statusNotice = "Crea un proyecto primero antes de importar lotes CSV."
            } else if (content.isNotBlank()) {
                onImportLotsCsv(targetProjId, content)
                statusNotice = "Archivo CSV procesado para el proyecto #$targetProjId."
            }
        }
    }

    val templateImportLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            val targetProjId = if (activeProjectId > 0L) activeProjectId else projects.firstOrNull()?.id ?: 0L
            val content = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (targetProjId > 0L && content.isNotBlank()) {
                onSaveContractTemplate(targetProjId, content)
                statusNotice = "Plantilla de contrato importada para el proyecto #$targetProjId."
            } else {
                statusNotice = "Selecciona o crea un proyecto para vincular la plantilla."
            }
        }
    }

    val backupImportLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            val rawJson = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }.orEmpty()
            onImportBackupJson(rawJson) { res ->
                res.onSuccess { count ->
                    statusNotice = "Respaldo JSON validado y restaurado ($count registros)."
                }.onFailure { err ->
                    statusNotice = err.message ?: "El respaldo JSON es inválido."
                }
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Gobernanza y Configuración", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                IconButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
                    Icon(Icons.Default.Close, contentDescription = "Cerrar")
                }
            }
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth().heightIn(max = 430.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TabRow(selectedTabIndex = selectedSection) {
                    Tab(selected = selectedSection == 0, onClick = { selectedSection = 0 }, text = { Text("Usuarios", fontSize = 11.sp) })
                    Tab(selected = selectedSection == 1, onClick = { selectedSection = 1 }, text = { Text("Gerente", fontSize = 11.sp) })
                    Tab(selected = selectedSection == 2, onClick = { selectedSection = 2 }, text = { Text("Proyectos", fontSize = 11.sp) })
                    Tab(selected = selectedSection == 3, onClick = { selectedSection = 3 }, text = { Text("Marca / IA", fontSize = 11.sp) })
                }

                if (statusNotice != null) {
                    Surface(shape = RoundedCornerShape(8.dp), color = ArPrimaryBlue.copy(alpha = 0.14f)) {
                        Text(statusNotice!!, fontSize = 11.sp, color = ArPrimaryBlue, modifier = Modifier.padding(8.dp))
                    }
                }

                Column(
                    modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    when (selectedSection) {
                        0 -> {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                            ) {
                                Text(
                                    text = "Regla de Gobernanza: Únicamente SUPERADMIN registra ADMINISTRADOR. ADMINISTRADOR configura proyectos, equipo y funciones.",
                                    fontSize = 11.sp,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }

                            if (RbacManager.canPreviewRoles(authenticatedUser.role)) {
                                OutlinedTextField(
                                    value = newUserName,
                                    onValueChange = { newUserName = it },
                                    label = { Text("Nombre completo") },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true
                                )
                                OutlinedTextField(
                                    value = newUserEmail,
                                    onValueChange = { newUserEmail = it },
                                    label = { Text("Correo electrónico") },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true
                                )
                                OutlinedTextField(
                                    value = newUserPassword,
                                    onValueChange = { newUserPassword = it },
                                    label = { Text("Contraseña inicial (para modo local/offline)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true
                                )
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    ErpRole.entries.forEach { role ->
                                        val canAssign = RbacManager.canRegisterRole(authenticatedUser.role, role)
                                        FilterChip(
                                            selected = newUserRoleCode == role.code,
                                            enabled = canAssign,
                                            onClick = { newUserRoleCode = role.code },
                                            label = { Text(role.code, fontSize = 10.sp) }
                                        )
                                    }
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                                    ArOutlinedActionButton(
                                        onClick = {
                                            newUserAvatarPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                        },
                                        modifier = Modifier.weight(1f),
                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(13.dp))
                                        Spacer(modifier = Modifier.width(3.dp))
                                        Text(if (newUserAvatarUri.isNotBlank()) "Foto ✓" else "Foto", fontSize = 10.sp)
                                    }
                                    ArOutlinedActionButton(
                                        onClick = {
                                            if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                                if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                                                    statusNotice = "Cámara no disponible en este dispositivo."
                                                } else {
                                                    val file = File(context.cacheDir, "staff_avatar_${System.currentTimeMillis()}.jpg")
                                                    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                                    pendingAvatarCameraUri = uri
                                                    newUserAvatarCameraLauncher.launch(uri)
                                                }
                                            } else {
                                                newUserAvatarPermLauncher.launch(Manifest.permission.CAMERA)
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(13.dp))
                                        Spacer(modifier = Modifier.width(3.dp))
                                        Text("Cámara", fontSize = 10.sp)
                                    }
                                    ArOutlinedActionButton(
                                        onClick = { showNewUserSigDialog = true },
                                        modifier = Modifier.weight(1f),
                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Default.Draw, contentDescription = null, modifier = Modifier.size(13.dp))
                                        Spacer(modifier = Modifier.width(3.dp))
                                        Text(if (newUserSignatureDataUrl.isNotBlank()) "Firma ✓" else "Firma", fontSize = 10.sp)
                                    }
                                }
                                ArActionButton(
                                    onClick = {
                                        val role = ErpRole.fromCode(newUserRoleCode)
                                        val res = onRegisterUser(newUserName, newUserEmail, role, newUserPassword, newUserAvatarUri, newUserSignatureDataUrl)
                                        res.onSuccess {
                                            statusNotice = "Usuario ${it.fullName} (${it.role.code}) registrado."
                                            newUserName = ""
                                            newUserEmail = ""
                                            newUserPassword = ""
                                            newUserAvatarUri = ""
                                            newUserSignatureDataUrl = ""
                                        }.onFailure {
                                            statusNotice = it.message ?: "No autorizado."
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth().testTag("btn_register_governance_user")
                                ) {
                                    Text("Registrar Usuario")
                                }
                            } else {
                                Text(
                                    "Tu rol actual (${authenticatedUser.role.displayName}) es de solo lectura para altas de gobernanza.",
                                    fontSize = 11.sp,
                                    color = LotReserved
                                )
                            }

                            if (RbacManager.canPreviewRoles(authenticatedUser.role) && passwordResetRequests.isNotEmpty()) {
                                HorizontalDivider()
                                val pendingCount = passwordResetRequests.count { it.status == "PENDIENTE" }
                                Text("Solicitudes de Contraseña ($pendingCount pendientes)", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = ArAccentGold)
                                passwordResetRequests.forEach { req ->
                                    Card(modifier = Modifier.fillMaxWidth()) {
                                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text("${req.fullName} (${req.email})", fontWeight = FontWeight.Bold, fontSize = 11.sp, modifier = Modifier.weight(1f))
                                                Text(req.status, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = if (req.status == "PENDIENTE") LotReserved else LotAvailable)
                                            }
                                            if (req.notes.isNotBlank()) {
                                                Text(req.notes, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                            if (req.status == "PENDIENTE") {
                                                val tempPass = resetTempPasswords[req.id] ?: ""
                                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                                    OutlinedTextField(
                                                        value = tempPass,
                                                        onValueChange = { resetTempPasswords = resetTempPasswords + (req.id to it) },
                                                        label = { Text("Nueva clave (mín 6)", fontSize = 10.sp) },
                                                        modifier = Modifier.weight(1f),
                                                        singleLine = true
                                                    )
                                                    ArActionButton(
                                                        onClick = {
                                                            onResolvePasswordReset(req.id, tempPass)
                                                                .onSuccess { statusNotice = "Solicitud ${req.id} atendida." }
                                                                .onFailure { statusNotice = it.message }
                                                        },
                                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                                                    ) { Text("Atender", fontSize = 10.sp) }
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            HorizontalDivider()
                            Text("Usuarios Registrados (${registeredUsers.size})", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            registeredUsers.forEach { u ->
                                Card(modifier = Modifier.fillMaxWidth()) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        UserAvatarThumbnail(avatarUri = u.avatarUri, fullName = u.fullName, sizeDp = 34)
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(u.fullName, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                            Text(u.email, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            Text(
                                                text = if (u.signatureDataUrl.isNotBlank()) "Firma habitual registrada ✓" else "Sin firma registrada",
                                                fontSize = 9.5.sp,
                                                color = if (u.signatureDataUrl.isNotBlank()) LotAvailable else MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Surface(shape = RoundedCornerShape(6.dp), color = ArPrimaryBlue.copy(alpha = 0.16f)) {
                                                Text(u.role.code, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = ArPrimaryBlue, modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp))
                                            }
                                            if (RbacManager.canPreviewRoles(authenticatedUser.role)) {
                                                TextButton(
                                                    onClick = { userToEditForSigId = u.id },
                                                    contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                                                    modifier = Modifier.minimumInteractiveComponentSize()
                                                ) {
                                                    Text("Firma / Foto", fontSize = 9.5.sp)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        1 -> {
                            Text("Alcances Granulares del Rol GERENTE (Plantilla General)", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            GerenteScope.entries.forEach { scope ->
                                val enabled = gerenteTemplateScopes.contains(scope)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(scope.label, fontSize = 11.sp, modifier = Modifier.weight(1f))
                                    Switch(
                                        checked = enabled,
                                        enabled = RbacManager.canPreviewRoles(authenticatedUser.role),
                                        onCheckedChange = { onToggleGerenteTemplateScope(scope) }
                                    )
                                }
                            }

                            val managers = registeredUsers.filter { it.role == ErpRole.GERENTE }
                            if (managers.isNotEmpty()) {
                                HorizontalDivider()
                                Text("Personalización por Gerente (${managers.size})", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                managers.forEach { mgr ->
                                    Card(modifier = Modifier.fillMaxWidth()) {
                                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text("${mgr.fullName} (${mgr.email})", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                GerenteScope.entries.forEach { sc ->
                                                    val active = mgr.gerenteScopes.ifEmpty { gerenteTemplateScopes }.contains(sc)
                                                    FilterChip(
                                                        selected = active,
                                                        enabled = RbacManager.canPreviewRoles(authenticatedUser.role),
                                                        onClick = { onToggleUserGerenteScope(mgr.id, sc) },
                                                        label = { Text(sc.key.replace("_", " "), fontSize = 9.sp) }
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        2 -> {
                            Text("Operación Multi-Proyecto e Importación Real", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            ArActionButton(
                                onClick = onCreateProjectClick,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Crear Nuevo Proyecto Inmobiliario")
                            }
                            ArOutlinedActionButton(
                                onClick = { csvImportLauncher.launch(arrayOf("text/*", "text/csv", "application/json")) },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Importar Lotes CSV (manzana,lote,m2,precio_m2)")
                            }
                            if (RbacManager.canManageContractTemplates(authenticatedUser.role)) {
                                ArOutlinedActionButton(
                                    onClick = { templateImportLauncher.launch(arrayOf("text/*", "application/json")) },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Importar Formato de Contrato (.txt / .md)")
                                }
                            }
                            HorizontalDivider()
                            Text("Proyectos Activos (${projects.size})", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            projects.forEach { p ->
                                Card(modifier = Modifier.fillMaxWidth()) {
                                    Column(modifier = Modifier.padding(10.dp)) {
                                        Text("${p.name} (${p.code})", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                        Text("${p.location} • ${p.totalLots} lotes", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                        3 -> {
                            Text("Fondo Ambiental Sutil (Modo Claro y Oscuro)", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Mostrar logotipo ambiental", fontSize = 12.sp)
                                Switch(
                                    checked = ambientEnabled,
                                    onCheckedChange = { onUpdateAmbient(it, ambientOpacity, ambientUri) }
                                )
                            }
                            Text("Opacidad sutil calibrada: ${(ambientOpacity * 100).roundToInt()}% (4% - 8%)", fontSize = 11.sp)
                            Slider(
                                value = ambientOpacity.coerceIn(0.04f, 0.08f),
                                onValueChange = { onUpdateAmbient(ambientEnabled, it, ambientUri) },
                                valueRange = 0.04f..0.08f
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                ArOutlinedActionButton(
                                    onClick = {
                                        logoPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                    },
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Elegir Logotipo", fontSize = 11.sp)
                                }
                                ArOutlinedActionButton(
                                    onClick = { onUpdateAmbient(ambientEnabled, ambientOpacity, null) },
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Usar Oficial", fontSize = 11.sp)
                                }
                            }

                            HorizontalDivider()
                            Text("Datos de la Inmobiliaria (Login, Recibos y Contratos)", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            OutlinedTextField(value = companyNameEdit, onValueChange = { companyNameEdit = it }, label = { Text("Nombre Inmobiliaria") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            OutlinedTextField(value = companySloganEdit, onValueChange = { companySloganEdit = it }, label = { Text("Eslogan") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(value = companyCityEdit, onValueChange = { companyCityEdit = it }, label = { Text("Ciudad") }, modifier = Modifier.weight(1f), singleLine = true)
                                OutlinedTextField(value = companyRfcEdit, onValueChange = { companyRfcEdit = it }, label = { Text("RFC") }, modifier = Modifier.weight(1f), singleLine = true)
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(value = companyPhoneEdit, onValueChange = { companyPhoneEdit = it }, label = { Text("Teléfono") }, modifier = Modifier.weight(1f), singleLine = true)
                                OutlinedTextField(value = companyEmailEdit, onValueChange = { companyEmailEdit = it }, label = { Text("Correo") }, modifier = Modifier.weight(1f), singleLine = true)
                            }
                            OutlinedTextField(
                                value = companyAddrEdit,
                                onValueChange = { companyAddrEdit = it },
                                label = { Text("Domicilio fiscal") },
                                placeholder = { Text("Salida a Acaponeta, Boulevard Tecuala, Nayarit") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true
                            )
                            ArActionButton(
                                onClick = {
                                    onUpdateCompanyProfile(
                                        companyNameEdit, companyCityEdit, companyRfcEdit,
                                        companyPhoneEdit, companyEmailEdit, companyAddrEdit, companySloganEdit
                                    )
                                    statusNotice = "Datos de inmobiliaria actualizados."
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) { Text("Guardar Datos de Inmobiliaria", fontSize = 11.sp) }

                            HorizontalDivider()
                            Text("APIs de IA y Terminal Registrada", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            Text("Terminal: $deviceName ($terminalId)", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                            OutlinedTextField(value = aiProvider, onValueChange = { aiProvider = it }, label = { Text("Proveedor IA") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            OutlinedTextField(value = aiModel, onValueChange = { aiModel = it }, label = { Text("Modelo") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            OutlinedTextField(value = aiEndpoint, onValueChange = { aiEndpoint = it }, label = { Text("Endpoint Supabase / API") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            OutlinedTextField(value = aiKey, onValueChange = { aiKey = it }, label = { Text("Clave API (opcional / enmascarada)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                ArActionButton(
                                    onClick = {
                                        onSaveAiConfig(aiProvider, aiModel, aiEndpoint, aiKey)
                                        statusNotice = "Configuración IA guardada."
                                    },
                                    modifier = Modifier.weight(1f)
                                ) { Text("Guardar", fontSize = 11.sp) }
                                ArOutlinedActionButton(
                                    onClick = onTestAiConnection,
                                    modifier = Modifier.weight(1f)
                                ) { Text("Probar Conexión", fontSize = 11.sp) }
                            }
                            Text(
                                text = aiConfig.lastTestMessage,
                                fontSize = 10.sp,
                                color = when (aiConfig.lastTestOk) {
                                    true -> LotAvailable
                                    false -> LotSold
                                    null -> MaterialTheme.colorScheme.onSurfaceVariant
                                }
                            )
                            ArOutlinedActionButton(
                                onClick = onOpenPermissionsWizard,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Revisar Permisos del Dispositivo", fontSize = 11.sp)
                            }
                            ArOutlinedActionButton(
                                onClick = { backupImportLauncher.launch(arrayOf("application/json", "text/*")) },
                                modifier = Modifier.fillMaxWidth().testTag("btn_import_backup_json")
                            ) {
                                Text("Importar y Validar Respaldo JSON", fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            ArActionButton(onClick = onDismiss) { Text("Listo") }
        }
    )

    if (showNewUserSigDialog) {
        SignatureCanvasDialog(
            clientName = newUserName.ifBlank { "Nuevo Colaborador" },
            advisorName = newUserName.ifBlank { "Nuevo Colaborador" },
            initialAdvisorSigBase64 = newUserSignatureDataUrl.takeIf { it.isNotBlank() },
            singleProfileMode = true,
            onDismiss = { showNewUserSigDialog = false },
            onSaveSignatures = { _, advisorSig ->
                newUserSignatureDataUrl = advisorSig.orEmpty()
                showNewUserSigDialog = false
                statusNotice = if (newUserSignatureDataUrl.isNotBlank()) "Firma habitual lista para registrar." else "Firma removida."
            }
        )
    }

    val userToEdit = registeredUsers.firstOrNull { it.id == userToEditForSigId }
    if (userToEdit != null) {
        ProfileAndSignatureDialog(
            user = userToEdit,
            onDismiss = { userToEditForSigId = null },
            onSave = { fullName, avatarUri, sigDataUrl ->
                onUpdateUserProfileAndSignature(userToEdit.id, fullName, avatarUri, sigDataUrl)
                    .onSuccess { statusNotice = "Perfil y firma de ${it.fullName} actualizados." }
                    .onFailure { statusNotice = it.message }
                userToEditForSigId = null
            }
        )
    }
}

@Composable
fun UsageAnalyticsDialog(
    auditLogs: List<AuditLogEntry>,
    currentUserName: String,
    canViewGlobal: Boolean,
    onExportCsvText: () -> String,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var roleFilter by rememberSaveable { mutableStateOf("TODOS") }
    val scopedLogs = remember(auditLogs, canViewGlobal, currentUserName, roleFilter) {
        val base = if (canViewGlobal) auditLogs else auditLogs.filter { it.userName == currentUserName }
        if (roleFilter == "TODOS") base else base.filter { it.userRole == roleFilter }
    }
    val byModule = remember(scopedLogs) {
        scopedLogs.groupBy { it.module }.entries.sortedByDescending { it.value.size }
    }
    val maxCount = (byModule.maxOfOrNull { it.value.size } ?: 1).coerceAtLeast(1)

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Analítica Real de Uso y Módulos", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 400.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    if (canViewGlobal) "Alcance global (${scopedLogs.size} eventos reales registrados)"
                    else "Alcance personal (${scopedLogs.size} eventos propios)",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.primary
                )

                Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("TODOS", "ADMINISTRADOR", "GERENTE", "CAJA", "ASESOR").forEach { r ->
                        FilterChip(selected = roleFilter == r, onClick = { roleFilter = r }, label = { Text(r, fontSize = 10.sp) })
                    }
                }

                if (byModule.isEmpty()) {
                    Text("Aún no existen movimientos reales en este filtro.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    byModule.forEach { (mod, list) ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(mod, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    Text("${list.size} eventos", fontSize = 11.sp, color = ArPrimaryBlue, fontWeight = FontWeight.Bold)
                                }
                                LinearProgressIndicator(
                                    progress = { list.size.toFloat() / maxCount.toFloat() },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Text(
                                    "Último: ${list.first().action} • ${list.first().exactTimestampIso}",
                                    fontSize = 10.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    DocumentGenerator.shareDocument(
                        context,
                        "Uso_AR_Control_Lotes.csv",
                        onExportCsvText()
                    )
                }
            ) {
                Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Exportar CSV")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
                Text("Cerrar")
            }
        }
    )
}

@Composable
fun ImmutableAuditLogDialog(
    auditLogs: List<AuditLogEntry>,
    onExportCsvText: () -> String,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var search by rememberSaveable { mutableStateOf("") }
    val filtered = remember(auditLogs, search) {
        if (search.isBlank()) auditLogs
        else auditLogs.filter {
            it.userName.contains(search, true) ||
                it.action.contains(search, true) ||
                it.module.contains(search, true) ||
                it.deviceName.contains(search, true) ||
                it.deviceIdOrMac.contains(search, true)
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Log Inmutable de Auditoría (${filtered.size})", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        label = { Text("Filtrar por usuario, movimiento o terminal") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    VoiceMicIconButton(
                        prompt = "Dictar filtro de auditoría",
                        onResult = { spoken -> search = spoken }
                    )
                }
                filtered.take(60).forEach { entry ->
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${entry.action} · ${entry.module}", fontWeight = FontWeight.Bold, fontSize = 11.sp, color = ArPrimaryBlue)
                                Text(entry.exactTimestampIso, fontSize = 9.sp, fontFamily = FontFamily.Monospace)
                            }
                            Text("${entry.userName} (${entry.userRole})", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Text("Dispositivo: ${entry.deviceName} · ID: ${entry.deviceIdOrMac}", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                            Text(entry.details, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            if (entry.beforeData.isNotBlank() || entry.afterData.isNotBlank()) {
                                Text("Cambio: ${entry.beforeData.ifBlank { "-" }} → ${entry.afterData.ifBlank { "-" }}", fontSize = 10.sp, color = ArAccentGold)
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    DocumentGenerator.shareDocument(context, "Auditoria_AR_Control_Lotes.csv", onExportCsvText())
                }
            ) { Text("Exportar Log") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
        }
    )
}

@Composable
fun DeveloperReportDialog(
    deviceName: String,
    terminalId: String,
    currentRole: ErpRole,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var subject by rememberSaveable { mutableStateOf("Reporte Técnico AR CONTROL LOTES") }
    var description by rememberSaveable { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.BugReport, contentDescription = null, tint = ArPrimaryBlue) },
        title = { Text("Reportar Falla / Soporte Directo", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Destinatario: chrisrey910124@gmail.com", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = ArPrimaryBlue)
                Text("Terminal: $deviceName ($terminalId) · Rol: ${currentRole.code}", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Asunto") }, modifier = Modifier.fillMaxWidth())
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = description,
                        onValueChange = { description = it },
                        label = { Text("Describe la incidencia o sugerencia") },
                        modifier = Modifier.weight(1f),
                        minLines = 3
                    )
                    VoiceMicIconButton(
                        prompt = "Dictar descripción de reporte",
                        onResult = { spoken -> description = if (description.isBlank()) spoken else "$description $spoken" }
                    )
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    val body = "Terminal: $deviceName ($terminalId)\nRol: ${currentRole.code}\n\n$description"
                    val emailIntent = Intent(Intent.ACTION_SENDTO).apply {
                        data = Uri.parse("mailto:chrisrey910124@gmail.com")
                        putExtra(Intent.EXTRA_SUBJECT, subject)
                        putExtra(Intent.EXTRA_TEXT, body)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        context.startActivity(emailIntent)
                    } catch (_: Exception) {
                        DocumentGenerator.shareDocument(context, subject, body)
                    }
                    onDismiss()
                }
            ) { Text("Enviar Reporte") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
        }
    )
}

@Composable
fun UserAvatarThumbnail(
    avatarUri: String,
    fullName: String,
    sizeDp: Int = 34
) {
    val context = LocalContext.current
    val bmp by produceState<ImageBitmap?>(initialValue = null, avatarUri) {
        value = if (avatarUri.isBlank()) {
            null
        } else {
            withContext(Dispatchers.IO) {
                try {
                    val bytes = if (avatarUri.startsWith("data:image", ignoreCase = true) && avatarUri.contains(",")) {
                        Base64.decode(avatarUri.substringAfter(","), Base64.DEFAULT)
                    } else null
                    if (bytes != null) {
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                    } else {
                        context.contentResolver.openInputStream(Uri.parse(avatarUri))?.use { stream ->
                            BitmapFactory.decodeStream(stream)?.asImageBitmap()
                        }
                    }
                } catch (_: Exception) {
                    null
                }
            }
        }
    }
    val initials = fullName.trim().split(" ").filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() }.ifBlank { "AR" }

    Surface(
        shape = CircleShape,
        color = ArPrimaryBlue.copy(alpha = 0.16f),
        border = BorderStroke(1.dp, ArPrimaryBlue.copy(alpha = 0.5f)),
        modifier = Modifier.size(sizeDp.dp)
    ) {
        if (bmp != null) {
            Image(
                bitmap = bmp!!,
                contentDescription = "Foto de perfil de $fullName",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().clip(CircleShape)
            )
        } else {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                Text(initials, fontWeight = FontWeight.Bold, fontSize = (sizeDp / 3).sp, color = ArPrimaryBlue)
            }
        }
    }
}

@Composable
fun ProfileAndSignatureDialog(
    user: ErpUserAccount,
    onDismiss: () -> Unit,
    onSave: (fullName: String, avatarUri: String, signatureDataUrl: String) -> Unit
) {
    val context = LocalContext.current
    var fullName by rememberSaveable(user.id) { mutableStateOf(user.fullName) }
    var avatarUri by rememberSaveable(user.id) { mutableStateOf(user.avatarUri) }
    var signatureDataUrl by rememberSaveable(user.id) { mutableStateOf(user.signatureDataUrl) }
    var showSigPad by rememberSaveable { mutableStateOf(false) }
    var notice by rememberSaveable { mutableStateOf<String?>(null) }
    var pendingCamUri by remember { mutableStateOf<Uri?>(null) }

    val sigPreviewBitmap by produceState<ImageBitmap?>(initialValue = null, signatureDataUrl) {
        value = if (signatureDataUrl.isBlank() || !signatureDataUrl.contains(",")) {
            null
        } else {
            withContext(Dispatchers.IO) {
                try {
                    val bytes = Base64.decode(signatureDataUrl.substringAfter(","), Base64.DEFAULT)
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                } catch (_: Exception) {
                    null
                }
            }
        }
    }

    val camLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val uri = pendingCamUri
        if (ok && uri != null) {
            avatarUri = uri.toString()
            notice = "Fotografía actualizada desde cámara."
        }
    }
    val camPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                notice = "Cámara no disponible en este dispositivo. Usa el selector de fotos."
            } else {
                val file = File(context.cacheDir, "user_avatar_${System.currentTimeMillis()}.jpg")
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                pendingCamUri = uri
                camLauncher.launch(uri)
            }
        } else {
            notice = "Permiso de cámara denegado."
        }
    }
    val pickerLauncher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            avatarUri = uri.toString()
            notice = "Fotografía de perfil seleccionada."
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Person, contentDescription = null, tint = ArPrimaryBlue) },
        title = { Text("Mi Perfil y Firma Autógrafa", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    UserAvatarThumbnail(avatarUri = avatarUri, fullName = fullName, sizeDp = 52)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(user.email, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Text("Rol: ${user.role.displayName}", fontSize = 10.sp, color = ArPrimaryBlue)
                    }
                }
                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text("Nombre completo") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    ArOutlinedActionButton(
                        onClick = { pickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Foto Galería", fontSize = 11.sp)
                    }
                    ArOutlinedActionButton(
                        onClick = {
                            if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                                    notice = "Cámara no disponible en este dispositivo."
                                } else {
                                    val file = File(context.cacheDir, "user_avatar_${System.currentTimeMillis()}.jpg")
                                    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                    pendingCamUri = uri
                                    camLauncher.launch(uri)
                                }
                            } else {
                                camPermLauncher.launch(Manifest.permission.CAMERA)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Tomar Foto", fontSize = 11.sp)
                    }
                }

                HorizontalDivider()
                Text("Firma Habitual para Contratos y Recibos", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, ArPrimaryBlue.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth().height(90.dp).clickable { showSigPad = true }
                ) {
                    if (sigPreviewBitmap != null) {
                        Image(
                            bitmap = sigPreviewBitmap!!,
                            contentDescription = "Vista previa firma habitual",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxSize().padding(6.dp)
                        )
                    } else {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                            Text("Sin firma registrada — Toca para dibujar", fontSize = 11.sp, color = Color(0xFF64748B))
                        }
                    }
                }
                ArOutlinedActionButton(
                    onClick = { showSigPad = true },
                    modifier = Modifier.fillMaxWidth().testTag("btn_draw_own_signature")
                ) {
                    Icon(Icons.Default.Draw, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(if (signatureDataUrl.isNotBlank()) "Actualizar Firma en Pantalla" else "Dibujar Firma Habitual", fontSize = 11.sp)
                }

                if (!notice.isNullOrBlank()) {
                    Text(notice!!, fontSize = 10.sp, color = ArPrimaryBlue)
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = { onSave(fullName, avatarUri, signatureDataUrl) },
                modifier = Modifier.testTag("btn_save_own_profile_signature")
            ) {
                Text("Guardar Cambios")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
        }
    )

    if (showSigPad) {
        SignatureCanvasDialog(
            clientName = fullName,
            advisorName = fullName,
            initialAdvisorSigBase64 = signatureDataUrl.takeIf { it.isNotBlank() },
            singleProfileMode = true,
            onDismiss = { showSigPad = false },
            onSaveSignatures = { _, advisorSig ->
                signatureDataUrl = advisorSig.orEmpty()
                showSigPad = false
            }
        )
    }
}

@Composable
fun PostLoginSetupDialog(
    currentProfile: CompanyProfileState,
    onComplete: (
        agencyName: String,
        city: String,
        rfc: String,
        phone: String,
        agencyEmail: String,
        fiscalAddress: String,
        slogan: String,
        logoUri: String?,
        adminName: String,
        adminEmail: String,
        adminAddress: String,
        adminPassword: String,
        adminAvatarUri: String?
    ) -> Result<ErpUserAccount>
) {
    val context = LocalContext.current
    var step by rememberSaveable { mutableIntStateOf(1) }

    var agencyName by rememberSaveable { mutableStateOf("") }
    var slogan by rememberSaveable { mutableStateOf(currentProfile.slogan) }
    var city by rememberSaveable { mutableStateOf(currentProfile.city.ifBlank { "Tecuala, Nayarit" }) }
    var rfc by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var agencyEmail by rememberSaveable { mutableStateOf("") }
    var fiscalAddress by rememberSaveable { mutableStateOf("") }
    var logoUri by rememberSaveable { mutableStateOf<String?>(null) }

    var adminName by rememberSaveable { mutableStateOf("") }
    var adminEmail by rememberSaveable { mutableStateOf("") }
    var adminAddress by rememberSaveable { mutableStateOf("") }
    var adminPassword by rememberSaveable { mutableStateOf("") }
    var adminAvatarUri by rememberSaveable { mutableStateOf<String?>(null) }

    var error by rememberSaveable { mutableStateOf<String?>(null) }
    var pendingCamUri by remember { mutableStateOf<Uri?>(null) }
    var camTarget by rememberSaveable { mutableStateOf("LOGO") }

    val camLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val uri = pendingCamUri
        if (ok && uri != null) {
            if (camTarget == "LOGO") logoUri = uri.toString() else adminAvatarUri = uri.toString()
        }
    }
    val camPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                error = "Cámara no disponible en este dispositivo. Usa el selector de archivo."
            } else {
                val file = File(context.cacheDir, "setup_${camTarget.lowercase()}_${System.currentTimeMillis()}.jpg")
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                pendingCamUri = uri
                camLauncher.launch(uri)
            }
        } else {
            error = "Permiso de cámara denegado."
        }
    }
    val logoPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) logoUri = uri.toString()
    }
    val adminAvatarPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) adminAvatarUri = uri.toString()
    }

    AlertDialog(
        onDismissRequest = { /* Configuración única obligatoria tras login SuperAdmin */ },
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Configuración Única de Inmobiliaria (Paso $step/2)", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Text(
                    text = if (step == 1) "Paso 1: Identidad oficial y logotipo de la inmobiliaria"
                    else "Paso 2: Cuenta del Administrador Principal (SuperAdmin permanece fijo)",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (step == 1) {
                    OutlinedTextField(value = agencyName, onValueChange = { agencyName = it; error = null }, label = { Text("Nombre oficial de la inmobiliaria *") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = slogan, onValueChange = { slogan = it }, label = { Text("Eslogan institucional") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = city, onValueChange = { city = it }, label = { Text("Ciudad / Plaza") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = rfc, onValueChange = { rfc = it }, label = { Text("RFC (opcional)") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Teléfono") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = agencyEmail, onValueChange = { agencyEmail = it }, label = { Text("Correo empresa") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    OutlinedTextField(
                        value = fiscalAddress,
                        onValueChange = { fiscalAddress = it },
                        label = { Text("Domicilio comercial / fiscal") },
                        placeholder = { Text("Salida a Acaponeta, Boulevard Tecuala, Nayarit") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        ArOutlinedActionButton(
                            onClick = { logoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            modifier = Modifier.weight(1f)
                        ) { Text(if (!logoUri.isNullOrBlank()) "Logo ✓" else "Subir Logo", fontSize = 11.sp) }
                        ArOutlinedActionButton(
                            onClick = {
                                camTarget = "LOGO"
                                if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                    if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                                        error = "Cámara no disponible en este dispositivo."
                                    } else {
                                        val file = File(context.cacheDir, "setup_logo_${System.currentTimeMillis()}.jpg")
                                        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                        pendingCamUri = uri
                                        camLauncher.launch(uri)
                                    }
                                } else {
                                    camPermLauncher.launch(Manifest.permission.CAMERA)
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) { Text("Cámara Logo", fontSize = 11.sp) }
                    }
                } else {
                    OutlinedTextField(value = adminName, onValueChange = { adminName = it; error = null }, label = { Text("Nombre completo Administrador *") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = adminEmail, onValueChange = { adminEmail = it; error = null }, label = { Text("Correo Administrador *") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(
                        value = adminAddress,
                        onValueChange = { adminAddress = it },
                        label = { Text("Domicilio del Administrador") },
                        placeholder = { Text("Salida a Acaponeta, Boulevard Tecuala, Nayarit") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = adminPassword,
                        onValueChange = { adminPassword = it; error = null },
                        label = { Text("Contraseña (mín. 6 caracteres) *") },
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        ArOutlinedActionButton(
                            onClick = { adminAvatarPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            modifier = Modifier.weight(1f)
                        ) { Text(if (!adminAvatarUri.isNullOrBlank()) "Foto Admin ✓" else "Subir Foto", fontSize = 11.sp) }
                        ArOutlinedActionButton(
                            onClick = {
                                camTarget = "ADMIN"
                                if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                    if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                                        error = "Cámara no disponible en este dispositivo."
                                    } else {
                                        val file = File(context.cacheDir, "setup_admin_${System.currentTimeMillis()}.jpg")
                                        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                        pendingCamUri = uri
                                        camLauncher.launch(uri)
                                    }
                                } else {
                                    camPermLauncher.launch(Manifest.permission.CAMERA)
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) { Text("Cámara Foto", fontSize = 11.sp) }
                    }
                }
                if (error != null) {
                    Text(error!!, color = LotSold, fontSize = 11.sp)
                }
            }
        },
        confirmButton = {
            if (step == 1) {
                ArActionButton(
                    onClick = {
                        if (agencyName.trim().isBlank()) {
                            error = "Ingresa el nombre oficial de la inmobiliaria."
                        } else {
                            error = null
                            step = 2
                        }
                    }
                ) { Text("Siguiente: Administrador") }
            } else {
                ArActionButton(
                    onClick = {
                        val res = onComplete(
                            agencyName, city, rfc, phone, agencyEmail, fiscalAddress, slogan, logoUri,
                            adminName, adminEmail, adminAddress, adminPassword, adminAvatarUri
                        )
                        res.onFailure { err -> error = err.message }
                    }
                ) { Text("Guardar y Continuar") }
            }
        },
        dismissButton = {
            if (step == 2) {
                TextButton(onClick = { step = 1; error = null }, modifier = Modifier.minimumInteractiveComponentSize()) {
                    Text("Anterior")
                }
            }
        }
    )
}
