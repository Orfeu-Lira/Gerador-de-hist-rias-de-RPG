-- Preparação privada do mestre humano. O feed da sala nunca inclui esta coluna.
ALTER TABLE public.mesa_campanhas_online
 ADD COLUMN IF NOT EXISTS painel_mestre jsonb NOT NULL DEFAULT '{}'::jsonb
 CHECK(jsonb_typeof(painel_mestre)='object');
