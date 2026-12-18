// AUTO-GENERATED from supabase/migrations (schema introspection).
// Regenerate after any migration: see docs/DATABASE.md.

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

export type Database = {
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          id: string
          actor_id: string | null
          action: string
          entity_table: string | null
          entity_id: string | null
          metadata: Json
          created_at: string
        }
        Insert: Partial<{
          id: string
          actor_id: string | null
          action: string
          entity_table: string | null
          entity_id: string | null
          metadata: Json
          created_at: string
        }>
        Update: Partial<{
          id: string
          actor_id: string | null
          action: string
          entity_table: string | null
          entity_id: string | null
          metadata: Json
          created_at: string
        }>
        Relationships: []
      }
      admin_roles: {
        Row: {
          user_id: string
          role: 'owner' | 'admin' | 'order_manager'
          granted_by: string | null
          created_at: string
        }
        Insert: Partial<{
          user_id: string
          role: 'owner' | 'admin' | 'order_manager'
          granted_by: string | null
          created_at: string
        }>
        Update: Partial<{
          user_id: string
          role: 'owner' | 'admin' | 'order_manager'
          granted_by: string | null
          created_at: string
        }>
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          value: Json
          updated_by: string | null
          updated_at: string
        }
        Insert: Partial<{
          key: string
          value: Json
          updated_by: string | null
          updated_at: string
        }>
        Update: Partial<{
          key: string
          value: Json
          updated_by: string | null
          updated_at: string
        }>
        Relationships: []
      }
      ccp_submissions: {
        Row: {
          id: string
          order_id: string
          receipt_path: string
          receipt_mime: string | null
          receipt_sha256: string | null
          receipt_bytes: number | null
          transaction_ref: string | null
          transaction_ref_norm: string | null
          transaction_at: string | null
          fraud_flags: string[]
          receipt_meta: Json
          server_verified_at: string | null
          submitted_at: string
        }
        Insert: Partial<{
          id: string
          order_id: string
          receipt_path: string
          receipt_mime: string | null
          receipt_sha256: string | null
          receipt_bytes: number | null
          transaction_ref: string | null
          transaction_ref_norm: string | null
          transaction_at: string | null
          fraud_flags: string[]
          receipt_meta: Json
          server_verified_at: string | null
          submitted_at: string
        }>
        Update: Partial<{
          id: string
          order_id: string
          receipt_path: string
          receipt_mime: string | null
          receipt_sha256: string | null
          receipt_bytes: number | null
          transaction_ref: string | null
          transaction_ref_norm: string | null
          transaction_at: string | null
          fraud_flags: string[]
          receipt_meta: Json
          server_verified_at: string | null
          submitted_at: string
        }>
        Relationships: []
      }
      cod_shipments: {
        Row: {
          id: string
          order_id: string
          full_name: string
          phone: string
          wilaya: string
          commune: string
          delivery_type: string
          address: string | null
          status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'returned'
          tracking_code: string | null
          delivered_at: string | null
          delivery_confirmed_by: string | null
          returned_at: string | null
          return_reason: string | null
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          order_id: string
          full_name: string
          phone: string
          wilaya: string
          commune: string
          delivery_type: string
          address: string | null
          status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'returned'
          tracking_code: string | null
          delivered_at: string | null
          delivery_confirmed_by: string | null
          returned_at: string | null
          return_reason: string | null
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          order_id: string
          full_name: string
          phone: string
          wilaya: string
          commune: string
          delivery_type: string
          address: string | null
          status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'returned'
          tracking_code: string | null
          delivered_at: string | null
          delivery_confirmed_by: string | null
          returned_at: string | null
          return_reason: string | null
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      yalidine_wilayas: {
        Row: {
          wilaya_id: number
          wilaya_name: string
          fetched_at: string
        }
        Insert: Partial<{
          wilaya_id: number
          wilaya_name: string
          fetched_at: string
        }>
        Update: Partial<{
          wilaya_id: number
          wilaya_name: string
          fetched_at: string
        }>
        Relationships: []
      }
      yalidine_delivery_rates: {
        Row: {
          from_wilaya_id: number
          to_wilaya_id: number
          to_wilaya_name: string
          commune_id: number
          commune_name: string
          express_home_dzd: number
          express_desk_dzd: number
          fetched_at: string
        }
        Insert: Partial<{
          from_wilaya_id: number
          to_wilaya_id: number
          to_wilaya_name: string
          commune_id: number
          commune_name: string
          express_home_dzd: number
          express_desk_dzd: number
          fetched_at: string
        }>
        Update: Partial<{
          from_wilaya_id: number
          to_wilaya_id: number
          to_wilaya_name: string
          commune_id: number
          commune_name: string
          express_home_dzd: number
          express_desk_dzd: number
          fetched_at: string
        }>
        Relationships: [
          {
            foreignKeyName: 'yalidine_delivery_rates_to_wilaya_id_fkey'
            columns: ['to_wilaya_id']
            isOneToOne: false
            referencedRelation: 'yalidine_wilayas'
            referencedColumns: ['wilaya_id']
          },
        ]
      }
      content_reports: {
        Row: {
          id: string
          user_id: string
          unit_id: string | null
          tab: 'lesson' | 'review' | 'practice' | 'exam' | null
          item_id: string | null
          kind: 'scientific' | 'quran_hadith' | 'linguistic' | 'question_answer' | 'technical' | 'suggestion'
          message: string
          status: 'new' | 'reviewing' | 'fixed' | 'rejected'
          admin_note: string | null
          created_at: string
          updated_at: string
          resolved_at: string | null
        }
        Insert: Partial<{
          id: string
          user_id: string
          unit_id: string | null
          tab: 'lesson' | 'review' | 'practice' | 'exam' | null
          item_id: string | null
          kind: 'scientific' | 'quran_hadith' | 'linguistic' | 'question_answer' | 'technical' | 'suggestion'
          message: string
          status: 'new' | 'reviewing' | 'fixed' | 'rejected'
          admin_note: string | null
          created_at: string
          updated_at: string
          resolved_at: string | null
        }>
        Update: Partial<{
          id: string
          user_id: string
          unit_id: string | null
          tab: 'lesson' | 'review' | 'practice' | 'exam' | null
          item_id: string | null
          kind: 'scientific' | 'quran_hadith' | 'linguistic' | 'question_answer' | 'technical' | 'suggestion'
          message: string
          status: 'new' | 'reviewing' | 'fixed' | 'rejected'
          admin_note: string | null
          created_at: string
          updated_at: string
          resolved_at: string | null
        }>
        Relationships: []
      }
      content_revisions: {
        Row: {
          id: string
          unit_id: string
          entity_table: string
          entity_id: string
          action: string
          snapshot: Json
          created_by: string | null
          created_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          entity_table: string
          entity_id: string
          action: string
          snapshot: Json
          created_by: string | null
          created_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          entity_table: string
          entity_id: string
          action: string
          snapshot: Json
          created_by: string | null
          created_at: string
        }>
        Relationships: []
      }
      content_relations: {
        Row: {
          id: string
          unit_id: string
          source_type: string
          source_id: string
          relation_type: string
          target_type: string
          target_id: string
          note: string | null
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          source_type: string
          source_id: string
          relation_type: string
          target_type: string
          target_id: string
          note: string | null
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          source_type: string
          source_id: string
          relation_type: string
          target_type: string
          target_id: string
          note: string | null
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      content_tables: {
        Row: {
          id: string
          unit_id: string
          section_id: string | null
          title: string
          table_type: string
          is_comparison_matrix: boolean
          header: Json
          rows: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string
          table_type: string
          is_comparison_matrix: boolean
          header: Json
          rows: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string
          table_type: string
          is_comparison_matrix: boolean
          header: Json
          rows: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      distinction_tables: {
        Row: {
          id: string
          unit_id: string
          section_id: string | null
          title: string
          columns: Json
          rows: Json
          golden_rule: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string
          columns: Json
          rows: Json
          golden_rule: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string
          columns: Json
          rows: Json
          golden_rule: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      exam_attempts: {
        Row: {
          id: string
          user_id: string
          season_id: string
          sub_question_id: string
          unit_id: string
          student_answer: string | null
          attempted_at: string
          model_answer_revealed_at: string | null
          self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired' | null
          assessed_at: string | null
          session_id: string | null
          confirmed_on_paper: boolean
          idempotency_key: string
        }
        Insert: Partial<{
          id: string
          user_id: string
          season_id: string
          sub_question_id: string
          unit_id: string
          student_answer: string | null
          attempted_at: string
          model_answer_revealed_at: string | null
          self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired' | null
          assessed_at: string | null
          session_id: string | null
          confirmed_on_paper: boolean
          idempotency_key: string
        }>
        Update: Partial<{
          id: string
          user_id: string
          season_id: string
          sub_question_id: string
          unit_id: string
          student_answer: string | null
          attempted_at: string
          model_answer_revealed_at: string | null
          self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired' | null
          assessed_at: string | null
          session_id: string | null
          confirmed_on_paper: boolean
          idempotency_key: string
        }>
        Relationships: []
      }
      exam_model_answers: {
        Row: {
          sub_question_id: string
          model_answer: string
          self_check_criteria: string[]
          updated_at: string
        }
        Insert: Partial<{
          sub_question_id: string
          model_answer: string
          self_check_criteria: string[]
          updated_at: string
        }>
        Update: Partial<{
          sub_question_id: string
          model_answer: string
          self_check_criteria: string[]
          updated_at: string
        }>
        Relationships: []
      }
      exam_questions: {
        Row: {
          id: string
          unit_id: string
          kind: 'bac' | 'suggested' | 'extraction'
          year: number | null
          topic: string | null
          passage: string | null
          prompt: string
          methodology_tip: string | null
          text_id: string | null
          source: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          kind: 'bac' | 'suggested' | 'extraction'
          year: number | null
          topic: string | null
          passage: string | null
          prompt: string
          methodology_tip: string | null
          text_id: string | null
          source: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          kind: 'bac' | 'suggested' | 'extraction'
          year: number | null
          topic: string | null
          passage: string | null
          prompt: string
          methodology_tip: string | null
          text_id: string | null
          source: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      exam_sub_questions: {
        Row: {
          id: string
          question_id: string
          label: string | null
          command_verb: string | null
          prompt: string
          node_ids: string[]
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          question_id: string
          label: string | null
          command_verb: string | null
          prompt: string
          node_ids: string[]
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          question_id: string
          label: string | null
          command_verb: string | null
          prompt: string
          node_ids: string[]
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      flashcards: {
        Row: {
          id: string
          unit_id: string
          front: string
          back: string
          card_type: string | null
          sibling_group: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          front: string
          back: string
          card_type: string | null
          sibling_group: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          front: string
          back: string
          card_type: string | null
          sibling_group: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      fsrs_review_logs: {
        Row: {
          id: string
          user_id: string
          season_id: string
          card_id: string
          review_event_id: string
          rating: string
          previous_state: Json | null
          next_state: Json
          reviewed_at: string
          model_version: string
        }
        Insert: Partial<{
          id: string
          user_id: string
          season_id: string
          card_id: string
          review_event_id: string
          rating: string
          previous_state: Json | null
          next_state: Json
          reviewed_at: string
          model_version: string
        }>
        Update: Partial<{
          id: string
          user_id: string
          season_id: string
          card_id: string
          review_event_id: string
          rating: string
          previous_state: Json | null
          next_state: Json
          reviewed_at: string
          model_version: string
        }>
        Relationships: []
      }
      import_runs: {
        Row: {
          id: string
          manifest: Json
          status: string
          stats: Json
          started_at: string
          finished_at: string | null
        }
        Insert: Partial<{
          id: string
          manifest: Json
          status: string
          stats: Json
          started_at: string
          finished_at: string | null
        }>
        Update: Partial<{
          id: string
          manifest: Json
          status: string
          stats: Json
          started_at: string
          finished_at: string | null
        }>
        Relationships: []
      }
      knowledge_nodes: {
        Row: {
          id: string
          unit_id: string
          section_id: string | null
          title: string
          classification: string | null
          core_summary: string | null
          explanation: string | null
          didactic_example: string | null
          keywords: string[]
          approval_status: string | null
          official_element_refs: string[]
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string
          classification: string | null
          core_summary: string | null
          explanation: string | null
          didactic_example: string | null
          keywords: string[]
          approval_status: string | null
          official_element_refs: string[]
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string
          classification: string | null
          core_summary: string | null
          explanation: string | null
          didactic_example: string | null
          keywords: string[]
          approval_status: string | null
          official_element_refs: string[]
          position: number
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      learning_session_items: {
        Row: {
          id: string
          session_id: string
          ordinal: number
          item_type: 'practice' | 'exam_sub'
          item_id: string
          unit_id: string
          section_id: string | null
          stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
          guidance: 'guided' | 'semi_guided' | 'independent'
          served_at: string | null
          submitted_at: string | null
          attempt_id: string | null
          outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
        }
        Insert: Partial<{
          id: string
          session_id: string
          ordinal: number
          item_type: 'practice' | 'exam_sub'
          item_id: string
          unit_id: string
          section_id: string | null
          stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
          guidance: 'guided' | 'semi_guided' | 'independent'
          served_at: string | null
          submitted_at: string | null
          attempt_id: string | null
          outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
        }>
        Update: Partial<{
          id: string
          session_id: string
          ordinal: number
          item_type: 'practice' | 'exam_sub'
          item_id: string
          unit_id: string
          section_id: string | null
          stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
          guidance: 'guided' | 'semi_guided' | 'independent'
          served_at: string | null
          submitted_at: string | null
          attempt_id: string | null
          outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
        }>
        Relationships: []
      }
      learning_sessions: {
        Row: {
          id: string
          user_id: string
          season_id: string
          unit_id: string
          section_id: string | null
          mode: 'understanding' | 'practice' | 'exam'
          stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master' | null
          status: 'active' | 'completed' | 'abandoned' | 'expired'
          cursor: number
          total: number
          policy: Json
          started_at: string
          updated_at: string
          completed_at: string | null
          expires_at: string
        }
        Insert: Partial<{
          id: string
          user_id: string
          season_id: string
          unit_id: string
          section_id: string | null
          mode: 'understanding' | 'practice' | 'exam'
          stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master' | null
          status: 'active' | 'completed' | 'abandoned' | 'expired'
          cursor: number
          total: number
          policy: Json
          started_at: string
          updated_at: string
          completed_at: string | null
          expires_at: string
        }>
        Update: Partial<{
          id: string
          user_id: string
          season_id: string
          unit_id: string
          section_id: string | null
          mode: 'understanding' | 'practice' | 'exam'
          stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master' | null
          status: 'active' | 'completed' | 'abandoned' | 'expired'
          cursor: number
          total: number
          policy: Json
          started_at: string
          updated_at: string
          completed_at: string | null
          expires_at: string
        }>
        Relationships: []
      }
      lesson_stages: {
        Row: {
          id: string
          unit_id: string
          section_id: string | null
          stage_type: string
          title: string
          goal: string
          display_mode: string
          position: number
          is_enabled: boolean
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          stage_type: string
          title: string
          goal: string
          display_mode: string
          position: number
          is_enabled: boolean
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          stage_type: string
          title: string
          goal: string
          display_mode: string
          position: number
          is_enabled: boolean
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      lesson_blocks: {
        Row: {
          id: string
          unit_id: string
          section_id: string | null
          stage_id: string | null
          kind: 'narrative' | 'memorization' | 'introduction' | 'methodology'
          title: string | null
          element_type: string
          pedagogical_focus: string
          metadata: Json
          origin_source: string
          origin_ref: string | null
          verbatim_locked: boolean
          body: string
          emphasis: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          stage_id: string | null
          kind: 'narrative' | 'memorization' | 'introduction' | 'methodology'
          title: string | null
          element_type: string
          pedagogical_focus: string
          metadata: Json
          origin_source: string
          origin_ref: string | null
          verbatim_locked: boolean
          body: string
          emphasis: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          stage_id: string | null
          kind: 'narrative' | 'memorization' | 'introduction' | 'methodology'
          title: string | null
          element_type: string
          pedagogical_focus: string
          metadata: Json
          origin_source: string
          origin_ref: string | null
          verbatim_locked: boolean
          body: string
          emphasis: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      memorization_summaries: {
        Row: {
          id: string
          unit_id: string
          section_id: string | null
          title: string | null
          is_official_conceptual: boolean
          hidden_phrases: string[]
          body: string
          emphasis: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          show_in_lesson: boolean
          show_in_memorize: boolean
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string | null
          is_official_conceptual: boolean
          hidden_phrases: string[]
          body: string
          emphasis: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          show_in_lesson: boolean
          show_in_memorize: boolean
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          section_id: string | null
          title: string | null
          is_official_conceptual: boolean
          hidden_phrases: string[]
          body: string
          emphasis: Json
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          show_in_lesson: boolean
          show_in_memorize: boolean
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      mindmap_nodes: {
        Row: {
          id: string
          mindmap_id: string
          parent_id: string | null
          title: string
          summary_content: string | null
          memorization_id: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          mindmap_id: string
          parent_id: string | null
          title: string
          summary_content: string | null
          memorization_id: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          mindmap_id: string
          parent_id: string | null
          title: string
          summary_content: string | null
          memorization_id: string | null
          node_ids: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      mindmaps: {
        Row: {
          id: string
          unit_id: string
          title: string
          map_type: string | null
          root_title: string
          official_alignment: string | null
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          title: string
          map_type: string | null
          root_title: string
          official_alignment: string | null
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          title: string
          map_type: string | null
          root_title: string
          official_alignment: string | null
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      official_elements: {
        Row: {
          id: string
          unit_id: string
          title: string
          verification: Json
          position: number
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          title: string
          verification: Json
          position: number
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          title: string
          verification: Json
          position: number
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      orders: {
        Row: {
          id: string
          reference: string
          user_id: string
          season_id: string
          plan_id: string
          payment_method: 'ccp' | 'baridimob' | 'cod'
          status: 'awaiting_payment' | 'pending_review' | 'approved' | 'rejected' | 'cancelled'
          amount_dzd: number
          delivery_fee_dzd: number
          contract_version: string
          contract_accepted_at: string
          reviewed_by: string | null
          reviewed_at: string | null
          rejection_reason: string | null
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          reference: string
          user_id: string
          season_id: string
          plan_id: string
          payment_method: 'ccp' | 'baridimob' | 'cod'
          status: 'awaiting_payment' | 'pending_review' | 'approved' | 'rejected' | 'cancelled'
          amount_dzd: number
          delivery_fee_dzd: number
          contract_version: string
          contract_accepted_at: string
          reviewed_by: string | null
          reviewed_at: string | null
          rejection_reason: string | null
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          reference: string
          user_id: string
          season_id: string
          plan_id: string
          payment_method: 'ccp' | 'baridimob' | 'cod'
          status: 'awaiting_payment' | 'pending_review' | 'approved' | 'rejected' | 'cancelled'
          amount_dzd: number
          delivery_fee_dzd: number
          contract_version: string
          contract_accepted_at: string
          reviewed_by: string | null
          reviewed_at: string | null
          rejection_reason: string | null
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      plans: {
        Row: {
          id: string
          season_id: string
          name_ar: string
          price_dzd: number
          delivery_fee_dzd: number
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          season_id: string
          name_ar: string
          price_dzd: number
          delivery_fee_dzd: number
          is_active: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          season_id: string
          name_ar: string
          price_dzd: number
          delivery_fee_dzd: number
          is_active: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      practice_answer_keys: {
        Row: {
          practice_id: string
          correct_choice_ids: string[]
          model_answer: string | null
          answer_spec: Json | null
          self_check_criteria: string[]
          explanation: string
          distractor_rationales: Json
          updated_at: string
        }
        Insert: Partial<{
          practice_id: string
          correct_choice_ids: string[]
          model_answer: string | null
          answer_spec: Json | null
          self_check_criteria: string[]
          explanation: string
          distractor_rationales: Json
          updated_at: string
        }>
        Update: Partial<{
          practice_id: string
          correct_choice_ids: string[]
          model_answer: string | null
          answer_spec: Json | null
          self_check_criteria: string[]
          explanation: string
          distractor_rationales: Json
          updated_at: string
        }>
        Relationships: []
      }
      practice_attempts: {
        Row: {
          id: string
          user_id: string
          season_id: string
          practice_item_id: string
          unit_id: string
          selected_choice_ids: string[]
          student_answer: string | null
          is_correct: boolean | null
          session_id: string | null
          model_answer_revealed_at: string | null
          self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired' | null
          idempotency_key: string
          created_at: string
        }
        Insert: Partial<{
          id: string
          user_id: string
          season_id: string
          practice_item_id: string
          unit_id: string
          selected_choice_ids: string[]
          student_answer: string | null
          is_correct: boolean | null
          session_id: string | null
          model_answer_revealed_at: string | null
          self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired' | null
          idempotency_key: string
          created_at: string
        }>
        Update: Partial<{
          id: string
          user_id: string
          season_id: string
          practice_item_id: string
          unit_id: string
          selected_choice_ids: string[]
          student_answer: string | null
          is_correct: boolean | null
          session_id: string | null
          model_answer_revealed_at: string | null
          self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired' | null
          idempotency_key: string
          created_at: string
        }>
        Relationships: []
      }
      practice_choices: {
        Row: {
          practice_id: string
          choice_id: string
          body: string
          position: number
        }
        Insert: Partial<{
          practice_id: string
          choice_id: string
          body: string
          position: number
        }>
        Update: Partial<{
          practice_id: string
          choice_id: string
          body: string
          position: number
        }>
        Relationships: []
      }
      practice_items: {
        Row: {
          id: string
          unit_id: string
          kind: 'practice' | 'comprehension' | 'drill'
          skill: string | null
          prompt: string
          primary_node_id: string | null
          secondary_node_ids: string[]
          text_id: string | null
          difficulty: number
          counts_for_mastery: boolean
          selection_mode: string
          interaction_data: Json | null
          source: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          kind: 'practice' | 'comprehension' | 'drill'
          skill: string | null
          prompt: string
          primary_node_id: string | null
          secondary_node_ids: string[]
          text_id: string | null
          difficulty: number
          counts_for_mastery: boolean
          selection_mode: string
          interaction_data: Json | null
          source: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          kind: 'practice' | 'comprehension' | 'drill'
          skill: string | null
          prompt: string
          primary_node_id: string | null
          secondary_node_ids: string[]
          text_id: string | null
          difficulty: number
          counts_for_mastery: boolean
          selection_mode: string
          interaction_data: Json | null
          source: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string | null
          avatar_url: string | null
          review_daily_new_limit: number | null
          review_daily_max_cards: number | null
          is_suspended: boolean
          suspended_reason: string | null
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          email: string
          full_name: string | null
          avatar_url: string | null
          review_daily_new_limit: number | null
          review_daily_max_cards: number | null
          is_suspended: boolean
          suspended_reason: string | null
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          email: string
          full_name: string | null
          avatar_url: string | null
          review_daily_new_limit: number | null
          review_daily_max_cards: number | null
          is_suspended: boolean
          suspended_reason: string | null
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      registered_devices: {
        Row: {
          id: string
          user_id: string
          label: string
          user_agent: string | null
          last_seen_at: string
          created_at: string
          revoked_at: string | null
          auth_session_id: string | null
        }
        Insert: Partial<{
          id: string
          user_id: string
          label: string
          user_agent: string | null
          last_seen_at: string
          created_at: string
          revoked_at: string | null
          auth_session_id: string | null
        }>
        Update: Partial<{
          id: string
          user_id: string
          label: string
          user_agent: string | null
          last_seen_at: string
          created_at: string
          revoked_at: string | null
          auth_session_id: string | null
        }>
        Relationships: []
      }
      religious_texts: {
        Row: {
          id: string
          unit_id: string
          kind: 'quran' | 'hadith' | 'athar' | 'figh_text' | 'historical_document'
          body: string
          reference: string | null
          surah: string | null
          ayah: string | null
          source_kind: string
          usage: string[]
          primary_node_id: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          kind: 'quran' | 'hadith' | 'athar' | 'figh_text' | 'historical_document'
          body: string
          reference: string | null
          surah: string | null
          ayah: string | null
          source_kind: string
          usage: string[]
          primary_node_id: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          kind: 'quran' | 'hadith' | 'athar' | 'figh_text' | 'historical_document'
          body: string
          reference: string | null
          surah: string | null
          ayah: string | null
          source_kind: string
          usage: string[]
          primary_node_id: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      seasons: {
        Row: {
          id: string
          slug: string
          name_ar: string
          starts_on: string
          ends_on: string
          is_active: boolean
          enrollment_open: boolean
          message_ar: string | null
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          slug: string
          name_ar: string
          starts_on: string
          ends_on: string
          is_active: boolean
          enrollment_open: boolean
          message_ar: string | null
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          slug: string
          name_ar: string
          starts_on: string
          ends_on: string
          is_active: boolean
          enrollment_open: boolean
          message_ar: string | null
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      subscriptions: {
        Row: {
          id: string
          user_id: string
          season_id: string
          plan_id: string | null
          source: 'ccp' | 'baridimob' | 'cod' | 'voucher' | 'promo' | 'manual'
          voucher_id: string | null
          order_id: string | null
          starts_at: string
          ends_at: string
          is_active: boolean
          contract_version: string | null
          contract_accepted_at: string | null
          created_at: string
        }
        Insert: Partial<{
          id: string
          user_id: string
          season_id: string
          plan_id: string | null
          source: 'ccp' | 'baridimob' | 'cod' | 'voucher' | 'promo' | 'manual'
          voucher_id: string | null
          order_id: string | null
          starts_at: string
          ends_at: string
          is_active: boolean
          contract_version: string | null
          contract_accepted_at: string | null
          created_at: string
        }>
        Update: Partial<{
          id: string
          user_id: string
          season_id: string
          plan_id: string | null
          source: 'ccp' | 'baridimob' | 'cod' | 'voucher' | 'promo' | 'manual'
          voucher_id: string | null
          order_id: string | null
          starts_at: string
          ends_at: string
          is_active: boolean
          contract_version: string | null
          contract_accepted_at: string | null
          created_at: string
        }>
        Relationships: []
      }
      unit_benefits: {
        Row: {
          id: string
          unit_id: string
          title: string
          body: string
          keywords: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          title: string
          body: string
          keywords: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          title: string
          body: string
          keywords: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      unit_rules: {
        Row: {
          id: string
          unit_id: string
          title: string
          body: string
          keywords: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          title: string
          body: string
          keywords: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          title: string
          body: string
          keywords: string[]
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      unit_sections: {
        Row: {
          id: string
          unit_id: string
          title: string
          intro: string | null
          learning_objective: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          unit_id: string
          title: string
          intro: string | null
          learning_objective: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          unit_id: string
          title: string
          intro: string | null
          learning_objective: string | null
          position: number
          status: 'draft' | 'in_review' | 'published' | 'archived'
          is_deleted: boolean
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      units: {
        Row: {
          id: string
          slug: string
          app_number: number
          title_ar: string
          subtitle_ar: string | null
          learning_objective: string | null
          video_url: string | null
          unit_archetype: string
          scope_in: Json
          scope_out: Json
          cross_unit_links: Json
          performance_indicators: Json
          official_unit_numbers: number[]
          estimated_minutes: number | null
          is_free: boolean
          status: 'draft' | 'in_review' | 'published' | 'archived'
          position: number
          is_deleted: boolean
          published_at: string | null
          created_by: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          slug: string
          app_number: number
          title_ar: string
          subtitle_ar: string | null
          learning_objective: string | null
          video_url: string | null
          unit_archetype: string
          scope_in: Json
          scope_out: Json
          cross_unit_links: Json
          performance_indicators: Json
          official_unit_numbers: number[]
          estimated_minutes: number | null
          is_free: boolean
          status: 'draft' | 'in_review' | 'published' | 'archived'
          position: number
          is_deleted: boolean
          published_at: string | null
          created_by: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          slug: string
          app_number: number
          title_ar: string
          subtitle_ar: string | null
          learning_objective: string | null
          video_url: string | null
          unit_archetype: string
          scope_in: Json
          scope_out: Json
          cross_unit_links: Json
          performance_indicators: Json
          official_unit_numbers: number[]
          estimated_minutes: number | null
          is_free: boolean
          status: 'draft' | 'in_review' | 'published' | 'archived'
          position: number
          is_deleted: boolean
          published_at: string | null
          created_by: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      user_card_states: {
        Row: {
          user_id: string
          season_id: string
          card_id: string
          unit_id: string
          state: Json
          due_at: string
          last_review_at: string | null
          reps: number
          lapses: number
          stability: number
          difficulty: number
          fsrs_model_version: string
          introduced_on: string
          updated_at: string
        }
        Insert: Partial<{
          user_id: string
          season_id: string
          card_id: string
          unit_id: string
          state: Json
          due_at: string
          last_review_at: string | null
          reps: number
          lapses: number
          stability: number
          difficulty: number
          fsrs_model_version: string
          introduced_on: string
          updated_at: string
        }>
        Update: Partial<{
          user_id: string
          season_id: string
          card_id: string
          unit_id: string
          state: Json
          due_at: string
          last_review_at: string | null
          reps: number
          lapses: number
          stability: number
          difficulty: number
          fsrs_model_version: string
          introduced_on: string
          updated_at: string
        }>
        Relationships: []
      }
      user_section_progress: {
        Row: {
          user_id: string
          season_id: string
          unit_id: string
          section_id: string
          completed_at: string
        }
        Insert: Partial<{
          user_id: string
          season_id: string
          unit_id: string
          section_id: string
          completed_at: string
        }>
        Update: Partial<{
          user_id: string
          season_id: string
          unit_id: string
          section_id: string
          completed_at: string
        }>
        Relationships: []
      }
      user_unit_progress: {
        Row: {
          user_id: string
          season_id: string
          unit_id: string
          last_tab: 'lesson' | 'review' | 'practice' | 'exam'
          last_item_id: string | null
          reading_completed_at: string | null
          last_seen_at: string
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          user_id: string
          season_id: string
          unit_id: string
          last_tab: 'lesson' | 'review' | 'practice' | 'exam'
          last_item_id: string | null
          reading_completed_at: string | null
          last_seen_at: string
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          user_id: string
          season_id: string
          unit_id: string
          last_tab: 'lesson' | 'review' | 'practice' | 'exam'
          last_item_id: string | null
          reading_completed_at: string | null
          last_seen_at: string
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
      voucher_batches: {
        Row: {
          id: string
          label: string
          purpose: string
          quantity: number
          created_by: string
          created_at: string
        }
        Insert: Partial<{
          id: string
          label: string
          purpose: string
          quantity: number
          created_by: string
          created_at: string
        }>
        Update: Partial<{
          id: string
          label: string
          purpose: string
          quantity: number
          created_by: string
          created_at: string
        }>
        Relationships: []
      }
      voucher_redemptions: {
        Row: {
          id: string
          voucher_id: string
          user_id: string
          season_id: string
          subscription_id: string | null
          redeemed_at: string
          ip_hash: string | null
        }
        Insert: Partial<{
          id: string
          voucher_id: string
          user_id: string
          season_id: string
          subscription_id: string | null
          redeemed_at: string
          ip_hash: string | null
        }>
        Update: Partial<{
          id: string
          voucher_id: string
          user_id: string
          season_id: string
          subscription_id: string | null
          redeemed_at: string
          ip_hash: string | null
        }>
        Relationships: []
      }
      vouchers: {
        Row: {
          id: string
          batch_id: string | null
          order_id: string | null
          code_hash: string
          code_encrypted: string | null
          encryption_key_version: string | null
          status: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked'
          purchased_by: string | null
          redeemed_by: string | null
          redeemed_at: string | null
          reserved_at: string | null
          revoked_at: string | null
          revoke_reason: string | null
          created_at: string
          updated_at: string
        }
        Insert: Partial<{
          id: string
          batch_id: string | null
          order_id: string | null
          code_hash: string
          code_encrypted: string | null
          encryption_key_version: string | null
          status: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked'
          purchased_by: string | null
          redeemed_by: string | null
          redeemed_at: string | null
          reserved_at: string | null
          revoked_at: string | null
          revoke_reason: string | null
          created_at: string
          updated_at: string
        }>
        Update: Partial<{
          id: string
          batch_id: string | null
          order_id: string | null
          code_hash: string
          code_encrypted: string | null
          encryption_key_version: string | null
          status: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked'
          purchased_by: string | null
          redeemed_by: string | null
          redeemed_at: string | null
          reserved_at: string | null
          revoked_at: string | null
          revoke_reason: string | null
          created_at: string
          updated_at: string
        }>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      start_learning_session: {
        Args: {
p_unit_id: string
p_mode: 'understanding' | 'practice' | 'exam'
p_stage?: 'understand' | 'memorize' | 'recall' | 'answer' | 'master' | null
p_section_id?: string | null
p_retry_wrong?: boolean
        }
        Returns: Json
      }
      session_payload: {
        Args: {
p_session_id: string
        }
        Returns: Json
      }
      advance_learning_session: {
        Args: {
p_session_id: string
p_outcome?: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
        }
        Returns: Json
      }
      close_learning_session: {
        Args: {
p_session_id: string
p_status?: 'active' | 'completed' | 'abandoned' | 'expired'
        }
        Returns: Json
      }
      submit_session_practice_answer: {
        Args: {
p_session_id: string
p_item_id: string
p_selected_choice_ids: string[]
p_student_answer: string
p_idempotency_key: string
        }
        Returns: Json
      }
      submit_session_exam_attempt: {
        Args: {
p_session_id: string
p_item_id: string
p_student_answer: string
p_confirmed_on_paper: boolean
p_idempotency_key: string
        }
        Returns: Json
      }
      reveal_session_answer: {
        Args: {
p_attempt_id: string
        }
        Returns: Json
      }
      assess_session_answer: {
        Args: {
p_attempt_id: string
p_assessment: 'precise' | 'incomplete' | 'needs_review'
        }
        Returns: Json
      }
      current_device_ok: {
        Args: Record<string, never>
        Returns: boolean
      }
      record_content_report: {
        Args: {
p_unit_id?: string | null
p_tab?: 'lesson' | 'review' | 'practice' | 'exam' | null
p_item_id?: string | null
p_kind: 'scientific' | 'quran_hadith' | 'linguistic' | 'question_answer' | 'technical' | 'suggestion'
p_message: string
        }
        Returns: Json
      }
      record_fsrs_review_admin: {
        Args: {
p_user_id: string
p_card_id: string
p_rating: string
p_review_event_id: string
p_previous_state: Json
p_next_state: Json
p_due_at: string
p_log: Json
p_model_version: string
p_new_card_limit: number
        }
        Returns: Json
      }
      rate_limit_reset: {
        Args: {
p_action?: string | null
        }
        Returns: number
      }
      admin_coverage_board: {
        Args: Record<string, never>
        Returns: Json
      }
      cms_save_knowledge_node: {
        Args: {
p_unit_id: string
p_id: string
p_values: Json
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_save_official_element: {
        Args: {
p_unit_id: string
p_id: string
p_values: Json
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_delete_official_element: {
        Args: {
p_id: string
        }
        Returns: Json
      }
      cms_update_section_objective: {
        Args: {
p_section_id: string
p_learning_objective: string
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      activate_order_voucher: {
        Args: {
p_order_id: string
        }
        Returns: Json
      }
      approve_payment_order: {
        Args: {
p_order_id: string
p_code_hash: string
p_code_encrypted: string
p_key_version: string
        }
        Returns: Json
      }
      assess_exam_attempt: {
        Args: {
p_attempt_id: string
p_assessment: 'precise' | 'incomplete' | 'needs_review'
        }
        Returns: Json
      }
      assess_practice_attempt: {
        Args: {
p_attempt_id: string
p_assessment: 'precise' | 'incomplete' | 'needs_review'
        }
        Returns: Json
      }
      create_payment_order: {
        Args: {p_method:'cod'|'ccp'|'baridimob'; p_reference:string; p_contract_version:string; p_full_name?:string;p_phone?:string;p_wilaya?:string;p_commune?:string;p_delivery_type?:string;p_address?:string}
        Returns: Json
      }
      replace_yalidine_delivery_rates: {
        Args: { p_wilayas: Json; p_rows: Json }
        Returns: number
      }
      create_voucher_batch: {
        Args: {p_label:string;p_purpose:string;p_printed:boolean;p_vouchers:Json}
        Returns: Json
      }
      cancel_unpaid_order: {
        Args: {
p_order_id: string
        }
        Returns: Json
      }
      cms_create_unit: {
        Args: {
p_id: string
p_app_number: number
p_title: string
p_subtitle: string | null
p_official_unit_numbers: number[]
p_is_free: boolean
        }
        Returns: Json
      }
      cms_delete_content: {
        Args: {
p_entity: string
p_id: string
        }
        Returns: Json
      }
      cms_publish_unit_drafts: {
        Args: {
p_unit_id: string
        }
        Returns: Json
      }
      cms_reorder_entities: {
        Args: {
p_unit_id: string
p_entity: string
p_ordered_ids: string[]
        }
        Returns: Json
      }
      cms_restore_revision: {
        Args: {
p_revision_id: string
        }
        Returns: Json
      }
      cms_save_content: {
        Args: {
p_entity: string
p_unit_id: string
p_id: string
p_is_new: boolean
p_values: Json
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_save_exam: {
        Args: {
p_unit_id: string
p_id: string
p_is_new: boolean
p_values: Json
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_save_mindmap_meta: {
        Args: {
p_unit_id: string
p_title: string
p_root_title: string
p_map_type: string | null
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_save_practice: {
        Args: {
p_unit_id: string
p_id: string
p_is_new: boolean
p_values: Json
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_set_item_visibility: {
        Args: {
p_entity: string
p_id: string
p_scope?: string
p_visible?: boolean
        }
        Returns: Json
      }
      cms_update_unit_meta: {
        Args: {
p_unit_id: string
p_title: string
p_subtitle: string | null
p_learning_objective: string | null
p_update_learning_objective: boolean
p_official_unit_numbers: number[]
p_update_official_numbers: boolean
p_is_free: boolean
p_status: 'draft' | 'in_review' | 'published' | 'archived'
p_position: number
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      cms_set_unit_video: {
        Args: {
p_unit_id: string
p_video_url?: string | null
        }
        Returns: Json
      }
      cms_update_unit_pedagogy: {
        Args: {
p_unit_id: string
p_unit_archetype: string
p_scope_in?: Json | null
p_scope_out?: Json | null
p_cross_unit_links?: Json | null
p_performance_indicators?: Json | null
p_expected_updated_at?: string | null
        }
        Returns: Json
      }
      confirm_cod_delivery: {
        Args: {
p_order_id: string
        }
        Returns: Json
      }
      confirm_cod_return: {
        Args: {
p_order_id: string
p_reason: string
        }
        Returns: Json
      }
      order_voucher_inventory: {
        Args: Record<string,never>
        Returns: {id:string;order_id:string|null;status:Database['public']['Enums']['voucher_status']}[]
      }
      get_my_orders_voucher_status: {
        Args: {
        }
        Returns: Json
      }
      get_purchased_order_voucher: {
        Args: {
p_order_id: string
        }
        Returns: Json
      }
      has_aal2: {
        Args: {
        }
        Returns: boolean
      }
      record_exam_attempt: {
        Args: {
p_sub_question_id: string
p_student_answer: string
p_idempotency_key: string
        }
        Returns: Json
      }
      record_fsrs_review: {
        Args: {
p_card_id: string
p_rating: string
p_review_event_id: string
p_state: Json
p_due_at: unknown
p_log: Json
p_model_version: string
        }
        Returns: Json
      }
      redeem_voucher: {
        Args: {
p_code_hash: string
p_ip_hash?: string
        }
        Returns: Json
      }
      reject_payment_order: {
        Args: {
p_order_id: string
p_reason: string
        }
        Returns: Json
      }
      reserve_cod_voucher: {
        Args: {
p_order_id: string
p_voucher_id: string
        }
        Returns: Json
      }
      reveal_exam_model_answer: {
        Args: {
p_attempt_id: string
        }
        Returns: Json
      }
      submit_payment_receipt: {
        Args: {
p_order_id: string
p_receipt_path: string
p_receipt_mime?: string
p_transaction_ref?: string
p_transaction_at?: string
p_receipt_sha256?: string
        }
        Returns: Json
      }
      submit_practice_attempt: {
        Args: {
p_practice_id: string
p_choice_ids: string[]
p_student_answer: string
p_idempotency_key: string
        }
        Returns: Json
      }
      touch_unit_progress: {
        Args: {
p_unit_id: string
p_tab: 'lesson' | 'review' | 'practice' | 'exam'
p_item_id?: string
        }
        Returns: Json
      }
      update_my_review_settings: {
        Args: {
p_daily_new: number
p_daily_max: number
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: 'owner' | 'admin' | 'order_manager'
      content_status: 'draft' | 'in_review' | 'published' | 'archived'
      exam_question_kind: 'bac' | 'suggested' | 'extraction'
      guidance_level: 'guided' | 'semi_guided' | 'independent'
      lesson_block_kind: 'narrative' | 'memorization' | 'introduction' | 'methodology'
      order_status: 'awaiting_payment' | 'pending_review' | 'approved' | 'rejected' | 'cancelled'
      payment_method: 'ccp' | 'baridimob' | 'cod'
      practice_kind: 'practice' | 'comprehension' | 'drill'
      religious_text_kind: 'quran' | 'hadith' | 'athar' | 'figh_text' | 'historical_document'
      report_kind: 'scientific' | 'quran_hadith' | 'linguistic' | 'question_answer' | 'technical' | 'suggestion'
      report_status: 'new' | 'reviewing' | 'fixed' | 'rejected'
      self_assessment: 'precise' | 'incomplete' | 'needs_review'
      session_item_type: 'practice' | 'exam_sub'
      session_mode: 'understanding' | 'practice' | 'exam'
      session_outcome: 'pending' | 'correct' | 'incorrect' | 'not_scored' | 'self_assessed' | 'skipped'
      session_stage: 'understand' | 'memorize' | 'recall' | 'answer' | 'master'
      session_status: 'active' | 'completed' | 'abandoned' | 'expired'
      shipment_status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'returned'
      subscription_source: 'ccp' | 'baridimob' | 'cod' | 'voucher' | 'promo' | 'manual'
      unit_tab: 'lesson' | 'review' | 'practice' | 'exam'
      voucher_status: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked'
    }
    CompositeTypes: Record<string, never>
  }
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update']
