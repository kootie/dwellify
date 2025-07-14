import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: 'YOUR_SENTRY_DSN', // TODO: Replace with your Sentry DSN
  tracesSampleRate: 1.0, // Adjust for production
}); 