-- Somente o servidor da Mesa expõe os dados compartilhados aos membros ativos.
ALTER TABLE public.mesa_campanhas_online
 ADD COLUMN IF NOT EXISTS sessao_compartilhada jsonb NOT NULL DEFAULT '{}'::jsonb
 CHECK (jsonb_typeof(sessao_compartilhada) = 'object');
