import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";
import prisma from "../../../../lib/prisma";

const USERNAME_REGEX = /^[a-z0-9_]{3,18}$/;

export async function GET() {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) {
    return Response.json({
      user: { id: s.user.id, username: s.user.username, name: s.user.name, image: s.user.image },
      matchesPlayed: 0,
      matchesWon: 0,
      roundsPlayed: 0,
      roundsWon: 0,
      cardsPlayed: 0,
      cardsDrawn: 0,
      bestCombo: 0,
      points: 0,
      winRate: 0,
    });
  }

  const u = await prisma.user.findUnique({
    where: { email: s.user.email },
    include: { stats: true },
  });
  const x = u?.stats || {
    matchesPlayed: 0,
    matchesWon: 0,
    roundsPlayed: 0,
    roundsWon: 0,
    cardsPlayed: 0,
    cardsDrawn: 0,
    bestCombo: 0,
    points: 0,
  };
  return Response.json({
    user: u ? { id: u.id, username: u.username, name: u.name, image: u.image, email: u.email } : null,
    ...x,
    winRate: x.matchesPlayed ? Math.round((x.matchesWon / x.matchesPlayed) * 100) / 100 : 0,
  });
}

export async function PATCH(req) {
  const s = await getServerSession(authOptions);
  if (!s?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ ok: false, error: "Base de données non configurée." }, { status: 503 });

  const body = await req.json();
  const data = {};
  if (typeof body.username === "string") {
    const username = body.username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(username)) {
      return Response.json(
        { ok: false, error: "Le pseudo doit contenir 3 à 18 caractères (lettres minuscules, chiffres ou _)." },
        { status: 400 }
      );
    }
    const taken = await prisma.user.findFirst({
      where: { username, NOT: { email: s.user.email } },
    });
    if (taken) {
      return Response.json({ ok: false, error: "Ce nom d'utilisateur est déjà pris." }, { status: 409 });
    }
    data.username = username;
    data.name = username;
  }
  if (typeof body.image === "string") {
    data.image = body.image.slice(0, 200);
  }

  const updated = await prisma.user.update({
    where: { email: s.user.email },
    data,
    select: { id: true, username: true, name: true, image: true },
  });
  return Response.json({ ok: true, user: updated });
}
