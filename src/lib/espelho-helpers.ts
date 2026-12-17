import { format } from 'date-fns'

export interface DayRow {
  data: string // 'yyyy-MM-dd'
  horas_calculadas: number | null | undefined
}

export interface WeekSubtotal {
  weekKey: string
  label: string
  total: number
}

/**
 * Agrupa os dias por semana (domingo → sábado, mesma grade do calendário) e
 * calcula o subtotal de horas de cada semana. Usa date-fns startOfWeek/endOfWeek
 * no padrão do calendário da própria página.
 */
export function computeWeekSubtotals(rows: DayRow[]): WeekSubtotal[] {
  const groups = new Map<string, { start: Date; end: Date; total: number }>()

  for (const row of rows) {
    const total = Number(row.horas_calculadas) || 0
    if (!total) continue

    const date = new Date(`${row.data}T00:00:00`)
    // startOfWeek/endOfWeek com weekStartsOn=0 (domingo) — igual à grade do calendário
    const wkStart = startOfWeekLocal(date)
    const wkEnd = new Date(wkStart)
    wkEnd.setDate(wkEnd.getDate() + 6)

    const key = format(wkStart, 'yyyy-MM-dd')
    const group = groups.get(key)
    if (group) {
      group.total += total
    } else {
      groups.set(key, { start: wkStart, end: wkEnd, total })
    }
  }

  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, g]) => ({
      weekKey: key,
      label: `${format(g.start, 'dd/MM')} – ${format(g.end, 'dd/MM')}`,
      total: g.total,
    }))
}

function startOfWeekLocal(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay() // 0 = domingo
  d.setDate(d.getDate() - day)
  d.setHours(0, 0, 0, 0)
  return d
}

/** Jornada diária alvo: 8h24 = 504 minutos. */
export const TARGET_DAILY_MINUTES = 8 * 60 + 24
/** Tolerância de atraso na entrada: 15 minutos. */
export const LATE_TOLERANCE_MINUTES = 15

export interface BonificacaoMotivo {
  dia: string // dd/MM
  texto: string
}

export interface BonificacaoStatus {
  ok: boolean
  motivos: BonificacaoMotivo[]
  /** Número de dias avaliados com jornada completa (4 batidas). */
  diasAvaliados: number
}

/**
 * Avalia a bonificação no mês/competência exibida no espelho:
 * - cumprir a jornada diária de 8h24 (com tolerância de 5 min por dia);
 * - nenhum dia com atraso na entrada superior a 15 minutos.
 */
export function computeBonificacao(
  rows: DayRow[],
  schedules: { day_of_week: number; entry_time: string | null }[],
): BonificacaoStatus {
  const entryMap = new Map<number, number>()
  for (const s of schedules) {
    if (s.entry_time) {
      entryMap.set(s.day_of_week, parseMinutes(s.entry_time))
    }
  }

  if (rows.length === 0) {
    // Sem dados no período: neutro (não penaliza o colaborador)
    return { ok: true, motivos: [], diasAvaliados: 0 }
  }

  const motivos: BonificacaoMotivo[] = []
  let diasAvaliados = 0

  for (const row of rows) {
    const rec = row as any
    if (!rec || (!rec.entrada && !rec.saida)) continue

    const date = new Date(`${row.data}T00:00:00`)
    const diaLabel = format(date, 'dd/MM')
    const expected = entryMap.get(date.getDay())

    const entrada = rec.entrada as string | null
    const saida = rec.saida as string | null

    if (!entrada) {
      motivos.push({ dia: diaLabel, texto: `Sem registro de entrada em ${diaLabel}` })
      continue
    }

    // Atraso na entrada
    if (expected !== undefined) {
      const diff = parseMinutes(entrada) - expected
      if (diff > LATE_TOLERANCE_MINUTES) {
        motivos.push({
          dia: diaLabel,
          texto: `Atraso de ${diff} min na entrada em ${diaLabel}`,
        })
      }
    }

    // Jornada cumprida (8h24), considerando almoço real ou automático
    if (saida) {
      diasAvaliados++
      const worked = computeWorkedMinutes(rec)
      if (worked !== null && worked < TARGET_DAILY_MINUTES - 5) {
        const falta = TARGET_DAILY_MINUTES - worked
        motivos.push({
          dia: diaLabel,
          texto: `Jornada ${formatMinutes(worked)} em ${diaLabel} (faltaram ${falta} min para 08:24)`,
        })
      }
    }
  }

  return { ok: motivos.length === 0, motivos, diasAvaliados }
}

function parseMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/**
 * Minutos trabalhados de um dia, a partir das 4 batidas de pontos_diarios.
 * Considera o almoço registrado (manual ou automático) — mesma fórmula de
 * horas_calculadas usada no espelho.
 */
function computeWorkedMinutes(rec: {
  entrada: string | null
  saida_almoco: string | null
  retorno_almoco: string | null
  saida: string | null
}): number | null {
  if (!rec.entrada || !rec.saida) return null
  if (!rec.saida_almoco || !rec.retorno_almoco) {
    // Sem almoço registrado: jornada total entrada→saída (não é o fluxo padrão
    // com almoço automático, mas mantém o cálculo honesto)
    const total = parseMinutes(rec.saida) - parseMinutes(rec.entrada)
    return total > 0 ? total : null
  }
  const total =
    parseMinutes(rec.saida_almoco) -
    parseMinutes(rec.entrada) +
    (parseMinutes(rec.saida) - parseMinutes(rec.retorno_almoco))
  return total > 0 ? total : null
}

function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
