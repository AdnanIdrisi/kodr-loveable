import { Router } from 'express';
import { authRoutes } from './auth.routes.js';

/** Versioned application routes. */
export const routes = Router();
routes.use('/auth', authRoutes);
