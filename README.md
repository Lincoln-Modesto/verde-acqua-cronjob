# Notification Cron

Cron dedicado a orquestrar jobs internos de notificacao do Verde Acqua. Ele nao calcula regra de negocio; apenas agenda chamadas autenticadas para a API.

## Jobs

- O piloto avalia ocorrências às 08h de São Paulo e as ofertas às 08h15. A API seleciona as empresas habilitadas. A avaliação preserva o primeiro dia observado de cada medidor.
- Os jobs `deliver-reading-incidents` e `deliver-offers` começam desativados. A configuração `ENABLE_DELIVER_READING_INCIDENTS_JOB` ou `ENABLE_DELIVER_OFFERS_JOB` controla o respectivo job. A API também valida a habilitação da empresa antes de enviar.
- A API usa `CANONICAL_READING_COMPANY_IDS` e `READING_ALERT_COMPANY_IDS` para avaliar o piloto. `READING_ALERT_DELIVERY_COMPANY_IDS` habilita entregas. O template aprovado de WhatsApp usa `READING_ALERT_WHATSAPP_CONTENT_SID` com nome do medidor ou grupo, data prevista e dias em atraso nas variáveis 1, 2 e 3. O e-mail de CS vem da configuração de alertas da empresa.

- `no-reading`
  Chama `POST /api/notifications/internal/jobs/no-reading` para gerar alertas de ativos sem leitura com base em `noReadingDays`.
- `deliver-push`
  Chama `POST /api/notifications/internal/jobs/deliver-push` para processar entregas `push` pendentes.
- `deliver-whatsapp`
  Chama `POST /api/notifications/internal/jobs/deliver-whatsapp` para processar entregas `whatsapp` pendentes e deixar a API aplicar fallback para `push` quando necessario.

## Variaveis de ambiente

Obrigatorias:

- `API_BASE_URL`
- `INTERNAL_SERVICE_NAME`
- `INTERNAL_SERVICE_SECRET`

Observacao importante:

- no `frontend`, a URL de producao da API continua `https://api.verdeacqua.com.br/api`
- no `notification-cron`, `API_BASE_URL` deve ser `https://api.verdeacqua.com.br`
- isso acontece porque os jobs internos ja concatenam paths iniciando com `/api/...`

Opcionais:

- `TIMEZONE`
- `NO_READING_CRON`
- `DELIVER_PUSH_CRON`
- `DELIVER_WHATSAPP_CRON`
- `ENABLE_NO_READING_JOB`
- `ENABLE_DELIVER_PUSH_JOB`
- `ENABLE_DELIVER_WHATSAPP_JOB`
- `NO_READING_TIMEOUT_MS`
- `DELIVER_PUSH_TIMEOUT_MS`
- `DELIVER_WHATSAPP_TIMEOUT_MS`

## Autenticacao interna

Cada chamada usa o mesmo contrato HMAC aceito por `InternalServiceGuard`:

- `x-internal-service`
- `x-timestamp`
- `x-signature`

A assinatura eh formada por:

1. nome do servico interno
2. timestamp
3. metodo HTTP em maiusculo
4. path da requisicao
5. body canonicalizado

Tudo separado por quebra de linha e assinado com `sha256`.

## Operacao

- `push` continua sendo o canal padrao de entrega.
- `whatsapp` so eh efetivamente usado quando a API detectar feature habilitada e payload/sender validos.
- em caso de falha ou indisponibilidade do WhatsApp, a API enfileira fallback para `push`.

## Horarios padrao

- `no-reading`: todos os dias as `08:00`
- `deliver-push`: a cada `15 minutos`
- `deliver-whatsapp`: a cada `30 minutos`
- timezone padrao: `America/Sao_Paulo`

## Scripts

- `npm run build`
- `npm test`
- `npm run dev`
- `npm start`
