import { redirect } from "react-router";
import { publicUploadUrl, readUpload } from "../lib/uploads.server.js";

// Сайт бере фото прямо з CDN сховища. Ця адреса — для старих посилань і локальної розробки.
export async function loader({ params }) {
  const cdn = publicUploadUrl(params.name);
  if (cdn) return redirect(cdn, { status: 301, headers: { "Cache-Control": "public, max-age=31536000, s-maxage=31536000" } });
  const file = await readUpload(params.name);
  if (!file) return new Response("Не знайдено", { status: 404 });
  return new Response(file.bytes, { headers: { "Content-Type": file.type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
