const fs = require('node:fs');
const HttpError = require('../middleware/httpError');

function createSubmissionController(service) {
  return {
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

      if (!fs.existsSync(storagePath)) {
        throw new HttpError(
          410,
          'FILE_NOT_AVAILABLE',
          'The stored submission file is not available.',
        );
      }

      res.setHeader('Content-Type', submission.mimeType);
      res.setHeader('Content-Length', submission.fileSizeBytes);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${submission.originalFilename.replace(/["\r\n]/g, '_')}"`,
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(storagePath).pipe(res);
    },

    downloadSubmissionReceipt: async (req, res) => {
      const { submission, storagePath } = await service.getDownload(
        req.params.classroomId,
        req.params.assignmentId,
        req.params.submissionId,
        req.authenticatedUser,
      );

      if (!fs.existsSync(storagePath)) {
        throw new HttpError(
          410,
          'FILE_NOT_AVAILABLE',
          'The stored submission file is not available.',
        );
      }

      const assignment = await service.getAssignmentTitle(submission.assignmentId);
      const receipt = [
        'Submission Receipt',
        `Submission ID: ${submission.id}`,
        `Assignment ID: ${submission.assignmentId}`,
        `Assignment: ${assignment ? assignment.title : 'Assignment'}`,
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
