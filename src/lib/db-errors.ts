import type { PostgrestError } from '@supabase/supabase-js'

/** Turns a Postgres/PostgREST error into a pt-BR message for a toast. */
export function dbErrorMessage(error: PostgrestError | Error, fallback = 'Não foi possível salvar. Tente novamente.'): string {
  const code = 'code' in error ? error.code : undefined
  switch (code) {
    case '23505':
      return 'Já existe um item com esse nome.'
    case '23514':
      return 'Dados inválidos para esse tipo de lançamento.'
    case '23503':
      return 'Esse item está em uso e não pode ser removido.'
    case '42501':
      return 'Você não tem permissão para essa ação.'
    default:
      return fallback
  }
}

/** Throws the Supabase error so TanStack Query treats it as a failure. */
export function unwrap<R extends { data: unknown; error: PostgrestError | null }>(response: R): NonNullable<R['data']> {
  if (response.error) throw response.error
  // Without an error, PostgREST only returns null data for writes without `.select()`.
  return response.data as NonNullable<R['data']>
}
