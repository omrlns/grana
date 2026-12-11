import { Copy, Mail, MessageCircle, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { NativeSelectOption } from '@/components/ui/native-select'
import { useActiveAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/auth-context'
import { dbErrorMessage } from '@/lib/db-errors'
import { useAcceptInvite, useCancelInvite, useCreateSpace, useInvite, type SpaceInvite } from './api'

/** Name shown to the partner and the account used when the partner records something I paid. */
function MemberFields({
  name,
  onName,
  accountId,
  onAccount,
}: {
  name: string
  onName: (v: string) => void
  accountId: string
  onAccount: (v: string) => void
}) {
  const { data: accounts = [] } = useActiveAccounts()
  const options = accounts.filter((a) => a.type === 'checking' || a.type === 'wallet')
  return (
    <FieldGroup>
      <TextField id="money-name" label="Seu nome no MÔNEY" value={name} onChange={(e) => onName(e.target.value)} autoComplete="off" />
      <SelectField
        id="money-default-account"
        label="Sua conta padrão"
        description="Usada quando a outra pessoa lança um gasto que você pagou. Dá para trocar depois em cada lançamento."
        value={accountId}
        onChange={(e) => onAccount(e.target.value)}
      >
        <NativeSelectOption value="">Escolha…</NativeSelectOption>
        {options.map((a) => (
          <NativeSelectOption key={a.id} value={a.id}>
            {a.name}
          </NativeSelectOption>
        ))}
      </SelectField>
    </FieldGroup>
  )
}

function useDefaultName() {
  const { user } = useAuth()
  return ((user?.user_metadata.display_name as string | undefined) ?? user?.email?.split('@')[0] ?? '').trim()
}

export function CreateSpaceCard() {
  const create = useCreateSpace()
  const [name, setName] = useState(useDefaultName())
  const [accountId, setAccountId] = useState('')

  async function submit() {
    if (!name.trim() || !accountId) return toast.error('Informe seu nome e a conta padrão.')
    try {
      await create.mutateAsync({ displayName: name, defaultAccountId: accountId })
      toast.success('Espaço MÔNEY criado. Agora convide a outra pessoa.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Criar o MÔNEY do casal</CardTitle>
        <CardDescription>Um espaço para os gastos de vocês dois, com o saldo de quem deve a quem.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <MemberFields name={name} onName={setName} accountId={accountId} onAccount={setAccountId} />
        <Button onClick={submit} disabled={create.isPending} className="self-start">
          {create.isPending ? 'Criando…' : 'Criar espaço'}
        </Button>
      </CardContent>
    </Card>
  )
}

export function ReceivedInviteCard({ invite }: { invite: SpaceInvite }) {
  const accept = useAcceptInvite()
  const [name, setName] = useState(useDefaultName())
  const [accountId, setAccountId] = useState('')

  async function submit() {
    if (!name.trim() || !accountId) return toast.error('Informe seu nome e a conta padrão.')
    try {
      await accept.mutateAsync({ inviteId: invite.id, displayName: name, defaultAccountId: accountId })
      toast.success('Bem-vindo ao MÔNEY!')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{invite.invited_by_name} te convidou para o MÔNEY</CardTitle>
        <CardDescription>Aceite para dividir os gastos do casal.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <MemberFields name={name} onName={setName} accountId={accountId} onAccount={setAccountId} />
        <Button onClick={submit} disabled={accept.isPending} className="self-start">
          {accept.isPending ? 'Entrando…' : 'Aceitar convite'}
        </Button>
      </CardContent>
    </Card>
  )
}

export function InvitePartnerCard({ sentInvite }: { sentInvite: SpaceInvite | null }) {
  const invite = useInvite()
  const cancel = useCancelInvite()
  const [email, setEmail] = useState('')

  async function submit() {
    if (!/^[^@\s]+@[^@\s]+$/.test(email.trim())) return toast.error('Informe um e-mail válido.')
    try {
      await invite.mutateAsync(email.trim())
      setEmail('')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  const link = `${window.location.origin}/money`
  const message = sentInvite
    ? `Te convidei para o MÔNEY no GRANA, para a gente dividir os gastos. Entre (ou crie sua conta) com o e-mail ${sentInvite.email}: ${link}`
    : ''

  return (
    <Card>
      <CardHeader>
        <CardTitle>Convide a outra pessoa</CardTitle>
        <CardDescription>
          Nenhum e-mail é enviado: mande o link para ela. Quando ela entrar no GRANA com o e-mail convidado, o convite aparece.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {sentInvite ? (
          <>
            <div className="flex items-center gap-2 rounded-lg bg-muted/60 p-3 text-sm">
              <Mail className="size-4 text-muted-foreground" />
              <span className="flex-1 truncate">
                Convite pendente para <strong>{sentInvite.email}</strong>
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Cancelar convite"
                onClick={() => cancel.mutate(sentInvite.id)}
              >
                <X />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                  <MessageCircle />
                  Enviar pelo WhatsApp
                </a>
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  navigator.clipboard.writeText(message).then(
                    () => toast.success('Mensagem copiada.'),
                    () => toast.error('Não foi possível copiar.'),
                  )
                }
              >
                <Copy />
                Copiar mensagem
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <TextField
                id="money-invite-email"
                label="E-mail da outra pessoa"
                type="email"
                inputMode="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button onClick={submit} disabled={invite.isPending}>
              {invite.isPending ? 'Convidando…' : 'Convidar'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
