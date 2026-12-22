import bcrypt from "bcryptjs";
import prisma from "../../../../lib/prisma";

const USERNAME_REGEX = /^[a-z0-9_]{3,18}$/;

export async function POST(req) {
  if (!process.env.DATABASE_URL) {
    return Response.json({ ok: false, error: "Base de données non configurée (DATABASE_URL manquant)." }, { status: 503 });
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !email.includes("@")) {
      return Response.json({ ok: false, error: "Adresse email invalide." }, { status: 400 });
    }
    if (!USERNAME_REGEX.test(username)) {
      return Response.json(
        { ok: false, error: "Le pseudo doit contenir 3 à 18 caractères (lettres minuscules, chiffres ou _)." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return Response.json({ ok: false, error: "Le mot de passe doit faire au moins 6 caractères." }, { status: 400 });
    }

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      return Response.json({ ok: false, error: "Cet email est déjà utilisé." }, { status: 409 });
    }
    const existingUsername = await prisma.user.findUnique({ where: { username } });
    if (existingUsername) {
      return Response.json({ ok: false, error: "Ce nom d'utilisateur est déjà pris." }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        username,
        name: username,
        passwordHash,
        stats: { create: {} },
      },
      select: { id: true, email: true, username: true, name: true },
    });

    return Response.json({ ok: true, user });
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || "Erreur lors de l'inscription." }, { status: 500 });
  }
}
