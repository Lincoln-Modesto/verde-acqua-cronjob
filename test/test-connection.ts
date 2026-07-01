import 'dotenv/config';
import { createCronRuntimeConfig, buildJobRegistry, executeJob } from '../src/index';

async function runTest() {
    const config = createCronRuntimeConfig();
    const jobs = buildJobRegistry(config);

    const pushJob = jobs.find(j => j.name === 'deliver-push');

    console.log('Disparando requisição manual para a API...');
    await executeJob(config, pushJob!);
}

runTest();
