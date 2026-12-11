import { CreditCard, HeartHandshake, House, Landmark, List, LogOut, PiggyBank, Plus, Repeat, Settings, Shapes, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useRecurringGenerator } from '@/features/recurring/use-recurring-generator'
import { QuickAddProvider } from '@/features/transactions/quick-add'
import { useQuickAdd } from '@/features/transactions/quick-add-context'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; desktopOnly?: boolean }

const navItems: NavItem[] = [
  { to: '/', label: 'Início', icon: House, end: true },
  { to: '/lancamentos', label: 'Lançamentos', icon: List },
  { to: '/orcamentos', label: 'Orçamentos', icon: PiggyBank },
  { to: '/money', label: 'MÔNEY', icon: HeartHandshake },
  // Mobile reaches these from Início and Configurações.
  { to: '/faturas', label: 'Faturas', icon: CreditCard, desktopOnly: true },
  { to: '/gastos-fixos', label: 'Gastos fixos', icon: Repeat, desktopOnly: true },
  { to: '/contas', label: 'Contas', icon: Landmark, desktopOnly: true },
  { to: '/categorias', label: 'Categorias', icon: Shapes, desktopOnly: true },
]

export function AppLayout() {
  return (
    <QuickAddProvider>
      <Shell />
    </QuickAddProvider>
  )
}

function Shell() {
  const { openNew } = useQuickAdd()
  useRecurringGenerator()

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) toast.error('Não foi possível sair. Tente novamente.')
  }

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
          <NavLink to="/" className="text-lg font-bold tracking-tight text-primary">
            GRANA
          </NavLink>
          <nav className="hidden flex-1 items-center gap-1 sm:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground',
                    isActive && 'bg-muted text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" asChild aria-label="Configurações">
              <NavLink to="/configuracoes">
                <Settings />
              </NavLink>
            </Button>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair">
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 sm:pb-10">
        <Outlet />
      </main>

      {/* Mobile: bottom navigation with the quick-add button in the middle. */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
          {navItems.slice(0, 2).map((item) => (
            <BottomNavLink key={item.to} item={item} />
          ))}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openNew()}
              aria-label="Novo lançamento"
              className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition active:scale-95"
            >
              <Plus className="size-7" />
            </button>
          </div>
          {navItems.slice(2).filter((item) => !item.desktopOnly).map((item) => (
            <BottomNavLink key={item.to} item={item} />
          ))}
        </div>
      </nav>
    </div>
  )
}

function BottomNavLink({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn('flex flex-col items-center gap-0.5 text-[11px] text-muted-foreground', isActive && 'text-primary')
      }
    >
      <Icon className="size-5" />
      {item.label}
    </NavLink>
  )
}
