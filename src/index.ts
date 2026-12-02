import 'dotenv/config';
import { createHmac } from 'crypto';
import cron from 'node-cron';

export type NotificationCronJobName =
  | 'no-reading'
  | 'deliver-push'
  | 'deliver-whatsapp'
  | 'process-whatsapp-readings'
  | 'evaluate-reading-incidents'
  | 'deliver-reading-incidents'
  | 'evaluate-offers'
  | 'deliver-offers';

export type NotificationCronJob = {
  name: NotificationCronJobName;
  path: string;
  cronExpression: string;
  enabled: boolean;
  timeoutMs: number;
};

export type CronRuntimeConfig = {
  apiBaseUrl: string;
  internalServiceName: string;
  internalServiceSecret: string;
  timezone: string;
  pilotJobs: NotificationCronJob[];
  jobs: {
    noReading: { cronExpression: string; enabled: boolean; timeoutMs: number };
    deliverPush: { cronExpression: string; enabled: boolean; timeoutMs: number };
    deliverWhatsapp: {
      cronExpression: string;
      enabled: boolean;
      timeoutMs: number;
    };
    processWhatsappReadings: {
      cronExpression: string;
      enabled: boolean;
      timeoutMs: number;
    };
  };
};

const DEFAULT_TIMEOUT_MS = 30000;

function getRequiredEnv(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getBooleanEnv(
  name: string,
  defaultValue: boolean,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const value = env[name];
  if (value === undefined) {
    return defaultValue;
  }

  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

function getNumberEnv(
  name: string,
  defaultValue: number,
  env: NodeJS.ProcessEnv = process.env,
): number {
  const value = env[name];
  if (!value) {
    return defaultValue;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

function log(message: string, data?: unknown): void {
  const timestamp = new Date().toISOString();
  if (data === undefined) {
    console.log(`[${timestamp}] ${message}`);
    return;
  }

  console.log(`[${timestamp}] ${message}`, data);
}

function canonicalize(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(',')}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(
      ([left], [right]) => left.localeCompare(right),
    );

    return `{${entries
      .map(
        ([key, nestedValue]) =>
          `${JSON.stringify(key)}:${canonicalize(nestedValue)}`,
      )
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

export function buildSignature(
  serviceName: string,
  timestamp: string,
  method: string,
  path: string,
  body: unknown,
  secret: string,
): string {
  const payload = [
    serviceName,
    timestamp,
    method.toUpperCase(),
    path,
    canonicalize(body ?? {}),
  ].join('\n');

  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function createCronRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): CronRuntimeConfig {
  return {
    apiBaseUrl: getRequiredEnv('API_BASE_URL', env),
    internalServiceName: getRequiredEnv('INTERNAL_SERVICE_NAME', env),
    internalServiceSecret: getRequiredEnv('INTERNAL_SERVICE_SECRET', env),
    timezone: env.TIMEZONE || 'America/Sao_Paulo',
    pilotJobs: ([
      ['evaluate-reading-incidents', 'notifications', '0 8 * * *', true],
      ['deliver-reading-incidents', 'notifications', '*/5 * * * *', false],
      ['evaluate-offers', 'offers', '15 8 * * *', true],
      ['deliver-offers', 'offers', '*/10 * * * *', false],
    ] as const).map(([name, resource, defaultSchedule, defaultEnabled]) => {
      const key = name.toUpperCase().replace(/-/g, '_');
      const job = name.endsWith('-offers') ? name.split('-')[0] : name;
      return { name, path: '/api/' + resource + '/internal/jobs/' + job, cronExpression: env[key + '_CRON'] || defaultSchedule,
        enabled: getBooleanEnv('ENABLE_' + key + '_JOB', defaultEnabled, env), timeoutMs: getNumberEnv(key + '_TIMEOUT_MS', 120_000, env) };
    }),
    jobs: {
      noReading: {
        cronExpression: env.NO_READING_CRON || '0 8 * * *',
        enabled: getBooleanEnv('ENABLE_NO_READING_JOB', true, env),
        timeoutMs: getNumberEnv(
          'NO_READING_TIMEOUT_MS',
          DEFAULT_TIMEOUT_MS,
          env,
        ),
      },
      deliverPush: {
        cronExpression: env.DELIVER_PUSH_CRON || '*/15 * * * *',
        enabled: getBooleanEnv('ENABLE_DELIVER_PUSH_JOB', true, env),
        timeoutMs: getNumberEnv(
          'DELIVER_PUSH_TIMEOUT_MS',
          DEFAULT_TIMEOUT_MS,
          env,
        ),
      },
      deliverWhatsapp: {
        cronExpression: env.DELIVER_WHATSAPP_CRON || '*/30 * * * *',
        enabled: getBooleanEnv('ENABLE_DELIVER_WHATSAPP_JOB', false, env),
        timeoutMs: getNumberEnv(
          'DELIVER_WHATSAPP_TIMEOUT_MS',
          DEFAULT_TIMEOUT_MS,
          env,
        ),
      },
      processWhatsappReadings: {
        cronExpression: env.WHATSAPP_READING_CRON || '*/10 * * * * *',
        enabled: getBooleanEnv('ENABLE_WHATSAPP_READING_JOB', false, env),
        timeoutMs: getNumberEnv('WHATSAPP_READING_TIMEOUT_MS', 120000, env),
      },
    },
  };
}

export function buildJobRegistry(
  config: CronRuntimeConfig,
): NotificationCronJob[] {
  return [
    {
      name: 'no-reading',
      path: '/api/notifications/internal/jobs/no-reading',
      cronExpression: config.jobs.noReading.cronExpression,
      enabled: config.jobs.noReading.enabled,
      timeoutMs: config.jobs.noReading.timeoutMs,
    },
    {
      name: 'deliver-push',
      path: '/api/notifications/internal/jobs/deliver-push',
      cronExpression: config.jobs.deliverPush.cronExpression,
      enabled: config.jobs.deliverPush.enabled,
      timeoutMs: config.jobs.deliverPush.timeoutMs,
    },
    {
      name: 'deliver-whatsapp',
      path: '/api/notifications/internal/jobs/deliver-whatsapp',
      cronExpression: config.jobs.deliverWhatsapp.cronExpression,
      enabled: config.jobs.deliverWhatsapp.enabled,
      timeoutMs: config.jobs.deliverWhatsapp.timeoutMs,
    },
    {
      name: 'process-whatsapp-readings',
      path: '/api/notifications/internal/jobs/process-whatsapp-readings',
      cronExpression: config.jobs.processWhatsappReadings.cronExpression,
      enabled: config.jobs.processWhatsappReadings.enabled,
      timeoutMs: config.jobs.processWhatsappReadings.timeoutMs,
    },
    ...config.pilotJobs,
  ];
}

async function executeJob(
  config: CronRuntimeConfig,
  job: NotificationCronJob,
): Promise<void> {
  const method = 'POST';
  const timestamp = Date.now().toString();
  const body = {};
  const signature = buildSignature(
    config.internalServiceName,
    timestamp,
    method,
    job.path,
    body,
    config.internalServiceSecret,
  );

  log(`Disparando job ${job.name}`, {
    path: job.path,
    timeoutMs: job.timeoutMs,
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), job.timeoutMs);

  try {
    const response = await fetch(`${config.apiBaseUrl}${job.path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service': config.internalServiceName,
        'x-timestamp': timestamp,
        'x-signature': signature,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawBody = await response.text();
    let parsedBody: unknown = rawBody;

    try {
      parsedBody = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsedBody = rawBody;
    }

    if (!response.ok) {
      log(`Job ${job.name} falhou`, {
        status: response.status,
        body: parsedBody,
      });
      return;
    }

    log(`Job ${job.name} executado com sucesso`, parsedBody);
  } catch (error) {
    log(`Erro ao chamar job ${job.name}`, error);
  } finally {
    clearTimeout(timeout);
  }
}

function scheduleJobs(
  config: CronRuntimeConfig,
  scheduleFn: typeof cron.schedule = cron.schedule,
): void {
  const jobs = buildJobRegistry(config);

  for (const job of jobs) {
    if (!job.enabled) {
      log(`Job ${job.name} desabilitado`, {
        cronExpression: job.cronExpression,
      });
      continue;
    }

    scheduleFn(
      job.cronExpression,
      () => {
        void executeJob(config, job);
      },
      {
        timezone: config.timezone,
      },
    );

    log(`Job ${job.name} agendado`, {
      cronExpression: job.cronExpression,
      timezone: config.timezone,
      path: job.path,
      timeoutMs: job.timeoutMs,
    });
  }
}

function bootstrap(): void {
  const config = createCronRuntimeConfig();
  log('Notification cron inicializado', {
    apiBaseUrl: config.apiBaseUrl,
    timezone: config.timezone,
    jobs: buildJobRegistry(config).map((job) => ({
      name: job.name,
      cronExpression: job.cronExpression,
      enabled: job.enabled,
      timeoutMs: job.timeoutMs,
    })),
  });
  scheduleJobs(config);
}

if (require.main === module) {
  bootstrap();
}

export { executeJob, scheduleJobs, bootstrap };
