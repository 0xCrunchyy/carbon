-- Carbon PostgreSQL Schema
-- A comprehensive schema for an AI coding assistant

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";  -- pgvector for embeddings

-- =============================================================================
-- ENUMS
-- =============================================================================

CREATE TYPE message_role AS ENUM ('user', 'assistant', 'system', 'tool');
CREATE TYPE tool_status AS ENUM ('pending', 'running', 'success', 'error', 'cancelled');
CREATE TYPE tool_name AS ENUM (
    'read_file', 'write_file', 'edit_file', 'glob', 'grep',
    'bash', 'git', 'web_fetch', 'ask_user', 'spawn_agent',
    'memory_store', 'memory_recall', 'todo_write'
);
CREATE TYPE approval_decision AS ENUM ('allow', 'deny', 'ask');
CREATE TYPE agent_status AS ENUM ('idle', 'thinking', 'executing', 'waiting', 'error');
CREATE TYPE task_status AS ENUM ('pending', 'in_progress', 'completed', 'failed');
CREATE TYPE memory_type AS ENUM ('fact', 'preference', 'context', 'instruction', 'learning');
CREATE TYPE memory_scope AS ENUM ('global', 'project', 'conversation');
CREATE TYPE model_provider AS ENUM ('anthropic', 'openai', 'ollama', 'google', 'local');

-- =============================================================================
-- USERS (for multi-user/team support in the future)
-- =============================================================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE,
    name TEXT,
    avatar_url TEXT,
    preferences JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- PROJECTS
-- =============================================================================

CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Project identification
    path TEXT NOT NULL,                    -- Local filesystem path
    name TEXT NOT NULL,                    -- Display name

    -- Project metadata (computed/cached)
    summary TEXT,                          -- AI-generated project summary
    tech_stack JSONB DEFAULT '[]',         -- ["typescript", "react", "postgres"]
    file_count INTEGER,
    total_lines INTEGER,

    -- Project-specific settings
    settings JSONB DEFAULT '{}',           -- Model preferences, tool approvals, etc.

    -- Timestamps
    last_opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(user_id, path)
);

CREATE INDEX idx_projects_user ON projects(user_id);
CREATE INDEX idx_projects_last_opened ON projects(last_opened_at DESC);

-- =============================================================================
-- CONVERSATIONS
-- =============================================================================

CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,

    -- Conversation metadata
    title TEXT NOT NULL DEFAULT 'New conversation',
    summary TEXT,                          -- AI-generated summary

    -- State
    archived BOOLEAN NOT NULL DEFAULT FALSE,
    pinned BOOLEAN NOT NULL DEFAULT FALSE,

    -- Cached stats
    message_count INTEGER NOT NULL DEFAULT 0,
    total_tokens_in INTEGER NOT NULL DEFAULT 0,
    total_tokens_out INTEGER NOT NULL DEFAULT 0,
    total_cost_usd DECIMAL(10, 6) NOT NULL DEFAULT 0,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_conversations_user ON conversations(user_id);
CREATE INDEX idx_conversations_project ON conversations(project_id);
CREATE INDEX idx_conversations_updated ON conversations(updated_at DESC);
CREATE INDEX idx_conversations_archived ON conversations(archived) WHERE archived = FALSE;

-- =============================================================================
-- MESSAGES
-- =============================================================================

CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,

    -- Message content
    role message_role NOT NULL,
    content TEXT NOT NULL,

    -- Extended thinking (Claude's thinking blocks)
    thinking TEXT,

    -- Model info
    model_provider model_provider,
    model_name TEXT,

    -- Usage stats
    tokens_in INTEGER,
    tokens_out INTEGER,
    cost_usd DECIMAL(10, 6),
    latency_ms INTEGER,                    -- Response time in milliseconds

    -- Parent message for branching conversations
    parent_id UUID REFERENCES messages(id) ON DELETE SET NULL,

    -- Ordering
    sequence_number INTEGER NOT NULL,      -- Order within conversation

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_conversation ON messages(conversation_id);
CREATE INDEX idx_messages_conversation_seq ON messages(conversation_id, sequence_number);
CREATE INDEX idx_messages_parent ON messages(parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX idx_messages_created ON messages(created_at DESC);

-- =============================================================================
-- TOOL CALLS (linked to messages)
-- =============================================================================

CREATE TABLE tool_calls (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,

    -- Tool execution details
    tool_name tool_name NOT NULL,
    arguments JSONB NOT NULL DEFAULT '{}',
    status tool_status NOT NULL DEFAULT 'pending',

    -- Results
    result JSONB,
    error TEXT,

    -- Timing
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    duration_ms INTEGER,

    -- Approval tracking
    required_approval BOOLEAN NOT NULL DEFAULT FALSE,
    approved_at TIMESTAMPTZ,
    approved_by UUID REFERENCES users(id),

    -- Ordering (multiple tool calls per message)
    sequence_number INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tool_calls_message ON tool_calls(message_id);
CREATE INDEX idx_tool_calls_status ON tool_calls(status) WHERE status = 'pending';
CREATE INDEX idx_tool_calls_tool ON tool_calls(tool_name);

-- =============================================================================
-- FILE ATTACHMENTS (files attached to messages)
-- =============================================================================

CREATE TABLE attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,

    -- File info
    name TEXT NOT NULL,
    path TEXT,                             -- Original file path
    mime_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,

    -- Content (for text files, store content; for binary, store hash/reference)
    content TEXT,
    checksum TEXT,                         -- SHA-256 hash

    -- Storage (for larger files)
    storage_key TEXT,                      -- S3/blob storage key if externally stored

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_attachments_message ON attachments(message_id);

-- =============================================================================
-- MEMORIES (long-term memory system)
-- =============================================================================

CREATE TABLE memories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,

    -- Memory classification
    memory_type memory_type NOT NULL,
    scope memory_scope NOT NULL DEFAULT 'global',

    -- Content
    content TEXT NOT NULL,
    summary TEXT,                          -- Short summary for display

    -- Vector embedding for semantic search
    embedding vector(1536),                -- OpenAI ada-002 dimension

    -- Relevance scoring
    importance REAL NOT NULL DEFAULT 1.0,  -- 0.0 to 1.0
    confidence REAL NOT NULL DEFAULT 1.0,  -- How confident we are in this memory

    -- Access patterns for memory decay/reinforcement
    access_count INTEGER NOT NULL DEFAULT 0,
    last_accessed_at TIMESTAMPTZ,

    -- Source tracking
    source_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,

    -- Expiry
    expires_at TIMESTAMPTZ,                -- NULL = never expires

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_memories_user ON memories(user_id);
CREATE INDEX idx_memories_project ON memories(project_id);
CREATE INDEX idx_memories_scope ON memories(scope);
CREATE INDEX idx_memories_type ON memories(memory_type);
CREATE INDEX idx_memories_importance ON memories(importance DESC);
CREATE INDEX idx_memories_embedding ON memories USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- =============================================================================
-- TOOL APPROVALS (remembered approval decisions)
-- =============================================================================

CREATE TABLE tool_approvals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Approval rule
    tool_name tool_name NOT NULL,
    pattern TEXT NOT NULL,                 -- Glob or regex pattern to match
    decision approval_decision NOT NULL,

    -- Scope
    is_global BOOLEAN NOT NULL DEFAULT FALSE,

    -- Metadata
    reason TEXT,                           -- Why this decision was made

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,                -- NULL = never expires

    UNIQUE(user_id, project_id, tool_name, pattern)
);

CREATE INDEX idx_tool_approvals_user ON tool_approvals(user_id);
CREATE INDEX idx_tool_approvals_project ON tool_approvals(project_id);
CREATE INDEX idx_tool_approvals_tool ON tool_approvals(tool_name);

-- =============================================================================
-- AGENT TASKS (todo list tracking)
-- =============================================================================

CREATE TABLE agent_tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    message_id UUID REFERENCES messages(id) ON DELETE SET NULL,

    -- Task content
    content TEXT NOT NULL,
    active_form TEXT,                      -- Present continuous form for display

    -- Status
    status task_status NOT NULL DEFAULT 'pending',

    -- Ordering
    sequence_number INTEGER NOT NULL,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_agent_tasks_conversation ON agent_tasks(conversation_id);
CREATE INDEX idx_agent_tasks_status ON agent_tasks(status) WHERE status IN ('pending', 'in_progress');

-- =============================================================================
-- CODE CHANGES (file diffs generated by the agent)
-- =============================================================================

CREATE TABLE code_changes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    tool_call_id UUID REFERENCES tool_calls(id) ON DELETE SET NULL,

    -- File info
    file_path TEXT NOT NULL,
    language TEXT,

    -- Change type
    change_type TEXT NOT NULL CHECK (change_type IN ('create', 'modify', 'delete', 'rename')),

    -- Content
    original_content TEXT,
    new_content TEXT,
    diff TEXT,                             -- Unified diff format

    -- Status
    applied BOOLEAN NOT NULL DEFAULT FALSE,
    applied_at TIMESTAMPTZ,
    rejected BOOLEAN NOT NULL DEFAULT FALSE,
    rejected_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_code_changes_message ON code_changes(message_id);
CREATE INDEX idx_code_changes_path ON code_changes(file_path);
CREATE INDEX idx_code_changes_pending ON code_changes(applied, rejected) WHERE applied = FALSE AND rejected = FALSE;

-- =============================================================================
-- API KEYS (encrypted storage - actual encryption at application layer)
-- =============================================================================

CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Provider info
    provider model_provider NOT NULL,
    name TEXT NOT NULL,                    -- Display name

    -- Key (encrypted at application layer)
    encrypted_key TEXT NOT NULL,
    key_hint TEXT,                         -- Last 4 chars for display

    -- Status
    is_valid BOOLEAN NOT NULL DEFAULT TRUE,
    last_validated_at TIMESTAMPTZ,
    last_error TEXT,

    -- Usage tracking
    total_requests INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    total_cost_usd DECIMAL(10, 6) NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(user_id, provider, name)
);

CREATE INDEX idx_api_keys_user ON api_keys(user_id);
CREATE INDEX idx_api_keys_provider ON api_keys(provider);

-- =============================================================================
-- USAGE LOGS (detailed usage tracking)
-- =============================================================================

CREATE TABLE usage_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    api_key_id UUID REFERENCES api_keys(id) ON DELETE SET NULL,
    message_id UUID REFERENCES messages(id) ON DELETE SET NULL,

    -- Request details
    provider model_provider NOT NULL,
    model_name TEXT NOT NULL,

    -- Token usage
    tokens_in INTEGER NOT NULL,
    tokens_out INTEGER NOT NULL,

    -- Cost
    cost_usd DECIMAL(10, 6) NOT NULL,

    -- Timing
    latency_ms INTEGER,

    -- Request metadata
    request_type TEXT,                     -- 'chat', 'completion', 'embedding', etc.

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_usage_logs_user ON usage_logs(user_id);
CREATE INDEX idx_usage_logs_created ON usage_logs(created_at DESC);
CREATE INDEX idx_usage_logs_provider ON usage_logs(provider);

-- Daily aggregated usage for faster queries
CREATE TABLE usage_daily (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    provider model_provider NOT NULL,
    model_name TEXT NOT NULL,

    -- Aggregated stats
    request_count INTEGER NOT NULL DEFAULT 0,
    tokens_in INTEGER NOT NULL DEFAULT 0,
    tokens_out INTEGER NOT NULL DEFAULT 0,
    cost_usd DECIMAL(10, 6) NOT NULL DEFAULT 0,

    UNIQUE(user_id, date, provider, model_name)
);

CREATE INDEX idx_usage_daily_user_date ON usage_daily(user_id, date DESC);

-- =============================================================================
-- SESSIONS (for collaboration features)
-- =============================================================================

CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Session metadata
    name TEXT,

    -- Sharing
    share_code TEXT UNIQUE,                -- For sharing session with others
    is_public BOOLEAN NOT NULL DEFAULT FALSE,

    -- State
    active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_share_code ON sessions(share_code) WHERE share_code IS NOT NULL;

-- =============================================================================
-- FUNCTIONS AND TRIGGERS
-- =============================================================================

-- Update updated_at timestamp automatically
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to relevant tables
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_conversations_updated_at BEFORE UPDATE ON conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_memories_updated_at BEFORE UPDATE ON memories
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_api_keys_updated_at BEFORE UPDATE ON api_keys
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Update conversation stats when messages are added
CREATE OR REPLACE FUNCTION update_conversation_stats()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE conversations SET
            message_count = message_count + 1,
            total_tokens_in = total_tokens_in + COALESCE(NEW.tokens_in, 0),
            total_tokens_out = total_tokens_out + COALESCE(NEW.tokens_out, 0),
            total_cost_usd = total_cost_usd + COALESCE(NEW.cost_usd, 0),
            updated_at = NOW()
        WHERE id = NEW.conversation_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE conversations SET
            message_count = message_count - 1,
            total_tokens_in = total_tokens_in - COALESCE(OLD.tokens_in, 0),
            total_tokens_out = total_tokens_out - COALESCE(OLD.tokens_out, 0),
            total_cost_usd = total_cost_usd - COALESCE(OLD.cost_usd, 0),
            updated_at = NOW()
        WHERE id = OLD.conversation_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_conversation_stats_trigger
    AFTER INSERT OR DELETE ON messages
    FOR EACH ROW EXECUTE FUNCTION update_conversation_stats();

-- Update memory access stats
CREATE OR REPLACE FUNCTION update_memory_access()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE memories SET
        access_count = access_count + 1,
        last_accessed_at = NOW()
    WHERE id = NEW.id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- VIEWS
-- =============================================================================

-- Conversation list with last message preview
CREATE VIEW conversation_previews AS
SELECT
    c.id,
    c.user_id,
    c.project_id,
    c.title,
    c.archived,
    c.pinned,
    c.message_count,
    c.total_cost_usd,
    c.created_at,
    c.updated_at,
    m.content AS last_message_content,
    m.role AS last_message_role,
    m.created_at AS last_message_at
FROM conversations c
LEFT JOIN LATERAL (
    SELECT content, role, created_at
    FROM messages
    WHERE conversation_id = c.id
    ORDER BY sequence_number DESC
    LIMIT 1
) m ON true;

-- User usage summary
CREATE VIEW user_usage_summary AS
SELECT
    user_id,
    provider,
    SUM(request_count) AS total_requests,
    SUM(tokens_in) AS total_tokens_in,
    SUM(tokens_out) AS total_tokens_out,
    SUM(cost_usd) AS total_cost_usd
FROM usage_daily
GROUP BY user_id, provider;

-- =============================================================================
-- AGENT DEFINITIONS (user-created agent templates)
-- =============================================================================

CREATE TYPE agent_provider AS ENUM ('carbon', 'claude_sdk', 'codex');

CREATE TABLE agent_definitions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,

    -- Agent identity
    name TEXT NOT NULL,
    description TEXT,
    icon TEXT,                              -- Emoji or icon identifier
    color TEXT,                             -- Hex color for UI

    -- Provider configuration
    provider agent_provider NOT NULL DEFAULT 'carbon',
    provider_config JSONB DEFAULT '{}',     -- Provider-specific settings

    -- Agent behavior
    system_prompt TEXT,
    model_provider model_provider,
    model_name TEXT,
    temperature REAL DEFAULT 0.7,
    max_tokens INTEGER,

    -- Tool configuration
    enabled_tools TEXT[] DEFAULT '{}',
    tool_approval_mode TEXT DEFAULT 'ask',  -- 'auto', 'ask', 'deny'
    custom_tools JSONB DEFAULT '[]',        -- MCP tool definitions

    -- Permissions & sandbox
    sandbox_enabled BOOLEAN DEFAULT TRUE,
    allowed_paths TEXT[] DEFAULT '{}',
    network_access BOOLEAN DEFAULT TRUE,

    -- Metadata
    is_template BOOLEAN DEFAULT FALSE,      -- Built-in template
    is_public BOOLEAN DEFAULT FALSE,        -- Shareable

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_definitions_user ON agent_definitions(user_id);
CREATE INDEX idx_agent_definitions_project ON agent_definitions(project_id);
CREATE INDEX idx_agent_definitions_template ON agent_definitions(is_template) WHERE is_template = TRUE;

-- =============================================================================
-- AGENT RUNS (execution history)
-- =============================================================================

CREATE TABLE agent_runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agent_id UUID NOT NULL REFERENCES agent_definitions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    schedule_id UUID,                       -- References agent_schedules (defined below)

    -- Run configuration
    prompt TEXT NOT NULL,                   -- Initial task/prompt
    working_directory TEXT,

    -- Provider tracking
    provider agent_provider NOT NULL,
    thread_id TEXT,                         -- External SDK thread ID

    -- Status
    status TEXT NOT NULL DEFAULT 'pending', -- pending, running, completed, failed, cancelled, awaiting_approval

    -- Results
    output TEXT,                            -- Final output/response
    error TEXT,
    exit_code INTEGER,

    -- Events log (JSONB array of all events)
    events JSONB DEFAULT '[]',

    -- Usage
    tokens_in INTEGER DEFAULT 0,
    tokens_out INTEGER DEFAULT 0,
    cost_usd DECIMAL(10, 6) DEFAULT 0,
    duration_ms INTEGER,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_agent_runs_agent ON agent_runs(agent_id);
CREATE INDEX idx_agent_runs_user ON agent_runs(user_id);
CREATE INDEX idx_agent_runs_status ON agent_runs(status);
CREATE INDEX idx_agent_runs_created ON agent_runs(created_at DESC);
CREATE INDEX idx_agent_runs_schedule ON agent_runs(schedule_id) WHERE schedule_id IS NOT NULL;

-- =============================================================================
-- AGENT SCHEDULES (cron-like scheduling)
-- =============================================================================

CREATE TABLE agent_schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agent_id UUID NOT NULL REFERENCES agent_definitions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Schedule configuration
    name TEXT NOT NULL,
    prompt TEXT NOT NULL,                   -- Task to execute
    working_directory TEXT,

    -- Cron expression (minute hour day month weekday)
    cron_expression TEXT NOT NULL,
    timezone TEXT DEFAULT 'UTC',

    -- Approval handling for scheduled runs
    approval_mode TEXT DEFAULT 'queue',     -- 'auto' or 'queue'

    -- State
    enabled BOOLEAN DEFAULT TRUE,

    -- Execution tracking
    last_run_id UUID REFERENCES agent_runs(id) ON DELETE SET NULL,
    last_run_at TIMESTAMPTZ,
    last_run_status TEXT,
    next_run_at TIMESTAMPTZ,
    run_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,

    -- Queued runs waiting for approval
    pending_approval_run_id UUID REFERENCES agent_runs(id) ON DELETE SET NULL,

    -- Limits
    max_consecutive_failures INTEGER DEFAULT 3,
    timeout_ms INTEGER DEFAULT 300000,      -- 5 min default

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_schedules_agent ON agent_schedules(agent_id);
CREATE INDEX idx_agent_schedules_user ON agent_schedules(user_id);
CREATE INDEX idx_agent_schedules_next_run ON agent_schedules(next_run_at) WHERE enabled = TRUE;
CREATE INDEX idx_agent_schedules_pending ON agent_schedules(pending_approval_run_id) WHERE pending_approval_run_id IS NOT NULL;

-- Add foreign key for agent_runs.schedule_id after agent_schedules exists
ALTER TABLE agent_runs ADD CONSTRAINT fk_agent_runs_schedule
    FOREIGN KEY (schedule_id) REFERENCES agent_schedules(id) ON DELETE SET NULL;

-- Trigger for updating agent_definitions.updated_at
CREATE TRIGGER update_agent_definitions_updated_at BEFORE UPDATE ON agent_definitions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Trigger for updating agent_schedules.updated_at
CREATE TRIGGER update_agent_schedules_updated_at BEFORE UPDATE ON agent_schedules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- =============================================================================
-- SEED DATA (optional default user for desktop app)
-- =============================================================================

-- For a single-user desktop app, create a default local user
INSERT INTO users (id, email, name) VALUES
    ('00000000-0000-0000-0000-000000000000', 'local@carbon.app', 'Local User')
ON CONFLICT (email) DO NOTHING;
