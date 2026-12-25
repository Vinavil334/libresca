export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      authors: {
        Row: {
          alternate_names: string[];
          created_at: string;
          created_by: string | null;
          id: string;
          merged_into: string | null;
          name: string;
          sort_name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          alternate_names?: string[];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          merged_into?: string | null;
          name: string;
          sort_name: string;
          updated_at?: string;
        };
        Update: {
          alternate_names?: string[];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          merged_into?: string | null;
          name?: string;
          sort_name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'authors_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'authors_merged_into_fkey';
            columns: ['merged_into'];
            isOneToOne: false;
            referencedRelation: 'authors';
            referencedColumns: ['id'];
          },
        ];
      };
      contributors: {
        Row: {
          edition_id: string;
          id: string;
          name: string;
          position: number;
          role: Database['public']['Enums']['contributor_role'];
        };
        ComputedFields: never;
        Insert: {
          edition_id: string;
          id?: string;
          name: string;
          position?: number;
          role: Database['public']['Enums']['contributor_role'];
        };
        Update: {
          edition_id?: string;
          id?: string;
          name?: string;
          position?: number;
          role?: Database['public']['Enums']['contributor_role'];
        };
        Relationships: [
          {
            foreignKeyName: 'contributors_edition_id_fkey';
            columns: ['edition_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id'];
          },
        ];
      };
      copies: {
        Row: {
          acquired_on: string | null;
          created_at: string;
          edition_id: string;
          id: string;
          is_lendable: boolean;
          notes: string | null;
          owner_id: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          acquired_on?: string | null;
          created_at?: string;
          edition_id: string;
          id?: string;
          is_lendable?: boolean;
          notes?: string | null;
          owner_id?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          acquired_on?: string | null;
          created_at?: string;
          edition_id?: string;
          id?: string;
          is_lendable?: boolean;
          notes?: string | null;
          owner_id?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'copies_edition_id_fkey';
            columns: ['edition_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'copies_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      editions: {
        Row: {
          cover_id: string | null;
          cover_path: string | null;
          cover_source: Database['public']['Enums']['cover_source'] | null;
          created_at: string;
          created_by: string | null;
          field_sources: NonNullable<Json>;
          format: Database['public']['Enums']['edition_format'] | null;
          id: string;
          isbn13: string | null;
          language: string | null;
          metadata_status: Database['public']['Enums']['metadata_status'];
          page_count: number | null;
          published_year: number | null;
          publisher: string | null;
          title: string;
          updated_at: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          cover_id?: string | null;
          cover_path?: string | null;
          cover_source?: Database['public']['Enums']['cover_source'] | null;
          created_at?: string;
          created_by?: string | null;
          field_sources?: NonNullable<Json>;
          format?: Database['public']['Enums']['edition_format'] | null;
          id?: string;
          isbn13?: string | null;
          language?: string | null;
          metadata_status?: Database['public']['Enums']['metadata_status'];
          page_count?: number | null;
          published_year?: number | null;
          publisher?: string | null;
          title: string;
          updated_at?: string;
          work_id: string;
        };
        Update: {
          cover_id?: string | null;
          cover_path?: string | null;
          cover_source?: Database['public']['Enums']['cover_source'] | null;
          created_at?: string;
          created_by?: string | null;
          field_sources?: NonNullable<Json>;
          format?: Database['public']['Enums']['edition_format'] | null;
          id?: string;
          isbn13?: string | null;
          language?: string | null;
          metadata_status?: Database['public']['Enums']['metadata_status'];
          page_count?: number | null;
          published_year?: number | null;
          publisher?: string | null;
          title?: string;
          updated_at?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'editions_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'editions_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      external_ids: {
        Row: {
          author_id: string | null;
          created_at: string;
          edition_id: string | null;
          id: string;
          raw: Json | null;
          source: Database['public']['Enums']['metadata_source'];
          value: string;
          work_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          created_at?: string;
          edition_id?: string | null;
          id?: string;
          raw?: Json | null;
          source: Database['public']['Enums']['metadata_source'];
          value: string;
          work_id?: string | null;
        };
        Update: {
          author_id?: string | null;
          created_at?: string;
          edition_id?: string | null;
          id?: string;
          raw?: Json | null;
          source?: Database['public']['Enums']['metadata_source'];
          value?: string;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'external_ids_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'authors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'external_ids_edition_id_fkey';
            columns: ['edition_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'external_ids_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      friendships: {
        Row: {
          created_at: string;
          requested_by: string;
          status: Database['public']['Enums']['friendship_status'];
          updated_at: string;
          user_high: string;
          user_low: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          requested_by: string;
          status?: Database['public']['Enums']['friendship_status'];
          updated_at?: string;
          user_high: string;
          user_low: string;
        };
        Update: {
          created_at?: string;
          requested_by?: string;
          status?: Database['public']['Enums']['friendship_status'];
          updated_at?: string;
          user_high?: string;
          user_low?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'friendships_requested_by_fkey';
            columns: ['requested_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'friendships_user_high_fkey';
            columns: ['user_high'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'friendships_user_low_fkey';
            columns: ['user_low'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      import_jobs: {
        Row: {
          created_at: string;
          google_calls: number;
          google_day: string | null;
          id: string;
          source: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          google_calls?: number;
          google_day?: string | null;
          id?: string;
          source: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          google_calls?: number;
          google_day?: string | null;
          id?: string;
          source?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'import_jobs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      import_rows: {
        Row: {
          candidates: Json | null;
          created_at: string;
          id: string;
          job_id: string;
          line: number;
          note: string | null;
          raw: NonNullable<Json>;
          source_key: string;
          status: string;
          updated_at: string;
          work_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          candidates?: Json | null;
          created_at?: string;
          id?: string;
          job_id: string;
          line: number;
          note?: string | null;
          raw: NonNullable<Json>;
          source_key: string;
          status?: string;
          updated_at?: string;
          work_id?: string | null;
        };
        Update: {
          candidates?: Json | null;
          created_at?: string;
          id?: string;
          job_id?: string;
          line?: number;
          note?: string | null;
          raw?: NonNullable<Json>;
          source_key?: string;
          status?: string;
          updated_at?: string;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'import_rows_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'import_jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'import_rows_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      invites: {
        Row: {
          code: string;
          created_at: string;
          created_by: string;
          expires_at: string;
          used_at: string | null;
          used_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by: string;
          expires_at?: string;
          used_at?: string | null;
          used_by?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string;
          expires_at?: string;
          used_at?: string | null;
          used_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'invites_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invites_used_by_fkey';
            columns: ['used_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      loans: {
        Row: {
          borrower_id: string | null;
          borrower_name: string | null;
          calm_notified_at: string | null;
          copy_id: string;
          created_at: string;
          due_on: string | null;
          id: string;
          lender_id: string;
          lent_on: string | null;
          note: string | null;
          reminded_at: string | null;
          requested_at: string | null;
          returned_on: string | null;
          status: Database['public']['Enums']['loan_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          borrower_id?: string | null;
          borrower_name?: string | null;
          calm_notified_at?: string | null;
          copy_id: string;
          created_at?: string;
          due_on?: string | null;
          id?: string;
          lender_id: string;
          lent_on?: string | null;
          note?: string | null;
          reminded_at?: string | null;
          requested_at?: string | null;
          returned_on?: string | null;
          status: Database['public']['Enums']['loan_status'];
          updated_at?: string;
        };
        Update: {
          borrower_id?: string | null;
          borrower_name?: string | null;
          calm_notified_at?: string | null;
          copy_id?: string;
          created_at?: string;
          due_on?: string | null;
          id?: string;
          lender_id?: string;
          lent_on?: string | null;
          note?: string | null;
          reminded_at?: string | null;
          requested_at?: string | null;
          returned_on?: string | null;
          status?: Database['public']['Enums']['loan_status'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'loans_borrower_id_fkey';
            columns: ['borrower_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loans_copy_id_fkey';
            columns: ['copy_id'];
            isOneToOne: false;
            referencedRelation: 'copies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loans_lender_id_fkey';
            columns: ['lender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          created_at: string;
          id: string;
          kind: Database['public']['Enums']['notification_kind'];
          loan_id: string | null;
          seen_at: string | null;
          spore_id: string | null;
          user_id: string;
          work_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          kind: Database['public']['Enums']['notification_kind'];
          loan_id?: string | null;
          seen_at?: string | null;
          spore_id?: string | null;
          user_id: string;
          work_id?: string | null;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database['public']['Enums']['notification_kind'];
          loan_id?: string | null;
          seen_at?: string | null;
          spore_id?: string | null;
          user_id?: string;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_loan_id_fkey';
            columns: ['loan_id'];
            isOneToOne: false;
            referencedRelation: 'loans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_spore_id_fkey';
            columns: ['spore_id'];
            isOneToOne: false;
            referencedRelation: 'spores';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_creature: string | null;
          created_at: string;
          default_visibility: Database['public']['Enums']['visibility'];
          display_name: string;
          handle: string | null;
          helps_friend_recommendations: boolean;
          id: string;
          locale: string;
          status: Database['public']['Enums']['profile_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_creature?: string | null;
          created_at?: string;
          default_visibility?: Database['public']['Enums']['visibility'];
          display_name: string;
          handle?: string | null;
          helps_friend_recommendations?: boolean;
          id: string;
          locale?: string;
          status?: Database['public']['Enums']['profile_status'];
          updated_at?: string;
        };
        Update: {
          avatar_creature?: string | null;
          created_at?: string;
          default_visibility?: Database['public']['Enums']['visibility'];
          display_name?: string;
          handle?: string | null;
          helps_friend_recommendations?: boolean;
          id?: string;
          locale?: string;
          status?: Database['public']['Enums']['profile_status'];
          updated_at?: string;
        };
        Relationships: [];
      };
      readings: {
        Row: {
          created_at: string;
          edition_id: string | null;
          finished_on: string | null;
          id: string;
          rating_quarter: number | null;
          review: string | null;
          started_on: string | null;
          status: Database['public']['Enums']['reading_status'];
          updated_at: string;
          user_id: string;
          visibility: Database['public']['Enums']['visibility'];
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          edition_id?: string | null;
          finished_on?: string | null;
          id?: string;
          rating_quarter?: number | null;
          review?: string | null;
          started_on?: string | null;
          status: Database['public']['Enums']['reading_status'];
          updated_at?: string;
          user_id?: string;
          visibility?: Database['public']['Enums']['visibility'];
          work_id: string;
        };
        Update: {
          created_at?: string;
          edition_id?: string | null;
          finished_on?: string | null;
          id?: string;
          rating_quarter?: number | null;
          review?: string | null;
          started_on?: string | null;
          status?: Database['public']['Enums']['reading_status'];
          updated_at?: string;
          user_id?: string;
          visibility?: Database['public']['Enums']['visibility'];
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'readings_edition_id_fkey';
            columns: ['edition_id'];
            isOneToOne: false;
            referencedRelation: 'editions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'readings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'readings_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      reco_candidates: {
        Row: {
          generated_at: string;
          id: number;
          model_version: string;
          reasons: NonNullable<Json>;
          score: number;
          sources: string[];
          user_id: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          generated_at?: string;
          id?: never;
          model_version: string;
          reasons: NonNullable<Json>;
          score: number;
          sources?: string[];
          user_id: string;
          work_id: string;
        };
        Update: {
          generated_at?: string;
          id?: never;
          model_version?: string;
          reasons?: NonNullable<Json>;
          score?: number;
          sources?: string[];
          user_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reco_candidates_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reco_candidates_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      reco_events: {
        Row: {
          created_at: string;
          event: Database['public']['Enums']['reco_event'];
          id: number;
          model_version: string | null;
          surface: Database['public']['Enums']['reco_surface'] | null;
          user_id: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event: Database['public']['Enums']['reco_event'];
          id?: never;
          model_version?: string | null;
          surface?: Database['public']['Enums']['reco_surface'] | null;
          user_id?: string;
          work_id: string;
        };
        Update: {
          created_at?: string;
          event?: Database['public']['Enums']['reco_event'];
          id?: never;
          model_version?: string | null;
          surface?: Database['public']['Enums']['reco_surface'] | null;
          user_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reco_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reco_events_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      shelf_items: {
        Row: {
          created_at: string;
          position: number;
          shelf_id: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          position?: number;
          shelf_id: string;
          work_id: string;
        };
        Update: {
          created_at?: string;
          position?: number;
          shelf_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shelf_items_shelf_id_fkey';
            columns: ['shelf_id'];
            isOneToOne: false;
            referencedRelation: 'shelves';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shelf_items_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      shelves: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          owner_id: string;
          position: number;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          owner_id?: string;
          position?: number;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          owner_id?: string;
          position?: number;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'shelves_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      spores: {
        Row: {
          created_at: string;
          from_user: string;
          id: string;
          note: string | null;
          status: Database['public']['Enums']['spore_status'];
          thanks_note: string | null;
          to_user: string;
          updated_at: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          from_user: string;
          id?: string;
          note?: string | null;
          status?: Database['public']['Enums']['spore_status'];
          thanks_note?: string | null;
          to_user: string;
          updated_at?: string;
          work_id: string;
        };
        Update: {
          created_at?: string;
          from_user?: string;
          id?: string;
          note?: string | null;
          status?: Database['public']['Enums']['spore_status'];
          thanks_note?: string | null;
          to_user?: string;
          updated_at?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'spores_from_user_fkey';
            columns: ['from_user'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'spores_to_user_fkey';
            columns: ['to_user'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'spores_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      wishes: {
        Row: {
          created_at: string;
          id: string;
          note: string | null;
          priority: number;
          updated_at: string;
          user_id: string;
          visibility: Database['public']['Enums']['visibility'];
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          note?: string | null;
          priority?: number;
          updated_at?: string;
          user_id?: string;
          visibility?: Database['public']['Enums']['visibility'];
          work_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          note?: string | null;
          priority?: number;
          updated_at?: string;
          user_id?: string;
          visibility?: Database['public']['Enums']['visibility'];
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'wishes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'wishes_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      work_authors: {
        Row: {
          author_id: string;
          position: number;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          position: number;
          work_id: string;
        };
        Update: {
          author_id?: string;
          position?: number;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'work_authors_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'authors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'work_authors_work_id_fkey';
            columns: ['work_id'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
      works: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          field_sources: NonNullable<Json>;
          first_published_year: number | null;
          id: string;
          merged_into: string | null;
          original_language: string | null;
          original_title: string | null;
          popularity: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          field_sources?: NonNullable<Json>;
          first_published_year?: number | null;
          id?: string;
          merged_into?: string | null;
          original_language?: string | null;
          original_title?: string | null;
          popularity?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          field_sources?: NonNullable<Json>;
          first_published_year?: number | null;
          id?: string;
          merged_into?: string | null;
          original_language?: string | null;
          original_title?: string | null;
          popularity?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'works_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'works_merged_into_fkey';
            columns: ['merged_into'];
            isOneToOne: false;
            referencedRelation: 'works';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      answer_friendship: { Args: { accept: boolean; requester: string }; Returns: boolean };
      answer_loan: { Args: { accept: boolean; due?: string; loan: string }; Returns: boolean };
      answer_spore: { Args: { action: string; spore: string; thanks?: string }; Returns: boolean };
      bosco_feed: {
        Args: Record<PropertyKey, never>;
        Returns: {
          happened_at: string;
          rating_quarter: number;
          reading_id: string;
          status: Database['public']['Enums']['reading_status'];
          user_id: string;
          user_name: string;
          work_id: string;
          work_title: string;
        }[];
      };
      count_new_notifications: { Args: Record<PropertyKey, never>; Returns: number };
      create_edition: { Args: { entry: Json }; Returns: Json };
      create_invite: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          created_at: string;
          created_by: string;
          expires_at: string;
          used_at: string | null;
          used_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'invites';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      delete_own_account: { Args: Record<PropertyKey, never>; Returns: boolean };
      fill_edition_cover: {
        Args: {
          new_cover_id: string;
          new_cover_source: Database['public']['Enums']['cover_source'];
          target_edition_id: string;
        };
        Returns: boolean;
      };
      friend_copies: {
        Args: Record<PropertyKey, never>;
        Returns: {
          acquired_on: string;
          created_at: string;
          edition_id: string;
          id: string;
          is_lendable: boolean;
          on_loan: boolean;
          owner_id: string;
          work_id: string;
        }[];
      };
      friend_readings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          edition_id: string;
          finished_on: string;
          id: string;
          rating_quarter: number;
          review: string;
          started_on: string;
          status: Database['public']['Enums']['reading_status'];
          user_id: string;
          work_id: string;
        }[];
      };
      friend_wishes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          id: string;
          note: string;
          priority: number;
          user_id: string;
          work_id: string;
        }[];
      };
      hand_over_loan: { Args: { lent?: string; loan: string }; Returns: boolean };
      health_check: { Args: Record<PropertyKey, never>; Returns: boolean };
      invite_preview: {
        Args: { invite_code: string };
        Returns: {
          expires_at: string;
          inviter_name: string;
          state: string;
        }[];
      };
      lend_copy: {
        Args: { borrower?: string; borrower_name?: string; copy: string; due?: string; lent?: string };
        Returns: string;
      };
      list_loans: {
        Args: Record<PropertyKey, never>;
        Returns: {
          borrower_id: string;
          borrower_name: string;
          copy_id: string;
          created_at: string;
          due_on: string;
          edition_id: string;
          id: string;
          lender_id: string;
          lender_name: string;
          lent_on: string;
          note: string;
          reminded_at: string;
          requested_at: string;
          returned_on: string;
          status: Database['public']['Enums']['loan_status'];
          work_id: string;
        }[];
      };
      list_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: {
          actor_id: string;
          actor_name: string;
          borrower_name: string;
          created_at: string;
          id: string;
          kind: Database['public']['Enums']['notification_kind'];
          lent_on: string;
          loan_id: string;
          seen_at: string;
          spore_id: string;
          work_id: string;
          work_title: string;
        }[];
      };
      list_spores: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          from_name: string;
          from_user: string;
          id: string;
          note: string;
          status: Database['public']['Enums']['spore_status'];
          thanks_note: string;
          to_name: string;
          to_user: string;
          updated_at: string;
          work_id: string;
        }[];
      };
      mark_notifications_seen: { Args: Record<PropertyKey, never>; Returns: number };
      metadata_cache_get: { Args: { cache_url: string }; Returns: Json };
      metadata_cache_put: {
        Args: { cache_response: Json; cache_url: string; ttl_seconds: number };
        Returns: undefined;
      };
      mutual_friend_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          mutual: number;
          other_id: string;
        }[];
      };
      redeem_invite: { Args: { invite_code: string }; Returns: string };
      remind_loan: { Args: { loan: string }; Returns: boolean };
      remove_friendship: { Args: { other: string }; Returns: boolean };
      request_friendship: { Args: { target: string }; Returns: string };
      request_loan: { Args: { copy: string; note?: string }; Returns: string };
      return_loan: { Args: { loan: string; returned?: string }; Returns: boolean };
      search_profiles: {
        Args: { max_results?: number; query: string };
        Returns: {
          display_name: string;
          handle: string;
          id: string;
          relation: string;
        }[];
      };
      search_works: {
        Args: { max_results?: number; query: string };
        Returns: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          field_sources: NonNullable<Json>;
          first_published_year: number | null;
          id: string;
          merged_into: string | null;
          original_language: string | null;
          original_title: string | null;
          popularity: number;
          title: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'works';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      send_spores: { Args: { note?: string; recipients: string[]; work: string }; Returns: number };
      update_edition: { Args: { changes: Json; target_edition_id: string }; Returns: undefined };
      update_work: { Args: { changes: Json; target_work_id: string }; Returns: undefined };
      withdraw_loan_request: { Args: { loan: string }; Returns: boolean };
    };
    Enums: {
      contributor_role: 'translator' | 'editor' | 'illustrator' | 'introduction' | 'other';
      cover_source: 'openlibrary' | 'googlebooks' | 'upload' | 'generated' | 'inventaire' | 'hardcover';
      edition_format: 'hardcover' | 'paperback' | 'ebook' | 'audiobook' | 'other';
      friendship_status: 'pending' | 'accepted';
      loan_status: 'requested' | 'accepted' | 'lent' | 'returned' | 'declined';
      metadata_source: 'openlibrary' | 'googlebooks' | 'sbn' | 'goodreads' | 'user';
      metadata_status: 'incomplete' | 'complete';
      notification_kind:
        | 'friend_request'
        | 'friend_accepted'
        | 'friend_joined'
        | 'loan_request'
        | 'loan_accepted'
        | 'loan_lent'
        | 'loan_reminder'
        | 'loan_calm'
        | 'spore'
        | 'spore_thanks';
      profile_status: 'pending' | 'active' | 'suspended';
      reading_status: 'want' | 'reading' | 'read' | 'abandoned';
      reco_event: 'shown' | 'opened' | 'saved' | 'dismissed' | 'started' | 'finished';
      reco_surface: 'micelio' | 'spore' | 'bosco_feed' | 'bosco_book' | 'friend_tana' | 'gifts' | 'search';
      spore_status: 'received' | 'saved' | 'read' | 'thanked' | 'dismissed';
      visibility: 'private' | 'friends' | 'public';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      contributor_role: ['translator', 'editor', 'illustrator', 'introduction', 'other'],
      cover_source: ['openlibrary', 'googlebooks', 'upload', 'generated', 'inventaire', 'hardcover'],
      edition_format: ['hardcover', 'paperback', 'ebook', 'audiobook', 'other'],
      friendship_status: ['pending', 'accepted'],
      loan_status: ['requested', 'accepted', 'lent', 'returned', 'declined'],
      metadata_source: ['openlibrary', 'googlebooks', 'sbn', 'goodreads', 'user'],
      metadata_status: ['incomplete', 'complete'],
      notification_kind: [
        'friend_request',
        'friend_accepted',
        'friend_joined',
        'loan_request',
        'loan_accepted',
        'loan_lent',
        'loan_reminder',
        'loan_calm',
        'spore',
        'spore_thanks',
      ],
      profile_status: ['pending', 'active', 'suspended'],
      reading_status: ['want', 'reading', 'read', 'abandoned'],
      reco_event: ['shown', 'opened', 'saved', 'dismissed', 'started', 'finished'],
      reco_surface: ['micelio', 'spore', 'bosco_feed', 'bosco_book', 'friend_tana', 'gifts', 'search'],
      spore_status: ['received', 'saved', 'read', 'thanked', 'dismissed'],
      visibility: ['private', 'friends', 'public'],
    },
  },
} as const;
