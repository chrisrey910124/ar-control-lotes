package com.example

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Autorenew
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.DebtRestructuringMode
import com.example.data.model.DebtRestructuringResult
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Payment
import com.example.data.model.PaymentFrequency
import com.example.data.model.Project
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.data.repository.CloudSyncState
import com.example.data.repository.CollectionSweepSummary
import com.example.data.repository.SyncConflictRecord
import com.example.domain.ai.ArAiAssistant
import com.example.domain.calculator.FinancingEngine
import com.example.domain.docs.DocumentGenerator
import com.example.domain.notifications.AppAlertNotification
import com.example.domain.security.ErpAction
import com.example.domain.security.ErpModule
import com.example.domain.security.ErpRole
import com.example.domain.security.ErpUserAccount
import com.example.domain.security.GerenteScope
import com.example.domain.security.PaymentRadarSummary
import com.example.domain.security.RbacManager
import com.example.ui.components.AmbientLogoWatermark
import com.example.ui.components.ArActionButton
import com.example.ui.components.ArOutlinedActionButton
import com.example.ui.components.ArPillFooter
import com.example.ui.components.FloatingDraggableMenu
import com.example.ui.components.VoiceMicIconButton
import com.example.ui.map.InteractiveLotMap
import com.example.ui.screens.ClientHardwareActionsBar
import com.example.ui.screens.CreateProjectModal
import com.example.ui.screens.DeveloperReportDialog
import com.example.ui.screens.GovernanceAndSettingsDialog
import com.example.ui.screens.ImmutableAuditLogDialog
import com.example.ui.screens.LoginScreen
import com.example.ui.screens.PaymentAndProspectRadarCard
import com.example.ui.screens.PermissionsOnboardingDialog
import com.example.ui.screens.PostLoginSetupDialog
import com.example.ui.screens.ProfileAndSignatureDialog
import com.example.ui.screens.ReceiptPreValidationPreviewDialog
import com.example.ui.screens.UsageAnalyticsDialog
import com.example.ui.screens.UserAvatarThumbnail
import com.example.ui.theme.ARControlLotesTheme
import com.example.ui.theme.ArAccentGold
import com.example.ui.theme.ArNavyDark
import com.example.ui.theme.ArPrimaryBlue
import com.example.ui.theme.LotAvailable
import com.example.ui.theme.LotBlocked
import com.example.ui.theme.LotInProcess
import com.example.ui.theme.LotPreReserved
import com.example.ui.theme.LotReserved
import com.example.ui.theme.LotSold
import com.example.ui.viewmodel.AttachmentOpenFormat
import com.example.ui.viewmodel.ClientAttachment
import com.example.ui.viewmodel.MainTab
import com.example.ui.viewmodel.MainViewModel
import com.example.ui.viewmodel.ManualPaymentReminder
import java.text.NumberFormat
import java.util.Locale

data class ReceiptPreviewPayload(
  val title: String,
  val folio: String,
  val recipientName: String,
  val amount: Double,
  val concept: String,
  val paymentMethod: String,
  val bodyText: String,
  val isContractDocument: Boolean = false
)

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    setContent {
      val viewModel: MainViewModel = viewModel()
      val isDarkTheme by viewModel.isDarkTheme.collectAsStateWithLifecycle()
      val isAuthenticated by viewModel.isAuthenticated.collectAsStateWithLifecycle()
      val currentRole by viewModel.currentRole.collectAsStateWithLifecycle()
      val authenticatedUser by viewModel.authenticatedUser.collectAsStateWithLifecycle()
      val previewRole by viewModel.previewRole.collectAsStateWithLifecycle()

      ARControlLotesTheme(darkTheme = isDarkTheme) {
        val context = LocalContext.current
        val currentTab by viewModel.selectedTab.collectAsStateWithLifecycle()
        val projects by viewModel.projects.collectAsStateWithLifecycle()
        val activeProjectId by viewModel.activeProjectId.collectAsStateWithLifecycle()
        val lots by viewModel.lots.collectAsStateWithLifecycle()
        val clients by viewModel.clients.collectAsStateWithLifecycle()
        val quotes by viewModel.quotes.collectAsStateWithLifecycle()
        val payments by viewModel.payments.collectAsStateWithLifecycle()
        val reservations by viewModel.reservations.collectAsStateWithLifecycle()
        val commissions by viewModel.commissions.collectAsStateWithLifecycle()
        val selectedLot by viewModel.selectedLot.collectAsStateWithLifecycle()
        val syncState by viewModel.syncState.collectAsStateWithLifecycle()
        val aiMessages by viewModel.aiMessages.collectAsStateWithLifecycle()
        val isAiLoading by viewModel.isAiLoading.collectAsStateWithLifecycle()
        val paymentRadar by viewModel.paymentRadar.collectAsStateWithLifecycle()
        val manualReminders by viewModel.manualReminders.collectAsStateWithLifecycle()
        val registeredUsers by viewModel.registeredUsers.collectAsStateWithLifecycle()
        val passwordResetRequests by viewModel.passwordResetRequests.collectAsStateWithLifecycle()
        val gerenteTemplateScopes by viewModel.gerenteTemplateScopes.collectAsStateWithLifecycle()
        val permissionsDone by viewModel.permissionsWizardDone.collectAsStateWithLifecycle()
        val floatingPos by viewModel.floatingMenuPos.collectAsStateWithLifecycle()
        val floatingOpacity by viewModel.floatingMenuOpacity.collectAsStateWithLifecycle()
        val ambientEnabled by viewModel.ambientWatermarkEnabled.collectAsStateWithLifecycle()
        val ambientOpacity by viewModel.ambientWatermarkOpacity.collectAsStateWithLifecycle()
        val ambientUri by viewModel.ambientWatermarkUri.collectAsStateWithLifecycle()
        val contractTemplates by viewModel.contractTemplatesByProject.collectAsStateWithLifecycle()
        val clientAttachments by viewModel.clientAttachments.collectAsStateWithLifecycle()
        val clientGpsCoords by viewModel.clientGpsCoords.collectAsStateWithLifecycle()
        val openFormat by viewModel.attachmentOpenFormat.collectAsStateWithLifecycle()
        val aiConfig by viewModel.aiConfig.collectAsStateWithLifecycle()
        val auditLogs by viewModel.auditLogs.collectAsStateWithLifecycle()
        val companyProfile by viewModel.companyProfile.collectAsStateWithLifecycle()
        val syncConflicts by viewModel.syncConflicts.collectAsStateWithLifecycle()
        val advisorMode by viewModel.advisorMode.collectAsStateWithLifecycle()
        val geoMapLayer by viewModel.geoMapLayer.collectAsStateWithLifecycle()
        val notificationsInbox by viewModel.notificationsInbox.collectAsStateWithLifecycle()
        val collectionAlertLotIds by viewModel.collectionAlertLotIds.collectAsStateWithLifecycle()
        val recentlySoldLotIds by viewModel.recentlySoldLotIds.collectAsStateWithLifecycle()
        val lastSweepSummary by viewModel.lastSweepSummary.collectAsStateWithLifecycle()
        val requiresPostLoginSetup by viewModel.requiresPostLoginSetup.collectAsStateWithLifecycle()
        val isInitialSetupPending by viewModel.isInitialSetupPending.collectAsStateWithLifecycle()
        val lockedContracts by viewModel.lockedContracts.collectAsStateWithLifecycle()
        val companyName = companyProfile.name
        val companyCity = companyProfile.city

        var isFullscreen by rememberSaveable { mutableStateOf(false) }
        androidx.compose.runtime.LaunchedEffect(isFullscreen) {
          val controller = WindowCompat.getInsetsController(window, window.decorView)
          controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
          if (isFullscreen) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
          } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
          }
        }

        var lotToChangeStatusId by rememberSaveable { mutableStateOf<Long?>(null) }
        var lotToReserveId by rememberSaveable { mutableStateOf<Long?>(null) }
        var lotToSellId by rememberSaveable { mutableStateOf<Long?>(null) }
        var lotToCancelReservationId by rememberSaveable { mutableStateOf<Long?>(null) }
        var confirmedReservationFolio by rememberSaveable { mutableStateOf<String?>(null) }
        var saleSuccessNotice by rememberSaveable { mutableStateOf<String?>(null) }
        var reservationErrorMessage by rememberSaveable { mutableStateOf<String?>(null) }
        var showNewPaymentDialog by rememberSaveable { mutableStateOf(false) }
        var showNewClientDialog by rememberSaveable { mutableStateOf(false) }
        var showAiAssistantDialog by rememberSaveable { mutableStateOf(false) }
        var showRoleSelectorDialog by rememberSaveable { mutableStateOf(false) }
        var showGovernanceDialog by rememberSaveable { mutableStateOf(false) }
        var showProfileSignatureDialog by rememberSaveable { mutableStateOf(false) }
        var showAnalyticsDialog by rememberSaveable { mutableStateOf(false) }
        var showAuditDialog by rememberSaveable { mutableStateOf(false) }
        var showDeveloperReportDialog by rememberSaveable { mutableStateOf(false) }
        var showCreateProjectDialog by rememberSaveable { mutableStateOf(false) }
        var showPermissionsWizardManual by rememberSaveable { mutableStateOf(false) }
        var showNotificationsDialog by rememberSaveable { mutableStateOf(false) }
        var showConflictsDialog by rememberSaveable { mutableStateOf(false) }
        var showRestructuringDialog by rememberSaveable { mutableStateOf(false) }
        var receiptPreview by mutableStateOf<ReceiptPreviewPayload?>(null)

        val notificationsPermLauncher = rememberLauncherForActivityResult(
          contract = ActivityResultContracts.RequestPermission()
        ) { _ -> }

        val lotToChangeStatus = lots.firstOrNull { it.id == lotToChangeStatusId }
        val lotToReserve = lots.firstOrNull { it.id == lotToReserveId }
        val lotToSell = lots.firstOrNull { it.id == lotToSellId }
        val lotToCancelReservation = lots.firstOrNull { it.id == lotToCancelReservationId }
        val reservationConfirmationNotice = reservations.firstOrNull { it.reservationFolio == confirmedReservationFolio }
        val activeProject = projects.firstOrNull { it.id == activeProjectId } ?: projects.firstOrNull()

        if (!isAuthenticated) {
          LoginScreen(
            companyProfile = companyProfile,
            ambientLogoUri = ambientUri,
            syncState = syncState,
            currentRole = currentRole,
            isInitialSetupPending = isInitialSetupPending,
            isFullscreen = isFullscreen,
            onToggleFullscreen = { isFullscreen = !isFullscreen },
            onLogin = { loginEmail, loginPass, onResult ->
              viewModel.loginWithCredentials(loginEmail, loginPass, onResult)
            },
            onRequestPasswordReset = { reqEmail, reqName, reqNotes ->
              viewModel.requestPasswordReset(reqEmail, reqName, reqNotes)
            },
            onSyncClick = { viewModel.triggerCloudSync() },
            onReportClick = { showDeveloperReportDialog = true }
          )
        } else {
        BackHandler(enabled = currentTab != MainTab.DASHBOARD) {
          viewModel.setTab(MainTab.DASHBOARD)
        }

        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
          val isExpandedLandscape = maxWidth >= 600.dp && maxWidth > maxHeight

          Box(modifier = Modifier.fillMaxSize()) {
            // Fondo ambiental sutil (4%-8%) compatible con modo claro y oscuro
            AmbientLogoWatermark(
              logoUriString = ambientUri,
              enabled = ambientEnabled,
              opacity = ambientOpacity
            )

            Row(modifier = Modifier.fillMaxSize()) {
              if (isExpandedLandscape) {
                AppNavRail(
                  selectedTab = currentTab,
                  onTabSelected = { viewModel.setTab(it) }
                )
              }

              Scaffold(
                containerColor = Color.Transparent,
                modifier = Modifier.weight(1f).fillMaxHeight().testTag("main_scaffold"),
                topBar = {
                  val canSeeConflicts = currentRole == ErpRole.SUPERADMIN || currentRole == ErpRole.ADMINISTRADOR
                  AppHeader(
                    title = currentTab.title,
                    subtitle = if (advisorMode) "MODO PRESENTACIÓN ASESOR" else if (previewRole != null) "VISTA PREVIA: ${currentRole.code}" else "$companyName • ${currentRole.code}",
                    syncState = syncState,
                    isDarkTheme = isDarkTheme,
                    isFullscreen = isFullscreen,
                    advisorMode = advisorMode,
                    authenticatedUser = authenticatedUser,
                    unreadAlertsCount = notificationsInbox.count { !it.isRead },
                    conflictsCount = if (canSeeConflicts) syncConflicts.size else 0,
                    onToggleTheme = { viewModel.toggleTheme() },
                    onToggleFullscreen = { isFullscreen = !isFullscreen },
                    onToggleAdvisorMode = { viewModel.toggleAdvisorMode() },
                    onProfileClick = { showProfileSignatureDialog = true },
                    onNotificationsClick = {
                      if (Build.VERSION.SDK_INT >= 33 &&
                        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                      ) {
                        notificationsPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                      }
                      showNotificationsDialog = true
                    },
                    onConflictsClick = { showConflictsDialog = true },
                    onRoleClick = {
                      if (!advisorMode && RbacManager.canPreviewRoles(authenticatedUser.role)) {
                        showRoleSelectorDialog = true
                      } else if (!advisorMode) {
                        reservationErrorMessage = "Solo SUPERADMIN o ADMINISTRADOR puede previsualizar otros roles."
                      }
                    },
                    onGovernanceClick = { showGovernanceDialog = true },
                    onSyncClick = { viewModel.triggerCloudSync() },
                    onAiClick = { showAiAssistantDialog = true },
                    onBackupClick = { viewModel.exportBackup(context) },
                    onLogoutClick = { viewModel.logout() }
                  )
                },
                bottomBar = {
                  // Pill Footer siempre visible en TODAS las vistas y orientaciones sin encimarse con forms ni nav bar
                  Column(
                    modifier = Modifier
                      .fillMaxWidth()
                      .let { if (isExpandedLandscape) it.navigationBarsPadding() else it }
                  ) {
                    ArPillFooter(
                      syncState = syncState,
                      currentRole = currentRole,
                      userName = authenticatedUser.fullName,
                      companyName = companyName,
                      onReportClick = { showDeveloperReportDialog = true }
                    )
                    if (!isExpandedLandscape) {
                      AppBottomNav(
                        selectedTab = currentTab,
                        onTabSelected = { viewModel.setTab(it) }
                      )
                    }
                  }
                }
              ) { innerPadding ->
                Column(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                  if (advisorMode) {
                    Surface(
                      color = ArPrimaryBlue.copy(alpha = 0.16f),
                      border = BorderStroke(1.dp, ArPrimaryBlue.copy(alpha = 0.45f)),
                      modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
                      shape = RoundedCornerShape(10.dp)
                    ) {
                      Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                      ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                          Icon(Icons.Default.Visibility, contentDescription = null, tint = ArPrimaryBlue, modifier = Modifier.size(16.dp))
                          Text("MODO ASESOR ACTIVO: Precios internos, comisiones y administración ocultos", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        }
                        TextButton(onClick = { viewModel.toggleAdvisorMode() }, modifier = Modifier.minimumInteractiveComponentSize()) {
                          Text("Salir", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                      }
                    }
                  }
                  Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                  AnimatedContent(
                    targetState = currentTab,
                    transitionSpec = {
                      (fadeIn(tween(190)) + slideInVertically(tween(210)) { it / 28 })
                        .togetherWith(fadeOut(tween(130)))
                    },
                    label = "main_tab_transition"
                  ) { activeTab ->
                    when (activeTab) {
                      MainTab.DASHBOARD -> DashboardContent(
                      projects = projects,
                      activeProjectId = activeProjectId,
                      lots = lots,
                      clients = clients,
                      payments = payments,
                      paymentRadar = paymentRadar,
                      manualReminders = manualReminders,
                      currentRole = currentRole,
                      advisorMode = advisorMode,
                      onSelectProject = { viewModel.setActiveProject(it) },
                      onCreateProject = { showCreateProjectDialog = true },
                      onOpenGovernance = { showGovernanceDialog = true },
                      onAddReminder = { name, note, due, amt -> viewModel.addManualReminder(name, note, due, amt) },
                      onToggleReminder = { viewModel.toggleReminderDone(it) },
                      onNavigateToMap = { viewModel.setTab(MainTab.PLANO) },
                      onNavigateToLots = { viewModel.setTab(MainTab.LOTES) },
                      onNavigateToCalculator = { viewModel.setTab(MainTab.COTIZADOR) },
                      onOpenAi = { showAiAssistantDialog = true },
                      onExportBackup = { viewModel.exportBackup(context) }
                    )
                    MainTab.PLANO -> InteractiveLotMap(
                      lots = lots,
                      selectedLot = selectedLot,
                      projectName = activeProject?.name.orEmpty(),
                      activeProject = activeProject,
                      geoMapLayer = geoMapLayer,
                      collectionAlertLotIds = collectionAlertLotIds,
                      recentlySoldLotIds = recentlySoldLotIds,
                      advisorMode = advisorMode,
                      onLotSelected = { lot -> viewModel.selectLot(lot) },
                      onQuoteRequested = { lot ->
                        viewModel.selectLot(lot)
                        viewModel.setTab(MainTab.COTIZADOR)
                      },
                      onChangeStatusRequested = { lot ->
                        if (advisorMode) {
                          reservationErrorMessage = "Desactiva el Modo Asesor para modificar estatus de inventario."
                        } else if (viewModel.canPerform(ErpModule.LOTS, ErpAction.EDIT)) {
                          lotToChangeStatusId = lot.id
                        } else {
                          reservationErrorMessage = "Tu rol (${currentRole.displayName}) no tiene permiso para cambiar estatus de lotes."
                        }
                      },
                      onReserveRequested = { lot -> lotToReserveId = lot.id },
                      onSellRequested = { lot -> lotToSellId = lot.id },
                      onCancelReservationRequested = { lot -> lotToCancelReservationId = lot.id },
                      onUpdateLotGps = { lot, lat, lng ->
                        viewModel.updateLotGps(lot.id, lat, lng) { ok ->
                          if (ok) {
                            saleSuccessNotice = "Coordenadas GPS de ${lot.blockNumber} ${lot.lotNumber} guardadas."
                          } else {
                            reservationErrorMessage = "No fue posible guardar las coordenadas GPS."
                          }
                        }
                      },
                      onCreateOrImportRequested = { showCreateProjectDialog = true },
                      onImportGeoFile = { rawText, fileName ->
                        val parsed = viewModel.loadGeoMapFromText(rawText, fileName)
                        saleSuccessNotice = "Capa ${parsed.format.uppercase()} cargada con ${parsed.polygons.size} polígonos."
                      },
                      onClearGeoFile = { viewModel.clearGeoMapLayer() }
                    )
                    MainTab.LOTES -> LotsInventoryContent(
                      lots = lots,
                      advisorMode = advisorMode,
                      onCreateProject = { showCreateProjectDialog = true },
                      onSelectLotForQuote = { lot ->
                        viewModel.selectLot(lot)
                        viewModel.setTab(MainTab.COTIZADOR)
                      },
                      onUpdateStatus = { lotId, newStatus ->
                        viewModel.updateLotStatus(lotId, newStatus)
                      },
                      onReserveLot = { lot -> lotToReserveId = lot.id },
                      onSellLot = { lot -> lotToSellId = lot.id },
                      onCancelReservation = { lot -> lotToCancelReservationId = lot.id },
                      onGenerateContract = { lot ->
                        val res = reservations.firstOrNull { it.lotId == lot.id && it.status != "CANCELADA" }
                        val client = clients.firstOrNull { it.id == res?.clientId } ?: clients.firstOrNull()
                        if (client == null) {
                          reservationErrorMessage = "Registra al menos un cliente real en CRM antes de generar el contrato."
                        } else {
                          val q = quotes.firstOrNull { it.lotId == lot.id }
                          val proj = projects.firstOrNull { it.id == lot.projectId }
                          val customTpl = contractTemplates[lot.projectId]
                          val cFolio = "CTR-${lot.blockNumber.replace(" ", "")}-${lot.lotNumber.replace(" ", "")}"
                          val body = DocumentGenerator.generatePurchaseAgreement(
                            lot = lot,
                            client = client,
                            reservation = res,
                            quote = q,
                            advisorName = authenticatedUser.fullName,
                            project = proj,
                            companyName = companyName,
                            companyCity = companyCity,
                            customTemplate = customTpl
                          )
                          receiptPreview = ReceiptPreviewPayload(
                            title = "Contrato de Promesa — ${lot.blockNumber} ${lot.lotNumber}",
                            folio = cFolio,
                            recipientName = client.fullName,
                            amount = lot.listPrice,
                            concept = "COMPRAVENTA_${lot.blockNumber}_${lot.lotNumber}",
                            paymentMethod = "FINANCIAMIENTO / CONTADO",
                            bodyText = body,
                            isContractDocument = true
                          )
                          viewModel.recordAudit("GENERAR_CONTRATO", "CONTRATOS", "Contrato ${lot.blockNumber} ${lot.lotNumber} para ${client.fullName}")
                        }
                      }
                    )
                    MainTab.COTIZADOR -> FinancingCalculatorContent(
                      viewModel = viewModel,
                      selectedLot = selectedLot,
                      canEditInterestRate = viewModel.canEditInterestRate(),
                      onShareQuote = { lot, plan ->
                        val targetLot = lot ?: Lot(
                          projectId = activeProject?.id ?: 0L,
                          stageId = 0L,
                          blockNumber = "COTIZACIÓN",
                          lotNumber = "LIBRE",
                          areaM2 = 0.0,
                          pricePerM2 = 0.0,
                          listPrice = plan.totalPrice,
                          cashPrice = plan.cashDiscountedPrice
                        )
                        val text = DocumentGenerator.generateCommercialSummary(
                          lot = targetLot,
                          clientName = "Prospecto",
                          clientPhone = "",
                          result = plan,
                          advisorName = authenticatedUser.fullName,
                          project = activeProject
                        )
                        DocumentGenerator.shareDocument(context, "Carátula de Cotización - AR CONTROL LOTES", text)
                      }
                    )
                    MainTab.CLIENTES -> ClientsContent(
                      clients = clients,
                      quotes = quotes,
                      reservations = reservations,
                      attachmentsMap = clientAttachments,
                      gpsMap = clientGpsCoords,
                      openFormat = openFormat,
                      canReassignAdvisor = viewModel.canPerform(ErpModule.CRM, ErpAction.EDIT) &&
                        (currentRole != ErpRole.GERENTE || viewModel.hasGerenteScope(GerenteScope.REASSIGN_CLIENTS)),
                      onChangeOpenFormat = { viewModel.setAttachmentOpenFormat(it) },
                      onAddAttachment = { cid, att -> viewModel.addClientAttachment(cid, att) },
                      onGpsCaptured = { cid, coord -> viewModel.setClientGpsCoord(cid, coord) },
                      onReassignAdvisor = { cid, newAdv -> viewModel.reassignClientAdvisor(cid, newAdv) },
                      onAddNewClient = {
                        if (viewModel.canPerform(ErpModule.CRM, ErpAction.CREATE)) {
                          showNewClientDialog = true
                        } else {
                          reservationErrorMessage = "Tu rol (${currentRole.displayName}) no tiene permiso para registrar clientes."
                        }
                      }
                    )
                    MainTab.COBRANZA -> BillingAndCommissionsContent(
                      payments = payments,
                      commissions = commissions,
                      lots = lots,
                      clients = clients,
                      paymentRadar = paymentRadar,
                      manualReminders = manualReminders,
                      currentAdvisorName = authenticatedUser.fullName,
                      advisorMode = advisorMode,
                      lastSweepSummary = lastSweepSummary,
                      onRunSweepClick = {
                        viewModel.runAutomatedCollectionSweep(notifyDevice = true) { summary ->
                          saleSuccessNotice = "Barrido completado: ${summary.releasedReservationsCount} apartados vencidos liberados, ${summary.overdueCount} cuotas con mora (${formatMoney(summary.totalMoratory)})."
                        }
                      },
                      onOpenRestructuring = { showRestructuringDialog = true },
                      onAddReminder = { name, note, due, amt -> viewModel.addManualReminder(name, note, due, amt) },
                      onToggleReminder = { viewModel.toggleReminderDone(it) },
                      onNewPaymentClick = {
                        if (viewModel.canPerform(ErpModule.CASH, ErpAction.CREATE)) {
                          if (lots.isEmpty() || clients.isEmpty()) {
                            reservationErrorMessage = "Debes tener al menos un lote y un cliente reales registrados para emitir cobros."
                          } else {
                            showNewPaymentDialog = true
                          }
                        } else {
                          reservationErrorMessage = "Tu rol (${currentRole.displayName}) no tiene permiso de Caja para registrar pagos."
                        }
                      },
                      onPreviewPaymentReceipt = { pay ->
                        val cl = clients.firstOrNull { it.id == pay.clientId }?.fullName ?: "Cliente #${pay.clientId}"
                        val lt = lots.firstOrNull { it.id == pay.lotId }?.let { "${it.blockNumber} ${it.lotNumber}" } ?: "Lote #${pay.lotId}"
                        val text = DocumentGenerator.generatePaymentReceiptText(
                          payment = pay,
                          clientName = cl,
                          lotLabel = lt,
                          projectName = activeProject?.name.orEmpty(),
                          cashierName = authenticatedUser.fullName
                        )
                        receiptPreview = ReceiptPreviewPayload(
                          title = "Recibo ${pay.receiptFolio}",
                          folio = pay.receiptFolio,
                          recipientName = cl,
                          amount = pay.amountPaid,
                          concept = pay.paymentConcept,
                          paymentMethod = pay.paymentMethod,
                          bodyText = text
                        )
                      },
                      onPreviewCommissionReceipt = { com ->
                        val text = DocumentGenerator.generateCommissionReceiptText(
                          commission = com,
                          projectName = activeProject?.name.orEmpty(),
                          issuerName = authenticatedUser.fullName
                        )
                        receiptPreview = ReceiptPreviewPayload(
                          title = "Recibo Comisión ${com.commissionFolio}",
                          folio = com.commissionFolio,
                          recipientName = com.advisorName,
                          amount = com.commissionEarned,
                          concept = com.concept,
                          paymentMethod = "TRANSFERENCIA / NÓMINA",
                          bodyText = text
                        )
                      },
                      onLiquidateCommission = { id ->
                        if (viewModel.canPerform(ErpModule.COMMISSIONS, ErpAction.EDIT)) {
                          viewModel.liquidateCommission(id)
                        } else {
                          reservationErrorMessage = "Tu rol (${currentRole.displayName}) no tiene permiso para liquidar comisiones."
                        }
                      }
                    )
                    }
                  }
                  }
                }
              }
            }

            // Menú flotante únicamente en pantallas compactas (oculto en horizontal/tablet para evitar navegación duplicada)
            if (!isExpandedLandscape) {
              FloatingDraggableMenu(
                savedOffsetX = floatingPos.first,
                savedOffsetY = floatingPos.second,
                savedOpacity = floatingOpacity,
                onPositionChanged = { x, y -> viewModel.updateFloatingMenuPosition(x, y) },
                onOpacityChanged = { op -> viewModel.updateFloatingMenuOpacity(op) },
                currentTab = currentTab,
                currentRole = currentRole,
                advisorMode = advisorMode,
                onSelectTab = { viewModel.setTab(it) },
                onOpenGovernance = { showGovernanceDialog = true },
                onOpenAnalytics = { showAnalyticsDialog = true },
                onOpenAuditLog = { showAuditDialog = true },
                onOpenPermissions = { showPermissionsWizardManual = true }
              )
            }
          }
        }

        if (requiresPostLoginSetup) {
          PostLoginSetupDialog(
            currentProfile = companyProfile,
            onComplete = { agencyName, city, rfc, phone, agencyEmail, fiscalAddress, slogan, logoUri, adminName, adminEmail, adminAddress, adminPassword, adminAvatarUri ->
              viewModel.completePostLoginSetup(
                agencyName = agencyName,
                city = city,
                rfc = rfc,
                phone = phone,
                agencyEmail = agencyEmail,
                fiscalAddress = fiscalAddress,
                slogan = slogan,
                logoUri = logoUri,
                adminName = adminName,
                adminEmail = adminEmail,
                adminAddress = adminAddress,
                adminPassword = adminPassword,
                adminAvatarUri = adminAvatarUri
              ).onSuccess {
                saleSuccessNotice = "Inmobiliaria $agencyName y Administrador Principal ($adminName) configurados en la nube."
              }
            }
          )
        }

        if (showProfileSignatureDialog) {
          ProfileAndSignatureDialog(
            user = authenticatedUser,
            onDismiss = { showProfileSignatureDialog = false },
            onSave = { fullName, avatarUri, signatureDataUrl ->
              viewModel.updateUserProfileAndSignature(
                userId = authenticatedUser.id,
                fullName = fullName,
                avatarUri = avatarUri,
                signatureDataUrl = signatureDataUrl
              ).onSuccess {
                showProfileSignatureDialog = false
                saleSuccessNotice = "Perfil y firma habitual guardados."
              }.onFailure { err ->
                reservationErrorMessage = err.message
              }
            }
          )
        }

        if (showCreateProjectDialog) {
          CreateProjectModal(
            onDismiss = { showCreateProjectDialog = false },
            onCreate = { name, code, desc, loc, blk, count, area, pm2 ->
              viewModel.createProjectAndOptionalLots(name, code, desc, loc, blk, count, area, pm2)
            }
          )
        }

        if (showGovernanceDialog) {
          GovernanceAndSettingsDialog(
            authenticatedUser = authenticatedUser,
            registeredUsers = registeredUsers,
            gerenteTemplateScopes = gerenteTemplateScopes,
            projects = projects,
            activeProjectId = activeProjectId,
            ambientEnabled = ambientEnabled,
            ambientOpacity = ambientOpacity,
            ambientUri = ambientUri,
            aiConfig = aiConfig,
            companyProfile = companyProfile,
            passwordResetRequests = passwordResetRequests,
            deviceName = viewModel.resolveDeviceName(),
            terminalId = viewModel.resolveTerminalId(),
            onDismiss = { showGovernanceDialog = false },
            onRegisterUser = { n, e, r, p, av, sig ->
              viewModel.registerGovernanceUser(n, e, r, password = p, avatarUri = av, signatureDataUrl = sig)
            },
            onUpdateUserProfileAndSignature = { uid, fn, av, sig ->
              viewModel.updateUserProfileAndSignature(uid, fn, av, sig)
            },
            onToggleGerenteTemplateScope = { viewModel.toggleGerenteTemplateScope(it) },
            onToggleUserGerenteScope = { uid, sc -> viewModel.toggleUserGerenteScope(uid, sc) },
            onCreateProjectClick = {
              showGovernanceDialog = false
              showCreateProjectDialog = true
            },
            onImportLotsCsv = { pid, csv ->
              viewModel.importLotsFromCsvText(pid, csv) { count ->
                saleSuccessNotice = "Se importaron $count lotes reales al proyecto."
              }
            },
            onSaveContractTemplate = { pid, tpl -> viewModel.saveContractTemplateForProject(pid, tpl) },
            onUpdateAmbient = { en, op, uri -> viewModel.updateAmbientWatermark(en, op, uri) },
            onUpdateCompanyProfile = { n, c, r, p, em, addr, sl ->
              viewModel.updateCompanySettings(n, c, r, p, em, addr, sl)
            },
            onResolvePasswordReset = { reqId, newPass ->
              viewModel.resolvePasswordReset(reqId, newPass)
            },
            onSaveAiConfig = { p, m, ep, k -> viewModel.saveAiConfig(p, m, ep, k) },
            onTestAiConnection = { viewModel.testAiConnection() },
            onOpenPermissionsWizard = { showPermissionsWizardManual = true },
            onImportBackupJson = { rawJson, cb -> viewModel.importBackupJson(rawJson, cb) }
          )
        }

        if (showAnalyticsDialog) {
          val canViewGlobal = currentRole == ErpRole.SUPERADMIN ||
            currentRole == ErpRole.ADMINISTRADOR ||
            viewModel.hasGerenteScope(GerenteScope.VIEW_CONSOLIDATED_AUDIT)
          UsageAnalyticsDialog(
            auditLogs = auditLogs,
            currentUserName = authenticatedUser.fullName,
            canViewGlobal = canViewGlobal,
            onExportCsvText = { viewModel.exportUsageAnalyticsCsv() },
            onDismiss = { showAnalyticsDialog = false }
          )
        }

        if (showAuditDialog) {
          ImmutableAuditLogDialog(
            auditLogs = auditLogs,
            onExportCsvText = { viewModel.exportUsageAnalyticsCsv() },
            onDismiss = { showAuditDialog = false }
          )
        }

        if (receiptPreview != null) {
          val rp = receiptPreview!!
          val existingSeal = lockedContracts[rp.folio]
          val isModAgreement = rp.folio.startsWith("CONV-", ignoreCase = true)
          val locked = rp.isContractDocument && !isModAgreement && viewModel.isContractLocked(rp.folio)
          ReceiptPreValidationPreviewDialog(
            title = rp.title,
            folio = rp.folio,
            recipientName = rp.recipientName,
            amount = rp.amount,
            concept = rp.concept,
            paymentMethod = rp.paymentMethod,
            bodyText = rp.bodyText,
            companyProfile = companyProfile,
            advisorName = authenticatedUser.fullName,
            initialClientSigBase64 = existingSeal?.clientSigDataUrl,
            initialAdvisorSigBase64 = existingSeal?.advisorSigDataUrl?.ifBlank { null }
              ?: authenticatedUser.signatureDataUrl.takeIf { it.isNotBlank() },
            isContractDocument = rp.isContractDocument,
            isContractLocked = locked,
            lockVerificationInfo = existingSeal?.let { "${it.verificationCode} · ${it.sealedAtIso}" },
            onSealContract = if (rp.isContractDocument && !isModAgreement) {
              { cSig, aSig ->
                viewModel.lockSignedContract(
                  folio = rp.folio,
                  clientName = rp.recipientName,
                  advisorName = authenticatedUser.fullName,
                  clientSigDataUrl = cSig,
                  advisorSigDataUrl = aSig
                ).onSuccess { seal ->
                  saleSuccessNotice = "Contrato ${rp.folio} firmado y sellado (${seal.verificationCode}). Solo admite Convenio Modificatorio."
                }.onFailure { err ->
                  reservationErrorMessage = err.message
                }
              }
            } else null,
            onDismiss = { receiptPreview = null }
          )
        }

        if (showNotificationsDialog) {
          NotificationsInboxDialog(
            notifications = notificationsInbox,
            onDismiss = { showNotificationsDialog = false },
            onMarkAllRead = { viewModel.markAllNotificationsRead() },
            onRunSweep = {
              viewModel.runAutomatedCollectionSweep(notifyDevice = true) { summary ->
                saleSuccessNotice = "Barrido Mora/Vencimientos: ${summary.releasedReservationsCount} apartados liberados, ${summary.overdueCount} cuotas vencidas."
              }
            }
          )
        }

        if (showConflictsDialog) {
          SyncConflictResolutionDialog(
            conflicts = syncConflicts,
            onDismiss = { showConflictsDialog = false },
            onResolve = { conflictId, keepLocal ->
              viewModel.resolveSyncConflict(conflictId, keepLocal) { ok ->
                if (ok) {
                  saleSuccessNotice = if (keepLocal) "Conflicto resuelto conservando versión local." else "Conflicto resuelto aplicando nube y conservando seguimiento del cliente."
                }
              }
            }
          )
        }

        if (showRestructuringDialog) {
          DebtRestructuringSimulatorDialog(
            lots = lots,
            clients = clients,
            onDismiss = { showRestructuringDialog = false },
            onApplyRestructuring = { lotId, clientId, res ->
              viewModel.applyDebtRestructuring(lotId, clientId, res, authenticatedUser.fullName) { out ->
                showRestructuringDialog = false
                out.onSuccess { msg -> saleSuccessNotice = msg }
                  .onFailure { err -> reservationErrorMessage = err.message }
              }
            },
            onPreviewAgreementPdf = { lotLabel, clientName, res ->
              val body = DocumentGenerator.generateModificationAgreement(
                lotLabel = lotLabel,
                clientName = clientName,
                saleFolio = "CONV-${System.currentTimeMillis().toString().takeLast(5)}",
                result = res,
                advisorName = authenticatedUser.fullName,
                companyName = companyName,
                companyCity = companyCity
              )
              showRestructuringDialog = false
              receiptPreview = ReceiptPreviewPayload(
                title = "Convenio Modificatorio • $lotLabel",
                folio = "CONV-${System.currentTimeMillis().toString().takeLast(5)}",
                recipientName = clientName,
                amount = res.newFinancedBalance,
                concept = "REESTRUCTURA (${res.mode.displayName})",
                paymentMethod = res.frequency.displayName,
                bodyText = body,
                isContractDocument = true
              )
            }
          )
        }

        // MODAL 1: FORMALIZAR APARTADO DE LOTE
        if (lotToReserve != null) {
          if (clients.isEmpty()) {
            reservationErrorMessage = "Registra primero un cliente real en CRM para poder apartar el lote."
            lotToReserveId = null
          } else {
            FormalReservationDialog(
              lot = lotToReserve,
              clients = clients,
              defaultAdvisor = authenticatedUser.fullName,
              onDismiss = { lotToReserveId = null },
              onConfirmReservation = { clientId, deposit, advisor, method, ref, notes, validityDays, onFinished ->
                viewModel.createReservation(
                  lotId = lotToReserve.id,
                  clientId = clientId,
                  depositAmount = deposit,
                  advisorName = advisor,
                  paymentMethod = method,
                  reference = ref,
                  notes = notes,
                  validityDays = validityDays
                ) { result ->
                  onFinished()
                  lotToReserveId = null
                  result.onSuccess { reservation ->
                    confirmedReservationFolio = reservation.reservationFolio
                  }.onFailure { err ->
                    reservationErrorMessage = err.message ?: "Error al procesar el apartado."
                  }
                }
              }
            )
          }
        }

        if (reservationConfirmationNotice != null) {
          val res = reservationConfirmationNotice
          AlertDialog(
            onDismissRequest = { confirmedReservationFolio = null },
            icon = { Icon(Icons.Default.CheckCircle, contentDescription = null, tint = LotAvailable, modifier = Modifier.size(36.dp)) },
            title = { Text("¡Apartado Registrado con Éxito!") },
            text = {
              Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp)
              ) {
                Text("Folio de Reserva: ${res.reservationFolio}", fontWeight = FontWeight.Bold)
                Text("Recibo de Depósito: ${res.receiptFolio}", color = ArPrimaryBlue, fontWeight = FontWeight.Bold)
                Text("Lote Bloqueado: ${res.lotDescription}")
                Text("Cliente: ${res.clientName}")
                Text("Monto Depósito: ${formatMoney(res.depositAmount)}", fontWeight = FontWeight.Bold, color = LotAvailable)
                Text("Asesor: ${res.advisorName}")
              }
            },
            confirmButton = {
              ArActionButton(onClick = { confirmedReservationFolio = null }) { Text("Entendido") }
            },
            dismissButton = {
              TextButton(
                onClick = {
                  val matchedPay = payments.firstOrNull { it.receiptFolio == res.receiptFolio }
                  val body = if (matchedPay != null) {
                    DocumentGenerator.generatePaymentReceiptText(
                      payment = matchedPay,
                      clientName = res.clientName,
                      lotLabel = res.lotDescription,
                      projectName = activeProject?.name.orEmpty(),
                      cashierName = authenticatedUser.fullName
                    )
                  } else {
                    "RECIBO DE APARTADO ${res.receiptFolio}\n" +
                      "RESERVA: ${res.reservationFolio}\n" +
                      "CLIENTE: ${res.clientName}\n" +
                      "LOTE: ${res.lotDescription}\n" +
                      "DEPÓSITO: ${formatMoney(res.depositAmount)}\n" +
                      "ASESOR: ${res.advisorName}"
                  }
                  receiptPreview = ReceiptPreviewPayload(
                    title = "Recibo de Apartado ${res.receiptFolio}",
                    folio = res.receiptFolio,
                    recipientName = res.clientName,
                    amount = res.depositAmount,
                    concept = "APARTADO_LOTE",
                    paymentMethod = matchedPay?.paymentMethod ?: "TRANSFERENCIA / DEPÓSITO",
                    bodyText = body
                  )
                  confirmedReservationFolio = null
                },
                modifier = Modifier.minimumInteractiveComponentSize()
              ) { Text("Firmar / PDF Recibo") }
            }
          )
        }

        if (reservationErrorMessage != null) {
          AlertDialog(
            onDismissRequest = { reservationErrorMessage = null },
            icon = { Icon(Icons.Default.Warning, contentDescription = null, tint = LotSold, modifier = Modifier.size(36.dp)) },
            title = { Text("Operación No Permitida") },
            text = { Text(reservationErrorMessage!!) },
            confirmButton = {
              ArActionButton(onClick = { reservationErrorMessage = null }) { Text("Aceptar") }
            }
          )
        }

        if (showAiAssistantDialog) {
          AiAssistantDialog(
            messages = aiMessages,
            isLoading = isAiLoading,
            onDismiss = { showAiAssistantDialog = false },
            onSendPrompt = { prompt, confirmed -> viewModel.sendAiPrompt(prompt, confirmed) }
          )
        }

        if (showNewPaymentDialog) {
          NewPaymentDialog(
            lots = lots,
            clients = clients,
            defaultAdvisor = authenticatedUser.fullName,
            onDismiss = { showNewPaymentDialog = false },
            onConfirm = { lotId, clientId, amount, concept, method, ref, advisor, notes, onFinished ->
              viewModel.registerPayment(
                lotId = lotId,
                clientId = clientId,
                amount = amount,
                concept = concept,
                paymentMethod = method,
                reference = ref,
                advisorName = advisor,
                notes = notes
              ) { result ->
                onFinished()
                showNewPaymentDialog = false
                result.onFailure { err ->
                  reservationErrorMessage = err.message ?: "Error al registrar pago."
                }
              }
            }
          )
        }

        if (showNewClientDialog) {
          NewClientDialog(
            defaultAdvisor = authenticatedUser.fullName,
            onDismiss = { showNewClientDialog = false },
            onConfirm = { name, phone, email, rfc, address, notes, advisor ->
              viewModel.createClient(name, phone, email, rfc, address, notes, advisor)
              showNewClientDialog = false
            }
          )
        }

        if (lotToChangeStatus != null) {
          AlertDialog(
            onDismissRequest = { lotToChangeStatusId = null },
            title = { Text("Actualizar Estado: ${lotToChangeStatus.blockNumber} ${lotToChangeStatus.lotNumber}") },
            text = {
              Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
              ) {
                Text("Selecciona el nuevo estatus en tiempo real:")
                LotStatus.entries.forEach { status ->
                  ArOutlinedActionButton(
                    onClick = {
                      viewModel.updateLotStatus(lotToChangeStatus.id, status)
                      lotToChangeStatusId = null
                    },
                    modifier = Modifier.fillMaxWidth()
                  ) {
                    Text(status.displayName)
                  }
                }
              }
            },
            confirmButton = {
              TextButton(onClick = { lotToChangeStatusId = null }, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
            }
          )
        }

        if (lotToSell != null) {
          if (clients.isEmpty()) {
            reservationErrorMessage = "Registra primero un cliente real en CRM antes de formalizar la venta."
            lotToSellId = null
          } else {
            FormalSaleDialog(
              lot = lotToSell,
              clients = clients,
              reservations = reservations,
              canEditInterestRate = viewModel.canEditInterestRate(),
              onDismiss = { lotToSellId = null },
              onConfirmSale = { clientId, downPct, termCount, rate, freq, discount, onFinished ->
                val target = lotToSell
                viewModel.convertLotToSale(
                  lotId = target.id,
                  clientId = clientId,
                  discountAmount = discount,
                  downPaymentPct = downPct,
                  termCount = termCount,
                  annualRate = rate,
                  frequency = freq
                ) { result ->
                  onFinished()
                  lotToSellId = null
                  result.onSuccess { plan ->
                    saleSuccessNotice = "Venta formalizada para ${target.blockNumber} ${target.lotNumber}. Saldo financiado: ${formatMoney(plan.financedBalance)} (${plan.frequency.displayName})."
                  }.onFailure { err ->
                    reservationErrorMessage = err.message ?: "No se pudo concretar la venta."
                  }
                }
              }
            )
          }
        }

        if (lotToCancelReservation != null) {
          CancelReservationReasonDialog(
            lot = lotToCancelReservation,
            onDismiss = { lotToCancelReservationId = null },
            onConfirmCancel = { reason, onFinished ->
              val target = lotToCancelReservation
              viewModel.cancelReservationWithReason(
                lotId = target.id,
                reason = reason
              ) { result ->
                onFinished()
                lotToCancelReservationId = null
                result.onSuccess {
                  saleSuccessNotice = "Apartado cancelado conservando historial y lote ${target.blockNumber} ${target.lotNumber} liberado a DISPONIBLE."
                }.onFailure { err ->
                  reservationErrorMessage = err.message ?: "No se pudo cancelar el apartado."
                }
              }
            }
          )
        }

        // SELECTOR DE VISTA PREVIA DE ROL (EXCLUSIVO SUPERADMIN / ADMINISTRADOR)
        if (showRoleSelectorDialog) {
          AlertDialog(
            onDismissRequest = { showRoleSelectorDialog = false },
            title = { Text("Vista Previa de Rol (Solo Admin)") },
            text = {
              Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
              ) {
                Text(
                  "Tu sesión real es ${authenticatedUser.role.code}. Puedes previsualizar permisos de otros roles en la interfaz sin perder control.",
                  fontSize = 11.sp
                )
                ArOutlinedActionButton(
                  onClick = {
                    viewModel.setPreviewRole(null)
                    showRoleSelectorDialog = false
                  },
                  modifier = Modifier.fillMaxWidth()
                ) {
                  Text("Restaurar mi rol real (${authenticatedUser.role.code})", fontSize = 12.sp)
                }
                ErpRole.entries.forEach { role ->
                  val isSelected = role == currentRole
                  ArActionButton(
                    onClick = {
                      viewModel.setPreviewRole(role)
                      showRoleSelectorDialog = false
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(
                      containerColor = if (isSelected) ArPrimaryBlue else MaterialTheme.colorScheme.surfaceVariant,
                      contentColor = if (isSelected) Color.White else MaterialTheme.colorScheme.onSurface
                    )
                  ) {
                    Text("${role.code} — ${role.displayName}", fontSize = 12.sp)
                  }
                }
              }
            },
            confirmButton = {
              TextButton(onClick = { showRoleSelectorDialog = false }, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
            }
          )
        }

        if (saleSuccessNotice != null) {
          AlertDialog(
            onDismissRequest = { saleSuccessNotice = null },
            icon = { Icon(Icons.Default.CheckCircle, contentDescription = null, tint = LotAvailable, modifier = Modifier.size(34.dp)) },
            title = { Text("Operación Completada") },
            text = { Text(saleSuccessNotice!!) },
            confirmButton = {
              ArActionButton(onClick = { saleSuccessNotice = null }) { Text("Entendido") }
            }
          )
        }
        } // end else isAuthenticated

        // ASISTENTE INICIAL DE PERMISOS REALES (No bloqueante, inmediato antes del Login en arranque en frío)
        if (!permissionsDone || showPermissionsWizardManual) {
          PermissionsOnboardingDialog(
            onDismiss = {
              showPermissionsWizardManual = false
              if (!permissionsDone) viewModel.markPermissionsCompleted(emptyMap())
            },
            onCompleted = { grants ->
              viewModel.markPermissionsCompleted(grants)
              showPermissionsWizardManual = false
            }
          )
        }

        if (showDeveloperReportDialog) {
          DeveloperReportDialog(
            deviceName = viewModel.resolveDeviceName(),
            terminalId = viewModel.resolveTerminalId(),
            currentRole = currentRole,
            onDismiss = { showDeveloperReportDialog = false }
          )
        }
      }
    }
  }
}

// -------------------------------------------------------------
// APP BAR & NAVIGATION
// -------------------------------------------------------------
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppHeader(
  title: String,
  subtitle: String,
  syncState: CloudSyncState,
  isDarkTheme: Boolean = true,
  isFullscreen: Boolean = false,
  advisorMode: Boolean = false,
  authenticatedUser: ErpUserAccount? = null,
  unreadAlertsCount: Int = 0,
  conflictsCount: Int = 0,
  onToggleTheme: () -> Unit = {},
  onToggleFullscreen: () -> Unit = {},
  onToggleAdvisorMode: () -> Unit = {},
  onProfileClick: () -> Unit = {},
  onNotificationsClick: () -> Unit = {},
  onConflictsClick: () -> Unit = {},
  onRoleClick: () -> Unit = {},
  onGovernanceClick: () -> Unit = {},
  onSyncClick: () -> Unit,
  onAiClick: () -> Unit,
  onBackupClick: () -> Unit,
  onLogoutClick: () -> Unit = {}
) {
  TopAppBar(
    title = {
      Row(verticalAlignment = Alignment.CenterVertically) {
        Image(
          painter = painterResource(id = R.drawable.ar_control_lotes_logo),
          contentDescription = "AR Control Lotes Logo",
          modifier = Modifier
            .size(34.dp)
            .clip(RoundedCornerShape(8.dp)),
          contentScale = ContentScale.Fit
        )
        Spacer(modifier = Modifier.width(8.dp))
        Column {
          Text(text = title, fontWeight = FontWeight.Bold, fontSize = 14.sp)
          Text(
            text = subtitle,
            fontSize = 10.sp,
            color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.clickable { onRoleClick() }
          )
        }
      }
    },
    actions = {
      TextButton(onClick = onToggleTheme, modifier = Modifier.minimumInteractiveComponentSize()) {
        Text(if (isDarkTheme) "☀" else "🌙", fontSize = 13.sp)
      }
      IconButton(
        onClick = onToggleFullscreen,
        modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_fullscreen")
      ) {
        Icon(
          imageVector = if (isFullscreen) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
          contentDescription = if (isFullscreen) "Salir de pantalla completa" else "Pantalla completa",
          tint = MaterialTheme.colorScheme.onSurface
        )
      }
      if (authenticatedUser != null) {
        IconButton(
          onClick = onProfileClick,
          modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_profile_signature")
        ) {
          UserAvatarThumbnail(
            avatarUri = authenticatedUser.avatarUri,
            fullName = authenticatedUser.fullName,
            sizeDp = 28
          )
        }
      }
      IconButton(
        onClick = onToggleAdvisorMode,
        modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_toggle_advisor_mode")
      ) {
        Icon(
          Icons.Default.Visibility,
          contentDescription = "Modo Asesor",
          tint = if (advisorMode) LotAvailable else MaterialTheme.colorScheme.onSurface
        )
      }
      IconButton(
        onClick = onNotificationsClick,
        modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_notifications")
      ) {
        if (unreadAlertsCount > 0) {
          BadgedBox(badge = { Badge { Text(unreadAlertsCount.toString(), fontSize = 9.sp) } }) {
            Icon(Icons.Default.Notifications, contentDescription = "Centro de Alertas", tint = ArAccentGold)
          }
        } else {
          Icon(Icons.Default.Notifications, contentDescription = "Centro de Alertas", tint = MaterialTheme.colorScheme.onSurface)
        }
      }
      if (conflictsCount > 0 && !advisorMode) {
        IconButton(
          onClick = onConflictsClick,
          modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_conflicts")
        ) {
          BadgedBox(badge = { Badge { Text(conflictsCount.toString(), fontSize = 9.sp) } }) {
            Icon(Icons.Default.Warning, contentDescription = "Conflictos de Sincronización", tint = LotSold)
          }
        }
      }
      if (!advisorMode) {
        IconButton(onClick = onGovernanceClick, modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_governance")) {
          Icon(Icons.Default.AdminPanelSettings, contentDescription = "Gobernanza y Configuración", tint = ArPrimaryBlue)
        }
      }
      IconButton(onClick = onAiClick, modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_ai")) {
        Icon(Icons.Default.AutoAwesome, contentDescription = "AR AI", tint = ArAccentGold)
      }
      if (!advisorMode) {
        IconButton(onClick = onBackupClick, modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_backup")) {
          Icon(Icons.Default.Backup, contentDescription = "Backup JSON", tint = MaterialTheme.colorScheme.onSurface)
        }
      }
      IconButton(onClick = onLogoutClick, modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_logout")) {
        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Cerrar sesión", tint = LotSold)
      }
      val syncLabel = when (syncState) {
        CloudSyncState.SYNCING -> "Sincronizando"
        CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> "Sin Conexión"
        CloudSyncState.SYNCED, CloudSyncState.IDLE -> "Online"
      }
      Surface(
        shape = RoundedCornerShape(16.dp),
        color = when (syncState) {
          CloudSyncState.SYNCED, CloudSyncState.IDLE -> LotAvailable.copy(alpha = 0.15f)
          CloudSyncState.SYNCING -> ArAccentGold.copy(alpha = 0.15f)
          CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> LotReserved.copy(alpha = 0.15f)
        },
        modifier = Modifier
          .padding(end = 8.dp)
          .clickable { onSyncClick() }
          .testTag("cloud_sync_indicator")
      ) {
        Row(
          modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
          verticalAlignment = Alignment.CenterVertically
        ) {
          val icon = when (syncState) {
            CloudSyncState.SYNCED, CloudSyncState.IDLE -> Icons.Default.CloudDone
            CloudSyncState.SYNCING -> Icons.Default.CloudSync
            CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> Icons.Default.CloudOff
          }
          val tint = when (syncState) {
            CloudSyncState.SYNCED, CloudSyncState.IDLE -> LotAvailable
            CloudSyncState.SYNCING -> ArAccentGold
            CloudSyncState.OFFLINE_CACHED, CloudSyncState.ERROR -> LotReserved
          }
          Icon(icon, contentDescription = "Sync", tint = tint, modifier = Modifier.size(15.dp))
          Spacer(modifier = Modifier.width(3.dp))
          Text(syncLabel, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = tint)
        }
      }
    },
    colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface)
  )
}

@Composable
fun AppNavRail(selectedTab: MainTab, onTabSelected: (MainTab) -> Unit) {
  NavigationRail(
    modifier = Modifier
      .fillMaxHeight()
      .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Start + WindowInsetsSides.Vertical)),
    containerColor = MaterialTheme.colorScheme.surface
  ) {
    Spacer(modifier = Modifier.height(8.dp))
    NavigationRailItem(selected = selectedTab == MainTab.DASHBOARD, onClick = { onTabSelected(MainTab.DASHBOARD) }, icon = { Icon(Icons.Default.Dashboard, contentDescription = "Dashboard") }, label = { Text("Métricas", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_dashboard"))
    NavigationRailItem(selected = selectedTab == MainTab.PLANO, onClick = { onTabSelected(MainTab.PLANO) }, icon = { Icon(Icons.Default.Map, contentDescription = "Plano 2D/3D") }, label = { Text("Plano", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_map"))
    NavigationRailItem(selected = selectedTab == MainTab.LOTES, onClick = { onTabSelected(MainTab.LOTES) }, icon = { Icon(Icons.Default.Business, contentDescription = "Lotes") }, label = { Text("Inventario", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_lots"))
    NavigationRailItem(selected = selectedTab == MainTab.COTIZADOR, onClick = { onTabSelected(MainTab.COTIZADOR) }, icon = { Icon(Icons.Default.Calculate, contentDescription = "Cotizador") }, label = { Text("Cotizador", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_calculator"))
    NavigationRailItem(selected = selectedTab == MainTab.CLIENTES, onClick = { onTabSelected(MainTab.CLIENTES) }, icon = { Icon(Icons.Default.People, contentDescription = "Clientes") }, label = { Text("CRM", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_clients"))
    NavigationRailItem(selected = selectedTab == MainTab.COBRANZA, onClick = { onTabSelected(MainTab.COBRANZA) }, icon = { Icon(Icons.Default.MonetizationOn, contentDescription = "Cobranza") }, label = { Text("Cobranza", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_billing"))
  }
}

@Composable
fun AppBottomNav(selectedTab: MainTab, onTabSelected: (MainTab) -> Unit) {
  NavigationBar {
    NavigationBarItem(selected = selectedTab == MainTab.DASHBOARD, onClick = { onTabSelected(MainTab.DASHBOARD) }, icon = { Icon(Icons.Default.Dashboard, contentDescription = "Dashboard") }, label = { Text("Métricas", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_dashboard"))
    NavigationBarItem(selected = selectedTab == MainTab.PLANO, onClick = { onTabSelected(MainTab.PLANO) }, icon = { Icon(Icons.Default.Map, contentDescription = "Plano") }, label = { Text("Plano", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_map"))
    NavigationBarItem(selected = selectedTab == MainTab.LOTES, onClick = { onTabSelected(MainTab.LOTES) }, icon = { Icon(Icons.Default.Business, contentDescription = "Lotes") }, label = { Text("Inventario", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_lots"))
    NavigationBarItem(selected = selectedTab == MainTab.COTIZADOR, onClick = { onTabSelected(MainTab.COTIZADOR) }, icon = { Icon(Icons.Default.Calculate, contentDescription = "Cotizador") }, label = { Text("Cotizador", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_calculator"))
    NavigationBarItem(selected = selectedTab == MainTab.CLIENTES, onClick = { onTabSelected(MainTab.CLIENTES) }, icon = { Icon(Icons.Default.People, contentDescription = "Clientes") }, label = { Text("CRM", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_clients"))
    NavigationBarItem(selected = selectedTab == MainTab.COBRANZA, onClick = { onTabSelected(MainTab.COBRANZA) }, icon = { Icon(Icons.Default.MonetizationOn, contentDescription = "Cobranza") }, label = { Text("Cobranza", fontSize = 10.sp) }, modifier = Modifier.testTag("nav_billing"))
  }
}

fun formatMoney(amount: Double): String {
  val format = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))
  return format.format(amount)
}

// -------------------------------------------------------------
// DASHBOARD (CERO DATOS FICTICIOS + MULTI-PROYECTO + RADAR)
// -------------------------------------------------------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DashboardContent(
  projects: List<Project>,
  activeProjectId: Long,
  lots: List<Lot>,
  clients: List<Client>,
  payments: List<Payment>,
  paymentRadar: PaymentRadarSummary,
  manualReminders: List<ManualPaymentReminder>,
  currentRole: ErpRole,
  advisorMode: Boolean = false,
  onSelectProject: (Long) -> Unit,
  onCreateProject: () -> Unit,
  onOpenGovernance: () -> Unit,
  onAddReminder: (String, String, String, Double) -> Unit,
  onToggleReminder: (String) -> Unit,
  onNavigateToMap: () -> Unit,
  onNavigateToLots: () -> Unit,
  onNavigateToCalculator: () -> Unit,
  onOpenAi: () -> Unit,
  onExportBackup: () -> Unit
) {
  val availableCount = lots.count { it.status == LotStatus.AVAILABLE }
  val reservedCount = lots.count { it.status == LotStatus.RESERVED }
  val preReservedCount = lots.count { it.status == LotStatus.PRE_RESERVED }
  val soldCount = lots.count { it.status == LotStatus.SOLD }
  val inProcessCount = lots.count { it.status == LotStatus.IN_PROCESS }
  val blockedCount = lots.count { it.status == LotStatus.BLOCKED }

  val totalValue = lots.sumOf { it.listPrice }
  val soldValue = lots.filter { it.status == LotStatus.SOLD }.sumOf { it.listPrice }
  val totalCollected = payments.filter { it.status == "PAGADO" }.sumOf { it.amountPaid }
  val activeProject = projects.firstOrNull { it.id == activeProjectId }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .verticalScroll(rememberScrollState())
      .padding(16.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp)
  ) {
    // Selector Multi-Proyecto en vivo
    Row(
      modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalAlignment = Alignment.CenterVertically
    ) {
      FilterChip(
        selected = activeProjectId <= 0L,
        onClick = { onSelectProject(-1L) },
        label = { Text("Todos (${projects.size})", fontSize = 11.sp) }
      )
      projects.forEach { proj ->
        FilterChip(
          selected = activeProjectId == proj.id,
          onClick = { onSelectProject(proj.id) },
          label = { Text("${proj.name} (${proj.code})", fontSize = 11.sp) }
        )
      }
      ArOutlinedActionButton(
        onClick = onCreateProject,
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
      ) {
        Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(14.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Proyecto", fontSize = 11.sp)
      }
    }

    Card(
      modifier = Modifier.fillMaxWidth().testTag("dashboard_project_card"),
      colors = CardDefaults.cardColors(containerColor = ArNavyDark),
      border = BorderStroke(1.dp, ArPrimaryBlue.copy(alpha = 0.4f)),
      shape = RoundedCornerShape(16.dp)
    ) {
      Column(modifier = Modifier.padding(18.dp)) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Text("DESARROLLO ACTIVO", color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          Surface(shape = CircleShape, color = LotAvailable.copy(alpha = 0.2f)) {
            Text(
              "Rol: ${currentRole.code}",
              color = LotAvailable,
              fontSize = 10.sp,
              modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
            )
          }
        }
        Spacer(modifier = Modifier.height(8.dp))
        if (projects.isEmpty()) {
          Text("Sin proyectos registrados", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
          Text("Crea tu primer desarrollo o configura tu equipo desde Gobernanza. Todos los contadores inician en 0 real.", color = Color(0xFF94A3B8), fontSize = 12.sp)
        } else {
          Text(activeProject?.name ?: "Vista Consolidada (${projects.size} proyectos)", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
          Text(activeProject?.location?.ifBlank { "Multi-Proyecto Activo" } ?: "Operación Multi-Proyecto Simultánea", color = Color(0xFF94A3B8), fontSize = 12.sp)
        }

        Spacer(modifier = Modifier.height(14.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Column {
            Text("Valor Inventario", color = Color(0xFF64748B), fontSize = 11.sp)
            Text(formatMoney(totalValue), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
          }
          Column {
            Text("Cobranza Recibida", color = Color(0xFF64748B), fontSize = 11.sp)
            Text(formatMoney(totalCollected), color = LotAvailable, fontWeight = FontWeight.Bold, fontSize = 14.sp)
          }
          Column {
            Text("Ventas Cerradas", color = Color(0xFF64748B), fontSize = 11.sp)
            Text(formatMoney(soldValue), color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 14.sp)
          }
        }
      }
    }

    if (projects.isEmpty()) {
      Card(
        modifier = Modifier.fillMaxWidth(),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f))
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Inicio Limpio (Cero Datos Ficticios)", fontWeight = FontWeight.Bold, fontSize = 14.sp)
          Text("1. Registra al Administrador y equipo en Gobernanza.\n2. Crea un proyecto inmobiliario o importa tu CSV de lotes.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ArActionButton(onClick = onCreateProject, modifier = Modifier.weight(1f)) { Text("Crear Proyecto") }
            if (!advisorMode) {
              ArOutlinedActionButton(onClick = onOpenGovernance, modifier = Modifier.weight(1f)) { Text("Gobernanza") }
            }
          }
        }
      }
    }

    // Radar Real de Pagos y Próximos Prospectos
    PaymentAndProspectRadarCard(
      radar = paymentRadar,
      manualReminders = manualReminders,
      onAddReminder = onAddReminder,
      onToggleReminderDone = onToggleReminder
    )

    Card(
      modifier = Modifier.fillMaxWidth().clickable { onOpenAi() },
      colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1B4B)),
      shape = RoundedCornerShape(14.dp)
    ) {
      Row(
        modifier = Modifier.padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
      ) {
        Surface(shape = CircleShape, color = ArAccentGold.copy(alpha = 0.2f)) {
          Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = ArAccentGold, modifier = Modifier.padding(8.dp))
        }
        Spacer(modifier = Modifier.width(10.dp))
        Column {
          Text("ASISTENTE AR AI (DATOS REALES)", color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
          Text("Consultas analíticas en vivo sobre ${lots.size} lotes y ${clients.size} clientes", color = Color(0xFFC7D2FE), fontSize = 11.sp)
        }
      }
    }

    Text("DISPONIBILIDAD DE LOTES (${lots.size} TOTALES)", fontWeight = FontWeight.Bold, fontSize = 13.sp)

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      StatusMiniCard("Disponibles", availableCount, LotAvailable, Modifier.weight(1f))
      StatusMiniCard("Apartados", reservedCount, LotReserved, Modifier.weight(1f))
      StatusMiniCard("Reservados", preReservedCount, LotPreReserved, Modifier.weight(1f))
    }
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      StatusMiniCard("Vendidos", soldCount, LotSold, Modifier.weight(1f))
      StatusMiniCard("En proceso", inProcessCount, LotInProcess, Modifier.weight(1f))
      StatusMiniCard("Bloqueados", blockedCount, LotBlocked, Modifier.weight(1f))
    }

    FlowRow(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      ArActionButton(onClick = onNavigateToMap, modifier = Modifier.testTag("btn_go_map"), colors = ButtonDefaults.buttonColors(containerColor = ArNavyDark)) {
        Icon(Icons.Default.Map, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Plano 2D/3D")
      }
      ArActionButton(onClick = onNavigateToLots, colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue)) {
        Icon(Icons.Default.Business, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Inventario")
      }
      ArActionButton(onClick = onNavigateToCalculator, colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold)) {
        Icon(Icons.Default.Calculate, contentDescription = null, tint = ArNavyDark, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Cotizar", color = ArNavyDark, fontWeight = FontWeight.Bold)
      }
      ArOutlinedActionButton(onClick = onExportBackup, modifier = Modifier.testTag("btn_go_backup")) {
        Icon(Icons.Default.Backup, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Backup JSON")
      }
    }
  }
}

@Composable
fun StatusMiniCard(label: String, count: Int, color: Color, modifier: Modifier = Modifier) {
  Card(
    modifier = modifier,
    shape = RoundedCornerShape(12.dp),
    border = BorderStroke(1.dp, color.copy(alpha = 0.25f)),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
  ) {
    Column(modifier = Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
      Text(text = count.toString(), fontSize = 20.sp, fontWeight = FontWeight.Bold, color = color)
      Text(text = label, fontSize = 10.sp, color = MaterialTheme.colorScheme.secondary)
    }
  }
}

// -------------------------------------------------------------
// INVENTARIO DE LOTES
// -------------------------------------------------------------
@Composable
fun LotsInventoryContent(
  lots: List<Lot>,
  advisorMode: Boolean = false,
  onCreateProject: () -> Unit,
  onSelectLotForQuote: (Lot) -> Unit,
  onUpdateStatus: (Long, LotStatus) -> Unit,
  onReserveLot: (Lot) -> Unit,
  onSellLot: (Lot) -> Unit,
  onCancelReservation: (Lot) -> Unit,
  onGenerateContract: (Lot) -> Unit
) {
  var searchQuery by rememberSaveable { mutableStateOf("") }
  var selectedFilterName by rememberSaveable { mutableStateOf<String?>(null) }
  val selectedFilter = selectedFilterName?.let { name -> LotStatus.entries.firstOrNull { it.name == name } }
  var lotToChangeStatusId by rememberSaveable { mutableStateOf<Long?>(null) }
  val lotToChangeStatus = lots.firstOrNull { it.id == lotToChangeStatusId }

  val filteredLots = lots.filter { lot ->
    val matchesFilter = selectedFilter == null || lot.status == selectedFilter
    val matchesQuery = searchQuery.isBlank() ||
      lot.blockNumber.contains(searchQuery, ignoreCase = true) ||
      lot.lotNumber.contains(searchQuery, ignoreCase = true) ||
      lot.features.contains(searchQuery, ignoreCase = true)
    matchesFilter && matchesQuery
  }

  Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
    Text("INVENTARIO COMERCIAL (${filteredLots.size})", fontWeight = FontWeight.Bold, fontSize = 16.sp)
    Spacer(modifier = Modifier.height(8.dp))

    Row(
      modifier = Modifier.fillMaxWidth(),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      OutlinedTextField(
        value = searchQuery,
        onValueChange = { searchQuery = it },
        modifier = Modifier.weight(1f).testTag("lots_search_input"),
        placeholder = { Text("Buscar por manzana o lote...") },
        singleLine = true
      )
      VoiceMicIconButton(
        prompt = "Buscar lote o manzana por voz",
        onResult = { spoken -> searchQuery = spoken }
      )
    }

    Spacer(modifier = Modifier.height(10.dp))

    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      FilterChip(selected = selectedFilter == null, onClick = { selectedFilterName = null }, label = { Text("Todos (${lots.size})") })
      FilterChip(selected = selectedFilter == LotStatus.AVAILABLE, onClick = { selectedFilterName = LotStatus.AVAILABLE.name }, label = { Text("Disponibles") })
      FilterChip(selected = selectedFilter == LotStatus.RESERVED, onClick = { selectedFilterName = LotStatus.RESERVED.name }, label = { Text("Apartados") })
      FilterChip(selected = selectedFilter == LotStatus.PRE_RESERVED, onClick = { selectedFilterName = LotStatus.PRE_RESERVED.name }, label = { Text("Reservados") })
      FilterChip(selected = selectedFilter == LotStatus.SOLD, onClick = { selectedFilterName = LotStatus.SOLD.name }, label = { Text("Vendidos") })
      FilterChip(selected = selectedFilter == LotStatus.IN_PROCESS, onClick = { selectedFilterName = LotStatus.IN_PROCESS.name }, label = { Text("En proceso") })
      FilterChip(selected = selectedFilter == LotStatus.BLOCKED, onClick = { selectedFilterName = LotStatus.BLOCKED.name }, label = { Text("Bloqueados") })
    }

    Spacer(modifier = Modifier.height(12.dp))

    if (lots.isEmpty()) {
      Card(modifier = Modifier.fillMaxWidth(), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("0 lotes en inventario", fontWeight = FontWeight.Bold, fontSize = 15.sp)
          Text("Crea un proyecto o importa tu archivo CSV desde Gobernanza para cargar tus manzanas y lotes reales.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
          ArActionButton(onClick = onCreateProject) { Text("Crear Proyecto / Lotes") }
        }
      }
    } else {
      LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(filteredLots, key = { it.id }) { lot ->
          LotCard(
            lot = lot,
            advisorMode = advisorMode,
            onQuoteClick = { onSelectLotForQuote(lot) },
            onChangeStatusClick = { lotToChangeStatusId = lot.id },
            onReserveClick = { onReserveLot(lot) },
            onSellClick = { onSellLot(lot) },
            onCancelReservationClick = { onCancelReservation(lot) },
            onContractClick = { onGenerateContract(lot) }
          )
        }
      }
    }
  }

  if (lotToChangeStatus != null) {
    AlertDialog(
      onDismissRequest = { lotToChangeStatusId = null },
      title = { Text("Actualizar Estado: ${lotToChangeStatus.blockNumber} ${lotToChangeStatus.lotNumber}") },
      text = {
        Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          LotStatus.entries.forEach { status ->
            ArOutlinedActionButton(
              onClick = {
                onUpdateStatus(lotToChangeStatus.id, status)
                lotToChangeStatusId = null
              },
              modifier = Modifier.fillMaxWidth()
            ) { Text(status.displayName) }
          }
        }
      },
      confirmButton = {
        TextButton(onClick = { lotToChangeStatusId = null }, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
      }
    )
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LotCard(
  lot: Lot,
  advisorMode: Boolean = false,
  onQuoteClick: () -> Unit,
  onChangeStatusClick: () -> Unit,
  onReserveClick: () -> Unit,
  onSellClick: () -> Unit = {},
  onCancelReservationClick: () -> Unit = {},
  onContractClick: () -> Unit
) {
  val statusColor = when (lot.status) {
    LotStatus.AVAILABLE -> LotAvailable
    LotStatus.RESERVED -> LotReserved
    LotStatus.PRE_RESERVED -> LotPreReserved
    LotStatus.SOLD -> LotSold
    LotStatus.BLOCKED -> LotBlocked
    LotStatus.IN_PROCESS -> LotInProcess
  }

  Card(
    modifier = Modifier.fillMaxWidth(),
    shape = RoundedCornerShape(12.dp),
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
  ) {
    Column(modifier = Modifier.padding(14.dp)) {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Text("${lot.blockNumber} • ${lot.lotNumber}", fontWeight = FontWeight.Bold, fontSize = 16.sp)
          Spacer(modifier = Modifier.width(8.dp))
          Surface(
            shape = RoundedCornerShape(6.dp),
            color = statusColor.copy(alpha = 0.15f),
            modifier = if (advisorMode) Modifier else Modifier.clickable { onChangeStatusClick() }
          ) {
            Text(lot.status.displayName, color = statusColor, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
          }
        }
        Text("${lot.areaM2} m²", fontWeight = FontWeight.Bold, fontSize = 14.sp)
      }
      if (lot.features.isNotBlank()) {
        Spacer(modifier = Modifier.height(6.dp))
        Text(lot.features, fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
      }
      Spacer(modifier = Modifier.height(8.dp))
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Column {
          Text("Precio Lista", fontSize = 10.sp, color = Color(0xFF64748B))
          Text(formatMoney(lot.listPrice), fontWeight = FontWeight.Bold, fontSize = 14.sp)
        }
        Column {
          Text("Contado (-10%)", fontSize = 10.sp, color = Color(0xFF64748B))
          Text(formatMoney(lot.cashPrice), fontWeight = FontWeight.Bold, fontSize = 14.sp, color = LotAvailable)
        }
        Column(horizontalAlignment = Alignment.End) {
          Text("Enganche (${lot.minDownPaymentPercentage.toInt()}%)", fontSize = 10.sp, color = Color(0xFF64748B))
          Text(formatMoney(lot.listPrice * (lot.minDownPaymentPercentage / 100.0)), fontSize = 12.sp)
        }
      }
      Spacer(modifier = Modifier.height(10.dp))
      FlowRow(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (lot.status == LotStatus.AVAILABLE) {
          ArActionButton(onClick = onReserveClick, colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
            Text("Apartar", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          }
          ArActionButton(onClick = onSellClick, colors = ButtonDefaults.buttonColors(containerColor = LotAvailable), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
            Text("Vender", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          }
        } else if (lot.status == LotStatus.RESERVED || lot.status == LotStatus.PRE_RESERVED) {
          ArActionButton(onClick = onSellClick, colors = ButtonDefaults.buttonColors(containerColor = LotAvailable), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
            Text("A Venta", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          }
          ArOutlinedActionButton(onClick = onCancelReservationClick, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
            Text("Liberar", color = LotSold, fontSize = 11.sp)
          }
        }
        ArActionButton(onClick = onQuoteClick, colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
          Text("Cotizar", fontSize = 11.sp)
        }
        ArOutlinedActionButton(onClick = onContractClick, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
          Text("Contrato", fontSize = 11.sp)
        }
      }
    }
  }
}

// -------------------------------------------------------------
// FINANCING CALCULATOR (CON CANDADO DE TASA PARA NO-ADMIN)
// -------------------------------------------------------------
@Composable
fun FinancingCalculatorContent(
  viewModel: MainViewModel,
  selectedLot: Lot?,
  canEditInterestRate: Boolean,
  onShareQuote: (Lot?, FinancingPlanResult) -> Unit
) {
  val price by viewModel.calculatorPrice.collectAsStateWithLifecycle()
  val downPaymentPct by viewModel.calculatorDownPaymentPct.collectAsStateWithLifecycle()
  val termMonths by viewModel.calculatorTermMonths.collectAsStateWithLifecycle()
  val annualRate by viewModel.calculatorAnnualRate.collectAsStateWithLifecycle()
  val discountAmount by viewModel.calculatorDiscount.collectAsStateWithLifecycle()
  val priorDeposits by viewModel.calculatorPriorDeposits.collectAsStateWithLifecycle()
  val frequency by viewModel.calculatorFrequency.collectAsStateWithLifecycle()
  val planResult by viewModel.financingResult.collectAsStateWithLifecycle()

  var priceInput by rememberSaveable { mutableStateOf(if (price > 0.0) price.toInt().toString() else "") }
  var rateInput by rememberSaveable { mutableStateOf(annualRate.toString()) }
  var clientNameInput by rememberSaveable { mutableStateOf("") }
  var clientPhoneInput by rememberSaveable { mutableStateOf("") }
  var discountInput by rememberSaveable { mutableStateOf(discountAmount.toInt().toString()) }
  var anticiposInput by rememberSaveable { mutableStateOf(priorDeposits.toInt().toString()) }
  var quoteSavedNotice by rememberSaveable { mutableStateOf(false) }

  Column(
    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp)
  ) {
    if (selectedLot != null) {
      Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = ArNavyDark)) {
        Row(modifier = Modifier.padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
          Column {
            Text("LOTE VINCULADO", color = ArAccentGold, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            Text("${selectedLot.blockNumber} ${selectedLot.lotNumber} (${selectedLot.areaM2} m²)", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
          }
          TextButton(onClick = { viewModel.clearSelectedLot() }) {
            Text("Desvincular", color = Color(0xFF94A3B8))
          }
        }
      }
    }

    Card(modifier = Modifier.fillMaxWidth(), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("PRECIO DEL TERRENO", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(formatMoney(price), fontWeight = FontWeight.Bold, fontSize = 22.sp, color = ArPrimaryBlue)
        OutlinedTextField(
          value = priceInput,
          onValueChange = {
            priceInput = it
            viewModel.updateCalculatorParams(price = it.toDoubleOrNull() ?: 0.0)
          },
          label = { Text("Precio de Lista Real ($ MXN)") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(
            value = discountInput,
            onValueChange = {
              discountInput = it
              viewModel.updateCalculatorParams(discountAmount = it.toDoubleOrNull() ?: 0.0)
            },
            label = { Text("Descuento ($)", fontSize = 11.sp) },
            modifier = Modifier.weight(1f),
            singleLine = true
          )
          OutlinedTextField(
            value = anticiposInput,
            onValueChange = {
              anticiposInput = it
              viewModel.updateCalculatorParams(priorDeposits = it.toDoubleOrNull() ?: 0.0)
            },
            label = { Text("Anticipos ($)", fontSize = 11.sp) },
            modifier = Modifier.weight(1f),
            singleLine = true
          )
        }
        OutlinedTextField(
          value = rateInput,
          onValueChange = {
            if (canEditInterestRate) {
              rateInput = it
              viewModel.updateCalculatorParams(annualRate = it.toDoubleOrNull() ?: 0.0)
            }
          },
          enabled = canEditInterestRate,
          leadingIcon = if (!canEditInterestRate) { { Icon(Icons.Default.Lock, contentDescription = null, modifier = Modifier.size(16.dp)) } } else null,
          label = { Text(if (canEditInterestRate) "Tasa Anual Ordinaria (%)" else "Tasa Anual (${annualRate}% — Bloqueada por Administración)") },
          modifier = Modifier.fillMaxWidth().testTag("calc_rate_input"),
          singleLine = true
        )
        if (planResult.authorizationWarning != null) {
          Text(planResult.authorizationWarning!!, color = LotReserved, fontSize = 11.sp)
        }
      }
    }

    Text("FRECUENCIA DE PAGOS", fontWeight = FontWeight.Bold, fontSize = 12.sp)
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      PaymentFrequency.entries.forEach { freq ->
        FilterChip(selected = frequency == freq, onClick = { viewModel.updateCalculatorParams(frequency = freq) }, label = { Text(freq.displayName, fontSize = 11.sp) })
      }
    }

    Text("PLAZO DE FINANCIAMIENTO", fontWeight = FontWeight.Bold, fontSize = 12.sp)
    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      FinancingEngine.STANDARD_PRESETS.forEach { preset ->
        val isSelected = termMonths == preset.termMonths
        Card(
          modifier = Modifier.clickable {
            val nextRate = if (canEditInterestRate) preset.annualRatePercentage else annualRate
            rateInput = nextRate.toString()
            viewModel.updateCalculatorParams(termMonths = preset.termMonths, annualRate = nextRate)
          },
          colors = CardDefaults.cardColors(containerColor = if (isSelected) ArPrimaryBlue else MaterialTheme.colorScheme.surface),
          shape = RoundedCornerShape(10.dp)
        ) {
          Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
            Text(preset.title, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = if (isSelected) Color.White else MaterialTheme.colorScheme.onSurface)
            Text(preset.badge, fontSize = 10.sp, color = if (isSelected) Color(0xFFE0F2FE) else MaterialTheme.colorScheme.secondary)
          }
        }
      }
    }

    Card(modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("ENGANCHE INICIAL", fontWeight = FontWeight.Bold, fontSize = 12.sp)
          Text("${downPaymentPct.toInt()}% = ${formatMoney(planResult.downPaymentAmount)}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = LotAvailable)
        }
        Slider(value = downPaymentPct.toFloat(), onValueChange = { viewModel.updateCalculatorParams(downPaymentPct = it.toDouble()) }, valueRange = 5f..50f, steps = 9)
      }
    }

    Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = ArNavyDark), shape = RoundedCornerShape(14.dp)) {
      Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("RESUMEN DE FINANCIAMIENTO (${planResult.frequency.displayName.uppercase()})", color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 11.sp)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("Cuota Fija (${planResult.frequency.displayName}):", color = Color.White, fontSize = 14.sp)
          Text(formatMoney(planResult.fixedMonthlyPayment), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("Precio Final:", color = Color(0xFF94A3B8), fontSize = 12.sp)
          Text(formatMoney(planResult.finalPrice), color = Color.White, fontSize = 12.sp)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("Saldo a Financiar:", color = Color(0xFF94A3B8), fontSize = 12.sp)
          Text(formatMoney(planResult.financedBalance), color = Color.White, fontSize = 12.sp)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("Total Interés Ordinario:", color = Color(0xFF94A3B8), fontSize = 12.sp)
          Text(formatMoney(planResult.totalInterest), color = Color.White, fontSize = 12.sp)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Text("Total a Pagar:", color = Color(0xFF94A3B8), fontSize = 12.sp)
          Text(formatMoney(planResult.totalAmountPaid), color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        }
      }
    }

    ArActionButton(
      enabled = price > 0.0,
      onClick = { onShareQuote(selectedLot, planResult) },
      modifier = Modifier.fillMaxWidth(),
      colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue)
    ) {
      Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp))
      Spacer(modifier = Modifier.width(6.dp))
      Text("Compartir Cotización")
    }

    Card(modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("GUARDAR EN BASE DE DATOS", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        OutlinedTextField(value = clientNameInput, onValueChange = { clientNameInput = it }, placeholder = { Text("Nombre del prospecto...") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(value = clientPhoneInput, onValueChange = { clientPhoneInput = it }, placeholder = { Text("Teléfono de contacto...") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        ArActionButton(
          enabled = price > 0.0,
          onClick = {
            viewModel.generateAndSaveQuote(clientNameInput, clientPhoneInput)
            quoteSavedNotice = true
            clientNameInput = ""
            clientPhoneInput = ""
          },
          modifier = Modifier.fillMaxWidth().testTag("btn_save_quote"),
          colors = ButtonDefaults.buttonColors(containerColor = ArNavyDark)
        ) {
          Icon(Icons.Default.Receipt, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(modifier = Modifier.width(8.dp))
          Text("Guardar Cotización")
        }

        AnimatedVisibility(visible = quoteSavedNotice) {
          Surface(shape = RoundedCornerShape(8.dp), color = LotAvailable.copy(alpha = 0.2f), modifier = Modifier.fillMaxWidth()) {
            Text("¡Cotización guardada exitosamente!", color = LotAvailable, fontSize = 12.sp, modifier = Modifier.padding(10.dp))
          }
        }
      }
    }
  }
}

// -------------------------------------------------------------
// CRM AVANZADO Y EXPEDIENTES CON CÁMARA / GPS / VOZ / FORMATO APERTURA
// -------------------------------------------------------------
@Composable
fun ClientsContent(
  clients: List<Client>,
  quotes: List<Quote>,
  reservations: List<Reservation>,
  attachmentsMap: Map<Long, List<ClientAttachment>>,
  gpsMap: Map<Long, String>,
  openFormat: AttachmentOpenFormat,
  canReassignAdvisor: Boolean,
  onChangeOpenFormat: (AttachmentOpenFormat) -> Unit,
  onAddAttachment: (Long, ClientAttachment) -> Unit,
  onGpsCaptured: (Long, String) -> Unit,
  onReassignAdvisor: (Long, String) -> Unit,
  onAddNewClient: () -> Unit
) {
  var reassignTargetClientId by rememberSaveable { mutableStateOf<Long?>(null) }

  Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
      Column(modifier = Modifier.weight(1f)) {
        Text("CRM Y EXPEDIENTES (${clients.size})", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text("Cámara, GPS, dictado por voz y selector de apertura", fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
      }
      ArActionButton(onClick = onAddNewClient, colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
        Icon(Icons.Default.PersonAdd, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Nuevo", fontSize = 11.sp)
      }
    }

    Spacer(modifier = Modifier.height(14.dp))

    if (clients.isEmpty()) {
      Card(modifier = Modifier.fillMaxWidth(), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("0 prospectos o clientes registrados", fontWeight = FontWeight.Bold, fontSize = 15.sp)
          Text("Registra un prospecto real para capturar identificaciones con cámara, dictar notas por voz o vincular su ubicación GPS.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
          ArActionButton(onClick = onAddNewClient) { Text("Registrar Prospecto") }
        }
      }
    } else {
      LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(clients, key = { it.id }) { client ->
          val clientQuotes = quotes.filter { it.clientId == client.id || it.clientName.contains(client.fullName, ignoreCase = true) }
          val clientReservations = reservations.filter { it.clientId == client.id }

          Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(client.fullName, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Surface(shape = RoundedCornerShape(6.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                  Text(client.status, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                }
              }

              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Tel: ${client.phone}", fontSize = 12.sp, color = MaterialTheme.colorScheme.secondary)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                  Text("Asesor: ${client.assignedAdvisor.ifBlank { "Sin asignar" }}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ArPrimaryBlue)
                  if (canReassignAdvisor) {
                    Text(
                      text = "Reasignar",
                      fontSize = 10.sp,
                      color = ArAccentGold,
                      fontWeight = FontWeight.Bold,
                      modifier = Modifier.clickable { reassignTargetClientId = client.id }
                    )
                  }
                }
              }

              if (client.identificationNumber.isNotBlank()) {
                Text("RFC/ID: ${client.identificationNumber}", fontSize = 11.sp, color = Color(0xFF64748B))
              }
              if (client.notes.isNotBlank()) {
                Text(client.notes, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
              }

              Row(
                modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(6.dp)).padding(8.dp),
                horizontalArrangement = Arrangement.SpaceBetween
              ) {
                Text("Cotizaciones: ${clientQuotes.size}", fontSize = 11.sp, fontWeight = FontWeight.Medium)
                Text("Apartados: ${clientReservations.size}", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = if (clientReservations.isNotEmpty()) LotReserved else Color.Gray)
              }

              ClientHardwareActionsBar(
                clientId = client.id,
                attachments = attachmentsMap[client.id].orEmpty(),
                gpsCoord = gpsMap[client.id],
                openFormat = openFormat,
                onChangeOpenFormat = onChangeOpenFormat,
                onAddAttachment = { att -> onAddAttachment(client.id, att) },
                onGpsCaptured = { coord -> onGpsCaptured(client.id, coord) },
                onVoiceResult = { spoken ->
                  onAddAttachment(
                    client.id,
                    ClientAttachment(
                      uriString = "text://voice-note",
                      title = "Nota de voz: ${spoken.take(28)}",
                      mimeType = "text/plain",
                      source = "VOICE"
                    )
                  )
                }
              )
            }
          }
        }
      }
    }
  }

  if (reassignTargetClientId != null) {
    var advisorName by rememberSaveable { mutableStateOf("") }
    AlertDialog(
      onDismissRequest = { reassignTargetClientId = null },
      title = { Text("Reasignar Asesor") },
      text = {
        OutlinedTextField(value = advisorName, onValueChange = { advisorName = it }, label = { Text("Nuevo Asesor Responsable") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
      },
      confirmButton = {
        ArActionButton(onClick = {
          if (advisorName.isNotBlank()) {
            onReassignAdvisor(reassignTargetClientId!!, advisorName)
            reassignTargetClientId = null
          }
        }) { Text("Confirmar") }
      },
      dismissButton = {
        TextButton(onClick = { reassignTargetClientId = null }, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
      }
    )
  }
}

// -------------------------------------------------------------
// COBRANZA Y COMISIONES (RADAR + VALIDACIÓN PREVIA DE RECIBOS)
// -------------------------------------------------------------
@Composable
fun BillingAndCommissionsContent(
  payments: List<Payment>,
  commissions: List<AdvisorCommission>,
  lots: List<Lot>,
  clients: List<Client>,
  paymentRadar: PaymentRadarSummary,
  manualReminders: List<ManualPaymentReminder>,
  currentAdvisorName: String,
  advisorMode: Boolean = false,
  lastSweepSummary: CollectionSweepSummary? = null,
  onRunSweepClick: () -> Unit = {},
  onOpenRestructuring: () -> Unit = {},
  onAddReminder: (String, String, String, Double) -> Unit,
  onToggleReminder: (String) -> Unit,
  onNewPaymentClick: () -> Unit,
  onPreviewPaymentReceipt: (Payment) -> Unit,
  onPreviewCommissionReceipt: (AdvisorCommission) -> Unit,
  onLiquidateCommission: (Long) -> Unit
) {
  var selectedTab by rememberSaveable { mutableIntStateOf(0) }
  if (advisorMode && selectedTab == 1) {
    selectedTab = 0
  }

  Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
      Column(modifier = Modifier.weight(1f)) {
        Text(if (advisorMode) "COBRANZA Y REESTRUCTURA" else "COBRANZA Y COMISIONES", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text(if (advisorMode) "Recibos validados y simulador de abono a capital" else "Recibos validados y liquidación de asesores", fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
      }
      ArActionButton(onClick = onNewPaymentClick, colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
        Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Cobrar", fontSize = 11.sp)
      }
    }

    Spacer(modifier = Modifier.height(8.dp))

    Row(
      modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalAlignment = Alignment.CenterVertically
    ) {
      ArOutlinedActionButton(
        onClick = onOpenRestructuring,
        modifier = Modifier.testTag("btn_open_debt_restructuring"),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
      ) {
        Icon(Icons.Default.Calculate, contentDescription = null, modifier = Modifier.size(14.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Reestructurar Deuda", fontSize = 11.sp)
      }
      ArOutlinedActionButton(
        onClick = onRunSweepClick,
        modifier = Modifier.testTag("btn_run_collection_sweep"),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
      ) {
        Icon(Icons.Default.Autorenew, contentDescription = null, modifier = Modifier.size(14.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Barrido Mora/Venc.", fontSize = 11.sp)
      }
      if (lastSweepSummary != null) {
        Surface(shape = RoundedCornerShape(8.dp), color = LotReserved.copy(alpha = 0.16f)) {
          Text(
            text = "Mora: ${lastSweepSummary.overdueCount} (${formatMoney(lastSweepSummary.totalMoratory)}) · Lib: ${lastSweepSummary.releasedReservationsCount}",
            fontSize = 10.sp,
            color = LotReserved,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
          )
        }
      }
    }

    Spacer(modifier = Modifier.height(10.dp))

    TabRow(selectedTabIndex = if (advisorMode && selectedTab == 2) 1 else selectedTab) {
      Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Recibos (${payments.size})", fontSize = 11.sp) })
      if (!advisorMode) {
        Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("Comisiones (${commissions.size})", fontSize = 11.sp) })
      }
      Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text("Radar", fontSize = 11.sp) })
    }

    Spacer(modifier = Modifier.height(10.dp))

    when (selectedTab) {
      0 -> {
        if (payments.isEmpty()) {
          Card(modifier = Modifier.fillMaxWidth(), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Text("0 cobros registrados ($0.00)", fontWeight = FontWeight.Bold, fontSize = 14.sp)
              Text("Registra un apartado o cobro real para emitir recibos inmutables con validación previa.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
          }
        } else {
          LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(payments, key = { it.id }) { payment ->
              Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(payment.receiptFolio, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = ArPrimaryBlue)
                    Surface(shape = RoundedCornerShape(6.dp), color = LotAvailable.copy(alpha = 0.15f)) {
                      Text(payment.paymentConcept, color = LotAvailable, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                    }
                  }
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Monto: ${formatMoney(payment.amountPaid)}", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = LotAvailable)
                    Text(payment.paymentMethod, fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
                  }
                  if (payment.transactionReference.isNotBlank()) {
                    Text("Referencia: ${payment.transactionReference}", fontSize = 11.sp, color = Color(0xFF64748B))
                  }
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    ArOutlinedActionButton(
                      onClick = { onPreviewPaymentReceipt(payment) },
                      contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                    ) {
                      Icon(Icons.Default.Receipt, contentDescription = null, modifier = Modifier.size(14.dp))
                      Spacer(modifier = Modifier.width(4.dp))
                      Text("Validar y Emitir Recibo", fontSize = 10.sp)
                    }
                  }
                }
              }
            }
          }
        }
      }
      1 -> {
        val totalEarned = commissions.sumOf { it.commissionEarned }
        val totalPending = commissions.filter { it.status == "PENDIENTE" }.sumOf { it.commissionEarned }

        Column(modifier = Modifier.fillMaxSize()) {
          Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = ArNavyDark)) {
            Row(modifier = Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
              Column {
                Text("Usuario Activo", color = Color(0xFF94A3B8), fontSize = 11.sp)
                Text(currentAdvisorName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
              }
              Column(horizontalAlignment = Alignment.End) {
                Text("Comisiones Acumuladas", color = Color(0xFF94A3B8), fontSize = 11.sp)
                Text(formatMoney(totalEarned), color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Text("Por Liquidar: ${formatMoney(totalPending)}", color = LotReserved, fontSize = 11.sp)
              }
            }
          }
          Spacer(modifier = Modifier.height(10.dp))
          if (commissions.isEmpty()) {
            Text("0 comisiones generadas aún.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
          } else {
            LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
              items(commissions, key = { it.id }) { com ->
                Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(10.dp)) {
                  Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                      Column(modifier = Modifier.weight(1f)) {
                        Text(com.commissionFolio, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        Text("${com.concept} • ${com.lotDescription}", fontSize = 12.sp)
                        Text("Asesor: ${com.advisorName} · Cliente: ${com.clientName}", fontSize = 11.sp, color = Color(0xFF64748B))
                      }
                      Text(formatMoney(com.commissionEarned), fontWeight = FontWeight.Bold, fontSize = 14.sp, color = ArAccentGold)
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                      ArOutlinedActionButton(
                        onClick = { onPreviewCommissionReceipt(com) },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                      ) { Text("Recibo Comisión", fontSize = 10.sp) }
                      if (com.status == "PENDIENTE") {
                        ArActionButton(
                          onClick = { onLiquidateCommission(com.id) },
                          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                        ) { Text("Liquidar", fontSize = 10.sp) }
                      } else {
                        Surface(shape = RoundedCornerShape(4.dp), color = LotAvailable.copy(alpha = 0.2f)) {
                          Text("LIQUIDADA", color = LotAvailable, fontSize = 9.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp))
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      else -> {
        Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
          PaymentAndProspectRadarCard(
            radar = paymentRadar,
            manualReminders = manualReminders,
            onAddReminder = onAddReminder,
            onToggleReminderDone = onToggleReminder
          )
        }
      }
    }
  }
}

// -------------------------------------------------------------
// ASISTENTE AR AI DIALOG
// -------------------------------------------------------------
@Composable
fun AiAssistantDialog(
  messages: List<ArAiAssistant.AiMessage>,
  isLoading: Boolean,
  onDismiss: () -> Unit,
  onSendPrompt: (String, Boolean) -> Unit
) {
  var promptInput by rememberSaveable { mutableStateOf("") }
  var pendingHumanPrompt by rememberSaveable { mutableStateOf<String?>(null) }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = ArAccentGold, modifier = Modifier.size(22.dp))
          Spacer(modifier = Modifier.width(8.dp))
          Text("Asistente AR AI", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
        IconButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
          Icon(Icons.Default.Close, contentDescription = "Cerrar", tint = Color.Gray)
        }
      }
    },
    text = {
      Column(modifier = Modifier.fillMaxWidth().heightIn(min = 200.dp, max = 340.dp), verticalArrangement = Arrangement.SpaceBetween) {
        Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          FilterChip(selected = false, enabled = !isLoading, onClick = { onSendPrompt("¿Cuántos lotes disponibles quedan en la Manzana A?", false) }, label = { Text("Lotes Manzana A", fontSize = 10.sp) })
          FilterChip(selected = false, enabled = !isLoading, onClick = { onSendPrompt("¿Cuál es el total vendido y la cobranza recibida?", false) }, label = { Text("Ventas y Cobranza", fontSize = 10.sp) })
          FilterChip(selected = false, enabled = !isLoading, onClick = { onSendPrompt("¿Cuál es el lote más económico disponible?", false) }, label = { Text("Lote accesible", fontSize = 10.sp) })
          FilterChip(selected = false, enabled = !isLoading, onClick = { onSendPrompt("¿Cómo van las comisiones?", false) }, label = { Text("Comisiones", fontSize = 10.sp) })
        }

        Spacer(modifier = Modifier.height(8.dp))

        LazyColumn(modifier = Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          items(messages) { msg ->
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = if (msg.isUser) Alignment.CenterEnd else Alignment.CenterStart) {
              Card(colors = CardDefaults.cardColors(containerColor = if (msg.isUser) ArPrimaryBlue else Color(0xFF1E293B)), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth(0.92f)) {
                Column(modifier = Modifier.padding(10.dp)) {
                  Text(text = msg.text, color = Color.White, fontSize = 12.sp, lineHeight = 17.sp)
                  if (msg.requiresConfirmation && pendingHumanPrompt != null) {
                    Spacer(modifier = Modifier.height(6.dp))
                    ArActionButton(
                      isLoading = isLoading,
                      onClick = {
                        val p = pendingHumanPrompt!!
                        pendingHumanPrompt = null
                        onSendPrompt(p, true)
                      },
                      colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold)
                    ) {
                      Text("Confirmar Revisión Humana", color = ArNavyDark, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                  }
                }
              }
            }
          }
        }

        Spacer(modifier = Modifier.height(8.dp))

        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          OutlinedTextField(
            value = promptInput,
            onValueChange = { promptInput = it },
            placeholder = { Text("Pregunta sobre inventario real...", fontSize = 11.sp) },
            modifier = Modifier.weight(1f),
            singleLine = true
          )
          VoiceMicIconButton(
            prompt = "Dictar consulta para AR AI",
            onResult = { spoken -> promptInput = if (promptInput.isBlank()) spoken else "$promptInput $spoken" }
          )
          IconButton(
            enabled = !isLoading,
            onClick = {
              if (promptInput.isNotBlank() && !isLoading) {
                if (ArAiAssistant.isMutationPrompt(promptInput)) pendingHumanPrompt = promptInput
                onSendPrompt(promptInput, false)
                promptInput = ""
              }
            },
            modifier = Modifier.minimumInteractiveComponentSize().background(ArPrimaryBlue, CircleShape)
          ) {
            if (isLoading) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
            else Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Enviar", tint = Color.White, modifier = Modifier.size(18.dp))
          }
        }
      }
    },
    confirmButton = {}
  )
}

// -------------------------------------------------------------
// DIALOGS (SIN DEFAULTS FICTICIOS)
// -------------------------------------------------------------
@Composable
fun FormalReservationDialog(
  lot: Lot,
  clients: List<Client>,
  defaultAdvisor: String,
  onDismiss: () -> Unit,
  onConfirmReservation: (clientId: Long, deposit: Double, advisor: String, method: String, ref: String, notes: String, validityDays: Int, onFinished: () -> Unit) -> Unit
) {
  var selectedClientId by rememberSaveable { mutableStateOf(clients.firstOrNull()?.id ?: 0L) }
  var depositInput by rememberSaveable { mutableStateOf("10000") }
  var validityDays by rememberSaveable { mutableIntStateOf(15) }
  var advisorInput by rememberSaveable { mutableStateOf(defaultAdvisor) }
  var paymentMethodInput by rememberSaveable { mutableStateOf("TRANSFERENCIA") }
  var referenceInput by rememberSaveable { mutableStateOf("") }
  var notesInput by rememberSaveable { mutableStateOf("") }
  var errorMessage by rememberSaveable { mutableStateOf<String?>(null) }
  var isSubmitting by rememberSaveable { mutableStateOf(false) }

  AlertDialog(
    onDismissRequest = { if (!isSubmitting) onDismiss() },
    title = { Text("Formalizar Apartado de Lote") },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Card(colors = CardDefaults.cardColors(containerColor = ArNavyDark), modifier = Modifier.fillMaxWidth()) {
          Column(modifier = Modifier.padding(12.dp)) {
            Text("${lot.blockNumber} • ${lot.lotNumber}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Text("Superficie: ${lot.areaM2} m² • Lista: ${formatMoney(lot.listPrice)}", color = Color(0xFF94A3B8), fontSize = 12.sp)
            Text("Depósito Mínimo: $10,000.00 MXN", color = ArAccentGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
          }
        }
        Text("Vigencia del Apartado:", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          FilterChip(
            selected = validityDays == 7,
            onClick = { validityDays = 7 },
            label = { Text("7 días naturales", fontSize = 11.sp) },
            modifier = Modifier.testTag("chip_validity_7")
          )
          FilterChip(
            selected = validityDays == 15,
            onClick = { validityDays = 15 },
            label = { Text("15 días naturales", fontSize = 11.sp) },
            modifier = Modifier.testTag("chip_validity_15")
          )
        }
        Text("Seleccionar Cliente:", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        clients.forEach { client ->
          Row(modifier = Modifier.fillMaxWidth().clickable { selectedClientId = client.id }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.size(16.dp).clip(CircleShape).border(2.dp, if (selectedClientId == client.id) ArPrimaryBlue else Color.Gray, CircleShape).background(if (selectedClientId == client.id) ArPrimaryBlue else Color.Transparent))
            Spacer(modifier = Modifier.width(8.dp))
            Text(client.fullName, fontSize = 13.sp)
          }
        }
        OutlinedTextField(value = depositInput, onValueChange = { depositInput = it }, label = { Text("Monto del Depósito ($ MXN)") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(value = advisorInput, onValueChange = { advisorInput = it }, label = { Text("Asesor Responsable") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(value = paymentMethodInput, onValueChange = { paymentMethodInput = it }, label = { Text("Método de Pago") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedTextField(value = referenceInput, onValueChange = { referenceInput = it }, label = { Text("Referencia / Folio SPEI") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          OutlinedTextField(value = notesInput, onValueChange = { notesInput = it }, label = { Text("Notas de apartado") }, modifier = Modifier.weight(1f))
          VoiceMicIconButton(
            prompt = "Dictar nota de apartado",
            onResult = { spoken -> notesInput = if (notesInput.isBlank()) spoken else "$notesInput $spoken" }
          )
        }
        if (errorMessage != null) Text(errorMessage!!, color = LotSold, fontSize = 12.sp)
      }
    },
    confirmButton = {
      ArActionButton(
        isLoading = isSubmitting,
        onClick = {
          val deposit = depositInput.toDoubleOrNull() ?: 0.0
          if (selectedClientId <= 0L) {
            errorMessage = "Selecciona un cliente válido."
          } else if (deposit < 10000.0) {
            errorMessage = "El monto mínimo de apartado es de $10,000.00 MXN."
          } else {
            isSubmitting = true
            onConfirmReservation(selectedClientId, deposit, advisorInput, paymentMethodInput, referenceInput, notesInput, validityDays) { isSubmitting = false }
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold)
      ) { Text(if (isSubmitting) "Procesando..." else "Confirmar (${validityDays}d)", color = ArNavyDark, fontWeight = FontWeight.Bold) }
    },
    dismissButton = {
      TextButton(enabled = !isSubmitting, onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
    }
  )
}

@Composable
fun NewPaymentDialog(
  lots: List<Lot>,
  clients: List<Client>,
  defaultAdvisor: String,
  onDismiss: () -> Unit,
  onConfirm: (lotId: Long, clientId: Long, amount: Double, concept: String, method: String, ref: String, advisor: String, notes: String, onFinished: () -> Unit) -> Unit
) {
  var selectedLotId by rememberSaveable { mutableStateOf(lots.firstOrNull()?.id ?: 0L) }
  var selectedClientId by rememberSaveable { mutableStateOf(clients.firstOrNull()?.id ?: 0L) }
  var amountInput by rememberSaveable { mutableStateOf("") }
  var conceptInput by rememberSaveable { mutableStateOf("MENSUALIDAD") }
  var methodInput by rememberSaveable { mutableStateOf("TRANSFERENCIA") }
  var referenceInput by rememberSaveable { mutableStateOf("") }
  var advisorInput by rememberSaveable { mutableStateOf(defaultAdvisor) }
  var isSubmitting by rememberSaveable { mutableStateOf(false) }

  AlertDialog(
    onDismissRequest = { if (!isSubmitting) onDismiss() },
    title = { Text("Registrar Recibo de Cobranza") },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Lote:", fontWeight = FontWeight.Bold, fontSize = 11.sp)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          lots.forEach { l ->
            FilterChip(selected = selectedLotId == l.id, onClick = { selectedLotId = l.id }, label = { Text("${l.blockNumber} ${l.lotNumber}", fontSize = 10.sp) })
          }
        }
        Text("Cliente:", fontWeight = FontWeight.Bold, fontSize = 11.sp)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          clients.forEach { c ->
            FilterChip(selected = selectedClientId == c.id, onClick = { selectedClientId = c.id }, label = { Text(c.fullName, fontSize = 10.sp) })
          }
        }
        OutlinedTextField(value = amountInput, onValueChange = { amountInput = it }, label = { Text("Monto a Cobrar ($ MXN)") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = conceptInput, onValueChange = { conceptInput = it }, label = { Text("Concepto (MENSUALIDAD / ABONO_CAPITAL)") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = methodInput, onValueChange = { methodInput = it }, label = { Text("Método de Pago") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = referenceInput, onValueChange = { referenceInput = it }, label = { Text("Referencia Bancaria") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = advisorInput, onValueChange = { advisorInput = it }, label = { Text("Asesor Comercial") }, modifier = Modifier.fillMaxWidth())
      }
    },
    confirmButton = {
      ArActionButton(
        isLoading = isSubmitting,
        onClick = {
          val amount = amountInput.toDoubleOrNull() ?: 0.0
          if (amount > 0.0 && selectedLotId > 0L && selectedClientId > 0L) {
            isSubmitting = true
            onConfirm(selectedLotId, selectedClientId, amount, conceptInput, methodInput, referenceInput, advisorInput, "") { isSubmitting = false }
          }
        }
      ) { Text(if (isSubmitting) "Procesando..." else "Emitir Recibo Inmutable") }
    },
    dismissButton = {
      TextButton(enabled = !isSubmitting, onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
    }
  )
}

@Composable
fun NewClientDialog(
  defaultAdvisor: String,
  onDismiss: () -> Unit,
  onConfirm: (name: String, phone: String, email: String, rfc: String, address: String, notes: String, advisor: String) -> Unit
) {
  var name by rememberSaveable { mutableStateOf("") }
  var phone by rememberSaveable { mutableStateOf("") }
  var email by rememberSaveable { mutableStateOf("") }
  var rfc by rememberSaveable { mutableStateOf("") }
  var address by rememberSaveable { mutableStateOf("") }
  var notes by rememberSaveable { mutableStateOf("") }
  var advisor by rememberSaveable { mutableStateOf(defaultAdvisor) }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("Nuevo Prospecto / Cliente CRM") },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Nombre Completo") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Teléfono de Contacto") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Correo Electrónico") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = rfc, onValueChange = { rfc = it }, label = { Text("RFC o CURP") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = advisor, onValueChange = { advisor = it }, label = { Text("Asesor Asignado") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = address, onValueChange = { address = it }, label = { Text("Dirección") }, modifier = Modifier.fillMaxWidth())
        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Notas") }, modifier = Modifier.weight(1f))
          VoiceMicIconButton(
            prompt = "Dictar notas del cliente",
            onResult = { spoken -> notes = if (notes.isBlank()) spoken else "$notes $spoken" }
          )
        }
      }
    },
    confirmButton = {
      ArActionButton(
        onClick = {
          if (name.isNotBlank() && phone.isNotBlank()) {
            onConfirm(name, phone, email, rfc, address, notes, advisor)
          }
        }
      ) { Text("Guardar Prospecto") }
    },
    dismissButton = {
      TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
    }
  )
}

@Composable
fun FormalSaleDialog(
  lot: Lot,
  clients: List<Client>,
  reservations: List<Reservation>,
  canEditInterestRate: Boolean,
  onDismiss: () -> Unit,
  onConfirmSale: (clientId: Long, downPct: Double, termCount: Int, annualRate: Double, freq: PaymentFrequency, discount: Double, onFinished: () -> Unit) -> Unit
) {
  val activeRes = reservations.firstOrNull { it.lotId == lot.id && it.status == "ACTIVA" }
  var selectedClientId by rememberSaveable { mutableStateOf(activeRes?.clientId ?: clients.firstOrNull()?.id ?: 0L) }
  var downPctInput by rememberSaveable { mutableStateOf("20") }
  var termInput by rememberSaveable { mutableStateOf("36") }
  var rateInput by rememberSaveable { mutableStateOf("6") }
  var discountInput by rememberSaveable { mutableStateOf("0") }
  var selectedFreqName by rememberSaveable { mutableStateOf(PaymentFrequency.MENSUAL.name) }
  var isSubmitting by rememberSaveable { mutableStateOf(false) }

  val selectedFreq = PaymentFrequency.entries.firstOrNull { it.name == selectedFreqName } ?: PaymentFrequency.MENSUAL

  AlertDialog(
    onDismissRequest = { if (!isSubmitting) onDismiss() },
    title = { Text("Formalizar Venta — ${lot.blockNumber} ${lot.lotNumber}") },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (activeRes != null) {
          Surface(color = LotReserved.copy(alpha = 0.15f), shape = RoundedCornerShape(8.dp)) {
            Text(
              "Apartado activo de ${activeRes.clientName} (Anticipo: ${formatMoney(activeRes.depositAmount)}). Solo ese titular puede convertirlo.",
              color = LotReserved,
              fontSize = 11.sp,
              modifier = Modifier.padding(8.dp)
            )
          }
        }
        Text("Cliente Comprador:", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        clients.forEach { client ->
          Row(modifier = Modifier.fillMaxWidth().clickable { selectedClientId = client.id }.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.size(14.dp).clip(CircleShape).border(2.dp, if (selectedClientId == client.id) ArPrimaryBlue else Color.Gray, CircleShape).background(if (selectedClientId == client.id) ArPrimaryBlue else Color.Transparent))
            Spacer(modifier = Modifier.width(8.dp))
            Text(client.fullName, fontSize = 12.sp)
          }
        }
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          PaymentFrequency.entries.forEach { freq ->
            FilterChip(selected = selectedFreq == freq, onClick = { selectedFreqName = freq.name }, label = { Text(freq.displayName, fontSize = 10.sp) })
          }
        }
        OutlinedTextField(value = downPctInput, onValueChange = { downPctInput = it }, label = { Text("Enganche (%)") }, singleLine = true)
        OutlinedTextField(value = termInput, onValueChange = { termInput = it }, label = { Text("Número de cuotas") }, singleLine = true)
        OutlinedTextField(
          value = rateInput,
          onValueChange = { if (canEditInterestRate) rateInput = it },
          enabled = canEditInterestRate,
          label = { Text(if (canEditInterestRate) "Tasa Anual (%)" else "Tasa Anual (${rateInput}% - Solo Admin)") },
          singleLine = true
        )
        OutlinedTextField(value = discountInput, onValueChange = { discountInput = it }, label = { Text("Descuento ($ MXN)") }, singleLine = true)
      }
    },
    confirmButton = {
      ArActionButton(
        isLoading = isSubmitting,
        onClick = {
          if (selectedClientId > 0L) {
            isSubmitting = true
            onConfirmSale(
              selectedClientId,
              downPctInput.toDoubleOrNull() ?: 20.0,
              termInput.toIntOrNull() ?: 36,
              rateInput.toDoubleOrNull() ?: 6.0,
              selectedFreq,
              discountInput.toDoubleOrNull() ?: 0.0
            ) { isSubmitting = false }
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = LotAvailable)
      ) { Text(if (isSubmitting) "Procesando..." else "Confirmar Venta", color = ArNavyDark, fontWeight = FontWeight.Bold) }
    },
    dismissButton = {
      TextButton(enabled = !isSubmitting, onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cancelar") }
    }
  )
}

@Composable
fun CancelReservationReasonDialog(
  lot: Lot,
  onDismiss: () -> Unit,
  onConfirmCancel: (String, onFinished: () -> Unit) -> Unit
) {
  var reason by rememberSaveable { mutableStateOf("") }
  var error by rememberSaveable { mutableStateOf<String?>(null) }
  var isSubmitting by rememberSaveable { mutableStateOf(false) }

  AlertDialog(
    onDismissRequest = { if (!isSubmitting) onDismiss() },
    title = { Text("Cancelar Apartado — ${lot.blockNumber} ${lot.lotNumber}") },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Esta acción conserva el registro histórico como CANCELADA y libera el lote a DISPONIBLE.", fontSize = 12.sp)
        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          OutlinedTextField(value = reason, onValueChange = { reason = it; error = null }, label = { Text("Motivo obligatorio (mín. 5 caracteres)") }, modifier = Modifier.weight(1f))
          VoiceMicIconButton(
            prompt = "Dictar motivo de cancelación",
            onResult = { spoken -> reason = if (reason.isBlank()) spoken else "$reason $spoken"; error = null }
          )
        }
        if (error != null) Text(error!!, color = LotSold, fontSize = 11.sp)
      }
    },
    confirmButton = {
      ArActionButton(
        isLoading = isSubmitting,
        onClick = {
          if (reason.trim().length < 5) {
            error = "Ingresa un motivo claro de al menos 5 caracteres."
          } else {
            isSubmitting = true
            onConfirmCancel(reason.trim()) { isSubmitting = false }
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = LotSold)
      ) { Text(if (isSubmitting) "Procesando..." else "Confirmar Liberación", color = Color.White, fontWeight = FontWeight.Bold) }
    },
    dismissButton = {
      TextButton(enabled = !isSubmitting, onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
    }
  )
}

@Composable
fun NotificationsInboxDialog(
  notifications: List<AppAlertNotification>,
  onDismiss: () -> Unit,
  onMarkAllRead: () -> Unit,
  onRunSweep: () -> Unit
) {
  AlertDialog(
    onDismissRequest = onDismiss,
    title = {
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text("Centro de Alertas (${notifications.size})", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        IconButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) {
          Icon(Icons.Default.Close, contentDescription = "Cerrar")
        }
      }
    },
    text = {
      Column(modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          ArOutlinedActionButton(onClick = onRunSweep, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)) {
            Text("Barrido Mora/Venc.", fontSize = 11.sp)
          }
          ArOutlinedActionButton(onClick = onMarkAllRead, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)) {
            Text("Marcar leídas", fontSize = 11.sp)
          }
        }
        if (notifications.isEmpty()) {
          Text("Sin notificaciones operativas recientes.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
          LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(notifications, key = { it.id }) { alert ->
              val tone = when (alert.severity) {
                "CRITICAL" -> LotSold
                "WARNING" -> LotReserved
                "SUCCESS" -> LotAvailable
                else -> ArPrimaryBlue
              }
              Surface(
                shape = RoundedCornerShape(10.dp),
                color = tone.copy(alpha = if (alert.isRead) 0.08f else 0.16f),
                border = BorderStroke(1.dp, tone.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth()
              ) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                  Text(alert.title, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = tone)
                  Text(alert.message, fontSize = 11.sp)
                }
              }
            }
          }
        }
      }
    },
    confirmButton = {
      ArActionButton(onClick = onDismiss) { Text("Cerrar") }
    }
  )
}

@Composable
fun SyncConflictResolutionDialog(
  conflicts: List<SyncConflictRecord>,
  onDismiss: () -> Unit,
  onResolve: (conflictId: String, keepLocal: Boolean) -> Unit
) {
  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("Conflictos de Sincronización (${conflicts.size})", fontWeight = FontWeight.Bold, fontSize = 16.sp) },
    text = {
      Column(modifier = Modifier.fillMaxWidth().heightIn(max = 380.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (conflicts.isEmpty()) {
          Text("No hay conflictos pendientes entre cambios offline y nube.", fontSize = 12.sp)
        } else {
          Text("Compara ambos registros antes de decidir. Si aceptas la nube, el prospecto local desplazado se conserva en CRM para seguimiento.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
          LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(conflicts, key = { it.id }) { conflict ->
              Card(shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, LotReserved.copy(alpha = 0.5f))) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                  Text("Lote ${conflict.lotLabel}", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(modifier = Modifier.weight(1f), color = ArPrimaryBlue.copy(alpha = 0.12f), shape = RoundedCornerShape(8.dp)) {
                      Column(modifier = Modifier.padding(8.dp)) {
                        Text("LOCAL (Offline)", fontWeight = FontWeight.Bold, fontSize = 10.sp, color = ArPrimaryBlue)
                        Text("Estado: ${conflict.localStatus}", fontSize = 11.sp)
                        if (conflict.localClientHint.isNotBlank()) {
                          Text(conflict.localClientHint, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                      }
                    }
                    Surface(modifier = Modifier.weight(1f), color = LotReserved.copy(alpha = 0.12f), shape = RoundedCornerShape(8.dp)) {
                      Column(modifier = Modifier.padding(8.dp)) {
                        Text("NUBE (Remoto)", fontWeight = FontWeight.Bold, fontSize = 10.sp, color = LotReserved)
                        Text("Estado: ${conflict.cloudStatus}", fontSize = 11.sp)
                        if (conflict.cloudUpdatedAt.isNotBlank()) {
                          Text(conflict.cloudUpdatedAt.take(19), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                      }
                    }
                  }
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ArActionButton(
                      onClick = { onResolve(conflict.id, true) },
                      modifier = Modifier.weight(1f),
                      contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                    ) { Text("Conservar Local", fontSize = 10.sp) }
                    ArOutlinedActionButton(
                      onClick = { onResolve(conflict.id, false) },
                      modifier = Modifier.weight(1f),
                      contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                    ) { Text("Aceptar Nube", fontSize = 10.sp) }
                  }
                }
              }
            }
          }
        }
      }
    },
    confirmButton = {
      TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
    }
  )
}

@Composable
fun DebtRestructuringSimulatorDialog(
  lots: List<Lot>,
  clients: List<Client>,
  onDismiss: () -> Unit,
  onApplyRestructuring: (lotId: Long, clientId: Long, result: DebtRestructuringResult) -> Unit,
  onPreviewAgreementPdf: (lotLabel: String, clientName: String, result: DebtRestructuringResult) -> Unit
) {
  var selectedLotId by rememberSaveable { mutableStateOf(lots.firstOrNull()?.id ?: 0L) }
  var selectedClientId by rememberSaveable { mutableStateOf(clients.firstOrNull()?.id ?: 0L) }
  var balanceInput by rememberSaveable { mutableStateOf("180000") }
  var moratoryInput by rememberSaveable { mutableStateOf("0") }
  var prepayInput by rememberSaveable { mutableStateOf("20000") }
  var termInput by rememberSaveable { mutableStateOf("24") }
  var rateInput by rememberSaveable { mutableStateOf("6") }
  var freqName by rememberSaveable { mutableStateOf(PaymentFrequency.MENSUAL.name) }
  var modeName by rememberSaveable { mutableStateOf(DebtRestructuringMode.REDUCE_PAYMENT.name) }

  val freq = PaymentFrequency.entries.firstOrNull { it.name == freqName } ?: PaymentFrequency.MENSUAL
  val mode = DebtRestructuringMode.entries.firstOrNull { it.name == modeName } ?: DebtRestructuringMode.REDUCE_PAYMENT

  val result = FinancingEngine.calculateDebtRestructuring(
    principalBalance = (balanceInput.toDoubleOrNull() ?: 0.0).coerceAtLeast(0.0),
    overdueMoratory = (moratoryInput.toDoubleOrNull() ?: 0.0).coerceAtLeast(0.0),
    capitalPrepayment = (prepayInput.toDoubleOrNull() ?: 0.0).coerceAtLeast(0.0),
    remainingTermCount = (termInput.toIntOrNull() ?: 12).coerceAtLeast(1),
    annualRate = (rateInput.toDoubleOrNull() ?: 0.0).coerceAtLeast(0.0),
    frequency = freq,
    mode = mode
  )

  val selectedLot = lots.firstOrNull { it.id == selectedLotId }
  val selectedClient = clients.firstOrNull { it.id == selectedClientId }
  val lotLabel = selectedLot?.let { "${it.blockNumber} ${it.lotNumber}" } ?: "Lote General"
  val clientName = selectedClient?.fullName ?: "Cliente Titular"

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("Simulador de Reestructura y Abono a Capital", fontWeight = FontWeight.Bold, fontSize = 15.sp) },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (lots.isNotEmpty()) {
          Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            lots.forEach { l ->
              FilterChip(selected = selectedLotId == l.id, onClick = { selectedLotId = l.id }, label = { Text("${l.blockNumber} ${l.lotNumber}", fontSize = 10.sp) })
            }
          }
        }
        if (clients.isNotEmpty()) {
          Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            clients.forEach { c ->
              FilterChip(selected = selectedClientId == c.id, onClick = { selectedClientId = c.id }, label = { Text(c.fullName, fontSize = 10.sp) })
            }
          }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          FilterChip(
            selected = mode == DebtRestructuringMode.REDUCE_PAYMENT,
            onClick = { modeName = DebtRestructuringMode.REDUCE_PAYMENT.name },
            label = { Text("Reducir Cuota", fontSize = 11.sp) }
          )
          FilterChip(
            selected = mode == DebtRestructuringMode.REDUCE_TERM,
            onClick = { modeName = DebtRestructuringMode.REDUCE_TERM.name },
            label = { Text("Reducir Plazo", fontSize = 11.sp) }
          )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = balanceInput, onValueChange = { balanceInput = it }, label = { Text("Saldo Insoluto ($)") }, modifier = Modifier.weight(1f), singleLine = true)
          OutlinedTextField(value = prepayInput, onValueChange = { prepayInput = it }, label = { Text("Abono Capital ($)") }, modifier = Modifier.weight(1f), singleLine = true)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = moratoryInput, onValueChange = { moratoryInput = it }, label = { Text("Moratorios ($)") }, modifier = Modifier.weight(1f), singleLine = true)
          OutlinedTextField(value = termInput, onValueChange = { termInput = it }, label = { Text("Plazo Restante") }, modifier = Modifier.weight(1f), singleLine = true)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedTextField(value = rateInput, onValueChange = { rateInput = it }, label = { Text("Tasa Anual (%)") }, modifier = Modifier.weight(1f), singleLine = true)
          Row(modifier = Modifier.weight(1f).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            PaymentFrequency.entries.forEach { f ->
              FilterChip(selected = freq == f, onClick = { freqName = f.name }, label = { Text(f.displayName, fontSize = 9.sp) })
            }
          }
        }

        Surface(shape = RoundedCornerShape(10.dp), color = ArNavyDark, modifier = Modifier.fillMaxWidth()) {
          Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("RESULTADO DE REESTRUCTURA", color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 10.sp)
            Text("Nuevo Saldo: ${formatMoney(result.newFinancedBalance)}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text("Cuota: ${formatMoney(result.previousInstallment)} → ${formatMoney(result.newInstallment)}", color = LotAvailable, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Text("Plazo: ${result.previousTermCount} → ${result.newTermCount} cuotas (${result.frequency.displayName})", color = Color(0xFF94A3B8), fontSize = 11.sp)
          }
        }
      }
    },
    confirmButton = {
      Column(verticalArrangement = Arrangement.spacedBy(6.dp), horizontalAlignment = Alignment.End) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          ArOutlinedActionButton(
            onClick = { onPreviewAgreementPdf(lotLabel, clientName, result) },
            modifier = Modifier.testTag("btn_preview_modification_agreement"),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
          ) { Text("Convenio PDF / Firmas", fontSize = 11.sp) }
          ArActionButton(
            onClick = {
              if (selectedLotId > 0L && selectedClientId > 0L) {
                onApplyRestructuring(selectedLotId, selectedClientId, result)
              }
            },
            modifier = Modifier.testTag("btn_apply_restructuring"),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
          ) { Text("Aplicar", fontSize = 11.sp) }
        }
      }
    },
    dismissButton = {
      TextButton(onClick = onDismiss, modifier = Modifier.minimumInteractiveComponentSize()) { Text("Cerrar") }
    }
  )
}
