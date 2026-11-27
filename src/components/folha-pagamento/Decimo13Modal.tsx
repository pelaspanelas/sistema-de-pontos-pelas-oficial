import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import {
  Gift,
  AlertTriangle,
  UserCheck,
  Info,
  Printer,
  Calculator,
  CalendarClock,
} from 'lucide-react'
import {
  HoleriteDecimoPrint,
  HoleriteDecimoData,
} from '@/components/folha-pagamento/HoleriteDecimo'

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
type ModoCalculo = 'atual' | 'completar_ano'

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
 * Sem data de admissão, conta o ano inteiro.
 * No modo "atual", o ano corrente conta até o mês atual;
 * no modo "completar_ano", conta até dezembro (projeção).
 */
function calcularMesesDecimo(
  admissionDate: string | null | undefined,
  year: number,
  today: Date,
  modo: ModoCalculo,
): { meses: number[]; semAdmissao: boolean } {
  if (!admissionDate) {
    return { meses: Array.from({ length: 12 }, (_, i) => i + 1), semAdmissao: true }
  }

  const [ay, am, ad] = admissionDate.split('-').map(Number)
  const curY = today.getFullYear()
  const curM = today.getMonth() + 1
  const ultimoMes = year < curY ? 12 : year > curY ? 0 : modo === 'completar_ano' ? 12 : curM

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
  const today = useMemo(() => new Date(), [])
  const currentYear = today.getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i)

  const [selectedProfileId, setSelectedProfileId] = useState('')
  const [year, setYear] = useState(currentYear.toString())
  const [parcela, setParcela] = useState<Parcela>('ambas')
  const [modo, setModo] = useState<ModoCalculo>('atual')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Mesma regra do "Entra na Folha?" usada pela folha e pelo simulador de rescisão
  const eligibleColaboradores = useMemo(() => {
    return colaboradores
      .filter((c) => c.entra_folha !== false)
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [colaboradores])

  // Mantém o colaborador individual sincronizado com a seleção múltipla
  useEffect(() => {
    setSelectedProfileId((prev) => {
      if (selectedIds.size === 1) {
        return Array.from(selectedIds)[0]
      }
      if (selectedIds.size === 0) return ''
      return prev && selectedIds.has(prev) ? prev : ''
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds])

  const selectedColaborador = useMemo(() => {
    return eligibleColaboradores.find((c) => c.id === selectedProfileId) || null
  }, [eligibleColaboradores, selectedProfileId])

  const simulacao = useMemo(() => {
    if (!selectedColaborador) return null

    const salarioBase = Number(selectedColaborador.base_salary) || 0
    const { meses, semAdmissao } = calcularMesesDecimo(
      selectedColaborador.admission_date,
      Number(year),
      today,
      modo,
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
  }, [selectedColaborador, year, parcela, modo, today])

  // Simulação para cada colaborador da seleção múltipla
  const simulacoesSelecao = useMemo(() => {
    return Array.from(selectedIds)
      .map((id) => eligibleColaboradores.find((c) => c.id === id))
      .filter((c): c is ColaboradorDecimoOption => !!c)
      .map((c) => {
        const salarioBase = Number(c.base_salary) || 0
        const { meses, semAdmissao } = calcularMesesDecimo(
          c.admission_date,
          Number(year),
          today,
          modo,
        )
        const valorAvo = salarioBase / 12
        const valorTotal13 = valorAvo * meses.length
        const valorParcela = valorTotal13 / 2
        const valorPrimeira = parcela === 'segunda' ? 0 : valorParcela
        const valorSegunda = parcela === 'primeira' ? 0 : valorParcela
        return {
          colaborador: c,
          salarioBase,
          meses,
          semAdmissao,
          valorAvo,
          valorPrimeira,
          valorSegunda,
        }
      })
  }, [selectedIds, eligibleColaboradores, year, modo, parcela, today])

  const totaisSelecao = useMemo(() => {
    return simulacoesSelecao.reduce(
      (acc, s) => ({
        primeira: acc.primeira + s.valorPrimeira,
        segunda: acc.segunda + s.valorSegunda,
        total: acc.total + s.valorPrimeira + s.valorSegunda,
      }),
      { primeira: 0, segunda: 0, total: 0 },
    )
  }, [simulacoesSelecao])

  const toggleColaborador = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleTodos = () => {
    setSelectedIds((prev) => {
      if (prev.size === eligibleColaboradores.length) return new Set()
      return new Set(eligibleColaboradores.map((c) => c.id))
    })
  }

  // ===== Holerite do 13º (somente geração/visualização e impressão) =====
  const [holeriteOpen, setHoleriteOpen] = useState(false)
  const printAreaRef = useRef<HTMLDivElement>(null)

  // Logo da empresa salvo pela própria folha (mesma chave usada no holerite mensal)
  const companyLogoUrl = useMemo(() => {
    try {
      return window.localStorage.getItem('companyLogoUrl')
    } catch {
      return null
    }
  }, [])

  const holeriteData: HoleriteDecimoData | null = useMemo(() => {
    if (!simulacao || !selectedColaborador) return null
    return {
      nome: selectedColaborador.name,
      cargo: selectedColaborador.role || '',
      cpf: '',
      admissao: selectedColaborador.admission_date || null,
      ano: Number(year),
      meses: simulacao.meses,
      semAdmissao: simulacao.semAdmissao,
      salarioBase: simulacao.salarioBase,
      valorAvo: simulacao.valorAvo,
      valorPrimeira: simulacao.mostraPrimeira ? simulacao.valorParcela : 0,
      valorSegunda: simulacao.mostraSegunda ? simulacao.valorParcela : 0,
    }
  }, [simulacao, selectedColaborador, year])

  const handleGerarHolerite = () => {
    if (!holeriteData) return
    setHoleriteOpen(true)
  }

  const handlePrintHolerite = () => {
    printAreaRef.current?.classList.add('decimo13-print-active')
    window.print()
    window.setTimeout(() => {
      printAreaRef.current?.classList.remove('decimo13-print-active')
    }, 500)
  }

  return (
    <>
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
              <strong>Simulação estimada</strong> — não substitui o cálculo oficial. Não inclui
              INSS, IRRF nem outros encargos, e não considera horas extras ou bônus. Nada é gravado
              no banco: este holerite é apenas para visualização e impressão.
            </div>
          </div>

          {/* Parâmetros da Simulação */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-muted/40 rounded-lg border">
            <div className="space-y-1">
              <Label htmlFor="decimo13-colaborador" className="text-xs">
                Colaborador
              </Label>
              <Select
                value={selectedProfileId}
                onValueChange={(v) => {
                  setSelectedProfileId(v)
                  setSelectedIds(new Set([v]))
                }}
              >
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

            {/* Modo de cálculo: atual x até completar o ano */}
            <fieldset className="md:col-span-3 space-y-2 pt-2 border-t">
              <legend className="text-xs font-medium">Modo de cálculo</legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <label
                  htmlFor="decimo13-modo-atual"
                  className="flex items-start gap-2 p-3 rounded-md border cursor-pointer hover:bg-muted/60 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                >
                  <Checkbox
                    id="decimo13-modo-atual"
                    checked={modo === 'atual'}
                    onCheckedChange={(checked) => checked && setModo('atual')}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="text-sm font-medium block">Cálculo atual</span>
                    <span className="text-xs text-muted-foreground">
                      Considera os meses trabalhados até o mês corrente (ex.: estamos no mês 11 →
                      11/12).
                    </span>
                  </div>
                </label>
                <label
                  htmlFor="decimo13-modo-completar"
                  className="flex items-start gap-2 p-3 rounded-md border cursor-pointer hover:bg-muted/60 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                >
                  <Checkbox
                    id="decimo13-modo-completar"
                    checked={modo === 'completar_ano'}
                    onCheckedChange={(checked) => checked && setModo('completar_ano')}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="text-sm font-medium block">Cálculo até completar o ano</span>
                    <span className="text-xs text-muted-foreground">
                      Considera os meses até DEZEMBRO (ex.: admitido em outubro → 3 meses). 1ª
                      parcela dia 30/11 e 2ª parcela dia 20/12.
                    </span>
                  </div>
                </label>
              </div>
            </fieldset>

            {selectedColaborador && (
              <div className="md:col-span-3 flex flex-wrap items-center gap-4 pt-2 border-t text-xs text-muted-foreground">
                <span>
                  Admissão:{' '}
                  <strong className="text-foreground">
                    {selectedColaborador.admission_date
                      ? new Date(
                          selectedColaborador.admission_date + 'T00:00:00',
                        ).toLocaleDateString('pt-BR')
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
                    <span className="text-[11px] text-muted-foreground block">
                      Meses trabalhados
                    </span>
                    <strong className="text-sm">{simulacao.meses.length}/12</strong>
                  </div>
                  <div className="bg-muted/40 p-2.5 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">
                      Avo mensal (÷ 12)
                    </span>
                    <strong className="text-sm">{formatCurrency(simulacao.valorAvo)}</strong>
                  </div>
                  <div className="bg-muted/40 p-2.5 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">
                      13º proporcional
                    </span>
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
                          <div className="font-medium">
                            1ª Parcela {modo === 'completar_ano' && '(30/11)'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            (Salário ÷ 12 × {simulacao.meses.length} meses) ÷ 2, sem descontos
                            {modo === 'completar_ano' && ' — pagamento dia 30/11'}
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
                          <div className="font-medium">
                            2ª Parcela {modo === 'completar_ano' && '(20/12)'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            (Salário ÷ 12 × {simulacao.meses.length} meses) ÷ 2, sem INSS/IR
                            {modo === 'completar_ano' && ' — pagamento dia 20/12'}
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

            {/* Seleção de todos os colaboradores + total geral */}
            <div className="border rounded-lg p-4 space-y-3 bg-card">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="decimo13-selecionar-todos"
                    checked={
                      eligibleColaboradores.length > 0 &&
                      selectedIds.size === eligibleColaboradores.length
                    }
                    onCheckedChange={toggleTodos}
                  />
                  <Label
                    htmlFor="decimo13-selecionar-todos"
                    className="text-sm font-medium cursor-pointer"
                  >
                    Selecionar todos os colaboradores ({eligibleColaboradores.length})
                  </Label>
                </div>
                <span className="text-xs text-muted-foreground">
                  {selectedIds.size} selecionado(s)
                </span>
              </div>

              {eligibleColaboradores.length > 0 && (
                <div className="max-h-40 overflow-auto border rounded-md divide-y">
                  {eligibleColaboradores.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-muted/50"
                    >
                      <Checkbox
                        checked={selectedIds.has(c.id)}
                        onCheckedChange={() => toggleColaborador(c.id)}
                        aria-label={`Selecionar ${c.name}`}
                      />
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatCurrency(Number(c.base_salary) || 0)}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-muted/40 p-2.5 rounded border text-center">
                  <span className="text-[11px] text-muted-foreground block">
                    Total 1ª parcela (30/11)
                  </span>
                  <strong className="text-sm">{formatCurrency(totaisSelecao.primeira)}</strong>
                </div>
                <div className="bg-muted/40 p-2.5 rounded border text-center">
                  <span className="text-[11px] text-muted-foreground block">
                    Total 2ª parcela (20/12)
                  </span>
                  <strong className="text-sm">{formatCurrency(totaisSelecao.segunda)}</strong>
                </div>
                <div className="bg-primary/5 border-primary/30 p-2.5 rounded border text-center">
                  <span className="text-[11px] text-muted-foreground block">Valor total geral</span>
                  <strong className="text-sm text-primary">
                    {formatCurrency(totaisSelecao.total)}
                  </strong>
                  <span className="text-[10px] text-muted-foreground block">
                    {simulacoesSelecao.length} colab. na soma
                  </span>
                </div>
              </div>
              {selectedIds.size === 0 && (
                <p className="text-xs text-muted-foreground">
                  Marque colaboradores na lista acima (ou "Selecionar todos") para somar o 13º da
                  seleção.
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t gap-2">
            <Button
              variant="outline"
              onClick={handleGerarHolerite}
              disabled={!simulacao}
              title="Gera um holerite do 13º (somente visualização, sem gravar)"
            >
              <Printer className="w-4 h-4 mr-2" />
              Gerar Holerite do 13º
            </Button>
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pré-visualização do holerite do 13º */}
      <Dialog open={holeriteOpen} onOpenChange={setHoleriteOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-6 overflow-hidden">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-amber-500/10 rounded-lg text-amber-600">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl">Holerite do 13º — Pré-visualização</DialogTitle>
                <DialogDescription>
                  Demonstrativo estimado do 13º salário, com as datas de pagamento das parcelas.
                  Somente visualização — nada é gravado no banco.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto border rounded-lg bg-muted/30 p-4">
            {holeriteData && (
              <HoleriteDecimoPrint data={holeriteData} companyLogoUrl={companyLogoUrl} />
            )}
          </div>

          <div className="flex justify-end pt-3 border-t gap-2">
            <Button onClick={handlePrintHolerite}>
              <Printer className="w-4 h-4 mr-2" />
              Imprimir
            </Button>
            <Button variant="outline" onClick={() => setHoleriteOpen(false)}>
              Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Área de impressão do holerite do 13º (fora do Dialog, visível só na impressão) */}
      <div ref={printAreaRef} className="decimo13-print-area hidden print:hidden">
        {holeriteData && (
          <HoleriteDecimoPrint data={holeriteData} companyLogoUrl={companyLogoUrl} />
        )}
      </div>
    </>
  )
}
