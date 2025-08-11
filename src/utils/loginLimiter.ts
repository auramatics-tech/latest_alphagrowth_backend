import config from '../config/config';

const loginAttempts: {
  [x: string]: { attempts: number; firstAttemptTime: number; lockUntil: number | null };
} = {}; // In-memory store for tracking login attempts
const MAX_ATTEMPTS = config.env !== 'production' ? 5 : 50; // Maximum incorrect attempts
const ATTEMPT_WINDOW = config.env !== 'production' ? 1000 * 60 : 1000 * 60 * 60; // 1 hour
const LOCK_DURATION = config.env !== 'production' ? 1000 * 30 : 1000 * 60 * 30; // 30 minutes

function addUsername(username: string) {
  if (!loginAttempts[username]) {
    loginAttempts[username] = { attempts: 0, firstAttemptTime: Date.now(), lockUntil: null };
  }
}

function increaseFailedAttempt(username: string) {
  if (!isTimeOver(username)) {
    return {
      error: true,
      message: 'Account Locked for 30 Minutes',
      data: loginAttempts[username]
    };
  }
  loginAttempts[username].attempts += 1;
  if (
    loginAttempts[username].attempts >= MAX_ATTEMPTS &&
    new Date().getTime() < (loginAttempts[username].firstAttemptTime + ATTEMPT_WINDOW)
  ) {
    loginAttempts[username].lockUntil = Date.now() + LOCK_DURATION;
  }
  return {
    error: false,
    message: 'Attempt Increased',
    data: loginAttempts[username]
  };
}

function resetAttempts(username: string) {
  delete loginAttempts[username];
}

function isTimeOver(username: string) {
  if (loginAttempts[username] && loginAttempts[username].lockUntil) {
    return new Date().getTime() > loginAttempts[username].lockUntil;
  }
  return true;
}

function fetchAttempts(username: string) {
  return loginAttempts[username];
}

const LoginLimiter = {
  fetchAttempts,
  addUsername,
  increaseFailedAttempt,
  resetAttempts,
  isTimeOver
};

export default LoginLimiter;
