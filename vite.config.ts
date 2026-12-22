import { defineConfig } from 'vitest/config';

// Relative asset paths, so the build works from any subpath (GitHub Pages serves it
// at /noted-with-thanks/) as well as from the root.
export default defineConfig({
  base: './',
  // Some tests build hundreds of waves: 1 to 2 seconds here, but over the default 5 on a
  // busy GitHub runner, which then fails the deploy.
  test: { testTimeout: 30_000 },
});
