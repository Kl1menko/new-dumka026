import { data } from "react-router";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { MAX_VIDEO, prepareVideoUpload, saveVideo } from "../../lib/uploads.server.js";

// Крок 1 (без id): видаємо, куди вантажити відео. На Vercel це одноразове посилання в Supabase Storage.
// Крок 2 (з ?id=, лише локально без Supabase): приймаємо сам файл.
export async function action({ request }) {
  await requireAdmin(request);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return prepareVideoUpload();
  if (Number(request.headers.get("Content-Length")) > MAX_VIDEO) return data({ error: "Відео завелике, максимум 30 МБ" }, { status: 413 });
  const url = await saveVideo(id, Buffer.from(await request.arrayBuffer()));
  return url ? { url } : data({ error: "Підходить лише відео MP4" }, { status: 400 });
}
