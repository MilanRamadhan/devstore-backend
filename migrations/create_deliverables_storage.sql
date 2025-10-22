-- Create storage bucket for deliverables
-- Run this in Supabase SQL Editor

-- 1. Create bucket (if not exists)
INSERT INTO storage.buckets (id, name, public)
VALUES ('deliverables', 'deliverables', false)
ON CONFLICT (id) DO NOTHING;

-- 2. Storage policies for deliverables bucket

-- Allow authenticated users (sellers) to upload
CREATE POLICY "Sellers can upload deliverables"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'deliverables' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow sellers to see their own uploads
CREATE POLICY "Sellers can view own deliverables"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'deliverables' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow buyers to download deliverables from their orders
CREATE POLICY "Buyers can download deliverables"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'deliverables' AND
  EXISTS (
    SELECT 1
    FROM deliverables d
    JOIN order_items oi ON oi.id = d.order_item_id
    JOIN orders o ON o.id = oi.order_id
    WHERE d.file_path = name
    AND o.buyer_id = auth.uid()
  )
);
