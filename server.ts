import express from 'express';
import {spawn, type ChildProcess} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PYTHON_HOST = '127.0.0.1';
const PYTHON_PORT = Number(process.env.PYTHON_BACKEND_PORT || 8001);
const PYTHON_BASE_URL = `http://${PYTHON_HOST}:${PYTHON_PORT}`;
const isProduction = process.env.NODE_ENV === 'production';

let pythonProc: ChildProcess | null = null;
let isShuttingDown = false;

function startPythonBackend(): void {
  const scriptPath = path.resolve(__dirname, 'backend', 'server.py');
  const dbPath = path.resolve(__dirname, 'backend', 'notes.db');

  pythonProc = spawn('python3', [scriptPath], {
    env: {
      ...process.env,
      PYTHON_BACKEND_HOST: PYTHON_HOST,
      PYTHON_BACKEND_PORT: String(PYTHON_PORT),
      NOTES_DB_PATH: dbPath,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  pythonProc.stdout?.on('data', (chunk: Buffer) => {
    process.stdout.write(chunk.toString());
  });

  pythonProc.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(chunk.toString());
  });

  pythonProc.on('exit', (code, signal) => {
    pythonProc = null;
    if (!isShuttingDown) {
      console.error(
        `Python backend exited unexpectedly (code=${code}, signal=${signal}). Restarting in 1s...`,
      );
      setTimeout(startPythonBackend, 1000);
    }
  });
}

async function waitForPythonBackend(timeoutMs = 8000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${PYTHON_BASE_URL}/api/health`);
      if (res.ok) {
        return;
      }
    } catch {
      // Wait for Python process to bind its socket
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Python backend did not become healthy within timeout');
}

function stopPythonBackend(): void {
  isShuttingDown = true;
  if (pythonProc && !pythonProc.killed) {
    pythonProc.kill('SIGTERM');
  }
}

process.on('SIGINT', () => {
  stopPythonBackend();
  process.exit(0);
});

process.on('SIGTERM', () => {
  stopPythonBackend();
  process.exit(0);
});

async function bootstrap(): Promise<void> {
  startPythonBackend();
  await waitForPythonBackend();

  const app = express();
  app.use(express.raw({type: '*/*', limit: '512kb'}));

  app.use('/api', async (req, res) => {
    try {
      const targetUrl = `${PYTHON_BASE_URL}${req.originalUrl}`;
      const headers: Record<string, string> = {};
      if (req.headers['content-type']) {
        headers['Content-Type'] = String(req.headers['content-type']);
      }
      if (req.headers['accept']) {
        headers['Accept'] = String(req.headers['accept']);
      }

      const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
      const bodyBuffer =
        hasBody && Buffer.isBuffer(req.body) && req.body.length > 0
          ? req.body
          : undefined;

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers,
        body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
      });

      const responseBuffer = Buffer.from(await upstream.arrayBuffer());
      const contentType =
        upstream.headers.get('content-type') || 'application/json; charset=utf-8';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      res.send(responseBuffer);
    } catch (err) {
      console.error('Error proxying request to Python backend:', err);
      res.status(502).json({
        error: 'Python backend is temporarily unavailable. Please try again.',
      });
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server running at http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  stopPythonBackend();
  process.exit(1);
});
