import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // While paused, ship only the icons: public/ holds the walkthrough video and
  // the search tool's data files.
  publicDir: 'public-paused',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    // Side sessions keep their own checkout in .claude/worktrees/ (2026-11-03:
    // deploy.sh ran every test twice, once from a worktree, and stopped).
    // private/engine is the open-source copy, with its own test run.
    exclude: [...configDefaults.exclude, '.claude/**', 'private/**'],
  },
});
