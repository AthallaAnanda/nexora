CREATE FUNCTION discovery_task_notes_allowed(workspace uuid, task uuid, actor uuid) RETURNS boolean
LANGUAGE sql STABLE
RETURN EXISTS (
    SELECT 1 FROM conversation_tasks t
    JOIN analysis_evidence e ON e.workspace_id=t.workspace_id AND e.run_id=t.run_id AND e.id=t.evidence_id AND e.kind='mention'
    JOIN workspace_memberships m ON m.workspace_id=t.workspace_id AND m.user_id=actor AND m.revoked_at IS NULL
    WHERE t.workspace_id=workspace AND t.id=task AND (
        (m.role IN ('owner','editor') AND NOT m.task_only)
        OR (m.role='viewer' AND m.task_only AND t.assignee_id=m.user_id AND t.status IN ('assigned','closed')
            AND EXISTS (
                SELECT 1 FROM sales_admin_store_grants g
                JOIN store_connections s ON s.workspace_id=g.workspace_id AND s.id=g.store_id
                WHERE g.workspace_id=t.workspace_id AND g.store_id=t.store_id AND g.user_id=m.user_id
                  AND g.revoked_at IS NULL AND s.status<>'archived'
            )
        )
    )
);

CREATE TABLE discovery_task_notes (
    workspace_id uuid NOT NULL,
    task_id uuid NOT NULL,
    id uuid NOT NULL,
    author_id uuid NOT NULL REFERENCES identity_users(id),
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id,task_id,id),
    FOREIGN KEY (workspace_id,task_id) REFERENCES conversation_tasks(workspace_id,id) ON DELETE CASCADE
);

CREATE INDEX discovery_task_notes_created ON discovery_task_notes (workspace_id,task_id,created_at DESC,id DESC);

CREATE TABLE discovery_note_mentions (
    workspace_id uuid NOT NULL,
    task_id uuid NOT NULL,
    note_id uuid NOT NULL,
    recipient_id uuid NOT NULL REFERENCES identity_users(id),
    read_at timestamptz,
    PRIMARY KEY (workspace_id,task_id,note_id,recipient_id),
    FOREIGN KEY (workspace_id,task_id,note_id) REFERENCES discovery_task_notes(workspace_id,task_id,id) ON DELETE CASCADE
);

CREATE INDEX discovery_note_mentions_recipient ON discovery_note_mentions (workspace_id,recipient_id,task_id,note_id);

ALTER TABLE discovery_task_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_task_notes FORCE ROW LEVEL SECURITY;
ALTER TABLE discovery_note_mentions ENABLE ROW LEVEL SECURITY;
ALTER TABLE discovery_note_mentions FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON discovery_task_notes,discovery_note_mentions TO nexora_analysis;
GRANT UPDATE (read_at) ON discovery_note_mentions TO nexora_analysis;

CREATE POLICY discovery_notes_read ON discovery_task_notes FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace()
        AND discovery_task_notes_allowed(workspace_id,task_id,nullif(current_setting('nexora.user_id',true),'')::uuid));
CREATE POLICY discovery_notes_write ON discovery_task_notes FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND author_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND discovery_task_notes_allowed(workspace_id,task_id,author_id));
CREATE POLICY discovery_mentions_read ON discovery_note_mentions FOR SELECT TO nexora_analysis
    USING (workspace_id=analysis_workspace()
        AND discovery_task_notes_allowed(workspace_id,task_id,nullif(current_setting('nexora.user_id',true),'')::uuid));
CREATE POLICY discovery_mentions_write ON discovery_note_mentions FOR INSERT TO nexora_analysis
    WITH CHECK (workspace_id=analysis_workspace() AND read_at IS NULL
        AND recipient_id<>nullif(current_setting('nexora.user_id',true),'')::uuid
        AND discovery_task_notes_allowed(workspace_id,task_id,recipient_id)
        AND EXISTS (
            SELECT 1 FROM discovery_task_notes n WHERE n.workspace_id=discovery_note_mentions.workspace_id
              AND n.task_id=discovery_note_mentions.task_id AND n.id=discovery_note_mentions.note_id
              AND n.author_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        ));
CREATE POLICY discovery_mentions_mark_read ON discovery_note_mentions FOR UPDATE TO nexora_analysis
    USING (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND discovery_task_notes_allowed(workspace_id,task_id,recipient_id))
    WITH CHECK (workspace_id=analysis_workspace() AND recipient_id=nullif(current_setting('nexora.user_id',true),'')::uuid
        AND read_at IS NOT NULL);
