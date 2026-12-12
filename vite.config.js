import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Серверний код читає process.env, а Vite сам .env туди не кладе.
  const { DATABASE_URL } = loadEnv(mode, process.cwd(), "");
  if (DATABASE_URL && !process.env.DATABASE_URL) process.env.DATABASE_URL = DATABASE_URL;
  return {
    plugins: [reactRouter()],
  };
});
