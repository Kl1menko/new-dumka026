import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Серверний код читає process.env, а Vite сам .env туди не кладе.
  const { DATABASE_URL } = loadEnv(mode, process.cwd(), "");
  if (DATABASE_URL && !process.env.DATABASE_URL) process.env.DATABASE_URL = DATABASE_URL;
  // Фото беремо прямо з CDN Supabase Storage, коли сервер і зберігає їх туди (ті самі змінні, що в uploads.server.js).
  const supabase = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const imageBase = process.env.IMAGE_BASE
    ?? (supabase && process.env.SUPABASE_SERVICE_ROLE_KEY ? `${supabase}/storage/v1/object/public/${process.env.UPLOADS_BUCKET || "uploads"}` : "");
  return {
    plugins: [reactRouter()],
    define: { __IMAGE_BASE__: JSON.stringify(imageBase) },
  };
});
