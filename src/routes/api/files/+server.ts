import { requestAccess } from '#server/services/access';
import { db } from '#server/db';
import { uploadsTable } from '#server/db/schema';
import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { AppError, Status } from '#server/exceptions/AppError';
import { resolveUploadFilePath, sanitizeUploadFilename } from '#server/utils/file-route';
import { jsonResponse, withRouteErrorHandling } from '#server/utils/route-handler';
import { unlink, writeFile } from 'fs/promises';

export const POST: RequestHandler = async (event) => {
  return withRouteErrorHandling('File upload error:', async () => {
    const access = requestAccess(event);
    const contentType = event.request.headers.get('content-type');

    if (!contentType || !contentType.includes('multipart/form-data')) {
      throw error(400, 'Request must be multipart/form-data');
    }

    const formData = await event.request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      throw new AppError('File is missing to be uploaded', Status.BAD_REQUEST);
    }

    const buffer = await file.arrayBuffer();
    const filename = sanitizeUploadFilename(file.name);
    const filePath = resolveUploadFilePath(filename);

    let fileWritten = false;
    try {
      await writeFile(filePath, Buffer.from(buffer), { flag: 'wx' });
      fileWritten = true;
      await db.insert(uploadsTable).values({
        filename,
        userId: access.id === 'system' ? null : access.id,
        createdAt: Date.now()
      });
    } catch (writeErr) {
      if (fileWritten) await unlink(filePath).catch(() => {});
      console.error('Failed to save file:', writeErr);
      throw new AppError('Failed to save file', Status.INTERNAL_SERVER_ERROR);
    }

    return jsonResponse(
      {
        filename: filename,
        originalName: file.name,
        size: file.size,
        mimetype: file.type
      },
      'File uploaded successfully'
    );
  });
};
