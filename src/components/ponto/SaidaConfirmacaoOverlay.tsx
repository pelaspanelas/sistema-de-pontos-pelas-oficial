import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { MoonStar, CheckCircle2 } from 'lucide-react'

interface SaidaConfirmacaoOverlayProps {
  open: boolean
  horasTexto: string | null
  onOk: () => void
}

/**
 * Confirmação em tela cheia exibida após o batimento do ponto de SAÍDA.
 * Mostra as horas trabalhadas do dia em destaque, a mensagem
 * "Obrigado e bom descanso" e um botão OK para voltar ao estado normal.
 */
export default function SaidaConfirmacaoOverlay({
  open,
  horasTexto,
  onOk,
}: SaidaConfirmacaoOverlayProps) {
  const okButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    // Foco no botão OK ao abrir e trava do scroll do body
    const previousActive = document.activeElement as HTMLElement | null
    okButtonRef.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onOk()
      }
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previousActive?.focus?.()
    }
  }, [open, onOk])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saida-confirmacao-titulo"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-emerald-600 p-4 animate-fade-in motion-reduce:animate-none"
    >
      <div className="w-full max-w-md flex flex-col items-center justify-center text-center space-y-6 py-10">
        <div className="w-24 h-24 rounded-full bg-white/15 flex items-center justify-center">
          <CheckCircle2 className="w-14 h-14 text-white" aria-hidden="true" />
        </div>

        <h1 id="saida-confirmacao-titulo" className="text-2xl sm:text-3xl font-bold text-white">
          Ponto de saída registrado!
        </h1>

        <div className="w-full rounded-2xl bg-white/10 border border-white/20 px-6 py-8 space-y-3">
          <p className="text-base font-medium text-emerald-50">Horas trabalhadas hoje</p>
          {horasTexto ? (
            <p
              className="text-6xl sm:text-7xl font-extrabold tracking-tight text-white leading-none"
              aria-label={`Você trabalhou ${horasTexto} hoje`}
            >
              {horasTexto}
            </p>
          ) : (
            <p className="text-2xl font-bold text-white/90">Registrado com sucesso</p>
          )}
        </div>

        <p className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-3">
          <MoonStar className="w-8 h-8 shrink-0" aria-hidden="true" />
          Obrigado e bom descanso
        </p>

        <Button
          ref={okButtonRef}
          size="lg"
          onClick={onOk}
          className="w-full max-w-xs h-16 text-xl font-bold rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-600"
        >
          OK
        </Button>
      </div>
    </div>
  )
}
