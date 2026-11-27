import { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { Gift, AlertTriangle, UserCheck, Info } from 'lucide-react'

export interface ColaboradorDecimoOption {
  id: string
  name: string
  role?: string | null
  base_salary?: number | null
  admission_date?: string | null
  entra_folha?: boolean
}

interface Decimo13ModalProps {
  isOpen: boolean
  onClose: () => void
  colaboradores: ColaboradorDecimoOption[]
}

type Parcela = 'ambas' | 'primeira' | 'segunda'

const PARCELAS: { id: Parcela; label: string }[] = [
  { id: 'ambas', label: '1ª e 2ª parcelas' },
  { id: 'primeira', label: 'Apenas 1ª parcela' },
  { id: 'segunda', label: 'Apenas 2ª parcela' },
]

const MESES_CURTOS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

/**
 * Meses (1 a 12) contados no 13º do ano de referência.
 * Um mês conta quando há pelo menos 15 dias de trabalho nele.
 * Sem data de admissão, conta o ano inteiro. No ano corrente, conta até o mês atual.
 */
function calcularMesesDecimo(
  admissionDate: string | null | undefined,
  year: number,
  today: Date,
): { meses: number[]; semAdmissao: boolean } {
  if (!admissionDate) {
    return { meses: Array.from({ length: 12 }, (_, i) => i + 1), semAdmissao: true }
  }

  const [ay, am, ad] = admissionDate.split('-').map(Number)
  const curY = today.getFullYear()
  const curM = today.getMonth() + 1
  const ultimoMes = year < curY ? 12 : year > curY ? 0 : curM

  const meses: number[] = []
  for (let m = 1; m <= ultimoMes; m++) {
    if (ay > year) continue
    if (ay === year && am > m) continue

    const diasNoMes = new Date(year, m, 0).getDate()
    const mesDaAdmissao = ay === year && am === m
    const inicioDia = mesDaAdmissao ? ad : 1
    const diasTrabalhados = diasNoMes - inicioDia + 1
    // Conta o mês com 15 dias ou mais trabalhados, ou o mês da própria admissão
    if (diasTrabalhados >= 15 || mesDaAdmissao) meses.push(m)
  }

  return { meses, semAdmissao: false }
}

export function Decimo13Modal({ isOpen, onClose, colaboradores }: Decimo13ModalProps) {
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i)

  const [selectedProfileId, setSelectedProfileId] = useState('')
  const [year, setYear] = useState(currentYear.toString())
  const [parcela, setParcela] = useState<Parcela>('ambas')

  // Mesma regra do "Entra na Folha?" usada pela folha e pelo simulador de rescisão
  const eligibleColaboradores = useMemo(() => {
    return colaboradores
      .filter((c) => c.entra_folha !== false)
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [colaboradores])

  const selectedColaborador = useMemo(() => {
    return eligibleColaboradores.find((c) => c.id === selectedProfileId) || null
  }, [eligibleColaboradores, selectedProfileId])

  const simulacao = useMemo(() => {
    if (!selectedColaborador) return null

    const salarioBase = Number(selectedColaborador.base_salary) || 0
    const { meses, semAdmissao } = calcularMesesDecimo(
      selectedColaborador.admission_date,
      Number(year),
      new Date(),
    )

    const valorAvo = salarioBase / 12
    const valorTotal13 = valorAvo * meses.length
    const valorParcela = valorTotal13 / 2

    const mostraPrimeira = parcela === 'ambas' || parcela === 'primeira'
    const mostraSegunda = parcela === 'ambas' || parcela === 'segunda'
    const total = (mostraPrimeira ? valorParcela : 0) + (mostraSegunda ? valorParcela : 0)

    return {
      salarioBase,
      meses,
      semAdmissao,
      valorAvo,
      valorParcela,
      mostraPrimeira,
      mostraSegunda,
      total,
    }
  }, [selectedColaborador, year, parcela])

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col p-6 overflow-hidden">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500/10 rounded-lg text-amber-600">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl">Simular 13º Salário</DialogTitle>
              <DialogDescription>
                Estimativa das parcelas do 13º proporcional aos meses trabalhados no ano
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Aviso de simulação */}
        <div className="flex items-start gap-2.5 p-3 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-md">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Simulação estimada</strong> — não substitui o cálculo oficial. Não inclui INSS,
            IRRF nem outros encargos, e não considera horas extras ou bônus.
          </div>
        </div>

        {/* Parâmetros da Simulação */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-muted/40 rounded-lg border">
          <div className="space-y-1">
            <Label htmlFor="decimo13-colaborador" className="text-xs">
              Colaborador
            </Label>
            <Select value={selectedProfileId} onValueChange={setSelectedProfileId}>
              <SelectTrigger id="decimo13-colaborador">
                <SelectValue placeholder="Selecione o colaborador" />
              </SelectTrigger>
              <SelectContent>
                {eligibleColaboradores.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="decimo13-ano" className="text-xs">
              Ano de referência
            </Label>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger id="decimo13-ano">
                <SelectValue placeholder="Ano" />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={y.toString()}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="decimo13-parcela" className="text-xs">
              Parcelas a simular
            </Label>
            <Select value={parcela} onValueChange={(v) => setParcela(v as Parcela)}>
              <SelectTrigger id="decimo13-parcela">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PARCELAS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedColaborador && (
            <div className="md:col-span-3 flex flex-wrap items-center gap-4 pt-2 border-t text-xs text-muted-foreground">
              <span>
                Admissão:{' '}
                <strong className="text-foreground">
                  {selectedColaborador.admission_date
                    ? new Date(selectedColaborador.admission_date + 'T00:00:00').toLocaleDateString(
                        'pt-BR',
                      )
                    : 'Não cadastrada'}
                </strong>
              </span>
              <span>
                Salário Base:{' '}
                <strong className="text-foreground">
                  {formatCurrency(selectedColaborador.base_salary || 0)}
                </strong>
              </span>
              <span>
                Cargo:{' '}
                <strong className="text-foreground">{selectedColaborador.role || 'Geral'}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Resultados */}
        <div className="flex-1 overflow-auto border rounded-lg p-4 space-y-4">
          {!selectedColaborador || !simulacao ? (
            <div className="flex flex-col items-center justify-center p-10 text-muted-foreground text-center">
              <UserCheck className="h-10 w-10 opacity-30 mb-2" />
              <p className="text-sm font-medium">
                Selecione um colaborador acima para simular o 13º.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Serão calculados os meses trabalhados, a 1ª e a 2ª parcela.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {simulacao.semAdmissao && (
                <div className="flex items-start gap-2 p-2.5 text-xs bg-muted/60 border rounded-md text-muted-foreground">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Data de admissão não cadastrada: o cálculo considera o ano inteiro (12 meses).
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                <div className="bg-muted/40 p-2.5 rounded border text-center">
                  <span className="text-[11px] text-muted-foreground block">Meses trabalhados</span>
                  <strong className="text-sm">{simulacao.meses.length}/12</strong>
                </div>
                <div className="bg-muted/40 p-2.5 rounded border text-center">
                  <span className="text-[11px] text-muted-foreground block">Avo mensal (÷ 12)</span>
                  <strong className="text-sm">{formatCurrency(simulacao.valorAvo)}</strong>
                </div>
                <div className="bg-muted/40 p-2.5 rounded border text-center">
                  <span className="text-[11px] text-muted-foreground block">13º proporcional</span>
                  <strong className="text-sm">
                    {formatCurrency(simulacao.valorAvo * simulacao.meses.length)}
                  </strong>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Meses contados (com 15 dias ou mais de trabalho)
                </h4>
                <p className="text-sm">
                  {simulacao.meses.length > 0
                    ? simulacao.meses.map((m) => MESES_CURTOS[m - 1]).join(', ')
                    : 'Nenhum mês contado no período.'}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Detalhamento do 13º
                </h4>
                <div className="divide-y border rounded-lg bg-card">
                  {simulacao.mostraPrimeira && (
                    <div className="flex items-center justify-between p-3 text-sm">
                      <div>
                        <div className="font-medium">1ª Parcela</div>
                        <div className="text-xs text-muted-foreground">
                          (Salário ÷ 12 × {simulacao.meses.length} meses) ÷ 2, sem descontos
                        </div>
                      </div>
                      <span className="font-semibold">
                        {formatCurrency(simulacao.valorParcela)}
                      </span>
                    </div>
                  )}
                  {simulacao.mostraSegunda && (
                    <div className="flex items-center justify-between p-3 text-sm">
                      <div>
                        <div className="font-medium">2ª Parcela</div>
                        <div className="text-xs text-muted-foreground">
                          (Salário ÷ 12 × {simulacao.meses.length} meses) ÷ 2, sem INSS/IR
                        </div>
                      </div>
                      <span className="font-semibold">
                        {formatCurrency(simulacao.valorParcela)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <Card className="bg-primary/5 border-primary/30">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium uppercase text-muted-foreground block">
                      Total do 13º simulado
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Soma das parcelas selecionadas acima
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-primary">
                    {formatCurrency(simulacao.total)}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-3 border-t">
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
