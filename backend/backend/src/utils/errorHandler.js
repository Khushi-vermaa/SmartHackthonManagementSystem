import { ZodError } from 'zod';
import multer from 'multer';
import { HttpError } from './http.js';

export function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found', code: 'NOT_FOUND' });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    const errors = {};
    for (const i of err.issues) errors[i.path.join('.') || '_'] = i.message;
    return res.status(422).json({ success: false, message: 'Please correct the highlighted fields', code: 'VALIDATION', errors });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'The uploaded file is too large' : 'Upload failed';
    return res.status(400).json({ success: false, message, code: 'UPLOAD' });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, message: err.message, code: err.code });
  }
  if (err?.code === 'P2002') {
    return res.status(409).json({ success: false, message: 'This record already exists', code: 'DUPLICATE' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON body', code: 'BAD_JSON' });
  }
  console.error(err); // details stay in the server log, never in the response
  res.status(500).json({ success: false, message: 'Something went wrong on our side', code: 'INTERNAL' });
}
