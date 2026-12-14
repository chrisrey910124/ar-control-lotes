package com.example

import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.Payment
import com.example.data.model.Project
import com.example.data.model.Reservation
import com.example.domain.ai.ArAiAssistant
import com.example.domain.docs.DocumentGenerator
import com.example.domain.security.ErpRole
import com.example.domain.security.GerenteScope
import com.example.domain.security.RbacManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GovernanceAndRadarUnitTest {

    @Test
    fun `strict SUPERADMIN to ADMINISTRADOR governance and GERENTE scopes work as specified`() {
        assertTrue(RbacManager.canRegisterRole(ErpRole.SUPERADMIN, ErpRole.ADMINISTRADOR))
        assertTrue(RbacManager.canRegisterRole(ErpRole.SUPERADMIN, ErpRole.GERENTE))
        assertFalse(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.SUPERADMIN))
        assertTrue(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.GERENTE))
        assertTrue(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.ASESOR))
        assertFalse(RbacManager.canRegisterRole(ErpRole.GERENTE, ErpRole.ASESOR))

        assertTrue(RbacManager.canPreviewRoles(ErpRole.SUPERADMIN))
        assertTrue(RbacManager.canPreviewRoles(ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canPreviewRoles(ErpRole.GERENTE))
        assertFalse(RbacManager.canPreviewRoles(ErpRole.ASESOR))
        assertFalse(RbacManager.canPreviewRoles(ErpRole.CAJA))

        assertTrue(RbacManager.canEditInterestRate(ErpRole.SUPERADMIN))
        assertTrue(RbacManager.canEditInterestRate(ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canEditInterestRate(ErpRole.GERENTE))
        assertFalse(RbacManager.canEditInterestRate(ErpRole.ASESOR))

        assertTrue(RbacManager.canManageContractTemplates(ErpRole.SUPERADMIN))
        assertTrue(RbacManager.canManageContractTemplates(ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canManageContractTemplates(ErpRole.CAJA))

        val assignedScopes = setOf(
            GerenteScope.APPROVE_SPECIAL_DISCOUNTS,
            GerenteScope.REASSIGN_CLIENTS
        )
        assertTrue(RbacManager.hasGerenteScope(ErpRole.GERENTE, GerenteScope.APPROVE_SPECIAL_DISCOUNTS, assignedScopes))
        assertFalse(RbacManager.hasGerenteScope(ErpRole.GERENTE, GerenteScope.APPROVE_CANCELLATIONS, assignedScopes))
        assertTrue(RbacManager.hasGerenteScope(ErpRole.SUPERADMIN, GerenteScope.APPROVE_CANCELLATIONS, emptySet()))
        assertFalse(RbacManager.hasGerenteScope(ErpRole.ASESOR, GerenteScope.REASSIGN_CLIENTS, assignedScopes))
    }

    @Test
    fun `empty state radar and AI return zero fictitious data`() {
        val emptyRadar = RbacManager.computePaymentRadar(
            payments = emptyList(),
            clients = emptyList(),
            reservations = emptyList()
        )
        assertEquals(0, emptyRadar.pendingCount)
        assertEquals(0.0, emptyRadar.pendingAmount, 0.001)
        assertEquals(0, emptyRadar.upcomingTodayCount)
        assertEquals(0, emptyRadar.upcoming7DaysCount)
        assertEquals(0, emptyRadar.overdueCount)
        assertEquals(0, emptyRadar.activeProspectsCount)
        assertEquals(0, emptyRadar.activeReservationsCount)

        val aiInventory = ArAiAssistant.answerQuery(
            prompt = "Resumen inventario",
            lots = emptyList(),
            clients = emptyList(),
            quotes = emptyList(),
            payments = emptyList(),
            reservations = emptyList(),
            commissions = emptyList(),
            humanConfirmed = false
        )
        assertTrue(aiInventory.contains("0"))
        assertFalse(aiInventory.contains("Los Encinos", ignoreCase = true))
        assertFalse(aiInventory.contains("ChrisRey", ignoreCase = true))
    }

    @Test
    fun `payment radar computes pending, today, upcoming 7d, overdue, prospects and reservations from real records`() {
        val now = 1_750_000_000_000L
        val day = 86_400_000L
        val payments = listOf(
            Payment(id = 1, receiptFolio = "REC-1", lotId = 1, clientId = 10, dueDate = now - 5 * day, amountDue = 5_000.0, status = "PENDIENTE"),
            Payment(id = 2, receiptFolio = "REC-2", lotId = 2, clientId = 10, dueDate = now, amountDue = 7_500.0, status = "PENDIENTE"),
            Payment(id = 3, receiptFolio = "REC-3", lotId = 3, clientId = 11, dueDate = now + 3 * day, amountDue = 10_000.0, status = "PENDIENTE"),
            Payment(id = 4, receiptFolio = "REC-4", lotId = 4, clientId = 11, dueDate = now - 10 * day, amountDue = 8_000.0, amountPaid = 8_000.0, status = "PAGADO")
        )
        val clients = listOf(
            Client(id = 10, fullName = "Cliente Uno", phone = "8111111111", status = "PROSPECTO"),
            Client(id = 11, fullName = "Cliente Dos", phone = "8122222222", status = "CLIENTE_ACTIVO")
        )
        val reservations = listOf(
            Reservation(id = 1, reservationFolio = "RES-1", lotId = 1, lotDescription = "MZA-A L-01", clientId = 10, clientName = "Cliente Uno", depositAmount = 15_000.0, status = "ACTIVA")
        )
        val radar = RbacManager.computePaymentRadar(payments, clients, reservations, nowMillis = now)
        assertEquals(3, radar.pendingCount)
        assertEquals(22_500.0, radar.pendingAmount, 0.01)
        assertEquals(1, radar.overdueCount)
        assertEquals(5_000.0, radar.overdueAmount, 0.01)
        assertEquals(1, radar.upcomingTodayCount)
        assertEquals(1, radar.upcoming7DaysCount)
        assertEquals(1, radar.activeProspectsCount)
        assertEquals(1, radar.activeReservationsCount)
    }

    @Test
    fun `receipt pre-emission validation and document generator omit hardcoded names`() {
        val invalid = RbacManager.validateReceiptPreEmission("", "", -50.0, "", "")
        assertFalse(invalid.valid)
        assertTrue(invalid.errors.size >= 4)

        val valid = RbacManager.validateReceiptPreEmission("REC-2026-001", "María López", 18_500.0, "MENSUALIDAD", "SPEI")
        assertTrue(valid.valid)

        val project = Project(id = 1, name = "Residencial Real", code = "RR-01", description = "Desc", location = "Monterrey")
        val lot = Lot(id = 1, projectId = 1, stageId = 1, blockNumber = "B", lotNumber = "L-09", areaM2 = 180.0, pricePerM2 = 3000.0, listPrice = 540_000.0, cashPrice = 500_000.0)
        val client = Client(id = 1, fullName = "María López", phone = "8112345678")
        val receipt = DocumentGenerator.generatePaymentReceiptText(
            payment = Payment(
                id = 1,
                receiptFolio = "REC-2026-001",
                lotId = lot.id,
                clientId = client.id,
                paymentConcept = "MENSUALIDAD",
                amountPaid = 18_500.0,
                paymentMethod = "SPEI",
                transactionReference = "SPEI-99"
            ),
            clientName = client.fullName,
            lotLabel = "${lot.blockNumber} ${lot.lotNumber}",
            projectName = project.name,
            cashierName = "Caja Principal"
        )
        assertTrue(receipt.contains("Residencial Real"))
        assertTrue(receipt.contains("María López"))
        assertFalse(receipt.contains("Los Encinos"))
        assertFalse(receipt.contains("ChrisRey"))
    }
}
