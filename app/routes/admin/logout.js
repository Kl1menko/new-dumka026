import { redirect } from "react-router";
import { endSession } from "../../lib/admin-auth.server.js";

export const loader = () => redirect("/admin");
export const action = async ({ request }) => redirect("/admin/login", { headers: { "Set-Cookie": await endSession(request) } });
