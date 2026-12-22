import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";

export async function POST(req) {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ ok: false, error: "Base de données non configurée." }, { status: 503 });

  const { targetUserId } = await req.json();
  const current = await prisma.user.findUnique({ where: { email: s.user.email } });
  if (!current || !targetUserId || current.id === targetUserId) {
    return Response.json({ ok: false, error: "Utilisateur invalide." }, { status: 400 });
  }

  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: current.id, addresseeId: targetUserId },
        { requesterId: targetUserId, addresseeId: current.id },
      ],
    },
  });

  if (existing?.status === "accepted") return Response.json({ ok: false, error: "Déjà amis" });
  if (existing?.status === "pending") return Response.json({ ok: false, error: "Déjà envoyée" });

  if (existing && existing.status === "declined") {
    await prisma.friendship.update({
      where: { id: existing.id },
      data: { requesterId: current.id, addresseeId: targetUserId, status: "pending" },
    });
  } else {
    await prisma.friendship.create({
      data: { requesterId: current.id, addresseeId: targetUserId, status: "pending" },
    });
  }

  return Response.json({ ok: true });
}
