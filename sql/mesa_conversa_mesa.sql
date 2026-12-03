-- Separate from RPG events: these messages never enter the round or the narrator's context.
CREATE TABLE IF NOT EXISTS public.mesa_campanha_conversa (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 campanha_id bigint NOT NULL REFERENCES public.mesa_campanhas_online(id) ON DELETE CASCADE,
 autor bigint NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
 chave uuid NOT NULL,
 texto text NOT NULL CHECK (char_length(texto) BETWEEN 1 AND 1200 AND btrim(texto) <> ''),
 criado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE (autor, chave)
);
CREATE INDEX IF NOT EXISTS mesa_campanha_conversa_mesa_id ON public.mesa_campanha_conversa(campanha_id,id);
CREATE INDEX IF NOT EXISTS mesa_campanha_conversa_autor_data ON public.mesa_campanha_conversa(autor,criado_em);
ALTER TABLE public.mesa_campanha_conversa ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mesa_campanha_conversa FROM PUBLIC, anon, authenticated;
