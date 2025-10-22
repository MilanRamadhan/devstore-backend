-- Migration: Fix RLS Policies for order_item_addons
-- Problem: Users cannot insert order_item_addons due to RLS blocking

-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can insert own order item addons" ON order_item_addons;
DROP POLICY IF EXISTS "Users can view own order item addons" ON order_item_addons;

-- Enable RLS (if not already enabled)
ALTER TABLE order_item_addons ENABLE ROW LEVEL SECURITY;

-- Policy 1: Users can insert order item addons for their own orders
CREATE POLICY "Users can insert own order item addons"
  ON order_item_addons
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM order_items
      JOIN orders ON orders.id = order_items.order_id
      WHERE order_items.id = order_item_addons.order_item_id
      AND orders.buyer_id = auth.uid()
    )
  );

-- Policy 2: Users can view their own order item addons (as buyer)
CREATE POLICY "Users can view own order item addons"
  ON order_item_addons
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM order_items
      JOIN orders ON orders.id = order_items.order_id
      WHERE order_items.id = order_item_addons.order_item_id
      AND orders.buyer_id = auth.uid()
    )
  );

-- Policy 3: Sellers can view addons for their products
CREATE POLICY "Sellers can view addons of their products"
  ON order_item_addons
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM order_items
      JOIN products ON products.id = order_items.product_id
      WHERE order_items.id = order_item_addons.order_item_id
      AND products.seller_id = auth.uid()
    )
  );
