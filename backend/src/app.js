const fs = require('node:fs');
const path = require('node:path');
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
const rubricTemplateRepository = require('./repositories/rubricTemplateRepository');
const rubricTemplateControllerFactory = require('./controllers/rubricTemplateController');
const createRubricTemplateRouter = require('./routes/rubricTemplateRoutes');
const { createRubricTemplateService } = require('./services/rubricTemplateService');
const { createLoginRateLimiter } = require('./middleware/loginRateLimit');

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
const isProduction = process.env.NODE_ENV === 'production';

// DEP-01: Secure cookies are only issued when Express knows the request
// arrived over HTTPS. Behind a TLS-terminating reverse proxy, set
// TRUST_PROXY_HOPS to the exact number of proxies in front of this process
// (normally 1). It stays 0 (trust nothing) unless configured.
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
  throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 5.');
}
if (trustProxyHops > 0) {
  app.set('trust proxy', trustProxyHops);
} else if (isProduction) {
  console.warn(
    'NODE_ENV=production with TRUST_PROXY_HOPS=0: sign-in only works when this process itself serves HTTPS. '
    + 'Behind an HTTPS reverse proxy set TRUST_PROXY_HOPS=1.',
  );
}

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  );
  if (isProduction && req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }
  next();
});

const loginLimiter = createLoginRateLimiter();
const authController = authControllerFactory.createAuthController(authService, {
  name: SESSION_COOKIE_NAME,
  cookie: cookieOptions,
}, loginLimiter);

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
app.use(express.json({ limit: '100kb' }));
app.use(createSessionMiddleware());
app.use('/api/auth', createAuthRouter(authController, userRepository, trustedOrigins, loginLimiter));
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
const rubricTemplateService = createRubricTemplateService(rubricTemplateRepository);
app.use(
  '/api/rubric-templates',
  createRubricTemplateRouter(
    rubricTemplateControllerFactory(rubricTemplateService),
    userRepository,
    trustedOrigins,
  ),
);

// DEP-02: same-origin deployment. With SERVE_FRONTEND=true the built React
// application (frontend/dist) is served by this process, and unknown non-API
// paths return index.html so React Router can handle them.
if (process.env.SERVE_FRONTEND === 'true') {
  const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
  const indexFile = path.join(frontendDist, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error('SERVE_FRONTEND=true but frontend/dist/index.html is missing. Run "npm run build:frontend" first.');
  }
  app.use(express.static(frontendDist, { index: false }));
  app.use((req, res, next) => {
    const isApiPath = req.path === '/api' || req.path.startsWith('/api/');
    if (isApiPath || (req.method !== 'GET' && req.method !== 'HEAD')) {
      return next();
    }
    return res.sendFile(indexFile);
  });
}

app.use((req, res, next) => {
  next(new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.'));
});
app.use(errorHandler);

module.exports = app;
