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
        assertTrue("Audit log starts empty without premature session entry", vm.auditLogs.value.isEmpty())

        val setupRes = vm.completeFirstRunSetup(
            agencyName = "Inmobiliaria Horizonte",
            city = "Monterrey, NL",
            rfc = "IHO200101ABC",
            phone = "8112345678",
            agencyEmail = "contacto@horizonte.mx",
            fiscalAddress = "Av. Constitución 100",
            slogan = "Patrimonio Seguro",
            superName = "Director General",
            superEmail = "director@horizonte.mx",
            superPassword = "claveSegura2026"
        )
        assertTrue(setupRes.isSuccess)
        assertEquals("Inmobiliaria Horizonte", vm.companyProfile.value.name)
        assertTrue(vm.companyProfile.value.setupCompleted)

        val resetReq = vm.requestPasswordReset(
            email = "asesor@horizonte.mx",
            fullName = "Asesor Uno",
            notes = "Olvidé mi clave"
        )
        assertTrue(resetReq.isSuccess)
        assertEquals("PENDIENTE", vm.passwordResetRequests.value.first().status)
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
