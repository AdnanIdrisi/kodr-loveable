import { body } from 'express-validator';

const normalizeOptions = {
  gmail_remove_dots: false,
  gmail_remove_subaddress: false,
  outlookdotcom_remove_subaddress: false,
  yahoo_remove_subaddress: false,
  icloud_remove_subaddress: false,
};

/** Registration constraints for name, normalized email, and password. */
export const registerValidator = [
  body('name').isString().withMessage('Enter your name').bail().trim()
    .isLength({ min: 2, max: 50 }).withMessage('Name must be 2-50 characters'),
  body('email').isString().withMessage('Enter a valid email address').bail().trim()
    .isEmail().withMessage('Enter a valid email address').bail().normalizeEmail(normalizeOptions),
  body('password').isString().withMessage('Enter a password').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters')
    .matches(/[A-Za-z]/).withMessage('Password must include a letter')
    .matches(/[0-9]/).withMessage('Password must include a number')
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Password must not exceed 72 UTF-8 bytes'),
];

/** Login constraints use one generic message and no field-specific disclosure. */
export const loginValidator = [
  body('email').isString().bail().trim().isEmail().bail().normalizeEmail(normalizeOptions),
  body('password').isString().bail().notEmpty()
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72),
];
