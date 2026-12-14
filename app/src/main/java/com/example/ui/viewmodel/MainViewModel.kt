package com.example.ui.viewmodel

import android.annotation.SuppressLint
import android.app.Application
import android.content.Context
import android.os.Build
import android.provider.Settings
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.example.data.backup.BackupManager
import com.example.data.local.AppDatabase
import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Payment
import com.example.data.model.PaymentFrequency
import com.example.data.model.Project
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.data.repository.ARControlLotesRepository
import com.example.data.repository.CloudSyncState
import com.example.domain.ai.ArAiAssistant
import com.example.domain.calculator.FinancingEngine
import com.example.domain.security.ErpAction
import com.example.domain.security.ErpModule
import com.example.domain.security.ErpRole
import com.example.domain.security.ErpUserAccount
import com.example.domain.security.GerenteScope
import com.example.domain.security.PaymentRadarSummary
import com.example.domain.security.RbacManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.TimeUnit

enum class MainTab(val title: String) {
    DASHBOARD("Métricas"),
    PLANO("Plano 2D/3D"),
    LOTES("Inventario"),
    COTIZADOR("Cotizador"),
    CLIENTES("Clientes CRM"),
    COBRANZA("Cobranza & Comisiones")
}

enum class AttachmentOpenFormat(val label: String) {
    IN_APP("Vista previa en app"),
    EXTERNAL("Abrir con visor externo"),
    SHARE("Compartir / Exportar")
}

data class ClientAttachment(
    val id: String = UUID.randomUUID().toString(),
    val uriString: String,
    val title: String,
    val mimeType: String,
    val source: String, // "CAMERA", "GALLERY", "DOCUMENT"
    val addedAt: Long = System.currentTimeMillis()
)

data class AuditLogEntry(
    val id: String = UUID.randomUUID().toString(),
    val userName: String,
    val userRole: String,
    val action: String,
    val module: String,
    val details: String,
    val deviceName: String,
    val deviceIdOrMac: String,
    val beforeData: String = "",
    val afterData: String = "",
    val exactTimestampIso: String,
    val timestampMillis: Long = System.currentTimeMillis()
)

data class ManualPaymentReminder(
    val id: String = UUID.randomUUID().toString(),
    val clientName: String,
    val note: String,
    val dueDateText: String,
    val amount: Double,
    val isDone: Boolean = false
)

data class AiApiConfigState(
    val provider: String = "Firebase AI / Gemini",
    val modelName: String = "gemini-2.5-flash",
    val endpointUrl: String = "https://sjjpdgdoexavpmugwhcb.supabase.co",
    val customKeyMasked: String = "",
    val lastTestMessage: String = "Sin probar",
    val lastTestOk: Boolean? = null
)

class MainViewModel(
    application: Application,
    private val savedStateHandle: SavedStateHandle = SavedStateHandle()
) : AndroidViewModel(application) {

    private companion object {
        const val PREFS_NAME = "ar_control_lotes_prefs"
        const val KEY_TAB = "selected_tab"
        const val KEY_DARK_THEME = "dark_theme"
        const val KEY_ROLE = "current_role"
        const val KEY_PREVIEW_ROLE = "preview_role"
        const val KEY_SELECTED_LOT_ID = "selected_lot_id"
        const val KEY_ACTIVE_PROJECT_ID = "active_project_id"
        const val KEY_CALC_PRICE = "calc_price"
        const val KEY_CALC_DOWN_PCT = "calc_down_pct"
        const val KEY_CALC_TERM_MONTHS = "calc_term_months"
        const val KEY_CALC_ANNUAL_RATE = "calc_annual_rate"
        const val KEY_CALC_DISCOUNT = "calc_discount"
        const val KEY_CALC_PRIOR_DEPOSITS = "calc_prior_deposits"
        const val KEY_CALC_FREQUENCY = "calc_frequency"
        const val KEY_PERMS_DONE = "perms_wizard_done"
        const val KEY_FLOAT_X = "floating_menu_x"
        const val KEY_FLOAT_Y = "floating_menu_y"
        const val KEY_FLOAT_OPACITY = "floating_menu_opacity"
        const val KEY_AMBIENT_ENABLED = "ambient_watermark_enabled"
        const val KEY_AMBIENT_OPACITY = "ambient_watermark_opacity"
        const val KEY_AMBIENT_URI = "ambient_watermark_uri"
    }

    private val prefs = application.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val database = AppDatabase.getInstance(application)
    private val repository = ARControlLotesRepository(database)

    val syncState: StateFlow<CloudSyncState> = repository.syncState

    val projects: StateFlow<List<Project>> = repository.allProjects
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val allLots: StateFlow<List<Lot>> = repository.allLots
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _activeProjectId = MutableStateFlow(
        savedStateHandle.get<Long>(KEY_ACTIVE_PROJECT_ID) ?: -1L
    )
    val activeProjectId: StateFlow<Long> = _activeProjectId.asStateFlow()

    val lots: StateFlow<List<Lot>> = combine(allLots, _activeProjectId) { list, projId ->
        if (projId <= 0L) list else list.filter { it.projectId == projId }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val clients: StateFlow<List<Client>> = repository.allClients
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val quotes: StateFlow<List<Quote>> = repository.allQuotes
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val payments: StateFlow<List<Payment>> = repository.allPayments
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val reservations: StateFlow<List<Reservation>> = repository.allReservations
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val commissions: StateFlow<List<AdvisorCommission>> = repository.allCommissions
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val paymentRadar: StateFlow<PaymentRadarSummary> = combine(payments, clients, reservations) { p, c, r ->
        RbacManager.computePaymentRadar(p, c, r)
    }.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        PaymentRadarSummary(0, 0.0, 0, 0.0, 0, 0.0, 0, 0.0, 0, 0)
    )

    private val _selectedTab = MutableStateFlow(
        savedStateHandle.get<String>(KEY_TAB)
            ?.let { name -> MainTab.entries.firstOrNull { it.name == name } }
            ?: MainTab.DASHBOARD
    )
    val selectedTab: StateFlow<MainTab> = _selectedTab.asStateFlow()

    private val _isDarkTheme = MutableStateFlow(savedStateHandle.get<Boolean>(KEY_DARK_THEME) ?: true)
    val isDarkTheme: StateFlow<Boolean> = _isDarkTheme.asStateFlow()

    // Gobernanza real: usuario autenticado inicial = SUPERADMIN del dispositivo
    private val _authenticatedUser = MutableStateFlow(
        ErpUserAccount(
            id = "usr-superadmin-root",
            fullName = "SuperAdmin Principal",
            email = "admin@arcontrolinteligente.com",
            role = ErpRole.entries.firstOrNull { it.code == savedStateHandle.get<String>(KEY_ROLE) } ?: ErpRole.SUPERADMIN,
            registeredBy = "SISTEMA"
        )
    )
    val authenticatedUser: StateFlow<ErpUserAccount> = _authenticatedUser.asStateFlow()

    private val _previewRole = MutableStateFlow<ErpRole?>(
        savedStateHandle.get<String>(KEY_PREVIEW_ROLE)?.let { code ->
            ErpRole.entries.firstOrNull { it.code == code }
        }
    )
    val previewRole: StateFlow<ErpRole?> = _previewRole.asStateFlow()

    val currentRole: StateFlow<ErpRole> = combine(_authenticatedUser, _previewRole) { user, preview ->
        if (preview != null && RbacManager.canPreviewRoles(user.role)) preview else user.role
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), ErpRole.SUPERADMIN)

    private val _registeredUsers = MutableStateFlow<List<ErpUserAccount>>(
        listOf(_authenticatedUser.value)
    )
    val registeredUsers: StateFlow<List<ErpUserAccount>> = _registeredUsers.asStateFlow()

    private val _gerenteTemplateScopes = MutableStateFlow(RbacManager.defaultGerenteScopes)
    val gerenteTemplateScopes: StateFlow<Set<GerenteScope>> = _gerenteTemplateScopes.asStateFlow()

    private val _selectedLot = MutableStateFlow<Lot?>(null)
    val selectedLot: StateFlow<Lot?> = _selectedLot.asStateFlow()

    private val _calculatorPrice = MutableStateFlow(savedStateHandle.get<Double>(KEY_CALC_PRICE) ?: 0.0)
    val calculatorPrice: StateFlow<Double> = _calculatorPrice.asStateFlow()

    private val _calculatorDiscount = MutableStateFlow(savedStateHandle.get<Double>(KEY_CALC_DISCOUNT) ?: 0.0)
    val calculatorDiscount: StateFlow<Double> = _calculatorDiscount.asStateFlow()

    private val _calculatorPriorDeposits = MutableStateFlow(savedStateHandle.get<Double>(KEY_CALC_PRIOR_DEPOSITS) ?: 0.0)
    val calculatorPriorDeposits: StateFlow<Double> = _calculatorPriorDeposits.asStateFlow()

    private val _calculatorDownPaymentPct = MutableStateFlow(savedStateHandle.get<Double>(KEY_CALC_DOWN_PCT) ?: 10.0)
    val calculatorDownPaymentPct: StateFlow<Double> = _calculatorDownPaymentPct.asStateFlow()

    private val _calculatorTermMonths = MutableStateFlow(savedStateHandle.get<Int>(KEY_CALC_TERM_MONTHS) ?: 36)
    val calculatorTermMonths: StateFlow<Int> = _calculatorTermMonths.asStateFlow()

    private val _calculatorAnnualRate = MutableStateFlow(savedStateHandle.get<Double>(KEY_CALC_ANNUAL_RATE) ?: 6.0)
    val calculatorAnnualRate: StateFlow<Double> = _calculatorAnnualRate.asStateFlow()

    private val _calculatorFrequency = MutableStateFlow(
        savedStateHandle.get<String>(KEY_CALC_FREQUENCY)
            ?.let { name -> PaymentFrequency.entries.firstOrNull { it.name == name } }
            ?: PaymentFrequency.MENSUAL
    )
    val calculatorFrequency: StateFlow<PaymentFrequency> = _calculatorFrequency.asStateFlow()

    private val _financingResult = MutableStateFlow(
        FinancingEngine.calculatePlan(
            totalPrice = _calculatorPrice.value,
            downPaymentPercentage = _calculatorDownPaymentPct.value,
            termMonths = _calculatorTermMonths.value,
            annualInterestRate = _calculatorAnnualRate.value,
            discountAmount = _calculatorDiscount.value,
            priorDeposits = _calculatorPriorDeposits.value,
            frequency = _calculatorFrequency.value,
            canAuthorize = true
        )
    )
    val financingResult: StateFlow<FinancingPlanResult> = _financingResult.asStateFlow()

    // Permissions & Hardware state
    private val _permissionsWizardDone = MutableStateFlow(prefs.getBoolean(KEY_PERMS_DONE, false))
    val permissionsWizardDone: StateFlow<Boolean> = _permissionsWizardDone.asStateFlow()

    private val _permissionGrants = MutableStateFlow<Map<String, Boolean>>(emptyMap())
    val permissionGrants: StateFlow<Map<String, Boolean>> = _permissionGrants.asStateFlow()

    // Floating Menu & Ambient Watermark state
    private val _floatingMenuPos = MutableStateFlow(
        Pair(
            prefs.getFloat(KEY_FLOAT_X, -1f),
            prefs.getFloat(KEY_FLOAT_Y, -1f)
        )
    )
    val floatingMenuPos: StateFlow<Pair<Float, Float>> = _floatingMenuPos.asStateFlow()

    private val _floatingMenuOpacity = MutableStateFlow(prefs.getFloat(KEY_FLOAT_OPACITY, 0.90f))
    val floatingMenuOpacity: StateFlow<Float> = _floatingMenuOpacity.asStateFlow()

    private val _ambientWatermarkEnabled = MutableStateFlow(prefs.getBoolean(KEY_AMBIENT_ENABLED, true))
    val ambientWatermarkEnabled: StateFlow<Boolean> = _ambientWatermarkEnabled.asStateFlow()

    private val _ambientWatermarkOpacity = MutableStateFlow(prefs.getFloat(KEY_AMBIENT_OPACITY, 0.06f))
    val ambientWatermarkOpacity: StateFlow<Float> = _ambientWatermarkOpacity.asStateFlow()

    private val _ambientWatermarkUri = MutableStateFlow<String?>(prefs.getString(KEY_AMBIENT_URI, null))
    val ambientWatermarkUri: StateFlow<String?> = _ambientWatermarkUri.asStateFlow()

    // Company real config (sin nombres ficticios)
    private val _companyName = MutableStateFlow("AR CONTROL INTELIGENTE")
    val companyName: StateFlow<String> = _companyName.asStateFlow()

    private val _companyCity = MutableStateFlow("Monterrey, Nuevo León")
    val companyCity: StateFlow<String> = _companyCity.asStateFlow()

    private val _contractTemplatesByProject = MutableStateFlow<Map<Long, String>>(emptyMap())
    val contractTemplatesByProject: StateFlow<Map<Long, String>> = _contractTemplatesByProject.asStateFlow()

    private val _clientAttachments = MutableStateFlow<Map<Long, List<ClientAttachment>>>(emptyMap())
    val clientAttachments: StateFlow<Map<Long, List<ClientAttachment>>> = _clientAttachments.asStateFlow()

    private val _clientGpsCoords = MutableStateFlow<Map<Long, String>>(emptyMap())
    val clientGpsCoords: StateFlow<Map<Long, String>> = _clientGpsCoords.asStateFlow()

    private val _attachmentOpenFormat = MutableStateFlow(AttachmentOpenFormat.IN_APP)
    val attachmentOpenFormat: StateFlow<AttachmentOpenFormat> = _attachmentOpenFormat.asStateFlow()

    private val _manualReminders = MutableStateFlow<List<ManualPaymentReminder>>(emptyList())
    val manualReminders: StateFlow<List<ManualPaymentReminder>> = _manualReminders.asStateFlow()

    private val _aiConfig = MutableStateFlow(AiApiConfigState())
    val aiConfig: StateFlow<AiApiConfigState> = _aiConfig.asStateFlow()

    // Immutable Audit Log
    private val _auditLogs = MutableStateFlow<List<AuditLogEntry>>(emptyList())
    val auditLogs: StateFlow<List<AuditLogEntry>> = _auditLogs.asStateFlow()

    private val _isAiLoading = MutableStateFlow(false)
    val isAiLoading: StateFlow<Boolean> = _isAiLoading.asStateFlow()

    private val _aiMessages = MutableStateFlow(
        listOf(
            ArAiAssistant.AiMessage(
                isUser = false,
                text = "Asistente AR AI listo. Todas las respuestas se calculan en tiempo real sobre tus proyectos, lotes, clientes y cobros reales."
            )
        )
    )
    val aiMessages: StateFlow<List<ArAiAssistant.AiMessage>> = _aiMessages.asStateFlow()

    init {
        viewModelScope.launch {
            repository.seedInitialDataIfNeeded()
        }
        recordAudit(
            action = "INICIO_SESION",
            module = "SISTEMA",
            details = "Terminal iniciada en ${resolveDeviceName()}"
        )
        viewModelScope.launch {
            allLots.collectLatest { lotList ->
                val savedLotId = savedStateHandle.get<Long>(KEY_SELECTED_LOT_ID)
                if (savedLotId != null && lotList.isNotEmpty()) {
                    val found = lotList.firstOrNull { it.id == savedLotId }
                    if (found != null && _selectedLot.value != found) {
                        _selectedLot.value = found
                    }
                }
            }
        }
    }

    @SuppressLint("HardwareIds")
    fun resolveTerminalId(): String {
        val androidId = try {
            Settings.Secure.getString(getApplication<Application>().contentResolver, Settings.Secure.ANDROID_ID)
        } catch (_: Exception) {
            null
        }
        return if (!androidId.isNullOrBlank()) {
            "TERM-${androidId.take(8).uppercase(Locale.US)}"
        } else {
            "TERM-LOCAL"
        }
    }

    fun resolveDeviceName(): String {
        val mfg = Build.MANUFACTURER?.trim().orEmpty()
        val model = Build.MODEL?.trim().orEmpty()
        return listOf(mfg, model).filter { it.isNotBlank() }.joinToString(" ").ifBlank { "Dispositivo Android" }
    }

    fun recordAudit(
        action: String,
        module: String,
        details: String,
        beforeData: String = "",
        afterData: String = ""
    ) {
        val now = System.currentTimeMillis()
        val isoFmt = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault())
        val entry = AuditLogEntry(
            userName = _authenticatedUser.value.fullName,
            userRole = currentRole.value.code,
            action = action,
            module = module,
            details = details,
            deviceName = resolveDeviceName(),
            deviceIdOrMac = resolveTerminalId(),
            beforeData = beforeData,
            afterData = afterData,
            exactTimestampIso = isoFmt.format(Date(now)),
            timestampMillis = now
        )
        _auditLogs.value = listOf(entry) + _auditLogs.value
    }

    fun setTab(tab: MainTab) {
        _selectedTab.value = tab
        savedStateHandle[KEY_TAB] = tab.name
        recordAudit("NAVEGACION", tab.name, "Acceso a módulo ${tab.title}")
    }

    fun setActiveProject(projectId: Long) {
        _activeProjectId.value = projectId
        savedStateHandle[KEY_ACTIVE_PROJECT_ID] = projectId
        clearSelectedLot()
        recordAudit("SELECCION_PROYECTO", "PROYECTOS", "Filtro de proyecto ID=$projectId")
    }

    fun selectLot(lot: Lot) {
        if (_selectedLot.value?.id == lot.id) {
            clearSelectedLot()
        } else {
            _selectedLot.value = lot
            savedStateHandle[KEY_SELECTED_LOT_ID] = lot.id
            updateCalculatorParams(
                price = lot.listPrice,
                downPaymentPct = lot.minDownPaymentPercentage,
                termMonths = _calculatorTermMonths.value,
                annualRate = _calculatorAnnualRate.value
            )
        }
    }

    fun clearSelectedLot() {
        _selectedLot.value = null
        savedStateHandle.remove<Long>(KEY_SELECTED_LOT_ID)
    }

    fun triggerCloudSync() {
        viewModelScope.launch {
            val ok = repository.syncWithCloud()
            recordAudit("SINCRONIZACION", "NUBE", if (ok) "Sincronización exitosa" else "Modo caché local")
        }
    }

    fun toggleTheme() {
        val next = !_isDarkTheme.value
        _isDarkTheme.value = next
        savedStateHandle[KEY_DARK_THEME] = next
    }

    fun setAuthenticatedRole(role: ErpRole) {
        _authenticatedUser.value = _authenticatedUser.value.copy(role = role)
        _previewRole.value = null
        savedStateHandle[KEY_ROLE] = role.code
        savedStateHandle.remove<String>(KEY_PREVIEW_ROLE)
        recalculateFinancing()
        recordAudit("CAMBIO_SESION_ROL", "GOBERNANZA", "Sesión activa cambiada a ${role.code}")
    }

    fun setPreviewRole(role: ErpRole?) {
        if (!RbacManager.canPreviewRoles(_authenticatedUser.value.role)) return
        _previewRole.value = role
        if (role == null) {
            savedStateHandle.remove<String>(KEY_PREVIEW_ROLE)
        } else {
            savedStateHandle[KEY_PREVIEW_ROLE] = role.code
        }
        recalculateFinancing()
        recordAudit("VISTA_PREVIA_ROL", "GOBERNANZA", "Vista previa UI como ${role?.code ?: "ROL_REAL"}")
    }

    fun registerGovernanceUser(
        fullName: String,
        email: String,
        targetRole: ErpRole,
        assignedProjects: Set<Long> = emptySet(),
        gerenteScopes: Set<GerenteScope> = _gerenteTemplateScopes.value
    ): Result<ErpUserAccount> {
        val actor = _authenticatedUser.value
        if (!RbacManager.canRegisterRole(actor.role, targetRole)) {
            return Result.failure(
                SecurityException("Gobernanza estricta: ${actor.role.code} no puede registrar usuarios con rol ${targetRole.code}. Solo SUPERADMIN registra ADMINISTRADOR.")
            )
        }
        if (fullName.isBlank() || email.isBlank()) {
            return Result.failure(IllegalArgumentException("Nombre y correo son obligatorios."))
        }
        val newAccount = ErpUserAccount(
            id = "usr-${System.currentTimeMillis()}",
            fullName = fullName.trim(),
            email = email.trim(),
            role = targetRole,
            assignedProjectIds = assignedProjects,
            gerenteScopes = if (targetRole == ErpRole.GERENTE) gerenteScopes else emptySet(),
            registeredBy = actor.fullName
        )
        _registeredUsers.value = _registeredUsers.value + newAccount
        recordAudit(
            action = "ALTA_USUARIO_GOBERNANZA",
            module = "GOBERNANZA",
            details = "Registró ${newAccount.fullName} (${newAccount.role.code})",
            afterData = newAccount.email
        )
        return Result.success(newAccount)
    }

    fun toggleGerenteTemplateScope(scope: GerenteScope) {
        if (!RbacManager.canPreviewRoles(_authenticatedUser.value.role)) return
        val current = _gerenteTemplateScopes.value
        _gerenteTemplateScopes.value = if (current.contains(scope)) current - scope else current + scope
        recordAudit("CONFIG_ALCANCE_GERENTE", "GOBERNANZA", "Plantilla GERENTE actualizada: ${scope.key}")
    }

    fun toggleUserGerenteScope(userId: String, scope: GerenteScope) {
        if (!RbacManager.canPreviewRoles(_authenticatedUser.value.role)) return
        _registeredUsers.value = _registeredUsers.value.map { user ->
            if (user.id == userId && user.role == ErpRole.GERENTE) {
                val base = user.gerenteScopes.ifEmpty { _gerenteTemplateScopes.value }
                val next = if (base.contains(scope)) base - scope else base + scope
                user.copy(gerenteScopes = next)
            } else user
        }
        recordAudit("ALCANCE_GERENTE_USUARIO", "GOBERNANZA", "Usuario $userId alcance ${scope.key}")
    }

    fun canPerform(module: ErpModule, action: ErpAction): Boolean {
        return RbacManager.canPerformAction(currentRole.value, module, action)
    }

    fun hasGerenteScope(scope: GerenteScope): Boolean {
        val activeRole = currentRole.value
        val activeUserScopes = _authenticatedUser.value.gerenteScopes
        return RbacManager.hasGerenteScope(
            role = activeRole,
            scope = scope,
            userScopes = activeUserScopes,
            roleTemplateScopes = _gerenteTemplateScopes.value
        )
    }

    fun canEditInterestRate(): Boolean = RbacManager.canEditInterestRate(currentRole.value)

    fun canManageContractTemplates(): Boolean = RbacManager.canManageContractTemplates(currentRole.value)

    fun markPermissionsCompleted(grants: Map<String, Boolean>) {
        _permissionGrants.value = grants
        _permissionsWizardDone.value = true
        prefs.edit().putBoolean(KEY_PERMS_DONE, true).apply()
        recordAudit("PERMISOS_DISPOSITIVO", "HARDWARE", "Permisos actualizados: ${grants.entries.joinToString { "${it.key}=${it.value}" }}")
    }

    fun updateFloatingMenuPosition(x: Float, y: Float) {
        _floatingMenuPos.value = x to y
        prefs.edit().putFloat(KEY_FLOAT_X, x).putFloat(KEY_FLOAT_Y, y).apply()
    }

    fun updateFloatingMenuOpacity(opacity: Float) {
        val clamped = opacity.coerceIn(0.35f, 1.0f)
        _floatingMenuOpacity.value = clamped
        prefs.edit().putFloat(KEY_FLOAT_OPACITY, clamped).apply()
    }

    fun updateAmbientWatermark(enabled: Boolean = _ambientWatermarkEnabled.value, opacity: Float = _ambientWatermarkOpacity.value, uriString: String? = _ambientWatermarkUri.value) {
        val clamped = opacity.coerceIn(0.04f, 0.08f)
        _ambientWatermarkEnabled.value = enabled
        _ambientWatermarkOpacity.value = clamped
        _ambientWatermarkUri.value = uriString
        prefs.edit()
            .putBoolean(KEY_AMBIENT_ENABLED, enabled)
            .putFloat(KEY_AMBIENT_OPACITY, clamped)
            .putString(KEY_AMBIENT_URI, uriString)
            .apply()
        recordAudit("FONDO_AMBIENTAL", "CONFIGURACION", "Fondo ambiental enabled=$enabled opacidad=${(clamped * 100).toInt()}%")
    }

    fun updateCompanySettings(name: String, city: String) {
        _companyName.value = name.trim().ifBlank { "AR CONTROL INTELIGENTE" }
        _companyCity.value = city.trim().ifBlank { "Monterrey, Nuevo León" }
        recordAudit("CONFIG_EMPRESA", "CONFIGURACION", "Empresa=${_companyName.value}")
    }

    fun saveContractTemplateForProject(projectId: Long, templateText: String) {
        if (!canManageContractTemplates()) return
        _contractTemplatesByProject.value = _contractTemplatesByProject.value + (projectId to templateText)
        recordAudit("PLANTILLA_CONTRATO", "CONTRATOS", "Plantilla importada/guardada para proyecto $projectId")
    }

    fun addClientAttachment(clientId: Long, attachment: ClientAttachment) {
        val current = _clientAttachments.value[clientId].orEmpty()
        _clientAttachments.value = _clientAttachments.value + (clientId to (listOf(attachment) + current))
        recordAudit("EXPEDIENTE_ADJUNTO", "CRM", "Adjunto ${attachment.title} (${attachment.source}) para cliente #$clientId")
    }

    fun setClientGpsCoord(clientId: Long, coordText: String) {
        _clientGpsCoords.value = _clientGpsCoords.value + (clientId to coordText)
        recordAudit("GPS_CAPTURA", "CRM", "Ubicación GPS registrada para cliente #$clientId: $coordText")
    }

    fun setAttachmentOpenFormat(format: AttachmentOpenFormat) {
        _attachmentOpenFormat.value = format
    }

    fun addManualReminder(clientName: String, note: String, dueDateText: String, amount: Double) {
        if (clientName.isBlank()) return
        val reminder = ManualPaymentReminder(
            clientName = clientName.trim(),
            note = note.trim(),
            dueDateText = dueDateText.trim().ifBlank { "Hoy" },
            amount = amount.coerceAtLeast(0.0)
        )
        _manualReminders.value = listOf(reminder) + _manualReminders.value
        recordAudit("RECORDATORIO_COBRO", "RADAR", "Recordatorio creado para ${reminder.clientName} ($${reminder.amount})")
    }

    fun toggleReminderDone(id: String) {
        _manualReminders.value = _manualReminders.value.map {
            if (it.id == id) it.copy(isDone = !it.isDone) else it
        }
    }

    fun saveAiConfig(provider: String, modelName: String, endpointUrl: String, keyMasked: String) {
        _aiConfig.value = _aiConfig.value.copy(
            provider = provider.trim(),
            modelName = modelName.trim(),
            endpointUrl = endpointUrl.trim(),
            customKeyMasked = keyMasked.trim()
        )
        recordAudit("CONFIG_API_IA", "CONFIGURACION", "Configuración IA actualizada: $provider / $modelName")
    }

    fun testAiConnection() {
        val cfg = _aiConfig.value
        viewModelScope.launch {
            val resultText = withContext(Dispatchers.IO) {
                try {
                    val client = OkHttpClient.Builder()
                        .connectTimeout(6, TimeUnit.SECONDS)
                        .readTimeout(6, TimeUnit.SECONDS)
                        .build()
                    val url = cfg.endpointUrl.ifBlank { "https://sjjpdgdoexavpmugwhcb.supabase.co" }
                    val request = Request.Builder().url(url).get().build()
                    client.newCall(request).execute().use { resp ->
                        true to "Conexión verificada (HTTP ${resp.code}) en $url"
                    }
                } catch (e: Exception) {
                    false to "Sin respuesta de red: ${e.message ?: "Verifica conectividad"}"
                }
            }
            _aiConfig.value = _aiConfig.value.copy(
                lastTestOk = resultText.first,
                lastTestMessage = resultText.second
            )
            recordAudit("TEST_CONEXION_IA", "CONFIGURACION", resultText.second)
        }
    }

    fun createProjectAndOptionalLots(
        name: String,
        code: String,
        description: String,
        location: String,
        initialBlock: String = "MZA-A",
        lotCountToGenerate: Int = 0,
        defaultAreaM2: Double = 200.0,
        defaultPricePerM2: Double = 2500.0,
        onComplete: (Long) -> Unit = {}
    ) {
        if (!canPerform(ErpModule.SETTINGS, ErpAction.CREATE) && !canPerform(ErpModule.LOTS, ErpAction.CREATE)) return
        viewModelScope.launch {
            val (projectId, stageId) = repository.createProjectWithStage(name, code, description, location)
            if (lotCountToGenerate > 0) {
                val safeCount = lotCountToGenerate.coerceIn(1, 200)
                val lotsList = (1..safeCount).map { idx ->
                    val listPrice = FinancingEngine.calculateListPrice(defaultAreaM2, defaultPricePerM2)
                    val cashPrice = FinancingEngine.roundToTwoDecimals(listPrice * 0.90)
                    val col = (idx - 1) % 6
                    val row = (idx - 1) / 6
                    Lot(
                        projectId = projectId,
                        stageId = stageId,
                        blockNumber = initialBlock.trim().ifBlank { "MZA-A" },
                        lotNumber = String.format(Locale.US, "L-%02d", idx),
                        areaM2 = defaultAreaM2,
                        pricePerM2 = defaultPricePerM2,
                        listPrice = listPrice,
                        cashPrice = cashPrice,
                        canvasX = 60f + (col * 114f),
                        canvasY = 70f + (row * 165f),
                        canvasWidth = 104f,
                        canvasHeight = 132f
                    )
                }
                repository.bulkImportLots(projectId, lotsList)
            }
            setActiveProject(projectId)
            recordAudit("CREAR_PROYECTO", "PROYECTOS", "Proyecto '$name' ($code) creado con $lotCountToGenerate lotes")
            onComplete(projectId)
        }
    }

    fun importLotsFromCsvText(projectId: Long, csvText: String, onComplete: (Int) -> Unit) {
        viewModelScope.launch {
            val lines = csvText.lines().map { it.trim() }.filter { it.isNotBlank() }
            if (lines.isEmpty()) {
                onComplete(0)
                return@launch
            }
            val parsed = mutableListOf<Lot>()
            val existingProjId = if (projectId > 0L) projectId else projects.value.firstOrNull()?.id ?: 0L
            if (existingProjId <= 0L) {
                onComplete(0)
                return@launch
            }
            val stagePair = database.stageDao().insertStage(
                com.example.data.model.Stage(projectId = existingProjId, stageNumber = 1, name = "Importación")
            )
            lines.forEachIndexed { idx, line ->
                if (idx == 0 && (line.lowercase().contains("manzana") || line.lowercase().contains("lote"))) {
                    return@forEachIndexed
                }
                val parts = line.split(',', ';', '\t').map { it.trim() }
                if (parts.size >= 4) {
                    val block = parts[0].ifBlank { "MZA-A" }
                    val num = parts[1].ifBlank { "L-${idx + 1}" }
                    val area = parts[2].toDoubleOrNull() ?: 200.0
                    val priceM2 = parts[3].toDoubleOrNull() ?: 2500.0
                    val listPrice = FinancingEngine.calculateListPrice(area, priceM2)
                    val col = parsed.size % 6
                    val row = parsed.size / 6
                    parsed.add(
                        Lot(
                            projectId = existingProjId,
                            stageId = stagePair,
                            blockNumber = block,
                            lotNumber = num,
                            areaM2 = area,
                            pricePerM2 = priceM2,
                            listPrice = listPrice,
                            cashPrice = FinancingEngine.roundToTwoDecimals(listPrice * 0.90),
                            canvasX = 60f + (col * 114f),
                            canvasY = 70f + (row * 165f),
                            canvasWidth = 104f,
                            canvasHeight = 132f
                        )
                    )
                }
            }
            val inserted = repository.bulkImportLots(existingProjId, parsed)
            recordAudit("IMPORTAR_LOTES_CSV", "LOTES", "Importados $inserted lotes al proyecto #$existingProjId")
            onComplete(inserted)
        }
    }

    fun updateCalculatorParams(
        price: Double = _calculatorPrice.value,
        downPaymentPct: Double = _calculatorDownPaymentPct.value,
        termMonths: Int = _calculatorTermMonths.value,
        annualRate: Double = _calculatorAnnualRate.value,
        discountAmount: Double = _calculatorDiscount.value,
        priorDeposits: Double = _calculatorPriorDeposits.value,
        frequency: PaymentFrequency = _calculatorFrequency.value
    ) {
        val effectiveRate = if (canEditInterestRate()) annualRate else _calculatorAnnualRate.value
        _calculatorPrice.value = price
        _calculatorDownPaymentPct.value = downPaymentPct
        _calculatorTermMonths.value = termMonths
        _calculatorAnnualRate.value = effectiveRate
        _calculatorDiscount.value = discountAmount
        _calculatorPriorDeposits.value = priorDeposits
        _calculatorFrequency.value = frequency

        savedStateHandle[KEY_CALC_PRICE] = price
        savedStateHandle[KEY_CALC_DOWN_PCT] = downPaymentPct
        savedStateHandle[KEY_CALC_TERM_MONTHS] = termMonths
        savedStateHandle[KEY_CALC_ANNUAL_RATE] = effectiveRate
        savedStateHandle[KEY_CALC_DISCOUNT] = discountAmount
        savedStateHandle[KEY_CALC_PRIOR_DEPOSITS] = priorDeposits
        savedStateHandle[KEY_CALC_FREQUENCY] = frequency.name

        recalculateFinancing()
    }

    private fun recalculateFinancing() {
        val canApproveDiscounts = canPerform(ErpModule.SALES, ErpAction.AUTHORIZE) ||
            hasGerenteScope(GerenteScope.APPROVE_SPECIAL_DISCOUNTS)
        _financingResult.value = FinancingEngine.calculatePlan(
            totalPrice = _calculatorPrice.value,
            downPaymentPercentage = _calculatorDownPaymentPct.value,
            termMonths = _calculatorTermMonths.value,
            annualInterestRate = _calculatorAnnualRate.value,
            discountAmount = _calculatorDiscount.value,
            priorDeposits = _calculatorPriorDeposits.value,
            frequency = _calculatorFrequency.value,
            canAuthorize = canApproveDiscounts
        )
    }

    fun updateLotStatus(lotId: Long, newStatus: LotStatus) {
        if (!canPerform(ErpModule.LOTS, ErpAction.EDIT)) return
        val prev = allLots.value.firstOrNull { it.id == lotId }?.status?.name ?: ""
        viewModelScope.launch {
            repository.updateLotStatus(lotId, newStatus)
            if (_selectedLot.value?.id == lotId) {
                _selectedLot.value = _selectedLot.value?.copy(status = newStatus)
            }
            recordAudit(
                action = "CAMBIO_ESTATUS_LOTE",
                module = "LOTES",
                details = "Lote #$lotId actualizado",
                beforeData = prev,
                afterData = newStatus.name
            )
        }
    }

    fun createReservation(
        lotId: Long,
        clientId: Long,
        depositAmount: Double,
        advisorName: String = _authenticatedUser.value.fullName,
        paymentMethod: String = "TRANSFERENCIA",
        reference: String = "",
        notes: String = "",
        onComplete: (Result<Reservation>) -> Unit
    ) {
        viewModelScope.launch {
            val result = repository.createReservation(
                lotId = lotId,
                clientId = clientId,
                depositAmount = depositAmount,
                advisorName = advisorName,
                paymentMethod = paymentMethod,
                reference = reference,
                notes = notes,
                hasCreatePermission = canPerform(ErpModule.RESERVATIONS, ErpAction.CREATE)
            )
            if (result.isSuccess) {
                val created = result.getOrThrow()
                if (_selectedLot.value?.id == lotId) {
                    _selectedLot.value = _selectedLot.value?.copy(status = LotStatus.RESERVED)
                }
                recordAudit(
                    action = "CREAR_APARTADO",
                    module = "APARTADOS",
                    details = "Apartado ${created.reservationFolio} por $${created.depositAmount}",
                    afterData = created.lotDescription
                )
            }
            onComplete(result)
        }
    }

    fun cancelReservationWithReason(
        lotId: Long,
        reservationId: Long? = null,
        reason: String,
        onComplete: (Result<Reservation>) -> Unit
    ) {
        val allowed = canPerform(ErpModule.RESERVATIONS, ErpAction.CANCEL) ||
            hasGerenteScope(GerenteScope.APPROVE_CANCELLATIONS)
        viewModelScope.launch {
            val result = repository.cancelReservationWithReason(
                lotId = lotId,
                reservationId = reservationId,
                reason = reason,
                hasCancelPermission = allowed
            )
            if (result.isSuccess) {
                if (_selectedLot.value?.id == lotId) {
                    _selectedLot.value = _selectedLot.value?.copy(status = LotStatus.AVAILABLE)
                }
                recordAudit(
                    action = "CANCELAR_APARTADO",
                    module = "APARTADOS",
                    details = "Liberación lote #$lotId",
                    beforeData = "ACTIVA",
                    afterData = "CANCELADA: $reason"
                )
            }
            onComplete(result)
        }
    }

    fun convertLotToSale(
        lotId: Long,
        clientId: Long,
        discountAmount: Double = _calculatorDiscount.value,
        downPaymentPct: Double = _calculatorDownPaymentPct.value,
        termCount: Int = _calculatorTermMonths.value,
        annualRate: Double = _calculatorAnnualRate.value,
        frequency: PaymentFrequency = _calculatorFrequency.value,
        advisorName: String = _authenticatedUser.value.fullName,
        onComplete: (Result<FinancingPlanResult>) -> Unit
    ) {
        val canAuth = canPerform(ErpModule.SALES, ErpAction.AUTHORIZE) ||
            hasGerenteScope(GerenteScope.APPROVE_SPECIAL_DISCOUNTS)
        val safeRate = if (canEditInterestRate()) annualRate else _calculatorAnnualRate.value
        viewModelScope.launch {
            val result = repository.createSaleFromLot(
                lotId = lotId,
                clientId = clientId,
                discountAmount = discountAmount,
                downPaymentPercentage = downPaymentPct,
                termCount = termCount,
                annualInterestRate = safeRate,
                frequency = frequency,
                advisorName = advisorName,
                hasCreatePermission = canPerform(ErpModule.SALES, ErpAction.CREATE),
                hasAuthorizePermission = canAuth
            )
            if (result.isSuccess) {
                if (_selectedLot.value?.id == lotId) {
                    _selectedLot.value = _selectedLot.value?.copy(status = LotStatus.SOLD)
                }
                recordAudit(
                    action = "FORMALIZAR_VENTA",
                    module = "VENTAS",
                    details = "Lote #$lotId vendido a cliente #$clientId",
                    afterData = "Saldo=${result.getOrThrow().financedBalance}"
                )
            }
            onComplete(result)
        }
    }

    fun registerPayment(
        lotId: Long,
        clientId: Long,
        amount: Double,
        concept: String = "MENSUALIDAD",
        paymentMethod: String = "TRANSFERENCIA",
        reference: String = "",
        advisorName: String = _authenticatedUser.value.fullName,
        notes: String = "",
        onComplete: (Result<Payment>) -> Unit
    ) {
        viewModelScope.launch {
            val result = repository.registerPaymentRecord(
                lotId = lotId,
                clientId = clientId,
                amount = amount,
                concept = concept,
                paymentMethod = paymentMethod,
                reference = reference,
                advisorName = advisorName,
                notes = notes,
                hasCreatePermission = canPerform(ErpModule.CASH, ErpAction.CREATE)
            )
            if (result.isSuccess) {
                val p = result.getOrThrow()
                recordAudit(
                    action = "REGISTRAR_PAGO",
                    module = "CAJA",
                    details = "Recibo ${p.receiptFolio} por $${p.amountPaid} (${p.paymentConcept})",
                    afterData = p.transactionReference
                )
            }
            onComplete(result)
        }
    }

    fun liquidateCommission(commissionId: Long) {
        viewModelScope.launch {
            repository.liquidateCommission(commissionId)
            recordAudit("LIQUIDAR_COMISION", "COMISIONES", "Comisión #$commissionId marcada como LIQUIDADA")
        }
    }

    fun createClient(
        fullName: String,
        phone: String,
        email: String,
        rfc: String,
        address: String,
        notes: String,
        advisorName: String = _authenticatedUser.value.fullName
    ) {
        viewModelScope.launch {
            val id = repository.insertClient(
                Client(
                    fullName = fullName,
                    phone = phone,
                    email = email,
                    identificationNumber = rfc,
                    address = address,
                    notes = notes,
                    status = "PROSPECTO",
                    assignedAdvisor = advisorName.ifBlank { _authenticatedUser.value.fullName }
                )
            )
            recordAudit("CREAR_CLIENTE", "CRM", "Expediente #$id creado: $fullName")
        }
    }

    fun reassignClientAdvisor(clientId: Long, newAdvisor: String) {
        val allowed = canPerform(ErpModule.CRM, ErpAction.EDIT) &&
            (currentRole.value != ErpRole.GERENTE || hasGerenteScope(GerenteScope.REASSIGN_CLIENTS))
        if (!allowed || newAdvisor.isBlank()) return
        viewModelScope.launch {
            if (repository.reassignClientAdvisor(clientId, newAdvisor)) {
                recordAudit("REASIGNAR_ASESOR", "CRM", "Cliente #$clientId reasignado a $newAdvisor")
            }
        }
    }

    fun generateAndSaveQuote(clientName: String, clientPhone: String) {
        val currentLot = _selectedLot.value
        val result = _financingResult.value
        val folio = "COT-${System.currentTimeMillis().toString().takeLast(6)}"

        viewModelScope.launch {
            val newQuote = Quote(
                quoteFolio = folio,
                lotId = currentLot?.id,
                lotDescription = if (currentLot != null) "${currentLot.blockNumber} ${currentLot.lotNumber} (${currentLot.areaM2} m²)" else "Cotización Personalizada",
                clientId = null,
                clientName = clientName.ifBlank { "Cliente Prospecto" },
                clientPhone = clientPhone,
                areaM2 = currentLot?.areaM2 ?: 0.0,
                pricePerM2 = currentLot?.pricePerM2 ?: 0.0,
                totalPrice = result.totalPrice,
                downPaymentPercentage = result.downPaymentPercentage,
                downPaymentAmount = result.downPaymentAmount,
                balanceToFinance = result.financedBalance,
                termMonths = result.termMonths,
                annualInterestRate = result.annualInterestRate,
                monthlyPayment = result.fixedMonthlyPayment,
                totalFinancedWithInterest = result.totalAmountPaid,
                totalInterestAmount = result.totalInterest,
                status = "VIGENTE"
            )
            repository.insertQuote(newQuote)
            recordAudit("CREAR_COTIZACION", "COTIZADOR", "Cotización $folio para ${newQuote.clientName}")
        }
    }

    fun sendAiPrompt(userQuestion: String, humanConfirmed: Boolean = false) {
        if (userQuestion.isBlank() || _isAiLoading.value) return

        val userMsg = ArAiAssistant.AiMessage(isUser = true, text = userQuestion)
        _aiMessages.value = _aiMessages.value + userMsg
        _isAiLoading.value = true

        viewModelScope.launch {
            try {
                val needsConfirmation = ArAiAssistant.isMutationPrompt(userQuestion) && !humanConfirmed
                val answer = ArAiAssistant.answerQuery(
                    prompt = userQuestion,
                    lots = lots.value,
                    clients = clients.value,
                    quotes = quotes.value,
                    payments = payments.value,
                    reservations = reservations.value,
                    commissions = commissions.value,
                    roleCode = currentRole.value.code,
                    humanConfirmed = humanConfirmed
                )
                val aiMsg = ArAiAssistant.AiMessage(
                    isUser = false,
                    text = answer,
                    requiresConfirmation = needsConfirmation
                )
                _aiMessages.value = _aiMessages.value + aiMsg
                recordAudit("CONSULTA_AR_AI", "IA", "Consulta IA procesada")
            } finally {
                _isAiLoading.value = false
            }
        }
    }

    fun exportBackup(context: Context) {
        viewModelScope.launch {
            val json = BackupManager.exportDatabaseToJson(database)
            BackupManager.shareBackupJson(context, json)
            recordAudit("EXPORTAR_RESPALDO", "SISTEMA", "Respaldo JSON generado y compartido")
        }
    }

    fun exportUsageAnalyticsCsv(): String {
        val header = "timestamp,usuario,rol,modulo,accion,dispositivo,id_terminal,detalle"
        val rows = _auditLogs.value.map { e ->
            listOf(
                e.exactTimestampIso,
                e.userName.replace(",", " "),
                e.userRole,
                e.module,
                e.action,
                e.deviceName.replace(",", " "),
                e.deviceIdOrMac,
                e.details.replace(",", " ")
            ).joinToString(",")
        }
        return (listOf(header) + rows).joinToString("\n")
    }
}
