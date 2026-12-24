export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_role: string;
          actor_user_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          ip_hash: string | null;
          pharmacy_id: string | null;
          summary: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_role: string;
          actor_user_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          ip_hash?: string | null;
          pharmacy_id?: string | null;
          summary?: NonNullable<Json>;
        };
        Update: {
          action?: string;
          actor_role?: string;
          actor_user_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          ip_hash?: string | null;
          pharmacy_id?: string | null;
          summary?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'audit_logs_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      complaints: {
        Row: {
          assigned_to: string | null;
          category: Database['public']['Enums']['complaint_category'];
          created_at: string;
          description: string;
          id: string;
          pharmacy_id: string;
          reporter_contact_optional: string | null;
          resolution_note: string | null;
          resolved_at: string | null;
          status: Database['public']['Enums']['complaint_status'];
          ticket_code: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          category: Database['public']['Enums']['complaint_category'];
          created_at?: string;
          description: string;
          id?: string;
          pharmacy_id: string;
          reporter_contact_optional?: string | null;
          resolution_note?: string | null;
          resolved_at?: string | null;
          status?: Database['public']['Enums']['complaint_status'];
          ticket_code: string;
        };
        Update: {
          assigned_to?: string | null;
          category?: Database['public']['Enums']['complaint_category'];
          created_at?: string;
          description?: string;
          id?: string;
          pharmacy_id?: string;
          reporter_contact_optional?: string | null;
          resolution_note?: string | null;
          resolved_at?: string | null;
          status?: Database['public']['Enums']['complaint_status'];
          ticket_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'complaints_assigned_to_fkey';
            columns: ['assigned_to'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'complaints_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'complaints_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      documents: {
        Row: {
          bucket: Database['public']['Enums']['bucket_type'];
          created_at: string;
          doc_category: Database['public']['Enums']['doc_category'];
          expires_on: string | null;
          id: string;
          is_deleted: boolean;
          mime_type: string;
          object_path: string;
          pharmacy_id: string;
          promoted_from_doc_id: string | null;
          replaced_by_doc_id: string | null;
          review_note: string | null;
          review_status: Database['public']['Enums']['document_review_status'];
          reviewed_at: string | null;
          reviewed_by: string | null;
          scan_status: Database['public']['Enums']['malware_scan_status'];
          size_bytes: number;
          storage_deleted_at: string | null;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: Database['public']['Enums']['bucket_type'];
          created_at?: string;
          doc_category: Database['public']['Enums']['doc_category'];
          expires_on?: string | null;
          id?: string;
          is_deleted?: boolean;
          mime_type: string;
          object_path: string;
          pharmacy_id: string;
          promoted_from_doc_id?: string | null;
          replaced_by_doc_id?: string | null;
          review_note?: string | null;
          review_status?: Database['public']['Enums']['document_review_status'];
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          scan_status?: Database['public']['Enums']['malware_scan_status'];
          size_bytes: number;
          storage_deleted_at?: string | null;
          uploaded_by: string;
        };
        Update: {
          bucket?: Database['public']['Enums']['bucket_type'];
          created_at?: string;
          doc_category?: Database['public']['Enums']['doc_category'];
          expires_on?: string | null;
          id?: string;
          is_deleted?: boolean;
          mime_type?: string;
          object_path?: string;
          pharmacy_id?: string;
          promoted_from_doc_id?: string | null;
          replaced_by_doc_id?: string | null;
          review_note?: string | null;
          review_status?: Database['public']['Enums']['document_review_status'];
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          scan_status?: Database['public']['Enums']['malware_scan_status'];
          size_bytes?: number;
          storage_deleted_at?: string | null;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'documents_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'documents_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'documents_promoted_from_doc_id_fkey';
            columns: ['promoted_from_doc_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'documents_replaced_by_doc_id_fkey';
            columns: ['replaced_by_doc_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'documents_reviewed_by_fkey';
            columns: ['reviewed_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'documents_uploaded_by_fkey';
            columns: ['uploaded_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      medicine_categories: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          slug: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          slug?: string;
        };
        Relationships: [];
      };
      medicines: {
        Row: {
          brand_name: string;
          category_id: string;
          created_at: string;
          dosage_form: string;
          generic_name: string;
          id: string;
          is_verified_master: boolean;
          manufacturer: string;
          strength: string;
        };
        ComputedFields: never;
        Insert: {
          brand_name: string;
          category_id: string;
          created_at?: string;
          dosage_form: string;
          generic_name: string;
          id?: string;
          is_verified_master?: boolean;
          manufacturer: string;
          strength: string;
        };
        Update: {
          brand_name?: string;
          category_id?: string;
          created_at?: string;
          dosage_form?: string;
          generic_name?: string;
          id?: string;
          is_verified_master?: boolean;
          manufacturer?: string;
          strength?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'medicines_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'medicine_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      pharmacies: {
        Row: {
          address_line: string;
          city: string;
          created_at: string;
          description: string | null;
          display_name: string;
          district: string;
          id: string;
          last_stock_published_at: string | null;
          legal_name: string;
          operating_hours: NonNullable<Json>;
          pharmacy_type: Database['public']['Enums']['pharmacy_type'];
          pincode: string;
          public_email: string | null;
          public_phone: string | null;
          slug: string;
          status: Database['public']['Enums']['pharmacy_status'];
          storefront_image_doc_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_line: string;
          city: string;
          created_at?: string;
          description?: string | null;
          display_name: string;
          district: string;
          id?: string;
          last_stock_published_at?: string | null;
          legal_name: string;
          operating_hours?: NonNullable<Json>;
          pharmacy_type?: Database['public']['Enums']['pharmacy_type'];
          pincode: string;
          public_email?: string | null;
          public_phone?: string | null;
          slug: string;
          status?: Database['public']['Enums']['pharmacy_status'];
          storefront_image_doc_id?: string | null;
          updated_at?: string;
        };
        Update: {
          address_line?: string;
          city?: string;
          created_at?: string;
          description?: string | null;
          display_name?: string;
          district?: string;
          id?: string;
          last_stock_published_at?: string | null;
          legal_name?: string;
          operating_hours?: NonNullable<Json>;
          pharmacy_type?: Database['public']['Enums']['pharmacy_type'];
          pincode?: string;
          public_email?: string | null;
          public_phone?: string | null;
          slug?: string;
          status?: Database['public']['Enums']['pharmacy_status'];
          storefront_image_doc_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_pharmacies_storefront_doc';
            columns: ['id', 'storefront_image_doc_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['pharmacy_id', 'id'];
          },
        ];
      };
      pharmacist_registry: {
        Row: {
          created_at: string;
          id: string;
          last_checked_at: string | null;
          normalized_uppc_no: string;
          registry_status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_checked_at?: string | null;
          normalized_uppc_no: string;
          registry_status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_checked_at?: string | null;
          normalized_uppc_no?: string;
          registry_status?: string;
        };
        Relationships: [];
      };
      pharmacy_applications: {
        Row: {
          application_type: Database['public']['Enums']['application_type'];
          decision_note: string | null;
          id: string;
          payload_snapshot: NonNullable<Json>;
          pharmacy_id: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: Database['public']['Enums']['pharmacy_status'];
          submitted_at: string;
          submitted_by: string;
        };
        ComputedFields: never;
        Insert: {
          application_type: Database['public']['Enums']['application_type'];
          decision_note?: string | null;
          id?: string;
          payload_snapshot: NonNullable<Json>;
          pharmacy_id: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database['public']['Enums']['pharmacy_status'];
          submitted_at?: string;
          submitted_by: string;
        };
        Update: {
          application_type?: Database['public']['Enums']['application_type'];
          decision_note?: string | null;
          id?: string;
          payload_snapshot?: NonNullable<Json>;
          pharmacy_id?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database['public']['Enums']['pharmacy_status'];
          submitted_at?: string;
          submitted_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pharmacy_applications_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_applications_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_applications_reviewed_by_fkey';
            columns: ['reviewed_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_applications_submitted_by_fkey';
            columns: ['submitted_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pharmacy_licences: {
        Row: {
          created_at: string;
          document_id: string;
          form_type: Database['public']['Enums']['licence_form_type'];
          id: string;
          is_current: boolean;
          issued_on: string;
          licence_holder_name: string;
          licence_number: string;
          pharmacy_id: string;
          retention_due_on: string;
          verification_status: Database['public']['Enums']['verification_status'];
          verified_at: string | null;
          verified_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          document_id: string;
          form_type: Database['public']['Enums']['licence_form_type'];
          id?: string;
          is_current?: boolean;
          issued_on: string;
          licence_holder_name: string;
          licence_number: string;
          pharmacy_id: string;
          retention_due_on: string;
          verification_status?: Database['public']['Enums']['verification_status'];
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          created_at?: string;
          document_id?: string;
          form_type?: Database['public']['Enums']['licence_form_type'];
          id?: string;
          is_current?: boolean;
          issued_on?: string;
          licence_holder_name?: string;
          licence_number?: string;
          pharmacy_id?: string;
          retention_due_on?: string;
          verification_status?: Database['public']['Enums']['verification_status'];
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_licences_document_same_pharmacy';
            columns: ['pharmacy_id', 'document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['pharmacy_id', 'id'];
          },
          {
            foreignKeyName: 'pharmacy_licences_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_licences_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_licences_verified_by_fkey';
            columns: ['verified_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pharmacy_medicines: {
        Row: {
          created_at: string;
          custom_brand_name: string | null;
          custom_generic_name: string | null;
          custom_manufacturer: string | null;
          id: string;
          is_active: boolean;
          medicine_id: string | null;
          mrp_optional: number | null;
          pharmacy_id: string;
          ptc_optional: number | null;
          ptr_optional: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          custom_brand_name?: string | null;
          custom_generic_name?: string | null;
          custom_manufacturer?: string | null;
          id?: string;
          is_active?: boolean;
          medicine_id?: string | null;
          mrp_optional?: number | null;
          pharmacy_id: string;
          ptc_optional?: number | null;
          ptr_optional?: number | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          custom_brand_name?: string | null;
          custom_generic_name?: string | null;
          custom_manufacturer?: string | null;
          id?: string;
          is_active?: boolean;
          medicine_id?: string | null;
          mrp_optional?: number | null;
          pharmacy_id?: string;
          ptc_optional?: number | null;
          ptr_optional?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pharmacy_medicines_medicine_id_fkey';
            columns: ['medicine_id'];
            isOneToOne: false;
            referencedRelation: 'medicines';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_medicines_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_medicines_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pharmacy_memberships: {
        Row: {
          created_at: string;
          effective_from: string;
          effective_to: string | null;
          id: string;
          is_active: boolean;
          member_role: Database['public']['Enums']['pharmacy_member_role'];
          pharmacy_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          is_active?: boolean;
          member_role: Database['public']['Enums']['pharmacy_member_role'];
          pharmacy_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          is_active?: boolean;
          member_role?: Database['public']['Enums']['pharmacy_member_role'];
          pharmacy_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pharmacy_memberships_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_memberships_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_memberships_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pharmacy_pharmacist_assignments: {
        Row: {
          assignment_role: Database['public']['Enums']['assignment_role'];
          created_at: string;
          duty_timings: string | null;
          effective_from: string;
          effective_to: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          lawful_basis_type: Database['public']['Enums']['lawful_basis_type'];
          notice_acknowledged_at: string | null;
          pharmacy_id: string;
          photo_doc_id: string | null;
          public_photo_doc_id: string | null;
          qualification: string;
          registration_valid_until: string | null;
          registry_id: string | null;
          uppc_registration_no: string;
          verification_status: Database['public']['Enums']['verification_status'];
          verified_at: string | null;
          verified_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          assignment_role?: Database['public']['Enums']['assignment_role'];
          created_at?: string;
          duty_timings?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          full_name: string;
          id?: string;
          is_active?: boolean;
          lawful_basis_type?: Database['public']['Enums']['lawful_basis_type'];
          notice_acknowledged_at?: string | null;
          pharmacy_id: string;
          photo_doc_id?: string | null;
          public_photo_doc_id?: string | null;
          qualification: string;
          registration_valid_until?: string | null;
          registry_id?: string | null;
          uppc_registration_no: string;
          verification_status?: Database['public']['Enums']['verification_status'];
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          assignment_role?: Database['public']['Enums']['assignment_role'];
          created_at?: string;
          duty_timings?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          lawful_basis_type?: Database['public']['Enums']['lawful_basis_type'];
          notice_acknowledged_at?: string | null;
          pharmacy_id?: string;
          photo_doc_id?: string | null;
          public_photo_doc_id?: string | null;
          qualification?: string;
          registration_valid_until?: string | null;
          registry_id?: string | null;
          uppc_registration_no?: string;
          verification_status?: Database['public']['Enums']['verification_status'];
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_assignment_pending_photo';
            columns: ['pharmacy_id', 'photo_doc_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['pharmacy_id', 'id'];
          },
          {
            foreignKeyName: 'fk_assignment_public_photo';
            columns: ['pharmacy_id', 'public_photo_doc_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['pharmacy_id', 'id'];
          },
          {
            foreignKeyName: 'pharmacy_pharmacist_assignments_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_pharmacist_assignments_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_pharmacist_assignments_registry_id_fkey';
            columns: ['registry_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacist_registry';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_pharmacist_assignments_verified_by_fkey';
            columns: ['verified_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pharmacy_slug_history: {
        Row: {
          changed_at: string;
          changed_by: string;
          id: string;
          old_slug: string;
          pharmacy_id: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          changed_by: string;
          id?: string;
          old_slug: string;
          pharmacy_id: string;
          reason: string;
        };
        Update: {
          changed_at?: string;
          changed_by?: string;
          id?: string;
          old_slug?: string;
          pharmacy_id?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pharmacy_slug_history_changed_by_fkey';
            columns: ['changed_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_slug_history_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_slug_history_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_settings: {
        Row: {
          is_public: boolean;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          is_public?: boolean;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          is_public?: boolean;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'platform_settings_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      privacy_requests: {
        Row: {
          closed_at: string | null;
          created_at: string;
          id: string;
          legal_hold_reason: string | null;
          processed_by: string | null;
          request_code: string;
          request_type: Database['public']['Enums']['privacy_request_type'];
          requester_type: string;
          status: Database['public']['Enums']['privacy_request_status'];
          target_user_or_assignment_ref: string | null;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          legal_hold_reason?: string | null;
          processed_by?: string | null;
          request_code: string;
          request_type: Database['public']['Enums']['privacy_request_type'];
          requester_type: string;
          status?: Database['public']['Enums']['privacy_request_status'];
          target_user_or_assignment_ref?: string | null;
        };
        Update: {
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          legal_hold_reason?: string | null;
          processed_by?: string | null;
          request_code?: string;
          request_type?: Database['public']['Enums']['privacy_request_type'];
          requester_type?: string;
          status?: Database['public']['Enums']['privacy_request_status'];
          target_user_or_assignment_ref?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'privacy_requests_processed_by_fkey';
            columns: ['processed_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_publication_snapshots: {
        Row: {
          id: string;
          is_current: boolean;
          item_count: number;
          pharmacy_id: string;
          published_at: string;
          published_by: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_current?: boolean;
          item_count: number;
          pharmacy_id: string;
          published_at?: string;
          published_by: string;
        };
        Update: {
          id?: string;
          is_current?: boolean;
          item_count?: number;
          pharmacy_id?: string;
          published_at?: string;
          published_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_publication_snapshots_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_publication_snapshots_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_publication_snapshots_published_by_fkey';
            columns: ['published_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_records: {
        Row: {
          availability_status: Database['public']['Enums']['availability_status'];
          id: string;
          pharmacy_id: string;
          pharmacy_medicine_id: string;
          quantity_optional: number | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          availability_status?: Database['public']['Enums']['availability_status'];
          id?: string;
          pharmacy_id: string;
          pharmacy_medicine_id: string;
          quantity_optional?: number | null;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          availability_status?: Database['public']['Enums']['availability_status'];
          id?: string;
          pharmacy_id?: string;
          pharmacy_medicine_id?: string;
          quantity_optional?: number | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_stock_records_medicine_same_pharmacy';
            columns: ['pharmacy_id', 'pharmacy_medicine_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacy_medicines';
            referencedColumns: ['pharmacy_id', 'id'];
          },
          {
            foreignKeyName: 'stock_records_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_records_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_records_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_snapshot_items: {
        Row: {
          availability_status: Database['public']['Enums']['availability_status'];
          id: string;
          pharmacy_id: string;
          pharmacy_medicine_id: string;
          quantity_optional: number | null;
          snapshot_id: string;
        };
        ComputedFields: never;
        Insert: {
          availability_status: Database['public']['Enums']['availability_status'];
          id?: string;
          pharmacy_id: string;
          pharmacy_medicine_id: string;
          quantity_optional?: number | null;
          snapshot_id: string;
        };
        Update: {
          availability_status?: Database['public']['Enums']['availability_status'];
          id?: string;
          pharmacy_id?: string;
          pharmacy_medicine_id?: string;
          quantity_optional?: number | null;
          snapshot_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_snapshot_items_medicine_same_pharmacy';
            columns: ['pharmacy_id', 'pharmacy_medicine_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacy_medicines';
            referencedColumns: ['pharmacy_id', 'id'];
          },
          {
            foreignKeyName: 'fk_snapshot_items_snapshot_same_pharmacy';
            columns: ['pharmacy_id', 'snapshot_id'];
            isOneToOne: false;
            referencedRelation: 'stock_publication_snapshots';
            referencedColumns: ['pharmacy_id', 'id'];
          },
        ];
      };
      user_profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          id: string;
          phone?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          phone?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          granted_at: string;
          granted_by: string | null;
          id: string;
          role: Database['public']['Enums']['global_role'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          granted_by?: string | null;
          id?: string;
          role: Database['public']['Enums']['global_role'];
          user_id: string;
        };
        Update: {
          granted_at?: string;
          granted_by?: string | null;
          id?: string;
          role?: Database['public']['Enums']['global_role'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_roles_granted_by_fkey';
            columns: ['granted_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_roles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      public_pharmacy_licences: {
        Row: {
          form_type: Database['public']['Enums']['licence_form_type'];
          id: string;
          licence_holder_name: string;
          licence_number: string;
          pharmacy_id: string;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'pharmacy_licences_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_licences_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      public_pharmacy_pharmacists: {
        Row: {
          approved_photo_path: string | null;
          assignment_role: Database['public']['Enums']['assignment_role'];
          duty_timings: string | null;
          full_name: string;
          id: string;
          pharmacy_id: string;
          qualification: string;
          uppc_registration_no: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'pharmacy_pharmacist_assignments_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'pharmacies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pharmacy_pharmacist_assignments_pharmacy_id_fkey';
            columns: ['pharmacy_id'];
            isOneToOne: false;
            referencedRelation: 'public_pharmacy_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      public_pharmacy_profiles: {
        Row: {
          address_line: string | null;
          city: string | null;
          description: string | null;
          display_name: string;
          district: string | null;
          id: string;
          last_stock_published_at: string | null;
          operating_hours: Json | null;
          pharmacy_type: Database['public']['Enums']['pharmacy_type'];
          pincode: string | null;
          public_email: string | null;
          public_phone: string | null;
          slug: string;
          status: Database['public']['Enums']['pharmacy_status'];
          storefront_image_doc_id: string | null;
          storefront_image_path: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      public_pharmacy_slug_redirects: {
        Row: {
          current_slug: string;
          old_slug: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      public_published_stock: {
        Row: {
          availability_status: Database['public']['Enums']['availability_status'];
          brand_name: string | null;
          category_name: string | null;
          category_slug: string | null;
          dosage_form: string | null;
          generic_name: string | null;
          manufacturer: string | null;
          mrp_optional: number | null;
          pharmacy_id: string;
          pharmacy_medicine_id: string;
          ptc_optional: number | null;
          ptr_optional: number | null;
          published_at: string;
          quantity_optional: number | null;
          strength: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      begin_revoke_promoted_document_atomic: {
        Args: {
          p_admin_user_id: string;
          p_ip_hash: string;
          p_public_doc_id: string;
          p_reason: string;
        };
        Returns: {
          already_completed: boolean;
          object_path: string;
          pharmacy_id: string;
        }[];
      };
      complete_revoke_promoted_document_atomic: {
        Args: {
          p_admin_user_id: string;
          p_ip_hash: string;
          p_public_doc_id: string;
          p_reason: string;
        };
        Returns: {
          completed: boolean;
          pharmacy_id: string;
        }[];
      };
      decide_pharmacy_application_atomic: {
        Args: {
          p_admin_user_id: string;
          p_application_id: string;
          p_decision: Database['public']['Enums']['pharmacy_status'];
          p_decision_note: string;
          p_ip_hash: string;
        };
        Returns: {
          application_id: string;
          new_status: Database['public']['Enums']['pharmacy_status'];
          pharmacy_id: string;
        }[];
      };
      get_assignment_conflict_summary: {
        Args: { p_assignment_id: string };
        Returns: {
          has_active_conflict: boolean;
          other_active_pharmacy_count: number;
        }[];
      };
      get_configured_storefront: {
        Args: Record<string, never>;
        Returns: {
          address_line: string | null;
          city: string | null;
          description: string | null;
          display_name: string;
          district: string | null;
          last_stock_published_at: string | null;
          licences: Json;
          operating_hours: Json | null;
          pharmacists: Json;
          pharmacy_type: Database['public']['Enums']['pharmacy_type'];
          pincode: string | null;
          public_email: string | null;
          public_phone: string | null;
          slug: string;
          status: Database['public']['Enums']['pharmacy_status'];
          stock_enabled: boolean;
          storefront_image_doc_id: string | null;
        }[];
      };
      promote_storefront_document_atomic: {
        Args: {
          p_admin_user_id: string;
          p_ip_hash: string;
          p_mime_type: string;
          p_public_object_path: string;
          p_size_bytes: number;
          p_source_doc_id: string;
        };
        Returns: {
          pharmacy_id: string;
          public_doc_id: string;
        }[];
      };
      publish_stock_snapshot: {
        Args: { p_pharmacy_id: string };
        Returns: string;
      };
      request_legal_reverification_atomic: {
        Args: {
          p_actor_role: string;
          p_actor_user_id: string;
          p_ip_hash: string;
          p_payload_snapshot: Json;
          p_pharmacy_id: string;
          p_reason: string;
        };
        Returns: {
          application_id: string;
          new_status: Database['public']['Enums']['pharmacy_status'];
        }[];
      };
      review_document_atomic: {
        Args: {
          p_admin_user_id: string;
          p_document_id: string;
          p_ip_hash: string;
          p_review_note: string;
          p_review_status: Database['public']['Enums']['document_review_status'];
        };
        Returns: {
          document_id: string;
          new_review_status: Database['public']['Enums']['document_review_status'];
          pharmacy_id: string;
        }[];
      };
      show_limit: { Args: Record<PropertyKey, never>; Returns: number };
      show_trgm: { Args: { '': string }; Returns: string[] };
      submit_pharmacy_application_atomic: {
        Args: {
          p_actor_role: string;
          p_actor_user_id: string;
          p_ip_hash: string;
          p_payload: Json;
          p_pharmacy_id: string;
        };
        Returns: {
          application_id: string;
          new_status: Database['public']['Enums']['pharmacy_status'];
          previous_status: Database['public']['Enums']['pharmacy_status'];
        }[];
      };
    };
    Enums: {
      application_type:
        | 'initial_onboarding'
        | 're_verification'
        | 'ownership_transfer'
        | 'closure';
      assignment_role: 'primary' | 'shift' | 'relief';
      availability_status: 'in_stock' | 'low_stock' | 'out_of_stock';
      bucket_type: 'public_media' | 'private_docs';
      complaint_category:
        | 'wrong_address'
        | 'expired_licence'
        | 'incorrect_pharmacist'
        | 'misleading_stock'
        | 'other';
      complaint_status: 'open' | 'under_review' | 'resolved' | 'dismissed';
      doc_category:
        | 'licence_scan'
        | 'pharmacist_photo_pending'
        | 'pharmacist_photo_approved'
        | 'storefront_image_pending'
        | 'storefront_image_approved'
        | 'ownership_proof'
        | 'other';
      document_review_status:
        | 'pending_upload'
        | 'uploaded'
        | 'pending_review'
        | 'approved'
        | 'rejected'
        | 'replacement_required'
        | 'expired'
        | 'revoked';
      global_role: 'super_admin' | 'support_reviewer';
      lawful_basis_type:
        'consent' | 'statutory_obligation' | 'pending_legal_review';
      licence_form_type:
        'form_20' | 'form_21' | 'form_20b' | 'form_21b' | 'other';
      malware_scan_status:
        'pending_scan' | 'clean' | 'infected' | 'scan_unavailable';
      pharmacy_member_role: 'owner' | 'admin' | 'staff';
      pharmacy_status:
        | 'draft'
        | 'pending_review'
        | 'needs_correction'
        | 'approved_active'
        | 're_verification_required'
        | 'suspended'
        | 'temporarily_unpublished'
        | 'permanently_closed'
        | 'rejected';
      pharmacy_type: 'retail' | 'hospital';
      privacy_request_status:
        | 'open'
        | 'identity_verified'
        | 'completed'
        | 'partially_retained'
        | 'rejected';
      privacy_request_type: 'export' | 'correction' | 'erasure';
      verification_status:
        | 'pending'
        | 'verified'
        | 'needs_correction'
        | 'rejected'
        | 'retention_overdue'
        | 'suspended'
        | 'cancelled';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      application_type: [
        'initial_onboarding',
        're_verification',
        'ownership_transfer',
        'closure',
      ],
      assignment_role: ['primary', 'shift', 'relief'],
      availability_status: ['in_stock', 'low_stock', 'out_of_stock'],
      bucket_type: ['public_media', 'private_docs'],
      complaint_category: [
        'wrong_address',
        'expired_licence',
        'incorrect_pharmacist',
        'misleading_stock',
        'other',
      ],
      complaint_status: ['open', 'under_review', 'resolved', 'dismissed'],
      doc_category: [
        'licence_scan',
        'pharmacist_photo_pending',
        'pharmacist_photo_approved',
        'storefront_image_pending',
        'storefront_image_approved',
        'ownership_proof',
        'other',
      ],
      document_review_status: [
        'pending_upload',
        'uploaded',
        'pending_review',
        'approved',
        'rejected',
        'replacement_required',
        'expired',
        'revoked',
      ],
      global_role: ['super_admin', 'support_reviewer'],
      lawful_basis_type: [
        'consent',
        'statutory_obligation',
        'pending_legal_review',
      ],
      licence_form_type: [
        'form_20',
        'form_21',
        'form_20b',
        'form_21b',
        'other',
      ],
      malware_scan_status: [
        'pending_scan',
        'clean',
        'infected',
        'scan_unavailable',
      ],
      pharmacy_member_role: ['owner', 'admin', 'staff'],
      pharmacy_status: [
        'draft',
        'pending_review',
        'needs_correction',
        'approved_active',
        're_verification_required',
        'suspended',
        'temporarily_unpublished',
        'permanently_closed',
        'rejected',
      ],
      pharmacy_type: ['retail', 'hospital'],
      privacy_request_status: [
        'open',
        'identity_verified',
        'completed',
        'partially_retained',
        'rejected',
      ],
      privacy_request_type: ['export', 'correction', 'erasure'],
      verification_status: [
        'pending',
        'verified',
        'needs_correction',
        'rejected',
        'retention_overdue',
        'suspended',
        'cancelled',
      ],
    },
  },
} as const;
