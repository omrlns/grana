import { createBrowserRouter, Navigate } from 'react-router'
import { AccountsPage } from '@/features/accounts/AccountsPage'
import { BudgetsPage } from '@/features/budgets/BudgetsPage'
import { CategoriesPage } from '@/features/categories/CategoriesPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { RedirectIfAuthenticated, RequireAuth } from '@/features/auth/guards'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { SignInPage } from '@/features/auth/SignInPage'
import { SignUpPage } from '@/features/auth/SignUpPage'
import { HomePage } from '@/features/home/HomePage'
import { InvoicesPage } from '@/features/invoices/InvoicesPage'
import { MoneyPage } from '@/features/money/MoneyPage'
import { RecurringPage } from '@/features/recurring/RecurringPage'
import { AppLayout } from './AppLayout'

export const router = createBrowserRouter([
  {
    element: <RedirectIfAuthenticated />,
    children: [
      { path: '/entrar', element: <SignInPage /> },
      { path: '/cadastro', element: <SignUpPage /> },
      { path: '/recuperar-senha', element: <ForgotPasswordPage /> },
    ],
  },
  // Reached from the recovery e-mail while already signed in by the link.
  { path: '/redefinir-senha', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'lancamentos', element: <TransactionsPage /> },
          { path: 'orcamentos', element: <BudgetsPage /> },
          { path: 'faturas', element: <InvoicesPage /> },
          { path: 'money', element: <MoneyPage /> },
          { path: 'gastos-fixos', element: <RecurringPage /> },
          { path: 'contas', element: <AccountsPage /> },
          { path: 'categorias', element: <CategoriesPage /> },
          { path: 'configuracoes', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
