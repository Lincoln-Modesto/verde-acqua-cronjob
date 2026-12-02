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
    delete process.env.ENABLE_NO_READING_JOB;
    delete process.env.ENABLE_DELIVER_PUSH_JOB;
    delete process.env.ENABLE_DELIVER_WHATSAPP_JOB;
    delete process.env.TIMEZONE;
    delete process.env.INTERNAL_SERVICE_SECRET;
  });

  it('schedules shadow evaluations at 08h São Paulo and keeps new delivery jobs off until activated', () => {
    process.env.API_BASE_URL = 'http://localhost:3000';
    process.env.INTERNAL_SERVICE_NAME = 'notification-cron';
    process.env.INTERNAL_SERVICE_SECRET = 'super-secret';
    process.env.NO_READING_CRON = '0 8 * * *';
    process.env.DELIVER_PUSH_CRON = '*/10 * * * *';
    process.env.DELIVER_WHATSAPP_CRON = '*/15 * * * *';
    process.env.ENABLE_NO_READING_JOB = 'true';
    process.env.ENABLE_DELIVER_PUSH_JOB = 'true';
    process.env.ENABLE_DELIVER_WHATSAPP_JOB = 'false';

    const config = createCronRuntimeConfig();
    const jobs = buildJobRegistry(config);

    expect(jobs).toHaveLength(7);
    expect(jobs.map((job) => job.name)).toEqual([
      'no-reading',
      'deliver-push',
      'deliver-whatsapp',
      'evaluate-reading-incidents', 'deliver-reading-incidents', 'evaluate-offers', 'deliver-offers',
    ]);
    expect(jobs.map((job) => job.enabled)).toEqual([true, true, false, true, false, true, false]);
    expect(jobs.find(j => j.name === 'evaluate-reading-incidents' as string)?.cronExpression).toBe('0 8 * * *');
    expect(config.timezone).toBe('America/Sao_Paulo');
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
