import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Category = Tables<'categories'>
export type CategoryKind = Category['kind']

export const categoriesKey = ['categories'] as const

export const categoryKindLabels: Record<CategoryKind, string> = {
  expense: 'Despesas',
  income: 'Receitas',
}

/** All categories (archived included), ordered by name. */
export function useCategories() {
  return useQuery({
    queryKey: categoriesKey,
    queryFn: async () => unwrap(await supabase.from('categories').select('*').order('name')),
  })
}

export function useSaveCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'categories'> | (TablesUpdate<'categories'> & { id: string })) => {
      if (id) return unwrap(await supabase.from('categories').update(values).eq('id', id).select().single())
      return unwrap(await supabase.from('categories').insert(values as TablesInsert<'categories'>).select().single())
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: categoriesKey }),
  })
}

export function useSetCategoryArchived() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) =>
      unwrap(
        await supabase
          .from('categories')
          .update({ archived_at: archived ? new Date().toISOString() : null })
          .eq('id', id)
          .select()
          .single(),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: categoriesKey }),
  })
}
