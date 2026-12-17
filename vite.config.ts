import { defineConfig } from 'vite';

// Relative asset paths, so the build works from any subpath (GitHub Pages serves it
// at /noted-with-thanks/) as well as from the root.
export default defineConfig({
  base: './',
});
