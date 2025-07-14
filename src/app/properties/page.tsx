import React, { useState, useEffect } from 'react';
import { PropertyListing } from '@/components/property/PropertyListing';
import { useWeb3 } from '@/lib/web3/Web3Provider';
import { ethers } from 'ethers';
import { toast } from 'react-toastify';

export default function PropertiesPage() {
  const { provider, address } = useWeb3();
  const [properties, setProperties] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchProperties();
  }, []);

  const fetchProperties = async () => {
    try {
      const response = await fetch('/api/properties');
      const data = await response.json();
      setProperties(data);
    } catch (error) {
      console.error('Error fetching properties:', error);
      toast.error('Failed to fetch properties');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStake = async (propertyId: string, amount: number) => {
    if (!provider || !address) return;

    try {
      const signer = provider.getSigner();
      const contract = new ethers.Contract(
        process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ADDRESS!,
        ['function stake(uint256)'],
        signer
      );

      const stakeAmount = ethers.utils.parseEther(amount.toString());
      const tx = await contract.stake(stakeAmount);
      await tx.wait();

      // Update property staking status in the database
      await fetch('/api/properties/stake', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          propertyId,
          amount,
          walletAddress: address,
        }),
      });

      toast.success('Successfully staked tokens for property');
      fetchProperties(); // Refresh the properties list
    } catch (error) {
      console.error('Error staking for property:', error);
      toast.error('Failed to stake tokens for property');
      throw error;
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">Available Properties</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {properties.map((property) => (
          <PropertyListing
            key={property.id}
            property={property}
            onStake={handleStake}
          />
        ))}
      </div>
    </div>
  );
} 