/**
 * Tipos de la base de datos en el formato de `supabase gen types typescript`.
 * Escritos a mano a partir de supabase/migrations/0001_init.sql (no hay proyecto real
 * para generarlos). Una vez aplicada la migración, se pueden regenerar con:
 *   npx supabase gen types typescript --project-id <ref> --schema public > src/types/database.ts
 * Estos tipos son internos del backend; la UI usa src/types/domain.ts.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      products: {
        Row: {
          id: string
          name: string
          description: string | null
          category: string
          price: number
          cost_price: number | null
          stock_quantity: number
          image_url: string | null
          serving_size: string | null
          calories: number | null
          protein: number | null
          carbs: number | null
          fats: number | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        // stock_quantity no es insertable ni actualizable por usuarios (ver migración)
        Insert: {
          id?: string
          name: string
          description?: string | null
          category: string
          price: number
          cost_price?: number | null
          stock_quantity?: number
          image_url?: string | null
          serving_size?: string | null
          calories?: number | null
          protein?: number | null
          carbs?: number | null
          fats?: number | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          category?: string
          price?: number
          cost_price?: number | null
          stock_quantity?: number
          image_url?: string | null
          serving_size?: string | null
          calories?: number | null
          protein?: number | null
          carbs?: number | null
          fats?: number | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cash_sessions: {
        Row: {
          id: string
          status: string
          opened_by: string
          opened_at: string
          opening_cash: number
          closed_by: string | null
          closed_at: string | null
          expected_cash: number | null
          counted_cash: number | null
          difference: number | null
          notes: string | null
          opened_by_staff_id: string | null
          opened_by_name: string | null
          closed_by_staff_id: string | null
          closed_by_name: string | null
        }
        Insert: {
          id?: string
          status: string
          opened_by: string
          opened_at?: string
          opening_cash: number
          closed_by?: string | null
          closed_at?: string | null
          expected_cash?: number | null
          counted_cash?: number | null
          difference?: number | null
          notes?: string | null
          opened_by_staff_id?: string | null
          opened_by_name?: string | null
          closed_by_staff_id?: string | null
          closed_by_name?: string | null
        }
        Update: {
          id?: string
          status?: string
          opened_by?: string
          opened_at?: string
          opening_cash?: number
          closed_by?: string | null
          closed_at?: string | null
          expected_cash?: number | null
          counted_cash?: number | null
          difference?: number | null
          notes?: string | null
          opened_by_staff_id?: string | null
          opened_by_name?: string | null
          closed_by_staff_id?: string | null
          closed_by_name?: string | null
        }
        Relationships: []
      }
      sale_groups: {
        Row: {
          id: string
          cash_session_id: string
          sale_type: string
          payment_method: string | null
          staff_member_id: string | null
          total: number
          sold_by: string
          sold_at: string
        }
        Insert: {
          id: string
          cash_session_id: string
          sale_type?: string
          payment_method?: string | null
          staff_member_id?: string | null
          total: number
          sold_by: string
          sold_at?: string
        }
        Update: {
          id?: string
          cash_session_id?: string
          sale_type?: string
          payment_method?: string | null
          staff_member_id?: string | null
          total?: number
          sold_by?: string
          sold_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sale_groups_cash_session_id_fkey'
            columns: ['cash_session_id']
            isOneToOne: false
            referencedRelation: 'cash_sessions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sale_groups_staff_member_id_fkey'
            columns: ['staff_member_id']
            isOneToOne: false
            referencedRelation: 'staff_members'
            referencedColumns: ['id']
          },
        ]
      }
      staff_members: {
        Row: { id: string; full_name: string; is_active: boolean; created_at: string }
        // INSERT/UPDATE solo de full_name e is_active (grants por columna) y solo admin
        Insert: { id?: string; full_name: string; is_active?: boolean; created_at?: string }
        Update: { id?: string; full_name?: string; is_active?: boolean; created_at?: string }
        Relationships: []
      }
      staff_settlements: {
        Row: {
          id: string
          staff_member_id: string
          amount: number
          note: string | null
          created_by: string
          created_at: string
        }
        // Solo se escribe mediante register_staff_settlement
        Insert: {
          id?: string
          staff_member_id: string
          amount: number
          note?: string | null
          created_by: string
          created_at?: string
        }
        Update: {
          id?: string
          staff_member_id?: string
          amount?: number
          note?: string | null
          created_by?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'staff_settlements_staff_member_id_fkey'
            columns: ['staff_member_id']
            isOneToOne: false
            referencedRelation: 'staff_members'
            referencedColumns: ['id']
          },
        ]
      }
      sales: {
        Row: {
          id: string
          sale_group_id: string
          product_id: string
          quantity: number
          unit_price: number
          total_price: number
          sold_at: string
        }
        Insert: {
          id?: string
          sale_group_id: string
          product_id: string
          quantity: number
          unit_price: number
          total_price: number
          sold_at?: string
        }
        Update: {
          id?: string
          sale_group_id?: string
          product_id?: string
          quantity?: number
          unit_price?: number
          total_price?: number
          sold_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sales_sale_group_id_fkey'
            columns: ['sale_group_id']
            isOneToOne: false
            referencedRelation: 'sale_groups'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sales_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          },
        ]
      }
      stock_movements: {
        Row: {
          id: string
          product_id: string
          delta: number
          resulting_stock: number
          reason: string
          sale_group_id: string | null
          note: string | null
          created_by: string
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          delta: number
          resulting_stock: number
          reason: string
          sale_group_id?: string | null
          note?: string | null
          created_by: string
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          delta?: number
          resulting_stock?: number
          reason?: string
          sale_group_id?: string | null
          note?: string | null
          created_by?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'stock_movements_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'stock_movements_sale_group_id_fkey'
            columns: ['sale_group_id']
            isOneToOne: false
            referencedRelation: 'sale_groups'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      create_product: {
        Args: {
          p_name: string
          p_category: string
          p_price: number
          p_stock_quantity?: number
          p_description?: string | null
          p_image_url?: string | null
          p_serving_size?: string | null
          p_calories?: number | null
          p_protein?: number | null
          p_carbs?: number | null
          p_fats?: number | null
          p_cost_price?: number | null
        }
        Returns: Database['public']['Tables']['products']['Row']
      }
      adjust_stock: {
        Args: { p_product_id: string; p_delta: number; p_reason: string; p_note?: string | null }
        Returns: Database['public']['Tables']['products']['Row']
      }
      register_sale: {
        Args: {
          p_sale_group_id: string
          p_sale_type: string
          p_payment_method: string | null
          p_staff_member_id: string | null
          p_items: Json
        }
        Returns: Json
      }
      register_staff_settlement: {
        Args: { p_staff_member_id: string; p_amount: number; p_note?: string | null }
        Returns: Json
      }
      staff_accounts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      open_cash_session: {
        Args: { p_opening_cash: number; p_staff_member_id?: string | null }
        Returns: Database['public']['Tables']['cash_sessions']['Row']
      }
      close_cash_session: {
        Args: { p_counted_cash: number; p_notes?: string | null; p_staff_member_id?: string | null }
        Returns: Json
      }
      cash_session_summary: {
        Args: { p_session_id?: string | null }
        Returns: Json
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
