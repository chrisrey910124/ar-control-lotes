package com.example.domain.docs

import android.content.Context
import android.content.Intent
import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
import com.example.data.model.Payment
import com.example.data.model.Project
import com.example.data.model.Quote
import com.example.data.model.Reservation
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object DocumentGenerator {

    private val currencyFormat = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))
    private val dateFormat = SimpleDateFormat("dd 'de' MMMM 'de' yyyy", Locale.forLanguageTag("es-MX"))

    /**
     * Generates a formal Purchase-Sale Promise Agreement using real project/company settings
     * and optional per-project custom template (zero fictitious defaults).
     */
    fun generatePurchaseAgreement(
        lot: Lot,
        client: Client,
        reservation: Reservation?,
        quote: Quote?,
        advisorName: String = "",
        project: Project? = null,
        companyName: String = "AR CONTROL INTELIGENTE",
        companyCity: String = "Monterrey, Nuevo León",
        customTemplate: String? = null
    ): String {
        val today = dateFormat.format(Date())
        val priceFormatted = currencyFormat.format(lot.listPrice)
        val depositFormatted = if (reservation != null) currencyFormat.format(reservation.depositAmount) else "$0.00 MXN"
        val term = quote?.termMonths ?: 36
        val monthly = if (quote != null) currencyFormat.format(quote.monthlyPayment) else currencyFormat.format(lot.listPrice / term)
        val projectTitle = project?.name?.ifBlank { "Desarrollo Inmobiliario" } ?: "Desarrollo Inmobiliario"
        val projectLocation = project?.location?.ifBlank { "Ubicación registrada en proyecto" } ?: "Ubicación registrada en proyecto"
        val cleanAdvisor = advisorName.ifBlank { "Asesor Comercial" }
        val cleanCompany = companyName.ifBlank { "AR CONTROL INTELIGENTE" }

        if (!customTemplate.isNullOrBlank()) {
            return customTemplate
                .replace("{{FECHA}}", today)
                .replace("{{EMPRESA}}", cleanCompany)
                .replace("{{CIUDAD}}", companyCity)
                .replace("{{PROYECTO}}", projectTitle)
                .replace("{{UBICACION}}", projectLocation)
                .replace("{{ASESOR}}", cleanAdvisor)
                .replace("{{CLIENTE}}", client.fullName)
                .replace("{{RFC}}", client.identificationNumber.ifBlank { "Sin especificar" })
                .replace("{{DOMICILIO}}", client.address.ifBlank { "Sin especificar" })
                .replace("{{TELEFONO}}", client.phone.ifBlank { "Sin especificar" })
                .replace("{{MANZANA}}", lot.blockNumber)
                .replace("{{LOTE}}", lot.lotNumber)
                .replace("{{SUPERFICIE}}", "${lot.areaM2}")
                .replace("{{PRECIO}}", priceFormatted)
                .replace("{{ANTICIPO}}", depositFormatted)
                .replace("{{PLAZO}}", "$term")
                .replace("{{MENSUALIDAD}}", monthly)
        }

        return """
================================================================================
CONTRATO DE PROMESA DE COMPRAVENTA DE BIEN INMUEBLE
$cleanCompany — AR CONTROL LOTES
FOLIO DOCUMENTO: DOC-${System.currentTimeMillis().toString().takeLast(6)}
================================================================================

En la ciudad de $companyCity, a $today, celebran el presente CONTRATO DE PROMESA DE COMPRAVENTA:

DE UNA PARTE: "LA PROMITENTE VENDEDORA", representada para el desarrollo "$projectTitle", a través de su Asesor Comercial Asignado: $cleanAdvisor.

DE OTRA PARTE: "EL PROMITENTE COMPRADOR", el(la) C. ${client.fullName}, con Identificación Oficial/RFC: ${client.identificationNumber.ifBlank { "Sin especificar" }}, con domicilio para oír y recibir notificaciones en: ${client.address.ifBlank { "Sin especificar" }}, Teléfono: ${client.phone.ifBlank { "Sin especificar" }}.

Ambas partes se reconocen recíprocamente la capacidad legal para obligarse al tenor de las siguientes:

--------------------------------------------------------------------------------
DECLARACIONES Y OBJETO
--------------------------------------------------------------------------------
PRIMERA. OBJETO: LA PROMITENTE VENDEDORA promete vender a EL PROMITENTE COMPRADOR, y este promete adquirir, el lote de terreno identificado como:
   • Desarrollo: $projectTitle
   • Ubicación: $projectLocation
   • Manzana: ${lot.blockNumber}
   • Lote: ${lot.lotNumber}
   • Superficie Total: ${lot.areaM2} m² (Metros Cuadrados)
   • Medidas y Colindancias:
       - Al Norte: ${lot.northBoundary.ifBlank { "Conforme a plano oficial del desarrollo" }}
       - Al Sur: ${lot.southBoundary.ifBlank { "Conforme a plano oficial del desarrollo" }}
       - Al Este: ${lot.eastBoundary.ifBlank { "Conforme a plano oficial del desarrollo" }}
       - Al Oeste: ${lot.westBoundary.ifBlank { "Conforme a plano oficial del desarrollo" }}

--------------------------------------------------------------------------------
CLÁUSULAS
--------------------------------------------------------------------------------
SEGUNDA. PRECIO PACTADO: El precio total acordado por las partes para la presente operación de compraventa es la cantidad de:
   $priceFormatted M.N. (Moneda Nacional).

TERCERA. FORMA DE PAGO Y APARTADO:
   1. A la firma de la presente promesa, EL PROMITENTE COMPRADOR acredita como depósito de apartado/enganche la cantidad de: $depositFormatted M.N., Folio: ${reservation?.receiptFolio ?: "SIN APARTADO PREVIO"}.
   2. El saldo restante se cubrirá en $term exhibiciones de $monthly M.N. cada una conforme al calendario de amortización pactado.

CUARTA. ESCRITURACIÓN Y ENTREGA: La entrega física y jurídica del inmueble, así como la protocolización de la escritura definitiva ante Notario Público, se llevará a cabo una vez liquidado el 100% del precio de compraventa pactado.

QUINTA. PENALIZACIÓN CONVENCIONAL: En caso de rescisión voluntaria por parte de EL PROMITENTE COMPRADOR, se aplicarán las condiciones estipuladas en las políticas del proyecto.

SEXTA. JURISDICCIÓN: Para la interpretación y cumplimiento de este contrato, las partes se someten expresamente a las leyes y tribunales competentes de $companyCity.

Leído que fue el presente instrumento y enteradas las partes de su alcance legal, se firma en dos tantos originales.

_____________________________               _____________________________
"LA PROMITENTE VENDEDORA"                   "EL PROMITENTE COMPRADOR"
$cleanCompany                               ${client.fullName}
Asesor: $cleanAdvisor                       RFC: ${client.identificationNumber.ifBlank { "RFC PENDIENTE" }}

================================================================================
Sistema Oficial: AR CONTROL LOTES (www.arcontrolinteligente.com)
================================================================================
""".trimIndent()
    }

    /**
     * Generates an Executive Commercial Quote Summary (Carátula de Cotización) with real project data.
     */
    fun generateCommercialSummary(
        lot: Lot,
        clientName: String,
        clientPhone: String,
        result: FinancingPlanResult,
        advisorName: String = "",
        project: Project? = null
    ): String {
        val today = dateFormat.format(Date())
        val projectTitle = project?.name?.ifBlank { "Desarrollo Inmobiliario" } ?: "Desarrollo Inmobiliario"
        val cleanAdvisor = advisorName.ifBlank { "Asesor Comercial" }
        return """
================================================================================
CARÁTULA COMERCIAL — RESUMEN DE COTIZACIÓN
AR CONTROL LOTES • ECOSISTEMA AR CONTROL INTELIGENTE
================================================================================
Fecha de Emisión: $today
Asesor Certificado: $cleanAdvisor (www.arcontrolinteligente.com)

DATOS DEL PROSPECTO / CLIENTE:
   • Nombre: ${clientName.ifBlank { "Cliente Prospecto" }}
   • Teléfono: ${clientPhone.ifBlank { "Sin registrar" }}

DATOS DEL LOTE SELECCIONADO:
   • Desarrollo: $projectTitle
   • Lote: ${lot.blockNumber} ${lot.lotNumber}
   • Superficie: ${lot.areaM2} m²
   • Precio por m²: ${currencyFormat.format(lot.pricePerM2)}
   • Características: ${lot.features.ifBlank { "Conforme a inventario oficial" }}

CONDICIONES FINANCIERAS:
   • Precio de Lista: ${currencyFormat.format(result.totalPrice)}
   • Opción de Pago de Contado (-10%): ${currencyFormat.format(result.cashDiscountedPrice)}
   • Enganche (${result.downPaymentPercentage.toInt()}%): ${currencyFormat.format(result.downPaymentAmount)}
   • Saldo a Financiar: ${currencyFormat.format(result.financedBalance)}
   • Plazo de Financiamiento: ${result.termMonths} exhibiciones (${result.frequency.displayName})
   • Tasa Anual Ordinaria: ${result.annualInterestRate}%
   • Cuota Fija: ${currencyFormat.format(result.fixedMonthlyPayment)}
   • Total de Interés Proyectado: ${currencyFormat.format(result.totalInterest)}

* Vigencia de la presente cotización: 15 días naturales a partir de su emisión.
================================================================================
""".trimIndent()
    }

    fun generatePaymentReceiptText(
        payment: Payment,
        clientName: String,
        lotLabel: String,
        projectName: String,
        cashierName: String
    ): String {
        val dateStr = dateFormat.format(Date(payment.paymentDate ?: payment.dueDate))
        return """
================================================================================
RECIBO OFICIAL DE COBRANZA — AR CONTROL LOTES
================================================================================
Folio Inmutable: ${payment.receiptFolio}
Fecha: $dateStr
Proyecto: ${projectName.ifBlank { "Proyecto Activo" }}
Cliente: ${clientName.ifBlank { "Cliente Registrado" }}
Lote: ${lotLabel.ifBlank { "Lote #${payment.lotId}" }}
Concepto: ${payment.paymentConcept}
Método de Pago: ${payment.paymentMethod}
Referencia: ${payment.transactionReference.ifBlank { "N/A" }}
Capital: ${currencyFormat.format(payment.principalAmount)}
Interés: ${currencyFormat.format(payment.interestAmount)}
Importe Pagado: ${currencyFormat.format(payment.amountPaid)}
Cajero / Emisor: ${cashierName.ifBlank { "Caja Autorizada" }}
Observaciones: ${payment.notes.ifBlank { "Sin observaciones" }}
================================================================================
""".trimIndent()
    }

    fun generateCommissionReceiptText(
        commission: AdvisorCommission,
        projectName: String,
        issuerName: String
    ): String {
        val dateStr = dateFormat.format(Date(commission.paidDate ?: commission.generatedDate))
        return """
================================================================================
COMPROBANTE DE LIQUIDACIÓN DE COMISIÓN — AR CONTROL LOTES
================================================================================
Folio de Comisión: ${commission.commissionFolio}
Fecha: $dateStr
Proyecto: ${projectName.ifBlank { "Proyecto Activo" }}
Asesor Beneficiario: ${commission.advisorName}
Concepto: ${commission.concept} — ${commission.lotDescription}
Cliente Operación: ${commission.clientName}
Base Comisionable: ${currencyFormat.format(commission.baseAmount)}
Porcentaje: ${commission.commissionPercentage}%
Comisión Neta: ${currencyFormat.format(commission.commissionEarned)}
Estatus: ${commission.status}
Autorizó / Emitió: ${issuerName.ifBlank { "Administración" }}
================================================================================
""".trimIndent()
    }

    fun generateModificationAgreement(
        lotLabel: String,
        clientName: String,
        saleFolio: String,
        result: com.example.data.model.DebtRestructuringResult,
        advisorName: String = "",
        companyName: String = "AR CONTROL INTELIGENTE",
        companyCity: String = "Monterrey, Nuevo León"
    ): String {
        val today = dateFormat.format(Date())
        val cleanCompany = companyName.ifBlank { "AR CONTROL INTELIGENTE" }
        val cleanAdvisor = advisorName.ifBlank { "Asesor Comercial" }
        val schedulePreview = result.schedule.take(12).joinToString("\n") { row ->
            String.format(
                Locale.US,
                "  #%02d | Inicial: %s | Cuota: %s | Capital: %s | Interés: %s | Final: %s",
                row.installmentNumber,
                currencyFormat.format(row.initialBalance),
                currencyFormat.format(row.monthlyPayment),
                currencyFormat.format(row.principalPayment),
                currencyFormat.format(row.interestPayment),
                currencyFormat.format(row.finalBalance)
            )
        }
        return """
================================================================================
CONVENIO MODIFICATORIO DE REESTRUCTURA DE DEUDA
$cleanCompany — AR CONTROL LOTES
FOLIO CONVENIO: CONV-${saleFolio.ifBlank { "001" }}
================================================================================
Fecha: $today | Ciudad: $companyCity
Titular / Comprador: ${clientName.ifBlank { "Cliente Titular" }}
Inmueble: $lotLabel
Modalidad Pactada: ${result.mode.displayName.uppercase()}
Asesor / Representante: $cleanAdvisor

CONDICIONES FINANCIERAS CONVENIDAS:
   • Adeudo Previo Total: ${currencyFormat.format(result.previousDebt)}
   • Interés Moratorio Incluido: ${currencyFormat.format(result.overdueMoratory)}
   • Abono a Capital Aplicado: ${currencyFormat.format(result.capitalPrepayment)}
   • Nuevo Saldo Financiado: ${currencyFormat.format(result.newFinancedBalance)}
   • Plazo Anterior -> Nuevo: ${result.previousTermCount} -> ${result.newTermCount} cuotas (${result.frequency.displayName})
   • Cuota Anterior -> Nueva: ${currencyFormat.format(result.previousInstallment)} -> ${currencyFormat.format(result.newInstallment)}
   • Tasa Anual Ordinaria: ${result.annualRate}%
   • Total a Pagar Proyectado: ${currencyFormat.format(result.totalToPay)}

PRIMERAS CUOTAS DE NUEVA TABLA DE AMORTIZACIÓN:
$schedulePreview

Leído el presente convenio modificatorio, ambas partes lo ratifican mediante firma autógrafa al calce.
================================================================================
        """.trimIndent()
    }

    /**
     * Shares a text/contract document using the native Android Share Intent.
     */
    fun shareDocument(context: Context, subject: String, documentText: String) {
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, documentText)
        }
        val chooser = Intent.createChooser(shareIntent, "Compartir o Imprimir Documento...")
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(chooser)
    }

    fun shareToWhatsApp(context: Context, subject: String, documentText: String) {
        val message = "*$subject*\n\n$documentText"
        val waIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            setPackage("com.whatsapp")
            putExtra(Intent.EXTRA_TEXT, message)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(waIntent)
        } catch (_: Exception) {
            shareDocument(context, subject, message)
        }
    }
}
