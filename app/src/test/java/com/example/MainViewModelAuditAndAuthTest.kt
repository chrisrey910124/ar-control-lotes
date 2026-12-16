package com.example

import android.app.Application
import androidx.lifecycle.SavedStateHandle
import androidx.test.core.app.ApplicationProvider
import com.example.domain.security.ErpRole
import com.example.ui.viewmodel.MainViewModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class MainViewModelAuditAndAuthTest {

    @Test
    fun `viewModel starts unauthenticated and completes setup plus password reset workflow`() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val vm = MainViewModel(app, SavedStateHandle())

        assertFalse("App must require login on cold start", vm.isAuthenticated.value)
        assertTrue("Initial setup should be pending before agency & admin registration", vm.isInitialSetupPending.value)
        assertTrue("Audit log starts empty without premature session entry", vm.auditLogs.value.isEmpty())

        val setupRes = vm.completePostLoginSetup(
            agencyName = "Inmobiliaria Horizonte",
            city = "Tecuala, Nayarit",
            rfc = "IHO200101ABC",
            phone = "8112345678",
            agencyEmail = "contacto@horizonte.mx",
            fiscalAddress = "Salida a Acaponeta, Boulevard Tecuala, Nayarit",
            slogan = "Patrimonio Seguro",
            logoUri = null,
            adminName = "Director General",
            adminEmail = "director@horizonte.mx",
            adminAddress = "Salida a Acaponeta, Boulevard Tecuala, Nayarit",
            adminPassword = "claveSegura2026",
            adminAvatarUri = null
        )
        assertTrue(setupRes.isSuccess)
        assertEquals("Inmobiliaria Horizonte", vm.companyProfile.value.name)
        assertTrue(vm.companyProfile.value.setupCompleted)
        assertFalse("One-time setup must not repeat after completion", vm.requiresPostLoginSetup.value)
        assertFalse("Initial setup banner must hide after setup completes", vm.isInitialSetupPending.value)
        assertTrue(
            "Fixed SUPERADMIN must remain registered",
            vm.registeredUsers.value.any { it.email == "soporte@arcontrolinteligente.com" && it.role == ErpRole.SUPERADMIN }
        )

        val resetReq = vm.requestPasswordReset(
            email = "asesor@horizonte.mx",
            fullName = "Asesor Uno",
            notes = "Olvidé mi clave"
        )
        assertTrue(resetReq.isSuccess)
        assertEquals("PENDIENTE", vm.passwordResetRequests.value.first().status)
    }

    @Test
    fun `staff habitual signature and avatar update persists while signed contracts lock except Convenio Modificatorio`() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val vm = MainViewModel(app, SavedStateHandle())

        val saUser = vm.authenticatedUser.value
        val profileRes = vm.updateUserProfileAndSignature(
            userId = saUser.id,
            fullName = "Soporte Oficial",
            avatarUri = "content://media/avatar_1",
            signatureDataUrl = "data:image/png;base64,QUJD"
        )
        assertTrue(profileRes.isSuccess)
        assertEquals("content://media/avatar_1", vm.authenticatedUser.value.avatarUri)
        assertEquals("data:image/png;base64,QUJD", vm.authenticatedUser.value.signatureDataUrl)

        val sealRes = vm.lockSignedContract(
            folio = "CTR-MZA-L01",
            clientName = "Carlos Pérez",
            advisorName = "Asesor Uno",
            clientSigDataUrl = "data:image/png;base64,Q0xJ",
            advisorSigDataUrl = "data:image/png;base64,QUJD"
        )
        assertTrue(sealRes.isSuccess)
        assertTrue(vm.isContractLocked("CTR-MZA-L01"))

        val convAttempt = vm.lockSignedContract(
            folio = "CONV-99123",
            clientName = "Carlos Pérez",
            advisorName = "Asesor Uno",
            clientSigDataUrl = "data:image/png;base64,Q0xJ",
            advisorSigDataUrl = "data:image/png;base64,QUJD"
        )
        assertTrue("Convenio Modificatorio must stay editable", convAttempt.isFailure)
        assertFalse(vm.isContractLocked("CONV-99123"))
    }

    @Test
    fun `SUPERADMIN actions are strictly excluded from auditLogs and CSV export while ADMIN actions include Android OS`() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val vm = MainViewModel(app, SavedStateHandle())

        vm.setAuthenticatedRole(ErpRole.SUPERADMIN)
        vm.recordAudit("PRUEBA_SA", "GOBERNANZA", "No debe registrarse")
        assertTrue("SUPERADMIN must never appear in auditLogs", vm.auditLogs.value.isEmpty())
        assertFalse(vm.exportUsageAnalyticsCsv().contains("SUPERADMIN"))

        vm.setAuthenticatedRole(ErpRole.ADMINISTRADOR)
        vm.recordAudit("PRUEBA_ADMIN", "LOTES", "Registro operativo")
        assertTrue(vm.auditLogs.value.isNotEmpty())
        assertTrue(vm.auditLogs.value.all { it.userRole == "ADMINISTRADOR" })
        val entry = vm.auditLogs.value.first()
        assertEquals("PRUEBA_ADMIN", entry.action)
        assertEquals("ADMINISTRADOR", entry.userRole)
        assertTrue("Device telemetry must include Android OS/API", entry.deviceName.contains("Android"))
        assertFalse(vm.exportUsageAnalyticsCsv().contains("SUPERADMIN"))
    }
}
