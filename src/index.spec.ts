import {
  buildJobRegistry,
  buildSignature,
  createCronRuntimeConfig,
} from './index';

describe('notification-cron job registry', () => {
  const baseEnv = {
    API_BASE_URL: 'https://fixture.invalid',
    INTERNAL_SERVICE_NAME: 'notification-cron',
    INTERNAL_SERVICE_SECRET: 'test-secret',
  };

  it('preserves production routes, shadow schedules and default delivery gates', () => {
    const config = createCronRuntimeConfig(baseEnv);
    const jobs = buildJobRegistry(config);

    expect(config.timezone).toBe('America/Sao_Paulo');
    expect(jobs.map(job => [job.name, job.path, job.cronExpression, job.enabled, job.timeoutMs])).toEqual([
      ['no-reading', '/api/notifications/internal/jobs/no-reading', '0 8 * * *', true, 30000],
      ['deliver-push', '/api/notifications/internal/jobs/deliver-push', '*/15 * * * *', true, 30000],
      ['deliver-whatsapp', '/api/notifications/internal/jobs/deliver-whatsapp', '*/30 * * * *', false, 30000],
      ['process-whatsapp-readings', '/api/notifications/internal/jobs/process-whatsapp-readings', '*/10 * * * * *', false, 120000],
      ['evaluate-reading-incidents', '/api/notifications/internal/jobs/evaluate-reading-incidents', '0 8 * * *', true, 120000],
      ['deliver-reading-incidents', '/api/notifications/internal/jobs/deliver-reading-incidents', '*/5 * * * *', false, 120000],
      ['evaluate-offers', '/api/offers/internal/jobs/evaluate', '15 8 * * *', true, 120000],
      ['deliver-offers', '/api/offers/internal/jobs/deliver', '*/10 * * * *', false, 120000],
    ]);
  });

  it('can enable the deployed WhatsApp capture independently of roadmap delivery', () => {
    const jobs = buildJobRegistry(createCronRuntimeConfig({
      ...baseEnv,
      ENABLE_WHATSAPP_READING_JOB: 'true',
      WHATSAPP_READING_CRON: '*/20 * * * * *',
      WHATSAPP_READING_TIMEOUT_MS: '90000',
    }));

    expect(jobs.find(job => job.name === 'process-whatsapp-readings')).toMatchObject({
      enabled: true, cronExpression: '*/20 * * * * *', timeoutMs: 90000,
    });
    expect(jobs.filter(job => job.enabled).map(job => job.name)).toEqual([
      'no-reading', 'deliver-push', 'process-whatsapp-readings', 'evaluate-reading-incidents', 'evaluate-offers',
    ]);
  });

  it('allows independent pilot delivery, schedule and timeout overrides', () => {
    const jobs = buildJobRegistry(createCronRuntimeConfig({
      ...baseEnv,
      ENABLE_DELIVER_OFFERS_JOB: 'on',
      ENABLE_DELIVER_READING_INCIDENTS_JOB: 'true',
      DELIVER_OFFERS_CRON: '*/8 * * * *',
      DELIVER_READING_INCIDENTS_TIMEOUT_MS: '60000',
    }));

    expect(jobs.find(job => job.name === 'deliver-offers')).toMatchObject({ enabled: true, cronExpression: '*/8 * * * *' });
    expect(jobs.find(job => job.name === 'deliver-reading-incidents')).toMatchObject({ enabled: true, timeoutMs: 60000 });
    expect(jobs.find(job => job.name === 'process-whatsapp-readings')?.enabled).toBe(false);
  });

  it('keeps the HMAC signature contract stable for internal API calls', () => {
    expect(buildSignature(
      baseEnv.INTERNAL_SERVICE_NAME,
      '1717330800000',
      'POST',
      '/api/notifications/internal/jobs/deliver-push',
      {},
      baseEnv.INTERNAL_SERVICE_SECRET,
    )).toBe('742d7afea0583f44789e90c96736ec9909ea8d59d7a0dd506cc672f9c9511268');
  });
});
