import { manageMembership, roster } from "@/server/services/membership";
import { membershipRequest } from "@/server/services/membership-http";
type Context = { params: Promise<{ boardId: string }> };
export async function GET(request: Request, { params }: Context) {
  const { boardId } = await params;
  return membershipRequest(request, (user) => roster(user, boardId));
}
export async function POST(request: Request, { params }: Context) {
  const { boardId } = await params;
  return membershipRequest(request, (user, input) =>
    manageMembership(user, boardId, input),
  );
}
