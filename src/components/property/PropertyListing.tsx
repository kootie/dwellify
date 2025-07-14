import React, { useState } from 'react';
import { useWeb3 } from '@/lib/web3/Web3Provider';
import { ethers } from 'ethers';
import { toast } from 'react-toastify';
import Image from 'next/image';
import * as Sentry from '@sentry/browser';
import { useForm } from 'react-hook-form';
import CustomFormField, { FormFieldType } from '../CustomFormField';

// Reminder: Run `npm install @sentry/browser` to enable Sentry error tracking

interface Property {
  id: string;
  title: string;
  description: string;
  price: number;
  photo: string;
  bedrooms: string;
  bathrooms: string;
  guests: string;
  country: string;
  tokenPrice: number; // Price in KPT tokens
}

interface PropertyListingProps {
  property: Property;
  onStake: (propertyId: string, amount: number) => Promise<void>;
}

export const PropertyListing: React.FC<PropertyListingProps> = ({ property, onStake }) => {
  const { isConnected, address } = useWeb3();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<{ stakeAmount: string }>({
    defaultValues: { stakeAmount: '' },
  });
  const { handleSubmit, control, formState: { errors, isSubmitting } } = form;

  const onSubmit = async (data: { stakeAmount: string }) => {
    setError(null);
    if (!isConnected) {
      toast.error('Please connect your wallet first');
      return;
    }
    const amount = parseFloat(data.stakeAmount);
    if (!data.stakeAmount || isNaN(amount) || amount <= 0) {
      setError('Please enter a valid, positive amount');
      return;
    }
    try {
      setIsLoading(true);
      await onStake(property.id, amount);
      toast.success('Successfully staked tokens for property');
      form.reset();
    } catch (error) {
      console.error('Error staking for property:', error);
      Sentry.captureException(error);
      toast.error('Failed to stake tokens for property');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      <div className="relative h-48">
        <Image
          src={property.photo}
          alt={property.title}
          layout="fill"
          objectFit="cover"
        />
      </div>

      <div className="p-6">
        <h3 className="text-xl font-semibold mb-2">{property.title}</h3>
        <p className="text-gray-600 mb-4">{property.description}</p>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-sm text-gray-500">Bedrooms</p>
            <p className="font-medium">{property.bedrooms}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Bathrooms</p>
            <p className="font-medium">{property.bathrooms}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Guests</p>
            <p className="font-medium">{property.guests}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Location</p>
            <p className="font-medium">{property.country}</p>
          </div>
        </div>

        <div className="border-t pt-4">
          <div className="flex justify-between items-center mb-4">
            <div>
              <p className="text-sm text-gray-500">Price</p>
              <p className="text-xl font-bold">${property.price}/night</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Token Price</p>
              <p className="text-xl font-bold">{property.tokenPrice} KPT</p>
            </div>
          </div>

          {isConnected && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <CustomFormField
                control={control}
                name="stakeAmount"
                label="Stake Amount (KPT)"
                placeholder="Enter amount to stake"
                fieldType={FormFieldType.INPUT}
                disabled={isLoading}
              />
              {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 disabled:opacity-50"
              >
                {isLoading ? 'Processing...' : 'Stake Tokens'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}; 