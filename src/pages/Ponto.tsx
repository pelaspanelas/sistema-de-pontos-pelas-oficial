import { useState, useEffect, useRef, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MapPin, Clock, Camera, CheckCircle2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useAuth } from '@/hooks/use-auth'
import { registrarPonto, fetchPontoDiario } from '@/services/ponto'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import SaidaConfirmacaoOverlay from '@/components/ponto/SaidaConfirmacaoOverlay'

function calcMinutosTrabalhadosDoDia(record: {
  entrada: string | null
  saida_almoco: string | null
  retorno_almoco: string | null
  saida: string | null
}): number | null {
  const toMin = (t: string | null) => {
    if (!t) return null
    const [h, m] = t.split(':').map(Number)
    if (Number.isNaN(h) || Number.isNaN(m)) return null
    return h * 60 + m
  }
  const entrada = toMin(record.entrada)
  const saida = toMin(record.saida)
  if (entrada === null || saida === null) return null

  const saidaAlmoco = toMin(record.saida_almoco)
  const retornoAlmoco = toMin(record.retorno_almoco)

  let total = saida - entrada
  if (saidaAlmoco !== null && retornoAlmoco !== null && retornoAlmoco > saidaAlmoco) {
    total -= retornoAlmoco - saidaAlmoco
  }
  return total > 0 ? total : null
}

function formatHorasTrabalhadas(minutos: number | null): string | null {
  if (minutos === null) return null
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h === 0) return `${m}min`
  if (m === 0) return `${h}h`
  return `${h}h ${m}min`
}

const RESTAURANT_COORDS = { lat: -23.684373976093497, lon: -46.552994816658426 }
const MAX_RADIUS = 50

function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

type PontoStep = 'loading' | 'entrada' | 'saida_almoco' | 'retorno_almoco' | 'saida' | 'concluido'

interface PontoDiarioRecord {
  entrada: string | null
  saida_almoco: string | null
  retorno_almoco: string | null
  saida: string | null
}

interface CameraCaptureProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCapture: (blob: Blob) => void
}

function CameraCapture({ open, onOpenChange, onCapture }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [error, setError] = useState('')

  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const startCamera = useCallback(async () => {
    try {
      setError('')
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      })
      streamRef.current = mediaStream
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
      }
    } catch (err: any) {
      setError(
        'Não foi possível acessar a câmera. Você pode fazer o upload de uma foto clicando no botão abaixo.',
      )
    }
  }, [])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  useEffect(() => {
    if (open && !capturedBlob) {
      startCamera()
    } else {
      stopCamera()
    }
    return () => stopCamera()
  }, [open, capturedBlob, startCamera, stopCamera])

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas')
      canvas.width = videoRef.current.videoWidth || 640
      canvas.height = videoRef.current.videoHeight || 480
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height)
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const url = URL.createObjectURL(blob)
              setPreviewUrl(url)
              setCapturedBlob(blob)
            }
          },
          'image/jpeg',
          0.8,
        )
      }
    }
  }

  const handleRetake = () => {
    setCapturedBlob(null)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
  }

  const handleConfirm = () => {
    if (capturedBlob) {
      onCapture(capturedBlob)
      handleRetake()
      onOpenChange(false)
    }
  }

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      handleRetake()
    }
    onOpenChange(isOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{capturedBlob ? 'Confirmar Foto' : 'Tirar Foto'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center justify-center space-y-4 min-h-[300px]">
          {error && !capturedBlob ? (
            <div className="text-destructive text-sm text-center p-4 bg-destructive/10 rounded-md flex flex-col items-center">
              <p className="mb-4">{error}</p>
              <Button
                variant="outline"
                onClick={() => document.getElementById('file-upload')?.click()}
              >
                <Camera className="w-4 h-4 mr-2" />
                Escolher Arquivo / Tirar Foto
              </Button>
              <input
                id="file-upload"
                type="file"
                accept="image/*"
                capture="user"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    const blob = e.target.files[0]
                    const url = URL.createObjectURL(blob)
                    setPreviewUrl(url)
                    setCapturedBlob(blob)
                  }
                }}
              />
            </div>
          ) : capturedBlob && previewUrl ? (
            <>
              <div className="relative w-full max-w-sm aspect-[3/4] bg-black rounded-lg overflow-hidden border">
                <img
                  src={previewUrl}
                  alt="Prévia"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
                <Button onClick={handleRetake} variant="outline" className="flex-1">
                  Tentar Novamente
                </Button>
                <Button onClick={handleConfirm} className="flex-1 gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  Usar Foto
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="relative w-full max-w-sm aspect-[3/4] bg-black rounded-lg overflow-hidden border">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <Button onClick={handleCapture} size="lg" className="w-full max-w-sm gap-2">
                <Camera className="w-5 h-5" />
                Capturar Foto
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function Ponto() {
  const [time, setTime] = useState(new Date())
  const [isInsideGeofence, setIsInsideGeofence] = useState(false)
  const [distanceMsg, setDistanceMsg] = useState('Verificando localização...')
  const [isCheckingIn, setIsCheckingIn] = useState(false)
  const [step, setStep] = useState<PontoStep>('loading')
  const [showCamera, setShowCamera] = useState(false)
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null)
  const [showSaidaConfirmacao, setShowSaidaConfirmacao] = useState(false)
  const [horasTrabalhadasTexto, setHorasTrabalhadasTexto] = useState<string | null>(null)

  const { toast } = useToast()
  const { user } = useAuth()

  const loadPontoStatus = async (): Promise<PontoDiarioRecord | null> => {
    if (!user) return null
    try {
      const today = format(new Date(), 'yyyy-MM-dd')
      const { record } = await fetchPontoDiario(user.id, today)

      if (!record) {
        setStep('entrada')
      } else if (record.entrada && !record.saida_almoco) {
        setStep('saida_almoco')
      } else if (record.saida_almoco && !record.retorno_almoco) {
        setStep('retorno_almoco')
      } else if (record.retorno_almoco && !record.saida) {
        setStep('saida')
      } else if (record.saida) {
        setStep('concluido')
      } else {
        setStep('entrada')
      }
      return record ?? null
    } catch (e) {
      console.error(e)
      setStep('entrada')
      return null
    }
  }

  useEffect(() => {
    let watchId: number
    if ('geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const lat = pos.coords.latitude
          const lon = pos.coords.longitude
          setUserLocation({ lat, lon })
          const dist = getDistance(RESTAURANT_COORDS.lat, RESTAURANT_COORDS.lon, lat, lon)
          if (dist <= MAX_RADIUS) {
            setIsInsideGeofence(true)
            setDistanceMsg('Você está no local correto.')
          } else {
            setIsInsideGeofence(false)
            setDistanceMsg('Você não está no restaurante. Aproxime-se para registrar o ponto.')
          }
        },
        (err) => {
          console.error(err)
          setIsInsideGeofence(false)
          setDistanceMsg('Habilite a localização para registrar o ponto.')
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      )
    } else {
      setDistanceMsg('Geolocalização não suportada pelo seu navegador.')
    }
    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000)
    loadPontoStatus()
    return () => clearInterval(timer)
  }, [user])

  const processPonto = async (photoBlob?: Blob) => {
    if (!user || !userLocation) return
    setIsCheckingIn(true)
    try {
      const now = new Date()
      const todayStr = format(now, 'yyyy-MM-dd')
      const timeStr = format(now, 'HH:mm')

      let tipoPonto = 'entrada'
      if (step === 'saida_almoco') tipoPonto = 'almoço_saída'
      if (step === 'retorno_almoco') tipoPonto = 'almoço_retorno'
      if (step === 'saida') tipoPonto = 'saída'

      const result = await registrarPonto({
        profileId: user.id,
        data: todayStr,
        dataHora: now.toISOString(),
        tipoPonto,
        horario: timeStr,
        fotoFile: photoBlob,
        latitude: userLocation.lat,
        longitude: userLocation.lon,
      })

      if (result?.toastVariant === 'warning') {
        toast({
          title: 'Atenção',
          description: result.toastMsg,
          className: 'bg-yellow-50 text-yellow-900 border-yellow-200',
        })
      } else {
        toast({
          title: 'Ponto Registrado!',
          description: result?.toastMsg || `Registro efetuado com sucesso às ${timeStr}`,
          className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
        })
      }

      const record = await loadPontoStatus()

      if (tipoPonto === 'saída') {
        const minutos = record ? calcMinutosTrabalhadosDoDia(record) : null
        setHorasTrabalhadasTexto(formatHorasTrabalhadas(minutos))
        setShowSaidaConfirmacao(true)
      }
    } catch (err: any) {
      if (err.message === 'FORA_DO_HORARIO_PERMITIDO') {
        toast({
          variant: 'destructive',
          title: 'Acesso Negado',
          description: 'Fora do horário permitido',
        })
      } else if (err.message === 'LIMITE_SAIDA_EXCEDIDO') {
        toast({
          variant: 'destructive',
          title: 'Limite Excedido',
          description:
            'O limite de 15 minutos para registrar a saída foi excedido. Solicite um ajuste manual ou contate seu supervisor.',
        })
      } else if (err.message === 'EM_FERIAS') {
        toast({
          variant: 'destructive',
          title: 'Período de Férias',
          description: 'Você não pode registrar ponto durante um período de férias ativo.',
        })
      } else {
        toast({
          variant: 'destructive',
          title: 'Erro ao registrar ponto',
          description: err.message || 'Ocorreu um erro desconhecido.',
        })
      }
    } finally {
      setIsCheckingIn(false)
    }
  }

  const handlePontoClick = () => {
    if (!isInsideGeofence && !import.meta.env.DEV) return
    if (step === 'entrada' || step === 'saida') {
      setShowCamera(true)
    } else {
      processPonto()
    }
  }

  const dateFormatted = format(time, "EEEE, dd 'de' MMMM", { locale: ptBR })
  const timeFormatted = format(time, 'HH:mm:ss')

  const stepLabels: Record<string, string> = {
    entrada: 'Registrar Entrada',
    saida_almoco: 'Saída Almoço',
    retorno_almoco: 'Retorno Almoço',
    saida: 'Registrar Saída',
  }

  if (step === 'loading') {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse">Carregando informações do ponto...</p>
      </div>
    )
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <div className="w-full max-w-xl space-y-6 animate-fade-in-up">
        {step === 'concluido' ? (
          <Card className="border-emerald-200 bg-emerald-50 shadow-sm overflow-hidden animate-fade-in">
            <CardContent className="p-10 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mb-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600" />
              </div>
              <h2 className="text-2xl font-bold text-emerald-900">Jornada Concluída</h2>
              <p className="text-emerald-700">
                Todos os registros de hoje foram feitos com sucesso.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="border-border shadow-sm overflow-hidden">
              <CardContent className="p-10 flex flex-col items-center justify-center text-center space-y-6">
                <div className="space-y-2">
                  <p className="text-muted-foreground font-medium capitalize">{dateFormatted}</p>
                  <h1
                    className="text-6xl md:text-8xl font-bold tracking-tighter text-primary animate-pulse"
                    style={{ animationDuration: '2s' }}
                  >
                    {timeFormatted}
                  </h1>
                </div>

                <div className="inline-flex items-center px-4 py-2 rounded-full bg-muted/50 border text-sm text-muted-foreground gap-2 font-medium">
                  <Clock className="w-4 h-4" />
                  Próximo registro:{' '}
                  <span className="text-foreground font-bold">{stepLabels[step]}</span>
                </div>
              </CardContent>
            </Card>

            {!isInsideGeofence && (
              <div className="flex items-center gap-3 bg-orange-50 border border-orange-200 text-orange-800 p-4 rounded-lg text-sm font-medium animate-fade-in">
                <MapPin className="h-5 w-5 text-orange-500 shrink-0" />
                <p>{distanceMsg}</p>
              </div>
            )}

            <Button
              size="lg"
              className="w-full h-16 text-lg rounded-xl shadow-elevation hover:-translate-y-1 transition-all duration-200 gap-2"
              onClick={handlePontoClick}
              disabled={(!isInsideGeofence && !import.meta.env.DEV) || isCheckingIn}
            >
              {(step === 'entrada' || step === 'saida') && <Camera className="w-5 h-5" />}
              {isCheckingIn ? 'Registrando...' : stepLabels[step]}
            </Button>

            {!isInsideGeofence && import.meta.env.DEV && (
              <button
                onClick={() => setIsInsideGeofence(true)}
                className="text-xs text-muted-foreground underline w-full text-center mt-2 hover:text-foreground"
              >
                [Dev] Simular estar no local
              </button>
            )}
          </>
        )}
      </div>

      <CameraCapture open={showCamera} onOpenChange={setShowCamera} onCapture={processPonto} />

      <SaidaConfirmacaoOverlay
        open={showSaidaConfirmacao}
        horasTexto={horasTrabalhadasTexto}
        onOk={() => setShowSaidaConfirmacao(false)}
      />
    </div>
  )
}
