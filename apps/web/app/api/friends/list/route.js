import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";

export async function GET() {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) {
    return Response.json({ friends: [], pendingReceived: [], pendingSent: [] });
  }

  const current = await prisma.user.findUnique({ where: { email: s.user.email } });
  if (!current) return Response.json({ friends: [], pendingReceived: [], pendingSent: [] });

  const sent = await prisma.friendship.findMany({
    where: { requesterId: current.id },
    include: { addressee: { select: { id: true, username: true, name: true, image: true } } },
  });
  const received = await prisma.friendship.findMany({
    where: { addresseeId: current.id },
    include: { requester: { select: { id: true, username: true, name: true, image: true } } },
  });

  return Response.json({
    friends: [
      ...sent.filter((f) => f.status === "accepted").map((f) => f.addressee),
      ...received.filter((f) => f.status === "accepted").map((f) => f.requester),
    ],
    pendingReceived: received
      .filter((f) => f.status === "pending")
      .map((f) => ({ ...f.requester, friendshipId: f.id })),
    pendingSent: sent
      .filter((f) => f.status === "pending")
      .map((f) => ({ ...f.addressee, friendshipId: f.id })),
  });
}
