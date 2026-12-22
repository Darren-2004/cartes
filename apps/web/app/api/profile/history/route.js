import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";

export async function GET(req) {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") || 10), 10);
  if (!process.env.DATABASE_URL) return Response.json({ entries: [] });

  const u = await prisma.user.findUnique({ where: { email: s.user.email } });
  if (!u) return Response.json({ entries: [] });

  const rows = await prisma.gameHistoryEntry.findMany({
    where: { userId: u.id },
    take: limit,
    orderBy: { playedAt: "desc" },
  });
  return Response.json({
    entries: rows.map((r) => ({ ...r, opponentNames: JSON.parse(r.opponentNames || "[]") })),
  });
}
