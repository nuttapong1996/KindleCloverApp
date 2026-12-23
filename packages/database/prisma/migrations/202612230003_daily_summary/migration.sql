CREATE TABLE farm.daily_summaries (
    report_date date PRIMARY KEY,
    content text NOT NULL CHECK (length(content) > 0),
    state shared."NotificationState" NOT NULL DEFAULT 'PENDING',
    claimed_at timestamptz(6),
    sent_at timestamptz(6),
    message_id text,
    created_at timestamptz(6) NOT NULL DEFAULT now(),
    CHECK (state <> 'SENDING' OR claimed_at IS NOT NULL),
    CHECK (state <> 'SENT' OR (sent_at IS NOT NULL AND message_id IS NOT NULL))
);
CREATE INDEX daily_summaries_state_report_date_idx ON farm.daily_summaries(state, report_date);

CREATE TABLE pos.daily_summaries (
    report_date date PRIMARY KEY,
    content text NOT NULL CHECK (length(content) > 0),
    state shared."NotificationState" NOT NULL DEFAULT 'PENDING',
    claimed_at timestamptz(6),
    sent_at timestamptz(6),
    message_id text,
    created_at timestamptz(6) NOT NULL DEFAULT now(),
    CHECK (state <> 'SENDING' OR claimed_at IS NOT NULL),
    CHECK (state <> 'SENT' OR (sent_at IS NOT NULL AND message_id IS NOT NULL))
);
CREATE INDEX daily_summaries_state_report_date_idx ON pos.daily_summaries(state, report_date);
