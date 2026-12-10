package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Payment
import com.example.data.model.PaymentFrequency
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.data.repository.CloudSyncState
import com.example.domain.ai.ArAiAssistant
import com.example.domain.calculator.FinancingEngine
import com.example.domain.docs.DocumentGenerator
import com.example.domain.security.ErpAction
import com.example.domain.security.ErpModule
import com.example.domain.security.ErpRole
import com.example.ui.components.ArActionButton
import com.example.ui.components.ArInstitutionalFooter
import com.example.ui.components.ArOutlinedActionButton
import com.example.ui.map.InteractiveLotMap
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
import com.example.ui.viewmodel.MainTab
import com.example.ui.viewmodel.MainViewModel
import java.text.NumberFormat
import java.util.Locale

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    setContent {
      val viewModel: MainViewModel = viewModel()
      val isDarkTheme by viewModel.isDarkTheme.collectAsStateWithLifecycle()
      val currentRole by viewModel.currentRole.collectAsStateWithLifecycle()

      ARControlLotesTheme(darkTheme = isDarkTheme) {
        val context = LocalContext.current
        val currentTab by viewModel.selectedTab.collectAsStateWithLifecycle()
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
        var previewContractText by rememberSaveable { mutableStateOf<String?>(null) }
        var previewContractTitle by rememberSaveable { mutableStateOf("Contrato de Promesa de Compraventa") }

        val lotToChangeStatus = lots.firstOrNull { it.id == lotToChangeStatusId }
        val lotToReserve = lots.firstOrNull { it.id == lotToReserveId }
        val lotToSell = lots.firstOrNull { it.id == lotToSellId }
        val lotToCancelReservation = lots.firstOrNull { it.id == lotToCancelReservationId }
        val reservationConfirmationNotice = reservations.firstOrNull { it.reservationFolio == confirmedReservationFolio }

        // BackHandler: return to Dashboard if on sub-tab
        BackHandler(enabled = currentTab != MainTab.DASHBOARD) {
          viewModel.setTab(MainTab.DASHBOARD)
        }

        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
          val isExpandedLandscape = maxWidth >= 600.dp && maxWidth > maxHeight

          Row(modifier = Modifier.fillMaxSize()) {
            if (isExpandedLandscape) {
              AppNavRail(
                selectedTab = currentTab,
                onTabSelected = { viewModel.setTab(it) }
              )
            }

            Scaffold(
              modifier = Modifier.weight(1f).fillMaxHeight().testTag("main_scaffold"),
              topBar = {
                AppHeader(
                  title = currentTab.title,
                  subtitle = "AR CONTROL LOTES • ${currentRole.code}",
                  syncState = syncState,
                  isDarkTheme = isDarkTheme,
                  onToggleTheme = { viewModel.toggleTheme() },
                  onRoleClick = { showRoleSelectorDialog = true },
                  onSyncClick = { viewModel.triggerCloudSync() },
                  onAiClick = { showAiAssistantDialog = true },
                  onBackupClick = { viewModel.exportBackup(context) }
                )
              },
              bottomBar = {
                if (!isExpandedLandscape) {
                  AppBottomNav(
                    selectedTab = currentTab,
                    onTabSelected = { viewModel.setTab(it) }
                  )
                }
              }
            ) { innerPadding ->
              Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                when (currentTab) {
                  MainTab.DASHBOARD -> DashboardContent(
                    lots = lots,
                    clients = clients,
                    quotes = quotes,
                    payments = payments,
                    reservations = reservations,
                    syncState = syncState,
                    currentRole = currentRole,
                    onNavigateToMap = { viewModel.setTab(MainTab.PLANO) },
                    onNavigateToLots = { viewModel.setTab(MainTab.LOTES) },
                    onNavigateToCalculator = { viewModel.setTab(MainTab.COTIZADOR) },
                    onOpenAi = { showAiAssistantDialog = true },
                    onExportBackup = { viewModel.exportBackup(context) }
                  )
                  MainTab.PLANO -> InteractiveLotMap(
                    lots = lots,
                    selectedLot = selectedLot,
                    onLotSelected = { lot -> viewModel.selectLot(lot) },
                    onQuoteRequested = { lot ->
                      viewModel.selectLot(lot)
                      viewModel.setTab(MainTab.COTIZADOR)
                    },
                    onChangeStatusRequested = { lot ->
                      if (viewModel.canPerform(ErpModule.LOTS, ErpAction.EDIT)) {
                        lotToChangeStatusId = lot.id
                      } else {
                        reservationErrorMessage = "Tu rol (${currentRole.displayName}) no tiene permiso para cambiar estatus de lotes."
                      }
                    },
                    onReserveRequested = { lot -> lotToReserveId = lot.id },
                    onSellRequested = { lot -> lotToSellId = lot.id },
                    onCancelReservationRequested = { lot -> lotToCancelReservationId = lot.id }
                  )
                  MainTab.LOTES -> LotsInventoryContent(
                    lots = lots,
                    syncState = syncState,
                    currentRole = currentRole,
                    onSelectLotForQuote = { lot ->
                      viewModel.selectLot(lot)
                      viewModel.setTab(MainTab.COTIZADOR)
                    },
                    onUpdateStatus = { lotId, newStatus ->
                      viewModel.updateLotStatus(lotId, newStatus)
                    },
                    onNavigateToMap = { viewModel.setTab(MainTab.PLANO) },
                    onReserveLot = { lot -> lotToReserveId = lot.id },
                    onSellLot = { lot -> lotToSellId = lot.id },
                    onCancelReservation = { lot -> lotToCancelReservationId = lot.id },
                    onGenerateContract = { lot ->
                      val client = clients.firstOrNull() ?: Client(fullName = "Comprador General", phone = "81 0000 0000")
                      val res = reservations.firstOrNull { it.lotId == lot.id }
                      val q = quotes.firstOrNull { it.lotId == lot.id }
                      previewContractTitle = "Contrato de Promesa — ${lot.blockNumber} ${lot.lotNumber}"
                      previewContractText = DocumentGenerator.generatePurchaseAgreement(lot, client, res, q, "ChrisRey91")
                    }
                  )
                  MainTab.COTIZADOR -> FinancingCalculatorContent(
                    viewModel = viewModel,
                    selectedLot = selectedLot,
                    syncState = syncState,
                    currentRole = currentRole,
                    onShareQuote = { lot, plan ->
                      val text = DocumentGenerator.generateCommercialSummary(
                        lot = lot ?: Lot(projectId = 1, stageId = 1, blockNumber = "MZA-A", lotNumber = "L-01", areaM2 = 200.0, pricePerM2 = 2800.0, listPrice = plan.totalPrice, cashPrice = plan.cashDiscountedPrice),
                        clientName = "Cliente Prospecto",
                        clientPhone = "",
                        result = plan,
                        advisorName = "ChrisRey91"
                      )
                      DocumentGenerator.shareDocument(context, "Carátula de Cotización - AR CONTROL LOTES", text)
                    }
                  )
                  MainTab.CLIENTES -> ClientsContent(
                    clients = clients,
                    quotes = quotes,
                    reservations = reservations,
                    syncState = syncState,
                    currentRole = currentRole,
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
                    syncState = syncState,
                    currentRole = currentRole,
                    onNewPaymentClick = {
                      if (viewModel.canPerform(ErpModule.CASH, ErpAction.CREATE)) {
                        showNewPaymentDialog = true
                      } else {
                        reservationErrorMessage = "Tu rol (${currentRole.displayName}) no tiene permiso de Caja para registrar pagos."
                      }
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

        // MODAL 1: FORMALIZAR APARTADO DE LOTE (MOD-07)
        if (lotToReserve != null) {
          FormalReservationDialog(
            lot = lotToReserve,
            clients = clients,
            onDismiss = { lotToReserveId = null },
            onConfirmReservation = { clientId, deposit, advisor, method, ref, notes, onFinished ->
              viewModel.createReservation(
                lotId = lotToReserve.id,
                clientId = clientId,
                depositAmount = deposit,
                advisorName = advisor,
                paymentMethod = method,
                reference = ref,
                notes = notes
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

        // MODAL 2: CONFIRMACIÓN EXITOSA DE APARTADO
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
                Text("Vigencia: 15 días naturales", fontSize = 11.sp, color = Color(0xFF64748B))
                Spacer(modifier = Modifier.height(4.dp))
                Surface(color = LotReserved.copy(alpha = 0.15f), shape = RoundedCornerShape(6.dp)) {
                  Text(
                    "El lote ahora aparece en color ÁMBAR (Apartado) en el plano 2D y catálogo, previniendo dobles reservas.",
                    fontSize = 11.sp,
                    color = LotReserved,
                    modifier = Modifier.padding(8.dp)
                  )
                }
              }
            },
            confirmButton = {
              ArActionButton(onClick = { confirmedReservationFolio = null }) { Text("Entendido") }
            }
          )
        }

        // MODAL 3: ERROR DE VALIDACIÓN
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

        // MODAL 4: PREVISUALIZADOR Y EXPORTADOR DE CONTRATOS (MOD-08 / MOD-13)
        if (previewContractText != null) {
          AlertDialog(
            onDismissRequest = { previewContractText = null },
            title = {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
              ) {
                Text(previewContractTitle, fontSize = 15.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                IconButton(
                  onClick = { previewContractText = null },
                  modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                  Icon(Icons.Default.Close, contentDescription = "Cerrar")
                }
              }
            },
            text = {
              Box(
                modifier = Modifier
                  .fillMaxWidth()
                  .heightIn(min = 160.dp, max = 320.dp)
                  .background(Color(0xFF0F172A), RoundedCornerShape(8.dp))
                  .padding(12.dp)
                  .verticalScroll(rememberScrollState())
              ) {
                Text(
                  text = previewContractText!!,
                  color = Color(0xFFE2E8F0),
                  fontSize = 11.sp,
                  fontFamily = FontFamily.Monospace,
                  lineHeight = 16.sp
                )
              }
            },
            confirmButton = {
              ArActionButton(
                onClick = {
                  DocumentGenerator.shareDocument(context, previewContractTitle, previewContractText!!)
                  previewContractText = null
                },
                colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue)
              ) {
                Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text("Compartir / Exportar")
              }
            },
            dismissButton = {
              TextButton(
                onClick = { previewContractText = null },
                modifier = Modifier.minimumInteractiveComponentSize()
              ) { Text("Cerrar") }
            }
          )
        }

        // MODAL 5: ASISTENTE AR AI (MOD-16)
        if (showAiAssistantDialog) {
          AiAssistantDialog(
            messages = aiMessages,
            isLoading = isAiLoading,
            onDismiss = { showAiAssistantDialog = false },
            onSendPrompt = { prompt, confirmed -> viewModel.sendAiPrompt(prompt, confirmed) }
          )
        }

        // MODAL 6: REGISTRAR ABONO / PAGO DE COBRANZA (MOD-10)
        if (showNewPaymentDialog) {
          NewPaymentDialog(
            lots = lots,
            clients = clients,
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

        // MODAL 7: NUEVO PROSPECTO CRM (MOD-05)
        if (showNewClientDialog) {
          NewClientDialog(
            onDismiss = { showNewClientDialog = false },
            onConfirm = { name, phone, email, rfc, address, notes, advisor ->
              viewModel.createClient(name, phone, email, rfc, address, notes, advisor)
              showNewClientDialog = false
            }
          )
        }

        // MODAL 8: CAMBIO DE ESTADO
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
                LotStatus.values().forEach { status ->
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
              TextButton(
                onClick = { lotToChangeStatusId = null },
                modifier = Modifier.minimumInteractiveComponentSize()
              ) { Text("Cerrar") }
            }
          )
        }

        // MODAL 9: CONVERTIR A VENTA FORMAL (VALIDA MISMO CLIENTE SI ESTÁ APARTADO)
        if (lotToSell != null) {
          FormalSaleDialog(
            lot = lotToSell,
            clients = clients,
            reservations = reservations,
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

        // MODAL 10: CANCELAR APARTADO / LIBERAR LOTE CON MOTIVO OBLIGATORIO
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

        // MODAL 11: SELECTOR DE ROL RBAC EN VIVO
        if (showRoleSelectorDialog) {
          AlertDialog(
            onDismissRequest = { showRoleSelectorDialog = false },
            title = { Text("Rol Activo (Matriz RBAC)") },
            text = {
              Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
              ) {
                Text("Selecciona el rol operativo para validar permisos granulares:", fontSize = 12.sp)
                ErpRole.entries.forEach { role ->
                  val isSelected = role == currentRole
                  ArActionButton(
                    onClick = {
                      viewModel.setRole(role)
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
              TextButton(
                onClick = { showRoleSelectorDialog = false },
                modifier = Modifier.minimumInteractiveComponentSize()
              ) { Text("Cerrar") }
            }
          )
        }

        // MODAL 12: AVISO DE VENTA / LIBERACIÓN EXITOSA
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
      }
    }
  }
}

// -------------------------------------------------------------
// APP BAR & BOTTOM NAVIGATION
// -------------------------------------------------------------
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppHeader(
  title: String,
  subtitle: String,
  syncState: CloudSyncState,
  isDarkTheme: Boolean = true,
  onToggleTheme: () -> Unit = {},
  onRoleClick: () -> Unit = {},
  onSyncClick: () -> Unit,
  onAiClick: () -> Unit,
  onBackupClick: () -> Unit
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
      TextButton(
        onClick = onToggleTheme,
        modifier = Modifier.minimumInteractiveComponentSize()
      ) {
        Text(if (isDarkTheme) "☀" else "🌙", fontSize = 13.sp)
      }

      // Button: AR AI Assistant
      IconButton(onClick = onAiClick, modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_ai")) {
        Icon(Icons.Default.AutoAwesome, contentDescription = "AR AI", tint = ArAccentGold)
      }

      // Button: Backup JSON
      IconButton(onClick = onBackupClick, modifier = Modifier.minimumInteractiveComponentSize().testTag("btn_top_backup")) {
        Icon(Icons.Default.Backup, contentDescription = "Backup JSON", tint = MaterialTheme.colorScheme.onSurface)
      }

      // Cloud Sync Indicator Chip
      Surface(
        shape = RoundedCornerShape(16.dp),
        color = when (syncState) {
          CloudSyncState.SYNCED -> LotAvailable.copy(alpha = 0.15f)
          CloudSyncState.SYNCING -> ArAccentGold.copy(alpha = 0.15f)
          CloudSyncState.OFFLINE_CACHED -> MaterialTheme.colorScheme.surfaceVariant
          CloudSyncState.IDLE, CloudSyncState.ERROR -> MaterialTheme.colorScheme.surfaceVariant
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
            CloudSyncState.SYNCED -> Icons.Default.CloudDone
            CloudSyncState.SYNCING -> Icons.Default.CloudSync
            CloudSyncState.OFFLINE_CACHED -> Icons.Default.CloudOff
            CloudSyncState.IDLE, CloudSyncState.ERROR -> Icons.Default.Sync
          }
          val tint = when (syncState) {
            CloudSyncState.SYNCED -> LotAvailable
            CloudSyncState.SYNCING -> ArAccentGold
            CloudSyncState.OFFLINE_CACHED -> Color(0xFF64748B)
            CloudSyncState.IDLE, CloudSyncState.ERROR -> MaterialTheme.colorScheme.primary
          }

          Icon(icon, contentDescription = "Sync", tint = tint, modifier = Modifier.size(15.dp))
          Spacer(modifier = Modifier.width(3.dp))
          Text(
            if (syncState == CloudSyncState.SYNCED) "Synced" else "Offline",
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            color = tint
          )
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
    NavigationRailItem(
      selected = selectedTab == MainTab.DASHBOARD,
      onClick = { onTabSelected(MainTab.DASHBOARD) },
      icon = { Icon(Icons.Default.Dashboard, contentDescription = "Dashboard") },
      label = { Text("Métricas", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_dashboard")
    )
    NavigationRailItem(
      selected = selectedTab == MainTab.PLANO,
      onClick = { onTabSelected(MainTab.PLANO) },
      icon = { Icon(Icons.Default.Map, contentDescription = "Plano 2D") },
      label = { Text("Plano 2D", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_map")
    )
    NavigationRailItem(
      selected = selectedTab == MainTab.LOTES,
      onClick = { onTabSelected(MainTab.LOTES) },
      icon = { Icon(Icons.Default.Business, contentDescription = "Lotes") },
      label = { Text("Inventario", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_lots")
    )
    NavigationRailItem(
      selected = selectedTab == MainTab.COTIZADOR,
      onClick = { onTabSelected(MainTab.COTIZADOR) },
      icon = { Icon(Icons.Default.Calculate, contentDescription = "Cotizador") },
      label = { Text("Cotizador", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_calculator")
    )
    NavigationRailItem(
      selected = selectedTab == MainTab.CLIENTES,
      onClick = { onTabSelected(MainTab.CLIENTES) },
      icon = { Icon(Icons.Default.People, contentDescription = "Clientes") },
      label = { Text("CRM", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_clients")
    )
    NavigationRailItem(
      selected = selectedTab == MainTab.COBRANZA,
      onClick = { onTabSelected(MainTab.COBRANZA) },
      icon = { Icon(Icons.Default.MonetizationOn, contentDescription = "Cobranza") },
      label = { Text("Cobranza", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_billing")
    )
  }
}

@Composable
fun AppBottomNav(selectedTab: MainTab, onTabSelected: (MainTab) -> Unit) {
  NavigationBar {
    NavigationBarItem(
      selected = selectedTab == MainTab.DASHBOARD,
      onClick = { onTabSelected(MainTab.DASHBOARD) },
      icon = { Icon(Icons.Default.Dashboard, contentDescription = "Dashboard") },
      label = { Text("Métricas", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_dashboard")
    )
    NavigationBarItem(
      selected = selectedTab == MainTab.PLANO,
      onClick = { onTabSelected(MainTab.PLANO) },
      icon = { Icon(Icons.Default.Map, contentDescription = "Plano 2D") },
      label = { Text("Plano 2D", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_map")
    )
    NavigationBarItem(
      selected = selectedTab == MainTab.LOTES,
      onClick = { onTabSelected(MainTab.LOTES) },
      icon = { Icon(Icons.Default.Business, contentDescription = "Lotes") },
      label = { Text("Inventario", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_lots")
    )
    NavigationBarItem(
      selected = selectedTab == MainTab.COTIZADOR,
      onClick = { onTabSelected(MainTab.COTIZADOR) },
      icon = { Icon(Icons.Default.Calculate, contentDescription = "Cotizador") },
      label = { Text("Cotizador", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_calculator")
    )
    NavigationBarItem(
      selected = selectedTab == MainTab.CLIENTES,
      onClick = { onTabSelected(MainTab.CLIENTES) },
      icon = { Icon(Icons.Default.People, contentDescription = "Clientes") },
      label = { Text("CRM", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_clients")
    )
    NavigationBarItem(
      selected = selectedTab == MainTab.COBRANZA,
      onClick = { onTabSelected(MainTab.COBRANZA) },
      icon = { Icon(Icons.Default.MonetizationOn, contentDescription = "Cobranza") },
      label = { Text("Cobranza", fontSize = 10.sp) },
      modifier = Modifier.testTag("nav_billing")
    )
  }
}

fun formatMoney(amount: Double): String {
  val format = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))
  return format.format(amount)
}

// -------------------------------------------------------------
// DASHBOARD
// -------------------------------------------------------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DashboardContent(
  lots: List<Lot>,
  clients: List<Client>,
  quotes: List<Quote>,
  payments: List<Payment>,
  reservations: List<Reservation>,
  syncState: CloudSyncState,
  currentRole: ErpRole,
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

  Column(
    modifier = Modifier
      .fillMaxSize()
      .verticalScroll(rememberScrollState())
      .padding(16.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp)
  ) {
    Card(
      modifier = Modifier.fillMaxWidth().testTag("dashboard_project_card"),
      colors = CardDefaults.cardColors(containerColor = ArNavyDark),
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
              "ERP Producción v3.0",
              color = LotAvailable,
              fontSize = 10.sp,
              modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
            )
          }
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text("Residencial Campestre Los Encinos", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Text("Asesor Líder: ChrisRey91 • www.arcontrolinteligente.com", color = Color(0xFF94A3B8), fontSize = 12.sp)

        Spacer(modifier = Modifier.height(14.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
          Column {
            Text("Valor Total Inventario", color = Color(0xFF64748B), fontSize = 11.sp)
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

    // AR AI Card Callout
    Card(
      modifier = Modifier.fillMaxWidth().clickable { onOpenAi() },
      colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1B4B)),
      shape = RoundedCornerShape(14.dp)
    ) {
      Row(
        modifier = Modifier.padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Surface(shape = CircleShape, color = ArAccentGold.copy(alpha = 0.2f)) {
            Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = ArAccentGold, modifier = Modifier.padding(8.dp))
          }
          Spacer(modifier = Modifier.width(10.dp))
          Column {
            Text("ASISTENTE AR AI ACTIVO", color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text("Haz preguntas analíticas sobre el inventario en tiempo real", color = Color(0xFFC7D2FE), fontSize = 11.sp)
          }
        }
      }
    }

    // Status Cards Grid (6 official states)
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

    // Quick Action Buttons with Tactile Press Animation & Responsive Flow
    FlowRow(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      ArActionButton(
        onClick = onNavigateToMap,
        modifier = Modifier.testTag("btn_go_map"),
        colors = ButtonDefaults.buttonColors(containerColor = ArNavyDark)
      ) {
        Icon(Icons.Default.Map, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Plano 2D")
      }
      ArActionButton(
        onClick = onNavigateToLots,
        colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue)
      ) {
        Icon(Icons.Default.Business, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Inventario")
      }
      ArActionButton(
        onClick = onNavigateToCalculator,
        colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold)
      ) {
        Icon(Icons.Default.Calculate, contentDescription = null, tint = ArNavyDark, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Cotizar", color = ArNavyDark, fontWeight = FontWeight.Bold)
      }
      ArOutlinedActionButton(
        onClick = onExportBackup,
        modifier = Modifier.testTag("btn_go_backup")
      ) {
        Icon(Icons.Default.Backup, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Backup JSON")
      }
    }

    ArInstitutionalFooter(syncState = syncState, currentRole = currentRole)
  }
}

@Composable
fun StatusMiniCard(label: String, count: Int, color: Color, modifier: Modifier = Modifier) {
  Card(
    modifier = modifier,
    colors = CardDefaults.cardColors(containerColor = color.copy(alpha = 0.12f)),
    shape = RoundedCornerShape(10.dp)
  ) {
    Column(
      modifier = Modifier.padding(vertical = 10.dp, horizontal = 6.dp),
      horizontalAlignment = Alignment.CenterHorizontally
    ) {
      Text(count.toString(), fontWeight = FontWeight.Bold, fontSize = 18.sp, color = color)
      Text(label, fontSize = 10.sp, fontWeight = FontWeight.Medium, color = color)
    }
  }
}

// -------------------------------------------------------------
// LOTS INVENTORY LIST
// -------------------------------------------------------------
@Composable
fun LotsInventoryContent(
  lots: List<Lot>,
  syncState: CloudSyncState,
  currentRole: ErpRole,
  onSelectLotForQuote: (Lot) -> Unit,
  onUpdateStatus: (Long, LotStatus) -> Unit,
  onNavigateToMap: () -> Unit,
  onReserveLot: (Lot) -> Unit,
  onSellLot: (Lot) -> Unit,
  onCancelReservation: (Lot) -> Unit,
  onGenerateContract: (Lot) -> Unit
) {
  var selectedFilterName by rememberSaveable { mutableStateOf<String?>(null) }
  var searchQuery by rememberSaveable { mutableStateOf("") }
  var lotToChangeStatusId by rememberSaveable { mutableStateOf<Long?>(null) }

  val selectedFilter = selectedFilterName?.let { name -> LotStatus.entries.firstOrNull { it.name == name } }
  val lotToChangeStatus = lots.firstOrNull { it.id == lotToChangeStatusId }

  val filteredLots = lots.filter { lot ->
    (selectedFilter == null || lot.status == selectedFilter) &&
    (searchQuery.isBlank() || lot.blockNumber.contains(searchQuery, ignoreCase = true) || lot.lotNumber.contains(searchQuery, ignoreCase = true))
  }

  Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Text("CATÁLOGO DE LOTES", fontWeight = FontWeight.Bold, fontSize = 15.sp)
      ArOutlinedActionButton(
        onClick = onNavigateToMap,
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
      ) {
        Icon(Icons.Default.Map, contentDescription = null, modifier = Modifier.size(14.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Ver en Plano 2D", fontSize = 11.sp)
      }
    }

    Spacer(modifier = Modifier.height(8.dp))

    OutlinedTextField(
      value = searchQuery,
      onValueChange = { searchQuery = it },
      modifier = Modifier.fillMaxWidth().testTag("lots_search_input"),
      placeholder = { Text("Buscar por manzana o lote...") },
      singleLine = true
    )

    Spacer(modifier = Modifier.height(10.dp))

    Row(
      modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      FilterChip(selected = selectedFilter == null, onClick = { selectedFilterName = null }, label = { Text("Todos (${lots.size})") })
      FilterChip(selected = selectedFilter == LotStatus.AVAILABLE, onClick = { selectedFilterName = LotStatus.AVAILABLE.name }, label = { Text("Disponibles") })
      FilterChip(selected = selectedFilter == LotStatus.RESERVED, onClick = { selectedFilterName = LotStatus.RESERVED.name }, label = { Text("Apartados") })
      FilterChip(selected = selectedFilter == LotStatus.PRE_RESERVED, onClick = { selectedFilterName = LotStatus.PRE_RESERVED.name }, label = { Text("Reservados") })
      FilterChip(selected = selectedFilter == LotStatus.SOLD, onClick = { selectedFilterName = LotStatus.SOLD.name }, label = { Text("Vendidos") })
      FilterChip(selected = selectedFilter == LotStatus.IN_PROCESS, onClick = { selectedFilterName = LotStatus.IN_PROCESS.name }, label = { Text("En proceso") })
      FilterChip(selected = selectedFilter == LotStatus.BLOCKED, onClick = { selectedFilterName = LotStatus.BLOCKED.name }, label = { Text("Bloqueados") })
    }

    Spacer(modifier = Modifier.height(12.dp))

    LazyColumn(
      modifier = Modifier.fillMaxSize(),
      verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
      items(filteredLots, key = { it.id }) { lot ->
        LotCard(
          lot = lot,
          onQuoteClick = { onSelectLotForQuote(lot) },
          onChangeStatusClick = { lotToChangeStatusId = lot.id },
          onReserveClick = { onReserveLot(lot) },
          onSellClick = { onSellLot(lot) },
          onCancelReservationClick = { onCancelReservation(lot) },
          onContractClick = { onGenerateContract(lot) }
        )
      }
      item(key = "lots_footer") {
        ArInstitutionalFooter(syncState = syncState, currentRole = currentRole)
      }
    }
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
          LotStatus.values().forEach { status ->
            ArOutlinedActionButton(
              onClick = {
                onUpdateStatus(lotToChangeStatus.id, status)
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
        TextButton(
          onClick = { lotToChangeStatusId = null },
          modifier = Modifier.minimumInteractiveComponentSize()
        ) { Text("Cerrar") }
      }
    )
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LotCard(
  lot: Lot,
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
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
  ) {
    Column(modifier = Modifier.padding(14.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Text(
            "${lot.blockNumber} • ${lot.lotNumber}",
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
            color = MaterialTheme.colorScheme.onSurface
          )
          Spacer(modifier = Modifier.width(8.dp))
          Surface(
            shape = RoundedCornerShape(6.dp),
            color = statusColor.copy(alpha = 0.15f),
            modifier = Modifier.clickable { onChangeStatusClick() }
          ) {
            Text(
              lot.status.displayName,
              color = statusColor,
              fontSize = 11.sp,
              fontWeight = FontWeight.Bold,
              modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
            )
          }
        }
        Text("${lot.areaM2} m²", fontWeight = FontWeight.Bold, fontSize = 14.sp)
      }

      Spacer(modifier = Modifier.height(6.dp))
      Text(lot.features, fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)

      Spacer(modifier = Modifier.height(8.dp))
      Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Column {
          Text("Precio Lista", fontSize = 10.sp, color = Color(0xFF64748B))
          Text(formatMoney(lot.listPrice), fontWeight = FontWeight.Bold, fontSize = 14.sp)
        }
        Column {
          Text("Precio Contado (-10%)", fontSize = 10.sp, color = Color(0xFF64748B))
          Text(formatMoney(lot.cashPrice), fontWeight = FontWeight.Bold, fontSize = 14.sp, color = LotAvailable)
        }
        Column(horizontalAlignment = Alignment.End) {
          Text("Enganche Min (${lot.minDownPaymentPercentage.toInt()}%)", fontSize = 10.sp, color = Color(0xFF64748B))
          Text(formatMoney(lot.listPrice * (lot.minDownPaymentPercentage / 100.0)), fontSize = 12.sp)
        }
      }

      Spacer(modifier = Modifier.height(10.dp))
      FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
        if (lot.status == LotStatus.AVAILABLE) {
          ArActionButton(
            onClick = onReserveClick,
            colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
          ) {
            Text("Apartar", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          }
          ArActionButton(
            onClick = onSellClick,
            colors = ButtonDefaults.buttonColors(containerColor = LotAvailable),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
          ) {
            Text("Vender", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          }
        } else if (lot.status == LotStatus.RESERVED || lot.status == LotStatus.PRE_RESERVED) {
          ArActionButton(
            onClick = onSellClick,
            colors = ButtonDefaults.buttonColors(containerColor = LotAvailable),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
          ) {
            Text("A Venta", color = ArNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
          }
          ArOutlinedActionButton(
            onClick = onCancelReservationClick,
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
          ) {
            Text("Liberar", color = LotSold, fontSize = 11.sp)
          }
        }
        ArActionButton(
          onClick = onQuoteClick,
          colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
          contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
        ) {
          Text("Cotizar", fontSize = 11.sp)
        }
        ArOutlinedActionButton(
          onClick = onContractClick,
          contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
        ) {
          Text("Contrato", fontSize = 11.sp)
        }
      }
    }
  }
}

// -------------------------------------------------------------
// FINANCING CALCULATOR
// -------------------------------------------------------------
@Composable
fun FinancingCalculatorContent(
  viewModel: MainViewModel,
  selectedLot: Lot?,
  syncState: CloudSyncState,
  currentRole: ErpRole,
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

  var clientNameInput by rememberSaveable { mutableStateOf("") }
  var clientPhoneInput by rememberSaveable { mutableStateOf("") }
  var discountInput by rememberSaveable { mutableStateOf(discountAmount.toInt().toString()) }
  var anticiposInput by rememberSaveable { mutableStateOf(priorDeposits.toInt().toString()) }
  var quoteSavedNotice by rememberSaveable { mutableStateOf(false) }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .verticalScroll(rememberScrollState())
      .padding(16.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp)
  ) {
    if (selectedLot != null) {
      Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = ArNavyDark)
      ) {
        Row(
          modifier = Modifier.padding(12.dp),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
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

    Card(modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp)) {
        Text("PRECIO DEL TERRENO", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Spacer(modifier = Modifier.height(4.dp))
        Text(formatMoney(price), fontWeight = FontWeight.Bold, fontSize = 22.sp, color = ArPrimaryBlue)

        Slider(
          value = price.toFloat(),
          onValueChange = { viewModel.updateCalculatorParams(price = it.toDouble()) },
          valueRange = 200000f..1500000f,
          steps = 25
        )
        Spacer(modifier = Modifier.height(6.dp))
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
        if (planResult.authorizationWarning != null) {
          Spacer(modifier = Modifier.height(6.dp))
          Text(planResult.authorizationWarning!!, color = LotReserved, fontSize = 11.sp)
        }
      }
    }

    Text("FRECUENCIA DE PAGOS", fontWeight = FontWeight.Bold, fontSize = 12.sp)
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      PaymentFrequency.entries.forEach { freq ->
        FilterChip(
          selected = frequency == freq,
          onClick = { viewModel.updateCalculatorParams(frequency = freq) },
          label = { Text(freq.displayName, fontSize = 11.sp) }
        )
      }
    }

    Text("PLAZO DE FINANCIAMIENTO (PRESETS)", fontWeight = FontWeight.Bold, fontSize = 12.sp)
    Row(
      modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      FinancingEngine.STANDARD_PRESETS.forEach { preset ->
        val isSelected = termMonths == preset.termMonths
        Card(
          modifier = Modifier.clickable {
            viewModel.updateCalculatorParams(
              termMonths = preset.termMonths,
              annualRate = preset.annualRatePercentage
            )
          },
          colors = CardDefaults.cardColors(
            containerColor = if (isSelected) ArPrimaryBlue else MaterialTheme.colorScheme.surface
          ),
          shape = RoundedCornerShape(10.dp)
        ) {
          Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
            Text(
              preset.title,
              fontWeight = FontWeight.Bold,
              fontSize = 13.sp,
              color = if (isSelected) Color.White else MaterialTheme.colorScheme.onSurface
            )
            Text(
              preset.badge,
              fontSize = 10.sp,
              color = if (isSelected) Color(0xFFE0F2FE) else MaterialTheme.colorScheme.secondary
            )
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
        Slider(
          value = downPaymentPct.toFloat(),
          onValueChange = { viewModel.updateCalculatorParams(downPaymentPct = it.toDouble()) },
          valueRange = 5f..50f,
          steps = 9
        )
      }
    }

    Card(
      modifier = Modifier.fillMaxWidth(),
      colors = CardDefaults.cardColors(containerColor = ArNavyDark),
      shape = RoundedCornerShape(14.dp)
    ) {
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

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      ArActionButton(
        onClick = { onShareQuote(selectedLot, planResult) },
        modifier = Modifier.weight(1f),
        colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue)
      ) {
        Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Compartir Cotización")
      }
    }

    Card(modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("GUARDAR EN BASE DE DATOS", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        OutlinedTextField(
          value = clientNameInput,
          onValueChange = { clientNameInput = it },
          placeholder = { Text("Nombre del prospecto...") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )
        OutlinedTextField(
          value = clientPhoneInput,
          onValueChange = { clientPhoneInput = it },
          placeholder = { Text("Teléfono de contacto...") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )
        ArActionButton(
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

    ArInstitutionalFooter(syncState = syncState, currentRole = currentRole)
  }
}

// -------------------------------------------------------------
// CRM AVANZADO Y EXPEDIENTES (MOD-05)
// -------------------------------------------------------------
@Composable
fun ClientsContent(
  clients: List<Client>,
  quotes: List<Quote>,
  reservations: List<Reservation>,
  syncState: CloudSyncState,
  currentRole: ErpRole,
  onAddNewClient: () -> Unit
) {
  Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text("CRM Y EXPEDIENTES", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text("Asignación de asesores y seguimiento comercial", fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
      }
      ArActionButton(
        onClick = onAddNewClient,
        colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
      ) {
        Icon(Icons.Default.PersonAdd, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text("Nuevo Prospecto", fontSize = 11.sp)
      }
    }

    Spacer(modifier = Modifier.height(14.dp))

    LazyColumn(
      modifier = Modifier.fillMaxSize(),
      verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
      items(clients, key = { it.id }) { client ->
        val clientQuotes = quotes.filter { it.clientId == client.id || it.clientName.contains(client.fullName, ignoreCase = true) }
        val clientReservations = reservations.filter { it.clientId == client.id }

        Card(
          modifier = Modifier.fillMaxWidth(),
          shape = RoundedCornerShape(12.dp)
        ) {
          Column(modifier = Modifier.padding(14.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
              Text(client.fullName, fontWeight = FontWeight.Bold, fontSize = 15.sp)
              Surface(
                shape = RoundedCornerShape(6.dp),
                color = MaterialTheme.colorScheme.primaryContainer
              ) {
                Text(
                  client.status,
                  fontSize = 10.sp,
                  fontWeight = FontWeight.Bold,
                  color = MaterialTheme.colorScheme.onPrimaryContainer,
                  modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                )
              }
            }

            Spacer(modifier = Modifier.height(4.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
              Text("Tel: ${client.phone}", fontSize = 12.sp, color = MaterialTheme.colorScheme.secondary)
              Text("Asesor: ${client.assignedAdvisor}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ArPrimaryBlue)
            }

            if (client.identificationNumber.isNotBlank()) {
              Text("RFC/ID: ${client.identificationNumber}", fontSize = 11.sp, color = Color(0xFF64748B))
            }
            if (client.notes.isNotBlank()) {
              Text(client.notes, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            Spacer(modifier = Modifier.height(8.dp))
            Row(
              modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(6.dp)).padding(8.dp),
              horizontalArrangement = Arrangement.SpaceBetween
            ) {
              Text("Cotizaciones: ${clientQuotes.size}", fontSize = 11.sp, fontWeight = FontWeight.Medium)
              Text("Apartados Activos: ${clientReservations.size}", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = if (clientReservations.isNotEmpty()) LotReserved else Color.Gray)
            }
          }
        }
      }
      item(key = "clients_footer") {
        ArInstitutionalFooter(syncState = syncState, currentRole = currentRole)
      }
    }
  }
}

// -------------------------------------------------------------
// COBRANZA Y COMISIONES (MOD-10 & MOD-11)
// -------------------------------------------------------------
@Composable
fun BillingAndCommissionsContent(
  payments: List<Payment>,
  commissions: List<AdvisorCommission>,
  lots: List<Lot>,
  clients: List<Client>,
  syncState: CloudSyncState,
  currentRole: ErpRole,
  onNewPaymentClick: () -> Unit,
  onLiquidateCommission: (Long) -> Unit
) {
  var selectedTab by rememberSaveable { mutableIntStateOf(0) }

  Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text("COBRANZA Y COMISIONES", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text("Control de recibos inmutables y comisiones comerciales", fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
      }
      ArActionButton(
        onClick = onNewPaymentClick,
        colors = ButtonDefaults.buttonColors(containerColor = ArPrimaryBlue),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
      ) {
        Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text("Registrar Pago", fontSize = 11.sp)
      }
    }

    Spacer(modifier = Modifier.height(12.dp))

    TabRow(selectedTabIndex = selectedTab) {
      Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Recibos y Pagos (${payments.size})") })
      Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("Comisiones Asesor (${commissions.size})") })
    }

    Spacer(modifier = Modifier.height(12.dp))

    if (selectedTab == 0) {
      LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(payments, key = { it.id }) { payment ->
          Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
            Column(modifier = Modifier.padding(14.dp)) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(payment.receiptFolio, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = ArPrimaryBlue)
                Surface(shape = RoundedCornerShape(6.dp), color = LotAvailable.copy(alpha = 0.15f)) {
                  Text(payment.paymentConcept, color = LotAvailable, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                }
              }
              Spacer(modifier = Modifier.height(6.dp))
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Monto Pagado: ${formatMoney(payment.amountPaid)}", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = LotAvailable)
                Text("Método: ${payment.paymentMethod}", fontSize = 11.sp, color = MaterialTheme.colorScheme.secondary)
              }
              if (payment.transactionReference.isNotBlank()) {
                Text("Referencia: ${payment.transactionReference}", fontSize = 11.sp, color = Color(0xFF64748B))
              }
              Text(payment.notes, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
          }
        }
        item(key = "payments_footer") {
          ArInstitutionalFooter(syncState = syncState, currentRole = currentRole)
        }
      }
    } else {
      val totalEarned = commissions.sumOf { it.commissionEarned }
      val totalPending = commissions.filter { it.status == "PENDIENTE" }.sumOf { it.commissionEarned }

      Column(modifier = Modifier.fillMaxSize()) {
        Card(
          modifier = Modifier.fillMaxWidth(),
          shape = RoundedCornerShape(12.dp),
          colors = CardDefaults.cardColors(containerColor = ArNavyDark)
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween
          ) {
            Column {
              Text("Asesor Líder", color = Color(0xFF94A3B8), fontSize = 11.sp)
              Text("ChrisRey91", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
            Column(horizontalAlignment = Alignment.End) {
              Text("Comisiones Acumuladas", color = Color(0xFF94A3B8), fontSize = 11.sp)
              Text(formatMoney(totalEarned), color = ArAccentGold, fontWeight = FontWeight.Bold, fontSize = 16.sp)
              Text("Por Liquidar: ${formatMoney(totalPending)}", color = LotReserved, fontSize = 11.sp)
            }
          }
        }

        Spacer(modifier = Modifier.height(12.dp))

        LazyColumn(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          items(commissions, key = { it.id }) { com ->
            Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(10.dp)) {
              Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(com.commissionFolio, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                  Text("${com.concept} • ${com.lotDescription}", fontSize = 12.sp)
                  Text("Cliente: ${com.clientName} (Base: ${formatMoney(com.baseAmount)})", fontSize = 11.sp, color = Color(0xFF64748B))
                }
                Column(horizontalAlignment = Alignment.End) {
                  Text(formatMoney(com.commissionEarned), fontWeight = FontWeight.Bold, fontSize = 14.sp, color = ArAccentGold)
                  if (com.status == "PENDIENTE") {
                    ArOutlinedActionButton(
                      onClick = { onLiquidateCommission(com.id) },
                      contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                    ) {
                      Text("Liquidar", fontSize = 10.sp)
                    }
                  } else {
                    Surface(shape = RoundedCornerShape(4.dp), color = LotAvailable.copy(alpha = 0.2f)) {
                      Text("LIQUIDADA", color = LotAvailable, fontSize = 9.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp))
                    }
                  }
                }
              }
            }
          }
          item(key = "commissions_footer") {
            ArInstitutionalFooter(syncState = syncState, currentRole = currentRole)
          }
        }
      }
    }
  }
}

// -------------------------------------------------------------
// ASISTENTE AR AI DIALOG (MOD-16)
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
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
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
      Column(
        modifier = Modifier.fillMaxWidth().heightIn(min = 200.dp, max = 340.dp),
        verticalArrangement = Arrangement.SpaceBetween
      ) {
        // Quick suggestion chips
        Row(
          modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
          FilterChip(
            selected = false,
            enabled = !isLoading,
            onClick = { onSendPrompt("¿Cuántos lotes disponibles quedan en la Manzana A?", false) },
            label = { Text("Lotes Manzana A", fontSize = 10.sp) }
          )
          FilterChip(
            selected = false,
            enabled = !isLoading,
            onClick = { onSendPrompt("¿Cuál es el total vendido y la cobranza recibida?", false) },
            label = { Text("Ventas y Cobranza", fontSize = 10.sp) }
          )
          FilterChip(
            selected = false,
            enabled = !isLoading,
            onClick = { onSendPrompt("¿Cuál es el lote más económico disponible?", false) },
            label = { Text("Lote más accesible", fontSize = 10.sp) }
          )
          FilterChip(
            selected = false,
            enabled = !isLoading,
            onClick = { onSendPrompt("¿Cómo van las comisiones de ChrisRey91?", false) },
            label = { Text("Comisiones ChrisRey91", fontSize = 10.sp) }
          )
        }

        Spacer(modifier = Modifier.height(8.dp))

        // Chat Messages List
        LazyColumn(
          modifier = Modifier.weight(1f).fillMaxWidth(),
          verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
          items(messages) { msg ->
            Box(
              modifier = Modifier.fillMaxWidth(),
              contentAlignment = if (msg.isUser) Alignment.CenterEnd else Alignment.CenterStart
            ) {
              Card(
                colors = CardDefaults.cardColors(
                  containerColor = if (msg.isUser) ArPrimaryBlue else Color(0xFF1E293B)
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(0.92f)
              ) {
                Column(modifier = Modifier.padding(10.dp)) {
                  Text(
                    text = msg.text,
                    color = Color.White,
                    fontSize = 12.sp,
                    lineHeight = 17.sp
                  )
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

        // Input row
        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically
        ) {
          OutlinedTextField(
            value = promptInput,
            onValueChange = { promptInput = it },
            placeholder = { Text("Pregunta sobre inventario, ventas...", fontSize = 11.sp) },
            modifier = Modifier.weight(1f),
            singleLine = true
          )
          Spacer(modifier = Modifier.width(6.dp))
          IconButton(
            enabled = !isLoading,
            onClick = {
              if (promptInput.isNotBlank() && !isLoading) {
                if (ArAiAssistant.isMutationPrompt(promptInput)) {
                  pendingHumanPrompt = promptInput
                }
                onSendPrompt(promptInput, false)
                promptInput = ""
              }
            },
            modifier = Modifier
              .minimumInteractiveComponentSize()
              .background(ArPrimaryBlue, CircleShape)
          ) {
            if (isLoading) {
              CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
            } else {
              Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Enviar", tint = Color.White, modifier = Modifier.size(18.dp))
            }
          }
        }
      }
    },
    confirmButton = {}
  )
}

// -------------------------------------------------------------
// DIALOGS
// -------------------------------------------------------------
@Composable
fun FormalReservationDialog(
  lot: Lot,
  clients: List<Client>,
  onDismiss: () -> Unit,
  onConfirmReservation: (clientId: Long, deposit: Double, advisor: String, method: String, ref: String, notes: String, onFinished: () -> Unit) -> Unit
) {
  var selectedClientId by rememberSaveable { mutableStateOf(clients.firstOrNull()?.id ?: 1L) }
  var depositInput by rememberSaveable { mutableStateOf("25000") }
  var advisorInput by rememberSaveable { mutableStateOf("ChrisRey91") }
  var paymentMethodInput by rememberSaveable { mutableStateOf("TRANSFERENCIA") }
  var referenceInput by rememberSaveable { mutableStateOf("") }
  var notesInput by rememberSaveable { mutableStateOf("") }
  var errorMessage by rememberSaveable { mutableStateOf<String?>(null) }
  var isSubmitting by rememberSaveable { mutableStateOf(false) }

  AlertDialog(
    onDismissRequest = { if (!isSubmitting) onDismiss() },
    title = { Text("Formalizar Apartado de Lote") },
    text = {
      Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp)
      ) {
        Card(
          colors = CardDefaults.cardColors(containerColor = ArNavyDark),
          modifier = Modifier.fillMaxWidth()
        ) {
          Column(modifier = Modifier.padding(12.dp)) {
            Text("${lot.blockNumber} • ${lot.lotNumber}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Text("Superficie: ${lot.areaM2} m² • Precio Lista: ${formatMoney(lot.listPrice)}", color = Color(0xFF94A3B8), fontSize = 12.sp)
            Text("Depósito Mínimo Exigido: $10,000.00 MXN", color = ArAccentGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
          }
        }

        Text("Seleccionar Prospecto / Cliente:", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        clients.forEach { client ->
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .clickable { selectedClientId = client.id }
              .padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically
          ) {
            Box(
              modifier = Modifier
                .size(16.dp)
                .clip(CircleShape)
                .border(2.dp, if (selectedClientId == client.id) ArPrimaryBlue else Color.Gray, CircleShape)
                .background(if (selectedClientId == client.id) ArPrimaryBlue else Color.Transparent)
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(client.fullName, fontSize = 13.sp)
          }
        }

        OutlinedTextField(
          value = depositInput,
          onValueChange = { depositInput = it },
          label = { Text("Monto del Depósito ($ MXN)") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )

        OutlinedTextField(
          value = advisorInput,
          onValueChange = { advisorInput = it },
          label = { Text("Asesor Responsable") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )

        OutlinedTextField(
          value = paymentMethodInput,
          onValueChange = { paymentMethodInput = it },
          label = { Text("Método de Pago") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )

        OutlinedTextField(
          value = referenceInput,
          onValueChange = { referenceInput = it },
          label = { Text("Referencia / Folio SPEI") },
          modifier = Modifier.fillMaxWidth(),
          singleLine = true
        )

        if (errorMessage != null) {
          Text(errorMessage!!, color = LotSold, fontSize = 12.sp)
        }
      }
    },
    confirmButton = {
      ArActionButton(
        isLoading = isSubmitting,
        onClick = {
          val deposit = depositInput.toDoubleOrNull() ?: 0.0
          if (deposit < 10000.0) {
            errorMessage = "El monto mínimo de apartado es de $10,000.00 MXN."
          } else {
            isSubmitting = true
            onConfirmReservation(selectedClientId, deposit, advisorInput, paymentMethodInput, referenceInput, notesInput) {
              isSubmitting = false
            }
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = ArAccentGold)
      ) {
        Text(if (isSubmitting) "Procesando..." else "Confirmar y Bloquear Lote", color = ArNavyDark, fontWeight = FontWeight.Bold)
      }
    },
    dismissButton = {
      TextButton(
        enabled = !isSubmitting,
        onClick = onDismiss,
        modifier = Modifier.minimumInteractiveComponentSize()
      ) { Text("Cancelar") }
    }
  )
}

@Composable
fun NewPaymentDialog(
  lots: List<Lot>,
  clients: List<Client>,
  onDismiss: () -> Unit,
  onConfirm: (lotId: Long, clientId: Long, amount: Double, concept: String, method: String, ref: String, advisor: String, notes: String, onFinished: () -> Unit) -> Unit
) {
  var selectedLotId by rememberSaveable { mutableStateOf(lots.firstOrNull()?.id ?: 1L) }
  var selectedClientId by rememberSaveable { mutableStateOf(clients.firstOrNull()?.id ?: 1L) }
  var amountInput by rememberSaveable { mutableStateOf("15000") }
  var conceptInput by rememberSaveable { mutableStateOf("MENSUALIDAD") }
  var methodInput by rememberSaveable { mutableStateOf("TRANSFERENCIA") }
  var referenceInput by rememberSaveable { mutableStateOf("") }
  var advisorInput by rememberSaveable { mutableStateOf("ChrisRey91") }
  var isSubmitting by rememberSaveable { mutableStateOf(false) }

  AlertDialog(
    onDismissRequest = { if (!isSubmitting) onDismiss() },
    title = { Text("Registrar Recibo de Cobranza") },
    text = {
      Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp)
      ) {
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
          if (amount > 0.0) {
            isSubmitting = true
            onConfirm(selectedLotId, selectedClientId, amount, conceptInput, methodInput, referenceInput, advisorInput, "") {
              isSubmitting = false
            }
          }
        }
      ) {
        Text(if (isSubmitting) "Procesando..." else "Emitir Recibo Inmutable")
      }
    },
    dismissButton = {
      TextButton(
        enabled = !isSubmitting,
        onClick = onDismiss,
        modifier = Modifier.minimumInteractiveComponentSize()
      ) { Text("Cancelar") }
    }
  )
}

@Composable
fun NewClientDialog(
  onDismiss: () -> Unit,
  onConfirm: (name: String, phone: String, email: String, rfc: String, address: String, notes: String, advisor: String) -> Unit
) {
  var name by rememberSaveable { mutableStateOf("") }
  var phone by rememberSaveable { mutableStateOf("") }
  var email by rememberSaveable { mutableStateOf("") }
  var rfc by rememberSaveable { mutableStateOf("") }
  var address by rememberSaveable { mutableStateOf("") }
  var notes by rememberSaveable { mutableStateOf("") }
  var advisor by rememberSaveable { mutableStateOf("ChrisRey91") }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("Nuevo Prospecto / Cliente CRM") },
    text = {
      Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp)
      ) {
        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Nombre Completo") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Teléfono de Contacto") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Correo Electrónico") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = rfc, onValueChange = { rfc = it }, label = { Text("RFC o CURP") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = advisor, onValueChange = { advisor = it }, label = { Text("Asesor Asignado") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = address, onValueChange = { address = it }, label = { Text("Dirección") }, modifier = Modifier.fillMaxWidth())
      }
    },
    confirmButton = {
      ArActionButton(
        onClick = {
          if (name.isNotBlank() && phone.isNotBlank()) {
            onConfirm(name, phone, email, rfc, address, notes, advisor)
          }
        }
      ) {
        Text("Guardar Prospecto")
      }
    },
    dismissButton = {
      TextButton(
        onClick = onDismiss,
        modifier = Modifier.minimumInteractiveComponentSize()
      ) { Text("Cancelar") }
    }
  )
}

@Composable
fun FormalSaleDialog(
  lot: Lot,
  clients: List<Client>,
  reservations: List<Reservation>,
  onDismiss: () -> Unit,
  onConfirmSale: (clientId: Long, downPct: Double, termCount: Int, annualRate: Double, freq: PaymentFrequency, discount: Double, onFinished: () -> Unit) -> Unit
) {
  val activeRes = reservations.firstOrNull { it.lotId == lot.id && it.status == "ACTIVA" }
  var selectedClientId by rememberSaveable { mutableStateOf(activeRes?.clientId ?: clients.firstOrNull()?.id ?: 1L) }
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
      Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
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
          Row(
            modifier = Modifier.fillMaxWidth().clickable { selectedClientId = client.id }.padding(vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically
          ) {
            Box(
              modifier = Modifier
                .size(14.dp)
                .clip(CircleShape)
                .border(2.dp, if (selectedClientId == client.id) ArPrimaryBlue else Color.Gray, CircleShape)
                .background(if (selectedClientId == client.id) ArPrimaryBlue else Color.Transparent)
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(client.fullName, fontSize = 12.sp)
          }
        }
        Row(
          modifier = Modifier.horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
          PaymentFrequency.entries.forEach { freq ->
            FilterChip(
              selected = selectedFreq == freq,
              onClick = { selectedFreqName = freq.name },
              label = { Text(freq.displayName, fontSize = 10.sp) }
            )
          }
        }
        OutlinedTextField(value = downPctInput, onValueChange = { downPctInput = it }, label = { Text("Enganche (%)") }, singleLine = true)
        OutlinedTextField(value = termInput, onValueChange = { termInput = it }, label = { Text("Número de cuotas") }, singleLine = true)
        OutlinedTextField(value = rateInput, onValueChange = { rateInput = it }, label = { Text("Tasa Anual (%)") }, singleLine = true)
        OutlinedTextField(value = discountInput, onValueChange = { discountInput = it }, label = { Text("Descuento ($ MXN)") }, singleLine = true)
      }
    },
    confirmButton = {
      ArActionButton(
        isLoading = isSubmitting,
        onClick = {
          isSubmitting = true
          onConfirmSale(
            selectedClientId,
            downPctInput.toDoubleOrNull() ?: 20.0,
            termInput.toIntOrNull() ?: 36,
            rateInput.toDoubleOrNull() ?: 6.0,
            selectedFreq,
            discountInput.toDoubleOrNull() ?: 0.0
          ) {
            isSubmitting = false
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = LotAvailable)
      ) {
        Text(if (isSubmitting) "Procesando..." else "Confirmar Venta", color = ArNavyDark, fontWeight = FontWeight.Bold)
      }
    },
    dismissButton = {
      TextButton(
        enabled = !isSubmitting,
        onClick = onDismiss,
        modifier = Modifier.minimumInteractiveComponentSize()
      ) { Text("Cancelar") }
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
      Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
      ) {
        Text(
          "Esta acción conserva el registro histórico como CANCELADA y libera el lote a DISPONIBLE.",
          fontSize = 12.sp
        )
        OutlinedTextField(
          value = reason,
          onValueChange = {
            reason = it
            error = null
          },
          label = { Text("Motivo obligatorio (mín. 5 caracteres)") },
          modifier = Modifier.fillMaxWidth()
        )
        if (error != null) {
          Text(error!!, color = LotSold, fontSize = 11.sp)
        }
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
            onConfirmCancel(reason.trim()) {
              isSubmitting = false
            }
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = LotSold)
      ) {
        Text(if (isSubmitting) "Procesando..." else "Confirmar Liberación", color = Color.White, fontWeight = FontWeight.Bold)
      }
    },
    dismissButton = {
      TextButton(
        enabled = !isSubmitting,
        onClick = onDismiss,
        modifier = Modifier.minimumInteractiveComponentSize()
      ) { Text("Cerrar") }
    }
  )
}
