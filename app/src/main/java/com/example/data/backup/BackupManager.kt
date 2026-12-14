package com.example.data.backup

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.example.data.local.AppDatabase
import com.example.data.remote.toDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object BackupManager {

    suspend fun exportDatabaseToJson(database: AppDatabase): String = withContext(Dispatchers.IO) {
        val root = JSONObject()

        // Metadata Header
        val metadata = JSONObject().apply {
            put("ecosystem", "AR CONTROL INTELIGENTE")
            put("product", "AR CONTROL LOTES")
            put("author", "AR CONTROL INTELIGENTE")
            put("officialWebsite", "www.arcontrolinteligente.com")
            put("version", "1.0")
            put("timestamp", System.currentTimeMillis())
            put("dateFormatted", SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(Date()))
        }
        root.put("metadata", metadata)

        // 1. Projects
        val projects = database.projectDao().getAllProjects().first()
        val projectsArray = JSONArray()
        projects.forEach { p ->
            val pJson = JSONObject().apply {
                put("id", p.id)
                put("name", p.name)
                put("code", p.code)
                put("description", p.description)
                put("location", p.location)
                put("totalStages", p.totalStages)
                put("totalLots", p.totalLots)
            }
            projectsArray.put(pJson)
        }
        root.put("projects", projectsArray)

        // 2. Lots
        val lots = database.lotDao().getAllLots().first()
        val lotsArray = JSONArray()
        lots.forEach { lot ->
            val lJson = JSONObject().apply {
                put("id", lot.id)
                put("blockNumber", lot.blockNumber)
                put("lotNumber", lot.lotNumber)
                put("areaM2", lot.areaM2)
                put("pricePerM2", lot.pricePerM2)
                put("listPrice", lot.listPrice)
                put("cashPrice", lot.cashPrice)
                put("status", lot.status.name)
                put("features", lot.features)
                put("canvasX", lot.canvasX)
                put("canvasY", lot.canvasY)
            }
            lotsArray.put(lJson)
        }
        root.put("lots", lotsArray)

        // 3. Clients
        val clients = database.clientDao().getAllClients().first()
        val clientsArray = JSONArray()
        clients.forEach { c ->
            val cJson = JSONObject().apply {
                put("id", c.id)
                put("fullName", c.fullName)
                put("phone", c.phone)
                put("email", c.email)
                put("identificationNumber", c.identificationNumber)
                put("assignedAdvisor", c.assignedAdvisor)
                put("status", c.status)
            }
            clientsArray.put(cJson)
        }
        root.put("clients", clientsArray)

        // 4. Quotes
        val quotes = database.quoteDao().getAllQuotes().first()
        val quotesArray = JSONArray()
        quotes.forEach { q ->
            val qJson = JSONObject().apply {
                put("id", q.id)
                put("folio", q.quoteFolio)
                put("clientName", q.clientName)
                put("lotDescription", q.lotDescription)
                put("totalPrice", q.totalPrice)
                put("termMonths", q.termMonths)
                put("monthlyPayment", q.monthlyPayment)
            }
            quotesArray.put(qJson)
        }
        root.put("quotes", quotesArray)

        // 5. Payments
        val payments = database.paymentDao().getAllPayments().first()
        val paymentsArray = JSONArray()
        payments.forEach { pay ->
            val payJson = JSONObject().apply {
                put("id", pay.id)
                put("folio", pay.receiptFolio)
                put("lotId", pay.lotId)
                put("clientId", pay.clientId)
                put("concept", pay.paymentConcept)
                put("amountPaid", pay.amountPaid)
                put("paymentMethod", pay.paymentMethod)
                put("reference", pay.transactionReference)
            }
            paymentsArray.put(payJson)
        }
        root.put("payments", paymentsArray)

        // 6. Reservations
        val reservations = database.reservationDao().getAllReservations().first()
        val reservationsArray = JSONArray()
        reservations.forEach { res ->
            val resJson = JSONObject().apply {
                put("id", res.id)
                put("folio", res.reservationFolio)
                put("receiptFolio", res.receiptFolio)
                put("lotId", res.lotId)
                put("clientId", res.clientId)
                put("clientName", res.clientName)
                put("advisorName", res.advisorName)
                put("depositAmount", res.depositAmount)
                put("status", res.status)
            }
            reservationsArray.put(resJson)
        }
        root.put("reservations", reservationsArray)

        // 7. Commissions
        val commissions = database.advisorCommissionDao().getAllCommissions().first()
        val commissionsArray = JSONArray()
        commissions.forEach { com ->
            val comJson = JSONObject().apply {
                put("id", com.id)
                put("folio", com.commissionFolio)
                put("advisorName", com.advisorName)
                put("concept", com.concept)
                put("commissionEarned", com.commissionEarned)
                put("status", com.status)
            }
            commissionsArray.put(comJson)
        }
        root.put("commissions", commissionsArray)

        return@withContext root.toString(2)
    }

    /**
     * Saves JSON to local storage and launches native sharing Intent.
     */
    fun shareBackupJson(context: Context, jsonContent: String) {
        val fileName = "ar_control_lotes_backup_${System.currentTimeMillis()}.json"
        val file = File(context.cacheDir, fileName)
        FileOutputStream(file).use { out ->
            out.write(jsonContent.toByteArray(Charsets.UTF_8))
        }

        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/json"
            putExtra(Intent.EXTRA_SUBJECT, "Copia de Seguridad AR CONTROL LOTES - ${SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())}")
            putExtra(Intent.EXTRA_TEXT, jsonContent)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val chooser = Intent.createChooser(shareIntent, "Exportar Copia de Seguridad JSON...")
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(chooser)
    }
}
