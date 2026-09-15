import {
  buildJobRegistry,
  buildSignature,
  createCronRuntimeConfig,
} from './index';

describe('notification-cron job registry', () => {
  beforeEach(() => {
    delete process.env.NO_READING_CRON;
    delete process.env.DELIVER_PUSH_CRON;
    delete process.env.DELIVER_WHATSAPP_CRON;
    delete process.env.WHATSAPP_READING_CRON;
    delete process.env.ENABLE_NO_READING_JOB;
    delete process.env.ENABLE_DELIVER_PUSH_JOB;
    delete process.env.ENABLE_DELIVER_WHATSAPP_JOB;
    delete process.env.ENABLE_WHATSAPP_READING_JOB;
    delete process.env.WHATSAPP_READING_TIMEOUT_MS;
    delete process.env.TIMEZONE;
    delete process.env.INTERNAL_SERVICE_SECRET;
  });

  it('builds the four orchestrated notification jobs from environment config', () => {
    process.env.API_BASE_URL = 'http://localhost:3000';
    process.env.INTERNAL_SERVICE_NAME = 'notification-cron';
    process.env.INTERNAL_SERVICE_SECRET = 'super-secret';
    process.env.NO_READING_CRON = '0 8 * * *';
    process.env.DELIVER_PUSH_CRON = '*/10 * * * *';
    process.env.DELIVER_WHATSAPP_CRON = '*/15 * * * *';
    process.env.ENABLE_NO_READING_JOB = 'true';
    process.env.ENABLE_DELIVER_PUSH_JOB = 'true';
    process.env.ENABLE_DELIVER_WHATSAPP_JOB = 'false';
    process.env.ENABLE_WHATSAPP_READING_JOB = 'true';
    process.env.WHATSAPP_READING_CRON = '*/20 * * * * *';
    process.env.WHATSAPP_READING_TIMEOUT_MS = '90000';

    const config = createCronRuntimeConfig();
    const jobs = buildJobRegistry(config);

    expect(jobs).toHaveLength(4);
    expect(jobs.map((job) => job.name)).toEqual([
      'no-reading',
      'deliver-push',
      'deliver-whatsapp',
      'process-whatsapp-readings',
    ]);
    expect(jobs.map((job) => job.enabled)).toEqual([true, true, false, true]);
    expect(jobs[3]).toEqual({
      name: 'process-whatsapp-readings',
      path: '/api/notifications/internal/jobs/process-whatsapp-readings',
      cronExpression: '*/20 * * * * *',
      enabled: true,
      timeoutMs: 90000,
    });
  });

  it('keeps WhatsApp reading processing independently disabled by default', () => {
    process.env.API_BASE_URL = 'http://localhost:3000';
    process.env.INTERNAL_SERVICE_NAME = 'notification-cron';
    process.env.INTERNAL_SERVICE_SECRET = 'super-secret';

    const job = buildJobRegistry(createCronRuntimeConfig())[3];

    expect(job.enabled).toBe(false);
    expect(job.cronExpression).toBe('*/10 * * * * *');
    expect(job.timeoutMs).toBe(120000);
  });

  it('keeps the HMAC signature contract stable for internal API calls', () => {
    process.env.INTERNAL_SERVICE_SECRET = 'super-secret';

    const signature = buildSignature(
      'notification-cron',
      '1717330800000',
      'POST',
      '/api/notifications/internal/jobs/deliver-push',
      {},
      'super-secret',
    );

    expect(signature).toMatch(/^[a-f0-9]{64}$/);
  });
});
