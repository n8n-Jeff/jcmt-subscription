import { destroySession } from "@/lib/auth";
import { isSameOriginPost, redirectTo } from "@/lib/request-url";

export async function POST(req: Request) {
  if (!isSameOriginPost(req)) {
    return redirectTo("/login", req);
  }
  await destroySession();
  return redirectTo("/login", req);
}
