import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
// Sentry stub (replace with actual Sentry import and init in production)
const Sentry = { captureException: (e: any) => console.error('Sentry:', e) };

const prisma = new PrismaClient();

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const stakeId = params.id;
    // Get user from headers (x-user-id or x-wallet-address)
    const userId = request.headers.get('x-user-id');
    const walletAddress = request.headers.get('x-wallet-address');
    let user = null;
    if (userId) {
      user = await prisma.user.findUnique({ where: { id: userId } });
    } else if (walletAddress) {
      user = await prisma.user.findUnique({ where: { walletAddress } });
    }
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Find stake
    const stake = await prisma.tokenStake.findUnique({ where: { id: stakeId } });
    if (!stake) {
      return NextResponse.json({ error: 'Stake not found' }, { status: 404 });
    }
    if (stake.userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!stake.isActive) {
      return NextResponse.json({ error: 'Stake already inactive' }, { status: 400 });
    }
    // Mark stake as inactive and return tokens to user
    await prisma.tokenStake.update({
      where: { id: stakeId },
      data: { isActive: false, endDate: new Date() },
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { tokenBalance: { increment: stake.amount } },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: 'Failed to unstake' }, { status: 500 });
  }
} 