import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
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
import { Gift, AlertTriangle, UserCheck, Info, Printer, CalendarClock } from 'lucide-react'
import {
  HoleriteDecimoPrint,
  HoleriteDecimoData,
} from '@/components/folha-pagamento/HoleriteDecimo'
import { LancamentosDecimo, LancamentoDecimo } from '@/components/folha-pagamento/LancamentosDecimo'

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

type ModoCalculo = 'atual' | 'completar_ano'

const TODOS_ID = '__todos__'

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

const MODOS: { id: ModoCalculo; label: string }[] = [
  { id: 'atual', label: 'Cálculo atual' },
  { id: 'completar_ano', label: 'Cálculo até completar o ano' },
]

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

const formatDateBR = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR')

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

interface SimulacaoColaborador {
  colaborador: ColaboradorDecimoOption
  salarioBase: number
  meses: number[]
  semAdmissao: boolean
  valorAvo: number
  valor13: number
  valorParcela: number
}

function simularColaborador(
  c: ColaboradorDecimoOption,
  year: number,
  today: Date,
  modo: ModoCalculo,
): SimulacaoColaborador {
  const salarioBase = Number(c.base_salary) || 0
  const { meses, semAdmissao } = calcularMesesDecimo(c.admission_date, year, today, modo)
  const valorAvo = salarioBase / 12
  const valor13 = valorAvo * meses.length
  const valorParcela = valor13 / 2
  return { colaborador: c, salarioBase, meses, semAdmissao, valorAvo, valor13, valorParcela }
}

export function Decimo13Modal({ isOpen, onClose, colaboradores }: Decimo13ModalProps) {
  const today = useMemo(() => new Date(), [])
  const currentYear = today.getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i)

  // '__todos__' = soma de todos os colaboradores que entram na folha
  const [selectedProfileId, setSelectedProfileId] = useState('')
  const [year, setYear] = useState(currentYear.toString())
  const [modo, setModo] = useState<ModoCalculo>('atual')

  // Mesma regra do "Entra na Folha?" usada pela folha e pelo simulador de rescisão
  const eligibleColaboradores = useMemo(() => {
    return colaboradores
      .filter((c) => c.entra_folha !== false)
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [colaboradores])

  // Se o colaborador selecionado sai do filtro "Entra na Folha?", volta para vazio
  useEffect(() => {
    if (
      selectedProfileId &&
      selectedProfileId !== TODOS_ID &&
      !eligibleColaboradores.some((c) => c.id === selectedProfileId)
    ) {
      setSelectedProfileId('')
    }
  }, [eligibleColaboradores, selectedProfileId])

  const isTodos = selectedProfileId === TODOS_ID

  const selectedColaborador = useMemo(() => {
    return eligibleColaboradores.find((c) => c.id === selectedProfileId) || null
  }, [eligibleColaboradores, selectedProfileId])

  // Simulação do colaborador individual selecionado
  const simulacao = useMemo(() => {
    if (!selectedColaborador) return null
    return simularColaborador(selectedColaborador, Number(year), today, modo)
  }, [selectedColaborador, year, modo, today])

  // Simulação de cada colaborador (usada no modo "Todos os colaboradores")
  const simulacoesTodos = useMemo(() => {
    return eligibleColaboradores.map((c) => simularColaborador(c, Number(year), today, modo))
  }, [eligibleColaboradores, year, modo, today])

  const totaisTodos = useMemo(() => {
    return simulacoesTodos.reduce(
      (acc, s) => ({
        valor13: acc.valor13 + s.valor13,
        primeira: acc.primeira + s.valorParcela,
        segunda: acc.segunda + s.valorParcela,
        total: acc.total + s.valor13,
      }),
      { valor13: 0, primeira: 0, segunda: 0, total: 0 },
    )
  }, [simulacoesTodos])

  // ===== Holerite do 13º (somente geração/visualização e impressão) =====
  const [holeriteOpen, setHoleriteOpen] = useState(false)
  const printAreaRef = useRef<HTMLDivElement>(null)

  // Lançamentos do 13º do colaborador selecionado (mesmo dado da tabela interna),
  // replicados no holerite impresso como proventos/descontos.
  const [lancamentosHolerite, setLancamentosHolerite] = useState<LancamentoDecimo[]>([])
  const handleLancamentosChange = useCallback((lista: LancamentoDecimo[]) => {
    setLancamentosHolerite(lista)
  }, [])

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
      valorPrimeira: simulacao.valorParcela,
      valorSegunda: simulacao.valorParcela,
    }
  }, [simulacao, selectedColaborador, year])

  const totalDescontosHolerite = lancamentosHolerite
    .filter((l) => l.categoria === 'debito')
    .reduce((acc, l) => acc + Number(l.valor), 0)
  const totalCreditosHolerite = lancamentosHolerite
    .filter((l) => l.categoria === 'credito')
    .reduce((acc, l) => acc + Number(l.valor), 0)
  const valorFinalHolerite =
    (holeriteData ? holeriteData.valorPrimeira + holeriteData.valorSegunda : 0) -
    totalDescontosHolerite +
    totalCreditosHolerite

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

  const modoLabel = MODOS.find((m) => m.id === modo)?.label || ''
  const podeGerarHolerite = !!simulacao

  const semAdmissaoAtiva = isTodos
    ? simulacoesTodos.some((s) => s.semAdmissao)
    : !!simulacao?.semAdmissao

  const renderValorCard = (label: string, valor: string, destaque = false) => (
    <div
      className={`p-3 rounded border text-center ${
        destaque ? 'bg-primary/5 border-primary/30' : 'bg-muted/40'
      }`}
    >
      <span className="text-[11px] text-muted-foreground block">{label}</span>
      <strong className={`text-sm ${destaque ? 'text-primary' : ''}`}>{valor}</strong>
    </div>
  )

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

          {/* Parâmetros: colaborador, ano e modo de cálculo */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="decimo13-colaborador" className="text-xs">
                Colaborador
              </Label>
              <Select value={selectedProfileId} onValueChange={(v) => setSelectedProfileId(v)}>
                <SelectTrigger id="decimo13-colaborador">
                  <SelectValue placeholder="Selecione o colaborador" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS_ID}>
                    Todos os colaboradores ({eligibleColaboradores.length})
                  </SelectItem>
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
              <Label htmlFor="decimo13-modo" className="text-xs">
                Modo de cálculo
              </Label>
              <Select value={modo} onValueChange={(v) => setModo(v as ModoCalculo)}>
                <SelectTrigger id="decimo13-modo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODOS.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {modo === 'completar_ano' && (
                <span className="text-[11px] text-muted-foreground block">
                  1ª parcela dia 30/11 e 2ª parcela dia 20/12.
                </span>
              )}
            </div>
          </div>

          {/* Resultados */}
          <div className="flex-1 overflow-auto border rounded-lg p-4 space-y-4">
            {!selectedProfileId ? (
              <div className="flex flex-col items-center justify-center p-10 text-muted-foreground text-center">
                <UserCheck className="h-10 w-10 opacity-30 mb-2" />
                <p className="text-sm font-medium">
                  Selecione um colaborador acima para simular o 13º.
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Ou escolha "Todos os colaboradores" para ver o total somado.
                </p>
              </div>
            ) : isTodos ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Total de todos os colaboradores ({simulacoesTodos.length})
                  </h4>
                  <span className="text-xs bg-muted/60 border rounded px-2 py-1">
                    Cálculo: <strong>{modoLabel}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {renderValorCard('13º proporcional total', formatCurrency(totaisTodos.valor13))}
                  {renderValorCard(
                    modo === 'completar_ano' ? 'Total 1ª parcela (30/11)' : 'Total 1ª parcela',
                    formatCurrency(totaisTodos.primeira),
                  )}
                  {renderValorCard(
                    modo === 'completar_ano' ? 'Total 2ª parcela (20/12)' : 'Total 2ª parcela',
                    formatCurrency(totaisTodos.segunda),
                  )}
                  {renderValorCard('Valor total', formatCurrency(totaisTodos.total), true)}
                </div>

                <p className="text-xs text-muted-foreground">
                  Soma do 13º simulado de {simulacoesTodos.length} colaborador(es) que entram na
                  folha. Selecione um colaborador específico acima para ver os dados individuais e
                  gerar o holerite.
                </p>
              </div>
            ) : simulacao ? (
              <div className="space-y-4">
                {simulacao.semAdmissao && (
                  <div className="flex items-start gap-2 p-2.5 text-xs bg-muted/60 border rounded-md text-muted-foreground">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Data de admissão não cadastrada: o cálculo considera o ano inteiro (12 meses).
                    </span>
                  </div>
                )}

                {/* Dados do colaborador e do cálculo */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  <div className="bg-muted/40 p-3 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">Modo de cálculo</span>
                    <strong className="text-sm">{modoLabel}</strong>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                      {modo === 'completar_ano'
                        ? '1ª parcela 30/11 · 2ª parcela 20/12'
                        : `Contando até ${MESES_CURTOS[currentYear === Number(year) ? today.getMonth() : 11]}`}
                    </span>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">Admissão</span>
                    <strong className="text-sm">
                      {simulacao.colaborador.admission_date
                        ? formatDateBR(simulacao.colaborador.admission_date)
                        : 'Não cadastrada'}
                    </strong>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">Salário base</span>
                    <strong className="text-sm">{formatCurrency(simulacao.salarioBase)}</strong>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">Cargo</span>
                    <strong
                      className="text-sm truncate block"
                      title={simulacao.colaborador.role || ''}
                    >
                      {simulacao.colaborador.role || 'Geral'}
                    </strong>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">
                      Meses trabalhados
                    </span>
                    <strong className="text-sm">
                      {simulacao.meses.length}/12{' '}
                      <span className="text-[10px] text-muted-foreground font-normal">
                        (
                        {simulacao.meses.length > 0
                          ? simulacao.meses.map((m) => MESES_CURTOS[m - 1]).join(', ')
                          : 'nenhum mês contado'}
                        )
                      </span>
                    </strong>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border text-center">
                    <span className="text-[11px] text-muted-foreground block">
                      Avo mensal (salário ÷ 12)
                    </span>
                    <strong className="text-sm">{formatCurrency(simulacao.valorAvo)}</strong>
                  </div>
                </div>

                {/* Valores do 13º */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {renderValorCard(
                    '13º proporcional (avo × meses)',
                    formatCurrency(simulacao.valor13),
                  )}
                  {renderValorCard(
                    modo === 'completar_ano' ? 'Total 1ª parcela (30/11)' : 'Total 1ª parcela',
                    formatCurrency(simulacao.valorParcela),
                  )}
                  {renderValorCard(
                    modo === 'completar_ano' ? 'Total 2ª parcela (20/12)' : 'Total 2ª parcela',
                    formatCurrency(simulacao.valorParcela),
                  )}
                </div>

                <div className="bg-primary/5 border border-primary/30 rounded-lg p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium uppercase text-muted-foreground block">
                      Valor total do 13º
                    </span>
                    <span className="text-xs text-muted-foreground">
                      1ª + 2ª parcelas, sem descontos
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-primary">
                    {formatCurrency(simulacao.valor13)}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Lançamentos do 13º (o mesmo fluxo dos Lançamentos Manuais da folha).
                Individual: lista e desconta do valor final. "Todos": botão desabilitado. */}
            {selectedProfileId && (
              <LancamentosDecimo
                profileId={selectedProfileId}
                ano={Number(year)}
                valor13={isTodos ? totaisTodos.valor13 : (simulacao?.valor13 ?? 0)}
                onDataChange={handleLancamentosChange}
              />
            )}

            {semAdmissaoAtiva && isTodos && (
              <p className="text-xs text-muted-foreground">
                Alguns colaboradores estão sem data de admissão cadastrada: para eles o cálculo
                considera o ano inteiro (12 meses).
              </p>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t gap-2">
            <Button
              variant="outline"
              onClick={handleGerarHolerite}
              disabled={!podeGerarHolerite}
              title={
                podeGerarHolerite
                  ? 'Gera um holerite do 13º (somente visualização, sem gravar)'
                  : 'Selecione um colaborador específico para gerar o holerite'
              }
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
              <HoleriteDecimoPrint
                data={holeriteData}
                companyLogoUrl={companyLogoUrl}
                lancamentos={lancamentosHolerite}
                valorFinal={valorFinalHolerite}
              />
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

      {/* Área de impressão do holerite do 13º (portal no body, fora do #root,
          que fica escondido na impressão; idêntico à impressão em lote da folha) */}
      {createPortal(
        <div ref={printAreaRef} className="decimo13-print-area hidden print:hidden">
          {holeriteData && (
            <HoleriteDecimoPrint
              data={holeriteData}
              companyLogoUrl={companyLogoUrl}
              lancamentos={lancamentosHolerite}
              valorFinal={valorFinalHolerite}
            />
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
