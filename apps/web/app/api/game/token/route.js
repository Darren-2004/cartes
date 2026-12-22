import jwt from "jsonwebtoken";
import { getServerSession } from "next-auth";
import { authOptions } from "../../auth/[...nextauth]/route";

export async function GET(request) {
  const secret =
    process.env.GAME_SERVER_JWT_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "development-only-secret-change-me";

  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    const name = session.user.username || session.user.name || "Joueur";
    const token = jwt.sign(
      { sub: session.user.id, name, picture: session.user.image || null },
      secret,
      { expiresIn: "1h" }
    );
    return Response.json({ token, id: session.user.id, name, authenticated: true });
  }
  return Response.json({ error: "Authentication required" }, { status: 401 });
}
