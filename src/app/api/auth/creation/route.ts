import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
// import {useUser} from "@clerk/nextjs" // Removed: not valid in API route
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
// Add Zod for validation
import { z } from "zod";

// Sentry stub (replace with actual Sentry import and init in production)
const Sentry = { captureException: (e: any) => console.error('Sentry:', e) };

const userSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  profileImage: z.string().optional(),
});

export async function GET() {
  noStore();
  try {
    // Use Kinde session to get user info
    const session = getKindeServerSession();
    const user = session?.user;
    if (!user || !user.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Validate user fields
    const parsed = userSchema.safeParse({
      id: user.id,
      email: user.email,
      firstName: user.given_name,
      lastName: user.family_name,
      profileImage: user.picture,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid user data", details: parsed.error.errors }, { status: 400 });
    }
    let dbUser = await prisma.user.findUnique({
      where: {
        id: user.id,
      },
    });
    if (!dbUser) {
      dbUser = await prisma.user.create({
        data: {
          email: user.email,
          firstName: user.given_name ?? "",
          lastName: user.family_name ?? "",
          id: user.id,
          profileImage: user.picture ?? `https://avatar.vercel.sh/${user.given_name}`,
        },
      });
    }
    return NextResponse.redirect("https://localhost:3001");
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}