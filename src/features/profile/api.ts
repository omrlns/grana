import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import type { TablesUpdate } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export const profileKey = ['profile'] as const

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: profileKey,
    enabled: !!user,
    queryFn: async () => unwrap(await supabase.from('profiles').select('*').eq('id', user!.id).single()),
  })
}

/** Financial month start day; 1 until the profile loads. */
export function useStartDay(): number {
  return useProfile().data?.financial_month_start_day ?? 1
}

export function useUpdateProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: TablesUpdate<'profiles'>) =>
      unwrap(await supabase.from('profiles').update(values).eq('id', user!.id).select().single()),
    onSuccess: (profile) => queryClient.setQueryData(profileKey, profile),
  })
}
