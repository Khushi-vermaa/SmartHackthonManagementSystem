import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { env, uploadPath } from '../config/env.js';
import { HttpError } from '../utils/http.js';

fs.mkdirSync(uploadPath, { recursive: true });

const ALLOWED = {
  '.ppt': ['application/vnd.ms-powerpoint', 'application/octet-stream'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/octet-stream'],
};

export const upload = multer({
  storage: multer.diskStorage({
    destination: uploadPath,
    // Random server-side names: the client's file name is never used as a path.
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + path.extname(file.originalname).toLowerCase()),
  }),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[ext] || !ALLOWED[ext].includes(file.mimetype)) {
      return cb(new HttpError(400, 'Only .ppt and .pptx files are allowed', 'BAD_FILE_TYPE'));
    }
    cb(null, true);
  },
});

/** Content check: .pptx is a ZIP ("PK"), .ppt is an OLE2 file (D0 CF 11 E0). Deletes the file if it fails. */
export function verifyPptSignature(file) {
  const fd = fs.openSync(file.path, 'r');
  const buf = Buffer.alloc(4);
  fs.readSync(fd, buf, 0, 4, 0);
  fs.closeSync(fd);
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  const isOle = buf.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  const ext = path.extname(file.originalname).toLowerCase();
  if ((ext === '.pptx' && !isZip) || (ext === '.ppt' && !isOle)) {
    removeFile(file.filename);
    throw new HttpError(400, 'The file does not look like a valid PowerPoint presentation', 'BAD_FILE_CONTENT');
  }
}

export const removeFile = (filename) => {
  if (!filename) return;
  fs.promises.unlink(path.join(uploadPath, path.basename(filename))).catch(() => {});
};
