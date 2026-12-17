import { fileURLToPath } from 'node:url'

export default {
  plugins: {
    // Ruta explícita: Tailwind encuentra su configuración aunque Vite se arranque desde otra carpeta.
    tailwindcss: { config: fileURLToPath(new URL('./tailwind.config.js', import.meta.url)) },
    autoprefixer: {},
  },
}
