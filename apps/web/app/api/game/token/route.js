import jwt from "jsonwebtoken";

export async function GET(request) {
  const guest = request.nextUrl.searchParams.get("guest") === "1";
  if (!guest) return Response.json({ error: "Authentication required" }, { status: 401 });
  const rawName = request.nextUrl.searchParams.get("name") || "";
  const name = rawName.trim().slice(0, 20) || "Invité";
  const id = `guest-${crypto.randomUUID()}`;
  const token = jwt.sign(
    { sub: id, name, picture: null },
    process.env.GAME_SERVER_JWT_SECRET || process.env.NEXTAUTH_SECRET || "development-only-secret-change-me",
    { expiresIn: "15m" }
  );
  return Response.json({ token, id, name });
}
