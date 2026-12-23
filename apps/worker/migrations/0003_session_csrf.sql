-- CSRF token hash for cookie-authenticated sessions.
ALTER TABLE user_sessions ADD COLUMN csrf_token_hash TEXT;
