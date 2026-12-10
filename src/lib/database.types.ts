// Database types. Regenerate after each migration with `npm run db:types`
// (uses the linked Supabase project; run `npx supabase link` first).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          display_name: string | null
          financial_month_start_day: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          display_name?: string | null
          financial_month_start_day?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          display_name?: string | null
          financial_month_start_day?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      accounts: {
        Row: {
          id: string
          user_id: string
          name: string
          type: Database['public']['Enums']['account_type']
          color: string
          initial_balance: number
          archived_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          type: Database['public']['Enums']['account_type']
          color?: string
          initial_balance?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          type?: Database['public']['Enums']['account_type']
          color?: string
          initial_balance?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          user_id: string
          name: string
          kind: Database['public']['Enums']['category_kind']
          color: string
          icon: string
          archived_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          kind: Database['public']['Enums']['category_kind']
          color?: string
          icon?: string
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          kind?: Database['public']['Enums']['category_kind']
          color?: string
          icon?: string
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          id: string
          user_id: string
          type: Database['public']['Enums']['transaction_type']
          amount: number
          date: string
          description: string
          account_id: string
          to_account_id: string | null
          category_id: string | null
          payment_method: Database['public']['Enums']['payment_method'] | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          type: Database['public']['Enums']['transaction_type']
          amount: number
          date: string
          description?: string
          account_id: string
          to_account_id?: string | null
          category_id?: string | null
          payment_method?: Database['public']['Enums']['payment_method'] | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: Database['public']['Enums']['transaction_type']
          amount?: number
          date?: string
          description?: string
          account_id?: string
          to_account_id?: string | null
          category_id?: string | null
          payment_method?: Database['public']['Enums']['payment_method'] | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      account_balances: {
        Row: {
          account_id: string
          user_id: string
          balance: number
        }
        Relationships: []
      }
    }
    Functions: { [_ in never]: never }
    Enums: {
      account_type: 'checking' | 'wallet'
      category_kind: 'income' | 'expense'
      transaction_type: 'income' | 'expense' | 'transfer'
      payment_method: 'cash' | 'debit' | 'pix'
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database['public']
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row']
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update']
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T]
