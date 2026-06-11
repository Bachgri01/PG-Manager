const { Pool } = require('pg');
const crypto = require('crypto');

// Store active connections: sessionId -> Pool
const activeConnections = new Map();

// Store active query PIDs: sessionId -> pid (for cancellation)
const activeQueryPids = new Map();

// Store connection credentials: sessionId -> params (for DB switching)
const activeConnParams = new Map();

// Store active transactions: sessionId -> dedicated pg client
const activeTransactions = new Map();

const connect = async (req, res) => {
    const { user, host, database, password, port, ssl, sslmode } = req.body;

    // If no database specified, default to 'postgres'
    const db = database?.trim() || 'postgres';

    // Build SSL config
    let sslConfig = false;
    if (ssl) {
        if (sslmode === 'require') sslConfig = { rejectUnauthorized: false };
        else if (sslmode === 'verify-ca' || sslmode === 'verify-full') sslConfig = true;
        else sslConfig = { rejectUnauthorized: false };
    }

    try {
        const pool = new Pool({
            user,
            host,
            database: db,
            password: password || undefined,
            port: parseInt(port),
            ssl: sslConfig,
            connectionTimeoutMillis: 10000,
        });

        // Test connection
        const client = await pool.connect();
        client.release();

        const sessionId = crypto.randomUUID();
        activeConnections.set(sessionId, pool);
        activeConnParams.set(sessionId, { user, host, password, port: parseInt(port), database: db, ssl, sslmode });

        res.json({ success: true, sessionId, database: db, message: 'Connected successfully' });
    } catch (err) {
        console.error('Connection error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
};

const disconnect = async (req, res) => {
    const { sessionId } = req.body;
    if (activeConnections.has(sessionId)) {
        const pool = activeConnections.get(sessionId);
        await pool.end();
        activeConnections.delete(sessionId);
        activeConnParams.delete(sessionId);
        res.json({ success: true, message: 'Disconnected' });
    } else {
        res.status(404).json({ success: false, message: 'Session not found' });
    }
}

const listSchemas = async (req, res) => {
    const { sessionId } = req.query; // Or header

    if (!activeConnections.has(sessionId)) {
        return res.status(401).json({ error: 'Not connected' });
    }

    const pool = activeConnections.get(sessionId);

    try {
        const result = await pool.query("SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN ('information_schema', 'pg_catalog')");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

const listTables = async (req, res) => {
    const { sessionId, schema } = req.query;

    if (!activeConnections.has(sessionId)) {
        return res.status(401).json({ error: 'Not connected' });
    }

    const pool = activeConnections.get(sessionId);

    try {
        const query = `
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = $1 
            AND table_type = 'BASE TABLE'
        `;
        const result = await pool.query(query, [schema || 'public']);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

const listColumns = async (req, res) => {
    const { sessionId, schema, table } = req.query;
    if (!activeConnections.has(sessionId)) {
        return res.status(401).json({ error: 'Not connected' });
    }
    const pool = activeConnections.get(sessionId);
    try {
        const query = `
            SELECT column_name, data_type, is_nullable
            FROM information_schema.columns 
            WHERE table_schema = $1 
            AND table_name = $2
            ORDER BY ordinal_position
        `;
        const result = await pool.query(query, [schema, table]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

const executeQuery = async (req, res) => {
    const { sessionId, query } = req.body;

    if (!activeConnections.has(sessionId)) {
        return res.status(401).json({ error: 'Not connected' });
    }

    const pool = activeConnections.get(sessionId);
    const client = await pool.connect();

    try {
        // Track the backend PID so the Stop button can cancel this query
        const pidRes = await client.query('SELECT pg_backend_pid() as pid');
        activeQueryPids.set(sessionId, pidRes.rows[0].pid);

        const result = await client.query(query);
        res.json({
            rows: result.rows,
            fields: result.fields,
            rowCount: result.rowCount,
            command: result.command
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    } finally {
        activeQueryPids.delete(sessionId);
        client.release();
    }
};

const cancelQuery = async (req, res) => {
    const { sessionId } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pid = activeQueryPids.get(sessionId);
    if (!pid) return res.json({ success: false, message: 'No active query to cancel' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query('SELECT pg_cancel_backend($1)', [pid]);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const listViews = async (req, res) => {
    const { sessionId, schema } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT table_name as view_name
             FROM information_schema.views
             WHERE table_schema = $1
             ORDER BY table_name`,
            [schema || 'public']
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listFunctions = async (req, res) => {
    const { sessionId, schema } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT p.proname as routine_name,
                    CASE p.prokind WHEN 'f' THEN 'FUNCTION' WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END as routine_type,
                    pg_get_function_identity_arguments(p.oid) as arguments
             FROM pg_proc p
             JOIN pg_namespace n ON p.pronamespace = n.oid
             WHERE n.nspname = $1
             ORDER BY p.proname`,
            [schema || 'public']
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listSequences = async (req, res) => {
    const { sessionId, schema } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT sequence_name, data_type, start_value, minimum_value, maximum_value, increment
             FROM information_schema.sequences
             WHERE sequence_schema = $1
             ORDER BY sequence_name`,
            [schema || 'public']
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listIndexes = async (req, res) => {
    const { sessionId, schema, table } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT pi.indexname, pi.indexdef,
                    ix.indisunique as is_unique,
                    ix.indisprimary as is_primary
             FROM pg_indexes pi
             JOIN pg_class c ON c.relname = pi.indexname
             JOIN pg_index ix ON ix.indexrelid = c.oid
             WHERE pi.schemaname = $1 AND pi.tablename = $2
             ORDER BY pi.indexname`,
            [schema || 'public', table]
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listTriggers = async (req, res) => {
    const { sessionId, schema, table } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT trigger_name, event_manipulation, action_timing, action_statement
             FROM information_schema.triggers
             WHERE trigger_schema = $1 AND event_object_table = $2
             ORDER BY trigger_name`,
            [schema || 'public', table]
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listConstraints = async (req, res) => {
    const { sessionId, schema, table } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        // table is optional: if omitted, returns all constraints for the schema
        const sql = `
            SELECT tc.constraint_name, tc.constraint_type, tc.table_name,
                   kcu.column_name,
                   ccu.table_name AS foreign_table,
                   ccu.column_name AS foreign_column
            FROM information_schema.table_constraints tc
            LEFT JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
                AND tc.table_schema = kcu.table_schema
                AND tc.table_name = kcu.table_name
            LEFT JOIN information_schema.constraint_column_usage ccu
                ON tc.constraint_name = ccu.constraint_name
                AND tc.table_schema = ccu.table_schema
            WHERE tc.table_schema = $1
            ${table ? 'AND tc.table_name = $2' : ''}
            ORDER BY tc.constraint_type, tc.constraint_name`;
        const params = table ? [schema || 'public', table] : [schema || 'public'];
        const result = await pool.query(sql, params);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const getObjectDDL = async (req, res) => {
    const { sessionId, type, schema, name } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        let ddl = '';
        if (type === 'view') {
            const result = await pool.query(
                `SELECT 'CREATE OR REPLACE VIEW ' || $1 || '.' || $2 || ' AS' || chr(10) ||
                         pg_get_viewdef(($1 || '.' || $2)::regclass, true) as ddl`,
                [schema, name]
            );
            ddl = result.rows[0]?.ddl || '';
        } else if (type === 'function') {
            const result = await pool.query(
                `SELECT pg_get_functiondef(p.oid) as ddl
                 FROM pg_proc p
                 JOIN pg_namespace n ON p.pronamespace = n.oid
                 WHERE p.proname = $1 AND n.nspname = $2
                 LIMIT 1`,
                [name, schema]
            );
            ddl = result.rows[0]?.ddl || '';
        } else if (type === 'table') {
            const colResult = await pool.query(
                `SELECT column_name, data_type, character_maximum_length, numeric_precision,
                        numeric_scale, is_nullable, column_default
                 FROM information_schema.columns
                 WHERE table_schema = $1 AND table_name = $2
                 ORDER BY ordinal_position`,
                [schema, name]
            );
            const cols = colResult.rows.map(col => {
                let colType = col.data_type;
                if (col.data_type === 'character varying' && col.character_maximum_length)
                    colType = `varchar(${col.character_maximum_length})`;
                else if (col.data_type === 'character' && col.character_maximum_length)
                    colType = `char(${col.character_maximum_length})`;
                else if (col.data_type === 'numeric' && col.numeric_precision)
                    colType = `numeric(${col.numeric_precision},${col.numeric_scale || 0})`;
                const nullable = col.is_nullable === 'NO' ? ' NOT NULL' : '';
                const def = col.column_default ? ` DEFAULT ${col.column_default}` : '';
                return `    ${col.column_name} ${colType}${def}${nullable}`;
            });
            ddl = `CREATE TABLE ${schema}.${name} (\n${cols.join(',\n')}\n);`;
        }
        res.json({ ddl });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const getDashboard = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const [activity, dbStats, tableStats, locks, version] = await Promise.all([
            pool.query(`
                SELECT pid, usename, application_name, client_addr,
                       state, wait_event_type, wait_event,
                       query_start, now() - query_start as duration,
                       left(query, 120) as query
                FROM pg_stat_activity
                WHERE datname = current_database()
                ORDER BY query_start DESC NULLS LAST`),
            pool.query(`
                SELECT datname, numbackends, xact_commit, xact_rollback,
                       blks_read, blks_hit,
                       CASE WHEN (blks_read + blks_hit) > 0
                            THEN round(100.0 * blks_hit / (blks_read + blks_hit), 2)
                            ELSE 100 END as cache_hit_ratio,
                       tup_returned, tup_fetched, tup_inserted,
                       tup_updated, tup_deleted
                FROM pg_stat_database
                WHERE datname = current_database()`),
            pool.query(`
                SELECT schemaname, relname as table_name,
                       n_live_tup, n_dead_tup,
                       seq_scan, idx_scan,
                       last_vacuum, last_analyze
                FROM pg_stat_user_tables
                ORDER BY n_live_tup DESC
                LIMIT 20`),
            pool.query(`
                SELECT pid, relation::regclass as table_name, mode, granted,
                       pg_stat_activity.query
                FROM pg_locks
                LEFT JOIN pg_stat_activity ON pg_locks.pid = pg_stat_activity.pid
                WHERE relation IS NOT NULL AND NOT granted
                LIMIT 20`),
            pool.query(`SELECT version()`),
        ]);
        res.json({
            activity: activity.rows,
            dbStats: dbStats.rows[0] || {},
            tableStats: tableStats.rows,
            locks: locks.rows,
            version: version.rows[0]?.version || '',
        });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const terminateQuery = async (req, res) => {
    const { sessionId, pid } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query('SELECT pg_terminate_backend($1)', [pid]);
        res.json({ success: result.rows[0]?.pg_terminate_backend || false });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const runMaintenance = async (req, res) => {
    const { sessionId, operation, schema, table } = req.body;
    // operation: VACUUM | VACUUM FULL | ANALYZE | REINDEX | CLUSTER
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    const allowed = ['VACUUM', 'VACUUM FULL', 'VACUUM ANALYZE', 'ANALYZE', 'REINDEX TABLE', 'CLUSTER'];
    if (!allowed.some(op => operation.startsWith(op))) {
        return res.status(400).json({ error: 'Operation not allowed' });
    }
    try {
        const target = schema && table ? `"${schema}"."${table}"` : '';
        await pool.query(`${operation} ${target}`.trim());
        res.json({ success: true, message: `${operation} completed on ${target || 'database'}` });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const explainQuery = async (req, res) => {
    const { sessionId, query, analyze = false } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const keyword = analyze ? 'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)' : 'EXPLAIN (FORMAT JSON)';
        const result = await pool.query(`${keyword} ${query}`);
        res.json({ plan: result.rows[0]['QUERY PLAN'] });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const createSchema = async (req, res) => {
    const { sessionId, name } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query(`CREATE SCHEMA IF NOT EXISTS "${name}"`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const dropSchema = async (req, res) => {
    const { sessionId, name, cascade } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query(`DROP SCHEMA IF EXISTS "${name}" ${cascade ? 'CASCADE' : 'RESTRICT'}`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const dropTable = async (req, res) => {
    const { sessionId, schema, table, cascade } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query(`DROP TABLE IF EXISTS "${schema}"."${table}" ${cascade ? 'CASCADE' : 'RESTRICT'}`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const truncateTable = async (req, res) => {
    const { sessionId, schema, table } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query(`TRUNCATE TABLE "${schema}"."${table}"`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const getCompletionItems = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const [tablesRes, columnsRes, functionsRes, schemasRes] = await Promise.all([
            pool.query(`SELECT table_name, table_schema FROM information_schema.tables WHERE table_schema NOT IN ('information_schema', 'pg_catalog') ORDER BY table_name`),
            pool.query(`SELECT column_name, table_name, data_type FROM information_schema.columns WHERE table_schema NOT IN ('information_schema', 'pg_catalog') ORDER BY table_name, column_name`),
            pool.query(`SELECT p.proname as routine_name FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname NOT IN ('information_schema', 'pg_catalog') ORDER BY p.proname`),
            pool.query(`SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN ('information_schema', 'pg_catalog') ORDER BY schema_name`)
        ]);
        res.json({
            tables: tablesRes.rows,
            columns: columnsRes.rows,
            functions: functionsRes.rows,
            schemas: schemasRes.rows
        });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listDatabases = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname`
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const switchDatabase = async (req, res) => {
    const { sessionId, database } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const params = activeConnParams.get(sessionId);
    if (!params) return res.status(400).json({ error: 'Connection params not found' });
    const oldPool = activeConnections.get(sessionId);
    try {
        const newPool = new Pool({ ...params, database });
        const client = await newPool.connect();
        client.release();
        await oldPool.end();
        activeConnections.set(sessionId, newPool);
        activeConnParams.set(sessionId, { ...params, database });
        res.json({ success: true, database });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const insertRow = async (req, res) => {
    const { sessionId, schema, table, data } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    if (!data || Object.keys(data).length === 0) {
        return res.status(400).json({ error: 'No data provided' });
    }
    const pool = activeConnections.get(sessionId);
    try {
        const columns = Object.keys(data);
        const values = Object.values(data);
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        const colList = columns.map(c => `"${c}"`).join(', ');
        const sql = `INSERT INTO "${schema}"."${table}" (${colList}) VALUES (${placeholders}) RETURNING *`;
        const result = await pool.query(sql, values);
        res.json({ success: true, row: result.rows[0] });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const updateRow = async (req, res) => {
    const { sessionId, schema, table, data, primaryKey } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    if (!data || Object.keys(data).length === 0) {
        return res.status(400).json({ error: 'No data provided' });
    }
    if (!primaryKey || Object.keys(primaryKey).length === 0) {
        return res.status(400).json({ error: 'No primaryKey provided' });
    }
    const pool = activeConnections.get(sessionId);
    try {
        const dataColumns = Object.keys(data);
        const dataValues = Object.values(data);
        let paramIndex = 1;
        const setClauses = dataColumns.map(c => `"${c}" = $${paramIndex++}`).join(', ');
        const pkColumns = Object.keys(primaryKey);
        const pkValues = Object.values(primaryKey);
        const whereClauses = pkColumns.map(c => `"${c}" = $${paramIndex++}`).join(' AND ');
        const sql = `UPDATE "${schema}"."${table}" SET ${setClauses} WHERE ${whereClauses} RETURNING *`;
        const result = await pool.query(sql, [...dataValues, ...pkValues]);
        res.json({ success: true, row: result.rows[0] });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const deleteRow = async (req, res) => {
    const { sessionId, schema, table, primaryKey } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    if (!primaryKey || Object.keys(primaryKey).length === 0) {
        return res.status(400).json({ error: 'No primaryKey provided' });
    }
    const pool = activeConnections.get(sessionId);
    try {
        const pkColumns = Object.keys(primaryKey);
        const pkValues = Object.values(primaryKey);
        const whereClauses = pkColumns.map((c, i) => `"${c}" = $${i + 1}`).join(' AND ');
        const sql = `DELETE FROM "${schema}"."${table}" WHERE ${whereClauses}`;
        const result = await pool.query(sql, pkValues);
        res.json({ success: true, rowCount: result.rowCount });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const importData = async (req, res) => {
    const { sessionId, schema, table, rows, truncateFirst = false } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'No rows provided' });
    }
    const pool = activeConnections.get(sessionId);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        if (truncateFirst) {
            await client.query(`TRUNCATE TABLE "${schema}"."${table}"`);
        }
        const chunkSize = 100;
        let insertedCount = 0;
        for (let i = 0; i < rows.length; i += chunkSize) {
            const chunk = rows.slice(i, i + chunkSize);
            for (const row of chunk) {
                const columns = Object.keys(row);
                const values = Object.values(row);
                const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
                const colList = columns.map(c => `"${c}"`).join(', ');
                const sql = `INSERT INTO "${schema}"."${table}" (${colList}) VALUES (${placeholders})`;
                await client.query(sql, values);
                insertedCount++;
            }
        }
        await client.query('COMMIT');
        res.json({ success: true, insertedCount });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: err.message });
    } finally {
        client.release();
    }
};

const beginTransaction = async (req, res) => {
    const { sessionId } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    if (activeTransactions.has(sessionId)) {
        return res.status(400).json({ error: 'Transaction already active for this session' });
    }
    const pool = activeConnections.get(sessionId);
    try {
        const client = await pool.connect();
        await client.query('BEGIN');
        activeTransactions.set(sessionId, client);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const commitTransaction = async (req, res) => {
    const { sessionId } = req.body;
    if (!activeTransactions.has(sessionId)) {
        return res.status(400).json({ error: 'No active transaction for this session' });
    }
    const client = activeTransactions.get(sessionId);
    try {
        await client.query('COMMIT');
        client.release();
        activeTransactions.delete(sessionId);
        res.json({ success: true });
    } catch (err) {
        client.release();
        activeTransactions.delete(sessionId);
        res.status(400).json({ error: err.message });
    }
};

const rollbackTransaction = async (req, res) => {
    const { sessionId } = req.body;
    if (!activeTransactions.has(sessionId)) {
        return res.status(400).json({ error: 'No active transaction for this session' });
    }
    const client = activeTransactions.get(sessionId);
    try {
        await client.query('ROLLBACK');
        client.release();
        activeTransactions.delete(sessionId);
        res.json({ success: true });
    } catch (err) {
        client.release();
        activeTransactions.delete(sessionId);
        res.status(400).json({ error: err.message });
    }
};

const executeInTransaction = async (req, res) => {
    const { sessionId, query } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const inTransaction = activeTransactions.has(sessionId);
    const executor = inTransaction
        ? activeTransactions.get(sessionId)
        : activeConnections.get(sessionId);
    try {
        const result = await executor.query(query);
        res.json({
            rows: result.rows,
            fields: result.fields,
            rowCount: result.rowCount,
            command: result.command,
            inTransaction,
        });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const formatSQL = (req, res) => {
    const { sql } = req.body;
    if (!sql) return res.status(400).json({ error: 'No SQL provided' });

    // Keywords to uppercase
    const keywords = [
        'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN',
        'FULL JOIN', 'FULL OUTER JOIN', 'CROSS JOIN', 'ON', 'AND', 'OR', 'NOT',
        'IN', 'IS', 'NULL', 'AS', 'DISTINCT', 'ALL', 'UNION', 'INTERSECT', 'EXCEPT',
        'ORDER BY', 'GROUP BY', 'HAVING', 'LIMIT', 'OFFSET', 'FETCH',
        'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
        'CREATE', 'TABLE', 'VIEW', 'INDEX', 'DROP', 'ALTER', 'ADD', 'COLUMN',
        'PRIMARY KEY', 'FOREIGN KEY', 'REFERENCES', 'UNIQUE', 'NOT NULL', 'DEFAULT',
        'TRUNCATE', 'BEGIN', 'COMMIT', 'ROLLBACK', 'TRANSACTION',
        'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'EXISTS', 'BETWEEN', 'LIKE', 'ILIKE',
    ];

    // Replace keywords case-insensitively
    let formatted = sql;
    for (const kw of keywords.sort((a, b) => b.length - a.length)) {
        const regex = new RegExp(`\\b${kw.replace(/ /g, '\\s+')}\\b`, 'gi');
        formatted = formatted.replace(regex, kw);
    }

    // Newlines before major clauses (with indentation reset)
    const majorClauses = [
        'SELECT', 'FROM', 'WHERE',
        'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL OUTER JOIN', 'FULL JOIN', 'CROSS JOIN', 'JOIN',
        'ORDER BY', 'GROUP BY', 'HAVING', 'LIMIT', 'OFFSET',
        'INSERT INTO', 'INSERT', 'VALUES',
        'UPDATE', 'SET', 'DELETE FROM', 'DELETE',
        'CREATE TABLE', 'CREATE VIEW', 'CREATE INDEX', 'CREATE',
        'DROP TABLE', 'DROP VIEW', 'DROP', 'ALTER TABLE', 'ALTER',
        'UNION ALL', 'UNION', 'INTERSECT', 'EXCEPT',
    ];

    // Put each major clause on its own line
    for (const clause of majorClauses.sort((a, b) => b.length - a.length)) {
        const regex = new RegExp(`\\s*\\b${clause.replace(/ /g, '\\s+')}\\b`, 'g');
        formatted = formatted.replace(regex, `\n${clause}`);
    }

    // Clean up: collapse multiple blank lines, trim
    formatted = formatted
        .split('\n')
        .map(line => line.trimEnd())
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n')
        .trim();

    res.json({ formatted });
};

// ─── Roles ───────────────────────────────────────────────────────────────────

const listRoles = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin,
                    rolreplication, rolbypassrls, rolconnlimit,
                    pg_catalog.shobj_description(oid, 'pg_authid') as comment
             FROM pg_catalog.pg_roles
             ORDER BY rolname`
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const createRole = async (req, res) => {
    const { sessionId, name, password, canLogin, isSuperuser, canCreateDB, canCreateRole, inherit } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const options = [
            isSuperuser ? 'SUPERUSER' : 'NOSUPERUSER',
            inherit !== false ? 'INHERIT' : 'NOINHERIT',
            canCreateRole ? 'CREATEROLE' : 'NOCREATEROLE',
            canCreateDB ? 'CREATEDB' : 'NOCREATEDB',
            canLogin ? 'LOGIN' : 'NOLOGIN',
        ];
        if (password) options.push(`PASSWORD '${password.replace(/'/g, "''")}'`);
        await pool.query(`CREATE ROLE "${name}" WITH ${options.join(' ')}`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const dropRole = async (req, res) => {
    const { sessionId, name } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query(`DROP ROLE IF EXISTS "${name}"`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const getRolePrivileges = async (req, res) => {
    const { sessionId, role } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT table_schema, table_name, privilege_type
             FROM information_schema.role_table_grants
             WHERE grantee = $1
             ORDER BY table_schema, table_name`,
            [role]
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

// ─── Privileges ──────────────────────────────────────────────────────────────

const grantPrivilege = async (req, res) => {
    const { sessionId, privilege, on, object, to, withGrantOption } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const grantOption = withGrantOption ? ' WITH GRANT OPTION' : '';
        await pool.query(`GRANT ${privilege} ON ${on} ${object} TO "${to}"${grantOption}`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const revokePrivilege = async (req, res) => {
    const { sessionId, privilege, on, object, from } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        await pool.query(`REVOKE ${privilege} ON ${on} ${object} FROM "${from}"`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

// ─── Extensions ──────────────────────────────────────────────────────────────

const listExtensions = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT e.extname, e.extversion, n.nspname as schema, c.description
             FROM pg_extension e
             JOIN pg_namespace n ON n.oid = e.extnamespace
             LEFT JOIN pg_description c ON c.objoid = e.oid
             ORDER BY e.extname`
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const listAvailableExtensions = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT name, default_version, installed_version, comment
             FROM pg_available_extensions
             ORDER BY name`
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const createExtension = async (req, res) => {
    const { sessionId, name, schema } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const schemaPart = schema ? ` SCHEMA "${schema}"` : '';
        await pool.query(`CREATE EXTENSION IF NOT EXISTS "${name}"${schemaPart}`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

const dropExtension = async (req, res) => {
    const { sessionId, name, cascade } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const cascadePart = cascade ? ' CASCADE' : '';
        await pool.query(`DROP EXTENSION IF EXISTS "${name}"${cascadePart}`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

// ─── Tablespaces ─────────────────────────────────────────────────────────────

const listTablespaces = async (req, res) => {
    const { sessionId } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT spcname,
                    pg_catalog.pg_get_userbyid(spcowner) as owner,
                    pg_catalog.pg_tablespace_location(oid) as location,
                    pg_catalog.pg_size_pretty(pg_catalog.pg_tablespace_size(oid)) as size
             FROM pg_catalog.pg_tablespace
             ORDER BY spcname`
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

// ─── Materialized Views ──────────────────────────────────────────────────────

const listMaterializedViews = async (req, res) => {
    const { sessionId, schema } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const result = await pool.query(
            `SELECT schemaname, matviewname, matviewowner, ispopulated, definition
             FROM pg_matviews
             WHERE schemaname = $1
             ORDER BY matviewname`,
            [schema || 'public']
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const refreshMaterializedView = async (req, res) => {
    const { sessionId, schema, name, concurrently } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const concurrentlyPart = concurrently ? 'CONCURRENTLY ' : '';
        await pool.query(`REFRESH MATERIALIZED VIEW ${concurrentlyPart}"${schema}"."${name}"`);
        res.json({ success: true });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

// ─── pg_stat_statements ───────────────────────────────────────────────────────

const getStatStatements = async (req, res) => {
    const { sessionId, limit = 20, orderBy = 'total_exec_time' } = req.query;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);

    const allowedOrderBy = [
        'total_exec_time', 'mean_exec_time', 'calls', 'rows',
        'shared_blks_hit', 'shared_blks_read', 'blk_read_time', 'blk_write_time',
    ];
    const safeOrderBy = allowedOrderBy.includes(orderBy) ? orderBy : 'total_exec_time';

    try {
        const extCheck = await pool.query(
            `SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements'`
        );
        if (extCheck.rowCount === 0) {
            return res.json({ error: 'pg_stat_statements not installed', available: false });
        }
        const result = await pool.query(
            `SELECT userid::regrole as "user", dbid, queryid, query, calls,
                    total_exec_time, mean_exec_time, stddev_exec_time, rows,
                    shared_blks_hit, shared_blks_read, blk_read_time, blk_write_time
             FROM pg_stat_statements
             ORDER BY ${safeOrderBy} DESC
             LIMIT $1`,
            [parseInt(limit)]
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

// ─── Backup / Restore ────────────────────────────────────────────────────────

const { spawn } = require('child_process');

const runBackup = async (req, res) => {
    const { sessionId, database, format = 'plain', schema, table, includeData = true, filename } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const params = activeConnParams.get(sessionId);
    if (!params) return res.status(400).json({ error: 'Connection params not found' });

    try {
        const args = [
            `--host=${params.host}`,
            `--port=${params.port}`,
            `--username=${params.user}`,
            `--format=${format}`,
            '--no-password',
        ];
        if (!includeData) args.push('--schema-only');
        if (schema) args.push(`--schema=${schema}`);
        if (table) args.push(`--table=${table}`);
        args.push(database || params.database);

        const env = { ...process.env, PGPASSWORD: params.password || '' };
        const child = spawn('pg_dump', args, { env });

        let output = '';
        let errorOutput = '';

        child.stdout.on('data', (data) => { output += data.toString(); });
        child.stderr.on('data', (data) => { errorOutput += data.toString(); });

        child.on('close', (code) => {
            if (code !== 0) {
                return res.status(500).json({ success: false, error: errorOutput || 'pg_dump failed' });
            }
            res.json({ success: true, sql: output, filename: filename || `backup_${Date.now()}.sql` });
        });

        child.on('error', (err) => {
            res.status(500).json({ success: false, error: err.message });
        });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

const runRestore = async (req, res) => {
    const { sessionId, sql, database } = req.body;
    if (!activeConnections.has(sessionId)) return res.status(401).json({ error: 'Not connected' });
    const pool = activeConnections.get(sessionId);
    try {
        const statements = sql
            .split(';')
            .map(s => s.trim())
            .filter(s => s.length > 0 && !s.startsWith('--'));

        let executedCount = 0;
        for (const statement of statements) {
            await pool.query(statement);
            executedCount++;
        }
        res.json({ success: true, executedCount });
    } catch (err) { res.status(400).json({ error: err.message }); }
};

module.exports = {
    connect,
    disconnect,
    listSchemas,
    listTables,
    listColumns,
    executeQuery,
    listViews,
    listFunctions,
    listSequences,
    listIndexes,
    listTriggers,
    listConstraints,
    getObjectDDL,
    getCompletionItems,
    explainQuery,
    createSchema,
    dropSchema,
    dropTable,
    truncateTable,
    getDashboard,
    terminateQuery,
    runMaintenance,
    cancelQuery,
    listDatabases,
    switchDatabase,
    insertRow,
    updateRow,
    deleteRow,
    importData,
    beginTransaction,
    commitTransaction,
    rollbackTransaction,
    executeInTransaction,
    formatSQL,
    listRoles,
    createRole,
    dropRole,
    getRolePrivileges,
    grantPrivilege,
    revokePrivilege,
    listExtensions,
    listAvailableExtensions,
    createExtension,
    dropExtension,
    listTablespaces,
    listMaterializedViews,
    refreshMaterializedView,
    getStatStatements,
    runBackup,
    runRestore,
};
