const fs = require('node:fs');
const HttpError = require('../middleware/httpError');

// RFC 6266: an ASCII fallback plus the exact UTF-8 name for modern browsers.
function attachmentDisposition(filename) {
  const fallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename)
    .replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function createSubmissionController(service) {
  return {
    authorizeUploadTarget: async (req, res, next) => {
      await service.authorizeUploadTarget(
        req.params.classroomId,
        req.params.assignmentId,
        req.authenticatedUser,
      );
      next();
    },
    uploadSubmission: async (req, res) => {
      const submission = await service.submit(
        req.params.classroomId,
        req.params.assignmentId,
        req.authenticatedUser,
        req.file,
      );
      res.status(201).json({
        submission: {
          ...submission,
          hasReceipt: true,
        },
      });
    },

    getMyLatestSubmission: async (req, res) => {
      const submission = await service.getMyLatest(
        req.params.classroomId,
        req.params.assignmentId,
        req.authenticatedUser,
      );
      res.status(200).json({
        submission: submission ? { ...submission, hasReceipt: true } : null,
      });
    },

    listMyVersions: async (req, res) => {
      const versions = await service.listMyVersions(
        req.params.classroomId,
        req.params.assignmentId,
        req.authenticatedUser,
      );
      res.status(200).json({ versions });
    },

    listAssignmentSubmissions: async (req, res) => {
      const result = await service.listForTeacher(
        req.params.classroomId,
        req.params.assignmentId,
        req.authenticatedUser,
      );
      res.status(200).json(result);
    },

    downloadSubmission: async (req, res) => {
      const { submission, storagePath } = await service.getDownload(
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
        req.authenticatedUser,
      );

      let stat;
      try {
        stat = await fs.promises.stat(storagePath);
        if (!stat.isFile() || stat.size !== submission.fileSizeBytes) {
          throw new HttpError(
            410,
            'FILE_NOT_AVAILABLE',
            'The stored submission file is not available.',
          );
        }
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }
        throw new HttpError(
          410,
          'FILE_NOT_AVAILABLE',
          'The stored submission file is not available.',
        );
      }

      res.setHeader('Content-Type', submission.mimeType);
      res.setHeader('Content-Length', submission.fileSizeBytes);
      res.setHeader('Content-Disposition', attachmentDisposition(submission.originalFilename));
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const stream = fs.createReadStream(storagePath);
      stream.on('error', (error) => {
        if (!res.headersSent) {
          res.status(410).json({
            error: {
              code: 'FILE_NOT_AVAILABLE',
              message: 'The stored submission file is not available.',
            },
          });
          return;
        }
        res.destroy(error);
      });
      stream.pipe(res);
    },

    downloadSubmissionReceipt: async (req, res) => {
      const { submission, assignmentTitle } = await service.getReceipt(
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
        req.authenticatedUser,
      );
      const receipt = [
        'Submission Receipt',
        `Submission ID: ${submission.id}`,
        `Assignment ID: ${submission.assignmentId}`,
        `Assignment: ${assignmentTitle}`,
        `Filename: ${submission.originalFilename}`,
        `Submitted At: ${submission.submittedAt}`,
        `Status: ${submission.status === 'accepted' ? 'Accepted' : 'Superseded'}`,
      ].join('\n');

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="submission-${submission.id}-receipt.txt"`,
      );
      res.status(200).send(receipt);
    },
  };
}

module.exports = createSubmissionController;
module.exports.attachmentDisposition = attachmentDisposition;
