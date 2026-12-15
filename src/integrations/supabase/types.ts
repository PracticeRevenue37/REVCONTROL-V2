export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      action_items: {
        Row: {
          completed_at: string | null
          created_at: string | null
          created_by: string | null
          due_date: string | null
          finding_id: string | null
          id: string
          notes: string | null
          org_id: string
          owner: string | null
          run_id: string | null
          status: string
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          finding_id?: string | null
          id?: string
          notes?: string | null
          org_id: string
          owner?: string | null
          run_id?: string | null
          status?: string
          title: string
          type: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          finding_id?: string | null
          id?: string
          notes?: string | null
          org_id?: string
          owner?: string | null
          run_id?: string | null
          status?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "action_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_items_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      adjustment_line_reviews: {
        Row: {
          adjustment_index: number
          corrective_action: string | null
          id: string
          marked_for_reversal: boolean
          org_id: string
          remit_id: string
          source_fingerprint: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          adjustment_index: number
          corrective_action?: string | null
          id?: string
          marked_for_reversal?: boolean
          org_id: string
          remit_id: string
          source_fingerprint: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          adjustment_index?: number
          corrective_action?: string | null
          id?: string
          marked_for_reversal?: boolean
          org_id?: string
          remit_id?: string
          source_fingerprint?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "adjustment_line_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustment_line_reviews_remit_id_fkey"
            columns: ["remit_id"]
            isOneToOne: false
            referencedRelation: "remits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustment_line_reviews_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      adjustment_reviews: {
        Row: {
          id: string
          marked_for_reversal: boolean
          note: string | null
          org_id: string
          remit_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          marked_for_reversal?: boolean
          note?: string | null
          org_id: string
          remit_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          marked_for_reversal?: boolean
          note?: string | null
          org_id?: string
          remit_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "adjustment_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustment_reviews_remit_id_fkey"
            columns: ["remit_id"]
            isOneToOne: true
            referencedRelation: "remits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjustment_reviews_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_reviews: {
        Row: {
          created_at: string | null
          id: string
          input_tokens: number | null
          latency_ms: number | null
          model: string
          org_id: string
          output_tokens: number | null
          prompt_version_id: string | null
          result: Json | null
          sample_encounter_id: string | null
          valid: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model: string
          org_id: string
          output_tokens?: number | null
          prompt_version_id?: string | null
          result?: Json | null
          sample_encounter_id?: string | null
          valid?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string
          org_id?: string
          output_tokens?: number | null
          prompt_version_id?: string | null
          result?: Json | null
          sample_encounter_id?: string | null
          valid?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_reviews_prompt_version_id_fkey"
            columns: ["prompt_version_id"]
            isOneToOne: false
            referencedRelation: "prompt_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_reviews_sample_encounter_id_fkey"
            columns: ["sample_encounter_id"]
            isOneToOne: false
            referencedRelation: "sample_encounters"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_summary_calls: {
        Row: {
          duration_ms: number | null
          error_code: string | null
          finished_at: string | null
          http_status: number | null
          id: string
          input_tokens: number | null
          model: string
          output_tokens: number | null
          prompt_version: number | null
          run_id: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          duration_ms?: number | null
          error_code?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          input_tokens?: number | null
          model: string
          output_tokens?: number | null
          prompt_version?: number | null
          run_id?: string | null
          started_at?: string
          status?: string
        }
        Update: {
          duration_ms?: number | null
          error_code?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          input_tokens?: number | null
          model?: string
          output_tokens?: number | null
          prompt_version?: number | null
          run_id?: string | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_summary_calls_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      appeal_status_events: {
        Row: {
          appeal_id: string
          changed_at: string
          changed_by: string | null
          from_status: string | null
          id: number
          kind: string
          org_id: string
          recovered_amount: number | null
          remit_id: string | null
          status_date: string | null
          to_status: string
        }
        ComputedFields: never
        Insert: {
          appeal_id: string
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: never
          kind?: string
          org_id: string
          recovered_amount?: number | null
          remit_id?: string | null
          status_date?: string | null
          to_status: string
        }
        Update: {
          appeal_id?: string
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: never
          kind?: string
          org_id?: string
          recovered_amount?: number | null
          remit_id?: string | null
          status_date?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "appeal_status_events_appeal_id_fkey"
            columns: ["appeal_id"]
            isOneToOne: false
            referencedRelation: "appeals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeal_status_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeal_status_events_remit_id_fkey"
            columns: ["remit_id"]
            isOneToOne: false
            referencedRelation: "remits"
            referencedColumns: ["id"]
          },
        ]
      }
      appeals: {
        Row: {
          attachments: NonNullable<Json>
          closed_at: string | null
          created_at: string
          created_by: string | null
          denial_id: string
          id: string
          letter_ai: boolean
          letter_category: string
          letter_checked_at: string | null
          letter_text: string | null
          org_id: string
          pending_at: string | null
          recovered_amount: number | null
          reminded_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          denial_id: string
          id?: string
          letter_ai?: boolean
          letter_category: string
          letter_checked_at?: string | null
          letter_text?: string | null
          org_id: string
          pending_at?: string | null
          recovered_amount?: number | null
          reminded_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          denial_id?: string
          id?: string
          letter_ai?: boolean
          letter_category?: string
          letter_checked_at?: string | null
          letter_text?: string | null
          org_id?: string
          pending_at?: string | null
          recovered_amount?: number | null
          reminded_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appeals_denial_id_fkey"
            columns: ["denial_id"]
            isOneToOne: true
            referencedRelation: "denials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appeals_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ar_snapshots: {
        Row: {
          as_of: string
          balance: number
          bucket: string | null
          demo_batch_id: string | null
          id: string
          org_id: string
          payer_id: string | null
          source_file_id: string | null
        }
        ComputedFields: never
        Insert: {
          as_of: string
          balance: number
          bucket?: string | null
          demo_batch_id?: string | null
          id?: string
          org_id: string
          payer_id?: string | null
          source_file_id?: string | null
        }
        Update: {
          as_of?: string
          balance?: number
          bucket?: string | null
          demo_batch_id?: string | null
          id?: string
          org_id?: string
          payer_id?: string | null
          source_file_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ar_snapshots_demo_batch_id_fkey"
            columns: ["demo_batch_id"]
            isOneToOne: false
            referencedRelation: "summit_demo_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ar_snapshots_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ar_snapshots_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ar_snapshots_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_usage: {
        Row: {
          created_at: string
          had_image: boolean
          id: number
          input_tokens: number | null
          output_tokens: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          had_image?: boolean
          id?: number
          input_tokens?: number | null
          output_tokens?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          had_image?: boolean
          id?: number
          input_tokens?: number | null
          output_tokens?: number | null
          user_id?: string
        }
        Relationships: []
      }
      audit_job_runs: {
        Row: {
          attempts: number
          created_at: string
          duration_ms: number | null
          engine: string
          error_code: string | null
          finished_at: string | null
          id: string
          kind: string
          msg_id: number | null
          next_attempt_at: string | null
          org_id: string
          result: Json | null
          run_id: string
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          duration_ms?: number | null
          engine: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          kind?: string
          msg_id?: number | null
          next_attempt_at?: string | null
          org_id: string
          result?: Json | null
          run_id: string
          started_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          duration_ms?: number | null
          engine?: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          kind?: string
          msg_id?: number | null
          next_attempt_at?: string | null
          org_id?: string
          result?: Json | null
          run_id?: string
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_job_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_job_runs_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          at: string | null
          entity: string | null
          entity_id: string | null
          id: number
          ip: unknown
          org_id: string | null
          previous_hash: string | null
          row_hash: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          at?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: number
          ip?: unknown
          org_id?: string | null
          previous_hash?: string | null
          row_hash?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          at?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: number
          ip?: unknown
          org_id?: string | null
          previous_hash?: string | null
          row_hash?: string | null
        }
        Relationships: []
      }
      audit_runs: {
        Row: {
          baseline_run_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string | null
          data_quality: Json | null
          finished_at: string | null
          id: string
          monitoring_month: string | null
          monitoring_review_cleared_at: string | null
          monitoring_review_cleared_by: string | null
          monitoring_review_held_at: string | null
          monitoring_review_reminded_at: string | null
          org_id: string
          period_end: string | null
          period_start: string | null
          previous_run_id: string | null
          reaudit_reminded_at: string | null
          repeat_review_held_at: string | null
          sample_seed: number | null
          sample_size_per_provider: number | null
          source_run_id: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["run_status"] | null
          tier: number
          totals: Json | null
        }
        ComputedFields: never
        Insert: {
          baseline_run_id?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string | null
          data_quality?: Json | null
          finished_at?: string | null
          id?: string
          monitoring_month?: string | null
          monitoring_review_cleared_at?: string | null
          monitoring_review_cleared_by?: string | null
          monitoring_review_held_at?: string | null
          monitoring_review_reminded_at?: string | null
          org_id: string
          period_end?: string | null
          period_start?: string | null
          previous_run_id?: string | null
          reaudit_reminded_at?: string | null
          repeat_review_held_at?: string | null
          sample_seed?: number | null
          sample_size_per_provider?: number | null
          source_run_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["run_status"] | null
          tier: number
          totals?: Json | null
        }
        Update: {
          baseline_run_id?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string | null
          data_quality?: Json | null
          finished_at?: string | null
          id?: string
          monitoring_month?: string | null
          monitoring_review_cleared_at?: string | null
          monitoring_review_cleared_by?: string | null
          monitoring_review_held_at?: string | null
          monitoring_review_reminded_at?: string | null
          org_id?: string
          period_end?: string | null
          period_start?: string | null
          previous_run_id?: string | null
          reaudit_reminded_at?: string | null
          repeat_review_held_at?: string | null
          sample_seed?: number | null
          sample_size_per_provider?: number | null
          source_run_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["run_status"] | null
          tier?: number
          totals?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_runs_baseline_run_id_fkey"
            columns: ["baseline_run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_runs_previous_run_id_fkey"
            columns: ["previous_run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_runs_source_run_id_fkey"
            columns: ["source_run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      baa_acceptance_details: {
        Row: {
          agreement_id: string
          authority_confirmed: boolean
          client_address: string
          client_entity_name: string
          client_npi_tin: string
          client_signature: string
          pdf_sha256: string | null
          signer_email: string
          signing_roster: Json | null
          text_sha256: string
        }
        ComputedFields: never
        Insert: {
          agreement_id: string
          authority_confirmed: boolean
          client_address: string
          client_entity_name: string
          client_npi_tin: string
          client_signature: string
          pdf_sha256?: string | null
          signer_email: string
          signing_roster?: Json | null
          text_sha256: string
        }
        Update: {
          agreement_id?: string
          authority_confirmed?: boolean
          client_address?: string
          client_entity_name?: string
          client_npi_tin?: string
          client_signature?: string
          pdf_sha256?: string | null
          signer_email?: string
          signing_roster?: Json | null
          text_sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "baa_acceptance_details_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: true
            referencedRelation: "baa_agreements"
            referencedColumns: ["id"]
          },
        ]
      }
      baa_agreements: {
        Row: {
          baa_version: string
          id: string
          org_id: string
          pdf_path: string | null
          signed_at: string | null
          signed_ip: unknown
          signer_id: string
          signer_name: string
          signer_title: string | null
        }
        ComputedFields: never
        Insert: {
          baa_version: string
          id?: string
          org_id: string
          pdf_path?: string | null
          signed_at?: string | null
          signed_ip?: unknown
          signer_id: string
          signer_name: string
          signer_title?: string | null
        }
        Update: {
          baa_version?: string
          id?: string
          org_id?: string
          pdf_path?: string | null
          signed_at?: string | null
          signed_ip?: unknown
          signer_id?: string
          signer_name?: string
          signer_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "baa_agreements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baa_agreements_signer_id_fkey"
            columns: ["signer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      call_request_email_leases: {
        Row: {
          claimed_at: string
          outbox_id: number
        }
        ComputedFields: never
        Insert: {
          claimed_at: string
          outbox_id: number
        }
        Update: {
          claimed_at?: string
          outbox_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "call_request_email_leases_outbox_id_fkey"
            columns: ["outbox_id"]
            isOneToOne: true
            referencedRelation: "email_outbox"
            referencedColumns: ["id"]
          },
        ]
      }
      call_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          org_id: string | null
          phone: string
          practice_name: string
          preferred_day: string
          status: string
          submission_key: string
          timezone: string
          topic: string
          updated_at: string
          user_id: string | null
          window_end: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          name: string
          org_id?: string | null
          phone: string
          practice_name: string
          preferred_day: string
          status?: string
          submission_key: string
          timezone: string
          topic: string
          updated_at?: string
          user_id?: string | null
          window_end: string
          window_start: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          org_id?: string | null
          phone?: string
          practice_name?: string
          preferred_day?: string
          status?: string
          submission_key?: string
          timezone?: string
          topic?: string
          updated_at?: string
          user_id?: string | null
          window_end?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      chart_notes: {
        Row: {
          char_count: number | null
          created_at: string | null
          deidentified_enc: string | null
          file_id: string | null
          id: string
          ocr_used: boolean | null
          org_id: string
          phi_key_id: string
          sample_encounter_id: string | null
          text_enc: string | null
        }
        ComputedFields: never
        Insert: {
          char_count?: number | null
          created_at?: string | null
          deidentified_enc?: string | null
          file_id?: string | null
          id?: string
          ocr_used?: boolean | null
          org_id: string
          phi_key_id?: string
          sample_encounter_id?: string | null
          text_enc?: string | null
        }
        Update: {
          char_count?: number | null
          created_at?: string | null
          deidentified_enc?: string | null
          file_id?: string | null
          id?: string
          ocr_used?: boolean | null
          org_id?: string
          phi_key_id?: string
          sample_encounter_id?: string | null
          text_enc?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chart_notes_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chart_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chart_notes_sample_encounter_id_fkey"
            columns: ["sample_encounter_id"]
            isOneToOne: false
            referencedRelation: "sample_encounters"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_lines: {
        Row: {
          allowed: number | null
          carc: string[] | null
          charge: number | null
          claim_id: string | null
          cpt: string
          icd10: string[] | null
          id: string
          line_no: number | null
          modifiers: string[] | null
          org_id: string
          paid: number | null
          rarc: string[] | null
          units: number | null
        }
        ComputedFields: never
        Insert: {
          allowed?: number | null
          carc?: string[] | null
          charge?: number | null
          claim_id?: string | null
          cpt: string
          icd10?: string[] | null
          id?: string
          line_no?: number | null
          modifiers?: string[] | null
          org_id: string
          paid?: number | null
          rarc?: string[] | null
          units?: number | null
        }
        Update: {
          allowed?: number | null
          carc?: string[] | null
          charge?: number | null
          claim_id?: string | null
          cpt?: string
          icd10?: string[] | null
          id?: string
          line_no?: number | null
          modifiers?: string[] | null
          org_id?: string
          paid?: number | null
          rarc?: string[] | null
          units?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "claim_lines_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_lines_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["claim_id"]
          },
          {
            foreignKeyName: "claim_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_versions: {
        Row: {
          claim_created: string | null
          claim_frequency: string
          claim_id: string | null
          claim_number: string
          dos: string
          id: string
          lines: NonNullable<Json>
          org_id: string
          original_ref_number: string | null
          patient_hash: string | null
          payer_id: string | null
          pos: string | null
          provider_id: string | null
          recorded_at: string
          source_file_id: string | null
          source_row: number | null
          status: string
          submitted_at: string | null
          superseded_by_file_id: string | null
          total_charge: number
          version_number: number
        }
        ComputedFields: never
        Insert: {
          claim_created?: string | null
          claim_frequency?: string
          claim_id?: string | null
          claim_number: string
          dos: string
          id?: string
          lines?: NonNullable<Json>
          org_id: string
          original_ref_number?: string | null
          patient_hash?: string | null
          payer_id?: string | null
          pos?: string | null
          provider_id?: string | null
          recorded_at?: string
          source_file_id?: string | null
          source_row?: number | null
          status: string
          submitted_at?: string | null
          superseded_by_file_id?: string | null
          total_charge?: number
          version_number?: number
        }
        Update: {
          claim_created?: string | null
          claim_frequency?: string
          claim_id?: string | null
          claim_number?: string
          dos?: string
          id?: string
          lines?: NonNullable<Json>
          org_id?: string
          original_ref_number?: string | null
          patient_hash?: string | null
          payer_id?: string | null
          pos?: string | null
          provider_id?: string | null
          recorded_at?: string
          source_file_id?: string | null
          source_row?: number | null
          status?: string
          submitted_at?: string | null
          superseded_by_file_id?: string | null
          total_charge?: number
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "claim_versions_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_versions_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["claim_id"]
          },
          {
            foreignKeyName: "claim_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_versions_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_versions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_versions_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_versions_superseded_by_file_id_fkey"
            columns: ["superseded_by_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          claim_created: string | null
          claim_frequency: string
          claim_number: string | null
          demo_batch_id: string | null
          dos: string
          id: string
          org_id: string
          original_ref_number: string | null
          patient_account_enc: string | null
          patient_hash: string | null
          patient_name_enc: string | null
          payer_id: string | null
          phi_key_id: string
          pos: string | null
          provider_id: string | null
          source_file_id: string | null
          status: string | null
          submitted_at: string | null
          total_charge: number | null
          total_paid: number | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          claim_created?: string | null
          claim_frequency?: string
          claim_number?: string | null
          demo_batch_id?: string | null
          dos: string
          id?: string
          org_id: string
          original_ref_number?: string | null
          patient_account_enc?: string | null
          patient_hash?: string | null
          patient_name_enc?: string | null
          payer_id?: string | null
          phi_key_id?: string
          pos?: string | null
          provider_id?: string | null
          source_file_id?: string | null
          status?: string | null
          submitted_at?: string | null
          total_charge?: number | null
          total_paid?: number | null
          version_number?: number
        }
        Update: {
          claim_created?: string | null
          claim_frequency?: string
          claim_number?: string | null
          demo_batch_id?: string | null
          dos?: string
          id?: string
          org_id?: string
          original_ref_number?: string | null
          patient_account_enc?: string | null
          patient_hash?: string | null
          patient_name_enc?: string | null
          payer_id?: string | null
          phi_key_id?: string
          pos?: string | null
          provider_id?: string | null
          source_file_id?: string | null
          status?: string | null
          submitted_at?: string | null
          total_charge?: number | null
          total_paid?: number | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "claims_demo_batch_id_fkey"
            columns: ["demo_batch_id"]
            isOneToOne: false
            referencedRelation: "summit_demo_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      column_mappings: {
        Row: {
          created_at: string | null
          header_signature: string
          id: string
          mapping: NonNullable<Json>
          org_id: string | null
          pm_system: string | null
          report_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          header_signature: string
          id?: string
          mapping: NonNullable<Json>
          org_id?: string | null
          pm_system?: string | null
          report_type: string
        }
        Update: {
          created_at?: string | null
          header_signature?: string
          id?: string
          mapping?: NonNullable<Json>
          org_id?: string | null
          pm_system?: string | null
          report_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "column_mappings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_files: {
        Row: {
          connection_id: string
          file_id: string | null
          id: string
          org_id: string
          received_at: string
          remote_path: string
          remote_version: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          file_id?: string | null
          id?: string
          org_id: string
          received_at?: string
          remote_path: string
          remote_version?: string
        }
        Update: {
          connection_id?: string
          file_id?: string | null
          id?: string
          org_id?: string
          received_at?: string
          remote_path?: string
          remote_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_files_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_files_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_files_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      connections: {
        Row: {
          created_at: string
          created_by: string | null
          details: NonNullable<Json>
          drop_path: string | null
          id: string
          intake_purpose: string
          last_error: string | null
          last_sync_at: string | null
          org_id: string
          scopes: string[]
          secret_ref: string | null
          status: string
          type: string
          updated_at: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          details?: NonNullable<Json>
          drop_path?: string | null
          id?: string
          intake_purpose?: string
          last_error?: string | null
          last_sync_at?: string | null
          org_id: string
          scopes?: string[]
          secret_ref?: string | null
          status?: string
          type: string
          updated_at?: string
          vendor: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          details?: NonNullable<Json>
          drop_path?: string | null
          id?: string
          intake_purpose?: string
          last_error?: string | null
          last_sync_at?: string | null
          org_id?: string
          scopes?: string[]
          secret_ref?: string | null
          status?: string
          type?: string
          updated_at?: string
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_benchmarks: {
        Row: {
          commercial_pct: number
          org_id: string
        }
        ComputedFields: never
        Insert: {
          commercial_pct?: number
          org_id: string
        }
        Update: {
          commercial_pct?: number
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_benchmarks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_line_calculations: {
        Row: {
          allowed: number | null
          contract_id: string | null
          cpt: string
          dos: string
          expected: number | null
          flagged: boolean
          id: string
          line_id: string
          org_id: string
          payer_id: string
          run_id: string
          trace: NonNullable<Json>
          variance: number | null
        }
        ComputedFields: never
        Insert: {
          allowed?: number | null
          contract_id?: string | null
          cpt: string
          dos: string
          expected?: number | null
          flagged?: boolean
          id?: string
          line_id: string
          org_id: string
          payer_id: string
          run_id: string
          trace: NonNullable<Json>
          variance?: number | null
        }
        Update: {
          allowed?: number | null
          contract_id?: string | null
          cpt?: string
          dos?: string
          expected?: number | null
          flagged?: boolean
          id?: string
          line_id?: string
          org_id?: string
          payer_id?: string
          run_id?: string
          trace?: NonNullable<Json>
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_line_calculations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "payer_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_line_calculations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_line_calculations_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_line_calculations_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_medicare_rates: {
        Row: {
          cpt: string
          facility_rate: number | null
          locality: string
          modifier: string
          mult_proc_indicator: string | null
          nonfacility_rate: number | null
          source: string
          version: string
          year: number
        }
        ComputedFields: never
        Insert: {
          cpt: string
          facility_rate?: number | null
          locality: string
          modifier?: string
          mult_proc_indicator?: string | null
          nonfacility_rate?: number | null
          source: string
          version: string
          year: number
        }
        Update: {
          cpt?: string
          facility_rate?: number | null
          locality?: string
          modifier?: string
          mult_proc_indicator?: string | null
          nonfacility_rate?: number | null
          source?: string
          version?: string
          year?: number
        }
        Relationships: []
      }
      conversion_events: {
        Row: {
          attempts: number
          created_at: string
          dedupe_key: string
          error: string | null
          event: string
          id: number
          org_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          dedupe_key: string
          error?: string | null
          event: string
          id?: number
          org_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          dedupe_key?: string
          error?: string | null
          event?: string
          id?: number
          org_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversion_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cpt_frequency: {
        Row: {
          cpt: string
          id: string
          line_count: number
          org_id: string
          period_end: string | null
          period_start: string | null
          provider_id: string | null
          provider_name: string | null
          source_file_id: string | null
        }
        ComputedFields: never
        Insert: {
          cpt: string
          id?: string
          line_count: number
          org_id: string
          period_end?: string | null
          period_start?: string | null
          provider_id?: string | null
          provider_name?: string | null
          source_file_id?: string | null
        }
        Update: {
          cpt?: string
          id?: string
          line_count?: number
          org_id?: string
          period_end?: string | null
          period_start?: string | null
          provider_id?: string | null
          provider_name?: string | null
          source_file_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cpt_frequency_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cpt_frequency_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cpt_frequency_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_sync_log: {
        Row: {
          at: string | null
          attempts: number | null
          event: string
          id: number
          last_attempt_at: string | null
          note: string | null
          org_id: string | null
          request_summary: Json | null
          response_code: number | null
          sent_at: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string | null
          attempts?: number | null
          event: string
          id?: number
          last_attempt_at?: string | null
          note?: string | null
          org_id?: string | null
          request_summary?: Json | null
          response_code?: number | null
          sent_at?: string | null
          status?: string | null
        }
        Update: {
          at?: string | null
          attempts?: number | null
          event?: string
          id?: number
          last_attempt_at?: string | null
          note?: string | null
          org_id?: string | null
          request_summary?: Json | null
          response_code?: number | null
          sent_at?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_sync_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      deletion_requests: {
        Row: {
          approved_by: string | null
          completed_at: string | null
          created_at: string | null
          id: string
          org_id: string
          requested_by: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string | null
          id?: string
          org_id: string
          requested_by?: string | null
          status?: string | null
        }
        Update: {
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string | null
          id?: string
          org_id?: string
          requested_by?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deletion_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deletion_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deletion_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      denials: {
        Row: {
          appeal_deadline: string | null
          carc: string | null
          category: string | null
          claim_line_id: string | null
          denial_date: string | null
          denied_amount: number | null
          evidence_updated_at: string | null
          evidence_updated_by: string | null
          group_code: string | null
          id: string
          org_id: string
          payer_id: string | null
          rarc: string[] | null
          signed_waiver_verified: boolean | null
          source_file_id: string | null
          submission_proof_verified: boolean | null
          verified_appeal_deadline: string | null
          verified_filing_deadline: string | null
        }
        ComputedFields: never
        Insert: {
          appeal_deadline?: string | null
          carc?: string | null
          category?: string | null
          claim_line_id?: string | null
          denial_date?: string | null
          denied_amount?: number | null
          evidence_updated_at?: string | null
          evidence_updated_by?: string | null
          group_code?: string | null
          id?: string
          org_id: string
          payer_id?: string | null
          rarc?: string[] | null
          signed_waiver_verified?: boolean | null
          source_file_id?: string | null
          submission_proof_verified?: boolean | null
          verified_appeal_deadline?: string | null
          verified_filing_deadline?: string | null
        }
        Update: {
          appeal_deadline?: string | null
          carc?: string | null
          category?: string | null
          claim_line_id?: string | null
          denial_date?: string | null
          denied_amount?: number | null
          evidence_updated_at?: string | null
          evidence_updated_by?: string | null
          group_code?: string | null
          id?: string
          org_id?: string
          payer_id?: string | null
          rarc?: string[] | null
          signed_waiver_verified?: boolean | null
          source_file_id?: string | null
          submission_proof_verified?: boolean | null
          verified_appeal_deadline?: string | null
          verified_filing_deadline?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "denials_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "claim_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["line_id"]
          },
          {
            foreignKeyName: "denials_evidence_updated_by_fkey"
            columns: ["evidence_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "denials_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      education_sessions: {
        Row: {
          created_at: string | null
          created_by: string | null
          finding_ids: string[] | null
          id: string
          materials_link: string | null
          org_id: string
          provider_id: string | null
          session_date: string
          topic: string
          trainer: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          finding_ids?: string[] | null
          id?: string
          materials_link?: string | null
          org_id: string
          provider_id?: string | null
          session_date: string
          topic: string
          trainer?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          finding_ids?: string[] | null
          id?: string
          materials_link?: string | null
          org_id?: string
          provider_id?: string | null
          session_date?: string
          topic?: string
          trainer?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "education_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "education_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "education_sessions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          attempts: number | null
          created_at: string | null
          data: Json | null
          dedupe_key: string | null
          error: string | null
          id: number
          org_id: string | null
          send_after: string | null
          sent_at: string | null
          status: string
          template: string
          to_email: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          created_at?: string | null
          data?: Json | null
          dedupe_key?: string | null
          error?: string | null
          id?: number
          org_id?: string | null
          send_after?: string | null
          sent_at?: string | null
          status?: string
          template: string
          to_email: string
        }
        Update: {
          attempts?: number | null
          created_at?: string | null
          data?: Json | null
          dedupe_key?: string | null
          error?: string | null
          id?: number
          org_id?: string | null
          send_after?: string | null
          sent_at?: string | null
          status?: string
          template?: string
          to_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      engine_job_attempts: {
        Row: {
          attempt: number
          duration_ms: number | null
          engine: string
          error_code: string | null
          finished_at: string | null
          id: string
          org_id: string
          run_id: string
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempt: number
          duration_ms?: never
          engine: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          org_id: string
          run_id: string
          started_at: string
          status?: string
        }
        Update: {
          attempt?: number
          duration_ms?: never
          engine?: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          org_id?: string
          run_id?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "engine_job_attempts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engine_job_attempts_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      engine_jobs: {
        Row: {
          attempts: number | null
          engine: string
          error: string | null
          error_code: string | null
          finished_at: string | null
          id: string
          metrics: Json | null
          org_id: string
          ref_versions: Json | null
          run_id: string | null
          started_at: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          engine: string
          error?: string | null
          error_code?: string | null
          finished_at?: string | null
          id?: string
          metrics?: Json | null
          org_id: string
          ref_versions?: Json | null
          run_id?: string | null
          started_at?: string | null
          status?: string | null
        }
        Update: {
          attempts?: number | null
          engine?: string
          error?: string | null
          error_code?: string | null
          finished_at?: string | null
          id?: string
          metrics?: Json | null
          org_id?: string
          ref_versions?: Json | null
          run_id?: string | null
          started_at?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "engine_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "engine_jobs_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      engine_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string | null
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "engine_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_accounts: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
        }
        Relationships: []
      }
      enterprise_clients: {
        Row: {
          group_id: string | null
          linked_at: string
          location_id: string | null
          org_id: string
          partner_id: string | null
        }
        ComputedFields: never
        Insert: {
          group_id?: string | null
          linked_at?: string
          location_id?: string | null
          org_id: string
          partner_id?: string | null
        }
        Update: {
          group_id?: string | null
          linked_at?: string
          location_id?: string | null
          org_id?: string
          partner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enterprise_clients_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "enterprise_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_clients_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_clients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_clients_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "enterprise_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_memberships: {
        Row: {
          account_id: string
          active: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          active?: boolean
          role: string
          user_id: string
        }
        Update: {
          account_id?: string
          active?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enterprise_memberships_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "enterprise_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_pdf_links: {
        Row: {
          expires_at: string
          key_id: string
          org_id: string
          report_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          key_id: string
          org_id: string
          report_id: string
          token_hash: string
        }
        Update: {
          expires_at?: string
          key_id?: string
          org_id?: string
          report_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "enterprise_pdf_links_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "organization_api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_pdf_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_pdf_links_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_webhook_deliveries: {
        Row: {
          attempts: number
          event_id: string
          id: string
          last_code: string | null
          lease_id: string | null
          locked_until: string | null
          next_attempt_at: string
          status: string
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          event_id: string
          id?: string
          last_code?: string | null
          lease_id?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          status?: string
          subscription_id: string
        }
        Update: {
          attempts?: number
          event_id?: string
          id?: string
          last_code?: string | null
          lease_id?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          status?: string
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enterprise_webhook_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "enterprise_webhook_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enterprise_webhook_deliveries_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "enterprise_webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_webhook_events: {
        Row: {
          created_at: string
          entity_id: string
          event: string
          id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          event: string
          id?: string
          org_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          event?: string
          id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enterprise_webhook_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_webhooks: {
        Row: {
          active: boolean
          created_at: string
          events: string[]
          id: string
          org_id: string
          secret_enc: string
          url: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          events: string[]
          id?: string
          org_id: string
          secret_enc: string
          url: string
        }
        Update: {
          active?: boolean
          created_at?: string
          events?: string[]
          id?: string
          org_id?: string
          secret_enc?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "enterprise_webhooks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      exclusion_checks: {
        Row: {
          checked_at: string | null
          cleared_from: string | null
          data_version: string | null
          id: string
          matched_record: Json | null
          org_id: string
          result: string | null
          review_decision: string | null
          review_history: NonNullable<Json>
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          run_id: string | null
          source: string | null
          subject_id: string | null
          subject_name: string | null
          subject_npi: string | null
          subject_type: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          cleared_from?: string | null
          data_version?: string | null
          id?: string
          matched_record?: Json | null
          org_id: string
          result?: string | null
          review_decision?: string | null
          review_history?: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          source?: string | null
          subject_id?: string | null
          subject_name?: string | null
          subject_npi?: string | null
          subject_type?: string | null
        }
        Update: {
          checked_at?: string | null
          cleared_from?: string | null
          data_version?: string | null
          id?: string
          matched_record?: Json | null
          org_id?: string
          result?: string | null
          review_decision?: string | null
          review_history?: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          source?: string | null
          subject_id?: string | null
          subject_name?: string | null
          subject_npi?: string | null
          subject_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exclusion_checks_cleared_from_fkey"
            columns: ["cleared_from"]
            isOneToOne: false
            referencedRelation: "exclusion_clearances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusion_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusion_checks_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusion_checks_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      exclusion_clearances: {
        Row: {
          check_id: string | null
          cleared_at: string
          cleared_by: string | null
          id: string
          org_id: string
          person_hash: string
          record_hash: string
          source: string
          subject_id: string
          subject_type: string
        }
        ComputedFields: never
        Insert: {
          check_id?: string | null
          cleared_at?: string
          cleared_by?: string | null
          id?: string
          org_id: string
          person_hash: string
          record_hash: string
          source: string
          subject_id: string
          subject_type: string
        }
        Update: {
          check_id?: string | null
          cleared_at?: string
          cleared_by?: string | null
          id?: string
          org_id?: string
          person_hash?: string
          record_hash?: string
          source?: string
          subject_id?: string
          subject_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "exclusion_clearances_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          enabled: boolean
          flag: string
          organization_allow_list: string[]
          rollout_percent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          flag: string
          organization_allow_list?: string[]
          rollout_percent?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          flag?: string
          organization_allow_list?: string[]
          rollout_percent?: number
          updated_at?: string
        }
        Relationships: []
      }
      fee_schedules: {
        Row: {
          cpt: string
          effective_from: string | null
          effective_to: string | null
          facility: boolean | null
          id: string
          modifier: string | null
          org_id: string | null
          payer_id: string | null
          rate: number
          source_file_id: string | null
        }
        ComputedFields: never
        Insert: {
          cpt: string
          effective_from?: string | null
          effective_to?: string | null
          facility?: boolean | null
          id?: string
          modifier?: string | null
          org_id?: string | null
          payer_id?: string | null
          rate: number
          source_file_id?: string | null
        }
        Update: {
          cpt?: string
          effective_from?: string | null
          effective_to?: string | null
          facility?: boolean | null
          id?: string
          modifier?: string | null
          org_id?: string | null
          payer_id?: string | null
          rate?: number
          source_file_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_schedules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_schedules_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_schedules_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      files: {
        Row: {
          batch_id: string | null
          connection_id: string | null
          content_sha256: string | null
          created_at: string | null
          detected_type: string | null
          error: Json | null
          id: string
          intake_purpose: string
          org_id: string
          original_name: string | null
          parent_file_id: string | null
          processing_attempt_id: string | null
          processing_started_at: string | null
          row_count: number | null
          size_bytes: number | null
          source: string
          status: string | null
          storage_path: string
          uploaded_by: string | null
          validation_status: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          connection_id?: string | null
          content_sha256?: string | null
          created_at?: string | null
          detected_type?: string | null
          error?: Json | null
          id?: string
          intake_purpose?: string
          org_id: string
          original_name?: string | null
          parent_file_id?: string | null
          processing_attempt_id?: string | null
          processing_started_at?: string | null
          row_count?: number | null
          size_bytes?: number | null
          source?: string
          status?: string | null
          storage_path: string
          uploaded_by?: string | null
          validation_status?: string
        }
        Update: {
          batch_id?: string | null
          connection_id?: string | null
          content_sha256?: string | null
          created_at?: string | null
          detected_type?: string | null
          error?: Json | null
          id?: string
          intake_purpose?: string
          org_id?: string
          original_name?: string | null
          parent_file_id?: string | null
          processing_attempt_id?: string | null
          processing_started_at?: string | null
          row_count?: number | null
          size_bytes?: number | null
          source?: string
          status?: string | null
          storage_path?: string
          uploaded_by?: string | null
          validation_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "files_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "upload_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_connection_fk"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_parent_file_id_fkey"
            columns: ["parent_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      findings: {
        Row: {
          category: string
          claim_line_id: string | null
          created_at: string | null
          detail: string | null
          direction: Database["public"]["Enums"]["finding_direction"]
          dollar_impact: number | null
          engine: string
          evidence: Json | null
          fix_recommendation: string | null
          id: string
          org_id: string
          priority_score: number | null
          provider_id: string | null
          run_id: string | null
          sample_encounter_id: string | null
          severity: Database["public"]["Enums"]["severity"]
          status: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          category: string
          claim_line_id?: string | null
          created_at?: string | null
          detail?: string | null
          direction: Database["public"]["Enums"]["finding_direction"]
          dollar_impact?: number | null
          engine: string
          evidence?: Json | null
          fix_recommendation?: string | null
          id?: string
          org_id: string
          priority_score?: number | null
          provider_id?: string | null
          run_id?: string | null
          sample_encounter_id?: string | null
          severity: Database["public"]["Enums"]["severity"]
          status?: string | null
          title: string
        }
        Update: {
          category?: string
          claim_line_id?: string | null
          created_at?: string | null
          detail?: string | null
          direction?: Database["public"]["Enums"]["finding_direction"]
          dollar_impact?: number | null
          engine?: string
          evidence?: Json | null
          fix_recommendation?: string | null
          id?: string
          org_id?: string
          priority_score?: number | null
          provider_id?: string | null
          run_id?: string | null
          sample_encounter_id?: string | null
          severity?: Database["public"]["Enums"]["severity"]
          status?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "findings_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "claim_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "findings_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["line_id"]
          },
          {
            foreignKeyName: "findings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "findings_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "findings_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "findings_sample_encounter_id_fkey"
            columns: ["sample_encounter_id"]
            isOneToOne: false
            referencedRelation: "sample_encounters"
            referencedColumns: ["id"]
          },
        ]
      }
      fix_templates: {
        Row: {
          category: string
          engine: string
          text: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          engine: string
          text: string
          updated_at?: string | null
        }
        Update: {
          category?: string
          engine?: string
          text?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      free_audit_fingerprints: {
        Row: {
          created_at: string
          id: number
          kind: string
          org_id: string
          run_id: string
          value_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          kind: string
          org_id: string
          run_id: string
          value_hash: string
        }
        Update: {
          created_at?: string
          id?: number
          kind?: string
          org_id?: string
          run_id?: string
          value_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_audit_fingerprints_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "free_audit_fingerprints_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      free_audit_reviews: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          matched_org_ids: string[]
          org_id: string
          reason: string | null
          rules: NonNullable<Json>
          run_id: string
          signals: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          matched_org_ids?: string[]
          org_id: string
          reason?: string | null
          rules?: NonNullable<Json>
          run_id: string
          signals?: NonNullable<Json>
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          matched_org_ids?: string[]
          org_id?: string
          reason?: string | null
          rules?: NonNullable<Json>
          run_id?: string
          signals?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_audit_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "free_audit_reviews_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      help_articles: {
        Row: {
          id: string
          markdown: string
          pm_system: string
          report_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          markdown: string
          pm_system: string
          report_type: string
          updated_at?: string | null
        }
        Update: {
          id?: string
          markdown?: string
          pm_system?: string
          report_type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      invitations: {
        Row: {
          accepted_at: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          org_id: string
          role: Database["public"]["Enums"]["app_role"]
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          email: string
          expires_at: string
          id?: string
          invited_by?: string | null
          org_id: string
          role: Database["public"]["Enums"]["app_role"]
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_archive_20261110: {
        Row: {
          archived_at: string
          org_id: string
          snapshot: NonNullable<Json>
          source_id: string
          source_kind: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          org_id: string
          snapshot: NonNullable<Json>
          source_id: string
          source_kind: string
        }
        Update: {
          archived_at?: string
          org_id?: string
          snapshot?: NonNullable<Json>
          source_id?: string
          source_kind?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          address1: string | null
          city: string | null
          id: string
          location_npi: string | null
          mpfs_locality: string | null
          name: string | null
          org_id: string
          pos_default: string | null
          state: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address1?: string | null
          city?: string | null
          id?: string
          location_npi?: string | null
          mpfs_locality?: string | null
          name?: string | null
          org_id: string
          pos_default?: string | null
          state?: string | null
          zip?: string | null
        }
        Update: {
          address1?: string | null
          city?: string | null
          id?: string
          location_npi?: string | null
          mpfs_locality?: string | null
          name?: string | null
          org_id?: string
          pos_default?: string | null
          state?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "locations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_pending_setups: {
        Row: {
          created_at: string
          expires_at: string
          factor_id: string
          payload_enc: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          factor_id: string
          payload_enc: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          factor_id?: string
          payload_enc?: string
          user_id?: string
        }
        Relationships: []
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mfa_reset_approvals: {
        Row: {
          approved_by: string
          expires_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by: string
          expires_at?: string
          user_id: string
        }
        Update: {
          approved_by?: string
          expires_at?: string
          user_id?: string
        }
        Relationships: []
      }
      monitoring_alerts: {
        Row: {
          baseline_mean: number | null
          baseline_sd: number | null
          created_at: string
          drivers: NonNullable<Json>
          id: string
          metric: string
          month: string
          org_id: string
          payer_id: string | null
          payer_name: string | null
          prev_value: number | null
          rule: string
          severity: string
          status: string
          suggested_action: string
          target: number | null
          updated_at: string
          value: number | null
          zoho_status: string | null
        }
        ComputedFields: never
        Insert: {
          baseline_mean?: number | null
          baseline_sd?: number | null
          created_at?: string
          drivers?: NonNullable<Json>
          id?: string
          metric: string
          month: string
          org_id: string
          payer_id?: string | null
          payer_name?: string | null
          prev_value?: number | null
          rule: string
          severity: string
          status?: string
          suggested_action: string
          target?: number | null
          updated_at?: string
          value?: number | null
          zoho_status?: string | null
        }
        Update: {
          baseline_mean?: number | null
          baseline_sd?: number | null
          created_at?: string
          drivers?: NonNullable<Json>
          id?: string
          metric?: string
          month?: string
          org_id?: string
          payer_id?: string | null
          payer_name?: string | null
          prev_value?: number | null
          rule?: string
          severity?: string
          status?: string
          suggested_action?: string
          target?: number | null
          updated_at?: string
          value?: number | null
          zoho_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monitoring_alerts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monitoring_alerts_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoring_dispatch_months: {
        Row: {
          completed_at: string
          dispatch_month: string
          runs_enqueued: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          dispatch_month: string
          runs_enqueued: number
        }
        Update: {
          completed_at?: string
          dispatch_month?: string
          runs_enqueued?: number
        }
        Relationships: []
      }
      monitoring_no_data: {
        Row: {
          created_at: string
          month: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          month: string
          org_id: string
        }
        Update: {
          created_at?: string
          month?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitoring_no_data_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_metrics: {
        Row: {
          computed_at: string
          id: number
          metric: string
          month: string
          org_id: string
          payer_id: string | null
          value: number | null
          volume: number
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          id?: number
          metric: string
          month: string
          org_id: string
          payer_id?: string | null
          value?: number | null
          volume?: number
        }
        Update: {
          computed_at?: string
          id?: number
          metric?: string
          month?: string
          org_id?: string
          payer_id?: string | null
          value?: number | null
          volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_metrics_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_metrics_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      npi_lookups: {
        Row: {
          enumeration_type: string | null
          error: string | null
          fetched_at: string | null
          first_name: string | null
          found: boolean
          last_name: string | null
          name: string | null
          npi: string
          pecos_enrolled: boolean | null
          practice_states: string[] | null
          primary_taxonomy_code: string | null
          primary_taxonomy_desc: string | null
          status: string | null
          taxonomies: Json | null
        }
        ComputedFields: never
        Insert: {
          enumeration_type?: string | null
          error?: string | null
          fetched_at?: string | null
          first_name?: string | null
          found: boolean
          last_name?: string | null
          name?: string | null
          npi: string
          pecos_enrolled?: boolean | null
          practice_states?: string[] | null
          primary_taxonomy_code?: string | null
          primary_taxonomy_desc?: string | null
          status?: string | null
          taxonomies?: Json | null
        }
        Update: {
          enumeration_type?: string | null
          error?: string | null
          fetched_at?: string | null
          first_name?: string | null
          found?: boolean
          last_name?: string | null
          name?: string | null
          npi?: string
          pecos_enrolled?: boolean | null
          practice_states?: string[] | null
          primary_taxonomy_code?: string | null
          primary_taxonomy_desc?: string | null
          status?: string | null
          taxonomies?: Json | null
        }
        Relationships: []
      }
      ops_alert_state: {
        Row: {
          kind: string
          last_detail: string | null
          last_sent_at: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          last_detail?: string | null
          last_sent_at?: string
        }
        Update: {
          kind?: string
          last_detail?: string | null
          last_sent_at?: string
        }
        Relationships: []
      }
      org_assignments: {
        Row: {
          assignment: string
          org_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assignment: string
          org_id: string
          user_id: string
        }
        Update: {
          assignment?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_assignments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          key_hash: string
          name: string
          org_id: string
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          key_hash: string
          name: string
          org_id: string
          revoked_at?: string | null
          scopes: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          key_hash?: string
          name?: string
          org_id?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "organization_api_keys_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_api_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_sso: {
        Row: {
          domain: string | null
          org_id: string
          provider_id: string | null
          sso_only: boolean
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          domain?: string | null
          org_id: string
          provider_id?: string | null
          sso_only?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          domain?: string | null
          org_id?: string
          provider_id?: string | null
          sso_only?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_sso_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_sso_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          avg_patients_per_month: number | null
          avg_patients_per_year: number | null
          call_booked_at: string | null
          contact_consent: boolean | null
          contact_consent_at: string | null
          contact_consent_ip: unknown
          contact_consent_text: string | null
          created_at: string | null
          crm_lead_id: string | null
          group_npi: string | null
          id: string
          is_client: boolean | null
          is_internal: boolean | null
          is_test: boolean
          lead_status: string | null
          name: string
          phi_purged_at: string | null
          plan: string
          pm_system: string | null
          provider_count: number | null
          providers_deferred_at: string | null
          specialty: string | null
          tax_id_last4: string | null
          terms_accepted_at: string | null
          tier2_requested_at: string | null
          timezone: string | null
          utm: Json | null
        }
        ComputedFields: never
        Insert: {
          avg_patients_per_month?: number | null
          avg_patients_per_year?: number | null
          call_booked_at?: string | null
          contact_consent?: boolean | null
          contact_consent_at?: string | null
          contact_consent_ip?: unknown
          contact_consent_text?: string | null
          created_at?: string | null
          crm_lead_id?: string | null
          group_npi?: string | null
          id?: string
          is_client?: boolean | null
          is_internal?: boolean | null
          is_test?: boolean
          lead_status?: string | null
          name: string
          phi_purged_at?: string | null
          plan?: string
          pm_system?: string | null
          provider_count?: number | null
          providers_deferred_at?: string | null
          specialty?: string | null
          tax_id_last4?: string | null
          terms_accepted_at?: string | null
          tier2_requested_at?: string | null
          timezone?: string | null
          utm?: Json | null
        }
        Update: {
          avg_patients_per_month?: number | null
          avg_patients_per_year?: number | null
          call_booked_at?: string | null
          contact_consent?: boolean | null
          contact_consent_at?: string | null
          contact_consent_ip?: unknown
          contact_consent_text?: string | null
          created_at?: string | null
          crm_lead_id?: string | null
          group_npi?: string | null
          id?: string
          is_client?: boolean | null
          is_internal?: boolean | null
          is_test?: boolean
          lead_status?: string | null
          name?: string
          phi_purged_at?: string | null
          plan?: string
          pm_system?: string | null
          provider_count?: number | null
          providers_deferred_at?: string | null
          specialty?: string | null
          tax_id_last4?: string | null
          terms_accepted_at?: string | null
          tier2_requested_at?: string | null
          timezone?: string | null
          utm?: Json | null
        }
        Relationships: []
      }
      overturn_rates: {
        Row: {
          category: string
          closed: number
          computed_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          org_id: string
          overturned: number
          payer_id: string | null
          status: string
          suggested_rate: number
        }
        ComputedFields: never
        Insert: {
          category: string
          closed: number
          computed_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          org_id: string
          overturned: number
          payer_id?: string | null
          status?: string
          suggested_rate: number
        }
        Update: {
          category?: string
          closed?: number
          computed_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          org_id?: string
          overturned?: number
          payer_id?: string | null
          status?: string
          suggested_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "overturn_rates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overturn_rates_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_brands: {
        Row: {
          accent_color: string
          account_id: string
          custom_domain: string | null
          domain_verified: boolean
          logo_data: string | null
          name: string
          primary_color: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          account_id: string
          custom_domain?: string | null
          domain_verified?: boolean
          logo_data?: string | null
          name: string
          primary_color?: string
          updated_at?: string
        }
        Update: {
          accent_color?: string
          account_id?: string
          custom_domain?: string | null
          domain_verified?: boolean
          logo_data?: string | null
          name?: string
          primary_color?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_brands_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "enterprise_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_ar_snapshots: {
        Row: {
          as_of: string
          balance: number
          bucket: string
          id: string
          org_id: string
          patient_hash: string
          source_file_id: string
        }
        ComputedFields: never
        Insert: {
          as_of: string
          balance: number
          bucket: string
          id?: string
          org_id: string
          patient_hash: string
          source_file_id: string
        }
        Update: {
          as_of?: string
          balance?: number
          bucket?: string
          id?: string
          org_id?: string
          patient_hash?: string
          source_file_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_ar_snapshots_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_ar_snapshots_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      payer_contracts: {
        Row: {
          active: boolean
          basis: string
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          id: string
          locality: string
          multiplier: number
          org_id: string
          payer_id: string
          plan_type: string
          rates: NonNullable<Json>
          source: string
          terms: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          basis: string
          created_at?: string
          created_by?: string | null
          effective_from: string
          effective_to?: string | null
          id?: string
          locality: string
          multiplier?: number
          org_id: string
          payer_id: string
          plan_type: string
          rates?: NonNullable<Json>
          source: string
          terms?: NonNullable<Json>
          version: number
        }
        Update: {
          active?: boolean
          basis?: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          locality?: string
          multiplier?: number
          org_id?: string
          payer_id?: string
          plan_type?: string
          rates?: NonNullable<Json>
          source?: string
          terms?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "payer_contracts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payer_contracts_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      payers: {
        Row: {
          confirmed: boolean | null
          financial_class: string | null
          id: string
          name: string
          org_id: string
          payer_id_edi: string | null
          payer_type: string | null
          standard_confirmed: boolean
          standard_name: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed?: boolean | null
          financial_class?: string | null
          id?: string
          name: string
          org_id: string
          payer_id_edi?: string | null
          payer_type?: string | null
          standard_confirmed?: boolean
          standard_name?: string | null
        }
        Update: {
          confirmed?: boolean | null
          financial_class?: string | null
          id?: string
          name?: string
          org_id?: string
          payer_id_edi?: string | null
          payer_type?: string | null
          standard_confirmed?: boolean
          standard_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_features: {
        Row: {
          feature_key: string
          in_complete: boolean
          in_essentials: boolean
          label: string
          path_regex: string | null
        }
        ComputedFields: never
        Insert: {
          feature_key: string
          in_complete?: boolean
          in_essentials?: boolean
          label: string
          path_regex?: string | null
        }
        Update: {
          feature_key?: string
          in_complete?: boolean
          in_essentials?: boolean
          label?: string
          path_regex?: string | null
        }
        Relationships: []
      }
      plan_settings: {
        Row: {
          limits: NonNullable<Json>
          plan: string
          price_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          limits?: NonNullable<Json>
          plan: string
          price_label?: string
          updated_at?: string
        }
        Update: {
          limits?: NonNullable<Json>
          plan?: string
          price_label?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          certified_rcm_specialist: boolean
          cpc_certified_coder: boolean
          created_at: string | null
          deactivated_at: string | null
          full_name: string | null
          id: string
          org_id: string
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          certified_rcm_specialist?: boolean
          cpc_certified_coder?: boolean
          created_at?: string | null
          deactivated_at?: string | null
          full_name?: string | null
          id: string
          org_id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          certified_rcm_specialist?: boolean
          cpc_certified_coder?: boolean
          created_at?: string | null
          deactivated_at?: string | null
          full_name?: string | null
          id?: string
          org_id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      prompt_regressions: {
        Row: {
          created_at: string
          em_correct: number
          em_total: number
          failed_cases: number
          fixture_hash: string
          id: string
          procedure_correct: number
          procedure_total: number
          prompt_fingerprint: string
          prompt_version_id: string
          scorer_version: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          em_correct: number
          em_total: number
          failed_cases?: number
          fixture_hash: string
          id?: string
          procedure_correct: number
          procedure_total: number
          prompt_fingerprint: string
          prompt_version_id: string
          scorer_version?: string
          status: string
        }
        Update: {
          created_at?: string
          em_correct?: number
          em_total?: number
          failed_cases?: number
          fixture_hash?: string
          id?: string
          procedure_correct?: number
          procedure_total?: number
          prompt_fingerprint?: string
          prompt_version_id?: string
          scorer_version?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "prompt_regressions_prompt_version_id_fkey"
            columns: ["prompt_version_id"]
            isOneToOne: false
            referencedRelation: "prompt_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      prompt_versions: {
        Row: {
          body: string
          created_at: string | null
          created_by: string | null
          id: string
          is_active: boolean | null
          model: string
          task: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          model: string
          task: string
          version: number
        }
        Update: {
          body?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          model?: string
          task?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "prompt_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_locations: {
        Row: {
          location_id: string
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          location_id: string
          provider_id: string
        }
        Update: {
          location_id?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_locations_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_scores: {
        Row: {
          accuracy_pct: number | null
          band: string | null
          encounters_reviewed: number | null
          lines_reviewed: number | null
          org_id: string
          overcode_pct: number | null
          overcode_risk_usd: number | null
          overcode_sample_usd: number | null
          provider_id: string
          run_id: string
          undercode_pct: number | null
          undercode_sample_usd: number | null
          undercode_usd: number | null
        }
        ComputedFields: never
        Insert: {
          accuracy_pct?: number | null
          band?: string | null
          encounters_reviewed?: number | null
          lines_reviewed?: number | null
          org_id: string
          overcode_pct?: number | null
          overcode_risk_usd?: number | null
          overcode_sample_usd?: number | null
          provider_id: string
          run_id: string
          undercode_pct?: number | null
          undercode_sample_usd?: number | null
          undercode_usd?: number | null
        }
        Update: {
          accuracy_pct?: number | null
          band?: string | null
          encounters_reviewed?: number | null
          lines_reviewed?: number | null
          org_id?: string
          overcode_pct?: number | null
          overcode_risk_usd?: number | null
          overcode_sample_usd?: number | null
          provider_id?: string
          run_id?: string
          undercode_pct?: number | null
          undercode_sample_usd?: number | null
          undercode_usd?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "provider_scores_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_scores_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_scores_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      providers: {
        Row: {
          active: boolean | null
          credential: string | null
          full_name: string
          id: string
          is_billing: boolean
          npi: string | null
          org_id: string
          reviewed_at: string | null
          source: string
          specialty: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          credential?: string | null
          full_name: string
          id?: string
          is_billing?: boolean
          npi?: string | null
          org_id: string
          reviewed_at?: string | null
          source?: string
          specialty?: string | null
        }
        Update: {
          active?: boolean | null
          credential?: string | null
          full_name?: string
          id?: string
          is_billing?: boolean
          npi?: string | null
          org_id?: string
          reviewed_at?: string | null
          source?: string
          specialty?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "providers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_review_sessions: {
        Row: {
          active_seconds: number
          coder_id: string
          completed_at: string | null
          encounter_id: string
          id: string
          last_seen_at: string
          org_id: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          active_seconds?: number
          coder_id: string
          completed_at?: string | null
          encounter_id: string
          id?: string
          last_seen_at?: string
          org_id: string
          started_at?: string
        }
        Update: {
          active_seconds?: number
          coder_id?: string
          completed_at?: string | null
          encounter_id?: string
          id?: string
          last_seen_at?: string
          org_id?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qa_review_sessions_encounter_id_fkey"
            columns: ["encounter_id"]
            isOneToOne: false
            referencedRelation: "sample_encounters"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_reviews: {
        Row: {
          ai_review_id: string | null
          coder_id: string
          decided_at: string | null
          decision: string
          edited_values: Json | null
          finding_id: string | null
          finding_type: string | null
          id: string
          is_second_review: boolean | null
          org_id: string
          prompt_version_id: string | null
          reason: string | null
          rejection_category: string | null
        }
        ComputedFields: never
        Insert: {
          ai_review_id?: string | null
          coder_id: string
          decided_at?: string | null
          decision: string
          edited_values?: Json | null
          finding_id?: string | null
          finding_type?: string | null
          id?: string
          is_second_review?: boolean | null
          org_id: string
          prompt_version_id?: string | null
          reason?: string | null
          rejection_category?: string | null
        }
        Update: {
          ai_review_id?: string | null
          coder_id?: string
          decided_at?: string | null
          decision?: string
          edited_values?: Json | null
          finding_id?: string | null
          finding_type?: string | null
          id?: string
          is_second_review?: boolean | null
          org_id?: string
          prompt_version_id?: string | null
          reason?: string | null
          rejection_category?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qa_reviews_ai_review_id_fkey"
            columns: ["ai_review_id"]
            isOneToOne: false
            referencedRelation: "ai_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_reviews_coder_id_fkey"
            columns: ["coder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_reviews_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_reviews_prompt_version_id_fkey"
            columns: ["prompt_version_id"]
            isOneToOne: false
            referencedRelation: "prompt_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      questionnaire_questions: {
        Row: {
          exclusive_values: string[]
          feeds: string | null
          id: string
          multi_select: boolean
          options: NonNullable<Json>
          position: number
          question: string
        }
        ComputedFields: never
        Insert: {
          exclusive_values?: string[]
          feeds?: string | null
          id: string
          multi_select?: boolean
          options: NonNullable<Json>
          position: number
          question: string
        }
        Update: {
          exclusive_values?: string[]
          feeds?: string | null
          id?: string
          multi_select?: boolean
          options?: NonNullable<Json>
          position?: number
          question?: string
        }
        Relationships: []
      }
      questionnaire_responses: {
        Row: {
          answers: NonNullable<Json>
          org_id: string
          submitted_at: string | null
          submitted_by: string | null
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          org_id: string
          submitted_at?: string | null
          submitted_by?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          org_id?: string
          submitted_at?: string | null
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questionnaire_responses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questionnaire_responses_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_events: {
        Row: {
          amount: number | null
          changed_at: string
          changed_by: string | null
          from_status: string | null
          id: number
          ledger_id: string
          org_id: string
          source: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: number
          ledger_id: string
          org_id: string
          source: string
          to_status: string
        }
        Update: {
          amount?: number | null
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: number
          ledger_id?: string
          org_id?: string
          source?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_events_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: false
            referencedRelation: "recovery_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_ledger: {
        Row: {
          appeal_id: string | null
          baseline_check_date: string | null
          baseline_paid: number
          category: string
          claim_line_id: string | null
          created_at: string
          engine: string
          evidence: Json | null
          finding_id: string | null
          id: string
          identified_amount: number
          identified_at: string
          kind: string
          notes: string | null
          org_id: string
          owner: string | null
          recovered_amount: number | null
          recovered_at: string | null
          run_id: string | null
          skip_reason: string | null
          source_key: string
          status: string
          target_amount: number | null
          title: string
          updated_at: string
          recovery_assert_can_work: undefined | null
        }
        ComputedFields: "recovery_assert_can_work"
        Insert: {
          appeal_id?: string | null
          baseline_check_date?: string | null
          baseline_paid?: number
          category: string
          claim_line_id?: string | null
          created_at?: string
          engine: string
          evidence?: Json | null
          finding_id?: string | null
          id?: string
          identified_amount: number
          identified_at?: string
          kind?: string
          notes?: string | null
          org_id: string
          owner?: string | null
          recovered_amount?: number | null
          recovered_at?: string | null
          run_id?: string | null
          skip_reason?: string | null
          source_key: string
          status?: string
          target_amount?: number | null
          title: string
          updated_at?: string
        }
        Update: {
          appeal_id?: string | null
          baseline_check_date?: string | null
          baseline_paid?: number
          category?: string
          claim_line_id?: string | null
          created_at?: string
          engine?: string
          evidence?: Json | null
          finding_id?: string | null
          id?: string
          identified_amount?: number
          identified_at?: string
          kind?: string
          notes?: string | null
          org_id?: string
          owner?: string | null
          recovered_amount?: number | null
          recovered_at?: string | null
          run_id?: string | null
          skip_reason?: string | null
          source_key?: string
          status?: string
          target_amount?: number | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_ledger_appeal_id_fkey"
            columns: ["appeal_id"]
            isOneToOne: false
            referencedRelation: "appeals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_ledger_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "claim_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_ledger_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["line_id"]
          },
          {
            foreignKeyName: "recovery_ledger_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_ledger_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_ledger_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_limits: {
        Row: {
          fee_pct: number | null
          max_lines_month: number | null
          min_line_usd: number | null
          org_id: string
          reason: string
          set_at: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          fee_pct?: number | null
          max_lines_month?: number | null
          min_line_usd?: number | null
          org_id: string
          reason: string
          set_at?: string
          set_by?: string | null
        }
        Update: {
          fee_pct?: number | null
          max_lines_month?: number | null
          min_line_usd?: number | null
          org_id?: string
          reason?: string
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recovery_limits_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ref_carc_rarc: {
        Row: {
          category: string | null
          code: string | null
          code_type: string | null
          description: string | null
          preventable: boolean | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          code?: string | null
          code_type?: string | null
          description?: string | null
          preventable?: boolean | null
          version?: string | null
        }
        Update: {
          category?: string | null
          code?: string | null
          code_type?: string | null
          description?: string | null
          preventable?: boolean | null
          version?: string | null
        }
        Relationships: []
      }
      ref_clfs: {
        Row: {
          code: string
          effective: string | null
          indicator: string | null
          modifier: string
          rate: number | null
          short_desc: string | null
          version: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          code: string
          effective?: string | null
          indicator?: string | null
          modifier?: string
          rate?: number | null
          short_desc?: string | null
          version?: string | null
          year?: number
        }
        Update: {
          code?: string
          effective?: string | null
          indicator?: string | null
          modifier?: string
          rate?: number | null
          short_desc?: string | null
          version?: string | null
          year?: number
        }
        Relationships: []
      }
      ref_datasets: {
        Row: {
          dataset: string
          error: string | null
          loaded_at: string | null
          pending_offset: number | null
          pending_total: number | null
          pending_version: string | null
          row_count: number | null
          source: string | null
          started_at: string | null
          status: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          dataset: string
          error?: string | null
          loaded_at?: string | null
          pending_offset?: number | null
          pending_total?: number | null
          pending_version?: string | null
          row_count?: number | null
          source?: string | null
          started_at?: string | null
          status?: string | null
          version?: string | null
        }
        Update: {
          dataset?: string
          error?: string | null
          loaded_at?: string | null
          pending_offset?: number | null
          pending_total?: number | null
          pending_version?: string | null
          row_count?: number | null
          source?: string | null
          started_at?: string | null
          status?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_em_benchmarks: {
        Row: {
          cpt: string | null
          share_pct: number | null
          specialty: string | null
          version: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          cpt?: string | null
          share_pct?: number | null
          specialty?: string | null
          version?: string | null
          year?: number | null
        }
        Update: {
          cpt?: string | null
          share_pct?: number | null
          specialty?: string | null
          version?: string | null
          year?: number | null
        }
        Relationships: []
      }
      ref_hcpcs: {
        Row: {
          code: string
          deletion: string | null
          effective: string | null
          status: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          deletion?: string | null
          effective?: string | null
          status?: string | null
          version?: string | null
        }
        Update: {
          code?: string
          deletion?: string | null
          effective?: string | null
          status?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_icd10: {
        Row: {
          billable: boolean | null
          code: string
          deletion: string | null
          description: string | null
          effective: string | null
          is_unspecified: boolean | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          billable?: boolean | null
          code: string
          deletion?: string | null
          description?: string | null
          effective?: string | null
          is_unspecified?: boolean | null
          version?: string | null
        }
        Update: {
          billable?: boolean | null
          code?: string
          deletion?: string | null
          description?: string | null
          effective?: string | null
          is_unspecified?: boolean | null
          version?: string | null
        }
        Relationships: []
      }
      ref_icd10_release_codes: {
        Row: {
          billable: boolean | null
          code: string
          description: string | null
          is_unspecified: boolean | null
          release_id: string
        }
        ComputedFields: never
        Insert: {
          billable?: boolean | null
          code: string
          description?: string | null
          is_unspecified?: boolean | null
          release_id: string
        }
        Update: {
          billable?: boolean | null
          code?: string
          description?: string | null
          is_unspecified?: boolean | null
          release_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ref_icd10_release_codes_release_id_fkey"
            columns: ["release_id"]
            isOneToOne: false
            referencedRelation: "ref_icd10_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      ref_icd10_releases: {
        Row: {
          activated_at: string | null
          checksum_kind: string
          checksum_sha256: string | null
          effective_from: string
          effective_until: string | null
          error_code: string | null
          expected_billable: number
          expected_rows: number
          id: string
          lease_until: string | null
          processed_rows: number
          replaces: string | null
          row_count: number
          source_url: string
          staged_path: string | null
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          checksum_kind?: string
          checksum_sha256?: string | null
          effective_from: string
          effective_until?: string | null
          error_code?: string | null
          expected_billable: number
          expected_rows: number
          id: string
          lease_until?: string | null
          processed_rows?: number
          replaces?: string | null
          row_count?: number
          source_url: string
          staged_path?: string | null
          started_at?: string | null
          status?: string
        }
        Update: {
          activated_at?: string | null
          checksum_kind?: string
          checksum_sha256?: string | null
          effective_from?: string
          effective_until?: string | null
          error_code?: string | null
          expected_billable?: number
          expected_rows?: number
          id?: string
          lease_until?: string | null
          processed_rows?: number
          replaces?: string | null
          row_count?: number
          source_url?: string
          staged_path?: string | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ref_icd10_releases_replaces_fkey"
            columns: ["replaces"]
            isOneToOne: false
            referencedRelation: "ref_icd10_releases"
            referencedColumns: ["id"]
          },
        ]
      }
      ref_lcd_codes: {
        Row: {
          covered: boolean | null
          cpt: string | null
          effective: string | null
          icd10: string | null
          lcd_id: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          covered?: boolean | null
          cpt?: string | null
          effective?: string | null
          icd10?: string | null
          lcd_id?: string | null
          version?: string | null
        }
        Update: {
          covered?: boolean | null
          cpt?: string | null
          effective?: string | null
          icd10?: string | null
          lcd_id?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_leie: {
        Row: {
          dob: string | null
          excl_date: string | null
          excl_type: string | null
          first_name: string | null
          last_name: string | null
          mid_name: string | null
          npi: string | null
          reinstate_date: string | null
          state: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          dob?: string | null
          excl_date?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          reinstate_date?: string | null
          state?: string | null
          version?: string | null
        }
        Update: {
          dob?: string | null
          excl_date?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          reinstate_date?: string | null
          state?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_leie_staging: {
        Row: {
          dob: string | null
          excl_date: string | null
          excl_type: string | null
          first_name: string | null
          last_name: string | null
          mid_name: string | null
          npi: string | null
          reinstate_date: string | null
          state: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          dob?: string | null
          excl_date?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          reinstate_date?: string | null
          state?: string | null
          version?: string | null
        }
        Update: {
          dob?: string | null
          excl_date?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          reinstate_date?: string | null
          state?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_mpfs: {
        Row: {
          cpt: string | null
          facility_rate: number | null
          global_days: string | null
          locality: string | null
          modifier: string | null
          mult_proc_indicator: string | null
          nonfacility_rate: number | null
          version: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          cpt?: string | null
          facility_rate?: number | null
          global_days?: string | null
          locality?: string | null
          modifier?: string | null
          mult_proc_indicator?: string | null
          nonfacility_rate?: number | null
          version?: string | null
          year?: number | null
        }
        Update: {
          cpt?: string | null
          facility_rate?: number | null
          global_days?: string | null
          locality?: string | null
          modifier?: string | null
          mult_proc_indicator?: string | null
          nonfacility_rate?: number | null
          version?: string | null
          year?: number | null
        }
        Relationships: []
      }
      ref_ncci_mue: {
        Row: {
          cpt: string | null
          mai: number | null
          mue_value: number | null
          rationale: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          cpt?: string | null
          mai?: number | null
          mue_value?: number | null
          rationale?: string | null
          version?: string | null
        }
        Update: {
          cpt?: string | null
          mai?: number | null
          mue_value?: number | null
          rationale?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_ncci_ptp: {
        Row: {
          col1: string | null
          col2: string | null
          deletion: string | null
          effective: string | null
          modifier_indicator: number | null
          rationale: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          col1?: string | null
          col2?: string | null
          deletion?: string | null
          effective?: string | null
          modifier_indicator?: number | null
          rationale?: string | null
          version?: string | null
        }
        Update: {
          col1?: string | null
          col2?: string | null
          deletion?: string | null
          effective?: string | null
          modifier_indicator?: number | null
          rationale?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_reload_runs: {
        Row: {
          dataset: string
          error_code: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          processed_rows: number
          row_count: number | null
          source_total: number | null
          started_at: string
          status: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          dataset: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          processed_rows?: number
          row_count?: number | null
          source_total?: number | null
          started_at?: string
          status?: string
          version?: string | null
        }
        Update: {
          dataset?: string
          error_code?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          processed_rows?: number
          row_count?: number | null
          source_total?: number | null
          started_at?: string
          status?: string
          version?: string | null
        }
        Relationships: []
      }
      ref_sam: {
        Row: {
          active_date: string | null
          agency: string | null
          excl_program: string | null
          excl_type: string | null
          first_name: string | null
          last_name: string | null
          mid_name: string | null
          npi: string | null
          sam_number: string | null
          state: string | null
          termination_date: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          active_date?: string | null
          agency?: string | null
          excl_program?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          sam_number?: string | null
          state?: string | null
          termination_date?: string | null
          version?: string | null
        }
        Update: {
          active_date?: string | null
          agency?: string | null
          excl_program?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          sam_number?: string | null
          state?: string | null
          termination_date?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_sam_staging: {
        Row: {
          active_date: string | null
          agency: string | null
          excl_program: string | null
          excl_type: string | null
          first_name: string | null
          last_name: string | null
          mid_name: string | null
          npi: string | null
          part_offset: number
          sam_number: string | null
          state: string | null
          termination_date: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          active_date?: string | null
          agency?: string | null
          excl_program?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          part_offset?: number
          sam_number?: string | null
          state?: string | null
          termination_date?: string | null
          version?: string | null
        }
        Update: {
          active_date?: string | null
          agency?: string | null
          excl_program?: string | null
          excl_type?: string | null
          first_name?: string | null
          last_name?: string | null
          mid_name?: string | null
          npi?: string | null
          part_offset?: number
          sam_number?: string | null
          state?: string | null
          termination_date?: string | null
          version?: string | null
        }
        Relationships: []
      }
      ref_vaccines: {
        Row: {
          code: string
          cvx_code: string | null
          effective: string | null
          short_desc: string | null
          source: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          cvx_code?: string | null
          effective?: string | null
          short_desc?: string | null
          source?: string | null
          version?: string | null
        }
        Update: {
          code?: string
          cvx_code?: string | null
          effective?: string | null
          short_desc?: string | null
          source?: string | null
          version?: string | null
        }
        Relationships: []
      }
      rejection_events: {
        Row: {
          accepted_at: string | null
          claim_id: string | null
          claim_key_hash: string
          id: string
          org_id: string
          reason_category: string
          rejected_at: string | null
          rejection_code: string
          reported_days: number | null
          resubmitted_at: string | null
          scope: string
          source_file_id: string
          source_row: number
          status: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          claim_id?: string | null
          claim_key_hash: string
          id?: string
          org_id: string
          reason_category: string
          rejected_at?: string | null
          rejection_code: string
          reported_days?: number | null
          resubmitted_at?: string | null
          scope: string
          source_file_id: string
          source_row: number
          status: string
          submitted_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          claim_id?: string | null
          claim_key_hash?: string
          id?: string
          org_id?: string
          reason_category?: string
          rejected_at?: string | null
          rejection_code?: string
          reported_days?: number | null
          resubmitted_at?: string | null
          scope?: string
          source_file_id?: string
          source_row?: number
          status?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rejection_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rejection_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["claim_id"]
          },
          {
            foreignKeyName: "rejection_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rejection_events_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      release_notes: {
        Row: {
          body: string
          id: string
          published_at: string
          title: string
          version: string
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          published_at?: string
          title: string
          version: string
        }
        Update: {
          body?: string
          id?: string
          published_at?: string
          title?: string
          version?: string
        }
        Relationships: []
      }
      remits: {
        Row: {
          adjustment_amount: number | null
          adjustments: Json | null
          allowed: number | null
          billed: number | null
          check_date: string | null
          check_number: string | null
          claim_line_id: string | null
          claim_status_code: string | null
          id: string
          org_id: string
          paid: number | null
          patient_resp: number | null
          payer_id: string | null
          posted_by_name: string | null
          posting_date: string | null
          posting_reason: string | null
          rarc: string[] | null
          remitted_modifiers: string[] | null
          source_file_id: string | null
        }
        ComputedFields: never
        Insert: {
          adjustment_amount?: number | null
          adjustments?: Json | null
          allowed?: number | null
          billed?: number | null
          check_date?: string | null
          check_number?: string | null
          claim_line_id?: string | null
          claim_status_code?: string | null
          id?: string
          org_id: string
          paid?: number | null
          patient_resp?: number | null
          payer_id?: string | null
          posted_by_name?: string | null
          posting_date?: string | null
          posting_reason?: string | null
          rarc?: string[] | null
          remitted_modifiers?: string[] | null
          source_file_id?: string | null
        }
        Update: {
          adjustment_amount?: number | null
          adjustments?: Json | null
          allowed?: number | null
          billed?: number | null
          check_date?: string | null
          check_number?: string | null
          claim_line_id?: string | null
          claim_status_code?: string | null
          id?: string
          org_id?: string
          paid?: number | null
          patient_resp?: number | null
          payer_id?: string | null
          posted_by_name?: string | null
          posting_date?: string | null
          posting_reason?: string | null
          rarc?: string[] | null
          remitted_modifiers?: string[] | null
          source_file_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "remits_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "claim_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remits_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["line_id"]
          },
          {
            foreignKeyName: "remits_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remits_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remits_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      report_metric_claims: {
        Row: {
          amount: number
          claim_id: string
          claim_line_id: string | null
          id: number
          metric_key: string
          org_id: string
          report_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          claim_id: string
          claim_line_id?: string | null
          id?: number
          metric_key: string
          org_id: string
          report_id: string
        }
        Update: {
          amount?: number
          claim_id?: string
          claim_line_id?: string | null
          id?: number
          metric_key?: string
          org_id?: string
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_metric_claims_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_metric_claims_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["claim_id"]
          },
          {
            foreignKeyName: "report_metric_claims_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "claim_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_metric_claims_claim_line_id_fkey"
            columns: ["claim_line_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["line_id"]
          },
          {
            foreignKeyName: "report_metric_claims_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_metric_claims_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      report_publish_locks: {
        Row: {
          claimed_at: string
          claimed_by: string | null
          run_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          claimed_by?: string | null
          run_id: string
        }
        Update: {
          claimed_at?: string
          claimed_by?: string | null
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_publish_locks_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      report_view_receipts: {
        Row: {
          actor_id: string
          created_at: string
          org_id: string
          report_id: string
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          org_id: string
          report_id: string
          visit_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          org_id?: string
          report_id?: string
          visit_id?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          change_note: string | null
          findings_updated: number | null
          hold_reason: string | null
          id: string
          org_id: string
          payload: NonNullable<Json>
          pdf_path: string | null
          published_at: string | null
          published_by: string | null
          quick_wins: NonNullable<Json>
          run_id: string | null
          superseded_at: string | null
          unpublished_at: string | null
          version: number
          withdrawn_at: string | null
          withdrawn_reason: string | null
        }
        ComputedFields: never
        Insert: {
          change_note?: string | null
          findings_updated?: number | null
          hold_reason?: string | null
          id?: string
          org_id: string
          payload: NonNullable<Json>
          pdf_path?: string | null
          published_at?: string | null
          published_by?: string | null
          quick_wins?: NonNullable<Json>
          run_id?: string | null
          superseded_at?: string | null
          unpublished_at?: string | null
          version?: number
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
        }
        Update: {
          change_note?: string | null
          findings_updated?: number | null
          hold_reason?: string | null
          id?: string
          org_id?: string
          payload?: NonNullable<Json>
          pdf_path?: string | null
          published_at?: string | null
          published_by?: string | null
          quick_wins?: NonNullable<Json>
          run_id?: string | null
          superseded_at?: string | null
          unpublished_at?: string | null
          version?: number
          withdrawn_at?: string | null
          withdrawn_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      retention_purges: {
        Row: {
          completed_at: string | null
          created_at: string
          file_count: number
          id: string
          org_id: string
          pending_paths: string[]
          reason: string
          request_id: string | null
          row_counts: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          file_count?: number
          id?: string
          org_id: string
          pending_paths?: string[]
          reason: string
          request_id?: string | null
          row_counts?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          file_count?: number
          id?: string
          org_id?: string
          pending_paths?: string[]
          reason?: string
          request_id?: string | null
          row_counts?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "retention_purges_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retention_purges_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "deletion_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      sample_encounters: {
        Row: {
          ai_claimed_at: string | null
          alert_pending_entered_at: string | null
          alert_qa_entered_at: string | null
          alert_worker_activity_at: string | null
          claim_id: string | null
          created_at: string | null
          id: string
          note_status: string | null
          org_id: string
          pick_rank: number | null
          provider_id: string | null
          qa_coder_id: string | null
          qa_completed_at: string | null
          qa_started_at: string | null
          review_status: string | null
          run_id: string | null
          service_type: string | null
          stratum: string | null
        }
        ComputedFields: never
        Insert: {
          ai_claimed_at?: string | null
          alert_pending_entered_at?: string | null
          alert_qa_entered_at?: string | null
          alert_worker_activity_at?: string | null
          claim_id?: string | null
          created_at?: string | null
          id?: string
          note_status?: string | null
          org_id: string
          pick_rank?: number | null
          provider_id?: string | null
          qa_coder_id?: string | null
          qa_completed_at?: string | null
          qa_started_at?: string | null
          review_status?: string | null
          run_id?: string | null
          service_type?: string | null
          stratum?: string | null
        }
        Update: {
          ai_claimed_at?: string | null
          alert_pending_entered_at?: string | null
          alert_qa_entered_at?: string | null
          alert_worker_activity_at?: string | null
          claim_id?: string | null
          created_at?: string | null
          id?: string
          note_status?: string | null
          org_id?: string
          pick_rank?: number | null
          provider_id?: string | null
          qa_coder_id?: string | null
          qa_completed_at?: string | null
          qa_started_at?: string | null
          review_status?: string | null
          run_id?: string | null
          service_type?: string | null
          stratum?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sample_encounters_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sample_encounters_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "v_audit_lines"
            referencedColumns: ["claim_id"]
          },
          {
            foreignKeyName: "sample_encounters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sample_encounters_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sample_encounters_qa_coder_id_fkey"
            columns: ["qa_coder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sample_encounters_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      scrub_batches: {
        Row: {
          created_at: string
          file_id: string | null
          id: string
          org_id: string
          payload_hash: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_id?: string | null
          id?: string
          org_id: string
          payload_hash?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          file_id?: string | null
          id?: string
          org_id?: string
          payload_hash?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "scrub_batches_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: true
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scrub_claims: {
        Row: {
          baseline_n: number
          baseline_rate: number | null
          batch_id: string
          checked_at: string | null
          claim_key: string
          claim_ref: string
          coverage: NonNullable<Json>
          dos: string
          factors: NonNullable<Json>
          fixed: boolean
          history_n: number
          history_rate: number | null
          id: string
          org_id: string
          patient_hash: string
          payer_id: string | null
          payer_label: string
          pos: string
          provider_id: string | null
          rendering_npi: string
          revision: number
          score: number
          status: string
          submitted_at: string | null
          top_reasons: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          baseline_n?: number
          baseline_rate?: number | null
          batch_id: string
          checked_at?: string | null
          claim_key: string
          claim_ref: string
          coverage?: NonNullable<Json>
          dos: string
          factors?: NonNullable<Json>
          fixed?: boolean
          history_n?: number
          history_rate?: number | null
          id?: string
          org_id: string
          patient_hash: string
          payer_id?: string | null
          payer_label: string
          pos?: string
          provider_id?: string | null
          rendering_npi?: string
          revision?: number
          score?: number
          status?: string
          submitted_at?: string | null
          top_reasons?: NonNullable<Json>
        }
        Update: {
          baseline_n?: number
          baseline_rate?: number | null
          batch_id?: string
          checked_at?: string | null
          claim_key?: string
          claim_ref?: string
          coverage?: NonNullable<Json>
          dos?: string
          factors?: NonNullable<Json>
          fixed?: boolean
          history_n?: number
          history_rate?: number | null
          id?: string
          org_id?: string
          patient_hash?: string
          payer_id?: string | null
          payer_label?: string
          pos?: string
          provider_id?: string | null
          rendering_npi?: string
          revision?: number
          score?: number
          status?: string
          submitted_at?: string | null
          top_reasons?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "scrub_claims_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "scrub_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_claims_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_claims_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_claims_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      scrub_evaluations: {
        Row: {
          claim_id: string
          coverage: NonNullable<Json>
          created_at: string
          evaluated_on: string
          factors: NonNullable<Json>
          id: string
          line_snapshot: NonNullable<Json>
          org_id: string
          policy_version: string
          revision: number
          score: number
        }
        ComputedFields: never
        Insert: {
          claim_id: string
          coverage: NonNullable<Json>
          created_at?: string
          evaluated_on: string
          factors: NonNullable<Json>
          id?: string
          line_snapshot: NonNullable<Json>
          org_id: string
          policy_version?: string
          revision: number
          score: number
        }
        Update: {
          claim_id?: string
          coverage?: NonNullable<Json>
          created_at?: string
          evaluated_on?: string
          factors?: NonNullable<Json>
          id?: string
          line_snapshot?: NonNullable<Json>
          org_id?: string
          policy_version?: string
          revision?: number
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "scrub_evaluations_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "scrub_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_evaluations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scrub_events: {
        Row: {
          action: string
          actor_id: string | null
          claim_id: string | null
          created_at: string
          id: string
          org_id: string
          revision: number | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          claim_id?: string | null
          created_at?: string
          id?: string
          org_id: string
          revision?: number | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          claim_id?: string | null
          created_at?: string
          id?: string
          org_id?: string
          revision?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "scrub_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "scrub_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scrub_lines: {
        Row: {
          auth_number_enc: string | null
          claim_id: string
          cpt: string
          dos: string
          icd10: string[]
          id: string
          line_no: number
          modifiers: string[]
          org_id: string
          phi_key_id: string | null
          units: number
        }
        ComputedFields: never
        Insert: {
          auth_number_enc?: string | null
          claim_id: string
          cpt: string
          dos: string
          icd10?: string[]
          id?: string
          line_no: number
          modifiers?: string[]
          org_id: string
          phi_key_id?: string | null
          units: number
        }
        Update: {
          auth_number_enc?: string | null
          claim_id?: string
          cpt?: string
          dos?: string
          icd10?: string[]
          id?: string
          line_no?: number
          modifiers?: string[]
          org_id?: string
          phi_key_id?: string | null
          units?: number
        }
        Relationships: [
          {
            foreignKeyName: "scrub_lines_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "scrub_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scrub_payer_policies: {
        Row: {
          auth_required: boolean
          cpt: string
          created_at: string
          created_by: string | null
          effective: string
          expires: string | null
          filing_days: number
          id: string
          org_id: string
          payer_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          auth_required: boolean
          cpt: string
          created_at?: string
          created_by?: string | null
          effective: string
          expires?: string | null
          filing_days: number
          id?: string
          org_id: string
          payer_id: string
          source: string
        }
        Update: {
          auth_required?: boolean
          cpt?: string
          created_at?: string
          created_by?: string | null
          effective?: string
          expires?: string | null
          filing_days?: number
          id?: string
          org_id?: string
          payer_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "scrub_payer_policies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrub_payer_policies_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      security_events: {
        Row: {
          created_at: string
          email_hash: string | null
          id: number
          ip_hash: string | null
          kind: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_hash?: string | null
          id?: never
          ip_hash?: string | null
          kind: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email_hash?: string | null
          id?: never
          ip_hash?: string | null
          kind?: string
          user_id?: string | null
        }
        Relationships: []
      }
      security_login_state: {
        Row: {
          email_hash: string
          failures: number
          locked_until: string | null
          next_allowed: string | null
          pending_until: string | null
          window_start: string
        }
        ComputedFields: never
        Insert: {
          email_hash: string
          failures?: number
          locked_until?: string | null
          next_allowed?: string | null
          pending_until?: string | null
          window_start?: string
        }
        Update: {
          email_hash?: string
          failures?: number
          locked_until?: string | null
          next_allowed?: string | null
          pending_until?: string | null
          window_start?: string
        }
        Relationships: []
      }
      security_rate_buckets: {
        Row: {
          bucket: string
          hits: number
          reset_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          reset_at: string
        }
        Update: {
          bucket?: string
          hits?: number
          reset_at?: string
        }
        Relationships: []
      }
      security_revoked_sessions: {
        Row: {
          revoked_at: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          revoked_at?: string
          session_id: string
          user_id: string
        }
        Update: {
          revoked_at?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      security_session_activity: {
        Row: {
          last_active_at: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_active_at: string
          session_id: string
          user_id: string
        }
        Update: {
          last_active_at?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      security_session_proofs: {
        Row: {
          session_id: string
          user_id: string
          verification_method: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          session_id: string
          user_id: string
          verification_method?: string
          verified_at?: string
        }
        Update: {
          session_id?: string
          user_id?: string
          verification_method?: string
          verified_at?: string
        }
        Relationships: []
      }
      server_errors: {
        Row: {
          at: string
          code: string
          fn: string
          id: number
          org_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          code: string
          fn: string
          id?: number
          org_id?: string | null
          source: string
        }
        Update: {
          at?: string
          code?: string
          fn?: string
          id?: number
          org_id?: string | null
          source?: string
        }
        Relationships: []
      }
      signup_attempts: {
        Row: {
          created_at: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          ip_hash: string
        }
        Update: {
          created_at?: string
          id?: number
          ip_hash?: string
        }
        Relationships: []
      }
      specialty_rules: {
        Row: {
          active: boolean | null
          definition: NonNullable<Json>
          id: string
          rule_key: string
          severity: Database["public"]["Enums"]["severity"]
          specialty: string
          version: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          definition: NonNullable<Json>
          id?: string
          rule_key: string
          severity: Database["public"]["Enums"]["severity"]
          specialty: string
          version?: string
        }
        Update: {
          active?: boolean | null
          definition?: NonNullable<Json>
          id?: string
          rule_key?: string
          severity?: Database["public"]["Enums"]["severity"]
          specialty?: string
          version?: string
        }
        Relationships: []
      }
      staff_mfa_state: {
        Row: {
          had_verified: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          had_verified?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          had_verified?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_roster: {
        Row: {
          dob_enc: string | null
          first_name: string
          id: string
          last_name: string
          npi: string | null
          org_id: string
          phi_key_id: string
          role: string | null
          source_file_id: string | null
        }
        ComputedFields: never
        Insert: {
          dob_enc?: string | null
          first_name: string
          id?: string
          last_name: string
          npi?: string | null
          org_id: string
          phi_key_id?: string
          role?: string | null
          source_file_id?: string | null
        }
        Update: {
          dob_enc?: string | null
          first_name?: string
          id?: string
          last_name?: string
          npi?: string | null
          org_id?: string
          phi_key_id?: string
          role?: string | null
          source_file_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_roster_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_roster_source_file_id_fkey"
            columns: ["source_file_id"]
            isOneToOne: false
            referencedRelation: "files"
            referencedColumns: ["id"]
          },
        ]
      }
      status_incidents: {
        Row: {
          component: string
          created_at: string
          id: string
          note: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          component: string
          created_at?: string
          id?: string
          note: string
          status: string
          updated_at?: string
        }
        Update: {
          component?: string
          created_at?: string
          id?: string
          note?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      summit_demo_batches: {
        Row: {
          claim_ids: string[]
          created_at: string
          event_floor: number
          file_ids: string[]
          id: string
          ledger_backup: NonNullable<Json>
          line_backup: NonNullable<Json>
          org_id: string
          payment_line_ids: string[]
          previous_plan: string
          remit_backup: NonNullable<Json>
          removed_at: string | null
          run_ids: string[]
          setup_finished_at: string | null
          snapshot_ids: string[]
        }
        ComputedFields: never
        Insert: {
          claim_ids?: string[]
          created_at?: string
          event_floor?: number
          file_ids?: string[]
          id?: string
          ledger_backup?: NonNullable<Json>
          line_backup?: NonNullable<Json>
          org_id: string
          payment_line_ids?: string[]
          previous_plan: string
          remit_backup?: NonNullable<Json>
          removed_at?: string | null
          run_ids?: string[]
          setup_finished_at?: string | null
          snapshot_ids?: string[]
        }
        Update: {
          claim_ids?: string[]
          created_at?: string
          event_floor?: number
          file_ids?: string[]
          id?: string
          ledger_backup?: NonNullable<Json>
          line_backup?: NonNullable<Json>
          org_id?: string
          payment_line_ids?: string[]
          previous_plan?: string
          remit_backup?: NonNullable<Json>
          removed_at?: string | null
          run_ids?: string[]
          setup_finished_at?: string | null
          snapshot_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "summit_demo_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          author_id: string
          author_name: string | null
          body: string
          created_at: string
          id: string
          is_staff: boolean
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          is_staff?: boolean
          ticket_id: string
        }
        Update: {
          author_id?: string
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          is_staff?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_name: string | null
          assigned_to: string | null
          category: string
          created_at: string
          created_by: string
          due_at: string | null
          id: string
          org_id: string
          overdue_reminded_at: string | null
          priority: string
          status: string
          subject: string
          ticket_number: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_name?: string | null
          assigned_to?: string | null
          category?: string
          created_at?: string
          created_by?: string
          due_at?: string | null
          id?: string
          org_id: string
          overdue_reminded_at?: string | null
          priority?: string
          status?: string
          subject: string
          ticket_number?: number | null
          updated_at?: string
        }
        Update: {
          assigned_name?: string | null
          assigned_to?: string | null
          category?: string
          created_at?: string
          created_by?: string
          due_at?: string | null
          id?: string
          org_id?: string
          overdue_reminded_at?: string | null
          priority?: string
          status?: string
          subject?: string
          ticket_number?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_runs: {
        Row: {
          connection_id: string
          error_code: string | null
          files: number
          finished_at: string | null
          id: string
          org_id: string
          rows: number
          skipped: NonNullable<Json>
          started_at: string
          status: string
          trigger: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          error_code?: string | null
          files?: number
          finished_at?: string | null
          id?: string
          org_id: string
          rows?: number
          skipped?: NonNullable<Json>
          started_at?: string
          status?: string
          trigger?: string
        }
        Update: {
          connection_id?: string
          error_code?: string | null
          files?: number
          finished_at?: string | null
          id?: string
          org_id?: string
          rows?: number
          skipped?: NonNullable<Json>
          started_at?: string
          status?: string
          trigger?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_runs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sync_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      system_connection_requests: {
        Row: {
          created_at: string | null
          id: string
          notes: string | null
          option: string
          org_id: string
          pm_system: string | null
          requested_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          notes?: string | null
          option: string
          org_id: string
          pm_system?: string | null
          requested_by?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          notes?: string | null
          option?: string
          org_id?: string
          pm_system?: string | null
          requested_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_connection_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_connection_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tier2_cancel_reasons: {
        Row: {
          cancelled_at: string
          cancelled_by: string | null
          org_id: string
          reason: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string
          cancelled_by?: string | null
          org_id: string
          reason: string
          run_id: string
        }
        Update: {
          cancelled_at?: string
          cancelled_by?: string | null
          org_id?: string
          reason?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tier2_cancel_reasons_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      upload_batches: {
        Row: {
          closes_at: string
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          planned_bytes: number
          planned_files: number
          registered_bytes: number
          registered_files: number
        }
        ComputedFields: never
        Insert: {
          closes_at?: string
          created_at?: string
          created_by?: string | null
          id?: string
          org_id: string
          planned_bytes: number
          planned_files: number
          registered_bytes?: number
          registered_files?: number
        }
        Update: {
          closes_at?: string
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          planned_bytes?: number
          planned_files?: number
          registered_bytes?: number
          registered_files?: number
        }
        Relationships: [
          {
            foreignKeyName: "upload_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      upload_limit_overrides: {
        Row: {
          max_batch_files: number | null
          max_batch_mb: number | null
          max_daily_files: number | null
          org_id: string
          reason: string | null
          set_at: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          max_batch_files?: number | null
          max_batch_mb?: number | null
          max_daily_files?: number | null
          org_id: string
          reason?: string | null
          set_at?: string
          set_by?: string | null
        }
        Update: {
          max_batch_files?: number | null
          max_batch_mb?: number | null
          max_daily_files?: number | null
          org_id?: string
          reason?: string | null
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "upload_limit_overrides_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_audit_lines: {
        Row: {
          allowed: number | null
          appeal_deadline: string | null
          charge: number | null
          claim_created: string | null
          claim_id: string | null
          claim_number: string | null
          cpt: string | null
          denial_carc: string | null
          denial_category: string | null
          denied: boolean | null
          denied_amount: number | null
          dos: string | null
          icd10: string[] | null
          line_id: string | null
          line_no: number | null
          modifiers: string[] | null
          org_id: string | null
          paid: number | null
          patient_hash: string | null
          payer_id: string | null
          payer_type: string | null
          pos: string | null
          provider_id: string | null
          units: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "claim_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _adjustment_rows_0186: {
        Args: { p_index?: number; p_org: string; p_remit?: string }
        Returns: {
          adjustment_amount: number
          adjustment_index: number
          allowed: number
          appeal_deadline: string
          billed: number
          carc: string
          check_date: string
          claim_ref: string
          co45_over_schedule: boolean
          contracted_allowed: number
          corrective_action: string
          cpt: string
          deadline_status: string
          dos: string
          filing_deadline: string
          group_code: string
          inside_window: boolean
          marked_for_reversal: boolean
          missing_reason_code: boolean
          paid: number
          patient_ref: string
          payer: string
          payer_id: string
          payer_type: string
          period_basis: string
          period_date: string
          posted_by: string
          posting_date: string
          provider: string
          provider_id: string
          reason: string
          remit_id: string
          source_fingerprint: string
        }[]
      }
      _adjustments_log_enabled: { Args: { p_org: string }; Returns: boolean }
      _baa_roster_valid_0186: { Args: { p_roster: Json }; Returns: boolean }
      _changes_0186_enabled: { Args: { p_org: string }; Returns: boolean }
      _overview_v1_compute: {
        Args: {
          p_payload: Json
          p_report_id: string
          p_run: string
          p_write_claims: boolean
        }
        Returns: Json
      }
      _payer_deadline_0186: {
        Args: { p_anchor: string; p_kind: string; p_payer: string }
        Returns: string
      }
      _recovery_stats: { Args: { p_orgs: string[] }; Returns: Json }
      _run_ctx: { Args: { p_run: string }; Returns: Record<string, unknown> }
      _supplemental_enabled: { Args: { p_org: string }; Returns: boolean }
      add_providers_from_claims: {
        Args: { p_facility_npi?: string; p_org: string; p_rows: Json }
        Returns: number
      }
      adjustment_log_list: {
        Args: { p_org: string }
        Returns: {
          adjustment_amount: number
          allowed: number
          appeal_deadline: string
          billed: number
          carc: string
          check_date: string
          claim_ref: string
          contracted_allowed: number
          cpt: string
          dos: string
          group_code: string
          marked_for_reversal: boolean
          paid: number
          payer: string
          payer_type: string
          provider: string
          remit_id: string
          reversal_note: string
          reversal_updated_at: string
        }[]
      }
      adjustment_log_page_0186: {
        Args: {
          p_carc?: string
          p_flagged_only?: boolean
          p_limit?: number
          p_month?: string
          p_offset?: number
          p_org: string
          p_payer?: string
          p_provider?: string
        }
        Returns: Json
      }
      adjustment_mark_reversal: {
        Args: { p_marked: boolean; p_note: string; p_remit: string }
        Returns: undefined
      }
      adjustment_mark_reversal_0186: {
        Args: {
          p_corrective_action: string
          p_fingerprint: string
          p_index: number
          p_marked: boolean
          p_remit: string
        }
        Returns: undefined
      }
      adjustments_log_enabled: { Args: { p_org: string }; Returns: boolean }
      admin_activate_prompt: { Args: { p_id: string }; Returns: undefined }
      admin_alert_v2_candidates: {
        Args: { p_after: string; p_kind: string }
        Returns: {
          at: string
          kind: string
          message: string
        }[]
      }
      admin_alert_v2_ready: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      admin_alerts: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_alerts_for_job: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_assign: {
        Args: {
          p_add: boolean
          p_assignment: string
          p_org: string
          p_user: string
        }
        Returns: undefined
      }
      admin_audit_log: {
        Args: {
          p_action?: string
          p_actor?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_org?: string
          p_to?: string
        }
        Returns: {
          action: string
          actor: string
          at: string
          entity: string
          entity_id: string
          id: number
          ip: string
          org: string
        }[]
      }
      admin_audit_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          age_seconds: number
          attempts: number
          engine: string
          error_code: string
          id: string
          next_attempt_at: string
          practice: string
          queued_at: string
          run_id: string
          started_at: string
          status: string
        }[]
      }
      admin_cancel_tier2_request: {
        Args: { p_reason: string; p_run: string }
        Returns: undefined
      }
      admin_connections: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          is_test: boolean
          last_error: string
          last_run_files: number
          last_run_status: string
          last_sync_at: string
          org_id: string
          org_name: string
          status: string
          type: string
          vendor: string
        }[]
      }
      admin_create_prompt_version: {
        Args: {
          p_activate: boolean
          p_body: string
          p_model: string
          p_task: string
        }
        Returns: string
      }
      admin_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_decide_deletion: {
        Args: { p_approve: boolean; p_request: string }
        Returns: undefined
      }
      admin_decide_overturn_rate: {
        Args: { p_decision: string; p_id: string; p_note: string }
        Returns: undefined
      }
      admin_decide_repeat_audit: {
        Args: { p_approve: boolean; p_reason: string; p_review: string }
        Returns: Json
      }
      admin_emails: { Args: Record<PropertyKey, never>; Returns: string[] }
      admin_exclusion_queue: { Args: { p_all?: boolean }; Returns: Json }
      admin_finish_summit_demo: {
        Args: { p_check_only?: boolean; p_org: string }
        Returns: Json
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          assignments: number
          certified_rcm_specialist: boolean
          cpc_certified_coder: boolean
          created_at: string
          email: string
          full_name: string
          last_sign_in_at: string
          mfa_enrolled: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      admin_merge_providers: {
        Args: { p_keep: string; p_remove: string }
        Returns: Json
      }
      admin_mfa_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_sign_in_at: string
          mfa_enrolled: boolean
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      admin_monitoring_review_queue: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_org_detail: { Args: { p_org: string }; Returns: Json }
      admin_org_list: {
        Args: { p_search?: string; p_status?: string }
        Returns: {
          coders: string
          created_at: string
          crm_lead_id: string
          headline_usd: number
          id: string
          is_client: boolean
          is_test: boolean
          last_run_status: string
          lead_status: string
          name: string
          provider_count: number
          sales_reps: string
          specialty: string
          utm_campaign: string
        }[]
      }
      admin_overturn_rates: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          closed: number
          computed_at: string
          decided_at: string
          id: string
          org_id: string
          overturned: number
          payer: string
          practice: string
          status: string
          suggested_rate: number
        }[]
      }
      admin_post_product_note: {
        Args: { p_data: Json; p_kind: string }
        Returns: string
      }
      admin_provider_duplicates: {
        Args: Record<PropertyKey, never>
        Returns: {
          claim_count: number
          full_name: string
          npi: string
          org_id: string
          org_name: string
          provider_id: string
        }[]
      }
      admin_release_monitoring_review: {
        Args: { p_note: string; p_run: string }
        Returns: Json
      }
      admin_remove_summit_demo: { Args: { p_org: string }; Returns: undefined }
      admin_repeat_audit_reviews: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_rerun_engine: {
        Args: { p_engine: string; p_run: string }
        Returns: undefined
      }
      admin_retention_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_reverse_exclusion_confirmation: {
        Args: { p_check: string; p_note: string }
        Returns: Json
      }
      admin_review_exclusion: {
        Args: { p_check: string; p_decision: string; p_note: string }
        Returns: Json
      }
      admin_save_feature_flag: {
        Args: {
          p_allow: string[]
          p_enabled: boolean
          p_flag: string
          p_rollout: number
        }
        Returns: undefined
      }
      admin_save_feature_flag_reviewed: {
        Args: {
          p_allow: string[]
          p_enabled: boolean
          p_flag: string
          p_reason: string
          p_rollout: number
        }
        Returns: undefined
      }
      admin_save_fix_template: {
        Args: { p_category: string; p_engine: string; p_text: string }
        Returns: undefined
      }
      admin_save_plan_settings: {
        Args: { p_features: Json; p_reason: string; p_settings: Json }
        Returns: undefined
      }
      admin_save_specialty_rule: {
        Args: {
          p_active: boolean
          p_definition: Json
          p_id: string
          p_severity: string
        }
        Returns: undefined
      }
      admin_set_client: {
        Args: { p_is_client: boolean; p_org: string }
        Returns: undefined
      }
      admin_set_org_plan: {
        Args: { p_org: string; p_plan: string }
        Returns: undefined
      }
      admin_set_org_test: {
        Args: { p_is_test: boolean; p_org: string }
        Returns: undefined
      }
      admin_set_payer_deadlines_0186: {
        Args: { p_appeal_days: number; p_filing_days: number; p_payer: string }
        Returns: undefined
      }
      admin_set_recovery_limits: {
        Args: {
          p_cap: number
          p_fee: number
          p_min: number
          p_org: string
          p_reason: string
        }
        Returns: undefined
      }
      admin_set_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      admin_set_upload_limits: {
        Args: {
          p_batch_files: number
          p_batch_mb: number
          p_daily_files: number
          p_org: string
          p_reason: string
        }
        Returns: undefined
      }
      admin_set_user_certifications: {
        Args: {
          p_cpc_coder: boolean
          p_rcm_specialist: boolean
          p_user: string
        }
        Returns: undefined
      }
      admin_set_user_role: {
        Args: { p_role: string; p_user: string }
        Returns: undefined
      }
      admin_unpublish_report: {
        Args: { p_note: string; p_report: string }
        Returns: undefined
      }
      admin_update_finding: {
        Args: {
          p_detail: string
          p_dollar: number
          p_finding: string
          p_hide: boolean
          p_severity: string
          p_title: string
        }
        Returns: undefined
      }
      admin_update_support_ticket: {
        Args: {
          p_assigned_to: string
          p_category: string
          p_priority: string
          p_status: string
          p_ticket: string
        }
        Returns: undefined
      }
      ai_model_retirements: {
        Args: Record<PropertyKey, never>
        Returns: {
          model: string
          retire_on: string
          tasks: string
        }[]
      }
      alert_weekday_seconds: {
        Args: { p_from: string; p_to: string }
        Returns: number
      }
      appeal_default_attachments: { Args: { p_letter: string }; Returns: Json }
      appeal_due_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      appeal_group_rates: {
        Args: { p_org: string }
        Returns: {
          carc: string
          category: string
          closed: number
          overturned: number
          payer_id: string
          rate: number
        }[]
      }
      appeal_letter_category: {
        Args: { p_denial_category: string }
        Returns: string
      }
      appeal_letter_editable: { Args: { p_appeal: string }; Returns: Json }
      appeal_letter_source: { Args: { p_appeal: string }; Returns: Json }
      appeal_letter_source_0186: { Args: { p_appeal: string }; Returns: Json }
      appeal_letters_0186: {
        Args: { p_limit?: number; p_offset?: number; p_org: string }
        Returns: Json
      }
      appeal_link_remit: {
        Args: { p_appeal: string; p_remit: string }
        Returns: undefined
      }
      appeal_remit_candidates: {
        Args: { p_appeal: string }
        Returns: {
          check_date: string
          check_number: string
          paid: number
          payer: string
          remit_id: string
        }[]
      }
      appeal_review_0186: { Args: { p_appeal: string }; Returns: undefined }
      appeal_save_letter: {
        Args: { p_ai: boolean; p_appeal: string; p_text: string }
        Returns: undefined
      }
      appeal_save_letter_edit: {
        Args: { p_appeal: string; p_category?: string; p_text: string }
        Returns: undefined
      }
      appeal_set_attachment: {
        Args: { p_appeal: string; p_done: boolean; p_key: string }
        Returns: undefined
      }
      appeal_set_status: {
        Args: {
          p_appeal: string
          p_date: string
          p_recovered: number
          p_status: string
        }
        Returns: undefined
      }
      appeal_start: { Args: { p_denial: string }; Returns: string }
      appeal_status_export: {
        Args: { p_org: string }
        Returns: {
          amount: number
          appeal_deadline: string
          carc: string
          category: string
          checklist_done: string
          claim_ref: string
          closed_at: string
          letter: string
          payer: string
          pending_at: string
          recovered_amount: number
          sent_at: string
          status: string
        }[]
      }
      appeal_workbench: {
        Args: { p_org: string }
        Returns: {
          amount: number
          appeal_deadline: string
          appeal_id: string
          attachments: Json
          carc: string
          category: string
          claim_ref: string
          closed_at: string
          cpt: string
          days_left: number
          default_rate: number
          denial_id: string
          estimate: number
          expected: number
          has_letter: boolean
          letter_ai: boolean
          letter_category: string
          modifiers: string
          payer: string
          pending_at: string
          rarc: string[]
          rate: number
          rate_basis: number
          recovered_amount: number
          reviewed_by_certified: boolean
          sent_at: string
          standard_estimate: number
          status: string
          updated_at: string
        }[]
      }
      appeal_workbench_0186: {
        Args: { p_org: string }
        Returns: {
          amount: number
          appeal_deadline: string
          appeal_id: string
          attachments: Json
          carc: string
          category: string
          claim_ref: string
          closed_at: string
          cpt: string
          days_left: number
          default_rate: number
          denial_id: string
          estimate: number
          expected: number
          has_letter: boolean
          included_in_legacy_totals: boolean
          letter_ai: boolean
          letter_category: string
          modifiers: string
          payer: string
          payer_type: string
          pending_at: string
          rarc: string[]
          rate: number
          rate_basis: number
          recovered_amount: number
          reviewed_by_certified: boolean
          sent_at: string
          signed_waiver_verified: boolean
          standard_estimate: number
          status: string
          submission_proof_verified: boolean
          updated_at: string
          verified_appeal_deadline: string
          verified_filing_deadline: string
        }[]
      }
      appeal_write_off_recovery: { Args: { p_appeal: string }; Returns: number }
      assistant_daily_limit: { Args: { p_user: string }; Returns: number }
      audit_alert_engine_problem: {
        Args: { p_engine: string; p_final: boolean; p_run: string }
        Returns: undefined
      }
      audit_cancel_job: { Args: { p_row: string }; Returns: number }
      audit_cancel_overdue: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      audit_claim_jobs: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          engine: string
          kind: string
          org_id: string
          row_id: string
          run_id: string
        }[]
      }
      audit_close_failed_engine: {
        Args: { p_error: string; p_row: string }
        Returns: undefined
      }
      audit_job_finish: {
        Args: {
          p_error?: string
          p_result?: Json
          p_row: string
          p_status: string
        }
        Returns: string
      }
      audit_job_send: {
        Args: { p_delay?: number; p_row: string }
        Returns: undefined
      }
      audit_missing_queue_runs: {
        Args: { p_org?: string }
        Returns: {
          oldest_at: string
          org_id: string
          run_id: string
          waiting_engines: number
        }[]
      }
      audit_recover_missing_queue: { Args: { p_org?: string }; Returns: number }
      audit_row_hash: {
        Args: {
          prev: string
          r: Omit<
            Database["public"]["Tables"]["audit_log"]["Row"],
            Database["public"]["Tables"]["audit_log"]["ComputedFields"]
          >
        }
        Returns: string
      }
      audit_try_finalize: { Args: { p_run: string }; Returns: boolean }
      audit_wake_worker: { Args: Record<PropertyKey, never>; Returns: boolean }
      baa_accept_roster_0186: {
        Args: {
          p_actor: string
          p_address: string
          p_agree: boolean
          p_email: string
          p_entity: string
          p_hash: string
          p_ip: unknown
          p_npi_tin: string
          p_org: string
          p_roster: Json
          p_signer: string
          p_title: string
        }
        Returns: string
      }
      baa_accept_v20261110: {
        Args: {
          p_actor: string
          p_address: string
          p_agree: boolean
          p_email: string
          p_entity: string
          p_hash: string
          p_ip: unknown
          p_npi_tin: string
          p_org: string
          p_signer: string
          p_title: string
        }
        Returns: string
      }
      baa_accept_v20261130: {
        Args: {
          p_actor: string
          p_address: string
          p_agree: boolean
          p_email: string
          p_entity: string
          p_hash: string
          p_ip: unknown
          p_npi_tin: string
          p_org: string
          p_signer: string
          p_title: string
        }
        Returns: string
      }
      baa_record_pdf: {
        Args: { p_agreement: string; p_path: string }
        Returns: undefined
      }
      bind_upload_content: {
        Args: { p_file: string; p_hash: string }
        Returns: string
      }
      bootstrap_admin: { Args: { p_email: string }; Returns: undefined }
      build_crm_payload: { Args: { p_org: string }; Returns: Json }
      build_report_payload: { Args: { p_run: string }; Returns: Json }
      build_supplemental_audit: { Args: { p_run: string }; Returns: Json }
      call_app_job: { Args: { p_job: string }; Returns: number }
      call_request_email_claim: { Args: { p_id: number }; Returns: boolean }
      call_request_submit: {
        Args: { p: Json; p_base: string; p_org: string; p_user: string }
        Returns: string
      }
      can_manage_actions: { Args: { p_org: string }; Returns: boolean }
      can_see_phi: { Args: { target_org: string }; Returns: boolean }
      changes_0186_enabled: { Args: { p_org: string }; Returns: boolean }
      check_repeat_free_audit: {
        Args: { p_org: string; p_run: string }
        Returns: boolean
      }
      check_staff_mfa_removals: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      claim_next_background_upload: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      claim_next_chart_visit: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      claim_next_upload_file: { Args: { p_org: string }; Returns: string }
      claim_ops_alert: {
        Args: { p_detail?: string; p_kind: string }
        Returns: boolean
      }
      claim_upload_slot: {
        Args: { p_file: string; p_org: string }
        Returns: boolean
      }
      confirm_payer_mapping: {
        Args: { p_payer: string; p_standard: string }
        Returns: undefined
      }
      connection_disconnect: { Args: { p_id: string }; Returns: undefined }
      connection_request: {
        Args: { p_details?: Json; p_type: string; p_vendor: string }
        Returns: string
      }
      contract_activate: { Args: { p_id: string }; Returns: undefined }
      contract_apply_underpayment: {
        Args: { p_run: string }
        Returns: undefined
      }
      contract_benchmark_status: {
        Args: { p_commercial?: number; p_plan: string; p_ratio: number }
        Returns: string
      }
      contract_calculate: {
        Args: { p_contract: Json; p_lines: Json }
        Returns: Json
      }
      contract_claim_expected: {
        Args: { p_claim: string; p_contract: string }
        Returns: Json
      }
      contract_dashboard: { Args: { p_org: string }; Returns: Json }
      contract_health: { Args: { p_org: string }; Returns: Json }
      contract_import_localities: { Args: { p_rows: Json }; Returns: number }
      contract_pre_reduction: {
        Args: { p_line: Json; p_terms: Json }
        Returns: number
      }
      contract_report_evidence: { Args: { p_run: string }; Returns: Json }
      contract_save: {
        Args: { p_activate?: boolean; p_org: string; p_payload: Json }
        Returns: string
      }
      contract_set_benchmark: {
        Args: { p_org: string; p_pct: number }
        Returns: undefined
      }
      conversion_payload: { Args: { p_id: number }; Returns: Json }
      create_chart_findings: {
        Args: { p_encounter: string; p_review: string }
        Returns: number
      }
      create_sample: {
        Args: { p_focus?: string[]; p_run: string }
        Returns: number
      }
      cron_token_ok: { Args: { p_token: string }; Returns: boolean }
      current_app_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      data_quality_issues: {
        Args: { p_org: string }
        Returns: {
          claim_ref: string
          code: string
          detail: string
          dos: string
          issue: string
          line_id: string
        }[]
      }
      data_quality_report: { Args: { p_org: string }; Returns: Json }
      defer_providers_step: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_file: { Args: { p_file_id: string }; Returns: string }
      denial_set_evidence_0186: {
        Args: {
          p_appeal_deadline: string
          p_denial: string
          p_filing_deadline: string
          p_signed_waiver: boolean
          p_submission_proof: boolean
        }
        Returns: undefined
      }
      detected_payers_summary: {
        Args: { p_org: string }
        Returns: {
          claims_count: number
          financial_class: string
          id: string
          name: string
          payer_id_edi: string
          payer_type: string
          standard_confirmed: boolean
          standard_name: string
          total_charges: number
          total_paid: number
        }[]
      }
      dq_can_read: { Args: { p_org: string }; Returns: boolean }
      dq_can_read_summary: { Args: { p_org: string }; Returns: boolean }
      engine_ar: { Args: { p_run: string }; Returns: Json }
      engine_denials: { Args: { p_run: string }; Returns: Json }
      engine_em_distribution: { Args: { p_run: string }; Returns: Json }
      engine_enrollment: { Args: { p_run: string }; Returns: Json }
      engine_exclusion: { Args: { p_run: string }; Returns: Json }
      engine_hygiene: { Args: { p_run: string }; Returns: Json }
      engine_icd10: { Args: { p_run: string }; Returns: Json }
      engine_modifiers: { Args: { p_run: string }; Returns: Json }
      engine_ncci: { Args: { p_run: string }; Returns: Json }
      engine_specialty: { Args: { p_run: string }; Returns: Json }
      engine_underpayment: { Args: { p_run: string }; Returns: Json }
      engine_underpayment_legacy: { Args: { p_run: string }; Returns: Json }
      engine_workflow: { Args: { p_run: string }; Returns: Json }
      enqueue_audit_run: { Args: { p_run: string }; Returns: number }
      enterprise_brand: { Args: { p_org: string }; Returns: Json }
      enterprise_claim_deliveries: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempts: number
          event_id: string
          id: string
          last_code: string | null
          lease_id: string | null
          locked_until: string | null
          next_attempt_at: string
          status: string
          subscription_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "enterprise_webhook_deliveries"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      enterprise_configure: {
        Args: { p_action: string; p_data: Json }
        Returns: Json
      }
      enterprise_dashboard: {
        Args: { p_account: string; p_include_test?: boolean }
        Returns: Json
      }
      enterprise_findings_summary: {
        Args: { p_org: string; p_report: string }
        Returns: Json
      }
      enterprise_key_revoke: {
        Args: { p_actor: string; p_key: string; p_org: string }
        Returns: undefined
      }
      enterprise_key_write: {
        Args: {
          p_actor?: string
          p_expires: string
          p_hash: string
          p_name: string
          p_org: string
          p_replace?: string
          p_scopes: string[]
        }
        Returns: string
      }
      enterprise_manage_org: { Args: { p_org: string }; Returns: boolean }
      enterprise_member: {
        Args: { p_account: string; p_admin?: boolean }
        Returns: boolean
      }
      enterprise_report_summary: {
        Args: { p_org: string; p_report?: string }
        Returns: Json
      }
      enterprise_sso_save: {
        Args: { p_domain: string; p_org: string; p_provider: string }
        Returns: undefined
      }
      exclusion_match_key: {
        Args: {
          p_org: string
          p_rec: Json
          p_source: string
          p_subject: string
          p_type: string
        }
        Returns: string
      }
      exclusion_person_hash: {
        Args: { p_name: string; p_npi: string }
        Returns: string
      }
      feature_enabled: {
        Args: { p_flag: string; p_org?: string }
        Returns: boolean
      }
      finish_chart_review_runs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fix_for: {
        Args: { p_category: string; p_engine: string }
        Returns: string
      }
      free_audit_fingerprint_values: {
        Args: { p_org: string }
        Returns: {
          kind: string
          value_hash: string
        }[]
      }
      get_setting: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      get_setting_json: {
        Args: { p_default: Json; p_key: string }
        Returns: Json
      }
      has_signed_baa: { Args: Record<PropertyKey, never>; Returns: boolean }
      icd10_release_activate: { Args: { p_release: string }; Returns: number }
      icd10_release_begin: {
        Args: { p_checksum: string; p_release: string }
        Returns: boolean
      }
      icd10_release_begin_reload: {
        Args: { p_checksum: string; p_release: string }
        Returns: string
      }
      icd10_release_claim: { Args: Record<PropertyKey, never>; Returns: Json }
      icd10_release_fail: { Args: { p_release: string }; Returns: undefined }
      icd10_release_progress: {
        Args: { p_offset: number; p_release: string }
        Returns: undefined
      }
      icd10_release_ready: {
        Args: { p_path: string; p_release: string }
        Returns: undefined
      }
      internal_aal_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      invitation_info: { Args: { p_token: string }; Returns: Json }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_internal_reviewer: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_member: { Args: { target_org: string }; Returns: boolean }
      is_org_owner: { Args: { target_org: string }; Returns: boolean }
      is_practice_user: { Args: { target_org: string }; Returns: boolean }
      is_support_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_test_npi: { Args: { p: string }; Returns: boolean }
      is_test_tax_id: { Args: { p: string }; Returns: boolean }
      leie_activate: {
        Args: { p_total: number; p_version: string }
        Returns: number
      }
      line_expected_allowed: {
        Args: {
          p_charge: number
          p_cpt: string
          p_org: string
          p_payer: string
          p_units: number
        }
        Returns: number
      }
      list_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          invitation_id: string
          pending: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      list_team_inactive: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      log_education_session: {
        Args: {
          p_date: string
          p_finding_ids: string[]
          p_link: string
          p_provider: string
          p_topic: string
          p_trainer: string
        }
        Returns: string
      }
      log_event: {
        Args: { p_action: string; p_entity: string; p_entity_id: string }
        Returns: undefined
      }
      log_report_view_once: {
        Args: { p_report: string; p_visit: string }
        Returns: undefined
      }
      mark_note_unavailable: {
        Args: { p_encounter: string; p_unavailable?: boolean }
        Returns: undefined
      }
      match_hash: { Args: { p: string }; Returns: string }
      mfa_end_all_sessions: { Args: { p_user: string }; Returns: number }
      monitoring_action_for: {
        Args: { p_code: string; p_metric: string }
        Returns: string
      }
      monitoring_compute_metrics: {
        Args: { p_month: string; p_org: string }
        Returns: number
      }
      monitoring_detect: {
        Args: { p_month: string; p_org: string }
        Returns: number
      }
      monitoring_dispatch_due: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      monitoring_metric_label: { Args: { p_metric: string }; Returns: string }
      monitoring_month_published: {
        Args: { p_month: string; p_org: string }
        Returns: boolean
      }
      monitoring_monthly_tick: {
        Args: { p_org?: string; p_today?: string }
        Returns: Json
      }
      monitoring_review_reason: { Args: { p_run: string }; Returns: string }
      monitoring_review_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      monitoring_set_alert_status: {
        Args: { p_alert: string; p_status: string }
        Returns: undefined
      }
      my_context: { Args: Record<PropertyKey, never>; Returns: Json }
      my_org_id: { Args: Record<PropertyKey, never>; Returns: string }
      norm_name: { Args: { p: string }; Returns: string }
      normalize_practice_name: { Args: { p: string }; Returns: string }
      note_reference_alert_v2: {
        Args: { p_dataset: string }
        Returns: undefined
      }
      npi_check_digit_ok: { Args: { p: string }; Returns: boolean }
      onboarding_status: { Args: Record<PropertyKey, never>; Returns: Json }
      ops_health_snapshot: { Args: Record<PropertyKey, never>; Returns: Json }
      org_active_seats: {
        Args: { p_except?: string; p_org: string }
        Returns: number
      }
      org_for_owner_email: { Args: { p_email: string }; Returns: string }
      org_plan: { Args: { p_org: string }; Returns: string }
      org_seat_status: { Args: { p_org: string }; Returns: Json }
      overturn_rates_compute: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      owner_email: { Args: { p_org: string }; Returns: string }
      plan_allows: { Args: { p_feature: string }; Returns: boolean }
      plan_current: { Args: Record<PropertyKey, never>; Returns: string }
      plan_label: { Args: { p: string }; Returns: string }
      plan_limit: { Args: { p_key: string; p_org: string }; Returns: number }
      plan_paid_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      plan_pre_request: { Args: Record<PropertyKey, never>; Returns: undefined }
      publish_admin_alert_v2: { Args: { p_kind: string }; Returns: string }
      purge_org_phi: {
        Args: { p_org: string; p_reason: string }
        Returns: string[]
      }
      purge_practice_data: {
        Args: { p_org: string; p_reason: string; p_request?: string }
        Returns: string
      }
      qa_add_finding: {
        Args: {
          p_billed?: string
          p_category: string
          p_direction: string
          p_dollar: number
          p_encounter: string
          p_reason?: string
          p_supported?: string
          p_title: string
        }
        Returns: string
      }
      qa_agreement_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      qa_coder_queue: { Args: Record<PropertyKey, never>; Returns: Json }
      qa_complete_encounter: { Args: { p_encounter: string }; Returns: string }
      qa_decide: {
        Args: {
          p_decision: string
          p_edited?: Json
          p_finding: string
          p_reason?: string
        }
        Returns: string
      }
      qa_due_at: { Args: { p_ready: string }; Returns: string }
      qa_encounter: { Args: { p_encounter: string }; Returns: Json }
      qa_personal_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      qa_prompt_fingerprint: {
        Args: { p_body: string; p_model: string }
        Returns: string
      }
      qa_prompt_learning: { Args: Record<PropertyKey, never>; Returns: Json }
      qa_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          codes: string
          dos: string
          encounter_id: string
          needs_attention: boolean
          open_findings: number
          org_id: string
          org_name: string
          provider: string
          review_status: string
          run_created: string
          run_id: string
          total_findings: number
        }[]
      }
      qa_record_decision: {
        Args: {
          p_decision: string
          p_edited?: Json
          p_finding: string
          p_reason?: string
          p_rejection_category?: string
        }
        Returns: string
      }
      qa_regression_pass: {
        Args: {
          p_em_n: number
          p_em_ok: number
          p_failed: number
          p_proc_n: number
          p_proc_ok: number
        }
        Returns: boolean
      }
      qa_session_start: { Args: { p_encounter: string }; Returns: string }
      qa_session_tick: {
        Args: { p_finish?: boolean; p_seconds: number; p_session: string }
        Returns: number
      }
      queue_conversion: {
        Args: { p_event: string; p_org: string }
        Returns: undefined
      }
      queue_email: {
        Args: {
          p_data: Json
          p_dedupe?: string
          p_org: string
          p_template: string
          p_to?: string
        }
        Returns: undefined
      }
      queue_upload_problem: {
        Args: { p_file_created: string; p_org: string }
        Returns: undefined
      }
      rate_for: {
        Args: { p_cpt: string; p_org: string; p_payer: string; p_pos: string }
        Returns: number
      }
      reaudit_comparison: { Args: { p_run: string }; Returns: Json }
      record_run_data_quality: { Args: { p_run: string }; Returns: Json }
      recovery_admin_totals: {
        Args: { p_include_test?: boolean }
        Returns: Json
      }
      recovery_assert_can_work: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["recovery_ledger"]["Row"],
            Database["public"]["Tables"]["recovery_ledger"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      recovery_limits_view: { Args: { p_org: string }; Returns: Json }
      recovery_line_deadline: { Args: { p_line: string }; Returns: string }
      recovery_list: {
        Args: { p_org: string }
        Returns: {
          category: string
          check_number: string
          claim_ref: string
          cpt: string
          engine: string
          evidence_source: string
          id: string
          identified_amount: number
          identified_at: string
          kind: string
          notes: string
          owner: string
          payer: string
          payment_date: string
          recovered_amount: number
          recovered_at: string
          run_id: string
          status: string
          target_amount: number
          title: string
          updated_at: string
          won_amount: number
        }[]
      }
      recovery_reconciliation: { Args: { p_org: string }; Returns: Json }
      recovery_set_status: {
        Args: {
          p_amount: number
          p_date: string
          p_line: string
          p_status: string
        }
        Returns: undefined
      }
      recovery_skip_past_deadline: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      recovery_summary: { Args: { p_org: string }; Returns: Json }
      recovery_sync_run: { Args: { p_run: string }; Returns: number }
      recovery_update: {
        Args: { p_line: string; p_notes: string; p_owner: string }
        Returns: undefined
      }
      recovery_worked_this_month: { Args: { p_org: string }; Returns: number }
      ref_due_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          dataset: string
          loaded_at: string
          next_due: string
          state: string
        }[]
      }
      ref_next_due: {
        Args: { p_dataset: string; p_loaded: string }
        Returns: string
      }
      ref_reload_begin: { Args: { p_dataset: string }; Returns: string }
      ref_reload_claim: { Args: { p_dataset: string }; Returns: Json }
      ref_reload_fail: {
        Args: { p_code: string; p_run: string }
        Returns: undefined
      }
      ref_reload_progress: {
        Args: { p_offset: number; p_run: string }
        Returns: undefined
      }
      ref_reload_staged: {
        Args: { p_run: string; p_total: number; p_version: string }
        Returns: undefined
      }
      register_connector_file: {
        Args: {
          p_connection: string
          p_original_name: string
          p_remote_path: string
          p_remote_version: string
          p_report_type: string
          p_size_bytes: number
          p_storage_path: string
        }
        Returns: string
      }
      register_file: {
        Args: {
          p_original_name: string
          p_report_type?: string
          p_size_bytes?: number
          p_storage_path: string
        }
        Returns: string
      }
      register_scrub_connector_file: {
        Args: {
          p_connection: string
          p_original_name: string
          p_remote_path: string
          p_remote_version: string
          p_report_type: string
          p_size_bytes: number
          p_storage_path: string
        }
        Returns: string
      }
      register_scrub_file: {
        Args: {
          p_original_name: string
          p_report_type: string
          p_size_bytes: number
          p_storage_path: string
        }
        Returns: string
      }
      remove_team_member: {
        Args: { p_invitation?: string; p_user: string }
        Returns: undefined
      }
      replace_uploaded_files: {
        Args: { p_new: string; p_old: string[] }
        Returns: string[]
      }
      report_appeal_list: {
        Args: { p_kind: string; p_run: string }
        Returns: {
          allowed: number
          appeal_deadline: string
          billed: number
          claim_number: string
          cpt: string
          denial_category: string
          dos: string
          expected: number
          modifiers: string
          paid: number
          payer: string
          variance: number
        }[]
      }
      report_follow_up_date_0187: {
        Args: { p_created: string; p_dos: string; p_stamp: string }
        Returns: string
      }
      report_for_viewer: { Args: { p_run: string }; Returns: Json }
      report_free_view: { Args: { p: Json }; Returns: Json }
      report_locked_for_caller: { Args: { p_org: string }; Returns: boolean }
      report_metric_claims_page: {
        Args: {
          p_from?: string
          p_limit?: number
          p_metric: string
          p_offset?: number
          p_payer?: string
          p_report: string
          p_to?: string
        }
        Returns: {
          amount: number
          balance: number
          billed: number
          claim_id: string
          claim_line_id: string
          claim_number: string
          cpt: string
          denial_code: string
          dos: string
          expected: number
          paid: number
          patient_masked: string
          payer_id: string
          payer_name: string
          provider_id: string
          provider_name: string
          status: string
          total_count: number
        }[]
      }
      report_release_visible: { Args: { p_report: string }; Returns: boolean }
      report_version_history: { Args: { p_run: string }; Returns: Json }
      request_deletion: { Args: Record<PropertyKey, never>; Returns: string }
      request_system_connection: {
        Args: { p_notes?: string; p_option: string }
        Returns: string
      }
      request_tier2: {
        Args: { p_sample_size?: number; p_tier1_run: string }
        Returns: string
      }
      require_admin: { Args: Record<PropertyKey, never>; Returns: undefined }
      require_reviewer: { Args: { p_org: string }; Returns: undefined }
      retention_due: { Args: Record<PropertyKey, never>; Returns: string[] }
      retention_finish_batch: {
        Args: { p_failed?: boolean; p_paths: string[]; p_purge: string }
        Returns: string
      }
      retention_has_detail: { Args: { p: Json }; Returns: boolean }
      retention_inventory: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      retention_numeric_totals: { Args: { p: Json }; Returns: Json }
      retention_redact_reports: { Args: { p_org: string }; Returns: undefined }
      retention_work: {
        Args: { p_deletions_only?: boolean; p_request?: string }
        Returns: {
          org_id: string
          reason: string
          request_id: string
        }[]
      }
      review_context: { Args: { p_encounter: string }; Returns: Json }
      run_engine: {
        Args: { p_engine: string; p_run: string }
        Returns: undefined
      }
      run_engine_job: {
        Args: { p_engine: string; p_row: string; p_run: string }
        Returns: undefined
      }
      run_hold_reason: { Args: { p_run: string }; Returns: string }
      run_opportunity_totals: {
        Args: { p_run: string }
        Returns: {
          direction: string
          dollar_impact: number
          engine: string
        }[]
      }
      sam_activate: { Args: { p_run: string }; Returns: number }
      save_action_item: {
        Args: {
          p_due: string
          p_finding: string
          p_id: string
          p_notes: string
          p_owner: string
          p_run: string
          p_status: string
          p_title: string
          p_type: string
        }
        Returns: string
      }
      save_column_mapping: {
        Args: { p_file_id: string; p_mapping: Json; p_report_type?: string }
        Returns: string
      }
      score_audit: { Args: { p_run: string }; Returns: Json }
      score_tier2: { Args: { p_run: string }; Returns: Json }
      screen_sam: { Args: { p_run: string }; Returns: Json }
      scrub_bind_payload: {
        Args: { p_file: string; p_hash: string }
        Returns: undefined
      }
      scrub_can_access: { Args: { p_org: string }; Returns: boolean }
      scrub_connection_purpose: {
        Args: { p_connection: string; p_purpose: string }
        Returns: undefined
      }
      scrub_correct: {
        Args: {
          p_actor: string
          p_claim: string
          p_lines: Json
          p_pos: string
          p_revision: number
        }
        Returns: undefined
      }
      scrub_due_files: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          org_id: string
          storage_path: string
        }[]
      }
      scrub_evaluate: {
        Args: { p_claim: string; p_on?: string }
        Returns: Json
      }
      scrub_factor: {
        Args: {
          b: boolean
          category?: string
          e?: Json
          fix: string
          k: string
          n: number
          points: number
          t: string
        }
        Returns: Json
      }
      scrub_history: {
        Args: {
          p_cpt: string
          p_mods: string[]
          p_on: string
          p_org: string
          p_payer: string
        }
        Returns: Json
      }
      scrub_ingest: {
        Args: { p_actor: string; p_claims: Json; p_file: string }
        Returns: number
      }
      scrub_mods: { Args: { p: string[] }; Returns: string[] }
      scrub_recheck: {
        Args: { p_actor: string; p_claim: string; p_revision: number }
        Returns: undefined
      }
      scrub_score: { Args: { p: Json }; Returns: number }
      scrub_set_policy: {
        Args: {
          p_auth: boolean
          p_cpt: string
          p_days: number
          p_effective: string
          p_expires: string
          p_org: string
          p_payer: string
          p_source: string
        }
        Returns: undefined
      }
      scrub_submit: {
        Args: { p_actor: string; p_claim: string; p_revision: number }
        Returns: undefined
      }
      scrub_summary: { Args: { p_org: string }; Returns: Json }
      scrub_worklist: { Args: { p_org: string }; Returns: Json }
      security_active_sessions: {
        Args: Record<PropertyKey, never>
        Returns: {
          current_session: boolean
          device: string
          last_seen: string
          session_id: string
          started_at: string
        }[]
      }
      security_login_begin: {
        Args: { p_email_hash: string; p_ip_hash?: string }
        Returns: Json
      }
      security_login_check: { Args: { p_key: string }; Returns: Json }
      security_login_finish: {
        Args: {
          p_email?: string
          p_email_hash: string
          p_failed: boolean
          p_ip_hash: string
        }
        Returns: Json
      }
      security_login_wait: { Args: { p_failures: number }; Returns: number }
      security_note_activity: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      security_require_step_up: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      security_revoke_all_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      security_revoke_other_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      security_session_valid: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      security_take_rate: {
        Args: { p_bucket: string; p_limit: number; p_window: number }
        Returns: boolean
      }
      set_payer_type: {
        Args: { p_payer: string; p_payer_type: string }
        Returns: undefined
      }
      sign_baa: {
        Args: {
          p_baa_version: string
          p_signer_name: string
          p_signer_title: string
        }
        Returns: string
      }
      split_person_name: {
        Args: { p: string }
        Returns: Record<string, unknown>
      }
      staff_mfa_required: { Args: Record<PropertyKey, never>; Returns: boolean }
      staging_make_test_staff: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: undefined
      }
      start_audit: { Args: Record<PropertyKey, never>; Returns: string }
      start_chart_review: { Args: { p_run: string }; Returns: number }
      start_reaudit: { Args: { p_baseline_run: string }; Returns: string }
      start_upload_batch: {
        Args: { p_bytes: number; p_files: number }
        Returns: string
      }
      submit_product_feedback: {
        Args: { p_body: string; p_subject: string }
        Returns: string
      }
      submit_questionnaire: { Args: { p_answers: Json }; Returns: number }
      summit_audit_context: { Args: { p_run: string }; Returns: undefined }
      summit_demo_active: { Args: { p_org: string }; Returns: boolean }
      summit_input_demo: { Args: { p_org: string }; Returns: boolean }
      supplemental_audit_enabled: { Args: { p_org: string }; Returns: boolean }
      support_due_at: {
        Args: { p_from: string; p_priority: string }
        Returns: string
      }
      support_mark_overdue_reminded: {
        Args: { p_ticket: string }
        Returns: undefined
      }
      support_overdue_for_reminder: {
        Args: Record<PropertyKey, never>
        Returns: {
          due_at: string
          id: string
          org_id: string
          recipient_email: string
          subject: string
          ticket_number: number
          timezone: string
        }[]
      }
      sync_exclusion_findings: { Args: { p_run: string }; Returns: undefined }
      tier2_encounter_detail: { Args: { p_run: string }; Returns: Json }
      tier2_payload: { Args: { p_run: string }; Returns: Json }
      update_practice_profile: {
        Args: {
          p_avg_patients_per_month?: number
          p_avg_patients_per_year?: number
          p_group_npi: string
          p_pm_system: string
          p_specialty: string
          p_tax_id_last4: string
          p_timezone: string
        }
        Returns: undefined
      }
      upload_background_ready: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      upload_batch_open: {
        Args: { p_batch: string; p_org: string }
        Returns: boolean
      }
      upload_checklist: { Args: Record<PropertyKey, never>; Returns: Json }
      upload_fail_overdue: { Args: Record<PropertyKey, never>; Returns: number }
      upload_limits: {
        Args: { p_org: string }
        Returns: {
          max_batch_bytes: number
          max_batch_files: number
          max_daily_files: number
          reserved: number
          used_today: number
        }[]
      }
      upload_queue_payment_relinks: {
        Args: { p_org: string }
        Returns: undefined
      }
      upload_refresh_archive: { Args: { p_file: string }; Returns: undefined }
      upload_wake_worker: { Args: Record<PropertyKey, never>; Returns: boolean }
      upload_zip_members_allowed: {
        Args: { p_file: string; p_members: number }
        Returns: boolean
      }
      uploads_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      verify_audit_integrity: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      workflow_score: { Args: { p_org: string }; Returns: number }
    }
    Enums: {
      app_role:
        | "practice_owner"
        | "practice_member"
        | "coder"
        | "sales"
        | "admin"
      finding_direction:
        | "overcode"
        | "undercode"
        | "lost_revenue"
        | "compliance"
        | "info"
      run_status:
        | "draft"
        | "queued"
        | "running"
        | "scoring"
        | "awaiting_notes"
        | "qa_pending"
        | "complete"
        | "failed"
        | "cancelled"
      severity: "low" | "medium" | "high" | "critical"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "practice_owner",
        "practice_member",
        "coder",
        "sales",
        "admin",
      ],
      finding_direction: [
        "overcode",
        "undercode",
        "lost_revenue",
        "compliance",
        "info",
      ],
      run_status: [
        "draft",
        "queued",
        "running",
        "scoring",
        "awaiting_notes",
        "qa_pending",
        "complete",
        "failed",
        "cancelled",
      ],
      severity: ["low", "medium", "high", "critical"],
    },
  },
} as const
