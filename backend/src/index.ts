import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma';
import { sendEmail, sendNotificationEmail } from './services/email.service';

console.log("DATABASE_URL in backend:", process.env.DATABASE_URL);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function initializeStorageTable() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS public.storage_files (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket TEXT NOT NULL,
        path TEXT NOT NULL,
        content TEXT NOT NULL,
        mime_type TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        CONSTRAINT bucket_path_unique UNIQUE (bucket, path)
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS storage_files_bucket_path_idx ON public.storage_files (bucket, path);
    `);
    console.log('✅ Storage database table initialized');
  } catch (err) {
    console.error('❌ Failed to initialize storage database table:', err);
  }
}
initializeStorageTable();


const app = express();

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

app.use(cors({
  origin: '*',
  methods: '*',
  allowedHeaders: '*',
  exposedHeaders: ['Content-Range']
}));

// Local file storage (replaces Supabase Storage)
const UPLOADS_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'uploads')
  : path.resolve(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function safePath(bucket: string, filePath: string): string | null {
  const clean = path.normalize(filePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const full = path.resolve(UPLOADS_DIR, bucket, clean);
  const base = path.resolve(UPLOADS_DIR, bucket);
  if (!full.startsWith(base)) return null;
  return full;
}

/** Extract file body from multipart/form-data or return raw body */
function extractFileBody(contentType: string | undefined, body: Buffer): Buffer {
  if (!contentType || !contentType.includes('multipart/form-data')) return body;
  const boundaryMatch = contentType.match(/boundary=([^;\s]+)/);
  if (!boundaryMatch) return body;

  const boundaryStr = `--${boundaryMatch[1]}`;
  const boundaryBuf = Buffer.from(boundaryStr);
  const crlf = Buffer.from('\r\n');
  const doubleCrlf = Buffer.from('\r\n\r\n');

  let pos = 0;
  let bestPart: any = Buffer.alloc(0);

  while (pos < body.length) {
    const boundaryStart = body.indexOf(boundaryBuf, pos);
    if (boundaryStart === -1) break;
    const afterBoundary = boundaryStart + boundaryBuf.length;

    // Check if this is the closing boundary (ends with --)
    if (afterBoundary + 1 < body.length && body[afterBoundary] === 45 && body[afterBoundary + 1] === 45) break;

    let eol = body.indexOf(Buffer.from('\n'), afterBoundary);
    if (eol === -1) break;
    const partStart = eol + 1;

    let headersEnd = body.indexOf(doubleCrlf, partStart);
    if (headersEnd === -1) break;
    const dataStart = headersEnd + 4;

    const nextBoundary = body.indexOf(boundaryBuf, dataStart);
    if (nextBoundary === -1) break;

    let dataEnd = nextBoundary;
    if (dataEnd >= 2 && body[dataEnd - 2] === 13 && body[dataEnd - 1] === 10) dataEnd -= 2;
    if (dataEnd >= 1 && body[dataEnd - 1] === 10) dataEnd -= 1;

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
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  await new Promise<void>(resolve => req.on('end', resolve));
  const rawBody = chunks.length > 0 ? Buffer.concat(chunks) : Buffer.alloc(0);
  const fileBody = extractFileBody(req.headers['content-type'], rawBody);

  try {
    // POST /storage/v1/object/list/:bucket — list objects
    if (parts[0] === 'object' && parts[1] === 'list' && method === 'POST') {
      const bucket = parts[2];
      try {
        const rows = await prisma.$queryRawUnsafe<any[]>(`
          SELECT path, created_at, OCTET_LENGTH(DECODE(content, 'base64')) as size
          FROM public.storage_files
          WHERE bucket = $1
        `, bucket);
        
        const result = rows.map((row: any) => ({
          name: row.path,
          id: crypto.randomUUID(),
          updated_at: row.created_at,
          created_at: row.created_at,
          last_accessed_at: row.created_at,
          metadata: { size: Number(row.size), mimetype: 'application/octet-stream' },
        }));
        return res.json(result);
      } catch (dbErr) {
        console.warn('[local storage] DB list query failed, falling back to FS:', dbErr);
        const dir = path.resolve(UPLOADS_DIR, bucket);
        if (!fs.existsSync(dir)) return res.json([]);
        const files = fs.readdirSync(dir, { recursive: true }).filter(f => fs.statSync(path.join(dir, f.toString())).isFile());
        const result = files.map((f: any) => {
          const stat = fs.statSync(path.join(dir, f.toString()));
          return {
            name: f.toString(),
            id: crypto.randomUUID(),
            updated_at: stat.mtime.toISOString(),
            created_at: stat.birthtime.toISOString(),
            last_accessed_at: stat.atime.toISOString(),
            metadata: { size: stat.size, mimetype: 'application/octet-stream' },
          };
        });
        return res.json(result);
      }
    }

    // GET /storage/v1/object/public/:bucket/:path — serve public file
    if (parts[0] === 'object' && parts[1] === 'public' && (method === 'GET' || method === 'HEAD')) {
      const bucket = parts[2];
      const fileRelPath = parts.slice(3).join('/');

      try {
        const rows = await prisma.$queryRawUnsafe<any[]>(`
          SELECT content, mime_type FROM public.storage_files
          WHERE bucket = $1 AND path = $2
          LIMIT 1
        `, bucket, fileRelPath);

        if (rows.length > 0) {
          const fileData = Buffer.from(rows[0].content, 'base64');
          res.setHeader('Content-Type', rows[0].mime_type || 'application/octet-stream');
          res.setHeader('Content-Length', fileData.length);
          if (method === 'HEAD') {
            return res.status(200).end();
          }
          return res.end(fileData);
        }
      } catch (dbErr) {
        console.warn('[local storage] DB public read query failed:', dbErr);
      }

      // Fallback to local FS
      const full = safePath(bucket, fileRelPath);
      if (!full || !fs.existsSync(full)) return res.status(404).json({ error: 'File not found' });
      return res.sendFile(full);
    }

    // GET /storage/v1/bucket/:id — bucket info
    if (parts[0] === 'bucket' && method === 'GET') {
      const bucketId = parts[1];
      // Always treat requesting bucket as existing and public
      return res.json({ id: bucketId, name: bucketId, public: true });
    }

    // POST or PUT /storage/v1/object/:bucket/:path — upload file
    if (parts[0] === 'object' && !parts[1]?.startsWith('public') && !parts[1]?.startsWith('list') && (method === 'POST' || method === 'PUT')) {
      const bucket = parts[1];
      const fileRelPath = parts.slice(2).join('/');

      const contentBase64 = fileBody.toString('base64');
      const contentType = req.headers['content-type'] || 'application/octet-stream';

      // Save to database
      await prisma.$executeRawUnsafe(`
        INSERT INTO public.storage_files (bucket, path, content, mime_type)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (bucket, path)
        DO UPDATE SET content = $3, mime_type = $4, created_at = NOW()
      `, bucket, fileRelPath, contentBase64, contentType);

      // Try local FS backup
      try {
        const full = safePath(bucket, fileRelPath);
        if (full) {
          const dir = path.dirname(full);
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(full, fileBody);
        }
      } catch (fsErr) {
        console.warn('[local storage] local backup file write failed:', fsErr);
      }

      const fileId = crypto.randomUUID();
      return res.status(200).json({ Key: `${bucket}/${fileRelPath}`, Id: fileId });
    }

    // DELETE /storage/v1/object/:bucket/:path — delete file
    if (parts[0] === 'object' && method === 'DELETE') {
      const bucket = parts[1];
      const fileRelPath = parts.slice(2).join('/');

      // Delete from database
      await prisma.$executeRawUnsafe(`
        DELETE FROM public.storage_files
        WHERE bucket = $1 AND path = $2
      `, bucket, fileRelPath);

      // Try local FS delete
      try {
        const full = safePath(bucket, fileRelPath);
        if (full && fs.existsSync(full)) {
          fs.unlinkSync(full);
        }
      } catch (fsErr) {
        console.warn('[local storage] local file delete failed:', fsErr);
      }

      return res.status(200).json({ message: 'Deleted' });
    }

    return res.status(404).json({ error: 'Not found', path: req.path });
  } catch (err: any) {
    console.error('[local storage] error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.use(express.json());

// Log incoming requests
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

interface DecodedToken {
  sub: string;
  email: string;
  role?: string;
  aud?: string;
}

// Decode Auth Header
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as DecodedToken;
      (req as any).user = decoded;
    } catch (err) {
      console.warn('Invalid token provided:', err);
    }
  }
  next();
});

function parseSelectString(selectStr: string): string[] {
  const parts: string[] = [];
  let current = '';
  let parenDepth = 0;
  for (let i = 0; i < selectStr.length; i++) {
    const char = selectStr[i];
    if (char === '(') {
      parenDepth++;
      current += char;
    } else if (char === ')') {
      parenDepth--;
      current += char;
    } else if (char === ',' && parenDepth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) {
    parts.push(current.trim());
  }
  return parts;
}

async function hydrateRelation(row: any, fieldName: string, selectFields: string, aliasName: string | undefined, fks: any[], reverseFks: any[], schemaName: string) {
  // Support explicit FK syntax: table!fk_name
  let explicitFkName: string | undefined;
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
  const fk = sortedFks.find(f => 
    (explicitFkName && f.constraint_name === explicitFkName) ||
    f.foreign_table === baseFieldName || 
    f.column_name === baseFieldName || 
    f.column_name === `${baseFieldName}_id`
  );
  if (fk) {
    const localValue = row[fk.column_name];
    if (localValue) {
      const joinQuery = `SELECT * FROM "${fk.foreign_schema}"."${fk.foreign_table}" WHERE "${fk.foreign_col}" = $1 LIMIT 1`;
      const joinRes = await prisma.$queryRawUnsafe<any[]>(joinQuery, localValue);
      let val = joinRes.length > 0 ? joinRes[0] : null;
      if (val) {
        for (const key of Object.keys(val)) {
          val[key] = convertNumericObject(val[key]);
        }
      }
      if (val && selectFields !== '*') {
        await hydrateRow(val, fk.foreign_schema, fk.foreign_table, selectFields);
      }
      row[aliasName || baseFieldName] = val;
    } else {
      row[aliasName || baseFieldName] = null;
    }
  } else {
    const revFk = reverseFks.find(r => r.foreign_table_name === baseFieldName);
    if (revFk) {
      const localValue = row['id'];
      if (localValue) {
        const joinQuery = `SELECT * FROM "${revFk.foreign_schema}"."${revFk.foreign_table_name}" WHERE "${revFk.foreign_column_name}" = $1`;
        const joinRes = await prisma.$queryRawUnsafe<any[]>(joinQuery, localValue);
        
        for (let i = 0; i < joinRes.length; i++) {
          for (const key of Object.keys(joinRes[i])) {
            joinRes[i][key] = convertNumericObject(joinRes[i][key]);
          }
        }
        
        const isOneToOne = (baseFieldName === 'perfiles' || baseFieldName === 'users');
        if (selectFields !== '*') {
          for (let i = 0; i < joinRes.length; i++) {
            await hydrateRow(joinRes[i], revFk.foreign_schema, revFk.foreign_table_name, selectFields);
          }
        }
        row[aliasName || baseFieldName] = isOneToOne ? (joinRes.length > 0 ? joinRes[0] : null) : joinRes;
      } else {
        row[aliasName || baseFieldName] = [];
      }
    }
  }
}

async function hydrateRows(rows: any[], schemaName: string, tableName: string, selectStr: string) {
  if (!rows || rows.length === 0 || selectStr === '*') return;

  const parsedParts = parseSelectString(selectStr);
  const joinsToHydrate: { fieldName: string, selectFields: string, aliasName?: string }[] = [];

  for (const part of parsedParts) {
    const firstParen = part.indexOf('(');
    if (firstParen !== -1 && part.endsWith(')')) {
      const relationPart = part.substring(0, firstParen);
      const selectFields = part.substring(firstParen + 1, part.length - 1);
      let aliasName: string | undefined;
      let relationName = relationPart;
      const colonIdx = relationPart.indexOf(':');
      if (colonIdx !== -1) {
        aliasName = relationPart.substring(0, colonIdx);
        relationName = relationPart.substring(colonIdx + 1);
      }
      joinsToHydrate.push({ fieldName: relationName, selectFields, aliasName });
    }
  }

  if (joinsToHydrate.length === 0) return;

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
  const fks = await prisma.$queryRawUnsafe<any[]>(fkQuery, schemaName, tableName);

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
  const reverseFks = await prisma.$queryRawUnsafe<any[]>(reverseFkQuery, schemaName, tableName);

  for (const join of joinsToHydrate) {
    await hydrateRelationBatch(rows, join.fieldName, join.selectFields, join.aliasName, fks, reverseFks, schemaName);
  }
}

async function hydrateRelationBatch(rows: any[], fieldName: string, selectFields: string, aliasName: string | undefined, fks: any[], reverseFks: any[], schemaName: string) {
  let explicitFkName: string | undefined;
  let baseFieldName = fieldName;
  const bangIdx = fieldName.indexOf('!');
  if (bangIdx !== -1) {
    explicitFkName = fieldName.substring(bangIdx + 1);
    baseFieldName = fieldName.substring(0, bangIdx);
  }

  const sortedFks = [...fks].sort((a, b) => {
    const singular = baseFieldName.replace(/es$/, '').replace(/s$/, '');
    const expectedCol = singular + '_id';
    const aScore = a.column_name === expectedCol ? 2 : a.column_name.startsWith(singular + '_id') ? 1 : 0;
    const bScore = b.column_name === expectedCol ? 2 : b.column_name.startsWith(singular + '_id') ? 1 : 0;
    return bScore - aScore;
  });
  const fk = sortedFks.find(f =>
    (explicitFkName && f.constraint_name === explicitFkName) ||
    f.foreign_table === baseFieldName ||
    f.column_name === baseFieldName ||
    f.column_name === `${baseFieldName}_id`
  );

  if (fk) {
    const localValues: any[] = [];
    for (const row of rows) {
      const val = row[fk.column_name];
      if (val !== null && val !== undefined) localValues.push(val);
    }
    if (localValues.length === 0) {
      for (const row of rows) row[aliasName || baseFieldName] = null;
      return;
    }
    const placeholders = localValues.map((_, i) => `$${i + 1}`).join(', ');
    const joinQuery = `SELECT * FROM "${fk.foreign_schema}"."${fk.foreign_table}" WHERE "${fk.foreign_col}" IN (${placeholders})`;
    const joinRes = await prisma.$queryRawUnsafe<any[]>(joinQuery, ...localValues);

    const joinMap: Record<string, any> = {};
    for (const jr of joinRes) {
      const key = String(jr[fk.foreign_col]);
      for (const k of Object.keys(jr)) {
        jr[k] = convertNumericObject(jr[k]);
      }
      if (selectFields !== '*') {
        await hydrateRow(jr, fk.foreign_schema, fk.foreign_table, selectFields);
      }
      joinMap[key] = jr;
    }
    for (const row of rows) {
      const key = row[fk.column_name];
      row[aliasName || baseFieldName] = key !== null && key !== undefined && String(key) in joinMap ? joinMap[String(key)] : null;
    }
  } else {
    const revFk = reverseFks.find(r => r.foreign_table_name === baseFieldName);
    if (revFk) {
      const ids: any[] = [];
      for (const row of rows) {
        if (row['id'] !== null && row['id'] !== undefined) ids.push(row['id']);
      }
      if (ids.length === 0) {
        for (const row of rows) row[aliasName || baseFieldName] = [];
        return;
      }
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
      const joinQuery = `SELECT * FROM "${revFk.foreign_schema}"."${revFk.foreign_table_name}" WHERE "${revFk.foreign_column_name}" IN (${placeholders})`;
      const joinRes = await prisma.$queryRawUnsafe<any[]>(joinQuery, ...ids);

      for (const jr of joinRes) {
        for (const k of Object.keys(jr)) {
          jr[k] = convertNumericObject(jr[k]);
        }
        if (selectFields !== '*') {
          await hydrateRow(jr, revFk.foreign_schema, revFk.foreign_table_name, selectFields);
        }
      }
      const groupMap: Record<string, any[]> = {};
      for (const jr of joinRes) {
        const key = String(jr[revFk.foreign_column_name]);
        if (!groupMap[key]) groupMap[key] = [];
        groupMap[key].push(jr);
      }
      const isOneToOne = (baseFieldName === 'perfiles' || baseFieldName === 'users');
      for (const row of rows) {
        const key = row['id'];
        row[aliasName || baseFieldName] = key !== null && key !== undefined && String(key) in groupMap
          ? (isOneToOne ? groupMap[String(key)][0] : groupMap[String(key)])
          : (isOneToOne ? null : []);
      }
    }
  }
}

async function hydrateRow(row: any, schemaName: string, tableName: string, selectStr: string) {
  if (!row || selectStr === '*') return;
  
  const parsedParts = parseSelectString(selectStr);
  const joinsToHydrate: { fieldName: string, selectFields: string, aliasName?: string }[] = [];
  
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
    const fks = await prisma.$queryRawUnsafe<any[]>(fkQuery, schemaName, tableName);
    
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
    const reverseFks = await prisma.$queryRawUnsafe<any[]>(reverseFkQuery, schemaName, tableName);

    for (const join of joinsToHydrate) {
      await hydrateRelation(row, join.fieldName, join.selectFields, join.aliasName, fks, reverseFks, schemaName);
    }
  }
}

function convertNumericObject(val: any): any {
  if (!val || typeof val !== 'object') return val;
  if ('s' in val && 'e' in val && 'd' in val && Array.isArray(val.d)) {
    if (val.s === 0) return NaN;
    let str = String(val.d[0]);
    for (let i = 1; i < val.d.length; i++) {
      str += String(val.d[i]).padStart(7, '0');
    }
    const decimalPos = val.e - str.length + 1;
    const num = Number(str) * 10 ** decimalPos;
    return val.s === -1 ? -num : num;
  }
  return val;
}

function formatTimeValue(val: any): any {
  if (val === null || val === undefined) return val;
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
const tableColumnTypesCache: Record<string, { types: Record<string, string>; ts: number }> = {};
const CACHE_TTL_MS = 60_000;

async function getTableColumnTypes(schemaName: string, tableName: string): Promise<Record<string, string>> {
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
    const res = await prisma.$queryRawUnsafe<{ column_name: string; data_type: string }[]>(query, schemaName, tableName);
    const types: Record<string, string> = {};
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
  } catch (err) {
    console.error(`Error fetching column types for ${cacheKey}:`, err);
    return {};
  }
}

// Dynamic query executer
async function executeQuery(table: string, method: string, args: any[], filters: any[]) {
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
  const queryParams: any[] = [];
  
  const addParam = (val: any) => {
    queryParams.push(val);
    return `$${queryParams.length}`;
  };

  const whereClauses: string[] = [];
  let orderByClause = '';
  let limitClause = '';
  let single = false;
  let countType: string | null = null;

  for (const filter of filters) {
    const { type, args: filterArgs } = filter;
    
    if (type === 'eq') {
      const [col, val] = filterArgs;
      if (val === null) {
        whereClauses.push(`"${col}" IS NULL`);
      } else {
        whereClauses.push(`"${col}" = ${addParam(val)}`);
      }
    } else if (type === 'neq') {
      const [col, val] = filterArgs;
      if (val === null) {
        whereClauses.push(`"${col}" IS NOT NULL`);
      } else {
        whereClauses.push(`"${col}" != ${addParam(val)}`);
      }
    } else if (type === 'gt') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" > ${addParam(val)}`);
    } else if (type === 'gte') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" >= ${addParam(val)}`);
    } else if (type === 'lt') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" < ${addParam(val)}`);
    } else if (type === 'lte') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" <= ${addParam(val)}`);
    } else if (type === 'like') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" LIKE ${addParam(val)}`);
    } else if (type === 'ilike') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" ILIKE ${addParam(val)}`);
    } else if (type === 'is') {
      const [col, val] = filterArgs;
      if (val === null) {
        whereClauses.push(`"${col}" IS NULL`);
      } else if (val === false) {
        whereClauses.push(`"${col}" IS NOT TRUE`);
      } else if (val === true) {
        whereClauses.push(`"${col}" IS TRUE`);
      } else {
        whereClauses.push(`"${col}" IS ${val}`);
      }
    } else if (type === 'in') {
      const [col, vals] = filterArgs;
      if (Array.isArray(vals) && vals.length > 0) {
        const placeholders = vals.map(v => addParam(v)).join(', ');
        whereClauses.push(`"${col}" IN (${placeholders})`);
      } else {
        whereClauses.push('1 = 0');
      }
    } else if (type === 'contains') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" @> ${addParam(val)}`);
    } else if (type === 'containedBy') {
      const [col, val] = filterArgs;
      whereClauses.push(`"${col}" <@ ${addParam(val)}`);
    } else if (type === 'or') {
      const [parsedConditions] = filterArgs;
      if (Array.isArray(parsedConditions) && parsedConditions.length > 0) {
        const clauses: string[] = [];
        for (const cond of parsedConditions) {
          const { col, op, val } = cond;
          if (op === 'eq') {
            if (val === 'null') {
              clauses.push(`"${col}" IS NULL`);
            } else {
              clauses.push(`"${col}" = ${addParam(val)}`);
            }
          } else if (op === 'neq') {
            if (val === 'null') {
              clauses.push(`"${col}" IS NOT NULL`);
            } else {
              clauses.push(`"${col}" != ${addParam(val)}`);
            }
          } else if (op === 'gt') {
            clauses.push(`"${col}" > ${addParam(val)}`);
          } else if (op === 'gte') {
            clauses.push(`"${col}" >= ${addParam(val)}`);
          } else if (op === 'lt') {
            clauses.push(`"${col}" < ${addParam(val)}`);
          } else if (op === 'lte') {
            clauses.push(`"${col}" <= ${addParam(val)}`);
          } else if (op === 'like') {
            clauses.push(`"${col}" LIKE ${addParam(val)}`);
          } else if (op === 'ilike') {
            clauses.push(`"${col}" ILIKE ${addParam(val)}`);
          } else if (op === 'is') {
            if (val === 'null') {
              clauses.push(`"${col}" IS NULL`);
            } else if (val === 'true') {
              clauses.push(`"${col}" IS TRUE`);
            } else if (val === 'false') {
              clauses.push(`"${col}" IS NOT TRUE`);
            } else {
              clauses.push(`"${col}" IS ${val}`);
            }
          }
        }
        if (clauses.length > 0) {
          whereClauses.push(`(${clauses.join(' OR ')})`);
        }
      }
    } else if (type === 'order') {
      const [col, options] = filterArgs;
      const asc = options?.ascending !== false;
      orderByClause = `ORDER BY "${col}" ${asc ? 'ASC' : 'DESC'}`;
    } else if (type === 'limit') {
      const [val] = filterArgs;
      limitClause = `LIMIT ${addParam(parseInt(val))}`;
    } else if (type === 'single') {
      single = true;
    } else if (type === 'count') {
      countType = filterArgs[0] || 'exact';
    }
  }

  const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  if (method === 'select') {
    queryText = `SELECT * FROM "${schemaName}"."${table}" ${whereString} ${orderByClause} ${limitClause}`;
  } 
  else if (method === 'insert' || method === 'upsert') {
    const data = args[0];
    const options = args[1];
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
    
    const valueStrings: string[] = [];
    for (const row of dataRows) {
      const rowVals: string[] = [];
      for (const col of cols) {
        let val = row[col];
        const isJsonCol = colTypes[col] === 'json' || colTypes[col] === 'jsonb';
        if (isJsonCol) {
          rowVals.push(addParam(val === null ? null : JSON.stringify(val)));
        } else if (Array.isArray(val)) {
          rowVals.push(addParam(val));
        } else if (val && typeof val === 'object' && !(val instanceof Date)) {
          rowVals.push(addParam(JSON.stringify(val)));
        } else {
          rowVals.push(addParam(val));
        }
      }
      valueStrings.push(`(${rowVals.join(', ')})`);
    }

    let onConflictClause = '';
    const conflictTarget = options?.onConflict || (table === 'asistencia' ? 'deportista_id, evento_id' : null);
    if (conflictTarget || method === 'upsert') {
      const targetCols = conflictTarget 
        ? conflictTarget.split(',').map((c: string) => `"${c.trim()}"`).join(', ') 
        : '"id"';
      const updateCols = cols.filter(c => c !== 'id').map(c => `"${c}" = EXCLUDED."${c}"`).join(', ');
      if (updateCols.length > 0) {
        onConflictClause = ` ON CONFLICT (${targetCols}) DO UPDATE SET ${updateCols}`;
      } else {
        onConflictClause = ` ON CONFLICT (${targetCols}) DO NOTHING`;
      }
    }
    
    queryText = `INSERT INTO "${schemaName}"."${table}" (${colStrings}) VALUES ${valueStrings.join(', ')}${onConflictClause} RETURNING *`;
  }
   else if (method === 'update') {
    const data = args[0];
    const updateClauses: string[] = [];
    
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
      } else if (Array.isArray(val)) {
        updateClauses.push(`"${col}" = ${addParam(val)}`);
      } else if (val && typeof val === 'object' && !(val instanceof Date)) {
        updateClauses.push(`"${col}" = ${addParam(JSON.stringify(val))}`);
      } else {
        updateClauses.push(`"${col}" = ${addParam(val)}`);
      }
    }
    
    if (table === 'clubes') {
      console.log('=== UPDATE clubes updateClauses:', updateClauses.join(', '));
    }
    
    if (updateClauses.length === 0) {
      if (table === 'clubes') console.log('=== UPDATE clubes: NO CLAUSES TO UPDATE!');
      return { data: null, count: 0 };
    }
    queryText = `UPDATE "${schemaName}"."${table}" SET ${updateClauses.join(', ')} ${whereString} RETURNING *`;
  }
  else if (method === 'delete') {
    queryText = `DELETE FROM "${schemaName}"."${table}" ${whereString} RETURNING *`;
  }

  console.log(`Executing SQL: ${queryText} with params:`, queryParams);
  
  const res = await prisma.$queryRawUnsafe<any[]>(queryText, ...queryParams);

  // Post-process returned rows to format time fields properly and convert numeric objects
  if (Array.isArray(res) && res.length > 0) {
    for (const row of res) {
      if (row) {
        for (const [col, colType] of Object.entries(colTypes)) {
          if (colType === 'time without time zone' || colType === 'time') {
            if (row[col] !== undefined && row[col] !== null) {
              row[col] = formatTimeValue(row[col]);
            }
          } else if (colType === 'numeric' || colType === 'decimal') {
            if (row[col] !== undefined && row[col] !== null) {
              row[col] = convertNumericObject(row[col]);
            }
          }
        }
      }
    }
  }

  let dataResult: any = res;
  if (single) {
    dataResult = res.length > 0 ? res[0] : null;
  }

  let totalCount: number | null = null;
  if (countType) {
    const countQuery = `SELECT COUNT(*) as count FROM "${schemaName}"."${table}" ${whereString}`;
    const countRes = await prisma.$queryRawUnsafe<any[]>(countQuery, ...queryParams);
    totalCount = Number(countRes[0]?.count || 0);
  }

  // Hydrate Joins dynamically if select contains nested queries
  if (method === 'select' && args && args.length > 0) {
    const selectStr = args[0];
    if (typeof selectStr === 'string' && selectStr !== '*') {
      const rows = Array.isArray(dataResult) ? dataResult : [dataResult];
      await hydrateRows(rows, schemaName, table, selectStr);
    }
  }

  return { data: dataResult, count: totalCount };
}

// Basic health check
app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Database connection failed', error);
    res.status(500).json({ status: 'error', database: 'disconnected' });
  }
});

// AUTH SIGNUP
app.post('/auth/v1/signup', async (req, res) => {
  const { email, password, options, data } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const existing = await prisma.$queryRawUnsafe<any[]>(
      'SELECT id FROM auth.users WHERE email = $1 LIMIT 1',
      email
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const userId = crypto.randomUUID();
    const hashedPassword = await bcrypt.hash(password, 10);
    const now = new Date().toISOString();
    // Supabase JS client sends metadata as `data` at top level, not inside `options`
    const userMetadata = data || options?.data || {};

    await prisma.$executeRawUnsafe(`
      INSERT INTO auth.users (
        id, email, encrypted_password, raw_user_meta_data, raw_app_meta_data, 
        created_at, updated_at, email_confirmed_at, confirmed_at, role, aud
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    `, 
      userId, 
      email, 
      hashedPassword, 
      JSON.stringify(userMetadata), 
      JSON.stringify({ provider: 'email', providers: ['email'] }),
      now, 
      now, 
      now, 
      now, 
      'authenticated', 
      'authenticated'
    );

    // Insert profile (skip if already exists — Supabase trigger may have created it)
    const existingProfile = await prisma.$queryRawUnsafe<any[]>(
      'SELECT id FROM public.perfiles WHERE id = $1 LIMIT 1',
      userId
    );
    if (existingProfile.length === 0) {
      await prisma.$executeRawUnsafe(`
        INSERT INTO public.perfiles (
          id, email, nombre, apellido, documento, rol, club_id, telefono, deportista_id, estado, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6::public.user_role, $7, $8, $9, $10, $11)
      `,
        userId,
        email,
        userMetadata.nombre || userMetadata.nombre_completo || '',
        userMetadata.apellido || '',
        userMetadata.documento || '',
        userMetadata.rol || 'entrenador',
        userMetadata.club_id || null,
        userMetadata.telefono || '',
        userMetadata.deportista_id || null,
        userMetadata.estado || 'activo',
        now
      );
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
        `,
          userMetadata.nombre || '',
          userMetadata.apellido || '',
          userMetadata.documento || '',
          email,
          userMetadata.deportista_id
        );
      } catch (e) {
        console.error("Error updating deportistas tutor info during signup:", e);
      }
    }

    const access_token = jwt.sign(
      { sub: userId, email, role: 'authenticated', aud: 'authenticated' },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const refresh_token = crypto.randomUUID();
    
    await prisma.$executeRawUnsafe(`
      INSERT INTO auth.sessions (
        id, user_id, created_at, updated_at
      ) VALUES ($1, $2, $3, $4)
    `,
      crypto.randomUUID(),
      userId,
      now,
      now
    );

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
        const clubRes = await prisma.$queryRawUnsafe<any[]>('SELECT nombre FROM public.clubes WHERE id = $1 LIMIT 1', clubId);
        const clubNombre = clubRes.length > 0 ? clubRes[0].nombre : 'Nuestra Plataforma';
        await sendEmail(prisma, email, 'registro', {
          nombre: userMetadata.nombre || userMetadata.nombre_completo || 'Usuario',
          email: email,
          club: clubNombre
        }, clubId);
      } catch (e) {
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
  } catch (error: any) {
    console.error('Signup error:', error);
    return res.status(500).json({ error: error.message || 'Signup failed' });
  }
});

app.post('/auth/v1/token', async (req, res) => {
  console.log('[TOKEN] req.body:', JSON.stringify(req.body));
  console.log('[TOKEN] req.headers:', JSON.stringify(req.headers));
  const grantType = req.query.grant_type || req.body?.grant_type;
  console.log('[TOKEN] grantType:', grantType);
  
  if (grantType === 'password') {
    const { email, password } = req.body;
    console.log('[TOKEN] email:', email, 'password present:', !!password);
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    try {
      const users = await prisma.$queryRawUnsafe<any[]>(
        'SELECT * FROM auth.users WHERE LOWER(email) = LOWER($1) LIMIT 1',
        email
      );

      if (users.length === 0) {
        return res.status(400).json({ error: 'Invalid login credentials' });
      }

      const dbUser = users[0];
      const match = await bcrypt.compare(password, dbUser.encrypted_password);
      if (!match) {
        return res.status(400).json({ error: 'Invalid login credentials' });
      }

      const now = new Date().toISOString();
      await prisma.$executeRawUnsafe(
        'UPDATE auth.users SET last_sign_in_at = $1 WHERE id = $2',
        now,
        dbUser.id
      );

      const access_token = jwt.sign(
        { sub: dbUser.id, email: dbUser.email, role: dbUser.role || 'authenticated', aud: dbUser.aud || 'authenticated' },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      const refresh_token = crypto.randomUUID();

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
    } catch (error: any) {
      console.error('Login error:', error);
      return res.status(500).json({ error: 'Login failed' });
    }
  } else if (grantType === 'refresh_token') {
    const { refresh_token } = req.body;
    if (!refresh_token) {
      return res.status(400).json({ error: 'Refresh token is required' });
    }
    
    try {
      const users = await prisma.$queryRawUnsafe<any[]>('SELECT * FROM auth.users LIMIT 1');
      if (users.length === 0) {
        return res.status(400).json({ error: 'No users found' });
      }
      
      const dbUser = users[0];
      const now = new Date().toISOString();
      const access_token = jwt.sign(
        { sub: dbUser.id, email: dbUser.email, role: 'authenticated', aud: 'authenticated' },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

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
        refresh_token: crypto.randomUUID(),
        expires_in: 604800,
        token_type: 'bearer',
        user: responseUser,
        session: {
          access_token,
          refresh_token: crypto.randomUUID(),
          expires_in: 604800,
          token_type: 'bearer',
          user: responseUser
        }
      });
    } catch (error: any) {
      return res.status(500).json({ error: 'Token refresh failed' });
    }
  } else {
    return res.status(400).json({ error: 'Unsupported grant type' });
  }
});

// GET AUTH USER
app.get('/auth/v1/user', async (req, res) => {
  const user = (req as any).user;
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  try {
    const users = await prisma.$queryRawUnsafe<any[]>(
      'SELECT * FROM auth.users WHERE id = $1 LIMIT 1', 
      user.sub
    );
    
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
  } catch (error: any) {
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
  if (!email) return res.status(400).json({ error: 'Email is required' });

  try {
    const users = await prisma.$queryRawUnsafe<any[]>(
      'SELECT id, raw_user_meta_data FROM auth.users WHERE email = $1 LIMIT 1', 
      email
    );
    
    if (users.length > 0) {
      const user = users[0];
      const meta = user.raw_user_meta_data || {};
      const nombre = meta.nombre || meta.nombre_completo || 'Usuario';
      
      const clubId = meta.club_id || null;
      const resetLink = `https://fichaje.pro/reset-password?email=${encodeURIComponent(email)}`;

      try {
        let clubNombre = 'Club';
        if (clubId) {
          const clubRes = await prisma.$queryRawUnsafe<any[]>('SELECT nombre FROM public.clubes WHERE id = $1 LIMIT 1', clubId);
          if (clubRes.length > 0) clubNombre = clubRes[0].nombre;
        }
        await sendEmail(prisma, email, 'recuperacion', {
          nombre: nombre,
          link_recuperacion: resetLink,
          club: clubNombre
        }, clubId || undefined);
      } catch (e) {
        console.error("Error enviando correo de recuperación:", e);
      }
    }

    // Siempre retornamos 200 aunque el correo no exista, por seguridad
    return res.status(200).json({ message: 'If the email exists, a recovery link was sent.' });
  } catch (error) {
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
    const params: any[] = [];
    
    // Construct named arguments list like: p_club_nombre => $1, p_pais => $2
    const argStrings = keys.map((key, idx) => {
      params.push(req.body[key]);
      return `"${key}" => $${idx + 1}`;
    }).join(', ');

    const sql = `SELECT * FROM public."${functionName}"(${argStrings})`;
    console.log(`Executing RPC SQL: ${sql} with params:`, params);
    
    const queryResult = await prisma.$queryRawUnsafe<any[]>(sql, ...params);
    console.log('RPC Query result:', queryResult);

    // Format output:
    // If the function returns a single row with a single column matching the functionName, 
    // we return the value of that column directly (handles scalar, composite, json returns).
    if (
      Array.isArray(queryResult) && 
      queryResult.length === 1 && 
      Object.keys(queryResult[0]).length === 1 && 
      queryResult[0][functionName] !== undefined
    ) {
      return res.status(200).json(queryResult[0][functionName]);
    }

    // Otherwise return the full result
    return res.status(200).json(queryResult);
  } catch (error: any) {
    console.error(`Error in /rest/v1/rpc/${functionName}:`, error);
    return res.status(400).json({
      message: error.message || 'Database RPC error',
      details: error.details || error
    });
  }
});

function cleanUrls(obj: any, origin: string): any {
  if (obj === null || obj === undefined) return obj;
  
  if (typeof obj === 'string') {
    if (obj.startsWith('http://localhost:3000/storage/v1/object/public/')) {
      return obj.replace('http://localhost:3000', origin);
    }
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => cleanUrls(item, origin));
  }
  
  if (obj instanceof Date) return obj;
  
  if (typeof obj === 'object') {
    const cleaned: any = {};
    for (const [key, value] of Object.entries(obj)) {
      cleaned[key] = cleanUrls(value, origin);
    }
    return cleaned;
  }
  
  return obj;
}

// REST V1 POSTGREST ENDPOINT
app.all('/rest/v1/:table', async (req, res) => {
  const { table } = req.params;
  const method = req.method.toLowerCase();
  
  const actionMap: Record<string, string> = {
    get: 'select',
    head: 'select',
    post: 'insert',
    patch: 'update',
    delete: 'delete'
  };
  
  const isHead = method === 'head';
  
  const action = actionMap[method];
  if (!action) {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const filters: any[] = [];
  let selectArgs: any[] = ['*'];

  // Collect raw query entries, handling both single values and arrays (same key repeated)
  const rawEntries: [string, string][] = [];
  for (const [key, value] of Object.entries(req.query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const v of value) {
        if (v !== undefined && v !== null) {
          rawEntries.push([key, String(v)]);
        }
      }
    } else {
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
      } else if (op === 'neq') {
        filters.push({ type: 'neq', args: [key, val === 'null' ? null : val] });
      } else if (op === 'gt') {
        filters.push({ type: 'gt', args: [key, val] });
      } else if (op === 'gte') {
        filters.push({ type: 'gte', args: [key, val] });
      } else if (op === 'lt') {
        filters.push({ type: 'lt', args: [key, val] });
      } else if (op === 'lte') {
        filters.push({ type: 'lte', args: [key, val] });
      } else if (op === 'like') {
        filters.push({ type: 'like', args: [key, val] });
      } else if (op === 'ilike') {
        filters.push({ type: 'ilike', args: [key, val] });
      } else if (op === 'is') {
        if (val === 'null') {
          filters.push({ type: 'is', args: [key, null] });
        } else if (val === 'true') {
          filters.push({ type: 'is', args: [key, true] });
        } else if (val === 'false') {
          filters.push({ type: 'is', args: [key, false] });
        } else {
          filters.push({ type: 'is', args: [key, val] });
        }
      } else if (op === 'in') {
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

  const preferHeader = req.headers['prefer'] || '';
  if (String(preferHeader).includes('count=')) {
    const countType = String(preferHeader).includes('count=exact') ? 'exact' : 'planned';
    filters.push({ type: 'count', args: [countType] });
  }

  try {
    let bodyArgs: any[] = [];
    if (action === 'insert' || action === 'update') {
      bodyArgs = [req.body];
    } else {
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

    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['host'] || '';
    const origin = host ? `${proto}://${host}` : '';
    const cleanedData = origin ? cleanUrls(result.data, origin) : result.data;

    return res.status(statusCode).json(cleanedData);
  } catch (error: any) {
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
    const result = await sendNotificationEmail(prisma, to, tipo, variables || {}, club_id);

    if (result) {
      return res.status(200).json({ success: true, message: 'Notificación enviada' });
    } else {
      return res.status(400).json({ success: false, message: 'No se pudo enviar la notificación' });
    }
  } catch (error: any) {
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
    const clubRes = await prisma.$queryRawUnsafe<any[]>('SELECT nombre FROM public.clubes WHERE id = $1 LIMIT 1', club_id);
    const clubNombre = clubRes.length > 0 ? clubRes[0].nombre : 'Club';

    const result = await sendEmail(prisma, to, 'registro', {
      nombre,
      email: to,
      club: clubNombre
    }, club_id);

    if (result) {
      return res.status(200).json({ success: true, message: 'Correo de bienvenida enviado' });
    } else {
      return res.status(400).json({ success: false, message: 'No se pudo enviar el correo de bienvenida' });
    }
  } catch (error: any) {
    console.error('Error sending welcome email:', error);
    return res.status(500).json({ error: error.message || 'Error interno' });
  }
});

// AUTOMATED MONTHLY PORTFOLIO NOTIFICATIONS ON THE 5TH
async function runMonthlyCarteraNotifications() {
  console.log("Checking monthly cartera notifications (on the 5th of each month)...");
  try {
    const charges = await prisma.$queryRawUnsafe<any[]>(
      `SELECT c.id, c.club_id, c.deportista_id, c.monto, c.titulo, c.last_notified_at, cl.moneda
       FROM public.cartera c
       JOIN public.clubes cl ON cl.id = c.club_id
       WHERE c.estado IN ('pendiente', 'vencido')`
    );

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

      const athletes = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id, nombre_completo, apellidos, email_deportista 
         FROM public.deportistas 
         WHERE id = $1 LIMIT 1`,
        charge.deportista_id
      );

      if (!athletes || athletes.length === 0) continue;
      const athlete = athletes[0];
      const athleteName = `${athlete.nombre_completo || ''} ${athlete.apellidos || ''}`.trim();

      const parents = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id, nombre, email 
         FROM public.perfiles 
         WHERE deportista_id = $1 AND rol = 'padre' LIMIT 1`,
        charge.deportista_id
      );

      const currency = charge.moneda ? charge.moneda.split(' ')[0] : 'COP';
      const formattedMonto = new Intl.NumberFormat('es-CO', { 
        style: 'currency', 
        currency, 
        minimumFractionDigits: 0 
      }).format(Number(charge.monto));

      if (athlete.email_deportista) {
        try {
          await sendNotificationEmail(
            prisma, 
            athlete.email_deportista, 
            'cartera', 
            { nombre: athleteName, monto: formattedMonto }, 
            charge.club_id
          );
        } catch (e) {
          console.error(`Error notifying athlete ${athlete.email_deportista}:`, e);
        }
      }

      if (parents && parents.length > 0) {
        const parent = parents[0];
        if (parent.email) {
          try {
            await sendNotificationEmail(
              prisma, 
              parent.email, 
              'cartera', 
              { nombre: parent.nombre || athleteName, monto: formattedMonto }, 
              charge.club_id
            );
          } catch (e) {
            console.error(`Error notifying parent ${parent.email}:`, e);
          }
        }
      }

      await prisma.$executeRawUnsafe(
        `UPDATE public.cartera SET last_notified_at = NOW() WHERE id = $1`,
        charge.id
      );
    }
  } catch (error) {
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

export default app;
