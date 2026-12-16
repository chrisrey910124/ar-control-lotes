package com.example

import com.example.data.model.DebtRestructuringMode
import com.example.data.model.PaymentFrequency
import com.example.domain.calculator.FinancingEngine
import com.example.domain.docs.DocumentGenerator
import com.example.domain.map.KmlGeoJsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class Phase5CapabilitiesTest {

    @Test
    fun `moratory interest honors configurable grace days`() {
        val dayMs = 86_400_000L
        val due = 1_700_000_000_000L

        val withinGrace = FinancingEngine.calculateMoratoryInterest(
            overdueBalance = 10_000.0,
            dueDateMillis = due,
            referenceDateMillis = due + (4 * dayMs),
            graceDays = 5
        )
        assertTrue(withinGrace.withinGracePeriod)
        assertFalse(withinGrace.isOverdue)
        assertEquals(0.0, withinGrace.moratoryInterest, 0.01)

        val pastGrace = FinancingEngine.calculateMoratoryInterest(
            overdueBalance = 10_000.0,
            dueDateMillis = due,
            referenceDateMillis = due + (6 * dayMs),
            monthlyMoratoryRatePct = 3.0,
            graceDays = 5
        )
        assertFalse(pastGrace.withinGracePeriod)
        assertTrue(pastGrace.isOverdue)
        assertEquals(60.0, pastGrace.moratoryInterest, 0.01)
    }

    @Test
    fun `debt restructuring supports reduce payment and reduce term with zero final balance`() {
        val reducePay = FinancingEngine.calculateDebtRestructuring(
            principalBalance = 180_000.0,
            overdueMoratory = 0.0,
            capitalPrepayment = 30_000.0,
            remainingTermCount = 24,
            annualRate = 0.0,
            frequency = PaymentFrequency.MENSUAL,
            mode = DebtRestructuringMode.REDUCE_PAYMENT
        )
        assertEquals(150_000.0, reducePay.newFinancedBalance, 0.01)
        assertEquals(24, reducePay.newTermCount)
        assertEquals(6_250.0, reducePay.newInstallment, 0.01)
        assertEquals(0.0, reducePay.schedule.last().finalBalance, 0.01)

        val reduceTerm = FinancingEngine.calculateDebtRestructuring(
            principalBalance = 120_000.0,
            overdueMoratory = 0.0,
            capitalPrepayment = 20_000.0,
            remainingTermCount = 20,
            annualRate = 0.0,
            frequency = PaymentFrequency.MENSUAL,
            mode = DebtRestructuringMode.REDUCE_TERM
        )
        assertEquals(100_000.0, reduceTerm.newFinancedBalance, 0.01)
        assertTrue(reduceTerm.newTermCount < 20)
        assertEquals(0.0, reduceTerm.schedule.last().finalBalance, 0.01)
    }

    @Test
    fun `kml and geojson parser normalizes polygons and detects point in polygon`() {
        val geoJson = """
            {
              "type": "FeatureCollection",
              "features": [
                {
                  "type": "Feature",
                  "properties": { "name": "MZA-A LOTE 01", "block": "MZA-A", "lot_number": "01", "area_m2": 200 },
                  "geometry": {
                    "type": "Polygon",
                    "coordinates": [[[-100.31, 25.68], [-100.30, 25.68], [-100.30, 25.69], [-100.31, 25.69], [-100.31, 25.68]]]
                  }
                }
              ]
            }
        """.trimIndent()
        val geoLayer = KmlGeoJsonParser.parse(geoJson, "lotes.geojson")
        assertEquals("geojson", geoLayer.format)
        assertEquals(1, geoLayer.polygons.size)
        val poly = geoLayer.polygons.first()
        assertEquals("MZA-A", poly.block)
        assertEquals("01", poly.lotNumber)
        assertTrue(KmlGeoJsonParser.pointInPolygon(poly.centroid.first, poly.centroid.second, poly.normalizedPoints))

        val kml = """
            <kml><Document><Placemark><name>MZA-B LOTE 07</name>
            <Polygon><outerBoundaryIs><LinearRing>
            <coordinates>-100.32,25.68,0 -100.31,25.68,0 -100.31,25.69,0 -100.32,25.69,0 -100.32,25.68,0</coordinates>
            </LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>
        """.trimIndent()
        val kmlLayer = KmlGeoJsonParser.parse(kml, "plano.kml")
        assertEquals("kml", kmlLayer.format)
        assertEquals(1, kmlLayer.polygons.size)
        assertEquals("07", kmlLayer.polygons.first().lotNumber)
    }

    @Test
    fun `modification agreement generator formats complete clauses and signatures`() {
        val result = FinancingEngine.calculateDebtRestructuring(
            principalBalance = 160_000.0,
            overdueMoratory = 0.0,
            capitalPrepayment = 20_000.0,
            remainingTermCount = 20,
            annualRate = 6.0,
            frequency = PaymentFrequency.MENSUAL,
            mode = DebtRestructuringMode.REDUCE_PAYMENT
        )
        val doc = DocumentGenerator.generateModificationAgreement(
            lotLabel = "MZA-A L-01",
            clientName = "Carlos Mendoza",
            saleFolio = "VTA-900",
            result = result,
            advisorName = "Asesor Test",
            companyName = "Inmobiliaria Prueba",
            companyCity = "Monterrey"
        )
        assertTrue(doc.contains("CONVENIO MODIFICATORIO DE REESTRUCTURA DE DEUDA"))
        assertTrue(doc.contains("Carlos Mendoza"))
        assertTrue(doc.contains("MZA-A L-01"))
        assertTrue(doc.contains("Inmobiliaria Prueba"))
    }
}
