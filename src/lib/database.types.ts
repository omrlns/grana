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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          credit_limit: number | null
          default_payment_account_id: string | null
          id: string
          include_in_total: boolean
          initial_balance: number
          name: string
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          credit_limit?: number | null
          default_payment_account_id?: string | null
          id?: string
          include_in_total?: boolean
          initial_balance?: number
          name: string
          type: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          credit_limit?: number | null
          default_payment_account_id?: string | null
          id?: string
          include_in_total?: boolean
          initial_balance?: number
          name?: string
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_default_payment_account_fkey"
            columns: ["default_payment_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "accounts_default_payment_account_fkey"
            columns: ["default_payment_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      budgets: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          id: string
          starts_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          id?: string
          starts_at: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          id?: string
          starts_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      card_cycles: {
        Row: {
          card_id: string
          closing_day: number
          created_at: string
          due_day: number
          id: string
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          closing_day: number
          created_at?: string
          due_day: number
          id?: string
          starts_at: string
          user_id?: string
        }
        Update: {
          card_id?: string
          closing_day?: number
          created_at?: string
          due_day?: number
          id?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_cycles_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "card_cycles_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      categories: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          icon: string
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          icon?: string
          id?: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          icon?: string
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          financial_month_start_day: number
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          financial_month_start_day?: number
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          financial_month_start_day?: number
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      recurring_expenses: {
        Row: {
          account_id: string
          active: boolean
          amount: number
          archived_at: string | null
          category_id: string
          created_at: string
          day: number
          description: string
          generated_through: string | null
          id: string
          interval_months: number
          payment_method: Database["public"]["Enums"]["payment_method"]
          space_id: string | null
          starts_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          active?: boolean
          amount: number
          archived_at?: string | null
          category_id: string
          created_at?: string
          day: number
          description: string
          generated_through?: string | null
          id?: string
          interval_months?: number
          payment_method: Database["public"]["Enums"]["payment_method"]
          space_id?: string | null
          starts_at: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string
          active?: boolean
          amount?: number
          archived_at?: string | null
          category_id?: string
          created_at?: string
          day?: number
          description?: string
          generated_through?: string | null
          id?: string
          interval_months?: number
          payment_method?: Database["public"]["Enums"]["payment_method"]
          space_id?: string | null
          starts_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_expenses_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "recurring_expenses_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "recurring_expenses_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "recurring_expenses_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_expense_shares: {
        Row: {
          amount: number
          category_id: string | null
          shared_expense_id: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id?: string | null
          shared_expense_id: string
          space_id: string
          user_id: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          shared_expense_id?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_expense_shares_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "shared_expense_shares_shared_expense_id_fkey"
            columns: ["shared_expense_id"]
            isOneToOne: false
            referencedRelation: "shared_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_expense_shares_space_id_user_id_fkey"
            columns: ["space_id", "user_id"]
            isOneToOne: false
            referencedRelation: "space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      shared_expenses: {
        Row: {
          category_name: string | null
          created_at: string
          created_by: string
          date: string
          description: string
          id: string
          kind: Database["public"]["Enums"]["shared_kind"]
          paid_by: string
          recurring_id: string | null
          recurring_period: string | null
          space_id: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_name?: string | null
          created_at?: string
          created_by?: string
          date: string
          description?: string
          id?: string
          kind: Database["public"]["Enums"]["shared_kind"]
          paid_by: string
          recurring_id?: string | null
          recurring_period?: string | null
          space_id: string
          total: number
          updated_at?: string
        }
        Update: {
          category_name?: string | null
          created_at?: string
          created_by?: string
          date?: string
          description?: string
          id?: string
          kind?: Database["public"]["Enums"]["shared_kind"]
          paid_by?: string
          recurring_id?: string | null
          recurring_period?: string | null
          space_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_expenses_recurring_id_fkey"
            columns: ["recurring_id"]
            isOneToOne: false
            referencedRelation: "recurring_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_expenses_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_expenses_space_id_paid_by_fkey"
            columns: ["space_id", "paid_by"]
            isOneToOne: false
            referencedRelation: "space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      space_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          id: string
          invited_by: string
          invited_by_name: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          id?: string
          invited_by?: string
          invited_by_name: string
          space_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          id?: string
          invited_by?: string
          invited_by_name?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_invites_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_members: {
        Row: {
          default_account_id: string
          display_name: string
          joined_at: string
          money_account_id: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          default_account_id: string
          display_name: string
          joined_at?: string
          money_account_id: string
          space_id: string
          user_id: string
        }
        Update: {
          default_account_id?: string
          display_name?: string
          joined_at?: string
          money_account_id?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_members_default_account_id_user_id_fkey"
            columns: ["default_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "space_members_default_account_id_user_id_fkey"
            columns: ["default_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "space_members_money_account_id_user_id_fkey"
            columns: ["money_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "space_members_money_account_id_user_id_fkey"
            columns: ["money_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "space_members_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      spaces: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          competence_date: string | null
          created_at: string
          date: string
          description: string
          id: string
          installment_count: number | null
          installment_number: number | null
          invoice_month: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          purchase_id: string | null
          recurring_id: string | null
          recurring_period: string | null
          shared_expense_id: string | null
          to_account_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          category_id?: string | null
          competence_date?: never
          created_at?: string
          date: string
          description?: string
          id?: string
          installment_count?: number | null
          installment_number?: number | null
          invoice_month?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          purchase_id?: string | null
          recurring_id?: string | null
          recurring_period?: string | null
          shared_expense_id?: string | null
          to_account_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          competence_date?: never
          created_at?: string
          date?: string
          description?: string
          id?: string
          installment_count?: number | null
          installment_number?: number | null
          invoice_month?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          purchase_id?: string | null
          recurring_id?: string | null
          recurring_period?: string | null
          shared_expense_id?: string | null
          to_account_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_recurring_fkey"
            columns: ["recurring_id", "user_id"]
            isOneToOne: false
            referencedRelation: "recurring_expenses"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_shared_expense_id_fkey"
            columns: ["shared_expense_id"]
            isOneToOne: false
            referencedRelation: "shared_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_user_id_fkey"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_user_id_fkey"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      account_balances: {
        Row: {
          account_id: string | null
          balance: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      daily_expenses: {
        Row: {
          amount: number | null
          category_id: string | null
          date: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transactions_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      invoice_totals: {
        Row: {
          card_id: string | null
          invoice_month: string | null
          paid: number | null
          total: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      accept_space_invite: {
        Args: {
          p_default_account_id: string
          p_display_name: string
          p_invite_id: string
        }
        Returns: string
      }
      category_for_member: {
        Args: {
          p_color: string
          p_icon: string
          p_name: string
          p_user_id: string
        }
        Returns: string
      }
      create_default_records: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      create_space: {
        Args: { p_default_account_id: string; p_display_name: string }
        Returns: string
      }
      delete_shared_expense: { Args: { p_id: string }; Returns: undefined }
      ensure_money_account: { Args: { p_user_id: string }; Returns: string }
      generate_recurring: { Args: { p_rows: Json }; Returns: number }
      in_shared_sync: { Args: Record<PropertyKey, never>; Returns: boolean }
      invite_to_space: {
        Args: { p_email: string }
        Returns: {
          accepted_at: string | null
          created_at: string
          email: string
          id: string
          invited_by: string
          invited_by_name: string
          space_id: string
        }
        SetofOptions: {
          from: "*"
          to: "space_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_space_member: { Args: { p_space_id: string }; Returns: boolean }
      replace_transactions: {
        Args: {
          p_delete_id?: string
          p_delete_purchase_id?: string
          p_rows: Json
        }
        Returns: {
          account_id: string
          amount: number
          category_id: string | null
          competence_date: string | null
          created_at: string
          date: string
          description: string
          id: string
          installment_count: number | null
          installment_number: number | null
          invoice_month: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          purchase_id: string | null
          recurring_id: string | null
          recurring_period: string | null
          shared_expense_id: string | null
          to_account_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "transactions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      save_card: {
        Args: {
          p_closing_day?: number
          p_color: string
          p_credit_limit?: number
          p_cycle_starts_at?: string
          p_default_payment_account_id?: string
          p_due_day?: number
          p_id?: string
          p_name: string
        }
        Returns: {
          archived_at: string | null
          color: string
          created_at: string
          credit_limit: number | null
          default_payment_account_id: string | null
          id: string
          include_in_total: boolean
          initial_balance: number
          name: string
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_shared_expense: {
        Args: {
          p_category_id?: string
          p_date: string
          p_description: string
          p_id?: string
          p_kind: Database["public"]["Enums"]["shared_kind"]
          p_my_account_id?: string
          p_my_invoice_month?: string
          p_paid_by: string
          p_recurring_id?: string
          p_recurring_period?: string
          p_shares?: Json
          p_total: number
        }
        Returns: string
      }
      sync_shared_ledger: {
        Args: {
          p_id: string
          p_my_account_id: string
          p_my_invoice_month: string
        }
        Returns: undefined
      }
    }
    Enums: {
      account_type: "checking" | "wallet" | "credit_card" | "shared"
      category_kind: "income" | "expense"
      payment_method: "cash" | "debit" | "pix" | "credit" | "shared"
      shared_kind: "expense" | "settlement"
      transaction_type: "income" | "expense" | "transfer"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_type: ["checking", "wallet", "credit_card", "shared"],
      category_kind: ["income", "expense"],
      payment_method: ["cash", "debit", "pix", "credit", "shared"],
      shared_kind: ["expense", "settlement"],
      transaction_type: ["income", "expense", "transfer"],
    },
  },
} as const
