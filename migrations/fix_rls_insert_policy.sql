-- FIX RLS POLICY: Allow INSERT order_items during checkout
-- Run this AFTER dual_delivery_mode.sql

-- The issue: Backend using service key cannot insert order_items
-- Solution: Add INSERT policy or use service key properly

-- Method 1: Add INSERT policy for authenticated users
DROP POLICY IF EXISTS "buyer_creates_order_items_via_checkout" ON order_items;

CREATE POLICY "buyer_creates_order_items_via_checkout"
  ON order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id
      AND o.buyer_id = auth.uid()
    )
  );

-- Method 2: If backend uses service key, allow service role
-- This is the RECOMMENDED approach since backend should use service key
DO $$ 
BEGIN
  -- Grant INSERT to service_role (backend)
  GRANT INSERT ON order_items TO service_role;
  GRANT INSERT ON deliverables TO service_role;
END $$;

-- Verify RLS is enabled but allows service role
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliverables ENABLE ROW LEVEL SECURITY;

-- Service role bypasses RLS automatically
-- But we still need INSERT policy for regular authenticated users (e.g., if they call API directly)

COMMENT ON POLICY "buyer_creates_order_items_via_checkout" ON order_items IS 
  'Allows buyers to insert order_items during checkout for their own orders';

-- Verification query (run after):
-- SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
-- FROM pg_policies 
-- WHERE tablename = 'order_items';
