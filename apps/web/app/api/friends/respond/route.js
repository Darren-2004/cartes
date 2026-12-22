import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";

export async function POST(req) {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ ok: false, error: "Base de données non configurée." }, { status: 503 });

  const { friendshipId, accept, cancel } = await req.json();
  const current = await prisma.user.findUnique({ where: { email: s.user.email } });
  const f = await prisma.friendship.findUnique({ where: { id: friendshipId } });
  if (!f || !current) return Response.json({ ok: false, error: "Not found" }, { status: 404 });

  if (cancel && f.requesterId === current.id && f.status === "pending") {
    await prisma.friendship.delete({ where: { id: friendshipId } });
    return Response.json({ ok: true });
  }

  if (f.addresseeId !== current.id) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 403 });
  }

  await prisma.friendship.update({
    where: { id: friendshipId },
    data: { status: accept ? "accepted" : "declined" },
  });
  return Response.json({ ok: true });
}
