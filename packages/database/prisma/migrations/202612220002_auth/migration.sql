BEGIN;

ALTER TABLE shared.users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shared.users ADD CONSTRAINT users_session_version_nonnegative CHECK (session_version >= 0);

CREATE FUNCTION shared.bump_session_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.active IS DISTINCT FROM OLD.active OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
        NEW.session_version := OLD.session_version + 1;
    ELSIF NEW.session_version < OLD.session_version THEN
        RAISE EXCEPTION 'Session version cannot decrease' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER users_session_version_guard BEFORE UPDATE ON shared.users
FOR EACH ROW EXECUTE FUNCTION shared.bump_session_version();

CREATE TABLE shared.login_attempts (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    bucket_key TEXT NOT NULL,
    window_started_at TIMESTAMPTZ(6) NOT NULL,
    attempts INTEGER NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT login_attempts_pkey PRIMARY KEY (id),
    CONSTRAINT login_attempts_count_positive CHECK (attempts > 0)
);
CREATE UNIQUE INDEX login_attempts_bucket_key_key ON shared.login_attempts(bucket_key);
CREATE INDEX login_attempts_window_started_at_idx ON shared.login_attempts(window_started_at);

COMMIT;
