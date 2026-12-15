import { data } from "react-router";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { MAX_UPLOAD, saveUpload } from "../../lib/uploads.server.js";

// Приймає саме фото тілом запиту й повертає його адресу.
export async function action({ request }) {
  await requireAdmin(request);
  if (Number(request.headers.get("Content-Length")) > MAX_UPLOAD) return data({ error: "Фото завелике, максимум 4 МБ" }, { status: 413 });
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_UPLOAD) return data({ error: "Фото завелике, максимум 4 МБ" }, { status: 413 });
  const url = await saveUpload(bytes);
  return url ? { url } : data({ error: "Не вдалося прочитати фото. Підходять JPG, PNG та WebP" }, { status: 400 });
}
