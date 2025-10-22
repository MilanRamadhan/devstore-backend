-- Migration: Fix RLS Policies for order_items
-- Problem: Users cannot insert order_items due to RLS blocking

-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can insert own order items" ON order_items;
DROP POLICY IF EXISTS "Users can view own order items" ON order_items;
DROP POLICY IF EXISTS "Sellers can view items of their products" ON order_items;

-- Enable RLS (if not already enabled)
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- Policy 1: Users can insert order items for their own orders
CREATE POLICY "Users can insert own order items"
  ON order_items
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.buyer_id = auth.uid()
    )
  );

-- Policy 2: Users can view their own order items (as buyer)
CREATE POLICY "Users can view own order items"
  ON order_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.buyer_id = auth.uid()
    )
  );

-- Policy 3: Sellers can view order items for their products
CREATE POLICY "Sellers can view items of their products"
  ON order_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.id = order_items.product_id
      AND products.seller_id = auth.uid()
    )
  );

-- Policy 4: Allow update for order items (for status changes, etc)
CREATE POLICY "Users can update own order items"
  ON order_items
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.buyer_id = auth.uid()
    )
  );
