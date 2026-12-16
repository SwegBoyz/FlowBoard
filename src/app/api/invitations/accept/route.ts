import { acceptInvitation } from "@/server/services/membership";
import { membershipRequest } from "@/server/services/membership-http";
export function POST(request: Request) {
  return membershipRequest(request, acceptInvitation);
}
