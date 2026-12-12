import { readUpload } from "../lib/uploads.server.js";

export async function loader({ params }) {
  const file = await readUpload(params.name);
  if (!file) return new Response("Не знайдено", { status: 404 });
  return new Response(file.bytes, { headers: { "Content-Type": file.type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
