/**
 * @typedef {{ field: string, message: string }} ApiFieldError
 * @template T
 * @typedef {{ success: true, message: string, data: T }} ApiSuccess
 * @typedef {{ success: false, message: string, errors: ApiFieldError[], stack?: string }} ApiError
 */
export {};
