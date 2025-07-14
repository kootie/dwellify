import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
// Sentry stub (replace with actual Sentry import and init in production)
const Sentry = { captureException: (e: any) => console.error('Sentry:', e) };

const prisma = new PrismaClient();

const propertySchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  price: z.number().positive(),
  photo: z.string().min(1),
  bedrooms: z.number().int().positive(),
  bathrooms: z.number().int().positive(),
  guests: z.number().int().positive().optional(),
  country: z.string().min(1),
});

export async function GET() {
  try {
    const properties = await prisma.home.findMany({
      include: {
        User: {
          select: {
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        TokenStake: {
          where: {
            isActive: true,
          },
          select: {
            amount: true,
          },
        },
      },
    });

    // Transform the data to include token price
    const transformedProperties = properties.map(property => ({
      ...property,
      tokenPrice: calculateTokenPrice(property.price || 0),
      totalStaked: property.TokenStake.reduce((sum, stake) => sum + stake.amount, 0),
    }));

    return NextResponse.json(transformedProperties);
  } catch (error) {
    console.error('Error fetching properties:', error);
    return NextResponse.json(
      { error: 'Failed to fetch properties' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = propertySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.errors }, { status: 400 });
    }
    const data = parsed.data;
    const property = await prisma.home.create({ data });
    return NextResponse.json(property, { status: 201 });
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: 'Failed to create property' }, { status: 500 });
  }
}

// Helper function to calculate token price based on property price
function calculateTokenPrice(propertyPrice: number): number {
  // Example conversion rate: 1 KPT = $100
  const KPT_TO_USD_RATE = 100;
  return Math.ceil(propertyPrice / KPT_TO_USD_RATE);
} 