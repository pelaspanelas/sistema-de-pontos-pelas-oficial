// Teste manual do cálculo do espelho: roda com `node scripts/espelho-helpers.test.mjs`
// após `npx tsc src/lib/espelho-helpers.ts --outDir /tmp/espelho-ns --module nodenext --target es2020`
// Ou importa a versão transpilada abaixo — aqui usamos re-implementação via ts-node-less:
// O arquivo importa o módulo TS transpilado pelo tsc do próprio projeto.
import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const tmp = mkdtempSync(join(tmpdir(), 'espelho-ns-'))
execSync(
  `npx tsc src/lib/espelho-helpers.ts --outDir ${JSON.stringify(tmp)} --module nodenext --target es2020 --moduleResolution nodenext --skipLibCheck`,
  { stdio: 'inherit' },
)

const { computeWeekSubtotals, computeBonificacao, TARGET_DAILY_MINUTES, LATE_TOLERANCE_MINUTES } =
  await import(pathToFileURL(join(tmp, 'espelho-helpers.js')).href)

function row(entrada, saidaAlmoco, retornoAlmoco, saida) {
  let horas = null
  if (entrada && saidaAlmoco && retornoAlmoco && saida) {
    const m = (t) => {
      const [h, mm] = t.split(':').map(Number)
      return h * 60 + mm
    }
    horas = (m(saidaAlmoco) - m(entrada) + (m(saida) - m(retornoAlmoco))) / 60
  }
  return {
    data: DATA_SHIFT,
    horas_calculadas: horas,
    entrada,
    saida_almoco: saidaAlmoco,
    retorno_almoco: retornoAlmoco,
    saida,
  }
}

let DATA_SHIFT = '2026-11-03'
const sched = [{ day_of_week: 2, entry_time: '08:00' }]

function fmt(total) {
  const h = Math.floor(total)
  const mins = Math.round((total - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

let failures = 0
function check(desc, cond) {
  if (cond) {
    console.log(`ok - ${desc}`)
  } else {
    failures++
    console.error(`FAIL - ${desc}`)
  }
}

// ── 1. Subtotal semanal: 3 dias de 8h numa semana + 1 dia em outra = 24:00 / 08:00
{
  DATA_SHIFT = '2026-11-02'
  const rows = [
    row('08:00', '12:00', '13:00', '17:00'),
    row('08:00', '12:00', '13:00', '17:00'),
    row('08:00', '12:00', '13:00', '17:00'),
    // semana seguinte:
    row('08:00', '12:00', '13:00', '17:00'),
  ]
  rows[3].data = '2026-11-09'
  const weeks = computeWeekSubtotals(rows)
  check('subtotal: 2 semanas agrupadas', weeks.length === 2)
  check('subtotal semana 1 = 24:00', fmt(weeks[0].total) === '24:00')
  check('subtotal semana 2 = 08:00', fmt(weeks[1].total) === '08:00')
  check('subtotal: rótulo da semana 1', weeks[0].label === '02/11 – 08/11')
}

// ── 2. Bonificação OK: jornada ≥ 8h24, atraso ≤ 15 min
{
  DATA_SHIFT = '2026-11-03'
  const rows = [
    row('07:55', '12:00', '13:00', '17:19'), // exatamente 08:24, atraso -5
    row('08:15', '12:00', '13:00', '17:39'), // atraso 15 min (no limite), 08:24
  ]
  rows[1].data = '2026-11-04'
  const status = computeBonificacao(rows, sched)
  check('bonificação: 2 dias dentro da regra → OK', status.ok === true)
  check('bonificação: nenhum motivo', status.motivos.length === 0)
}

// ── 3. Bonificação NOK: atraso de 16 min
{
  DATA_SHIFT = '2026-11-03'
  const rows = [row('08:16', '12:00', '13:00', '17:40')] // jornada 8h24, atraso 16 min
  const status = computeBonificacao(rows, sched)
  check('bonificação: atraso 16 min → não OK', status.ok === false)
  check('bonificação: motivo cita o dia 03/11', status.motivos[0].texto.includes('03/11'))
  check('bonificação: motivo cita 16 min', status.motivos[0].texto.includes('16'))
}

// ── 4. Bonificação NOK: jornada curta (8h00 < 08:24)
{
  DATA_SHIFT = '2026-11-03'
  const rows = [row('08:00', '12:00', '13:00', '17:00')] // 8h00 exatas
  const status = computeBonificacao(rows, sched)
  check('bonificação: jornada 08:00 → não OK', status.ok === false)
  check('bonificação: motivo faltaram 24 min', status.motivos[0].texto.includes('24 min'))
}

// ── 5. Jornada com almoço automático: batidas incompletas no row + horas_calculadas
// do banco (08:24 = 8.4h) não gera falso negativo
{
  DATA_SHIFT = '2026-11-03'
  const status = computeBonificacao(
    [
      {
        data: '2026-11-03',
        entrada: '08:00',
        saida: '17:00',
        saida_almoco: null,
        retorno_almoco: null,
        horas_calculadas: 8.4,
      },
    ],
    sched,
  )
  check('bonificação: usa horas_calculadas quando batidas incompletas', status.ok === true)
}

// ── 6. Constantes
check('constantes: alvo 504 min (08:24)', TARGET_DAILY_MINUTES === 504)
check('constantes: tolerância 15 min', LATE_TOLERANCE_MINUTES === 15)

// ── 7. Sem registros
{
  const status = computeBonificacao([], sched)
  check('bonificação: sem registros → neutro OK, 0 dias', status.ok && status.diasAvaliados === 0)
}

// ── 8. Dia sem registro de entrada
{
  DATA_SHIFT = '2026-11-03'
  const status = computeBonificacao(
    [
      {
        data: '2026-11-03',
        entrada: null,
        saida: null,
        saida_almoco: null,
        retorno_almoco: null,
        horas_calculadas: 0,
      },
    ],
    sched,
  )
  check('bonificação: sem entrada → não OK com motivo', status.ok === false)
  check(
    'bonificação: motivo "Sem registro de entrada"',
    status.motivos[0].texto.includes('Sem registro'),
  )
}

if (failures > 0) {
  console.error(`${failures} verificação(ões) falharam`)
  rmSync(tmp, { recursive: true, force: true })
  process.exit(1)
}
console.log('Todos os cenários do cálculo passaram')
rmSync(tmp, { recursive: true, force: true })
