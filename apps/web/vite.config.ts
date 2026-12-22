import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages ではリポジトリ名配下で配信されるため、相対パスでビルドする
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
