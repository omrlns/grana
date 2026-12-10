import { Badge } from '@/components/ui/badge'
import { invoiceStatusLabels, type InvoiceStatus } from '@/domain/invoices'
import { cn } from '@/lib/utils'

const styles: Record<InvoiceStatus, string> = {
  future: 'bg-muted text-muted-foreground',
  open: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  closed: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  overdue: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  paid: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
}

export function InvoiceStatusBadge({ status, className }: { status: InvoiceStatus; className?: string }) {
  return <Badge className={cn(styles[status], className)}>{invoiceStatusLabels[status]}</Badge>
}
