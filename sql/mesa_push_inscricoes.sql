CREATE TABLE IF NOT EXISTS public.mesa_push_inscricoes (
  endpoint text PRIMARY KEY CHECK (length(endpoint) BETWEEN 20 AND 1400),
  usuario_id bigint NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  sessao_id text NOT NULL REFERENCES public.sessoes(sid) ON DELETE CASCADE,
  p256dh text NOT NULL CHECK (length(p256dh)=87),
  auth text NOT NULL CHECK (length(auth)=22),
  atualizada_em timestamptz NOT NULL DEFAULT now(),
  ultimo_push_em timestamptz
);
ALTER TABLE public.mesa_push_inscricoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mesa_push_inscricoes FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS mesa_push_usuario_idx ON public.mesa_push_inscricoes(usuario_id);
CREATE INDEX IF NOT EXISTS mesa_push_sessao_idx ON public.mesa_push_inscricoes(sessao_id);
