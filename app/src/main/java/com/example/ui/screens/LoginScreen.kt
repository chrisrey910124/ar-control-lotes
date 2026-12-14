package com.example.ui.screens

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.repository.CloudSyncState
import com.example.domain.security.ErpRole
import com.example.domain.security.ErpUserAccount
import com.example.ui.components.ArActionButton
import com.example.ui.components.ArOutlinedActionButton
import com.example.ui.components.ArPillFooter
import com.example.ui.components.VoiceMicIconButton
import com.example.ui.theme.ArAccentGold
import com.example.ui.theme.ArNavyDark
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import com.example.ui.theme.LotReserved
import com.example.ui.theme.LotSold
import com.example.ui.viewmodel.CompanyProfileState
import com.example.ui.viewmodel.PasswordResetRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
fun LoginScreen(
    companyProfile: CompanyProfileState,
    ambientLogoUri: String?,
    syncState: CloudSyncState,
    currentRole: ErpRole,
    onLogin: (email: String, password: String, onResult: (Result<ErpUserAccount>) -> Unit) -> Unit,
    onRequestPasswordReset: (email: String, fullName: String, notes: String) -> Result<PasswordResetRequest>,
    onCompleteSetup: (
        agencyName: String,
        city: String,
        rfc: String,
        phone: String,
        agencyEmail: String,
        fiscalAddress: String,
        slogan: String,
        superName: String,
        superEmail: String,
        superPassword: String
    ) -> Result<ErpUserAccount>,
    onSyncClick: () -> Unit,
    onReportClick: () -> Unit
) {
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var showPassword by rememberSaveable { mutableStateOf(false) }
    var isLoggingIn by rememberSaveable { mutableStateOf(false) }
    var errorMessage by rememberSaveable { mutableStateOf<String?>(null) }
    var noticeMessage by rememberSaveable { mutableStateOf<String?>(null) }

    var showForgotDialog by rememberSaveable { mutableStateOf(false) }
    var showSetupDialog by rememberSaveable { mutableStateOf(!companyProfile.setupCompleted) }

    val neonCyan = Color(0xFF00F5FF)
    val neonPurple = Color(0xFFB026FF)
    val neonGreen = Color(0xFF00FF7F)

    Scaffold(
        containerColor = Color(0xFF030712),
        contentWindowInsets = WindowInsets.safeDrawing,
        bottomBar = {
            ArPillFooter(
                syncState = syncState,
                currentRole = currentRole,
                companyName = companyProfile.name,
                onReportClick = onReportClick
            )
        }
    ) { innerPadding ->
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(Color(0xFF030712), Color(0xFF091224), Color(0xFF030712))
                    )
                )
                .padding(innerPadding)
                .padding(horizontal = 16.dp, vertical = 12.dp)
        ) {
            val isWide = maxWidth >= 720.dp

            if (isWide) {
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 1040.dp)
                        .align(Alignment.Center),
                    horizontalArrangement = Arrangement.spacedBy(18.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        modifier = Modifier
                            .weight(1.05f)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        DeveloperBrandHeader(syncState = syncState, neonCyan = neonCyan, neonGreen = neonGreen, onSyncClick = onSyncClick)
                        LoginFormCard(
                            email = email,
                            onEmailChange = { email = it; errorMessage = null },
                            password = password,
                            onPasswordChange = { password = it; errorMessage = null },
                            showPassword = showPassword,
                            onToggleShowPassword = { showPassword = !showPassword },
                            isLoading = isLoggingIn,
                            errorMessage = errorMessage,
                            noticeMessage = noticeMessage,
                            companyName = companyProfile.name,
                            onSubmit = {
                                isLoggingIn = true
                                errorMessage = null
                                onLogin(email, password) { res ->
                                    isLoggingIn = false
                                    res.onFailure { err ->
                                        errorMessage = err.message ?: "Correo o contraseña incorrectos."
                                    }
                                }
                            },
                            onForgotClick = { showForgotDialog = true },
                            onOpenSetupClick = { showSetupDialog = true }
                        )
                    }
                    Column(
                        modifier = Modifier
                            .weight(0.95f)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        RegisteredAgencyCard(
                            companyProfile = companyProfile,
                            ambientLogoUri = ambientLogoUri,
                            neonCyan = neonCyan,
                            neonPurple = neonPurple
                        )
                    }
                }
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 560.dp)
                        .align(Alignment.TopCenter)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    DeveloperBrandHeader(syncState = syncState, neonCyan = neonCyan, neonGreen = neonGreen, onSyncClick = onSyncClick)
                    RegisteredAgencyCard(
                        companyProfile = companyProfile,
                        ambientLogoUri = ambientLogoUri,
                        neonCyan = neonCyan,
                        neonPurple = neonPurple
                    )
                    LoginFormCard(
                        email = email,
                        onEmailChange = { email = it; errorMessage = null },
                        password = password,
                        onPasswordChange = { password = it; errorMessage = null },
                        showPassword = showPassword,
                        onToggleShowPassword = { showPassword = !showPassword },
                        isLoading = isLoggingIn,
                        errorMessage = errorMessage,
                        noticeMessage = noticeMessage,
                        companyName = companyProfile.name,
                        onSubmit = {
                            isLoggingIn = true
                            errorMessage = null
                            onLogin(email, password) { res ->
                                isLoggingIn = false
                                res.onFailure { err ->
                                    errorMessage = err.message ?: "Correo o contraseña incorrectos."
                                }
                            }
                        },
                        onForgotClick = { showForgotDialog = true },
                        onOpenSetupClick = { showSetupDialog = true }
                    )
                }
            }
        }
    }

    if (showForgotDialog) {
        ForgotPasswordDialog(
            initialEmail = email,
            onDismiss = { showForgotDialog = false },
            onSubmit = { reqEmail, reqName, reqNotes ->
                val res = onRequestPasswordReset(reqEmail, reqName, reqNotes)
                res.onSuccess { created ->
                    noticeMessage = "Solicitud ${created.id} enviada al Administrador y Super Usuario."
                    showForgotDialog = false
                }
                res
            }
        )
    }

    if (showSetupDialog) {
        FirstRunSetupDialog(
            currentProfile = companyProfile,
            onDismiss = { showSetupDialog = false },
            onComplete = { agencyName, city, rfc, phone, agencyEmail, address, slogan, superName, superEmail, superPass ->
                val res = onCompleteSetup(
                    agencyName, city, rfc, phone, agencyEmail, address, slogan,
                    superName, superEmail, superPass
                )
                res.onSuccess { account ->
                    email = account.email
                    noticeMessage = "Inmobiliaria '$agencyName' y Super Usuario '${account.fullName}' configurados. Inicia sesión."
                    showSetupDialog = false
                }
                res
            }
        )
    }
}

@Composable
private fun DeveloperBrandHeader(
    syncState: CloudSyncState,
    neonCyan: Color,
    neonGreen: Color,
    onSyncClick: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xFF0F172A),
                border = BorderStroke(1.dp, neonCyan.copy(alpha = 0.55f))
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ar_control_lotes_logo),
                    contentDescription = "Logotipo oficial AR CONTROL LOTES",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .size(50.dp)
                        .padding(6.dp)
                )
            }
            Column {
                Text(
                    text = "AR CONTROL LOTES",
                    color = Color.White,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp
                )
                Text(
                    text = "ERP INMOBILIARIO · OFFLINE-FIRST",
                    color = neonCyan,
                    fontWeight = FontWeight.Bold,
                    fontSize = 10.sp
                )
                Text(
                    text = "By ChrisRey91 · www.arcontrolinteligente.com",
                    color = Color(0xFF94A3B8),
                    fontSize = 10.sp
                )
            }
        }

        val isSynced = syncState == CloudSyncState.SYNCED
        Surface(
            onClick = onSyncClick,
            shape = RoundedCornerShape(999.dp),
            color = if (isSynced) neonGreen.copy(alpha = 0.14f) else LotReserved.copy(alpha = 0.14f),
            border = BorderStroke(1.dp, if (isSynced) neonGreen.copy(alpha = 0.45f) else LotReserved.copy(alpha = 0.45f)),
            modifier = Modifier.minimumInteractiveComponentSize()
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(
                    imageVector = if (isSynced) Icons.Default.CloudDone else Icons.Default.CloudOff,
                    contentDescription = "Estado de conexión",
                    tint = if (isSynced) neonGreen else LotReserved,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    text = if (isSynced) "Nube Activa" else "Caché Local",
                    color = if (isSynced) neonGreen else LotReserved,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
private fun RegisteredAgencyCard(
    companyProfile: CompanyProfileState,
    ambientLogoUri: String?,
    neonCyan: Color,
    neonPurple: Color
) {
    val context = LocalContext.current
    val customBitmap by produceState<ImageBitmap?>(initialValue = null, ambientLogoUri) {
        value = if (ambientLogoUri.isNullOrBlank()) {
            null
        } else {
            withContext(Dispatchers.IO) {
                try {
                    val uri = Uri.parse(ambientLogoUri)
                    context.contentResolver.openInputStream(uri)?.use { stream ->
                        BitmapFactory.decodeStream(stream)?.asImageBitmap()
                    }
                } catch (_: Exception) {
                    null
                }
            }
        }
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("login_agency_card"),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF0B1325)),
        border = BorderStroke(1.dp, neonPurple.copy(alpha = 0.45f))
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color(0xFF030712),
                    border = BorderStroke(1.dp, neonCyan.copy(alpha = 0.5f)),
                    modifier = Modifier.size(46.dp)
                ) {
                    if (customBitmap != null) {
                        Image(
                            bitmap = customBitmap!!,
                            contentDescription = "Logotipo de inmobiliaria",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize().clip(CircleShape)
                        )
                    } else {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                            Icon(Icons.Default.Business, contentDescription = null, tint = neonCyan, modifier = Modifier.size(22.dp))
                        }
                    }
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "INICIO DE SESIÓN PERTENECIENTE A:",
                        color = neonCyan,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = companyProfile.name,
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 16.sp
                    )
                    if (companyProfile.slogan.isNotBlank()) {
                        Text(
                            text = companyProfile.slogan,
                            color = Color(0xFFCBD5E1),
                            fontSize = 11.sp
                        )
                    }
                }
            }

            HorizontalDivider(color = Color(0xFF1E293B))

            Text("Ciudad / Plaza: ${companyProfile.city}", color = Color(0xFF94A3B8), fontSize = 11.sp)
            if (companyProfile.rfc.isNotBlank()) {
                Text("RFC: ${companyProfile.rfc}", color = Color(0xFF94A3B8), fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
            if (companyProfile.fiscalAddress.isNotBlank()) {
                Text("Domicilio: ${companyProfile.fiscalAddress}", color = Color(0xFF94A3B8), fontSize = 11.sp)
            }
            if (companyProfile.phone.isNotBlank() || companyProfile.email.isNotBlank()) {
                Text(
                    text = listOfNotNull(
                        companyProfile.phone.takeIf { it.isNotBlank() }?.let { "Tel: $it" },
                        companyProfile.email.takeIf { it.isNotBlank() }
                    ).joinToString(" · "),
                    color = Color(0xFF94A3B8),
                    fontSize = 11.sp
                )
            }
        }
    }
}

@Composable
private fun LoginFormCard(
    email: String,
    onEmailChange: (String) -> Unit,
    password: String,
    onPasswordChange: (String) -> Unit,
    showPassword: Boolean,
    onToggleShowPassword: () -> Unit,
    isLoading: Boolean,
    errorMessage: String?,
    noticeMessage: String?,
    companyName: String,
    onSubmit: () -> Unit,
    onForgotClick: () -> Unit,
    onOpenSetupClick: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
        border = BorderStroke(1.dp, ArPrimaryBlue.copy(alpha = 0.45f))
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Default.Lock, contentDescription = null, tint = Color(0xFF00F5FF), modifier = Modifier.size(18.dp))
                Text(
                    text = "Acceso Seguro — $companyName",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp
                )
            }

            if (!noticeMessage.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = LotAvailable.copy(alpha = 0.16f),
                    border = BorderStroke(1.dp, LotAvailable.copy(alpha = 0.45f))
                ) {
                    Text(
                        text = noticeMessage,
                        color = LotAvailable,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }

            if (!errorMessage.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = LotSold.copy(alpha = 0.16f),
                    border = BorderStroke(1.dp, LotSold.copy(alpha = 0.45f))
                ) {
                    Text(
                        text = errorMessage,
                        color = LotSold,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }

            OutlinedTextField(
                value = email,
                onValueChange = onEmailChange,
                label = { Text("Correo electrónico corporativo") },
                placeholder = { Text("usuario@inmobiliaria.com") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("login_email_input")
            )

            OutlinedTextField(
                value = password,
                onValueChange = onPasswordChange,
                label = { Text("Contraseña") },
                singleLine = true,
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(
                        onClick = onToggleShowPassword,
                        modifier = Modifier.minimumInteractiveComponentSize()
                    ) {
                        Icon(
                            imageVector = if (showPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                            contentDescription = if (showPassword) "Ocultar contraseña" else "Mostrar contraseña"
                        )
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("login_password_input")
            )

            ArActionButton(
                onClick = onSubmit,
                isLoading = isLoading,
                colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("login_submit_button")
            ) {
                Text(
                    text = if (isLoading) "Validando..." else "Iniciar Sesión",
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(
                    onClick = onForgotClick,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("btn_forgot_password")
                ) {
                    Text("¿Olvidaste tu contraseña?", fontSize = 11.sp, color = Color(0xFF00F5FF))
                }
                TextButton(
                    onClick = onOpenSetupClick,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("btn_open_first_setup")
                ) {
                    Icon(Icons.Default.Settings, contentDescription = null, modifier = Modifier.size(14.dp), tint = ArAccentGold)
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Configurar Empresa", fontSize = 11.sp, color = ArAccentGold)
                }
            }
        }
    }
}

@Composable
private fun ForgotPasswordDialog(
    initialEmail: String,
    onDismiss: () -> Unit,
    onSubmit: (email: String, fullName: String, notes: String) -> Result<PasswordResetRequest>
) {
    var email by rememberSaveable { mutableStateOf(initialEmail) }
    var fullName by rememberSaveable { mutableStateOf("") }
    var notes by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Recuperar Contraseña", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    "Ingresa tus datos. Se notificará directamente al Administrador y Super Usuario en su bandeja interna para restablecer tu acceso.",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it; error = null },
                    label = { Text("Correo registrado") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text("Nombre completo") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Motivo o detalle (opcional)") },
                        modifier = Modifier.weight(1f)
                    )
                    VoiceMicIconButton(
                        prompt = "Dictar detalle para recuperación de acceso",
                        onResult = { spoken -> notes = if (notes.isBlank()) spoken else "$notes $spoken" }
                    )
                }
                if (error != null) {
                    Text(error!!, color = LotSold, fontSize = 11.sp)
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    val res = onSubmit(email, fullName, notes)
                    res.onFailure { err -> error = err.message }
                }
            ) { Text("Enviar Solicitud") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
                Text("Cancelar")
            }
        }
    )
}

@Composable
private fun FirstRunSetupDialog(
    currentProfile: CompanyProfileState,
    onDismiss: () -> Unit,
    onComplete: (
        agencyName: String,
        city: String,
        rfc: String,
        phone: String,
        agencyEmail: String,
        fiscalAddress: String,
        slogan: String,
        superName: String,
        superEmail: String,
        superPassword: String
    ) -> Result<ErpUserAccount>
) {
    var agencyName by rememberSaveable { mutableStateOf(if (currentProfile.setupCompleted) currentProfile.name else "") }
    var city by rememberSaveable { mutableStateOf(currentProfile.city) }
    var rfc by rememberSaveable { mutableStateOf(currentProfile.rfc) }
    var phone by rememberSaveable { mutableStateOf(currentProfile.phone) }
    var agencyEmail by rememberSaveable { mutableStateOf(currentProfile.email) }
    var fiscalAddress by rememberSaveable { mutableStateOf(currentProfile.fiscalAddress) }
    var slogan by rememberSaveable { mutableStateOf(currentProfile.slogan) }

    var superName by rememberSaveable { mutableStateOf("") }
    var superEmail by rememberSaveable { mutableStateOf("") }
    var superPassword by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Asistente Inicial: Inmobiliaria y SuperAdmin", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("1. Datos de la Inmobiliaria", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = ArPrimaryBlue)
                OutlinedTextField(value = agencyName, onValueChange = { agencyName = it; error = null }, label = { Text("Nombre oficial de la inmobiliaria *") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(value = slogan, onValueChange = { slogan = it }, label = { Text("Eslogan") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = city, onValueChange = { city = it }, label = { Text("Ciudad") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = rfc, onValueChange = { rfc = it }, label = { Text("RFC") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Teléfono") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = agencyEmail, onValueChange = { agencyEmail = it }, label = { Text("Correo empresa") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                OutlinedTextField(value = fiscalAddress, onValueChange = { fiscalAddress = it }, label = { Text("Domicilio fiscal") }, modifier = Modifier.fillMaxWidth(), singleLine = true)

                HorizontalDivider()
                Text("2. Cuenta Principal Super Usuario", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = ArAccentGold)
                OutlinedTextField(value = superName, onValueChange = { superName = it; error = null }, label = { Text("Nombre completo SuperAdmin *") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(value = superEmail, onValueChange = { superEmail = it; error = null }, label = { Text("Correo SuperAdmin *") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                OutlinedTextField(
                    value = superPassword,
                    onValueChange = { superPassword = it; error = null },
                    label = { Text("Contraseña (mín. 6 caracteres) *") },
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                if (error != null) {
                    Text(error!!, color = LotSold, fontSize = 11.sp)
                }
            }
        },
        confirmButton = {
            ArActionButton(
                onClick = {
                    val res = onComplete(
                        agencyName, city, rfc, phone, agencyEmail, fiscalAddress, slogan,
                        superName, superEmail, superPassword
                    )
                    res.onFailure { err -> error = err.message }
                }
            ) { Text("Guardar Configuración") }
        },
        dismissButton = {
            ArOutlinedActionButton(onClick = onDismiss) { Text("Ya tengo cuenta") }
        }
    )
}
