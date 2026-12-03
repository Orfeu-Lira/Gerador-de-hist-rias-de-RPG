-- Aplicar antes do deploy da configuração de voz. Nenhuma alteração nas mesas existentes.
ALTER TABLE public.mesa_campanhas_online
  ADD COLUMN IF NOT EXISTS discord_voz text
  CHECK (discord_voz IS NULL OR length(discord_voz) BETWEEN 1 AND 180);
