-- Migracao: o dispensador passa a ser identificado pelo MAC do ESP32 (antes: numero de serie).
-- Rode UMA vez no SQL Editor do Supabase, num banco criado com a versao antiga de Criacao_Tabelas.sql.
-- Bancos novos ja nascem certos com Criacao_Tabelas.sql e nao precisam disto.
BEGIN;

ALTER TABLE public.dispositivo RENAME COLUMN numero_serie TO mac_address;
ALTER TABLE public.dispositivo ADD COLUMN IF NOT EXISTS ultimo_ip varchar(45);

-- Os numeros de serie antigos (ex.: CS-00001-BR) nao sao MAC. Os dispensadores de exemplo
-- ganham um MAC ficticio; troque pelo MAC real do ESP32 no dispensador de verdade.
UPDATE public.dispositivo d
SET mac_address = '24:6F:28:00:00:' || upper(lpad(to_hex(n.ordem), 2, '0'))
FROM (SELECT id_dispositivo, row_number() OVER (ORDER BY data_instalacao, id_dispositivo) AS ordem
      FROM public.dispositivo) n
WHERE n.id_dispositivo = d.id_dispositivo
  AND d.mac_address !~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$';

ALTER TABLE public.dispositivo ALTER COLUMN mac_address TYPE varchar(17);
ALTER TABLE public.dispositivo ADD CONSTRAINT dispositivo_mac_formato
  CHECK (mac_address ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$');

CREATE TABLE IF NOT EXISTS public.dispositivo_detectado (
  mac_address varchar(17) PRIMARY KEY
    CHECK (mac_address ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'),
  ultimo_ip varchar(45),
  visto_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.dispositivo_detectado ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.dispositivo_detectado FROM anon, authenticated;

COMMIT;

-- Conferencia
SELECT mac_address, ultimo_ip, status_conexao FROM public.dispositivo ORDER BY mac_address;
