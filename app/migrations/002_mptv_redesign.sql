-- 002: MPTV PMS 设计稿对齐
-- 1) 每项目自定义看板列  2) 任务：父子/计划vs实际/自由文本负责人/备注
-- 3) 文件可挂在任务上  4) 周报支持任意日期段+项目多选

CREATE TABLE columns (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_columns_project ON columns(project_id, sort_order);

-- 为已有项目补默认四列
INSERT INTO columns (project_id, name, sort_order) SELECT id, 'To Do', 0 FROM projects;
INSERT INTO columns (project_id, name, sort_order) SELECT id, 'In Progress', 1 FROM projects;
INSERT INTO columns (project_id, name, sort_order) SELECT id, 'Done', 2 FROM projects;
INSERT INTO columns (project_id, name, sort_order) SELECT id, 'Won''t Do', 3 FROM projects;

ALTER TABLE tasks ADD COLUMN column_id INTEGER REFERENCES columns(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN parent_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN actual_start_date TEXT;
ALTER TABLE tasks ADD COLUMN actual_end_date TEXT;
ALTER TABLE tasks ADD COLUMN assignee TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN remarks TEXT NOT NULL DEFAULT '';

-- 旧 status → 对应默认列
UPDATE tasks SET column_id = (
  SELECT c.id FROM columns c
  WHERE c.project_id = tasks.project_id
    AND c.name = CASE tasks.status
                   WHEN 'todo'  THEN 'To Do'
                   WHEN 'doing' THEN 'In Progress'
                   WHEN 'done'  THEN 'Done'
                   ELSE 'Won''t Do'
                 END
);

-- 旧 assignee_id → 文本负责人
UPDATE tasks SET assignee = COALESCE(
  (SELECT m.name FROM members m WHERE m.id = tasks.assignee_id), ''
) WHERE assignee = '';

ALTER TABLE files ADD COLUMN task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;

-- 周报表重建：去掉 week_start UNIQUE，增加结束日期和项目筛选
CREATE TABLE weekly_reports_new (
  id INTEGER PRIMARY KEY,
  week_start TEXT NOT NULL,
  week_end TEXT,
  project_ids TEXT NOT NULL DEFAULT '[]',   -- JSON 数组，空数组=全部项目
  content_md TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  generated_at TEXT,
  updated_at TEXT
);
INSERT INTO weekly_reports_new (id, week_start, content_md, status, generated_at, updated_at)
  SELECT id, week_start, content_md, status, generated_at, updated_at FROM weekly_reports;
DROP TABLE weekly_reports;
ALTER TABLE weekly_reports_new RENAME TO weekly_reports;
