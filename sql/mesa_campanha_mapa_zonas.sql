BEGIN;
CREATE TABLE IF NOT EXISTS public.mesa_campanha_mapa_zonas (
 campanha_id bigint PRIMARY KEY REFERENCES public.mesa_campanhas_online(id) ON DELETE CASCADE,
 dados jsonb NOT NULL CHECK (jsonb_typeof(dados) = 'object')
);
ALTER TABLE public.mesa_campanha_mapa_zonas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mesa_campanha_mapa_zonas FROM PUBLIC, anon, authenticated;
COMMIT;
