-- Add cover_url column to products table
-- Run this in Supabase SQL Editor

ALTER TABLE products 
ADD COLUMN IF NOT EXISTS cover_url TEXT;

COMMENT ON COLUMN products.cover_url IS 'URL atau base64 data URL untuk foto preview produk';
