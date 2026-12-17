-- Lançamentos do 13º (Simulador de 13º) gravados na mesma tabela dos Lançamentos
-- Manuais da folha, mas marcados com a origem para não alterar os totais da folha.
ALTER TABLE public.lancamentos_folha
  ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'folha';

-- Índice para listar os lançamentos do 13º de um colaborador/ano
CREATE INDEX IF NOT EXISTS lancamentos_folha_origem_idx
  ON public.lancamentos_folha (origem, profile_id, ano);
