import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { SignJWT, createRemoteJWKSet, exportJWK, generateKeyPair } from 'jose';
import { describe, expect, it } from 'vitest';
import { createExpressApp } from '../server/express.ts';
import {
  SECURETOKEN_JWKS_URL,
  hasServiceAccountConfig,
  verifyFirebaseIdTokenWithJose,
} from '../server/firebaseAdmin.ts';
import {
  classifyAssistantApiError,
  resolveHealthAssistantStatus,
} from '../src/lib/assistantStatus.ts';

describe('Production Module Loading & /api/health Isolation', () => {
  it('imports server/auth.ts cleanly under production ESM and CommonJS module settings without ERR_REQUIRE_ESM', async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'lifeos-auth-mod-'));
    try {
      const esmOut = join(workDir, 'auth.mjs');
      const cjsOut = join(workDir, 'auth.cjs');

      await build({
        entryPoints: [resolve(process.cwd(), 'server/auth.ts')],
        bundle: true,
        platform: 'node',
        target: 'node22',
        format: 'esm',
        outfile: esmOut,
        external: ['jose', 'firebase-admin', 'firebase-admin/*', 'express'],
      });

      await build({
        entryPoints: [resolve(process.cwd(), 'server/auth.ts')],
        bundle: true,
        platform: 'node',
        target: 'node22',
        format: 'cjs',
        outfile: cjsOut,
        external: ['jose', 'firebase-admin', 'firebase-admin/*', 'express'],
      });

      const esmStdout = execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `import * as m from ${JSON.stringify(esmOut)};
           if (typeof m.requireAuth !== 'function') throw new Error('missing requireAuth');
           console.log(JSON.stringify({ ok: true, exports: Object.keys(m) }));`,
        ],
        { cwd: process.cwd(), encoding: 'utf8' }
      );
      expect(JSON.parse(esmStdout.trim())).toEqual({
        ok: true,
        exports: ['requireAuth'],
      });

      const cjsStdout = execFileSync(
        process.execPath,
        [
          '-e',
          `const m = require(${JSON.stringify(cjsOut)});
           if (typeof m.requireAuth !== 'function') throw new Error('missing requireAuth');
           const loaded = Object.keys(require.cache);
           const loadedBad = loaded.filter((p) => p.includes('jwks-rsa') || p.includes('jsonwebtoken') || p.includes('firebase-admin'));
           console.log(JSON.stringify({ ok: true, loadedBad }));`,
        ],
        { cwd: process.cwd(), encoding: 'utf8' }
      );
      expect(JSON.parse(cjsStdout.trim())).toEqual({
        ok: true,
        loadedBad: [],
      });
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  });

  it('serves /api/health JSON { ok: true } via Vercel adapter without bundling or loading auth code', async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'lifeos-health-mod-'));
    try {
      const healthEsm = join(workDir, 'health.mjs');
      await build({
        entryPoints: [resolve(process.cwd(), 'api/health.ts')],
        bundle: true,
        platform: 'node',
        target: 'node22',
        format: 'esm',
        outfile: healthEsm,
        external: ['jose', 'firebase-admin', 'firebase-admin/*', 'express'],
      });

      const bundledSource = readFileSync(healthEsm, 'utf8');
      expect(bundledSource).not.toContain('verifyFirebaseIdToken');
      expect(bundledSource).not.toContain('firebase-admin');
      expect(bundledSource).not.toContain('jwks-rsa');
      expect(bundledSource).not.toContain('jsonwebtoken');
      expect(bundledSource).not.toContain('from "jose"');

      const stdout = execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `import mod from ${JSON.stringify(healthEsm)};
           const headers = {};
           let body = '';
           const res = {
             statusCode: 200,
             setHeader(k, v) { headers[k.toLowerCase()] = v; },
             end(chunk) { if (chunk) body += chunk; },
           };
           await mod({ method: 'GET', headers: {} }, res);
           console.log(JSON.stringify({ statusCode: res.statusCode, contentType: headers['content-type'], body: JSON.parse(body) }));`,
        ],
        { cwd: process.cwd(), encoding: 'utf8' }
      );

      const parsed = JSON.parse(stdout.trim()) as {
        statusCode: number;
        contentType: string;
        body: { ok: boolean; service: string; assistantConfigured: boolean };
      };
      expect(parsed.statusCode).toBe(200);
      expect(parsed.contentType).toContain('application/json');
      expect(parsed.body.ok).toBe(true);
      expect(parsed.body.service).toBe('lifeos-api');
      expect(typeof parsed.body.assistantConfigured).toBe('boolean');
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  });

  it('keeps Express /api/health returning { ok: true } with shared handler logic', async () => {
    const app = createExpressApp();
    const server: Server = createServer(app);
    await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
      const response = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
      expect(response.status).toBe(200);
      const data = (await response.json()) as { ok: boolean; service: string; assistantConfigured: boolean };
      expect(data.ok).toBe(true);
      expect(data.service).toBe('lifeos-api');
      expect(typeof data.assistantConfigured).toBe('boolean');
    } finally {
      await new Promise<void>((res, rej) => server.close((err) => (err ? rej(err) : res())));
    }
  });
});

describe('Firebase ID Token Verification with jose', () => {
  it('targets Google securetoken JWKS and detects service account config cleanly', () => {
    expect(SECURETOKEN_JWKS_URL).toBe(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
    );
    expect(hasServiceAccountConfig({})).toBe(false);
    expect(
      hasServiceAccountConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: '{"project_id":"demo"}' })
    ).toBe(true);
    expect(
      hasServiceAccountConfig({
        FIREBASE_CLIENT_EMAIL: 'svc@demo.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: '---BEGIN---',
      })
    ).toBe(true);
  });

  it('verifies valid Firebase RS256 ID tokens via createRemoteJWKSet and rejects invalid issuer, audience, or expiry', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'test-key-1';
    jwk.alg = 'RS256';
    jwk.use = 'sig';

    const jwksServer = createServer((_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise<void>((res) => jwksServer.listen(0, '127.0.0.1', () => res()));

    try {
      const addr = jwksServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
      const remoteJwks = createRemoteJWKSet(new URL(`http://127.0.0.1:${addr.port}/jwks.json`));

      const now = Math.floor(Date.now() / 1000);
      const projectId = 'lifeos-test-project';

      const validJwt = await new SignJWT({
        email: 'user@lifeos.test',
        email_verified: true,
        auth_time: now - 30,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
        .setIssuer(`https://securetoken.google.com/${projectId}`)
        .setAudience(projectId)
        .setSubject('uid_12345')
        .setIssuedAt(now - 30)
        .setExpirationTime(now + 3600)
        .sign(privateKey);

      const verified = await verifyFirebaseIdTokenWithJose(validJwt, {
        projectId,
        jwks: remoteJwks,
      });
      expect(verified).toEqual({
        uid: 'uid_12345',
        email: 'user@lifeos.test',
        emailVerified: true,
      });

      const wrongIssuerJwt = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
        .setIssuer('https://securetoken.google.com/other-project')
        .setAudience(projectId)
        .setSubject('uid_12345')
        .setIssuedAt(now - 10)
        .setExpirationTime(now + 3600)
        .sign(privateKey);

      await expect(
        verifyFirebaseIdTokenWithJose(wrongIssuerJwt, { projectId, jwks: remoteJwks })
      ).rejects.toThrow();

      const wrongAudienceJwt = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
        .setIssuer(`https://securetoken.google.com/${projectId}`)
        .setAudience('wrong-project')
        .setSubject('uid_12345')
        .setIssuedAt(now - 10)
        .setExpirationTime(now + 3600)
        .sign(privateKey);

      await expect(
        verifyFirebaseIdTokenWithJose(wrongAudienceJwt, { projectId, jwks: remoteJwks })
      ).rejects.toThrow();

      const expiredJwt = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
        .setIssuer(`https://securetoken.google.com/${projectId}`)
        .setAudience(projectId)
        .setSubject('uid_12345')
        .setIssuedAt(now - 7200)
        .setExpirationTime(now - 60)
        .sign(privateKey);

      await expect(
        verifyFirebaseIdTokenWithJose(expiredJwt, { projectId, jwks: remoteJwks })
      ).rejects.toThrow();
    } finally {
      await new Promise<void>((res, rej) => jwksServer.close((err) => (err ? rej(err) : res())));
    }
  });
});

describe('Client Assistant Availability vs Server Crash Distinction', () => {
  it('shows not_configured only when /api/health confirms GEMINI_API_KEY is missing', () => {
    expect(resolveHealthAssistantStatus(true, { ok: true, assistantConfigured: true })).toBe(
      'configured'
    );
    expect(resolveHealthAssistantStatus(true, { ok: true, assistantConfigured: false })).toBe(
      'not_configured'
    );
    expect(resolveHealthAssistantStatus(false, null)).toBe('server_unavailable');
    expect(resolveHealthAssistantStatus(true, '<!doctype html>')).toBe('server_unavailable');
    expect(resolveHealthAssistantStatus(true, { ok: false })).toBe('server_unavailable');
  });

  it('classifies assistant API errors accurately between missing key and crashes', () => {
    expect(classifyAssistantApiError(503, { error: 'assistant_not_configured' })).toBe(
      'not_configured'
    );
    expect(classifyAssistantApiError(503, { error: 'FUNCTION_INVOCATION_FAILED' })).toBe(
      'server_unavailable'
    );
    expect(classifyAssistantApiError(500, null)).toBe('server_unavailable');
    expect(classifyAssistantApiError(null, null)).toBe('server_unavailable');
    expect(classifyAssistantApiError(429, { error: 'rate_limited' })).toBe('rate_limited');
    expect(classifyAssistantApiError(401, { error: 'unauthorized' })).toBe('unauthorized');
  });
});
