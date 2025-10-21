-- Migration: Create seller_applications table
-- File: devstore-backend/migrations/create_seller_applications.sql

CREATE TABLE IF NOT EXISTS seller_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL,
  payout_bank TEXT NOT NULL,
  payout_account TEXT NOT NULL,
  bio TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index untuk query cepat
CREATE INDEX idx_seller_applications_user_id ON seller_applications(user_id);
CREATE INDEX idx_seller_applications_status ON seller_applications(status);
CREATE INDEX idx_seller_applications_created_at ON seller_applications(created_at DESC);

-- RLS Policies
ALTER TABLE seller_applications ENABLE ROW LEVEL SECURITY;

-- User bisa lihat aplikasi mereka sendiri
CREATE POLICY "Users can view own applications"
  ON seller_applications
  FOR SELECT
  USING (auth.uid() = user_id);

-- User bisa insert aplikasi untuk diri sendiri
CREATE POLICY "Users can create own applications"
  ON seller_applications
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Admin bisa lihat semua aplikasi
CREATE POLICY "Admins can view all applications"
  ON seller_applications
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admin bisa update aplikasi (approve/reject)
CREATE POLICY "Admins can update applications"
  ON seller_applications
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Trigger untuk auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_seller_applications_updated_at
  BEFORE UPDATE ON seller_applications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
