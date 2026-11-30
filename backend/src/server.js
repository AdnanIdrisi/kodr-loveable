import mongoose from 'mongoose';
import { app } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';

try {
  await connectDB();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`Kodr API listening on port ${env.port}`);
  });
  server.on('error', (error) => {
    console.error('HTTP server failed:', error);
    mongoose.disconnect().finally(() => process.exit(1));
  });
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    const timeout = setTimeout(() => process.exit(1), 10000).unref();
    server.close(async (error) => {
      try {
        if (error) throw error;
        await mongoose.disconnect();
        clearTimeout(timeout);
        process.exit(0);
      } catch (failure) {
        console.error('Shutdown failed:', failure);
        process.exit(1);
      }
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error('API startup failed:', error);
  process.exitCode = 1;
}
