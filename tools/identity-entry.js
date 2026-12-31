// Netlify's official sign-in library, made available to js/app.js as window.Auth.
// Rebuild js/identity.js after updating it: npm install && npm run identity
import { getUser, login, signup, logout, updateUser, requestPasswordRecovery, handleAuthCallback, refreshSession } from '@netlify/identity';
window.Auth = { getUser, login, signup, logout, updateUser, requestPasswordRecovery, handleAuthCallback, refreshSession };
