import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";
import { ACHIEVEMENT_DEFINITIONS } from "../../../../../../apps/game-server/src/achievements";

export async function GET() {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let unlockedRows = [];
  if (process.env.DATABASE_URL) {
    const u = await prisma.user.findUnique({
      where: { email: s.user.email },
      include: { achievements: true },
    });
    unlockedRows = u?.achievements || [];
  }

  const unlockedMap = new Map(unlockedRows.map((row) => [row.achievementCode, row.unlockedAt]));
  const unlocked = [];
  const locked = [];

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (unlockedMap.has(def.code)) {
      unlocked.push({
        code: def.code,
        label: def.label,
        description: def.description,
        unlockedAt: unlockedMap.get(def.code),
      });
    } else {
      locked.push({
        code: def.code,
        label: def.label,
        description: def.description,
      });
    }
  }

  return Response.json({ unlocked, locked });
}
