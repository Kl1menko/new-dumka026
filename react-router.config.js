import { vercelPreset } from "@vercel/react-router/vite";

// На Vercel пресет збирає сервер як Vercel Function. Локально (npm run dev / start) нічого не змінюється.
export default {
  ssr: true,
  presets: process.env.VERCEL ? [vercelPreset()] : [],
};
