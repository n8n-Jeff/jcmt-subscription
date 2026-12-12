import { destroySession } from "@/lib/auth";
import { redirectTo } from "@/lib/request-url";

export async function POST(req: Request) {
  await destroySession();
  return redirectTo("/login", req);
}
