import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useToast } from '@/hooks/use-toast'
import { Loader2, Lock, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react'

/**
 * Lançamentos financeiros do 13º — o MESMO fluxo dos "Lançamentos Manuais" da
 * folha: grava na tabela `lancamentos_folha` (competência DEZEMBRO do ano de
 * referência), portanto o mesmo dado aparece nos dois lugares. A origem
 * 'decimo13' permite a folha excluir estes lançamentos dos totais mensais
 * (o 13º é pago separadamente — ver FolhaPagamentoDetalhes).
 */
export const ORIGEM_LANCAMENTO_DECIMO = 'decimo13'

const TODOS_ID = '__todos__'

export interface LancamentoDecimo {
  id: string
  tipo: string
  categoria: 'credito' | 'debito'
  valor: number
  descricao: string
}

interface LancamentosDecimoProps {
  /** ID do colaborador selecionado no simulador (ou '__todos__' / vazio) */
  profileId: string | null
  ano: number
  /** 13º proporcional simulado, para o "Valor final" */
  valor13: number
  /** Notifica o pai (Simulador/Holerite do 13º) sempre que a lista mudar */
  onDataChange?: (lancamentos: LancamentoDecimo[]) => void
}

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

export function LancamentosDecimo({
  profileId,
  ano,
  valor13,
  onDataChange,
}: LancamentosDecimoProps) {
  const { user } = useAuth()
  const { toast } = useToast()

  const ativo = !!profileId && profileId !== TODOS_ID

  const [lancamentos, setLancamentos] = useState<LancamentoDecimo[]>([])
  const [loading, setLoading] = useState(false)
  const [competenciaFechada, setCompetenciaFechada] = useState(false)

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    descricao: '',
    categoria: 'debito' as 'credito' | 'debito',
    tipo: 'outro',
    valor: '',
  })

  useEffect(() => {
    setLancamentos([])
    onDataChange?.([])
    if (!ativo) return
    fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, ano])

  async function fetchData() {
    if (!profileId || profileId === TODOS_ID) return
    setLoading(true)
    try {
      // Trava de mês fechado: mesma regra dos Lançamentos Manuais (competência dez/)
      const { data: fechamento } = await supabase
        .from('fechamento_mensal')
        .select('id')
        .eq('mes', 12)
        .eq('ano', ano)
        .maybeSingle()
      setCompetenciaFechada(!!fechamento)

      const { data, error } = await supabase
        .from('lancamentos_folha')
        .select('id, tipo, categoria, valor, descricao')
        .eq('profile_id', profileId)
        .eq('mes', 12)
        .eq('ano', ano)
        .eq('origem', ORIGEM_LANCAMENTO_DECIMO)
        .order('created_at', { ascending: false })
      if (error) throw error
      setLancamentos((data as LancamentoDecimo[]) || [])
      onDataChange?.((data as LancamentoDecimo[]) || [])
    } catch {
      toast({
        title: 'Erro',
        description: 'Falha ao carregar os lançamentos do 13º.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  function abrirNovo() {
    if (competenciaFechada)
      return toast({
        title: 'Mês fechado',
        description: 'Não é possível lançar em uma competência fechada.',
        variant: 'destructive',
      })
    setEditingId(null)
    setForm({ descricao: '', categoria: 'debito', tipo: 'outro', valor: '' })
    setIsFormOpen(true)
  }

  function abrirEdicao(l: LancamentoDecimo) {
    if (competenciaFechada)
      return toast({
        title: 'Mês fechado',
        description: 'Não é possível alterar.',
        variant: 'destructive',
      })
    setEditingId(l.id)
    setForm({
      descricao: l.descricao,
      categoria: l.categoria,
      tipo: l.tipo,
      valor: String(l.valor),
    })
    setIsFormOpen(true)
  }

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault()
    if (competenciaFechada)
      return toast({
        title: 'Mês fechado',
        description: 'Não é possível alterar.',
        variant: 'destructive',
      })
    setSaving(true)
    try {
      if (editingId) {
        const { error } = await supabase
          .from('lancamentos_folha')
          .update({
            tipo: form.tipo,
            categoria: form.categoria,
            valor: Number(form.valor),
            descricao: form.descricao,
          })
          .eq('id', editingId)
        if (error) throw error
        toast({ title: 'Sucesso', description: 'Lançamento atualizado com sucesso.' })
      } else {
        const { error } = await supabase.from('lancamentos_folha').insert({
          profile_id: profileId,
          mes: 12,
          ano,
          tipo: form.tipo,
          categoria: form.categoria,
          valor: Number(form.valor),
          descricao: form.descricao,
          origem: ORIGEM_LANCAMENTO_DECIMO,
          criado_por: user?.id,
        })
        if (error) throw error
        toast({
          title: 'Sucesso',
          description: 'Lançamento adicionado ao 13º (também aparece na folha de dezembro).',
        })
      }
      setIsFormOpen(false)
      setEditingId(null)
      await fetchData()
    } catch {
      toast({
        title: 'Erro',
        description: 'Falha ao salvar lançamento.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleRemover(id: string) {
    if (competenciaFechada)
      return toast({
        title: 'Mês fechado',
        description: 'Não é possível alterar.',
        variant: 'destructive',
      })
    if (!confirm('Deseja realmente excluir este lançamento?')) return
    try {
      const { error } = await supabase.from('lancamentos_folha').delete().eq('id', id)
      if (error) throw error
      toast({ title: 'Sucesso', description: 'Lançamento removido.' })
      await fetchData()
    } catch {
      toast({ title: 'Erro', description: 'Falha ao remover.', variant: 'destructive' })
    }
  }

  // Créditos somam, débitos descontam
  const totalDebitos = lancamentos
    .filter((l) => l.categoria === 'debito')
    .reduce((acc, l) => acc + Number(l.valor), 0)
  const totalCreditos = lancamentos
    .filter((l) => l.categoria === 'credito')
    .reduce((acc, l) => acc + Number(l.valor), 0)
  // Total de descontos/lançamentos: líquido dos lançamentos (débitos − créditos)
  const totalLancamentos = totalDebitos - totalCreditos
  const valorFinal = valor13 - totalLancamentos

  const novoLancamentoButton = (
    <Button
      size="sm"
      onClick={abrirNovo}
      disabled={!ativo || competenciaFechada}
      title={
        !ativo
          ? 'Selecione um colaborador específico para lançar'
          : competenciaFechada
            ? 'Competência fechada — não é possível lançar'
            : 'Adiciona um lançamento (desconto ou acréscimo) ao 13º'
      }
    >
      <Plus className="h-4 w-4 mr-2" />
      Novo Lançamento
    </Button>
  )

  if (!ativo) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 border rounded-lg bg-muted/40">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ReceiptText className="h-4 w-4 shrink-0" />
          <span>
            Lançamentos do 13º (descontos e acréscimos) — selecione um colaborador específico para
            lançar.
          </span>
        </div>
        {novoLancamentoButton}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Lançamentos do 13º
          </h4>
          <p className="text-[11px] text-muted-foreground">
            Mesmos lançamentos manuais da folha (competência Dez/{ano}). Descontam o valor a
            receber.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {competenciaFechada && (
            <span className="flex items-center text-[11px] font-medium bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 px-2 py-1 rounded-full">
              <Lock className="w-3 h-3 mr-1" /> Dezembro fechado
            </span>
          )}
          {novoLancamentoButton}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : lancamentos.length === 0 ? (
        <div className="text-center py-4 text-xs text-muted-foreground border rounded-lg bg-muted/20">
          Nenhum lançamento do 13º registrado.
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-9">Descrição</TableHead>
                <TableHead className="h-9">Tipo</TableHead>
                <TableHead className="h-9">Categoria</TableHead>
                <TableHead className="h-9 text-right">Valor</TableHead>
                <TableHead className="h-9 w-[90px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lancamentos.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium py-2">{l.descricao}</TableCell>
                  <TableCell className="capitalize py-2">{l.tipo.replace('_', ' ')}</TableCell>
                  <TableCell className="py-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        l.categoria === 'credito'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
                      }`}
                    >
                      {l.categoria === 'credito' ? 'Crédito' : 'Débito'}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-medium py-2">
                    <span
                      className={
                        l.categoria === 'credito'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {l.categoria === 'credito' ? '+' : '-'}
                      {formatCurrency(l.valor)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right py-2">
                    {!competenciaFechada && (
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          aria-label={`Editar lançamento ${l.descricao}`}
                          onClick={() => abrirEdicao(l)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                          aria-label={`Excluir lançamento ${l.descricao}`}
                          onClick={() => handleRemover(l.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Totais: 13º − lançamentos = valor final */}
      {lancamentos.length > 0 && (
        <div className="border rounded-lg divide-y">
          <div className="flex items-center justify-between px-3 py-2 text-sm">
            <span className="text-muted-foreground">13º proporcional</span>
            <span className="font-medium">{formatCurrency(valor13)}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 text-sm">
            <span className="text-muted-foreground">
              Total de descontos/lançamentos{' '}
              <span className="text-[10px]">(débitos − créditos)</span>
            </span>
            <span
              className={`font-medium ${
                totalLancamentos > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {totalLancamentos >= 0 ? '-' : '+'}
              {formatCurrency(Math.abs(totalLancamentos))}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 bg-primary/5">
            <span className="text-sm font-medium uppercase text-muted-foreground text-xs">
              Valor final a receber
            </span>
            <span className="text-lg font-bold text-primary">{formatCurrency(valorFinal)}</span>
          </div>
        </div>
      )}

      {/* Modal Novo Lançamento Financeiro (o mesmo fluxo dos Lançamentos Manuais) */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Editar Lançamento' : 'Novo Lançamento Financeiro'}
            </DialogTitle>
            <DialogDescription>
              Lançamento do 13º — também aparece nos Lançamentos Manuais da folha de Dez/{ano}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSalvar} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select
                value={form.categoria}
                onValueChange={(v: 'credito' | 'debito') => setForm({ ...form, categoria: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="credito">Crédito (Acréscimo)</SelectItem>
                  <SelectItem value="debito">Débito (Desconto)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bonus">Bônus / Premiação</SelectItem>
                  <SelectItem value="vt">Vale Transporte</SelectItem>
                  <SelectItem value="vale">Adiantamento (Vale)</SelectItem>
                  <SelectItem value="falta">Falta / Atraso</SelectItem>
                  <SelectItem value="consumo">Consumo</SelectItem>
                  <SelectItem value="hora_extra">Hora Extra</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input
                required
                placeholder="Ex: Desconto de consumo"
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Valor (R$)</Label>
              <Input
                required
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={form.valor}
                onChange={(e) => setForm({ ...form, valor: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Salvar Lançamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
