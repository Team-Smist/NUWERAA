# NUWERAA — DBeaver Database Setup & Visualization Guide

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Target:** PostgreSQL 17.11 Container (Local Docker)  
**Audience:** Team SMIST Developers & Evaluators  

---

## 1. DBeaver Installation Status

DBeaver Community Edition is installed on this machine:
- **Executable Location:** `C:\Users\Madhura\AppData\Local\DBeaver\dbeaver.exe`
- **Configuration Workspace:** `%APPDATA%\DBeaverData\workspace6`
- **Version:** DBeaver Community 26.2.0 (or latest stable)

To launch DBeaver from PowerShell:
```powershell
Start-Process "C:\Users\Madhura\AppData\Local\DBeaver\dbeaver.exe"
```

---

## 2. Pre-configured Connection

A pre-configured connection has been added to your local DBeaver profile at:
`%APPDATA%\DBeaverData\workspace6\General\.dbeaver\data-sources.json`

When you launch DBeaver, you should see **"NUWERAA PostgreSQL 17 (Docker)"** in the Database Navigator pane on the left.

---

## 3. Manual Connection Configuration (If Setting Up Fresh)

If you need to re-create the connection manually on another machine, follow these exact settings:

| Parameter | Value | Note |
|---|---|---|
| **Database Driver** | `PostgreSQL` | Standard PostgreSQL JDBC Driver (auto-downloaded by DBeaver) |
| **Host** | `127.0.0.1` or `localhost` | Local Docker host |
| **Port** | `5433` | ⚠️ **Important:** Port `5433` is used to avoid conflict with default Postgres `5432` |
| **Database** | `nuweraa` | NUWERAA relational database name |
| **Username** | `nuweraa` | Database owner username |
| **Password** | *See `.env`* | Password stored in `NUWERAA_Database_Starter/.env` (`POSTGRES_PASSWORD`) |
| **SSL Mode** | `disable` | For local Docker development container |

---

## 4. Step-by-Step Walkthrough in DBeaver GUI

### Step 1: Open DBeaver & Connect
1. Start DBeaver Community Edition.
2. In the **Database Navigator** pane (left side), double click **NUWERAA PostgreSQL 17 (Docker)** (or click the plug icon with the green plus to add a new connection).
3. When prompted, enter the password from your `.env` file and click **OK**.
4. If DBeaver asks to download the PostgreSQL JDBC Driver files, click **Download**. DBeaver will automatically fetch the required driver.

### Step 2: Inspecting the 46 Tables
1. Expand the tree: `NUWERAA PostgreSQL 17` → `Databases` → `nuweraa` → `Schemas` → `public` → `Tables`.
2. You will observe all **46 relational base tables** organized alphabetically.
3. Double-click any table (e.g. `organizations`, `kpi_definitions`, `users`, or `alerts`).
4. Click the **Data** tab to inspect records.
5. Click the **Properties** tab to view column data types, nullability, defaults, primary keys, and foreign keys.

### Step 3: Inspecting Constraints & Enums
1. In the **Properties** tab of any table, select **Check Constraints**.
2. Notice the CHECK constraints enforcing valid status states (e.g. `users_account_status_check`, `alerts_lifecycle_state_check`, `kpi_observations_data_freshness_check`).

### Step 4: Inspecting the Dashboard View
1. Under `public` schema, expand **Views**.
2. Double-click `v_kpi_dashboard`.
3. Click the **Data** tab to execute the real-time query combining KPI assignments, definitions, statuses, and observations.

### Step 5: Viewing Interactive ER Diagrams inside DBeaver
1. In the Database Navigator, click on the **public** schema.
2. In the main editor window, click the **ER Diagram** tab at the top.
3. DBeaver will automatically draw the visual relationship graph showing all 46 tables and their 98 foreign key connections.
4. You can zoom in, arrange tables by domain, and export the diagram as an image or vector graphic.

---

## 5. Quick Verification Queries in DBeaver SQL Editor

Press `F3` or click **SQL Editor** → **New SQL Script**, then run these queries:

```sql
-- 1. Check schema counts
SELECT 
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS base_tables_count,
    (SELECT COUNT(*) FROM information_schema.views WHERE table_schema = 'public') AS views_count;

-- 2. Inspect unified KPI dashboard view
SELECT * FROM v_kpi_dashboard;

-- 3. Inspect active users and assigned roles
SELECT 
    u.id, 
    u.display_name, 
    u.email, 
    u.account_status, 
    r.name AS assigned_role
FROM users u
JOIN role_assignments ra ON ra.user_id = u.id
JOIN roles r ON r.id = ra.role_id;

-- 4. Inspect active alerts and acknowledged status
SELECT 
    a.id AS alert_id,
    kd.name AS kpi_name,
    a.lifecycle_state,
    a.escalation_level,
    a.created_at,
    ack_u.display_name AS acknowledged_by
FROM alerts a
JOIN kpi_assignments ka ON ka.id = a.assignment_id
JOIN kpi_definitions kd ON kd.id = ka.kpi_definition_id
LEFT JOIN users ack_u ON ack_u.id = a.acknowledged_by_id;
```

---

## 6. Troubleshooting
- **Connection Refused (`port 5433`):** Ensure Docker Desktop is running and execute:
  ```powershell
  docker start nuweraa-postgres
  ```
- **Password Authentication Failed:** Ensure you are using the password from `NUWERAA_Database_Starter\.env`.
- **Driver Download Error:** If working offline, DBeaver requires internet access on its first run to download the PostgreSQL JDBC driver JAR.
