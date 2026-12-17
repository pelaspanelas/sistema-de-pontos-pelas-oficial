import { LancamentoDecimo } from '@/components/folha-pagamento/LancamentosDecimo'

export interface HoleriteDecimoData {
  nome: string
  cargo: string
  cpf: string
  admissao: string | null
  ano: number
  meses: number[] // 1..12
  semAdmissao: boolean
  salarioBase: number
  valorAvo: number
  valorPrimeira: number
  valorSegunda: number
}

interface HoleriteDecimoPrintProps {
  data: HoleriteDecimoData
  companyLogoUrl?: string | null
  /**
   * Lançamentos do 13º do colaborador (mesmos dados da tabela interna do
   * simulador). Créditos entram como proventos, débitos como descontos.
   * Sem lançamentos, o demonstrativo fica exatamente como antes.
   */
  lancamentos?: LancamentoDecimo[]
  /** 13º − descontos + créditos, coerente com o rodapé do simulador */
  valorFinal?: number
}

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

export function HoleriteDecimoPrint({
  data,
  companyLogoUrl,
  lancamentos = [],
  valorFinal,
}: HoleriteDecimoPrintProps) {
  const total = data.valorPrimeira + data.valorSegunda
  const temLancamentos = lancamentos.length > 0
  const valorFinalReceber = valorFinal ?? total

  return (
    <div
      className="w-full max-w-[210mm] mx-auto box-border h-[148mm] p-4 text-black font-sans bg-white relative"
      style={{ pageBreakInside: 'avoid' }}
    >
      <div className="border border-black p-3 mb-3">
        <div className="flex justify-between items-center border-b border-black pb-2 mb-2">
          <div className="flex items-center gap-4">
            {companyLogoUrl && (
              <img src={companyLogoUrl} alt="Logo" className="max-h-12 object-contain" />
            )}
            <div>
              <h1 className="text-lg font-bold uppercase tracking-tight">Pelas Panelas</h1>
              <p className="text-[10px]">CNPJ: 00.000.000/0001-00</p>
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-sm font-bold uppercase">
              Demonstrativo de Pagamento — 13º Salário
            </h2>
            <p className="font-semibold text-xs">Referência: Exercício {data.ano}</p>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 text-[10px]">
          <div className="col-span-5">
            <p className="text-gray-600 text-[9px]">Nome do Funcionário</p>
            <p className="font-bold truncate">{data.nome}</p>
          </div>
          <div className="col-span-4">
            <p className="text-gray-600 text-[9px]">Função</p>
            <p className="font-bold truncate">{data.cargo || 'Não informada'}</p>
          </div>
          <div className="col-span-2">
            <p className="text-gray-600 text-[9px]">CPF</p>
            <p className="font-bold truncate">{data.cpf || 'Não informado'}</p>
          </div>
          <div className="col-span-1">
            <p className="text-gray-600 text-[9px]">Admissão</p>
            <p className="font-bold">
              {data.admissao
                ? new Date(data.admissao + 'T00:00:00').toLocaleDateString('pt-BR')
                : '—'}
            </p>
          </div>
        </div>
      </div>

      <table className="w-full border-collapse border border-black mb-3 text-[10px]">
        <thead>
          <tr>
            <th className="border-b border-black border-r py-1 px-2 text-left w-12">Cód</th>
            <th className="border-b border-black border-r py-1 px-2 text-left">Descrição</th>
            <th className="border-b border-black border-r py-1 px-2 text-right w-24">Proventos</th>
            <th className="border-b border-black py-1 px-2 text-right w-24">Referência</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border-r border-black py-0.5 px-2">001</td>
            <td className="border-r border-black py-0.5 px-2">Salário Base</td>
            <td className="border-r border-black py-0.5 px-2 text-right"></td>
            <td className="py-0.5 px-2 text-right">{formatCurrency(data.salarioBase)}</td>
          </tr>
          <tr>
            <td className="border-r border-black py-0.5 px-2">901</td>
            <td className="border-r border-black py-0.5 px-2">
              13º Salário Proporcional ({data.meses.length}/12 avos)
            </td>
            <td className="border-r border-black py-0.5 px-2 text-right">
              {formatCurrency(total)}
            </td>
            <td className="py-0.5 px-2 text-right">{data.meses.length}/12</td>
          </tr>
          <tr>
            <td className="border-r border-black py-0.5 px-2">902</td>
            <td className="border-r border-black py-0.5 px-2">1ª Parcela — pagamento dia 30/11</td>
            <td className="border-r border-black py-0.5 px-2 text-right">
              {formatCurrency(data.valorPrimeira)}
            </td>
            <td className="py-0.5 px-2 text-right"></td>
          </tr>
          <tr>
            <td className="border-r border-black py-0.5 px-2">903</td>
            <td className="border-r border-black py-0.5 px-2">2ª Parcela — pagamento dia 20/12</td>
            <td className="border-r border-black py-0.5 px-2 text-right">
              {formatCurrency(data.valorSegunda)}
            </td>
            <td className="py-0.5 px-2 text-right"></td>
          </tr>
          {temLancamentos &&
            lancamentos.map((l, i) => (
              <tr key={l.id}>
                <td className="border-r border-black py-0.5 px-2">{String(940 + i)}</td>
                <td className="border-r border-black py-0.5 px-2">
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${
                      l.categoria === 'credito' ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  ></span>
                  {l.descricao}
                </td>
                {/* Crédito soma nos proventos; débito aparece como valor negativo */}
                <td className="border-r border-black py-0.5 px-2 text-right">
                  {l.categoria === 'credito'
                    ? formatCurrency(l.valor)
                    : `-${formatCurrency(l.valor)}`}
                </td>
                <td className="py-0.5 px-2 text-right"></td>
              </tr>
            ))}
          {Array.from({
            length: Math.max(0, 6 - 4 - (temLancamentos ? lancamentos.length : 0)),
          }).map((_, i) => (
            <tr key={`empty-${i}`}>
              <td className="border-r border-black py-0.5 px-2 h-4"></td>
              <td className="border-r border-black py-0.5 px-2"></td>
              <td className="border-r border-black py-0.5 px-2"></td>
              <td className="py-0.5 px-2"></td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex items-start gap-2 text-[9px] mb-3">
        <span className="font-semibold shrink-0">Meses considerados:</span>
        <span>
          {data.meses.length > 0
            ? data.meses.map((m) => MESES[m - 1]).join(', ')
            : 'Nenhum mês contado no período.'}
          {data.semAdmissao
            ? ' (data de admissão não cadastrada — considerados os 12 meses do ano)'
            : ' (mês da admissão conta; demais meses com 15 dias ou mais de trabalho)'}
        </span>
      </div>

      <div className="border border-black flex">
        <div className="w-1/2 p-2 text-[9px] border-r border-black flex flex-col justify-between">
          <p>DECLARO TER RECEBIDO A IMPORTÂNCIA LÍQUIDA DISCRIMINADA NESTE RECIBO.</p>
          <div className="mt-8 text-center flex flex-col items-center">
            <div className="w-3/4 border-t border-black mb-1"></div>
            <p>Assinatura do Funcionário</p>
            <p className="mt-1">Data: ___/___/_____</p>
          </div>
        </div>
        <div className="w-1/2 flex flex-col">
          <div className="flex border-b border-black flex-1">
            <div className="w-1/2 p-1.5 border-r border-black">
              <p className="text-gray-600 text-[9px] mb-0.5">1ª Parcela (30/11)</p>
              <p className="font-bold text-right text-[10px]">
                {formatCurrency(data.valorPrimeira)}
              </p>
            </div>
            <div className="w-1/2 p-1.5">
              <p className="text-gray-600 text-[9px] mb-0.5">2ª Parcela (20/12)</p>
              <p className="font-bold text-right text-[10px]">
                {formatCurrency(data.valorSegunda)}
              </p>
            </div>
          </div>
          {temLancamentos && (
            <div className="p-2 flex justify-between items-center text-[10px] border-b border-black">
              <p className="font-semibold">Total de Descontos:</p>
              <p className="font-bold text-right">
                {formatCurrency(
                  lancamentos
                    .filter((l) => l.categoria === 'debito')
                    .reduce((acc, l) => acc + Number(l.valor), 0),
                )}
              </p>
            </div>
          )}
          <div className="p-2 flex justify-between items-center bg-gray-50">
            <p className="font-bold text-[10px]">
              {temLancamentos ? 'Valor Final a Receber:' : 'Total do 13º:'}
            </p>
            <p className="font-bold text-sm">{formatCurrency(valorFinalReceber)}</p>
          </div>
        </div>
      </div>
      <div className="w-full border-t border-dashed border-gray-400 absolute bottom-0 left-0"></div>
    </div>
  )
}
