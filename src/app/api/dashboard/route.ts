import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
// Sentry stub (replace with actual Sentry import and init in production)
const Sentry = { captureException: (e: any) => console.error('Sentry:', e) };

const prisma = new PrismaClient();

// Helper to get user from session or wallet address
async function getUser(request: Request) {
  // Try to get userId from session (e.g., from cookies, headers, etc.)
  // For demo, try 'x-user-id' header or 'x-wallet-address' header
  const userId = request.headers.get('x-user-id');
  const walletAddress = request.headers.get('x-wallet-address');
  let user = null;
  if (userId) {
    user = await prisma.user.findUnique({ where: { id: userId } });
  } else if (walletAddress) {
    user = await prisma.user.findUnique({ where: { walletAddress } });
  }
  return user;
}

export async function GET(request: Request) {
  try {
    const user = await getUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Get properties created by user
    const properties = await prisma.home.findMany({
      where: { userId: user.id },
      select: { id: true, title: true, price: true, status: true },
    });
    // Get active stakes by user (with property info)
    const stakes = await prisma.tokenStake.findMany({
      where: { userId: user.id, isActive: true },
      select: { id: true, homeId: true, amount: true },
    });
    return NextResponse.json({
      tokenBalance: user.tokenBalance,
      properties,
      stakes,
    });
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: 'Failed to load dashboard data' }, { status: 500 });
  }
} 