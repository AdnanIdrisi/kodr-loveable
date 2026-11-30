import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { register, login, refresh, logout, me } from '../controller/auth.controller.js';
import { registerValidator, loginValidator } from '../validators/auth.validator.js';
import { validate, validateLogin } from '../middleware/validate.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { AppError } from '../utils/AppError.js';

/** Auth routes; credential attempts are limited per IP and errors use centralized handling. */
export const authRoutes = Router();
const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) => next(new AppError(429, 'Too many attempts. Try again in 15 minutes.')),
});

authRoutes.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
authRoutes.post('/register', credentialsLimiter, registerValidator, validate, register);
authRoutes.post('/login', credentialsLimiter, loginValidator, validateLogin, login);
authRoutes.post('/refresh', refresh);
authRoutes.post('/logout', logout);
authRoutes.get('/me', authenticate, me);
