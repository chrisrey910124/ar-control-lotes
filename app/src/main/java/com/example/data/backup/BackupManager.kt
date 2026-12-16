package com.example.data.backup

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.example.data.local.AppDatabase
import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Project
import com.example.data.model.Stage
import com.example.data.model.SyncStatus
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
                put("projectId", lot.projectId)
                put("stageId", lot.stageId)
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

    fun validateBackupJson(rawJson: String): Result<JSONObject> {
        if (rawJson.isBlank()) {
            return Result.failure(IllegalArgumentException("El archivo de respaldo está vacío."))
        }
        return try {
            val root = JSONObject(rawJson)
            val metadata = root.optJSONObject("metadata")
                ?: return Result.failure(IllegalArgumentException("El respaldo no contiene bloque metadata válido."))
            val product = metadata.optString("product", "")
            if (product != "AR CONTROL LOTES") {
                return Result.failure(IllegalArgumentException("El respaldo no pertenece al producto AR CONTROL LOTES."))
            }
            val requiredArrays = listOf("projects", "lots", "clients")
            for (key in requiredArrays) {
                if (!root.has(key) || root.optJSONArray(key) == null) {
                    return Result.failure(IllegalArgumentException("Estructura inválida: falta el arreglo '$key'."))
                }
            }
            val optionalArrays = listOf("quotes", "payments", "reservations", "commissions")
            for (key in optionalArrays) {
                if (root.has(key) && root.optJSONArray(key) == null) {
                    return Result.failure(IllegalArgumentException("Estructura inválida: '$key' debe ser un arreglo JSON."))
                }
            }
            Result.success(root)
        } catch (e: Exception) {
            Result.failure(IllegalArgumentException("Archivo JSON corrupto o malformado: ${e.message ?: "error de sintaxis"}"))
        }
    }

    suspend fun importDatabaseFromJson(database: AppDatabase, rawJson: String): Result<Int> = withContext(Dispatchers.IO) {
        val validation = validateBackupJson(rawJson)
        if (validation.isFailure) {
            return@withContext Result.failure(validation.exceptionOrNull() ?: IllegalArgumentException("Respaldo inválido"))
        }
        val root = validation.getOrThrow()
        val now = System.currentTimeMillis()
        var restoredCount = 0

        val projectsArray = root.optJSONArray("projects") ?: JSONArray()
        val projectIdMap = mutableMapOf<Long, Long>()
        val stageIdMap = mutableMapOf<Long, Long>()

        for (i in 0 until projectsArray.length()) {
            val pObj = projectsArray.optJSONObject(i) ?: continue
            val origId = pObj.optLong("id", (i + 1).toLong())
            val projName = pObj.optString("name", "").trim()
            val projCode = pObj.optString("code", "").trim()
            if (projName.isBlank()) continue
            val insertedProjId = database.projectDao().insertProject(
                Project(
                    id = origId.takeIf { it > 0L } ?: 0L,
                    name = projName,
                    code = projCode.ifBlank { "PRJ-${i + 1}" },
                    description = pObj.optString("description", ""),
                    location = pObj.optString("location", ""),
                    totalStages = pObj.optInt("totalStages", 1).coerceAtLeast(1),
                    totalLots = pObj.optInt("totalLots", 0).coerceAtLeast(0),
                    syncStatus = SyncStatus.PENDING_INSERT,
                    lastUpdatedAt = now
                )
            )
            projectIdMap[origId] = insertedProjId
            val existingStages = database.stageDao().getStagesByProject(insertedProjId).first()
            val stageId = existingStages.firstOrNull()?.id ?: database.stageDao().insertStage(
                Stage(
                    projectId = insertedProjId,
                    stageNumber = 1,
                    name = "Etapa 1",
                    isReleased = true
                )
            )
            stageIdMap[insertedProjId] = stageId
            restoredCount++
        }

        val lotsArray = root.optJSONArray("lots") ?: JSONArray()
        if (lotsArray.length() > 0 && projectIdMap.isEmpty()) {
            val existingProjects = database.projectDao().getAllProjects().first()
            val fallbackProjId = existingProjects.firstOrNull()?.id ?: database.projectDao().insertProject(
                Project(
                    name = "Proyecto Restaurado",
                    code = "REST-01",
                    description = "Proyecto creado al restaurar respaldo JSON",
                    location = "",
                    totalStages = 1,
                    totalLots = lotsArray.length(),
                    syncStatus = SyncStatus.PENDING_INSERT,
                    lastUpdatedAt = now
                )
            )
            val fallbackStage = database.stageDao().getStagesByProject(fallbackProjId).first().firstOrNull()?.id
                ?: database.stageDao().insertStage(Stage(projectId = fallbackProjId, stageNumber = 1, name = "Etapa 1", isReleased = true))
            projectIdMap[1L] = fallbackProjId
            stageIdMap[fallbackProjId] = fallbackStage
        }

        val defaultProjId = projectIdMap.values.firstOrNull()
        for (i in 0 until lotsArray.length()) {
            val lObj = lotsArray.optJSONObject(i) ?: continue
            val rawProjId = lObj.optLong("projectId", 1L)
            val resolvedProjId = projectIdMap[rawProjId] ?: defaultProjId ?: continue
            val resolvedStageId = stageIdMap[resolvedProjId] ?: continue
            val statusName = lObj.optString("status", LotStatus.AVAILABLE.name)
            val parsedStatus = LotStatus.entries.firstOrNull { it.name == statusName } ?: LotStatus.AVAILABLE
            val block = lObj.optString("blockNumber", "MZA-A").ifBlank { "MZA-A" }
            val lotNum = lObj.optString("lotNumber", "L-${i + 1}").ifBlank { "L-${i + 1}" }
            val lotId = lObj.optLong("id", 0L)
            database.lotDao().insertLot(
                Lot(
                    id = lotId.takeIf { it > 0L } ?: 0L,
                    projectId = resolvedProjId,
                    stageId = resolvedStageId,
                    blockNumber = block,
                    lotNumber = lotNum,
                    areaM2 = lObj.optDouble("areaM2", 200.0),
                    pricePerM2 = lObj.optDouble("pricePerM2", 2500.0),
                    listPrice = lObj.optDouble("listPrice", 500000.0),
                    cashPrice = lObj.optDouble("cashPrice", 450000.0),
                    status = parsedStatus,
                    features = lObj.optString("features", ""),
                    canvasX = lObj.optDouble("canvasX", (60 + (i % 6) * 114).toDouble()).toFloat(),
                    canvasY = lObj.optDouble("canvasY", (70 + (i / 6) * 165).toDouble()).toFloat(),
                    syncStatus = SyncStatus.PENDING_INSERT,
                    lastUpdatedAt = now
                )
            )
            restoredCount++
        }

        val clientsArray = root.optJSONArray("clients") ?: JSONArray()
        for (i in 0 until clientsArray.length()) {
            val cObj = clientsArray.optJSONObject(i) ?: continue
            val fullName = cObj.optString("fullName", "").trim()
            if (fullName.isBlank()) continue
            val cId = cObj.optLong("id", 0L)
            database.clientDao().insertClient(
                Client(
                    id = cId.takeIf { it > 0L } ?: 0L,
                    fullName = fullName,
                    phone = cObj.optString("phone", ""),
                    email = cObj.optString("email", ""),
                    identificationNumber = cObj.optString("identificationNumber", ""),
                    assignedAdvisor = cObj.optString("assignedAdvisor", ""),
                    status = cObj.optString("status", "PROSPECTO"),
                    syncStatus = SyncStatus.PENDING_INSERT,
                    lastUpdatedAt = now
                )
            )
            restoredCount++
        }

        Result.success(restoredCount)
    }
}
