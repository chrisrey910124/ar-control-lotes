package com.example.ui.viewmodel

import android.app.Application
import android.content.Context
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
import com.example.domain.security.RbacManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

enum class MainTab(val title: String) {
    DASHBOARD("Métricas"),
    PLANO("Plano 2D"),
    LOTES("Inventario"),
    COTIZADOR("Cotizador"),
    CLIENTES("Clientes CRM"),
    COBRANZA("Cobranza & Comisiones")
}

class MainViewModel(
    application: Application,
    private val savedStateHandle: SavedStateHandle = SavedStateHandle()
) : AndroidViewModel(application) {

    private companion object {
        const val KEY_TAB = "selected_tab"
        const val KEY_DARK_THEME = "dark_theme"
        const val KEY_ROLE = "current_role"
        const val KEY_SELECTED_LOT_ID = "selected_lot_id"
        const val KEY_CALC_PRICE = "calc_price"
        const val KEY_CALC_DOWN_PCT = "calc_down_pct"
        const val KEY_CALC_TERM_MONTHS = "calc_term_months"
        const val KEY_CALC_ANNUAL_RATE = "calc_annual_rate"
        const val KEY_CALC_DISCOUNT = "calc_discount"
        const val KEY_CALC_PRIOR_DEPOSITS = "calc_prior_deposits"
        const val KEY_CALC_FREQUENCY = "calc_frequency"
    }

    private val database = AppDatabase.getInstance(application)
    private val repository = ARControlLotesRepository(database)

    val syncState: StateFlow<CloudSyncState> = repository.syncState

    val projects: StateFlow<List<Project>> = repository.allProjects
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val lots: StateFlow<List<Lot>> = repository.allLots
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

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

    private val _selectedTab = MutableStateFlow(
        savedStateHandle.get<String>(KEY_TAB)
            ?.let { name -> MainTab.entries.firstOrNull { it.name == name } }
            ?: MainTab.DASHBOARD
    )
    val selectedTab: StateFlow<MainTab> = _selectedTab.asStateFlow()

    private val _isDarkTheme = MutableStateFlow(savedStateHandle.get<Boolean>(KEY_DARK_THEME) ?: true)
    val isDarkTheme: StateFlow<Boolean> = _isDarkTheme.asStateFlow()

    private val _currentRole = MutableStateFlow(
        savedStateHandle.get<String>(KEY_ROLE)
            ?.let { code -> ErpRole.entries.firstOrNull { it.code == code } }
            ?: ErpRole.SUPERADMIN
    )
    val currentRole: StateFlow<ErpRole> = _currentRole.asStateFlow()

    private val _selectedLot = MutableStateFlow<Lot?>(null)
    val selectedLot: StateFlow<Lot?> = _selectedLot.asStateFlow()

    private val _calculatorPrice = MutableStateFlow(savedStateHandle.get<Double>(KEY_CALC_PRICE) ?: 560000.0)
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
            canAuthorize = RbacManager.canPerformAction(_currentRole.value, ErpModule.SALES, ErpAction.AUTHORIZE)
        )
    )
    val financingResult: StateFlow<FinancingPlanResult> = _financingResult.asStateFlow()

    private val _isAiLoading = MutableStateFlow(false)
    val isAiLoading: StateFlow<Boolean> = _isAiLoading.asStateFlow()

    // Chat History for AR AI Assistant
    private val _aiMessages = MutableStateFlow(
        listOf(
            ArAiAssistant.AiMessage(
                isUser = false,
                text = "¡Hola! Soy tu Asistente AR AI. Estoy conectado a la base de datos de 'Residencial Campestre Los Encinos' en tiempo real. Puedes preguntarme sobre disponibilidad, ventas, cobranza o el lote más conveniente."
            )
        )
    )
    val aiMessages: StateFlow<List<ArAiAssistant.AiMessage>> = _aiMessages.asStateFlow()

    init {
        viewModelScope.launch {
            repository.seedInitialDataIfNeeded()
        }
        viewModelScope.launch {
            lots.collectLatest { lotList ->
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

    fun setTab(tab: MainTab) {
        _selectedTab.value = tab
        savedStateHandle[KEY_TAB] = tab.name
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
            repository.syncWithCloud()
        }
    }

    fun toggleTheme() {
        val next = !_isDarkTheme.value
        _isDarkTheme.value = next
        savedStateHandle[KEY_DARK_THEME] = next
    }

    fun setRole(role: ErpRole) {
        _currentRole.value = role
        savedStateHandle[KEY_ROLE] = role.code
    }

    fun canPerform(module: ErpModule, action: ErpAction): Boolean {
        return RbacManager.canPerformAction(_currentRole.value, module, action)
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
        _calculatorPrice.value = price
        _calculatorDownPaymentPct.value = downPaymentPct
        _calculatorTermMonths.value = termMonths
        _calculatorAnnualRate.value = annualRate
        _calculatorDiscount.value = discountAmount
        _calculatorPriorDeposits.value = priorDeposits
        _calculatorFrequency.value = frequency

        savedStateHandle[KEY_CALC_PRICE] = price
        savedStateHandle[KEY_CALC_DOWN_PCT] = downPaymentPct
        savedStateHandle[KEY_CALC_TERM_MONTHS] = termMonths
        savedStateHandle[KEY_CALC_ANNUAL_RATE] = annualRate
        savedStateHandle[KEY_CALC_DISCOUNT] = discountAmount
        savedStateHandle[KEY_CALC_PRIOR_DEPOSITS] = priorDeposits
        savedStateHandle[KEY_CALC_FREQUENCY] = frequency.name

        _financingResult.value = FinancingEngine.calculatePlan(
            totalPrice = price,
            downPaymentPercentage = downPaymentPct,
            termMonths = termMonths,
            annualInterestRate = annualRate,
            discountAmount = discountAmount,
            priorDeposits = priorDeposits,
            frequency = frequency,
            canAuthorize = canPerform(ErpModule.SALES, ErpAction.AUTHORIZE)
        )
    }

    fun updateLotStatus(lotId: Long, newStatus: LotStatus) {
        if (!canPerform(ErpModule.LOTS, ErpAction.EDIT)) return
        viewModelScope.launch {
            repository.updateLotStatus(lotId, newStatus)
            if (_selectedLot.value?.id == lotId) {
                _selectedLot.value = _selectedLot.value?.copy(status = newStatus)
            }
        }
    }

    fun createReservation(
        lotId: Long,
        clientId: Long,
        depositAmount: Double,
        advisorName: String = "ChrisRey91",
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
            if (result.isSuccess && _selectedLot.value?.id == lotId) {
                _selectedLot.value = _selectedLot.value?.copy(status = LotStatus.RESERVED)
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
        viewModelScope.launch {
            val result = repository.cancelReservationWithReason(
                lotId = lotId,
                reservationId = reservationId,
                reason = reason,
                hasCancelPermission = canPerform(ErpModule.RESERVATIONS, ErpAction.CANCEL)
            )
            if (result.isSuccess && _selectedLot.value?.id == lotId) {
                _selectedLot.value = _selectedLot.value?.copy(status = LotStatus.AVAILABLE)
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
        advisorName: String = "ChrisRey91",
        onComplete: (Result<FinancingPlanResult>) -> Unit
    ) {
        viewModelScope.launch {
            val result = repository.createSaleFromLot(
                lotId = lotId,
                clientId = clientId,
                discountAmount = discountAmount,
                downPaymentPercentage = downPaymentPct,
                termCount = termCount,
                annualInterestRate = annualRate,
                frequency = frequency,
                advisorName = advisorName,
                hasCreatePermission = canPerform(ErpModule.SALES, ErpAction.CREATE),
                hasAuthorizePermission = canPerform(ErpModule.SALES, ErpAction.AUTHORIZE)
            )
            if (result.isSuccess && _selectedLot.value?.id == lotId) {
                _selectedLot.value = _selectedLot.value?.copy(status = LotStatus.SOLD)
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
        advisorName: String = "ChrisRey91",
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
            onComplete(result)
        }
    }

    fun liquidateCommission(commissionId: Long) {
        viewModelScope.launch {
            repository.liquidateCommission(commissionId)
        }
    }

    fun createClient(
        fullName: String,
        phone: String,
        email: String,
        rfc: String,
        address: String,
        notes: String,
        advisorName: String = "ChrisRey91"
    ) {
        viewModelScope.launch {
            repository.insertClient(
                Client(
                    fullName = fullName,
                    phone = phone,
                    email = email,
                    identificationNumber = rfc,
                    address = address,
                    notes = notes,
                    status = "PROSPECTO",
                    assignedAdvisor = advisorName
                )
            )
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
                lotDescription = if (currentLot != null) "${currentLot.blockNumber} ${currentLot.lotNumber} (${currentLot.areaM2} m²)" else "Lote Cotizado Personalizado",
                clientId = null,
                clientName = clientName.ifBlank { "Prospecto General" },
                clientPhone = clientPhone,
                areaM2 = currentLot?.areaM2 ?: (result.totalPrice / 2800.0),
                pricePerM2 = currentLot?.pricePerM2 ?: 2800.0,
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
        }
    }

    /**
     * Sends a query to the AR AI Assistant and generates real-time answers.
     */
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
                    roleCode = _currentRole.value.code,
                    humanConfirmed = humanConfirmed
                )
                val aiMsg = ArAiAssistant.AiMessage(
                    isUser = false,
                    text = answer,
                    requiresConfirmation = needsConfirmation
                )
                _aiMessages.value = _aiMessages.value + aiMsg
            } finally {
                _isAiLoading.value = false
            }
        }
    }

    /**
     * Generates a full JSON database backup and opens sharing dialog.
     */
    fun exportBackup(context: Context) {
        viewModelScope.launch {
            val json = BackupManager.exportDatabaseToJson(database)
            BackupManager.shareBackupJson(context, json)
        }
    }
}
