import { useState, useEffect, useMemo, Fragment } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Calendar as CalendarIcon,
  Clock,
  Pencil,
  LayoutList,
  CalendarDays as CalendarDaysIcon,
  FileDown,
  Settings2,
  ArrowUpDown,
  Plane,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import {
  format,
  parseISO,
  endOfMonth,
  startOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isToday,
  isWeekend,
  isWithinInterval,
} from 'date-fns'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { computeWeekSubtotals, computeBonificacao, type WeekSubtotal } from '@/lib/espelho-helpers'
import { CheckCircle2, XCircle, CalendarRange, Award } from 'lucide-react'

const MONTHS = [
  { value: '0', label: 'Janeiro' },
  { value: '1', label: 'Fevereiro' },
  { value: '2', label: 'Março' },
  { value: '3', label: 'Abril' },
  { value: '4', label: 'Maio' },
  { value: '5', label: 'Junho' },
  { value: '6', label: 'Julho' },
  { value: '7', label: 'Agosto' },
  { value: '8', label: 'Setembro' },
  { value: '9', label: 'Outubro' },
  { value: '10', label: 'Novembro' },
  { value: '11', label: 'Dezembro' },
]

const CURRENT_YEAR = new Date().getFullYear().toString()

function formatDecimalHours(decimal: number | null | undefined) {
  if (decimal === null || decimal === undefined) return '--:--'
  const isNegative = decimal < 0
  const abs = Math.abs(decimal)
  let h = Math.floor(abs)
  let m = Math.round((abs - h) * 60)
  if (m === 60) {
    m = 0
    h += 1
  }
  return `${isNegative ? '-' : ''}${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

function formatDecimalBalance(decimal: number | null | undefined) {
  if (decimal === null || decimal === undefined) return '--:--'
  const isNegative = decimal < 0
  const abs = Math.abs(decimal)
  let h = Math.floor(abs)
  let m = Math.round((abs - h) * 60)
  if (m === 60) {
    m = 0
    h += 1
  }
  return `${isNegative ? '-' : '+'}${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

function weekStartOf(date: Date): Date {
  const d = new Date(date)
  d.setDate(d.getDate() - d.getDay())
  d.setHours(0, 0, 0, 0)
  return d
}

function getHoursColor(decimal: number | null | undefined) {
  if (!decimal) return 'text-muted-foreground'
  const mins = Math.round(decimal * 60)
  return mins >= 440 ? 'text-emerald-600' : 'text-red-600'
}

function AdminEditModal({
  open,
  onOpenChange,
  dataPonto,
  record,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  dataPonto: string
  record: any
  onSubmit: (form: any) => Promise<void>
}) {
  const [form, setForm] = useState({
    entrada: '',
    saida_almoco: '',
    retorno_almoco: '',
    saida: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      setForm({
        entrada: record?.entrada || '',
        saida_almoco: record?.saida_almoco || '',
        retorno_almoco: record?.retorno_almoco || '',
        saida: record?.saida || '',
      })
    }
  }, [open, record])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
    const fields = ['entrada', 'saida_almoco', 'retorno_almoco', 'saida'] as const
    for (const f of fields) {
      if (form[f] && !form[f].match(timeRegex)) {
        toast({
          variant: 'destructive',
          title: 'Horário inválido',
          description: `Formato inválido. Use HH:mm`,
        })
        return
      }
    }

    setIsSubmitting(true)
    await onSubmit(form)
    setIsSubmitting(false)
  }

  const handleChange = (field: string, value: string) => {
    let v = value.replace(/\D/g, '')
    if (v.length > 4) v = v.slice(0, 4)
    if (v.length >= 3) {
      v = v.slice(0, 2) + ':' + v.slice(2)
    }
    setForm((prev) => ({ ...prev, [field]: v }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajuste Manual de Ponto (Admin)</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Data</Label>
            <Input value={dataPonto ? format(parseISO(dataPonto), 'dd/MM/yyyy') : ''} disabled />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Entrada</Label>
              <Input
                placeholder="00:00"
                value={form.entrada}
                onChange={(e) => handleChange('entrada', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Saída Almoço</Label>
              <Input
                placeholder="00:00"
                value={form.saida_almoco}
                onChange={(e) => handleChange('saida_almoco', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Retorno Almoço</Label>
              <Input
                placeholder="00:00"
                value={form.retorno_almoco}
                onChange={(e) => handleChange('retorno_almoco', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Saída</Label>
              <Input
                placeholder="00:00"
                value={form.saida}
                onChange={(e) => handleChange('saida', e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              Salvar Alterações
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AjusteModal({
  open,
  onOpenChange,
  dataPonto,
  tipoPonto,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  dataPonto: string
  tipoPonto: string
  onSubmit: (data: any) => Promise<void>
}) {
  const [form, setForm] = useState({ tipo_ponto: tipoPonto, horario_solicitado: '', motivo: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      setForm({ tipo_ponto: tipoPonto || 'entrada', horario_solicitado: '', motivo: '' })
    }
  }, [open, tipoPonto])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.horario_solicitado.match(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)) {
      toast({
        variant: 'destructive',
        title: 'Horário inválido',
        description: 'Use o formato HH:mm',
      })
      return
    }
    if (form.motivo.length < 10) {
      toast({
        variant: 'destructive',
        title: 'Justificativa muito curta',
        description: 'Mínimo de 10 caracteres',
      })
      return
    }
    setIsSubmitting(true)
    await onSubmit(form)
    setIsSubmitting(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Solicitar Ajuste de Ponto</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Data</Label>
            <Input value={dataPonto ? format(parseISO(dataPonto), 'dd/MM/yyyy') : ''} disabled />
          </div>
          <div className="space-y-2">
            <Label>Tipo de Ponto</Label>
            <Input
              value={
                {
                  entrada: 'Entrada',
                  saida_almoco: 'Saída Almoço',
                  retorno_almoco: 'Retorno Almoço',
                  saida: 'Saída',
                }[form.tipo_ponto] || form.tipo_ponto
              }
              disabled
              readOnly
            />
          </div>
          <div className="space-y-2">
            <Label>Horário Solicitado (HH:mm)</Label>
            <Input
              placeholder="00:00"
              value={form.horario_solicitado}
              onChange={(e) => {
                let v = e.target.value.replace(/\D/g, '')
                if (v.length > 4) v = v.slice(0, 4)
                if (v.length >= 3) {
                  v = v.slice(0, 2) + ':' + v.slice(2)
                }
                setForm((prev) => ({ ...prev, horario_solicitado: v }))
              }}
            />
          </div>
          <div className="space-y-2">
            <Label>Justificativa</Label>
            <Textarea
              placeholder="Por que não bateu o ponto? (mínimo 10 caracteres)"
              value={form.motivo}
              onChange={(e) => setForm((prev) => ({ ...prev, motivo: e.target.value }))}
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              Enviar Solicitação
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function EspelhoPonto() {
  const { user, profile } = useAuth()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [records, setRecords] = useState<any[]>([])
  const [ajustesPendentes, setAjustesPendentes] = useState<any[]>([])
  const [myAjustes, setMyAjustes] = useState<any[]>([])
  const [manualPointsMap, setManualPointsMap] = useState<Record<string, Record<string, boolean>>>(
    {},
  )
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [feriados, setFeriados] = useState<any[]>([])
  const [feriasPeriodos, setFeriasPeriodos] = useState<any[]>([])
  const [schedules, setSchedules] = useState<{ day_of_week: number; entry_time: string | null }[]>(
    [],
  )

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list')
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'data',
    direction: 'desc',
  })
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth().toString())
  const [selectedYear, setSelectedYear] = useState(CURRENT_YEAR)
  const [selectedUser, setSelectedUser] = useState<string>('me')

  const [ajusteModal, setAjusteModal] = useState(false)
  const [ajusteData, setAjusteData] = useState({ data_ponto: '', tipo_ponto: '' })

  const [adminEditModal, setAdminEditModal] = useState(false)
  const [adminEditData, setAdminEditData] = useState<{ data_ponto: string; record: any }>({
    data_ponto: '',
    record: null,
  })

  const isManagerOrAdmin =
    profile?.access_level === 'total' ||
    profile?.access_level === 'gerencia' ||
    profile?.access_level === 'admin' ||
    profile?.access_level === 'manager'

  useEffect(() => {
    if (isManagerOrAdmin) fetchUsers()
  }, [isManagerOrAdmin])

  useEffect(() => {
    if (user) fetchRecords()
  }, [user, selectedMonth, selectedYear, selectedUser])

  async function fetchUsers() {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name')
        .eq('status', 'Ativo')
        .order('name')
      if (error) throw error
      setUsers(data || [])
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Erro ao carregar colaboradores',
        description: err.message,
      })
    }
  }

  async function fetchRecords() {
    setLoading(true)
    try {
      const targetUserId = selectedUser === 'me' ? user?.id : selectedUser
      if (!targetUserId) return

      const monthInt = parseInt(selectedMonth, 10)
      const yearInt = parseInt(selectedYear, 10)

      const start = format(new Date(yearInt, monthInt, 1), 'yyyy-MM-dd')
      const end = format(endOfMonth(new Date(yearInt, monthInt, 1)), 'yyyy-MM-dd')

      const [resPontosDiarios, resAjustes, resPontos, resFeriados, resFerias, resSchedules] =
        await Promise.all([
          supabase
            .from('pontos_diarios')
            .select(
              'id, data, entrada, saida_almoco, retorno_almoco, saida, horas_calculadas, tipo_registro',
            )
            .eq('profile_id', targetUserId)
            .gte('data', start)
            .lte('data', end)
            .order('data', { ascending: false }),
          supabase
            .from('ajuste_ponto')
            .select('*')
            .eq('usuario_id', targetUserId)
            .gte('data_ponto', start)
            .lte('data_ponto', end),
          supabase
            .from('pontos')
            .select('data, tipo_ponto, tipo_registro')
            .eq('profile_id', targetUserId)
            .gte('data', start)
            .lte('data', end),
          supabase.from('feriados').select('*').gte('data', start).lte('data', end),
          supabase
            .from('ferias')
            .select('*')
            .eq('profile_id', targetUserId)
            .neq('status', 'cancelada')
            .lte('data_inicio', end)
            .gte('data_fim', start),
          supabase
            .from('schedules')
            .select('day_of_week, entry_time')
            .eq('profile_id', targetUserId),
        ])

      if (resPontosDiarios.error) throw resPontosDiarios.error
      if (resAjustes.error) throw resAjustes.error
      if (resPontos.error) throw resPontos.error
      if (resFeriados.error) throw resFeriados.error
      if (resFerias.error) throw resFerias.error
      if (resSchedules.error) throw resSchedules.error

      const map: Record<string, Record<string, boolean>> = {}
      resPontos.data?.forEach((p) => {
        if (!map[p.data]) map[p.data] = {}
        if (p.tipo_registro === 'manual') {
          const colMap: Record<string, string> = {
            entrada: 'entrada',
            almoço_saída: 'saida_almoco',
            almoço_retorno: 'retorno_almoco',
            saída: 'saida',
          }
          const field = colMap[p.tipo_ponto]
          if (field) map[p.data][field] = true
        }
      })

      let fetchedRecords = resPontosDiarios.data || []
      const updates: any[] = []

      fetchedRecords = fetchedRecords.map((r) => {
        if (r.entrada && r.saida_almoco && r.retorno_almoco && r.saida) {
          const parseTime = (t: string) => {
            const [h, m] = t.split(':').map(Number)
            return h * 60 + m
          }
          const m1 = parseTime(r.entrada)
          const m2 = parseTime(r.saida_almoco)
          const m3 = parseTime(r.retorno_almoco)
          const m4 = parseTime(r.saida)
          const totalMins = m2 - m1 + (m4 - m3)
          const hrs = totalMins / 60

          const currentHrs = r.horas_calculadas ? Number(r.horas_calculadas) : null
          if (currentHrs === null || Math.abs(currentHrs - hrs) > 0.001) {
            updates.push({ id: r.id, horas_calculadas: hrs })
            return { ...r, horas_calculadas: hrs }
          }
        }
        return r
      })

      setManualPointsMap(map)
      setRecords(fetchedRecords)
      setMyAjustes(resAjustes.data || [])
      setAjustesPendentes((resAjustes.data || []).filter((a) => a.status === 'pendente'))
      setFeriados(resFeriados.data || [])
      setFeriasPeriodos(resFerias.data || [])
      setSchedules(resSchedules.data || [])

      updates.forEach((u) => {
        supabase
          .from('pontos_diarios')
          .update({ horas_calculadas: u.horas_calculadas })
          .eq('id', u.id)
          .then()
      })
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Erro ao buscar registros', description: err.message })
    } finally {
      setLoading(false)
    }
  }

  const rowsWithBalance = useMemo(() => {
    const monthInt = parseInt(selectedMonth, 10)
    const yearInt = parseInt(selectedYear, 10)
    const today = new Date()
    const isCurrentMonth = today.getMonth() === monthInt && today.getFullYear() === yearInt
    const lastDay = isCurrentMonth ? today.getDate() : new Date(yearInt, monthInt + 1, 0).getDate()

    const recordMap = new Map<string, any>(records.map((r) => [r.data, r]))
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayStr = format(yesterday, 'yyyy-MM-dd')

    const allDays: any[] = []
    for (let day = 1; day <= lastDay; day++) {
      const dateStr = format(new Date(yearInt, monthInt, day), 'yyyy-MM-dd')
      const record = recordMap.get(dateStr)
      const dateObj = new Date(yearInt, monthInt, day)
      const isSunday = dateObj.getDay() === 0
      const isPast = dateStr <= yesterdayStr
      const hasIncomplete =
        !!record &&
        (!record.entrada || !record.saida_almoco || !record.retorno_almoco || !record.saida)

      allDays.push({
        id: record?.id || dateStr,
        data: dateStr,
        entrada: record?.entrada || null,
        saida_almoco: record?.saida_almoco || null,
        retorno_almoco: record?.retorno_almoco || null,
        saida: record?.saida || null,
        horas_calculadas: record?.horas_calculadas || 0,
        tipo_registro: record?.tipo_registro || null,
        isSunday,
        isPast,
        hasIncomplete,
        isMissing: !record && isPast && !isSunday,
      })
    }

    const ascDays = [...allDays].sort((a, b) => a.data.localeCompare(b.data))
    let cumulative = 0
    const mapped = ascDays.map((r) => {
      cumulative += Number(r.horas_calculadas) || 0
      return { ...r, horas_acumuladas_linha: cumulative }
    })
    return mapped.reverse()
  }, [records, selectedMonth, selectedYear])

  const weekSubtotals = useMemo(() => computeWeekSubtotals(rowsWithBalance), [rowsWithBalance])

  const weekSubtotalMap = useMemo(() => {
    const map = new Map<string, WeekSubtotal>()
    for (const w of weekSubtotals) map.set(w.weekKey, w)
    return map
  }, [weekSubtotals])

  const bonificacao = useMemo(
    () => computeBonificacao(rowsWithBalance, schedules),
    [rowsWithBalance, schedules],
  )

  const sortedRows = useMemo(() => {
    return [...rowsWithBalance].sort((a, b) => {
      let aValue = a[sortConfig.key]
      let bValue = b[sortConfig.key]

      if (sortConfig.key === 'horas_calculadas' || sortConfig.key === 'horas_acumuladas_linha') {
        aValue = Number(aValue) || 0
        bValue = Number(bValue) || 0
      } else if (sortConfig.key === 'data') {
        aValue = new Date(aValue).getTime()
        bValue = new Date(bValue).getTime()
      } else {
        aValue = aValue || ''
        bValue = bValue || ''
      }

      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1
      return 0
    })
  }, [rowsWithBalance, sortConfig])

  const handleSort = (key: string) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }))
  }

  const isDiaDeFerias = (dataStr: string) => {
    const dataDate = parseISO(dataStr)
    return feriasPeriodos.some((f) =>
      isWithinInterval(dataDate, { start: parseISO(f.data_inicio), end: parseISO(f.data_fim) }),
    )
  }

  const totalAccumulated =
    rowsWithBalance.length > 0 ? rowsWithBalance[0].horas_acumuladas_linha : 0

  const exportToCSV = () => {
    const headers = [
      'Data',
      'Entrada',
      'Saída Almoço',
      'Retorno Almoço',
      'Saída',
      'Total Horas',
      'Horas Acumuladas',
    ]

    const csvContent = [
      headers.join(','),
      ...rowsWithBalance.map((row) =>
        [
          format(parseISO(row.data), 'dd/MM/yyyy'),
          row.entrada || '--:--',
          row.saida_almoco || '--:--',
          row.retorno_almoco || '--:--',
          row.saida || '--:--',
          formatDecimalHours(row.horas_calculadas),
          formatDecimalHours(row.horas_acumuladas_linha),
        ].join(','),
      ),
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `espelho_ponto_${selectedMonth}_${selectedYear}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  function openActionModal(data_ponto: string, field: string = 'entrada', rowRecord?: any) {
    if (isManagerOrAdmin) {
      const rec = rowRecord || records.find((r) => r.data === data_ponto)
      setAdminEditData({ data_ponto, record: rec })
      setAdminEditModal(true)
    } else {
      setAjusteData({ data_ponto, tipo_ponto: field })
      setAjusteModal(true)
    }
  }

  async function handleAdminEditSubmit(form: any) {
    const targetUserId = selectedUser === 'me' ? user?.id : selectedUser
    if (!targetUserId) return

    const parseTime = (t: string) => {
      if (!t) return null
      const [h, m] = t.split(':').map(Number)
      return h * 60 + m
    }

    let horas_calculadas: number | null = null
    const m1 = parseTime(form.entrada)
    const m2 = parseTime(form.saida_almoco)
    const m3 = parseTime(form.retorno_almoco)
    const m4 = parseTime(form.saida)

    if (m1 !== null && m2 !== null && m3 !== null && m4 !== null) {
      horas_calculadas = (m2 - m1 + (m4 - m3)) / 60
    }

    try {
      let diarioId = adminEditData.record?.id
      if (!diarioId) {
        const { data, error } = await supabase
          .from('pontos_diarios')
          .insert({
            profile_id: targetUserId,
            criado_por: user!.id,
            data: adminEditData.data_ponto,
            entrada: form.entrada || null,
            saida_almoco: form.saida_almoco || null,
            retorno_almoco: form.retorno_almoco || null,
            saida: form.saida || null,
            horas_calculadas,
            tipo_registro: 'manual',
          })
          .select()
          .single()
        if (error) throw error
        diarioId = data.id
      } else {
        const { error } = await supabase
          .from('pontos_diarios')
          .update({
            entrada: form.entrada || null,
            saida_almoco: form.saida_almoco || null,
            retorno_almoco: form.retorno_almoco || null,
            saida: form.saida || null,
            horas_calculadas,
            tipo_registro: 'manual',
          })
          .eq('id', diarioId)
        if (error) throw error
      }

      const colMap = {
        entrada: 'entrada',
        saida_almoco: 'almoço_saída',
        retorno_almoco: 'almoço_retorno',
        saida: 'saída',
      }

      for (const [key, tipoPonto] of Object.entries(colMap)) {
        const horario = form[key as keyof typeof form]
        const oldHorario = adminEditData.record?.[key] || null

        if (horario !== oldHorario) {
          if (horario) {
            const { data: existing } = await supabase
              .from('pontos')
              .select('id')
              .eq('profile_id', targetUserId)
              .eq('data', adminEditData.data_ponto)
              .eq('tipo_ponto', tipoPonto)
              .maybeSingle()

            let pontoId = existing?.id

            if (existing) {
              await supabase
                .from('pontos')
                .update({ horario, tipo_registro: 'manual' })
                .eq('id', existing.id)
            } else {
              const { data: newPonto } = await supabase
                .from('pontos')
                .insert({
                  profile_id: targetUserId,
                  criado_por: user!.id,
                  data: adminEditData.data_ponto,
                  data_hora: new Date(`${adminEditData.data_ponto}T${horario}:00`).toISOString(),
                  tipo_ponto: tipoPonto,
                  horario,
                  tipo_registro: 'manual',
                })
                .select('id')
                .single()
              pontoId = newPonto?.id
            }

            if (pontoId) {
              await supabase.from('historico_alteracoes_ponto').insert({
                ponto_id: pontoId,
                alterado_por: user!.id,
                coluna_alterada: key,
                valor_anterior: oldHorario,
                valor_novo: horario,
              } as any)
            }
          } else {
            const { data: existing } = await supabase
              .from('pontos')
              .select('id')
              .eq('profile_id', targetUserId)
              .eq('data', adminEditData.data_ponto)
              .eq('tipo_ponto', tipoPonto)
              .maybeSingle()

            if (existing) {
              await supabase.from('historico_alteracoes_ponto').insert({
                ponto_id: existing.id,
                alterado_por: user!.id,
                coluna_alterada: key,
                valor_anterior: oldHorario,
                valor_novo: null,
              } as any)

              await supabase.from('pontos').delete().eq('id', existing.id)
            }
          }
        }
      }

      toast({
        title: 'Ponto ajustado com sucesso',
        className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      })
      setAdminEditModal(false)
      fetchRecords()
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar ajuste',
        description: err.message,
      })
    }
  }

  async function handleAjusteSubmit(form: any) {
    const targetUserId = selectedUser === 'me' ? user?.id : selectedUser
    if (!targetUserId) return

    try {
      const { error } = await supabase.from('ajuste_ponto').insert({
        usuario_id: targetUserId,
        data_ponto: ajusteData.data_ponto,
        horario_solicitado: form.horario_solicitado,
        motivo: form.motivo,
        tipo_ponto: form.tipo_ponto,
        status: 'pendente',
      } as any)

      if (error) throw error

      toast({
        title: 'Solicitação enviada para análise',
        className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      })
      setAjusteModal(false)
      fetchRecords()
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Erro ao enviar solicitação',
        description: err.message,
      })
    }
  }

  const renderCell = (row: any, field: string) => {
    const value = row[field]
    const isManual = manualPointsMap[row.data]?.[field]
    const isFerias = isDiaDeFerias(row.data)

    if (isFerias && !value) {
      return (
        <span className="inline-flex items-center text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md text-xs font-medium gap-1">
          <Plane className="w-3 h-3" /> Férias
        </span>
      )
    }

    const hasPending = ajustesPendentes.some(
      (a) => a.data_ponto === row.data && a.tipo_ponto === field,
    )

    if (hasPending && !value) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center text-orange-500 text-xs font-medium cursor-help gap-1">
              --:-- <Clock className="w-3 h-3" />
            </span>
          </TooltipTrigger>
          <TooltipContent>Ajuste solicitado - Aguardando aprovação</TooltipContent>
        </Tooltip>
      )
    }

    return (
      <span className="flex items-center gap-1 group">
        <span
          className={cn(
            isManual
              ? 'text-blue-600 font-semibold flex items-center gap-1'
              : value
                ? 'text-muted-foreground'
                : 'text-muted-foreground',
          )}
        >
          {value || '--:--'}
          {isManual && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Settings2 className="w-3 h-3 text-blue-500" />
              </TooltipTrigger>
              <TooltipContent>Editado Manualmente</TooltipContent>
            </Tooltip>
          )}
        </span>
        {!hasPending && (
          <button
            type="button"
            title={isManagerOrAdmin ? 'Editar Ponto' : 'Solicitar Ajuste'}
            className="text-muted-foreground/40 hover:text-primary transition-colors disabled:opacity-50 md:opacity-0 md:group-hover:opacity-100"
            onClick={() => openActionModal(row.data, field, row)}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </span>
    )
  }

  const renderMobileCell = (row: any, field: string, label: string) => {
    const value = row[field]
    const isManual = manualPointsMap[row.data]?.[field]
    const isFerias = isDiaDeFerias(row.data)
    const hasPending = ajustesPendentes.some(
      (a) => a.data_ponto === row.data && a.tipo_ponto === field,
    )

    if (isFerias && !value) {
      return (
        <div>
          <span className="text-muted-foreground block text-xs">{label}</span>
          <span className="inline-flex items-center text-blue-600 bg-blue-50 px-2 py-0.5 mt-0.5 rounded-md text-xs font-medium gap-1">
            <Plane className="w-3 h-3" /> Férias
          </span>
        </div>
      )
    }

    return (
      <div>
        <span className="text-muted-foreground block text-xs">{label}</span>
        <span className={`font-medium flex items-center gap-2 ${isManual ? 'text-blue-600' : ''}`}>
          {value || '--:--'}
          {isManual && <Settings2 className="w-3 h-3 text-blue-500" />}
          {!hasPending && (
            <button
              type="button"
              className="text-muted-foreground hover:text-primary"
              onClick={() => openActionModal(row.data, field, row)}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </span>
        {!value && hasPending && (
          <span className="text-xs text-orange-500 block mt-1">
            Ajuste solicitado - Aguardando aprovação
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Espelho de Ponto</h2>
          <p className="text-muted-foreground text-sm">
            Acompanhamento de registros de ponto individuais.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <div className="hidden sm:block">
            <ToggleGroup
              type="single"
              value={viewMode}
              onValueChange={(v) => v && setViewMode(v as 'list' | 'calendar')}
              className="bg-background border rounded-md h-10 p-1"
            >
              <ToggleGroupItem value="list" aria-label="Lista" className="px-3 text-sm">
                <LayoutList className="h-4 w-4 mr-2" /> Lista
              </ToggleGroupItem>
              <ToggleGroupItem value="calendar" aria-label="Calendário" className="px-3 text-sm">
                <CalendarDaysIcon className="h-4 w-4 mr-2" /> Calendário
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {isManagerOrAdmin && (
            <Select value={selectedUser} onValueChange={setSelectedUser}>
              <SelectTrigger className="w-full sm:w-[200px] bg-background">
                <SelectValue placeholder="Selecionar Colaborador" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="me">Meus Registros</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              onClick={exportToCSV}
              className="hidden sm:flex gap-2 h-10 px-3"
            >
              <FileDown className="w-4 h-4" /> Exportar
            </Button>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-full sm:w-[140px] bg-background">
                <CalendarIcon className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Mês" />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="w-[100px] bg-background">
                <SelectValue placeholder="Ano" />
              </SelectTrigger>
              <SelectContent>
                {[CURRENT_YEAR, (parseInt(CURRENT_YEAR) - 1).toString()].map((y) => (
                  <SelectItem key={y} value={y}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-1 border-l-4 border-l-primary shadow-sm">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">Horas Acumuladas (Mês)</p>
              <p className="text-3xl font-bold tracking-tighter text-primary">
                {formatDecimalHours(totalAccumulated)}
              </p>
            </div>
            <div className="p-3 rounded-full bg-primary/10">
              <Clock className="h-6 w-6 text-primary" />
            </div>
          </CardContent>
        </Card>
        <Card
          className={cn(
            'md:col-span-1 shadow-sm border-l-4',
            bonificacao.ok ? 'border-l-emerald-500' : 'border-l-red-500',
          )}
        >
          <CardContent className="p-6 space-y-2">
            <div className="flex items-center justify-between">
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-medium text-muted-foreground">Status de Bonificação</p>
                <p
                  className={cn(
                    'text-3xl font-bold tracking-tighter',
                    bonificacao.ok ? 'text-emerald-600' : 'text-red-600',
                  )}
                >
                  {bonificacao.ok ? 'OK' : 'Não participando'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Regra: cumprir 08:24/dia, sem atraso &gt; 15 min
                </p>
              </div>
              <div
                className={cn(
                  'p-3 rounded-full shrink-0',
                  bonificacao.ok ? 'bg-emerald-500/10' : 'bg-red-500/10',
                )}
              >
                {bonificacao.ok ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                ) : (
                  <XCircle className="h-6 w-6 text-red-600" />
                )}
              </div>
            </div>
            {bonificacao.motivos.length > 0 && (
              <div className="pt-2 border-t space-y-1">
                {bonificacao.motivos.slice(0, 4).map((m, i) => (
                  <p key={i} className="text-xs text-red-600 flex items-start gap-1.5">
                    <XCircle className="w-3 h-3 mt-0.5 shrink-0" /> {m.texto}
                  </p>
                ))}
                {bonificacao.motivos.length > 4 && (
                  <p className="text-xs text-muted-foreground">
                    + {bonificacao.motivos.length - 4} outro(s) motivo(s) no mês
                  </p>
                )}
              </div>
            )}
            {bonificacao.ok && (
              <div className="pt-2 border-t">
                <p className="text-xs text-emerald-600 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  Jornada 08:24 cumprida sem atrasos &gt; 15 min no mês
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="espelho" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="espelho">Espelho de Ponto</TabsTrigger>
          <TabsTrigger value="ajustes">Meus Ajustes</TabsTrigger>
        </TabsList>
        <TabsContent value="espelho">
          <Card className="animate-slide-up">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">
                Registros de {MONTHS.find((m) => m.value === selectedMonth)?.label}
              </CardTitle>
              <CardDescription>Resumo de horas trabalhadas no período selecionado.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="sm:hidden mb-4 flex gap-2">
                <ToggleGroup
                  type="single"
                  value={viewMode}
                  onValueChange={(v) => v && setViewMode(v as 'list' | 'calendar')}
                  className="bg-background border rounded-md p-1 flex-1 flex"
                >
                  <ToggleGroupItem value="list" aria-label="Lista" className="flex-1 text-sm">
                    <LayoutList className="h-4 w-4 mr-2" /> Lista
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="calendar"
                    aria-label="Calendário"
                    className="flex-1 text-sm"
                  >
                    <CalendarDaysIcon className="h-4 w-4 mr-2" /> Calendário
                  </ToggleGroupItem>
                </ToggleGroup>
                <Button variant="outline" onClick={exportToCSV} className="h-10 px-3">
                  <FileDown className="w-4 h-4" />
                </Button>
              </div>

              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : viewMode === 'calendar' ? (
                <div className="overflow-x-auto -mx-6 px-6 sm:mx-0 sm:px-0">
                  <div className="min-w-[700px] border rounded-md overflow-hidden bg-background">
                    <div className="grid grid-cols-7 border-b bg-muted/50 [&>div:nth-child(7n)]:border-r-0">
                      {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                        <div key={d} className="p-2 text-center text-sm font-semibold border-r">
                          {d}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 [&>div:nth-child(7n)]:border-r-0">
                      {(() => {
                        const monthInt = parseInt(selectedMonth, 10)
                        const yearInt = parseInt(selectedYear, 10)
                        const baseDate = new Date(yearInt, monthInt, 1)

                        const start = startOfWeek(startOfMonth(baseDate))
                        const end = endOfWeek(endOfMonth(baseDate))
                        const days = eachDayOfInterval({ start, end })

                        return days.map((day, i) => {
                          const dateStr = format(day, 'yyyy-MM-dd')
                          const record = rowsWithBalance.find((r) => r.data === dateStr)
                          const feriado = feriados.find((f) => f.data === dateStr)
                          const isFerias = feriasPeriodos.some((f) =>
                            isWithinInterval(day, {
                              start: parseISO(f.data_inicio),
                              end: parseISO(f.data_fim),
                            }),
                          )
                          const isCurrentMonth = isSameMonth(day, baseDate)
                          const isWknd = isWeekend(day)
                          const isDayToday = isToday(day)

                          return (
                            <div
                              key={dateStr}
                              className={cn(
                                'border-b border-r p-2 min-h-[120px] flex flex-col gap-1 transition-colors cursor-pointer group',
                                !isCurrentMonth && 'bg-muted/20 opacity-60',
                                isCurrentMonth && isWknd && !isFerias && 'bg-muted/10',
                                isCurrentMonth && feriado && !isFerias && 'bg-orange-50/30',
                                isCurrentMonth && isFerias && 'bg-blue-50/40',
                                'hover:bg-muted/30',
                              )}
                              onClick={() =>
                                !isFerias && openActionModal(dateStr, 'entrada', record)
                              }
                            >
                              <div className="flex justify-between items-start">
                                <span
                                  className={cn(
                                    'text-sm font-medium w-7 h-7 flex items-center justify-center rounded-full',
                                    isDayToday
                                      ? 'bg-primary text-primary-foreground'
                                      : 'text-foreground',
                                  )}
                                >
                                  {format(day, 'd')}
                                </span>
                                {isFerias && isCurrentMonth ? (
                                  <span
                                    className="text-[10px] text-blue-700 font-semibold truncate max-w-[60px] bg-blue-100/80 px-1 py-0.5 rounded"
                                    title="Férias"
                                  >
                                    Férias
                                  </span>
                                ) : feriado && isCurrentMonth ? (
                                  <span
                                    className="text-[10px] text-orange-700 font-semibold truncate max-w-[60px] bg-orange-100/80 px-1 py-0.5 rounded"
                                    title={feriado.nome}
                                  >
                                    {feriado.nome}
                                  </span>
                                ) : null}
                              </div>

                              <div className="mt-1 flex-1 flex flex-col justify-end">
                                {record ? (
                                  <div className="text-[11px] space-y-0.5">
                                    {['entrada', 'saida_almoco', 'retorno_almoco', 'saida'].map(
                                      (field) => {
                                        const labels: Record<string, string> = {
                                          entrada: 'Ent',
                                          saida_almoco: 'S.Alm',
                                          retorno_almoco: 'R.Alm',
                                          saida: 'Saí',
                                        }
                                        const val = record[field]
                                        const isManual = manualPointsMap[dateStr]?.[field]
                                        const hasPending = ajustesPendentes.some(
                                          (a) => a.data_ponto === dateStr && a.tipo_ponto === field,
                                        )

                                        return (
                                          <div
                                            key={field}
                                            className="flex justify-between items-center group/item"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              openActionModal(dateStr, field, record)
                                            }}
                                          >
                                            <span className="text-muted-foreground">
                                              {labels[field]}:
                                            </span>
                                            <span
                                              className={cn(
                                                'font-medium transition-colors cursor-pointer group-hover/item:text-primary',
                                                isManual
                                                  ? 'text-blue-600'
                                                  : val
                                                    ? 'text-foreground'
                                                    : '',
                                                !val && hasPending && 'text-orange-500',
                                                !val && !hasPending && 'text-muted-foreground/30',
                                              )}
                                            >
                                              {val ? val : hasPending ? 'Pendente' : '--:--'}
                                            </span>
                                          </div>
                                        )
                                      },
                                    )}
                                    <div className="pt-1 mt-1 border-t flex justify-between items-center font-semibold">
                                      <span className="text-muted-foreground">Tot:</span>
                                      <span className={getHoursColor(record.horas_calculadas)}>
                                        {formatDecimalHours(record.horas_calculadas)}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-xs text-muted-foreground/40 text-center flex-1 flex items-center justify-center group-hover:text-primary/50 transition-colors">
                                    Sem registro
                                  </div>
                                )}
                              </div>
                            </div>
                          )
                        })
                      })()}
                    </div>
                  </div>
                </div>
              ) : rowsWithBalance.length === 0 ? (
                <div className="text-center py-10">
                  <p className="text-muted-foreground">Nenhum registro de ponto neste mês.</p>
                </div>
              ) : (
                <>
                  <div className="hidden md:block rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead
                            className="w-[120px] cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('data')}
                          >
                            <div className="flex items-center gap-1">
                              Data <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                          <TableHead
                            className="cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('entrada')}
                          >
                            <div className="flex items-center gap-1">
                              Entrada <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                          <TableHead
                            className="cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('saida_almoco')}
                          >
                            <div className="flex items-center gap-1">
                              Almoço <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                          <TableHead
                            className="cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('retorno_almoco')}
                          >
                            <div className="flex items-center gap-1">
                              Retorno <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                          <TableHead
                            className="cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('saida')}
                          >
                            <div className="flex items-center gap-1">
                              Saída <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                          <TableHead
                            className="cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('horas_calculadas')}
                          >
                            <div className="flex items-center gap-1">
                              Total Hrs <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                          <TableHead
                            className="text-right cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => handleSort('horas_acumuladas_linha')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              Horas Acumuladas <ArrowUpDown className="w-3 h-3" />
                            </div>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedRows.map((row) => {
                          const isFerias = isDiaDeFerias(row.data)
                          // Último dia (mais antigo) de cada semana na listagem
                          // descendente: fecha a semana e mostra o subtotal dela
                          const rowData = new Date(`${row.data}T00:00:00`)
                          const weekStartKey = format(weekStartOf(rowData), 'yyyy-MM-dd')
                          const prevRow = sortedRows[sortedRows.indexOf(row) + 1]
                          const isWeekClose =
                            !!prevRow &&
                            weekStartOf(new Date(`${prevRow.data}T00:00:00`)).getTime() !==
                              weekStartOf(rowData).getTime()
                          const weekInfo = isWeekClose ? weekSubtotalMap.get(weekStartKey) : null

                          return (
                            <Fragment key={row.id}>
                              <TableRow
                                className={cn(
                                  'hover:bg-muted/30',
                                  isFerias && 'bg-blue-50/30',
                                  row.isSunday && !isFerias && 'bg-muted/20',
                                  (row.hasIncomplete || row.isMissing) &&
                                    'bg-red-50/60 border-l-4 border-l-red-400',
                                )}
                              >
                                <TableCell className="font-medium">
                                  <div>
                                    {format(parseISO(row.data), 'dd/MM/yyyy')}
                                    {row.isSunday && !isFerias && (
                                      <span className="block text-xs text-muted-foreground font-normal">
                                        Domingo, Folga Semanal
                                      </span>
                                    )}
                                    {row.isMissing && (
                                      <span className="block text-xs text-red-600 font-normal">
                                        Registro faltante
                                      </span>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell>{renderCell(row, 'entrada')}</TableCell>
                                <TableCell>{renderCell(row, 'saida_almoco')}</TableCell>
                                <TableCell>{renderCell(row, 'retorno_almoco')}</TableCell>
                                <TableCell>{renderCell(row, 'saida')}</TableCell>
                                <TableCell
                                  className={`font-medium ${getHoursColor(row.horas_calculadas)}`}
                                >
                                  {formatDecimalHours(row.horas_calculadas)}
                                </TableCell>
                                <TableCell className="text-right font-medium text-foreground">
                                  {formatDecimalHours(row.horas_acumuladas_linha)}
                                </TableCell>
                              </TableRow>
                              {weekInfo && (
                                <TableRow className="bg-muted/50 font-semibold hover:bg-muted/50">
                                  <TableCell colSpan={5}>
                                    <span className="inline-flex items-center gap-2 text-sm">
                                      <CalendarRange className="w-4 h-4 text-primary" />
                                      Subtotal da semana ({weekInfo.label}):
                                    </span>
                                  </TableCell>
                                  <TableCell
                                    className={`font-bold ${getHoursColor(weekInfo.total)}`}
                                  >
                                    {formatDecimalHours(weekInfo.total)}
                                  </TableCell>
                                  <TableCell />
                                </TableRow>
                              )}
                            </Fragment>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="md:hidden space-y-4">
                    {sortedRows.map((row) => {
                      const isFerias = isDiaDeFerias(row.data)
                      const rowData = new Date(`${row.data}T00:00:00`)
                      const weekStartKey = format(weekStartOf(rowData), 'yyyy-MM-dd')
                      const prevRow = sortedRows[sortedRows.indexOf(row) + 1]
                      const isWeekClose =
                        !!prevRow &&
                        weekStartOf(new Date(`${prevRow.data}T00:00:00`)).getTime() !==
                          weekStartOf(rowData).getTime()
                      const weekInfo = isWeekClose ? weekSubtotalMap.get(weekStartKey) : null
                      return (
                        <Card
                          key={row.id}
                          className={cn(
                            'overflow-hidden',
                            isFerias && 'border-blue-200 bg-blue-50/20',
                            row.isSunday && !isFerias && 'bg-muted/20 border-muted',
                            (row.hasIncomplete || row.isMissing) &&
                              'border-l-4 border-l-red-400 bg-red-50/60',
                          )}
                        >
                          <div className="bg-muted/30 px-4 py-2 border-b flex justify-between items-center">
                            <span className="font-semibold">
                              {format(parseISO(row.data), 'dd/MM/yyyy')}
                              {row.isSunday && !isFerias && (
                                <span className="block text-xs text-muted-foreground font-normal">
                                  Domingo, Folga Semanal
                                </span>
                              )}
                              {row.isMissing && (
                                <span className="block text-xs text-red-600 font-normal">
                                  Registro faltante
                                </span>
                              )}
                            </span>
                            <span className="text-sm font-medium text-foreground">
                              Acumulado: {formatDecimalHours(row.horas_acumuladas_linha)}
                            </span>
                          </div>
                          <CardContent className="p-4 grid grid-cols-2 gap-y-3 text-sm">
                            {renderMobileCell(row, 'entrada', 'Entrada')}
                            {renderMobileCell(row, 'saida_almoco', 'Almoço')}
                            {renderMobileCell(row, 'retorno_almoco', 'Retorno')}
                            {renderMobileCell(row, 'saida', 'Saída')}

                            <div className="col-span-2 pt-2 border-t mt-1 flex justify-between">
                              <div>
                                <span className="text-muted-foreground text-xs mr-2">
                                  Total Horas:
                                </span>
                                <span
                                  className={`font-semibold ${getHoursColor(row.horas_calculadas)}`}
                                >
                                  {formatDecimalHours(row.horas_calculadas)}
                                </span>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      )
                    })}
                    {weekSubtotals.map((w) => (
                      <div
                        key={w.weekKey}
                        className="flex items-center justify-between rounded-md border bg-muted/30 px-4 py-2"
                      >
                        <span className="inline-flex items-center gap-2 text-sm font-medium">
                          <CalendarRange className="w-4 h-4 text-primary" />
                          Subtotal da semana ({w.label}):
                        </span>
                        <span className={`font-bold ${getHoursColor(w.total)}`}>
                          {formatDecimalHours(w.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="ajustes">
          <Card className="animate-slide-up">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Meus Ajustes</CardTitle>
              <CardDescription>
                Histórico de solicitações de ajuste de ponto no período.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {myAjustes.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">
                  <p>Nenhuma solicitação de ajuste neste período.</p>
                </div>
              ) : (
                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Horário Solicitado</TableHead>
                        <TableHead>Motivo</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {myAjustes.map((ajuste) => {
                        const statusConfig: Record<string, { label: string; className: string }> = {
                          pendente: {
                            label: 'Pendente',
                            className: 'bg-yellow-100 text-yellow-800 hover:bg-yellow-100',
                          },
                          aprovado: {
                            label: 'Aprovado',
                            className: 'bg-green-100 text-green-800 hover:bg-green-100',
                          },
                          reprovado: {
                            label: 'Reprovado',
                            className: 'bg-red-100 text-red-800 hover:bg-red-100',
                          },
                        }
                        const tipoLabels: Record<string, string> = {
                          entrada: 'Entrada',
                          saida_almoco: 'Saída Almoço',
                          retorno_almoco: 'Retorno Almoço',
                          saida: 'Saída',
                        }
                        return (
                          <TableRow key={ajuste.id}>
                            <TableCell className="font-medium">
                              {format(parseISO(ajuste.data_ponto), 'dd/MM/yyyy')}
                            </TableCell>
                            <TableCell>
                              {tipoLabels[ajuste.tipo_ponto] || ajuste.tipo_ponto}
                            </TableCell>
                            <TableCell className="font-mono">{ajuste.horario_solicitado}</TableCell>
                            <TableCell className="max-w-xs truncate" title={ajuste.motivo}>
                              {ajuste.motivo}
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={statusConfig[ajuste.status]?.className || ''}
                                variant="outline"
                              >
                                {statusConfig[ajuste.status]?.label || ajuste.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AjusteModal
        open={ajusteModal}
        onOpenChange={setAjusteModal}
        dataPonto={ajusteData.data_ponto}
        tipoPonto={ajusteData.tipo_ponto}
        onSubmit={handleAjusteSubmit}
      />
      <AdminEditModal
        open={adminEditModal}
        onOpenChange={setAdminEditModal}
        dataPonto={adminEditData.data_ponto}
        record={adminEditData.record}
        onSubmit={handleAdminEditSubmit}
      />
    </div>
  )
}
