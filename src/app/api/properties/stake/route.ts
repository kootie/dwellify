import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/rateLimit';

const prisma = new PrismaClient();

// Sentry stub (replace with actual Sentry import and init in production)
const Sentry = { captureException: (e: any) => console.error('Sentry:', e) };

const stakeSchema = z.object({
  propertyId: z.string().min(1),
  amount: z.number().positive(),
  walletAddress: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    // Rate limiting
    const ip = request.headers.get('x-forwarded-for') || 'unknown';
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }
    const body = await request.json();
    const parsed = stakeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.errors }, { status: 400 });
    }
    const { propertyId, amount, walletAddress } = parsed.data;
    // Basic access control: require wallet address
    if (!walletAddress) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Find the user by wallet address
    const user = await prisma.user.findUnique({
      where: { walletAddress },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Create a new token stake record
    const stake = await prisma.tokenStake.create({
      data: {
        amount,
        userId: user.id,
        homeId: propertyId,
        isActive: true,
      },
    });

    // Update user's token balance
    await prisma.user.update({
      where: { id: user.id },
      data: {
        tokenBalance: {
          decrement: amount,
        },
      },
    });

    // Create a transaction record
    await prisma.tokenTransaction.create({
      data: {
        amount,
        type: 'STAKE',
        status: 'COMPLETED',
        userId: user.id,
      },
    });

    return NextResponse.json({ success: true, stake });
  } catch (error) {
    console.error('Error processing stake:', error);
    return NextResponse.json(
      { error: 'Failed to process stake' },
      { status: 500 }
    );
  }
} 