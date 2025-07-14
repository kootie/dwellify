import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
// Sentry stub (replace with actual Sentry import and init in production)
const Sentry = { captureException: (e: any) => console.error('Sentry:', e) };

const prisma = new PrismaClient();

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const propertyId = params.id;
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
    // Find property
    const property = await prisma.home.findUnique({ where: { id: propertyId } });
    if (!property) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    }
    if (property.userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    await prisma.home.delete({ where: { id: propertyId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: 'Failed to delete property' }, { status: 500 });
  }
} 