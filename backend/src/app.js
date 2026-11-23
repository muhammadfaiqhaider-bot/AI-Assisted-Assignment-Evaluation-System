const cors = require('cors');
const express = require('express');
const { cookieOptions, createSessionMiddleware, SESSION_COOKIE_NAME } = require('./config/session');
const authControllerFactory = require('./controllers/authController');
const classroomControllerFactory = require('./controllers/classroomController');
const assignmentControllerFactory = require('./controllers/assignmentController');
const errorHandler = require('./middleware/errorHandler');
const HttpError = require('./middleware/httpError');
const authService = require('./services/authService');
const classroomRepository = require('./repositories/classroomRepository');
const assignmentRepository = require('./repositories/assignmentRepository');
const { createClassroomService } = require('./services/classroomService');
const { createAssignmentService } = require('./services/assignmentService');
const userRepository = require('./repositories/userRepository');
const createAuthRouter = require('./routes/authRoutes');
const createClassroomRouter = require('./routes/classroomRoutes');
const createAssignmentRouter = require('./routes/assignmentRoutes');
const submissionRepository = require('./repositories/submissionRepository');
const { createSubmissionService } = require('./services/submissionService');
const createSubmissionController = require('./controllers/submissionController');
const createSubmissionRouter = require('./routes/submissionRoutes');
const evaluationRepository = require('./repositories/evaluationRepository');
const evaluationControllerFactory = require('./controllers/evaluationController');
const createEvaluationRouter = require('./routes/evaluationRoutes');
const { createEvaluationService } = require('./services/evaluationService');
const { getTrustedOrigins } = require('./middleware/requestSecurity');
const resultsRepository = require('./repositories/resultsRepository');
const resultsControllerFactory = require('./controllers/resultsController');
const createResultsRouter = require('./routes/resultsRoutes');
const { createResultsService } = require('./services/resultsService');

function getFrontendOrigin() {
  const configuredOrigin = process.env.FRONTEND_ORIGIN;

  if (!configuredOrigin) {
    throw new Error('FRONTEND_ORIGIN must be configured.');
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(configuredOrigin);
  } catch {
    throw new Error('FRONTEND_ORIGIN must be a valid origin.');
  }

  if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== configuredOrigin) {
    throw new Error('FRONTEND_ORIGIN must contain only an HTTP or HTTPS origin.');
  }

  return parsedOrigin.origin;
}

const frontendOrigin = getFrontendOrigin();
const trustedOrigins = getTrustedOrigins(frontendOrigin);
const app = express();
const authController = authControllerFactory.createAuthController(authService, {
  name: SESSION_COOKIE_NAME,
  cookie: cookieOptions,
});

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || trustedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new HttpError(403, 'INVALID_ORIGIN', 'Request origin is not allowed.'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
}));
app.use(express.json({ limit: '16kb' }));
app.use(createSessionMiddleware());
app.use('/api/auth', createAuthRouter(authController, userRepository, trustedOrigins));
const classroomService = createClassroomService(classroomRepository);
const classroomController = classroomControllerFactory(classroomService);
app.use('/api/classrooms', createClassroomRouter(classroomController, userRepository, trustedOrigins));
const assignmentService = createAssignmentService(assignmentRepository, classroomRepository);
const assignmentController = assignmentControllerFactory(assignmentService);
app.use('/api/classrooms', createAssignmentRouter(assignmentController, userRepository, trustedOrigins));
const submissionService = createSubmissionService(
  submissionRepository,
  assignmentRepository,
  classroomRepository,
);
const submissionController = createSubmissionController(submissionService);
app.use(
  '/api/classrooms',
  createSubmissionRouter(submissionController, userRepository, trustedOrigins),
);
const evaluationService = createEvaluationService(
  evaluationRepository,
  assignmentRepository,
  classroomRepository,
);
const evaluationController = evaluationControllerFactory(evaluationService);
app.use(
  '/api/classrooms',
  createEvaluationRouter(evaluationController, userRepository, trustedOrigins),
);
const resultsService = createResultsService(
  resultsRepository,
  assignmentRepository,
  classroomRepository,
);
const resultsController = resultsControllerFactory(resultsService);
app.use(
  '/api/classrooms',
  createResultsRouter(resultsController, userRepository, trustedOrigins),
);

app.use((req, res, next) => {
  next(new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.'));
});
app.use(errorHandler);

module.exports = app;
