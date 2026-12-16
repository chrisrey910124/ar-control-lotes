-- ============================================================================
-- AR CONTROL LOTES — SCHEMA DE BASE DE DATOS SUPABASE / POSTGRESQL
-- Ecosistema: AR CONTROL INTELIGENTE
-- Desarrollador: ChrisRey91 (www.arcontrolinteligente.com)
-- Versión: 1.0 (Compatibilidad Total con App Android Nativa)
-- ============================================================================

-- 1. EXTENSIONES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TIPOS ENUMERADOS
DO $$ BEGIN
    CREATE TYPE lot_status_enum AS ENUM ('AVAILABLE', 'RESERVED', 'SOLD', 'BLOCKED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE sync_status_enum AS ENUM ('SYNCED', 'PENDING_INSERT', 'PENDING_UPDATE', 'PENDING_DELETE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. TABLA: PROJECTS (Desarrollos Inmobiliarios)
CREATE TABLE IF NOT EXISTS projects (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(30) UNIQUE NOT NULL,
    description TEXT,
    location VARCHAR(255) NOT NULL,
    total_stages INT DEFAULT 1,
    total_lots INT DEFAULT 0,
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TABLA: STAGES (Etapas del Desarrollo)
CREATE TABLE IF NOT EXISTS stages (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage_number INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    total_lots INT DEFAULT 0,
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (project_id, stage_number)
);

-- 5. TABLA: LOTS (Catálogo de Lotes, Medidas y Coordenadas 2D)
CREATE TABLE IF NOT EXISTS lots (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage_id BIGINT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
    block_number VARCHAR(50) NOT NULL,
    lot_number VARCHAR(50) NOT NULL,
    area_m2 NUMERIC(10, 2) NOT NULL CHECK (area_m2 > 0),
    price_per_m2 NUMERIC(12, 2) NOT NULL CHECK (price_per_m2 > 0),
    list_price NUMERIC(14, 2) NOT NULL CHECK (list_price > 0),
    cash_price NUMERIC(14, 2) NOT NULL CHECK (cash_price > 0),
    min_down_payment_percentage NUMERIC(5, 2) DEFAULT 10.00,
    max_term_months INT DEFAULT 60,
    status lot_status_enum DEFAULT 'AVAILABLE',
    features TEXT DEFAULT 'Lote habitacional regular con servicios subterráneos',
    canvas_x REAL DEFAULT 0,
    canvas_y REAL DEFAULT 0,
    canvas_width REAL DEFAULT 110,
    canvas_height REAL DEFAULT 80,
    north_boundary VARCHAR(150) DEFAULT 'Conforme a plano oficial',
    south_boundary VARCHAR(150) DEFAULT 'Conforme a plano oficial',
    east_boundary VARCHAR(150) DEFAULT 'Conforme a plano oficial',
    west_boundary VARCHAR(150) DEFAULT 'Conforme a plano oficial',
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (project_id, block_number, lot_number)
);

-- 6. TABLA: CLIENTS (CRM y Expedientes)
CREATE TABLE IF NOT EXISTS clients (
    id BIGSERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    email VARCHAR(100),
    identification_number VARCHAR(50),
    address TEXT,
    notes TEXT,
    status VARCHAR(50) DEFAULT 'PROSPECTO',
    assigned_advisor VARCHAR(100) DEFAULT 'ChrisRey91',
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. TABLA: QUOTES (Cotizaciones Comerciales)
CREATE TABLE IF NOT EXISTS quotes (
    id BIGSERIAL PRIMARY KEY,
    quote_folio VARCHAR(50) UNIQUE NOT NULL,
    lot_id BIGINT REFERENCES lots(id) ON DELETE SET NULL,
    lot_description VARCHAR(200) NOT NULL,
    client_id BIGINT REFERENCES clients(id) ON DELETE SET NULL,
    client_name VARCHAR(150) NOT NULL,
    client_phone VARCHAR(30),
    area_m2 NUMERIC(10, 2) NOT NULL,
    price_per_m2 NUMERIC(12, 2) NOT NULL,
    total_price NUMERIC(14, 2) NOT NULL,
    down_payment_percentage NUMERIC(5, 2) NOT NULL,
    down_payment_amount NUMERIC(14, 2) NOT NULL,
    balance_to_finance NUMERIC(14, 2) NOT NULL,
    term_months INT NOT NULL,
    annual_interest_rate NUMERIC(5, 2) NOT NULL,
    monthly_payment NUMERIC(14, 2) NOT NULL,
    total_financed_with_interest NUMERIC(14, 2) NOT NULL,
    total_interest_amount NUMERIC(14, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'VIGENTE',
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. TABLA: RESERVATIONS (Apartados Formales y Bloqueos de Disponibilidad)
CREATE TABLE IF NOT EXISTS reservations (
    id BIGSERIAL PRIMARY KEY,
    reservation_folio VARCHAR(50) UNIQUE NOT NULL,
    receipt_folio VARCHAR(50) NOT NULL,
    lot_id BIGINT NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
    lot_description VARCHAR(200) NOT NULL,
    client_id BIGINT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    client_name VARCHAR(150) NOT NULL,
    client_phone VARCHAR(30),
    advisor_name VARCHAR(100) DEFAULT 'ChrisRey91',
    deposit_amount NUMERIC(14, 2) NOT NULL CHECK (deposit_amount >= 10000.00),
    payment_method VARCHAR(50) DEFAULT 'TRANSFERENCIA',
    reference VARCHAR(100),
    status VARCHAR(50) DEFAULT 'ACTIVA',
    expiration_date BIGINT NOT NULL,
    notes TEXT,
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. TABLA: PAYMENTS (Cobranza y Recibos Inmutables)
CREATE TABLE IF NOT EXISTS payments (
    id BIGSERIAL PRIMARY KEY,
    receipt_folio VARCHAR(50) UNIQUE NOT NULL,
    lot_id BIGINT NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
    client_id BIGINT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    payment_concept VARCHAR(100) DEFAULT 'MENSUALIDAD',
    amount_paid NUMERIC(14, 2) NOT NULL CHECK (amount_paid > 0),
    payment_method VARCHAR(50) DEFAULT 'TRANSFERENCIA',
    transaction_reference VARCHAR(100),
    payment_date BIGINT NOT NULL,
    notes TEXT,
    status VARCHAR(50) DEFAULT 'PAGADO',
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. TABLA: ADVISOR_COMMISSIONS (Comisiones de Asesores Inmobiliarios)
CREATE TABLE IF NOT EXISTS advisor_commissions (
    id BIGSERIAL PRIMARY KEY,
    commission_folio VARCHAR(50) UNIQUE NOT NULL,
    reservation_id BIGINT REFERENCES reservations(id) ON DELETE SET NULL,
    receipt_folio VARCHAR(50) NOT NULL,
    advisor_name VARCHAR(100) DEFAULT 'ChrisRey91',
    client_name VARCHAR(150) NOT NULL,
    lot_description VARCHAR(200) NOT NULL,
    concept VARCHAR(100) DEFAULT 'COMISIÓN POR APARTADO',
    base_amount NUMERIC(14, 2) NOT NULL,
    commission_rate NUMERIC(5, 2) DEFAULT 3.00,
    commission_earned NUMERIC(14, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'PENDIENTE', -- PENDIENTE, LIQUIDADA, CANCELADA
    liquidation_date BIGINT,
    sync_status sync_status_enum DEFAULT 'SYNCED',
    last_updated_at BIGINT DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 11. TRIGGERS Y FUNCIONES PARA PREVENIR DOBLE VENTA O RESERVA SIMULTÁNEA
-- ============================================================================

CREATE OR REPLACE FUNCTION validate_and_lock_lot_on_reservation()
RETURNS TRIGGER AS $$
DECLARE
    current_lot_status lot_status_enum;
BEGIN
    -- Bloquear fila del lote para evitar condiciones de carrera (Race Condition)
    SELECT status INTO current_lot_status
    FROM lots
    WHERE id = NEW.lot_id
    FOR UPDATE;

    IF current_lot_status != 'AVAILABLE' THEN
        RAISE EXCEPTION 'EL LOTE % NO ESTÁ DISPONIBLE. Estatus actual: %', NEW.lot_id, current_lot_status;
    END IF;

    -- Actualizar automáticamente el lote a RESERVED
    UPDATE lots
    SET status = 'RESERVED',
        sync_status = 'PENDING_UPDATE',
        last_updated_at = (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT
    WHERE id = NEW.lot_id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_and_lock_lot ON reservations;
CREATE TRIGGER trg_validate_and_lock_lot
BEFORE INSERT ON reservations
FOR EACH ROW
EXECUTE FUNCTION validate_and_lock_lot_on_reservation();

-- ============================================================================
-- 12. SEGURIDAD A NIVEL DE FILAS (ROW LEVEL SECURITY - RLS)
-- ============================================================================

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE advisor_commissions ENABLE ROW LEVEL SECURITY;

-- Políticas de lectura pública o para usuarios con anon key
CREATE POLICY "Public Read Projects" ON projects FOR SELECT USING (true);
CREATE POLICY "Public Read Stages" ON stages FOR SELECT USING (true);
CREATE POLICY "Public Read Lots" ON lots FOR SELECT USING (true);
CREATE POLICY "Public Read Clients" ON clients FOR SELECT USING (true);
CREATE POLICY "Public Read Quotes" ON quotes FOR SELECT USING (true);
CREATE POLICY "Public Read Reservations" ON reservations FOR SELECT USING (true);
CREATE POLICY "Public Read Payments" ON payments FOR SELECT USING (true);
CREATE POLICY "Public Read Advisor Commissions" ON advisor_commissions FOR SELECT USING (true);

-- Políticas de inserción y modificación para clientes autorizados
CREATE POLICY "Authorized Insert Projects" ON projects FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Projects" ON projects FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Stages" ON stages FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Stages" ON stages FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Lots" ON lots FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Lots" ON lots FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Clients" ON clients FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Clients" ON clients FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Quotes" ON quotes FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Quotes" ON quotes FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Reservations" ON reservations FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Reservations" ON reservations FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Payments" ON payments FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Payments" ON payments FOR UPDATE USING (true);

CREATE POLICY "Authorized Insert Advisor Commissions" ON advisor_commissions FOR INSERT WITH CHECK (true);
CREATE POLICY "Authorized Update Advisor Commissions" ON advisor_commissions FOR UPDATE USING (true);

-- ============================================================================
-- 13. DATOS INICIALES SEMILLA (SEED DATA)
-- ============================================================================

INSERT INTO projects (id, name, code, description, location, total_stages, total_lots)
VALUES (1, 'Residencial Campestre Los Encinos', 'RCLE-01', 'Desarrollo campestre residencial de alta plusvalía con lago artificial, casa club y amenidades premium.', 'Valle Real, Carretera Nacional Km 14.5', 2, 24)
ON CONFLICT (id) DO NOTHING;

INSERT INTO stages (id, project_id, stage_number, name, description, total_lots)
VALUES 
(1, 1, 1, 'Etapa 1 - Los Encinos Norte', '12 lotes residenciales frente a lago artificial y parque central.', 12),
(2, 1, 2, 'Etapa 2 - Los Cedros', '12 lotes campestres con vista panorámica y andadores ecológicos.', 12)
ON CONFLICT (id) DO NOTHING;

-- Lotes Etapa 1
INSERT INTO lots (id, project_id, stage_id, block_number, lot_number, area_m2, price_per_m2, list_price, cash_price, status, canvas_x, canvas_y, canvas_width, canvas_height, features)
VALUES 
(1, 1, 1, 'MZA-A', 'L-01', 200.00, 2800.00, 560000.00, 504000.00, 'AVAILABLE', 40, 80, 110, 80, 'Lote regular frente a calle principal Norte. Servicios subterráneos.'),
(2, 1, 1, 'MZA-A', 'L-02', 200.00, 2800.00, 560000.00, 504000.00, 'AVAILABLE', 160, 80, 110, 80, 'Lote plano contiguo a área verde.'),
(3, 1, 1, 'MZA-A', 'L-03', 250.00, 2800.00, 700000.00, 630000.00, 'RESERVED', 280, 80, 130, 80, 'Lote de esquina con doble frente.'),
(4, 1, 1, 'MZA-A', 'L-04', 210.00, 2800.00, 588000.00, 529200.00, 'AVAILABLE', 420, 80, 110, 80, 'Lote regular orientación norte-sur.'),
(5, 1, 1, 'MZA-A', 'L-05', 230.00, 2800.00, 644000.00, 579600.00, 'SOLD', 540, 80, 110, 80, 'Lote escriturado.'),
(6, 1, 1, 'MZA-A', 'L-06', 200.00, 2800.00, 560000.00, 504000.00, 'AVAILABLE', 660, 80, 110, 80, 'Lote en calle cerrada muy tranquila.'),
(7, 1, 1, 'MZA-B', 'L-01', 220.00, 2950.00, 649000.00, 584100.00, 'AVAILABLE', 40, 200, 110, 85, 'Frente a parque ecológico central.'),
(8, 1, 1, 'MZA-B', 'L-02', 220.00, 2950.00, 649000.00, 584100.00, 'SOLD', 160, 200, 110, 85, 'Vendido con financiamiento a 48 meses.'),
(9, 1, 1, 'MZA-B', 'L-03', 240.00, 2950.00, 708000.00, 637200.00, 'AVAILABLE', 280, 200, 110, 85, 'Vista panorámica al lago artificial.'),
(10, 1, 1, 'MZA-B', 'L-04', 260.00, 3100.00, 806000.00, 725400.00, 'RESERVED', 400, 200, 130, 85, 'Esquina premium acceso a Casa Club.'),
(11, 1, 1, 'MZA-B', 'L-05', 220.00, 2950.00, 649000.00, 584100.00, 'AVAILABLE', 540, 200, 110, 85, 'Lote regular cerca de canchas deportivas.'),
(12, 1, 1, 'MZA-B', 'L-06', 220.00, 2950.00, 649000.00, 584100.00, 'BLOCKED', 660, 200, 110, 85, 'Reservado temporalmente para futura subestación.')
ON CONFLICT (id) DO NOTHING;

-- Clientes iniciales
INSERT INTO clients (id, full_name, phone, email, identification_number, address, status, assigned_advisor)
VALUES
(1, 'Ing. Fernando Morales Silva', '81 1492 8831', 'f.morales@empresa.com', 'MOSF780912HN8', 'Col. Cumbres 4to Sector, Monterrey, N.L.', 'CLIENTE_ACTIVO', 'ChrisRey91'),
(2, 'Lic. Sofia Villarreal Garza', '81 2045 7719', 'sofia.villarreal@notaria.mx', 'VIGS850321M92', 'San Pedro Garza García, N.L.', 'PROSPECTO_CALIFICADO', 'ChrisRey91'),
(3, 'Dr. Alejandro Treviño Cantú', '81 8320 1144', 'dr.trevino@medica.org', 'TECA741105KJ3', 'Contry La Silla, Guadalupe, N.L.', 'PROSPECTO', 'ChrisRey91')
ON CONFLICT (id) DO NOTHING;

-- Reservas iniciales
INSERT INTO reservations (id, reservation_folio, receipt_folio, lot_id, lot_description, client_id, client_name, client_phone, advisor_name, deposit_amount, payment_method, reference, status, expiration_date)
VALUES
(1, 'RES-774012', 'REC-APART-01', 3, 'MZA-A L-03 (250 m²)', 1, 'Ing. Fernando Morales Silva', '81 1492 8831', 'ChrisRey91', 25000.00, 'TRANSFERENCIA', 'SPEI-BBVA-882194', 'ACTIVA', (EXTRACT(EPOCH FROM NOW() + INTERVAL '15 days') * 1000)::BIGINT),
(2, 'RES-891230', 'REC-APART-02', 10, 'MZA-B L-04 (260 m²)', 2, 'Lic. Sofia Villarreal Garza', '81 2045 7719', 'ChrisRey91', 30000.00, 'TRANSFERENCIA', 'SPEI-BANORTE-441029', 'ACTIVA', (EXTRACT(EPOCH FROM NOW() + INTERVAL '15 days') * 1000)::BIGINT)
ON CONFLICT (id) DO NOTHING;

-- Pagos iniciales
INSERT INTO payments (id, receipt_folio, lot_id, client_id, payment_concept, amount_paid, payment_method, transaction_reference, payment_date, notes, status)
VALUES
(1, 'REC-APART-01', 3, 1, 'DEPÓSITO DE APARTADO FORMAL', 25000.00, 'TRANSFERENCIA', 'SPEI-BBVA-882194', (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT, 'Apartado de lote MZA-A L-03 por 15 días naturales.', 'PAGADO'),
(2, 'REC-APART-02', 10, 2, 'DEPÓSITO DE APARTADO FORMAL', 30000.00, 'TRANSFERENCIA', 'SPEI-BANORTE-441029', (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT, 'Apartado de lote MZA-B L-04 esquina premium.', 'PAGADO'),
(3, 'REC-ENGANCHE-01', 5, 3, 'ENGANCHE INICIAL 20%', 128800.00, 'TRANSFERENCIA', 'SPEI-SANTANDER-772911', (EXTRACT(EPOCH FROM NOW() - INTERVAL '5 days') * 1000)::BIGINT, 'Enganche lote MZA-A L-05 escriturado.', 'PAGADO')
ON CONFLICT (id) DO NOTHING;

-- Comisiones iniciales
INSERT INTO advisor_commissions (id, commission_folio, reservation_id, receipt_folio, advisor_name, client_name, lot_description, base_amount, commission_rate, commission_earned, status)
VALUES
(1, 'COM-104921', 1, 'REC-APART-01', 'ChrisRey91', 'Ing. Fernando Morales Silva', 'MZA-A L-03 (250 m²)', 25000.00, 3.00, 750.00, 'PENDIENTE'),
(2, 'COM-104922', 2, 'REC-APART-02', 'ChrisRey91', 'Lic. Sofia Villarreal Garza', 'MZA-B L-04 (260 m²)', 30000.00, 3.00, 900.00, 'PENDIENTE'),
(3, 'COM-104920', NULL, 'REC-ENGANCHE-01', 'ChrisRey91', 'Dr. Alejandro Treviño Cantú', 'MZA-A L-05 (230 m²)', 128800.00, 3.00, 3864.00, 'LIQUIDADA')
ON CONFLICT (id) DO NOTHING;

-- Sincronizar secuencias
SELECT setval('projects_id_seq', (SELECT COALESCE(MAX(id), 1) FROM projects));
SELECT setval('stages_id_seq', (SELECT COALESCE(MAX(id), 1) FROM stages));
SELECT setval('lots_id_seq', (SELECT COALESCE(MAX(id), 1) FROM lots));
SELECT setval('clients_id_seq', (SELECT COALESCE(MAX(id), 1) FROM clients));
SELECT setval('quotes_id_seq', (SELECT COALESCE(MAX(id), 1) FROM quotes));
SELECT setval('reservations_id_seq', (SELECT COALESCE(MAX(id), 1) FROM reservations));
SELECT setval('payments_id_seq', (SELECT COALESCE(MAX(id), 1) FROM payments));
SELECT setval('advisor_commissions_id_seq', (SELECT COALESCE(MAX(id), 1) FROM advisor_commissions));

-- ============================================================================
-- 14. ALINEACIÓN OFFLINE-FIRST Y REALTIME PARA LOTS Y SALES
-- ============================================================================

ALTER TABLE lots ADD COLUMN IF NOT EXISTS block_code VARCHAR(30);
ALTER TABLE lots ADD COLUMN IF NOT EXISTS gps_lat DOUBLE PRECISION;
ALTER TABLE lots ADD COLUMN IF NOT EXISTS gps_lng DOUBLE PRECISION;
ALTER TABLE lots ADD COLUMN IF NOT EXISTS gps_accuracy NUMERIC(8,2);
ALTER TABLE lots ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS sales (
    id BIGSERIAL PRIMARY KEY,
    folio VARCHAR(60) UNIQUE NOT NULL,
    lot_id BIGINT REFERENCES lots(id) ON DELETE SET NULL,
    client_id BIGINT REFERENCES clients(id) ON DELETE SET NULL,
    client_name VARCHAR(200),
    advisor_name VARCHAR(150),
    lot_label VARCHAR(120),
    project_name VARCHAR(150),
    sale_price NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    down_payment NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    financed_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    current_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    term_months INTEGER NOT NULL DEFAULT 1,
    frequency VARCHAR(30) DEFAULT 'MENSUAL',
    annual_rate NUMERIC(6,2) DEFAULT 0.00,
    status VARCHAR(40) DEFAULT 'ACTIVA',
    sale_date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sale_installments (
    id BIGSERIAL PRIMARY KEY,
    sale_id BIGINT REFERENCES sales(id) ON DELETE CASCADE,
    lot_id BIGINT REFERENCES lots(id) ON DELETE SET NULL,
    installment_number INTEGER NOT NULL,
    due_date DATE NOT NULL,
    amount_due NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    principal_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    interest_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'PENDIENTE',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lots_updated_at ON lots(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_folio_updated ON sales(folio, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_lot_id ON sales(lot_id);

DROP TRIGGER IF EXISTS update_lots_modtime ON lots;
CREATE TRIGGER update_lots_modtime BEFORE UPDATE ON lots FOR EACH ROW EXECUTE PROCEDURE update_modified_column();

DROP TRIGGER IF EXISTS update_sales_modtime ON sales;
CREATE TRIGGER update_sales_modtime BEFORE UPDATE ON sales FOR EACH ROW EXECUTE PROCEDURE update_modified_column();

ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_installments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'sales' AND policyname = 'Public Read Sales') THEN
        CREATE POLICY "Public Read Sales" ON sales FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'sales' AND policyname = 'Authorized Write Sales') THEN
        CREATE POLICY "Authorized Write Sales" ON sales FOR ALL USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'sale_installments' AND policyname = 'Public Read Sale Installments') THEN
        CREATE POLICY "Public Read Sale Installments" ON sale_installments FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'sale_installments' AND policyname = 'Authorized Write Sale Installments') THEN
        CREATE POLICY "Authorized Write Sale Installments" ON sale_installments FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;

ALTER TABLE lots REPLICA IDENTITY FULL;
ALTER TABLE sales REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE lots;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE sales;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
    END IF;
END $$;

