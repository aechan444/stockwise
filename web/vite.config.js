import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API_PORT = 8000;

/**
 * `npm run dev` also starts the PHP API (php -S 127.0.0.1:8000) so one command runs the whole system.
 * Set STOCKWISE_NO_PHP=1 to skip it when you run the API yourself, or PHP_BINARY to use a specific php.exe.
 */
function phpApiServer() {
  return {
    name: 'stockwise-php-api',
    apply: 'serve',
    configureServer(server) {
      if (process.env.STOCKWISE_NO_PHP) return;
      const log = server.config.logger;
      const php = spawn(process.env.PHP_BINARY || 'php', ['-S', `127.0.0.1:${API_PORT}`, 'index.php'], {
        cwd: fileURLToPath(new URL('../api', import.meta.url)),
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      // PHP's dev server writes its access log to stderr; pass on only warnings and errors.
      php.stderr.on('data', (chunk) => {
        for (const line of chunk.toString().split(/\r?\n/)) {
          if (!line.trim() || /Accepted$|Closing$|\]: [A-Z]+ \/|Development Server .* started/.test(line)) continue;
          if (/Failed to listen|Address already in use/.test(line)) {
            log.info(`  [php] Port ${API_PORT} is busy, so the API already running there will be used.`);
          } else {
            log.warn(`  [php] ${line}`);
          }
        }
      });
      php.on('error', () =>
        log.error(
          `  [php] Couldn't start PHP. Install PHP 8.2+ (with pdo_sqlite) and add it to PATH, ` +
            `or start the API yourself: cd api && php -S 127.0.0.1:${API_PORT} index.php`,
        ),
      );
      php.on('spawn', () => log.info(`  [php] StockWise API on http://127.0.0.1:${API_PORT}`));
      const stop = () => php.kill();
      server.httpServer?.on('close', stop);
      process.on('exit', stop);
    },
  };
}

// During development, /api requests are forwarded to the PHP server.
export default defineConfig({
  plugins: [react(), tailwindcss(), phpApiServer()],
  server: {
    port: 5173,
    proxy: {
      '/api': `http://127.0.0.1:${API_PORT}`,
    },
  },
});
