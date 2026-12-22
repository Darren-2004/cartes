import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";

export async function GET(req) {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q || !process.env.DATABASE_URL) return Response.json({ users: [] });

  const current = await prisma.user.findUnique({ where: { email: s.user.email } });
  if (!current) return Response.json({ users: [] });

  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ requesterId: current.id }, { addresseeId: current.id }],
    },
  });

  const acceptedIds = new Set();
  const pendingIds = new Set();
  for (const f of friendships) {
    const otherId = f.requesterId === current.id ? f.addresseeId : f.requesterId;
    if (f.status === "accepted") acceptedIds.add(otherId);
    else if (f.status === "pending") pendingIds.add(otherId);
  }

  const users = await prisma.user.findMany({
    where: {
      id: { notIn: [current.id, ...Array.from(acceptedIds)] },
      username: { contains: q, mode: "insensitive" },
    },
    take: 10,
    select: { id: true, username: true, name: true, image: true },
  });

  return Response.json({
    users: users.map((u) => ({
      ...u,
      pending: pendingIds.has(u.id),
    })),
  });
}
