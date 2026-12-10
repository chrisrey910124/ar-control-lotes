package com.example.domain.docs

import android.content.Context
import android.content.Intent
import com.example.data.model.Client
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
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
     * Generates a formal Purchase-Sale Promise Agreement (Contrato de Promesa de Compraventa).
     */
    fun generatePurchaseAgreement(
        lot: Lot,
        client: Client,
        reservation: Reservation?,
        quote: Quote?,
        advisorName: String = "ChrisRey91"
    ): String {
        val today = dateFormat.format(Date())
        val priceFormatted = currencyFormat.format(lot.listPrice)
        val depositFormatted = if (reservation != null) currencyFormat.format(reservation.depositAmount) else "$10,000.00 MXN"
        val term = quote?.termMonths ?: 36
        val monthly = if (quote != null) currencyFormat.format(quote.monthlyPayment) else currencyFormat.format(lot.listPrice / term)

        return """
================================================================================
CONTRATO DE PROMESA DE COMPRAVENTA DE BIEN INMUEBLE
ECOSISTEMA AR CONTROL INTELIGENTE — AR CONTROL LOTES
FOLIO DOCUMENTO: DOC-${System.currentTimeMillis().toString().takeLast(6)}
================================================================================

En la ciudad de Monterrey, Nuevo León, a $today, celebran el presente CONTRATO DE PROMESA DE COMPRAVENTA:

DE UNA PARTE: "LA PROMITENTE VENDEDORA", representada en este acto dentro del desarrollo "Residencial Campestre Los Encinos", a través de su Asesor Comercial Asignado: $advisorName.

DE OTRA PARTE: "EL PROMITENTE COMPRADOR", el(la) C. ${client.fullName}, con Identificación Oficial/RFC: ${client.identificationNumber.ifBlank { "N/A" }}, con domicilio para oír y recibir notificaciones en: ${client.address.ifBlank { "Domicilio conocido" }}, Teléfono: ${client.phone}.

Ambas partes se reconocen recíprocamente la capacidad legal para obligarse al tenor de las siguientes:

--------------------------------------------------------------------------------
DECLARACIONES Y OBJETO
--------------------------------------------------------------------------------
PRIMERA. OBJETO: LA PROMITENTE VENDEDORA promete vender a EL PROMITENTE COMPRADOR, y este promete adquirir, el lote de terreno identificado como:
   • Desarrollo: Residencial Campestre Los Encinos
   • Ubicación: Valle Real, Carretera Nacional Km 14.5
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
   1. A la firma de la presente promesa, EL PROMITENTE COMPRADOR entrega como depósito de apartado y garantía formal la cantidad de: $depositFormatted M.N., acreditado mediante Recibo Folio: ${reservation?.receiptFolio ?: "REC-ANTICIPO-01"}.
   2. El saldo restante se cubrirá en $term mensualidades fijas y consecutivas por la cantidad de $monthly M.N. cada una, con vencimiento los días 15 de cada mes natural.

CUARTA. ESCRITURACIÓN Y ENTREGA: La entrega física y jurídica del inmueble, así como la protocolización de la escritura definitiva ante Notario Público, se llevará a cabo una vez liquidado el 100% del precio de compraventa pactado o formalizado el crédito correspondiente.

QUINTA. PENALIZACIÓN CONVENCIONAL: En caso de rescisión voluntaria por parte de EL PROMITENTE COMPRADOR, se aplicará una penalización convencional equivalente al importe del depósito de apartado, reintegrándose el excedente de conformidad con las políticas de la empresa.

SEXTA. JURISDICCIÓN: Para la interpretación y cumplimiento de este contrato, las partes se someten expresamente a las leyes y tribunales competentes de la ciudad de Monterrey, Nuevo León.

Leído que fue el presente instrumento y enteradas las partes de su alcance legal, se firma en dos tantos originales.

_____________________________               _____________________________
"LA PROMITENTE VENDEDORA"                   "EL PROMITENTE COMPRADOR"
AR CONTROL INTELIGENTE                      ${client.fullName}
Asesor: $advisorName                        RFC: ${client.identificationNumber.ifBlank { "RFC PENDIENTE" }}

================================================================================
Sistema Oficial: AR CONTROL LOTES (www.arcontrolinteligente.com)
================================================================================
""".trimIndent()
    }

    /**
     * Generates an Executive Commercial Quote Summary (Carátula de Cotización).
     */
    fun generateCommercialSummary(
        lot: Lot,
        clientName: String,
        clientPhone: String,
        result: FinancingPlanResult,
        advisorName: String = "ChrisRey91"
    ): String {
        val today = dateFormat.format(Date())
        return """
================================================================================
CARÁTULA COMERCIAL — RESUMEN DE COTIZACIÓN
AR CONTROL LOTES • ECOSISTEMA AR CONTROL INTELIGENTE
================================================================================
Fecha de Emisión: $today
Asesor Certificado: $advisorName (www.arcontrolinteligente.com)

DATOS DEL PROSPECTO / CLIENTE:
   • Nombre: ${clientName.ifBlank { "Cliente Prospecto" }}
   • Teléfono: ${clientPhone.ifBlank { "Sin registrar" }}

DATOS DEL LOTE SELECCIONADO:
   • Desarrollo: Residencial Campestre Los Encinos
   • Lote: ${lot.blockNumber} ${lot.lotNumber}
   • Superficie: ${lot.areaM2} m²
   • Precio por m²: ${currencyFormat.format(lot.pricePerM2)}
   • Características: ${lot.features.ifBlank { "Lote regular con servicios completos" }}

CONDICIONES FINANCIERAS:
   • Precio de Lista: ${currencyFormat.format(result.totalPrice)}
   • Opción de Pago de Contado (-10%): ${currencyFormat.format(result.cashDiscountedPrice)}
   • Enganche (${result.downPaymentPercentage.toInt()}%): ${currencyFormat.format(result.downPaymentAmount)}
   • Saldo a Financiar: ${currencyFormat.format(result.financedBalance)}
   • Plazo de Financiamiento: ${result.termMonths} Meses
   • Tasa Anual Ordinaria: ${result.annualInterestRate}%
   • Mensualidad Fija: ${currencyFormat.format(result.fixedMonthlyPayment)} / mes
   • Total de Interés Proyectado: ${currencyFormat.format(result.totalInterest)}

AMENIDADES INCLUIDAS:
   ✓ Acceso controlado 24/7 y barda perimetral electrificada
   ✓ Lago artificial de pesca deportiva y Casa Club con alberca
   ✓ Parques centrales, canchas deportivas y andadores ecológicos
   ✓ Servicios subterráneos a pie de lote (Agua, Drenaje, Electricidad, Fibra Óptica)

* Vigencia de la presente cotización: 15 días naturales a partir de su emisión.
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
}
