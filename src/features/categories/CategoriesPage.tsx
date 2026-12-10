import { Archive, ArchiveRestore, MoreVertical, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { dbErrorMessage } from '@/lib/db-errors'
import { categoryKindLabels, useCategories, useSetCategoryArchived, type Category, type CategoryKind } from './api'
import { CategoryFormDialog } from './CategoryFormDialog'
import { CategoryIcon } from './CategoryIcon'

export function CategoriesPage() {
  const { data: categories, isLoading } = useCategories()
  const setArchived = useSetCategoryArchived()
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [editing, setEditing] = useState<Category | undefined>()
  const [formOpen, setFormOpen] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  function openForm(category?: Category) {
    setEditing(category)
    setFormOpen(true)
  }

  async function toggleArchived(category: Category) {
    const archive = !category.archived_at
    try {
      await setArchived.mutateAsync({ id: category.id, archived: archive })
      toast.success(archive ? 'Categoria arquivada.' : 'Categoria restaurada.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Categorias"
        description="Como você classifica receitas e despesas"
        actions={
          <Button onClick={() => openForm()}>
            <Plus />
            Nova categoria
          </Button>
        }
      />

      <Tabs value={kind} onValueChange={(v) => setKind(v as CategoryKind)}>
        <TabsList>
          {(['expense', 'income'] as const).map((k) => (
            <TabsTrigger key={k} value={k}>
              {categoryKindLabels[k]}
            </TabsTrigger>
          ))}
        </TabsList>
        {(['expense', 'income'] as const).map((k) => {
          const ofKind = categories?.filter((c) => c.kind === k) ?? []
          const active = ofKind.filter((c) => !c.archived_at)
          const archived = ofKind.filter((c) => c.archived_at)
          return (
            <TabsContent key={k} value={k} className="flex flex-col gap-3 pt-2">
              <Card>
                <CardContent className="flex flex-col divide-y p-0">
                  {isLoading && <Skeleton className="m-4 h-10" />}
                  {active.map((c) => (
                    <CategoryRow key={c.id} category={c} onEdit={() => openForm(c)} onToggleArchived={() => toggleArchived(c)} />
                  ))}
                  {!isLoading && active.length === 0 && (
                    <p className="p-4 text-sm text-muted-foreground">Nenhuma categoria ainda.</p>
                  )}
                </CardContent>
              </Card>
              {archived.length > 0 && (
                <>
                  <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowArchived((v) => !v)}>
                    {showArchived ? 'Ocultar arquivadas' : `Ver arquivadas (${archived.length})`}
                  </Button>
                  {showArchived && (
                    <Card className="opacity-70">
                      <CardContent className="flex flex-col divide-y p-0">
                        {archived.map((c) => (
                          <CategoryRow key={c.id} category={c} onEdit={() => openForm(c)} onToggleArchived={() => toggleArchived(c)} />
                        ))}
                      </CardContent>
                    </Card>
                  )}
                </>
              )}
            </TabsContent>
          )
        })}
      </Tabs>

      <CategoryFormDialog open={formOpen} onOpenChange={setFormOpen} kind={editing?.kind ?? kind} category={editing} />
    </div>
  )
}

function CategoryRow({ category, onEdit, onToggleArchived }: { category: Category; onEdit: () => void; onToggleArchived: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <CategoryIcon icon={category.icon} color={category.color} />
      <span className="flex-1 truncate">{category.name}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${category.name}`}>
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onToggleArchived}>
            {category.archived_at ? <ArchiveRestore /> : <Archive />}
            {category.archived_at ? 'Restaurar' : 'Arquivar'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
