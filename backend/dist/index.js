"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const pg_1 = require("pg");
const adapter_pg_1 = require("@prisma/adapter-pg");
const prisma_1 = require("../generated/prisma");
const email_service_1 = require("./services/email.service");
console.log("DATABASE_URL in backend:", process.env.DATABASE_URL);
const pool = new pg_1.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new adapter_pg_1.PrismaPg(pool);
const prisma = new prisma_1.PrismaClient({ adapter });
const app = (0, express_1.default)();
// Strip /api prefix for Vercel serverless routing
app.use((req, res, next) => {
    if (req.url.startsWith('/api')) {
        req.url = req.url.substring(4);
        if (!req.url.startsWith('/')) {
            req.url = '/' + req.url;
        }
    }
    next();
});
const port = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || '5qkGYgq4OsMFS0Ii';
app.use((0, cors_1.default)({
    origin: '*',
    methods: '*',
    allowedHeaders: '*',
    exposedHeaders: ['Content-Range']
}));
// Local file storage (replaces Supabase Storage)
const UPLOADS_DIR = process.env.VERCEL
    ? path_1.default.resolve('/tmp', 'uploads')
    : path_1.default.resolve(__dirname, '..', 'uploads');
if (!fs_1.default.existsSync(UPLOADS_DIR))
    fs_1.default.mkdirSync(UPLOADS_DIR, { recursive: true });
function safePath(bucket, filePath) {
    const clean = path_1.default.normalize(filePath).replace(/^(\.\.(\/|\\|$))+/, '');
    const full = path_1.default.resolve(UPLOADS_DIR, bucket, clean);
    const base = path_1.default.resolve(UPLOADS_DIR, bucket);
    if (!full.startsWith(base))
        return null;
    return full;
}
/** Extract file body from multipart/form-data or return raw body */
function extractFileBody(contentType, body) {
    if (!contentType || !contentType.includes('multipart/form-data'))
        return body;
    const boundaryMatch = contentType.match(/boundary=([^;\s]+)/);
    if (!boundaryMatch)
        return body;
    const boundaryStr = `--${boundaryMatch[1]}`;
    const boundaryBuf = Buffer.from(boundaryStr);
    const crlf = Buffer.from('\r\n');
    const doubleCrlf = Buffer.from('\r\n\r\n');
    let pos = 0;
    let bestPart = Buffer.alloc(0);
    while (pos < body.length) {
        const boundaryStart = body.indexOf(boundaryBuf, pos);
        if (boundaryStart === -1)
            break;
        const afterBoundary = boundaryStart + boundaryBuf.length;
        // Check if this is the closing boundary (ends with --)
        if (afterBoundary + 1 < body.length && body[afterBoundary] === 45 && body[afterBoundary + 1] === 45)
            break;
        let eol = body.indexOf(Buffer.from('\n'), afterBoundary);
        if (eol === -1)
            break;
        const partStart = eol + 1;
        let headersEnd = body.indexOf(doubleCrlf, partStart);
        if (headersEnd === -1)
            break;
        const dataStart = headersEnd + 4;
        const nextBoundary = body.indexOf(boundaryBuf, dataStart);
        if (nextBoundary === -1)
            break;
        let dataEnd = nextBoundary;
        if (dataEnd >= 2 && body[dataEnd - 2] === 13 && body[dataEnd - 1] === 10)
            dataEnd -= 2;
        if (dataEnd >= 1 && body[dataEnd - 1] === 10)
            dataEnd -= 1;
        const part = body.subarray(dataStart, dataEnd);
        if (part.length > bestPart.length) {
            bestPart = part;
        }
        pos = nextBoundary;
    }
    return bestPart.length > 0 ? bestPart : body;
}
app.all(/\/storage\/v1\/.*/, async (req, res) => {
    const relativePath = req.path.replace(/^\/storage\/v1\//, '');
    const parts = relativePath.split('/');
    const method = req.method.toUpperCase();
    console.log(`[local storage] ${method} ${req.path}`);
    // Collect body
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    await new Promise(resolve => req.on('end', resolve));
    const rawBody = chunks.length > 0 ? Buffer.concat(chunks) : Buffer.alloc(0);
    const fileBody = extractFileBody(req.headers['content-type'], rawBody);
    try {
        // POST /storage/v1/object/list/:bucket — list objects
        if (parts[0] === 'object' && parts[1] === 'list' && method === 'POST') {
            const bucket = parts[2];
            const dir = path_1.default.resolve(UPLOADS_DIR, bucket);
            if (!fs_1.default.existsSync(dir))
                return res.json([]);
            const files = fs_1.default.readdirSync(dir, { recursive: true }).filter(f => fs_1.default.statSync(path_1.default.join(dir, f.toString())).isFile());
            const result = files.map((f) => {
                const stat = fs_1.default.statSync(path_1.default.join(dir, f.toString()));
                return {
                    name: f.toString(),
                    id: crypto_1.default.randomUUID(),
                    updated_at: stat.mtime.toISOString(),
                    created_at: stat.birthtime.toISOString(),
                    last_accessed_at: stat.atime.toISOString(),
                    metadata: { size: stat.size, mimetype: 'application/octet-stream' },
                };
            });
            return res.json(result);
        }
        // GET /storage/v1/object/public/:bucket/:path — serve public file
        if (parts[0] === 'object' && parts[1] === 'public' && (method === 'GET' || method === 'HEAD')) {
            const bucket = parts[2];
            const fileRelPath = parts.slice(3).join('/');
            const full = safePath(bucket, fileRelPath);
            if (!full || !fs_1.default.existsSync(full))
                return res.status(404).json({ error: 'File not found' });
            return res.sendFile(full);
        }
        // GET /storage/v1/bucket/:id — bucket info
        if (parts[0] === 'bucket' && method === 'GET') {
            const bucketId = parts[1];
            const dir = path_1.default.resolve(UPLOADS_DIR, bucketId);
            if (!fs_1.default.existsSync(dir))
                return res.status(404).json({ error: 'Bucket not found' });
            return res.json({ id: bucketId, name: bucketId, public: true });
        }
        // POST or PUT /storage/v1/object/:bucket/:path — upload file
        if (parts[0] === 'object' && !parts[1]?.startsWith('public') && !parts[1]?.startsWith('list') && (method === 'POST' || method === 'PUT')) {
            const bucket = parts[1];
            const fileRelPath = parts.slice(2).join('/');
            const full = safePath(bucket, fileRelPath);
            if (!full)
                return res.status(403).json({ error: 'Invalid path' });
            const dir = path_1.default.dirname(full);
            if (!fs_1.default.existsSync(dir))
                fs_1.default.mkdirSync(dir, { recursive: true });
            fs_1.default.writeFileSync(full, fileBody);
            const fileId = crypto_1.default.randomUUID();
            return res.status(200).json({ Key: `${bucket}/${fileRelPath}`, Id: fileId });
        }
        // DELETE /storage/v1/object/:bucket/:path — delete file
        if (parts[0] === 'object' && method === 'DELETE') {
            const bucket = parts[1];
            const fileRelPath = parts.slice(2).join('/');
            const full = safePath(bucket, fileRelPath);
            if (!full || !fs_1.default.existsSync(full))
                return res.status(404).json({ error: 'File not found' });
            fs_1.default.unlinkSync(full);
            return res.status(200).json({ message: 'Deleted' });
        }
        return res.status(404).json({ error: 'Not found', path: req.path });
    }
    catch (err) {
        console.error('[local storage] error:', err);
        res.status(500).json({ error: err.message });
    }
});
app.use(express_1.default.json());
// Log incoming requests
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
});
// Decode Auth Header
app.use((req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);
        try {
            const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
            req.user = decoded;
        }
        catch (err) {
            console.warn('Invalid token provided:', err);
        }
    }
    next();
});
function parseSelectString(selectStr) {
    const parts = [];
    let current = '';
    let parenDepth = 0;
    for (let i = 0; i < selectStr.length; i++) {
        const char = selectStr[i];
        if (char === '(') {
            parenDepth++;
            current += char;
        }
        else if (char === ')') {
            parenDepth--;
            current += char;
        }
        else if (char === ',' && parenDepth === 0) {
            parts.push(current.trim());
            current = '';
        }
        else {
            current += char;
        }
    }
    if (current.trim()) {
        parts.push(current.trim());
    }
    return parts;
}
async function hydrateRelation(row, fieldName, selectFields, aliasName, fks, reverseFks, schemaName) {
    // Support explicit FK syntax: table!fk_name
    let explicitFkName;
    let baseFieldName = fieldName;
    const bangIdx = fieldName.indexOf('!');
    if (bangIdx !== -1) {
        explicitFkName = fieldName.substring(bangIdx + 1);
        baseFieldName = fieldName.substring(0, bangIdx);
    }
    // Sort FKs: prefer column_name that matches the table name in singular form
    const sortedFks = [...fks].sort((a, b) => {
        const singular = baseFieldName.replace(/es$/, '').replace(/s$/, '');
        const expectedCol = singular + '_id';
        const aScore = a.column_name === expectedCol ? 2 : a.column_name.startsWith(singular + '_id') ? 1 : 0;
        const bScore = b.column_name === expectedCol ? 2 : b.column_name.startsWith(singular + '_id') ? 1 : 0;
        return bScore - aScore;
    });
    const fk = sortedFks.find(f => (explicitFkName && f.constraint_name === explicitFkName) ||
        f.foreign_table === baseFieldName ||
        f.column_name === baseFieldName ||
        f.column_name === `${baseFieldName}_id`);
    if (fk) {
        const localValue = row[fk.column_name];
        if (localValue) {
            const joinQuery = `SELECT * FROM "${fk.foreign_schema}"."${fk.foreign_table}" WHERE "${fk.foreign_col}" = $1 LIMIT 1`;
            const joinRes = await prisma.$queryRawUnsafe(joinQuery, localValue);
            let val = joinRes.length > 0 ? joinRes[0] : null;
            if (val && selectFields !== '*') {
                await hydrateRow(val, fk.foreign_schema, fk.foreign_table, selectFields);
            }
            row[aliasName || baseFieldName] = val;
        }
        else {
            row[aliasName || baseFieldName] = null;
        }
    }
    else {
        const revFk = reverseFks.find(r => r.foreign_table_name === baseFieldName);
        if (revFk) {
            const localValue = row['id'];
            if (localValue) {
                const joinQuery = `SELECT * FROM "${revFk.foreign_schema}"."${revFk.foreign_table_name}" WHERE "${revFk.foreign_column_name}" = $1`;
                const joinRes = await prisma.$queryRawUnsafe(joinQuery, localValue);
                const isOneToOne = (baseFieldName === 'perfiles' || baseFieldName === 'users');
                if (selectFields !== '*') {
                    for (let i = 0; i < joinRes.length; i++) {
                        await hydrateRow(joinRes[i], revFk.foreign_schema, revFk.foreign_table_name, selectFields);
                    }
                }
                row[aliasName || baseFieldName] = isOneToOne ? (joinRes.length > 0 ? joinRes[0] : null) : joinRes;
            }
            else {
                row[aliasName || baseFieldName] = [];
            }
        }
    }
}
async function hydrateRow(row, schemaName, tableName, selectStr) {
    if (!row || selectStr === '*')
        return;
    const parsedParts = parseSelectString(selectStr);
    const joinsToHydrate = [];
    for (const part of parsedParts) {
        const firstParen = part.indexOf('(');
        if (firstParen !== -1 && part.endsWith(')')) {
            const relationPart = part.substring(0, firstParen);
            const selectFields = part.substring(firstParen + 1, part.length - 1);
            let aliasName = undefined;
            let relationName = relationPart;
            const colonIdx = relationPart.indexOf(':');
            if (colonIdx !== -1) {
                aliasName = relationPart.substring(0, colonIdx);
                relationName = relationPart.substring(colonIdx + 1);
            }
            joinsToHydrate.push({ fieldName: relationName, selectFields, aliasName });
        }
    }
    if (joinsToHydrate.length > 0) {
        const fkQuery = `
      SELECT 
        kcu.column_name, 
        ccu.table_name AS foreign_table, 
        ccu.column_name AS foreign_col,
        ccu.table_schema AS foreign_schema,
        tc.constraint_name
      FROM information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu 
        ON tc.constraint_name = kcu.constraint_name 
        AND tc.table_schema = kcu.table_schema 
      JOIN information_schema.constraint_column_usage AS ccu 
        ON ccu.constraint_name = tc.constraint_name 
        AND ccu.table_schema = tc.table_schema 
      WHERE tc.constraint_type = 'FOREIGN KEY' 
        AND tc.table_schema = $1 
        AND tc.table_name = $2
    `;
        const fks = await prisma.$queryRawUnsafe(fkQuery, schemaName, tableName);
        const reverseFkQuery = `
      SELECT 
        kcu.column_name AS foreign_col, 
        tc.table_name AS foreign_table, 
        kcu.table_name AS foreign_table_name,
        kcu.column_name AS foreign_column_name,
        tc.table_schema AS foreign_schema
      FROM information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu 
        ON tc.constraint_name = kcu.constraint_name 
        AND tc.table_schema = kcu.table_schema 
      JOIN information_schema.constraint_column_usage AS ccu 
        ON ccu.constraint_name = tc.constraint_name 
        AND ccu.table_schema = tc.table_schema 
      WHERE tc.constraint_type = 'FOREIGN KEY' 
        AND ccu.table_schema = $1 
        AND ccu.table_name = $2
    `;
        const reverseFks = await prisma.$queryRawUnsafe(reverseFkQuery, schemaName, tableName);
        for (const join of joinsToHydrate) {
            await hydrateRelation(row, join.fieldName, join.selectFields, join.aliasName, fks, reverseFks, schemaName);
        }
    }
}
function formatTimeValue(val) {
    if (val === null || val === undefined)
        return val;
    if (val instanceof Date) {
        const hh = String(val.getUTCHours()).padStart(2, '0');
        const mm = String(val.getUTCMinutes()).padStart(2, '0');
        const ss = String(val.getUTCSeconds()).padStart(2, '0');
        return `${hh}:${mm}:${ss}`;
    }
    if (typeof val === 'string') {
        // If it's a full ISO string (e.g., 1970-01-01T11:00:00.000Z)
        const isoMatch = val.match(/^1970-01-01T(\d{2}:\d{2}:\d{2})/);
        if (isoMatch) {
            return isoMatch[1];
        }
        const isoMatchShort = val.match(/^1970-01-01T(\d{2}:\d{2})/);
        if (isoMatchShort) {
            return `${isoMatchShort[1]}:00`;
        }
    }
    return val;
}
// Column types cache to differentiate between JSON/JSONB columns and regular arrays/objects
// Uses a TTL so new columns added via migration are picked up without server restart
const tableColumnTypesCache = {};
const CACHE_TTL_MS = 60000;
async function getTableColumnTypes(schemaName, tableName) {
    const cacheKey = `${schemaName}.${tableName}`;
    const cached = tableColumnTypesCache[cacheKey];
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.types;
    }
    try {
        const query = `
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = $1 AND table_name = $2
    `;
        const res = await prisma.$queryRawUnsafe(query, schemaName, tableName);
        const types = {};
        for (const row of res) {
            types[row.column_name] = row.data_type;
        }
        if (tableName === 'clubes') {
            console.log(`=== Column types for clubes:`, Object.keys(types).join(', '));
            console.log(`=== modulos_personalizados type:`, types['modulos_personalizados']);
        }
        if (cached) {
            const added = Object.keys(types).filter(k => !(k in cached.types));
            if (added.length > 0) {
                console.log(`New columns detected for ${cacheKey}: ${added.join(', ')}`);
            }
        }
        tableColumnTypesCache[cacheKey] = { types, ts: Date.now() };
        return types;
    }
    catch (err) {
        console.error(`Error fetching column types for ${cacheKey}:`, err);
        return {};
    }
}
// Dynamic query executer
async function executeQuery(table, method, args, filters) {
    const isAuthTable = [
        'users', 'identities', 'sessions', 'refresh_tokens', 'mfa_factors',
        'mfa_challenges', 'mfa_amr_claims', 'one_time_tokens', 'saml_providers',
        'saml_relay_states', 'sso_providers', 'sso_domains', 'audit_log_entries',
        'instances', 'schema_migrations', 'webauthn_challenges', 'webauthn_credentials',
        'custom_oauth_providers', 'oauth_authorizations', 'oauth_clients', 'oauth_consents',
        'oauth_client_states'
    ].includes(table);
    const schemaName = isAuthTable ? 'auth' : 'public';
    const colTypes = await getTableColumnTypes(schemaName, table);
    let queryText = '';
    const queryParams = [];
    const addParam = (val) => {
        queryParams.push(val);
        return `$${queryParams.length}`;
    };
    const whereClauses = [];
    let orderByClause = '';
    let limitClause = '';
    let single = false;
    let countType = null;
    let onConflict = ['id'];
    let ignoreDuplicates = false;
    const addRelationalWhere = (col, operator, val) => {
        if (table === 'reserva_escenario' && col === 'equipos.club_id') {
            if (operator === 'eq') {
                whereClauses.push(`"equipo_id" IN (SELECT id FROM "public"."equipos" WHERE "club_id" = ${addParam(val)})`);
                return true;
            }
            if (operator === 'in' && Array.isArray(val)) {
                if (val.length === 0) {
                    whereClauses.push('1 = 0');
                }
                else {
                    const placeholders = val.map(v => addParam(v)).join(', ');
                    whereClauses.push(`"equipo_id" IN (SELECT id FROM "public"."equipos" WHERE "club_id" IN (${placeholders}))`);
                }
                return true;
            }
        }
        return false;
    };
    for (const filter of filters) {
        const { type, args: filterArgs } = filter;
        if (type === 'eq') {
            const [col, val] = filterArgs;
            if (addRelationalWhere(col, 'eq', val)) {
                continue;
            }
            else if (val === null) {
                whereClauses.push(`"${col}" IS NULL`);
            }
            else {
                whereClauses.push(`"${col}" = ${addParam(val)}`);
            }
        }
        else if (type === 'neq') {
            const [col, val] = filterArgs;
            if (val === null) {
                whereClauses.push(`"${col}" IS NOT NULL`);
            }
            else {
                whereClauses.push(`"${col}" != ${addParam(val)}`);
            }
        }
        else if (type === 'gt') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" > ${addParam(val)}`);
        }
        else if (type === 'gte') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" >= ${addParam(val)}`);
        }
        else if (type === 'lt') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" < ${addParam(val)}`);
        }
        else if (type === 'lte') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" <= ${addParam(val)}`);
        }
        else if (type === 'like') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" LIKE ${addParam(val)}`);
        }
        else if (type === 'ilike') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" ILIKE ${addParam(val)}`);
        }
        else if (type === 'is') {
            const [col, val] = filterArgs;
            if (val === null) {
                whereClauses.push(`"${col}" IS NULL`);
            }
            else if (val === false) {
                whereClauses.push(`"${col}" IS NOT TRUE`);
            }
            else if (val === true) {
                whereClauses.push(`"${col}" IS TRUE`);
            }
            else {
                whereClauses.push(`"${col}" IS ${val}`);
            }
        }
        else if (type === 'in') {
            const [col, vals] = filterArgs;
            if (addRelationalWhere(col, 'in', vals)) {
                continue;
            }
            else if (Array.isArray(vals) && vals.length > 0) {
                const placeholders = vals.map(v => addParam(v)).join(', ');
                whereClauses.push(`"${col}" IN (${placeholders})`);
            }
            else {
                whereClauses.push('1 = 0');
            }
        }
        else if (type === 'contains') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" @> ${addParam(val)}`);
        }
        else if (type === 'containedBy') {
            const [col, val] = filterArgs;
            whereClauses.push(`"${col}" <@ ${addParam(val)}`);
        }
        else if (type === 'or') {
            const [parsedConditions] = filterArgs;
            if (Array.isArray(parsedConditions) && parsedConditions.length > 0) {
                const clauses = [];
                for (const cond of parsedConditions) {
                    const { col, op, val } = cond;
                    if (op === 'eq') {
                        if (val === 'null') {
                            clauses.push(`"${col}" IS NULL`);
                        }
                        else {
                            clauses.push(`"${col}" = ${addParam(val)}`);
                        }
                    }
                    else if (op === 'neq') {
                        if (val === 'null') {
                            clauses.push(`"${col}" IS NOT NULL`);
                        }
                        else {
                            clauses.push(`"${col}" != ${addParam(val)}`);
                        }
                    }
                    else if (op === 'gt') {
                        clauses.push(`"${col}" > ${addParam(val)}`);
                    }
                    else if (op === 'gte') {
                        clauses.push(`"${col}" >= ${addParam(val)}`);
                    }
                    else if (op === 'lt') {
                        clauses.push(`"${col}" < ${addParam(val)}`);
                    }
                    else if (op === 'lte') {
                        clauses.push(`"${col}" <= ${addParam(val)}`);
                    }
                    else if (op === 'like') {
                        clauses.push(`"${col}" LIKE ${addParam(val)}`);
                    }
                    else if (op === 'ilike') {
                        clauses.push(`"${col}" ILIKE ${addParam(val)}`);
                    }
                    else if (op === 'is') {
                        if (val === 'null') {
                            clauses.push(`"${col}" IS NULL`);
                        }
                        else if (val === 'true') {
                            clauses.push(`"${col}" IS TRUE`);
                        }
                        else if (val === 'false') {
                            clauses.push(`"${col}" IS NOT TRUE`);
                        }
                        else {
                            clauses.push(`"${col}" IS ${val}`);
                        }
                    }
                }
                if (clauses.length > 0) {
                    whereClauses.push(`(${clauses.join(' OR ')})`);
                }
            }
        }
        else if (type === 'order') {
            const [col, options] = filterArgs;
            const asc = options?.ascending !== false;
            orderByClause = `ORDER BY "${col}" ${asc ? 'ASC' : 'DESC'}`;
        }
        else if (type === 'limit') {
            const [val] = filterArgs;
            limitClause = `LIMIT ${addParam(parseInt(val))}`;
        }
        else if (type === 'single') {
            single = true;
        }
        else if (type === 'count') {
            countType = filterArgs[0] || 'exact';
        }
        else if (type === 'onConflict') {
            const [val] = filterArgs;
            onConflict = String(val || 'id').split(',').map(col => col.trim()).filter(Boolean);
        }
        else if (type === 'ignoreDuplicates') {
            ignoreDuplicates = true;
        }
    }
    const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    if (method === 'select') {
        queryText = `SELECT * FROM "${schemaName}"."${table}" ${whereString} ${orderByClause} ${limitClause}`;
    }
    else if (method === 'insert') {
        const data = args[0];
        const dataRows = Array.isArray(data) ? data : [data];
        if (dataRows.length === 0) {
            return { data: [], count: 0 };
        }
        if (colTypes['id'] === 'uuid') {
            const crypto = require('crypto');
            for (const row of dataRows) {
                if (row['id'] === undefined || row['id'] === null) {
                    row['id'] = crypto.randomUUID();
                }
            }
        }
        const cols = Object.keys(dataRows[0]).filter(c => c in colTypes);
        const colStrings = cols.map(c => `"${c}"`).join(', ');
        const valueStrings = [];
        for (const row of dataRows) {
            const rowVals = [];
            for (const col of cols) {
                let val = row[col];
                const isJsonCol = colTypes[col] === 'json' || colTypes[col] === 'jsonb';
                if (isJsonCol) {
                    rowVals.push(addParam(val === null ? null : JSON.stringify(val)));
                }
                else if (Array.isArray(val)) {
                    rowVals.push(addParam(val));
                }
                else if (val && typeof val === 'object' && !(val instanceof Date)) {
                    rowVals.push(addParam(JSON.stringify(val)));
                }
                else {
                    rowVals.push(addParam(val));
                }
            }
            valueStrings.push(`(${rowVals.join(', ')})`);
        }
        queryText = `INSERT INTO "${schemaName}"."${table}" (${colStrings}) VALUES ${valueStrings.join(', ')} RETURNING *`;
    }
    else if (method === 'upsert') {
        const data = args[0];
        const dataRows = Array.isArray(data) ? data : [data];
        if (dataRows.length === 0) {
            return { data: [], count: 0 };
        }
        if (colTypes['id'] === 'uuid') {
            const crypto = require('crypto');
            for (const row of dataRows) {
                if (row['id'] === undefined || row['id'] === null) {
                    row['id'] = crypto.randomUUID();
                }
            }
        }
        const cols = Object.keys(dataRows[0]).filter(c => c in colTypes);
        const conflictCols = onConflict.filter(c => cols.includes(c) && c in colTypes);
        if (conflictCols.length === 0) {
            throw new Error(`No valid conflict columns for upsert on ${table}`);
        }
        const colStrings = cols.map(c => `"${c}"`).join(', ');
        const valueStrings = [];
        for (const row of dataRows) {
            const rowVals = [];
            for (const col of cols) {
                let val = row[col];
                const isJsonCol = colTypes[col] === 'json' || colTypes[col] === 'jsonb';
                if (isJsonCol) {
                    rowVals.push(addParam(val === null ? null : JSON.stringify(val)));
                }
                else if (Array.isArray(val)) {
                    rowVals.push(addParam(val));
                }
                else if (val && typeof val === 'object' && !(val instanceof Date)) {
                    rowVals.push(addParam(JSON.stringify(val)));
                }
                else {
                    rowVals.push(addParam(val));
                }
            }
            valueStrings.push(`(${rowVals.join(', ')})`);
        }
        const conflictTarget = conflictCols.map(c => `"${c}"`).join(', ');
        const updateCols = cols.filter(c => !conflictCols.includes(c));
        const conflictAction = ignoreDuplicates || updateCols.length === 0
            ? 'DO NOTHING'
            : `DO UPDATE SET ${updateCols.map(c => `"${c}" = EXCLUDED."${c}"`).join(', ')}`;
        queryText = `INSERT INTO "${schemaName}"."${table}" (${colStrings}) VALUES ${valueStrings.join(', ')} ON CONFLICT (${conflictTarget}) ${conflictAction} RETURNING *`;
    }
    else if (method === 'update') {
        const data = args[0];
        const updateClauses = [];
        if (table === 'clubes') {
            console.log('=== UPDATE clubes body:', JSON.stringify(data));
            console.log('=== UPDATE clubes colTypes keys:', Object.keys(colTypes).join(', '));
            console.log('=== modulos_personalizados in colTypes?', 'modulos_personalizados' in colTypes);
        }
        for (const col of Object.keys(data).filter(c => c in colTypes)) {
            let val = data[col];
            const isJsonCol = colTypes[col] === 'json' || colTypes[col] === 'jsonb';
            if (isJsonCol) {
                updateClauses.push(`"${col}" = ${addParam(val === null ? null : JSON.stringify(val))}`);
            }
            else if (Array.isArray(val)) {
                updateClauses.push(`"${col}" = ${addParam(val)}`);
            }
            else if (val && typeof val === 'object' && !(val instanceof Date)) {
                updateClauses.push(`"${col}" = ${addParam(JSON.stringify(val))}`);
            }
            else {
                updateClauses.push(`"${col}" = ${addParam(val)}`);
            }
        }
        if (table === 'clubes') {
            console.log('=== UPDATE clubes updateClauses:', updateClauses.join(', '));
        }
        if (updateClauses.length === 0) {
            if (table === 'clubes')
                console.log('=== UPDATE clubes: NO CLAUSES TO UPDATE!');
            return { data: null, count: 0 };
        }
        queryText = `UPDATE "${schemaName}"."${table}" SET ${updateClauses.join(', ')} ${whereString} RETURNING *`;
    }
    else if (method === 'delete') {
        queryText = `DELETE FROM "${schemaName}"."${table}" ${whereString} RETURNING *`;
    }
    console.log(`Executing SQL: ${queryText} with params:`, queryParams);
    const res = await prisma.$queryRawUnsafe(queryText, ...queryParams);
    // Post-process returned rows to format time fields properly
    if (Array.isArray(res) && res.length > 0) {
        for (const row of res) {
            if (row) {
                for (const [col, colType] of Object.entries(colTypes)) {
                    if (colType === 'time without time zone' || colType === 'time') {
                        if (row[col] !== undefined && row[col] !== null) {
                            row[col] = formatTimeValue(row[col]);
                        }
                    }
                }
            }
        }
    }
    let dataResult = res;
    if (single) {
        dataResult = res.length > 0 ? res[0] : null;
    }
    let totalCount = null;
    if (countType) {
        const countQuery = `SELECT COUNT(*) as count FROM "${schemaName}"."${table}" ${whereString}`;
        const countRes = await prisma.$queryRawUnsafe(countQuery, ...queryParams);
        totalCount = Number(countRes[0]?.count || 0);
    }
    // Hydrate Joins dynamically if select contains nested queries
    if (method === 'select' && args && args.length > 0) {
        const selectStr = args[0];
        if (typeof selectStr === 'string' && selectStr !== '*') {
            const rows = Array.isArray(dataResult) ? dataResult : [dataResult];
            for (const row of rows) {
                if (row) {
                    await hydrateRow(row, schemaName, table, selectStr);
                }
            }
        }
    }
    return { data: dataResult, count: totalCount };
}
// Basic health check
app.get('/health', async (req, res) => {
    try {
        await prisma.$queryRaw `SELECT 1`;
        res.status(200).json({ status: 'ok', database: 'connected' });
    }
    catch (error) {
        console.error('Database connection failed', error);
        res.status(500).json({ status: 'error', database: 'disconnected' });
    }
});
app.get('/dashboard/superadmin-summary', async (req, res) => {
    try {
        const [counts] = await prisma.$queryRawUnsafe(`
      SELECT
        (SELECT COUNT(*)::int FROM public.clubes) AS clubes,
        (SELECT COUNT(*)::int FROM public.perfiles) AS perfiles,
        (SELECT COUNT(*)::int FROM public.equipos) AS equipos,
        (SELECT COUNT(*)::int FROM public.deportistas) AS jugadores,
        (SELECT COUNT(*)::int FROM public.perfiles WHERE rol = 'entrenador') AS entrenadores,
        (SELECT COUNT(*)::int FROM public.perfiles WHERE rol = 'padre') AS padres,
        (SELECT COUNT(*)::int FROM public.perfiles WHERE rol = 'jefatura') AS jefatura,
        (SELECT COUNT(*)::int FROM public.perfiles WHERE rol IN ('escenario_deportivo', 'admin_escenario')) AS "gestoresEscenario"
    `);
        const [finance] = await prisma.$queryRawUnsafe(`
      SELECT
        COALESCE(SUM(CASE WHEN estado = 'pagado' THEN monto ELSE 0 END), 0)::float AS "pagosTotal",
        COALESCE(SUM(CASE WHEN estado IN ('pendiente', 'vencido') THEN monto ELSE 0 END), 0)::float AS "carteraTotal"
      FROM public.cartera
    `);
        const clubFinancials = await prisma.$queryRawUnsafe(`
      SELECT
        c.id,
        c.nombre,
        COALESCE(SUM(CASE WHEN ca.estado = 'pagado' THEN ca.monto ELSE 0 END), 0)::float AS pagado,
        COALESCE(SUM(CASE WHEN ca.estado IN ('pendiente', 'vencido') THEN ca.monto ELSE 0 END), 0)::float AS pendiente
      FROM public.clubes c
      LEFT JOIN public.cartera ca ON ca.club_id = c.id
      GROUP BY c.id, c.nombre
      ORDER BY pagado DESC
    `);
        const [commissionRow] = await prisma.$queryRawUnsafe(`
      WITH club_base AS (
        SELECT c.id, COALESCE(ps.precio, 0)::float AS precio, COALESCE(ps.comision, 0)::float AS comision
        FROM public.clubes c
        LEFT JOIN public.planes_suscripcion ps ON ps.id = c.plan_id
      ),
      paid_counts AS (
        SELECT club_id, COUNT(*)::int AS total
        FROM public.cartera
        WHERE estado = 'pagado'
        GROUP BY club_id
      ),
      reservation_counts AS (
        SELECT COALESCE(e.club_id, d.club_id) AS club_id, COUNT(*)::int AS total
        FROM public.reserva_escenario r
        LEFT JOIN public.equipos e ON e.id = r.equipo_id
        LEFT JOIN public.deportistas d ON d.id = r.deportista_id
        WHERE r.estado = 'confirmada'
        GROUP BY COALESCE(e.club_id, d.club_id)
      )
      SELECT COALESCE(SUM(
        cb.precio + ((COALESCE(pc.total, 0) + COALESCE(rc.total, 0)) * cb.comision)
      ), 0)::float AS "totalComisiones"
      FROM club_base cb
      LEFT JOIN paid_counts pc ON pc.club_id = cb.id
      LEFT JOIN reservation_counts rc ON rc.club_id = cb.id
    `);
        const recentLogs = await prisma.$queryRawUnsafe(`
      SELECT p.*, c.nombre AS club_nombre
      FROM public.perfiles p
      LEFT JOIN public.clubes c ON c.id = p.club_id
      ORDER BY p.created_at DESC
      LIMIT 10
    `);
        res.json({
            stats: {
                clubes: counts?.clubes || 0,
                perfiles: counts?.perfiles || 0,
                equipos: counts?.equipos || 0,
                jugadores: counts?.jugadores || 0,
                entrenadores: counts?.entrenadores || 0,
                padres: counts?.padres || 0,
                jefatura: counts?.jefatura || 0,
                gestoresEscenario: counts?.gestoresEscenario || 0,
                pagosTotal: finance?.pagosTotal || 0,
                carteraTotal: finance?.carteraTotal || 0,
                totalComisiones: commissionRow?.totalComisiones || 0,
            },
            clubFinancials,
            recentLogs: recentLogs.map((row) => ({
                ...row,
                club: row.club_nombre ? { nombre: row.club_nombre } : null,
            })),
        });
    }
    catch (error) {
        console.error('superadmin summary error:', error);
        res.status(500).json({ error: error.message || 'No se pudo cargar el resumen superadmin' });
    }
});
// AUTH SIGNUP
app.post('/auth/v1/signup', async (req, res) => {
    const { email, password, options, data } = req.body;
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    try {
        const existing = await prisma.$queryRawUnsafe('SELECT id FROM auth.users WHERE email = $1 LIMIT 1', email);
        if (existing.length > 0) {
            return res.status(400).json({ error: 'User already exists' });
        }
        const userId = crypto_1.default.randomUUID();
        const hashedPassword = await bcryptjs_1.default.hash(password, 10);
        const now = new Date().toISOString();
        // Supabase JS client sends metadata as `data` at top level, not inside `options`
        const userMetadata = data || options?.data || {};
        await prisma.$executeRawUnsafe(`
      INSERT INTO auth.users (
        id, email, encrypted_password, raw_user_meta_data, raw_app_meta_data, 
        created_at, updated_at, email_confirmed_at, confirmed_at, role, aud
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    `, userId, email, hashedPassword, JSON.stringify(userMetadata), JSON.stringify({ provider: 'email', providers: ['email'] }), now, now, now, now, 'authenticated', 'authenticated');
        // Insert profile (skip if already exists — Supabase trigger may have created it)
        const existingProfile = await prisma.$queryRawUnsafe('SELECT id FROM public.perfiles WHERE id = $1 LIMIT 1', userId);
        if (existingProfile.length === 0) {
            await prisma.$executeRawUnsafe(`
        INSERT INTO public.perfiles (
          id, email, nombre, apellido, documento, rol, club_id, telefono, deportista_id, estado, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6::public.user_role, $7, $8, $9, $10, $11)
      `, userId, email, userMetadata.nombre || userMetadata.nombre_completo || '', userMetadata.apellido || '', userMetadata.documento || '', userMetadata.rol || 'entrenador', userMetadata.club_id || null, userMetadata.telefono || '', userMetadata.deportista_id || null, userMetadata.estado || 'activo', now);
        }
        // Update deportistas tutor info if provided
        if (userMetadata.deportista_id) {
            try {
                await prisma.$executeRawUnsafe(`
          UPDATE public.deportistas SET
            tutor_nombre = COALESCE($1, tutor_nombre),
            tutor_apellidos = COALESCE($2, tutor_apellidos),
            tutor_numero_documento = COALESCE($3, tutor_numero_documento),
            tutor_email = COALESCE($4, tutor_email)
          WHERE id = $5
        `, userMetadata.nombre || '', userMetadata.apellido || '', userMetadata.documento || '', email, userMetadata.deportista_id);
            }
            catch (e) {
                console.error("Error updating deportistas tutor info during signup:", e);
            }
        }
        const access_token = jsonwebtoken_1.default.sign({ sub: userId, email, role: 'authenticated', aud: 'authenticated' }, JWT_SECRET, { expiresIn: '7d' });
        const refresh_token = crypto_1.default.randomUUID();
        await prisma.$executeRawUnsafe(`
      INSERT INTO auth.sessions (
        id, user_id, created_at, updated_at
      ) VALUES ($1, $2, $3, $4)
    `, crypto_1.default.randomUUID(), userId, now, now);
        const responseUser = {
            id: userId,
            aud: 'authenticated',
            role: 'authenticated',
            email,
            email_confirmed_at: now,
            phone: null,
            confirmed_at: now,
            last_sign_in_at: now,
            raw_app_meta_data: { provider: 'email', providers: ['email'] },
            raw_user_meta_data: userMetadata,
            app_metadata: { provider: 'email', providers: ['email'] },
            user_metadata: userMetadata,
            created_at: now,
            updated_at: now
        };
        // Enviar correo de bienvenida/registro
        const clubId = userMetadata.club_id || null;
        if (clubId) {
            try {
                const clubRes = await prisma.$queryRawUnsafe('SELECT nombre FROM public.clubes WHERE id = $1 LIMIT 1', clubId);
                const clubNombre = clubRes.length > 0 ? clubRes[0].nombre : 'Nuestra Plataforma';
                await (0, email_service_1.sendEmail)(prisma, email, 'registro', {
                    nombre: userMetadata.nombre || userMetadata.nombre_completo || 'Usuario',
                    email: email,
                    club: clubNombre
                }, clubId);
            }
            catch (e) {
                console.error("Error enviando correo de bienvenida:", e);
            }
        }
        return res.status(200).json({
            access_token,
            refresh_token,
            expires_in: 604800,
            token_type: 'bearer',
            user: responseUser,
            session: {
                access_token,
                refresh_token,
                expires_in: 604800,
                token_type: 'bearer',
                user: responseUser
            }
        });
    }
    catch (error) {
        console.error('Signup error:', error);
        return res.status(500).json({ error: error.message || 'Signup failed' });
    }
});
app.post('/auth/v1/token', async (req, res) => {
    const grantType = req.query.grant_type || req.body?.grant_type;
    if (grantType === 'password') {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        try {
            const users = await prisma.$queryRawUnsafe('SELECT * FROM auth.users WHERE LOWER(email) = LOWER($1) LIMIT 1', email);
            if (users.length === 0) {
                return res.status(400).json({ error: 'Invalid login credentials' });
            }
            const dbUser = users[0];
            const match = await bcryptjs_1.default.compare(password, dbUser.encrypted_password);
            if (!match) {
                return res.status(400).json({ error: 'Invalid login credentials' });
            }
            const now = new Date().toISOString();
            await prisma.$executeRawUnsafe('UPDATE auth.users SET last_sign_in_at = $1 WHERE id = $2', now, dbUser.id);
            const access_token = jsonwebtoken_1.default.sign({ sub: dbUser.id, email: dbUser.email, role: dbUser.role || 'authenticated', aud: dbUser.aud || 'authenticated' }, JWT_SECRET, { expiresIn: '7d' });
            const refresh_token = crypto_1.default.randomUUID();
            const responseUser = {
                id: dbUser.id,
                aud: dbUser.aud || 'authenticated',
                role: dbUser.role || 'authenticated',
                email: dbUser.email,
                email_confirmed_at: dbUser.email_confirmed_at,
                phone: dbUser.phone,
                confirmed_at: dbUser.confirmed_at,
                last_sign_in_at: now,
                raw_app_meta_data: dbUser.raw_app_meta_data || {},
                raw_user_meta_data: dbUser.raw_user_meta_data || {},
                app_metadata: dbUser.raw_app_meta_data || {},
                user_metadata: dbUser.raw_user_meta_data || {},
                created_at: dbUser.created_at,
                updated_at: dbUser.updated_at
            };
            return res.status(200).json({
                access_token,
                refresh_token,
                expires_in: 604800,
                token_type: 'bearer',
                user: responseUser,
                session: {
                    access_token,
                    refresh_token,
                    expires_in: 604800,
                    token_type: 'bearer',
                    user: responseUser
                }
            });
        }
        catch (error) {
            console.error('Login error:', error);
            return res.status(500).json({ error: 'Login failed' });
        }
    }
    else if (grantType === 'refresh_token') {
        const { refresh_token } = req.body;
        if (!refresh_token) {
            return res.status(400).json({ error: 'Refresh token is required' });
        }
        try {
            const users = await prisma.$queryRawUnsafe('SELECT * FROM auth.users LIMIT 1');
            if (users.length === 0) {
                return res.status(400).json({ error: 'No users found' });
            }
            const dbUser = users[0];
            const now = new Date().toISOString();
            const access_token = jsonwebtoken_1.default.sign({ sub: dbUser.id, email: dbUser.email, role: 'authenticated', aud: 'authenticated' }, JWT_SECRET, { expiresIn: '7d' });
            const responseUser = {
                id: dbUser.id,
                aud: 'authenticated',
                role: 'authenticated',
                email: dbUser.email,
                email_confirmed_at: dbUser.email_confirmed_at,
                phone: dbUser.phone,
                confirmed_at: dbUser.confirmed_at,
                last_sign_in_at: now,
                raw_app_meta_data: dbUser.raw_app_meta_data || {},
                raw_user_meta_data: dbUser.raw_user_meta_data || {},
                created_at: dbUser.created_at,
                updated_at: dbUser.updated_at
            };
            return res.status(200).json({
                access_token,
                refresh_token: crypto_1.default.randomUUID(),
                expires_in: 604800,
                token_type: 'bearer',
                user: responseUser,
                session: {
                    access_token,
                    refresh_token: crypto_1.default.randomUUID(),
                    expires_in: 604800,
                    token_type: 'bearer',
                    user: responseUser
                }
            });
        }
        catch (error) {
            return res.status(500).json({ error: 'Token refresh failed' });
        }
    }
    else {
        return res.status(400).json({ error: 'Unsupported grant type' });
    }
});
// GET AUTH USER
app.get('/auth/v1/user', async (req, res) => {
    const user = req.user;
    if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
        const users = await prisma.$queryRawUnsafe('SELECT * FROM auth.users WHERE id = $1 LIMIT 1', user.sub);
        if (users.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }
        const dbUser = users[0];
        return res.status(200).json({
            id: dbUser.id,
            aud: dbUser.aud,
            role: dbUser.role,
            email: dbUser.email,
            email_confirmed_at: dbUser.email_confirmed_at,
            phone: dbUser.phone,
            confirmed_at: dbUser.confirmed_at,
            last_sign_in_at: dbUser.last_sign_in_at,
            raw_app_meta_data: dbUser.raw_app_meta_data,
            raw_user_meta_data: dbUser.raw_user_meta_data,
            app_metadata: dbUser.raw_app_meta_data,
            user_metadata: dbUser.raw_user_meta_data,
            created_at: dbUser.created_at,
            updated_at: dbUser.updated_at
        });
    }
    catch (error) {
        console.error('Error fetching user:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});
// AUTH LOGOUT
app.post('/auth/v1/logout', (req, res) => {
    return res.status(200).json({});
});
// AUTH RECOVER PASSWORD (Send Email)
app.post('/auth/v1/recover', async (req, res) => {
    const { email } = req.body;
    if (!email)
        return res.status(400).json({ error: 'Email is required' });
    try {
        const users = await prisma.$queryRawUnsafe('SELECT id, raw_user_meta_data FROM auth.users WHERE email = $1 LIMIT 1', email);
        if (users.length > 0) {
            const user = users[0];
            const meta = user.raw_user_meta_data || {};
            const nombre = meta.nombre || meta.nombre_completo || 'Usuario';
            const clubId = meta.club_id || null;
            const resetLink = `https://fichaje.pro/reset-password?email=${encodeURIComponent(email)}`;
            try {
                let clubNombre = 'Club';
                if (clubId) {
                    const clubRes = await prisma.$queryRawUnsafe('SELECT nombre FROM public.clubes WHERE id = $1 LIMIT 1', clubId);
                    if (clubRes.length > 0)
                        clubNombre = clubRes[0].nombre;
                }
                await (0, email_service_1.sendEmail)(prisma, email, 'recuperacion', {
                    nombre: nombre,
                    link_recuperacion: resetLink,
                    club: clubNombre
                }, clubId || undefined);
            }
            catch (e) {
                console.error("Error enviando correo de recuperación:", e);
            }
        }
        // Siempre retornamos 200 aunque el correo no exista, por seguridad
        return res.status(200).json({ message: 'If the email exists, a recovery link was sent.' });
    }
    catch (error) {
        console.error('Recover error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});
// REST V1 RPC ENDPOINT
app.post('/rest/v1/rpc/:functionName', async (req, res) => {
    const { functionName } = req.params;
    console.log(`[RPC] Calling function "${functionName}" with body:`, req.body);
    try {
        const keys = Object.keys(req.body || {});
        const params = [];
        // Construct named arguments list like: p_club_nombre => $1, p_pais => $2
        const argStrings = keys.map((key, idx) => {
            params.push(req.body[key]);
            return `"${key}" => $${idx + 1}`;
        }).join(', ');
        const sql = `SELECT * FROM public."${functionName}"(${argStrings})`;
        console.log(`Executing RPC SQL: ${sql} with params:`, params);
        const queryResult = await prisma.$queryRawUnsafe(sql, ...params);
        console.log('RPC Query result:', queryResult);
        // Format output:
        // If the function returns a single row with a single column matching the functionName, 
        // we return the value of that column directly (handles scalar, composite, json returns).
        if (Array.isArray(queryResult) &&
            queryResult.length === 1 &&
            Object.keys(queryResult[0]).length === 1 &&
            queryResult[0][functionName] !== undefined) {
            return res.status(200).json(queryResult[0][functionName]);
        }
        // Otherwise return the full result
        return res.status(200).json(queryResult);
    }
    catch (error) {
        console.error(`Error in /rest/v1/rpc/${functionName}:`, error);
        return res.status(400).json({
            message: error.message || 'Database RPC error',
            details: error.details || error
        });
    }
});
// REST V1 POSTGREST ENDPOINT
app.all('/rest/v1/:table', async (req, res) => {
    const { table } = req.params;
    const method = req.method.toLowerCase();
    const preferHeader = req.headers['prefer'] || '';
    const actionMap = {
        get: 'select',
        head: 'select',
        post: String(preferHeader).includes('resolution=') ? 'upsert' : 'insert',
        patch: 'update',
        delete: 'delete'
    };
    const isHead = method === 'head';
    const action = actionMap[method];
    if (!action) {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
    const filters = [];
    let selectArgs = ['*'];
    // Collect raw query entries, handling both single values and arrays (same key repeated)
    const rawEntries = [];
    for (const [key, value] of Object.entries(req.query)) {
        if (value === undefined || value === null)
            continue;
        if (Array.isArray(value)) {
            for (const v of value) {
                if (v !== undefined && v !== null) {
                    rawEntries.push([key, String(v)]);
                }
            }
        }
        else {
            rawEntries.push([key, String(value)]);
        }
    }
    for (const [key, valStr] of rawEntries) {
        if (key === 'select') {
            selectArgs = [valStr];
            continue;
        }
        if (key === 'order') {
            const parts = valStr.split('.');
            const col = parts[0];
            const ascending = parts[1] !== 'desc';
            filters.push({ type: 'order', args: [col, { ascending }] });
            continue;
        }
        if (key === 'limit') {
            filters.push({ type: 'limit', args: [parseInt(valStr)] });
            continue;
        }
        if (key === 'on_conflict') {
            filters.push({ type: 'onConflict', args: [valStr] });
            continue;
        }
        if (key === 'or') {
            const inner = valStr.substring(1, valStr.length - 1);
            const conditions = inner.split(',');
            const parsedConditions = [];
            for (const cond of conditions) {
                const parts = cond.split('.');
                if (parts.length >= 3) {
                    const col = parts[0];
                    const op = parts[1];
                    const val = parts.slice(2).join('.');
                    parsedConditions.push({ col, op, val });
                }
            }
            if (parsedConditions.length > 0) {
                filters.push({ type: 'or', args: [parsedConditions] });
            }
            continue;
        }
        const dotIdx = valStr.indexOf('.');
        if (dotIdx !== -1) {
            const op = valStr.substring(0, dotIdx);
            const val = valStr.substring(dotIdx + 1);
            if (op === 'eq') {
                filters.push({ type: 'eq', args: [key, val === 'null' ? null : val] });
            }
            else if (op === 'neq') {
                filters.push({ type: 'neq', args: [key, val === 'null' ? null : val] });
            }
            else if (op === 'gt') {
                filters.push({ type: 'gt', args: [key, val] });
            }
            else if (op === 'gte') {
                filters.push({ type: 'gte', args: [key, val] });
            }
            else if (op === 'lt') {
                filters.push({ type: 'lt', args: [key, val] });
            }
            else if (op === 'lte') {
                filters.push({ type: 'lte', args: [key, val] });
            }
            else if (op === 'like') {
                filters.push({ type: 'like', args: [key, val] });
            }
            else if (op === 'ilike') {
                filters.push({ type: 'ilike', args: [key, val] });
            }
            else if (op === 'is') {
                if (val === 'null') {
                    filters.push({ type: 'is', args: [key, null] });
                }
                else if (val === 'true') {
                    filters.push({ type: 'is', args: [key, true] });
                }
                else if (val === 'false') {
                    filters.push({ type: 'is', args: [key, false] });
                }
                else {
                    filters.push({ type: 'is', args: [key, val] });
                }
            }
            else if (op === 'in') {
                const cleanVal = val.replace(/^\((.*)\)$/, '$1');
                const vals = cleanVal.split(',').map(v => {
                    let trimmed = v.trim();
                    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
                        return trimmed.substring(1, trimmed.length - 1);
                    }
                    return trimmed;
                });
                filters.push({ type: 'in', args: [key, vals] });
            }
        }
    }
    const acceptHeader = req.headers['accept'] || '';
    if (String(acceptHeader).includes('vnd.pgrst.object+json')) {
        filters.push({ type: 'single', args: [] });
    }
    if (String(preferHeader).includes('count=')) {
        const countType = String(preferHeader).includes('count=exact') ? 'exact' : 'planned';
        filters.push({ type: 'count', args: [countType] });
    }
    if (String(preferHeader).includes('resolution=ignore-duplicates')) {
        filters.push({ type: 'ignoreDuplicates', args: [] });
    }
    try {
        let bodyArgs = [];
        if (action === 'insert' || action === 'update' || action === 'upsert') {
            bodyArgs = [req.body];
        }
        else {
            bodyArgs = selectArgs;
        }
        const result = await executeQuery(table, action, bodyArgs, filters);
        if (result.count !== null) {
            res.setHeader('Content-Range', `0-${Array.isArray(result.data) ? result.data.length : 1}/${result.count}`);
        }
        const statusCode = action === 'insert' ? 201 : 200;
        if (isHead) {
            return res.status(statusCode).end();
        }
        if (acceptHeader.includes('vnd.pgrst.object+json') && result.data === null) {
            return res.status(404).json({ error: 'JSON object requested, but 0 rows were returned' });
        }
        return res.status(statusCode).json(result.data);
    }
    catch (error) {
        console.error(`Error in /rest/v1/${table}:`, error);
        return res.status(400).json({
            message: error.message || 'Database query error',
            details: error.details || error
        });
    }
});
// SEND NOTIFICATION EMAIL
app.post('/api/notifications/send', async (req, res) => {
    const { to, tipo, variables, club_id } = req.body;
    if (!to || !tipo || !club_id) {
        return res.status(400).json({ error: 'Faltan campos requeridos: to, tipo, club_id' });
    }
    try {
        const result = await (0, email_service_1.sendNotificationEmail)(prisma, to, tipo, variables || {}, club_id);
        if (result) {
            return res.status(200).json({ success: true, message: 'Notificación enviada' });
        }
        else {
            return res.status(400).json({ success: false, message: 'No se pudo enviar la notificación' });
        }
    }
    catch (error) {
        console.error('Error sending notification:', error);
        return res.status(500).json({ error: error.message || 'Error interno' });
    }
});
// SEND WELCOME EMAIL (registration template) — called after user creation from Club panel
app.post('/api/notifications/welcome', async (req, res) => {
    const { to, nombre, club_id } = req.body;
    if (!to || !nombre || !club_id) {
        return res.status(400).json({ error: 'Faltan campos requeridos: to, nombre, club_id' });
    }
    try {
        const clubRes = await prisma.$queryRawUnsafe('SELECT nombre FROM public.clubes WHERE id = $1 LIMIT 1', club_id);
        const clubNombre = clubRes.length > 0 ? clubRes[0].nombre : 'Club';
        const result = await (0, email_service_1.sendEmail)(prisma, to, 'registro', {
            nombre,
            email: to,
            club: clubNombre
        }, club_id);
        if (result) {
            return res.status(200).json({ success: true, message: 'Correo de bienvenida enviado' });
        }
        else {
            return res.status(400).json({ success: false, message: 'No se pudo enviar el correo de bienvenida' });
        }
    }
    catch (error) {
        console.error('Error sending welcome email:', error);
        return res.status(500).json({ error: error.message || 'Error interno' });
    }
});
// AUTOMATED MONTHLY PORTFOLIO NOTIFICATIONS ON THE 5TH
async function runMonthlyCarteraNotifications() {
    console.log("Checking monthly cartera notifications (on the 5th of each month)...");
    try {
        const charges = await prisma.$queryRawUnsafe(`SELECT c.id, c.club_id, c.deportista_id, c.monto, c.titulo, c.last_notified_at, cl.moneda
       FROM public.cartera c
       JOIN public.clubes cl ON cl.id = c.club_id
       WHERE c.estado IN ('pendiente', 'vencido')`);
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        for (const charge of charges) {
            if (charge.last_notified_at) {
                const lastNotified = new Date(charge.last_notified_at);
                if (lastNotified.getMonth() === currentMonth && lastNotified.getFullYear() === currentYear) {
                    continue; // Already notified this month
                }
            }
            const athletes = await prisma.$queryRawUnsafe(`SELECT id, nombre_completo, apellidos, email_deportista 
         FROM public.deportistas 
         WHERE id = $1 LIMIT 1`, charge.deportista_id);
            if (!athletes || athletes.length === 0)
                continue;
            const athlete = athletes[0];
            const athleteName = `${athlete.nombre_completo || ''} ${athlete.apellidos || ''}`.trim();
            const parents = await prisma.$queryRawUnsafe(`SELECT id, nombre, email 
         FROM public.perfiles 
         WHERE deportista_id = $1 AND rol = 'padre' LIMIT 1`, charge.deportista_id);
            const currency = charge.moneda ? charge.moneda.split(' ')[0] : 'COP';
            const formattedMonto = new Intl.NumberFormat('es-CO', {
                style: 'currency',
                currency,
                minimumFractionDigits: 0
            }).format(Number(charge.monto));
            if (athlete.email_deportista) {
                try {
                    await (0, email_service_1.sendNotificationEmail)(prisma, athlete.email_deportista, 'cartera', { nombre: athleteName, monto: formattedMonto }, charge.club_id);
                }
                catch (e) {
                    console.error(`Error notifying athlete ${athlete.email_deportista}:`, e);
                }
            }
            if (parents && parents.length > 0) {
                const parent = parents[0];
                if (parent.email) {
                    try {
                        await (0, email_service_1.sendNotificationEmail)(prisma, parent.email, 'cartera', { nombre: parent.nombre || athleteName, monto: formattedMonto }, charge.club_id);
                    }
                    catch (e) {
                        console.error(`Error notifying parent ${parent.email}:`, e);
                    }
                }
            }
            await prisma.$executeRawUnsafe(`UPDATE public.cartera SET last_notified_at = NOW() WHERE id = $1`, charge.id);
        }
    }
    catch (error) {
        console.error("Error running monthly cartera notifications:", error);
    }
}
// Check every hour
let lastRunDayString = "";
setInterval(() => {
    const today = new Date();
    const dayOfMonth = today.getDate();
    const dateStr = today.toISOString().split('T')[0];
    if (dayOfMonth === 5 && lastRunDayString !== dateStr) {
        lastRunDayString = dateStr;
        runMonthlyCarteraNotifications();
    }
}, 60 * 60 * 1000); // 1 hour
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    app.listen(port, () => {
        console.log(`🚀 Fichaje Backend running on port ${port}`);
    });
}
exports.default = app;
