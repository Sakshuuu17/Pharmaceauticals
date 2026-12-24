-- Migration 001: Extensions & Core Enum Types
-- Phase 2B.1 — Local Foundation Schema (No production changes)

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Global platform roles (user_roles)
CREATE TYPE public.global_role AS ENUM (
  'super_admin',
  'support_reviewer'
);

-- Pharmacy-scoped membership roles (pharmacy_memberships)
CREATE TYPE public.pharmacy_member_role AS ENUM (
  'owner',
  'admin',
  'staff'
);

-- Pharmacy entity types (OQ-05: hospital features remain feature-flagged)
CREATE TYPE public.pharmacy_type AS ENUM (
  'retail',
  'hospital'
);

-- Pharmacy lifecycle statuses
CREATE TYPE public.pharmacy_status AS ENUM (
  'draft',
  'pending_review',
  'needs_correction',
  'approved_active',
  're_verification_required',
  'suspended',
  'temporarily_unpublished',
  'permanently_closed',
  'rejected'
);

-- Application workflow types
CREATE TYPE public.application_type AS ENUM (
  'initial_onboarding',
  're_verification',
  'ownership_transfer',
  'closure'
);

-- Drug licence form types (Drugs Rules, 1945)
CREATE TYPE public.licence_form_type AS ENUM (
  'form_20',
  'form_21',
  'form_20b',
  'form_21b',
  'other'
);

-- Licence & pharmacist verification statuses
CREATE TYPE public.verification_status AS ENUM (
  'pending',
  'verified',
  'needs_correction',
  'rejected',
  'retention_overdue',
  'suspended',
  'cancelled'
);

-- Pharmacist assignment roles (supports multiple pharmacists per pharmacy)
CREATE TYPE public.assignment_role AS ENUM (
  'primary',
  'shift',
  'relief'
);

-- DPDP lawful-basis tracking (legal counsel review required before prod launch)
CREATE TYPE public.lawful_basis_type AS ENUM (
  'consent',
  'statutory_obligation',
  'pending_legal_review'
);

-- Stock availability bands (OQ-07: quantity_optional remains nullable)
CREATE TYPE public.availability_status AS ENUM (
  'in_stock',
  'low_stock',
  'out_of_stock'
);

-- Storage bucket classification (AUD-SEC-01)
CREATE TYPE public.bucket_type AS ENUM (
  'public_media',
  'private_docs'
);

-- Document categories
CREATE TYPE public.doc_category AS ENUM (
  'licence_scan',
  'pharmacist_photo_pending',
  'pharmacist_photo_approved',
  'storefront_image_pending',
  'storefront_image_approved',
  'ownership_proof',
  'other'
);

-- Complaint ticket categories & statuses
CREATE TYPE public.complaint_category AS ENUM (
  'wrong_address',
  'expired_licence',
  'incorrect_pharmacist',
  'misleading_stock',
  'other'
);

CREATE TYPE public.complaint_status AS ENUM (
  'open',
  'under_review',
  'resolved',
  'dismissed'
);

-- DPDP privacy request types & statuses
CREATE TYPE public.privacy_request_type AS ENUM (
  'export',
  'correction',
  'erasure'
);

CREATE TYPE public.privacy_request_status AS ENUM (
  'open',
  'identity_verified',
  'completed',
  'partially_retained',
  'rejected'
);
