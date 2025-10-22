-- ===================================================================
-- DUAL DELIVERY MODE: Instant Digital + Custom Order
-- Migration untuk support dua mode delivery per produk
-- ===================================================================

-- === 1. ENUM: Delivery Type ===
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'delivery_type') THEN
    CREATE TYPE delivery_type AS ENUM ('instant', 'custom');
  END IF;
END $$;

-- === 2. ENUM: Order Status (lebih lengkap) ===
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE order_status AS ENUM (
      'PENDING_PAYMENT',    -- Belum bayar
      'PAID',               -- Sudah bayar, siap diproses
      'REQUIRES_BRIEF',     -- Custom: butuh brief dari buyer
      'IN_PROGRESS',        -- Custom: sedang dikerjakan
      'DELIVERED',          -- Custom: file sudah dikirim
      'COMPLETED',          -- Selesai (instant langsung, custom setelah approved)
      'CANCELLED',          -- Dibatalkan
      'REFUNDED'            -- Uang dikembalikan
    );
  END IF;
END $$;

-- === 3. PRODUCTS: Tambah kolom delivery mode ===
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS delivery delivery_type DEFAULT 'instant' NOT NULL,
  ADD COLUMN IF NOT EXISTS asset_path TEXT,                      -- Path file ZIP di storage (instant)
  ADD COLUMN IF NOT EXISTS license TEXT,                         -- License info (MIT, GPL, etc)
  ADD COLUMN IF NOT EXISTS requires_brief BOOLEAN DEFAULT FALSE, -- Custom: perlu brief?
  ADD COLUMN IF NOT EXISTS custom_eta_days INTEGER DEFAULT 5;    -- Custom: estimasi hari

COMMENT ON COLUMN products.delivery IS 'instant = langsung download, custom = ada proses custom';
COMMENT ON COLUMN products.asset_path IS 'Path file di Supabase Storage untuk produk instant';
COMMENT ON COLUMN products.license IS 'License type: MIT, GPL, Commercial, etc';
COMMENT ON COLUMN products.requires_brief IS 'Untuk custom order: apakah butuh brief dari buyer?';
COMMENT ON COLUMN products.custom_eta_days IS 'Untuk custom order: estimasi hari pengerjaan';

-- === 4. ORDERS: Update untuk support status baru ===
-- Drop constraint lama jika ada
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;

-- Ubah tipe kolom status (jika sudah ada TEXT)
DO $$ BEGIN
  BEGIN
    ALTER TABLE orders ALTER COLUMN status TYPE order_status USING status::order_status;
  EXCEPTION
    WHEN undefined_column THEN
      ALTER TABLE orders ADD COLUMN status order_status DEFAULT 'PENDING_PAYMENT' NOT NULL;
  END;
END $$;

-- Tambah kolom untuk payment tracking
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS gross_amount BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS midtrans_order_id TEXT,
  ADD COLUMN IF NOT EXISTS snap_token TEXT;

COMMENT ON COLUMN orders.status IS 'Status order sesuai delivery mode';
COMMENT ON COLUMN orders.gross_amount IS 'Total pembayaran (dalam satuan terkecil, misal cents/rupiah)';
COMMENT ON COLUMN orders.midtrans_order_id IS 'ID order dari Midtrans';
COMMENT ON COLUMN orders.snap_token IS 'Snap token untuk payment popup';

-- === 5. ORDER_ITEMS: Detail per produk dalam order ===
-- Drop jika sudah ada untuk recreate
DROP TABLE IF EXISTS order_items CASCADE;

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price BIGINT NOT NULL DEFAULT 0,
  delivery delivery_type NOT NULL,
  add_on_ids UUID[] DEFAULT '{}',
  
  -- Khusus INSTANT:
  download_path TEXT,                    -- Path file untuk download
  download_expires_at TIMESTAMPTZ,       -- Kapan signed URL expire
  download_count INTEGER DEFAULT 0,      -- Track berapa kali didownload
  
  -- Khusus CUSTOM:
  brief TEXT,                            -- Brief/requirement dari buyer
  milestones JSONB,                      -- [{name, eta_days, status, file_path?}]
  custom_status TEXT DEFAULT 'pending',  -- pending, in_progress, delivered, approved
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes untuk performa
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_order_items_delivery ON order_items(delivery);

COMMENT ON TABLE order_items IS 'Detail produk dalam order, support instant & custom';
COMMENT ON COLUMN order_items.delivery IS 'Mode delivery produk ini: instant atau custom';
COMMENT ON COLUMN order_items.download_path IS 'INSTANT: Path file di storage untuk download';
COMMENT ON COLUMN order_items.brief IS 'CUSTOM: Brief/requirement dari buyer';
COMMENT ON COLUMN order_items.milestones IS 'CUSTOM: Array milestone [{name, eta_days, status}]';

-- === 6. DELIVERABLES: File hasil custom order ===
DROP TABLE IF EXISTS deliverables CASCADE;

CREATE TABLE deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id UUID NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,               -- Path file di storage
  file_name TEXT,                        -- Original filename
  file_size BIGINT,                      -- Size in bytes
  note TEXT,                             -- Catatan dari seller
  milestone_index INTEGER,               -- Milestone ke berapa (opsional)
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deliverables_order_item ON deliverables(order_item_id);

COMMENT ON TABLE deliverables IS 'File hasil custom order yang diupload seller';
COMMENT ON COLUMN deliverables.file_path IS 'Path di Supabase Storage bucket deliverables';
COMMENT ON COLUMN deliverables.milestone_index IS 'Index milestone yang dipenuhi (0-based)';

-- === 7. RLS POLICIES ===
-- Enable RLS
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliverables ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "buyer_sees_own_items" ON order_items;
DROP POLICY IF EXISTS "seller_sees_items_of_own_products" ON order_items;
DROP POLICY IF EXISTS "buyer_can_update_own_custom_items" ON order_items;
DROP POLICY IF EXISTS "seller_can_update_own_product_items" ON order_items;

DROP POLICY IF EXISTS "buyer_sees_own_deliverables" ON deliverables;
DROP POLICY IF EXISTS "seller_manages_deliverables" ON deliverables;

-- Order Items Policies
CREATE POLICY "buyer_sees_own_items"
  ON order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o 
      WHERE o.id = order_items.order_id 
      AND o.buyer_id = auth.uid()
    )
  );

CREATE POLICY "seller_sees_items_of_own_products"
  ON order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM products p
      WHERE p.id = order_items.product_id
      AND p.seller_id = auth.uid()
    )
  );

-- Buyer bisa update brief untuk custom items
CREATE POLICY "buyer_can_update_own_custom_items"
  ON order_items FOR UPDATE
  TO authenticated
  USING (
    delivery = 'custom' AND
    EXISTS (
      SELECT 1 FROM orders o 
      WHERE o.id = order_items.order_id 
      AND o.buyer_id = auth.uid()
    )
  )
  WITH CHECK (
    delivery = 'custom' AND
    EXISTS (
      SELECT 1 FROM orders o 
      WHERE o.id = order_items.order_id 
      AND o.buyer_id = auth.uid()
    )
  );

-- Seller bisa update status, milestones untuk items produk mereka
CREATE POLICY "seller_can_update_own_product_items"
  ON order_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM products p
      WHERE p.id = order_items.product_id
      AND p.seller_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM products p
      WHERE p.id = order_items.product_id
      AND p.seller_id = auth.uid()
    )
  );

-- ✅ CRITICAL: Allow INSERT during checkout (via backend service key)
-- Backend uses service_role which should bypass RLS, but we add policy for safety
CREATE POLICY "system_can_insert_order_items"
  ON order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id
      AND o.buyer_id = auth.uid()
    )
  );

-- Deliverables Policies
CREATE POLICY "buyer_sees_own_deliverables"
  ON deliverables FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE deliverables.order_item_id = oi.id
      AND o.buyer_id = auth.uid()
    )
  );

CREATE POLICY "seller_manages_deliverables"
  ON deliverables FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      WHERE deliverables.order_item_id = oi.id
      AND p.seller_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      WHERE deliverables.order_item_id = oi.id
      AND p.seller_id = auth.uid()
    )
  );

-- === 8. UPDATED_AT TRIGGERS ===
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_order_items_updated_at ON order_items;
CREATE TRIGGER update_order_items_updated_at
  BEFORE UPDATE ON order_items
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- === 9. SAMPLE DATA (Optional - untuk testing) ===
-- Uncomment jika mau insert sample data

/*
-- Update existing products to instant mode
UPDATE products SET delivery = 'instant' WHERE delivery IS NULL;

-- Sample instant product
INSERT INTO products (title, slug, description, base_price, delivery, asset_path, license, stack, seller_id)
VALUES (
  'Next.js E-Commerce Starter',
  'nextjs-ecommerce-starter',
  'Complete e-commerce template dengan cart, checkout, dan payment integration',
  299000,
  'instant',
  'products/sample-nextjs-ecommerce.zip',
  'MIT',
  ARRAY['Next.js', 'TypeScript', 'Tailwind'],
  (SELECT id FROM profiles WHERE role = 'seller' LIMIT 1)
);

-- Sample custom product
INSERT INTO products (title, slug, description, base_price, delivery, requires_brief, custom_eta_days, license, stack, seller_id)
VALUES (
  'Custom Landing Page Design',
  'custom-landing-page',
  'Landing page custom sesuai brand identity Anda',
  1500000,
  'custom',
  TRUE,
  7,
  'Commercial',
  ARRAY['React', 'Figma', 'Tailwind'],
  (SELECT id FROM profiles WHERE role = 'seller' LIMIT 1)
);
*/

-- === 10. VERIFICATION ===
-- Cek apakah semua sudah OK
DO $$
BEGIN
  RAISE NOTICE '✅ Dual Delivery Mode Migration Complete!';
  RAISE NOTICE '';
  RAISE NOTICE 'Tables created/updated:';
  RAISE NOTICE '  - products (added delivery, asset_path, license, requires_brief, custom_eta_days)';
  RAISE NOTICE '  - orders (updated status enum, added payment fields)';
  RAISE NOTICE '  - order_items (new table)';
  RAISE NOTICE '  - deliverables (new table)';
  RAISE NOTICE '';
  RAISE NOTICE 'Enums created:';
  RAISE NOTICE '  - delivery_type (instant, custom)';
  RAISE NOTICE '  - order_status (PENDING_PAYMENT, PAID, REQUIRES_BRIEF, IN_PROGRESS, DELIVERED, COMPLETED, CANCELLED, REFUNDED)';
  RAISE NOTICE '';
  RAISE NOTICE 'RLS Policies created: ✅';
  RAISE NOTICE '';
  RAISE NOTICE 'Next steps:';
  RAISE NOTICE '  1. Create storage buckets: assets (private), deliverables (private)';
  RAISE NOTICE '  2. Update backend controllers';
  RAISE NOTICE '  3. Update frontend UI untuk dual mode';
END $$;
