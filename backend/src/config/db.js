import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * Connect to the configured MongoDB database.
 * @returns {Promise<typeof mongoose>} The connected Mongoose instance.
 * @throws {Error} When MongoDB cannot be reached.
 */
export async function connectDB() {
  return mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
}
